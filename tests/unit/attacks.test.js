// Attack count and Sneak Attack rules.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { importScript, withGlobals, sceneWith, FRIENDLY, HOSTILE } = require("./helpers");

test("attack count comes from Extra Attack features and does not stack", async () =>
{
    const { getAttacksPerAttackAction } = await importScript("scripts/sheettabs/attack-count.js");
    const feat = (name, identifier = "") => ({ type: "feat", name, system: { identifier } });
    const actor = (items, fighterLevel = 0) => ({
        items,
        classes: fighterLevel ? { fighter: { system: { levels: fighterLevel } } } : {},
    });

    assert.deepEqual({
        none: getAttacksPerAttackAction(actor([feat("Rage", "rage")])),
        extraAttack: getAttacksPerAttackAction(actor([feat("Extra Attack", "extra-attack")])),
        nameOnly: getAttacksPerAttackAction(actor([feat("Extra Attack")])),
        thirstingBlade: getAttacksPerAttackAction(actor([feat("Thirsting Blade", "thirsting-blade")])),
        fighter2024: getAttacksPerAttackAction(actor([feat("Extra Attack", "extra-attack"), feat("Two Extra Attacks", "two-extra-attacks")], 11)),
        fighter2014Level11: getAttacksPerAttackAction(actor([feat("Extra Attack", "extra-attack")], 11)),
        fighter2014Level20: getAttacksPerAttackAction(actor([feat("Extra Attack", "extra-attack")], 20)),
        multiclassDoesNotStack: getAttacksPerAttackAction(actor([feat("Extra Attack", "extra-attack"), feat("Extra Attack", "extra-attack")], 5)),
        notAFeature: getAttacksPerAttackAction(actor([{ type: "weapon", name: "Extra Attack", system: {} }])),
    }, {
        none: 1,
        extraAttack: 2,
        nameOnly: 2,
        thirstingBlade: 2,
        fighter2024: 3,
        fighter2014Level11: 3,
        fighter2014Level20: 4,
        multiclassDoesNotStack: 2,
        notAFeature: 1,
    });
});

test("sneak attack is offered for finesse or ranged hits, checked only when the rules allow it", async () =>
{
    const { getSneakAttackOption } = await importScript("scripts/sheettabs/sneak-attack.js");

    const makeToken = (name, disposition, x, y, { statuses = [], hp = { value: 10, max: 10 } } = {}) => ({
        id: name, name, w: 100, h: 100, center: { x, y },
        document: { disposition, hidden: false },
        actor: { statuses: new Set(statuses), system: { attributes: { hp } } },
    });

    const rogueToken = makeToken("Rogue", FRIENDLY, 50, 50);
    const rogue = {
        items: [{ type: "feat", name: "Sneak Attack", system: { identifier: "sneak-attack" } }],
        classes: { rogue: { system: { levels: 5 } } },
        getRollData: () => ({ scale: { rogue: { "sneak-attack": { formula: "3d6" } } } }),
        getActiveTokens: () => [rogueToken],
    };
    const weapon = properties => ({ actor: rogue, item: { system: { properties: new Set(properties), type: { value: "simpleM" } } }, attack: { type: { value: "melee" } } });
    const dagger = weapon(["fin"]);
    const club = weapon([]);
    const bow = { actor: rogue, item: { system: { properties: new Set(), type: { value: "simpleR" } } }, attack: { type: { value: "ranged" } } };
    const roll = advantageMode => ({ options: { advantageMode } });
    const goblin = makeToken("Goblin", HOSTILE, 550, 50);

    // [formula, checked], or null when it isn't offered.
    const option = (placeables, activity, attackRoll) => withGlobals({
        canvas: sceneWith(placeables),
        CONFIG: { Dice: { D20Roll: { ADV_MODE: { NORMAL: 0, ADVANTAGE: 1, DISADVANTAGE: -1 } } } },
        game: { combat: null },
    }, () =>
    {
        const found = getSneakAttackOption({ activity, targetToken: goblin, attackRoll });
        return found ? [found.formula, found.eligible] : null;
    });
    const fighterAt = (x, y, options) => makeToken("Fighter", FRIENDLY, x, y, options);

    assert.deepEqual({
        alone: option([rogueToken, goblin], dagger, roll(0)),
        advantage: option([rogueToken, goblin], dagger, roll(1)),
        ranged: option([rogueToken, goblin], bow, roll(1)),
        notFinesse: option([rogueToken, goblin], club, roll(1)),
        allyAdjacent: option([rogueToken, goblin, fighterAt(450, 50)], dagger, roll(0)),
        allyButDisadvantage: option([rogueToken, goblin, fighterAt(450, 50)], dagger, roll(-1)),
        allyDiagonal: option([rogueToken, goblin, fighterAt(450, 150)], dagger, roll(0)),
        allyTwoSquaresAway: option([rogueToken, goblin, fighterAt(350, 50)], dagger, roll(0)),
        allyUnconscious: option([rogueToken, goblin, fighterAt(450, 50, { statuses: ["unconscious"] })], dagger, roll(0)),
    }, {
        alone: ["3d6", false],
        advantage: ["3d6", true],
        ranged: ["3d6", true],
        notFinesse: null,
        allyAdjacent: ["3d6", true],
        allyButDisadvantage: ["3d6", false],
        allyDiagonal: ["3d6", true],
        allyTwoSquaresAway: ["3d6", false],
        allyUnconscious: ["3d6", false],
    });
});

test("roll application helpers read Foundry roll totals defensively", async () =>
{
    const { getRollTotalValue, getTargetArmorClass } = await importScript("scripts/sheettabs/roll-application.js");

    assert.equal(getRollTotalValue({ total: 17, result: { total: 99 }, _total: 88 }), 17);
    assert.equal(getRollTotalValue({ total: undefined, result: { total: "14" }, _total: 88 }), 14);
    assert.equal(getRollTotalValue({ total: undefined, result: {}, _total: "12" }), 12);
    assert.ok(Number.isNaN(getRollTotalValue({ total: undefined, result: {}, _total: undefined })));
    assert.equal(getTargetArmorClass({ actor: { system: { attributes: { ac: { value: 16 } } } } }), 16);
    assert.equal(getTargetArmorClass({ actor: { system: { attributes: { ac: { flat: 13 } } } } }), 13);
});
