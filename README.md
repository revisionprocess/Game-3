# Game 3

**MushMash III: The Red Castle**

*Every move matters.*

A turn-based tactical dungeon crawler for the browser, played on hexes. You are Peep, a red mushroom creature, climbing out of the deep tunnels: through the dirt burrows and caves to the surface (level 5), across the overgrown forest and the grey Land of Boredom, to the Red Castle on the golden hills (level 10) and its golden key.

**Tap a hex to go there.** Each turn costs one card, and a card moves you up to its value along any route, turning as often as you like. Tap a monster to attack: the movement you have left when you reach it becomes damage. The game plays the cheapest card that does the job; tap a card first to pick it yourself. Reach the exit before you run out of cards or hearts.

- **Deck:** a fresh 21 white cards every level (six 1s, five 2s, four 3s, three 4s, two 5s, one 6). Your best 3 unused cards from the last level are shuffled in, so saving cards pays off.
- **Gold cards** (D 7, C 8, B 9, A 10) are not dealt. They lie on the map, one or two per level. They are free actions: play one and you go again before the monsters move.
- **Hearts** (heal 2) are rare, and **star shields** block every hit for the next 3 monster turns.
- **Peep grows stronger:** the hand holds 3 cards on levels 1–2, 4 on levels 3–4, 5 on levels 5–6 and 6 from level 7 (`handSizes` in `js/config.js`).
- **Health** is full at the start of every level.
- **Every level is a new random map**, generated from the run's seed (restarting a level rebuilds the same map). The journey stays the same: burrows, caves, the forest surface at level 5, the Land of Boredom, the golden hills and the Red Castle at level 10.
- **Sound effects:** soft, chiptune-style blips for steps, sword hits, pickups and hits taken, with a chime at the start of each level. There is no music. You can turn sound off in Settings or the pause menu.
- **The guide is tucked away:** tap **?** in the top bar, or choose How to play in the pause menu.

## Run it

Open `index.html` in a modern browser. There is no build step, backend or dependency; it also runs on GitHub Pages as-is.

Run the rule tests and the balance bot with Node:

```bash
node test/engine.test.js
```

Developer mode: open `index.html#dev` and press <kbd>`</kbd> to toggle the panel.

## Controls

| Input | What it does |
|---|---|
| Mouse | Hover a hex to preview the route, the card used, damage dealt and hits you would take; click to go. Click a card to choose it (click again to let the game choose) |
| Touch | Tap a hex to preview, tap it again to go. Tap a card to choose it |
| Keyboard | Arrows move the cursor, Space goes there. Space on yourself opens the hand: ◀ ▶ pick a card, Space chooses it, ▼ inspects monsters. Esc pauses |

On the board, the route shows as a dotted line. A badge on a monster shows the damage you will deal, a **!** marks monsters that will hit you back, and the hearts you would lose blink in the top bar.

## Monsters

| Monster | HP | Move | Attack |
|---|---|---|---|
| Spider | 4 | 2 | bites 1 when adjacent |
| Snake | 3 | 1 | spits 1 along a clear line, 1–4 hexes away; keeps its distance |
| Beetle | 6 | 1 | hits 2 when adjacent; stays within 2 hexes of its post and charges when you come within 4 |

## Code layout

| File | Role |
|---|---|
| `js/config.js` | Every balancing value (HP, damage, movement, deck, scoring, animation) |
| `js/engine.js` | Pure rules on a flat-topped hex grid (odd-q offset coordinates): deck and carry-over, routing, collision, items, enemy AI, threat zones, preview. No DOM; also runs in Node |
| `js/levels.js` | The ten stops on the journey (name, area, castle) plus hand-made fallback maps |
| `js/levelgen.js` | Random level generator: winding main route, rooms, branches, area terrain, monster placement; every map is validated |
| `js/sound.js` | Sound effects synthesised with the Web Audio API (no audio files) |
| `assets/peep.svg` | Peep, the hero (drawn from the supplied artwork) |
| `js/art.js` | Procedural original art: the monsters, hearts, star shields, gold cards, hex terrain, the exits |
| `js/renderer.js` | Canvas board, overlays and event animations; never changes game state |
| `js/input.js` | Keyboard to abstract commands (`up/down/left/right/ok/back`), so touch can be added later |
| `js/main.js` | State machine, menus, HUD, hand, modals, scoring, high score, dev mode |

The engine returns a list of events for each committed turn; the renderer replays them. The AI, the danger overlay and the action preview all use the same engine functions, so the forecast always matches what happens. A test checks this over thousands of random turns.

## Balancing decisions

- **Item placement follows level-design rules** (`placeItems` in `js/engine.js`). Gold cards usually sit a short detour off the main route, often in sight of a monster, so grabbing one is a risk. Bigger letters are more likely deeper in. Hearts are rare and tucked in side pockets, more likely on crowded levels. Star shields appear from level 3, on the way in, just before the first fight. Nothing spawns next to the start or in a monster's immediate reach.
- **Mercy heart:** beat a monster while you have 2 hearts or fewer and it may drop a heart (50%, once per level).
- **Lifeline:** if your deck is spent, you hold 2 cards or fewer and none can reach the exit, a D or C appears a few hexes away toward the exit (once per level).
- **Auto card choice:** for a move, the cheapest white card that reaches; gold only when nothing else will do. For an attack, the cheapest card that defeats the monster, else the hardest-hitting white card.
- **Routes:** among equally short routes, the one that picks up the most items is taken. Monsters block routes, and routes never pass through the exit.
- **Gold cards** don't draw a replacement, since they are extra cards you found.
- **Saved cards are capped at 3** (the highest values). With no cap, saved cards piled up level after level and made the late game trivial.
- **Monsters cannot stand on the exit**, and invalid moves (out of reach, a 1 into an adjacent monster) are refused without spending a card.

Difficulty target: a first-time player should struggle around levels 6–7, while an experienced player can reach the castle. Monster counts per level live in `RECIPES` in `js/levelgen.js`. Per-level win rate on generated maps for a greedy bot that reads the forecast perfectly, with no saved cards (150 maps): 100% for level 1, 94% for 2, 98% for 3, 90% for 4, 87% for 5, 73% for 6 and 7, 61% for 8, 51% for 9 and 48% for 10. It finishes about 23% of full adventures, and most of its runs end on levels 6–10.

## Known limitations

- No elephant mentor or blessings yet.
- Terrain is walls, trees and water. No traps or hazards; the Boredom fog is visual only.
- Boards are always 9 × 11.
- No music, by design.

## Publishing

The game is live at https://revisionprocess.github.io/Game-3/. Every push to `main` publishes it: the workflow in `.github/workflows/pages.yml` copies `main` to the `gh-pages` branch, which GitHub Pages serves. Don't edit `gh-pages` by hand.
