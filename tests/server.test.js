const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createApp, verifyInitData, checkResult, tashkentDay } = require('../server/server.js');
const L = require('../src/logic.js');

const TOKEN = '1234567:TEST_TOKEN_not_a_real_one';
function sign(userId, authDateS, token = TOKEN) {
  const p = new URLSearchParams({ auth_date: String(authDateS), query_id: 'AAE', user: JSON.stringify({ id: userId, first_name: 'x' }) });
  const check = [...p].map(([k, v]) => k + '=' + v).sort().join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(token).digest();
  p.set('hash', crypto.createHmac('sha256', secret).update(check).digest('hex'));
  return p.toString();
}

(async () => {
  // Wednesday 2026-12-09 12:00 in Tashkent
  let clock = Date.UTC(2026, 11, 9, 7, 0, 0);
  const nowS = () => Math.floor(clock / 1000);
  const dataFile = path.join(os.tmpdir(), 'iqkids-test-' + process.pid + '.json');
  try { fs.unlinkSync(dataFile); } catch (e) {}
  const app = createApp({ botToken: TOKEN, allowedOrigin: 'https://example.test', dataFile, now: () => clock });
  await new Promise(r => app.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + app.address().port;
  const post = async (p, body) => { const r = await fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json(), headers: r.headers }; };
  const score = (uid, game, pts, extra = {}) => post('/api/score', { initData: sign(uid, nowS()), result: { game, correct: 10, total: 12, score: pts, level: 3, ...extra } });

  // --- signature checks ---
  assert.deepStrictEqual(verifyInitData(sign(42, nowS()), TOKEN, clock), { id: 42 });
  assert.strictEqual(verifyInitData(sign(42, nowS(), 'other:token'), TOKEN, clock), null, 'signed with another token');
  assert.strictEqual(verifyInitData(sign(42, nowS()).replace('%22id%22%3A42', '%22id%22%3A43'), TOKEN, clock), null, 'tampered user');
  assert.strictEqual(verifyInitData(sign(42, nowS() - 49 * 3600), TOKEN, clock), null, 'too old');
  assert.strictEqual(verifyInitData('', TOKEN, clock), null);
  assert.strictEqual(verifyInitData('user=%7B%22id%22%3A1%7D&auth_date=1', TOKEN, clock), null, 'no hash');
  assert.strictEqual((await post('/api/board', { initData: 'hash=' + 'a'.repeat(64) })).status, 401);
  assert.strictEqual((await post('/api/score', { result: {} })).status, 401);

  // --- result checks ---
  assert.strictEqual(checkResult({ game: 'hisob', correct: 10, total: 12, score: 300, level: 3 }), null);
  for (const bad of [{ game: 'nope' }, { total: 0 }, { total: 101 }, { correct: 13 }, { score: 1001 }, { score: -1 }, { level: 11 }, { score: 1.5 }]) {
    assert.ok(checkResult({ game: 'hisob', correct: 10, total: 12, score: 300, level: 3, ...bad }), 'should reject ' + JSON.stringify(bad));
  }
  assert.strictEqual((await score(1, 'hisob', 99999)).status, 400);

  // --- empty board ---
  let b = (await post('/api/board', { initData: sign(1, nowS()) })).body;
  assert.deepStrictEqual(b.top, []);
  assert.strictEqual(b.week, '2026-12-07');
  assert.deepStrictEqual(b.me, { nick: L.nickFor(1), points: 0, rank: null });
  assert.strictEqual(b.champion, null);

  // --- scoring: best per game per day, summed over the week ---
  let r = await score(1, 'hisob', 300);
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.headers.get('access-control-allow-origin'), 'https://example.test');
  assert.strictEqual((await score(1, 'hisob', 500)).status, 429, 'second result too soon');
  clock += 20000;
  await score(1, 'hisob', 200);                 // lower than the best: ignored
  clock += 20000;
  await score(1, 'soz', 100);                   // another game adds up
  await score(2, 'hisob', 350);
  await score(3, 'mantiq', 900);
  clock += 24 * 3600 * 1000;                    // Thursday
  await score(1, 'hisob', 250);                 // a new day counts again
  b = (await score(2, 'til_en', 400)).body;
  assert.deepStrictEqual(b.top.map(x => [x.rank, x.nick, x.points, x.me]), [
    [1, L.nickFor(3), 900, false], [2, L.nickFor(2), 750, true], [3, L.nickFor(1), 650, false]]);
  assert.deepStrictEqual(b.me, { nick: L.nickFor(2), points: 750, rank: 2 });
  assert.deepStrictEqual(b.champion, { nick: L.nickFor(2), points: 400, me: true }, 'champion is today only');
  assert.strictEqual(b.players, 3);

  // --- more than ten players: top 10 plus own rank ---
  for (let u = 100; u < 112; u++) await score(u, 'hisob', 10 + u - 100);
  b = (await post('/api/board', { initData: sign(100, nowS()) })).body;
  assert.strictEqual(b.top.length, 10);
  assert.strictEqual(b.players, 15);
  assert.strictEqual(b.me.rank, 15);
  assert.ok(!b.top.some(x => x.me));
  assert.ok(!JSON.stringify(b).includes('"id"'), 'user ids are never sent to the page');

  // --- a new week starts empty; old days are kept on disk only for a while ---
  clock = Date.UTC(2026, 11, 14, 7, 0, 0);      // next Monday
  b = (await post('/api/board', { initData: sign(1, nowS()) })).body;
  assert.strictEqual(b.week, '2026-12-14');
  assert.deepStrictEqual(b.top, []);
  assert.strictEqual(tashkentDay(Date.UTC(2026, 11, 13, 19, 30, 0)), '2026-12-14', 'Tashkent midnight, not UTC');

  // --- other routes ---
  assert.strictEqual((await fetch(base + '/api/health')).status, 200);
  assert.strictEqual((await fetch(base + '/anything')).status, 404);
  const pre = await fetch(base + '/api/score', { method: 'OPTIONS' });
  assert.strictEqual(pre.status, 204);
  assert.strictEqual((await fetch(base + '/api/score', { method: 'POST', body: 'not json' })).status, 400);
  assert.strictEqual((await fetch(base + '/api/score', { method: 'POST', body: 'x'.repeat(20000) }).then(r => r.status, () => 'closed')) !== 200, true);

  // --- data survives a restart ---
  clock = Date.UTC(2026, 11, 10, 9, 0, 0);
  await new Promise(r => setTimeout(r, 1300));
  const saved = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
  assert.ok(saved.days['2026-12-10'], 'saved to disk');
  assert.ok(!fs.readFileSync(dataFile, 'utf8').includes(TOKEN), 'the token is never written to disk');
  const app2 = createApp({ botToken: TOKEN, dataFile, now: () => clock });
  await new Promise(r => app2.listen(0, '127.0.0.1', r));
  const b2 = await (await fetch('http://127.0.0.1:' + app2.address().port + '/api/board', { method: 'POST', body: JSON.stringify({ initData: sign(3, nowS()) }) })).json();
  assert.strictEqual(b2.me.points, 900);
  assert.throws(() => createApp({}), /BOT_TOKEN/);

  app.close(); app2.close();
  try { fs.unlinkSync(dataFile); } catch (e) {}
  console.log('SERVER OK');
})().catch(e => { console.error('SERVER FAIL:', e.stack.split('\n').slice(0, 5).join('\n')); process.exit(1); });
