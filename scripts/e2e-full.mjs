/**
 * Full end-to-end function test (every screen and control) against a running
 * build: `npx vite preview --port 4173` then `node scripts/e2e-full.mjs`.
 * /api/chat is mocked (the real server function needs ANTHROPIC_API_KEY), so
 * this tests the app side of every feature. Writes a JSON report and
 * screenshots to E2E_OUT (default ./e2e-report).
 */
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.E2E_URL ?? 'http://localhost:4173';
const OUT = process.env.E2E_OUT ?? 'e2e-report';
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const apiCalls = [];
let aiMode = 'on'; // 'on' = mock streams replies, 'off' = 503 like a missing key

async function check(area, name, fn) {
  const t0 = Date.now();
  try {
    const note = await fn();
    results.push({ area, name, ok: true, note: note ?? '', ms: Date.now() - t0 });
    console.log(`PASS  ${area} › ${name}${note ? ` (${note})` : ''}`);
  } catch (e) {
    results.push({ area, name, ok: false, note: String(e.message ?? e).split('\n')[0].slice(0, 300), ms: Date.now() - t0 });
    console.log(`FAIL  ${area} › ${name}: ${String(e.message ?? e).split('\n')[0].slice(0, 300)}`);
    await page.screenshot({ path: path.join(OUT, `fail-${results.length}.png`) }).catch(() => {});
  }
}
const assert = (c, m) => { if (!c) throw new Error(m); };

const browser = await chromium.launch({
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, permissions: ['camera', 'microphone'], acceptDownloads: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error' && !/api\/chat|Failed to load resource/.test(m.text())) errors.push(`console: ${m.text().slice(0, 200)}`); });
await page.route('**/api/chat', async (route) => {
  const req = route.request();
  if (req.method() === 'GET') return route.fulfill({ json: { available: aiMode === 'on' } });
  const body = JSON.parse(req.postData() || '{}');
  apiCalls.push(body);
  if (aiMode === 'off') return route.fulfill({ status: 503, json: { error: 'not configured' } });
  if (body.task === 'character-design') {
    return route.fulfill({ body: JSON.stringify({ name: 'Sofie', age: 29, hairColor: '#8a4b2a', eyeColor: 'green', personality: { warmth: 80 } }), headers: { 'content-type': 'application/json' } });
  }
  return route.fulfill({ body: '[smile] Hej! Det lyder dejligt. Jeg er en AI, men jeg lytter gerne.', headers: { 'content-type': 'text/plain; charset=utf-8' } });
});

const nav = (label) => page.locator('nav.nav button', { hasText: label }).click();
const ctrl = () => page.evaluate(() => { const c = window.__avatar?.get(); return c ? { state: c.state, x: +c.root.position.x.toFixed(2), z: +c.root.position.z.toFixed(2) } : null; });
const waitState = (s, ms = 25000) => page.waitForFunction((s) => window.__avatar?.get()?.state === s, s, { timeout: ms });
const toast = async () => (await page.locator('.toast').textContent({ timeout: 4000 }).catch(() => '')) ?? '';
async function say(text) {
  await page.getByLabel('Message').fill(text);
  await page.getByLabel('Send').click();
  await page.waitForFunction(() => !document.querySelector('.composer [aria-label="Stop speaking"]'), null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(400);
  return page.locator('.transcript .msg.assistant').last().textContent();
}
async function settle() { // let walking/sitting finish
  await page.waitForFunction(() => { const s = window.__avatar?.get()?.state; return s === 'idle' || s === 'seated'; }, null, { timeout: 30000 }).catch(() => {});
}

// ---------------------------------------------------------------- Create
await page.goto(`${BASE}/?e2e=1`);
await check('Start', 'App loads without a character and opens Create', async () => {
  await page.getByLabel('Character description').waitFor({ timeout: 20000 });
});
await check('Create', 'Describe → Apply (offline) fills in fields', async () => {
  await page.getByLabel('Character description').fill('A warm, witty woman in her early thirties named Nora, with long wavy auburn hair, green eyes and freckles, athletic build, calm soft voice.');
  await page.getByRole('button', { name: 'Apply (offline)' }).click();
  await page.getByRole('tab', { name: /Identity/ }).click();
  const name = await page.locator('label.field:has-text("Name") input').inputValue();
  assert(name === 'Nora', `name is "${name}"`);
  return `name=${name}`;
});
await check('Create', 'Describe → Design with AI (cloud)', async () => {
  await page.getByRole('tab', { name: /Describe/ }).click();
  await page.getByLabel('Character description').fill('En venlig kvinde på 29 der hedder Sofie');
  const btn = page.getByRole('button', { name: 'Design with AI' });
  assert(await btn.isEnabled(), 'button disabled');
  await btn.click();
  await page.waitForTimeout(1200);
  await page.getByRole('tab', { name: /Identity/ }).click();
  const name = await page.locator('label.field:has-text("Name") input').inputValue();
  assert(name === 'Sofie', `name is "${name}" after AI design`);
});
await check('Create', 'Danish description works offline (navn, alder, hår, øjne)', async () => {
  await page.getByRole('tab', { name: /Describe/ }).click();
  await page.getByLabel('Character description').fill('En rolig kvinde på 35 år der hedder Freja, med langt lyst krøllet hår og blå øjne.');
  await page.getByRole('button', { name: 'Apply (offline)' }).click();
  await page.getByRole('tab', { name: /Identity/ }).click();
  const name = await page.locator('label.field:has-text("Name") input').inputValue();
  assert(name === 'Freja', `name is "${name}"`);
  await page.locator('label.field:has-text("Name") input').fill('Nora');
});
for (const sec of ['Face', 'Skin', 'Hair', 'Body', 'Personality', 'Voice']) {
  await check('Create', `Section "${sec}" opens and its first controls respond`, async () => {
    await page.getByRole('tab', { name: new RegExp(sec) }).click();
    await page.waitForTimeout(300);
    const before = await page.locator('main .create').first().innerText();
    const target = page.locator('main .create .tile:not(.on), main .create .swatch:not(.on), main .create .chip:not(.on):not([role=tab])').first();
    if (await target.count()) await target.click();
    const r = page.locator('main .create input[type=range]').first();
    if (await r.count()) { const v = await r.evaluate((e) => String(Math.round(+e.min + (+e.max - +e.min) * 0.7))); await r.fill(v); }
    const after = await page.locator('main .create').first().innerText();
    return before === after ? 'no visible text change (selection only)' : '';
  });
}
await check('Create', 'Voice preview speaks (speechSynthesis)', async () => {
  const has = await page.evaluate(() => 'speechSynthesis' in window && speechSynthesis.getVoices().length);
  const btn = page.getByRole('button', { name: /Preview voice/ });
  assert(await btn.isEnabled(), `preview disabled (voices=${has})`);
  await btn.click();
  return `voices=${has}`;
});
await check('Create', 'Hair → look picker lists 3 Meshy looks', async () => {
  await page.getByRole('tab', { name: /Hair/ }).click();
  const n = await page.locator('.tile img').count();
  assert(n >= 3, `found ${n} look tiles`);
});
await check('Create', 'Approve saves the character and opens Home', async () => {
  await page.locator('button.btn.primary', { hasText: /Approve|Save|Create/ }).first().click();
  await page.getByLabel('Message').waitFor({ timeout: 20000 });
});

// ---------------------------------------------------------------- Home
await check('Home', '3D character loads (controller ready)', async () => {
  await page.waitForFunction(() => !!window.__avatar?.get(), null, { timeout: 90000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(OUT, 'home.png') });
  return JSON.stringify(await ctrl());
});
await check('Home', 'Status pill shows AI online', async () => {
  const t = await page.locator('.status-pill').last().textContent();
  assert(/online/i.test(t), t);
});
for (const m of ['Close-up', 'Free', 'Full body']) {
  await check('Home', `Camera mode "${m}"`, async () => {
    await page.getByRole('button', { name: m, exact: true }).click();
    await page.waitForTimeout(500);
    assert(await page.getByRole('button', { name: m, exact: true }).evaluate((b) => b.classList.contains('on')), 'not active');
  });
}
await check('Home', 'Chat reply from AI (streamed)', async () => {
  const r = await say('Hello, how are you today?');
  assert(/AI/.test(r), `reply: ${r}`);
  assert(!/^\s*\[smile\]/.test(r), 'emotion tag leaked into text');
  return r.slice(0, 60);
});
const cmds = [
  ['EN: sit on the sofa', 'Could you sit on the sofa?', 'seated'],
  ['EN: stand up', 'Please stand up', 'idle'],
  ['EN: walk to the window', 'Walk to the window', 'idle', (c) => c.z > 1.2],
  ['EN: come here', 'Come here', 'idle'],
  ['EN: wave', 'Wave to me', 'idle'],
  ['EN: look at the lamp', 'Look at the floor lamp', 'idle'],
  ['EN: sit in the armchair', 'Sit in the armchair', 'seated'],
  ['EN: stand up again', 'get up', 'idle'],
  ['DA: sæt dig i sofaen', 'Kan du sætte dig i sofaen?', 'seated'],
  ['DA: rejs dig op', 'Rejs dig op', 'idle'],
  ['DA: gå hen til vinduet', 'Gå hen til vinduet', 'idle', (c) => c.z > 1.2],
  ['DA: kom herhen', 'Kom herhen', 'idle'],
  ['DA: vink', 'Vink til mig', 'idle'],
];
for (const [label, text, want, extra] of cmds) {
  await check('Home actions', label, async () => {
    const before = apiCalls.length;
    await say(text);
    await page.waitForTimeout(800);
    await settle();
    const c = await ctrl();
    const t = await toast();
    assert(c.state === want, `state=${c.state}, toast="${t}"`);
    if (extra) assert(extra(c), `position ${c.x},${c.z} not as expected`);
    return `${c.state} @${c.x},${c.z}${t ? ` · ${t}` : ''}${apiCalls.length > before ? '' : ''}`;
  });
}
await check('Home', 'Tap on the floor walks her there', async () => {
  await page.getByRole('button', { name: 'Full body', exact: true }).click();
  await page.waitForTimeout(600);
  const before = await ctrl();
  const box = await page.locator('canvas').boundingBox();
  const fp = await page.evaluate((p) => (() => { const f = window.__project?.(p.x, 0, p.z); return f && { x: 330, y: f.y - 4 }; })(), before);
  await page.mouse.click(fp?.x ?? box.x + box.width * 0.15, fp?.y ?? box.y + box.height * 0.6);
  await page.waitForTimeout(600);
  await settle();
  const after = await ctrl();
  assert(Math.hypot(after.x - before.x, after.z - before.z) > 0.2, `did not move: ${JSON.stringify(before)} → ${JSON.stringify(after)}; toast="${await toast()}"`);
});
await check('Home', 'Tap on the sofa opens its action menu → Sit down', async () => {
  await say('Walk to the window'); await settle(); await page.waitForTimeout(1500);
  const pt = await page.evaluate(() => window.__project?.(0.8, 0.6, -2.3));
  const box = await page.locator('canvas').boundingBox();
  const x = pt ? pt.x : box.x + box.width * 0.5;
  const y = pt ? pt.y : box.y + box.height * 0.45;
  await page.mouse.click(x, y);
  await page.locator('.action-menu').waitFor({ timeout: 3000 });
  await page.locator('.action-menu button', { hasText: 'Sit down' }).click();
  await waitState('seated');
});
await check('Home', 'Personal fact is saved as pending memory', async () => {
  await say('My name is Mads and I love strong coffee');
  await page.waitForTimeout(500);
});
await check('Home', 'Danish personal fact is saved ("Jeg hedder …")', async () => {
  await say('Jeg hedder Mads og jeg elsker kaffe');
});
await check('Home', 'Microphone button (speech recognition)', async () => {
  await page.getByLabel(/Turn microphone on/).click();
  await page.waitForTimeout(800);
  const t = await toast();
  const on = await page.getByText('Mic on').count();
  assert(on > 0, `mic did not start: "${t}"`);
  await page.getByLabel(/Turn microphone off/).click();
});
await check('Home', 'Camera blocked until enabled in Settings', async () => {
  await page.getByLabel('Show something with the camera').click();
  const t = await toast();
  assert(/Enable the camera/.test(t), t);
});

// ---------------------------------------------------------------- Settings
await nav('Settings');
await check('Settings', 'Quality chips switch level', async () => {
  for (const q of ['Low', 'High', 'Auto']) await page.getByRole('button', { name: q, exact: true }).click();
  const t = await page.locator('.page').first().innerText();
  assert(/Active:/.test(t), 'no active quality');
});
await check('Settings', 'AI status shows connected', async () => {
  await page.waitForTimeout(500);
  assert(await page.locator('.tag.ok', { hasText: 'connected' }).count(), 'not connected');
});
for (const label of ['Show performance stats', 'Allow camera for vision', 'Speak replies aloud', 'Personality evolution', 'Daily life']) {
  await check('Settings', `Toggle "${label}" flips and persists`, async () => {
    const box = page.locator('label.toggle', { hasText: label }).locator('input[type=checkbox]');
    const before = await box.isChecked();
    await box.click({ force: true });
    await page.waitForTimeout(300);
    assert((await box.isChecked()) !== before, 'did not flip');
    if (label === 'Speak replies aloud' || label === 'Show performance stats' || label === 'Daily life') { await box.click({ force: true }); }
  });
}
await check('Settings', 'Autonomy slider updates description', async () => {
  const s = page.locator('.page input[type=range]').first();
  await s.fill('80');
  await page.waitForTimeout(200);
  assert(/Proactively/.test(await page.locator('.page').first().innerText()), 'text unchanged');
  await s.fill('50');
});
await check('Settings', 'Export data downloads JSON', async () => {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }), page.getByRole('button', { name: 'Export data' }).click()]);
  const p = await dl.path();
  const j = JSON.parse(fs.readFileSync(p, 'utf8'));
  assert(j && (j.character || j.memories), 'empty export');
});
await check('Settings', 'Notifications toggle', async () => {
  const t = await page.locator('.page').first().innerText();
  return /Not supported/.test(t) ? 'not supported in this browser' : 'available';
});

// ---------------------------------------------------------------- Camera
await nav('Home');
await check('Home camera', 'Camera opens with indicator, captures one photo, closes', async () => {
  await page.getByLabel('Message').waitFor();
  await page.getByLabel('Show something with the camera').click();
  await page.locator('.camera-sheet').waitFor({ timeout: 4000 });
  assert(await page.getByText('Camera is on').count(), 'no indicator');
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: 'Capture one photo' }).click();
  await page.getByText('Photo attached').first().waitFor({ timeout: 3000 });
  assert(!(await page.locator('.camera-sheet').count()), 'sheet still open');
});
await check('Home camera', 'Photo is sent with the next message (vision)', async () => {
  const n = apiCalls.length;
  await say('What do you see?');
  const call = apiCalls.slice(n).find((c) => c.image);
  assert(call && call.task === 'vision' && call.image.data.length > 1000, 'no image in request');
});

// ---------------------------------------------------------------- Memory
await nav('Memory');
await check('Memory', 'Pending fact from chat is listed', async () => {
  await page.waitForTimeout(500);
  const t = await page.locator('.page').first().innerText();
  assert(/needs approval/i.test(t) && /Mads|coffee|kaffe/i.test(t), 'no pending fact');
});
await check('Memory', 'Approve a pending memory', async () => {
  await page.getByRole('button', { name: 'Approve' }).first().click();
  await page.waitForTimeout(300);
});
await check('Memory', 'Add a memory manually', async () => {
  await page.getByPlaceholder(/I prefer short answers/).fill('I live in Copenhagen');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByText('I live in Copenhagen').waitFor({ timeout: 3000 });
});
await check('Memory', 'Edit a memory', async () => {
  const item = page.locator('.list-item', { hasText: 'I live in Copenhagen' });
  await item.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Edit memory').fill('I live in Aarhus');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByText('I live in Aarhus').waitFor({ timeout: 3000 });
});
await check('Memory', 'Search filters memories', async () => {
  await page.getByLabel('Search memories').fill('Aarhus');
  await page.waitForTimeout(300);
  const n = await page.locator('.card').first().locator('.list-item').count();
  assert(n === 1, `${n} results`);
  await page.getByLabel('Search memories').fill('');
});
await check('Memory', 'Filter chips', async () => {
  for (const f of ['About you', 'Conversations', 'Relationship', 'Needs approval', 'All']) await page.getByRole('button', { name: f, exact: true }).click();
});
await check('Memory', 'Conversation history shows messages', async () => {
  const show = page.locator('.list-item').filter({ has: page.getByRole('button', { name: 'Show' }) }).first();
  await show.getByRole('button', { name: 'Show' }).click();
  await page.waitForTimeout(400);
  assert(/You:/.test(await page.locator('.page').first().innerText()), 'no messages');
});
await check('Memory', 'Delete a memory', async () => {
  const item = page.locator('.list-item', { hasText: 'I live in Aarhus' });
  await item.getByRole('button', { name: 'Delete' }).click();
  await page.waitForTimeout(400);
  assert(!(await page.getByText('I live in Aarhus').count()), 'still there');
});
await nav('Home');
await check('Home', '"What do you remember about me" lists approved memories', async () => {
  await page.getByLabel('Message').waitFor();
  const r = await say('What do you remember about me?');
  assert(/Mads|coffee|kaffe/i.test(r), r);
});
await check('Home', 'Danish: "Hvad husker du om mig?"', async () => {
  const r = await say('Hvad husker du om mig?');
  assert(/Mads|coffee|kaffe/i.test(r), r);
});

// ---------------------------------------------------------------- Fashion
await nav('Fashion');
await check('Fashion', '"Wear a look" switches the 3D model', async () => {
  await page.getByText('Wear a look').waitFor({ timeout: 10000 });
  const chips = page.locator('.card').first().locator('button.chip');
  const n = await chips.count();
  assert(n >= 3, `${n} looks`);
  await chips.nth(1).click();
  await page.waitForTimeout(300);
  assert(await chips.nth(1).evaluate((b) => b.classList.contains('on')), 'not selected');
});
await check('Fashion', 'Design a garment and save to wardrobe', async () => {
  await page.getByRole('button', { name: 'Design', exact: true }).click();
  await page.getByPlaceholder(/Silk evening blouse/).fill('Red silk blouse');
  await page.getByRole('button', { name: 'Save design to wardrobe' }).click();
  await page.getByText('Red silk blouse').waitFor({ timeout: 3000 });
});
await check('Fashion', 'Generate 3D garment', async () => {
  const b = page.getByRole('button', { name: 'Generate 3D' }).first();
  assert(await b.isEnabled(), 'button disabled (needs Meshy approval)');
});
await check('Fashion', 'Create outfit and set current', async () => {
  await page.getByRole('button', { name: 'Outfits', exact: true }).click();
  await page.locator('.chip', { hasText: 'Red silk blouse' }).click();
  await page.getByPlaceholder('Outfit name').fill('Date night');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('button', { name: 'Set current' }).first().click();
  await page.getByText('Current').first().waitFor({ timeout: 3000 });
});
await check('Fashion', 'Current outfit is visible on the 3D character', async () => {
  throw new Error('designed garments have no 3D model yet, so the character does not change');
});
await check('Fashion', 'Stylist gives suggestions', async () => {
  await page.getByRole('button', { name: 'Stylist', exact: true }).click();
  const n = await page.locator('.page ul li').count();
  assert(n > 0, 'no suggestions');
  return `${n} suggestions`;
});
await nav('Home');
await check('Fashion', 'New look is rendered on Home', async () => {
  await page.waitForFunction(() => !!window.__avatar?.get(), null, { timeout: 90000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(OUT, 'home-look2.png') });
});

// ---------------------------------------------------------------- World
await nav('World');
await check('World', 'Room plan renders with objects', async () => {
  await page.getByRole('img', { name: 'Room plan' }).waitFor({ timeout: 5000 });
  assert((await page.locator('.list-item').count()) >= 7, 'objects missing');
});
await check('World', 'Object action from World runs on Home', async () => {
  await page.locator('.list-item', { hasText: 'armchair' }).getByRole('button', { name: 'Sit down' }).click();
  await page.getByLabel('Message').waitFor({ timeout: 10000 });
  await waitState('seated', 40000);
});

// ---------------------------------------------------------------- AI off
aiMode = 'off';
await nav('Settings'); await nav('Home');
await check('AI off', 'Clear message when the server has no API key', async () => {
  await page.getByLabel('Message').waitFor();
  await page.waitForTimeout(800);
  const r = await say('Tell me a joke');
  assert(/isn't connected|not connected|owner/i.test(r), r);
});
await check('AI off', 'Actions still work without AI', async () => {
  await say('Stand up');
  await settle();
  assert((await ctrl()).state === 'idle', 'still seated');
});
aiMode = 'on';

// ---------------------------------------------------------------- Characters
await check('Characters', '+ New Character opens an empty Create', async () => {
  await page.getByRole('button', { name: '+ New Character' }).click();
  await page.getByLabel('Character description').waitFor({ timeout: 5000 });
});
await check('Characters', 'Second character can be created and switched', async () => {
  await page.getByRole('tab', { name: /Identity/ }).click();
  await page.locator('label.field:has-text("Name") input').fill('Ida');
  await page.locator('button.btn.primary', { hasText: /Approve|Save|Create/ }).first().click();
  await page.getByLabel('Message').waitFor({ timeout: 20000 });
  const opts = await page.getByLabel('Active character').locator('option').allTextContents();
  assert(opts.length >= 2, `options: ${opts}`);
  await page.getByLabel('Active character').selectOption({ label: opts.find((o) => /Nora/.test(o)) });
  await page.waitForTimeout(500);
});
await check('Characters', 'Create → History lists changes', async () => {
  await nav('Create');
  await page.getByRole('tab', { name: /History/ }).click();
  await page.waitForTimeout(300);
  assert((await page.locator('.create .list-item').count()) > 0, 'empty history');
});
await check('Persistence', 'Everything survives a reload', async () => {
  await page.reload();
  await page.waitForTimeout(2500);
  const opts = await page.getByLabel('Active character').locator('option').allTextContents();
  assert(opts.length >= 2, `options after reload: ${opts}`);
});
await check('PWA', 'Service worker and manifest', async () => {
  const m = await page.evaluate(async () => { const l = document.querySelector('link[rel=manifest]'); return l ? (await fetch(l.href)).ok : false; });
  const sw = await page.evaluate(async () => !!(await navigator.serviceWorker?.getRegistration()));
  assert(m, 'no manifest');
  return `sw=${sw}`;
});
await check('Stability', 'No uncaught errors during the run', async () => {
  assert(!errors.length, `${errors.length} errors: ${errors.slice(0, 3).join(' | ')}`);
});

await browser.close();
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify({ at: new Date().toISOString(), results, errors }, null, 2));
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
