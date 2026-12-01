// Keyboard shortcuts: registration, dispatch, and returning focus to sheet tabs.
const { test, expect, TEST_ACTOR_NAME } = require("./support/fixtures");
const { joinAsTester } = require("./support/session");
const { enableScreenReaderAnnouncements } = require("./support/announcements");
const { SHEETS, openCharacterSheet, setCharacterSheetClass } = require("./support/sheets");

const DEFAULT_SHORTCUTS = [
    { action: "whereAmI", chord: "Alt+Shift+KeyW", configured: [{ key: "KeyW", modifiers: ["Alt", "Shift"] }] },
    { action: "readLastRollResult", chord: "Alt+Shift+KeyR", configured: [{ key: "KeyR", modifiers: ["Alt", "Shift"] }] },
    { action: "readRollHistory1", chord: "Alt+Digit1", configured: [{ key: "Digit1", modifiers: ["Alt"] }] },
    { action: "readRollHistory2", chord: "Alt+Digit2", configured: [{ key: "Digit2", modifiers: ["Alt"] }] },
    { action: "readRollHistory3", chord: "Alt+Digit3", configured: [{ key: "Digit3", modifiers: ["Alt"] }] },
    { action: "readRollHistory4", chord: "Alt+Digit4", configured: [{ key: "Digit4", modifiers: ["Alt"] }] },
    { action: "readRollHistory5", chord: "Alt+Digit5", configured: [{ key: "Digit5", modifiers: ["Alt"] }] },
    { action: "readRollHistory6", chord: "Alt+Digit6", configured: [{ key: "Digit6", modifiers: ["Alt"] }] },
    { action: "readRollHistory7", chord: "Alt+Digit7", configured: [{ key: "Digit7", modifiers: ["Alt"] }] },
    { action: "readRollHistory8", chord: "Alt+Digit8", configured: [{ key: "Digit8", modifiers: ["Alt"] }] },
    { action: "readRollHistory9", chord: "Alt+Digit9", configured: [{ key: "Digit9", modifiers: ["Alt"] }] },
    { action: "openNavigatorSettings", chord: "Alt+Shift+KeyA", configured: [{ key: "KeyA", modifiers: ["Alt", "Shift"] }] },
    { action: "openConfigureControls", chord: "Alt+Shift+KeyK", configured: [{ key: "KeyK", modifiers: ["Alt", "Shift"] }] },
    { action: "toggleGamePause", chord: "Alt+Shift+KeyP", configured: [{ key: "KeyP", modifiers: ["Alt", "Shift"] }] },
    { action: "openMyCharacterSheet", chord: "Alt+KeyC", configured: [{ key: "KeyC", modifiers: ["Alt"] }] },
    { action: "focusCharacterSheetTabs", chord: "Alt+Shift+KeyH", configured: [{ key: "KeyH", modifiers: ["Alt", "Shift"] }] },
    { action: "toggleKeyboardTokenTarget", chord: "Alt+Shift+KeyT", configured: [{ key: "KeyT", modifiers: ["Alt", "Shift"] }] },
];

// The configured keys for one of the module's actions, and the live bindings Foundry registered for it.
const getBinding = (page, action, key) => page.evaluate(({ action, key }) =>
{
    const actionId = `foundry-navigator.${action}`;
    return {
        configured: game.keybindings.get("foundry-navigator", action),
        active: (game.keybindings.activeKeys.get(key) ?? [])
            .filter(candidate => candidate.action === actionId)
            .map(candidate => ({ action: candidate.action, requiredModifiers: candidate.requiredModifiers })),
    };
}, { action, key });

// Swaps each action's handler for one that records the call, so pressing the keys has no side effects.
async function installShortcutRecorder(page, shortcuts)
{
    await page.evaluate((entries) =>
    {
        globalThis.__fnShortcutRecorder?.restore?.();

        const originals = [];
        const hits = [];
        const wrapHandler = (target, property, actionId) =>
        {
            if (!target || typeof target[property] !== "function") return;
            const original = target[property];
            originals.push({ target, property, original });
            target[property] = () =>
            {
                hits.push(actionId);
                return true;
            };
        };

        for (const entry of entries)
        {
            const actionId = `foundry-navigator.${entry.action}`;
            const action = game.keybindings.actions?.get?.(actionId);
            if (!action)
            {
                throw new Error(`Missing keybinding action ${actionId}`);
            }

            wrapHandler(action, "onDown", actionId);

            for (const binding of game.keybindings.activeKeys.get(entry.configured[0].key) ?? [])
            {
                if (binding?.action !== actionId) continue;
                wrapHandler(binding, "onDown", actionId);
            }
        }

        globalThis.__fnShortcutRecorder = {
            hits,
            restore()
            {
                for (const original of originals)
                {
                    original.target[original.property] = original.original;
                }
            },
        };
    }, shortcuts);
}

async function restoreShortcutRecorder(page)
{
    await page.evaluate(() => globalThis.__fnShortcutRecorder?.restore?.()).catch(() => {});
}

async function expectDefaultShortcutsDispatch(page)
{
    for (const entry of DEFAULT_SHORTCUTS)
    {
        const binding = await getBinding(page, entry.action, entry.configured[0].key);
        expect(binding.configured).toEqual(entry.configured);
        expect(binding.active).toContainEqual({
            action: `foundry-navigator.${entry.action}`,
            requiredModifiers: entry.configured[0].modifiers,
        });
    }

    await installShortcutRecorder(page, DEFAULT_SHORTCUTS);

    try
    {
        await page.locator("body").click({ position: { x: 10, y: 10 } });
        for (const entry of DEFAULT_SHORTCUTS)
        {
            await page.keyboard.press(entry.chord);
        }

        const hits = await page.evaluate(() => globalThis.__fnShortcutRecorder?.hits ?? []);
        expect(hits).toEqual(DEFAULT_SHORTCUTS.map(entry => `foundry-navigator.${entry.action}`));
    }
    finally
    {
        await restoreShortcutRecorder(page);
    }
}

async function focusShouldReturnToTab(page, sheet, tabName)
{
    const binding = await getBinding(page, "focusCharacterSheetTabs", "KeyH");
    expect(binding.configured).toEqual([{ key: "KeyH", modifiers: ["Alt", "Shift"] }]);
    expect(binding.active).toContainEqual({
        action: "foundry-navigator.focusCharacterSheetTabs",
        requiredModifiers: ["Alt", "Shift"],
    });

    const tab = sheet.getByRole("tab", { name: new RegExp(tabName, "i") });
    await expect(tab).toBeVisible();
    await tab.click();
    await expect(tab).toHaveAttribute("aria-selected", /true/i);
    await tab.press("Enter");
    await expect(tab).not.toBeFocused();

    await page.keyboard.press("Alt+Shift+H");
    await expect(tab).toBeFocused();
}

test("Alt+Shift+T registers as an alternate target binding", async ({ page }) =>
{
    await joinAsTester(page);
    const binding = await getBinding(page, "toggleKeyboardTokenTarget", "KeyT");

    expect(binding.configured).toEqual([{ key: "KeyT", modifiers: ["Alt", "Shift"] }]);
    expect(binding.active).toContainEqual({
        action: "foundry-navigator.toggleKeyboardTokenTarget",
        requiredModifiers: ["Alt", "Shift"],
    });
});

test("Alt+Shift+P registers as an alternate GM pause binding", async ({ page }) =>
{
    await joinAsTester(page);
    const binding = await getBinding(page, "toggleGamePause", "KeyP");

    expect(binding.configured).toEqual([{ key: "KeyP", modifiers: ["Alt", "Shift"] }]);
    expect(binding.active).toContainEqual({
        action: "foundry-navigator.toggleGamePause",
        requiredModifiers: ["Alt", "Shift"],
    });
    expect(await page.evaluate(() => typeof game.togglePause === "function")).toBe(true);
});

test("Alt+C registers as the character sheet shortcut", async ({ page }) =>
{
    await joinAsTester(page);
    const binding = await getBinding(page, "openMyCharacterSheet", "KeyC");

    expect(binding.configured).toEqual([{ key: "KeyC", modifiers: ["Alt"] }]);
    expect(binding.active).toContainEqual({
        action: "foundry-navigator.openMyCharacterSheet",
        requiredModifiers: ["Alt"],
    });
});

test("default keyboard shortcuts dispatch in Chrome", async ({ page }) =>
{
    await joinAsTester(page);
    await expectDefaultShortcutsDispatch(page);
});

test("default keyboard shortcuts dispatch with screen reader announcements enabled", async ({ page }) =>
{
    await joinAsTester(page);
    await enableScreenReaderAnnouncements(page);
    await expectDefaultShortcutsDispatch(page);
});

test("Alt+Shift+H returns focus to the active tab well on the current character sheet", async ({ page }) =>
{
    await joinAsTester(page);
    const sheet = await openCharacterSheet(page, TEST_ACTOR_NAME);

    // These tab labels are shared by the default and modern Tidy 5e sheets.
    await focusShouldReturnToTab(page, sheet, "Inventory");
    await focusShouldReturnToTab(page, sheet, "Features");
});

test("Alt+Shift+H still works after changing the actor between Tidy and default sheets", async ({ page }) =>
{
    await joinAsTester(page);

    const tidySheet = await setCharacterSheetClass(page, TEST_ACTOR_NAME, SHEETS.tidy.sheetClass);
    await focusShouldReturnToTab(page, tidySheet, "Inventory");

    const defaultSheet = await setCharacterSheetClass(page, TEST_ACTOR_NAME, SHEETS.default.sheetClass);
    await focusShouldReturnToTab(page, defaultSheet, "Features");
});
