/*
 * Reki : 出生情報から暦・天体の「事実」を計算するエンジン(占いの文章は持たない)。
 *
 * 依存: グローバル Astronomy (astronomy-engine 2.1.19 UMD)。node では require する。
 *
 * ── このアプリ独自の参考スコア(科学的な予測・確率ではない)──────────────
 * 1つの系統につきシグナルは1つだけ(四柱推命と算命学は同じ干支暦理論なので「干支暦」1本)。
 * 各シグナル s は -2..+2 の整数。score = clamp(50 + 34 × (sの平均 - 0.2), 5, 98) を四捨五入。
 * (0.2 は吉の点が出やすい偏りの補正。実際の点はおおむね25〜90に分布する)
 *  干支暦 : 期間の天干の通変星を、日主の強弱で加減点(TSUHEN_SCORE)。
 *           期間の地支が日支・月支と六合 +1 / 冲 -1、空亡 -1。合計を -2..+2 に丸める。
 *  九星   : 本命星が回座する宮の点(PALACE_SCORE)。
 *  西洋   : 経過木星の合・60・120度 +1、経過土星の合・90・180度 -1 / 60・120度 +0.5、
 *           天王星・海王星・冥王星の合・90・180度(対 太陽・月) -1。月運のみ火星も加える
 *           (対 太陽・月: 合・90・180度 -1 / 60・120度 +1)。対象は出生の太陽〜火星、オーブ1.5度。
 *  インド : アンタル・ダシャー主星と月星座の支配星との自然友敵(友+1/敵-1)
 *           + 月星座から数えた経過木星(2,5,7,9,11室 +1)
 *           + 経過土星(3,6,11室 +1、12,1,2,4,8室 -1)。
 *  数秘   : 個人年数(月運では個人月数)の点(NUM_SCORE)。
 *  宿曜   : 期間運の規則は実装しないため、シグナルに含めない。
 * 年運は立春始まりの年柱(西洋・インド・数秘は暦年)、月運は各月15日時点の柱を使う。
 */
(function (root) {
  'use strict';

  var A = root.Astronomy || (typeof require === 'function' ? require('./vendor/astronomy.browser.min.js') : null);

  var VERSION = '1.0.0';
  var YEAR_FROM = 2012, YEAR_TO = 2036, FOCUS = 2027;
  var DAY_MS = 86400000;

  var KAN = '甲乙丙丁戊己庚辛壬癸'.split('');
  var SHI = '子丑寅卯辰巳午未申酉戌亥'.split('');
  var ELEMENTS = ['木', '火', '土', '金', '水'];
  var ZOUKAN = '癸己甲乙戊丙丁己庚辛戊壬'.split(''); // 地支の本気蔵干
  var TSUHEN = [['比肩', '劫財'], ['食神', '傷官'], ['偏財', '正財'], ['偏官', '正官'], ['偏印', '印綬']];
  var SHUSEI = { 比肩: '貫索星', 劫財: '石門星', 食神: '鳳閣星', 傷官: '調舒星', 偏財: '禄存星', 正財: '司禄星', 偏官: '車騎星', 正官: '牽牛星', 偏印: '龍高星', 印綬: '玉堂星' };
  var JUNIUN = ['長生', '沐浴', '冠帯', '建禄', '帝旺', '衰', '病', '死', '墓', '絶', '胎', '養'];
  var CHOSEI = [11, 6, 2, 9, 2, 9, 5, 0, 8, 3]; // 各日干の長生の地支

  var SHUKU = '角亢氐房心尾箕斗女虚危室壁奎婁胃昴畢觜参井鬼柳星張翼軫'.split('');
  var SHUKU_YOMI = ['かく', 'こう', 'てい', 'ぼう', 'しん', 'び', 'き', 'と', 'じょ', 'きょ', 'き', 'しつ', 'へき', 'けい', 'ろう', 'い', 'ぼう', 'ひつ', 'し', 'さん', 'せい', 'き', 'りゅう', 'せい', 'ちょう', 'よく', 'しん'];
  var SHUKU_FIRST = '室奎胃畢参鬼張角氐心斗虚'.split(''); // 旧暦1〜12月の朔日の宿

  var STARS = ['一白水星', '二黒土星', '三碧木星', '四緑木星', '五黄土星', '六白金星', '七赤金星', '八白土星', '九紫火星'];
  var PALACES = ['坎宮(北)', '坤宮(南西)', '震宮(東)', '巽宮(南東)', '中宮', '乾宮(北西)', '兌宮(西)', '艮宮(北東)', '離宮(南)'];
  var PALACE_SCORE = [-2, 0, 1, 2, -1, 2, 1, 0, 1];

  var SIGNS = ['牡羊座', '牡牛座', '双子座', '蟹座', '獅子座', '乙女座', '天秤座', '蠍座', '射手座', '山羊座', '水瓶座', '魚座'];
  var BODIES = [['太陽', 'Sun'], ['月', 'Moon'], ['水星', 'Mercury'], ['金星', 'Venus'], ['火星', 'Mars'], ['木星', 'Jupiter'], ['土星', 'Saturn'], ['天王星', 'Uranus'], ['海王星', 'Neptune'], ['冥王星', 'Pluto']];
  var EN = {};
  BODIES.forEach(function (b) { EN[b[0]] = b[1]; });
  var ASPECTS = [['合', 0, 8], ['セクスタイル', 60, 4], ['スクエア', 90, 6], ['トライン', 120, 7], ['オポジション', 180, 8]];
  var HARD = { 合: true, スクエア: true, オポジション: true };
  var TRANSIT_ORB = 1.5;

  var NAKSHATRA = ['アシュヴィニー', 'バラニー', 'クリッティカー', 'ローヒニー', 'ムリガシラー', 'アールドラー', 'プナルヴァス', 'プシュヤ', 'アーシュレーシャー', 'マガー', 'プールヴァ・パールグニー', 'ウッタラ・パールグニー', 'ハスタ', 'チトラー', 'スヴァーティー', 'ヴィシャーカー', 'アヌラーダー', 'ジェーシュター', 'ムーラ', 'プールヴァ・アーシャーダー', 'ウッタラ・アーシャーダー', 'シュラヴァナ', 'ダニシュター', 'シャタビシャー', 'プールヴァ・バードラパダー', 'ウッタラ・バードラパダー', 'レーヴァティー'];
  var DASHA = [['ケートゥ', 7], ['金星', 20], ['太陽', 6], ['月', 10], ['火星', 7], ['ラーフ', 18], ['木星', 16], ['土星', 19], ['水星', 17]];
  var RASHI_LORD = ['火星', '金星', '水星', '月', '太陽', '水星', '金星', '火星', '木星', '土星', '土星', '木星'];
  var FRIENDS = { 太陽: ['月', '火星', '木星'], 月: ['太陽', '水星'], 火星: ['太陽', '月', '木星'], 水星: ['太陽', '金星'], 木星: ['太陽', '月', '火星'], 金星: ['水星', '土星'], 土星: ['水星', '金星'] };
  var ENEMIES = { 太陽: ['金星', '土星'], 月: [], 火星: ['水星'], 水星: ['月'], 木星: ['水星', '金星'], 金星: ['太陽', '月'], 土星: ['太陽', '月', '火星'] };

  var NUM_SCORE = { 1: 1, 2: 0, 3: 1, 4: 0, 5: 0, 6: 1, 7: -1, 8: 2, 9: -1 };
  var TSUHEN_SCORE = {
    身強: { 比肩: -1, 劫財: -1, 食神: 1, 傷官: 1, 偏財: 1, 正財: 1, 偏官: 0, 正官: 1, 偏印: -1, 印綬: 0 },
    身弱: { 比肩: 1, 劫財: 0, 食神: 0, 傷官: -1, 偏財: -1, 正財: 0, 偏官: -1, 正官: 0, 偏印: 1, 印綬: 1 }
  };

  var SEALS = ['赤い龍', '白い風', '青い夜', '黄色い種', '赤い蛇', '白い世界の橋渡し', '青い手', '黄色い星', '赤い月', '白い犬', '青い猿', '黄色い人', '赤い空歩く者', '白い魔法使い', '青い鷲', '黄色い戦士', '赤い地球', '白い鏡', '青い嵐', '黄色い太陽'];
  var TONES = ['磁気の', '月の', '電気の', '自己存在の', '倍音の', '律動の', '共振の', '銀河の', '太陽の', '惑星の', 'スペクトルの', '水晶の', '宇宙の'];
  var MAYA_DAYS = ['イミシュ', 'イク', 'アクバル', 'カン', 'チクチャン', 'キミ', 'マニク', 'ラマト', 'ムルク', 'オク', 'チュエン', 'エブ', 'ベン', 'イシュ', 'メン', 'キブ', 'カバン', 'エツナブ', 'カワク', 'アハウ'];

  /* ── 基本関数 ───────────────────────────── */
  function mod(a, n) { return ((a % n) + n) % n; }
  function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
  function round(x, n) { var p = Math.pow(10, n); return Math.round(x * p) / p; }
  function utcMs(y, m, d, h, min) { return Date.UTC(y, m - 1, d, h || 0, min || 0); }
  function jdn(y, m, d) { return Math.floor(utcMs(y, m, d) / DAY_MS) + 2440588; }
  function ymd(ms) { return new Date(ms).toISOString().slice(0, 10); }
  function at(ms) { return A.MakeTime(new Date(ms)); }

  /* ── 天体(キャッシュ付き) ─────────────────── */
  var lonCache = new Map();
  /** 地心・当日分点の黄経(度) */
  function eclLon(body, ms) {
    var key = body + ms;
    var v = lonCache.get(key);
    if (v === undefined) {
      if (body === 'Sun') v = A.SunPosition(at(ms)).elon;
      else v = A.Ecliptic(A.GeoVector(A.Body[body], at(ms), true)).elon;
      if (lonCache.size > 60000) lonCache.clear();
      lonCache.set(key, v);
    }
    return v;
  }

  var termCache = new Map();
  /** afterMs 以降で太陽黄経が target になる時刻(ms) */
  function sunTerm(target, afterMs) {
    var key = target + ':' + afterMs;
    if (!termCache.has(key)) termCache.set(key, A.SearchSunLongitude(target, at(afterMs), 40).date.getTime());
    return termCache.get(key);
  }
  /** ms の直後(dir=1)または直前(dir=-1)の「節」(315°+30k) */
  function nearestJie(ms, dir) {
    var k = Math.floor(mod(eclLon('Sun', ms) - 315, 360) / 30);
    var target = mod(315 + 30 * (dir > 0 ? k + 1 : k), 360);
    return sunTerm(target, dir > 0 ? ms : ms - 33 * DAY_MS);
  }

  /* ── 入力 ──────────────────────────────── */
  function isInt(v) { return typeof v === 'number' && Number.isInteger(v); }

  function parseInput(input) {
    if (!input || typeof input !== 'object') throw new Error('出生情報が指定されていません。');
    var y = input.y, m = input.m, d = input.d;
    if (!isInt(y) || !isInt(m) || !isInt(d)) throw new Error('生年月日は整数で指定してください。');
    if (y < 1900 || y > 2030) throw new Error('対応している生年は1900年から2030年までです。');
    var check = new Date(utcMs(y, m, d));
    if (check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) throw new Error('存在しない日付です。');
    var timeKnown = input.hour !== null && input.hour !== undefined;
    var hour = timeKnown ? input.hour : 12;
    var minute = timeKnown && input.minute !== null && input.minute !== undefined ? input.minute : 0;
    if (!isInt(hour) || hour < 0 || hour > 23 || !isInt(minute) || minute < 0 || minute > 59) throw new Error('出生時刻が正しくありません。');
    var tz = input.tz === undefined || input.tz === null ? 9 : input.tz;
    if (typeof tz !== 'number' || !(tz >= -12 && tz <= 14)) throw new Error('時差の指定が正しくありません。');
    var lat = typeof input.lat === 'number' && isFinite(input.lat) && Math.abs(input.lat) <= 66 ? input.lat : null;
    var lon = typeof input.lon === 'number' && isFinite(input.lon) && Math.abs(input.lon) <= 180 ? input.lon : null;
    var sex = input.sex === '女性' || input.sex === '男性' ? input.sex : 'その他';
    return { y: y, m: m, d: d, hour: hour, minute: minute, timeKnown: timeKnown, tz: tz, lat: lat, lon: lon, sex: sex, place: String(input.place || '') };
  }

  /** 日本の夏時間(1948〜1951年)。時計時刻が夏時間内なら true */
  function isJapanDST(clockMs) {
    var periods = { 1948: [5, 2, 9, 12], 1949: [4, 3, 9, 11], 1950: [5, 7, 9, 10], 1951: [5, 6, 9, 9] };
    var y = new Date(clockMs).getUTCFullYear();
    var p = periods[y];
    // 開始日0時〜終了日1時(夏時間表示)
    return !!p && clockMs >= utcMs(y, p[0], p[1]) && clockMs < utcMs(y, p[2], p[3], 1);
  }

  /** 出生の瞬間。std = 標準時の壁時計(暦の計算用)、ut = 世界時 */
  function moment(p, hour, minute) {
    var clock = utcMs(p.y, p.m, p.d, hour, minute);
    var dst = p.tz === 9 && isJapanDST(clock);
    var std = clock - (dst ? 3600000 : 0);
    var s = new Date(std);
    return {
      dst: dst, std: std, ut: std - p.tz * 3600000,
      y: s.getUTCFullYear(), m: s.getUTCMonth() + 1, d: s.getUTCDate(), h: s.getUTCHours(), min: s.getUTCMinutes()
    };
  }

  /* ── 干支暦 ─────────────────────────────── */
  function ganzhi(i) { return KAN[mod(i, 10)] + SHI[mod(i, 12)]; }
  function gzIndex(kan, shi) { return mod(6 * kan - 5 * shi, 60); }
  function stemElem(k) { return Math.floor(k / 2); }
  function tsuhenOf(dm, k) {
    return TSUHEN[mod(stemElem(k) - stemElem(dm), 5)][(dm % 2) === (k % 2) ? 0 : 1];
  }
  function juniunOf(dm, shi) { return JUNIUN[mod(dm % 2 === 0 ? shi - CHOSEI[dm] : CHOSEI[dm] - shi, 12)]; }

  /** 瞬間 ut における立春基準の年と節月(0=寅月) */
  function solarYM(ut, calYear, calMonth) {
    var k = mod(eclLon('Sun', ut) - 315, 360);
    var year = calMonth <= 2 && k >= 180 ? calYear - 1 : calYear;
    return { year: year, idx: Math.floor(k / 30) };
  }
  function yearGZ(year) { return mod(year - 4, 60); }
  function monthGZ(year, idx) {
    var kan = mod((yearGZ(year) % 10) * 2 + 2 + idx, 10);
    return gzIndex(kan, mod(2 + idx, 12));
  }
  function dayGZ(y, m, d) { return mod(jdn(y, m, d) + 49, 60); }
  function hourBranch(h) { return Math.floor((h + 1) / 2) % 12; }

  function pillar(gz, dm, isDay) {
    var k = gz % 10, s = gz % 12;
    var zk = KAN.indexOf(ZOUKAN[s]);
    return {
      kan: KAN[k], shi: SHI[s], zoukan: ZOUKAN[s],
      tsuhen: isDay ? '日主' : tsuhenOf(dm, k),
      zoukanTsuhen: tsuhenOf(dm, zk),
      juniun: juniunOf(dm, s)
    };
  }

  function computeKanshi(p, mo, notes) {
    var sm = solarYM(mo.ut, mo.y, mo.m);
    var yg = yearGZ(sm.year), mg = monthGZ(sm.year, sm.idx), dg = dayGZ(mo.y, mo.m, mo.d);
    var dm = dg % 10;
    var hg = null, trueSolarNote = null;
    if (p.timeKnown) {
      var hb = hourBranch(mo.h);
      var stemBase = mo.h === 23 ? (dm + 1) % 10 : dm; // 夜子時は翌日干から時干を出す
      hg = gzIndex(mod(stemBase * 2 + hb, 10), hb);
      if (p.lon !== null) {
        var corr = Math.round((p.lon - p.tz * 15) * 4);
        var t = new Date(mo.std + corr * 60000);
        var tb = hourBranch(t.getUTCHours());
        if (tb !== hb) trueSolarNote = '経度補正(' + (corr >= 0 ? '+' : '') + corr + '分、均時差は未考慮)をすると時支は' + SHI[hb] + 'ではなく' + SHI[tb] + 'になります。';
      }
      if (mo.h === 23) notes.push('23時台の生まれです。本アプリは0時に日柱が変わる流儀です(23時に翌日とする流儀では日柱が変わります)。');
    }

    var gzs = [yg, mg, dg].concat(hg === null ? [] : [hg]);
    var elements = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };
    var support = 0, total = 0;
    var supports = function (e) { return mod(stemElem(dm) - e, 5) <= 1; }; // 比劫(0)・印(1)
    gzs.forEach(function (gz, i) {
      var se = stemElem(gz % 10), be = stemElem(KAN.indexOf(ZOUKAN[gz % 12]));
      elements[ELEMENTS[se]]++;
      elements[ELEMENTS[be]]++;
      var bw = i === 1 ? 3 : i === 2 ? 1.5 : 1;
      if (i !== 2) { total += 1; if (supports(se)) support += 1; }
      total += bw;
      if (supports(be)) support += bw;
    });
    var strength = support / total >= 0.45 ? '身強' : '身弱';
    var xun = Math.floor(dg / 10);
    var empty = [mod(10 - 2 * xun, 12), mod(11 - 2 * xun, 12)];

    var daiun = null, daiunNote = null;
    if (p.sex === 'その他') {
      daiunNote = '大運は性別で順行・逆行が決まるため、性別が「女性」「男性」以外の場合は算出しません。';
    } else {
      var forward = ((yg % 2) === 0) === (p.sex === '男性');
      var days = Math.abs(nearestJie(mo.ut, forward ? 1 : -1) - mo.ut) / DAY_MS;
      var exact = days / 3;
      var startAge = Math.round(exact);
      var startMs = mo.std + exact * 365.2422 * DAY_MS;
      var firstYear = new Date(startMs).getUTCFullYear();
      var periods = [];
      for (var i = 1; i <= 9; i++) {
        var gz = mod(mg + (forward ? i : -i), 60);
        var pl = pillar(gz, dm, false);
        periods.push({ startAge: startAge + (i - 1) * 10, startYear: firstYear + (i - 1) * 10, kan: pl.kan, shi: pl.shi, tsuhen: pl.tsuhen, juniun: pl.juniun });
      }
      daiun = { direction: forward ? '順行' : '逆行', startAge: startAge, startAgeExact: round(exact, 2), startDate: ymd(startMs), periods: periods };
    }

    var out = {
      pillars: {
        year: pillar(yg, dm, false), month: pillar(mg, dm, false), day: pillar(dg, dm, true),
        hour: hg === null ? null : pillar(hg, dm, false)
      },
      nikkan: KAN[dm],
      nikkanElement: ELEMENTS[stemElem(dm)],
      strength: strength,
      strengthReason: '日主を助ける干支の重み ' + round(support, 1) + '/' + round(total, 1) + '(月支を重視した簡易判定)',
      elements: elements,
      kuubou: [SHI[empty[0]], SHI[empty[1]]],
      tenchusatsu: SHI[empty[0]] + SHI[empty[1]] + '天中殺',
      chusei: SHUSEI[tsuhenOf(dm, KAN.indexOf(ZOUKAN[mg % 12]))],
      chuseiNote: '日干と月支の本気蔵干から算出(節入りからの日数で蔵干を分ける流儀とは異なる場合があります)',
      daiun: daiun,
      daiunNote: daiunNote,
      trueSolarNote: trueSolarNote
    };
    return { out: out, dm: dm, dayBranch: dg % 12, monthBranch: mg % 12, empty: empty, strength: strength, yearGz: yg, monthGz: mg, dayGz: dg };
  }

  /* ── 旧暦と宿曜 ─────────────────────────── */
  function jstDay(ms) { return Math.floor((ms + 9 * 3600000) / DAY_MS); }

  var suiCache = new Map();
  /** year-1 年の冬至を含む月から year 年の冬至を含む月までの朔の一覧(JSTの日番号) */
  function sui(year) {
    if (suiCache.has(year)) return suiCache.get(year);
    var ws0 = jstDay(sunTerm(270, utcMs(year - 1, 12, 10)));
    var ws1 = jstDay(sunTerm(270, utcMs(year, 12, 10)));
    var moons = [];
    var t = utcMs(year - 1, 11, 15);
    while (true) {
      var nm = A.SearchMoonPhase(0, at(t), 40).date.getTime();
      moons.push(jstDay(nm));
      if (jstDay(nm) > ws1) break;
      t = nm + 20 * DAY_MS;
    }
    var first = 0, last = 0;
    moons.forEach(function (d, i) { if (d <= ws0) first = i; if (d <= ws1) last = i; });
    var list = moons.slice(first, last + 2); // 11月朔 ... 次の11月朔 + 翌朔
    var zhongqi = [];
    var z = utcMs(year - 1, 12, 10);
    for (var k = 0; k < 14; k++) {
      var zm = sunTerm(mod(270 + 30 * k, 360), z);
      zhongqi.push(jstDay(zm));
      z = zm + 20 * DAY_MS;
    }
    var count = last - first; // 冬至月から次の冬至月の前月まで
    var leapAt = -1;
    if (count === 13) {
      for (var i = 1; i < 13; i++) {
        if (!zhongqi.some(function (d) { return d >= list[i] && d < list[i + 1]; })) { leapAt = i; break; }
      }
    }
    var months = [], num = 11, lyear = year - 1;
    for (var j = 0; j < count; j++) {
      var leap = j === leapAt;
      if (j > 0 && !leap) { num = num % 12 + 1; if (num === 1) lyear = year; }
      months.push({ start: list[j], end: list[j + 1], month: num, leap: leap, year: lyear });
    }
    suiCache.set(year, months);
    return months;
  }

  function lunarDate(y, m, d) {
    var day = Math.floor(utcMs(y, m, d) / DAY_MS);
    for (var s = y; s <= y + 1; s++) {
      var months = sui(s);
      for (var i = 0; i < months.length; i++) {
        var mm = months[i];
        if (day >= mm.start && day < mm.end) return { year: mm.year, month: mm.month, day: day - mm.start + 1, leap: mm.leap };
      }
    }
    throw new Error('旧暦の計算に失敗しました。');
  }

  function computeShuku(p, mo) {
    var l = lunarDate(mo.y, mo.m, mo.d);
    var idx = mod(SHUKU.indexOf(SHUKU_FIRST[l.month - 1]) + l.day - 1, 27);
    return {
      lunar: l,
      lunarLabel: '旧暦' + l.year + '年' + (l.leap ? '閏' : '') + l.month + '月' + l.day + '日',
      name: SHUKU[idx] + '宿',
      reading: SHUKU_YOMI[idx] + 'しゅく',
      note: '日本時間で作成した旧暦による27宿(牛宿を除く)。閏月は同じ番号の月として扱います。'
    };
  }

  /* ── 九星 ──────────────────────────────── */
  function yearStar(year) { return mod(11 - (year % 9) - 1, 9) + 1; }
  function monthStar(year, idx) {
    var first = [2, 8, 5][yearStar(year) % 3]; // 一四七→八白、二五八→二黒、三六九→五黄
    return mod(first - idx - 1, 9) + 1;
  }
  function palaceOf(star, center) { return mod(star - center + 4, 9) + 1; }

  function computeKyusei(solar) {
    var honmei = yearStar(solar.year);
    var years = [];
    for (var y = YEAR_FROM; y <= YEAR_TO; y++) {
      var pal = palaceOf(honmei, yearStar(y));
      years.push({ year: y, center: STARS[yearStar(y) - 1], palace: PALACES[pal - 1] });
    }
    return {
      honmei: STARS[honmei - 1],
      getsumei: STARS[monthStar(solar.year, solar.idx) - 1],
      years: years,
      center2027: STARS[yearStar(FOCUS) - 1],
      palace2027: PALACES[palaceOf(honmei, yearStar(FOCUS)) - 1],
      _honmei: honmei
    };
  }

  /* ── 西洋占星術 ──────────────────────────── */
  function signPos(lon) {
    lon = mod(lon, 360);
    return { sign: SIGNS[Math.floor(lon / 30)], degree: round(lon % 30, 2), longitude: round(lon, 3) };
  }
  function sep(a, b) { var d = mod(a - b, 360); return d > 180 ? 360 - d : d; }

  function angles(ut, lat, lon) {
    var T = (ut - utcMs(2000, 1, 1, 12)) / DAY_MS / 36525;
    var eps = (23.4392911 - 0.0130042 * T) * Math.PI / 180;
    var lst = mod(A.SiderealTime(at(ut)) * 15 + lon, 360) * Math.PI / 180;
    var mc = Math.atan2(Math.sin(lst), Math.cos(lst) * Math.cos(eps));
    var asc = Math.atan2(Math.cos(lst), -(Math.sin(lst) * Math.cos(eps) + Math.tan(lat * Math.PI / 180) * Math.sin(eps)));
    return { asc: mod(asc * 180 / Math.PI, 360), mc: mod(mc * 180 / Math.PI, 360) };
  }

  function natalAspects(points) {
    var out = [];
    for (var i = 0; i < points.length; i++) {
      for (var j = i + 1; j < points.length; j++) {
        if (points[i].angle && points[j].angle) continue;
        var s = sep(points[i].lon, points[j].lon);
        ASPECTS.forEach(function (a) {
          var orb = Math.abs(s - a[1]);
          if (orb <= a[2]) out.push({ a: points[i].name, b: points[j].name, aspect: a[0], orb: round(orb, 2) });
        });
      }
    }
    return out;
  }

  /** 期間 [from,to) に成立する経過アスペクト。戻り値 {planet, aspect, natal} の一覧 */
  function transitHits(planets, natal, from, to, step) {
    var found = {}, out = [];
    // 標本点はエポックからの step 日刻みに揃えてキャッシュを共有する
    var s = step * DAY_MS;
    for (var t = Math.ceil(from / s) * s; t < to; t += s) {
      planets.forEach(function (name) {
        var l = eclLon(EN[name], t);
        natal.forEach(function (n) {
          var d = sep(l, n.lon);
          ASPECTS.forEach(function (a) {
            if (Math.abs(d - a[1]) <= TRANSIT_ORB) {
              var key = name + a[0] + n.name;
              if (!found[key]) { found[key] = true; out.push({ planet: name, aspect: a[0], natal: n.name }); }
            }
          });
        });
      });
    }
    return out;
  }

  function computeWestern(p, mo) {
    var planets = BODIES.map(function (b) {
      var lon = eclLon(b[1], mo.ut);
      return Object.assign({ body: b[0] }, signPos(lon));
    });
    var points = planets.map(function (pl) { return { name: pl.body, lon: pl.longitude }; });
    var asc = null, mc = null;
    if (p.timeKnown && p.lat !== null && p.lon !== null) {
      var an = angles(mo.ut, p.lat, p.lon);
      asc = signPos(an.asc);
      mc = signPos(an.mc);
      points.push({ name: 'ASC', lon: an.asc, angle: true }, { name: 'MC', lon: an.mc, angle: true });
    }
    var natal = points.slice(0, 5);

    var slow = ['木星', '土星', '天王星', '海王星', '冥王星'];
    var monthsByKey = {}, order = [];
    for (var m = 1; m <= 12; m++) {
      transitHits(slow, natal, utcMs(FOCUS, m, 1), utcMs(FOCUS, m + 1, 1), 3).forEach(function (h) {
        var key = h.planet + '|' + h.aspect + '|' + h.natal;
        if (!monthsByKey[key]) { monthsByKey[key] = []; order.push(key); }
        monthsByKey[key].push(m);
      });
    }
    var transits = order.map(function (key) {
      var k = key.split('|');
      return { planet: k[0], aspect: k[1], natal: k[2], months: monthsByKey[key] };
    });
    return { out: { planets: planets, asc: asc, mc: mc, aspects: natalAspects(points), transits2027: transits }, natal: natal };
  }

  /* ── インド占星術 ────────────────────────── */
  function ayanamsa(ut) {
    var T = (ut - utcMs(2000, 1, 1, 12)) / DAY_MS / 36525;
    return 23.85306 + 1.396971 * T + 0.000309 * T * T; // ラヒリ(平均値)
  }
  function sidereal(body, ut) { return mod(eclLon(body, ut) - ayanamsa(ut), 360); }

  function computeVedic(p, mo, asc) {
    var moon = sidereal('Moon', mo.ut), sun = sidereal('Sun', mo.ut);
    var span = 360 / 27;
    var nak = Math.floor(moon / span);
    var frac = moon / span - nak;
    var yearMs = 365.25 * DAY_MS;
    var maha = [], antar = [];
    var lord = nak % 9;
    var start = mo.ut - frac * DASHA[lord][1] * yearMs;
    var limit = utcMs(YEAR_TO + 1, 1, 1);
    var from = utcMs(YEAR_FROM, 1, 1);
    while (start < limit) {
      var len = DASHA[lord][1];
      var end = start + len * yearMs;
      if (end > mo.ut) maha.push({ lord: DASHA[lord][0], s: Math.max(start, mo.ut), e: end });
      var a = start;
      for (var i = 0; i < 9; i++) {
        var sub = (lord + i) % 9;
        var b = a + len * DASHA[sub][1] / 120 * yearMs;
        if (b > Math.max(from, mo.ut) && a < limit) antar.push({ maha: DASHA[lord][0], lord: DASHA[sub][0], s: Math.max(a, mo.ut), e: b });
        a = b;
      }
      start = end;
      lord = (lord + 1) % 9;
    }
    var fmt = function (x) {
      var o = { lord: x.lord, start: ymd(x.s + p.tz * 3600000), end: ymd(x.e + p.tz * 3600000) };
      return x.maha ? Object.assign({ maha: x.maha }, o) : o;
    };
    var in2027 = antar.filter(function (x) { return x.e > utcMs(FOCUS, 1, 1) && x.s < utcMs(FOCUS + 1, 1, 1); });
    var mid = antar.filter(function (x) { return x.s <= utcMs(FOCUS, 7, 1) && x.e > utcMs(FOCUS, 7, 1); })[0];
    var rashi = Math.floor(moon / 30);
    return {
      out: {
        ayanamsa: round(ayanamsa(mo.ut), 3),
        moonRashi: SIGNS[rashi],
        sunRashi: SIGNS[Math.floor(sun / 30)],
        nakshatra: NAKSHATRA[nak],
        pada: Math.floor(frac * 4) + 1,
        lagna: asc === null ? null : SIGNS[Math.floor(mod(asc.longitude - ayanamsa(mo.ut), 360) / 30)],
        dasha: {
          maha: maha.map(fmt),
          antar: antar.map(fmt),
          current2027: mid ? { maha: mid.maha, antar: mid.lord } : null,
          periods2027: in2027.map(fmt)
        }
      },
      rashi: rashi, maha: maha, antar: antar
    };
  }

  /* ── 数秘術 ──────────────────────────────── */
  function digitSum(n) { return String(n).split('').reduce(function (s, c) { return s + Number(c); }, 0); }
  function reduce(n, keepMaster) {
    while (n > 9 && !(keepMaster && (n === 11 || n === 22 || n === 33))) n = digitSum(n);
    return n;
  }
  function personalYear(p, year) { return reduce(digitSum(p.m) + digitSum(p.d) + digitSum(year), false); }
  function personalMonth(p, year, month) { return reduce(personalYear(p, year) + month, false); }

  function computeSuuhi(p) {
    var years = [], months = [];
    for (var y = YEAR_FROM; y <= YEAR_TO; y++) years.push({ year: y, number: personalYear(p, y) });
    for (var m = 1; m <= 12; m++) months.push({ month: m, number: personalMonth(p, FOCUS, m) });
    return {
      lifePath: reduce(reduce(p.y, true) + reduce(p.m, true) + reduce(p.d, true), true),
      birthday: reduce(p.d, true),
      personalYears: years,
      personalMonths2027: months,
      note: 'ライフパスは年・月・日を各々還元して合算(11・22・33は保持)'
    };
  }

  /* ── マヤ暦 ──────────────────────────────── */
  /** 2月29日を数えない通日 */
  function noLeapDay(y, m, d) {
    var cum = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
    if (m === 2 && d === 29) d = 28;
    return y * 365 + cum[m - 1] + d;
  }
  function computeMaya(mo) {
    var kin = mod(noLeapDay(mo.y, mo.m, mo.d) - noLeapDay(1987, 7, 26) + 33, 260) + 1;
    var seal = (kin - 1) % 20, tone = (kin - 1) % 13;
    var wsStart = Math.floor((kin - 1) / 13) * 13;
    var pos = mod(jdn(mo.y, mo.m, mo.d) - jdn(2012, 12, 21) + 159, 260) + 1;
    return {
      dreamspell: {
        kin: kin,
        seal: SEALS[seal],
        tone: tone + 1,
        toneName: TONES[tone] + (tone + 1),
        wavespell: SEALS[wsStart % 20],
        note: mo.m === 2 && mo.d === 29 ? '2月29日は数えないため、2月28日と同じKINとして扱います。' : null
      },
      classic: {
        position: pos,
        number: (pos - 1) % 13 + 1,
        daySign: MAYA_DAYS[(pos - 1) % 20],
        label: ((pos - 1) % 13 + 1) + ' ' + MAYA_DAYS[(pos - 1) % 20],
        note: '古典期の暦(GMT対照 584283)。ドリームスペルとは別の数え方です。'
      }
    };
  }

  /* ── 年運・月運 ──────────────────────────── */
  function signal(system, s, why) { return { system: system, s: clamp(Math.round(s), -2, 2), why: why }; }

  function kanshiSignal(k, gz) {
    var t = tsuhenOf(k.dm, gz % 10), shi = gz % 12;
    var s = TSUHEN_SCORE[k.strength][t];
    var why = [t + '(' + k.strength + (s > 0 ? 'に追い風' : s < 0 ? 'に負担' : 'には中立') + ')'];
    [['日支', k.dayBranch], ['月支', k.monthBranch]].forEach(function (b) {
      // 六合: 支の番号の和が 1 (mod 12)
      if ((shi + b[1]) % 12 === 1) { s += 1; why.push(b[0] + 'と合'); }
      if (mod(shi - b[1], 12) === 6) { s -= 1; why.push(b[0] + 'と冲'); }
    });
    if (k.empty.indexOf(shi) >= 0) { s -= 1; why.push('空亡'); }
    return signal('干支暦', s, why.join('・'));
  }

  function kyuseiSignal(honmei, center) {
    var pal = palaceOf(honmei, center);
    return signal('九星', PALACE_SCORE[pal - 1], '本命星が' + PALACES[pal - 1] + 'に回座');
  }

  function westernSignal(hits) {
    var s = 0, why = [];
    hits.forEach(function (h) {
      var luminary = h.natal === '太陽' || h.natal === '月';
      var v = 0;
      if (h.planet === '木星') v = HARD[h.aspect] && h.aspect !== '合' ? 0 : 1;
      else if (h.planet === '土星') v = HARD[h.aspect] ? -1 : 0.5;
      else if (h.planet === '火星') v = luminary ? (HARD[h.aspect] ? -1 : 1) : 0;
      else v = luminary && HARD[h.aspect] ? -1 : 0;
      if (v !== 0) {
        s += v;
        why.push({ v: Math.abs(v) + (luminary ? 0.5 : 0), t: h.planet + h.aspect + h.natal });
      }
    });
    why.sort(function (a, b) { return b.v - a.v; });
    return signal('西洋', s, why.length ? why.slice(0, 3).map(function (w) { return w.t; }).join('、') : '目立つ経過アスペクトなし');
  }

  function indiaSignal(v, t) {
    var period = v.antar.filter(function (x) { return x.s <= t && x.e > t; })[0];
    var s = 0, why = [];
    if (period) {
      var owner = RASHI_LORD[v.rashi];
      var rel = period.lord === owner || FRIENDS[owner].indexOf(period.lord) >= 0 ? 1 : ENEMIES[owner].indexOf(period.lord) >= 0 ? -1 : 0;
      s += rel;
      why.push(period.lord + '期(月星座と' + (rel > 0 ? '友好' : rel < 0 ? '敵対' : '中立') + ')');
    }
    var jh = mod(Math.floor(sidereal('Jupiter', t) / 30) - v.rashi, 12) + 1;
    var sh = mod(Math.floor(sidereal('Saturn', t) / 30) - v.rashi, 12) + 1;
    if ([2, 5, 7, 9, 11].indexOf(jh) >= 0) s += 1;
    if ([3, 6, 11].indexOf(sh) >= 0) s += 1;
    if ([12, 1, 2, 4, 8].indexOf(sh) >= 0) s -= 1;
    why.push('木星' + jh + '室・土星' + sh + '室' + ([12, 1, 2].indexOf(sh) >= 0 ? '(サディサティ)' : ''));
    return signal('インド', s, why.join('、'));
  }

  function numberSignal(label, n) {
    return signal('数秘', NUM_SCORE[n], label + n);
  }

  function scoreOf(signals) {
    var sum = signals.reduce(function (a, b) { return a + b.s; }, 0);
    return Math.round(clamp(50 + 34 * (sum / signals.length - 0.2), 5, 98));
  }

  function buildTimeline(p, mo, k, honmei, natal, v) {
    var daiunYears = k.out.daiun ? k.out.daiun.periods.map(function (d) { return d.startYear; }) : [];
    var dashaChange = function (from, to) {
      // 出生時点の切り詰め(s === 出生)は切替に数えない
      return v.maha.some(function (x) { return x.s > mo.ut && x.s >= from && x.s < to; });
    };

    var years = [];
    for (var y = YEAR_FROM; y <= YEAR_TO; y++) {
      var gz = yearGZ(y);
      var from = utcMs(y, 1, 1), to = utcMs(y + 1, 1, 1);
      if (y < mo.y) {
        years.push({ year: y, kanshi: ganzhi(gz), score: 50, signals: [], flags: ['出生前'] });
        continue;
      }
      var signals = [
        kanshiSignal(k, gz),
        kyuseiSignal(honmei, yearStar(y)),
        westernSignal(transitHits(['木星', '土星', '天王星', '海王星', '冥王星'], natal, from, to, 5)),
        indiaSignal(v, utcMs(y, 7, 1)),
        numberSignal('個人年', personalYear(p, y))
      ];
      var flags = [];
      if (k.empty.indexOf(gz % 12) >= 0) flags.push('天中殺');
      if (daiunYears.indexOf(y) >= 0) flags.push('大運切替');
      if (dashaChange(from, to)) flags.push('ダシャー切替');
      years.push({ year: y, kanshi: ganzhi(gz), score: scoreOf(signals), signals: signals, flags: flags });
    }

    var months = [];
    for (var m = 1; m <= 12; m++) {
      var mid = utcMs(FOCUS, m, 15, 3);
      var sm = solarYM(mid, FOCUS, m);
      var mgz = monthGZ(sm.year, sm.idx);
      var mFrom = utcMs(FOCUS, m, 1), mTo = utcMs(FOCUS, m + 1, 1);
      var sig = [
        kanshiSignal(k, mgz),
        kyuseiSignal(honmei, monthStar(sm.year, sm.idx)),
        westernSignal(transitHits(['火星', '木星', '土星', '天王星', '海王星', '冥王星'], natal, mFrom, mTo, 3)),
        indiaSignal(v, mid),
        numberSignal('個人月', personalMonth(p, FOCUS, m))
      ];
      var mf = [];
      if (k.empty.indexOf(mgz % 12) >= 0) mf.push('天中殺');
      if (dashaChange(mFrom, mTo)) mf.push('ダシャー切替');
      months.push({ month: m, kanshi: ganzhi(mgz), score: FOCUS < mo.y ? 50 : scoreOf(sig), signals: sig, flags: mf });
    }
    return { years: years, months: months };
  }

  /* ── 出生時刻不明のとき揺れる項目 ────────────── */
  function uncertainties(p, k) {
    var a = moment(p, 0, 0), b = moment(p, 23, 59);
    var list = [];
    var differs = function (label, f) { if (f(a) !== f(b)) list.push(label); };
    differs('年柱・本命星', function (t) { return solarYM(t.ut, t.y, t.m).year; });
    differs('月柱・月命星', function (t) { var s = solarYM(t.ut, t.y, t.m); return monthGZ(s.year, s.idx); });
    differs('太陽星座', function (t) { return Math.floor(eclLon('Sun', t.ut) / 30); });
    differs('月星座', function (t) { return Math.floor(eclLon('Moon', t.ut) / 30); });
    BODIES.slice(2).forEach(function (body) {
      differs(body[0] + 'の星座', function (t) { return Math.floor(eclLon(body[1], t.ut) / 30); });
    });
    differs('月のアスペクト', function (t) {
      var moon = eclLon('Moon', t.ut);
      return BODIES.filter(function (x) { return x[1] !== 'Moon'; }).map(function (x) {
        var d = sep(moon, eclLon(x[1], t.ut));
        return ASPECTS.filter(function (asp) { return Math.abs(d - asp[1]) <= asp[2]; }).map(function (asp) { return x[0] + asp[0]; }).join();
      }).join();
    });
    differs('ナクシャトラ', function (t) { return Math.floor(sidereal('Moon', t.ut) / (360 / 27)); });
    differs('パダ', function (t) { return Math.floor(sidereal('Moon', t.ut) / (360 / 108)); });
    differs('月のラーシ', function (t) { return Math.floor(sidereal('Moon', t.ut) / 30); });
    differs('太陽のラーシ', function (t) { return Math.floor(sidereal('Sun', t.ut) / 30); });
    if (p.sex !== 'その他') {
      differs('大運の立運年齢・順逆', function (t) {
        var s = solarYM(t.ut, t.y, t.m);
        var forward = ((yearGZ(s.year) % 2) === 0) === (p.sex === '男性');
        return (forward ? 1 : -1) * (1 + Math.round(Math.abs(nearestJie(t.ut, forward ? 1 : -1) - t.ut) / DAY_MS / 3));
      });
    }
    list.push('ダシャーの期日');
    return list;
  }

  /* ── 本体 ──────────────────────────────── */
  function compute(input) {
    var p = parseInput(input);
    var mo = moment(p, p.hour, p.minute);
    var notes = [];
    if (mo.dst) notes.push('日本の夏時間(1948〜1951年)の期間のため、1時間戻した標準時で計算しています。');
    if (!p.timeKnown) notes.push('出生時刻が不明のため正午で計算しています。');
    if (p.timeKnown && (p.lat === null || p.lon === null)) notes.push('出生地の緯度経度がないため、アセンダントなどは算出していません。');

    var solar = solarYM(mo.ut, mo.y, mo.m);
    var k = computeKanshi(p, mo, notes);
    var kyusei = computeKyusei(solar);
    var honmei = kyusei._honmei;
    delete kyusei._honmei;
    var west = computeWestern(p, mo);
    var vedic = computeVedic(p, mo, west.out.asc);
    var timeline = buildTimeline(p, mo, k, honmei, west.natal, vedic);

    return {
      input: { y: p.y, m: p.m, d: p.d, hour: p.timeKnown ? p.hour : null, minute: p.timeKnown ? p.minute : null, sex: p.sex, lat: p.lat, lon: p.lon, tz: p.tz, place: p.place },
      timeKnown: p.timeKnown,
      uncertain: p.timeKnown ? [] : uncertainties(p, k),
      notes: notes,
      kanshi: k.out,
      shuku: computeShuku(p, mo),
      kyusei: kyusei,
      western: west.out,
      vedic: vedic.out,
      suuhi: computeSuuhi(p),
      maya: computeMaya(mo),
      years: timeline.years,
      months: timeline.months,
      meta: {
        version: VERSION,
        lineages: [
          { system: '干支暦', includes: ['四柱推命', '算命学'], inScore: true },
          { system: '九星', includes: ['九星気学'], inScore: true },
          { system: '西洋', includes: ['西洋占星術'], inScore: true },
          { system: 'インド', includes: ['インド占星術(ラヒリ)'], inScore: true },
          { system: '数秘', includes: ['数秘術'], inScore: true },
          { system: '宿曜', includes: ['宿曜占星術', 'オリエンタル占星術'], inScore: false },
          { system: 'マヤ', includes: ['ドリームスペル', '古典マヤ暦'], inScore: false }
        ],
        scoring: 'このアプリ独自の参考値です。科学的な予測や確率ではありません。'
      }
    };
  }

  var Reki = { compute: compute, VERSION: VERSION };
  if (typeof module !== 'undefined' && module.exports) module.exports = Reki;
  root.Reki = Reki;
})(typeof globalThis !== 'undefined' ? globalThis : this);
