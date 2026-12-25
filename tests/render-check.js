// The Wisteria Wall v0.3.0 — headless render check: garden-label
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
  check('hook reports version 0.3.0', s.version === '0.3.0', s.version);
  check('menu first', s.screen === 'menu', s.screen);
  check('menu title visible', await page.locator('.title').isVisible());
  check('twelve wall cards', await page.locator('.wall-card').count() === 12);
  check('sealed rule chips on menu',
    await page.locator('#menu-chips .chip.sealed').count() === 3);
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

  // Deep link to Wall XII; solver line to a par win (hardest).
  // UUUUUU RRRRRRRRRR D L D L DDD LLL D RRRRR U L UU R.
  await game.goto('?level=12&unlock=1');
  s = await state();
  check('deep link starts Wall XII', s.screen === 'play' && s.level === 12, JSON.stringify(s));
  await shotCheck(game, path.join(SHOTS, 'wall12-1280x720.png'));
  for (const k of ['w','w','w','w','w','w','d','d','d','d','d','d','d','d','d','d']) await press(k);
  s = await state();
  check('wall XII top hooks touched on solver line', s.hooks === 3, JSON.stringify(s));
  await shotCheck(game, path.join(SHOTS, 'wall12-mid-1280x720.png'));
  for (const k of ['s','a','s','a','s','s','s','a','a','a','s',
    'd','d','d','d','d','w','a','w','w','d']) await press(k);
  s = await state();
  check('wall XII won at par 35', s.status === 'won' && s.moves === 35, JSON.stringify(s));
  await page.waitForTimeout(1100);
  s = await state();
  check('wall XII win overlay, next becomes garden labels, no duplicate',
    s.screen === 'win' &&
    (await page.locator('#next-btn').textContent()).includes('Garden labels') &&
    !(await page.locator('#win-menu-btn').isVisible()),
    s.screen);
  await shotCheck(game, path.join(SHOTS, 'win12-1280x720.png'));

  // Middle wall IX opening along its solver line.
  await game.goto('?level=9&unlock=1');
  s = await state();
  check('deep link starts Wall IX', s.screen === 'play' && s.level === 9, JSON.stringify(s));
  for (const k of ['d','d','d','d','d','d','d','d','d','w','a','w']) await press(k);
  await shotCheck(game, path.join(SHOTS, 'wall9-1280x720.png'));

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
