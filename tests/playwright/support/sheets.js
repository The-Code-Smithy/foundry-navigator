// Opening the player's character sheet on Tidy 5e or the default dnd5e sheet.
const { expect, TEST_ACTOR_NAME } = require("./fixtures");

// Each sheet marks an item's use control differently.
const SHEETS = {
    tidy: {
        suffix: "",
        sheetClass: "dnd5e.Tidy5eCharacterSheetQuadrone",
        useControl: (sheet, itemName) => sheet.locator(".tidy-table-row-container").filter({ hasText: itemName })
            .filter({ visible: true }).first().locator(".tidy-table-row-use-button"),
    },
    default: {
        suffix: " on the default sheet",
        sheetClass: "dnd5e.CharacterActorSheet",
        useControl: (sheet, itemName) => sheet.locator("li.item[data-item-id]").filter({ hasText: itemName })
            .filter({ visible: true }).first().locator(".item-name[data-action='use']"),
    },
};

const BOTH_SHEETS = [SHEETS.tidy, SHEETS.default];

async function openCharacterSheet(page, actorName = TEST_ACTOR_NAME)
{
    const actorId = await page.evaluate((name) =>
    {
        const actor = game.user?.character
            ?? game.actors?.find(candidate => candidate?.type === "character" && candidate?.name === name)
            ?? game.actors?.find(candidate => candidate?.type === "character" && candidate?.isOwner);
        if (!actor?.id)
        {
            return null;
        }

        actor.sheet?.render?.(true);
        return actor.id;
    }, actorName);

    expect(actorId).toBeTruthy();

    await page.waitForFunction((name) =>
    {
        const actor = game.user?.character
            ?? game.actors?.find(candidate => candidate?.type === "character" && candidate?.name === name)
            ?? game.actors?.find(candidate => candidate?.type === "character" && candidate?.isOwner);
        return Boolean(game.ready && actor?.sheet?.rendered);
    }, actorName, { timeout: 25000 });

    const sheetSelector = `.application.sheet.actor.character[id$="Actor-${actorId}"]`;
    await page.waitForFunction((selector) =>
    {
        return Array.from(document.querySelectorAll(selector)).some(element => element.offsetParent);
    }, sheetSelector, { timeout: 25000 });

    const sheet = page.locator(sheetSelector).filter({ visible: true }).last();
    await expect(sheet).toBeVisible({ timeout: 25000 });
    await expect(sheet).toHaveClass(/sheet/);
    await expect(sheet).toHaveClass(/actor/);
    await expect(sheet).toHaveClass(/character/);

    return sheet;
}

async function setCharacterSheetClass(page, actorName, sheetClass)
{
    const actorId = await page.evaluate(async ({ name, desiredSheetClass }) =>
    {
        const actor = game.user?.character
            ?? game.actors?.find(candidate => candidate?.type === "character" && candidate?.name === name)
            ?? game.actors?.find(candidate => candidate?.type === "character" && candidate?.isOwner);
        if (!actor?.id) return null;

        // Close the open sheet first: the flag swaps actor.sheet to a new, unrendered instance.
        if (actor.sheet?.rendered) await actor.sheet.close();
        await actor.setFlag("core", "sheetClass", desiredSheetClass);
        actor.sheet?.render?.(true);
        return actor.id;
    }, { name: actorName, desiredSheetClass: sheetClass });

    expect(actorId).toBeTruthy();
    return openCharacterSheet(page, actorName);
}

async function openSheetTab(page, sheetKind, tabName)
{
    const sheet = await setCharacterSheetClass(page, TEST_ACTOR_NAME, sheetKind.sheetClass);
    const tab = sheet.getByRole("tab", { name: tabName });
    await tab.click();
    await expect(tab).toHaveAttribute("aria-selected", /true/i);
    return sheet;
}

module.exports = {
    SHEETS,
    BOTH_SHEETS,
    openCharacterSheet,
    setCharacterSheetClass,
    openSheetTab,
};
