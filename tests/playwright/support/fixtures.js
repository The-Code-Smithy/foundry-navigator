// The test and expect every browser spec imports.
//
// Logging in and loading the world is the slowest part of a test, so the player
// and the GM stay logged in for the whole run, each in their own browser
// context. Before every test, both pages are put back in a clean state: windows
// closed, the module's in-memory state and settings reset, dice restored,
// targets cleared, and the active scene shown. Anything a test changes on the
// server (HP, items, combats) is still the test's to restore, as before.
//
// Fixtures:
// - page     the player, "Tester The Brave", already in the game
// - gmPage   the Gamemaster, already in the game
// - noGm     disconnects the GM for this test; it logs back in when next needed
const base = require("@playwright/test");

const TEST_USER_NAME = "Tester The Brave";
const TEST_ACTOR_NAME = "Tester The Brave";

// Each new browser profile would otherwise open the first-run setup dialog.
async function skipFirstRunDialog(page)
{
    await page.addInitScript(() => localStorage.setItem("foundry-navigator.firstRunSetupVersion", "999"));
}

async function openLoggedOutPage(browser, baseURL)
{
    const context = await browser.newContext({ baseURL });
    const page = await context.newPage();
    await skipFirstRunDialog(page);

    // Page errors always reach the terminal; set FN_BROWSER_LOGS=1 to see all browser console output too.
    page.on("pageerror", error => console.log(`[pageerror] ${error?.message ?? error}`));
    if (process.env.FN_BROWSER_LOGS === "1")
    {
        page.on("console", message => console.log(`[browser:${message.type()}] ${message.text()}`));
    }
    return { context, page };
}

const isInGame = page => page.evaluate(() => Boolean(window.game?.ready && window.canvas?.ready)).catch(() => false);

// Undoes what tests leave behind in a logged-in page.
async function resetPage(page)
{
    await page.evaluate(async () =>
    {
        // The module's own windows are native dialogs; Foundry's are applications.
        for (const dialog of document.querySelectorAll('dialog[class*="fn-"]')) dialog.remove();
        const coreUi = new Set(Object.values(ui));
        for (const app of [...foundry.applications.instances.values()])
        {
            if (app.rendered && !coreUi.has(app)) await app.close({ animate: false }).catch(() => undefined);
        }
        for (const app of Object.values(ui.windows ?? {})) await app.close({ force: true }).catch(() => undefined);

        // In-memory state of the combat tunnel.
        const { FN_SHEET_TABS_STATE: state } = await import("/modules/foundry-navigator/scripts/sheettabs/state.js");
        const initialKeys = ["activeApp", "activeRoot", "pendingAttack", "pendingRollApplication", "pendingConsumableApplication", "lastAttackControl", "lastAttackControlDescriptor"];
        for (const key of Object.keys(state)) if (!initialKeys.includes(key) && key !== "lastCombatWeaponPromptKey") delete state[key];
        for (const key of initialKeys) state[key] = null;
        state.lastCombatWeaponPromptKey = "";

        // Recorders and forced dice from the test helpers.
        for (const observer of globalThis.__fnTestObservers ?? []) observer.disconnect();
        globalThis.__fnTestObservers = [];
        if (globalThis.__foundryNavigatorOriginalRandomUniform)
        {
            CONFIG.Dice.randomUniform = globalThis.__foundryNavigatorOriginalRandomUniform;
            delete globalThis.__foundryNavigatorOriginalRandomUniform;
        }

        // The module's player settings, as a fresh browser would have them.
        for (const setting of game.settings.settings.values())
        {
            if (setting.namespace !== "foundry-navigator" || !setting.config || setting.scope === "world") continue;
            const current = game.settings.get(setting.namespace, setting.key);
            if (!foundry.utils.objectsEqual({ value: current }, { value: setting.default }))
            {
                await game.settings.set(setting.namespace, setting.key, setting.default);
            }
        }

        canvas.tokens?.releaseAll();
        game.user.updateTokenTargets?.([]);
        if (game.scenes.active && canvas.scene?.id !== game.scenes.active.id) await game.scenes.active.view();
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    });
}

// A logged-in page that lives as long as the test worker.
function createSession(browser, baseURL, join)
{
    let opened = null;
    return {
        // Logs in if needed (first use, after leave(), or if a test broke the page), then resets.
        async ready()
        {
            if (opened && !(await isInGame(opened.page)))
            {
                await opened.context.close().catch(() => undefined);
                opened = null;
            }
            if (!opened)
            {
                opened = await openLoggedOutPage(browser, baseURL);
                await join(opened.page);
            }
            await resetPage(opened.page);
            return opened.page;
        },
        async leave()
        {
            await opened?.context.close().catch(() => undefined);
            opened = null;
        },
    };
}

const test = base.test.extend({
    testerSession: [async ({ browser }, use, workerInfo) =>
    {
        const { joinAsTester } = require("./session");
        const session = createSession(browser, workerInfo.project.use.baseURL, joinAsTester);
        await use(session);
        await session.leave();
    }, { scope: "worker" }],

    gmSession: [async ({ browser }, use, workerInfo) =>
    {
        const { joinAsGamemaster } = require("./session");
        const session = createSession(browser, workerInfo.project.use.baseURL, joinAsGamemaster);
        await use(session);
        await session.leave();
    }, { scope: "worker" }],

    page: async ({ testerSession }, use) =>
    {
        await use(await testerSession.ready());
    },

    gmPage: async ({ gmSession }, use) =>
    {
        await use(await gmSession.ready());
    },

    noGm: async ({ gmSession }, use) =>
    {
        await gmSession.leave();
        await use();
    },
});

module.exports = {
    test,
    expect: base.expect,
    TEST_USER_NAME,
    TEST_ACTOR_NAME,
    skipFirstRunDialog,
};
