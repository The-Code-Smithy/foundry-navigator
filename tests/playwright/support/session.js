// Joining the test world as the player or the GM. The fixtures in fixtures.js
// log in once per run; in a test, joinAsTester only confirms the game is ready.
const { expect, TEST_USER_NAME, TEST_ACTOR_NAME } = require("./fixtures");
const { recordAnnouncements } = require("./announcements");
const { endAllCombats } = require("./combat");

async function waitForGameReady(page)
{
    await page.waitForURL("**/game", { timeout: 30000 });
    await page.waitForLoadState("domcontentloaded");
    await page.waitForFunction(() =>
    {
        const hasGame = typeof window !== "undefined" && Boolean(window.game);
        const hasUi = typeof window !== "undefined" && Boolean(window.ui);
        const ready = Boolean(window.game?.ready);
        const canvasReady = Boolean(window.canvas?.ready);
        const activeUser = Boolean(window.game?.user?.id);
        const sidebarReady = Boolean(document.querySelector("#sidebar, #ui-right"));

        return hasGame && hasUi && ready && canvasReady && activeUser && sidebarReady;
    }, null, { timeout: 45000 });
}

async function joinAsTester(page)
{
    const alreadyInGame = await page.evaluate(() => Boolean(window.game?.ready && window.canvas?.ready)).catch(() => false);
    if (alreadyInGame) return;

    for (let attempt = 0; attempt < 3; attempt++)
    {
        await page.goto("/join");
        if (page.url().includes("/game"))
        {
            await waitForGameReady(page);
            return;
        }

        const joinForm = page.locator("#join-game-form");
        const criticalFailure = page.getByRole("heading", { name: /Critical Failure/i });
        const pageState = await Promise.race([
            joinForm.waitFor({ state: "visible", timeout: 15000 }).then(() => "join"),
            criticalFailure.waitFor({ state: "visible", timeout: 15000 }).then(() => "critical"),
        ]).catch(() => "unknown");

        if (pageState === "critical")
        {
            await page.waitForTimeout(1000);
            continue;
        }

        await expect(joinForm).toBeVisible({ timeout: 15000 });

        const userSelect = joinForm.locator('select[name="userid" i]');
        await expect(userSelect).toBeVisible();

        const userId = await userSelect.evaluate((select, { userName, actorName }) =>
        {
            const normalize = value => (value ?? "").trim().replace(/\s+/g, " ").toLowerCase();
            const normalizedUserName = normalize(userName);
            const normalizedActorName = normalize(actorName);
            const options = Array.from(select.options);
            const option = options.find(candidate => normalize(candidate.textContent) === normalizedUserName)
                ?? options.find(candidate => normalize(candidate.textContent).includes(normalizedUserName))
                ?? options.find(candidate => normalize(candidate.textContent).includes(normalizedActorName));

            return option?.value ?? null;
        }, { userName: TEST_USER_NAME, actorName: TEST_ACTOR_NAME });

        expect(userId).toBeTruthy();
        await userSelect.selectOption(userId);

        const joinButton = joinForm.locator('button[name="join"]');
        await expect(joinButton).toBeVisible();
        await joinButton.click();
        await waitForGameReady(page);
        return;
    }

    throw new Error("Foundry join page did not become available. Is the world active?");
}

async function joinAsGamemaster(page)
{
    await page.goto("/join");
    const joinForm = page.locator("#join-game-form");
    await expect(joinForm).toBeVisible({ timeout: 15000 });

    const userSelect = joinForm.locator('select[name="userid" i]');
    await userSelect.selectOption({ label: "Gamemaster" });
    await joinForm.locator('button[name="join"]').click();
    await waitForGameReady(page);
}

// No combat running, and the player's announcements recorded.
async function prepareGmAndTester(page, gmPage)
{
    await endAllCombats(gmPage);
    await joinAsTester(page);
    await recordAnnouncements(page);
}

module.exports = {
    waitForGameReady,
    joinAsTester,
    joinAsGamemaster,
    prepareGmAndTester,
};
