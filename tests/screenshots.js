// The Wisteria Wall v1.0.0 — screenshot capture for README /
// scorecard evidence: menu, each wall mid-play, win, lost, and
// the size sweep. Run after render-check (it reuses the harness).
import path from 'node:path';
import { launchGame, GAME_DIR } from './browser-harness.js';

const SHOTS = path.join(GAME_DIR, 'docs', 'screenshots');
const game = await launchGame({ width: 1280, height: 720 });
const { page } = game;
const press = async (k, ms = 200) => {
  await page.keyboard.press(k);
  await page.waitForTimeout(ms);
};

try {
  await game.goto('?unlock=1');
  await page.waitForTimeout(800);
  await game.shot(path.join(SHOTS, 'menu-1280x720.png'));

  // Wall I mid-play along the solver line.
  await page.locator('.wall-card').first().click();
  await page.waitForTimeout(500);
  for (const k of ['d', 'd', 'd', 'd', 'd', 'd', 'w', 'w', 'w', 'a', 'a']) await press(k);
  await game.shot(path.join(SHOTS, 'wall1-mid-1280x720.png'));
  for (const k of ['a', 'a', 'a', 'a', 'w']) await press(k);
  await page.waitForTimeout(1100);
  await game.shot(path.join(SHOTS, 'win-1280x720.png'));

  // Wall II and III openings.
  await game.goto('?level=2&unlock=1');
  for (const k of ['d', 'd', 'd', 'd', 'w', 'w']) await press(k);
  await game.shot(path.join(SHOTS, 'wall2-1280x720.png'));
  await game.goto('?level=3&unlock=1');
  for (const k of ['w', 'w', 'd', 'd', 's', 's', 'd', 'd', 'd']) await press(k);
  await game.shot(path.join(SHOTS, 'wall3-1280x720.png'));

  // Walls IV, V, VI mid-play along their solver lines.
  await game.goto('?level=4&unlock=1');
  for (const k of ['w', 'w', 'w', 'w', 'w', 'd', 'd', 'd', 'd', 'd']) await press(k);
  await game.shot(path.join(SHOTS, 'wall4-1280x720.png'));
  await game.goto('?level=5&unlock=1');
  for (const k of ['d', 'd', 'd', 'w', 'a', 'w', 'a', 'a', 'w', 'w', 'w']) await press(k);
  await game.shot(path.join(SHOTS, 'wall5-1280x720.png'));
  await game.goto('?level=6&unlock=1');
  for (const k of ['d', 'w', 'w', 'w', 'w', 'a', 'w', 'w', 'd', 'd', 'd', 'd']) await press(k);
  await game.shot(path.join(SHOTS, 'wall6-mid-1280x720.png'));

  // Walls VII-XII mid-play along their bound solver lines
  // (shade wash / aphids visible where bound).
  await game.goto('?level=7&unlock=1');
  for (const k of ['w','w','w','w','w','w','d','d','d','d','d','s','s','d','s','s','a']) await press(k);
  await game.shot(path.join(SHOTS, 'wall7-1280x720.png'));
  await game.goto('?level=8&unlock=1');
  for (const k of ['d','d','w','w','a','w','w','w','a','w','d','d','s','s','s','d','d','d']) await press(k);
  await game.shot(path.join(SHOTS, 'wall8-1280x720.png'));
  await game.goto('?level=9&unlock=1');
  for (const k of ['d','d','d','d','d','d','d','d','d','w','a','a','a','a','w','w','w']) await press(k);
  await game.shot(path.join(SHOTS, 'wall9-1280x720.png'));
  await game.goto('?level=10&unlock=1');
  for (const k of ['w','w','w','w','w','w','d','d','d','d','d','s','a','s','s']) await press(k);
  await game.shot(path.join(SHOTS, 'wall10-1280x720.png'));
  await game.goto('?level=11&unlock=1');
  for (const k of ['d','w','d','w','a','w','a','w','w','w','d','d','d']) await press(k);
  await game.shot(path.join(SHOTS, 'wall11-1280x720.png'));
  await game.goto('?level=12&unlock=1');
  for (const k of ['w','w','w','w','w','w','d','d','d','d','d','s','s','a','s','s']) await press(k);
  await game.shot(path.join(SHOTS, 'wall12-mid-1280x720.png'));

  // Lost state on Wall III by waiting out the water.
  await game.goto('?level=3&unlock=1');
  for (let i = 0; i < 26; i++) await press('.', 60);
  await page.waitForTimeout(1100);
  await game.shot(path.join(SHOTS, 'lost-1280x720.png'));

  // Size sweep.
  await page.setViewportSize({ width: 2560, height: 1080 });
  await game.goto('?level=12&unlock=1');
  await page.waitForTimeout(600);
  await game.shot(path.join(SHOTS, 'wall12-2560x1080.png'));
  await page.setViewportSize({ width: 1080, height: 2340 });
  await game.goto('?unlock=1');
  await page.waitForTimeout(600);
  await game.shot(path.join(SHOTS, 'menu-1080x2340.png'));
  await game.goto('?level=1&unlock=1');
  await page.waitForTimeout(600);
  await game.shot(path.join(SHOTS, 'wall1-1080x2340.png'));

  console.log('screenshots captured to docs/screenshots/');
  if (game.errors.length) {
    console.error('console errors:', game.errors.join(' | '));
    process.exitCode = 1;
  }
} finally {
  await game.close();
}
