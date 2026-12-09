// IQ KIDS ranking server. No dependencies: Node 18 or newer is enough.
//
//   BOT_TOKEN=...  ALLOWED_ORIGIN=https://fazadesignai2026-hash.github.io  PORT=8080  node server/server.js
//
// It stores only a Telegram user id and scores. Names shown in the ranking are generated from the id.
'use strict';
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const logic = require('../src/logic.js');

const TZ_OFFSET_MS = 5 * 3600 * 1000;          // Asia/Tashkent
const MAX_AUTH_AGE_S = 48 * 3600;              // how old a Telegram sign-in may be
const MIN_GAP_MS = 15 * 1000;                  // one result per player per 15 seconds
const MAX_ANSWERS = 100;                       // a person cannot answer more than this in 60 seconds
const KEEP_DAYS = 21;
const MAX_BODY = 8 * 1024;

function tashkentDay(now) { return new Date(now + TZ_OFFSET_MS).toISOString().slice(0, 10); }

// Telegram signs the Mini App's initData with the bot token; only Telegram and the bot owner can produce a valid hash.
function verifyInitData(initData, botToken, nowMs) {
  if (typeof initData !== 'string' || !initData || initData.length > 4096) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash || !/^[0-9a-f]{64}$/.test(hash)) return null;
  const pairs = [];
  for (const [k, v] of params) if (k !== 'hash') pairs.push(k + '=' + v);
  pairs.sort();
  const secret = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const expected = crypto.createHmac('sha256', secret).update(pairs.join('\n')).digest();
  if (!crypto.timingSafeEqual(expected, Buffer.from(hash, 'hex'))) return null;
  const authDate = Number(params.get('auth_date'));
  if (!Number.isFinite(authDate) || nowMs / 1000 - authDate > MAX_AUTH_AGE_S || authDate - nowMs / 1000 > 300) return null;
  let user;
  try { user = JSON.parse(params.get('user')); } catch (e) { return null; }
  if (!user || !Number.isSafeInteger(user.id) || user.id <= 0) return null;
  return { id: user.id };
}

// Reject results a person could not have produced. The score itself still comes from the page,
// so this stops crude cheating, not a determined one.
function checkResult(r) {
  if (!r || typeof r !== 'object') return 'bad result';
  if (logic.GAMES.indexOf(r.game) === -1) return 'unknown game';
  for (const k of ['correct', 'total', 'score', 'level']) if (!Number.isInteger(r[k])) return 'bad ' + k;
  if (r.total < 1 || r.total > MAX_ANSWERS) return 'bad total';
  if (r.correct < 0 || r.correct > r.total) return 'bad correct';
  if (r.level < 1 || r.level > 10) return 'bad level';
  if (r.score < 0 || r.score > r.correct * 100) return 'bad score';
  return null;
}

function createApp(opts) {
  const botToken = opts.botToken;
  const origin = opts.allowedOrigin || '';
  const dataFile = opts.dataFile || null;
  const now = opts.now || (() => Date.now());
  if (!botToken) throw new Error('BOT_TOKEN is required');

  // days[day][userId][game] = best score of that game on that day
  let state = { days: {} };
  const lastSubmit = new Map();
  if (dataFile && fs.existsSync(dataFile)) {
    try { const loaded = JSON.parse(fs.readFileSync(dataFile, 'utf8')); if (loaded && loaded.days) state = loaded; } catch (e) { console.error('could not read data file, starting empty:', e.message); }
  }
  let saveTimer = null;
  function saveSoon() {
    if (!dataFile || saveTimer) return;
    saveTimer = setTimeout(() => {
      saveTimer = null;
      const tmp = dataFile + '.tmp';
      fs.writeFile(tmp, JSON.stringify(state), err => { if (err) return console.error('save failed:', err.message); fs.rename(tmp, dataFile, e => { if (e) console.error('save failed:', e.message); }); });
    }, 1000);
    if (saveTimer.unref) saveTimer.unref();
  }
  function prune(today) {
    const oldest = logic.shiftDay(today, -KEEP_DAYS);
    for (const d of Object.keys(state.days)) if (d < oldest) delete state.days[d];
  }
  function dayTotal(day, uid) {
    const g = state.days[day] && state.days[day][uid];
    return g ? Object.values(g).reduce((a, b) => a + b, 0) : 0;
  }
  function board(uid) {
    const today = tashkentDay(now());
    const start = logic.weekStart(today);
    const totals = new Map();
    for (let d = start; d <= today; d = logic.shiftDay(d, 1)) {
      for (const id of Object.keys(state.days[d] || {})) totals.set(id, (totals.get(id) || 0) + dayTotal(d, id));
    }
    const rows = [...totals].filter(([, p]) => p > 0).map(([id, p]) => ({ id, nick: logic.nickFor(id), points: p }))
      .sort((a, b) => b.points - a.points || (a.nick < b.nick ? -1 : 1));
    const myIndex = rows.findIndex(r => r.id === String(uid));
    let champion = null;
    for (const id of Object.keys(state.days[today] || {})) {
      const p = dayTotal(today, id);
      if (p > 0 && (!champion || p > champion.points)) champion = { nick: logic.nickFor(id), points: p, me: id === String(uid) };
    }
    return {
      week: start,
      players: rows.length,
      top: rows.slice(0, 10).map((r, i) => ({ rank: i + 1, nick: r.nick, points: r.points, me: r.id === String(uid) })),
      me: { nick: logic.nickFor(uid), points: myIndex === -1 ? 0 : rows[myIndex].points, rank: myIndex === -1 ? null : myIndex + 1 },
      champion: champion
    };
  }

  function send(res, code, body) {
    const headers = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
    if (origin) { headers['access-control-allow-origin'] = origin; headers['vary'] = 'origin'; }
    res.writeHead(code, headers);
    res.end(JSON.stringify(body));
  }
  function readJson(req, cb) {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > MAX_BODY) { req.destroy(); return; } chunks.push(c); });
    req.on('end', () => { try { cb(null, JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch (e) { cb(e); } });
    req.on('error', cb);
  }

  return http.createServer((req, res) => {
    const url = (req.url || '').split('?')[0];
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { 'access-control-allow-origin': origin, 'access-control-allow-methods': 'POST, GET, OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400', 'vary': 'origin' });
      return res.end();
    }
    if (req.method === 'GET' && url === '/api/health') return send(res, 200, { ok: true });
    if (req.method !== 'POST' || (url !== '/api/score' && url !== '/api/board')) return send(res, 404, { error: 'not found' });
    readJson(req, (err, body) => {
      if (err || !body || typeof body !== 'object') return send(res, 400, { error: 'bad request' });
      const user = verifyInitData(body.initData, botToken, now());
      if (!user) return send(res, 401, { error: 'not signed in through Telegram' });
      if (url === '/api/score') {
        const problem = checkResult(body.result);
        if (problem) return send(res, 400, { error: problem });
        const last = lastSubmit.get(user.id) || 0;
        if (now() - last < MIN_GAP_MS) return send(res, 429, { error: 'too many results' });
        lastSubmit.set(user.id, now());
        const today = tashkentDay(now());
        prune(today);
        const day = state.days[today] || (state.days[today] = {});
        const mine = day[user.id] || (day[user.id] = {});
        if (!(mine[body.result.game] >= body.result.score)) mine[body.result.game] = body.result.score;
        saveSoon();
      }
      send(res, 200, board(user.id));
    });
  });
}

module.exports = { createApp, verifyInitData, checkResult, tashkentDay };

if (require.main === module) {
  const port = Number(process.env.PORT) || 8080;
  const app = createApp({
    botToken: process.env.BOT_TOKEN,
    allowedOrigin: process.env.ALLOWED_ORIGIN || 'https://fazadesignai2026-hash.github.io',
    dataFile: process.env.DATA_FILE || path.join(__dirname, 'data.json')
  });
  app.listen(port, () => console.log('IQ KIDS ranking server on port ' + port));
}
