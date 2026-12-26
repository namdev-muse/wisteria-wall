// The Wisteria Wall v1.0.0 — headless render check: garden-label
// menu over the live wall, keyboard playthrough of Wall I at par,
// named denials, pause/settings wiring, deep links, lost state,
// size sweep (1280x720 / 2560x1080 / 1080x2340) with screenshots
// for the eye.
import path from 'node:path';
import fs from 'node:fs';
import { launchGame, makeChecker, GAME_DIR } from './browser-harness.js';

const { check, summary } = makeChecker('render-check');
const SHOTS = path.join(GAME_DIR, 'docs', 'screenshots');

async function shotCheck(game, file) {
  const ok = await game.shot(file);
  const size = ok && fs.existsSync(file) ? fs.statSync(file).size : 0;
  check(`screenshot ${path.basename(file)} captured (${size} bytes)`, ok && size > 20000);
}

const game = await launchGame({ width: 1280, height: 720 });
const { page } = game;
const state = () => page.evaluate(() => window.__wisteria.state());
const press = async (k, ms = 190) => {
  await page.keyboard.press(k);
  await page.waitForTimeout(ms);
};

try {
  await game.goto('?unlock=1');
  let s = await state();
  check('hook reports version 1.0.0', s.version === '1.0.0', s.version);
  check('menu first', s.screen === 'menu', s.screen);
  check('menu title visible', await page.locator('.title').isVisible());
  check('twelve wall cards', await page.locator('.wall-card').count() === 12);
  check('live rule chips on menu (unsealed at M4)',
    await page.locator('#menu-chips .chip.live').count() === 3 &&
    await page.locator('#menu-chips .chip.sealed').count() === 0);
  await page.waitForTimeout(700);
  await shotCheck(game, path.join(SHOTS, 'menu-1280x720.png'));

  // Start Wall I from its card; off-the-wall denial named + free.
  await page.locator('.wall-card').first().click();
  await page.waitForTimeout(500);
  s = await state();
  check('wall I starts in play', s.screen === 'play' && s.level === 1, JSON.stringify(s));
  check('sealed chips in HUD', s.sealedChips === 3, String(s.sealedChips));
  await press('a');
  s = await state();
  check('off-the-wall denial named, no water spent',
    s.moves === 0 && /off the wall/.test(s.readout), s.readout);
  await shotCheck(game, path.join(SHOTS, 'wall1-1280x720.png'));

  // Solver line at par 14: RRR(sun)RRR(hook)UUU(hook)LLLLLLU(hook).
  for (const k of ['d', 'd', 'd']) await press(k);
  s = await state();
  check('sun patch refunds 2 (net 1 after 3 grows)', s.moves === 1, JSON.stringify(s));
  for (const k of ['d', 'd', 'd', 'w', 'w', 'w']) await press(k);
  s = await state();
  check('two hooks touched mid-line', s.hooks === 2, JSON.stringify(s));
  await shotCheck(game, path.join(SHOTS, 'wall1-mid-1280x720.png'));
  for (const k of ['a', 'a', 'a', 'a', 'a', 'a', 'w']) await press(k);
  s = await state();
  check('wall I won at par 14', s.status === 'won' && s.moves === 14, JSON.stringify(s));
  await page.waitForTimeout(1100);
  s = await state();
  check('win overlay with blossom stamp S',
    s.screen === 'win' && (await page.locator('#win-stamp').textContent()) === 'S',
    s.screen);
  check('rank S persisted', s.rank === 'S', String(s.rank));
  await shotCheck(game, path.join(SHOTS, 'win-1280x720.png'));

  // Next wall, pause/resume.
  await page.locator('#next-btn').click();
  await page.waitForTimeout(500);
  s = await state();
  check('next wall is Wall II in play', s.screen === 'play' && s.level === 2, JSON.stringify(s));
  await press('p', 300);
  s = await state();
  check('pause overlay', s.screen === 'pause' && await page.locator('#pause').isVisible());
  await page.locator('#resume-btn').click();
  await page.waitForTimeout(300);
  s = await state();
  check('resume returns to play', s.screen === 'play', s.screen);
  await shotCheck(game, path.join(SHOTS, 'wall2-1280x720.png'));

  // Settings wiring from the menu.
  await press('Escape', 400);
  s = await state();
  check('escape returns to menu', s.screen === 'menu', s.screen);
  await page.locator('#settings-btn').click();
  await page.waitForTimeout(300);
  check('settings overlay visible', await page.locator('#settings').isVisible());
  await page.locator('#set-shake').check();
  const persisted = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('wisteria-settings') || '{}'));
  check('reduce-shake persisted', persisted.reduceShake === true, JSON.stringify(persisted));
  await page.locator('#settings .close-btn').click();
  await page.waitForTimeout(300);
  check('settings closes back to menu', await page.locator('#menu').isVisible());

  // Deep link to Wall III; sealed pruning denial; wait-lose.
  await game.goto('?level=3&unlock=1');
  s = await state();
  check('deep link starts Wall III', s.screen === 'play' && s.level === 3, JSON.stringify(s));
  await press('x');
  s = await state();
  check('sealed pruning denied by name, free',
    s.moves === 0 && /still sealed/.test(s.readout), s.readout);
  await shotCheck(game, path.join(SHOTS, 'wall3-1280x720.png'));
  for (let i = 0; i < 26; i++) await press('.', 70);
  s = await state();
  check('waiting out the water loses', s.status === 'lost' && s.moves === 26,
    JSON.stringify(s));
  await page.waitForTimeout(1100);
  s = await state();
  check('lost overlay', s.screen === 'lost' && await page.locator('#lost').isVisible());
  await shotCheck(game, path.join(SHOTS, 'lost-1280x720.png'));

  // Deep link to Wall VI; play the solver line to a par win.
  // R UUUU L UU RRRRRRRRR D L D L DDDD RR U L UU R (par 32).
  await game.goto('?level=6&unlock=1');
  s = await state();
  check('deep link starts Wall VI', s.screen === 'play' && s.level === 6, JSON.stringify(s));
  await shotCheck(game, path.join(SHOTS, 'wall6-1280x720.png'));
  for (const k of ['d', 'w', 'w', 'w', 'w', 'a', 'w', 'w']) await press(k);
  s = await state();
  check('wall VI west hooks touched on solver line', s.hooks === 2, JSON.stringify(s));
  await shotCheck(game, path.join(SHOTS, 'wall6-mid-1280x720.png'));
  for (const k of ['d', 'd', 'd', 'd', 'd', 'd', 'd', 'd', 'd',
    's', 'a', 's', 'a', 's', 's', 's', 's', 'd', 'd', 'w', 'a', 'w', 'w', 'd']) await press(k);
  s = await state();
  check('wall VI won at par 32', s.status === 'won' && s.moves === 32, JSON.stringify(s));
  await page.waitForTimeout(1100);
  s = await state();
  check('wall VI win overlay, next is Wall VII',
    s.screen === 'win' &&
    (await page.locator('#next-btn').textContent()).includes('Next wall'),
    s.screen);

  // Deep link to Wall VII; shade bound, solver line wins at
  // bound par 27. UUUUUU RRRRR DD R DD L DD RRRR U L UU R.
  await game.goto('?level=7&unlock=1');
  s = await state();
  check('deep link starts Wall VII, shade live, two chips sealed',
    s.screen === 'play' && s.level === 7 && s.liveChips === 1 &&
    s.sealedChips === 2 && s.rules.shade && !s.rules.aphids,
    JSON.stringify(s));
  for (const k of ['w','w','w','w','w','w','d','d','d','d','d']) await press(k);
  s = await state();
  check('wall VII shade has taken columns mid-line',
    s.shadeCols >= 2 && s.hooks === 2, JSON.stringify(s));
  await shotCheck(game, path.join(SHOTS, 'wall7-1280x720.png'));
  for (const k of ['s','s','d','s','s','a','s','s','d','d','d','d',
    'w','a','w','w','d']) await press(k);
  s = await state();
  check('wall VII won at bound par 27', s.status === 'won' && s.moves === 27,
    JSON.stringify(s));

  // Deep link to Wall VIII; aphid attaches at the bridge mouth.
  await game.goto('?level=8&unlock=1');
  s = await state();
  check('wall VIII aphids live, shade+pruning sealed',
    s.level === 8 && s.rules.aphids && s.liveChips === 1 &&
    s.sealedChips === 2, JSON.stringify(s));
  for (const k of ['d','d','w','w','a','w','w','w','a','w','d','d',
    's','s','s','d']) await press(k);
  s = await state();
  check('wall VIII aphid attached on the vine',
    s.aphids === 1 && /Aphids attach/.test(s.readout), JSON.stringify(s));
  await shotCheck(game, path.join(SHOTS, 'wall8-1280x720.png'));

  // Deep link to Wall IX; pruning bound, snip retreats the tip.
  await game.goto('?level=9&unlock=1');
  s = await state();
  check('wall IX shade+pruning live, aphids sealed',
    s.level === 9 && s.rules.shade && s.rules.pruning &&
    s.liveChips === 2 && s.sealedChips === 1, JSON.stringify(s));
  for (const k of ['d','d','d']) await press(k);
  await press('x');
  s = await state();
  // 3 grows (sun at (2,0) refunds 2) + 1 prune = 2 water.
  check('wall IX prune retreats tip for 1 water',
    s.pathLength === 3 && s.moves === 2 && /Snip/.test(s.readout),
    JSON.stringify(s));
  for (const k of ['d','d','d','d','d','d','d','w','a','w','a']) await press(k);
  await shotCheck(game, path.join(SHOTS, 'wall9-1280x720.png'));

  // Deep link to Wall XII; all three bound, solver line wins
  // at bound par 39 (hardest combined wall).
  // UUUUUU RRRRR DD L DDD R D RRRRR U L U L UUUU RR D L DD R.
  await game.goto('?level=12&unlock=1');
  s = await state();
  check('deep link starts Wall XII, all rules live',
    s.screen === 'play' && s.level === 12 && s.liveChips === 3 &&
    s.sealedChips === 0, JSON.stringify(s));
  await shotCheck(game, path.join(SHOTS, 'wall12-1280x720.png'));
  for (const k of ['w','w','w','w','w','w','d','d','d','d','d']) await press(k);
  s = await state();
  check('wall XII top hooks + shade columns mid-line',
    s.hooks === 2 && s.shadeCols >= 2, JSON.stringify(s));
  await shotCheck(game, path.join(SHOTS, 'wall12-mid-1280x720.png'));
  for (const k of ['s','s','a','s','s','s','d','s','d','d','d','d','d',
    'w','a','w','a','w','w','w','w','d','d','s','a','s','s','d']) await press(k);
  s = await state();
  check('wall XII won at bound par 39', s.status === 'won' && s.moves === 39,
    JSON.stringify(s));
  await page.waitForTimeout(1100);
  s = await state();
  check('wall XII win overlay, next becomes garden labels, no duplicate',
    s.screen === 'win' &&
    (await page.locator('#next-btn').textContent()).includes('Garden labels') &&
    !(await page.locator('#win-menu-btn').isVisible()),
    s.screen);
  await shotCheck(game, path.join(SHOTS, 'win12-1280x720.png'));

  // Walls IV and V openings.
  await game.goto('?level=4&unlock=1');
  for (const k of ['w', 'w', 'w', 'w', 'w', 'd', 'd']) await press(k);
  await shotCheck(game, path.join(SHOTS, 'wall4-1280x720.png'));
  await game.goto('?level=5&unlock=1');
  for (const k of ['d', 'd', 'd', 'w', 'a', 'w']) await press(k);
  await shotCheck(game, path.join(SHOTS, 'wall5-1280x720.png'));

  // Size sweep.
  await page.setViewportSize({ width: 2560, height: 1080 });
  await game.goto('?level=12&unlock=1');
  await page.waitForTimeout(600);
  await shotCheck(game, path.join(SHOTS, 'wall12-2560x1080.png'));
  await page.setViewportSize({ width: 1080, height: 2340 });
  await game.goto('?unlock=1');
  await page.waitForTimeout(600);
  await shotCheck(game, path.join(SHOTS, 'menu-1080x2340.png'));
  await game.goto('?level=1&unlock=1');
  await page.waitForTimeout(600);
  await shotCheck(game, path.join(SHOTS, 'wall1-1080x2340.png'));

  check('no console/page errors', game.errors.length === 0, game.errors.join(' | '));
} finally {
  await game.close();
}
process.exit(summary() ? 1 : 0);
