// Extra Attack, bonus-action attacks, Sneak Attack, and the attack shortcut's weapon picker.
const { test, expect, TEST_ACTOR_NAME } = require("./support/fixtures");
const { openGmAndTester } = require("./support/session");
const { getAnnouncements } = require("./support/announcements");
const { startCombatWithTesterFirst, endAllCombats } = require("./support/combat");
const { setTokenHp, getTokenHp, setGoblinArmorClass, restoreGoblinArmorClass, addTesterItems, removeTesterItems, getLastRollTotal, getLastAttackActivityId } = require("./support/world");
const { expectTargetPickerReady, getWeaponPicker, rollNormalWithEnter, makeMissedAttack, finishMissedAttack } = require("./support/flows");

const EXTRA_ATTACK = { name: "Extra Attack", type: "feat", system: { identifier: "extra-attack" } };

const meleeAttackActivity = { _id: "dnd5eactivity000", type: "attack", attack: { type: { value: "melee", classification: "weapon" } }, damage: { includeBase: true, parts: [] } };

// A finesse dagger with one melee attack.
const testDagger = (name, extra = {}) => ({
    name,
    type: "weapon",
    system: {
        type: { value: "simpleM", baseItem: "dagger" },
        equipped: true,
        damage: { base: { number: 1, denomination: 4, types: ["piercing"] } },
        activities: { dnd5eactivity000: meleeAttackActivity },
        ...extra,
    },
});

// Built like the Player's Handbook Psychic Blade: a main attack and a bonus-action attack.
const TEST_PSYCHIC_BLADE = {
    name: "Test Psychic Blade",
    type: "weapon",
    system: {
        type: { value: "simpleM", baseItem: "" },
        properties: ["fin", "thr"],
        equipped: true,
        damage: { base: { number: 1, denomination: 6, types: ["psychic"] } },
        activities: {
            dnd5eactivity000: { ...meleeAttackActivity, activation: { type: "action" } },
            dnd5eactivity001: {
                _id: "dnd5eactivity001", type: "attack", name: "Bonus Attack", activation: { type: "bonus" },
                attack: { type: { value: "melee", classification: "weapon" } },
                damage: { includeBase: false, parts: [{ number: 1, denomination: 4, types: ["psychic"] }] },
            },
        },
    },
};

test("Extra Attack offers a second attack on the player's turn, then stops", async ({ page, browser }) =>
{
    const { gmContext, gmPage } = await openGmAndTester(page, browser);
    // Armor Class 0 makes any total a hit.
    const savedArmorClass = await setGoblinArmorClass(gmPage, 0);
    const startingHp = 50;
    await setTokenHp(gmPage, "Test Goblin", startingHp, startingHp);
    const itemIds = await addTesterItems(gmPage, [EXTRA_ATTACK]);

    try
    {
        // First attack hits, and the offer comes once the GM has applied the damage.
        await startCombatWithTesterFirst(gmPage);
        const weaponPicker = getWeaponPicker(page);
        await expect(weaponPicker).toBeVisible({ timeout: 25000 });
        await weaponPicker.locator('button[type="submit"]').click();
        const targetPicker = await expectTargetPickerReady(page);
        await targetPicker.locator('button[type="submit"]').click();
        await rollNormalWithEnter(page);
        const result = page.locator(".fn-attack-result");
        await expect(result.locator(".window-title")).toHaveText("Attack Hit", { timeout: 25000 });
        await page.keyboard.press("Enter");
        const damageNormal = page.locator(".application.roll-configuration").getByRole("button", { name: /normal/i });
        await expect(damageNormal).toBeVisible({ timeout: 25000 });
        await damageNormal.click();
        await expect.poll(() => getTokenHp(gmPage, "Test Goblin"), { timeout: 15000 }).toBeLessThan(startingHp);

        // Second attack misses.
        await setGoblinArmorClass(gmPage, 99);

        const prompt = page.locator(".fn-attack-again");
        await expect(prompt.locator(".window-title")).toHaveText("Attack 2 of 2", { timeout: 25000 });
        await expect(prompt.getByRole("button", { name: "Attack Again" })).toBeFocused();
        await page.keyboard.press("Enter");

        await expect(page.locator(".fn-weapon-picker")).toHaveAttribute("aria-label", `Attack 2 of 2. Choose weapon for ${TEST_ACTOR_NAME}`, { timeout: 25000 });
        await makeMissedAttack(page);

        await expect.poll(() => getAnnouncements(page), { timeout: 15000 }).toContain("All 2 attacks made.");
        await page.waitForTimeout(1000);
        await expect(page.locator(".fn-attack-again")).toHaveCount(0);
    }
    finally
    {
        await endAllCombats(gmPage).catch(() => undefined);
        await removeTesterItems(gmPage, itemIds).catch(() => undefined);
        await restoreGoblinArmorClass(gmPage, savedArmorClass).catch(() => undefined);
        await setTokenHp(gmPage, "Test Goblin", startingHp, startingHp).catch(() => undefined);
        await gmContext.close();
    }
});

test("a character without Extra Attack is not offered a second attack", async ({ page, browser }) =>
{
    const { gmContext, gmPage } = await openGmAndTester(page, browser);
    const savedArmorClass = await setGoblinArmorClass(gmPage, 99);

    try
    {
        await startCombatWithTesterFirst(gmPage);
        await makeMissedAttack(page);
        await page.waitForTimeout(1500);
        await expect(page.locator(".fn-attack-again")).toHaveCount(0);
    }
    finally
    {
        await endAllCombats(gmPage).catch(() => undefined);
        await restoreGoblinArmorClass(gmPage, savedArmorClass).catch(() => undefined);
        await gmContext.close();
    }
});

test("the attack shortcut adds Sneak Attack dice to a finesse hit with advantage", async ({ page, browser }) =>
{
    const { gmContext, gmPage } = await openGmAndTester(page, browser);
    const savedArmorClass = await setGoblinArmorClass(gmPage, 0);
    const startingHp = 50;
    await setTokenHp(gmPage, "Test Goblin", startingHp, startingHp);
    const itemIds = await addTesterItems(gmPage, [
        { name: "Sneak Attack", type: "feat", system: { identifier: "sneak-attack" } },
        { name: "Rogue", type: "class", system: { identifier: "rogue", levels: 1 } },
        testDagger("Test Dagger", { properties: ["fin", "lgt", "thr"] }),
    ]);

    try
    {
        await page.keyboard.press("Alt+Shift+KeyX");
        const weaponPicker = getWeaponPicker(page);
        await expect(weaponPicker).toBeVisible({ timeout: 25000 });
        await weaponPicker.getByRole("radio", { name: /^Test Dagger/ }).check();
        await weaponPicker.locator('button[type="submit"]').click();

        const targetPicker = await expectTargetPickerReady(page);
        await targetPicker.locator('button[type="submit"]').click();
        await page.locator(".application.roll-configuration").getByRole("button", { name: "Advantage", exact: true }).click({ timeout: 25000 });

        const result = page.locator(".fn-attack-result");
        await expect(result.locator(".window-title")).toHaveText("Attack Hit", { timeout: 25000 });
        const sneakAttack = result.getByRole("checkbox", { name: /^Add Sneak Attack, 1d6\. You had advantage\./ });
        await expect(sneakAttack).toBeChecked();
        await expect(result.getByRole("button", { name: "Roll Damage" })).toBeFocused();
        await page.keyboard.press("Enter");

        const damageNormal = page.locator(".application.roll-configuration").getByRole("button", { name: /normal/i });
        await expect(damageNormal).toBeVisible({ timeout: 25000 });
        await damageNormal.click();

        await expect.poll(() => page.evaluate(() =>
            game.messages.contents.findLast(message => message.type === "damage")?.rolls?.[0]?.formula ?? ""), { timeout: 15000 })
            .toMatch(/1d4.*1d6/);
        const damage = await getLastRollTotal(page, "damage");
        await expect.poll(() => getTokenHp(gmPage, "Test Goblin"), { timeout: 15000 }).toBe(startingHp - damage);
    }
    finally
    {
        await removeTesterItems(gmPage, itemIds).catch(() => undefined);
        await restoreGoblinArmorClass(gmPage, savedArmorClass).catch(() => undefined);
        await setTokenHp(gmPage, "Test Goblin", startingHp, startingHp).catch(() => undefined);
        await gmContext.close();
    }
});

test("a weapon with a bonus-action attack offers it after the Attack action's attacks", async ({ page, browser }) =>
{
    const { gmContext, gmPage } = await openGmAndTester(page, browser);
    const savedArmorClass = await setGoblinArmorClass(gmPage, 99);
    const itemIds = await addTesterItems(gmPage, [EXTRA_ATTACK, TEST_PSYCHIC_BLADE]);

    try
    {
        await startCombatWithTesterFirst(gmPage);
        await makeMissedAttack(page, "Test Psychic Blade");
        expect(await getLastAttackActivityId(page)).toBe("dnd5eactivity000");

        // Extra Attack comes first, with the blade still selected.
        const prompt = page.locator(".fn-attack-again");
        await expect(prompt.locator(".window-title")).toHaveText("Attack 2 of 2", { timeout: 25000 });
        await page.keyboard.press("Enter");
        await expect(page.locator(".fn-weapon-picker").getByRole("radio", { name: /^Test Psychic Blade/ })).toBeChecked({ timeout: 25000 });
        await makeMissedAttack(page);

        // Then the bonus-action attack.
        await expect(prompt.locator(".window-title")).toHaveText("Bonus Action Attack", { timeout: 25000 });
        await expect(prompt.locator("p")).toHaveText(`${TEST_ACTOR_NAME} can use a bonus action for Test Psychic Blade: Bonus Attack. Make it?`);
        await expect(prompt.getByRole("button", { name: "Bonus Attack" })).toBeFocused();
        await page.keyboard.press("Enter");
        await finishMissedAttack(page);
        expect(await getLastAttackActivityId(page)).toBe("dnd5eactivity001");

        // Nothing more this turn.
        await page.waitForTimeout(1500);
        await expect(page.locator(".fn-attack-again")).toHaveCount(0);
    }
    finally
    {
        await endAllCombats(gmPage).catch(() => undefined);
        await removeTesterItems(gmPage, itemIds).catch(() => undefined);
        await restoreGoblinArmorClass(gmPage, savedArmorClass).catch(() => undefined);
        await gmContext.close();
    }
});

test("skipping the bonus-action attack ends the turn's attacks", async ({ page, browser }) =>
{
    const { gmContext, gmPage } = await openGmAndTester(page, browser);
    const savedArmorClass = await setGoblinArmorClass(gmPage, 99);
    const itemIds = await addTesterItems(gmPage, [TEST_PSYCHIC_BLADE]);

    try
    {
        await startCombatWithTesterFirst(gmPage);
        await makeMissedAttack(page, "Test Psychic Blade");

        const prompt = page.locator(".fn-attack-again");
        await expect(prompt.locator(".window-title")).toHaveText("Bonus Action Attack", { timeout: 25000 });
        await page.keyboard.press("Escape");
        await expect(prompt).toHaveCount(0);
        await page.waitForTimeout(1500);
        await expect(page.locator(".fn-attack-again, .fn-target-picker")).toHaveCount(0);
        expect(await getLastAttackActivityId(page)).toBe("dnd5eactivity000");
    }
    finally
    {
        await endAllCombats(gmPage).catch(() => undefined);
        await removeTesterItems(gmPage, itemIds).catch(() => undefined);
        await restoreGoblinArmorClass(gmPage, savedArmorClass).catch(() => undefined);
        await gmContext.close();
    }
});

test("Tab and Shift+Tab stay inside the weapon picker from a Description toggle", async ({ page, browser }) =>
{
    const { gmContext, gmPage } = await openGmAndTester(page, browser);
    const itemIds = await addTesterItems(gmPage, [testDagger("Aaa Described Dagger", {
        properties: ["fin"],
        description: { value: "<p>A dagger with a description.</p>" },
    })]);
    const focusIsInPicker = () => page.evaluate(() => !!document.activeElement?.closest(".fn-weapon-picker"));

    try
    {
        await page.keyboard.press("Alt+Shift+KeyX");
        const picker = page.locator(".fn-weapon-picker");
        const firstChoice = picker.getByRole("radio", { name: /^Aaa Described Dagger/ });
        await expect(firstChoice).toBeFocused({ timeout: 25000 });

        await page.keyboard.press("Tab");
        const description = picker.locator("summary").first();
        await expect(description).toBeFocused();

        await page.keyboard.press("Tab");
        expect(await focusIsInPicker()).toBe(true);

        await description.focus();
        await page.keyboard.press("Shift+Tab");
        await expect(firstChoice).toBeFocused();

        // The window's close button sits outside the form.
        // Foundry cycles through tokens on Tab when it thinks no form field has focus.
        const getControlled = () => page.evaluate(() => canvas.tokens.controlled.map(token => token.id));
        const controlledBefore = await getControlled();
        await picker.getByRole("button", { name: "Close Window" }).focus();
        await page.keyboard.press("Tab");
        expect(await focusIsInPicker()).toBe(true);
        expect(await getControlled()).toEqual(controlledBefore);

        await page.keyboard.press("Escape");
        await expect(picker).toHaveCount(0);
    }
    finally
    {
        await removeTesterItems(gmPage, itemIds).catch(() => undefined);
        await gmContext.close();
    }
});
