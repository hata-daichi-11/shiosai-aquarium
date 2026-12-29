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
  shirozame: ['シロザメ', 'Mustelus griseus', '全長 約1 m', '体に斑点のないドチザメのなかま。平たい歯で、エビやカニをすりつぶして食べる。'],
  hoshizame: ['ホシザメ', 'Mustelus manazo', '全長 約1 m', '背中に白い星のような点が並ぶ。おとなしく、日本の沿岸の砂地にすむ。'],
  sumitsuki: ['スミツキザメ', 'Carcharhinus tjutjot', '全長 約1 m', '背びれの先が墨をつけたように黒い。インド洋から西太平洋の浅い海を群れで泳ぐ。'],
  akashumoku: ['アカシュモクザメ', 'Sphyrna lewini', '全長 約3.5 m', '頭のふちが波打つハンマー形。昼は大きな群れをつくり、夜は散らばって餌をとる。'],
  kasuzame:  ['カスザメ', 'Squatina japonica', '全長 約1.5 m', '平たい体のサメ。砂にもぐって待ち伏せし、近づいた魚を一瞬で吸いこむ。'],
  nanuka:    ['ナヌカザメ', 'Cephaloscyllium umbratile', '全長 約1.2 m', '危ないと水を飲んで体をふくらませる。陸に上げても7日は生きる、が名の由来とされる。'],
  nagasaki:  ['ナガサキトラザメ', 'Halaelurus buergeri', '全長 約0.5 m', '黒い点もようの小さなサメ。海底の岩かげでじっとしていることが多い。'],
  uchiwa:    ['ウチワザメ', 'Platyrhina tangi', '全長 約0.6 m', '名前はサメだが、うちわのような丸い体のエイのなかま。背中に黄色い点がある。'],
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
  axo_wild:  ['ウーパールーパー（野生型）', 'Ambystoma mexicanum', '全長 約23 cm', 'メキシコシティのソチミルコの水路だけにすむ。大人になっても子どもの姿のまま、えらを外に出して水の中で暮らす。野生では絶滅寸前。'],
  axo_leu:   ['ウーパールーパー（リューシスティック）', 'Ambystoma mexicanum', '全長 約23 cm', '白い体に赤いえら。日本でいちばんよく知られた色。手足やしっぽが切れても、また生えてくる。'],
  axo_gold:  ['ウーパールーパー（ゴールデン）', 'Ambystoma mexicanum', '全長 約22 cm', '黒い色素がない金色の体。目も赤っぽい。底をゆっくり歩き、ときどき水面まで息を吸いに上がる。'],
  axo_mel:   ['ウーパールーパー（ブラック）', 'Ambystoma mexicanum', '全長 約23 cm', '黒い色素が多い、黒っぽい体。夜行性で、昼は泥の上や水草のかげでじっとしていることが多い。'],
  unagi:     ['ニホンウナギ', 'Anguilla japonica', '全長 約60 cm', 'はるか南の海で生まれ、川へ上ってくる。絶滅のおそれがある。'],
  wakin:     ['和金', 'Carassius auratus', '体長 約15 cm', '金魚の中でいちばん原種のフナに近い形。'],
  medaka:    ['メダカ', 'Oryzias latipes', '体長 約3.5 cm', '小川や田んぼに住む。野生のものは絶滅のおそれがある。'],
  paradise:  ['タイワンキンギョ', 'Macropodus opercularis', '体長 約9 cm', 'オスが泡で巣を作って卵を守る。空気を吸って呼吸できる。'],
  barramundi:['バラマンディ', 'Lates calcarifer', '体長 1 m以上', '海と川を行き来する大型の魚。'],
  whale:     ['ジンベエザメ', 'Rhincodon typus', '全長 最大約18 m', '世界最大の魚。大きな口で海水ごとプランクトンをこして食べる、おだやかなサメ。'],
  manta:     ['ナンヨウマンタ', 'Mobula alfredi', '体の幅 最大約5 m', '頭の左右のひれで口へ水を送り、プランクトンを食べる。'],
  turtle:    ['アカウミガメ', 'Caretta caretta', '甲長 約80 cm', '日本の砂浜で卵を産む。大きな頭と強いあごで、貝やカニをかみ砕く。'],
  mola:      ['マンボウ', 'Mola mola', '全長 最大約3 m', '尾びれがなく、背びれと尻びれを左右に振って泳ぐ。一度に数億個の卵を産む。']
}

// 英名
export const EN = {
  sardine: 'Japanese sardine', fusilier: 'Double-lined fusilier', katsuo: 'Skipjack tuna', buri: 'Japanese amberjack', yellowfin: 'Yellowfin tuna',
  maguro: 'Pacific bluefin tuna', blueshark: 'Blue shark', hammer: 'Smooth hammerhead', nekozame: 'Japanese bullhead shark', shirozame: 'Spotless smooth-hound', hoshizame: 'Starspotted smooth-hound', sumitsuki: 'Indonesian whaler shark', akashumoku: 'Scalloped hammerhead', kasuzame: 'Japanese angelshark', nanuka: 'Blotchy swell shark', nagasaki: 'Blackspotted catshark', uchiwa: 'Yellow-spotted fanray', tobiei: 'Japanese eagle ray',
  akaei: 'Red stingray', kinchaku: 'Blue-lined angelfish', lionfish: 'Lionfish', parrot: 'Steephead parrotfish', hatatate: 'Pennant coralfish',
  fugu: "Valentin's sharpnose puffer", akahata: 'Blacktip grouper', matsukasa: 'Pinecone fish', koi: 'Common carp', funa: 'Crucian carp',
  mugitsuku: 'Pungtungia', oikawa: 'Pale chub', kawamutsu: 'Dark chub', tabira: 'Tabira bitterling', unagi: 'Japanese eel', wakin: 'Common goldfish',
  medaka: 'Japanese rice fish', axo_wild: 'Axolotl (wild type)', axo_leu: 'Axolotl (leucistic)', axo_gold: 'Axolotl (golden albino)', axo_mel: 'Axolotl (melanoid)', paradise: 'Paradise fish', barramundi: 'Barramundi', whale: 'Whale shark', manta: 'Reef manta ray',
  turtle: 'Loggerhead sea turtle', mola: 'Ocean sunfish',
  orca: 'Killer whale', dolphin: 'Common bottlenose dolphin', beluga: 'Beluga whale', seal: 'Spotted seal', walrus: 'Walrus', penguin: 'Humboldt penguin',
  sealion: 'California sea lion', otter: 'Sea otter', bluewhale: 'Blue whale'
}
// 水槽のテーマの英語の見出し
const THEME_EN = {
  'ジンベエザメの大水槽': 'WHALE SHARK TANK', '黒潮の回遊魚': 'MIGRATORY FISHES OF THE KUROSHIO', '岩礁の魚': 'FISHES OF THE ROCKY SHORE',
  '川と湖の魚': 'FISHES OF RIVERS AND LAKES', '金魚とメダカ': 'GOLDFISH AND RICE FISH', '大型淡水魚': 'GIANT FRESHWATER FISHES',
  'サメの大水槽（回遊するサメ）': 'SHARK PARADISE  CRUISING SHARKS', '海底のサメ（ネコザメのなかま）': 'SHARK PARADISE  SHARKS OF THE SEA FLOOR',
  'トンネル水槽（回遊魚とエイ）': 'TUNNEL TANK  PELAGIC FISHES AND RAYS', 'トンネル水槽（岩礁の魚）': 'TUNNEL TANK  REEF FISHES',
  '渓流（日本の山あいの川）': 'MOUNTAIN STREAMS OF JAPAN', '熱帯雨林の川': 'RAINFOREST RIVER', 'マンボウの大水槽': 'OCEAN SUNFISH TANK',
  'ウミガメ': 'SEA TURTLES', 'ソチミルコの水路（ウーパールーパー）': 'XOCHIMILCO CANAL  AXOLOTLS', 'シロナガスクジラ': 'BLUE WHALE', 'シロイルカ（ベルーガ）': 'BELUGA WHALES'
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
/* ---- 写真（実物スキャンを水の中で撮った絵：tank/photos） ---- */
const PHOTO = {}
const photoURL = new URL('../tank/photos/', import.meta.url)
function photo(key) {
  if (!key) return null
  if (!PHOTO[key]) { const im = new Image(); im.decoding = 'async'; im.src = new URL(key + '.jpg', photoURL).href; PHOTO[key] = im }
  return PHOTO[key]
}
const ready = im => im && im.complete && im.naturalWidth > 0
// 写真を枠いっぱいに（はみ出しは切る）。まだ読めていなければ、水の色で埋めて、あとで描き直す
function drawPhoto(g, key, x, y, w, h, wait) {
  const im = photo(key)
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip()
  if (ready(im)) {
    const k = Math.max(w / im.naturalWidth, h / im.naturalHeight), iw = im.naturalWidth * k, ih = im.naturalHeight * k
    g.drawImage(im, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih)
  } else {
    const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#3f9cc0'); gr.addColorStop(1, '#0e3e58'); g.fillStyle = gr; g.fillRect(x, y, w, h)
    if (im && !im.complete) wait.push(im)
  }
  // 写真の上に、ごく薄い光の反射（ガラス越しの写真のように）
  const sh = g.createLinearGradient(x, y, x + w, y + h); sh.addColorStop(0, 'rgba(255,255,255,.08)'); sh.addColorStop(.5, 'rgba(255,255,255,0)'); g.fillStyle = sh; g.fillRect(x, y, w, h)
  g.restore()
}
const SERIF = '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", "Noto Serif CJK JP", serif'
function fit(g, text, maxW, size, weight, family) {
  let s = size; g.font = `${weight} ${s}px ${family}`
  while (s > size * .55 && g.measureText(text).width > maxW) { s -= 1; g.font = `${weight} ${s}px ${family}` }
  return s
}
// パネルの中身からカード1枚分：和名・英名・学名・大きさ・説明
export function card(key) {
  const f = FISH[key], a = MAMMAL[key]
  if (f) return { key, ja: f[0], sci: f[1], size: f[2], text: f[3], en: EN[key] || '' }
  if (a) return { key, ja: a[0], sci: a[1], size: a[2].split('・')[0], text: a[3], en: EN[key] || '' }
  return null
}

// 壁ぞいの解説の帯：上に見出し（和文と英文の銀の帯）、下に青緑のカードが横に並ぶ
function drawStrip(c, p, wait) {
  const W = c.width, H = c.height, u = H / 600, g = c.getContext('2d')
  // 地：つや消しの濃い灰色（塗装した壁の板）
  g.fillStyle = '#2f3433'; g.fillRect(0, 0, W, H)
  const sh = g.createLinearGradient(0, 0, 0, H); sh.addColorStop(0, 'rgba(255,255,255,.06)'); sh.addColorStop(1, 'rgba(0,0,0,.18)'); g.fillStyle = sh; g.fillRect(0, 0, W, H)
  // 見出し
  const hx = 34 * u
  g.fillStyle = '#d9d6cc'; fit(g, p.title, W - 80 * u, 64 * u, 600, SERIF); g.textBaseline = 'alphabetic'; g.fillText(p.title, hx, 84 * u)
  const bw = Math.min(W - hx * 2, Math.max(W * .45, g.measureText(p.title).width + 120 * u))
  const bar = g.createLinearGradient(0, 100 * u, 0, 132 * u); bar.addColorStop(0, '#d7dcdf'); bar.addColorStop(1, '#a9b0b4')
  g.fillStyle = bar; g.fillRect(0, 100 * u, bw, 32 * u)
  g.fillStyle = '#4b5458'; g.font = `500 ${19 * u}px ${FONT}`
  const en = (p.en || '').split('').join(String.fromCharCode(8202)); g.fillText(en, hx, 123 * u)
  // カード
  const cards = p.cards, n = cards.length, pad = 22 * u, gap = 14 * u, top = 156 * u
  const cw = (W - pad * 2 - gap * (n - 1)) / n, ch = H - top - pad
  cards.forEach((k, i) => {
    const x = pad + i * (cw + gap), y = top
    // 外の明るい枠、内の青緑の板
    g.fillStyle = '#cfd3cf'; g.fillRect(x, y, cw, ch)
    g.fillStyle = '#0f6f88'; g.fillRect(x + 5 * u, y + 5 * u, cw - 10 * u, ch - 10 * u)
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.6 * u; g.strokeRect(x + 11 * u, y + 11 * u, cw - 22 * u, ch - 22 * u)
    const ix = x + 18 * u, iw = cw - 36 * u, ph = Math.min(iw * .62, ch * .44)
    drawPhoto(g, k.key, ix, y + 18 * u, iw, ph, wait)
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2 * u; g.strokeRect(ix, y + 18 * u, iw, ph)
    let ty = y + 18 * u + ph + 38 * u
    g.fillStyle = '#ffffff'; fit(g, k.ja, iw, 30 * u, 700, FONT); g.fillText(k.ja, ix, ty)
    ty += 28 * u
    g.fillStyle = '#d6eef4'; g.font = `italic 500 ${17 * u}px Georgia, "Times New Roman", serif`
    const sci = k.sci; g.fillText(sci, ix, ty)
    g.font = `600 ${16 * u}px ${FONT}`; const sz = k.size; const sw = g.measureText(sz).width
    if (g.measureText(sci).width + sw + 20 * u < iw) g.fillText(sz, ix + iw - sw, ty); else { ty += 22 * u; g.fillText(sz, ix, ty) }
    ty += 30 * u
    g.fillStyle = '#ffffff'; g.font = `500 ${18 * u}px ${FONT}`
    for (const l of wrap(g, k.text, iw)) { if (ty > y + ch - 46 * u) break; g.fillText(l, ix, ty); ty += 25 * u }
    // 下の帯：英名
    g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x + 11 * u, y + ch - 44 * u, cw - 22 * u, 33 * u)
    g.fillStyle = '#e8f6f9'; fit(g, k.en, iw, 17 * u, 600, FONT); g.fillText(k.en, ix, y + ch - 21 * u)
  })
}
// 大水槽の窓の横の柱：黒い柱に、裏から照らした写真のカードが縦に並ぶ（和名・英名・学名）
function drawColumn(c, p, wait) {
  const W = c.width, H = c.height, u = W / 400, g = c.getContext('2d')
  g.fillStyle = '#0b0d10'; g.fillRect(0, 0, W, H)
  g.textAlign = 'center'; g.fillStyle = '#f2f2ee'; fit(g, p.title, W - 40 * u, 34 * u, 600, SERIF); g.fillText(p.title, W / 2, 70 * u)
  g.font = `500 ${19 * u}px ${FONT}`; g.fillStyle = '#dfe3e6'; fit(g, p.en, W - 40 * u, 19 * u, 500, FONT); g.fillText(p.en, W / 2, 100 * u)
  g.textAlign = 'left'
  const cards = p.cards, n = cards.length, top = 130 * u, gap = 16 * u, ch = (H - top - 26 * u - gap * (n - 1)) / n
  cards.forEach((k, i) => {
    const x = 28 * u, w = W - 56 * u, y = top + i * (ch + gap)
    // 光る写真の箱
    g.fillStyle = '#2a2c2e'; g.fillRect(x, y, w, ch)
    g.shadowColor = 'rgba(120,200,255,.35)'; g.shadowBlur = 18 * u
    const ph = Math.min(ch - 92 * u, w * .64), px = x + 12 * u, pw = w - 24 * u
    drawPhoto(g, k.key, px, y + 12 * u, pw, ph, wait)
    g.shadowBlur = 0
    let ty = y + 12 * u + ph + 30 * u
    const row = (lab, txt, font, col) => {
      g.fillStyle = '#e8c63a'; g.font = `700 ${13 * u}px ${FONT}`; g.fillText(lab, px, ty - 2 * u)
      g.fillStyle = col; fit(g, txt, pw - 44 * u, parseFloat(font), font.includes('italic') ? 'italic 500' : '700', font.includes('italic') ? 'Georgia, serif' : FONT); g.fillText(txt, px + 42 * u, ty)
      ty += 24 * u
    }
    row('和名', k.ja, `${22 * u}px`, '#f3d44a')
    row('英名', k.en, `${17 * u}px`, '#f0f0ea')
    row('学名', k.sci, `italic ${17 * u}px`, '#f0f0ea')
  })
}
// 海獣の解説：大きな写真と、名前・大きさ、その下に特徴・性格・食べ物
function drawAnimal(c, p, wait) {
  const W = c.width, H = c.height, u = W / 1024, g = c.getContext('2d')
  g.fillStyle = '#cfd3cf'; g.fillRect(0, 0, W, H)
  g.fillStyle = '#0f6f88'; g.fillRect(8 * u, 8 * u, W - 16 * u, H - 16 * u)
  g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 2 * u; g.strokeRect(18 * u, 18 * u, W - 36 * u, H - 36 * u)
  const pw = W * .5, ph = pw * .62
  drawPhoto(g, p.key, 34 * u, 34 * u, pw, ph, wait)
  g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2 * u; g.strokeRect(34 * u, 34 * u, pw, ph)
  const tx = 34 * u + pw + 30 * u, tw = W - tx - 40 * u
  let y = 96 * u
  g.fillStyle = '#fff'; fit(g, p.ja, tw, 54 * u, 700, FONT); g.fillText(p.ja, tx, y); y += 44 * u
  g.fillStyle = '#e8f6f9'; fit(g, p.en, tw, 26 * u, 600, FONT); g.fillText(p.en, tx, y); y += 34 * u
  g.fillStyle = '#d6eef4'; fit(g, p.sci, tw, 25 * u, 'italic 500', 'Georgia, serif'); g.fillText(p.sci, tx, y); y += 46 * u
  g.fillStyle = '#ffffff'; g.font = `600 ${23 * u}px ${FONT}`
  for (const l of wrap(g, p.size, tw)) { g.fillText(l, tx, y); y += 32 * u }
  y = 34 * u + ph + 52 * u
  for (const [h, t] of p.rows) {
    if (y > H - 40 * u) break
    g.fillStyle = '#9fe0ef'; g.font = `700 ${24 * u}px ${FONT}`; g.fillText(h, 40 * u, y)
    g.fillStyle = '#ffffff'; g.font = `500 ${26 * u}px ${FONT}`
    for (const l of wrap(g, t, W - 200 * u)) { g.fillText(l, 150 * u, y); y += 36 * u; if (y > H - 30 * u) break }
    y += 10 * u
  }
}
// 絵を描く。写真がまだ読めていなければ、その画像を返す（読めたら描き直す）
export function drawPanel(c, p) {
  const wait = []
  const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); g.textAlign = 'left'; g.textBaseline = 'alphabetic'
  if (p.style === 'strip') drawStrip(c, p, wait)
  else if (p.style === 'column') drawColumn(c, p, wait)
  else if (p.style === 'animal') drawAnimal(c, p, wait)
  else drawClassic(c, p)
  return wait
}
// panel：{ kind, accent, title, sub, size, rows:[[見出し, 文]], list:[[名前, 文]] }（骨格標本・案内板）
function drawClassic(c, p) {
  const W = c.width, H = c.height, s = W / 1024, g = c.getContext('2d')
  g.clearRect(0, 0, W, H)
  g.fillStyle = '#22262a'; g.fillRect(0, 0, W, H)
  g.strokeStyle = 'rgba(232,193,122,.5)'; g.lineWidth = 3 * s; g.strokeRect(16 * s, 16 * s, W - 32 * s, H - 32 * s)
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
export function tankPanel(themeName, keys, style = 'strip', n = 5) {
  const cards = keys.map(card).filter(Boolean).slice(0, n)
  if (!cards.length) return null
  return { style, title: themeName, en: THEME_EN[themeName] || 'AQUARIUM', cards }
}
export function mammalPanel(key) {
  const a = MAMMAL[key]; if (!a) return null
  return { style: 'animal', key, ja: a[0], en: EN[key] || '', sci: a[1], size: a[2], rows: [['特徴', a[3]], ['性格', a[4]], ['食べ物', a[5]]] }
}
export function bonePanel(key) {
  const b = BONES[key]; if (!b) return null
  return { title: b[0], sub: MAMMAL[key]?.[1] || '', size: b[1], rows: [['見どころ', b[2]]], accent: '#e8c17a' }
}
