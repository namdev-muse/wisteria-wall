# Devlog — The Wisteria Wall

## v1.0.0 — M6, release (2026-12-26)

- Release-only bump from the playtested v0.5.0 build: no
  gameplay, feel or UI code changes. Twelve walls, shade
  drift / aphids / pruning bound on VII–XII, solver-certified
  pars, PEAK visual scorecard avg 2.6 with no category below
  2, final live playthrough FUN GO.

## v0.5.0 — M5, the PEAK max-out (2026-12-26)

- Materials: plaster gains weather stains and hairline cracks,
  the lawn mossy patches and flower flecks, the roof a
  procedural tile texture, trellis laths real wood grain.
- Readability: untouched blossom hooks sit on a plum halo with
  a bigger brass ring and a more saturated dim raceme; thorn
  brambles get pale thorn tips and crimson hips so they never
  read as hooks; sun patches gain a golden halo; attached
  aphids are bigger with a dark saddle stripe; the tendril is
  thicker with larger leaves and a hero tip curl.
- World: dusk stars and cloud silhouettes, established
  wisteria racemes swagging the eaves, corner climbers, a box
  hedge along the wall base, foreground flower drifts and
  picket-fence wings; the shade wash is now a dusk gradient.
- Menu/HUD: the garden-label board is compact enough that all
  twelve wall cards fit at 720p and more of the live wall
  shows beside it; the plant-tag HUD is slimmer, hook pips
  larger, and the boxed-in banner is a proper stamped label.

## v0.4.0 — M4, the depth systems unsealed (2026-12-26)

- Shade drift binds on VII (par 26→27), aphids on VIII
  (29→30), pruning with shade on IX (30→32; shade cadence
  eased to every 14 grows so the shears stay the lesson, not
  the surcharge), and all three combine on X (33→35), XI
  (30→33) and XII (35→39). Budgets re-set to bound par + 6;
  hints now teach the bound rules instead of foreshadowing.
- Solver rewritten as ordered-path A*: state carries the vine
  path, grow count, spent suns and aphid segment indices, so
  shade surcharges, aphid spread/nibble and prune actions are
  all modelled. Ablation certified: bound par strictly above
  sealed par on every wall VII–XII. Greedy and random bots
  still fail everywhere under the bound rules.
- On the wall: the plum shade wash now covers exactly the
  shaded columns with a pale preview of the next; aphid seeds
  get a warning ring and attached aphids ride the vine as
  plump green bodies spreading toward the tip; rule chips go
  live per wall, the prune button unseals from IX, and boxed
  tips on pruning walls are told to press X.

## v0.3.0 — M3, the full twelve walls (2026-12-26)

- Walls VII–XII laid out, depth systems still sealed, dusk
  deepening to night: VII The Westering Shade (10×7, par 26 —
  west hooks early, east pocket last; hint foreshadows shade
  drift), VIII The Aphid Bridge (10×7, par 29 — bridge hook
  with aphid seeds on both mouths), IX The Pruning Pocket
  (10×7, par 30 — horizontal thorn hedge, one bridge, corner
  pocket last; hint foreshadows the shears), X The Three
  Chambers (11×7, par 33 — two hedges, finish a chamber before
  leaving it), XI The Spiral Trellis (11×7, par 30 — thorns
  curl round a heart hook that is a bridge, not a destination),
  XII The Night Wall (11×7, par 35 — six hooks, two thorn
  columns, east pocket last).
- Pars certified by the A* solver; greedy nearest-hook bot
  boxes in on all twelve walls; seeded random bots clear ~0%.
  Wall VII's solver line under bound shade costs 27 against
  sealed 26 and still wins inside budget — the M4 systems have
  room to bite without breaking the walls.
- Menu cards compacted so all twelve plant tags fit the board;
  the duplicated "Garden labels" control on the last wall's
  win overlay is fixed.

## v0.2.0 — M2, six walls (2026-12-26)

- Walls IV–VI, dusk deepening per wall: IV The Side Pocket
  (9×6, par 21 — east side pocket between thorns, slipped
  into from the north last), V The Two Mouths (9×7, par 28 —
  the middle hook is a bridge with two mouths across a thorn
  hedge; cross once, after finishing the west side), VI The
  Long Wall (10×7, par 32 — the whole cottage, east pocket
  last, and a sun patch in a thorn arch whose detour costs
  more water than it refunds).
- Solver upgraded from Dijkstra to A* (admissible MST heuristic
  over true grid distances, minus unspent sun refunds): Wall
  III certification drops from 125k explored states to 1.3k,
  and the 10×7 Wall VI certifies in ~66k. Pars I–III unchanged.
- Greedy nearest-hook bot boxes in on all six walls; seeded
  random bots clear ≤0.43% (IV 0.03%, V 0.00%, VI 0.07%).

## v0.1.0 — M1 core build (2026-12-25, local)

Game #67, first 3D game of the next loop, chained from The
Winter Larder finale. Built locally; repo creation, Pages and
the live playtest belong to the first milestone run.

- One verb: **grow**. Tendril tip grows one trellis cell per
  tap (WASD / arrows / click a neighbouring cell); grown vine
  is permanent and cannot be crossed. Touch every blossom hook
  within the water budget (par + 6); sun patches refund 2.
  Named free denials (off the wall / shutter / thorns / own
  vine / after win or lose), instant free regrow, S/A/B blossom
  stamp against BFS solver par.
- Three walls, solver-certified: I The First Tendril (par 14),
  II The Thorn Hedge (par 15), III The Pocket Hook (par 20).
  Every wall plants a pocket hook the greedy
  nearest-hook bot dives into and boxes itself in; seeded
  random bots clear ≤0.43%; no-input fails everywhere.
- Depth systems defined in `physics.js`, smoke-tested bound,
  sealed in the UI as "?" chips (taught VII/VIII/IX, combined
  X–XII at M4): shade drift (growing into shade costs 2),
  aphids (spread along the vine, nibble the tip), pruning
  (X retreats the tip for 1). Shade/aphid data is already in
  the level definitions and shown subtly on the wall.
- Dusk cottage wall in Three.js 0.160.0: plaster + timber
  trellis, terracotta roof edge, louvered shutters with warm
  light, thorn brambles, brass hooks with blossom clusters,
  stone planter, lantern, garden foreground, layered sky with
  low sun. ACES tone mapping, soft shadows, fog.
- Garden-label / plant-tag UI kit: showpiece menu over the live
  animated wall, plant-tag cards with blossom stamps, sealed
  depth chips, settings (sound / volume / reduce shake /
  reduce flashing) wired and persisted, ranks persisted.
- Web Audio SFX, grow pops, leaf/blossom particles, falling
  petals, floaters, gentle camera sway.
- Tests: smoke (sim + depth bound/sealed), bot (BFS par
  certification, random/greedy/no-input failure, shade
  ablation), tail-check, headless render-check with size sweep
  and screenshots.
