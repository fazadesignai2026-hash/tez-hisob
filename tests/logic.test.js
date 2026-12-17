const L = require('../src/logic.js');
const assert = require('assert');

// Evaluate the question text independently and compare with the stored answer.
function evalText(t) {
  if (t.endsWith('²')) { const a = +t.slice(0, -1); return a * a; }
  const js = t.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
  return Function('return ' + js)();
}
let n = 0;
for (let lv = 1; lv <= 10; lv++) {
  for (let i = 0; i < 3000; i++) {
    const q = L.genQuestion(lv);
    assert.strictEqual(evalText(q.text), q.answer, 'answer mismatch ' + q.text);
    assert.strictEqual(q.options.length, 4);
    assert.strictEqual(new Set(q.options).size, 4, 'duplicate options ' + q.text);
    assert.ok(q.options.includes(q.answer), 'answer missing');
    assert.ok(q.options.every(o => Number.isInteger(o) && o >= 0), 'bad option ' + q.options);
    n++;
  }
}
assert.deepStrictEqual(L.nextLevel(3, 3, 0), { level: 4, correctRun: 0, wrongRun: 0 });
assert.deepStrictEqual(L.nextLevel(3, 0, 2), { level: 2, correctRun: 0, wrongRun: 0 });
assert.strictEqual(L.nextLevel(1, 0, 2).level, 1);
assert.strictEqual(L.nextLevel(10, 3, 0).level, 10);
assert.strictEqual(L.shiftDay('2026-03-01', -1), '2026-02-28');
const h = [
  { date: '2026-11-29', correct: 8, total: 10, avgMs: 4200, level: 3, score: 100 },
  { date: '2026-12-01', correct: 9, total: 10, avgMs: 3600, level: 4, score: 150 },
  { date: '2026-12-02', correct: 12, total: 14, avgMs: 3100, level: 5, score: 300 }
];
assert.strictEqual(L.streakDays(h, '2026-12-02'), 2);
assert.strictEqual(L.streakDays(h, '2026-12-03'), 2);
assert.strictEqual(L.streakDays(h, '2026-12-04'), 0);
const s = L.summarize(h, '2026-12-03');
assert.strictEqual(s.daysPlayed, 3);
assert.strictEqual(s.total, 34);
assert.strictEqual(s.accuracy, 85);
assert.strictEqual(s.firstAvgMs, 4200);
assert.strictEqual(s.lastAvgMs, 3100);
assert.strictEqual(s.bestLevel, 5);
assert.strictEqual(L.summarize([], '2026-12-03').accuracy, null);

// ---- new games ----
function nextOfSeq(terms) { return null; }
for (const game of L.GAMES) {
  for (let lv = 1; lv <= 10; lv++) {
    for (let i = 0; i < 2000; i++) {
      const q = L.genFor(game, lv, undefined, game === 'til_uz' ? 'ru' : 'uz');
      assert.strictEqual(q.options.length, 4, game + ' options');
      assert.strictEqual(new Set(q.options).size, 4, game + ' duplicate options ' + q.options);
      assert.ok(q.options.includes(q.answer), game + ' answer missing');
      assert.ok(q.options.every(o => typeof o === 'string'), game + ' option type');
      if (game === 'xotira') {
        assert.strictEqual(q.text.replace(/ /g, ''), q.answer);
        assert.strictEqual(q.answer.length, L.memoryLength(lv));
        assert.ok(q.options.every(o => o.length === q.answer.length && o[0] !== '0'), 'memory option shape ' + q.options);
        assert.ok(q.memorize && q.showMs > 0);
      }
      if (game === 'soz') {
        const key = q.text.split(' ').slice().sort().join('|');
        assert.strictEqual(key, L.wordKey(q.answer), 'letters do not match the answer');
        assert.notStrictEqual(q.text.replace(/ /g, ''), q.answer, 'not scrambled: ' + q.answer);
        const matching = q.options.filter(o => L.wordKey(o) === key);
        assert.strictEqual(matching.length, 1, 'more than one word fits: ' + q.options);
      }
      if (game === 'bayroq') {
        const tier = L.FLAGS[(lv - 1) % 5];
        if (lv <= 5) {
          const row = tier.find(r => r.code === q.flag);
          assert.ok(row && row.uz === q.answer && q.text === '', 'flag question ' + q.flag + ' ' + q.answer);
          assert.ok(q.options.every(o => tier.some(r => r.uz === o)), 'flag options come from the same tier');
        } else {
          const row = tier.find(r => r.code === q.answer);
          assert.ok(row && row.uz === q.text && q.answerText === q.text && q.flagOptions, 'reverse flag question ' + q.text);
          assert.ok(q.options.every(o => tier.some(r => r.code === o)), 'flag options come from the same tier');
        }
      }
      if (game === 'mantiq') {
        assert.ok(/^(\d+, )+\?$/.test(q.text), 'sequence text ' + q.text);
        assert.ok(q.options.every(o => /^\d+$/.test(o)), 'sequence options ' + q.options);
      }
    }
  }
}
// flags: 195 countries, each once, named in all three languages, with a picture file for each
{
  const fs = require('fs'), path = require('path');
  const all = L.FLAGS.flat();
  assert.strictEqual(L.FLAGS.length, 5);
  assert.strictEqual(all.length, 195);
  assert.ok(L.FLAGS.every(t => t.length >= 30), 'every tier is big enough to vary');
  assert.strictEqual(new Set(all.map(r => r.code)).size, 195, 'a country is listed twice');
  for (const l of ['uz', 'ru', 'en']) {
    assert.ok(all.every(r => r[l] && r[l].trim() === r[l]), 'missing ' + l + ' name');
    for (const t of L.FLAGS) assert.strictEqual(new Set(t.map(r => r[l])).size, t.length, 'two countries share a ' + l + ' name');
  }
  assert.ok(all.every(r => /^[a-z]{2}$/.test(r.code)));
  const dir = path.join(__dirname, '../flags');
  for (const r of all) assert.ok(fs.statSync(path.join(dir, r.code + '.svg')).size > 100, 'no picture for ' + r.code);
  assert.deepStrictEqual(fs.readdirSync(dir).sort(), all.map(r => r.code + '.svg').sort(), 'stray files in flags/');
  // look-alike flags are never offered together, whatever tier they are moved to
  const tierOf = c => L.FLAGS.findIndex(t => t.some(r => r.code === c));
  for (const [a, b] of L.FLAG_TWINS) assert.ok(tierOf(a) >= 0 && tierOf(b) >= 0 && tierOf(a) !== tierOf(b), 'twins share a tier: ' + a + ' ' + b);
  assert.strictEqual(L.FLAGS[0][0].code, 'uz');
  for (const l of ['uz', 'ru', 'en']) { const q = L.genFor('bayroq', 1, undefined, l); assert.ok(L.FLAGS[0].some(r => r[l] === q.answer), 'names follow the interface language'); }
}
// sequence rules: spot checks with a fixed generator are in the rules themselves; check a few by hand
{
  const seq = (lv) => { const q = L.genFor('mantiq', lv); return { t: q.text.replace(', ?', '').split(', ').map(Number), a: +q.answer }; };
  for (let i = 0; i < 500; i++) {
    let s = seq(1); assert.strictEqual(s.a - s.t[3], s.t[1] - s.t[0]);
    s = seq(3); assert.strictEqual(s.a / s.t[3], s.t[1] / s.t[0]);
    s = seq(6); assert.strictEqual(Math.sqrt(s.a), Math.sqrt(s.t[3]) + 1);
    s = seq(8); assert.strictEqual(s.a, s.t[3] + s.t[4]);
    s = seq(9); assert.strictEqual(s.a - s.t[4], s.t[2] - s.t[0]);
  }
}
for (const n of [4, 5, 6, 7, 8]) assert.ok(L.WORD_BUCKETS[n].length >= 6, 'too few words of length ' + n);
assert.strictEqual(new Set(L.WORDS).size, L.WORDS.length, 'duplicate word');
assert.deepStrictEqual(L.wordTokens('QO’SHIQ'), ['Q', 'O’', 'SH', 'I', 'Q']);
assert.strictEqual(L.forGame([{ date: 'x' }, { date: 'y', game: 'soz' }], 'hisob').length, 1);

// ---- word game in every language ----
for (const lang of ['uz', 'ru', 'en']) {
  assert.strictEqual(new Set(L.WORDLISTS[lang]).size, L.WORDLISTS[lang].length, 'duplicate word in ' + lang);
  for (const n of [4, 5, 6, 7, 8]) assert.ok(L.BUCKETS_BY_LANG[lang][n].length >= 6, lang + ': too few words of length ' + n);
  for (let lv = 1; lv <= 10; lv++) for (let i = 0; i < 1500; i++) {
    const q = L.genFor('soz', lv, undefined, lang);
    const key = q.text.split(' ').slice().sort().join('|');
    assert.ok(L.WORDLISTS[lang].includes(q.answer), lang + ' answer not from its list');
    assert.strictEqual(key, L.wordKey(q.answer, lang));
    assert.strictEqual(q.options.filter(o => L.wordKey(o, lang) === key).length, 1, lang + ' ambiguous: ' + q.options);
    assert.strictEqual(new Set(q.options).size, 4);
    assert.notStrictEqual(q.text.replace(/ /g, ''), q.answer);
  }
}
assert.ok(L.WORDLISTS.ru.every(w => /^[А-Я]+$/.test(w)), 'ru letters');
assert.ok(L.WORDLISTS.en.every(w => /^[A-Z]+$/.test(w)), 'en letters');
assert.ok(L.WORDLISTS.uz.every(w => /^[A-Z’]+$/.test(w)), 'uz letters');
assert.deepStrictEqual(L.wordTokens('SCHOOL', 'en'), ['S', 'C', 'H', 'O', 'O', 'L']);

// ---- vocabulary game ----
const rows = L.VOCAB.flat();
assert.strictEqual(L.VOCAB.length, 5);
for (const lg of ['uz', 'ru', 'en']) {
  assert.strictEqual(new Set(rows.map(r => r[lg])).size, rows.length, 'a word appears twice in ' + lg);
  assert.ok(rows.every(r => r[lg] && r[lg].trim() === r[lg]), 'empty or padded word in ' + lg);
}
assert.ok(L.VOCAB.every(tier => tier.length >= 20), 'tier too small');
assert.ok(rows.every(r => /^[а-яё ]+$/.test(r.ru)), 'ru letters');
assert.ok(rows.every(r => /^[a-z ]+$/.test(r.en)), 'en letters');
assert.ok(rows.every(r => /^[a-z’ ]+$/.test(r.uz)), 'uz letters');
for (const target of ['uz', 'ru', 'en']) for (const native of ['uz', 'ru', 'en']) {
  if (target === native) continue;
  for (let lv = 1; lv <= 10; lv++) for (let i = 0; i < 400; i++) {
    const q = L.genFor('til_' + target, lv, undefined, native);
    const from = lv > 5 ? native : target, to = lv > 5 ? target : native;
    const row = rows.find(r => r[from] === q.text);
    assert.ok(row, 'prompt is not a ' + from + ' word: ' + q.text);
    assert.strictEqual(q.answer, row[to], 'wrong translation for ' + q.text);
    assert.strictEqual(new Set(q.options).size, 4);
    assert.ok(q.options.includes(q.answer));
    assert.ok(q.options.every(o => rows.some(r => r[to] === o)), 'option in the wrong language: ' + q.options);
    assert.ok(L.VOCAB[(lv - 1) % 5].includes(row), 'word from the wrong tier');
  }
}
// same language as the interface falls back to another native language instead of asking word = word
{ const q = L.genFor('til_uz', 1, undefined, 'uz'); assert.notStrictEqual(q.text, q.answer); }

// ---- ranking helpers ----
assert.strictEqual(L.nickFor(0), 'Tez Burgut 10');
assert.strictEqual(L.nickFor(123456789), L.nickFor(123456789));
assert.ok(/^[A-Z][a-z’]+ [A-Z][a-z’]+ \d\d$/.test(L.nickFor(7861942113)), L.nickFor(7861942113));
assert.ok(new Set(Array.from({ length: 15120 }, (_, i) => L.nickFor(i))).size === 15120, 'nicknames repeat too early');
assert.strictEqual(L.weekStart('2026-12-09'), '2026-12-07'); // Wednesday -> Monday
assert.strictEqual(L.weekStart('2026-12-07'), '2026-12-07');
assert.strictEqual(L.weekStart('2026-12-13'), '2026-12-07'); // Sunday belongs to the same week
assert.strictEqual(L.weekStart('2027-01-01'), '2026-12-28');
{
  const hh = [
    { date: '2026-12-06', game: 'hisob', score: 999 },               // last week
    { date: '2026-12-07', game: 'hisob', score: 100 }, { date: '2026-12-07', game: 'hisob', score: 300 }, { date: '2026-12-07', game: 'soz', score: 50 },
    { date: '2026-12-09', score: 200 }, { date: '2026-12-09', game: 'hisob', score: 150 }, { date: '2026-12-09', game: 'til_en', score: 0 }
  ];
  assert.strictEqual(L.dayPoints(hh, '2026-12-07'), 350);
  assert.strictEqual(L.dayPoints(hh, '2026-12-09'), 200);
  assert.strictEqual(L.weekPoints(hh, '2026-12-09'), 550);
  assert.strictEqual(L.weekPoints(hh, '2026-12-06'), 999);
  assert.strictEqual(L.weekPoints([], '2026-12-09'), 0);
}
console.log('OK', n, 'math questions and', (L.GAMES.length - 1) * 20000, 'new-game questions checked');
