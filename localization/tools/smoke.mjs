// Run against the built viewer. Set BROWSER_PATH to a local Chromium executable.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { chromium } from '../../viewer/node_modules/playwright-core/index.mjs';

const viewer = fileURLToPath(new URL('../../viewer/', import.meta.url));
const progress = text => writeSync(2, `[${new Date().toISOString()}] ${text}\n`);
const localBrowser = fileURLToPath(new URL('../../.release/browsers/chromium-1140/chrome-win/chrome.exe', import.meta.url));
const executablePath = process.env.BROWSER_PATH || (existsSync(localBrowser) ? localBrowser : undefined);
const overlay = name => JSON.parse(readFileSync(new URL('../../viewer/public/locale-en/'+name+'.json', import.meta.url)));
const patches = overlay('story/0')['data/scenario/ch000_s1.json'];
const source = JSON.parse(readFileSync(new URL('../../viewer/public/data/scenario/ch000_s1.json', import.meta.url)));
const patch = id => patches[source.findIndex(line => line.scenario_id === id)];
const homeLabel = overlay('meta/shared')['ui/text.json'].home_btn_title_adv[1];
const port = 15187;
const server = spawn(process.execPath, ['serve.mjs', String(port)], { cwd: viewer, windowsHide: true });
let browser;
try {
  await Promise.race([once(server.stdout, 'data'), once(server, 'exit').then(() => { throw Error('Server exited'); })]);
  browser = await chromium.launch({ executablePath,
    channel: executablePath ? undefined : 'msedge', headless: true, ignoreDefaultArgs: ['--headless=old'],
    args: ['--headless=new', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 960, height: 960 } });
  const errors = [];
  page.on('pageerror', e => { errors.push(String(e)); console.error(e); });
  page.on('console', m => { if(m.type()==='error' && !m.text().includes('Failed to load resource')) console.error(m.text()); });
  page.setDefaultTimeout(90000);
  progress('Opening the English home screen');
  await page.goto('http://127.0.0.1:' + port);
  await page.waitForFunction(() => window.viewer?.shell?.screen === 'home');
  const hasText = value => {
    function visit(n) {
      return n.worldVisible && ((n.text === value) || n.children?.some(visit));
    }
    return visit(window.viewer.app.stage);
  };
  await page.waitForFunction(hasText, homeLabel);
  const start = async (line, section = 1) => {
    await page.evaluate(async ([id, section]) => {
      const { shell, player } = window.viewer;
      await shell.startStory(shell.story.find(s => s.id === section), id);
      player.textOption = 2;
    }, [line, section]);
  };
  const body = async (kind, text) => {
    await page.waitForFunction(([kind, text]) =>
      window.viewer.player.panels[kind].find('txt_tell').text.full === text, [kind,text]);
    const metrics = await page.evaluate(kind => {
      const t = window.viewer.player.panels[kind].find('txt_tell').text;
      const {size,lines,lh} = t.lay;
      return { fits: lines.every(line => t.measure(line.trimEnd(),size) <= t.w+1)
        && (lines.length-1)*lh+size <= t.h+1, lines: lines.length };
    },kind);
    assert.ok(metrics.fits, JSON.stringify(metrics));
    await page.waitForFunction(() => window.viewer.app.renderer.extract.canvas(window.viewer.app.stage).width > 0);
  };
  progress('Home label passed. Checking narration, dialogue and branching');
  await start(1);
  await body('system',patch(1).msg_text[1]);
  if (process.env.QA_SCREENSHOT) await page.locator('#stage canvas').screenshot({path:process.env.QA_SCREENSHOT});
  await start(7);
  await body('chara',patch(7).msg_text[1]);
  await start(17);
  await page.waitForFunction(label => window.viewer.player.choose.find('root_subaru_l').find('txt_tell').text.full === label, patch(17).branch_list[0].msg_quote_subject[1]);
  assert.equal(await page.evaluate(() => window.viewer.player.choose.find('root_subaru_r').find('txt_tell').text.full),patch(17).branch_list[1].msg_quote_subject[1]);
  await page.waitForFunction(() => !!window.viewer.player.pendingChoice);
  for (let i=0; i<12; i++) {
    await page.keyboard.press('2');
    await page.waitForTimeout(300);
    if(await page.evaluate(() => window.viewer.history.some(h=>h.id===18))) break;
  }
  await page.waitForFunction(() => window.viewer.history.some(h=>h.id===18));
  const raw = await page.evaluate(() => {
    const h=window.viewer.history.find(h=>h.id===17);
    return [h.choice.pick,h.choice.branch.msg_quote_subject,h.choice.branch.transition_list[0].next_scenario_id];
  });
  assert.deepEqual(raw,[1,'助けを呼ぶ',18]);
  await page.keyboard.press('l');
  await page.waitForFunction(() => window.viewer.backlog.isOpen);
  const log = await page.evaluate(() => window.viewer.backlog.entries.map(x => x.text));
  assert.ok(log.includes(patch(17).branch_list[1].msg_quote[1]), 'Localized chosen reply missing from backlog');
  // Exercise fallback in the production engine while English is still enabled.
  progress('Branch destination and backlog passed. Checking Japanese fallback and reload');
  await page.keyboard.press('l');
  const untranslated = source.find(row => row.scenario_id === 2);
  const expected = patch(2)?.msg_text?.[1] || untranslated.msg_text;
  await start(2);
  await body('system', expected);
  const other = JSON.parse(readFileSync(new URL('../../viewer/public/data/scenario/ch001_s1001.json', import.meta.url)));
  const original = other.find(row => row.scenario_id === 1);
  // Model an unavailable chapter pack even after chapter 1 eventually gets translated.
  await page.route('**/locale-en/story/1.json', route => route.fulfill({status:404, body:''}));
  await start(1, 1001);
  await body('system', original.msg_text);
  // Same engine bundle, revised pack on reload. A stale neighboring override falls back.
  await page.route('**/locale-en/story/0.json', async route => {
    const pack = overlay('story/0');
    const lines = pack['data/scenario/ch000_s1.json'];
    lines[source.findIndex(x => x.scenario_id === 1)].msg_text[1] = 'Runtime update.';
    lines[source.findIndex(x => x.scenario_id === 7)].msg_text[0] = 'stale source';
    await route.fulfill({json:pack});
  });
  await page.reload();
  await page.waitForFunction(() => window.viewer?.shell?.screen === 'home');
  await start(1);
  await body('system', 'Runtime update.');
  await start(7);
  await body('chara', source.find(x => x.scenario_id === 7).msg_text);
  await page.goto('http://127.0.0.1:'+port+'/?lang=ja');
  await page.waitForFunction(() => window.viewer?.shell?.screen === 'home');
  await page.waitForFunction(hasText,'ストーリー');
  assert.deepEqual(errors,[]);
  console.log('PASS English and Japanese home, narration and dialogue fit, both choice labels, option 2 → line 18, localized backlog, fallback within and across chapters, runtime replacement and stale-guard fallback.');
} finally {
  await browser?.close();
  server.kill();
}
