// The Wisteria Wall v0.4.0 — pure deterministic sim.
// No DOM, no randomness: tendril growth, blossom hooks, sun
// patches, named denials and ranks live here; the browser only
// animates them.
export const VERSION = '0.4.0';

// One verb: GROW. A wisteria tendril tip grows one trellis cell
// per tap (WASD / arrows, or click a neighbouring cell). Grown
// vine is permanent and cannot be crossed — your own vine blocks
// you, so the route you make is the wall you climb. Touch every
// blossom hook to win. Each grow costs 1 water (move) against a
// budget of par + 6; growing into a sun patch refunds 2 water,
// once per patch. Rank S/A/B against BFS solver par. R restarts
// free, P pauses, M mutes, . waits (costs 1). Every refusal is
// named and free: grow into a shutter, into thorns, into your
// own vine, off the wall, or after the wall is won/lost.
//
// Depth systems, unsealed at M4 (v0.4.0): shade drift binds on
// VII, aphids on VIII, pruning (with shade, already taught) on
// IX, and all three combine on X-XII. Each level carries its
// rules field; Walls I-VI keep all three sealed, but shade
// cadence, aphid seeds and aphid cadence are in the level data
// and shown subtly there. Bound pars are certified by the
// ordered-path A* solver in tests/bot.js; ablation: every bound
// wall's par is strictly above its sealed par (VII 26->27,
// VIII 29->30, IX 30->32, X 33->35, XI 30->33, XII 35->39):
//   shade   — every shadeEvery successful grows, the evening
//             shade takes one more column from the west edge.
//             Growing into a shaded column costs 2 water
//             instead of 1 (the tendril reaches for light).
//   aphids  — aphid seed cells sit on the trellis. Growing onto
//             a seed attaches an aphid to that vine segment.
//             Every aphidEvery successful grows, each aphid
//             spreads one segment along the grown vine toward
//             the tip. If an aphid reaches the tip segment, the
//             tip is nibbled off (that segment is lost, the
//             aphid is shaken off with it; a hook on the lost
//             segment must be touched again, a spent sun patch
//             stays spent). Nibbling the root itself loses.
//   pruning — X prunes the last grown segment: the tip retreats
//             one cell, costs 1 water, frees the cell (sun
//             patches stay spent). The escape when the vine
//             boxes itself in — but it retreats toward any
//             aphids behind it, and the shade keeps coming.
// The wall shows soil, sun and hooks, never the move sequence.
// Par is a count, certified by the BFS solver in tests/bot.js.

const T = (x, y) => ({ x, y, kind: 'thorn' });
const S = (x, y) => ({ x, y, kind: 'shutter' });

export const LEVELS = [
  {
    n: 1, name: 'The First Tendril', place: 'South wall, early evening',
    w: 7, h: 5, root: { x: 0, y: 0 },
    hooks: [[0, 4], [6, 3], [6, 0]],
    suns: [[3, 0]],
    blocked: [S(1, 4), T(2, 2), T(4, 1)],
    shadeEvery: 6, aphidEvery: 4, aphidSeeds: [[5, 0], [2, 3]],
    rules: { shade: false, aphids: false, pruning: false },
    par: 14, budget: 20,
    hint: 'Grow with WASD or arrows (or click a neighbouring cell). Touch every blossom hook — but a hook in a pocket is a full stop: visit it last. Sun patches refund water.',
    sky: [0x5d6fa8, 0xf2c48d], fog: 0xe8c39a, sun: 0xffd9a0, sunAt: [-9, 4.5],
  },
  {
    n: 2, name: 'The Thorn Hedge', place: 'Below the cottage window',
    w: 8, h: 5, root: { x: 1, y: 0 },
    hooks: [[0, 4], [7, 4], [4, 3]],
    suns: [[4, 0], [6, 2]],
    blocked: [S(1, 4), T(2, 2), T(3, 2), T(4, 2), S(6, 1)],
    shadeEvery: 5, aphidEvery: 4, aphidSeeds: [[5, 1], [3, 3]],
    rules: { shade: false, aphids: false, pruning: false },
    par: 15, budget: 21,
    hint: 'The thorn hedge bars the middle of the wall. Go around it, drink the sun patches on the way, and save the pocket hook by the shutter for last.',
    sky: [0x54649c, 0xeeb27e], fog: 0xe2b58e, sun: 0xffcf92, sunAt: [-10, 3.8],
  },
  {
    n: 3, name: 'The Pocket Hook', place: 'Around the shutters, dusk coming',
    w: 8, h: 6, root: { x: 0, y: 0 },
    hooks: [[3, 3], [7, 5], [7, 0], [0, 2]],
    suns: [[2, 0], [6, 3]],
    blocked: [T(2, 3), T(4, 3), T(3, 4), S(5, 1), S(5, 4), T(1, 4)],
    shadeEvery: 5, aphidEvery: 3, aphidSeeds: [[6, 0], [4, 2]],
    rules: { shade: false, aphids: false, pruning: false },
    par: 20, budget: 26,
    hint: 'One hook sits in a thorn pocket mid-wall. Pass its mouth, loop the whole wall for the corner hooks, and grow into the pocket last of all.',
    sky: [0x4a568c, 0xe8a878], fog: 0xdba888, sun: 0xffc184, sunAt: [-10, 3.2],
  },
  {
    n: 4, name: 'The Side Pocket', place: 'East wall, shutters closing',
    w: 9, h: 6, root: { x: 0, y: 0 },
    hooks: [[8, 0], [0, 5], [4, 5], [8, 3]],
    suns: [[4, 0], [5, 3]],
    blocked: [T(8, 2), T(8, 4), T(2, 2), T(3, 2), T(6, 2), S(3, 4), S(6, 4)],
    shadeEvery: 5, aphidEvery: 4, aphidSeeds: [[7, 1], [2, 5]],
    rules: { shade: false, aphids: false, pruning: false },
    par: 21, budget: 27,
    hint: 'The east hook sits in a side pocket between thorns. Loop the wall first — top, then bottom — and slip into the pocket from the north, last of all.',
    sky: [0x42507f, 0xe09a6e], fog: 0xd29c7c, sun: 0xffb877, sunAt: [-10, 2.8],
  },
  {
    n: 5, name: 'The Two Mouths', place: 'Either side of the thorn hedge',
    w: 9, h: 7, root: { x: 0, y: 0 },
    hooks: [[3, 0], [0, 6], [4, 3], [8, 0], [8, 6]],
    suns: [[2, 0], [6, 1]],
    blocked: [S(4, 6), S(4, 5), T(4, 4), T(4, 2), T(4, 1), T(4, 0),
      T(3, 4), T(3, 2), T(5, 4), T(5, 2)],
    shadeEvery: 5, aphidEvery: 3, aphidSeeds: [[3, 3], [7, 0]],
    rules: { shade: false, aphids: false, pruning: false },
    par: 28, budget: 34,
    hint: 'The middle hook is a bridge with two mouths: cross it once, and only once. Finish the west side of the wall before you grow through.',
    sky: [0x3a4672, 0xd98a63], fog: 0xc78f70, sun: 0xffab6b, sunAt: [-10, 2.4],
  },
  {
    n: 6, name: 'The Long Wall', place: 'The whole cottage, last light',
    w: 10, h: 7, root: { x: 0, y: 0 },
    hooks: [[9, 0], [0, 6], [9, 6], [9, 3], [1, 4]],
    suns: [[2, 0], [5, 3]],
    blocked: [T(9, 2), T(9, 4), T(4, 2), T(5, 2), T(6, 2),
      T(4, 4), T(5, 4), T(6, 4), S(2, 4), S(3, 4), S(2, 5), S(3, 5),
      S(6, 5), S(7, 5)],
    shadeEvery: 4, aphidEvery: 3, aphidSeeds: [[8, 1], [4, 6]],
    rules: { shade: false, aphids: false, pruning: false },
    par: 32, budget: 38,
    hint: 'The whole cottage at last light. Save the east pocket for last — and mind the sun patch in the thorn arch: not every patch is worth the climb.',
    sky: [0x323e66, 0xd07c5c], fog: 0xbb8268, sun: 0xff9e5f, sunAt: [-10, 2.0],
  },  {
    n: 7, name: 'The Westering Shade', place: 'West wall, shade gathering',
    w: 10, h: 7, root: { x: 0, y: 0 },
    hooks: [[0, 6], [5, 6], [9, 0], [9, 3]],
    suns: [[2, 0], [6, 3]],
    blocked: [T(9, 2), T(9, 4), T(3, 2), T(3, 3), T(3, 4),
      S(6, 5), S(7, 5), T(6, 1), T(7, 1)],
    shadeEvery: 5, aphidEvery: 3, aphidSeeds: [[8, 1], [1, 4]],
    rules: { shade: true, aphids: false, pruning: false },
    par: 27, budget: 33,
    hint: 'Shade drift binds here: every 5 grows the evening shade takes another column from the west, and growing into shade costs 2 water. Finish the west hooks early, cross the wall, and save the east pocket for last.',
    sky: [0x2c3760, 0xc97458], fog: 0xae7a62, sun: 0xff9455, sunAt: [-10, 1.8],
  },
  {
    n: 8, name: 'The Aphid Bridge', place: 'Either side of the hedge, eggs hatching',
    w: 10, h: 7, root: { x: 0, y: 0 },
    hooks: [[0, 6], [4, 3], [9, 6], [9, 0], [2, 0]],
    suns: [[6, 0], [7, 4]],
    blocked: [T(4, 6), T(4, 5), S(4, 4), T(4, 2), T(4, 1), T(4, 0),
      T(3, 4), T(3, 2), T(5, 4), T(5, 2), S(7, 2)],
    shadeEvery: 5, aphidEvery: 3, aphidSeeds: [[3, 3], [5, 3], [8, 3]],
    rules: { shade: false, aphids: true, pruning: false },
    par: 30, budget: 36,
    hint: 'Aphids bind here: growing onto a pale seed attaches one to that segment, and every 3 grows each aphid spreads a segment toward the tip — reach the tip and it is nibbled off. Finish the west side, cross the bridge once, and keep growing away from them.',
    sky: [0x273154, 0xc06a52], fog: 0xa1715e, sun: 0xff8b4e, sunAt: [-10, 1.6],
  },
  {
    n: 9, name: "The Pruning Pocket", place: 'Below the shears, light failing',
    w: 10, h: 7, root: { x: 0, y: 0 },
    hooks: [[9, 0], [5, 3], [0, 6], [9, 5]],
    suns: [[2, 0], [7, 5]],
    blocked: [T(1, 3), T(2, 3), T(3, 3), T(4, 3), T(6, 3), T(7, 3),
      T(8, 3), T(9, 3), S(2, 5), T(9, 6), T(9, 4), T(4, 2), T(6, 4)],
    shadeEvery: 14, aphidEvery: 3, aphidSeeds: [[4, 0], [6, 6]],
    rules: { shade: true, aphids: false, pruning: true },
    par: 32, budget: 38,
    hint: 'Pruning binds here, with the shade: X snips the last segment back for 1 water — the escape when the vine boxes itself in. Cross the hedge bridge once, save the corner pocket for last, and prune only when the route demands it.',
    sky: [0x222b4c, 0xb4614e], fog: 0x94675a, sun: 0xff8147, sunAt: [-10, 1.45],
  },
  {
    n: 10, name: 'The Three Chambers', place: 'Chamber by chamber into dusk',
    w: 11, h: 7, root: { x: 0, y: 0 },
    hooks: [[0, 6], [5, 6], [5, 0], [10, 6], [10, 3]],
    suns: [[2, 0], [8, 0]],
    blocked: [T(3, 1), T(3, 2), T(3, 3), T(3, 4), T(3, 5),
      T(7, 1), T(7, 2), T(7, 3), T(7, 4), T(7, 5),
      T(10, 2), T(10, 4), S(5, 3)],
    shadeEvery: 4, aphidEvery: 3, aphidSeeds: [[4, 6], [8, 6], [9, 1]],
    rules: { shade: true, aphids: true, pruning: true },
    par: 35, budget: 41,
    hint: 'All three rules bind: shade from the west, aphids on the vine, shears in hand. Two thorn hedges split the wall into three chambers — finish a chamber before you leave it, and the east pocket goes last.',
    sky: [0x1e2646, 0xa8594a], fog: 0x875e56, sun: 0xff7841, sunAt: [-10, 1.3],
  },
  {
    n: 11, name: 'The Spiral Trellis', place: 'Round the shuttered heart',
    w: 11, h: 7, root: { x: 0, y: 0 },
    hooks: [[0, 6], [10, 6], [10, 0], [5, 3], [2, 2]],
    suns: [[5, 0], [8, 4]],
    blocked: [T(2, 4), T(3, 4), T(4, 4), T(4, 3), T(4, 2),
      T(6, 2), T(7, 2), T(7, 3), T(7, 4), S(8, 6), S(2, 0)],
    shadeEvery: 4, aphidEvery: 3, aphidSeeds: [[3, 6], [5, 2]],
    rules: { shade: true, aphids: true, pruning: true },
    par: 33, budget: 39,
    hint: 'Shade, aphids and shears all bind. Thorns curl round a hook at the heart of the wall — spiral in past it, out along the bottom, and up the east side before the shade and the aphids close in.',
    sky: [0x1a2140, 0x9c5146], fog: 0x7a5652, sun: 0xff6f3b, sunAt: [-10, 1.15],
  },
  {
    n: 12, name: 'The Night Wall', place: 'The whole cottage, night falling',
    w: 11, h: 7, root: { x: 0, y: 0 },
    hooks: [[0, 6], [5, 6], [10, 6], [10, 0], [5, 0], [10, 3]],
    suns: [[2, 0], [8, 3]],
    blocked: [T(10, 2), T(10, 4), T(3, 2), T(3, 3), T(3, 4),
      T(7, 2), T(7, 3), T(7, 4), S(5, 3), S(1, 3)],
    shadeEvery: 4, aphidEvery: 3, aphidSeeds: [[4, 6], [9, 4]],
    rules: { shade: true, aphids: true, pruning: true },
    par: 39, budget: 45,
    hint: 'The Night Wall binds everything: shade every 4 grows, aphids spreading, shears for the boxed tip. Six hooks, two thorn columns — loop the top, thread the arch for its sun, and grow into the east pocket last of all.',
    sky: [0x161c38, 0x8f4a42], fog: 0x6d4f4e, sun: 0xff6636, sunAt: [-10, 1.0],
  },
];

export function levelByN(n) {
  return LEVELS.find((l) => l.n === n) || LEVELS[0];
}

const key = (x, y) => x + ',' + y;

export function createState(levelN) {
  const level = levelByN(levelN);
  return {
    levelN: level.n,
    path: [{ x: level.root.x, y: level.root.y }],
    moves: 0,
    grows: 0,
    status: 'playing', // 'playing' | 'won' | 'lost'
    lostReason: null, // 'water' | 'aphid'
    sunUsed: [],
    aphids: [], // [{ index }] — segment index along path
  };
}

export function tipOf(state) {
  return state.path[state.path.length - 1];
}

export function hooksTouched(state) {
  const level = levelByN(state.levelN);
  const vine = new Set(state.path.map((c) => key(c.x, c.y)));
  return level.hooks.filter(([x, y]) => vine.has(key(x, y))).length;
}

export function shadeCols(state, rules) {
  const level = levelByN(state.levelN);
  if (!rules.shade) return 0;
  return Math.min(level.w, Math.floor(state.grows / level.shadeEvery));
}

export function rankFor(level, moves) {
  if (moves <= level.par) return 'S';
  if (moves <= level.par + 3) return 'A';
  if (moves <= level.budget) return 'B';
  return null;
}

function resolveRules(level, override) {
  return { ...level.rules, ...(override || {}) };
}

function clone(state) {
  return {
    ...state,
    path: state.path.map((c) => ({ ...c })),
    sunUsed: [...state.sunUsed],
    aphids: state.aphids.map((a) => ({ ...a })),
  };
}

const DIRS = {
  up: { dx: 0, dy: 1 }, down: { dx: 0, dy: -1 },
  left: { dx: -1, dy: 0 }, right: { dx: 1, dy: 0 },
};

export function legalGrows(state, rulesOverride) {
  const level = levelByN(state.levelN);
  const blocked = new Set(level.blocked.map((b) => key(b.x, b.y)));
  const vine = new Set(state.path.map((c) => key(c.x, c.y)));
  const tip = tipOf(state);
  const out = [];
  for (const [name, d] of Object.entries(DIRS)) {
    const nx = tip.x + d.dx, ny = tip.y + d.dy;
    if (nx < 0 || ny < 0 || nx >= level.w || ny >= level.h) continue;
    if (blocked.has(key(nx, ny)) || vine.has(key(nx, ny))) continue;
    out.push(name);
  }
  return out;
}

// Apply one action. Returns { state, ok, denial, events }.
// Denials are named, free, and leave the state untouched.
export function applyAction(input, action, rulesOverride) {
  const level = levelByN(input.levelN);
  const rules = resolveRules(level, rulesOverride);
  const deny = (denial) => ({ state: input, ok: false, denial, events: [] });

  if (input.status === 'won') {
    return deny('The wall is already in bloom — regrow it with R, or take the next wall.');
  }
  if (input.status === 'lost') {
    return deny('The light has gone from this wall — press R and grow it again.');
  }

  const state = clone(input);
  const events = [];

  if (action.type === 'wait') {
    state.moves += 1;
    events.push({ kind: 'wait' });
    return finish(state, level, rules, events);
  }

  if (action.type === 'prune') {
    if (!rules.pruning) {
      return deny('Pruning is still sealed — the shears are taught on Wall IX.');
    }
    if (state.path.length <= 1) {
      return deny('Nothing to prune — the tip is the root itself.');
    }
    const cut = state.path.pop();
    state.moves += 1;
    // Aphids on the pruned segment fall off with it.
    state.aphids = state.aphids.filter((a) => a.index < state.path.length);
    events.push({ kind: 'prune', x: cut.x, y: cut.y });
    return finish(state, level, rules, events);
  }

  if (action.type !== 'grow' || !DIRS[action.dir]) {
    return deny('The tendril does not know that way.');
  }
  const d = DIRS[action.dir];
  const tip = tipOf(state);
  const nx = tip.x + d.dx, ny = tip.y + d.dy;

  if (nx < 0 || ny < 0 || nx >= level.w || ny >= level.h) {
    return deny('That is off the wall — the trellis ends there.');
  }
  const block = level.blocked.find((b) => b.x === nx && b.y === ny);
  if (block) {
    return deny(block.kind === 'shutter'
      ? 'The shutter is shut — the vine cannot grow through it.'
      : 'Thorns bar that cell — grow around them.');
  }
  if (state.path.some((c) => c.x === nx && c.y === ny)) {
    return deny('Your own vine is already there — it cannot be crossed.');
  }

  const shaded = rules.shade && nx < shadeCols(state, rules);
  state.path.push({ x: nx, y: ny });
  state.grows += 1;
  state.moves += shaded ? 2 : 1;
  events.push({ kind: 'grow', x: nx, y: ny, shaded });

  if (level.hooks.some(([x, y]) => x === nx && y === ny)) {
    events.push({ kind: 'hook', x: nx, y: ny, touched: hooksTouched(state), total: level.hooks.length });
  }
  if (level.suns.some(([x, y]) => x === nx && y === ny) &&
      !state.sunUsed.includes(key(nx, ny))) {
    state.sunUsed.push(key(nx, ny));
    state.moves -= 2;
    events.push({ kind: 'sun', x: nx, y: ny });
  }
  if (rules.shade && state.grows % level.shadeEvery === 0) {
    events.push({ kind: 'shade', cols: shadeCols(state, rules) });
  }
  if (rules.aphids) {
    if (level.aphidSeeds.some(([x, y]) => x === nx && y === ny)) {
      state.aphids.push({ index: state.path.length - 1 });
      events.push({ kind: 'aphid-attach', x: nx, y: ny });
    }
    if (state.grows % level.aphidEvery === 0 && state.aphids.length) {
      const survivors = [];
      for (const aphid of state.aphids) {
        aphid.index += 1;
        if (aphid.index >= state.path.length - 1) {
          const nibbled = state.path.pop();
          events.push({ kind: 'aphid-nibble', x: nibbled.x, y: nibbled.y });
          if (state.path.length === 0) {
            state.status = 'lost';
            state.lostReason = 'aphid';
          }
          // The aphid is shaken off with the nibbled segment.
        } else {
          survivors.push(aphid);
        }
      }
      state.aphids = survivors.filter((a) => a.index < state.path.length - 1);
    }
  }

  return finish(state, level, rules, events);
}

function finish(state, level, rules, events) {
  if (state.status === 'playing') {
    const allHooks = hooksTouched(state) === level.hooks.length;
    if (allHooks && state.moves <= level.budget) {
      state.status = 'won';
      events.push({ kind: 'won', rank: rankFor(level, state.moves) });
    } else if (state.moves >= level.budget) {
      state.status = 'lost';
      state.lostReason = 'water';
      events.push({ kind: 'lost', reason: 'water' });
    } else if (legalGrows(state, rules).length === 0) {
      events.push({ kind: 'boxed' });
    }
  }
  return { state, ok: true, denial: null, events };
}
