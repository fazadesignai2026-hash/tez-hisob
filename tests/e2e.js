const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');

function solve(t) {
  if (t.endsWith('²')) { const a = +t.slice(0, -1); return a * a; }
  return Function('return ' + t.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-'))();
}

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errors = []; global.__errors = errors;
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.g|ERR_|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.addInitScript(() => { try { if (!localStorage.getItem('tezhisob.lang')) localStorage.setItem('tezhisob.lang', 'uz'); } catch (e) {} });
  // Record speech instead of playing it; this device "has" English and Russian voices but no Uzbek one.
  await page.addInitScript(() => {
    window.__spoken = [];
    try {
      window.speechSynthesis.getVoices = () => [{ lang: 'en-US' }, { lang: 'ru_RU' }];
      window.speechSynthesis.speak = u => { window.__spoken.push({ text: u.text, lang: u.lang }); };
      window.speechSynthesis.cancel = () => {};
    } catch (e) {}
  });
  await page.clock.install();
  // Serve over http: localStorage on file:// pages is not reliably kept across reloads.
  const html = require('fs').readFileSync(path.join(__dirname, '../index.html'));
  const server = require('http').createServer((req, res) => {
    const m = /^\/flags\/([a-z]{2})\.svg$/.exec(req.url);
    if (m) { res.setHeader('content-type', 'image/svg+xml'); res.end(require('fs').readFileSync(path.join(__dirname, '../flags', m[1] + '.svg'))); return; }
    res.setHeader('content-type', 'text/html; charset=utf-8'); res.end(html);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  await page.route(u => !u.href.startsWith('http://127.0.0.1'), route => route.abort());
  await page.goto('http://127.0.0.1:' + server.address().port + '/');
  await page.waitForFunction(() => document.getElementById('h-today').textContent.length > 0);

  // Home: without a server address the ranking card shows only this device's own points
  assert.ok((await page.textContent('#b-note')).includes('tez orada ochiladi'));
  assert.ok(/^[A-Z][a-z’]+ [A-Z][a-z’]+ \d\d · 0 ball$/.test(await page.textContent('#b-me')), await page.textContent('#b-me'));
  assert.ok(!(await page.isVisible('#b-list')));
  assert.ok(await page.isVisible('#v-home'));
  assert.ok(!(await page.isVisible('#v-play')));
  assert.strictEqual(await page.textContent('#h-streak'), '0');
  await page.screenshot({ path: '/tmp/shot-home.png' });

  // Empty report
  await page.click('#btn-report');
  assert.ok(await page.isVisible('#rep-empty'));
  assert.ok(!(await page.isVisible('#rep-body')));
  await page.click('#btn-home2');

  // Play: 6 correct answers, level must rise 1 -> 3
  await page.click('#game-hisob');
  assert.ok(await page.isVisible('#v-play'));
  for (let i = 0; i < 6; i++) {
    const t = await page.textContent('#p-problem');
    const ans = String(solve(t));
    const opts = await page.$$eval('#p-opts button', bs => bs.map(b => b.textContent));
    assert.ok(opts.includes(ans), 'answer not among options: ' + t + ' ' + opts);
    if (i === 2) await page.screenshot({ path: '/tmp/shot-play.png' });
    await page.click('#opt-' + opts.indexOf(ans));
    assert.strictEqual(await page.textContent('#p-feedback'), 'To’g’ri');
    await page.clock.runFor(350);
  }
  assert.strictEqual(await page.textContent('#p-level'), '3');
  assert.strictEqual(await page.textContent('#p-correct'), '6');

  // Two wrong answers: level drops to 2; double click must not count twice
  for (let i = 0; i < 2; i++) {
    const t = await page.textContent('#p-problem');
    const ans = String(solve(t));
    const opts = await page.$$eval('#p-opts button', bs => bs.map(b => b.textContent));
    const wrong = opts.findIndex(o => o !== ans);
    await page.click('#opt-' + wrong);
    await page.keyboard.press('1');
    assert.ok((await page.textContent('#p-feedback')).startsWith('Xato'));
    if (i === 0) await page.screenshot({ path: '/tmp/shot-wrong.png' });
    await page.clock.runFor(950);
  }
  assert.strictEqual(await page.textContent('#p-level'), '2');

  // Keyboard answer
  {
    const t = await page.textContent('#p-problem');
    const opts = await page.$$eval('#p-opts button', bs => bs.map(b => b.textContent));
    await page.keyboard.press(String(opts.indexOf(String(solve(t))) + 1));
    assert.strictEqual(await page.textContent('#p-correct'), '7');
  }

  // Let the timer run out
  await page.clock.runFor(61000);
  assert.ok(await page.isVisible('#v-result'), 'result view after timeout');
  assert.strictEqual(await page.textContent('#r-score'), '7/9');
  assert.strictEqual(await page.textContent('#r-acc'), '78%');
  assert.strictEqual(await page.textContent('#r-level'), '3');
  assert.strictEqual(await page.textContent('#r-streak'), '1 kun');
  await page.screenshot({ path: '/tmp/shot-result.png' });

  // Storage persisted, home updated after reload
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('tezhisob.v1')));
  assert.strictEqual(stored.length, 1);
  assert.strictEqual(stored[0].correct, 7);
  await page.reload(); await page.waitForFunction(() => document.getElementById('h-today').textContent.length > 0);
  assert.strictEqual(await page.textContent('#h-streak'), '1');
  assert.strictEqual(await page.textContent('#h-level'), '3');

  // Second session stopped early with zero answers: must not be saved
  await page.click('#game-hisob');
  await page.click('#btn-stop');
  assert.strictEqual((await page.evaluate(() => JSON.parse(localStorage.getItem('tezhisob.v1')))).length, 1);
  await page.click('#btn-home');

  // Seed a week of history to see the report in a realistic state
  await page.evaluate(() => {
    const d = new Date(); const key = n => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() - n); const m = x.getMonth() + 1, dd = x.getDate(); return x.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (dd < 10 ? '0' : '') + dd; };
    localStorage.setItem('tezhisob.v1', JSON.stringify([
      { date: key(5), correct: 8, total: 11, avgMs: 4600, level: 3, score: 160 },
      { date: key(3), correct: 11, total: 13, avgMs: 4100, level: 4, score: 290 },
      { date: key(2), correct: 12, total: 14, avgMs: 3700, level: 5, score: 410 },
      { date: key(1), correct: 15, total: 16, avgMs: 3300, level: 6, score: 620 },
      { date: key(0), correct: 14, total: 17, avgMs: 3100, level: 10, score: 600 }
    ]));
  });
  await page.reload(); await page.waitForFunction(() => document.getElementById('h-today').textContent.length > 0);
  assert.strictEqual(await page.textContent('#h-streak'), '4');
  await page.click('#btn-report');
  assert.strictEqual(await page.textContent('#rep-days'), '5/7');
  assert.strictEqual(await page.textContent('#rep-total'), '71');
  assert.strictEqual(await page.textContent('#rep-acc'), '85%');
  assert.strictEqual(await page.textContent('#rep-change'), '1,5 s tezroq');
  assert.ok(!(await page.isVisible('#rep-copied')));
  await page.screenshot({ path: '/tmp/shot-report.png', fullPage: true });

  // No sideways scroll at phone width and at 320px
  for (const w of [390, 320]) {
    await page.setViewportSize({ width: w, height: 700 });
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(over <= 0, 'horizontal overflow at ' + w + ': ' + over);
  }

  // Dark theme, hardest level layout
  await page.setViewportSize({ width: 320, height: 700 });
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
  await page.click('#btn-home2');
  await page.click('#game-hisob');
  // Reach level 10 through real play and check the long problem stays on one line
  let seenLong = false;
  for (let i = 0; i < 40 && !seenLong; i++) {
    const t = await page.textContent('#p-problem');
    if (t.length > 7) {
      const h = await page.$eval('#p-problem', el => el.getBoundingClientRect().height);
      const fits = await page.$eval('#p-problem', el => el.scrollWidth <= el.clientWidth);
      assert.ok(h < 130 && fits, 'long problem wraps or overflows: ' + t + ' h=' + h);
      seenLong = true; break;
    }
    const opts = await page.$$eval('#p-opts button', bs => bs.map(b => b.textContent));
    await page.click('#opt-' + opts.indexOf(String(solve(t))));
    await page.clock.runFor(350);
  }
  assert.ok(seenLong, 'never saw a long problem');
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(over <= 0, 'overflow on long problem: ' + over);
  await page.screenshot({ path: '/tmp/shot-dark.png' });


  // ---- other games (fresh storage) ----
  await page.evaluate(() => { localStorage.removeItem('tezhisob.v1'); document.documentElement.removeAttribute('data-theme'); });
  await page.setViewportSize({ width: 320, height: 700 });
  await page.reload(); await page.waitForFunction(() => document.getElementById('h-today').textContent.length > 0);
  for (const game of ['mantiq', 'soz']) {
    await page.click('#game-' + game);
    assert.ok(await page.isVisible('#p-opts'), game + ' options visible');
    for (let i = 0; i < 12; i++) {
      const box = await page.$eval('#p-problem', el => ({ fits: el.scrollWidth <= el.clientWidth + 1, h: el.getBoundingClientRect().height }));
      assert.ok(box.fits, game + ' problem overflows');
      const btn = await page.$$eval('#p-opts button', bs => bs.every(b => b.scrollWidth <= b.clientWidth + 1));
      assert.ok(btn, game + ' option text overflows');
      await page.click('#opt-' + (i % 4));
      const fb = await page.textContent('#p-feedback');
      assert.ok(fb === 'To’g’ri' || fb.startsWith('Xato'), game + ' feedback');
      await page.clock.runFor(950);
    }
    if (game === 'soz') await page.screenshot({ path: '/tmp/shot-soz.png' });
    if (game === 'mantiq') await page.screenshot({ path: '/tmp/shot-mantiq.png' });
    await page.click('#btn-stop');
    assert.strictEqual(await page.textContent('#r-score').then(x => x.split('/')[1]), '12');
    assert.ok((await page.textContent('#r-game')).length > 5);
    await page.click('#btn-home');
  }
  // Memory: digits are shown with options hidden, then asked
  await page.click('#game-xotira');
  for (let i = 0; i < 4; i++) {
    assert.ok(!(await page.isVisible('#p-opts')), 'options must be hidden while memorising');
    const shown = (await page.textContent('#p-problem')).replace(/ /g, '');
    assert.ok(/^\d{3,8}$/.test(shown), 'digits shown: ' + shown);
    if (i === 0) await page.screenshot({ path: '/tmp/shot-xotira1.png' });
    await page.keyboard.press('1');
    assert.strictEqual(await page.textContent('#p-correct'), String(i), 'answer accepted while memorising');
    await page.clock.runFor(4000);
    assert.ok(await page.isVisible('#p-opts'), 'options shown after the pause');
    assert.strictEqual(await page.textContent('#p-problem'), 'Qaysi son edi?');
    const opts = await page.$$eval('#p-opts button', bs => bs.map(b => b.textContent));
    if (i === 0) await page.screenshot({ path: '/tmp/shot-xotira2.png' });
    await page.click('#opt-' + opts.indexOf(shown));
    assert.strictEqual(await page.textContent('#p-feedback'), 'To’g’ri');
    await page.clock.runFor(350);
  }
  await page.click('#btn-stop');
  assert.strictEqual(await page.textContent('#r-score'), '4/4');
  await page.click('#btn-again');
  assert.ok(!(await page.isVisible('#p-opts')), 'play again starts the same game');
  await page.click('#btn-stop');
  await page.click('#btn-home');
  assert.ok((await page.textContent('#lv-xotira')).includes('eng yuqori'));
  assert.strictEqual(await page.textContent('#lv-hisob'), 'hali o’ynalmagan');
  // Report per game
  await page.click('#btn-report');
  assert.strictEqual(await page.getAttribute('#rep-g-xotira', 'aria-pressed'), 'true');
  assert.strictEqual(await page.textContent('#rep-total'), '4');
  await page.click('#rep-g-hisob');
  assert.ok(await page.isVisible('#rep-empty'));
  await page.click('#rep-g-mantiq');
  assert.strictEqual(await page.textContent('#rep-total'), '12');
  await page.screenshot({ path: '/tmp/shot-report2.png' });
  await page.click('#btn-home2');
  await page.screenshot({ path: '/tmp/shot-home2.png' });
  const over2 = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(over2 <= 0, 'home overflow at 320: ' + over2);


  // ---- languages ----
  for (const [lg, re, name] of [['ru', /^[А-Я ]+$/, 'Слова'], ['en', /^[A-Z ]+$/, 'Words']]) {
    await page.click('#lang-' + lg);
    assert.strictEqual(await page.getAttribute('#lang-' + lg, 'aria-pressed'), 'true');
    assert.strictEqual(await page.textContent('#game-soz b'), name);
    const empty = await page.$$eval('[data-i18n]', els => els.filter(e => !e.textContent.trim() || e.textContent.includes('undefined')).length);
    assert.strictEqual(empty, 0, lg + ': untranslated elements');
    assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0, lg + ' home overflow');
    await page.screenshot({ path: '/tmp/shot-home-' + lg + '.png', fullPage: true });
    await page.click('#game-soz');
    for (let i = 0; i < 25; i++) {
      const letters = await page.textContent('#p-problem');
      assert.ok(re.test(letters), lg + ' letters: ' + letters);
      const fit = await page.$$eval('#p-opts button, #p-problem', bs => bs.every(b => b.scrollWidth <= b.clientWidth + 1));
      assert.ok(fit, lg + ' text overflows');
      const opts = await page.$$eval('#p-opts button', bs => bs.map(b => b.textContent));
      const key = s => s.replace(/ /g, '').split('').sort().join('');
      await page.click('#opt-' + opts.findIndex(o => key(o) === key(letters)));
      const fb = await page.textContent('#p-feedback');
      assert.ok(fb === 'Верно' || fb === 'Correct', lg + ' feedback: ' + fb);
      await page.clock.runFor(350);
    }
    assert.ok(+(await page.textContent('#p-level')) >= 8, lg + ' should reach the long words');
    await page.screenshot({ path: '/tmp/shot-soz-' + lg + '.png' });
    await page.click('#btn-stop');
    assert.ok(!(await page.textContent('#r-line')).includes('{'));
    await page.click('#btn-report2');
    const empty2 = await page.$$eval('#v-report [data-i18n]', els => els.filter(e => !e.textContent.trim()).length);
    assert.strictEqual(empty2, 0);
    await page.click('#btn-home2');
  }
  await page.reload(); await page.waitForFunction(() => document.getElementById('h-today').textContent.length > 0);
  assert.strictEqual(await page.getAttribute('#lang-en', 'aria-pressed'), 'true', 'language is remembered');
  await page.click('#lang-uz');
  assert.strictEqual(await page.textContent('#game-soz b'), 'So’z o’yini');


  // ---- share link, sound switch, vibration ----
  await page.evaluate(() => { window.__vib = []; navigator.vibrate = p => { window.__vib.push(p); return true; }; });
  assert.strictEqual(await page.textContent('#btn-sound'), 'Tovush: yoqilgan');
  await page.click('#game-hisob');
  {
    const t = await page.textContent('#p-problem');
    const opts = await page.$$eval('#p-opts button', bs => bs.map(b => b.textContent));
    const right = opts.indexOf(String(solve(t)));
    await page.click('#opt-' + right);
    await page.clock.runFor(350);
    const t2 = await page.textContent('#p-problem');
    const opts2 = await page.$$eval('#p-opts button', bs => bs.map(b => b.textContent));
    await page.click('#opt-' + opts2.findIndex(o => o !== String(solve(t2))));
    await page.clock.runFor(950);
  }
  assert.deepStrictEqual(await page.evaluate(() => window.__vib), [15, [30, 40, 30]], 'vibration on right and wrong answers');
  await page.click('#btn-stop');
  assert.ok(await page.isVisible('#btn-share'));
  const href = await page.getAttribute('#btn-share', 'href');
  assert.ok(href.startsWith('https://t.me/share/url?url=https%3A%2F%2Ft.me%2FAqlrivojlarnirtuvchi_bot&text='), 'share link: ' + href);
  const shared = decodeURIComponent(href.split('&text=')[1]);
  assert.ok(/^IQ KIDS, Tez hisob: 1 ta to’g’ri javob, \d+ ball\. Sen nechta topasan\?$/.test(shared), 'share text: ' + shared);
  await page.click('#btn-again');
  await page.click('#btn-stop');
  assert.ok(!(await page.isVisible('#btn-share')), 'nothing to share after an empty round');
  await page.click('#btn-home');
  await page.click('#btn-sound');
  assert.strictEqual(await page.textContent('#btn-sound'), 'Tovush: o’chirilgan');
  await page.reload(); await page.waitForFunction(() => document.getElementById('h-today').textContent.length > 0);
  assert.strictEqual(await page.textContent('#btn-sound'), 'Tovush: o’chirilgan', 'sound choice is remembered');
  await page.click('#lang-ru');
  assert.strictEqual(await page.textContent('#btn-sound'), 'Звук: выключен');
  await page.click('#lang-uz');
  await page.click('#btn-sound');


  // ---- language-learning games ----
  const L = require('../src/logic.js');
  const words = L.VOCAB.flat();
  assert.ok(!(await page.isVisible('#game-til_uz')), 'Uzbek is not offered to an Uzbek interface');
  assert.ok(await page.isVisible('#game-til_ru') && await page.isVisible('#game-til_en'));
  assert.strictEqual(await page.textContent('#game-til_en b'), 'Ingliz tili');
  await page.click('#game-til_en');
  assert.strictEqual(await page.textContent('#p-hint'), 'So’zning tarjimasini toping');
  for (let i = 0; i < 18; i++) {
    const lvl = +(await page.textContent('#p-level'));
    const prompt = await page.textContent('#p-problem');
    const row = words.find(r => (lvl > 5 ? r.uz : r.en) === prompt);
    assert.ok(row, 'level ' + lvl + ' prompt not found: ' + prompt);
    const last = () => page.evaluate(() => window.__spoken[window.__spoken.length - 1]);
    if (lvl <= 5) {
      assert.ok(await page.isVisible('#btn-listen'), 'listen button for a foreign prompt');
      assert.deepStrictEqual(await last(), { text: prompt, lang: 'en-US' }, 'prompt is spoken');
    } else {
      assert.ok(!(await page.isVisible('#btn-listen')), 'no listen button when the prompt is in the native language');
    }
    const opts = await page.$$eval('#p-opts button', bs => bs.map(b => b.textContent));
    const fit = await page.$$eval('#p-opts button, #p-problem', bs => bs.every(b => b.scrollWidth <= b.clientWidth + 1));
    assert.ok(fit, 'vocabulary text overflows: ' + prompt + ' / ' + opts);
    await page.click('#opt-' + opts.indexOf(lvl > 5 ? row.en : row.uz));
    assert.strictEqual(await page.textContent('#p-feedback'), 'To’g’ri');
    if (lvl > 5) assert.deepStrictEqual(await last(), { text: row.en, lang: 'en-US' }, 'the foreign answer is spoken');
    if (i === 3) await page.screenshot({ path: '/tmp/shot-til1.png' });
    await page.clock.runFor(350);
  }
  assert.ok(+(await page.textContent('#p-level')) >= 6, 'reaches the reverse direction');
  await page.screenshot({ path: '/tmp/shot-til2.png' });
  await page.click('#btn-stop');
  assert.ok(!(await page.isVisible('#btn-listen')));
  assert.strictEqual(await page.textContent('#r-score'), '18/18');
  assert.ok((await page.textContent('#r-game')).startsWith('Ingliz tili'));
  await page.click('#btn-report2');
  assert.strictEqual(await page.getAttribute('#rep-g-til_en', 'aria-pressed'), 'true');
  assert.ok(!(await page.isVisible('#rep-g-til_uz')));
  await page.click('#btn-home2');
  await page.screenshot({ path: '/tmp/shot-home3.png', fullPage: true });
  await page.click('#lang-ru');
  assert.ok(!(await page.isVisible('#game-til_ru')) && await page.isVisible('#game-til_uz'));
  const spokenBefore = await page.evaluate(() => window.__spoken.length);
  await page.click('#game-til_uz');
  assert.ok(!(await page.isVisible('#btn-listen')), 'no listen button without an Uzbek voice');
  assert.strictEqual(await page.evaluate(() => window.__spoken.length), spokenBefore, 'nothing is spoken without a voice');
  { const prompt = await page.textContent('#p-problem'); assert.ok(words.some(r => r.uz === prompt), 'Russian interface learns Uzbek words: ' + prompt);
    const opts = await page.$$eval('#p-opts button', bs => bs.map(b => b.textContent)); assert.ok(opts.every(o => /^[а-яё ]+$/.test(o)), 'options in Russian: ' + opts); }
  await page.click('#btn-stop'); await page.click('#btn-home');
  await page.click('#lang-en');
  assert.ok(!(await page.isVisible('#game-til_en')) && await page.isVisible('#game-til_ru') && await page.isVisible('#game-til_uz'));
  const untranslated = await page.$$eval('[data-i18n]', els => els.filter(e => !e.textContent.trim() || e.textContent.includes('undefined')).length);
  assert.strictEqual(untranslated, 0);
  await page.click('#lang-uz');
  assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0, 'home overflow with six games');


  // ---- pronunciation: replay button, sound switch, other games stay silent ----
  {
    const n0 = await page.evaluate(() => window.__spoken.length);
    await page.click('#game-hisob');
    assert.ok(!(await page.isVisible('#btn-listen')), 'math has no listen button');
    await page.click('#btn-stop'); await page.click('#btn-home');
    assert.strictEqual(await page.evaluate(() => window.__spoken.length), n0, 'math speaks nothing');
    await page.evaluate(() => { const h = JSON.parse(localStorage.getItem('tezhisob.v1')).filter(s => s.game !== 'til_ru'); localStorage.setItem('tezhisob.v1', JSON.stringify(h)); });
    await page.reload(); await page.waitForFunction(() => document.getElementById('h-today').textContent.length > 0);
    await page.click('#game-til_ru');
    const prompt = await page.textContent('#p-problem');
    assert.ok(/^[а-яё ]+$/.test(prompt), 'Russian prompt: ' + prompt);
    assert.deepStrictEqual(await page.evaluate(() => window.__spoken[window.__spoken.length - 1]), { text: prompt, lang: 'ru-RU' });
    const n1 = await page.evaluate(() => window.__spoken.length);
    await page.click('#btn-listen');
    assert.strictEqual(await page.evaluate(() => window.__spoken.length), n1 + 1, 'listen button repeats the word');
    await page.click('#btn-stop'); await page.click('#btn-home');
    await page.click('#btn-sound');
    const n2 = await page.evaluate(() => window.__spoken.length);
    await page.click('#game-til_ru');
    assert.strictEqual(await page.evaluate(() => window.__spoken.length), n2, 'sound off: no automatic speech');
    await page.click('#btn-listen');
    assert.strictEqual(await page.evaluate(() => window.__spoken.length), n2 + 1, 'sound off: the button still works');
    await page.click('#btn-stop'); await page.click('#btn-home'); await page.click('#btn-sound');
  }

  // ---- flags: see the flag and pick the country, then read the country and pick the flag ----
  {
    const flags = L.FLAGS.flat();
    assert.strictEqual(await page.textContent('#game-bayroq b'), 'Bayroqlar');
    assert.ok(await page.$eval('#game-bayroq img', im => im.complete && im.naturalWidth > 0), 'home card flag is drawn');
    await page.click('#game-bayroq');
    const ready = () => page.waitForFunction(() => document.getElementById('p-opts').style.visibility === 'visible' &&
      Array.from(document.querySelectorAll('#v-play img')).every(im => im.complete && im.naturalWidth > 0));
    const codeOf = src => /([a-z]{2})\.svg$/.exec(src)[1];
    const shown = () => page.$eval('#p-problem img', im => im.getAttribute('src')).then(codeOf);
    const optCodes = () => page.$$eval('#p-opts img', ims => ims.map(im => im.getAttribute('src'))).then(a => a.map(codeOf));
    // one wrong answer first: the feedback names the country
    await ready();
    assert.strictEqual(await page.textContent('#p-hint'), 'Bu qaysi davlatning bayrog’i?');
    {
      const code = await shown();
      const row = flags.find(r => r.code === code);
      const opts = await page.$$eval('#p-opts button', bs => bs.map(b => b.textContent));
      assert.ok(opts.includes(row.uz), 'country missing: ' + row.uz + ' / ' + opts);
      await page.click('#opt-' + opts.findIndex(o => o !== row.uz));
      assert.strictEqual(await page.textContent('#p-feedback'), 'Xato. To’g’ri javob: ' + row.uz);
      await page.clock.runFor(950);
    }
    let sawReverse = false;
    for (let i = 0; i < 20; i++) {
      await ready();
      const lvl = +(await page.textContent('#p-level'));
      const tier = L.FLAGS[(lvl - 1) % 5];
      if (lvl <= 5) {
        const code = await shown();
        const r2 = tier.find(r => r.code === code);
        assert.ok(r2, 'level ' + lvl + ' flag not in its tier: ' + code);
        const opts = await page.$$eval('#p-opts button', bs => bs.map(b => b.textContent));
        const fit = await page.$$eval('#p-opts button', bs => bs.every(b => b.scrollWidth <= b.clientWidth + 1));
        assert.ok(fit, 'country name overflows: ' + opts);
        if (i === 1) await page.screenshot({ path: '/tmp/shot-bayroq1.png' });
        await page.click('#opt-' + opts.indexOf(r2.uz));
      } else {
        sawReverse = true;
        assert.strictEqual(await page.textContent('#p-hint'), 'Shu davlatning bayrog’ini toping');
        const name = await page.textContent('#p-problem');
        const r2 = tier.find(r => r.uz === name);
        assert.ok(r2, 'level ' + lvl + ' country not in its tier: ' + name);
        const codes = await optCodes();
        assert.strictEqual(codes.length, 4);
        assert.strictEqual((await page.$$eval('#p-opts button', bs => bs.map(b => b.textContent.trim()).join(''))), '', 'flag buttons carry no text that gives the answer away');
        if (!global.__shotRev) { global.__shotRev = true; await page.screenshot({ path: '/tmp/shot-bayroq2.png' }); }
        await page.click('#opt-' + codes.indexOf(r2.code));
      }
      assert.strictEqual(await page.textContent('#p-feedback'), 'To’g’ri');
      await page.clock.runFor(350);
    }
    assert.ok(sawReverse, 'the reverse direction was reached');
    await page.click('#btn-stop');
    assert.strictEqual(await page.textContent('#r-game'), 'Bayroqlar · bugungi natija');
    assert.strictEqual(await page.textContent('#r-score'), '20/21');
    await page.click('#btn-report2');
    assert.strictEqual(await page.getAttribute('#rep-g-bayroq', 'aria-pressed'), 'true');
    await page.click('#btn-home2');
    assert.ok((await page.textContent('#lv-bayroq')).includes('daraja'));
    // Russian and English interfaces name the countries in their own language
    await page.click('#lang-ru');
    assert.strictEqual(await page.textContent('#game-bayroq b'), 'Флаги');
    await page.evaluate(() => { const h = JSON.parse(localStorage.getItem('tezhisob.v1')).filter(s => s.game !== 'bayroq'); localStorage.setItem('tezhisob.v1', JSON.stringify(h)); });
    await page.reload(); await page.waitForFunction(() => document.getElementById('h-today').textContent.length > 0);
    await page.click('#game-bayroq'); await ready();
    const ruOpts = await page.$$eval('#p-opts button', bs => bs.map(b => b.textContent));
    assert.ok(ruOpts.every(o => L.FLAGS[0].some(r => r.ru === o)), 'Russian country names: ' + ruOpts);
    await page.click('#btn-stop'); await page.click('#btn-home'); await page.click('#lang-uz');
  }

  assert.deepStrictEqual(errors, []);
  console.log('E2E OK');
  await browser.close();
  server.close();
})().catch(e => { console.error('E2E FAIL:', e.stack.split('\n').slice(0,6).join('\n'), '\npage errors:', global.__errors); process.exit(1); });
