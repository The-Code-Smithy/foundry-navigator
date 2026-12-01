// Healing with potions and spells, on the player's own token and on a downed ally.
const { test, expect, TEST_ACTOR_NAME } = require("./support/fixtures");
const { joinAsTester, openGmPage } = require("./support/session");
const { BOTH_SHEETS } = require("./support/sheets");
const { setTokenHp, getTokenHp, getLastRollTotal, getPotionQuantity, getSpellSlots } = require("./support/world");
const { POTION, CURE_WOUNDS, useHealingItemOn } = require("./support/flows");

for (const sheetKind of BOTH_SHEETS)
{
    test(`a potion heals the player's own token${sheetKind.suffix}`, async ({ page }) =>
    {
        await joinAsTester(page);
        await setTokenHp(page, TEST_ACTOR_NAME, 5, 20);
        const startingPotions = await getPotionQuantity(page);

        const useButton = await useHealingItemOn(page, POTION, TEST_ACTOR_NAME, sheetKind);

        await expect.poll(() => getTokenHp(page, TEST_ACTOR_NAME), { timeout: 15000 }).toBeGreaterThan(5);
        const healing = await getLastRollTotal(page, "healing");
        expect(healing).toBeGreaterThan(0);
        expect(await getTokenHp(page, TEST_ACTOR_NAME)).toBe(5 + healing);
        expect(await getPotionQuantity(page)).toBe(startingPotions - 1);
        await expect(useButton).toBeFocused({ timeout: 25000 });
    });

    test(`a healing spell heals the player's own token${sheetKind.suffix}`, async ({ page }) =>
    {
        await joinAsTester(page);
        await setTokenHp(page, TEST_ACTOR_NAME, 5, 20);
        const startingSlots = await getSpellSlots(page);

        const useButton = await useHealingItemOn(page, CURE_WOUNDS, TEST_ACTOR_NAME, sheetKind);

        await expect.poll(() => getTokenHp(page, TEST_ACTOR_NAME), { timeout: 15000 }).toBeGreaterThan(5);
        const healing = await getLastRollTotal(page, "healing");
        expect(await getTokenHp(page, TEST_ACTOR_NAME)).toBe(Math.min(5 + healing, 20));
        expect(await getSpellSlots(page)).toBe(startingSlots - 1);
        await expect(useButton).toBeFocused({ timeout: 25000 });
    });
}

for (const [label, healingItem] of [["potion", POTION], ["healing spell", CURE_WOUNDS]])
{
    test(`a ${label} heals a downed ally through the connected GM`, async ({ page, browser }) =>
    {
        const { gmContext, gmPage } = await openGmPage(browser);
        const allyName = "Test Downed Ally";

        try
        {
            await setTokenHp(gmPage, allyName, 0, 50);
            await joinAsTester(page);

            const useButton = await useHealingItemOn(page, healingItem, allyName);

            await expect.poll(() => getTokenHp(gmPage, allyName), { timeout: 15000 }).toBeGreaterThan(0);
            const healing = await getLastRollTotal(page, "healing");
            expect(await getTokenHp(gmPage, allyName)).toBe(healing);
            await expect(useButton).toBeFocused({ timeout: 25000 });
        }
        finally
        {
            await setTokenHp(gmPage, allyName, 0, 7).catch(() => undefined);
            await gmContext.close();
        }
    });
}
