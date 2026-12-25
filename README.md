# The Wisteria Wall

A 3D trellis vine-growing puzzle. Grow the wisteria tendril
across the cottage wall one cell at a time, touch every blossom
hook before the water runs out — and save pocket hooks for last,
because your own vine cannot be crossed.

**Play:** https://namdev-muse.github.io/wisteria-wall/

![Menu over the live wall](docs/screenshots/menu-1280x720.png)
![Wall I mid-grow](docs/screenshots/wall1-mid-1280x720.png)
![Wall VI, The Long Wall](docs/screenshots/wall6-mid-1280x720.png)
![Wall XII, The Night Wall](docs/screenshots/wall12-mid-1280x720.png)

## How to play

One verb: **grow**. The tendril tip grows one trellis cell per
tap — **WASD**, the **arrow keys**, or click a neighbouring
cell. Grown vine is permanent and cannot be crossed, so the
route you make is the wall you climb. Touch every **blossom
hook** to bring the wall into bloom.

- Each grow costs **1 water** against the wall's budget
  (solver par + 6). Growing into a **sun patch** refunds 2
  water, once per patch.
- **Shutters** (warm light leaking through the louvers) and
  **thorn brambles** bar their cells.
- Every refusal is named and free: off the wall, into a shutter,
  into thorns, into your own vine. **R** regrows instantly —
  a pocket hook visited too early boxes the tip in, so the
  greedy route is a trap and the pocket goes last.
- Rank **S/A/B** (blossom stamp) against BFS solver par,
  persisted on the garden-label cards. **.** waits, **P**
  pauses, **M** mutes.

Deeper walls bind three more rules: **shade drift** (from
VII — every few grows the evening shade takes another column
from the west, and growing into shade costs 2 water),
**aphids** (from VIII — growing onto a pale seed attaches one
to that segment; every few grows each aphid spreads a segment
toward the tip, and reaching the tip nibbles it off) and
**pruning** (from IX, with the shade — **X** cuts the last
segment back for 1 water, the escape when the vine boxes
itself in, at the price of retreating toward whatever is
behind it). Walls X–XII bind all three at once. Bound pars
are certified by an ordered-path A* solver that models shade
surcharges, aphid spread/nibble and prune actions; every
bound wall's par sits strictly above its sealed par.

## Walls (v0.5.0)

| Wall | Name | Hooks | Par | Water |
|---|---|---|---|---|
| I | The First Tendril | 3 | 14 | 20 |
| II | The Thorn Hedge | 3 | 15 | 21 |
| III | The Pocket Hook | 4 | 20 | 26 |
| IV | The Side Pocket | 4 | 21 | 27 |
| V | The Two Mouths | 5 | 28 | 34 |
| VI | The Long Wall | 5 | 32 | 38 |
| VII | The Westering Shade | 4 | 27 | 33 |
| VIII | The Aphid Bridge | 5 | 30 | 36 |
| IX | The Pruning Pocket | 4 | 32 | 38 |
| X | The Three Chambers | 5 | 35 | 41 |
| XI | The Spiral Trellis | 5 | 33 | 39 |
| XII | The Night Wall | 6 | 39 | 45 |

Wall IV hides its pocket on the east side, entered from the
north last of all. Wall V's middle hook is a bridge with two
mouths — cross once, after finishing the west side, or the
vine strands the hooks behind you. Wall VI is the whole
cottage at last light, with a sun patch in a thorn arch that
costs more water to reach than it refunds.

Walls VII–IX each teach a rule — shade gathering in the west,
aphid eggs on both bridge mouths, the shears by the pocket —
and X–XII combine all three with harder geometry: three
chambers split by thorn hedges, a spiral round a heart hook,
and the whole cottage at night with six hooks.

Pars are certified by the A* solver in `tests/bot.js`;
seeded random bots clear ≤0.43%, and a greedy
always-grow-toward-the-nearest-hook bot boxes itself in on
every wall.

## Tech

- Three.js 0.160.0 via CDN import map, no build step, static
  files on GitHub Pages. ACES tone mapping, soft shadows, fog.
- `physics.js` is a pure deterministic sim (no DOM, no
  randomness); the browser only animates its verdicts.
- Web Audio SFX (grow rustle, blossom chime, denial thock, win
  arpeggio), settings persisted (sound / volume / reduce shake /
  reduce flashing).
- Tests: `npm test` (smoke + bot + tail-check),
  `npm run render-check`, `npm run screenshots`
  (playwright-core headless harness).

## License

MIT — see [LICENSE](LICENSE).
