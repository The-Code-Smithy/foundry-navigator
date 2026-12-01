// Which tokens the target picker offers, and which healing it covers.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { importScript, withGlobals, sceneWith, FRIENDLY, NEUTRAL, HOSTILE } = require("./helpers");

test("target candidates exclude non-enemies from attacks and defeated enemies everywhere", async () =>
{
    const { getActivityTargetCandidates } = await importScript("scripts/sheettabs/inventory-helpers.js");

    const makeToken = (name, disposition, { hp = { value: 10, max: 10 }, statuses = [], combatantDefeated = false, hidden = false, type = "npc" } = {}) => ({
        id: name,
        name,
        center: { x: 0, y: 0 },
        document: { disposition, hidden, combatant: { isDefeated: combatantDefeated } },
        actor: { id: name, type, statuses: new Set(statuses), system: { attributes: { hp } } },
    });

    const hero = makeToken("Hero", FRIENDLY, { type: "character" });
    const app = { document: { documentName: "Actor", id: "Hero" } };
    const names = candidates => candidates.map(candidate => candidate.token.name).sort();
    const candidatesOn = (canvas, options, attacker = app) => withGlobals({
        canvas,
        CONFIG: { specialStatusEffects: { DEFEATED: "dead" } },
        CONST: { TOKEN_DISPOSITIONS: { FRIENDLY, NEUTRAL, HOSTILE } },
    }, () => getActivityTargetCandidates(attacker, options));

    const crowdedScene = sceneWith([
        hero,
        makeToken("Downed Ally", FRIENDLY, { hp: { value: 0, max: 20 } }),
        makeToken("Shopkeeper", NEUTRAL),
        makeToken("Goblin", HOSTILE),
        makeToken("Zero HP Goblin", HOSTILE, { hp: { value: 0, max: 7 } }),
        makeToken("Status Dead Goblin", HOSTILE, { statuses: ["dead"] }),
        makeToken("Combat Defeated Goblin", HOSTILE, { combatantDefeated: true }),
        makeToken("No HP Tracking Construct", HOSTILE, { hp: { value: 0, max: 0 } }),
        makeToken("Hidden Goblin", HOSTILE, { hidden: true }),
    ], [hero]);

    assert.deepEqual(names(candidatesOn(crowdedScene, { enemiesOnly: true })), ["Goblin", "No HP Tracking Construct"]);
    assert.deepEqual(names(candidatesOn(crowdedScene, { preferSelf: true })), ["Downed Ally", "Goblin", "Hero", "No HP Tracking Construct", "Shopkeeper"]);
    assert.deepEqual(names(candidatesOn(crowdedScene, { preferSelf: true, excludeEnemies: true })), ["Downed Ally", "Hero", "Shopkeeper"]);

    // No token for the attacking actor on this scene.
    const withoutSource = candidatesOn(sceneWith([makeToken("Goblin", HOSTILE), makeToken("Ally", FRIENDLY)]), { enemiesOnly: true })
        .map(candidate => [candidate.token.name, candidate.disposition]);
    assert.deepEqual(withoutSource, [["Goblin", "enemy"]]);

    const allDead = candidatesOn(sceneWith([hero, makeToken("Zero HP Goblin", HOSTILE, { hp: { value: 0, max: 7 } })], [hero]), { enemiesOnly: true });
    assert.deepEqual(names(allDead), []);

    // A GM attacking from an NPC: downed PCs are dying, not dead.
    const ogre = makeToken("Ogre", HOSTILE);
    const npcAttack = candidatesOn(sceneWith([
        ogre,
        makeToken("Downed PC", FRIENDLY, { hp: { value: 0, max: 20 }, type: "character" }),
        makeToken("Dead PC", FRIENDLY, { hp: { value: 0, max: 20 }, statuses: ["dead"], type: "character" }),
    ], [ogre]), { enemiesOnly: true }, { document: { documentName: "Actor", id: "Ogre" } });
    assert.deepEqual(names(npcAttack), ["Downed PC"]);
});

test("target picker covers only single-target healing that restores real HP", async () =>
{
    const { isSingleTargetHealingActivity } = await importScript("scripts/sheettabs/inventory-helpers.js");
    const heal = ({ type = "healing", count = 1, template = "" } = {}) => ({
        type: "heal",
        healing: { types: new Set([type]) },
        target: { affects: { count }, template: { type: template } },
    });

    assert.deepEqual({
        cureWounds: isSingleTargetHealingActivity(heal()),
        stringCount: isSingleTargetHealingActivity(heal({ count: "1" })),
        massHealingWord: isSingleTargetHealingActivity(heal({ count: 6 })),
        massHeal: isSingleTargetHealingActivity(heal({ count: "" })),
        massCureWounds: isSingleTargetHealingActivity(heal({ template: "sphere" })),
        heroism: isSingleTargetHealingActivity(heal({ type: "temphp" })),
        attack: isSingleTargetHealingActivity({ type: "attack" }),
        missing: isSingleTargetHealingActivity(null),
    }, {
        cureWounds: true,
        stringCount: true,
        massHealingWord: false,
        massHeal: false,
        massCureWounds: false,
        heroism: false,
        attack: false,
        missing: false,
    });
});
