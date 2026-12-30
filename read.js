// 読み解き: 計算結果(engine.js, draw.js)と辞書(words.js)から、決まった規則で文章を組み立てる。AIは使わない。
(root => {
const W = root.W || require('./words.js');
// 1項目だけの辞書は、文字列として扱えるようにそろえる
const flat = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.line || v]));
['birthday', 'seal', 'tone', 'distance', 'aspect'].forEach(k => W[k] = flat(W[k])); W.element.pair = flat(W.element.pair);
const arr = v => Array.isArray(v) ? v : v == null ? [] : [v];
const clamp = (n, a, b) => Math.max(a, Math.min(b, Math.round(n)));
const sig = (y, sys) => y.signals.find(s => s.system === sys);
// engine の根拠文から、その年・月の通変星、九星の宮、個人年(月)の数を取り出す
const keys = y => y.signals.length ? { t: sig(y, '干支暦').why.match(/^[^(（・]+/)[0], p: sig(y, '九星').why.match(/本命星が(.+)に回座/)[1], n: +sig(y, '数秘').why.match(/\d+$/)[0] } : null;
const join = (...a) => a.filter(Boolean).join('');

/* ---------- 占術ごとの読み。Mの発言を配列で返す ---------- */
const POS3 = ['これまで', 'いま', 'この先'];
const one = {
  oracle: d => d.map(k => `「${k.name}」。${k.message}`),
  rune: d => d.map((k, i) => `${d.length === 3 ? POS3[i] + 'の石は、' : ''}${k.reading}${k.reversed ? 'の逆位置' : ''}。${k.reversed ? W.rune[k.name].rev || W.rune[k.name].up : W.rune[k.name].up}`),
  iching: d => [`立った卦は「${d.primary.name}」。${d.primary.judgement}`, d.changing.length ? `下から${d.changing.join('、')}番目の線が動いて、「${d.resulting.name}」に変わっていく。${d.resulting.judgement}` : '動いた線はない。だから、いまの形がしばらく続くと読むよ。'],
  horary(d) {
    const m = d.moon, out = [`いま東の空に昇っているのは${d.asc.sign}。問いの主役は${d.ascRuler}で、月は${m.sign}にいるよ。`];
    out.push(m.voidOfCourse ? W.voidMoon : m.nextAspect ? `月が次に向かうのは${m.nextAspect.planet}で、角度は${m.nextAspect.aspect}。${W.aspect[m.nextAspect.aspect]}` : W.noAspect);
    if (d.considerations.earlyAsc) out.push('それと、星の昇りがまだ浅い。昔からの作法では「問いが熟していない」印だから、少し割り引いて聞いて。');
    if (d.considerations.lateAsc) out.push('それと、星の昇りが終わりかけ。昔からの作法では「もう答えが決まりかけている」印とされるよ。');
    if (d.considerations.viaCombusta) out.push('月が、昔から判断を急がないほうがいいとされる場所にいるよ。今日決めなくてもいい話かもしれない。');
    return out;
  },
  western(r) {
    const p = r.western.planets, a = r.western.asc;
    return [`太陽は${p[0].sign}。${W.sun[p[0].sign]}`, `月は${p[1].sign}。気持ちの土台のほうだね。${W.moon[p[1].sign]}`, a ? `上昇星座は${a.sign}。人から見えやすい顔だよ。${W.asc[a.sign]}` : '上昇星座は、生まれた時刻が分からないと出せない。ここは空けておくね。'];
  },
  shichu(r) {
    const k = r.kanshi, n = W.nikkan[k.nikkan], y = keys(r.years.find(y => y.year === 2027));
    return [`日干は「${k.nikkan}」。${n.core}`, `算命学の主星は${k.chusei}。${W.shusei[k.chusei].line}`].concat(y ? `2027年は${y.t}の巡り。${W.tsuhen[y.t].event}${W.tsuhen[y.t].advice}` : []);
  },
  shukuyo: r => [`生まれた日の月の宿は${r.shuku.name}、「${r.shuku.reading}」と読むよ。${W.shuku[r.shuku.name].line}`, W.shuku[r.shuku.name].people],
  kyusei(r) { const s = W.star[r.kyusei.honmei], y = W.palace[r.kyusei.palace2027]; return [`本命星は${r.kyusei.honmei}。${s.line}${s.weak}`, `2027年は${r.kyusei.palace2027}に入る。${y.event}${y.caution}`]; },
  numerology(r) { const l = W.life[r.suuhi.lifePath], n = r.suuhi.personalYears.find(y => y.year === 2027).number, p = W.pyear[n]; return [`ライフパスは${r.suuhi.lifePath}。${l.line}${l.weak}`, `誕生日の数は${r.suuhi.birthday}。${W.birthday[r.suuhi.birthday]}`, `2027年の数は${n}。${p.event}${p.do}`]; },
  maya(r) { const m = r.maya.dreamspell; return [`KIN${m.kin}、${m.seal}。${W.seal[m.seal]}`, `音は${m.tone}。${W.tone[m.tone]}`, '日本でよく知られている「ドリームスペル」の数え方だよ。古代マヤの暦とは別ものだから、そこは正直に言っておくね。']; },
  birthday(r) { const s = r.western.planets[0].sign; return [`太陽は${s}。${W.sun[s]}`, `数でいうと${r.suuhi.birthday}の日。${W.birthday[r.suuhi.birthday]}`, `月の宿は${r.shuku.name}。${W.shuku[r.shuku.name].people}`]; },
  name: d => [`合わせて${d.total}画。${d.fortune.number}画は昔から「${d.fortune.grade}」とされていて、意味は「${d.fortune.keyword}」。`, '流派で吉凶は入れ替わるし、ニックネームはいつでも変えられるよ。軽く受け取ってね。'],
  compat(d) {
    const e = [d.sun.a.element, d.sun.b.element], pair = d.sun.sameElement ? '同じ' : [e.join(''), e.reverse().join('')].find(x => W.pair?.[x] || W.element.pair?.[x]) || 'その他', P = W.pair || W.element.pair;
    const rel = W.relation[d.shuku.type];
    return [`宿曜では「${d.shuku.type}」の関係${d.shuku.distance ? `で、${d.shuku.distance}` : ''}。${rel.line}${d.shuku.distance ? W.distance[d.shuku.distance] : ''}`, `太陽は${d.sun.a.sign}と${d.sun.b.sign}。${P[pair]}`, rel.hint];
  }
};

/* ---------- 一年鑑定 ---------- */
// 性格の軸。+1/-1 はこのアプリでの割り当て(各占術の一般的な象意から)
const AX = [
  { name: '動き方', plus: '考えるより先に動く', minus: '確かめてから動く' },
  { name: '変化との付き合い', plus: '変化があるほうが生き生きする', minus: '同じ形を保つと力が出る' },
  { name: '人との距離', plus: '人と一緒のほうが進む', minus: '一人の時間で力を蓄える' }
];
const SIGN = { 牡羊座: [1, 1, 0], 牡牛座: [-1, -1, 0], 双子座: [1, 1, 1], 蟹座: [-1, 0, 1], 獅子座: [1, -1, 1], 乙女座: [-1, 0, -1], 天秤座: [0, 1, 1], 蠍座: [-1, -1, -1], 射手座: [1, 1, 0], 山羊座: [-1, -1, -1], 水瓶座: [0, 1, -1], 魚座: [-1, 1, 1] };
const TRAIT = {
  干支暦: r => ({ 甲: [1, -1, -1], 乙: [-1, 1, 1], 丙: [1, 1, 1], 丁: [-1, 0, 1], 戊: [-1, -1, 1], 己: [-1, -1, 1], 庚: [1, 1, -1], 辛: [-1, 0, -1], 壬: [1, 1, 0], 癸: [-1, 1, -1] })[r.kanshi.nikkan],
  九星: r => [[-1, 1, 1], [-1, -1, 1], [1, 1, 0], [0, 1, 1], [1, -1, -1], [1, -1, -1], [0, 1, 1], [-1, 0, -1], [1, 1, 0]]['一二三四五六七八九'.indexOf(r.kyusei.honmei[0])],
  西洋: r => SIGN[r.western.planets[0].sign],
  インド: r => SIGN[r.vedic.moonRashi],
  数秘: r => ({ 1: [1, 0, -1], 2: [-1, 0, 1], 3: [1, 1, 1], 4: [-1, -1, 0], 5: [1, 1, 0], 6: [0, -1, 1], 7: [-1, 0, -1], 8: [1, -1, 0], 9: [0, 1, 1], 11: [0, 1, -1], 22: [1, -1, 0], 33: [0, 0, 1] })[r.suuhi.lifePath]
};
function self(r) {
  const k = r.kanshi, n = W.nikkan[k.nikkan], z = W.shusei[k.chusei], l = W.life[r.suuhi.lifePath], a = r.western.asc;
  const agree = [], only = [], split = [];
  AX.forEach((x, i) => {
    const up = [], dn = [];
    Object.entries(TRAIT).forEach(([s, f]) => { const v = f(r)[i]; v > 0 ? up.push(s) : v < 0 && dn.push(s); });
    const [big, small, w, o] = up.length >= dn.length ? [up, dn, x.plus, x.minus] : [dn, up, x.minus, x.plus];
    if (big.length >= 2 && small.length < 2) agree.push({ point: `${x.name}: ${w}`, lineages: big });
    if (small.length === 1) only.push({ point: `${x.name}: ${o}`, lineage: small[0] });
    if (big.length === 1 && !small.length) only.push({ point: `${x.name}: ${w}`, lineage: big[0] });
    if (small.length >= 2) split.push(`${x.name}: ${big.join('・')}は「${w}」、${small.join('・')}は「${o}」`);
  });
  only.push({ point: W.shuku[r.shuku.name].people, lineage: '宿曜' }, { point: W.seal[r.maya.dreamspell.seal], lineage: 'マヤ' });
  return {
    character: { essence: join(n.core, W.shuku[r.shuku.name].line), impression: join(n.look, a && W.asc[a.sign]), hidden: join(n.hidden, W.moon[r.western.planets[1].sign]), strengths: [...n.good, z.good, l.line], weaknesses: [...n.weak, z.weak, W.star[r.kyusei.honmei].weak], fit: n.fit, unfit: n.unfit, failures: [n.trap, l.weak] },
    common: { agree, only, split }
  };
}
const TURN = { 天中殺: '天中殺の年。新しく始めるより、整理に向く', 大運切替: '10年ごとの流れ(大運)が入れ替わる年', ダシャー切替: 'インド占星術の大きな期間が入れ替わる年' };
const turn = y => y.flags.filter(f => TURN[f]).map(f => TURN[f]).join('。') || '大きな切り替わりの印はなし';
const past = r => ({ years: r.years.filter(y => y.year < 2027).map(y => {
  const k = keys(y); if (!k) return { year: y.year, theme: '生まれる前', events: '', turning: '' };
  const kid = y.year - r.input.y < 15;
  return { year: y.year, theme: W.tsuhen[k.t].theme, events: kid ? `${W.palace[k.p].event}子どものころだから、家や学校の空気として読んでね。` : join(W.tsuhen[k.t].event, W.palace[k.p].event), turning: turn(y) };
}) });

// 12項目。w=各系統の重み、t=その年の通変星による加点、p=関係する生まれの星
const GOV = ['偏官', '正官'], CAI = ['偏財', '正財'], OUT = ['食神', '傷官'], SEAL = ['偏印', '印綬'], PEER = ['比肩', '劫財'];
const T = (...g) => Object.fromEntries(g.flatMap(([l, v]) => l.map(x => [x, v])));
const ITEMS = [
  ['仕事運', { 干支暦: 1.2, 九星: 1.2, 西洋: .5 }, T([GOV, 9], [SEAL, 3], [PEER, -4]), ['太陽', '水星']],
  ['転職運', { 九星: 1, 数秘: 1, 西洋: .6 }, T([['傷官'], 9], [['偏官'], 6], [['正官'], -4], [['偏財'], 5]), ['太陽', '火星']],
  ['独立・起業運', { 干支暦: 1, 数秘: 1.2, インド: .6 }, T([['比肩'], 9], [['偏財'], 8], [OUT, 5], [['正官'], -8], [SEAL, -3]), ['火星', '太陽']],
  ['副業運', { 数秘: .8, 九星: .8 }, T([OUT, 10], [['偏財'], 7], [['偏官'], -6]), ['水星']],
  ['金運', { 干支暦: 1, インド: 1, 数秘: .6 }, T([CAI, 12], [['劫財'], -12], [['食神'], 5]), ['金星']],
  ['恋愛運', { 西洋: 1, 九星: .8 }, T([OUT, 6], [CAI, 5], [GOV, 5], [['偏印'], -6]), ['金星', '月']],
  ['結婚運', { 干支暦: .7, インド: 1, 九星: .6 }, T([['正財'], 9], [['正官'], 9], [['傷官'], -7], [PEER, -4]), ['金星', '太陽']],
  ['家庭運', { インド: 1.1, 数秘: .8 }, T([['印綬'], 8], [['食神'], 6], [['偏官'], -6]), ['月']],
  ['健康運', { 西洋: 1, インド: .7, 九星: .5 }, T([['食神'], 7], [['偏官'], -9], [['印綬'], 4]), ['火星', '太陽']],
  ['対人運', { 九星: 1.2, 数秘: .6 }, T([['比肩'], 5], [['正官'], 5], [['傷官'], -8], [['劫財'], -3]), ['水星', '月']],
  ['勉強運', { 干支暦: .8, 数秘: .5 }, T([SEAL, 13], [['傷官'], 5], [CAI, -5]), ['水星']]
];
const HARD = ['スクエア', 'オポジション'];
const hit = h => h.planet === '木星' ? (HARD.includes(h.aspect) ? 2 : 6) : h.planet === '土星' ? (HARD.includes(h.aspect) || h.aspect === '合' ? -6 : 3) : HARD.includes(h.aspect) ? -4 : 1;
function y2027(r) {
  const y = r.years.find(y => y.year === 2027), k = keys(y), t = W.tsuhen[k.t];
  const by = [...y.signals].sort((a, b) => b.s - a.s), hi = by[0], lo = by.at(-1);
  const items = ITEMS.map(([name, w, tb, natal]) => {
    const f = Object.entries(w).map(([s, x]) => { const g = sig(y, s); return { v: g.s * x * 7, l: `${s}（${g.why}）` }; });
    if (tb[k.t]) f.push({ v: tb[k.t], l: `${k.t}の年であること` });
    r.western.transits2027.filter(h => natal.includes(h.natal)).forEach(h => f.push({ v: hit(h), l: `${h.planet}と生まれの${h.natal}の${h.aspect}（${h.months.join('・')}月）` }));
    const score = clamp(50 + f.reduce((a, b) => a + b.v, 0), 12, 95), up = f.filter(x => x.v > 1).sort((a, b) => b.v - a.v).slice(0, 2), dn = f.filter(x => x.v < -1).sort((a, b) => a.v - b.v).slice(0, 2);
    const say = (l, s) => l.length ? s + l.map(x => x.l).join('、') + '。' : '';
    return { name, score, reason: (score < 50 ? say(dn, '下げているのは、') + say(up, '支えは、') : say(up, '上げているのは、') + say(dn, '引っかかるのは、')) + (score < 40 ? `この年は無理に広げないほうがいい。${t.caution}` : score >= 70 ? `使いどころよ。${t.do}といいよ。` : '') || '良くも悪くも、はっきりした印がないよ。' };
  });
  return { overview: `${k.t}の年で、テーマは「${t.theme}」。${t.event}いちばんの支えは${hi.system}、いちばんの重しは${lo.system}ね。${y.flags.includes('天中殺') ? '天中殺にも当たるから、新しい契約や始めごとは慎重に。' : ''}`, items: [{ name: '総合運', score: y.score, reason: `5系統を1票ずつ平均した点。プラスは${y.signals.filter(s => s.s > 0).map(s => s.system).join('・') || 'なし'}、マイナスは${y.signals.filter(s => s.s < 0).map(s => s.system).join('・') || 'なし'}。` }, ...items] };
}
const months = r => ({ months: r.months.map(m => { const k = keys(m), t = W.tsuhen[k.t], p = W.palace[k.p]; return { month: m.month, theme: `${t.theme}、${W.pyear[k.n].theme}`, do: join(p.do), avoid: t.avoid, caution: m.score < 45 ? p.caution : t.caution }; }) });
function next(r) {
  const ys = r.years.filter(y => y.year >= 2027), k = y => keys(y), L = (f, note) => { const l = ys.filter(f).map(y => y.year); return l.length ? `${l.join('年、')}年。${note}` : 'はっきりした年はないよ。'; };
  const why0 = y => sig(y, '干支暦').why;
  return {
    turning: L(y => y.flags.some(f => /切替/.test(f)), '10年単位の流れが入れ替わる年だよ。'), work: L(y => GOV.concat('印綬').includes(k(y).t) && y.score >= 50, '役割や評価の星が巡り、点数も平均以上の年。'),
    income: L(y => CAI.concat('食神').includes(k(y).t) && y.score >= 45, 'お金や成果の星が巡る年。出ていくお金も増えやすい。'), move: L(y => ['傷官', '偏財', '比肩', '偏官'].includes(k(y).t) && y.score >= 55 && !y.flags.includes('天中殺'), '動く星が巡り、点数も高めで、天中殺に当たらない年。'),
    home: L(y => /合|冲/.test(why0(y)), '生まれの日や月の支とぶつかる、または結びつく年。住まいや家族の形が動きやすいとされるよ。'), caution: L(y => y.flags.includes('天中殺') || y.score < 40, '天中殺か、点数が40点を下回る年。始めるより守りの年と考えて。'),
    years: ys.map(y => ({ year: y.year, theme: W.tsuhen[k(y).t].theme, reading: join(W.tsuhen[k(y).t].event, W.palace[k(y).p].event), advice: W.tsuhen[k(y).t].advice }))
  };
}
function plan(r) {
  const k = keys(r.years.find(y => y.year === 2027)), p = W.plan, c = W.kanji[k.t], el = Object.entries(r.kanshi.elements).sort((a, b) => a[1] - b[1]).map(e => e[0]);
  return { start: [...p.start[k.t], ...p.startP[k.n], ...p.startG[k.p]], stop: [...p.stop[k.t], ...p.stopP[k.n], ...p.stopG[k.p]], habits: [...p.habit[el[0]], ...p.habit[el[1]].slice(0, 2)], habitWhy: `命式で少ない「${el[0]}」と「${el[1]}」を補う習慣だよ。`, kanji: c.k, kanjiWhy: c.why, words: c.words };
}
// 答え合わせ。marks: {年: 1 良かった / 0 ふつう / -1 きつかった}
function check(r, marks) {
  const ys = r.years.filter(y => y.signals.length && marks[y.year] != null), n = ys.length, lv = s => s >= 60 ? 1 : s <= 40 ? -1 : 0, nm = { 1: '良い', 0: 'ふつう', '-1': 'きつい' };
  const ok = ys.filter(y => lv(y.score) === marks[y.year]), ng = ys.filter(y => lv(y.score) !== marks[y.year]);
  const lin = ['干支暦', '九星', '西洋', 'インド', '数秘'].map(s => ({ s, c: ys.filter(y => Math.sign(sig(y, s).s) === marks[y.year]).length })).sort((a, b) => b.c - a.c);
  const rate = n ? ok.length / n : 0;
  return {
    verdict: `${n}年のうち、合っていたのは${ok.length}年。でたらめに三択を選んでも3割くらいは当たるから、${rate >= .55 ? 'それよりは合っているほう。でも、たまたまの範囲を出たとは言えないよ' : rate >= .3 ? '正直、偶然と区別がつかない' : 'これは外れていると言っていい'}。${n < 5 ? '年数が少ないから、これだけで決めないでね。' : ''}`,
    match: ok.map(y => `${y.year}年: 占いも実際も「${nm[marks[y.year]]}」`), miss: ng.map(y => `${y.year}年: 占いは「${nm[lv(y.score)]}」、実際は「${nm[marks[y.year]]}」`),
    lineages: lin.map(x => `${x.s}: ${n}年中${x.c}年`),
    adjust: n < 5 ? '判断するには材料が足りないよ。' : rate < .4 ? '2027年の点数も、話半分で読むのがいい。' : `いちばん合っていたのは${lin[0].s}。2027年の${lin[0].s}は「${sig(r.years.find(y => y.year === 2027), lin[0].s).why}」だよ。`
  };
}
root.Read = { one, self, past, y2027, months, next, plan, check, keys };
if (typeof module !== 'undefined') module.exports = root.Read;
})(typeof window !== 'undefined' ? window : globalThis);
