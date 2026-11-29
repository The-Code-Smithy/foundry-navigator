# Foundry Navigator

Foundry Navigator adds keyboard-first and screen-reader-friendly navigation tools to Foundry Virtual Tabletop. It is currently focused on **D&D 5e character sheets and gameplay workflows on Foundry VTT v14**.

The module is designed to reduce reliance on mouse-only controls, hover interactions, and visually locating controls during character-sheet navigation and combat.

## Current Scope

- Foundry VTT v14
- D&D 5e system
- Default D&D 5e actor sheets
- Tidy 5e Sheets, including the modern layout

## What's New in v0.19.0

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

## Feature Overview

### Character Sheet Keyboard Navigation

- `Alt+Shift+H` returns focus to the active sheet tab, including when focus is inside a sheet input
- `Tab` and `Shift+Tab` move between supported tab controls
- `Enter` activates tabs and common sheet actions
- Keyboard users can move into the active panel and cycle through interactive controls predictably
- `Escape` and `Ctrl+Shift+Tab` provide a clean way to leave sheet focus modes
- Spoken guidance plays when focus first enters a supported character sheet

### Inventory, Spell, and Action Support

- Keyboard support for inventory rows, spell rows, and feature rows
- Support for attack, use, and roll buttons on supported sheets
- Keyboard access to Tidy 5e item context menus
- Support for Tidy 5e's combined Sheet tab as well as dedicated Inventory and Spellbook layouts
- Improved handling for attack, damage, healing, and roll configuration dialogs
- Row-centric activation logic improves reliability when focus lands on nested controls such as item images
- Focus is restored to the originating row after many attack and consumable workflows complete

### Combat Tunnel and Targeting

- Keyboard-first target selection dialogs for D&D 5e attack and consumable flows
- Distance-aware target ordering
- Self-first consumable targeting when appropriate
- Optional target picker for mouse clicks on attacks, potions, and single-target healing spells, off by default
- Hit or miss follow-up dialogs after attack rolls
- Initiative prompt when your character joins a combat, and an initiative shortcut
- Extra Attack and bonus-action attacks offered in turn, with an attack shortcut for anything else
- Sneak Attack offered on qualifying hits, checked when the rules allow it
- Enemy target lists limited to the combat tracker during combat
- Direct damage and healing application without chasing chat card controls
- GM-mediated damage and healing application for players acting on unowned hostile tokens
- Screen reader narration from target selection through attack confirmation, damage application, and focus recovery

### Screen Reader Announcements

Announcement features are configurable per player, so each user can enable the feedback that is useful to them.

- Incoming chat messages
- Roll results, with a shortcut to re-read the latest result
- Combat turn changes
- UI notifications
- Token movement
- Tokens entering or leaving the current scene
- Detailed HP, damage, healing, and temporary HP changes on owned actors, plus damage and healing for currently targeted visible tokens without exposing hidden totals
- Condition and status effect changes on owned actors
- Optional suppression of Foundry's minimum-resolution warning banner, disabled by default but available as a setting
- Low-resolution accessibility mode that keeps windows in the viewport and scrolls focused controls into view below 1024x768
- Improved labels and spoken hints in Foundry Navigator's Configure Settings controls

### Canvas Keyboard Actions

- `Enter` opens the actor sheet for the current keyboard token
- `Shift+Enter` targets the current keyboard token
- `Alt+Shift+T` targets the hovered token as a screen-reader-friendly alternative to Foundry's native `T`
- `Alt+Shift+W` announces the controlled token's grid position, HP, and active conditions
- `Alt+C` opens the controlled token's actor sheet or the current player's assigned character sheet

### Helpful Keyboard Shortcuts

- `Alt+Shift+H`: return focus to the active sheet tab
- `Alt+Shift+R`: re-read the latest roll result
- `Alt+1` through `Alt+9`: read recent roll history, newest first
- `Alt+C`: open your current character sheet, with a module fallback when Foundry cannot resolve it
- `Alt+Shift+A`: open Foundry Navigator settings
- `Alt+Shift+K`: open Configure Controls
- `Alt+Shift+P`: pause or unpause the game as a GM-friendly alternative to Space
- `Alt+Shift+W`: announce the controlled token's position, HP, and conditions
- `Alt+Shift+I`: roll initiative for your character in the current combat
- `Alt+Shift+N`: start a short rest
- `Alt+Shift+L`: start a long rest
- `Alt+Shift+X`: open the weapon picker to make an attack
- `Enter`: open the current keyboard token's actor sheet
- `Shift+Enter`: target the current keyboard token
- `Alt+Shift+T`: target or untarget the hovered token without replacing Foundry's native `T`

Module shortcuts can be changed through Foundry's Configure Controls screen. Known older defaults are migrated automatically, while user-created remappings are preserved. While Configure Controls is open, `Ctrl+S` saves the dialog and `Alt+Backspace` or `Alt+Escape` cancels a stuck binding capture.

## Installation

Install the module using the manifest URL from the latest GitHub release:

`https://github.com/The-Code-Smithy/foundry-navigator/releases/latest/download/module.json`

If you are testing development builds manually, make sure the manifest and download URLs match real public release artifacts and that the release zip contains `module.json` at the root.

## Limitations

- The most complete support is currently for D&D 5e on Foundry v14.
- Default D&D 5e sheets and Tidy 5e are the primary supported sheet types.
- Other systems and sheet implementations may work partially, but are not the focus of current development.
- Accessibility support is still evolving, and some Foundry or third-party module workflows may require further refinement.

## Acknowledgments

Foundry Navigator was inspired in part by earlier Foundry accessibility work from Cora (silvative), including the Accessibility Enhancements module. Direct feedback from screen-reader and keyboard-only players continues to guide development.

## Bugs and Enhancements

Bug reports, keyboard workflow feedback, screen-reader feedback, and enhancement requests should be submitted through GitHub issues.

When reporting a bug, please include:

- Foundry version
- game system and version
- whether you are using the default sheet or Tidy 5e
- any relevant supporting modules
- exact reproduction steps

When suggesting an enhancement, please describe the table workflow problem you are trying to solve and what the expected keyboard or screen-reader workflow should be.

## Contributing

Code contributions and real table feedback are welcome, especially feedback from players using keyboard-only or screen-reader-driven workflows.
