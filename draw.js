/*
 * Draw : 引く占い(タロット・オラクル・ルーン・易)と、事実だけを返す計算(画数・相性・ホラリー・今日の暦)。
 *
 * 抽選は crypto.getRandomValues(棄却法で偏りなし)+ Fisher-Yates。結果の調整は一切しない。
 * 各抽選関数は rng(0以上1未満を返す関数)を差し替えられる(テスト用)。
 * horary / now はグローバル Astronomy (astronomy-engine UMD) が必要。node では require する。
 */
(function (root) {
  'use strict';

  /* ── 乱数 ─────────────────────────────── */
  var cryptoObj = root.crypto || (typeof require === 'function' ? require('crypto').webcrypto : null);

  // まとめて取得して順に使う(1値ずつ呼ぶより軽い)
  var pool = new Uint32Array(1024), used = pool.length;
  function next32() {
    if (used === pool.length) { cryptoObj.getRandomValues(pool); used = 0; }
    return pool[used++];
  }

  /** 0〜n-1 の整数。端数の出る範囲は捨てて引き直す(剰余の偏りを防ぐ) */
  function randInt(n, rng) {
    if (rng) return Math.floor(rng() * n);
    var limit = 4294967296 - (4294967296 % n), v;
    do { v = next32(); } while (v >= limit);
    return v % n;
  }

  function shuffle(list, rng) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = randInt(i + 1, rng);
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function mod(a, n) { return ((a % n) + n) % n; }

  /* ── タロット ──────────────────────────── */
  // [名前, 英名, 正位置, 逆位置]  番号はウェイト版(RWS)
  var MAJOR = [
    ['愚者', 'The Fool', '始まり・自由・素直な冒険', '無謀・軽率・踏み出せない'],
    ['魔術師', 'The Magician', '創造・意志・手段が揃う', '空回り・ごまかし・力の出し惜しみ'],
    ['女教皇', 'The High Priestess', '直感・静けさ・秘めた知恵', '神経質・秘密・直感の無視'],
    ['女帝', 'The Empress', '豊かさ・愛情・実り', '過保護・怠惰・停滞'],
    ['皇帝', 'The Emperor', '安定・責任・統率', '支配的・頑固・力不足'],
    ['教皇', 'The Hierophant', '信頼・教え・伝統', '形式だけ・束縛・独りよがり'],
    ['恋人', 'The Lovers', '調和・心からの選択・結びつき', '迷い・不一致・誘惑'],
    ['戦車', 'The Chariot', '前進・勝利・手綱を握る', '暴走・挫折・方向の見失い'],
    ['力', 'Strength', '忍耐・勇気・優しい強さ', '自信喪失・甘え・衝動'],
    ['隠者', 'The Hermit', '内省・探求・一人の時間', '孤立・閉じこもり・疑い深さ'],
    ['運命の輪', 'Wheel of Fortune', '転機・好機・巡り合わせ', 'すれ違い・停滞・流れの悪さ'],
    ['正義', 'Justice', '公平・均衡・誠実な判断', '不公平・偏り・言い逃れ'],
    ['吊るされた男', 'The Hanged Man', '保留・視点の転換・献身', '徒労・我慢のしすぎ・停滞'],
    ['死神', 'Death', '終わりと再生・区切り・変容', '引きずる・変化への抵抗・停滞'],
    ['節制', 'Temperance', '調和・中庸・ゆるやかな交流', '不均衡・浪費・噛み合わない'],
    ['悪魔', 'The Devil', '執着・誘惑・依存', '解放・断ち切る・目が覚める'],
    ['塔', 'The Tower', '急な崩壊・衝撃・真実の露呈', 'くすぶる不安・先延ばし・余波'],
    ['星', 'The Star', '希望・癒し・ひらめき', '失望・理想倒れ・自信のなさ'],
    ['月', 'The Moon', '不安・曖昧さ・無意識', '霧が晴れる・誤解がとける・真相が見える'],
    ['太陽', 'The Sun', '成功・喜び・明朗', '陰り・空元気・延期'],
    ['審判', 'Judgement', '復活・目覚め・決断の時', '後悔・決められない・自己否定'],
    ['世界', 'The World', '完成・達成・満ち足りる', '未完成・中途半端・足踏み']
  ];

  var SUITS = [['ワンド', 'Wands'], ['カップ', 'Cups'], ['ソード', 'Swords'], ['ペンタクル', 'Pentacles']];
  var RANKS = ['エース', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'ペイジ', 'ナイト', 'クイーン', 'キング'];
  // [正位置, 逆位置] を RANKS の順に
  var MINOR = [
    [ // ワンド
      ['始まりの情熱・意欲・創造', '出鼻をくじかれる・空回り・延期'],
      ['展望・計画・次の一手', '迷い・視野の狭さ・予想外'],
      ['発展・見通し・船出', '遅れ・期待外れ・準備不足'],
      ['祝福・安らぎ・節目の喜び', '落ち着かない・内輪の不和・喜びの延期'],
      ['競争・衝突・切磋琢磨', '争いの収束・内なる葛藤・回避'],
      ['勝利・称賛・凱旋', '不安な優位・評価の遅れ・慢心'],
      ['奮闘・守り抜く・優位を保つ', '押し切られる・疲弊・自信の揺らぎ'],
      ['急展開・知らせ・スピード', '停滞・行き違い・焦り'],
      ['警戒・粘り・備え', '疑心暗鬼・消耗・頑なさ'],
      ['重荷・責任過多・踏ん張り', '荷を下ろす・放り出す・限界'],
      ['好奇心・良い知らせ・挑戦の芽', '飽きっぽい・悪い知らせ・未熟'],
      ['行動力・熱意・移動', '短気・中断・勢い任せ'],
      ['明るさ・自信・面倒見', '嫉妬・わがまま・気分屋'],
      ['決断力・指導力・大きな視野', '独断・強引・短慮']
    ],
    [ // カップ
      ['愛の芽生え・満たされる心・感受性', '空虚・心の閉鎖・感情の漏れ'],
      ['相互理解・結びつき・対等な好意', 'すれ違い・不和・釣り合わない'],
      ['友情・祝杯・分かち合い', '馴れ合い・仲間外れ・行き過ぎ'],
      ['倦怠・物足りなさ・内省', '新しい関心・目覚め・行動再開'],
      ['喪失感・後悔・残るものがある', '立ち直り・再会・受け入れ'],
      ['懐かしさ・思い出・素朴な優しさ', '過去への固執・区切り・未来へ向かう'],
      ['夢想・選択肢の多さ・幻', '現実を見る・目標が絞れる・決断'],
      ['立ち去る・見切り・次を探す', '未練・引き返す・迷い'],
      ['願いの成就・満足・楽しみ', '自己満足・欲張り・物足りなさ'],
      ['家庭的な幸せ・調和・安心', '不協和・形だけの円満・心の距離'],
      ['ときめき・優しい知らせ・想像力', '甘え・気まぐれ・傷つきやすさ'],
      ['申し出・ロマンチック・接近', '口先だけ・期待外れ・気移り'],
      ['共感・包容・深い情', '情に溺れる・依存・不安定'],
      ['寛大・穏やかな包容力・成熟', '本心を隠す・感情の乱れ・ずるさ']
    ],
    [ // ソード
      ['明晰さ・決断・突破', '強引・混乱・言葉の刃'],
      ['保留・均衡・心を閉ざす', '均衡の崩れ・情報過多・本音が出る'],
      ['心の痛み・別れ・つらい真実', '回復の途中・引きずる痛み・混乱'],
      ['休息・静養・立て直し', '活動再開・休み不足・焦り'],
      ['後味の悪い勝利・対立・利己', '和解の兆し・悔い・遺恨'],
      ['移動・距離を置く・回復への船出', '足止め・逃げられない・再燃'],
      ['策略・こっそり動く・抜け道', '露見・反省・正直になる'],
      ['身動きできない・思い込みの檻', '解放・視界が開ける・一歩出る'],
      ['不眠の悩み・自責・心配', '不安が和らぐ・打ち明ける・深い疑い'],
      ['どん底・終局・限界', '底打ち・再起・長引く痛み'],
      ['観察・警戒・情報収集', '詮索・噂・準備不足'],
      ['猛進・率直・素早い判断', '攻撃的・無謀・空回り'],
      ['聡明・自立・はっきりした線引き', '冷淡・辛辣・心の壁'],
      ['理性・公正な裁き・専門性', '冷酷・独善・権威の乱用']
    ],
    [ // ペンタクル
      ['実りの種・現実的な好機・豊かさ', '機会を逃す・金銭の不安・欲'],
      ['やりくり・柔軟さ・両立', '手一杯・不安定・浪費'],
      ['協力・技術の評価・共同作業', '評価されない・連携不足・手抜き'],
      ['堅実・守り・所有', 'けち・執着・手放せない'],
      ['困窮・孤立感・寒い時期', '持ち直し・支援に気づく・回復の兆し'],
      ['分かち合い・援助・公平な授受', '不公平・見返り目当て・貸し借り'],
      ['育つのを待つ・見直し・途中経過', '焦り・徒労・先行き不安'],
      ['修練・地道・職人気質', '飽き・雑な仕事・向上心の低下'],
      ['自立した豊かさ・洗練・実り', '依存・見栄・足元の不安'],
      ['継承・家の安定・長く続く富', '身内の揉め事・しがらみ・損失'],
      ['勤勉・学び・堅い知らせ', '非現実的・怠け・浪費'],
      ['着実・忍耐・責任感', '停滞・慎重すぎ・融通がきかない'],
      ['面倒見・生活力・落ち着き', '不安からの過保護・金銭不安・疎か'],
      ['成功・経済力・頼れる', '拝金・頑迷・損失']
    ]
  ];

  function buildDeck(majorOnly) {
    var deck = MAJOR.map(function (c, i) {
      return { name: c[0], roman: c[1], number: i, arcana: '大アルカナ', suit: null, rank: null, up: c[2], rev: c[3] };
    });
    if (majorOnly) return deck;
    SUITS.forEach(function (s, si) {
      RANKS.forEach(function (r, ri) {
        deck.push({ name: s[0] + 'の' + r, roman: s[1], number: ri + 1, arcana: '小アルカナ', suit: s[0], rank: r, up: MINOR[si][ri][0], rev: MINOR[si][ri][1] });
      });
    });
    return deck;
  }

  var SPREADS = {
    one: ['ワンオラクル', [['今の答え', '問いに対する今の象徴']]],
    three: ['スリーカード', [['過去', 'ここまでの流れ'], ['現在', '今の状況'], ['未来', 'このまま進んだ先の傾向']]],
    hexagram: ['ヘキサグラム', [['過去', 'これまでの経緯'], ['現在', '今の状況'], ['未来', '今後の流れ'], ['対策', '取れる手立て'], ['周囲', '周りの人や環境'], ['本音', '心の奥の望み'], ['結果', '全体のまとまり']]],
    celtic: ['ケルト十字', [['現状', '今置かれている状況'], ['障害・影響', '現状に交差する力'], ['顕在意識', '目指していること'], ['潜在意識', '根にある思い'], ['過去', '過ぎつつある出来事'], ['近い未来', 'これから現れる流れ'], ['自分の立場', '自分の姿勢'], ['周囲の環境', '他者や状況の影響'], ['願いと恐れ', '期待と不安'], ['最終結果', 'このまま進んだ先の傾向']]],
    love: ['恋愛スプレッド', [['あなたの気持ち', '自分の心の状態'], ['相手の気持ちの象徴', '事実ではなく象徴としての相手像'], ['二人の今', '現在の関係'], ['妨げ', '進展をはばむもの'], ['鍵', '手がかりになること'], ['このまま進んだ先', '今の流れが続いた場合の傾向']]],
    choice: ['選択肢比較', [['今の状況', '選ぶ前の現在地'], ['Aを選ぶ流れ', 'Aを選んだ場合の過程'], ['Bを選ぶ流れ', 'Bを選んだ場合の過程'], ['Aの先', 'Aの行き着く傾向'], ['Bの先', 'Bの行き着く傾向']]]
  };

  /**
   * picks: 切り混ぜた山の「何枚目」(1始まり)を本人が選んだ番号の配列。
   * 範囲外・重複は無視し、足りない分は残りから無作為に補う。
   */
  function tarot(opts) {
    opts = opts || {};
    var id = opts.spread || 'one';
    if (!Object.prototype.hasOwnProperty.call(SPREADS, id)) throw new Error('対応していないスプレッドです。');
    var rng = opts.rng;
    var deck = shuffle(buildDeck(!!opts.majorOnly), rng).map(function (c) {
      return { card: c, reversed: randInt(2, rng) === 1 };
    });
    var positions = SPREADS[id][1];
    var chosen = [];
    (Array.isArray(opts.picks) ? opts.picks : []).forEach(function (n) {
      if (Number.isInteger(n) && n >= 1 && n <= deck.length && chosen.indexOf(n - 1) < 0 && chosen.length < positions.length) chosen.push(n - 1);
    });
    var picked = chosen.length;
    var rest = [];
    for (var i = 0; i < deck.length; i++) if (chosen.indexOf(i) < 0) rest.push(i);
    var indexes = chosen.concat(shuffle(rest, rng).slice(0, positions.length - picked));

    return {
      spread: id,
      spreadName: SPREADS[id][0],
      method: picked ? '本人が選んだ位置' : '無作為抽選',
      cards: indexes.map(function (di, i) {
        var d = deck[di], c = d.card;
        return {
          pos: positions[i][0], posMeaning: positions[i][1],
          name: c.name, roman: c.roman, number: c.number, arcana: c.arcana, suit: c.suit, rank: c.rank,
          reversed: d.reversed, keywords: d.reversed ? c.rev : c.up,
          chosen: i < picked
        };
      })
    };
  }

  /* ── オラクル(このアプリのオリジナル36枚) ───────── */
  var ORACLE = [
    ['湯気', '温かいうちにしか見えないものがあるよ。今の気持ちも、冷める前に一度眺めてみて。'],
    ['縁の下', '支えている側は、目立たないぶん疲れに気づかれにくいんだ。きみ自身も含めてね。'],
    ['置き手紙', '直接は言えないことが、どこかに残っているよ。読むかどうかは、急がなくて大丈夫。'],
    ['忘れ傘', '置いてきたのは、もう要らないからかな。急いでいたからかな。'],
    ['干し柿', '渋さは、時間で抜けることがあるよ。抜けないものも、もちろんあるけどね。'],
    ['こたつ', '居心地がよくて、出られない場所があるみたい。悪いことじゃないけど、外は一度見ておいて。'],
    ['風鈴', '小さな音で、風向きが変わったと分かることがあるよ。'],
    ['ざる', 'こぼれていくものと、手元に残るもの。残ったほうが、たぶん大事なものだよ。'],
    ['雨戸', '閉めておきたい日もあるよね。いつ開けるかは、自分で決めていいよ。'],
    ['衣替え', '今の季節に合わないものを、まだ着ていないかな。'],
    ['急須', '出がらしになるまで頑張っていないかな。葉を替えるのも、手順のうちだよ。'],
    ['踏み台', 'あと少しで届くものがあるよ。背伸びより、足場を探すほうが安全だよ。'],
    ['結露', '内と外の温度差は、水滴になって出てくるんだ。どこかで無理をしていないかな。'],
    ['絆創膏', '手当ては小さくていいよ。ただ、深い傷には足りないこともあるからね。'],
    ['切手', '送る用意はできていて、あとは宛先を決めるだけかも。出さないのも、ひとつの選び方だよ。'],
    ['土鍋', '火を止めたあとも、しばらく熱は残るよ。結論は、もう少し待ってもいいかも。'],
    ['ほうき', '全部じゃなくていいよ。目につく一角だけ掃くと、次が見えてくるよ。'],
    ['合鍵', '信じて渡したもの、預かったもの。その重さを確かめるときかも。'],
    ['梅仕事', '手間をかけた分が、すぐ味になるとは限らないんだ。それでも、漬けた事実は残るよ。'],
    ['夕刊', '知らせは、少し遅れて届くことがあるよ。今ある情報が全部じゃなさそう。'],
    ['毛玉', '使い込んだ証でもあるし、気になりだすと止まらないものでもあるよね。'],
    ['縁側', '中でも外でもない場所で、決めずにいる時間。それも、過ごし方のひとつだよ。'],
    ['蚊帳', '守ってくれるものは、少し隔てるものでもあるんだ。'],
    ['針と糸', '直せるほつれと、替えどきの布があるよ。見分けられるのは、触っている本人だよ。'],
    ['つくしんぼ', '気づかないうちに、足元で何か始まっているよ。踏まないように、そっと下を見てみて。'],
    ['目覚まし時計', '分かっているのに止めてしまう合図があるみたい。責めるほどのことじゃないけどね。'],
    ['お裾分け', '余っているから渡すのか、足りないのに渡すのか。足りないほうなら、少し立ち止まってね。'],
    ['ぬか床', '毎日少し手を入れるものは、放っておくと正直に変わるよ。'],
    ['表札', '外に見せている名前と、家の中での呼ばれ方。悩んでいるのは、どっちの自分かな。'],
    ['灯油缶', '残りの量は、持ち上げてみないと分からないんだ。気力も同じだよ。'],
    ['手ぬぐい', '使うほど柔らかくなるものがあるよ。慣れるまでごわつくのは、普通のことだよ。'],
    ['押し入れ', 'しまっただけで、片づいた気になっているものがひとつありそう。'],
    ['朝顔の支柱', '伸びる向きは本人しだいだけど、つかまる所があると楽になるよ。'],
    ['回覧板', '一人で抱えなくていい話が混じっているよ。次に回せる人はいるかな。'],
    ['落ち葉焚き', '手放すと決めたものの煙は、少し目にしみるよね。'],
    ['常夜灯', '全部を照らさなくても、足元が分かれば歩けるよ。']
  ];

  function oracle(n, rng) {
    n = n === undefined ? 1 : n;
    if (n !== 1 && n !== 2 && n !== 3) throw new Error('オラクルは1〜3枚で引けます。');
    return shuffle(ORACLE, rng).slice(0, n).map(function (c) { return { name: c[0], message: c[1] }; });
  }

  /* ── ルーン(エルダー・フサルク24文字。白紙は含めない) ───── */
  // [字, 名称, 読み, 正位置, 逆位置 | null = 上下の区別なし]
  var RUNES = [
    ['ᚠ', 'Fehu', 'フェフ', '財産・成果・巡る豊かさ', '損失・浪費・停滞'],
    ['ᚢ', 'Uruz', 'ウルズ', '活力・野生の強さ・突破', '力不足・好機を逃す・乱暴'],
    ['ᚦ', 'Thurisaz', 'スリサズ', '棘・防御・門の前で考える', '軽率・反発・傷つける'],
    ['ᚨ', 'Ansuz', 'アンスズ', '言葉・知らせ・助言', '誤解・口車・聞き違い'],
    ['ᚱ', 'Raidho', 'ライゾ', '旅・移動・正しい道筋', '遅延・予定の乱れ・遠回り'],
    ['ᚲ', 'Kenaz', 'ケナズ', '灯火・理解・技', '見えない・熱が冷める・混乱'],
    ['ᚷ', 'Gebo', 'ゲボ', '贈り物・対等な交換・縁', null],
    ['ᚹ', 'Wunjo', 'ウンジョ', '喜び・調和・仲間', '不満・空回り・孤立'],
    ['ᚺ', 'Hagalaz', 'ハガラズ', '雹・避けがたい乱れ・仕切り直し', null],
    ['ᚾ', 'Nauthiz', 'ナウシズ', '欠乏・忍耐・必要を知る', null],
    ['ᛁ', 'Isa', 'イサ', '氷・停止・静観', null],
    ['ᛃ', 'Jera', 'イェラ', '収穫・巡り・時間をかけた報い', null],
    ['ᛇ', 'Eihwaz', 'エイワズ', '櫟の木・持久・転換を耐える', null],
    ['ᛈ', 'Perthro', 'パースロ', '秘密・偶然・未知の賽', '停滞した秘密・期待外れ・裏目'],
    ['ᛉ', 'Algiz', 'アルギズ', '守護・警戒・助け', '無防備・油断・遠ざける'],
    ['ᛊ', 'Sowilo', 'ソウィロ', '太陽・成功・活力', null],
    ['ᛏ', 'Tiwaz', 'ティワズ', '正義・勝利・覚悟', '弱気・不公正・敗北感'],
    ['ᛒ', 'Berkano', 'ベルカナ', '白樺・誕生・育む', '成長の停滞・家の心配・焦り'],
    ['ᛖ', 'Ehwaz', 'エワズ', '馬・協力・前進', '不一致・足並みの乱れ・不信'],
    ['ᛗ', 'Mannaz', 'マンナズ', '人・自己理解・支え合い', '自己欺瞞・孤独・対立'],
    ['ᛚ', 'Laguz', 'ラグズ', '水・直感・流れに乗る', '感情の濁り・迷い・流される'],
    ['ᛜ', 'Ingwaz', 'イングズ', '種・内なる充実・区切り', null],
    ['ᛞ', 'Dagaz', 'ダガズ', '夜明け・転換・明るさ', null],
    ['ᛟ', 'Othala', 'オシラ', '故郷・継承・居場所', 'しがらみ・排除・家の問題']
  ];

  function rune(n, rng) {
    n = n === undefined ? 1 : n;
    if (n !== 1 && n !== 3) throw new Error('ルーンは1個か3個で引けます。');
    return shuffle(RUNES, rng).slice(0, n).map(function (r) {
      var reversible = r[4] !== null;
      var reversed = reversible && randInt(2, rng) === 1;
      return { glyph: r[0], name: r[1], reading: r[2], reversible: reversible, reversed: reversed, keywords: reversed ? r[4] : r[3] };
    });
  }

  /* ── 易 ───────────────────────────────── */
  // 三爻は下から。1=陽 0=陰
  var TRIGRAMS = {
    天: { name: '乾', bits: '111' }, 沢: { name: '兌', bits: '110' }, 火: { name: '離', bits: '101' }, 雷: { name: '震', bits: '100' },
    風: { name: '巽', bits: '011' }, 水: { name: '坎', bits: '010' }, 山: { name: '艮', bits: '001' }, 地: { name: '坤', bits: '000' }
  };
  // King Wen 順の [卦名, 卦意, 解説]
  var HEXAGRAMS = [
    ['乾為天', '剛健', '勢いは十分だけど、昇りすぎには注意がいる時だよ。'],
    ['坤為地', '受容', '先に立つより、受けとめて支えることで形になる時だよ。'],
    ['水雷屯', '産みの苦しみ', '始まりは難儀しやすいから、急がず足場を固める時だよ。'],
    ['山水蒙', '蒙を啓く', 'まだ見通しが暗く、素直に教わることが助けになる時だよ。'],
    ['水天需', '待つ', '力はあっても時が来るまで、養いながら待つといいよ。'],
    ['天水訟', '争い', '言い分がぶつかりやすく、押し通すより引き際が大事だよ。'],
    ['地水師', '統率', '集団で事に当たるには、筋の通ったまとめ役と規律が要るよ。'],
    ['水地比', '親しむ', '人と寄り添うことが吉で、迷いすぎると機を逃すよ。'],
    ['風天小畜', '小さく蓄える', '少し足止めされるから、小さく整えながら機を待とう。'],
    ['天沢履', '礼を踏む', '危うい場でも、礼と慎みがあれば進めるよ。'],
    ['地天泰', '安泰', '上下がよく通じ合うけど、安定に甘えないでね。'],
    ['天地否', '閉塞', '気持ちが通じにくい時で、無理に開けず身を守ろう。'],
    ['天火同人', '協同', '開かれた場で志を同じくする人と組むといいよ。'],
    ['火天大有', '大いに持つ', '恵まれる時ほど、おごらず分かち合うといいよ。'],
    ['地山謙', '謙虚', '控えめに実を積む姿勢が、最後まで通るよ。'],
    ['雷地予', '喜びと備え', '気分が弾む時だからこそ、準備を怠らないでね。'],
    ['沢雷随', '従う', '流れや人に合わせつつ、従う相手は選ぼう。'],
    ['山風蠱', '立て直し', '放っておいた傷みに手を入れる時だよ。'],
    ['地沢臨', '臨む', '伸びていく勢いがあるけど、長くは続かない前提で丁寧にね。'],
    ['風地観', '観る', '動く前に、全体と自分をよく眺める時だよ。'],
    ['火雷噬嗑', '噛み砕く', '間に挟まる障りは、はっきり対処すると通るよ。'],
    ['山火賁', '飾る', '見た目を整えるのはいいけど、中身も確かめたいね。'],
    ['山地剥', '剥がれ落ちる', '崩れやすい時で、攻めずに守りを固めよう。'],
    ['地雷復', '回復', '一度離れたものが戻り始めるけど、歩みはゆっくりだよ。'],
    ['天雷无妄', '作為なし', '下心なく自然に任せ、欲張らないといいよ。'],
    ['山天大畜', '大きく蓄える', '力をためて学ぶほど、後で大きく使えるよ。'],
    ['山雷頤', '養う', '何を口にし、何を言うかで自分が養われるよ。'],
    ['沢風大過', '過重', '荷が重すぎるから、支えを足すか配分を変える時だよ。'],
    ['坎為水', '重なる難', '困難が続くけど、誠実さを失わず一歩ずつ渡ろう。'],
    ['離為火', '明らかに付く', '明るさは何に寄り添うかで決まるから、拠り所を選ぼう。'],
    ['沢山咸', '感応', '心が自然に響き合う時で、素直な関わりが通じるよ。'],
    ['雷風恒', '持続', '目新しさより、続けてきた形を保つといいよ。'],
    ['天山遯', '退く', '引くことが負けじゃなく、距離を取るのが賢い時だよ。'],
    ['雷天大壮', '盛んな力', '勢いが強いぶん、力任せにしないでね。'],
    ['火地晋', '進む', '日が昇るように認められやすく、素直に前へ出よう。'],
    ['地火明夷', '明かりを隠す', '理解されにくい時は、力を内にしまって耐えよう。'],
    ['風火家人', '家の和', '身近な役割と言葉を整えることが土台になるよ。'],
    ['火沢睽', '背き合う', '考えの違いが目立つけど、小さなことなら歩み寄れるよ。'],
    ['水山蹇', '足止め', '前が険しいから、立ち止まり助けを求める時だよ。'],
    ['雷水解', '解ける', 'こわばりがほどける時で、済むことは早めに済ませよう。'],
    ['山沢損', '減らして益す', '少し手放すことが、後の実りにつながるよ。'],
    ['風雷益', '増し加える', '追い風があり、いいと思う改善に動ける時だよ。'],
    ['沢天夬', '決する', '決断の時だけど、感情に任せず公然と筋を通そう。'],
    ['天風姤', '出会い', '思いがけない出会いがあるけど、のめり込む前に見極めよう。'],
    ['沢地萃', '集まる', '人や物が集まるから、中心と備えを決めよう。'],
    ['地風升', '昇る', '芽が伸びるように、地道に積めば上がっていくよ。'],
    ['沢水困', '困窮', '思うように通じない時で、言葉より心構えが支えになるよ。'],
    ['水風井', '井戸', '変わらない源を手入れすれば、人も自分も潤うよ。'],
    ['沢火革', '改める', '時機と信頼が整えば、思いきった改めが通るよ。'],
    ['火風鼎', '鼎(かなえ)', '素材を煮て新しくするように、体制が整う時だよ。'],
    ['震為雷', '震動', '驚くことがあっても、落ち着けば大事は守れるよ。'],
    ['艮為山', '止まる', '動かず止まるべきところで止まるといいよ。'],
    ['風山漸', '漸進', '順序を踏んでゆっくり進むほど確かになるよ。'],
    ['雷沢帰妹', '順序の乱れ', '気持ちが先走りやすく、立場と手順を確かめたいね。'],
    ['雷火豊', '豊大', '盛りの時だけど、陰りの始まりにも目を配ろう。'],
    ['火山旅', '旅', '仮の居場所では、控えめで身軽に振る舞うといいよ。'],
    ['巽為風', '入りこむ', '風のように柔らかく、繰り返し働きかけると通るよ。'],
    ['兌為沢', '悦び', '楽しい語らいが力になるけど、口当たりのよさに流されないでね。'],
    ['風水渙', '散らす', '固まったわだかまりが散り、仕切り直せるよ。'],
    ['水沢節', '節度', 'ほどよい区切りが要るけど、厳しすぎる制限は続かないよ。'],
    ['風沢中孚', '真心', '内の誠実さが、相手に伝わる鍵になるよ。'],
    ['雷山小過', '少し過ぎる', '大きく出ず、控えめ寄りに小さなことをしよう。'],
    ['水火既済', '完成', '一度整った後ほど、崩れないよう気を配ろう。'],
    ['火水未済', '未完成', 'まだ渡りきっていないから、最後まで慎重にね。']
  ];

  function trigramsOfName(name) {
    // 純卦は「○為△」、それ以外は先頭2文字が上卦・下卦の象
    return name[1] === '為' ? [name[2], name[2]] : [name[0], name[1]];
  }
  var HEX_BY_BITS = {};
  var HEX_LIST = HEXAGRAMS.map(function (h, i) {
    var t = trigramsOfName(h[0]);
    var up = TRIGRAMS[t[0]], low = TRIGRAMS[t[1]];
    var hex = {
      num: i + 1, name: h[0],
      upper: up.name + '(' + t[0] + ')', lower: low.name + '(' + t[1] + ')',
      keyword: h[1], judgement: h[2], bits: low.bits + up.bits
    };
    HEX_BY_BITS[hex.bits] = hex;
    return hex;
  });

  /** bits は下の爻から順の6文字(1=陽, 0=陰) */
  function hexagram(bits) {
    var h = HEX_BY_BITS[bits];
    return h ? Object.assign({}, h) : null;
  }

  /** 6爻(下から。6=老陰 7=少陽 8=少陰 9=老陽)から卦を組み立てる */
  function fromLines(lines) {
    var changing = [];
    lines.forEach(function (v, i) { if (v === 6 || v === 9) changing.push(i + 1); });
    var bits = lines.map(function (v) { return v % 2; }).join('');
    var next = lines.map(function (v) { return v === 6 ? 1 : v === 9 ? 0 : v % 2; }).join('');
    return { method: '三枚の硬貨(擲銭法)', lines: lines.slice(), primary: hexagram(bits), changing: changing, resulting: changing.length ? hexagram(next) : null };
  }

  function iching(rng) {
    var lines = [];
    for (var i = 0; i < 6; i++) {
      var sum = 0;
      for (var c = 0; c < 3; c++) sum += 2 + randInt(2, rng); // 裏=2 表=3
      lines.push(sum);
    }
    return fromLines(lines);
  }

  /* ── 姓名(ニックネーム)の画数 ─────────────── */
  function table(chars, counts) {
    var out = {};
    chars.split('').forEach(function (c, i) { out[c] = Number(counts[i]); });
    return out;
  }
  var STROKES = Object.assign(
    table('あいうえおかきくけこさしすせそたちつてと', '32223' + '34132' + '31231' + '42112'),
    table('なにぬねのはひふへほまみむめもやゆよ', '43221' + '31414' + '32323' + '322'),
    table('らりるれろわゐゑをん', '22121' + '21131'),
    table('アイウエオカキクケコサシスセソタチツテト', '22333' + '23232' + '33222' + '33332'),
    table('ナニヌネノハヒフヘホマミムメモヤユヨ', '22241' + '22114' + '23223' + '223'),
    table('ラリルレロワヰヱヲン', '22213' + '24332'),
    table('ABCDEFGHIJKLMNOPQRSTUVWXYZ', '33124323323243' + '122312124233'),
    table('abcdefghijklmnopqrstuvwxyz', '22121222223132' + '122212224223'),
    { ー: 1 }
  );
  var SMALL = table('', '');
  'ぁあ ぃい ぅう ぇえ ぉお っつ ゃや ゅゆ ょよ ゎわ ァア ィイ ゥウ ェエ ォオ ッツ ャヤ ュユ ョヨ ヮワ ヵカ ヶケ ゕか ゖけ'.split(' ').forEach(function (p) { SMALL[p[0]] = p[1]; });

  // 1〜81画。流派により吉凶は異なる
  var FORTUNE_TEXT = (
    '大吉 物事の始まりの運|凶 迷いと分離の相|大吉 明るく伸びる運|凶 苦労と停滞の相|大吉 福徳が円満|大吉 安定と人徳|吉 独立独歩の強さ|吉 根気で道が開く|凶 浮き沈みが大きい|凶 空回りしやすい|' +
    '大吉 順調に立て直す|凶 力不足になりがち|大吉 才知と愛嬌|凶 孤独を抱えやすい|大吉 人望と福寿|大吉 引き立てに恵まれる|吉 意志を貫く力|吉 突破する行動力|凶 才能と波乱が同居|凶 挫折しやすい相|' +
    '大吉 先頭に立つ器|凶 途中で息切れ|大吉 勢いよく昇る|大吉 蓄えと繁栄|吉 個性が光る|凶 波乱の英雄運|凶 摩擦を招きやすい|凶 離別と苦労の相|吉 知略で成功|半吉 浮沈の分かれ道|' +
    '大吉 温厚なまとめ役|大吉 好機をつかむ|大吉 朝日の勢い|凶 破綻に要注意|吉 穏やかな技芸運|凶 世話焼きで苦労|大吉 誠実で信頼が厚い|半吉 芸術に向く才|吉 苦労の後に栄える|凶 投機心に要注意|' +
    '大吉 実力と人望|凶 器用貧乏になりがち|凶 散財しやすい|凶 逆境が続きやすい|大吉 順風に進む運|凶 苦労が実りにくい|大吉 花開き実を結ぶ|大吉 相談役の人徳|半吉 吉と凶が交差|半吉 成功と失敗が半々|' +
    '半吉 盛衰のある運|大吉 先を読む力|半吉 内に苦労あり|凶 障害が多い相|半吉 外は吉で内は難|凶 気力が続きにくい|吉 試練の後に繁栄|半吉 晩年に落ち着く|凶 忍耐が切れやすい|凶 方針が定まりにくい|' +
    '吉 名声と実利の運|凶 信用を損ねやすい|大吉 万事が順調|凶 浮き沈みと離散|大吉 長寿と福運|凶 内外の不和の相|大吉 道が開ける運|吉 工夫と堅実さ|凶 不安定になりがち|凶 寂しさを抱えやすい|' +
    '半吉 実行力が鍵の運|半吉 前は吉で後は難|吉 穏やかな幸せ|凶 無気力に要注意|吉 守りに徹して吉|凶 離れ離れの相|半吉 前後半で変わる運|半吉 中年まで盛運|凶 心が揺れやすい|凶 波乱の多い相|大吉 一巡して盛運'
  ).split('|').map(function (s) { var p = s.split(' '); return { grade: p[0], keyword: p[1] }; });

  function fortune(total) {
    var f = FORTUNE_TEXT[total - 1];
    return f ? { number: total, grade: f.grade, keyword: f.keyword, note: '良い悪いの分け方は、流派によって違うよ。' } : null;
  }

  /** 1文字の画数。分からなければ null */
  function strokeOf(c) {
    var parts = c.normalize('NFD'); // 濁点・半濁点を分離
    var base = SMALL[parts[0]] || parts[0];
    if (!Object.prototype.hasOwnProperty.call(STROKES, base)) return null;
    var n = STROKES[base];
    for (var i = 1; i < parts.length; i++) {
      if (parts[i] === '\u3099') n += 2;
      else if (parts[i] === '\u309A') n += 1;
      else return null;
    }
    return n;
  }

  /** overrides: {漢字: 画数}。分からない文字は推測せず unknown に入れる */
  function nameStrokes(nick, overrides) {
    var chars = [], unknown = [], total = 0;
    Array.from(String(nick || '').normalize('NFC')).forEach(function (raw) {
      if (/\s/.test(raw)) return;
      // 全角英字・半角カナは通常の字形にそろえる(漢字は変換しない)
      var c = /[\uFF00-\uFFEF]/.test(raw) ? raw.normalize('NFKC') : raw;
      if ((c === '\u3099' || c === '\u309A') && chars.length) { // 半角の濁点は直前の字に付ける
        var prev = chars[chars.length - 1];
        var add = c === '\u3099' ? 2 : 1;
        if (prev.n !== null) { prev.n += add; total += add; }
        prev.c = (prev.c + c).normalize('NFC');
        return;
      }
      var n = overrides && Object.prototype.hasOwnProperty.call(overrides, raw) ? overrides[raw] : strokeOf(c);
      if (!(Number.isInteger(n) && n > 0)) n = null;
      chars.push({ c: c, n: n });
      if (n === null) unknown.push(c); else total += n;
    });
    return { chars: chars, total: total, unknown: unknown, fortune: unknown.length ? null : fortune(total) };
  }

  /* ── 相性(Reki.compute の結果2つから事実だけを出す) ────── */
  var SHUKU = '角亢氐房心尾箕斗女虚危室壁奎婁胃昴畢觜参井鬼柳星張翼軫';
  var SANKU = ['栄', '衰', '安', '危', '成', '壊', '友', '親'];
  var PAIR = { 命: '命', 栄: '栄親', 親: '栄親', 友: '友衰', 衰: '友衰', 安: '安壊', 壊: '安壊', 危: '危成', 成: '危成', 業: '業胎', 胎: '業胎' };
  var KAN = '甲乙丙丁戊己庚辛壬癸';
  var SHI = '子丑寅卯辰巳午未申酉戌亥';
  var ELEMENTS = ['木', '火', '土', '金', '水'];
  var SIGNS = ['牡羊座', '牡牛座', '双子座', '蟹座', '獅子座', '乙女座', '天秤座', '蠍座', '射手座', '山羊座', '水瓶座', '魚座'];
  var SIGN_ELEMENTS = ['火', '地', '風', '水'];
  var NATAL_ASPECTS = [['合', 0, 8], ['セクスタイル', 60, 4], ['スクエア', 90, 6], ['トライン', 120, 7], ['オポジション', 180, 8]];

  /** 自分の宿 i から見た相手の宿 j */
  function sanku(i, j) {
    var d = mod(j - i, 27);
    if (d % 9 === 0) return ['命', '業', '胎'][d / 9];
    return SANKU[(d % 9) - 1];
  }

  function shukuRelation(nameA, nameB) {
    var i = SHUKU.indexOf(nameA[0]), j = SHUKU.indexOf(nameB[0]);
    if (i < 0 || j < 0) throw new Error('宿の指定が正しくありません。');
    var type = PAIR[sanku(i, j)];
    var gap = Math.min(mod(j - i, 27), mod(i - j, 27));
    var distance = type === '命' || type === '業胎' ? null : gap <= 4 ? '近距離' : gap <= 8 ? '中距離' : '遠距離';
    return { a: nameA, b: nameB, aToB: sanku(i, j), bToA: sanku(j, i), type: type, distance: distance };
  }

  function stemRelation(a, b) {
    var i = KAN.indexOf(a), j = KAN.indexOf(b);
    var ea = Math.floor(i / 2), eb = Math.floor(j / 2), d = mod(eb - ea, 5);
    var element = d === 0 ? '比和' : d === 1 || d === 4 ? '相生' : '相剋';
    var detail = ['同じ五行(' + ELEMENTS[ea] + ')', 'あなたが相手を生じる', 'あなたが相手を剋す', '相手があなたを剋す', '相手があなたを生じる'][d];
    return { a: a, b: b, relation: Math.abs(i - j) === 5 ? '干合' : element, element: element, detail: detail };
  }

  function branchRelation(a, b) {
    var i = SHI.indexOf(a), j = SHI.indexOf(b);
    var has = function (pairs) { return pairs.split(' ').some(function (p) { return p === a + b || p === b + a; }); };
    var r = [];
    if (has('子丑 寅亥 卯戌 辰酉 巳申 午未')) r.push('六合');
    if (i !== j && mod(i - j, 4) === 0) r.push('三合'); // 三合のうち2支(半会)
    if (Math.abs(i - j) === 6) r.push('冲');
    if (has('寅巳 巳申 申寅 丑戌 戌未 未丑 子卯 辰辰 午午 酉酉 亥亥')) r.push('刑');
    if (has('子未 丑午 寅巳 卯辰 申亥 酉戌')) r.push('害');
    return { a: a, b: b, relations: r, label: r.length ? r.join('・') : 'なし' };
  }

  function planetOf(chart, body) {
    return chart.western.planets.filter(function (p) { return p.body === body; })[0];
  }
  function sunInfo(chart) {
    var sign = planetOf(chart, '太陽').sign;
    return { sign: sign, element: SIGN_ELEMENTS[SIGNS.indexOf(sign) % 4] };
  }

  function compat(a, b) {
    var ma = planetOf(a, '月'), mb = planetOf(b, '月');
    var s = Math.abs(mod(ma.longitude - mb.longitude + 180, 360) - 180);
    var aspect = null;
    NATAL_ASPECTS.forEach(function (x) {
      var orb = Math.abs(s - x[1]);
      if (orb <= x[2]) aspect = { name: x[0], orb: Math.round(orb * 100) / 100 };
    });
    var sa = sunInfo(a), sb = sunInfo(b);
    return {
      shuku: shukuRelation(a.shuku.name, b.shuku.name),
      dayStem: stemRelation(a.kanshi.pillars.day.kan, b.kanshi.pillars.day.kan),
      dayBranch: branchRelation(a.kanshi.pillars.day.shi, b.kanshi.pillars.day.shi),
      sun: { a: sa, b: sb, sameElement: sa.element === sb.element },
      moon: {
        a: ma.sign, b: mb.sign, aspect: aspect,
        uncertain: !a.timeKnown || !b.timeKnown // 時刻不明は正午で計算されている
      },
      lifePath: { a: a.suuhi.lifePath, b: b.suuhi.lifePath }
    };
  }

  /* ── 天体 ─────────────────────────────── */
  var HOUR_MS = 3600000, DAY_MS = 86400000;
  var PLANETS = [['太陽', 'Sun'], ['月', 'Moon'], ['水星', 'Mercury'], ['金星', 'Venus'], ['火星', 'Mars'], ['木星', 'Jupiter'], ['土星', 'Saturn']];
  var RULERS = ['火星', '金星', '水星', '月', '太陽', '水星', '金星', '火星', '木星', '土星', '土星', '木星'];
  var ASPECT_NAMES = { 0: '合', 60: 'セクスタイル', 90: 'スクエア', 120: 'トライン', 180: 'オポジション' };

  function astro() {
    var A = root.Astronomy || (typeof require === 'function' ? require('./vendor/astronomy.browser.min.js') : null);
    if (!A) throw new Error('天体計算ライブラリが読み込まれていません。');
    return A;
  }

  /** Date / ミリ秒 / ISO文字列。時差のない文字列は tz(既定9)の現地時刻とみなす */
  function toMs(date, tz) {
    var ms;
    if (date === undefined || date === null) ms = Date.now();
    else if (typeof date === 'string' && !/(Z|[+-]\d\d:?\d\d)$/.test(date)) {
      var m = /^(\d{4})-(\d\d)-(\d\d)(?:[T ](\d\d):(\d\d)(?::(\d\d))?)?$/.exec(date);
      ms = m ? Date.UTC(+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)) - tz * HOUR_MS : NaN;
    } else ms = new Date(date).getTime();
    if (!isFinite(ms)) throw new Error('日時が正しくありません。');
    return ms;
  }

  function eclLon(body, ms) {
    var A = astro(), t = A.MakeTime(new Date(ms));
    return body === 'Sun' ? A.SunPosition(t).elon : A.Ecliptic(A.GeoVector(A.Body[body], t, true)).elon;
  }

  function signPos(lon) {
    lon = mod(lon, 360);
    return { sign: SIGNS[Math.floor(lon / 30)], degree: Math.floor((lon % 30) * 100) / 100, longitude: Math.round(lon * 1000) / 1000 };
  }

  /** レジオモンタヌス法のカスプ(黄経)。1室=ASC、10室=MC。式は engine.js の ASC と同じ形 */
  function regiomontanus(ms, lat, lon) {
    var A = astro();
    var T = (ms - Date.UTC(2000, 0, 1, 12)) / DAY_MS / 36525;
    var rad = Math.PI / 180;
    var eps = (23.4392911 - 0.0130042 * T) * rad;
    var ramc = mod(A.SiderealTime(A.MakeTime(new Date(ms))) * 15 + lon, 360);
    // h: MC から赤道上を測った角度(0=10室, 90=1室)
    var cusp = function (h) {
      var theta = (ramc + h - 90) * rad;
      var tanPole = Math.tan(lat * rad) * Math.sin(h * rad);
      return mod(Math.atan2(Math.cos(theta), -(Math.sin(theta) * Math.cos(eps) + tanPole * Math.sin(eps))) / rad, 360);
    };
    var c = new Array(12);
    [[10, 0], [11, 30], [12, 60], [1, 90], [2, 120], [3, 150]].forEach(function (x) {
      c[x[0] - 1] = cusp(x[1]);
      c[(x[0] + 5) % 12] = mod(c[x[0] - 1] + 180, 360);
    });
    return c;
  }

  function houseOf(lon, cusps) {
    for (var i = 0; i < 12; i++) {
      if (mod(lon - cusps[i], 360) < mod(cusps[(i + 1) % 12] - cusps[i], 360)) return i + 1;
    }
    return 12;
  }

  /** f が負から正に変わる時刻を二分法で求める(1分未満の精度) */
  function bisect(f, lo, hi) {
    while (hi - lo > 30000) {
      var mid = (lo + hi) / 2;
      if (f(mid) < 0) lo = mid; else hi = mid;
    }
    return Math.round(hi);
  }
  function wrap180(x) { return mod(x + 180, 360) - 180; }

  /** 月が今の星座にいる間に正確になるメジャーアスペクト(直前と次) */
  function moonAspects(now) {
    var sign = Math.floor(eclLon('Moon', now) / 30);
    var boundary = function (deg) { return function (t) { return wrap180(eclLon('Moon', t) - deg); }; };
    var edge = function (dir) {
      var t = now;
      while (Math.floor(eclLon('Moon', t + dir * 6 * HOUR_MS) / 30) === sign) t += dir * 6 * HOUR_MS;
      return dir > 0 ? bisect(boundary((sign + 1) * 30 % 360), t, t + 6 * HOUR_MS) : bisect(boundary(sign * 30), t - 6 * HOUR_MS, t);
    };
    var from = edge(-1), to = edge(1);
    var events = [];
    PLANETS.forEach(function (p) {
      if (p[1] === 'Moon') return;
      [0, 60, 90, 120, 180, 240, 270, 300].forEach(function (angle) {
        var f = function (t) { return wrap180(eclLon('Moon', t) - eclLon(p[1], t) - angle); };
        var t0 = from, v0 = f(t0);
        while (t0 < to) {
          var t1 = Math.min(t0 + 3 * HOUR_MS, to), v1 = f(t1);
          if (v0 < 0 && v1 >= 0 && v1 - v0 < 180) {
            var at = bisect(f, t0, t1);
            var deg = angle > 180 ? 360 - angle : angle;
            events.push({ ms: at, planet: p[0], aspect: ASPECT_NAMES[deg], angle: deg });
          }
          t0 = t1; v0 = v1;
        }
      });
    });
    events.sort(function (x, y) { return x.ms - y.ms; });
    var fmt = function (e) {
      if (!e) return null;
      return {
        planet: e.planet, aspect: e.aspect, angle: e.angle, time: new Date(e.ms).toISOString(),
        hoursFromNow: Math.round((e.ms - now) / HOUR_MS * 10) / 10
      };
    };
    var past = events.filter(function (e) { return e.ms <= now; });
    var future = events.filter(function (e) { return e.ms > now; });
    return { last: fmt(past[past.length - 1]), next: fmt(future[0]), leaves: new Date(to).toISOString() };
  }

  function horary(q) {
    q = q || {};
    var lat = q.lat, lon = q.lon;
    if (!(typeof lat === 'number' && Math.abs(lat) <= 66)) throw new Error('緯度は南北66度以内で指定してください。');
    if (!(typeof lon === 'number' && Math.abs(lon) <= 180)) throw new Error('経度が正しくありません。');
    var ms = toMs(q.date, typeof q.tz === 'number' ? q.tz : 9);
    var cusps = regiomontanus(ms, lat, lon);
    var asc = signPos(cusps[0]);
    var planets = PLANETS.map(function (p) {
      var l = eclLon(p[1], ms);
      var retro = p[1] !== 'Sun' && p[1] !== 'Moon' && wrap180(eclLon(p[1], ms + DAY_MS / 2) - eclLon(p[1], ms - DAY_MS / 2)) < 0;
      return Object.assign({ body: p[0] }, signPos(l), { house: houseOf(l, cusps), retrograde: retro });
    });
    var moon = planets[1];
    var m = moonAspects(ms);
    var degree = mod(cusps[0], 30), moonLon = eclLon('Moon', ms);
    var cons = { earlyAsc: degree < 3, lateAsc: degree > 27, viaCombusta: moonLon >= 195 && moonLon < 225, notes: [] };
    if (cons.earlyAsc) cons.notes.push('ASCが3度未満です(問いがまだ熟していないとする見方があります)。');
    if (cons.lateAsc) cons.notes.push('ASCが27度を超えています(事がすでに進んでいるとする見方があります)。');
    if (cons.viaCombusta) cons.notes.push('月がヴィア・コンバスタ(天秤15度〜蠍15度)にあります。');
    if (!m.next) cons.notes.push('月がボイド(今の星座で次のメジャーアスペクトがない)です。');
    return {
      time: new Date(ms).toISOString(),
      asc: asc,
      mc: signPos(cusps[9]),
      cusps: cusps.map(function (c, i) { return Object.assign({ house: i + 1 }, signPos(c)); }),
      planets: planets,
      ascRuler: RULERS[Math.floor(cusps[0] / 30)],
      moon: { sign: moon.sign, degree: moon.degree, house: moon.house, leavesSignAt: m.leaves, lastAspect: m.last, nextAspect: m.next, voidOfCourse: !m.next },
      considerations: cons
    };
  }

  /* ── 今日の暦 ───────────────────────────── */
  var PHASES = ['新月', '三日月', '上弦の月', '十三夜のころ', '満月', '寝待月のころ', '下弦の月', '有明の月'];

  function now(q) {
    q = q || {};
    var tz = typeof q.tz === 'number' ? q.tz : 9;
    var ms = toMs(q.date, tz);
    var A = astro();
    var angle = A.MoonPhase(A.MakeTime(new Date(ms)));
    var local = new Date(ms + tz * HOUR_MS);
    var jdn = Math.floor(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) / DAY_MS) + 2440588;
    var gz = mod(jdn + 49, 60);
    return {
      date: local.toISOString().slice(0, 10),
      moonPhase: {
        name: PHASES[Math.round(angle / 45) % 8],
        angle: Math.round(angle * 10) / 10,
        age: Math.round(angle / 360 * 29.53 * 10) / 10 // 位相角からの概算月齢
      },
      sunSign: SIGNS[Math.floor(eclLon('Sun', ms) / 30)],
      moonSign: SIGNS[Math.floor(eclLon('Moon', ms) / 30)],
      dayKanshi: KAN[gz % 10] + SHI[gz % 12]
    };
  }

  var Draw = {
    tarot: tarot, oracle: oracle, rune: rune, iching: iching,
    nameStrokes: nameStrokes, compat: compat, horary: horary, now: now,
    // 部品(表示やテストで使える)
    randInt: randInt, shuffle: shuffle, hexagram: hexagram, fromLines: fromLines,
    shukuRelation: shukuRelation, branchRelation: branchRelation, stemRelation: stemRelation, fortune: fortune,
    DECK_SIZE: 78, ORACLE_SIZE: ORACLE.length, RUNE_SIZE: RUNES.length, HEXAGRAM_COUNT: HEX_LIST.length
  };
  root.Draw = Draw;
  if (typeof module !== 'undefined' && module.exports) module.exports = Draw;
})(typeof globalThis !== 'undefined' ? globalThis : this);
