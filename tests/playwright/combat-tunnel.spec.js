// The combat tunnel: weapon and target pickers, focus through the attack, and damage applied by the GM.
const { test, expect, TEST_ACTOR_NAME } = require("./support/fixtures");
const { joinAsTester, openGmPage, openGmAndTester } = require("./support/session");
const { recordAnnouncements, recordTurnAlerts, getTurnAlerts, expectNoEnemiesAnnounced } = require("./support/announcements");
const { startCombatWithTesterFirst, addToCombat, endAllCombats, setInitiativePrompt, expectNoTurnPrompt, countOpenActorSheets } = require("./support/combat");
const { SHEETS, BOTH_SHEETS, setCharacterSheetClass, openSheetTab } = require("./support/sheets");
const { setTokenHp, getTokenHp, viewClearedArena, forceHighRolls, lowerHostileArmorClass, getLastRollTotal, getTargetLists } = require("./support/world");
const { expectFocusInside, expectTargetPickerReady, getWeaponPicker, chooseNormalRoll, attackGoblinFromSheet, POTION, closeItemUseWindows } = require("./support/flows");

test("combat turn weapon picker preselects the first equipped weapon before targeting", async ({ page }) =>
{
    await joinAsTester(page);
    await setCharacterSheetClass(page, TEST_ACTOR_NAME, SHEETS.tidy.sheetClass);

    const actionNames = await page.evaluate(async (actorName) =>
    {
        const actor = game.user?.character
            ?? game.actors?.find(candidate => candidate?.type === "character" && candidate?.name === actorName)
            ?? game.actors?.find(candidate => candidate?.type === "character" && candidate?.isOwner);

        actor.sheet?.render?.(true);

        globalThis.__fnCombatWeaponPromptPromise = globalThis.FoundryNavigatorCombatTunnel.promptCombatTurnWeaponSelection(
            actor.sheet,
            actor
        );

        return (actor.items?.contents ?? [])
            .filter(item =>
            {
                const weaponType = item?.system?.type?.value ?? item?.system?.type ?? "";
                const isMeleeOrRangedWeapon = /(?:M|R)$/.test(weaponType) || weaponType === "natural";
                return item?.type === "weapon" && item?.system?.equipped === true && isMeleeOrRangedWeapon;
            })
            .filter(item =>
            {
                const attackActivity = item?.system?.activities
                    ?.filter?.(activity => activity?.type === "attack" && activity?.canUse)
                    ?.[0];
                const usableActivity = item?.system?.activities
                    ?.filter?.(activity => activity?.canUse)
                    ?.[0];
                return !!attackActivity?.rollAttack || !!usableActivity?.use;
            })
            .sort((left, right) =>
                (left.name ?? "").localeCompare(right.name ?? ""))
            .map(item => item.name);
    }, TEST_ACTOR_NAME);

    expect(actionNames.length).toBeGreaterThan(0);

    const weaponPicker = getWeaponPicker(page);
    await expectFocusInside(page, weaponPicker);
    await expect(page.getByRole("heading", { name: "Choose Weapon" })).toBeVisible({ timeout: 25000 });

    const firstWeaponChoice = weaponPicker.locator('input[name="fn-combat-action-choice"]').first();
    await expect(firstWeaponChoice).toBeVisible({ timeout: 25000 });
    await expect(firstWeaponChoice).toBeFocused({ timeout: 25000 });
    await expect(firstWeaponChoice).toBeChecked();
    await expect(firstWeaponChoice).toHaveAttribute("aria-label", new RegExp(actionNames[0], "i"));

    await expect(weaponPicker.locator('input[name="fn-combat-action-choice"]')).toHaveCount(actionNames.length);
    await weaponPicker.locator('button[type="submit"]').click();

    const targetPicker = await expectTargetPickerReady(page);
    await targetPicker.locator('[data-action="cancel"]').click();

    const promptResult = await page.evaluate(async () => globalThis.__fnCombatWeaponPromptPromise);
    expect(promptResult).toBe(false);
});

test("combat tunnel keeps focus anchored through targeting and damage flow", async ({ page }) =>
{
    await joinAsTester(page);
    await forceHighRolls(page);
    await lowerHostileArmorClass(page);

    const sheet = await openSheetTab(page, SHEETS.tidy, /^Inventory$/i);

    const firstVisibleWeaponRow = sheet.locator('[data-tidy-section-key="weapon"] .tidy-table-row-container').filter({ visible: true }).first();
    await expect(firstVisibleWeaponRow).toBeVisible({ timeout: 25000 });

    const firstWeaponUseButton = firstVisibleWeaponRow.locator('.tidy-table-row-use-button');
    await expect(firstWeaponUseButton).toBeVisible({ timeout: 25000 });
    await firstWeaponUseButton.focus();
    await expect(firstWeaponUseButton).toBeFocused();

    await page.keyboard.down("Enter");

    const targetPicker = await expectTargetPickerReady(page);
    await page.keyboard.up("Enter");

    const confirmTargetButton = targetPicker.locator('button[type="submit"], .dialog-buttons button').last();
    await expect(confirmTargetButton).toBeVisible({ timeout: 25000 });
    await confirmTargetButton.click();

    const attackRollDialog = page.locator('[role="dialog"]:visible, dialog:visible').filter({ has: page.getByRole("button", { name: /Normal/i }) }).last();
    await expectFocusInside(page, attackRollDialog);
    await chooseNormalRoll(page);

    let focusReturnedAfterAttack = false;
    try
    {
        await expect(firstWeaponUseButton).toBeFocused({ timeout: 3000 });
        focusReturnedAfterAttack = true;
    }
    catch (error)
    {
        focusReturnedAfterAttack = false;
    }

    if (!focusReturnedAfterAttack)
    {
        const damageButton = page.getByRole("button", { name: /damage/i }).filter({ visible: true }).last();
        await expect(damageButton).toBeVisible({ timeout: 25000 });
        await damageButton.click();

        const damageNormalButton = page.getByRole("button", { name: /Normal/i }).filter({ visible: true }).last();
        await expect(damageNormalButton).toBeVisible({ timeout: 25000 });
        await expect(damageNormalButton).toBeFocused({ timeout: 25000 });
        await damageNormalButton.click();
    }

    await page.waitForFunction(() =>
    {
        const activeElement = document.activeElement;
        return activeElement instanceof HTMLElement
            && activeElement.classList.contains("tidy-table-row-use-button");
    }, null, { timeout: 25000 });
});

test("target lists on the seeded scene match the real tokens", async ({ page }) =>
{
    await joinAsTester(page);
    const result = await getTargetLists(page);

    expect(result.attack).toEqual(["Test Goblin"]);
    expect(result.consumable).toEqual([
        "Test Ally",
        "Test Commoner",
        "Test Downed Ally",
        "Test Goblin",
        "Tester The Brave",
    ]);
});

test("during combat, target lists offer only enemies in the combat tracker", async ({ page, browser }) =>
{
    const { gmContext, gmPage } = await openGmAndTester(page, browser);

    try
    {
        await setInitiativePrompt(page, false);

        // The goblin is on the map but not in the fight.
        await addToCombat(gmPage, [TEST_ACTOR_NAME]);
        await expect.poll(() => page.evaluate(() => game.combat?.combatants.size ?? 0)).toBe(1);
        const heroOnly = await getTargetLists(page);
        expect(heroOnly.attack).toEqual([]);
        expect(heroOnly.consumable).not.toContain("Test Goblin");
        expect(heroOnly.consumable).toEqual(expect.arrayContaining(["Test Ally", "Tester The Brave"]));

        await addToCombat(gmPage, ["Test Goblin"]);
        await expect.poll(() => page.evaluate(() => game.combat?.combatants.size ?? 0)).toBe(2);
        expect((await getTargetLists(page)).attack).toEqual(["Test Goblin"]);
    }
    finally
    {
        await setInitiativePrompt(page, true).catch(() => undefined);
        await endAllCombats(gmPage).catch(() => undefined);
        await gmContext.close();
    }
});

test("sheet attacks announce when no living enemies remain", async ({ page }) =>
{
    await joinAsTester(page);
    await viewClearedArena(page);

    const sheet = await openSheetTab(page, SHEETS.tidy, /^Inventory$/i);
    const useButton = sheet.locator('[data-tidy-section-key="weapon"] .tidy-table-row-container')
        .filter({ visible: true }).first().locator(".tidy-table-row-use-button");
    await useButton.focus();
    await expect(useButton).toBeFocused();

    await recordAnnouncements(page);
    await page.keyboard.press("Enter");
    await expectNoEnemiesAnnounced(page);
});

test("combat turn attacks announce when no living enemies remain", async ({ page }) =>
{
    await joinAsTester(page);
    await viewClearedArena(page);
    await setCharacterSheetClass(page, TEST_ACTOR_NAME, SHEETS.tidy.sheetClass);

    await recordAnnouncements(page);
    await page.evaluate(() =>
    {
        const actor = game.user.character;
        void globalThis.FoundryNavigatorCombatTunnel.promptCombatTurnWeaponSelection(actor.sheet, actor);
    });

    const weaponPicker = getWeaponPicker(page);
    await expectFocusInside(page, weaponPicker);
    await weaponPicker.locator('button[type="submit"]').click();

    await expectNoEnemiesAnnounced(page);
});

for (const sheetKind of BOTH_SHEETS)
{
    test(`a full keyboard attack damages an unowned token through the connected GM${sheetKind.suffix}`, async ({ page, browser }) =>
    {
        const { gmContext, gmPage } = await openGmPage(browser);
        const startingHp = 50;

        try
        {
            await setTokenHp(gmPage, "Test Goblin", startingHp, startingHp);
            await joinAsTester(page);

            const useButton = await attackGoblinFromSheet(page, sheetKind);

            await expect.poll(() => getTokenHp(gmPage, "Test Goblin"), { timeout: 15000 }).toBeLessThan(startingHp);

            const damage = await getLastRollTotal(page, "damage");
            expect(damage).toBeGreaterThan(0);
            expect(await getTokenHp(gmPage, "Test Goblin")).toBe(startingHp - damage);
            await expect(useButton).toBeFocused({ timeout: 25000 });
        }
        finally
        {
            await setTokenHp(gmPage, "Test Goblin", 7, 7).catch(() => undefined);
            await gmContext.close();
        }
    });
}

test("combat turn prompts and alerts reach only the player whose turn it is", async ({ page, browser }) =>
{
    const { gmContext, gmPage } = await openGmPage(browser);

    try
    {
        await joinAsTester(page);
        await recordTurnAlerts(gmPage);
        await recordTurnAlerts(page);

        await startCombatWithTesterFirst(gmPage);

        await expect(getWeaponPicker(page)).toBeVisible({ timeout: 25000 });
        await expectNoTurnPrompt(gmPage);
        expect(await countOpenActorSheets(gmPage)).toBe(0);
        await expect.poll(() => getTurnAlerts(page)).toHaveLength(1);
        expect((await getTurnAlerts(page))[0]).toMatch(/^It is your turn/);
        expect(await getTurnAlerts(gmPage)).toEqual([]);

        await page.locator('[data-action="cancel"]').filter({ visible: true }).last().click();
        await expect(page.locator(".fn-weapon-picker__form")).toHaveCount(0);

        await gmPage.evaluate(() => game.combat.nextTurn());
        await expectNoTurnPrompt(page);
        await expectNoTurnPrompt(gmPage);
        expect(await countOpenActorSheets(gmPage)).toBe(0);
        expect(await getTurnAlerts(page)).toHaveLength(1);
        expect(await getTurnAlerts(gmPage)).toEqual([]);
    }
    finally
    {
        await gmPage.evaluate(() => game.combat?.delete()).catch(() => undefined);
        await gmContext.close();
    }
});

test("a hit with no GM connected tells the player damage was not applied", async ({ page }) =>
{
    const message = "Damage was not applied to Test Goblin. Ask your GM to apply it.";

    await joinAsTester(page);
    await recordAnnouncements(page);
    const startingHp = await getTokenHp(page, "Test Goblin");

    const useButton = await attackGoblinFromSheet(page);

    await expect.poll(() => page.evaluate(() => globalThis.__fnAnnouncements), { timeout: 15000 })
        .toContainEqual({ level: "assertive", text: message });
    await expect(page.locator("#notifications").getByText(message)).toBeVisible();
    await expect(useButton).toBeFocused({ timeout: 25000 });
    expect(await getTokenHp(page, "Test Goblin")).toBe(startingHp);
});

for (const sheetKind of BOTH_SHEETS)
{
    test(`mouse clicks open the target picker only when the player turns it on${sheetKind.suffix}`, async ({ page }) =>
    {
        await joinAsTester(page);
        const sheet = await openSheetTab(page, sheetKind, /^Inventory$/i);
        const useButton = sheetKind.useControl(sheet, POTION.itemName);
        const targetPicker = page.locator(".fn-target-picker__form");

        // Off by default: a mouse click goes to the normal dnd5e flow.
        expect(await page.evaluate(() => game.settings.get("foundry-navigator", "useTargetPickerForMouseClicks"))).toBe(false);
        await useButton.click();
        await page.waitForTimeout(1500);
        await expect(targetPicker).toHaveCount(0);
        await closeItemUseWindows(page);

        await page.evaluate(() => game.settings.set("foundry-navigator", "useTargetPickerForMouseClicks", true));
        await useButton.click();
        await expectTargetPickerReady(page);
        await page.locator('[data-action="cancel"]').filter({ visible: true }).last().click();
        await expect(targetPicker).toHaveCount(0);
        await closeItemUseWindows(page);
    });
}
