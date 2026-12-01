// Starting, inspecting and ending combats from the GM's page.
const { expect, TEST_ACTOR_NAME } = require("./fixtures");

async function startCombatWithTesterFirst(gmPage)
{
    await gmPage.evaluate(async ({ testerName }) =>
    {
        const tokens = canvas.tokens.placeables;
        const tester = tokens.find(token => token.name === testerName);
        const goblin = tokens.find(token => token.name === "Test Goblin");
        const combat = await Combat.implementation.create({ scene: canvas.scene.id, active: true });
        await combat.createEmbeddedDocuments("Combatant", [
            { tokenId: tester.id, sceneId: canvas.scene.id, actorId: tester.actor.id, initiative: 20 },
            { tokenId: goblin.id, sceneId: canvas.scene.id, actorId: goblin.actor.id, initiative: 10 },
        ]);
        await combat.startCombat();
    }, { testerName: TEST_ACTOR_NAME });
}

async function addToCombat(gmPage, tokenNames)
{
    await gmPage.evaluate(async names =>
    {
        const combat = game.combat ?? await Combat.implementation.create({ scene: canvas.scene.id, active: true });
        const tokens = canvas.tokens.placeables.filter(token => names.includes(token.name));
        await combat.createEmbeddedDocuments("Combatant", tokens.map(token => ({
            tokenId: token.id, sceneId: canvas.scene.id, actorId: token.actor.id,
        })));
    }, tokenNames);
}

const endAllCombats = page => page.evaluate(async () =>
{
    for (const combat of [...game.combats]) await combat.delete();
});

const getInitiative = (page, name) => page.evaluate(combatantName =>
    game.combat?.combatants.find(combatant => combatant.name === combatantName)?.initiative ?? null, name);

const setInitiativePrompt = (page, enabled) => page.evaluate(value =>
    game.settings.set("foundry-navigator", "promptInitiativeOnCombatJoin", value), enabled);

// The turn prompt starts 250ms after the combat update, so allow it time to appear.
async function expectNoTurnPrompt(page)
{
    await page.waitForTimeout(1500);
    await expect(page.locator(".fn-weapon-picker__form")).toHaveCount(0);
}

const countOpenActorSheets = page => page.evaluate(() => [...foundry.applications.instances.values()]
    .filter(app => app.rendered && app.document?.documentName === "Actor").length);

module.exports = {
    startCombatWithTesterFirst,
    addToCombat,
    endAllCombats,
    getInitiative,
    setInitiativePrompt,
    expectNoTurnPrompt,
    countOpenActorSheets,
};
