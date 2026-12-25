# Devlog — The Wisteria Wall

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
