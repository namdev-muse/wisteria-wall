// The Wisteria Wall v0.1.0 — bot harness: BFS solver certifies
// par for every wall; seeded random, greedy-nearest-hook and
// no-input bots must fail. Depth ablation: binding shade on
// Wall I's solver line costs strictly more than sealed.
import {
  LEVELS, createState, applyAction, hooksTouched,
} from '../physics.js';

let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : '')); }
}

// BFS/Dijkstra over (vine mask, tip): edge cost 1, or -1 net
// when the grow lands on an unspent sun patch (sun cells are
// part of the mask, so first-touch is exact). Mask is BigInt —
// walls run past 31 cells. Best-first by net water spent.
export function solve(level) {
  const idx = (x, y) => y * level.w + x;
  const blocked = new Set(level.blocked.map((b) => idx(b.x, b.y)));
  const hooks = level.hooks.map(([x, y]) => idx(x, y));
  const suns = new Set(level.suns.map(([x, y]) => idx(x, y)));
  const start = idx(level.root.x, level.root.y);
  const key = (m, t) => m.toString() + ':' + t;
  const best = new Map(), parent = new Map();
  const heap = [];
  const push = (c, m, t) => {
    heap.push([c, m, t]);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p][0] <= heap[i][0]) break;
      [heap[p], heap[i]] = [heap[i], heap[p]]; i = p;
    }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let s = i;
        if (l < heap.length && heap[l][0] < heap[s][0]) s = l;
        if (r < heap.length && heap[r][0] < heap[s][0]) s = r;
        if (s === i) break;
        [heap[s], heap[i]] = [heap[i], heap[s]]; i = s;
      }
    }
    return top;
  };
  const m0 = 1n << BigInt(start);
  best.set(key(m0, start), 0);
  push(0, m0, start);
  let explored = 0;
  const DIRS = [[0, 1, 'up'], [1, 0, 'right'], [0, -1, 'down'], [-1, 0, 'left']];
  while (heap.length) {
    const [c, mask, tip] = pop();
    explored++;
    if (best.get(key(mask, tip)) < c) continue;
    if (hooks.every((h) => (mask >> BigInt(h)) & 1n)) {
      const dirs = [];
      let k = key(mask, tip);
      while (parent.has(k)) {
        const [pk, dir] = parent.get(k);
        dirs.push(dir); k = pk;
      }
      return { par: c, explored, dirs: dirs.reverse() };
    }
    const x = tip % level.w, y = Math.floor(tip / level.w);
    for (const [dx, dy, dir] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= level.w || ny >= level.h) continue;
      const ni = idx(nx, ny);
      if (blocked.has(ni) || ((mask >> BigInt(ni)) & 1n)) continue;
      const nm = mask | (1n << BigInt(ni));
      const nc = c + 1 - (suns.has(ni) ? 2 : 0);
      const k = key(nm, ni);
      if (best.get(k) === undefined || nc < best.get(k)) {
        best.set(k, nc);
        parent.set(k, [key(mask, tip), dir]);
        push(nc, nm, ni);
      }
    }
  }
  return { par: null, explored, dirs: [] };
}

function replay(level, dirs, rules) {
  let s = createState(level.n);
  for (const d of dirs) {
    const r = applyAction(s, { type: 'grow', dir: d }, rules);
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

// Depth ablation: Wall I solver line with shade bound must cost
// strictly more water than sealed (the system bites).
{
  const level = LEVELS[0];
  const sol = solve(level);
  const sealed = replay(level, sol.dirs, {});
  const bound = replay(level, sol.dirs, { shade: true });
  check('shade bound bites on Wall I solver line',
    bound.state.moves > sealed.state.moves,
    `sealed ${sealed.state.moves} bound ${bound.state.moves} status ${bound.state.status}`);
  console.log(`  ablation wall I shade: sealed ${sealed.state.moves} -> bound ${bound.state.moves}`);
}

console.log(`bot: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
