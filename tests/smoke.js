// The Wisteria Wall v0.5.0 — smoke tests for the pure sim:
// grow / hook / sun / named free denials / ranks / wait-lose,
// and the three depth systems unsealed (VII shade, VIII
// aphids, IX shade+pruning, X-XII all three).
import {
  VERSION, LEVELS, levelByN, createState, applyAction,
  hooksTouched, shadeCols, rankFor, legalGrows,
} from '../physics.js';

let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : '')); }
}
const grow = (s, dir, rules) => applyAction(s, { type: 'grow', dir }, rules);
const play = (s, dirs, rules) => {
  let r = { state: s, ok: true, events: [] };
  for (const d of dirs) { r = grow(r.state, d, rules); if (!r.ok) break; }
  return r;
};

check('version 0.5.0', VERSION === '0.5.0', VERSION);
check('twelve walls at M3', LEVELS.length === 12);
for (const l of LEVELS) {
  check(`wall ${l.n} budget is par+6`, l.budget === l.par + 6, `${l.par}/${l.budget}`);
  const want = l.n <= 6 ? [false, false, false]
    : l.n === 7 ? [true, false, false]
    : l.n === 8 ? [false, true, false]
    : l.n === 9 ? [true, false, true] : [true, true, true];
  check(`wall ${l.n} depth rules bound as taught`,
    l.rules.shade === want[0] && l.rules.aphids === want[1] &&
    l.rules.pruning === want[2], JSON.stringify(l.rules));
  check(`wall ${l.n} carries shade/aphid data`,
    l.shadeEvery > 0 && l.aphidEvery > 0 && l.aphidSeeds.length >= 2);
}

// Grow + hook + sun on Wall I solver line:
// R R R(sun) R R R(hook) U U U(hook) L L L L L L U(hook)
{
  let s = createState(1);
  let r = play(s, ['right', 'right', 'right']);
  check('grow costs 1, sun refunds 2 (net 1 after 3 grows)',
    r.ok && r.state.moves === 1 && r.state.grows === 3, JSON.stringify(r.state.moves));
  check('sun event fired', r.events.some((e) => e.kind === 'sun'));
  r = play(r.state, ['right', 'right', 'right']);
  check('hook touched at (6,0)', hooksTouched(r.state) === 1 &&
    r.events.some((e) => e.kind === 'hook'));
  r = play(r.state, ['up', 'up', 'up', 'left', 'left', 'left', 'left', 'left', 'left', 'up']);
  check('solver line wins Wall I at par 14, rank S',
    r.state.status === 'won' && r.state.moves === 14 &&
    r.events.some((e) => e.kind === 'won' && e.rank === 'S'),
    `${r.state.status} ${r.state.moves}`);
  const after = grow(r.state, 'left');
  check('grow after win denied by name, free',
    !after.ok && /already in bloom/.test(after.denial) && after.state.moves === 14);
}

// Named free denials.
{
  const s = createState(1); // root (0,0)
  let r = grow(s, 'left');
  check('off the wall denied free', !r.ok && /off the wall/.test(r.denial) && r.state.moves === 0);
  r = grow(s, 'down');
  check('off the wall (down) denied free', !r.ok && r.state.moves === 0);
  r = play(s, ['right']);
  const back = grow(r.state, 'left');
  check('own vine denied free', !back.ok && /own vine/.test(back.denial) && back.state.moves === 1);
  // Thorn at (2,2): R U U then R into thorn? (1,2)->(2,2) thorn.
  r = play(s, ['right', 'up', 'up']);
  const thorn = grow(r.state, 'right');
  check('thorns denied by name, free', !thorn.ok && /Thorns bar/.test(thorn.denial) && thorn.state.moves === 3);
  // Shutter at (1,4): U U U U to pocket hook (0,4), then R into shutter.
  r = play(s, ['up', 'up', 'up', 'up']);
  check('pocket hook touched', hooksTouched(r.state) === 1);
  const shut = grow(r.state, 'right');
  check('shutter denied by name, free', !shut.ok && /shutter is shut/.test(shut.denial) && shut.state.moves === 4);
  check('pocket tip is boxed in (no legal grows)', legalGrows(r.state).length === 0);
}

// Wait costs a move; waiting out the budget loses.
{
  let s = createState(1);
  let r = applyAction(s, { type: 'wait' });
  check('wait costs 1', r.ok && r.state.moves === 1 && r.state.status === 'playing');
  for (let i = 0; i < 25 && r.state.status === 'playing'; i++) {
    r = applyAction(r.state, { type: 'wait' });
  }
  check('wait-lose at budget', r.state.status === 'lost' && r.state.lostReason === 'water' &&
    r.state.moves === levelByN(1).budget, `${r.state.status} ${r.state.moves}`);
  const after = grow(r.state, 'right');
  check('grow after lose denied by name, free',
    !after.ok && /light has gone/.test(after.denial));
}

// Ranks.
{
  const l = levelByN(1);
  check('rank S at par', rankFor(l, l.par) === 'S');
  check('rank A at par+3', rankFor(l, l.par + 3) === 'A');
  check('rank B at budget', rankFor(l, l.budget) === 'B');
  check('no rank past budget', rankFor(l, l.budget + 1) === null);
}

// Depth: shade bound vs sealed.
{
  const bound = { shade: true };
  // Wall I shadeEvery 6: after 6 grows, column 0 is shaded.
  let r = play(createState(1),
    ['right', 'right', 'right', 'right', 'right', 'right'], bound);
  check('shade takes a column after shadeEvery grows',
    shadeCols(r.state, { shade: true, aphids: false, pruning: false }) === 1 &&
    r.events.some((e) => e.kind === 'shade'));
  check('shade sealed means no shaded columns',
    shadeCols(r.state, levelByN(1).rules) === 0);
  // Grow up the right edge then left across the top back into
  // column 0: that grow must cost 2 while shade is bound.
  r = play(r.state, ['up', 'up', 'up', 'left', 'left', 'left', 'left', 'left'], bound);
  const before = r.state.moves;
  r = grow(r.state, 'left', bound); // into (0,3), shaded column
  check('growing into shade costs 2', r.ok && r.state.moves === before + 2 &&
    r.events.some((e) => e.kind === 'grow' && e.shaded),
    `${before} -> ${r.state.moves}`);
  // Same line sealed: every grow costs 1 (minus the one sun).
  const sealed = play(createState(1),
    ['right', 'right', 'right', 'right', 'right', 'right',
     'up', 'up', 'up', 'left', 'left', 'left', 'left', 'left', 'left'], {});
  check('sealed shade never surcharges', sealed.state.moves === 13,
    String(sealed.state.moves));
}

// Depth: aphids bound vs sealed.
{
  const bound = { aphids: true };
  // Wall I aphid seed at (5,0), aphidEvery 4. Grow R x5 attaches
  // at segment 5; grow 6 (up) is not a cadence grow; grows 8 is:
  // R,U,U reaches grow 8, aphid spreads 5->6, tip is segment 8,
  // no nibble yet. Continue L,L,L,L = grows 9-12; at grow 12 the
  // aphid spreads 6->7... tip segment 12. It trails. To force a
  // nibble, prune is sealed, so instead check attach + spread,
  // then a dedicated nibble line on Wall III (aphidEvery 3,
  // seed (6,0)): R x6 attaches at grow 6 which IS a cadence
  // grow, so the aphid spreads onto the tip and nibbles it.
  let r = play(createState(1),
    ['right', 'right', 'right', 'right', 'right'], bound);
  check('aphid attaches on seed cell',
    r.state.aphids.length === 1 && r.state.aphids[0].index === 5 &&
    r.events.some((e) => e.kind === 'aphid-attach'));
  r = play(r.state, ['right', 'up', 'up'], bound); // grows 6,7,8
  check('aphid spreads toward tip on cadence',
    r.state.aphids.length === 1 && r.state.aphids[0].index === 6,
    JSON.stringify(r.state.aphids));
  const sealed = play(createState(1),
    ['right', 'right', 'right', 'right', 'right'], {});
  check('sealed aphids never attach', sealed.state.aphids.length === 0);

  let n = play(createState(3),
    ['right', 'right', 'right', 'right', 'right', 'right'], bound);
  check('aphid reaching the tip nibbles the segment off',
    n.events.some((e) => e.kind === 'aphid-nibble') &&
    n.state.path.length === 6 && n.state.aphids.length === 0,
    `path ${n.state.path.length} aphids ${n.state.aphids.length}`);
  check('nibbled sun patch stays spent (no double refund)',
    n.state.sunUsed.includes('2,0'));
}

// Depth: pruning bound vs sealed.
{
  const sealed = play(createState(1), ['right', 'right']);
  const denied = applyAction(sealed.state, { type: 'prune' });
  check('pruning sealed denied by name, free',
    !denied.ok && /still sealed/.test(denied.denial) && denied.state.moves === sealed.state.moves);

  const bound = { pruning: true };
  let r = play(createState(1), ['up', 'up', 'up', 'up'], bound); // boxed in pocket
  check('boxed before prune', legalGrows(r.state).length === 0);
  const before = r.state.moves;
  r = applyAction(r.state, { type: 'prune' }, bound);
  check('prune retreats tip, costs 1, frees the cell',
    r.ok && r.state.path.length === 4 && r.state.moves === before + 1 &&
    legalGrows(r.state).includes('up'));
  check('pruned hook must be touched again', hooksTouched(r.state) === 0);
  const root = applyAction(createState(1), { type: 'prune' }, bound);
  check('pruning the root denied by name, free',
    !root.ok && /root itself/.test(root.denial) && root.state.moves === 0);
}

// M2 geometry: IV side pocket, V two-mouth bridge, VI false sun.
{
  // IV: pocket hook (8,3) entered early from the south mouth
  // column boxes the tip in with hooks still untouched.
  let r = play(createState(4),
    ['right', 'right', 'right', 'right', 'right', 'right', 'right',
     'up', 'up', 'up', 'right']);
  check('wall IV side pocket entered early boxes in',
    r.ok && legalGrows(r.state).length === 0 &&
    hooksTouched(r.state) < levelByN(4).hooks.length,
    `${hooksTouched(r.state)} hooks`);
  // V: the bridge hook (4,3) has exactly two mouths, west and
  // east; thorns guard it north and south.
  const v = levelByN(5);
  const guard = (x, y) => v.blocked.some((b) => b.x === x && b.y === y);
  check('wall V bridge hook guarded north and south',
    guard(4, 4) && guard(4, 2) && !guard(3, 3) && !guard(5, 3));
  // VI: the sun patch in the thorn arch costs more than it
  // refunds — the loop from (3,0) to (7,0) through the arch
  // nets 9 water against 4 along the bottom.
  const direct = play(createState(6),
    ['right', 'right', 'right', 'right', 'right', 'right', 'right']);
  const loop = play(createState(6),
    ['right', 'right', 'right', 'up', 'up', 'up',
     'right', 'right', 'right', 'right', 'down', 'down', 'down']);
  check('wall VI arch sun detour costs more than it refunds',
    direct.ok && loop.ok && loop.state.moves > direct.state.moves &&
    loop.state.sunUsed.includes('5,3'),
    `direct ${direct.state.moves} loop ${loop.state.moves}`);
}

// M3 geometry: VII east pocket, VIII bridge mouths seeded,
// IX hedge bridge + corner pocket, X chambers, XII pocket.
{
  const guard = (l, x, y) => l.blocked.some((b) => b.x === x && b.y === y);
  check('wall VII east pocket guarded north and south',
    guard(levelByN(7), 9, 2) && guard(levelByN(7), 9, 4));
  const viii = levelByN(8);
  check('wall VIII aphid seeds on both bridge mouths',
    viii.aphidSeeds.some(([x, y]) => x === 3 && y === 3) &&
    viii.aphidSeeds.some(([x, y]) => x === 5 && y === 3));
  check('wall IX hedge bars all but bridge and west edge',
    guard(levelByN(9), 4, 3) && guard(levelByN(9), 6, 3) &&
    !guard(levelByN(9), 5, 3) && !guard(levelByN(9), 0, 3));
  check('wall IX corner pocket guarded',
    guard(levelByN(9), 9, 6) && guard(levelByN(9), 9, 4));
  check('wall X hedges leave top and bottom mouths only',
    guard(levelByN(10), 3, 3) && guard(levelByN(10), 7, 3) &&
    !guard(levelByN(10), 3, 6) && !guard(levelByN(10), 3, 0) &&
    !guard(levelByN(10), 7, 6) && !guard(levelByN(10), 7, 0));
  check('wall XII east pocket guarded north and south',
    guard(levelByN(12), 10, 2) && guard(levelByN(12), 10, 4));
  // M4 bound line: VII west-first line wins at bound par 27
  // with shade bound (the wall's own rules); the same line
  // sealed costs 26 — shade bites by exactly the surcharge.
  const line = ['up','up','up','up','up','up','right','right','right',
    'right','right','down','down','right','down','down','left','down',
    'down','right','right','right','right','up','left','up','up','right'];
  const sealed = play(createState(7), line,
    { shade: false, aphids: false, pruning: false });
  const bound = play(createState(7), line);
  check('wall VII shade bound wins at par 27, sealed line 26',
    sealed.state.status === 'won' && sealed.state.moves === 26 &&
    bound.state.status === 'won' && bound.state.moves === 27 &&
    bound.state.moves === levelByN(7).par,
    `sealed ${sealed.state.moves} bound ${bound.state.moves}`);
}

// M4 bound behaviour on the teaching walls.
{
  // VII: shade takes column 0 after 5 grows (shadeEvery 5).
  let r = play(createState(7), ['up', 'up', 'up', 'up', 'up']);
  check('wall VII shade binds after 5 grows',
    shadeCols(r.state, levelByN(7).rules) === 1 &&
    r.events.some((e) => e.kind === 'shade'));
  // VIII: solver-line prefix attaches an aphid at the west
  // bridge mouth (3,3); it then spreads toward the tip.
  r = play(createState(8),
    ['right','right','up','up','left','up','up','up','left','up',
     'right','right','down','down','down','right']);
  check('wall VIII aphid attaches at bridge mouth',
    r.state.aphids.length === 1 &&
    r.events.some((e) => e.kind === 'aphid-attach'),
    JSON.stringify(r.state.aphids));
  const idxBefore = r.state.aphids[0].index;
  r = play(r.state, ['right', 'right', 'right']);
  check('wall VIII aphid spreads toward the tip',
    r.state.aphids.length === 1 && r.state.aphids[0].index > idxBefore,
    `${idxBefore} -> ${r.state.aphids[0]?.index}`);
  // IX: pruning bound — grow east, snip back, regrow free cell.
  r = play(createState(9), ['right', 'right', 'right']);
  const before = r.state.moves;
  r = applyAction(r.state, { type: 'prune' });
  check('wall IX prune bound, retreats tip for 1 water',
    r.ok && r.state.path.length === 3 && r.state.moves === before + 1 &&
    legalGrows(r.state).includes('right'));
  // VIII pruning still sealed; VII aphids still sealed.
  const denied = applyAction(createState(8), { type: 'prune' });
  check('wall VIII pruning still sealed, denied free',
    !denied.ok && /still sealed/.test(denied.denial) && denied.state.moves === 0);
}

console.log(`smoke: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
