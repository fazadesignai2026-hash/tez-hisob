// Plays in a phone-size browser against a real local ranking server, as several Telegram users.
const { chromium } = require('playwright');
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { createApp } = require('../server/server.js');
const L = require('../src/logic.js');

const TOKEN = '1234567:TEST_TOKEN_not_a_real_one';
function sign(userId) {
  const p = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify({ id: userId }) });
  const check = [...p].map(([k, v]) => k + '=' + v).sort().join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(TOKEN).digest();
  p.set('hash', crypto.createHmac('sha256', secret).update(check).digest('hex'));
  return p.toString();
}
function solve(t) {
  if (t.endsWith('²')) { const a = +t.slice(0, -1); return a * a; }
  return Function('return ' + t.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-'))();
}

(async () => {
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  let apiUrl = '';
  const pages = http.createServer((req, res) => {
    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.end(html.replace('<meta name="iqkids-api" content="">', '<meta name="iqkids-api" content="' + (req.url.includes('dead') ? 'http://127.0.0.1:9' : apiUrl) + '/">'));
  });
  await new Promise(r => pages.listen(0, '127.0.0.1', r));
  const origin = 'http://127.0.0.1:' + pages.address().port;
  const api = createApp({ botToken: TOKEN, allowedOrigin: origin });
  await new Promise(r => api.listen(0, '127.0.0.1', r));
  apiUrl = 'http://127.0.0.1:' + api.address().port;

  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const errors = [];
  async function open(userId, pathName = '/') {
    const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push('pageerror: ' + e.message));
    await page.route(u => !u.href.startsWith('http://127.0.0.1'), route => route.abort());
    await page.addInitScript(([init, id]) => {
      try { localStorage.setItem('tezhisob.lang', 'uz'); } catch (e) {}
      if (init) window.Telegram = { WebApp: { initData: init, initDataUnsafe: { user: { id } }, ready() {}, expand() {} } };
    }, [userId ? sign(userId) : '', userId]);
    await page.goto(origin + pathName);
    await page.waitForFunction(() => document.getElementById('h-today').textContent.length > 0);
    return page;
  }
  async function play(page, rightAnswers) {
    await page.click('#game-hisob');
    for (let i = 0; i < rightAnswers; i++) {
      const t = await page.textContent('#p-problem');
      const opts = await page.$$eval('#p-opts button', bs => bs.map(b => b.textContent));
      await page.click('#opt-' + opts.indexOf(String(solve(t))));
      await page.waitForTimeout(380);
    }
    await page.click('#btn-stop');
    const pts = +(await page.textContent('#r-points'));
    await page.click('#btn-home');
    return pts;
  }
  const rows = page => page.$$eval('#b-list li', ls => ls.map(l => ({ rank: l.querySelector('.rk').textContent, nick: l.querySelector('.nk').firstChild.textContent, pts: +l.querySelector('.pt').textContent, me: l.classList.contains('me') })));
  const online = page => page.waitForFunction(() => /o’yinchi qatnashmoqda|hech kim o’ynamadi/.test(document.getElementById('b-note').textContent));

  // First player: empty board, then first place
  const a = await open(501);
  await online(a);
  assert.ok((await a.textContent('#b-note')).includes('hali hech kim o’ynamadi'));
  assert.strictEqual(await a.textContent('#b-me'), L.nickFor(501) + ' · 0 ball');
  assert.ok(!(await a.isVisible('#b-list')));
  assert.ok((await a.textContent('#privacy')).includes('serverda saqlanadi'), 'privacy text says what the server keeps');
  const ptsA = await play(a, 3);
  assert.ok(ptsA > 0);
  await a.waitForFunction(() => document.querySelectorAll('#b-list li').length === 1);
  assert.deepStrictEqual(await rows(a), [{ rank: '1', nick: L.nickFor(501), pts: ptsA, me: true }]);
  assert.strictEqual(await a.textContent('#b-me'), L.nickFor(501) + ' · ' + ptsA + ' ball · 1-o’rin');
  assert.strictEqual(await a.textContent('#b-champ'), 'Kun chempioni: ' + L.nickFor(501) + ', ' + ptsA + ' ball');
  assert.ok((await a.textContent('#b-list .you')) === 'siz');

  // Second player scores more and takes first place
  const b = await open(502);
  await online(b);
  assert.deepStrictEqual((await rows(b)).map(r => [r.nick, r.me]), [[L.nickFor(501), false]], 'the second player sees the first');
  const ptsB = await play(b, 6);
  assert.ok(ptsB > ptsA);
  await b.waitForFunction(() => document.querySelectorAll('#b-list li').length === 2);
  assert.deepStrictEqual(await rows(b), [{ rank: '1', nick: L.nickFor(502), pts: ptsB, me: true }, { rank: '2', nick: L.nickFor(501), pts: ptsA, me: false }]);
  assert.ok((await b.textContent('#b-note')).includes('Bu hafta 2 o’yinchi qatnashmoqda'));
  await b.screenshot({ path: '/tmp/shot-board.png', fullPage: true });

  // The first player comes back to the home screen and is now second
  await a.click('#btn-report'); await a.click('#btn-home2');
  await a.waitForFunction(() => document.querySelectorAll('#b-list li').length === 2);
  assert.strictEqual(await a.textContent('#b-me'), L.nickFor(501) + ' · ' + ptsA + ' ball · 2-o’rin');
  assert.strictEqual(await a.textContent('#b-champ'), 'Kun chempioni: ' + L.nickFor(502) + ', ' + ptsB + ' ball');
  assert.ok((await a.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0);

  // Outside Telegram: own points only, and nothing is sent
  const c = await open(0);
  assert.ok((await c.textContent('#b-note')).includes('Telegram ichida ko’rinadi'));
  assert.ok((await c.textContent('#privacy')).includes('faqat shu qurilmada'));
  assert.ok(/ · 0 ball$/.test(await c.textContent('#b-me')));
  const ptsC = await play(c, 2);
  assert.ok((await c.textContent('#b-me')).endsWith(' · ' + ptsC + ' ball'));
  assert.ok(!(await c.isVisible('#b-list')));

  // Server unreachable: the game keeps working and says so
  const d = await open(503, '/dead');
  await d.waitForFunction(() => document.getElementById('b-note').textContent.includes('yuklab bo’lmadi'));
  const ptsD = await play(d, 2);
  assert.ok((await d.textContent('#b-me')).endsWith(' · ' + ptsD + ' ball'));

  // Only two players reached the server
  const check = await (await fetch(apiUrl + '/api/board', { method: 'POST', body: JSON.stringify({ initData: sign(501) }) })).json();
  assert.strictEqual(check.players, 2);

  assert.deepStrictEqual(errors, []);
  console.log('BOARD E2E OK');
  await browser.close(); pages.close(); api.close();
})().catch(e => { console.error('BOARD E2E FAIL:', e.stack.split('\n').slice(0, 6).join('\n')); process.exit(1); });
