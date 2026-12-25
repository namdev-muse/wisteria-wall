// The Wisteria Wall v0.4.0 — bot harness: ordered-path A*
// solver certifies bound par for every wall (shade surcharge,
// aphid spread/nibble and prune actions modelled); seeded
// random, greedy-nearest-hook and no-input bots must fail
// under the bound rules. Ablation: bound par strictly above
// sealed par on every wall VII-XII.
import {
  LEVELS, createState, applyAction, hooksTouched,
} from '../physics.js';

let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : '')); }
}

// A* over the ordered vine path (M4 bound solver): state is
// (path, grows, sunMask, aphid segment indices) because shade
// surcharge depends on grows, aphids spread along the path and
// can nibble the tip segment off, and pruning retreats along
// it. Edge costs: grow 1 (2 into a shaded column, -2 refund on
// an unspent sun patch), prune 1. Wait is excluded — cadences
// count grows, so waiting can never help. Heuristic is
// admissible: MST over tip + untouched hooks using true grid
// distances (blocked respected, vine ignored), minus 2 per
// unspent sun patch; shade/aphid/prune effects only add cost,
// so the first goal popped is the certified bound par. The cap
// (level.par) prunes states that cannot beat par without
// affecting the optimality proof.
export function solve(level, rules = level.rules, cap = level.par) {
  const idx = (x, y) => y * level.w + x;
  const blocked = new Set(level.blocked.map((b) => idx(b.x, b.y)));
  const hooks = level.hooks.map(([x, y]) => idx(x, y));
  const suns = level.suns.map(([x, y]) => idx(x, y));
  const seeds = new Set(level.aphidSeeds.map(([x, y]) => idx(x, y)));
  const N = level.w * level.h, dist = [];
  for (let s0 = 0; s0 < N; s0++) {
    const d = new Array(N).fill(Infinity);
    if (!blocked.has(s0)) {
      d[s0] = 0;
      const q = [s0];
      while (q.length) {
        const cur = q.shift();
        const x = cur % level.w, y = Math.floor(cur / level.w);
        for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= level.w || ny >= level.h) continue;
          const ni = idx(nx, ny);
          if (blocked.has(ni) || d[ni] !== Infinity) continue;
          d[ni] = d[cur] + 1;
          q.push(ni);
        }
      }
    }
    dist.push(d);
  }
  const hCache = new Map();
  function heur(mask, tip, sunMask) {
    const ck = mask.toString() + ':' + tip + ':' + sunMask;
    const hit = hCache.get(ck);
    if (hit !== undefined) return hit;
    const left = hooks.filter((h) => !((mask >> BigInt(h)) & 1n));
    let out = 0;
    if (left.length) {
      const nodes = [tip, ...left];
      const inTree = new Set([0]);
      let total = 0;
      while (inTree.size < nodes.length) {
        let bestD = Infinity, bestJ = -1;
        for (const i of inTree) {
          for (let j = 0; j < nodes.length; j++) {
            if (inTree.has(j)) continue;
            const d = dist[nodes[i]][nodes[j]];
            if (d < bestD) { bestD = d; bestJ = j; }
          }
        }
        if (bestJ < 0) { total = Infinity; break; }
        total += bestD;
        inTree.add(bestJ);
      }
      let unspent = 0;
      suns.forEach((sun, i) => { if (!(sunMask & (1 << i))) unspent++; });
      out = total - 2 * unspent;
    }
    hCache.set(ck, out);
    return out;
  }
  // node: [f, g, pathStr, mask, grows, sunMask, aphidsStr]
  const keyOf = (n) => n[2] + '|' + n[4] + '|' + n[5] + '|' + n[6];
  const startCell = idx(level.root.x, level.root.y);
  const start = [0, 0, String.fromCharCode(startCell),
    1n << BigInt(startCell), 0, 0, ''];
  start[0] = heur(start[3], startCell, 0);
  const best = new Map([[keyOf(start), 0]]);
  const parent = new Map();
  const heap = [start];
  const less = (a, b) => a[0] < b[0] || (a[0] === b[0] && a[1] > b[1]);
  const push = (n) => {
    heap.push(n);
    let i = heap.length - 1;
    while (i > 0) {
      const par = (i - 1) >> 1;
      if (!less(heap[i], heap[par])) break;
      [heap[par], heap[i]] = [heap[i], heap[par]]; i = par;
    }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let sm = i;
        if (l < heap.length && less(heap[l], heap[sm])) sm = l;
        if (r < heap.length && less(heap[r], heap[sm])) sm = r;
        if (sm === i) break;
        [heap[sm], heap[i]] = [heap[i], heap[sm]]; i = sm;
      }
    }
    return top;
  };
  let explored = 0;
  const DIRS = [[0, 1, 'up'], [1, 0, 'right'], [0, -1, 'down'], [-1, 0, 'left']];
  while (heap.length) {
    const node = pop();
    const [f, g, pathStr, mask, grows, sunMask, aphidsStr] = node;
    explored++;
    if (best.get(keyOf(node)) < g) continue;
    const tip = pathStr.charCodeAt(pathStr.length - 1);
    if (hooks.every((h) => (mask >> BigInt(h)) & 1n)) {
      const acts = [];
      let k = keyOf(node);
      while (parent.has(k)) {
        const [pk, a] = parent.get(k);
        acts.push(a); k = pk;
      }
      return { par: g, explored, dirs: acts.reverse() };
    }
    if (f > cap) continue;
    const tx = tip % level.w, ty = Math.floor(tip / level.w);
    const shadeCols = rules.shade
      ? Math.min(level.w, Math.floor(grows / level.shadeEvery)) : 0;
    const aphids = aphidsStr ? aphidsStr.split(',').map(Number) : [];
    const succ = [];
    for (const [dx, dy, dir] of DIRS) {
      const nx = tx + dx, ny = ty + dy;
      if (nx < 0 || ny < 0 || nx >= level.w || ny >= level.h) continue;
      const ni = idx(nx, ny);
      if (blocked.has(ni) || ((mask >> BigInt(ni)) & 1n)) continue;
      let ng = g + (rules.shade && nx < shadeCols ? 2 : 1);
      let nSun = sunMask;
      const si = suns.indexOf(ni);
      if (si >= 0 && !(nSun & (1 << si))) { nSun |= (1 << si); ng -= 2; }
      const nGrows = grows + 1;
      let nPath = pathStr + String.fromCharCode(ni);
      let nMask = mask | (1n << BigInt(ni));
      let nAphids = aphids;
      if (rules.aphids) {
        nAphids = [...aphids];
        if (seeds.has(ni)) nAphids.push(nPath.length - 1);
        if (nGrows % level.aphidEvery === 0 && nAphids.length) {
          const survivors = [];
          for (const a of nAphids) {
            const na = a + 1;
            if (na >= nPath.length - 1) {
              const cut = nPath.charCodeAt(nPath.length - 1);
              nPath = nPath.slice(0, -1);
              nMask &= ~(1n << BigInt(cut));
            } else survivors.push(na);
          }
          nAphids = survivors.filter((a) => a < nPath.length - 1);
          if (nPath.length === 0) continue;
        }
      }
      succ.push([[0, ng, nPath, nMask, nGrows, nSun, nAphids.join(',')], dir]);
    }
    if (rules.pruning && pathStr.length > 1) {
      const nPath = pathStr.slice(0, -1);
      const nMask = mask & ~(1n << BigInt(tip));
      const nAphids = aphids.filter((a) => a < nPath.length);
      succ.push([[0, g + 1, nPath, nMask, grows, sunMask, nAphids.join(',')], 'prune']);
    }
    for (const [ns, act] of succ) {
      const k = keyOf(ns);
      if (best.get(k) === undefined || ns[1] < best.get(k)) {
        const h = heur(ns[3], ns[2].charCodeAt(ns[2].length - 1), ns[5]);
        if (ns[1] + h > cap) continue;
        ns[0] = ns[1] + h;
        best.set(k, ns[1]);
        parent.set(k, [keyOf(node), act]);
        push(ns);
      }
    }
  }
  return { par: null, explored, dirs: [] };
}

function replay(level, dirs, rules) {
  let s = createState(level.n);
  for (const d of dirs) {
    const r = d === 'prune'
      ? applyAction(s, { type: 'prune' }, rules)
      : applyAction(s, { type: 'grow', dir: d }, rules);
    if (!r.ok) return { state: s, ok: false, denial: r.denial };
    s = r.state;
  }
  return { state: s, ok: true };
}

// Greedy: always grow to the legal cell nearest (Manhattan) an
// untouched hook; ties broken up/right/down/left. No lookahead.
function greedyBot(level) {
  let s = createState(level.n);
  const DIRS = [[0, 1, 'up'], [1, 0, 'right'], [0, -1, 'down'], [-1, 0, 'left']];
  for (let step = 0; step < 300 && s.status === 'playing'; step++) {
    const tip = s.path[s.path.length - 1];
    const vine = new Set(s.path.map((c) => c.x + ',' + c.y));
    const left = level.hooks.filter(([x, y]) => !vine.has(x + ',' + y));
    let bestDir = null, bestD = Infinity;
    for (const [dx, dy, dir] of DIRS) {
      const nx = tip.x + dx, ny = tip.y + dy;
      if (nx < 0 || ny < 0 || nx >= level.w || ny >= level.h) continue;
      if (vine.has(nx + ',' + ny)) continue;
      if (level.blocked.some((b) => b.x === nx && b.y === ny)) continue;
      const d = Math.min(...left.map(([hx, hy]) =>
        Math.abs(hx - nx) + Math.abs(hy - ny)));
      if (d < bestD) { bestD = d; bestDir = dir; }
    }
    if (!bestDir) return { won: false, reason: 'boxed in', moves: s.moves };
    s = applyAction(s, { type: 'grow', dir: bestDir }).state;
  }
  return { won: s.status === 'won', reason: s.status, moves: s.moves };
}

function randomBot(level, seed) {
  let sd = seed >>> 0;
  const rnd = () => {
    sd = (sd * 1664525 + 1013904223) >>> 0;
    return sd / 4294967296;
  };
  let s = createState(level.n);
  const DIRS = ['up', 'right', 'down', 'left'];
  for (let step = 0; step < 300 && s.status === 'playing'; step++) {
    const legal = DIRS.filter((dir) =>
      applyAction(s, { type: 'grow', dir }).ok);
    if (!legal.length) return false;
    s = applyAction(s, { type: 'grow', dir: legal[Math.floor(rnd() * legal.length)] }).state;
  }
  return s.status === 'won';
}

const report = {};
for (const level of LEVELS) {
  const t0 = Date.now();
  const sol = solve(level);
  const ms = Date.now() - t0;
  check(`wall ${level.n} solver par ${level.par} certified`,
    sol.par === level.par, `solver ${sol.par} explored ${sol.explored} in ${ms}ms`);
  const rep = replay(level, sol.dirs);
  check(`wall ${level.n} solver line replays to a win at par`,
    rep.ok && rep.state.status === 'won' && rep.state.moves === level.par,
    `${rep.state.status} ${rep.state.moves}`);
  check(`wall ${level.n} solver touches every hook`,
    hooksTouched(rep.state) === level.hooks.length);

  const greedy = greedyBot(level);
  check(`wall ${level.n} greedy-nearest-hook bot fails`,
    !greedy.won, JSON.stringify(greedy));

  // No-input bot: waits until the water is gone.
  let idle = createState(level.n);
  for (let i = 0; i < 60 && idle.status === 'playing'; i++) {
    idle = applyAction(idle, { type: 'wait' }).state;
  }
  check(`wall ${level.n} no-input bot fails`, idle.status === 'lost');

  const trials = 3000;
  let clears = 0;
  for (let i = 0; i < trials; i++) {
    if (randomBot(level, 987654321 + i * 7919)) clears++;
  }
  const pct = 100 * clears / trials;
  check(`wall ${level.n} random bot clears ~0% (${pct.toFixed(2)}%)`, pct < 1,
    `${clears}/${trials}`);
  report[level.n] = { par: sol.par, explored: sol.explored, ms, greedy, randomPct: +pct.toFixed(2) };
  console.log(`  wall ${level.n}: par ${sol.par} explored ${sol.explored} (${ms}ms)` +
    ` greedy ${greedy.reason} at ${greedy.moves} random ${pct.toFixed(2)}%`);
}

// Depth ablation: bound par strictly above sealed par on
// every wall where a depth system binds (VII-XII).
for (const level of LEVELS.slice(6)) {
  const sealed = solve(level,
    { shade: false, aphids: false, pruning: false }, level.par);
  check(`wall ${level.n} bound par ${level.par} strictly above sealed ${sealed.par}`,
    sealed.par !== null && level.par > sealed.par,
    `sealed ${sealed.par} bound ${level.par}`);
  console.log(`  ablation wall ${level.n}: sealed ${sealed.par} -> bound ${level.par}`);
}

console.log(`bot: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
