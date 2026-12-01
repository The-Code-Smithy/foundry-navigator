// Reading and changing actors, tokens, items and rolls in the test world.
const { TEST_ACTOR_NAME } = require("./fixtures");

async function setTokenHp(page, name, value, max)
{
    await page.evaluate(async ({ name, value, max }) =>
    {
        const token = canvas.tokens.placeables.find(candidate => candidate.name === name);
        await token.actor.update({ "system.attributes.hp.max": max, "system.attributes.hp.value": value });
    }, { name, value, max });
}

async function getTokenHp(page, name)
{
    return page.evaluate(tokenName =>
        canvas.tokens.placeables.find(candidate => candidate.name === tokenName).actor.system.attributes.hp.value, name);
}

async function viewClearedArena(page)
{
    await page.evaluate(() => game.scenes.getName("Test Arena Cleared").view());
    await page.waitForFunction(() => window.canvas?.ready && window.canvas.scene?.name === "Test Arena Cleared");
}

// Every die rolls its highest face: Foundry maps a random number r to a face
// with (1 - r), so r near 0 is the top face.
async function forceHighRolls(page)
{
    await page.evaluate(() =>
    {
        globalThis.__foundryNavigatorOriginalRandomUniform ??= CONFIG.Dice.randomUniform;
        CONFIG.Dice.randomUniform = () => 1e-9;
    });
}

// Makes the player's attacks hit almost anything.
async function lowerHostileArmorClass(page)
{
    await page.evaluate(async () =>
    {
        const actor = game.user?.character
            ?? game.actors?.find(candidate => candidate?.type === "character" && candidate?.isOwner);
        if (!actor) return;

        await actor.update({
            "system.abilities.str.value": 50,
            "system.attributes.prof": 10
        });

        const firstWeapon = actor.items?.find(item => item?.type === "weapon");
        if (firstWeapon)
        {
            await firstWeapon.update({
                "system.attack.bonus": "20"
            });
        }
    });
}

// dnd5e 6 keeps a fixed Armor Class in ac.override. Returns the goblin's stored
// Armor Class data, exactly as saved, for restoreGoblinArmorClass.
const setGoblinArmorClass = (gmPage, value) => gmPage.evaluate(async armorClass =>
{
    const goblin = canvas.tokens.placeables.find(token => token.name === "Test Goblin").actor;
    const saved = foundry.utils.deepClone(goblin._source.system.attributes.ac);
    await goblin.update({ "system.attributes.ac.override": armorClass });
    return saved;
}, value);

const restoreGoblinArmorClass = (gmPage, saved) => gmPage.evaluate(async savedArmorClass =>
{
    const goblin = canvas.tokens.placeables.find(token => token.name === "Test Goblin").actor;
    await goblin.update({ "system.attributes.ac": savedArmorClass });
}, saved);

// Returns the new item ids for removeTesterItems.
const addTesterItems = (gmPage, items) => gmPage.evaluate(async ({ name, items }) =>
{
    const actor = game.actors.getName(name);
    const created = await actor.createEmbeddedDocuments("Item", items);
    return created.map(item => item.id);
}, { name: TEST_ACTOR_NAME, items });

const removeTesterItems = (gmPage, ids) => gmPage.evaluate(async ({ name, ids }) =>
{
    const actor = game.actors.getName(name);
    await actor.deleteEmbeddedDocuments("Item", ids.filter(id => actor.items.has(id)));
}, { name: TEST_ACTOR_NAME, ids });

async function getLastRollTotal(page, messageType)
{
    return page.evaluate(type =>
    {
        const message = game.messages.contents.findLast(candidate => candidate.type === type);
        return message?.rolls?.reduce((total, roll) => total + roll.total, 0) ?? null;
    }, messageType);
}

const getLastAttackActivityId = page => page.evaluate(() =>
    game.messages.contents.findLast(message => message.type === "attack")?.system?.activity?.id ?? null);

const getPotionQuantity = page => page.evaluate(() => game.user.character.items.getName("Potion of Healing").system.quantity);

const getSpellSlots = page => page.evaluate(() => game.user.character.system.spells.spell1.value);

// Names of the targets the module offers for an attack and for a consumable.
const getTargetLists = page => page.evaluate(async () =>
{
    const { getActivityTargetCandidates } = await import("/modules/foundry-navigator/scripts/sheettabs/inventory-helpers.js");
    const app = { document: game.user.character };
    const names = candidates => candidates.map(candidate => candidate.token.name).sort();
    return {
        attack: names(getActivityTargetCandidates(app, { enemiesOnly: true })),
        consumable: names(getActivityTargetCandidates(app, { preferSelf: true })),
    };
});

module.exports = {
    setTokenHp,
    getTokenHp,
    viewClearedArena,
    forceHighRolls,
    lowerHostileArmorClass,
    setGoblinArmorClass,
    restoreGoblinArmorClass,
    addTesterItems,
    removeTesterItems,
    getLastRollTotal,
    getLastAttackActivityId,
    getPotionQuantity,
    getSpellSlots,
    getTargetLists,
};
