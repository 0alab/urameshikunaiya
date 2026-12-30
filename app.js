// うらめしくないや: 画面の進行（占いを選ぶ → 入力 → 結果）。すべてブラウザの中で動き、通信もAIも使わない。
// 計算は engine.js、抽選は draw.js、辞書は words.js、読みの組み立ては read.js、Mの台詞は m.js。
{
const $ = id => document.getElementById(id);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const arr = v => Array.isArray(v) ? v : v == null ? [] : [v];
const li = v => arr(v).map(x => `<li>${esc(x)}</li>`).join('');
const num = v => Math.max(0, Math.min(100, Math.round(+v) || 0));
const pickOne = l => l[Math.floor(Math.random() * l.length)];
const K = { calc: '<span class="kind k1">計算</span>', ai: '<span class="kind k3">読み解き</span>' };
const PREF = `北海道 43.06 141.35|青森県 40.82 140.74|岩手県 39.70 141.15|宮城県 38.27 140.87|秋田県 39.72 140.10|山形県 38.24 140.36|福島県 37.75 140.47|茨城県 36.34 140.45|栃木県 36.57 139.88|群馬県 36.39 139.06|埼玉県 35.86 139.65|千葉県 35.61 140.12|東京都 35.69 139.69|神奈川県 35.45 139.64|新潟県 37.90 139.02|富山県 36.70 137.21|石川県 36.59 136.63|福井県 36.07 136.22|山梨県 35.66 138.57|長野県 36.65 138.18|岐阜県 35.39 136.72|静岡県 34.98 138.38|愛知県 35.18 136.91|三重県 34.73 136.51|滋賀県 35.00 135.87|京都府 35.02 135.76|大阪府 34.69 135.52|兵庫県 34.69 135.18|奈良県 34.69 135.83|和歌山県 34.23 135.17|鳥取県 35.50 134.24|島根県 35.47 133.05|岡山県 34.66 133.93|広島県 34.40 132.46|山口県 34.19 131.47|徳島県 34.07 134.56|香川県 34.34 134.04|愛媛県 33.84 132.77|高知県 33.56 133.53|福岡県 33.61 130.42|佐賀県 33.25 130.30|長崎県 32.74 129.87|熊本県 32.79 130.74|大分県 33.24 131.61|宮崎県 31.91 131.42|鹿児島県 31.56 130.56|沖縄県 26.21 127.68`.split('|').map(s => s.split(' '));


const KEY = 'damaraseya-m-2', OLD = 'damaraseya-m-1';
const EMPTY = { name: '', form: null, other: null, casts: [], marks: {} };
let S = structuredClone(EMPTY), R = null, wipeArmed = false;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { } };

/* ---------- 入力 ---------- */
$('m').innerHTML = $('om').innerHTML = '<option value="">－</option>' + Array.from({ length: 12 }, (_, i) => `<option>${i + 1}</option>`).join('');
$('d').innerHTML = $('od').innerHTML = '<option value="">－</option>' + Array.from({ length: 31 }, (_, i) => `<option>${i + 1}</option>`).join('');
$('pl').innerHTML = '<option value="">選んでください</option>' + PREF.map(p => `<option>${p[0]}</option>`).join('') + '<option>海外</option><option value="不明">わからない（日本のどこか）</option>';
const TXT = ['y', 'm', 'd', 't', 'pl', 'la', 'lo', 'tz'];
const readForm = () => ({ ...Object.fromEntries(TXT.map(i => [i, $(i).value.trim()])), tu: $('tu').checked, sx: document.querySelector('[name=sx]:checked')?.value || '' });
const syncForm = () => { $('t').disabled = $('tu').checked; $('ab').hidden = $('pl').value !== '海外'; };
function fillForm(v) {
  TXT.forEach(i => $(i).value = v[i] || ''); $('tu').checked = !!v.tu;
  document.querySelectorAll('[name=sx]').forEach(r => r.checked = r.value === v.sx); syncForm();
}
// need にない項目は、分からないものとして計算する
function toInput(v, need = ['time', 'place', 'sex']) {
  v = { ...v }; if (!need.includes('time') && !v.t) v.tu = true; if (!need.includes('place') && !v.pl) v.pl = '不明'; if (!need.includes('sex') && !v.sx) v.sx = 'その他';
  const half = s => s.replace(/[０-９．－]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
  const y = +half(v.y), m = +v.m, d = +v.d;
  if (!y || !m || !d) throw Error('生年月日を年・月・日すべて入れてください。');
  if (!v.tu && !v.t) throw Error('出生時刻を入れるか、「わからない」を選んでください。');
  if (!v.pl) throw Error('出生地を選んでください。');
  if (!v.sx) throw Error('性別を選んでください。大運の向きの計算に使います。');
  let lat, lon, tz = 9;
  if (v.pl === '海外') {
    [lat, lon, tz] = [v.la, v.lo, v.tz].map(x => x === '' ? NaN : +half(x));
    if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && Math.abs(tz) <= 14)) throw Error('緯度・経度・時差を数字で入れてください（例: パリは 48.86、2.35、1）。');
  } else if (v.pl === '不明') { lat = 35.69; lon = 139.69; }
  else { const p = PREF.find(p => p[0] === v.pl); lat = +p[1]; lon = +p[2]; }
  const [hour, minute] = v.tu ? [null, null] : v.t.split(':').map(Number);
  return { y, m, d, hour, minute, sex: v.sx, lat, lon, tz, place: v.pl };
}
$('f').addEventListener('input', syncForm);
/* ---------- 計算値の短い言い方 ---------- */
// engine.js の出力に、画面で使う短い文字列を足す
function calc(input) {
  const r = Reki.compute(input), w = r.western, d = r.vedic.dasha, da = x => String(x).slice(0, 10);
  w.planets.forEach(p => p.name = p.body);
  w.aspectsText = w.aspects.map(a => `${a.a}と${a.b} ${a.aspect}`);
  w.transitsText = w.transits2027.map(t => `${t.planet}→${t.natal} ${t.aspect}（${t.months.join('・')}月）`);
  r.kyusei.pal = r.kyusei.palace2027;
  r.vedic.current2027 = d.periods2027?.length ? d.periods2027.map(p => `${p.maha}期・${p.lord}（${da(p.start)}〜${da(p.end)}）`).join('、') : d.current2027 ? `${d.current2027.maha}期・${d.current2027.antar}` : '不明';
  r.vedic.dashaText = d.antar.filter(p => da(p.end) >= '2027').map(p => `${p.maha}/${p.lord} ${da(p.start)}〜${da(p.end)}`);
  r.suuhi.year2027 = r.suuhi.personalYears.find(p => p.year === 2027).number;
  const m = r.maya.dreamspell;
  Object.assign(r.maya, { kin: m.kin, glyph: m.seal, tone: m.tone, wavespell: m.wavespell, classic: r.maya.classic.label });
  r.shuku.lunarText = r.shuku.lunarLabel;
  return r;
}
const pz = p => p ? p.kan + p.shi : '不明';
const flags = f => arr(f).map(x => `<span class="fl">${esc(x)}</span>`).join('');
const why = s => arr(s).map(x => `${x.system}: ${x.why}`).join('、');
function types() {
  const k = R.kanshi, w = R.western, v = R.vedic, p = {};
  p.kanshi = `日柱 ${pz(k.pillars.day)}（日干 ${k.nikkan}）`;
  p.sanmei = `主星 ${k.chusei}、${k.tenchusatsu}`;
  p.shuku = `${R.shuku.name}（${R.shuku.reading}）`;
  p.kyusei = `本命星 ${R.kyusei.honmei}、月命星 ${R.kyusei.getsumei}`;
  p.western = `太陽 ${w.planets[0].sign}、月 ${w.planets[1].sign}` + (w.asc ? `、上昇 ${w.asc.sign}` : '');
  p.vedic = `月ラーシ ${v.moonRashi}、${v.nakshatra}`;
  p.suuhi = `ライフパス ${R.suuhi.lifePath}`;
  p.maya = `KIN ${R.maya.kin} ${R.maya.glyph}・音${R.maya.tone}`;
  return p;
}
const bar = s => `<b>${num(s)}</b><span class="bar"><i style="width:${num(s)}%"></i></span>`;

/* ---------- 一年鑑定 ---------- */
function drawCalc() {
  const k = R.kanshi, P = types(), g = [['年柱', k.pillars.year], ['月柱', k.pillars.month], ['日柱', k.pillars.day], ['時柱', k.pillars.hour]];
  const cell = ([n, p]) => `<div><span>${n}</span>${p ? `<b>${esc(p.kan)}<br>${esc(p.shi)}</b><span>${esc(p.tsuhen || '日干')}</span><span>${esc(p.juniun)}</span>` : '<b>？</b><span>時刻不明</span>'}</div>`;
  const el = Object.entries(k.elements).map(([a, b]) => `${a}${b}`).join('　');
  const fact = (t, big, sub) => `<div><dt>${t}</dt><dd class="big">${esc(big)}</dd><dd class="note">${esc(sub)}</dd></div>`;
  const now = R.vedic.current2027;
  $('meishiki').innerHTML = `<h2>あなたの命式</h2><p>${K.calc} ここは暦と天文計算の結果だけです。解釈は入っていません。</p>
  <div class="pill4">${g.map(cell).join('')}</div>
  <dl class="facts">
  ${fact('四柱推命・算命学（同じ干支暦）', P.sanmei, `五行 ${el}。空亡 ${arr(k.kuubou).join('')}`)}
  ${fact('宿曜・オリエンタル占星術', P.shuku, `旧暦 ${R.shuku.lunarText}`)}
  ${fact('九星気学', R.kyusei.honmei, `月命星 ${R.kyusei.getsumei}`)}
  ${fact('西洋占星術', P.western, R.western.planets.slice(2).map(p => `${p.name} ${p.sign}`).join('、'))}
  ${fact('インド占星術', P.vedic, `2027年のダシャー ${now}`)}
  ${fact('数秘術', P.suuhi, `誕生日数 ${R.suuhi.birthday}、2027年の個人年 ${R.suuhi.year2027}`)}
  ${fact('マヤ暦', P.maya, `ウェイブスペル ${R.maya.wavespell}（ドリームスペル式。古典式では ${R.maya.classic}）`)}
  </dl>
  ${notes().map(n => `<p class="note">${esc(n)}</p>`).join('')}
  <h3>2012年から2036年までの強弱</h3>
  <div class="flow" role="img" aria-label="各年の点数の棒グラフ">${R.years.map(y => `<div class="${y.year === 2027 ? 'now' : ''}">${y.score}<i style="height:${y.score * .75}%"></i>${String(y.year).slice(2)}</div>`).join('')}</div>
  <p class="note">干支暦・九星・西洋・インド・数秘を1系統1票で平均した、このアプリ独自の参考点です。四柱推命と算命学は同じ暦を使うため、まとめて1票にしています。各サイトの点数とは関係ありません。</p>`;
}
function notes() {
  const n = [];
  if (!R.timeKnown) n.push(`出生時刻が不明なため正午で計算しました。時柱と上昇星座は出せません。時刻によって変わりうるもの: ${arr(R.uncertain).join('、') || 'なし'}。`);
  if (R.kanshi.trueSolarNote) n.push(R.kanshi.trueSolarNote);
  if (S.form.pl === '不明') n.push('出生地が不明なため東京で計算しました。上昇星座は変わる可能性があります。');
  else if (S.form.pl !== '海外') n.push('出生地は都道府県庁所在地の緯度経度で計算しています。');
  return n;
}
// 横にめくるカード。{h 見出し, tag ひとことの札, score, lines, list, more 計算の根拠, extra HTML, id, hot}
const two = s => esc(s).split(/(?<=。)/).filter(Boolean).map(x => `<p>${x}</p>`).join('');
const cards = (l, label) => `<div class="track wide" tabindex="0" aria-label="${label}。横に動かして読めます">${l.map(c => `<article${c.id ? ` id="${c.id}"` : ''}${c.hot ? ' class="hot"' : ''}><h3>${esc(c.h)}${c.score != null ? `<b class="pt">${c.score}<small>点</small></b>` : ''}</h3>${c.tag ? `<span class="tag">${esc(c.tag)}</span>` : ''}${c.score != null ? `<span class="bar"><i style="width:${c.score}%"></i></span>` : ''}${arr(c.lines).filter(Boolean).map(two).join('')}${c.list ? `<ul>${li(c.list)}</ul>` : ''}${c.extra || ''}${c.more ? `<details><summary>計算の根拠</summary><p>${esc(c.more)}</p></details>` : ''}</article>`).join('')}</div>`;
const SH = W.short;
function drawSelf(a) {
  const c = a.character, m = a.common, k = R.kanshi, n = W.nikkan[k.nikkan], none = ['はっきりしたものはなし'];
  $('self').innerHTML = `<h2>生まれ持った性格と才能</h2>` + cards([{ h: 'どんな人', lines: n.core }, { h: '人から見ると', lines: n.look }, { h: '隠れた才能', lines: n.hidden }, { h: '長所', list: c.strengths.slice(0, 3) }, { h: '短所', list: c.weaknesses.slice(0, 3) }, { h: '向いている仕事', list: c.fit }, { h: '向いていない仕事', list: c.unfit }, { h: 'つまずきやすい所', lines: n.trap }], '性格と才能');
  $('common').innerHTML = `<h2>占術どうしの一致と食い違い</h2><p>同じ暦を使う占術は1つに数えています。一致しても、当たっている証拠にはなりません。</p>` +
    cards([{ h: '多くが一致', list: m.agree.length ? m.agree.map(x => `${x.point}（${x.lineages.join('・')}）`) : none }, { h: '意見が割れた', list: m.split.length ? m.split : none }, { h: '一部だけが指摘', list: m.only.length ? m.only.map(x => `${x.point}（${x.lineage}だけ）`) : none }], '一致と食い違い');
}
const yearCard = (y, past, extra) => { const k = Read.keys(y); if (!k) return { h: `${y.year}年`, tag: '生まれる前' }; const t = SH.tsuhen[k.t], p = SH.palace[k.p]; return { h: `${y.year}年`, tag: t[0], hot: y.year === 2027, lines: [past ? t[2] : t[1], p[past ? 1 : 0], ...y.flags.filter(f => f === '天中殺').map(() => past ? '天中殺の年でもあったんだ。' : '天中殺の年。新しく始めるより、整理に向くよ。')], extra, more: `${y.score}点。${why(y.signals)}${y.flags.length ? '。' + y.flags.join('、') : ''}` }; };
const pastYears = () => R.years.filter(y => y.year < 2027 && y.signals.length);
function drawPast() {
  const kid = R.years[0].year - R.input.y < 15;
  $('past').innerHTML = `<h2>過去15年の答え合わせ</h2><p>実際にはどんな年だったか、覚えている年だけ押してみて。${kid ? '子どものころの年は、家や学校の空気として読んでね。' : ''}</p>` +
    cards(pastYears().map(y => yearCard(y, true, `<div class="seg">${[[1, '良かった'], [0, 'ふつう'], [-1, 'きつかった']].map(([v, l]) => `<button type="button" data-y="${y.year}" data-v="${v}">${l}</button>`).join('')}</div>`)), '過去15年') + '<div id="ck" role="status"></div>';
  drawCheck();
}
function drawCheck() {
  document.querySelectorAll('#past [data-y]').forEach(b => b.setAttribute('aria-pressed', S.marks[b.dataset.y] === +b.dataset.v));
  const c = Object.keys(S.marks).length && Read.check(R, S.marks);
  $('ck').innerHTML = c ? `<div class="box"><h3>照らし合わせると</h3><p>${esc(c.verdict)}</p><p>${esc(c.adjust)}</p><details><summary>くわしく</summary><ul>${li([...c.match, ...c.miss, ...c.lineages])}</ul></details></div>` : '';
}
$('past').addEventListener('click', e => {
  const b = e.target.closest('[data-y]'); if (!b) return; const { y, v } = b.dataset;
  if (S.marks[y] === +v) delete S.marks[y]; else S.marks[y] = +v; save(); drawCheck();
});
const lv = s => s >= 60 ? 0 : s >= 42 ? 1 : 2, LV = ['追い風', 'ふつう', '控えめに'];
function draw2027() {
  const a = Read.y2027(R), y = R.years.find(y => y.year === 2027), t = SH.tsuhen[Read.keys(y).t];
  $('y2027').innerHTML = `<h2>2027年は「${esc(t[0])}」の年</h2><p style="font-size:19px">${esc(t[1])}</p>` + cards(a.items.map(x => ({ h: x.name, tag: LV[lv(x.score)], score: x.score, lines: SH.item[x.name][lv(x.score)], more: x.reason.split(/(?<=。)/).filter(s => /は、|平均|プラス/.test(s)).join('') || 'はっきりした印はなし。' })), '2027年の12項目');
}
const star = (x, y, r) => `M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z`;
function drawStars() {
  const s = $('stars'); if (!s || !R) return; const w = s.clientWidth; if (!w) return;
  const top = [...R.months].sort((a, b) => b.score - a.score).slice(0, 3), p = R.months.map((m, i) => ({ m, x: w * (i + .5) / 12, y: 178 - m.score * 1.45 }));
  s.setAttribute('viewBox', `0 0 ${w} 230`);
  s.innerHTML = `<polyline points="${p.map(q => `${q.x},${q.y}`).join(' ')}" fill="none" stroke="#6f7fc8" stroke-width="1.5" stroke-dasharray="2 5"/>` + p.map(({ m, x, y }) => `<g data-m="${m.month}" class="${top.includes(m) ? 'h' : ''}"><rect x="${x - w / 24}" width="${w / 12}" height="230" fill="transparent"/><path d="${star(x, y, 7 + m.score * .15)}"/><text x="${x}" y="222">${m.month}</text><text x="${x}" y="${y + 14 + m.score * .15 + 6}" style="font-weight:700">${m.score}</text></g>`).join('');
}
function drawMonths() {
  const s = [...R.months].sort((p, q) => q.score - p.score), nm = l => l.map(m => m.month + '月').join('、');
  $('months').innerHTML = `<h2>2027年の月別運勢</h2><p><b>良い月</b> ${nm(s.slice(0, 3))}　<b>注意したい月</b> ${nm(s.slice(-3).reverse())}</p><svg id="stars" role="img" aria-label="12か月の点数。内容は下のカードと同じ"></svg>` +
    cards(R.months.map(m => { const k = Read.keys(m), low = m.score < 45, p = W.palace[k.p]; return { id: 'mo' + m.month, h: `${m.month}月`, tag: SH.tsuhen[k.t][0], score: m.score, hot: s.indexOf(m) < 3, lines: [SH.tsuhen[k.t][1], low ? p.caution : `${p.do}といいよ。`], more: why(m.signals) + (m.flags.length ? '。' + m.flags.join('、') : '') }; }), '月別運勢');
  sizeWatch.disconnect(); sizeWatch.observe($('stars')); drawStars();
}
const sizeWatch = new ResizeObserver(drawStars);
const slide = c => c.parentNode.scrollTo({ left: c.offsetLeft - c.parentNode.children[0].offsetLeft, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
$('months').addEventListener('click', e => { const g = e.target.closest('g[data-m]'); if (g) slide($('mo' + g.dataset.m)); });
function drawNext() {
  const a = Read.next(R), yr = s => /^\d/.test(s) ? s.split('。')[0].replace(/年、/g, '、') : 'とくになし';
  $('next').innerHTML = `<h2>これからの10年</h2>` + cards(R.years.filter(y => y.year >= 2027).map(y => yearCard(y)), 'これからの10年') +
    `<dl class="facts yr">${[['人生の転換期', a.turning], ['仕事で飛躍しやすい', a.work], ['収入が増えやすい', a.income], ['独立や転職に向く', a.move], ['家庭が変わりやすい', a.home], ['注意したい年', a.caution]].map(([t, v]) => `<div><dt>${t}</dt><dd>${esc(yr(v))}</dd></div>`).join('')}</dl>`;
}
function drawPlan() {
  const a = Read.plan(R);
  $('plan').innerHTML = `<h2>2027年の行動計画</h2><div class="kanji"><b>${esc(a.kanji)}</b><q>${esc(a.words)}</q></div>` + cards([{ h: '始めること', list: a.start }, { h: 'やめること', list: a.stop }, { h: '習慣にすること', list: a.habits }], '行動計画');
}
function render() { if (!R) return; $('rep').hidden = false; drawCalc(); drawSelf(Read.self(R)); drawPast(); draw2027(); drawMonths(); drawNext(); drawPlan(); $('yd').textContent = M.yearLines.done; }

/* ---------- 占いを選ぶ → 入力 ---------- */
const D = M.draw, ITEMS = M.menu.flatMap(g => g.items), item = i => ITEMS.find(m => m.id === i);
let cur = 'talk', scr = 1, id = null;
$('ml').innerHTML = M.menu.map(g => `<div><h3>${g.group}</h3><div class="g">${g.items.map(m => `<button type="button" data-i="${m.id}" class="${m.id === 'year' ? 'big' : ''}">${esc(m.name)}<span>${esc(m.line)}</span></button>`).join('')}</div></div>`).join('');
$('hp').innerHTML = PREF.map(p => `<option>${p[0]}</option>`).join('');
$('tp').innerHTML = D.topics.map(t => `<label><input type="checkbox" name="tp" value="${t.id}"><span>${esc(t.label)}</span></label>`).join('');
const picked = () => [...document.querySelectorAll('[name=tp]:checked')].map(i => i.value);
function go(n) {
  scr = n; [1, 2, 3].forEach(i => $('s' + i).hidden = i !== n); $('bk').hidden = n === 1; $('care').hidden = true; $('room').scrollTop = 0;
  if (innerWidth <= 860) { const y = $('room').getBoundingClientRect().top + scrollY; n === 1 ? scrollTo(0, 0) : scrollTo(0, y); }
}
function openForm(i) {
  id = i; const m = item(i), need = m.need; go(2); $('ft').textContent = m.name; $('fe').hidden = true; $('ks').innerHTML = '';
  $('as').textContent = M.ask[i === 'compat' || i === 'name' ? i : need.includes('date') ? 'birth' : 'draw'];
  document.querySelectorAll('#f [data-n]').forEach(e => e.hidden = !need.includes(e.dataset.n));
  $('ld').textContent = i === 'compat' ? 'あなたの生年月日' : '生年月日'; $('go').textContent = '占ってもらう';
  $('nm').value = S.name; fillForm(S.form || {}); [['oy', 'y'], ['om', 'm'], ['od', 'd']].forEach(([a, b]) => $(a).value = S.other?.[b] || '');
  $('hp').value = PREF.some(p => p[0] === S.form?.pl) ? S.form.pl : '東京都'; syncForm();
}
$('ml').onclick = e => { const b = e.target.closest('button'); if (b) openForm(b.dataset.i); };
$('nm').addEventListener('input', () => $('ks').innerHTML = '');
$('f').addEventListener('submit', e => {
  e.preventDefault(); const need = item(id).need, err = $('fe'), v = readForm(), nick = $('nm').value.trim(), tp = need.includes('topic') ? picked() : []; err.hidden = true;
  if (RISK.test(nick)) { go(3); result([M.care]); return care(true); } // 危険の兆しがあるときは占わない
  try {
    if (need.includes('topic') && !tp.length) throw Error('占いたい項目をひとつ以上選んでください。');
    if (!nick) throw Error('ニックネームを入れてください。');
    let r = null, o = null, k = null;
    if (id === 'name') { k = strokes(nick); if (!k) return; }
    if (need.includes('date')) r = calc(toInput(v, need));
    if (need.includes('other')) {
      o = { y: $('oy').value.trim(), m: $('om').value, d: $('od').value }; if (!o.y || !o.m || !o.d) throw Error('相手の生年月日を、年・月・日すべて入れてください。');
      try { o.r = calc(toInput(o, [])); } catch (x) { throw Error('相手の生年月日: ' + x.message); }
    }
    S.name = nick;
    if (r) { if (['y', 'm', 'd', 't', 'tu', 'pl'].some(i => (S.form?.[i] || '') !== (v[i] || ''))) S.marks = {}; S.form = v; R = id === 'year' ? r : null; }
    if (o) S.other = { y: o.y, m: o.m, d: o.d };
    save(); if (id === 'year') return view('year');
    divine(r, o?.r, k, tp);
  } catch (x) { err.textContent = x.message; err.hidden = false; }
});
// 画数の辞書はないので、漢字の画数は本人に入れてもらう
function strokes(nick) {
  const k = {}; document.querySelectorAll('#ks input').forEach(i => { const n = parseInt(i.value.replace(/[０-９]/g, c => c.charCodeAt(0) - 0xFF10), 10); if (n > 0 && n < 65) k[i.dataset.c] = n; });
  const d = Draw.nameStrokes(nick, k), u = [...new Set(d.unknown)];
  if (u.length) { const first = !$('ks').children.length; if (first) $('ks').innerHTML = u.map(c => `<label>「${esc(c)}」の画数<input inputmode="numeric" maxlength="2" data-c="${esc(c)}"></label>`).join(''); document.querySelector('#ks input').focus(); if (first) return null; throw Error('漢字の画数を数字で入れてください。'); }
  if (!d.total) throw Error('このニックネームには、画数を数えられる文字がないみたいです。'); return d;
}

/* ---------- 占って、結果を出す ---------- */
const dl = o => `<dl>${Object.entries(o).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`;
const STAR = `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="${star(24, 24, 22)}"/></svg>`;
function castHTML(c) {
  const d = c.data;
  if (c.kind === 'oracle') return `<h3>Mのオラクル（無作為に1枚）</h3><div class="cards">${d.map(k => `<div class="card"><div class="face">${STAR}<span>${esc(k.name)}</span></div></div>`).join('')}</div>`;
  if (c.kind === 'rune') return `<h3>ルーン（無作為に3つ）</h3><div class="cards">${d.map((k, i) => `<div class="card ${k.reversed ? 'rev' : ''}"><div class="face"><i>${esc(k.glyph)}</i></div><p><b>${['これまで', 'いま', 'この先'][i]}</b><br>${esc(k.reading)}${k.reversed ? '・逆位置' : ''}</p></div>`).join('')}</div>`;
  if (c.kind === 'iching') return `<h3>易（三枚の硬貨を6回）</h3><div class="gua"><div class="lines" aria-hidden="true">${[...d.lines].reverse().map(x => `<i class="${x % 2 ? '' : 'y'} ${x === 6 || x === 9 ? 'c' : ''}"></i>`).join('')}</div><p><b>${esc(d.primary.name)}</b>${d.changing.length ? `<br>動いた線: 下から${esc(d.changing.join('・'))}<br>変わった先: ${esc(d.resulting.name)}` : '<br>動いた線はなし'}</p></div>`;
  return `<h3>${esc(c.title)}</h3>${dl(d)}`;
}
// before/after: 文字列はMの台詞、{html} は札や命式。panels: 項目ごとのカード {t, from, lines}。横にめくって読む
let read = new Set();
/* Xへの投稿文。ニックネームと生年月日は入れない。公開したサイトで開いたときだけ、そのURLを添える */
const SITE = location.protocol === 'https:' && !/claude/.test(location.hostname) ? location.origin + location.pathname : '';
const TAG = '#うらめしくないや', weight = s => [...s].reduce((n, c) => n + (c.charCodeAt(0) < 0x1100 ? 1 : 2), 0); // Xは全角を2と数え、280まで
function xText(head, body) {
  const room = 280 - weight(`${head}\n\n\n${TAG}`) - (SITE ? 24 : 0); let b = body;
  if (weight(b) > room) { while (weight(b) > room - 2) b = b.slice(0, -1); b += '…'; }
  return [head, b, '', TAG].join('\n') + (SITE ? '\n' + SITE : '');
}
const xLink = (a, t) => { a.href = 'https://x.com/intent/post?text=' + encodeURIComponent(t); };
let posts = [];
const showPost = i => { if (!posts[i]) return; xLink($('xa'), posts[i]); $('xp').textContent = posts[i]; };
const bubble = (p, i) => p.html ? `<div class="cast" style="--i:${i}">${p.html}</div>` : `<div class="say" style="--i:${i}"><img src="img/face.svg" alt="M" width="44" height="44"><p>${esc(p)}</p></div>`;
function result(before, panels = [], after = [], name = '') {
  $('nx').innerHTML = ''; posts = panels.map(p => xText(`おばけのMに占ってもらった👻\n【${name}】${p.t}${p.from ? `（${p.from}）` : ''}`, brief(arr(p.lines).filter(Boolean)[0]))); $('xs').hidden = !posts.length; showPost(0); read = new Set(); let n = 0;
  $('res').innerHTML = before.filter(Boolean).map(p => bubble(p, n++)).join('') + (panels.length ? `<div class="deck" style="--i:${n++}">
    <div class="tabs" role="tablist" aria-label="項目">${panels.map((p, i) => `<button type="button" role="tab" id="t${i}" aria-controls="p${i}" data-p="${i}"><span>${esc(p.t)}</span></button>`).join('')}</div>
    <div class="track" tabindex="0" aria-label="項目ごとの占い。横に動かして読めます">${panels.map((p, i) => `<article id="p${i}" role="tabpanel" aria-labelledby="t${i}"><h3>${esc(p.t)}</h3>${p.from ? `<span class="tag">${esc(p.from)}</span>` : ''}${arr(p.lines).filter(Boolean).map(two).join('')}</article>`).join('')}</div></div>` : '') + after.filter(Boolean).map(p => bubble(p, n++)).join('');
  const tr = document.querySelector('#res .track'); if (tr) { tr.addEventListener('scroll', () => mark(tr)); mark(tr); }
  addNext('別の占いをする', () => { greet(); go(1); });
}
// いま見えているカードのタブを選ぶ。まだ読んでいない項目のタブは太字にする
function mark(tr) {
  const ps = [...tr.children], end = tr.scrollLeft + tr.clientWidth >= tr.scrollWidth - 4, now = end && tr.scrollLeft > 4 ? ps.length - 1 : ps.reduce((b, p, i) => Math.abs(p.offsetLeft - ps[0].offsetLeft - tr.scrollLeft) < Math.abs(ps[b].offsetLeft - ps[0].offsetLeft - tr.scrollLeft) ? i : b, 0);
  read.add(now); showPost(now); document.querySelectorAll('.tabs button').forEach((b, i) => { if (i === now && b.getAttribute('aria-selected') !== 'true') b.parentNode.scrollTo({ left: b.offsetLeft - 40 }); b.setAttribute('aria-selected', i === now); b.classList.toggle('nz', !read.has(i)); });
}
$('res').addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (!b) return; slide(document.querySelector('#res .track').children[b.dataset.p]); });
function addNext(t, f, main) { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; if (!main) b.className = 'sub'; b.onclick = f; main ? $('nx').prepend(b) : $('nx').append(b); }
const card = (title, o) => ({ html: `<h3>${esc(title)}</h3>${dl(o)}` });
// 項目ごとの文章を、その占いで根拠になる札・星から引く
const HOW = { love: ['金星', 3], work: ['太陽', 0], money: ['木星', 5], people: ['水星', 2], body: ['月', 1] };
function itemText(i, t, r, d) {
  const I = ITEM;
  if (i === 'western') { const p = r.western.planets.find(p => p.body === HOW[t][0]); return [I.sign[p.sign][t], `${p.body}が${p.sign}`]; }
  if (i === 'birthday') { const s = r.western.planets.find(p => p.body === HOW[t][0]).sign; return [I.sign[s][t], `${HOW[t][0]}が${s}`]; }
  if (i === 'shichu') return [I.nikkan[r.kanshi.nikkan][t], `日干が${r.kanshi.nikkan}`]; if (i === 'shukuyo') return [I.shuku[r.shuku.name][t], r.shuku.name];
  if (i === 'kyusei') return [I.star[r.kyusei.honmei][t], r.kyusei.honmei]; if (i === 'numerology') return [I.life[r.suuhi.lifePath][t], `ライフパス${r.suuhi.lifePath}`]; if (i === 'maya') return [I.seal[r.maya.dreamspell.seal][t], r.maya.dreamspell.seal];
  if (i === 'oracle') return [I.oracle[d[0].name][t], d[0].name]; if (i === 'rune') return [I.rune[d[1].name][t], `いまの石、${d[1].reading}`]; if (i === 'iching') return [I.iching[d.primary.lower][t], d.primary.name];
  const m = d.moon, a = m.voidOfCourse ? 'void' : m.nextAspect?.aspect || 'none'; return [I.horary[a][t], a === 'void' ? '月がボイド' : a === 'none' ? '月に次の角度なし' : `月と${m.nextAspect.planet}の${a}`];
}
// 総合は、はじめの2文だけにして短く読む
const brief = s => s.split(/(?<=。)/).slice(0, 2).join('');
function divine(r, o, k, tp) {
  const i = id, name = item(i).name, one = Read.one[i]; let c, lines, d = null;
  if (r && !o) {
    const v = { western: { 太陽: r.western.planets[0].sign, 月: r.western.planets[1].sign, 上昇: r.western.asc?.sign || '時刻不明' }, shichu: { 命式: ['year', 'month', 'day', 'hour'].map(x => pz(r.kanshi.pillars[x])).join('・'), 主星: r.kanshi.chusei }, shukuyo: { 宿: r.shuku.name, 旧暦: r.shuku.lunarText }, kyusei: { 本命星: r.kyusei.honmei, '2027年の宮': r.kyusei.pal }, numerology: { ライフパス: r.suuhi.lifePath, 誕生日の数: r.suuhi.birthday }, maya: { KIN: `${r.maya.kin} ${r.maya.glyph}`, 音: r.maya.tone }, birthday: { 太陽: r.western.planets[0].sign, 誕生日の数: r.suuhi.birthday, 宿: r.shuku.name } }[i];
    const unsure = !r.timeKnown && { western: '月星座', shichu: '月柱' }[i], hit = unsure && arr(r.uncertain).some(u => u.startsWith(unsure));
    c = card(name, v); lines = [...one(r), hit && `生まれた時刻が分からないから、${unsure}は隣にずれるかもしれない。そこだけ半分で聞いて。`].filter(Boolean);
  } else if (o) {
    const x = Draw.compat(r, o); c = card('ふたりの生まれ', { あなた: x.shuku.a, 相手: x.shuku.b, 関係: x.shuku.type + (x.shuku.distance ? `（${x.shuku.distance}）` : ''), 太陽: `${x.sun.a.sign}と${x.sun.b.sign}` }); lines = one(x);
  } else if (k) { c = card('ニックネームの画数', { 内訳: k.chars.filter(c => c.n).map(c => `${c.c} ${c.n}`).join('、'), 合計: k.total + '画' }); lines = one(k); }
  else if (i === 'horary') {
    const p = PREF.find(p => p[0] === $('hp').value), now = new Date(); d = Draw.horary({ date: now, lat: +p[1], lon: +p[2], tz: 9 });
    c = card('問いを立てた瞬間の空', { 場所: p[0], 時刻: now.toLocaleString('ja-JP', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tokyo' }), 上昇: d.asc.sign, 月: d.moon.sign }); lines = one(d);
  } else { d = i === 'oracle' ? Draw.oracle(1) : i === 'rune' ? Draw.rune(3) : Draw.iching(); c = { html: castHTML({ kind: i, data: d }) }; lines = one(d); }
  const draw = !!d; let panels, note = null;
  if (tp.length) { // 選ばれた項目だけをカードにする
    if (/時刻が分からない/.test(lines.at(-1))) note = lines.pop();
    panels = tp.map(t => { if (t === 'all') return { t: '総合', lines: lines.slice(0, 3).map(brief) }; const [x, from] = itemText(i, t, r, d); return { t: D.topics.find(q => q.id === t).label, from, lines: [x] }; });
  } else panels = lines.map((x, n) => ({ t: (o ? ['ふたりの関係', '太陽の星座', '付き合うヒント'] : ['画数の意味', '受け取り方'])[n], lines: brief(x) }));
  S.casts = [...S.casts, Date.now()].slice(-40); save(); const many = S.casts.filter(t => Date.now() - t < 864e5).length >= 5;
  go(3); result([i === 'name' ? M.nameNote : `${S.name}、${D.before[i]}`, c, note], panels, [many ? pickOne(D.again) : pickOne(D.after)], name);
  if (draw) addNext('もう一度引く', () => divine(null, null, null, tp)); addNext('入力を直す', () => openForm(i));
}

/* ---------- 窓口 ---------- */
const RISK = /死にたい|しにたい|死のう|消えたい|消えてしまいたい|いなくなりたい|自殺|自傷|リスカ|リストカット|首を吊|首吊|飛び降り|殺され|殺したい|殺してやる|殴られ|蹴られ|暴力|虐待|レイプ|性被害|襲われ|ストーカー|オーバードーズ|過量服薬|生きていたくない|生きるのがつら|DV(?!D)/i;
function care(byRisk) {
  $('care').innerHTML = `<p>${byRisk ? 'ひとりで抱えなくていいよ。ここなら、人が話を聞いてくれる。' : 'ひとりで抱えなくていいよ。人の声で話せるところを置いておくね。'}</p><ul>
  <li>いま危険があるとき: <a href="tel:110">110</a>（警察）、<a href="tel:119">119</a>（救急）</li>
  <li>死にたい、消えたい気持ちのとき: よりそいホットライン <a href="tel:0120279338">0120-279-338</a>（24時間）、#いのちSOS <a href="tel:0120061338">0120-061-338</a></li>
  <li>配偶者や恋人からの暴力: DV相談＋ <a href="tel:0120279889">0120-279-889</a>（24時間）</li><li>子どもの虐待: <a href="tel:189">189</a></li>
  <li>日本の外にいるとき: <a href="https://findahelpline.com/" target="_blank" rel="noopener">findahelpline.com</a> で地域の窓口を探せます</li></ul><button type="button" class="sub">とじる</button>`;
  $('care').hidden = false; $('care').querySelector('button').onclick = () => $('care').hidden = true;
}
$('bh').onclick = () => { care(false); $('room').scrollTop = 0; $('care').scrollIntoView({ block: 'nearest' }); };
$('bk').onclick = () => { greet(); go(1); };
$('yb').onclick = () => { view('talk'); greet(); go(1); }; $('yn').onclick = () => { view('talk'); openForm('year'); };
$('wipe').onclick = () => {
  if (!wipeArmed) { wipeArmed = true; $('wipe').textContent = '本当に消す'; $('wm').textContent = 'ニックネームも生年月日も消えます。'; return; }
  S = structuredClone(EMPTY); R = null; $('rep').hidden = true; try { localStorage.removeItem(KEY); localStorage.removeItem(OLD); } catch { } greet(); $('wm').textContent = '消しました。';
};
function greet() { $('hi').textContent = S.name ? M.back(S.name) : M.open; wipeArmed = false; $('wipe').textContent = '記録を消す'; $('wm').textContent = ''; }
function view(v) {
  cur = v; $('talk').hidden = v !== 'talk'; $('year').hidden = v !== 'year'; scrollTo(0, 0);
  if (v === 'year') { $('yi').textContent = M.yearLines.intro;
    const it = Read.y2027(R).items.slice(1).sort((a, b) => b.score - a.score)[0], good = [...R.months].sort((a, b) => b.score - a.score).slice(0, 3).map(m => m.month + '月').join('、');
    xLink($('xy'), xText('おばけのMに2027年を占ってもらった👻', `「${SH.tsuhen[Read.keys(R.years.find(y => y.year === 2027)).t][0]}」の年なんだって。\nいちばん良い運: ${it.name} ${it.score}点\n良い月: ${good}\n今年の漢字: ${Read.plan(R).kanji}`));
    render(); seen.clear(); chap(0); }
}
// 一年鑑定: 章を1つずつ見せ、横に切り替える
const CHAP = [...document.querySelectorAll('#cn button')], secs = CHAP.map(b => $(b.dataset.c)), seen = new Set(); // seen: 読んだ章。未読のタブは太字
function chap(n, dir = 0) {
  CHAP.forEach((b, i) => { b.setAttribute('aria-selected', i === n); secs[i].hidden = i !== n; }); CHAP[n].parentNode.scrollTo({ left: CHAP[n].offsetLeft - 60 });
  secs[n].className = secs[n].className.replace(/ (from[lr])/g, '') + (dir > 0 ? ' fromr' : dir < 0 ? ' froml' : ''); seen.add(n); CHAP.forEach((b, i) => b.classList.toggle('nz', !seen.has(i))); $('pv').hidden = !n; $('nv').hidden = n === secs.length - 1; $('yd').hidden = n !== secs.length - 1;
  if (n) $('pv').textContent = '← ' + CHAP[n - 1].textContent; if (n < secs.length - 1) $('nv').textContent = CHAP[n + 1].textContent + ' →';
  if (dir) { const y = $('rep').getBoundingClientRect().top + scrollY; if (scrollY > y) scrollTo(0, y); }
}
const chNow = () => secs.findIndex(s => !s.hidden), step = d => { const n = chNow() + d; if (secs[n]) chap(n, d); };
CHAP.forEach((b, i) => b.onclick = () => chap(i, i - chNow())); $('pv').onclick = () => step(-1); $('nv').onclick = () => step(1);
async function copy(t, out) { try { await navigator.clipboard.writeText(t); out.textContent = 'コピーしました。'; } catch { out.textContent = 'コピーできませんでした。'; } }
$('copy').onclick = () => {
  const rows = n => n.tagName === 'TABLE' ? [...n.rows].map(r => [...r.cells].map(c => { const k = c.cloneNode(true); k.querySelectorAll('details').forEach(d => d.remove()); return k.textContent.trim().replace(/\s+/g, ' '); }).join('｜')).join('\n') : null;
  const walk = n => rows(n) ?? (/^(P|H2|H3|LI|DT|DD|Q)$/.test(n.tagName) ? n.textContent.trim() : /^(BUTTON|TEXTAREA|LABEL)$/.test(n.tagName) ? '' : [...n.children].map(walk).filter(Boolean).join('\n'));
  copy(['meishiki', 'self', 'common', 'past', 'y2027', 'months', 'next', 'plan'].map(i => walk($(i))).join('\n\n') + '\n\n点数は参考の目安です。大きな判断は占いだけで決めないでください。', $('cm'));
};

/* ---------- 起動 ---------- */
// 幕（うらめしや。……って言うの、やめたんだ。）。触れば飛ばせる
const endOp = () => $('op').classList.add('off');
$('op').addEventListener('animationend', e => { if (e.target === $('op')) endOp(); });
$('op').addEventListener('click', endOp); addEventListener('keydown', endOp);
function boot(d) {
  if (d?.S) endOp(); // 更新による再読み込みでは幕を出さない
  let o = d?.S; for (const k of [KEY, OLD]) if (!o) try { o = JSON.parse(localStorage.getItem(k)); } catch { }
  if (o) Object.keys(EMPTY).forEach(k => { if (o[k] != null) S[k] = o[k]; });
  greet();
  if (d?.cur === 'year' && S.form) try { R = calc(toInput(S.form)); view('year'); } catch { }
  if (d?.id && item(d.id)) openForm(d.id);
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ S, cur, id: scr === 2 ? id : null }));
hot?.ready ? hot.ready(boot) : boot(hot?.data);
}
