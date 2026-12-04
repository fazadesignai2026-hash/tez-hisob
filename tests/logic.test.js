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
console.log('OK', n, 'questions checked');
