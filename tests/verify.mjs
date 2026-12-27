import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';

const ROOT = path.resolve(import.meta.dirname, '..');
const launch = { args: ['--no-sandbox', '--enable-webgl', '--ignore-gpu-blocklist'] };
if (process.env.CHROME_BIN) launch.executablePath = process.env.CHROME_BIN;
const browser = await chromium.launch(launch);
let failures = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? ' · ' + extra : ''}`);
  if (!ok) failures++;
};
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('file://' + path.join(ROOT, 'index.html') + '?capture=1', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => window.__game, { timeout: 30000 });
  await page.waitForTimeout(400);
  const initial = await page.evaluate(() => ({ game: !!window.__game, state: window.__lw.state(), start: !!document.querySelector('#start-btn') }));
  check('游戏初始化', initial.game && initial.state.state === 'menu' && initial.state.alive > 0, JSON.stringify(initial));

  await page.evaluate(() => { document.querySelector('#start-btn').click(); window.__lw.tick(20); });
  await page.waitForTimeout(300);
  const playing = await page.evaluate(() => window.__lw.state());
  check('开始游戏', playing.state === 'playing' && playing.map === 'meadow', JSON.stringify(playing));

  const kill = await page.evaluate(() => {
    const g = window.__game;
    const n = g.npcs.find((x) => !x.dead);
    n.frozen = true;
    for (let i = 0; i < 6 && !n.dead; i++) {
      g.debugAimAt(n.id); g.equip('pistol'); g.ammo.pistol = 12; g.nextShotAt = 0; g.fireGun(); window.__lw.tick(3);
    }
    return { dead: n.dead, kills: g.stats.kills, money: g.money };
  });
  check('武器击倒与金币', kill.dead && kill.kills > 0 && kill.money > 420, JSON.stringify(kill));

  const interaction = await page.evaluate(() => {
    const g = window.__game;
    const n = g.npcs.find((x) => !x.dead);
    g.npcs.forEach((x) => { if (x !== n) x.position.x += 40; });
    n.position.set(g.player.position.x + 1.3, g.player.position.y, g.player.position.z - 3);
    n.frozen = true; n.setState('idle');
    g.equip('rod'); g.toolCooldown = 0; g.debugAimAt(n.id); g.useTool(); window.__lw.tick(10);
    return { hooked: !!g.rodTarget, prompt: g.getInteractionPrompt()?.text || '' };
  });
  check('钓竿与提示', interaction.hooked, JSON.stringify(interaction));

  await page.evaluate(() => window.__game.ui.openShop());
  await page.waitForTimeout(250);
  check('黑市打开', await page.isVisible('#shop-screen'));
  const money0 = await page.evaluate(() => window.__game.money);
  await page.evaluate(() => { window.__game.money = 2000; window.__game.ui.refreshMoney(true); window.__game.ui.renderShop(); });
  await page.click('[data-buy="ak47"]');
  const bought = await page.evaluate(() => ({ owned: window.__game.owned.has('ak47'), equipped: window.__game.equipped, money: window.__game.money }));
  check('购买 AK-47', bought.owned && bought.equipped === 'ak47', JSON.stringify(bought));
  await page.evaluate(() => window.__game.ui.closeShop());
  await page.waitForTimeout(200);

  await page.evaluate(() => window.__game.ui.openPhone());
  await page.waitForTimeout(250);
  check('手机打开', await page.isVisible('#phone-content'));
  await page.click('[data-app="doubao"]');
  await page.waitForTimeout(200);
  await page.fill('#chat-input', '怎么赚金币');
  await page.click('#chat-send');
  await page.waitForTimeout(1000);
  const bubbles = await page.locator('.chat-bubble').count();
  check('豆包回复', bubbles >= 3, `${bubbles} bubbles`);
  await page.click('#phone-content [data-back]');
  await page.waitForTimeout(100);
  await page.click('[data-app="game"]');
  await page.waitForTimeout(200);
  await page.click('#mini-start-btn');
  await page.waitForTimeout(800);
  const miniBefore = await page.evaluate(() => window.__game.money);
  await page.evaluate(() => { const mg = window.__game.ui.phone.miniGame; mg.score = 30; mg.kills = 20; mg.bestCombo = 6; mg.timeLeft = .01; });
  await page.waitForTimeout(300);
  if (await page.locator('#mini-claim-btn').count()) await page.click('#mini-claim-btn');
  await page.waitForTimeout(100);
  const miniAfter = await page.evaluate(() => window.__game.money);
  check('小游戏金币结算', miniAfter > miniBefore, `${miniBefore} -> ${miniAfter}`);
  await page.evaluate(() => window.__game.ui.closePhone());
  await page.waitForTimeout(200);

  for (const map of ['beach', 'construction', 'backrooms', 'meadow']) {
    await page.evaluate((m) => window.__game.switchMap(m), map);
    await page.waitForTimeout(900);
    const s = await page.evaluate(() => ({ map: window.__game.world.mapId, state: window.__game.state, alive: window.__game.npcs.filter((n) => !n.dead).length }));
    check(`地图 ${map}`, s.map === map && s.alive > 0 && s.state !== 'loading', JSON.stringify(s));
  }
  check('无控制台错误', errors.length === 0, errors.slice(0, 2).join(' | '));
  console.log(`\n${failures ? failures + ' failure(s)' : 'All checks passed.'}`);
  process.exitCode = failures ? 1 : 0;
} catch (e) {
  console.error('VERIFY CRASH', e);
  process.exitCode = 1;
} finally {
  await browser.close();
}
