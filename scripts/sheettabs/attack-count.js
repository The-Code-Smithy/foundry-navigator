// How many attacks a character makes when taking the Attack action. dnd5e has no
// field for this, so it is read from the features that grant extra attacks.
const ATTACKS_BY_FEATURE = {
    "extra-attack": 2,
    "thirsting-blade": 2,
    "two-extra-attacks": 3,
    "three-extra-attacks": 4,
};

// For hand-made features that have no identifier.
const FEATURE_BY_NAME = {
    "extra attack": "extra-attack",
    "thirsting blade": "thirsting-blade",
    "two extra attacks": "two-extra-attacks",
    "three extra attacks": "three-extra-attacks",
};

export function getAttacksPerAttackAction(actor)
{
    let attacks = 1;

    for (const item of actor?.items ?? [])
    {
        if (item?.type !== "feat") continue;

        const feature = ATTACKS_BY_FEATURE[item.system?.identifier] ? item.system.identifier
            : FEATURE_BY_NAME[String(item.name ?? "").trim().toLowerCase()];
        let count = ATTACKS_BY_FEATURE[feature] ?? 1;

        // The 2014 Fighter has one Extra Attack feature that grows with fighter level.
        if (feature === "extra-attack")
        {
            const fighterLevel = Number(actor.classes?.fighter?.system?.levels) || 0;
            if (fighterLevel >= 20) count = 4;
            else if (fighterLevel >= 11) count = 3;
        }

        // Extra Attack from several classes does not stack, so take the largest.
        attacks = Math.max(attacks, count);
    }

    return attacks;
}
