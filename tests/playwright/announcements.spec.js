// What the module announces for HP changes and roll history.
const { test, expect } = require("./support/fixtures");
const { joinAsTester } = require("./support/session");

test("HP announcements protect unowned target totals", async ({ page }) =>
{
    await joinAsTester(page);

    const result = await page.evaluate(() =>
    {
        const helpers = globalThis.FoundryNavigatorHp;
        if (!helpers) return null;

        const ownedActor = {
            isOwner: true,
            name: "Hero",
            system: { attributes: { hp: { value: 12, max: 20, temp: 3 } } },
        };
        const targetActor = {
            isOwner: false,
            name: "Goblin",
            system: { attributes: { hp: { value: 7, max: 15, temp: 2 } } },
        };
        const visibleTarget = {
            actor: targetActor,
            name: "Goblin Scout",
            document: { id: "visible", hidden: false },
        };
        const hiddenTarget = {
            actor: targetActor,
            name: "Hidden Goblin",
            document: { id: "hidden", hidden: true },
        };
        const player = { isGM: false };
        const previousHp = { value: 15, max: 20, temp: 0 };
        const currentHp = { value: 12, max: 20, temp: 3 };
        const targetPreviousHp = { value: 12, max: 15, temp: 0 };
        const targetCurrentHp = { value: 7, max: 15, temp: 2 };
        const ownedContext = helpers.getHpAnnouncementContext(ownedActor, [], player);
        const targetContext = helpers.getHpAnnouncementContext(targetActor, [visibleTarget], player);

        return {
            ownedContext,
            targetContext,
            hiddenContext: helpers.getHpAnnouncementContext(targetActor, [hiddenTarget], player),
            untargetedContext: helpers.getHpAnnouncementContext(targetActor, [], player),
            ownedAnnouncement: helpers.getHpChangeAnnouncement(ownedActor, previousHp, currentHp, ownedContext),
            targetAnnouncement: helpers.getHpChangeAnnouncement(targetActor, targetPreviousHp, targetCurrentHp, targetContext),
        };
    });

    expect(result).not.toBeNull();
    expect(result.ownedContext).toEqual({
        name: "Hero",
        includeCurrentTotal: true,
        includeTemporaryHp: true,
    });
    expect(result.targetContext).toEqual({
        name: "Goblin Scout",
        includeCurrentTotal: false,
        includeTemporaryHp: false,
    });
    expect(result.hiddenContext).toBeNull();
    expect(result.untargetedContext).toBeNull();
    expect(result.ownedAnnouncement).toBe(
        "Hero takes 3 damage. Hero gains 3 temporary hit points. HP 12 of 20. 3 temporary HP."
    );
    expect(result.targetAnnouncement).toBe("Goblin Scout takes 5 damage.");
});

test("structured roll history narrates matching attack and damage cards", async ({ page }) =>
{
    await joinAsTester(page);

    const result = await page.evaluate(() =>
    {
        const helpers = globalThis.FoundryNavigatorRollHistory;
        if (!helpers) return null;

        const createRoot = (html) =>
        {
            const root = document.createElement("div");
            root.innerHTML = html;
            return root;
        };

        const attackRoot = createRoot(`
            <div class="dice-flavor">Dagger Melee Attack • Melee Weapon</div>
            <div class="dice-formula">1d20 + 2 + 2</div>
            <div class="dice-total">22</div>
        `);
        const damageRoot = createRoot(`
            <div class="dice-flavor">Dagger Damage Roll</div>
            <div class="dice-formula">1d4 + 2</div>
            <div class="dice-total">4</div>
            <ol class="targets">
                <li>
                    <strong>Tester the Barbarian</strong>
                    <span class="value">-2</span>
                </li>
            </ol>
        `);
        const baseMessage = {
            speaker: { alias: "Goblin Minion" },
            visible: true,
            isContentVisible: true,
        };
        const attack = helpers.getRollEntryFromMessage({
            ...baseMessage,
            id: "attack",
            timestamp: 1,
            flavor: "Dagger Melee Attack • Melee Weapon",
            rolls: [{ total: 22, formula: "1d20 + 2 + 2" }],
        }, attackRoot);
        const damage = helpers.getRollEntryFromMessage({
            ...baseMessage,
            id: "damage",
            timestamp: 2,
            flavor: "Dagger Damage Roll",
            rolls: [{ total: 4, formula: "1d4 + 2" }],
        }, damageRoot);

        attack.damageApplications = damage.damageApplications;
        attack.damageTotal = damage.totals[0];
        attack.damageFormula = damage.formula;
        attack.targets = damage.damageApplications.map(application => application.target);

        return {
            attack,
            damage,
            narration: helpers.getStructuredRollNarration(attack, 0),
        };
    });

    expect(result).not.toBeNull();
    expect(result.attack.item).toBe("Dagger");
    expect(result.attack.kind).toBe("attack");
    expect(result.damage.kind).toBe("damage");
    expect(result.damage.damageApplications).toEqual([
        { target: "Tester the Barbarian", amount: 2 },
    ]);
    expect(result.narration).toBe(
        "Most recent roll: Goblin Minion attacked Tester the Barbarian with Dagger. Rolled 22. Tester the Barbarian took 2 damage."
    );
});
