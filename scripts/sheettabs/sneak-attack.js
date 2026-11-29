// Sneak Attack: once per turn, extra damage on a hit with a finesse or ranged weapon,
// when the attack had advantage, or when an ally who isn't incapacitated is next to
// the target and the attack didn't have disadvantage.

const INCAPACITATING_STATUSES = ["incapacitated", "paralyzed", "petrified", "stunned", "unconscious", "dead"];

function findSneakAttackFeature(actor)
{
    return actor?.items?.find?.(item => item?.type === "feat"
        && (item.system?.identifier === "sneak-attack" || /^sneak attack$/i.test(String(item.name ?? "").trim()))) ?? null;
}

// The dice from the rogue's Sneak Attack scale, or the standard table from rogue level.
export function getSneakAttackFormula(actor)
{
    if (!findSneakAttackFeature(actor)) return null;

    const scale = actor.getRollData?.()?.scale?.rogue?.["sneak-attack"];
    const scaleFormula = scale?.formula ?? (typeof scale === "string" ? scale : null);
    if (scaleFormula) return scaleFormula;

    const rogueLevel = Number(actor.classes?.rogue?.system?.levels) || 0;
    return rogueLevel > 0 ? `${Math.ceil(rogueLevel / 2)}d6` : null;
}

export function isSneakAttackWeapon(activity)
{
    const item = activity?.item;
    if (item?.system?.properties?.has?.("fin")) return true;
    if (activity?.attack?.type?.value === "ranged") return true;
    return /R$/.test(String(item?.system?.type?.value ?? ""));
}

function isIncapacitated(token)
{
    const actor = token?.actor;
    if (INCAPACITATING_STATUSES.some(status => actor?.statuses?.has?.(status))) return true;
    const hp = actor?.system?.attributes?.hp;
    return Number(hp?.max) > 0 && Number(hp?.value) <= 0;
}

// Distance between the nearest edges of two tokens, in feet, counting diagonals as
// one square, as dnd5e does by default.
function getEdgeDistance(left, right)
{
    const gridSize = canvas?.grid?.size || 100;
    const gridDistance = canvas?.scene?.grid?.distance || 5;
    const gapX = Math.max(0, Math.abs(left.center.x - right.center.x) - (left.w + right.w) / 2);
    const gapY = Math.max(0, Math.abs(left.center.y - right.center.y) - (left.h + right.h) / 2);
    return (Math.round(Math.max(gapX, gapY) / gridSize) + 1) * gridDistance;
}

function findAllyNextToTarget(sourceToken, targetToken)
{
    const disposition = sourceToken?.document?.disposition;
    if (!targetToken || disposition === undefined) return null;

    return canvas?.tokens?.placeables?.find(token =>
        token !== sourceToken
        && token !== targetToken
        && token.id !== sourceToken.id
        && token.actor
        && !token.document?.hidden
        && token.document?.disposition === disposition
        && !isIncapacitated(token)
        && getEdgeDistance(token, targetToken) <= 5) ?? null;
}

function getTurnKey()
{
    const combat = globalThis.game?.combat;
    return combat?.started ? `${combat.id}:${combat.round}:${combat.turn}` : null;
}

let sneakAttackUsedKey = null;

export function markSneakAttackUsed()
{
    sneakAttackUsedKey = getTurnKey();
}

// What the hit window offers, or null when Sneak Attack doesn't apply to this attack.
export function getSneakAttackOption({ activity, targetToken, attackRoll })
{
    const actor = activity?.actor ?? activity?.item?.actor;
    const formula = getSneakAttackFormula(actor);
    if (!formula || !isSneakAttackWeapon(activity)) return null;

    const turnKey = getTurnKey();
    if (turnKey && sneakAttackUsedKey === turnKey) return null;

    const modes = CONFIG?.Dice?.D20Roll?.ADV_MODE ?? { ADVANTAGE: 1, DISADVANTAGE: -1 };
    const advantageMode = attackRoll?.options?.advantageMode;
    if (advantageMode === modes.ADVANTAGE) return { formula, eligible: true, reason: "You had advantage." };
    if (advantageMode === modes.DISADVANTAGE)
    {
        return { formula, eligible: false, reason: "You had disadvantage, so it normally doesn't apply." };
    }

    const sourceToken = actor?.getActiveTokens?.()?.[0] ?? null;
    const ally = findAllyNextToTarget(sourceToken, targetToken);
    if (ally) return { formula, eligible: true, reason: `${ally.name} is next to the target.` };

    return { formula, eligible: false, reason: "No advantage and no ally next to the target, so it normally doesn't apply." };
}

// Adds the Sneak Attack dice to the weapon's own damage roll, so they share its
// damage type and are doubled on a critical hit.
export function addSneakAttackToNextDamageRoll(activity, formula)
{
    const hookId = Hooks.on("dnd5e.preRollDamageV2", config =>
    {
        if (config?.subject !== activity) return;
        Hooks.off("dnd5e.preRollDamageV2", hookId);
        config.rolls?.[0]?.parts?.push(formula);
    });
    return () => Hooks.off("dnd5e.preRollDamageV2", hookId);
}
