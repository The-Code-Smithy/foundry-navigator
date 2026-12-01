# Foundry Navigator - Progress Notes

Last updated: 2026-12-01. This is a handoff file so work can resume after a folder move or laptop reload. Planned features and tasks live on the Foundry Navigator Trello board (https://trello.com/b/SA7joSlc/foundry-navigator), which replaced `BACKLOG.md` on 2026-12-01; released changes live in `CHANGELOG.md`.

## Current state

- v0.19.0 was released on 2026-12-01 from `main` and is on the Foundry module listing: initiative prompts and shortcut, rest shortcuts, Extra Attack and bonus-action attacks, Sneak Attack, combat-only enemy targets, and Tab staying inside module windows. It absorbs the unreleased v0.18.2 (author metadata). v0.18.1 was released on 2026-11-07 from `main`. The release workflow attached `module.json` and `module.zip`. v0.17.2 was never released, so the release before it was v0.17.1, the last one supporting Foundry v13.
- `test-world-seed` was merged into `main` for the release. Run `git status` and `git log` for what is committed.
- The full suite passes 52 of 52 on Foundry 14.370 with dnd5e 6.0.6 and Tidy 5e 14.4.1 (Chromium only; Firefox is not tested yet). An earlier set of 20 tests also passed on 14.369.

## Current focus

Next session plan, set by the user on 2026-11-07, in this order:

1. Test infrastructure: fast Node tests that don't need Foundry, for logic such as target filtering and keybinding migration, and Playwright starting the Foundry test instance itself so the manual launch step goes away.
2. Accessible D&D 5e level-up, the Now cards on the Trello board.
3. Keyboard area-effect placement. The feasibility notes are on its Trello card.

Initiative, rests and attack follow-ups were moved ahead of this plan on 2026-11-28 and are done in v0.19.0. On 2026-12-01 the test suite was sped up: the browser suite went from 6.1 minutes to about 2.4 by logging in once per run, and the logic tests moved to Node, where they take about 1 second. See Running the tests.

The v0.18.1 fixes are listed in `CHANGELOG.md`. The main install has them, and the user checked everything by hand on 2026-11-07 except a real screen reader. Publishing a GitHub release is what triggers the release workflow.

## Known gaps

- The "No living enemies to target." announcement is tested on both attack paths, but it is polite and the roll dialog's assertive narration follows right after it. Check with a real screen reader that it is actually heard.
- `roll-application.js` reads `flags.dnd5e.roll.type`, which dnd5e 6 doesn't set. Healing is detected through the activity type instead, and a real potion is now tested.
- If a player picks a potion target, then cancels the Use Ability dialog, that target stays staged. Using the same potion later without the picker, such as with the mouse, could heal the old target. Not tested or fixed.
- Multi-target healing (Mass Healing Word, Prayer of Healing, Mass Cure Wounds) and temporary HP spells (Heroism, False Life) are deliberately left out of the target picker. From the sheet they still roll without applying anything, and focus may be lost afterward.
- The default dnd5e sheet is covered for a keyboard attack through the GM, a potion and Cure Wounds on the player, and the mouse-click setting. Healing an ally and the combat-turn picker are tested on the Tidy sheet only.
- By default, the target picker appears for keyboard use only. A mouse click skips it, so nobody is healed unless the healing is applied from the chat card. A player can turn on the Use Target Picker for Mouse Clicks setting, added 2026-11-07, to get the picker on mouse clicks too. It is tested for a potion only, not for attacks or spells.
- Screen reader activation in browse mode is expected to reach the picker through the assistive click path, but no real screen reader has been tested on it.
- The target picker skips itself silently when the scene has no visible tokens.
- The suite has never run with Midi-QOL, though a keyboard potion use worked by hand in a world running it.
- A player who owns a shared actor gets the combat-turn picker on that actor's turn, because the check is ownership.
- The spell branch in `activateWeaponItem` looks unreachable for players, because the combat-turn picker lists only weapons.
- Automated tests can't show how a real screen reader sounds. The user plans a manual walkthrough before updating their remote Foundry games.
- Open design question: with no valid targets, the attack still continues to the roll dialog. Keep that, or stop at the announcement?

## Decisions

- Compatibility is needed only within v14. v13 support is not needed.
- v0.18.1 sets `minimum: "14"`. Older releases remain available for v13 users. Revisit only if there is real demand.

## Running the tests

Run `npm test`. It runs the Node unit tests in `tests/unit` (about 1 second, no Foundry needed; `npm run test:unit` runs only these), then the browser suite (`npm run test:browser`), which:

1. Copies the module files from the repo into the test install, so the tests never run stale code.
2. Starts the 14.370 test instance with the test world, unless one is already running at port 30001. Run `npm run test:server` in another terminal to keep one running and skip Foundry's startup on every run.
3. Reseeds the world, and stops if the running instance loaded an older `module.json` than the repo's. Foundry reads the manifest only at startup, so restart the instance after changing it.
4. Runs the tests.

The player and the GM log in once and stay logged in for the whole browser run. Before each test, the fixtures in `tests/playwright/support/fixtures.js` close windows, clear the module's in-memory state, reset its player settings and dice, and clear targets. Server-side changes (HP, items, combats, Armor Class) are still each test's to undo in its `finally` block. A test that needs no GM connected asks for the `noGm` fixture.

To run part of the suite, name the files: `npx playwright test attacks healing`. `npm run test:failed` reruns only the tests that failed last time. Set `FN_SKIP_SEED=1` to skip the reseed, and `FN_BROWSER_LOGS=1` to see the browser console. Tests run headless; add `--headed` to watch. If Playwright reports a missing browser, run `npx playwright install chromium`.

The paths and port are in `tests/test-environment.js` and can be overridden with `FOUNDRY_URL`, `FOUNDRY_APP_PATH` and `FOUNDRY_DATA_PATH`. The setup refuses to use the real Foundry data folder.

The browser specs are split by area (`shortcuts`, `announcements`, `combat-tunnel`, `attacks`, `healing`, `initiative-and-rest`, `item-use-intercept`), with shared helpers in `tests/playwright/support/`.

### Rebuilding the test world

The world's contents come from `tests/seed/seed-world.js`, so only an empty world is needed:

1. Create a dnd5e world with the ID `foundry-navigator-tests`.
2. Enable Foundry Navigator, Tidy 5e Sheets, and libWrapper.
3. Keep the Gamemaster user free of a password.

### Warnings

- The seed deletes every actor, scene, combat, and chat message in the world. It refuses to run on any other world.
- Never run the suite against a real campaign. The combat test permanently changes the character.
- The main install at `%LOCALAPPDATA%\FoundryVTT\Data\modules\foundry-navigator` is a plain copy, not a link to this repo. Test runs update only the test install, so copy the release files (`module.json`, `scripts`, `styles`, `README.md`, `README.html`, `CHANGELOG.md`, `LICENSE`) to the main install when the user wants to try a change.

## Foundry 14.370

- A side-by-side Node.js install is at `C:\foundry\14370`, with data in `C:\foundry\data-14.370`, on port 30001 with UPnP off.
- Start it from that folder with `node main.js --dataPath=C:\foundry\data-14.370 --port=30001`. Restart it after adding systems, modules, or worlds on disk.
- The suite passed there, so the module needs no changes for 14.370.
- System Node was updated to 24.22.2, and the suite passes on 14.370 with it. Stay on the 24.x line: the newest Node LTS is 26, and Foundry v14 is documented for Node 24.
- The main install was upgraded to 14.370 on 2026-11-05. The installer went over the old version and kept all worlds and data. It runs its own bundled Node 24.22.1, which includes the 24.22.1 security release, so it doesn't use system Node.
- The main install's `options.json` had `upnp: true` when checked.
