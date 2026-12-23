// Clicks through the built page. Needs Playwright: PLAYWRIGHT=/path/to/node_modules node --test test/browser.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const mods = process.env.PLAYWRIGHT;
const { chromium } = mods ? createRequire(`${mods}/`)('playwright') : {};
const url = new URL('../docs/index.html', import.meta.url).href, shots = process.env.SHOTS;
const KEY = 'countercheck.v1';

test('the whole app', { skip: !mods && 'set PLAYWRIGHT' }, async t => {
  const browser = await chromium.launch();
  const errors = [], calls = [];
  const open = async (o = {}) => {
    const c = await browser.newContext({ viewport: { width: 1200, height: 900 }, acceptDownloads: true, ...o }), p = await c.newPage(); p.setDefaultTimeout(4000);
    p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && errors.push(m.text()));
    p.on('request', r => /^https?:/.test(r.url()) && calls.push(r.url()));
    await p.goto(url); return p;
  };
  const shot = (p, n) => shots && p.screenshot({ path: `${shots}/${n}.png`, fullPage: true });
  const store = p => p.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY);
  const h1 = p => p.locator('h1').innerText();
  const wide = p => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  let p = await open();

  await t.test('front page demo answers to dragging', async () => {
    const before = await p.locator('#demoline').innerText();
    const g = await p.locator('#demo [data-grip=p]').first().boundingBox();
    await p.mouse.move(g.x + 12, g.y + 40); await p.mouse.down(); await p.mouse.move(g.x - 120, g.y + 40, { steps: 6 }); await p.mouse.up();
    const after = await p.locator('#demoline').innerText();
    assert.notEqual(before, after); assert.match(after, /^Keep the job/);
    await shot(p, 'home');
  });

  await t.test('a decision from blank to recorded', async () => {
    await p.click('main [data-act=new]');
    await p.click('.next .btn:last-child'); assert.match(await p.locator('#toast').textContent(), /Name at least two/);
    await p.fill('[data-in=title]', 'Move <b>city</b>?');
    const names = p.locator('[data-in=oname]'); await names.nth(0).fill('Move & "go"'); await names.nth(1).fill("Stay <img src=x onerror=alert(1)>");
    await p.locator('[data-act=usual]').nth(1).click();
    await p.locator('#leanbox [role=radio]').nth(0).click();
    await shot(p, 'choice');
    await p.click('.next .btn:last-child'); assert.equal(await p.locator('.opt').count(), 2);
    assert.equal(await p.locator('main img').count(), 0);
    await p.click('.next .btn:last-child'); assert.match(await p.locator('#toast').textContent(), /Place some odds/);
    const fill = async (i, rows) => { for (let k = 0; k < rows.length; k++) { const r = p.locator('.opt').nth(i).locator('.outrow').nth(k); await r.locator('[data-in=xlabel]').fill(rows[k][0]); await r.locator('[data-in=xp]').fill(String(rows[k][1])); await r.locator('[data-in=xv]').fill(String(rows[k][2])); } };
    await fill(0, [['Great', 30, 80], ['Lonely', 30, -30]]); await fill(1, [['Same', 100, 5]]);
    assert.match(await p.locator('[data-left]').first().innerText(), /40% left/);
    await p.locator('[data-act=balance]').first().click();
    assert.equal(await p.locator('.opt').first().locator('[data-in=xp]').first().inputValue(), '50');
    const v = p.locator('.opt').first().locator('[data-grip=v]').first(); await v.focus(); await p.keyboard.press('ArrowUp'); await p.keyboard.press('ArrowUp');
    assert.equal(await p.locator('.opt').first().locator('[data-in=xv]').first().inputValue(), '82');
    await shot(p, 'odds');
    await p.click('.next .btn:last-child');
    const crowd = await p.locator('.people').boundingBox(); await p.mouse.click(crowd.x + crowd.width / 2, crowd.y + 5);
    assert.match(await p.locator('[data-crowd]').innerText(), /^10/);
    await p.locator('[data-in=stepp]').nth(0).fill('40'); await p.locator('[data-in=stepp]').nth(1).fill('90');
    const n = await p.locator('.qs > li').count();
    for (let i = 0; i < n; i++) { const b = p.locator('.qs > li').nth(i).locator('.seg').first().locator('button').first(); if (await b.count()) await b.click(); }
    await p.locator('[data-act=bump]').nth(1).click(); await p.locator('[data-act=bump]').nth(3).click();
    await shot(p, 'check');
    await p.click('.next .btn:last-child');
    assert.match(await p.locator('main').innerText(), /safer than its weakest step/);
    assert.match(await h1(p), /ahead/);
    // accept a correction, take it back, set it aside
    const was = (await store(p)).decisions[0].options;
    await p.locator('[data-act=fix]').first().click(); assert.notDeepEqual((await store(p)).decisions[0].options, was);
    await p.click('[data-act=undo]'); assert.deepEqual((await store(p)).decisions[0].options, was);
    const flags = await p.locator('.flag').count();
    await p.locator('.flag form input').first().fill('The steps rise together'); await p.keyboard.press('Enter');
    assert.equal(await p.locator('.flag').count(), flags - 1); assert.match(await p.locator('.settled').innerText(), /rise together/);
    await p.locator('[data-arg=pick]').first().click();
    await p.fill('[data-in=cnote]', 'I want this'); await p.locator('[data-in=pmt]').first().fill('Rent is too high'); await p.click('[data-act=commit]');
    assert.match(await p.locator('#toast').textContent(), /chance/); await p.locator('[data-in=pmp]').first().fill('30');
    await shot(p, 'audit'); await p.click('[data-act=commit]');
    assert.match(await h1(p), /You chose “Move/);
    const s = await store(p); assert.equal(s.decisions[0].status, 'decided'); assert.equal(s.forecasts.length, 1);
    await shot(p, 'decided');
  });

  await t.test('calendar file, then review', async () => {
    const [d] = await Promise.all([p.waitForEvent('download'), p.click('[data-act=ics]')]);
    assert.match(readFileSync(await d.path(), 'utf8'), /DTSTART;VALUE=DATE:\d{8}\r\n/);
    await p.reload(); await p.locator('.rowmain').first().click();
    await p.click('[data-act=startReview]'); await p.locator('[data-arg=rout]').nth(0).click();
    await p.click('[data-act=finishReview]'); assert.match(await p.locator('#toast').textContent(), /turned out/);
    await p.fill('[data-in=rval]', '70'); await p.fill('[data-in=rmem]', '90'); await p.click('[data-act=finishReview]');
    assert.match(await p.locator('main').innerText(), /hindsight/); await shot(p, 'reviewed');
  });

  await t.test('forecasts, backup and restore', async () => {
    await p.click('nav [data-arg=record]'); await p.fill('[name=text]', 'It rains <i>'); await p.fill('[name=p]', '70'); await p.click('.fadd .btn');
    await p.locator('[data-act=settle][data-v=yes]').first().click();
    assert.equal((await store(p)).forecasts.filter(f => f.result === true).length, 1); await shot(p, 'record');
    const [d] = await Promise.all([p.waitForEvent('download'), p.click('[data-act=export]')]); const file = await d.path();
    const q = await open(); await q.setInputFiles('[data-in=import]', { name: 'b.json', mimeType: 'application/json', buffer: readFileSync(file) });
    await q.waitForSelector('.rows'); const strip = s => ({ ...s, theme: null }); assert.deepEqual(strip(await store(q)), strip(await store(p)));
    await q.setInputFiles('[data-in=import]', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('nope') });
    await q.waitForFunction(() => /isn’t a Countercheck/.test(document.querySelector('#toast').textContent));
    await p.click('nav [data-arg=home]'); await p.click('[data-act=confirm]'); await p.click('[data-act=delete]'); assert.equal((await store(p)).decisions.length, 0);
  });

  await t.test('warm-up reaches the audit', async () => {
    await p.click('nav [data-arg=warmup]');
    for (let r = 0; r < 2; r++) { await p.click('[data-act=qstart]'); for (let i = 0; i < 10; i++) { await p.locator('[data-act=qpick]').first().click(); await p.click('[data-act=qconf][data-arg="100"]'); if (!r && !i) await shot(p, 'quiz'); await p.click('[data-act=qnext]'); } }
    assert.equal((await store(p)).quiz.length, 20); await shot(p, 'warmup');
    await p.click('nav [data-arg=home]'); await p.click('[data-arg=startup]'); assert.match(await p.locator('main').innerText(), /past odds have been too extreme/i);
  });

  await t.test('every page, both themes, phone width', async () => {
    for (const [name, o] of [['phone', { viewport: { width: 375, height: 760 }, hasTouch: true }], ['dark', { colorScheme: 'dark' }]]) {
      const q = await open(o); await shot(q, `${name}-home`); assert.ok(await wide(q) <= 0, 'home overflows');
      for (const e of ['startup', 'shares', 'city']) {
        await q.click('nav [data-arg=home]'); await q.click(`[data-arg=${e}]`); await shot(q, `${name}-${e}`); assert.ok(await wide(q) <= 0, `${e} overflows`);
        for (const s of [1, 2, 3]) { await q.click(`.steps [data-arg="${s}"]`); assert.ok(await wide(q) <= 0, `step ${s} overflows`); if (e === 'startup') await shot(q, `${name}-step${s}`); }
      }
      for (const v of ['record', 'warmup', 'how']) { await q.click(`nav [data-arg=${v}]`); assert.ok(await wide(q) <= 0, `${v} overflows`); await shot(q, `${name}-${v}`); }
      await q.click('nav [data-arg=record]'); await q.click('[data-act=preview]'); await shot(q, `${name}-preview`); assert.ok(await wide(q) <= 0);
    }
  });

  await t.test('no errors, no network', () => { assert.deepEqual(errors, []); assert.deepEqual(calls, []); });
  await browser.close();
});
