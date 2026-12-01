// Release metadata and source checks that need no browser.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { repoRoot } = require("./helpers");

const read = relativePath => fs.readFileSync(path.join(repoRoot, relativePath), "utf8");
const readJson = relativePath => JSON.parse(read(relativePath));

const includes = (text, snippet) => assert.ok(text.includes(snippet), `expected to find: ${snippet}`);
const excludes = (text, snippet) => assert.ok(!text.includes(snippet), `expected not to find: ${snippet}`);

test("manifest, package metadata, and release URLs stay synchronized", () =>
{
    const manifest = readJson("module.json");
    const packageJson = readJson("package.json");
    const packageLock = readJson("package-lock.json");

    assert.equal(manifest.id, "foundry-navigator");
    assert.equal(manifest.title, "Foundry Navigator");
    assert.equal(packageJson.name, "foundry-navigator");
    assert.equal(packageLock.name, "foundry-navigator");
    assert.equal(packageLock.packages[""].name, "foundry-navigator");

    assert.equal(packageJson.version, manifest.version);
    assert.equal(packageLock.version, manifest.version);
    assert.equal(packageLock.packages[""].version, manifest.version);
    includes(manifest.download, `/releases/download/${manifest.version}/module.zip`);

    const manifestPaths = [...manifest.scripts, ...manifest.esmodules, ...manifest.styles]
        .map(entry => typeof entry === "string" ? entry : entry.src);
    for (const scriptPath of manifestPaths)
    {
        assert.ok(fs.existsSync(path.join(repoRoot, scriptPath)), `${scriptPath} should exist`);
    }
});

test("extracted sheettabs modules expose the expected integration points", () =>
{
    const sheettabs = read("scripts/sheettabs.js");
    const rollApplication = read("scripts/sheettabs/roll-application.js");
    const itemUseIntercept = read("scripts/sheettabs/item-use-intercept.js");
    const globalKeyboardRouting = read("scripts/sheettabs/global-keyboard-routing.js");

    includes(sheettabs, 'from "./sheettabs/roll-application.js"');
    includes(sheettabs, 'from "./sheettabs/item-use-intercept.js"');
    includes(sheettabs, 'from "./sheettabs/global-keyboard-routing.js"');
    includes(sheettabs, "createRollApplicationHandlers");
    includes(sheettabs, "createFocusedItemUseIntercept");
    includes(sheettabs, "registerGlobalSheetKeyboardRouting");

    includes(rollApplication, "export function createRollApplicationHandlers");
    includes(rollApplication, "export function getRollTotalValue");
    includes(rollApplication, "export function getTargetArmorClass");
    includes(rollApplication, "FN_SOCKET_REQUESTS");

    includes(itemUseIntercept, "export function createFocusedItemUseIntercept");
    includes(itemUseIntercept, "libWrapper.register");
    includes(itemUseIntercept, "CONFIG.Item.documentClass.prototype.use");

    includes(globalKeyboardRouting, "export function registerGlobalSheetKeyboardRouting");
    includes(globalKeyboardRouting, "window.addEventListener(\"keydown\"");
    includes(globalKeyboardRouting, "global Tab redirected into sheet");
});

test("module shortcuts avoid browser and Foundry core conflicts", () =>
{
    const screenreader = read("scripts/screenreader.js");
    const sheettabs = read("scripts/sheettabs.js");
    const bootstrap = read("scripts/sheettabs/bootstrap.js");
    const canvasKeyboard = read("scripts/canvas-keyboard.js");

    includes(screenreader, "editable: [{ key: 'KeyR', modifiers: ['Alt', 'Shift'] }]");
    includes(screenreader, "editable: [{ key: `Digit${index}`, modifiers: ['Alt'] }]");
    includes(screenreader, "getStructuredRollNarration");
    includes(screenreader, "'showMinimumResolutionWarning'");
    includes(screenreader, "function suppressMinimumResolutionWarning");
    includes(screenreader, "1024");
    includes(screenreader, "'lowResolutionMode'");
    includes(screenreader, "function updateLowResolutionMode");
    includes(screenreader, "handleLowResolutionFocusIn");
    includes(read("styles/main.css"), "fn-low-resolution-mode");
    includes(screenreader, "editable: [{ key: 'KeyW', modifiers: ['Alt', 'Shift'] }]");
    includes(screenreader, "editable: [{ key: 'KeyP', modifiers: ['Alt', 'Shift'] }]");
    includes(screenreader, "async function toggleGamePause()");
    includes(screenreader, "editable: [{ key: 'KeyC', modifiers: ['Alt'] }]");
    includes(screenreader, "function saveKeybindingsConfig");
    includes(screenreader, 'event.key?.toLowerCase?.() === "s"');
    includes(screenreader, "precedence: CONST.KEYBINDING_PRECEDENCE.PRIORITY");
    includes(bootstrap, 'editable: [{ key: "KeyH", modifiers: ["Alt", "Shift"] }]');
    includes(canvasKeyboard, 'editable: [{ key: "KeyT", modifiers: ["Alt", "Shift"] }]');
    includes(canvasKeyboard, '"toggleKeyboardTokenTarget"');
    includes(sheettabs, "event.shiftKey");
    includes(sheettabs, 'event.key.toLowerCase() === "h"');
    excludes(screenreader, "editable: [{ key: 'KeyR', modifiers: ['Alt'] }]");
    excludes(bootstrap, 'editable: [{ key: "KeyT", modifiers: ["Alt"] }]');
    excludes(sheettabs, 'event.key.toLowerCase() === "t"');
    excludes(screenreader, "focusChatMessageBox");
});

test("known legacy defaults are migrated without replacing arbitrary custom bindings", () =>
{
    const screenreader = read("scripts/screenreader.js");

    includes(screenreader, "async function migrateLegacyDefaultKeybindings()");
    includes(screenreader, 'action: "foundry-navigator.whereAmI"');
    includes(screenreader, 'action: "foundry-navigator.focusCharacterSheetTabs"');
    includes(screenreader, 'action: "foundry-navigator.openMyCharacterSheet"');
    includes(screenreader, "legacy.some(binding => keybindingListsMatch(current, binding))");
});

test("combat turn picker lists equipped melee and ranged weapons only", () =>
{
    const combatActivation = read("scripts/sheettabs/combat-activation.js");
    const interactionHelpers = read("scripts/sheettabs/interaction-helpers.js");

    includes(combatActivation, "isCombatTurnWeaponChoice");
    includes(combatActivation, "isMeleeOrRangedWeapon");
    includes(combatActivation, "return isCombatTurnWeaponChoice(item);");
    includes(combatActivation, "getItemUsableActivity");
    includes(combatActivation, "item?.system?.equipped === true");
    includes(combatActivation, "combat weapon picker skipped: no equipped melee or ranged weapons");
    excludes(combatActivation, '.filter(item => item?.type === "weapon" || item?.type === "spell")');

    // Keep dormant spell support helpers in place for the future keyboard template/region placement flow.
    includes(combatActivation, "isCombatTurnSpellChoice");
    includes(combatActivation, "spellLevel === 0");
    includes(combatActivation, "item?.system?.preparation?.prepared === true");
    includes(combatActivation, 'item?.type === "spell"');
    includes(combatActivation, 'getActivityTargetCandidates(app, { preferSelf: true, excludeEnemies: activity?.type === "heal" })');
    includes(combatActivation, "getActivityTargetCandidates(app, { enemiesOnly: true })");
    excludes(combatActivation, "getActivityTargetCandidates(app);");
    includes(combatActivation, "combat spell target selected");
    includes(combatActivation, "makeCombatDialogDraggable");
    includes(combatActivation, "triggered combat spell activity");
    includes(interactionHelpers, "Choose Weapon");
    includes(interactionHelpers, "Select an equipped weapon for this turn.");
    includes(interactionHelpers, 'name="fn-combat-action-choice"');
    includes(interactionHelpers, "makeCombatDialogDraggable");
    includes(interactionHelpers, "fn-weapon-picker__description");
    includes(interactionHelpers, 'const checked = index === 0 ? \' checked="checked"\' : ""');
});

test("debug logging ships turned off", () =>
{
    includes(read("scripts/sheettabs/state.js"), "export const FN_SHEET_TABS_DEBUG = false;");

    // Sheet markup dumps print whole panels, so automatic ones must follow the flag.
    const automaticDumps = read("scripts/sheettabs.js").match(/^(?!function).*debugSheetMarkup\(root, app\)/gm) ?? [];
    assert.ok(automaticDumps.length > 0);
    for (const call of automaticDumps) includes(call, "if (FN_SHEET_TABS_DEBUG)");
});
