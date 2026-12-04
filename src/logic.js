// Pure game logic: question generation, adaptive level, streak, parent summary.
function rndInt(rng, a, b) { return a + Math.floor(rng() * (b - a + 1)); }

function makeProblem(level, rng) {
  var a, b, c, q;
  switch (level) {
    case 1: a = rndInt(rng, 2, 10); b = rndInt(rng, 2, 10); return { text: a + ' + ' + b, answer: a + b, steps: [1, 2, 10] };
    case 2:
      if (rng() < 0.5) { a = rndInt(rng, 10, 30); b = rndInt(rng, 5, 20); return { text: a + ' + ' + b, answer: a + b, steps: [1, 2, 10] }; }
      a = rndInt(rng, 15, 50); b = rndInt(rng, 3, a - 2); return { text: a + ' − ' + b, answer: a - b, steps: [1, 2, 10] };
    case 3:
      if (rng() < 0.5) { a = rndInt(rng, 25, 80); b = rndInt(rng, 15, 70); return { text: a + ' + ' + b, answer: a + b, steps: [1, 10, 20] }; }
      a = rndInt(rng, 40, 99); b = rndInt(rng, 11, a - 5); return { text: a + ' − ' + b, answer: a - b, steps: [1, 10, 20] };
    case 4: a = rndInt(rng, 2, 9); b = rndInt(rng, 2, 9); return { text: a + ' × ' + b, answer: a * b, steps: [a, b, 1] };
    case 5:
      if (rng() < 0.5) { b = rndInt(rng, 2, 9); q = rndInt(rng, 2, 9); return { text: (b * q) + ' ÷ ' + b, answer: q, steps: [1, 2, 3] }; }
      a = rndInt(rng, 6, 12); b = rndInt(rng, 6, 12); return { text: a + ' × ' + b, answer: a * b, steps: [a, b, 2] };
    case 6: a = rndInt(rng, 12, 29); b = rndInt(rng, 3, 9); return { text: a + ' × ' + b, answer: a * b, steps: [b, 10, a] };
    case 7:
      if (rng() < 0.5) { a = rndInt(rng, 120, 600); b = rndInt(rng, 101, 380); return { text: a + ' + ' + b, answer: a + b, steps: [10, 100, 20] }; }
      a = rndInt(rng, 300, 900); b = rndInt(rng, 101, a - 50); return { text: a + ' − ' + b, answer: a - b, steps: [10, 100, 20] };
    case 8:
      if (rng() < 0.5) { b = rndInt(rng, 3, 9); q = rndInt(rng, 12, 40); return { text: (b * q) + ' ÷ ' + b, answer: q, steps: [1, 2, 10] }; }
      a = rndInt(rng, 30, 99); b = rndInt(rng, 4, 9); return { text: a + ' × ' + b, answer: a * b, steps: [b, 10, a] };
    case 9: a = rndInt(rng, 11, 19); b = rndInt(rng, 11, 19); return { text: a + ' × ' + b, answer: a * b, steps: [a, b, 10] };
    default:
      if (rng() < 0.5) { a = rndInt(rng, 13, 25); return { text: a + '²', answer: a * a, steps: [a, 10, 2 * a + 1] }; }
      a = rndInt(rng, 12, 19); b = rndInt(rng, 6, 9); c = rndInt(rng, 10, 50);
      return { text: a + ' × ' + b + ' + ' + c, answer: a * b + c, steps: [b, 10, a] };
  }
}

function genQuestion(level, rng) {
  rng = rng || Math.random;
  var lv = Math.max(1, Math.min(10, level));
  var p = makeProblem(lv, rng);
  var set = [p.answer];
  var guard = 0;
  while (set.length < 4 && guard < 200) {
    guard++;
    var step = p.steps[rndInt(rng, 0, p.steps.length - 1)];
    var cand = p.answer + (rng() < 0.5 ? -1 : 1) * step * rndInt(rng, 1, 2);
    if (cand >= 0 && set.indexOf(cand) === -1) set.push(cand);
  }
  var n = 1;
  while (set.length < 4) { if (set.indexOf(p.answer + n) === -1) set.push(p.answer + n); n++; }
  for (var i = set.length - 1; i > 0; i--) { var j = rndInt(rng, 0, i); var t = set[i]; set[i] = set[j]; set[j] = t; }
  return { text: p.text, answer: p.answer, options: set, level: lv };
}

// 3 correct in a row: one level up. 2 wrong in a row: one level down.
function nextLevel(level, correctRun, wrongRun) {
  if (correctRun >= 3) return { level: Math.min(10, level + 1), correctRun: 0, wrongRun: 0 };
  if (wrongRun >= 2) return { level: Math.max(1, level - 1), correctRun: 0, wrongRun: 0 };
  return { level: level, correctRun: correctRun, wrongRun: wrongRun };
}

function dayKey(d) {
  var m = d.getMonth() + 1, day = d.getDate();
  return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
}
function shiftDay(key, delta) {
  var p = key.split('-');
  var d = new Date(+p[0], +p[1] - 1, +p[2] + delta);
  return dayKey(d);
}

// Consecutive days played, counting back from today (or from yesterday if today not played yet).
function streakDays(history, today) {
  var played = {};
  history.forEach(function (s) { played[s.date] = true; });
  var cur = played[today] ? today : shiftDay(today, -1);
  var n = 0;
  while (played[cur]) { n++; cur = shiftDay(cur, -1); }
  return n;
}

function summarize(history, today) {
  var days = [];
  for (var i = 6; i >= 0; i--) {
    var key = shiftDay(today, -i);
    days.push({ date: key, sessions: 0, correct: 0, total: 0 });
  }
  var byKey = {};
  days.forEach(function (d) { byKey[d.date] = d; });
  var correct = 0, total = 0, daysPlayed = 0, bestLevel = 0;
  history.forEach(function (s) {
    if (s.level > bestLevel) bestLevel = s.level;
    var d = byKey[s.date];
    if (!d) return;
    d.sessions++; d.correct += s.correct; d.total += s.total;
    correct += s.correct; total += s.total;
  });
  days.forEach(function (d) { if (d.sessions) daysPlayed++; });
  var timed = history.filter(function (s) { return s.correct > 0 && s.avgMs > 0; });
  return {
    days: days,
    daysPlayed: daysPlayed,
    correct: correct,
    total: total,
    accuracy: total ? Math.round(100 * correct / total) : null,
    firstAvgMs: timed.length ? timed[0].avgMs : null,
    lastAvgMs: timed.length ? timed[timed.length - 1].avgMs : null,
    sessionsAll: history.length,
    bestLevel: bestLevel,
    streak: streakDays(history, today)
  };
}

if (typeof module !== 'undefined') module.exports = { genQuestion: genQuestion, nextLevel: nextLevel, streakDays: streakDays, summarize: summarize, dayKey: dayKey, shiftDay: shiftDay };
