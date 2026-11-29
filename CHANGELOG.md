### v0.19.0

- When the GM adds your character to a combat, a window asks whether to roll initiative, with focus on the Roll Initiative button. The roll includes every bonus the character sheet's initiative button uses, and the combat tracker updates with the result. The window closes by itself if the GM rolls for you first. Only the player whose character it is gets asked; the GM never does. Turn it off with the new player setting Prompt to Roll Initiative When Added to Combat.
- New shortcut `Alt+Shift+I` rolls initiative for your character. It tells you when no combat is running or when you've already rolled.
- Characters with Extra Attack are offered their next attack on their turn. After each keyboard attack (a miss, or a hit once damage is applied), a window asks "Attack 2 of 2. Attack again?" with focus on Attack Again, and the weapon picker reopens with the last weapon selected. The count comes from the Extra Attack, Two Extra Attacks, Three Extra Attacks and Thirsting Blade features; multiclass Extra Attack doesn't stack.
- Weapons with their own bonus-action attack, such as the Soulknife's Psychic Blade, offer it after you attack with them on your turn: "Bonus Action Attack" with focus on the attack button, once per turn, after any Extra Attack prompts. Skip or Escape declines it.
- Sneak Attack: when a character with the Sneak Attack feature hits with a finesse or ranged weapon, the hit window offers "Add Sneak Attack" with the rogue's dice. It's checked when the attack had advantage, or when an ally who isn't incapacitated is next to the target and the attack didn't have disadvantage; otherwise it's unchecked and says why, so the player can still add it if the GM allows. The dice join the weapon's damage roll, so they share its damage type and double on a critical hit. It's offered once per turn.
- New shortcut `Alt+Shift+X` opens the weapon picker to attack at any time, for attacks the module can't count, such as Action Surge, Haste or a bonus-action attack.
- New shortcuts `Alt+Shift+N` and `Alt+Shift+L` start a short or long rest. Focus moves into the rest window, and when the rest finishes you hear your hit points and hit dice.
- During combat, target pickers list only the enemies in the combat tracker. Previously every living enemy on the map was offered. Allies are still offered for healing whether or not they're in the combat.
- Tab and Shift+Tab now stay inside the module's windows. Before, pressing Tab on a weapon's Description toggle or a window's close button let Foundry take the key, which moved focus out to the canvas and started cycling through tokens.
- The initiative roll window now opens with focus on Normal, so Enter rolls straight away.
- The initiative control on both character sheets is now read as "Roll initiative" with its bonus. On the default sheet it was read as "Item image". Pressing Enter on it with no combat running now says why nothing happened.
- On a missed attack, focus now lands on the Close button. Before, it landed on the window's X button, so screen readers announced "Close Window".
- The module author is now listed as The Code Smithy, with info@thecodesmithy.com as the contact address.
- The changelog link in the module manifest now opens CHANGELOG.md on GitHub.

### v0.18.1

- Foundry Navigator now requires Foundry VTT v14. Foundry v13 users can keep using v0.17.1 or earlier.
- Potions and other healing consumables now heal the target chosen in the target picker. Previously the choice was dropped: the potion was used and the healing rolled, but nobody was healed.
- Single-target healing spells such as Cure Wounds now ask who to heal when cast from the character sheet, and heal that target. Previously there was no target choice: the spell slot was spent and the healing rolled, but nobody was healed.
- The combat-turn weapon picker no longer opens for the GM. It now opens only for the player whose turn it is.
- Healing potions and spells no longer list enemies in the target picker.
- The GM no longer hears "It is your turn" on every combatant's turn when turn announcements are on.
- Debug messages no longer fill the browser console.
- New player setting, Use Target Picker for Mouse Clicks, off by default. When it's on, clicking the use button for an attack, potion, or single-target healing spell opens the same target picker as the keyboard. The first-run setup dialog appears once more so players can choose it.
- Focus now returns to the item after a healing consumable is used, instead of being lost.
- Players now get a warning and a screen reader announcement when damage or healing can't be applied, such as when no GM is connected. Previously the failure was silent.

### v0.17.2

- Attack target lists now show only living enemies, on both the sheet and combat-turn selector paths, instead of every token on the scene.
- Consumable and spell target lists no longer show dead enemies, while allies at 0 HP stay listed so they can still be healed.
- Enemies are now recognized when the attacker has no token on the scene or a neutral one.
- The screen reader now announces "No living enemies to target." when an attack has no valid targets.

### v0.17.1

- Added first-run per-player setup options for Combat Tunnel and Foundry Navigator key bindings, with the settings available afterward in Module Settings.
- Added a client setting to enable or disable the combat-turn weapon selector.
- Fixed combat-turn weapon selector behavior so one per-player checkbox controls it for both GMs and PCs.
- Fixed GM turn-change handling so the selector can trigger correctly on GM clients when enabled.
- Expanded combat-turn action detection for NPC and enemy actors so the selector appears with valid attack-capable actions instead of only opening the sheet.

### v0.17.0

- Added structured roll history shortcuts: `Alt+1` reads the most recent roll event, through `Alt+9` for older roll results.
- Improved roll-result narration by combining matching attack and damage cards into a more useful summary when target and damage details are available.
- Added `Alt+Shift+P` as a configurable GM pause/unpause shortcut for screen-reader users when Space is intercepted.
- Changed the default character-sheet shortcut from `C` to `Alt+C` to avoid screen-reader browse-mode conflicts, with migration for known older defaults.
- Added `Ctrl+S` inside Foundry's Configure Controls dialog to save keybinding changes without mouse navigation.
- Added a combat-turn weapon picker that opens at the start of the player's turn and lists equipped melee/ranged weapons so players do not have to tab through a full inventory to attack.
- Made combat tunnel dialogs draggable by their headers and added collapsed item descriptions to the weapon picker where item description text is available.
- Added backlog tracking for keyboard placement of D&D 5e area effects, including Foundry v13 measured templates and Foundry v14 region/area placement.
- Hid Foundry's minimum-resolution warning banner by default, with a client setting to show it again if desired.
- Added automatic low-resolution accessibility mode below 1024x768 to constrain Foundry windows to the viewport and keep focused controls scrolled into view.

### v0.15.0

- Extended HP/damage announcements to currently targeted visible tokens while withholding exact HP totals and temporary HP details for unowned actors.
- Added `Alt+Shift+T` as a configurable screen-reader-friendly alternative for targeting the hovered token while preserving Foundry's native `T` binding.

### v0.14.0

- Changed module shortcut defaults to avoid Chrome and Foundry conflicts: sheet-tab focus is now `Alt+Shift+H`, "Where am I" is `Alt+Shift+W`, and character-sheet access uses `C` with a module fallback when Foundry cannot resolve the actor.
- Added a targeted client keybinding migration for known older defaults while preserving custom remaps.
- Removed older feature modules for add-item helpers, audio cues, alternate sheet styling, and compendium image previews so the module is focused on the current D&D 5e keyboard and screen-reader workflow.
- Replaced the old no-right-click script with a dedicated canvas keyboard interaction script for `Enter` and `Shift+Enter` token actions.
- Updated README, package metadata, and license metadata to describe Foundry Navigator as its own D&D 5e-focused module.
- Added screen reader announcements for each step of the combat tunnel so target selection, attack confirmation, damage application, and recovery/focus transitions are all narrated from start to finish.
- Added HP/damage change announcements for owned actors via `announceHpChanges` setting: screen reader announces damage taken, healing received, and temporary HP changes including current HP totals.
- Added condition/status effect announcements via `announceConditions` setting: screen reader announces when active effects or statuses are applied to or removed from owned actors, with deduplication to prevent double-firing.

### v0.13.0

- Renamed and normalized the module around the `foundry-navigator` ID so Foundry settings and keybindings resolve correctly after the module rename.
- Fixed stale internal module-ID references that were preventing the module from appearing reliably under `Foundry Navigator` in Configure Settings.
- Corrected module file paths after the module rename.
- Improved screen-reader support in Configure Settings by enhancing the Foundry Navigator settings controls with stronger labels and spoken hints on focus.
- Added spoken narration for attack and damage roll dialogs so screen-reader users get immediate context and action guidance when the combat tunnel opens.
- Refactored the combat-tunnel activation path to be row-centric instead of tab-centric, improving reliability when focus lands on sub-elements like Tidy 5e item images.
- Split combat activation and inventory activation concerns into dedicated helper modules to keep `scripts/sheettabs.js` from growing into another monolithic file.
- Verified the rename cleanup and row-centric combat flow with the Playwright `alt-t-smoke` suite.

### v0.5.1

- Improved release packaging for GitHub/Forge installs by fixing the release workflow and module archive contents.
- Updated the module manifest to use release-hosted install URLs instead of development branch URLs.
- Added Playwright smoke tests covering `Alt+T` tab-return behavior on the current character sheet.
- Added Playwright smoke coverage for `Alt+T` after switching an actor between Tidy 5e and the default D&D 5e sheet.
- Added VS Code debug launch entries for the Playwright smoke tests.
- Refactored the D&D 5e sheet keyboard navigation code by splitting `scripts/sheettabs.js` into smaller modules for state/bootstrap and helper concerns.
- Improved the reliability of the sheet-switching smoke test by targeting the visible sheet controls menu.

### v0.5.0

New features:
- Added keyboard navigation support for the default D&D 5e actor sheets in Foundry v13.
- Added keyboard navigation support for Tidy 5e Sheets in Foundry v13, including the default modern sheet layout.
- Added support for tab-strip navigation with `Tab` / `Shift+Tab` and tab activation with `Enter`.
- Added keyboard entry into active tab content and keyboard cycling through interactive controls inside the active panel.
- Added shortcuts to recover or leave sheet focus: `Alt+T` returns focus to the active sheet tab, while `Escape` and `Ctrl+Shift+Tab` release sheet focus.
- Added spoken screen reader guidance when keyboard focus enters a character sheet.
- Added keyboard activation for common row actions on Tidy 5e inventory and spell rows, including use/roll buttons, item and spell action buttons, and roll configuration dialogs.
- Added keyboard support for Tidy 5e item context menus so menu items can receive focus and be activated without the mouse.
- Added keyboard-first target selection for default D&D 5e attack and consumable flows, including distance-aware target ordering and self-first consumable targeting.
- Added keyboard handling for D&D 5e attack roll, damage roll, and healing roll dialogs with `Normal`-first focus behavior.
- Added hit/miss follow-up dialogs and direct damage/healing application flows that no longer require navigating chat cards.
- Added GM-mediated damage/healing application for player-owned attack flows against unowned enemy tokens.
- Added focus restoration back to the originating inventory/weapon row after attack and consumable flows complete.
- Added automatic screen reader roll-result announcements and an `Alt+R` shortcut to re-read the latest roll result from chat.
- Added `Enter` / `Shift+Enter` canvas token actions so the current keyboard token can open its actor sheet or be targeted without the mouse.
- Added an `Alt+Shift+A` shortcut to open Configure Settings directly to Foundry Navigator and move focus into the first setting control for keyboard-only configuration.
- Added an `Alt+Shift+K` shortcut to open Configure Controls directly and move focus into the keybinding controls for keyboard-only remapping.
- Added an `Alt+C` shortcut to open the current player's character sheet without first finding a token on the canvas.
