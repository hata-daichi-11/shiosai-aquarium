// 解説パネルの中身：魚・海獣・骨格標本の名前、学名、大きさ、特徴、性格
// 数値はおおよその値（図鑑・水族館の解説でよく使われる範囲）

export const FISH = {
  sardine:   ['マイワシ', 'Sardinops melanostictus', '体長 約20 cm', '体の横に黒い点が並ぶ。何千匹もの大きな群れで泳ぎ、敵から身を守る。'],
  fusilier:  ['タカサゴ', 'Pterocaesio digramma', '体長 約30 cm', '沖縄では「グルクン」。サンゴ礁のまわりを群れで泳ぎ、プランクトンを食べる。'],
  katsuo:    ['カツオ', 'Katsuwonus pelamis', '体長 約1 m', '泳ぎ続けないと呼吸ができない。春に黒潮に乗って北へ上ってくる。'],
  buri:      ['ブリ', 'Seriola quinqueradiata', '体長 約1 m', '大きくなるにつれて名前が変わる「出世魚」。群れで小魚を追う。'],
  yellowfin: ['キハダ', 'Thunnus albacares', '体長 最大約2 m', '長く伸びた黄色い背びれと尻びれが目印のマグロの仲間。'],
  maguro:    ['クロマグロ', 'Thunnus orientalis', '体長 最大約3 m', '体重400 kgを超えることも。体温を水温より高く保ち、速く長く泳ぐ。'],
  blueshark: ['ヨシキリザメ', 'Prionace glauca', '全長 約3 m', '細長い体と長い胸びれ。外洋を何千kmも回遊する。'],
  hammer:    ['シロシュモクザメ', 'Sphyrna zygaena', '全長 約3 m', '頭の左右が張り出したハンマー形。両端にある目で広く見渡す。'],
  nekozame:  ['ネコザメ', 'Heterodontus japonicus', '全長 約1 m', '頭の形が猫に似る。硬い歯でサザエを殻ごと砕いて食べる。'],
  tobiei:    ['トビエイ', 'Myliobatis tobijei', '体の幅 約1 m', '大きな胸びれを鳥の翼のようにはばたかせて泳ぐ。'],
  akaei:     ['アカエイ', 'Hemitrygon akajei', '体の幅 約1 m', '尾に毒のとげがある。ふだんは砂にもぐって隠れている。'],
  kinchaku:  ['キンチャクダイ', 'Chaetodontoplus septentrionalis', '体長 約20 cm', '黄色い体に青い線。岩礁で暮らすヤッコの仲間。'],
  lionfish:  ['ミノカサゴ', 'Pterois lunulata', '体長 約25 cm', '扇のように広がるひれ。ひれのとげに毒がある。'],
  parrot:    ['ナンヨウブダイ', 'Chlorurus microrhinos', '体長 約60 cm', 'くちばしのような歯でサンゴをかじる。夜は粘液の膜に包まって眠る。'],
  hatatate:  ['ハタタテダイ', 'Heniochus acuminatus', '体長 約20 cm', '背びれの一部が旗のように長く伸びる。'],
  fugu:      ['シマキンチャクフグ', 'Canthigaster valentini', '体長 約10 cm', 'しま模様の小さなフグ。皮膚に毒を持つ。'],
  akahata:   ['アカハタ', 'Epinephelus fasciatus', '体長 約30 cm', '赤いしま模様のハタの仲間。岩のすき間で獲物を待ち伏せる。'],
  matsukasa: ['マツカサウオ', 'Monocentris japonica', '体長 約15 cm', '松かさのような硬いうろこ。下あごに光る器官がある。'],
  koi:       ['コイ', 'Cyprinus carpio', '体長 約60 cm', '口に2対のひげ。何でも食べ、数十年生きることもある。'],
  funa:      ['フナ', 'Carassius sp.', '体長 約20 cm', 'コイに似るが口ひげがない。金魚の祖先。'],
  mugitsuku: ['ムギツク', 'Pungtungia herzi', '体長 約13 cm', '体に黒い縦線。ほかの魚の巣に卵を産みつけ、世話を任せる。'],
  oikawa:    ['オイカワ', 'Opsariichthys platypus', '体長 約13 cm', '繁殖期のオスは、青緑と赤の鮮やかな色になる。'],
  kawamutsu: ['カワムツ', 'Nipponocypris temminckii', '体長 約14 cm', '体に太い黒い縦帯。川の流れのゆるい所に住む。'],
  tabira:    ['タビラ', 'Acheilognathus tabira', '体長 約7 cm', '二枚貝の中に卵を産むタナゴの仲間。'],
  unagi:     ['ニホンウナギ', 'Anguilla japonica', '全長 約60 cm', 'はるか南の海で生まれ、川へ上ってくる。絶滅のおそれがある。'],
  wakin:     ['和金', 'Carassius auratus', '体長 約15 cm', '金魚の中でいちばん原種のフナに近い形。'],
  medaka:    ['メダカ', 'Oryzias latipes', '体長 約3.5 cm', '小川や田んぼに住む。野生のものは絶滅のおそれがある。'],
  paradise:  ['タイワンキンギョ', 'Macropodus opercularis', '体長 約9 cm', 'オスが泡で巣を作って卵を守る。空気を吸って呼吸できる。'],
  barramundi:['バラマンディ', 'Lates calcarifer', '体長 1 m以上', '海と川を行き来する大型の魚。'],
  whale:     ['ジンベエザメ', 'Rhincodon typus', '全長 最大約18 m', '世界最大の魚。大きな口で海水ごとプランクトンをこして食べる、おだやかなサメ。'],
  manta:     ['ナンヨウマンタ', 'Mobula alfredi', '体の幅 最大約5 m', '頭の左右のひれで口へ水を送り、プランクトンを食べる。']
}

// 海獣：[名前, 学名, 大きさ, 特徴, 性格, 食べ物]
export const MAMMAL = {
  orca:      ['シャチ', 'Orcinus orca', '全長 6〜8 m・体重 最大約6 t', '白と黒の模様。オスの背びれは高さ1.8 mにもなる。', '賢く好奇心が強い。家族の群れで暮らし、群れごとに鳴き方が違う。', '魚・イカ・アザラシ'],
  dolphin:   ['バンドウイルカ', 'Tursiops truncatus', '全長 2〜4 m・体重 150〜650 kg', '音を出し、はね返りで周りの様子や獲物の位置を知る。', '人なつこく遊び好き。仲間と協力して魚を追い込む。', '魚・イカ'],
  beluga:    ['シロイルカ（ベルーガ）', 'Delphinapterus leucas', '全長 3〜5 m・体重 最大約1.5 t', '真っ白な体。首を動かせ、額のふくらみの形を変えられる。', 'おだやかで好奇心旺盛。いろいろな声で鳴き「海のカナリア」と呼ばれる。', '魚・イカ・貝'],
  seal:      ['ゴマフアザラシ', 'Phoca largha', '体長 約1.6 m・体重 80〜120 kg', 'ごま模様の毛。耳たぶがなく、陸では腹ばいで進む。', 'のんびり屋。水の中で立ったまま眠ることもある。', '魚・イカ・タコ'],
  walrus:    ['セイウチ', 'Odobenus rosmarus', '全長 約3 m・体重 最大約1.5 t', 'オスのきばは1 mにもなる。たくさんのひげで海底の貝を探す。', '仲間と体を寄せ合って過ごす社交家。', '二枚貝'],
  penguin:   ['フンボルトペンギン', 'Spheniscus humboldti', '体長 約70 cm・体重 4〜5 kg', '胸に黒い帯が1本。目のまわりがピンク色。', 'つがいの絆が強く、同じ相手と何年も子育てをする。', '小魚'],
  sealion:   ['カリフォルニアアシカ', 'Zalophus californianus', '体長 1.8〜2.4 m・体重 100〜300 kg', '小さな耳たぶがある。前びれで体を起こし、陸を歩ける。', '活発で覚えがよい。よく鳴き、仲間とにぎやかに過ごす。', '魚・イカ'],
  otter:     ['ラッコ', 'Enhydra lutris', '体長 1〜1.5 m・体重 20〜45 kg', '毛の密度は動物でいちばん。おなかに石をのせて貝を割る。', '器用で好奇心が強い。仲間と寄り集まって浮かんで眠る。', '貝・ウニ・カニ'],
  bluewhale: ['シロナガスクジラ', 'Balaenoptera musculus', '全長 最大約33 m（記録）・体重 150 t以上', '地球に現れた最大の動物。ひげ板で1日に数tのオキアミをこして食べる。', '単独か少ない数で静かに回遊する。低い声は遠くまで届く。', 'オキアミ']
}

// 骨格標本：[名前, 大きさ, 見どころ]
export const BONES = {
  bluewhale: ['シロナガスクジラ 全身骨格', '全長 24 m（模型）', '胸びれの中には、人の手と同じように5本の指の骨がある。後ろ足はなくなり、小さな骨盤の骨だけが残る。'],
  orca:      ['シャチ 全身骨格', '全長 7 m（模型）', '上下のあごに太く鋭い歯が並ぶ。背びれと尾びれには骨がなく、骨格には残らない。'],
  dolphin:   ['バンドウイルカ 全身骨格', '全長 2.6 m（模型）', 'くちばしのように長いあご。首の骨は短く、いくつかがくっついている。'],
  sealion:   ['カリフォルニアアシカ 全身骨格', '全長 2.1 m（模型）', '前あしの骨は長く、陸で体を支えて歩ける。クジラと違い、後ろあしの骨も残っている。']
}

/* ================= パネルの絵 ================= */
const FONT = '-apple-system, "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans JP", "Noto Sans CJK JP", system-ui, sans-serif'
const NO_START = '、。，．・ー）」』！？ぁぃぅぇぉっゃゅょァィゥェォッャュョ'
function wrap(g, text, maxW) {
  const lines = []; let cur = ''
  for (const ch of text) {
    if (g.measureText(cur + ch).width > maxW && cur) {
      if (NO_START.includes(ch)) { cur += ch; continue }
      lines.push(cur); cur = ch
    } else cur += ch
  }
  if (cur) lines.push(cur)
  return lines
}
// panel：{ kind, accent, title, sub, size, rows:[[見出し, 文]], list:[[名前, 文]] }
export function drawPanel(c, p) {
  const W = c.width, H = c.height, s = W / 1024, g = c.getContext('2d')
  g.clearRect(0, 0, W, H)
  g.fillStyle = '#0d1b2a'; g.beginPath(); g.roundRect(0, 0, W, H, 28 * s); g.fill()
  const grad = g.createLinearGradient(0, 0, 0, H); grad.addColorStop(0, 'rgba(255,255,255,.06)'); grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad; g.fillRect(0, 0, W, H)
  g.fillStyle = p.accent || '#3fb7e8'; g.fillRect(48 * s, 52 * s, 10 * s, 92 * s)
  g.textBaseline = 'alphabetic'
  let y = 108 * s
  g.fillStyle = '#ffffff'; g.font = `700 ${62 * s}px ${FONT}`; g.fillText(p.title, 80 * s, y)
  if (p.sub) { g.fillStyle = '#9fc7da'; g.font = `italic 500 ${30 * s}px ${FONT}`; g.fillText(p.sub, 82 * s, y + 40 * s) }
  y += 86 * s
  if (p.size) {
    g.font = `600 ${28 * s}px ${FONT}`
    const w = g.measureText(p.size).width + 36 * s
    g.fillStyle = 'rgba(63,183,232,.18)'; g.beginPath(); g.roundRect(80 * s, y - 32 * s, w, 46 * s, 23 * s); g.fill()
    g.fillStyle = '#bfe9fb'; g.fillText(p.size, 98 * s, y)
    y += 62 * s
  }
  const left = 80 * s, maxW = W - 140 * s
  for (const [h, t] of p.rows || []) {
    if (y > H - 50 * s) break
    g.fillStyle = p.accent || '#3fb7e8'; g.font = `700 ${28 * s}px ${FONT}`; g.fillText(h, left, y)
    g.fillStyle = '#e6f0f5'; g.font = `500 ${32 * s}px ${FONT}`
    for (const l of wrap(g, t, maxW - 150 * s)) { g.fillText(l, left + 150 * s, y); y += 44 * s; if (y > H - 40 * s) break }
    y += 14 * s
  }
  for (const [n, t] of p.list || []) {
    if (y > H - 60 * s) break
    g.fillStyle = '#ffffff'; g.font = `700 ${34 * s}px ${FONT}`; g.fillText(n, left, y)
    g.fillStyle = '#c9dbe4'; g.font = `500 ${27 * s}px ${FONT}`
    const ls = wrap(g, t, maxW)
    y += 38 * s
    for (const l of ls.slice(0, 2)) { g.fillText(l, left, y); y += 36 * s }
    y += 18 * s
  }
  g.fillStyle = 'rgba(255,255,255,.35)'; g.font = `500 ${22 * s}px ${FONT}`; g.fillText('しおさい水族館', W - 230 * s, H - 30 * s)
}

// 水槽のテーマ・プールの生き物・骨格標本から、パネルの中身を作る
export function tankPanel(themeName, keys) {
  const list = keys.filter(k => FISH[k]).slice(0, 5).map(k => [FISH[k][0] + '　' + FISH[k][2], FISH[k][3]])
  return { title: themeName, sub: 'この水槽の生き物', list, accent: '#3fb7e8' }
}
export function mammalPanel(key) {
  const a = MAMMAL[key]; if (!a) return null
  return { title: a[0], sub: a[1], size: a[2], rows: [['特徴', a[3]], ['性格', a[4]], ['食べ物', a[5]]], accent: '#5fd3a6' }
}
export function bonePanel(key) {
  const b = BONES[key]; if (!b) return null
  return { title: b[0], sub: MAMMAL[key]?.[1] || '', size: b[1], rows: [['見どころ', b[2]]], accent: '#e8c17a' }
}
