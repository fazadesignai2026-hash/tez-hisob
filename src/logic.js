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


// ---------- Mantiq zanjiri: number sequences ----------
function makeSeq(level, rng) {
  var a, b, d, e, r, k, n, i, t = [];
  switch (level) {
    case 1: a = rndInt(rng, 1, 9); d = rndInt(rng, 1, 5); for (i = 0; i < 5; i++) t.push(a + i * d); break;
    case 2:
      if (rng() < 0.5) { a = rndInt(rng, 1, 20); d = rndInt(rng, 6, 12); for (i = 0; i < 5; i++) t.push(a + i * d); }
      else { d = rndInt(rng, 2, 6); a = rndInt(rng, 40, 60); for (i = 0; i < 5; i++) t.push(a - i * d); }
      break;
    case 3: a = rndInt(rng, 1, 4); r = rndInt(rng, 2, 3); for (i = 0; i < 5; i++) t.push(a * Math.pow(r, i)); break;
    case 4:
      a = rndInt(rng, 1, 9); d = rndInt(rng, 1, 6); e = rndInt(rng, 1, 6); if (e === d) e = d + 1;
      t.push(a); for (i = 0; i < 5; i++) t.push(t[i] + (i % 2 === 0 ? d : e)); break;
    case 5: a = rndInt(rng, 1, 6); k = rndInt(rng, 1, 3); t.push(a); for (i = 0; i < 5; i++) t.push(t[i] + k + i); break;
    case 6: n = rndInt(rng, 1, 5); for (i = 0; i < 5; i++) t.push((n + i) * (n + i)); break;
    case 7: a = rndInt(rng, 1, 4); t.push(a); for (i = 0; i < 5; i++) t.push(i % 2 === 0 ? t[i] * 2 : t[i] + 1); break;
    case 8: a = rndInt(rng, 1, 5); b = rndInt(rng, 1, 5); t.push(a, b); for (i = 2; i < 6; i++) t.push(t[i - 1] + t[i - 2]); break;
    case 9:
      a = rndInt(rng, 1, 9); d = rndInt(rng, 2, 5); b = rndInt(rng, 20, 40); e = rndInt(rng, 5, 10);
      for (i = 0; i < 4; i++) { t.push(a + i * d); if (i < 3) t.push(b + i * e); }
      break;
    default:
      if (rng() < 0.5) { n = rndInt(rng, 1, 3); for (i = 0; i < 5; i++) t.push(Math.pow(n + i, 3)); }
      else { a = rndInt(rng, 1, 9); t.push(a); for (i = 0; i < 5; i++) t.push(t[i] + Math.pow(2, i)); }
  }
  var answer = t.pop();
  return { text: t.join(', ') + ', ?', answer: answer, steps: [1, 2, 3, Math.max(1, Math.round(Math.abs(answer) * 0.1))] };
}

// ---------- Xotira: remember a row of digits ----------
function memoryLength(level) { return 3 + Math.floor(level / 2); }
function makeMemory(level, rng) {
  var len = memoryLength(level), d = [], i;
  d.push(rndInt(rng, 1, 9));
  for (i = 1; i < len; i++) { var x = rndInt(rng, 0, 9); if (x === d[i - 1]) x = (x + 1 + rndInt(rng, 0, 7)) % 10; d.push(x); }
  var answer = d.join('');
  var opts = [answer], guard = 0;
  while (opts.length < 4 && guard < 300) {
    guard++;
    var c = d.slice(), pos = rndInt(rng, 0, len - 1);
    if (rng() < 0.5 && len > 1) {
      var q = pos === len - 1 ? pos - 1 : pos; var tmp = c[q]; c[q] = c[q + 1]; c[q + 1] = tmp;
    } else {
      var nv = (c[pos] + rndInt(rng, 1, 9)) % 10; if (pos === 0 && nv === 0) nv = 5; c[pos] = nv;
    }
    var sVal = c.join('');
    if (c[0] !== 0 && opts.indexOf(sVal) === -1) opts.push(sVal);
  }
  return { text: d.join(' '), answer: answer, options: opts, memorize: true, showMs: 700 + 320 * len };
}

// ---------- So'z o'yini: which word is made of these letters ----------
var WORDLISTS = {
  uz: ('bola olma anor uzum behi guruch tuxum asal osmon quyosh yulduz bulut yomg’ir shamol daryo dengiz o’rmon daraxt barg sigir echki tovuq mushuk quyon tulki bo’ri ayiq maymun ilon baliq burgut bulbul kapalak asalari chumoli shahar qishloq ko’cha bozor do’kon kasalxona kutubxona hovli mashina avtobus poyezd samolyot kema velosiped telefon kompyuter soat kalit sumka kiyim ko’ylak poyabzal qalpoq do’ppi qizil yashil sariq qora bahor hafta ertalab bugun ertaga do’st oila vatan harf hisob savol javob dars bilim kitob maktab daftar qalam o’quvchi o’qituvchi rassom shifokor haydovchi dehqon quruvchi oshpaz sportchi futbol shaxmat musiqa qo’shiq rasm ertak bayram navro’z mehmon sovg’a tabiat tuproq temir oltin kumush sabzi piyoz kartoshka bodring pomidor qovun tarvuz gilos deraza eshik').toUpperCase().split(' '),
  ru: ('рука нога вода небо море река гора лиса волк слон рыба зима лето окно стол стул хлеб друг брат книга школа ручка парта весна осень сахар город улица дождь ветер птица кошка арбуз вишня груша поезд семья дерево цветок солнце звезда облако собака лошадь корова яблоко машина ученик музыка футбол сестра самолет автобус телефон учитель тетрадь магазин картина шахматы подарок бабушка дедушка помидор морковь медведь бабочка воробей карандаш портфель компьютер библиотека больница праздник апельсин картошка велосипед будильник ласточка черепаха').toUpperCase().split(' '),
  en: ('book door tree bird fish moon star rain snow wind hand milk cake bear lion wolf frog desk ball road apple bread water house chair table horse tiger mouse sheep river cloud plant green music clock train plane school pencil window garden flower orange banana monkey rabbit bridge winter summer spring friend mother father sister doctor farmer teacher student library kitchen morning evening holiday picture chicken dolphin giraffe penguin bicycle weather rainbow country elephant notebook computer football mountain umbrella sandwich hospital airplane calendar butterfly breakfast').toUpperCase().split(' ')
};
var WORDS = WORDLISTS.uz;
// Uzbek treats O’, G’, SH and CH as single letters; other languages go letter by letter.
function wordTokens(w, lang) {
  if (lang && lang !== 'uz') return w.split('');
  var out = [], i = 0;
  while (i < w.length) {
    var c = w[i], nx = w[i + 1];
    if (nx === '’') { out.push(c + nx); i += 2; }
    else if ((c === 'S' || c === 'C') && nx === 'H') { out.push(c + nx); i += 2; }
    else { out.push(c); i++; }
  }
  return out;
}
function wordKey(w, lang) { return wordTokens(w, lang).slice().sort().join('|'); }
function bucketWords(list, lang) {
  var b = {};
  list.forEach(function (w) { var n = Math.min(8, wordTokens(w, lang).length); if (n >= 4) (b[n] = b[n] || []).push(w); });
  return b;
}
var BUCKETS_BY_LANG = { uz: bucketWords(WORDLISTS.uz, 'uz'), ru: bucketWords(WORDLISTS.ru, 'ru'), en: bucketWords(WORDLISTS.en, 'en') };
var WORD_BUCKETS = BUCKETS_BY_LANG.uz;
function makeWord(level, rng, lang) {
  var size = [4, 4, 5, 5, 6, 6, 7, 7, 8, 8][level - 1];
  if (!BUCKETS_BY_LANG[lang]) lang = 'uz';
  var pool = BUCKETS_BY_LANG[lang][size];
  var answer = pool[rndInt(rng, 0, pool.length - 1)];
  var key = wordKey(answer, lang), toks = wordTokens(answer, lang), sc = toks.slice(), tries = 0;
  do {
    for (var i = sc.length - 1; i > 0; i--) { var j = rndInt(rng, 0, i); var t = sc[i]; sc[i] = sc[j]; sc[j] = t; }
    tries++;
  } while (sc.join('') === toks.join('') && tries < 20);
  if (sc.join('') === toks.join('')) sc.reverse();
  var others = pool.filter(function (w) { return w !== answer && wordKey(w, lang) !== key; });
  // prefer look-alikes: more shared letters first, with a little randomness
  others = others.map(function (w) {
    var wt = wordTokens(w, lang), shared = 0, rest = toks.slice();
    wt.forEach(function (x) { var k = rest.indexOf(x); if (k !== -1) { shared++; rest.splice(k, 1); } });
    return { w: w, s: shared + rng() * 1.5 };
  }).sort(function (x, y) { return y.s - x.s; }).slice(0, 3).map(function (o) { return o.w; });
  var opts = [answer].concat(others);
  return { text: sc.join(' '), answer: answer, options: opts };
}


// ---------- Til o'yini: vocabulary in three languages, five tiers from everyday to abstract ----------
var VOCAB_RAW = [
  'ona|мать|mother;ota|отец|father;bola|ребёнок|child;do’st|друг|friend;uy|дом|house;suv|вода|water;non|хлеб|bread;sut|молоко|milk;olma|яблоко|apple;mushuk|кошка|cat;it|собака|dog;ot|лошадь|horse;qush|птица|bird;baliq|рыба|fish;kitob|книга|book;maktab|школа|school;qalam|карандаш|pencil;stol|стол|table;eshik|дверь|door;deraza|окно|window;quyosh|солнце|sun;oy|луна|moon;yulduz|звезда|star;daraxt|дерево|tree;gul|цветок|flower',
  'o’qituvchi|учитель|teacher;o’quvchi|ученик|student;daftar|тетрадь|notebook;dars|урок|lesson;savol|вопрос|question;javob|ответ|answer;shahar|город|city;ko’cha|улица|street;do’kon|магазин|shop;bozor|рынок|market;kasalxona|больница|hospital;mashina|машина|car;poyezd|поезд|train;samolyot|самолёт|airplane;soat|часы|clock;kalit|ключ|key;kiyim|одежда|clothes;oshxona|кухня|kitchen;xona|комната|room;stul|стул|chair;qoshiq|ложка|spoon;pichoq|нож|knife;tuz|соль|salt;shakar|сахар|sugar',
  'osmon|небо|sky;bulut|облако|cloud;yomg’ir|дождь|rain;qor|снег|snow;shamol|ветер|wind;daryo|река|river;dengiz|море|sea;tog’|гора|mountain;o’rmon|лес|forest;bahor|весна|spring;yoz|лето|summer;kuz|осень|autumn;qish|зима|winter;hafta|неделя|week;yil|год|year;kun|день|day;tun|ночь|night;ertalab|утро|morning;kechqurun|вечер|evening;bugun|сегодня|today;ertaga|завтра|tomorrow;kecha|вчера|yesterday;qishloq|деревня|village;ko’prik|мост|bridge;yo’l|дорога|road',
  'katta|большой|big;kichik|маленький|small;yangi|новый|new;eski|старый|old;issiq|горячий|hot;sovuq|холодный|cold;tez|быстрый|fast;sekin|медленный|slow;yaxshi|хороший|good;yomon|плохой|bad;chiroyli|красивый|beautiful;qiyin|трудный|difficult;oson|лёгкий|easy;o’qimoq|читать|to read;yozmoq|писать|to write;yugurmoq|бежать|to run;uxlamoq|спать|to sleep;yemoq|есть|to eat;ichmoq|пить|to drink;o’ynamoq|играть|to play;kulmoq|смеяться|to laugh;sotib olmoq|покупать|to buy;ochmoq|открывать|to open;yopmoq|закрывать|to close',
  'bilim|знание|knowledge;vaqt|время|time;kuch|сила|strength;tinchlik|мир|peace;do’stlik|дружба|friendship;baxt|счастье|happiness;sog’liq|здоровье|health;haqiqat|правда|truth;orzu|мечта|dream;xato|ошибка|mistake;yordam|помощь|help;ish|работа|work;pul|деньги|money;til|язык|language;so’z|слово|word;fikr|мысль|thought;xotira|память|memory;tajriba|опыт|experience;maqsad|цель|goal;sabab|причина|reason;natija|результат|result;kelajak|будущее|future;o’tmish|прошлое|past;tabiat|природа|nature'
];
var VOCAB = VOCAB_RAW.map(function (tier) {
  return tier.split(';').map(function (row) { var p = row.split('|'); return { uz: p[0], ru: p[1], en: p[2] }; });
});
var LANG_GAMES = ['til_uz', 'til_ru', 'til_en'];
// Levels 1-5: read the foreign word, pick the translation. Levels 6-10: the other way round.
function makeVocab(game, level, rng, lang) {
  var target = game.slice(4);
  var native = lang && lang !== target && VOCAB[0][0][lang] ? lang : (target === 'uz' ? 'ru' : 'uz');
  var tier = VOCAB[(level - 1) % 5];
  var reverse = level > 5;
  var from = reverse ? native : target, to = reverse ? target : native;
  var row = tier[rndInt(rng, 0, tier.length - 1)];
  var opts = [row[to]], guard = 0;
  while (opts.length < 4 && guard < 300) {
    guard++;
    var other = tier[rndInt(rng, 0, tier.length - 1)][to];
    if (opts.indexOf(other) === -1) opts.push(other);
  }
  return { text: row[from], answer: row[to], options: opts, from: from, to: to };
}


// ---------- Bayroqlar: flags of the 193 UN member states and the two observer states ----------
// Five tiers, from the flags a pupil in Uzbekistan meets most often to the rarest ones.
// Each entry: code|uz|ru|en. The code is also the picture's file name: flags/<code>.svg
var FLAGS_RAW = [
  'uz|O’zbekiston|Узбекистан|Uzbekistan;kz|Qozog’iston|Казахстан|Kazakhstan;kg|Qirg’iziston|Кыргызстан|Kyrgyzstan;tj|Tojikiston|Таджикистан|Tajikistan;tm|Turkmaniston|Туркменистан|Turkmenistan;ru|Rossiya|Россия|Russia;us|AQSH|США|USA;gb|Buyuk Britaniya|Великобритания|United Kingdom;de|Germaniya|Германия|Germany;fr|Fransiya|Франция|France;it|Italiya|Италия|Italy;es|Ispaniya|Испания|Spain;tr|Turkiya|Турция|Turkey;cn|Xitoy|Китай|China;jp|Yaponiya|Япония|Japan;kr|Janubiy Koreya|Южная Корея|South Korea;in|Hindiston|Индия|India;br|Braziliya|Бразилия|Brazil;ar|Argentina|Аргентина|Argentina;ca|Kanada|Канада|Canada;au|Avstraliya|Австралия|Australia;sa|Saudiya Arabistoni|Саудовская Аравия|Saudi Arabia;ae|BAA|ОАЭ|United Arab Emirates;eg|Misr|Египет|Egypt;ua|Ukraina|Украина|Ukraine;by|Belarus|Беларусь|Belarus;az|Ozarbayjon|Азербайджан|Azerbaijan;ge|Gruziya|Грузия|Georgia;am|Armaniston|Армения|Armenia;af|Afg’oniston|Афганистан|Afghanistan;pk|Pokiston|Пакистан|Pakistan;ir|Eron|Иран|Iran;pt|Portugaliya|Португалия|Portugal;nl|Niderlandiya|Нидерланды|Netherlands;ch|Shveytsariya|Швейцария|Switzerland;se|Shvetsiya|Швеция|Sweden;gr|Gretsiya|Греция|Greece;mx|Meksika|Мексика|Mexico;il|Isroil|Израиль|Israel',
  'pl|Polsha|Польша|Poland;be|Belgiya|Бельгия|Belgium;at|Avstriya|Австрия|Austria;no|Norvegiya|Норвегия|Norway;fi|Finlandiya|Финляндия|Finland;dk|Daniya|Дания|Denmark;ie|Irlandiya|Ирландия|Ireland;cz|Chexiya|Чехия|Czechia;hu|Vengriya|Венгрия|Hungary;ro|Ruminiya|Румыния|Romania;bg|Bolgariya|Болгария|Bulgaria;rs|Serbiya|Сербия|Serbia;hr|Xorvatiya|Хорватия|Croatia;qa|Qatar|Катар|Qatar;kw|Quvayt|Кувейт|Kuwait;iq|Iroq|Ирак|Iraq;sy|Suriya|Сирия|Syria;my|Malayziya|Малайзия|Malaysia;id|Indoneziya|Индонезия|Indonesia;th|Tailand|Таиланд|Thailand;vn|Vyetnam|Вьетнам|Vietnam;mn|Mongoliya|Монголия|Mongolia;kp|Shimoliy Koreya|Северная Корея|North Korea;sg|Singapur|Сингапур|Singapore;nz|Yangi Zelandiya|Новая Зеландия|New Zealand;za|Janubiy Afrika|ЮАР|South Africa;ng|Nigeriya|Нигерия|Nigeria;ma|Marokash|Марокко|Morocco;dz|Jazoir|Алжир|Algeria;cu|Kuba|Куба|Cuba;co|Kolumbiya|Колумбия|Colombia;cl|Chili|Чили|Chile;pe|Peru|Перу|Peru;lv|Latviya|Латвия|Latvia;lt|Litva|Литва|Lithuania;ee|Estoniya|Эстония|Estonia;md|Moldova|Молдова|Moldova;is|Islandiya|Исландия|Iceland;bd|Bangladesh|Бангладеш|Bangladesh',
  'sk|Slovakiya|Словакия|Slovakia;si|Sloveniya|Словения|Slovenia;ba|Bosniya va Gertsegovina|Босния и Герцеговина|Bosnia and Herzegovina;me|Chernogoriya|Черногория|Montenegro;mk|Shimoliy Makedoniya|Северная Македония|North Macedonia;al|Albaniya|Албания|Albania;cy|Kipr|Кипр|Cyprus;lu|Lyuksemburg|Люксембург|Luxembourg;mc|Monako|Монако|Monaco;mt|Malta|Мальта|Malta;jo|Iordaniya|Иордания|Jordan;lb|Livan|Ливан|Lebanon;om|Ummon|Оман|Oman;bh|Bahrayn|Бахрейн|Bahrain;ye|Yaman|Йемен|Yemen;np|Nepal|Непал|Nepal;lk|Shri-Lanka|Шри-Ланка|Sri Lanka;ph|Filippin|Филиппины|Philippines;kh|Kambodja|Камбоджа|Cambodia;mm|Myanma|Мьянма|Myanmar;la|Laos|Лаос|Laos;tn|Tunis|Тунис|Tunisia;ly|Liviya|Ливия|Libya;et|Efiopiya|Эфиопия|Ethiopia;ke|Keniya|Кения|Kenya;gh|Gana|Гана|Ghana;sn|Senegal|Сенегал|Senegal;cm|Kamerun|Камерун|Cameroon;ve|Venesuela|Венесуэла|Venezuela;uy|Urugvay|Уругвай|Uruguay;py|Paragvay|Парагвай|Paraguay;bo|Boliviya|Боливия|Bolivia;ec|Ekvador|Эквадор|Ecuador;jm|Yamayka|Ямайка|Jamaica;pa|Panama|Панама|Panama;cr|Kosta-Rika|Коста-Рика|Costa Rica;va|Vatikan|Ватикан|Vatican City;ps|Falastin|Палестина|Palestine;mv|Maldiv orollari|Мальдивы|Maldives',
  'ad|Andorra|Андорра|Andorra;li|Lixtenshteyn|Лихтенштейн|Liechtenstein;sm|San-Marino|Сан-Марино|San Marino;bt|Butan|Бутан|Bhutan;bn|Bruney|Бруней|Brunei;tl|Sharqiy Timor|Восточный Тимор|Timor-Leste;sd|Sudan|Судан|Sudan;ss|Janubiy Sudan|Южный Судан|South Sudan;so|Somali|Сомали|Somalia;tz|Tanzaniya|Танзания|Tanzania;ug|Uganda|Уганда|Uganda;rw|Ruanda|Руанда|Rwanda;ci|Kot-d’Ivuar|Кот-д’Ивуар|Côte d’Ivoire;ml|Mali|Мали|Mali;ne|Niger|Нигер|Niger;td|Chad|Чад|Chad;ao|Angola|Ангола|Angola;mz|Mozambik|Мозамбик|Mozambique;zm|Zambiya|Замбия|Zambia;zw|Zimbabve|Зимбабве|Zimbabwe;mg|Madagaskar|Мадагаскар|Madagascar;na|Namibiya|Намибия|Namibia;bw|Botsvana|Ботсвана|Botswana;cd|Kongo DR|ДР Конго|DR Congo;cg|Kongo Respublikasi|Республика Конго|Republic of the Congo;gt|Gvatemala|Гватемала|Guatemala;hn|Gonduras|Гондурас|Honduras;sv|Salvador|Сальвадор|El Salvador;ni|Nikaragua|Никарагуа|Nicaragua;do|Dominikan Respublikasi|Доминиканская Республика|Dominican Republic;ht|Gaiti|Гаити|Haiti;bs|Bagama orollari|Багамы|Bahamas;tt|Trinidad va Tobago|Тринидад и Тобаго|Trinidad and Tobago;fj|Fiji|Фиджи|Fiji;pg|Papua-Yangi Gvineya|Папуа — Новая Гвинея|Papua New Guinea;mr|Mavritaniya|Мавритания|Mauritania;bf|Burkina-Faso|Буркина-Фасо|Burkina Faso;gn|Gvineya|Гвинея|Guinea;lr|Liberiya|Либерия|Liberia',
  'ag|Antigua va Barbuda|Антигуа и Барбуда|Antigua and Barbuda;bb|Barbados|Барбадос|Barbados;bz|Beliz|Белиз|Belize;bj|Benin|Бенин|Benin;bi|Burundi|Бурунди|Burundi;cv|Kabo-Verde|Кабо-Верде|Cape Verde;cf|Markaziy Afrika Respublikasi|ЦАР|Central African Republic;km|Komor orollari|Коморы|Comoros;dj|Jibuti|Джибути|Djibouti;dm|Dominika|Доминика|Dominica;gq|Ekvatorial Gvineya|Экваториальная Гвинея|Equatorial Guinea;er|Eritreya|Эритрея|Eritrea;sz|Esvatini|Эсватини|Eswatini;ga|Gabon|Габон|Gabon;gm|Gambiya|Гамбия|Gambia;gd|Grenada|Гренада|Grenada;gw|Gvineya-Bisau|Гвинея-Бисау|Guinea-Bissau;gy|Gayana|Гайана|Guyana;ki|Kiribati|Кирибати|Kiribati;ls|Lesoto|Лесото|Lesotho;mw|Malavi|Малави|Malawi;mh|Marshall orollari|Маршалловы Острова|Marshall Islands;mu|Mavrikiy|Маврикий|Mauritius;fm|Mikroneziya|Микронезия|Micronesia;nr|Nauru|Науру|Nauru;pw|Palau|Палау|Palau;kn|Sent-Kits va Nevis|Сент-Китс и Невис|Saint Kitts and Nevis;lc|Sent-Lyusiya|Сент-Люсия|Saint Lucia;vc|Sent-Vinsent va Grenadinlar|Сент-Винсент и Гренадины|Saint Vincent and the Grenadines;ws|Samoa|Самоа|Samoa;st|San-Tome va Prinsipi|Сан-Томе и Принсипи|São Tomé and Príncipe;sc|Seyshel orollari|Сейшельские Острова|Seychelles;sl|Syerra-Leone|Сьерра-Леоне|Sierra Leone;sb|Solomon orollari|Соломоновы Острова|Solomon Islands;sr|Surinam|Суринам|Suriname;tg|Togo|Того|Togo;to|Tonga|Тонга|Tonga;tv|Tuvalu|Тувалу|Tuvalu;vu|Vanuatu|Вануату|Vanuatu'
];
var FLAGS = FLAGS_RAW.map(function (tier) {
  return tier.split(';').map(function (row) { var p = row.split('|'); return { code: p[0], uz: p[1], ru: p[2], en: p[3] }; });
});
// Flags that cannot be told apart at this size must never be offered side by side.
var FLAG_TWINS = [['ro', 'td'], ['id', 'mc'], ['nl', 'lu']];
function flagTwins(a, b) {
  return FLAG_TWINS.some(function (p) { return (p[0] === a && p[1] === b) || (p[0] === b && p[1] === a); });
}
// Levels 1-5: see the flag, pick the country. Levels 6-10: read the country, pick the flag.
function makeFlag(level, rng, lang) {
  if (!FLAGS[0][0][lang]) lang = 'uz';
  var tier = FLAGS[(level - 1) % 5];
  var row = tier[rndInt(rng, 0, tier.length - 1)];
  var rows = [row], guard = 0;
  while (rows.length < 4 && guard < 300) {
    guard++;
    var other = tier[rndInt(rng, 0, tier.length - 1)];
    if (rows.indexOf(other) === -1 && !rows.some(function (r) { return flagTwins(r.code, other.code); })) rows.push(other);
  }
  if (level > 5) return { text: row[lang], answer: row.code, answerText: row[lang], options: rows.map(function (r) { return r.code; }), flagOptions: true };
  return { text: '', flag: row.code, answer: row[lang], options: rows.map(function (r) { return r[lang]; }) };
}


// ---------- Ranking: ready-made nicknames and weekly points ----------
var NICK_A = ['Tez', 'Zukko', 'Dono', 'Chaqqon', 'Botir', 'Quvnoq', 'Ziyrak', 'Epchil', 'Tirishqoq', 'Bilimdon', 'Mohir', 'Sergak'];
var NICK_B = ['Burgut', 'Lochin', 'Sher', 'Yo’lbars', 'Bo’ri', 'Tulki', 'Delfin', 'Qoplon', 'Laylak', 'Bulbul', 'Kiyik', 'Ayiq', 'Qaldirg’och', 'Tuya'];
// The same number always gives the same name, so the page and the server agree without sending text.
function nickFor(n) {
  n = Math.abs(Math.floor(Number(n))) || 0;
  var a = NICK_A[n % NICK_A.length];
  var b = NICK_B[Math.floor(n / NICK_A.length) % NICK_B.length];
  var num = 10 + (Math.floor(n / (NICK_A.length * NICK_B.length)) % 90);
  return a + ' ' + b + ' ' + num;
}
function weekStart(key) {
  var p = key.split('-');
  var wd = new Date(+p[0], +p[1] - 1, +p[2]).getDay(); // 0 = Sunday
  return shiftDay(key, -((wd + 6) % 7)); // back to Monday
}
// A day's points: the best round of each game that day, added together.
function dayPoints(history, day) {
  var best = {};
  history.forEach(function (s) {
    if (s.date !== day) return;
    var k = s.game || 'hisob';
    if (!(best[k] >= s.score)) best[k] = s.score;
  });
  var sum = 0; Object.keys(best).forEach(function (k) { sum += best[k]; });
  return sum;
}
function weekPoints(history, today) {
  var sum = 0, d = weekStart(today), guard = 0;
  while (d <= today && guard < 8) { sum += dayPoints(history, d); d = shiftDay(d, 1); guard++; }
  return sum;
}

var GAMES = ['hisob', 'mantiq', 'xotira', 'soz', 'bayroq', 'til_uz', 'til_ru', 'til_en'];
// One entry point for every game. Options and answer are returned as strings.
function genFor(game, level, rng, lang) {
  rng = rng || Math.random;
  var lv = Math.max(1, Math.min(10, level)), q, i, j, t;
  if (game === 'hisob') { q = genQuestion(lv, rng); q.answer = String(q.answer); q.options = q.options.map(String); q.game = game; return q; }
  if (game === 'mantiq') {
    var p = makeSeq(lv, rng), set = [p.answer], guard = 0;
    while (set.length < 4 && guard < 200) {
      guard++;
      var cand = p.answer + (rng() < 0.5 ? -1 : 1) * p.steps[rndInt(rng, 0, p.steps.length - 1)] * rndInt(rng, 1, 2);
      if (cand >= 0 && set.indexOf(cand) === -1) set.push(cand);
    }
    var n = 1; while (set.length < 4) { if (set.indexOf(p.answer + n) === -1) set.push(p.answer + n); n++; }
    q = { text: p.text, answer: String(p.answer), options: set.map(String) };
  } else if (game === 'xotira') { q = makeMemory(lv, rng); }
  else if (game === 'bayroq') { q = makeFlag(lv, rng, lang); }
  else if (game.indexOf('til_') === 0) { q = makeVocab(game, lv, rng, lang); }
  else { q = makeWord(lv, rng, lang); }
  for (i = q.options.length - 1; i > 0; i--) { j = rndInt(rng, 0, i); t = q.options[i]; q.options[i] = q.options[j]; q.options[j] = t; }
  q.level = lv; q.game = game;
  return q;
}
function forGame(history, game) { return history.filter(function (s) { return (s.game || 'hisob') === game; }); }

if (typeof module !== 'undefined') module.exports = { genQuestion: genQuestion, genFor: genFor, GAMES: GAMES, nickFor: nickFor, weekStart: weekStart, dayPoints: dayPoints, weekPoints: weekPoints, FLAGS: FLAGS, FLAG_TWINS: FLAG_TWINS, VOCAB: VOCAB, LANG_GAMES: LANG_GAMES, WORDS: WORDS, WORDLISTS: WORDLISTS, BUCKETS_BY_LANG: BUCKETS_BY_LANG, wordTokens: wordTokens, wordKey: wordKey, WORD_BUCKETS: WORD_BUCKETS, memoryLength: memoryLength, forGame: forGame, nextLevel: nextLevel, streakDays: streakDays, summarize: summarize, dayKey: dayKey, shiftDay: shiftDay };
