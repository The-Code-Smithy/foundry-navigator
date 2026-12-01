// Recording what the module says through its live regions.
const { expect } = require("./fixtures");

// Records every write so a message that is quickly replaced still shows up.
async function recordAnnouncements(page)
{
    await page.evaluate(() =>
    {
        globalThis.__fnAnnouncements = [];
        for (const [id, level] of [["fn-aria-live-polite", "polite"], ["fn-aria-live-assertive", "assertive"]])
        {
            const region = document.getElementById(id);
            const observer = new MutationObserver(() =>
            {
                const text = region.textContent.trim();
                if (text) globalThis.__fnAnnouncements.push({ level, text });
            });
            observer.observe(region, { childList: true, characterData: true, subtree: true });
            // The fixtures disconnect these before the next test.
            (globalThis.__fnTestObservers ??= []).push(observer);
        }
    });
}

// The texts of everything announced since recordAnnouncements was called.
const getAnnouncements = page => page.evaluate(() => globalThis.__fnAnnouncements.map(entry => entry.text));

// Turn announcements are off by default. Every assertive announcement is recorded,
// because later announcements replace the turn alert in the live region.
async function recordTurnAlerts(page)
{
    await page.evaluate(async () =>
    {
        await game.settings.set("foundry-navigator", "announceCombatTurns", true);
        const region = document.getElementById("fn-aria-live-assertive");
        if (!region) throw new Error("assertive live region missing");
        globalThis.__fnAssertiveLog = [];
        const observer = new MutationObserver(() => globalThis.__fnAssertiveLog.push(region.textContent.trim()));
        observer.observe(region, { childList: true, characterData: true, subtree: true });
        (globalThis.__fnTestObservers ??= []).push(observer);
    });
}

const getTurnAlerts = page => page.evaluate(() => globalThis.__fnAssertiveLog.filter(text => /your turn/i.test(text)));

async function enableScreenReaderAnnouncements(page)
{
    await page.evaluate(async () =>
    {
        const settings = [
            "announceChatMessages",
            "announceRollResults",
            "announceCombatTurns",
            "announceNotifications",
            "announceTokenMove",
            "announceTokenCreateDelete",
            "announceHpChanges",
            "announceConditions",
        ];

        for (const key of settings)
        {
            await game.settings.set("foundry-navigator", key, true);
        }
    });
}

async function expectNoEnemiesAnnounced(page)
{
    await expect(page.locator("#fn-aria-live-polite")).toHaveText("No living enemies to target.");
    await expect(page.locator(".fn-target-picker__form")).toHaveCount(0);

    const rollButton = page.getByRole("button", { name: /Normal/i }).last();
    await expect(rollButton).toBeVisible({ timeout: 25000 });

    const announcements = await page.evaluate(() => globalThis.__fnAnnouncements);
    expect(announcements).toContainEqual({ level: "polite", text: "No living enemies to target." });
}

module.exports = {
    recordAnnouncements,
    getAnnouncements,
    recordTurnAlerts,
    getTurnAlerts,
    enableScreenReaderAnnouncements,
    expectNoEnemiesAnnounced,
};
