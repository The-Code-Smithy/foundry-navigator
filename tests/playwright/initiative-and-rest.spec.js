// Initiative prompts and shortcut, the sheet's initiative control, and the rest shortcuts.
const { test, expect, TEST_ACTOR_NAME } = require("./support/fixtures");
const { joinAsTester, openGmAndTester } = require("./support/session");
const { recordAnnouncements, getAnnouncements } = require("./support/announcements");
const { addToCombat, endAllCombats, getInitiative, setInitiativePrompt } = require("./support/combat");
const { BOTH_SHEETS, setCharacterSheetClass } = require("./support/sheets");
const { setTokenHp, getTokenHp } = require("./support/world");
const { rollNormalWithEnter } = require("./support/flows");

const NO_COMBAT = "No combat is running. Your GM needs to start an encounter first.";

test("adding a character to combat prompts only its player to roll initiative", async ({ page, browser }) =>
{
    const { gmContext, gmPage } = await openGmAndTester(page, browser);

    try
    {
        await addToCombat(gmPage, [TEST_ACTOR_NAME, "Test Goblin"]);

        const rollButton = page.locator(".fn-initiative-prompt").getByRole("button", { name: "Roll Initiative" });
        await expect(rollButton).toBeFocused({ timeout: 25000 });
        await expect(page.locator(".fn-initiative-prompt")).toHaveCount(1);
        await expect(gmPage.locator(".fn-initiative-prompt")).toHaveCount(0);

        await page.keyboard.press("Enter");
        await rollNormalWithEnter(page);

        await expect.poll(() => getInitiative(gmPage, TEST_ACTOR_NAME), { timeout: 15000 }).not.toBeNull();
        const initiative = await getInitiative(gmPage, TEST_ACTOR_NAME);
        expect(await getInitiative(gmPage, "Test Goblin")).toBeNull();
        await expect.poll(() => getAnnouncements(page))
            .toContain(`Initiative ${initiative} for ${TEST_ACTOR_NAME}.`);
        await expect(page.locator(".fn-initiative-prompt")).toHaveCount(0);
    }
    finally
    {
        await endAllCombats(gmPage).catch(() => undefined);
        await gmContext.close();
    }
});

test("the initiative prompt closes when the GM rolls for the player", async ({ page, browser }) =>
{
    const { gmContext, gmPage } = await openGmAndTester(page, browser);

    try
    {
        await addToCombat(gmPage, [TEST_ACTOR_NAME]);
        await expect(page.locator(".fn-initiative-prompt")).toHaveCount(1, { timeout: 25000 });

        await gmPage.evaluate(() => game.combat.rollAll());

        await expect(page.locator(".fn-initiative-prompt")).toHaveCount(0, { timeout: 15000 });
        const initiative = await getInitiative(gmPage, TEST_ACTOR_NAME);
        await expect.poll(() => getAnnouncements(page))
            .toContain(`Initiative ${initiative} for ${TEST_ACTOR_NAME}.`);
        await expect(page.locator(".application.roll-configuration")).toHaveCount(0);
    }
    finally
    {
        await endAllCombats(gmPage).catch(() => undefined);
        await gmContext.close();
    }
});

test("the initiative shortcut rolls with the sheet's bonus and refuses a second roll", async ({ page, browser }) =>
{
    const { gmContext, gmPage } = await openGmAndTester(page, browser);

    try
    {
        await setInitiativePrompt(page, false);
        await page.keyboard.press("Alt+Shift+KeyI");
        await expect.poll(() => getAnnouncements(page)).toContain(NO_COMBAT);

        await addToCombat(gmPage, [TEST_ACTOR_NAME]);
        await expect.poll(() => page.evaluate(name =>
            game.combat?.combatants.find(combatant => combatant.name === name)?.initiative === null, TEST_ACTOR_NAME)).toBe(true);
        await page.waitForTimeout(1000);
        await expect(page.locator(".fn-initiative-prompt")).toHaveCount(0);

        await page.keyboard.press("Alt+Shift+KeyI");
        await rollNormalWithEnter(page);
        await expect.poll(() => getInitiative(gmPage, TEST_ACTOR_NAME), { timeout: 15000 }).not.toBeNull();

        // The total is the d20 plus exactly the bonus the sheet shows.
        const roll = await page.evaluate(() =>
        {
            const message = game.messages.contents.findLast(candidate => candidate.flags?.core?.initiativeRoll);
            const initiativeRoll = message.rolls[0];
            return {
                total: initiativeRoll.total,
                d20: initiativeRoll.dice[0].total,
                bonus: game.user.character.system.attributes.init.total,
            };
        });
        expect(roll.total).toBe(roll.d20 + roll.bonus);
        expect(await getInitiative(gmPage, TEST_ACTOR_NAME)).toBe(roll.total);

        await page.keyboard.press("Alt+Shift+KeyI");
        await expect.poll(() => getAnnouncements(page))
            .toContain(`${TEST_ACTOR_NAME} already rolled initiative: ${roll.total}.`);
        await expect(page.locator(".application.roll-configuration")).toHaveCount(0);
    }
    finally
    {
        await setInitiativePrompt(page, true).catch(() => undefined);
        await endAllCombats(gmPage).catch(() => undefined);
        await gmContext.close();
    }
});

for (const sheetKind of BOTH_SHEETS)
{
    test(`the sheet's initiative control is labelled and opens the roll${sheetKind.suffix}`, async ({ page, browser }) =>
    {
        const { gmContext, gmPage } = await openGmAndTester(page, browser);

        try
        {
            await setInitiativePrompt(page, false);
            const sheet = await setCharacterSheetClass(page, TEST_ACTOR_NAME, sheetKind.sheetClass);
            const control = sheet.locator("[data-action='roll'][data-type='initiative']").filter({ visible: true }).first();
            await expect(control).toHaveAttribute("aria-label", /^Roll initiative, [+-]\d+$/);

            // Rollable controls outside item rows must not be described as item images.
            await expect(sheet.locator('[aria-label^="Item image"]')).toHaveCount(0);

            // With no combat, Enter explains why nothing can be rolled.
            await control.focus();
            await page.keyboard.press("Enter");
            await expect.poll(() => getAnnouncements(page)).toContain(NO_COMBAT);

            await addToCombat(gmPage, [TEST_ACTOR_NAME]);
            await expect.poll(() => page.evaluate(() => game.combat?.combatants.size ?? 0)).toBe(1);
            await control.focus();
            await page.keyboard.press("Enter");
            await rollNormalWithEnter(page);
            await expect.poll(() => getInitiative(gmPage, TEST_ACTOR_NAME), { timeout: 15000 }).not.toBeNull();
            await expect(control).toBeFocused();
        }
        finally
        {
            await setInitiativePrompt(page, true).catch(() => undefined);
            await endAllCombats(gmPage).catch(() => undefined);
            await gmContext.close();
        }
    });
}

test("the long rest shortcut restores the character and reports it", async ({ page }) =>
{
    await joinAsTester(page);
    await recordAnnouncements(page);
    await setTokenHp(page, TEST_ACTOR_NAME, 5, 20);

    await page.keyboard.press("Alt+Shift+KeyL");
    const restWindow = page.locator(".application.rest");
    await expect(restWindow).toBeVisible({ timeout: 25000 });
    await expect.poll(() => restWindow.evaluate(element => element.contains(document.activeElement))).toBe(true);
    await page.keyboard.press("Enter");

    await expect.poll(() => getTokenHp(page, TEST_ACTOR_NAME), { timeout: 15000 }).toBe(20);
    await expect.poll(() => getAnnouncements(page))
        .toContainEqual(expect.stringMatching(new RegExp(`^Long rest finished for ${TEST_ACTOR_NAME}\\. 20 of 20 hit points\\.`)));
});

test("the short rest shortcut opens the rest window and reports when it finishes", async ({ page }) =>
{
    await joinAsTester(page);
    await recordAnnouncements(page);

    await page.keyboard.press("Alt+Shift+KeyN");
    const restWindow = page.locator(".application.rest");
    await expect(restWindow).toBeVisible({ timeout: 25000 });
    await expect.poll(() => restWindow.evaluate(element => element.contains(document.activeElement))).toBe(true);
    await page.keyboard.press("Enter");

    await expect.poll(() => getAnnouncements(page), { timeout: 15000 })
        .toContainEqual(expect.stringMatching(new RegExp(`^Short rest finished for ${TEST_ACTOR_NAME}\\.`)));
});
