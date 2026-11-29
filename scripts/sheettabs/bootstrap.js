import
{
    FN_MODULE_ID,
    FN_MODULE_SOCKET,
    FN_SHEET_HINTS_ANNOUNCED,
    FN_SHEET_TABS_STATE,
    clearActiveActorSheet,
    debugSheetTabs,
} from "./state.js";

export function registerSheetTabBootstrap({
    focusActiveActorSheetTabFromHotkey,
    enhanceActorSheetTabs,
    handleModuleSocketMessage,
    getRollTotalValue,
    getTargetArmorClass,
    openAttackResultDialog,
    promoteConsumableTargetToRollApplication,
    handleRollDamageHook,
    registerFocusedItemUseIntercept,
    promptCombatTurnWeaponSelection,
    openActorSheetForCombatant,
    getRenderedActorSheet,
})
{
    const isNavigatorKeybindingsEnabled = () => game.settings.get(FN_MODULE_ID, "enableNavigatorKeybindings") !== false;
    const isCombatTurnWeaponSelectorEnabled = () => game.settings.get(FN_MODULE_ID, "enableCombatTurnWeaponSelector") !== false;

    Hooks.on("init", () =>
    {
        game.keybindings.register(FN_MODULE_ID, "focusCharacterSheetTabs", {
            name: "Focus Character Sheet Tabs",
            hint: "Moves focus back to the active tab button on the current character sheet. Default: Alt+Shift+H. You can change this in Configure Controls.",
            editable: [{ key: "KeyH", modifiers: ["Alt", "Shift"] }],
            onDown: () =>
            {
                if (!isNavigatorKeybindingsEnabled()) return false;
                focusActiveActorSheetTabFromHotkey(false);
                return true;
            },
        });

        game.keybindings.register(FN_MODULE_ID, "attackWithWeapon", {
            name: "Attack",
            hint: "Opens the weapon picker to make an attack, such as one granted by Action Surge, Haste, or a bonus action. Default: Alt+Shift+X.",
            editable: [{ key: "KeyX", modifiers: ["Alt", "Shift"] }],
            onDown: () =>
            {
                if (!isNavigatorKeybindingsEnabled()) return false;
                void openAttackPickerFromHotkey();
                return true;
            },
        });
    });

    // The character whose turn it is when that is yours, otherwise your selected
    // token's actor or your assigned character.
    function getAttackingActor()
    {
        const turnActor = game.combat?.started ? game.combat.combatant?.actor : null;
        if (turnActor?.isOwner && !game.user?.isGM) return turnActor;

        const controlledActor = canvas?.tokens?.controlled?.[0]?.actor;
        if (controlledActor?.isOwner) return controlledActor;
        return game.user?.character?.isOwner ? game.user.character : null;
    }

    async function openAttackPickerFromHotkey()
    {
        if (document.querySelector("dialog[open].fn-weapon-picker, dialog[open].fn-target-picker, dialog[open].fn-attack-again")) return;

        const actor = getAttackingActor();
        if (!actor)
        {
            globalThis.FoundryNavigatorAnnounce?.assertive?.("No character is available to attack with.");
            return;
        }

        const app = await getRenderedActorSheet(actor);
        if (app) await promptCombatTurnWeaponSelection(app, actor, { force: true });
    }

    Hooks.once("ready", () =>
    {
        game.socket?.on(FN_MODULE_SOCKET, handleModuleSocketMessage);
        registerFocusedItemUseIntercept?.();
        debugSheetTabs("registered module socket listener", {
            socket: FN_MODULE_SOCKET,
            userId: game.user?.id,
            isGM: game.user?.isGM,
            hasSocket: !!game.socket,
        });
    });

    Hooks.on("renderApplicationV2", (app, html) =>
    {
        enhanceActorSheetTabs(app, html);
    });

    Hooks.on("closeApplicationV2", app =>
    {
        debugSheetTabs("closeApplicationV2 received", {
            appId: app?.id,
            constructorName: app?.constructor?.name,
            documentName: app?.document?.documentName,
            actorDocumentName: app?.actor?.documentName,
            title: app?.title,
        });

        if (app !== FN_SHEET_TABS_STATE.activeApp) return;

        clearActiveActorSheet("closeApplicationV2");
        FN_SHEET_HINTS_ANNOUNCED.delete(app?.id);
    });

    Hooks.on("updateCombat", (combat, changed) =>
    {
        if (!isCombatTurnWeaponSelectorEnabled()) return;
        if (!("turn" in changed) && !("round" in changed)) return;
        // The GM owns every combatant, so the ownership check below can't exclude them.
        if (game.user?.isGM) return;

        const combatant = combat.combatant;
        const canControlCombatant =
            combatant?.isOwner
            || combatant?.actor?.isOwner
            || combatant?.token?.isOwner
            || combatant?.token?.actor?.isOwner;
        if (!canControlCombatant) return;

        const key = `${combat.id ?? ""}:${combat.round ?? ""}:${combat.turn ?? ""}:${combatant.id ?? ""}`;
        if (FN_SHEET_TABS_STATE.lastCombatWeaponPromptKey === key) return;
        FN_SHEET_TABS_STATE.lastCombatWeaponPromptKey = key;

        setTimeout(async () =>
        {
            const result = await openActorSheetForCombatant?.(combatant);
            if (!result?.app || !result?.actor) return;
            await promptCombatTurnWeaponSelection?.(result.app, result.actor);
        }, 250);
    });

    Hooks.on("dnd5e.postRollAttack", (rolls, data = {}) =>
    {
        const pending = FN_SHEET_TABS_STATE.pendingAttack;
        if (!pending?.targetToken) return;
        if (pending.activity && data.subject && pending.activity !== data.subject) return;

        const roll = Array.isArray(rolls) ? rolls[0] : null;
        const rollTotal = getRollTotalValue(roll);
        const ac = getTargetArmorClass(pending.targetToken);
        const hit = Number.isFinite(rollTotal) && Number.isFinite(ac) ? rollTotal >= ac : false;

        debugSheetTabs("evaluated attack result", {
            itemName: pending.itemName,
            targetName: pending.targetToken.name,
            rollTotal,
            armorClass: ac,
            hit,
        });

        openAttackResultDialog({
            activity: data.subject ?? pending.activity,
            targetToken: pending.targetToken,
            hit,
            rollTotal,
            roll,
        });

        FN_SHEET_TABS_STATE.pendingAttack = null;
    });

    function onRollDamage(rolls, data, hookName)
    {
        // Healing only: other consumable damage may depend on a saving throw, and
        // temporary HP must not be applied as regular healing.
        if (data.subject?.type === "heal" && rolls?.[0]?.options?.type === "healing")
        {
            promoteConsumableTargetToRollApplication(data.subject);
        }
        void handleRollDamageHook(rolls, data, hookName);
    }

    Hooks.on("dnd5e.rollDamage", (rolls, data = {}) => onRollDamage(rolls, data, "dnd5e.rollDamage"));
    Hooks.on("dnd5e.rollDamageV2", (rolls, data = {}) => onRollDamage(rolls, data, "dnd5e.rollDamageV2"));
}
