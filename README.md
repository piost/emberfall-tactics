# Emberfall Tactics

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/piost/emberfall-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/piost/emberfall-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

An original turn-based tactics game in a single HTML file. Four heroes — a
knight, an archer, a splash-damage mage and a healing cleric — fight five
enemies led by a boss on a 10×7 grid. Turns run in speed order, shown in the
turn-order queue; selecting a unit paints its blue move tiles and red attack
range. Forests grant defense, hills boost attack, water and ruins block the
way, and the enemy AI pathfinds into striking distance. Clear both maps —
each one ends — to win, with an S/A/B/C grade for how cleanly you did it.
Procedural CSS/SVG art and synthesized WebAudio sound, zero external
requests, fully offline.

## Run

Play it: open `game/index.html` in any modern browser (double-click works).
No server, no build step, no internet connection needed.

Build the submission bundle (Node 22+, standard library only):

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts
```

This validates the entry file and screenshots, copies `game/` and
`screenshots/` into `out/` (wiping the previous copies first, so stale
files cannot leak into a bundle), and writes `out/dossier.json` using the
official kit's `buildDossier(dir, caps)` from `vendor/makefun-game.ts`.
`MAKEFUN_OUTPUT_DIR` defaults to `/output`; pointing it at the repository
root or `/` is refused, since the copy step deletes before it writes.

For a submission-grade check, run strict mode twice and diff — the build
is deterministic, so both runs must be byte-identical:

```sh
MAKEFUN_STRICT=1 MAKEFUN_OUTPUT_DIR=out-a node main.ts
MAKEFUN_STRICT=1 MAKEFUN_OUTPUT_DIR=out-b node main.ts
diff -r out-a out-b   # no output means identical
```

Strict mode turns a missing/short screenshot set (fewer than 3 images)
into a hard error instead of a warning; more than 4 screenshots, an empty
capture, or any screenshot over 256 KiB fails in both modes, with the
offending file named in the error.

## How to play

1. **Read the queue** — Units act one at a time in speed order (right panel,
   current unit highlighted). Heroes and enemies interleave.
2. **Move** — On a hero's turn, blue tiles are reachable this turn (forest
   costs 2). Click one to move; red frames show attack range.
3. **Strike or heal** — Click a red-ringed enemy to attack (the mage splashes
   neighbours), or a green-ringed ally for the cleric's heal. Or press
   **Wait** / Space to hold position.
4. **Use the ground** — Forest +2 DEF, hill +2 ATK and +1 DEF; water and
   ruins are impassable. The boss hits hard — soften him at range first.
5. **Clear both maps** — Survivors heal between maps and the fallen return at
   half health. Win for a grade based on rounds, survivors and kills; lose
   if the whole party falls.

Controls: mouse, or arrow keys/WASD for the cursor, Enter to confirm, Space
to wait, H for help, M to mute. Sound can be toggled in the top bar.

## Your party

| Hero | Role | How to use them |
| --- | --- | --- |
| Knight | Front-line melee | Park on a forest or hill tile and let enemies come to him; his defense soaks hits the others cannot. |
| Archer | Ranged damage | Shoot from behind the knight; reposition every turn rather than trading blows up close. |
| Mage | Splash damage | Aim at clustered enemies — the blast also catches neighbours, so a packed formation is a gift. |
| Cleric | Healer | Heal the hero the enemy AI is focusing instead of spreading small heals; a dead hero deals no damage. |

Tactics that win both maps: check the turn-order queue before committing a
move (a hero who acts again soon can afford to advance), soften the boss at
range before anyone stands next to him, and treat hills as attack tiles and
forests as defensive tiles rather than scenery. Because survivors heal
between maps and the fallen return at half health, finishing map 1 with
everyone alive matters more than finishing it fast — that is also what the
S/A/B/C grade rewards, alongside rounds taken and kills.

## Screenshots

All four are real captures from the shipped game at 1280×480:

- `screenshots/01-board.png` — opening board: party, enemies, terrain and
  the speed-ordered turn queue.
- `screenshots/02-attack-range.png` — a selected hero with blue move tiles
  and red attack range painted on the grid.
- `screenshots/03-second-map.png` — the second map, with the surviving
  party carried over from map 1.
- `screenshots/04-settlement.png` — victory settlement with the S/A/B/C
  grade breakdown.

## Repository layout

- `game/index.html` — the whole game (~54 KB, inline CSS/JS, CSS/SVG art,
  WebAudio sound, zero external requests).
- `screenshots/` — 4 screenshots, each ≤ 256 KiB, 1280×480.
- `main.ts` — deterministic build entry point (see Run above).
- `vendor/makefun-game.ts` — copied verbatim from the official make.fun kit.

## License

MIT — see [LICENSE](LICENSE). All code, art, names and sound design are
original; no third-party assets or libraries are used.

---

Built for the [make.fun](https://make.fun/) bounty
[Make the best turn-based tactics game](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).
