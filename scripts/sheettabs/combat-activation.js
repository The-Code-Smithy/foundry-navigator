import
{
    clearUserTargets,
    getActivityTargetCandidates,
    isSingleTargetHealingActivity,
    setSingleUserTarget,
    waitForTargetRegistration,
} from "./inventory-helpers.js";
import { getInventoryActionContext } from "./inventory-activation.js";
import { getAttacksPerAttackAction } from "./attack-count.js";
import { addSneakAttackToNextDamageRoll, getSneakAttackOption, markSneakAttackUsed } from "./sneak-attack.js";
import
{
    focusDialogControl,
    getApplicationIdentity,
    getVisibleApplicationElements,
    makeCombatDialogDraggable,
    showAccessibleTargetPicker,
    showAccessibleWeaponPicker,
} from "./interaction-helpers.js";
import
{
    getInventoryRowElement,
    getInventoryRowName,
    isLikelyInventoryMenuTrigger,
} from "./panel-navigation.js";
import { FN_SHEET_TABS_STATE } from "./state.js";

const FN_ITEM_ACTIVATION_SELECTOR = [
    ".item-name",
    ".item-image",
    ".item-action",
    ".activity-name",
    ".rollable",
    "[data-action='use']",
    "[data-action='roll']",
    "[data-action='useActivity']",
    "[data-action='rollAttack']",
    "[data-action='rollDamage']",
    "[data-activity-id]",
].join(", ");

function isPrimaryInventoryActivationTarget(element)
{
    if (!(element instanceof HTMLElement)) return false;
    return element.matches(FN_ITEM_ACTIVATION_SELECTOR) || !!element.closest(FN_ITEM_ACTIVATION_SELECTOR);
}

export function createCombatActivationHandlers({
    debug,
    focusActivationResult,
    getApplicationElement,
    getTargetArmorClass,
    isRenderedElement,
    setActiveActorSheet,
})
{
    const isCombatTunnelEnabled = () => game.settings.get("foundry-navigator", "enableCombatTunnel") !== false;
    const isCombatTurnWeaponSelectorEnabled = () => game.settings.get("foundry-navigator", "enableCombatTurnWeaponSelector") !== false;

    function announceNoEnemyTargets()
    {
        // Polite so the roll dialog's assertive narration doesn't cut this off.
        globalThis.FoundryNavigatorAnnounce?.polite?.("No living enemies to target.");
    }

    async function chooseAttackTarget(app, element)
    {
        const context = getInventoryActionContext(element, app);
        const itemName = context?.itemName ?? getInventoryRowName(getInventoryRowElement(element));
        const candidates = getActivityTargetCandidates(app, { enemiesOnly: true });

        if (!candidates.length)
        {
            debug("attack target picker skipped: no candidates", {
                appId: app?.id,
                itemName,
            });
            announceNoEnemyTargets();
            return true;
        }

        const selectedToken = await showAccessibleTargetPicker({ app, itemName, candidates, debug });
        if (!selectedToken)
        {
            debug("attack target picker cancelled", {
                appId: app?.id,
                itemName,
            });
            return false;
        }

        setSingleUserTarget(selectedToken);
        await waitForTargetRegistration(selectedToken);
        FN_SHEET_TABS_STATE.pendingAttack = {
            app,
            activity: context?.attackActivity ?? null,
            targetToken: selectedToken,
            itemName,
        };
        debug("attack target selected", {
            appId: app?.id,
            itemName,
            targetId: selectedToken.id,
            targetName: selectedToken.name,
        });
        return true;
    }

    // Healing hides enemies. Other consumables, such as a thrown vial of acid, need them.
    function getUsableActivityTargetCandidates(app, activity)
    {
        return getActivityTargetCandidates(app, { preferSelf: true, excludeEnemies: activity?.type === "heal" });
    }

    async function chooseConsumableTarget(app, element)
    {
        const context = getInventoryActionContext(element, app);
        const itemName = context?.itemName ?? getInventoryRowName(getInventoryRowElement(element));
        const usableActivity = context?.usableActivity ?? null;
        const candidates = getUsableActivityTargetCandidates(app, usableActivity);

        if (!candidates.length)
        {
            debug("consumable target picker skipped: no candidates", {
                appId: app?.id,
                itemName,
            });
            return true;
        }

        const selectedToken = await showAccessibleTargetPicker({ app, itemName, candidates, debug });
        if (!selectedToken)
        {
            debug("consumable target picker cancelled", {
                appId: app?.id,
                itemName,
            });
            return false;
        }

        setSingleUserTarget(selectedToken);
        await waitForTargetRegistration(selectedToken);
        stageConsumableTargetApplication({
            app,
            activity: usableActivity,
            targetToken: selectedToken,
            itemName,
        });
        debug("consumable target selected", {
            appId: app?.id,
            itemName,
            targetId: selectedToken.id,
            targetName: selectedToken.name,
            activityType: usableActivity?.type,
        });
        return true;
    }

    function triggerAttackActivityFlow(activity, app, event)
    {
        // Always call rollAttack with configure:true to force the roll-config dialog
        // (advantage / disadvantage / normal). This prevents any auto-roll that
        // activity.use() or automation modules might trigger and ensures the player
        // can always choose their roll mode. Resource consumption (spell slots etc.)
        // is intentionally left to the GM for now.
        if (typeof activity?.rollAttack === "function")
        {
            const previousWindowIds = new Set(getVisibleApplicationElements().map(getApplicationIdentity).filter(Boolean));
            void activity.rollAttack({}, { configure: true });
            debug("triggered attack roll dialog (configure:true)", {
                activityType: activity?.type,
                itemName: activity?.item?.name,
            });
            focusActivationResult(previousWindowIds, {
                originatingApp: app,
                debug,
                getApplicationElement,
                announceContext: {
                    type: "attack-roll",
                    itemName: activity?.item?.name ?? "",
                    targetName: FN_SHEET_TABS_STATE.pendingAttack?.targetToken?.name ?? "",
                },
            });
            return true;
        }

        return false;
    }

    // The weapon's main attack. A separate bonus-action attack, such as Psychic Blade's,
    // is offered afterwards instead.
    function getItemAttackActivity(item)
    {
        const activities = item?.system?.activities;
        if (!activities?.filter) return null;
        const attacks = activities.filter(activity =>
            activity?.type === "attack"
            && (activity?.canUse || typeof activity?.rollAttack === "function")
        );
        return attacks.find(activity => !isBonusActionActivity(activity)) ?? attacks[0] ?? null;
    }

    function isBonusActionActivity(activity)
    {
        return activity?.activation?.type === "bonus";
    }

    // A bonus-action attack on the same weapon, offered after attacking with it.
    function getBonusAttackActivity(activity)
    {
        if (!activity || isBonusActionActivity(activity)) return null;
        return activity.item?.system?.activities?.find?.(candidate =>
            candidate !== activity
            && candidate?.type === "attack"
            && isBonusActionActivity(candidate)
            && typeof candidate?.rollAttack === "function") ?? null;
    }

    function getItemUsableActivity(item)
    {
        const activities = item?.system?.activities;
        if (!activities?.filter) return null;
        return activities.filter(activity =>
            activity?.canUse || typeof activity?.use === "function"
        )?.[0] ?? null;
    }

    function isCombatTurnSpellChoice(item)
    {
        if (item?.type !== "spell") return false;

        const spellLevel = Number(item?.system?.level);
        if (spellLevel === 0) return true;

        return item?.system?.preparation?.prepared === true;
    }

    function isCombatTurnWeaponChoice(item)
    {
        const weaponType = item?.system?.type?.value ?? item?.system?.type ?? "";
        const isMeleeOrRangedWeapon = /(?:M|R)$/.test(weaponType) || weaponType === "natural";
        return item?.type === "weapon" && item?.system?.equipped === true && isMeleeOrRangedWeapon;
    }

    function getCombatActionActivationControl(item)
    {
        const root = FN_SHEET_TABS_STATE.activeRoot;
        if (!(root instanceof HTMLElement) || !item?.id) return null;

        const row = root.querySelector(`[data-item-id="${CSS.escape(item.id)}"], [data-tidy-item-id="${CSS.escape(item.id)}"]`);
        if (!(row instanceof HTMLElement)) return null;

        return row.querySelector(".tidy-table-row-use-button, [data-action='use'], [data-action='rollAttack'], .item-name, .item-action, .rollable")
            ?? row;
    }

    function getCombatTurnActionChoices(actor)
    {
        const isNpcActor = actor?.type === "npc";

        return (actor?.items?.contents ?? [])
            .filter(item =>
            {
                const attackActivity = getItemAttackActivity(item);
                const usableActivity = getItemUsableActivity(item);
                const hasCombatAction = !!(attackActivity?.rollAttack || usableActivity?.use);
                if (!hasCombatAction) return false;

                // NPC/enemy sheets often expose attack-capable actions outside
                // of equipped weapon rows, so include any attack-capable item.
                if (isNpcActor) return item?.type === "weapon" || !!attackActivity?.rollAttack;

                return isCombatTurnWeaponChoice(item);
            })
            .sort((left, right) =>
            {
                return (left.name ?? "").localeCompare(right.name ?? "");
            });
    }

    async function runAttackActivity(attackActivity, app, itemName, event = null)
    {
        const candidates = getActivityTargetCandidates(app, { enemiesOnly: true });
        if (!candidates.length)
        {
            announceNoEnemyTargets();
        }
        else
        {
            const selectedToken = await showAccessibleTargetPicker({ app, itemName, candidates, debug });
            if (!selectedToken)
            {
                debug("combat action target picker cancelled", {
                    appId: app?.id,
                    itemName,
                });
                return false;
            }

            setSingleUserTarget(selectedToken);
            await waitForTargetRegistration(selectedToken);
            FN_SHEET_TABS_STATE.pendingAttack = {
                app,
                activity: attackActivity,
                targetToken: selectedToken,
                itemName,
            };
        }

        return triggerAttackActivityFlow(attackActivity, app, event);
    }

    async function activateWeaponItem(item, app, event = null)
    {
        const attackActivity = getItemAttackActivity(item);
        const usableActivity = getItemUsableActivity(item);
        if (!attackActivity?.rollAttack && !usableActivity?.use) return false;

        const activationTarget = getCombatActionActivationControl(item);
        if (activationTarget instanceof HTMLElement)
        {
            FN_SHEET_TABS_STATE.lastAttackControl = activationTarget;
            FN_SHEET_TABS_STATE.lastAttackControlDescriptor = getAttackControlDescriptor(activationTarget);
        }
        else
        {
            FN_SHEET_TABS_STATE.lastAttackControl = null;
            FN_SHEET_TABS_STATE.lastAttackControlDescriptor = null;
        }

        const itemName = item?.name ?? "";
        if (attackActivity?.rollAttack)
        {
            return runAttackActivity(attackActivity, app, itemName, event);
        }

        if (item?.type === "spell")
        {
            const candidates = getUsableActivityTargetCandidates(app, usableActivity);
            if (candidates.length)
            {
                const selectedToken = await showAccessibleTargetPicker({ app, itemName, candidates, debug });
                if (!selectedToken)
                {
                    debug("combat spell target picker cancelled", {
                        appId: app?.id,
                        itemName,
                    });
                    return false;
                }

                setSingleUserTarget(selectedToken);
                await waitForTargetRegistration(selectedToken);
                stageConsumableTargetApplication({
                    app,
                    activity: usableActivity,
                    targetToken: selectedToken,
                    itemName,
                });
                debug("combat spell target selected", {
                    appId: app?.id,
                    itemName,
                    targetId: selectedToken.id,
                    targetName: selectedToken.name,
                    activityType: usableActivity?.type,
                });
            }
        }

        const previousWindowIds = new Set(getVisibleApplicationElements().map(getApplicationIdentity).filter(Boolean));
        void usableActivity.use({ event }, { options: { sheet: app } });
        focusActivationResult(previousWindowIds, {
            originatingApp: app,
            debug,
            getApplicationElement,
        });
        debug("triggered combat spell activity", {
            appId: app?.id,
            itemName,
            activityType: usableActivity?.type,
        });
        return true;
    }

    // force opens the picker even when the start-of-turn picker is turned off, as the
    // attack shortcut and follow-up attacks do.
    async function promptCombatTurnWeaponSelection(app, actor, { force = false, selectedItemId = null, intro = null } = {})
    {
        if (!force && !isCombatTurnWeaponSelectorEnabled()) return false;
        const actions = getCombatTurnActionChoices(actor);
        if (!actions.length)
        {
            debug("combat weapon picker skipped: no equipped melee or ranged weapons", {
                appId: app?.id,
                actorName: actor?.name,
            });
            if (force) globalThis.FoundryNavigatorAnnounce?.assertive?.(`${actor?.name ?? "This character"} has no equipped weapons to attack with.`);
            return false;
        }

        const item = await showAccessibleWeaponPicker({
            actorName: actor?.name,
            weapons: actions,
            debug,
            selectedItemId: selectedItemId ?? FN_SHEET_TABS_STATE.lastTurnWeaponId,
            intro,
        });
        if (!item) return false;

        FN_SHEET_TABS_STATE.lastTurnWeaponId = item.id;
        return activateWeaponItem(item, app, null);
    }

    // -----------------------------------------------------------------------
    // Extra attacks: counts keyboard attacks made on the character's own turn, and
    // offers the next one while the Attack action has attacks left.
    // -----------------------------------------------------------------------

    function getActivityActor(activity)
    {
        return activity?.actor ?? activity?.item?.actor ?? null;
    }

    function getTurnAttackState(actor)
    {
        const combat = game.combat;
        if (!combat?.started || !actor || combat.combatant?.actor?.id !== actor.id) return null;

        const key = `${combat.id}:${combat.round}:${combat.turn}`;
        if (FN_SHEET_TABS_STATE.turnAttacks?.key !== key)
        {
            FN_SHEET_TABS_STATE.turnAttacks = { key, made: 0, max: getAttacksPerAttackAction(actor), prompting: false };
        }
        return FN_SHEET_TABS_STATE.turnAttacks;
    }

    function noteTurnAttackMade(activity)
    {
        const state = getTurnAttackState(getActivityActor(activity));
        if (!state) return;
        if (isBonusActionActivity(activity))
        {
            state.bonusAttackUsed = true;
            return;
        }
        state.made += 1;
        if (getBonusAttackActivity(activity)) state.bonusAttackSource = activity;
    }

    function showAttackAgainPrompt({ actorName, next, max })
    {
        return showFollowUpAttackPrompt({
            title: `Attack ${next} of ${max}`,
            message: `${actorName ?? "Your character"} can attack ${max} times with the Attack action. Make attack ${next}?`,
            confirmLabel: "Attack Again",
            declineLabel: "Done",
        });
    }

    function showFollowUpAttackPrompt({ title, message, confirmLabel, declineLabel })
    {
        return new Promise(resolve =>
        {
            const dialog = document.createElement("dialog");
            dialog.className = "application fn-attack-again";
            dialog.setAttribute("aria-labelledby", "fn-attack-again-title");
            dialog.setAttribute("aria-describedby", "fn-attack-again-message");
            dialog.innerHTML = `
                <header class="window-header">
                    <h1 class="window-title" id="fn-attack-again-title">${foundry.utils.escapeHTML(title)}</h1>
                    <button type="button" class="header-control icon fa-solid fa-xmark" data-action="close" aria-label="Close Window"></button>
                </header>
                <form class="window-content standard-form" method="dialog">
                    <p id="fn-attack-again-message">${foundry.utils.escapeHTML(message)}</p>
                    <footer class="form-footer">
                        <button type="submit" value="attack" class="default">${foundry.utils.escapeHTML(confirmLabel)}</button>
                        <button type="button" data-action="done">${foundry.utils.escapeHTML(declineLabel)}</button>
                    </footer>
                </form>
            `;

            dialog.addEventListener("close", () =>
            {
                dialog.remove();
                resolve(dialog.returnValue === "attack");
            });
            for (const button of dialog.querySelectorAll('[data-action="close"], [data-action="done"]'))
            {
                button.addEventListener("click", () => dialog.close("done"));
            }
            dialog.addEventListener("cancel", event =>
            {
                event.preventDefault();
                dialog.close("done");
            });

            document.body.append(dialog);
            dialog.showModal();
            makeCombatDialogDraggable(dialog, { debug });
            requestAnimationFrame(() => dialog.querySelector('button[value="attack"]')?.focus());
        });
    }

    async function getRenderedActorSheet(actor)
    {
        const app = actor?.sheet;
        if (!app) return null;
        if (!app.rendered) await app.render(true);

        for (let tries = 0; tries < 20; tries++)
        {
            const root = getApplicationElement(app, app.element);
            if (root instanceof HTMLElement && isRenderedElement(root))
            {
                setActiveActorSheet(app, root);
                return app;
            }
            await new Promise(resolve => setTimeout(resolve, 100));
        }
        return app;
    }

    // Called once an attack is fully resolved: a miss, a hit whose damage was applied,
    // or a hit whose damage was cancelled.
    function finishTurnAttack(activity)
    {
        if (game.user?.isGM || !isCombatTunnelEnabled()) return;
        // A bonus attack is the last attack of the turn.
        if (isBonusActionActivity(activity)) return;

        const actor = getActivityActor(activity);
        const state = getTurnAttackState(actor);
        if (!state || state.made < 1 || state.prompting) return;

        state.prompting = true;
        // Lets focus return to the sheet before the prompt takes it.
        setTimeout(async () =>
        {
            try
            {
                if (state.made < state.max)
                {
                    const next = state.made + 1;
                    const attackAgain = await showAttackAgainPrompt({ actorName: actor.name, next, max: state.max });
                    if (getTurnAttackState(actor) !== state) return;
                    if (attackAgain)
                    {
                        const app = await getRenderedActorSheet(actor);
                        const attacked = app
                            ? await promptCombatTurnWeaponSelection(app, actor, { force: true, intro: `Attack ${next} of ${state.max}.` })
                            : false;
                        // The next attack offers the bonus attack when it finishes.
                        if (attacked) return;
                    }
                }
                else if (state.max > 1)
                {
                    globalThis.FoundryNavigatorAnnounce?.polite?.(`All ${state.max} attacks made.`);
                }

                await offerBonusAttack(actor, state);
            }
            finally
            {
                state.prompting = false;
            }
        }, 300);
    }

    async function offerBonusAttack(actor, state)
    {
        const source = state.bonusAttackSource;
        const bonusActivity = getBonusAttackActivity(source);
        if (!bonusActivity || state.bonusAttackUsed || state.bonusAttackOffered) return;
        state.bonusAttackOffered = true;

        const itemName = source.item?.name ?? "your weapon";
        const activityName = bonusActivity.name || "Bonus Attack";
        const accepted = await showFollowUpAttackPrompt({
            title: "Bonus Action Attack",
            message: `${actor.name} can use a bonus action for ${itemName}: ${activityName}. Make it?`,
            confirmLabel: activityName,
            declineLabel: "Skip",
        });
        if (!accepted || getTurnAttackState(actor) !== state) return;

        const app = await getRenderedActorSheet(actor);
        if (app) await runAttackActivity(bonusActivity, app, `${itemName}, ${activityName}`, null);
    }

    function stageConsumableTargetApplication({ app, activity, targetToken, itemName })
    {
        FN_SHEET_TABS_STATE.pendingConsumableApplication = {
            app,
            activity,
            targetToken,
            itemName,
        };
    }

    function activitiesReferToSameThing(left, right)
    {
        if (!left || !right) return false;
        if (left === right) return true;
        if (left.uuid && right.uuid && left.uuid === right.uuid) return true;

        return !!(
            left.id
            && right.id
            && left.id === right.id
            && left.type === right.type
            && left.item?.id === right.item?.id
        );
    }

    function setPendingRollApplication({ activity, targetToken, itemName })
    {
        FN_SHEET_TABS_STATE.pendingRollApplication = {
            activity,
            targetToken,
            itemName,
        };
    }

    function promoteConsumableTargetToRollApplication(activity)
    {
        const pendingConsumable = FN_SHEET_TABS_STATE.pendingConsumableApplication;
        if (!pendingConsumable) return false;

        const pendingActivity = pendingConsumable?.activity;
        const sameActivity = !pendingActivity || activitiesReferToSameThing(pendingActivity, activity);

        if (pendingConsumable?.targetToken && sameActivity)
        {
            setPendingRollApplication({
                activity,
                targetToken: pendingConsumable.targetToken,
                itemName: pendingConsumable.itemName ?? activity.item?.name ?? "",
            });
            debug("promoted consumable target to pending roll application", {
                itemName: pendingConsumable.itemName ?? activity.item?.name,
                targetName: pendingConsumable.targetToken.name,
                activityType: activity.type,
            });
            return true;
        }

        debug("failed to promote consumable target before healing roll", {
            pendingItemName: pendingConsumable?.itemName,
            pendingTargetName: pendingConsumable?.targetToken?.name,
            pendingActivityId: pendingActivity?.id,
            pendingActivityUuid: pendingActivity?.uuid,
            pendingActivityType: pendingActivity?.type,
            currentActivityId: activity?.id,
            currentActivityUuid: activity?.uuid,
            currentActivityType: activity?.type,
            currentItemId: activity?.item?.id,
        });
        return false;
    }

    function restoreLastAttackControlFocus()
    {
        let tries = 10;

        const resolveTarget = () =>
        {
            const control = FN_SHEET_TABS_STATE.lastAttackControl;
            if (control instanceof HTMLElement && document.contains(control)) return control;

            const descriptor = FN_SHEET_TABS_STATE.lastAttackControlDescriptor;
            const root = FN_SHEET_TABS_STATE.activeRoot;
            if (!(descriptor && root instanceof HTMLElement)) return null;

            const row = descriptor.itemId
                ? root.querySelector(`[data-item-id="${CSS.escape(descriptor.itemId)}"]`)
                : null;
            if (!(row instanceof HTMLElement)) return null;

            return row.querySelector(descriptor.selector ?? "")
                ?? row.querySelector(".item-name, .item-action, .rollable, button, a");
        };

        const attemptRestore = () =>
        {
            const root = FN_SHEET_TABS_STATE.activeRoot;
            const app = FN_SHEET_TABS_STATE.activeApp;
            const target = resolveTarget();
            if (!(target instanceof HTMLElement))
            {
                if (--tries > 0) setTimeout(attemptRestore, 75);
                return;
            }

            clearUserTargets();
            if (app && root instanceof HTMLElement) setActiveActorSheet(app, root);
            target.focus({ preventScroll: false });

            if (document.activeElement !== target && --tries > 0)
            {
                setTimeout(attemptRestore, 75);
                return;
            }

            debug("restored focus to last attack control", {
                tag: target.tagName,
                classes: target.className,
                text: target.textContent?.trim()?.slice(0, 80),
            });
        };

        requestAnimationFrame(() =>
        {
            requestAnimationFrame(attemptRestore);
        });
    }

    function getAttackControlDescriptor(element)
    {
        if (!(element instanceof HTMLElement)) return null;

        const row = getInventoryRowElement(element);
        const itemId = row?.dataset?.itemId ?? "";
        const selector = element.matches(".item-name, .item-action, .rollable")
            ? ".item-name.item-action.rollable, .item-name, .item-action, .rollable"
            : element.matches('[data-action="equip"]')
                ? '[data-action="equip"]'
                : element.matches('[data-context-menu]')
                    ? '[data-context-menu]'
                    : element.matches(".item-control")
                        ? ".item-control"
                        : element.matches("button, a")
                            ? element.tagName.toLowerCase()
                            : "";

        return itemId ? { itemId, selector } : null;
    }

    function openAttackResultDialog({ activity, targetToken, hit, rollTotal, roll = null })
    {
        noteTurnAttackMade(activity);
        const targetName = targetToken?.name ?? "Target";
        const ac = getTargetArmorClass(targetToken);
        const sneakAttack = hit ? getSneakAttackOption({ activity, targetToken, attackRoll: roll }) : null;
        const dialog = document.createElement("dialog");
        dialog.className = "application fn-attack-result";
        dialog.setAttribute("aria-label", hit ? `Hit ${targetName}` : `Missed ${targetName}`);
        dialog.setAttribute("aria-describedby", sneakAttack ? "fn-attack-result-summary fn-attack-result-sneak" : "fn-attack-result-summary");
        const sneakAttackMarkup = sneakAttack
            ? `
                <label class="fn-attack-result__sneak">
                    <input type="checkbox" name="fn-sneak-attack"${sneakAttack.eligible ? " checked" : ""}>
                    <span id="fn-attack-result-sneak">Add Sneak Attack, ${foundry.utils.escapeHTML(sneakAttack.formula)}. ${foundry.utils.escapeHTML(sneakAttack.reason)}</span>
                </label>
            `
            : "";

        const summary = hit
            ? `Hit ${foundry.utils.escapeHTML(targetName)} with ${rollTotal} against AC ${Number.isFinite(ac) ? ac : "unknown"}.`
            : `Missed ${foundry.utils.escapeHTML(targetName)} with ${rollTotal} against AC ${Number.isFinite(ac) ? ac : "unknown"}.`;

        dialog.innerHTML = `
            <header class="window-header">
                <h1 class="window-title">${hit ? "Attack Hit" : "Attack Missed"}</h1>
                <button type="button" class="header-control icon fa-solid fa-xmark" data-action="close" aria-label="Close Window"></button>
            </header>
            <form class="window-content standard-form" method="dialog">
                <p id="fn-attack-result-summary">${summary}</p>
                ${sneakAttackMarkup}
                <footer class="form-footer">
                    ${hit ? '<button type="button" class="default" data-action="roll-damage" autofocus>Roll Damage</button>' : ""}
                    <button type="button" data-action="close"${hit ? "" : " autofocus"}>${hit ? "Cancel" : "Close"}</button>
                </footer>
            </form>
        `;

        const close = () => dialog.close("close");

        for (const button of dialog.querySelectorAll('[data-action="close"]'))
        {
            button.addEventListener("click", close);
        }
        dialog.addEventListener("cancel", event =>
        {
            event.preventDefault();
            close();
        });

        if (hit)
        {
            dialog.querySelector('[data-action="roll-damage"]')?.addEventListener("click", () =>
            {
                const previousWindowIds = new Set(getVisibleApplicationElements().map(getApplicationIdentity).filter(Boolean));
                const addSneakAttack = !!sneakAttack && !!dialog.querySelector('input[name="fn-sneak-attack"]')?.checked;
                dialog.close("roll-damage");
                if (typeof activity?.rollDamage === "function")
                {
                    const removeSneakAttack = addSneakAttack ? addSneakAttackToNextDamageRoll(activity, sneakAttack.formula) : null;
                    setPendingRollApplication({
                        activity,
                        targetToken,
                        itemName: activity?.item?.name ?? "",
                    });
                    // A cancelled damage roll still ends the attack.
                    void Promise.resolve(activity.rollDamage({})).then(rolls =>
                    {
                        removeSneakAttack?.();
                        if (rolls?.length)
                        {
                            if (addSneakAttack) markSneakAttackUsed();
                            return;
                        }
                        FN_SHEET_TABS_STATE.pendingRollApplication = null;
                        finishTurnAttack(activity);
                    }).catch(() =>
                    {
                        removeSneakAttack?.();
                        finishTurnAttack(activity);
                    });
                    focusActivationResult(previousWindowIds, {
                        originatingApp: FN_SHEET_TABS_STATE.activeApp,
                        debug,
                        getApplicationElement,
                        announceContext: {
                            type: "damage-roll",
                            itemName: addSneakAttack ? `${activity?.item?.name ?? ""} with Sneak Attack` : activity?.item?.name ?? "",
                            targetName,
                        },
                    });
                    debug("attack result dialog triggered damage roll", {
                        itemName: activity?.item?.name,
                        targetName,
                    });
                }
            });
        }

        dialog.addEventListener("close", () =>
        {
            dialog.remove();
            if (!hit)
            {
                clearUserTargets();
                restoreLastAttackControlFocus();
            }
            if (dialog.returnValue !== "roll-damage") finishTurnAttack(activity);
        });
        document.body.append(dialog);
        dialog.showModal();
        makeCombatDialogDraggable(dialog, { debug });
        // Focus the correct button in a single rAF after showModal() so the
        // browser's modal focus trap is fully established before we move focus.
        // Using a direct rAF (not double rAF + dialog.focus()) avoids a window
        // where focus can land on the dialog root itself and receive a stray Enter.
        requestAnimationFrame(() =>
        {
            const btn = dialog.querySelector(
                hit ? '[data-action="roll-damage"]' : '.form-footer [data-action="close"]'
            );
            btn?.focus({ preventScroll: false });
        });
    }

    async function activateInventoryControl(element, app, event)
    {
        if (!(element instanceof HTMLElement)) return;
        const context = getInventoryActionContext(element, app);
        const activationTarget = context?.activationTarget instanceof HTMLElement ? context.activationTarget : element;
        if (!isCombatTunnelEnabled())
        {
            activationTarget.click();
            return;
        }

        FN_SHEET_TABS_STATE.lastAttackControl = activationTarget;
        FN_SHEET_TABS_STATE.lastAttackControlDescriptor = getAttackControlDescriptor(activationTarget);
        const attackActivity = context?.attackActivity ?? null;
        const usableActivity = context?.usableActivity ?? null;
        const needsTargetPicker = (context?.isConsumable ?? false)
            || (context?.itemDocument?.type === "spell" && isSingleTargetHealingActivity(usableActivity));

        if (activationTarget.matches(".tidy-table-row-use-button"))
        {
            if (attackActivity?.rollAttack)
            {
                const targetChosen = await chooseAttackTarget(app, activationTarget);
                if (!targetChosen) return;
                if (triggerAttackActivityFlow(attackActivity, app, event)) return;
            }
            else if (usableActivity?.use)
            {
                if (needsTargetPicker)
                {
                    const targetChosen = await chooseConsumableTarget(app, activationTarget);
                    if (!targetChosen) return;
                }
                const previousWindowIds = new Set(getVisibleApplicationElements().map(getApplicationIdentity).filter(Boolean));
                void usableActivity.use({ event }, { options: { sheet: app } });
                focusActivationResult(previousWindowIds, {
                    originatingApp: app,
                    debug,
                    getApplicationElement,
                });
            }
            else
            {
                activationTarget.click();
            }
            return;
        }

        if (isLikelyInventoryMenuTrigger(activationTarget))
        {
            activationTarget.click();
            return;
        }

        if (attackActivity?.rollAttack && isPrimaryInventoryActivationTarget(activationTarget))
        {
            const targetChosen = await chooseAttackTarget(app, activationTarget);
            if (!targetChosen) return;
            if (triggerAttackActivityFlow(attackActivity, app, event)) return;
        }
        else if (usableActivity?.use && isPrimaryInventoryActivationTarget(activationTarget))
        {
            if (needsTargetPicker)
            {
                const targetChosen = await chooseConsumableTarget(app, activationTarget);
                if (!targetChosen) return;
            }
            const previousWindowIds = new Set(getVisibleApplicationElements().map(getApplicationIdentity).filter(Boolean));
            void usableActivity.use({ event }, { options: { sheet: app } });
            focusActivationResult(previousWindowIds, {
                originatingApp: app,
                debug,
                getApplicationElement,
            });
        }
        else
        {
            activationTarget.click();
        }
    }

    return {
        activateInventoryControl,
        activateWeaponItem,
        openAttackResultDialog,
        promoteConsumableTargetToRollApplication,
        finishTurnAttack,
        getRenderedActorSheet,
        promptCombatTurnWeaponSelection,
        restoreLastAttackControlFocus,
    };
}
