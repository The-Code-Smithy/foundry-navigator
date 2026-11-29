import { getFirstInteractiveDescendant, makeCombatDialogDraggable } from "./sheettabs/interaction-helpers.js";

const MODULE_ID = "foundry-navigator";

const announcePolite = message => globalThis.FoundryNavigatorAnnounce?.polite?.(message);
const announceAssertive = message => globalThis.FoundryNavigatorAnnounce?.assertive?.(message);

const areKeybindingsEnabled = () => game.settings.get(MODULE_ID, "enableNavigatorKeybindings") !== false;
const isInitiativePromptEnabled = () => game.settings.get(MODULE_ID, "promptInitiativeOnCombatJoin") !== false;

// Matches the other character shortcuts: the controlled token, then the assigned
// character, then the only owned token on the scene.
function getPlayerActor()
{
    const controlledActor = canvas?.tokens?.controlled?.[0]?.actor;
    if (controlledActor?.isOwner) return controlledActor;
    if (game.user?.character?.isOwner) return game.user.character;

    const ownedTokens = canvas?.tokens?.placeables?.filter(token => token.actor?.isOwner) ?? [];
    return ownedTokens.length === 1 ? ownedTokens[0].actor : null;
}

function restoreFocus(element)
{
    if (element instanceof HTMLElement && element.isConnected) element.focus({ preventScroll: true });
}

// ---------------------------------------------------------------------------
// Initiative
// ---------------------------------------------------------------------------

function getActorCombatants(actor, combat = game.combat)
{
    if (!combat || !actor) return [];
    return combat.combatants.filter(combatant => combatant.actorId === actor.id);
}

// Decides which player rolls for a combatant, so shared characters are not rolled twice.
function isMyCombatant(combatant)
{
    const actor = combatant?.actor;
    if (!actor?.isOwner || game.user.isGM) return false;

    const actorId = combatant.actorId ?? actor.id;
    if (game.user.character?.id === actorId) return true;

    // Someone else plays this character, so they roll for it.
    const isSomeoneElsesCharacter = game.users.some(user =>
        user.id !== game.user.id && !user.isGM && user.character?.id === actorId);
    if (isSomeoneElsesCharacter) return false;

    // Owned but nobody's character, such as a familiar: the first active owner rolls.
    const owners = game.users
        .filter(user => user.active && !user.isGM && actor.testUserPermission(user, "OWNER"))
        .sort((left, right) => left.id.localeCompare(right.id));
    return owners[0]?.id === game.user.id;
}

async function rollInitiativeForActor(actor)
{
    const combat = game.combat;
    if (!combat)
    {
        announceAssertive("No combat is running. Your GM needs to start an encounter first.");
        return false;
    }

    const combatants = getActorCombatants(actor, combat);
    if (!combatants.length && !actor.getActiveTokens?.(true, true)?.length)
    {
        announceAssertive(`${actor.name} has no token on this scene, so initiative can't be rolled.`);
        return false;
    }

    if (combatants.length && combatants.every(combatant => combatant.initiative !== null))
    {
        announceAssertive(`${actor.name} already rolled initiative: ${combatants[0].initiative}.`);
        return false;
    }

    const previousFocus = document.activeElement;
    // The same call as the sheet's initiative button, so every bonus and advantage source applies.
    await actor.rollInitiativeDialog();
    restoreFocus(previousFocus);

    const rolled = getActorCombatants(actor).some(combatant => combatant.initiative !== null);
    if (!rolled) announcePolite("Initiative not rolled.");
    return rolled;
}

const openPrompts = new Map();
let promptQueue = Promise.resolve();

function closeInitiativePrompt(combatantId)
{
    const dialog = openPrompts.get(combatantId);
    if (dialog?.open) dialog.close("resolved");
}

function needsInitiativePrompt(combatant)
{
    return isInitiativePromptEnabled()
        && combatant?.initiative === null
        && !!game.combats.get(combatant.parent?.id)
        && isMyCombatant(combatant);
}

function showInitiativePrompt(combatant)
{
    return new Promise(resolve =>
    {
        const name = foundry.utils.escapeHTML(combatant.actor?.name ?? combatant.name ?? "Your character");
        const dialog = document.createElement("dialog");
        dialog.className = "application fn-initiative-prompt";
        dialog.setAttribute("aria-labelledby", "fn-initiative-prompt-title");
        dialog.setAttribute("aria-describedby", "fn-initiative-prompt-message");
        dialog.innerHTML = `
            <header class="window-header">
                <h1 class="window-title" id="fn-initiative-prompt-title">Roll Initiative</h1>
                <button type="button" class="header-control icon fa-solid fa-xmark" data-action="close" aria-label="Close Window"></button>
            </header>
            <form class="window-content standard-form" method="dialog">
                <p id="fn-initiative-prompt-message">${name} has joined combat. Roll initiative?</p>
                <footer class="form-footer">
                    <button type="submit" value="roll" class="default">Roll Initiative</button>
                    <button type="button" data-action="cancel">Not Now</button>
                </footer>
            </form>
        `;

        const previousFocus = document.activeElement;
        dialog.addEventListener("close", async () =>
        {
            openPrompts.delete(combatant.id);
            dialog.remove();
            if (dialog.returnValue === "roll")
            {
                await rollInitiativeForActor(combatant.actor);
            }
            else if (dialog.returnValue !== "resolved")
            {
                announcePolite("Initiative not rolled. You can roll it later from your character sheet or with the Roll Initiative shortcut.");
            }
            restoreFocus(previousFocus);
            resolve();
        });
        dialog.querySelector('[data-action="close"]')?.addEventListener("click", () => dialog.close("cancel"));
        dialog.querySelector('[data-action="cancel"]')?.addEventListener("click", () => dialog.close("cancel"));
        dialog.addEventListener("cancel", event =>
        {
            event.preventDefault();
            dialog.close("cancel");
        });

        openPrompts.set(combatant.id, dialog);
        document.body.append(dialog);
        dialog.showModal();
        makeCombatDialogDraggable(dialog);
        requestAnimationFrame(() => dialog.querySelector('button[value="roll"]')?.focus());
    });
}

function queueInitiativePrompt(combatant)
{
    promptQueue = promptQueue.then(() =>
    {
        // Initiative may have been rolled while an earlier prompt was open.
        const current = game.combats.get(combatant.parent?.id)?.combatants.get(combatant.id);
        return needsInitiativePrompt(current) ? showInitiativePrompt(current) : undefined;
    }).catch(error => console.error("Foundry Navigator | initiative prompt failed", error));
}

// ---------------------------------------------------------------------------
// Rests
// ---------------------------------------------------------------------------

async function restPlayerActor(type)
{
    const label = type === "long" ? "Long rest" : "Short rest";
    const actor = getPlayerActor();
    if (!actor)
    {
        announceAssertive(`No character is available for a ${label.toLowerCase()}.`);
        return;
    }

    const previousFocus = document.activeElement;
    const result = await (type === "long" ? actor.longRest() : actor.shortRest());
    restoreFocus(previousFocus);
    if (!result)
    {
        announcePolite(`${label} canceled.`);
        return;
    }

    const { hp, hd } = actor.system.attributes ?? {};
    const parts = [`${label} finished for ${actor.name}.`];
    if (hp) parts.push(`${hp.value} of ${hp.max} hit points.`);
    if (Number.isFinite(hd?.value) && Number.isFinite(hd?.max)) parts.push(`${hd.value} of ${hd.max} hit dice.`);
    announceAssertive(parts.join(" "));
}

// ---------------------------------------------------------------------------
// Focus for dnd5e's own initiative and rest windows, whichever way they were opened
// ---------------------------------------------------------------------------

// dnd5e titles this window "Configure Roll", so it is recognized by its roll hooks.
function isInitiativeRollDialog(app)
{
    const element = app?.element;
    if (!(element instanceof HTMLElement) || !element.classList.contains("roll-configuration")) return false;
    return !!app.config?.hookNames?.includes?.("initiativeDialog");
}

function isRestDialog(app)
{
    return app?.element instanceof HTMLElement && app.element.classList.contains("rest");
}

function focusOpenedWindow(app, element, context, options)
{
    if (!options?.isFirstRender) return;

    if (isInitiativeRollDialog(app))
    {
        requestAnimationFrame(() =>
        {
            app.element.querySelector('[data-action="normal"]')?.focus({ preventScroll: false });
            announcePolite("Initiative roll window. Choose advantage, normal, or disadvantage.");
        });
        return;
    }

    if (isRestDialog(app))
    {
        requestAnimationFrame(() =>
        {
            getFirstInteractiveDescendant(app.element)?.focus({ preventScroll: false });
            announcePolite(`${app.title} window.`);
        });
    }
}

// Sends Enter and Space on a sheet's initiative control through the same checks as the
// shortcut, so a player hears why nothing happens, such as when no combat is running.
function handleSheetInitiativeKey(event)
{
    if (event.key !== "Enter" && event.key !== " ") return;
    if (event.ctrlKey || event.altKey || event.metaKey) return;

    const control = event.target instanceof HTMLElement
        ? event.target.closest("[data-action='roll'][data-type='initiative']")
        : null;
    if (!control) return;

    const app = foundry.applications.instances.get(control.closest(".application")?.id);
    const actor = app?.actor ?? app?.document;
    if (actor?.documentName !== "Actor" || !actor.isOwner) return;

    event.preventDefault();
    event.stopImmediatePropagation();
    void rollInitiativeForActor(actor);
}

// ---------------------------------------------------------------------------
// Registration
// ---------------------------------------------------------------------------

Hooks.once("init", () =>
{
    game.settings.register(MODULE_ID, "promptInitiativeOnCombatJoin", {
        name: "Prompt to Roll Initiative When Added to Combat",
        hint: "When the GM adds your character to a combat encounter, ask whether to roll initiative. The roll uses the same bonuses as the initiative button on your character sheet.",
        scope: "client",
        config: true,
        type: Boolean,
        default: true,
    });

    game.keybindings.register(MODULE_ID, "rollInitiative", {
        name: "Roll Initiative",
        hint: "Rolls initiative for your character in the current combat, with the same bonuses as the character sheet's initiative button.",
        editable: [{ key: "KeyI", modifiers: ["Alt", "Shift"] }],
        onDown: () =>
        {
            if (!areKeybindingsEnabled()) return false;
            const actor = getPlayerActor();
            if (!actor) announceAssertive("No character is available to roll initiative.");
            else void rollInitiativeForActor(actor);
            return true;
        },
    });

    game.keybindings.register(MODULE_ID, "shortRest", {
        name: "Short Rest",
        hint: "Opens the short rest window for your character, where hit dice can be spent.",
        editable: [{ key: "KeyN", modifiers: ["Alt", "Shift"] }],
        onDown: () =>
        {
            if (!areKeybindingsEnabled()) return false;
            void restPlayerActor("short");
            return true;
        },
    });

    game.keybindings.register(MODULE_ID, "longRest", {
        name: "Long Rest",
        hint: "Opens the long rest window for your character.",
        editable: [{ key: "KeyL", modifiers: ["Alt", "Shift"] }],
        onDown: () =>
        {
            if (!areKeybindingsEnabled()) return false;
            void restPlayerActor("long");
            return true;
        },
    });
});

Hooks.on("createCombatant", combatant =>
{
    if (needsInitiativePrompt(combatant)) queueInitiativePrompt(combatant);
});

Hooks.on("updateCombatant", (combatant, changes) =>
{
    if (!("initiative" in changes) || changes.initiative === null) return;
    closeInitiativePrompt(combatant.id);
    if (isMyCombatant(combatant)) announcePolite(`Initiative ${changes.initiative} for ${combatant.name}.`);
});

Hooks.on("deleteCombatant", combatant => closeInitiativePrompt(combatant.id));
Hooks.on("deleteCombat", combat =>
{
    for (const combatant of combat.combatants) closeInitiativePrompt(combatant.id);
});

Hooks.on("renderApplicationV2", focusOpenedWindow);

// Capture phase on the document, so this runs before the module's sheet keyboard handlers.
document.addEventListener("keydown", handleSheetInitiativeKey, true);
