import { makeBubbles } from './bubbles.js'
import { makeGalleries } from './gallery.js'
import { makeGuides } from './guides.js'
import { makePanels } from './panels.js'
import { makeFeatures } from './features.js'
import { makeDecks } from './decks.js'
import * as Cull from './cull.js'
import { makeBeach } from './beach.js'
// しおさい水族館の館内の水槽に、実物スキャンの魚を泳がせる
// 館内の 3D 表示（build.js の Museum）に後から組み込む。館内のファイルは、2か所の小さな変更のほかはそのまま
import * as World from './world.js'
import * as T from '../three.js'
import { Museum } from '../build.js'
import { GLTFLoader } from './lib/GLTFLoader.js'
import * as L from '../layout.js'
import { makeTank, makePool, makeTunnel, waterPatch, clearGlass, TIME, landClip, coarse } from './water.js'
import { paludarium } from './paludarium.js'
import { Pod, poolGeom, poolPlan, poolThemeOf, poolAuto, POOL_THEMES, ANIMALS } from './mammals.js'

const TAU = Math.PI * 2
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
const MODELS = new URL('../tank/models/', import.meta.url)

/* ============ 泳ぎ方の型 ============
   stride：尾を1回振るごとに進む距離（体長の何倍か）  rmin：いちばん小さく曲がれる半径（体長の何倍か）
   piv：その場で向きを変える速さ  env：頭(0)から尾(1)への振れ幅の分布  wave：体にのる波の数  amp：尾の振れ幅 */
const LOCO = {
  sub:   { stride: .6,  rmin: .22, piv: 1.3, env: [.22, -.62, 1.4], wave: 6,   amp: .075, bank: .1 },  // コイ・金魚：体の後ろ半分をくねらせる
  car:   { stride: .68, rmin: .3,  piv: 1,   env: [.2, -.82, 1.62], wave: 6.3, amp: .07,  bank: .1 },  // イワシ・ブリ：後ろ3分の1を中心に
  thun:  { stride: .85, rmin: 1,   piv: .25, env: [.12, -.5, 1.38], wave: 5,   amp: .06,  bank: .16 }, // マグロ・カツオ：尾だけを振る
  shark: { stride: .55, rmin: .8,  piv: .15, env: [.3, -.6, 1.3],   wave: 5.4, amp: .085, bank: .2 },  // サメ：ゆっくり大きく
  ang:   { stride: .42, rmin: .12, piv: 1,   env: [.45, .15, .4],   wave: 10,  amp: .09,  bank: .05 }, // ウナギ：体全体を波打たせる
  pec:   { stride: .6,  rmin: .15, piv: 2.2, env: [.2, -.6, 1.4],   wave: 5.5, amp: .06,  bank: .06 }, // チョウチョウウオ・フグ：胸びれで進む
  ray:   { stride: 1.1, rmin: .9,  piv: .3,  env: null, wave: 0, amp: 0, bank: .45 },                  // エイ：翼を羽ばたく
  turtle:{ stride: 1.3, rmin: .7,  piv: .5,  env: null, wave: 0, amp: 0, bank: .3 },                   // ウミガメ：前ひれをゆっくり大きく羽ばたく
  axo:   { stride: .45, rmin: .15, piv: .7,  env: [.1, -.1, 1.25],  wave: 6.5, amp: .075, bank: .04 }, // ウーパールーパー：尾と体の後ろをゆったりくねらせる（あしは体にそわせる）
  mola:  { stride: .5,  rmin: .7,  piv: .45, env: [0, 0, 1],      wave: 0,   amp: .3,   bank: .03 }  // マンボウ：背びれとしりびれを左右に振る
}

/* ============ 生き物（すべて実物の3Dスキャン、CC0） ============
   L：体長(m)  v：ふだんの速さ(m/s)  b：暮らし方  lo：泳ぎ方  flip：モデルの頭と尾が逆  pre：向きが整えてあるモデル */
const SP = {
  sardine:   { name: 'マイワシ', L: .18, v: .55, b: 'school', lo: 'car', pre: 1 },
  fusilier:  { name: 'ニセタカサゴ', L: .26, v: .6, b: 'school', lo: 'car', pre: 1 },
  katsuo:    { name: 'カツオ', L: .6, v: 1.3, b: 'school', lo: 'thun', pre: 1 },
  buri:      { name: 'ブリ', L: .9, v: 1.1, b: 'school', lo: 'car', pre: 1 },
  yellowfin: { name: 'キハダ', L: 1.3, v: 1.5, b: 'cruise', lo: 'thun', pre: 1 },
  maguro:    { name: 'クロマグロ', L: 2, v: 1.8, b: 'cruise', lo: 'thun', pre: 1, flip: 1 },
  blueshark: { name: 'ヨシキリザメ', L: 2.4, v: 1.1, b: 'cruise', lo: 'shark', pre: 1 },
  hammer:    { name: 'シロシュモクザメ', L: 2.6, v: 1.1, b: 'cruise', lo: 'shark', pre: 1 },
  nekozame:  { name: 'ネコザメ', L: 1, v: .35, b: 'bottom', lo: 'shark', pre: 1 },
  shirozame: { name: 'シロザメ', L: 1.2, v: .8, b: 'cruise', lo: 'shark', pre: 1 },
  hoshizame: { name: 'ホシザメ', L: 1.1, v: .75, b: 'cruise', lo: 'shark', pre: 1 },
  sumitsuki: { name: 'スミツキザメ', L: 1.8, v: 1, b: 'cruise', lo: 'shark', pre: 1 },
  akashumoku: { name: 'アカシュモクザメ', L: 2.4, v: 1.05, b: 'cruise', lo: 'shark', pre: 1 },
  kasuzame:  { name: 'カスザメ', L: 1.2, v: .25, b: 'bottom', lo: 'shark', pre: 1, flip: 1, rest: [.6, 6, 18] },
  nanuka:    { name: 'ナヌカザメ', L: .9, v: .3, b: 'bottom', lo: 'shark', pre: 1, rest: [.6, 6, 18] },
  nagasaki:  { name: 'ナガサキトラザメ', L: .6, v: .3, b: 'bottom', lo: 'shark', pre: 1, flip: 1, rest: [.6, 6, 18] },
  uchiwa:    { name: 'ウチワザメ', L: .6, v: .25, b: 'bottom', lo: 'shark', pre: 1, rest: [.6, 6, 18] },
  tobiei:    { name: 'トビエイ', L: 1.3, v: .8, b: 'cruise', lo: 'ray', pre: 1, flip: 1, ray: .09 },
  akaei:     { name: 'アカエイ', L: 1.1, v: .3, b: 'bottom', lo: 'ray', pre: 1, flip: 1, ray: .06 },
  kinchaku:  { name: 'キンチャクダイ', L: .24, v: .16, b: 'solo', lo: 'pec', pre: 1, ampK: .55 },
  lionfish:  { name: 'ミノカサゴ', L: .26, v: .1, b: 'solo', lo: 'pec', pre: 1, ampK: .45 },
  parrot:    { name: 'ナンヨウブダイ', L: .42, v: .3, b: 'solo', lo: 'pec', pre: 1, ampK: .6 },
  hatatate:  { name: 'ハタタテダイ', L: .18, v: .14, b: 'solo', lo: 'pec', pre: 1, ampK: .55 },
  fugu:      { name: 'シマキンチャクフグ', L: .09, v: .07, b: 'solo', lo: 'pec', pre: 1, ampK: .5 },
  akahata:   { name: 'アカハタ', L: .3, v: .16, b: 'bottom', lo: 'sub', pre: 1 },
  matsukasa: { name: 'マツカサウオ', L: .15, v: .08, b: 'solo', lo: 'pec', pre: 1, ampK: .4 },
  koi:       { name: 'コイ', L: .7, v: .3, b: 'solo', lo: 'sub', pre: 1 },
  funa:      { name: 'フナ', L: .16, v: .2, b: 'solo', lo: 'sub', pre: 1 },
  mugitsuku: { name: 'ムギツク', L: .13, v: .2, b: 'solo', lo: 'car', pre: 1 },
  oikawa:    { name: 'オイカワ', L: .13, v: .26, b: 'school', lo: 'car', pre: 1 },
  kawamutsu: { name: 'カワムツ', L: .14, v: .24, b: 'school', lo: 'car', pre: 1 },
  tabira:    { name: 'タビラ', L: .07, v: .13, b: 'school', lo: 'car', pre: 1, flip: 1 },
  unagi:     { name: 'ニホンウナギ', L: .75, v: .25, b: 'solo', lo: 'ang', pre: 1 },
  wakin:     { name: '和金', L: .14, v: .15, b: 'solo', lo: 'sub', pre: 1, file: 'kingyo', tint: [1.75, .8, .42] },
  medaka:    { name: 'メダカ', L: .035, v: .07, b: 'school', lo: 'car', pre: 1 },
  paradise:  { name: 'タイワンキンギョ', L: .09, v: .09, b: 'solo', lo: 'pec', pre: 1, flip: 1 },
  barramundi:{ name: 'バラマンディ', L: .8, v: .4, b: 'solo', lo: 'sub', file: '../barramundi' },
  // 実物スキャンが見つからない2種：3D水槽ページのコードで作った形（tank/species.js）を使う
  whale:     { name: 'ジンベエザメ', L: 8, v: .8, b: 'cruise', lo: 'shark', proc: 'whale', ampK: .7 },
  manta:     { name: 'ナンヨウマンタ', L: 4, v: .9, b: 'cruise', lo: 'ray', gen: 'manta', ray: .11 },
  // 自由に使える実物スキャンがない2種：コードで作った形（fish/creatures.js）
  turtle:    { name: 'アカウミガメ', L: 1, v: .38, b: 'cruise', lo: 'turtle', gen: 'turtle', ray: .2 },
  mola:      { name: 'マンボウ', L: 1.3, v: .28, b: 'cruise', lo: 'mola', gen: 'mola' },
  // ウーパールーパー：実物スキャンがないので、体つきの近いブチサンショウウオ（CC0 スキャン）に外えら・ひれ・目を足す（fish/axolotl.js）
  //  ふだんは底でじっとしていて、ときどき底をゆっくり歩き、たまに水面まで上がって息をする
  axo_wild:   { name: 'ウーパールーパー（野生型）', L: .24, v: .07, b: 'bottom', lo: 'axo', pre: 1, file: 'axolotl', axo: 'wild', tint: [.82, .86, .74], rest: [.72, 12, 40], gulp: .05 },
  axo_leu:   { name: 'ウーパールーパー（リューシスティック）', L: .23, v: .07, b: 'bottom', lo: 'axo', pre: 1, file: 'axolotl', axo: 'leu', rest: [.72, 12, 40], gulp: .05 },
  axo_gold:   { name: 'ウーパールーパー（ゴールデン）', L: .22, v: .07, b: 'bottom', lo: 'axo', pre: 1, file: 'axolotl', axo: 'gold', rest: [.72, 12, 40], gulp: .05 },
  axo_mel:   { name: 'ウーパールーパー（ブラック）', L: .23, v: .07, b: 'bottom', lo: 'axo', pre: 1, file: 'axolotl', axo: 'mel', rest: [.72, 12, 40], gulp: .05 }
}

/* ============ 展示テーマ（水槽ごとに選べる） ============
   ref：この数を入れるときの水量の目安(m³)。水槽の水量に合わせて数を増減する */
const THEMES = {
  whaleshark: { name: 'ジンベエザメの大水槽', ref: 14000, fish: { whale: 2, sardine: 400, fusilier: 160, katsuo: 40, buri: 18, yellowfin: 8, maguro: 5, hammer: 3, blueshark: 2, tobiei: 8, akaei: 2, nekozame: 2 } },
  kuroshio: { name: '黒潮の回遊魚', ref: 150, fish: { sardine: 260, fusilier: 50, katsuo: 24, buri: 10, yellowfin: 6, maguro: 3, blueshark: 2, hammer: 2, tobiei: 2, akaei: 2, nekozame: 2 } },
  reef:     { name: '岩礁の魚', ref: 12, fish: { fusilier: 14, hatatate: 4, kinchaku: 3, fugu: 3, lionfish: 2, parrot: 2, akahata: 2, matsukasa: 2 } },
  river:    { name: '川と湖の魚', ref: 12, fish: { tabira: 26, oikawa: 18, kawamutsu: 12, funa: 5, mugitsuku: 5, koi: 3, unagi: 1 } },
  pond:     { name: '金魚とメダカ', ref: 3, fish: { medaka: 24, wakin: 8, mugitsuku: 3, paradise: 2 } },
  monster:  { name: '大型淡水魚', ref: 20, fish: { barramundi: 3, koi: 3, funa: 8, unagi: 2 } },
  sharks:   { name: 'サメの大水槽（回遊するサメ）', ref: 3600, fish: { akashumoku: 3, hammer: 2, sumitsuki: 4, blueshark: 2, shirozame: 6, hoshizame: 6, tobiei: 2, sardine: 160 } },
  sharkfloor: { name: '海底のサメ（ネコザメのなかま）', ref: 60, fish: { nekozame: 4, nanuka: 4, nagasaki: 5, kasuzame: 2, uchiwa: 2 } },
  tunnel:   { name: 'トンネル水槽（回遊魚とエイ）', ref: 4500, fish: { sardine: 380, fusilier: 120, katsuo: 24, buri: 12, hammer: 2, tobiei: 5, akaei: 2, nekozame: 2, blueshark: 1 } },
  tunnelreef: { name: 'トンネル水槽（岩礁の魚）', ref: 3800, fish: { fusilier: 150, hatatate: 14, kinchaku: 10, fugu: 8, lionfish: 6, parrot: 8, akahata: 8, matsukasa: 10, tobiei: 1 } },
  // 奥が陸の水槽（川の水辺）：land は陸の作り方
  keiryu:   { name: '渓流（日本の山あいの川）', ref: 30, fish: { kawamutsu: 24, oikawa: 30, tabira: 20, mugitsuku: 8, unagi: 1 }, land: 'keiryu' },
  jungle:   { name: '熱帯雨林の川', ref: 30, fish: { barramundi: 3, paradise: 16 }, land: 'jungle' },
  xochimilco: { name: 'ソチミルコの水路（ウーパールーパー）', ref: 240, fish: { axo_wild: 30, axo_leu: 40, axo_gold: 15, axo_mel: 15 }, land: 'xochimilco' },
  mola:     { name: 'マンボウの大水槽', ref: 2000, fish: { mola: 14, sardine: 90 } },
  turtle:   { name: 'ウミガメ', ref: 600, fish: { turtle: 5, fusilier: 30, hatatate: 4, kinchaku: 3 } },
  // 海獣用の大水槽（中は Pod が泳ぐ）
  bluewhale:{ name: 'シロナガスクジラ', ref: 1, fish: {}, pods: { bluewhale: 3 } },
  belugas:  { name: 'シロイルカ（ベルーガ）', ref: 1, fish: {}, pods: { beluga: 4 } },
  none:     { name: '魚を入れない', ref: 1, fish: {} }
}
// おまかせ：大きさとガラスの色から決める
function autoTheme(o) {
  const big = o.w >= 8 || o.d >= 8 || (o.h >= 4 && Math.max(o.w, o.d) >= 5)
  if (big) return 'kuroshio'
  if (o.w * o.d <= 4 || o.h < 1.8) return 'pond'
  return o.tone === 1 ? 'river' : o.tone === 3 ? 'monster' : 'reef'
}
const themeOf = o => THEMES[o.fish] ? o.fish : autoTheme(o)

/* ============ 水槽の中の、泳げる範囲 ============ */
function waterBox(o) {
  const f = Math.min(.49, o.h * .28)
  const b = {
    min: new T.Vector3(o.x + .1, (o.base || 0) + f + .14, o.z + .1),
    max: new T.Vector3(o.x + o.w - .1, (o.base || 0) + o.h - .22, o.z + o.d - .1)
  }
  // 奥が陸の水槽：手前の水の中だけ（岸の斜面から少し離す）
  if (o.land) { landClip(o, b); b.max.y -= .1; const s = o.landSide; if (s === "n") b.min.z += 1.3; if (s === "s") b.max.z -= 1.3; if (s === "w") b.min.x += 1.3; if (s === "e") b.max.x -= 1.3; if (THEMES[themeOf(o)]?.land === 'xochimilco') b.min.y += .1 }
  return b
}
// その生き物が無理なく泳げる大きさか
function fits(sp, box) {
  const w = box.max.x - box.min.x, d = box.max.z - box.min.z, h = box.max.y - box.min.y
  const short = Math.min(w, d), long = Math.max(w, d)
  if (sp.b === 'cruise') return short >= sp.L * 1.5 && long >= sp.L * 4 && h >= sp.L * .7
  if (sp.b === 'school') return short >= sp.L * 5 && h >= sp.L * 3
  return short >= sp.L * 2.2 && h >= sp.L * (sp.ray ? .6 : 1.2)
}
function plan(o) { return planBox(themeOf(o), waterBox(o)) }
function planBox(theme, box) {
  const th = THEMES[theme]
  const vol = (box.max.x - box.min.x) * (box.max.y - box.min.y) * (box.max.z - box.min.z)
  const k = clamp(vol / th.ref, .3, 3)
  const out = []
  for (const [key, n0] of Object.entries(th.fish)) {
    const sp = SP[key]; if (!fits(sp, box)) continue
    // 大きな魚は、水槽が大きくても増やしすぎない（狭く見えないように）
    let n = Math.round(n0 * (sp.L >= 1 ? Math.min(k, 1.3) : k)); if (n0 > 0 && n < 1) n = 1
    if (sp.b === 'school' && n < 6) n = Math.min(6, Math.round(n0 * .5) || 1)
    if (n > 0) out.push([key, Math.min(n, th.ref >= 10000 && !globalThis.shiosaiLite ? 800 : 400)])
  }
  return out
}

/* ============ 3D モデル ============ */
const loader = new GLTFLoader()
const cache = {}
async function fetchModel(key) {
  // スマホ：大群で泳ぐ小さな魚は、三角形を 1/4 にした軽い形（tank/models/lo）
  const lo = globalThis.shiosaiLite && ['sardine', 'fusilier', 'axolotl'].includes(SP[key].file || key)
  const base = new URL((lo ? 'lo/' : '') + (SP[key].file || key) + '.glb', MODELS).href
  let buf
  try { const r = await fetch(base); if (!r.ok) throw 0; buf = await r.arrayBuffer() }
  catch {
    // .glb を返せない場所（一部のプレビュー）向け：Base64 にした同じファイル
    const r = await fetch(base + '.json'); if (!r.ok) throw new Error('HTTP ' + r.status)
    const s = atob(await r.json()), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i)
    buf = u.buffer
  }
  return new Promise((res, rej) => loader.parse(buf, '', res, rej))
}
// 体の長さを1、頭を +X、背を +Y にそろえる。aU＝頭0〜尾1（エイは体の中心0〜翼の先1）
function normalize(root, sp) {
  root.updateMatrixWorld(true)
  const parts = []
  root.traverse(o => {
    if (!o.isMesh || !o.geometry?.attributes.position) return
    const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld)
    if (sp.ray) g.applyMatrix4(new T.Matrix4().makeRotationX(Math.PI / 2))
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k)
    g.morphAttributes = {}
    parts.push({ g, mat: Array.isArray(o.material) ? o.material[0] : o.material })
  })
  if (!parts.length) throw new Error('no mesh')
  const box = new T.Box3(); parts.forEach(p => { p.g.computeBoundingBox(); box.union(p.g.boundingBox) })
  const size = box.getSize(new T.Vector3()).toArray(), c = box.getCenter(new T.Vector3())
  let ax = [0, 1, 2].sort((a, b) => size[b] - size[a])
  if (ax[1] !== 1 && ax[2] === 1 && size[1] > size[ax[1]] * .8) ax = [ax[0], 1, ax[1]]
  if (sp.pre) ax = [0, 1, 2]
  const L = size[ax[0]]
  const build = sx => {
    const e = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; e[0][ax[0]] = sx / L; e[1][ax[1]] = 1 / L
    const det = (a, b, d) => a[0] * (b[1] * d[2] - b[2] * d[1]) - a[1] * (b[0] * d[2] - b[2] * d[0]) + a[2] * (b[0] * d[1] - b[1] * d[0])
    e[2][ax[2]] = 1 / L; if (det(e[0], e[1], e[2]) < 0) e[2][ax[2]] = -1 / L
    return new T.Matrix4().set(...e[0], 0, ...e[1], 0, ...e[2], 0, 0, 0, 0, 1).multiply(new T.Matrix4().makeTranslation(-c.x, -c.y, -c.z))
  }
  // 頭の向きを推定：両端の幅を比べる（幅の広い側が頭）
  const M0 = build(1), v = new T.Vector3(); let wh = 0, nh = 0, wt = 0, nt = 0
  for (const p of parts) {
    const a = p.g.attributes.position
    for (let i = 0; i < a.count; i += 3) { v.fromBufferAttribute(a, i).applyMatrix4(M0); if (v.x > .35) { wh += Math.abs(v.z); nh++ } else if (v.x < -.35) { wt += Math.abs(v.z); nt++ } }
  }
  const autoFlip = nh && nt && wh / nh < wt / nt
  const M = build(autoFlip !== !!sp.flip ? -1 : 1)
  for (const p of parts) {
    p.g.applyMatrix4(M); if (!p.g.attributes.normal) p.g.computeVertexNormals()
    const a = p.g.attributes.position, u = new Float32Array(a.count)
    let zm = 1e-4; if (sp.ray) for (let i = 0; i < a.count; i++) zm = Math.max(zm, Math.abs(a.getZ(i)))
    for (let i = 0; i < a.count; i++) u[i] = sp.ray ? clamp(Math.abs(a.getZ(i)) / zm, 0, 1) : clamp(.5 - a.getX(i), 0, 1)
    p.g.setAttribute('aU', new T.BufferAttribute(u, 1))
  }
  return parts
}
// 頂点を動かして泳がせる材質：尾の波、曲がるときのしなり、エイの羽ばたき
function swimMaterial(src, sp, U) {
  const lo = LOCO[sp.lo]
  const m = src && src.isMeshStandardMaterial ? src.clone() : new T.MeshStandardMaterial({ map: src?.map || null, color: src?.color || 0xbbbbbb, roughness: .55 })
  m.side = T.DoubleSide
  if (sp.tint && m.map) m.color.setRGB(...sp.tint)
  // 館内の照明は上からなので、腹側が暗くなりすぎないよう少しだけ自分の色で光らせる
  // 体の色の型（ウーパールーパー）：スキャンの模様の濃淡だけを使い、色を置きかえる
  if (m.map) { m.emissiveMap = m.map; m.emissive = new T.Color(sp.tint ? .12 : .16, sp.tint ? .1 : .16, sp.tint ? .08 : .17) }
  const env = lo.env || [0, 0, 0]
  m.onBeforeCompile = sh => {
    sh.uniforms.uAmp = { value: sp.ray || lo.amp * (sp.ampK ?? 1) }
    sh.uniforms.uWave = { value: lo.wave }
    sh.uniforms.uEnv = { value: new T.Vector3(...env) }
    sh.vertexShader = 'attribute float aU; attribute vec3 aSw; uniform float uAmp, uWave; uniform vec3 uEnv;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float ph = aSw.x;
        ${sp.ray ? `
        float fl = sin(ph - aU * 1.6);
        transformed.y += fl * uAmp * (.5 + .5 * aSw.z) * pow(aU, 1.6);` : `
        float env = uAmp * aSw.z * max(uEnv.x + uEnv.y * aU + uEnv.z * aU * aU, 0.0);
        float xc = aU - .5;
        transformed.z += sin(ph - aU * uWave) * env + aSw.y * xc * xc * .5;`}`)
  }
  m.customProgramCacheKey = () => 'shiosai-fish-' + (sp.ray ? 'ray' : 'body')
  // 水槽の水：通ってきた水の色、水面から落ちる光の網目
  return U ? waterPatch(m, U) : m
}
// コードで作った形：体・ひれ・目の3つ。長さ1、頭が +X、背が +Y、aU＝頭0〜尾1（マンタは体の中心0〜翼の先1）
async function procedural(key) {
  const S = await import('../tank/species.js'), def = S.SPECIES[SP[key].proc]
  const geos = S.speciesGeometry(def), mats = S.fishMaterials(def, m => m, null), parts = []
  for (const k of ['body', 'fins', 'eyes']) {
    if (!geos[k] || !mats[k]) continue
    const g = geos[k].clone()
    for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'aU'].includes(a)) g.deleteAttribute(a)
    if (!g.attributes.normal) g.computeVertexNormals()
    parts.push({ g, mat: mats[k] })
  }
  return parts
}
function assets(key) {
  if (SP[key].proc) return cache[key] ||= procedural(key)
  if (SP[key].gen) return cache[key] ||= import('./creatures.js').then(C => C[SP[key].gen]())
  return cache[key] ||= fetchModel(key).then(g => {
    const sp = SP[key], parts = normalize(g.scene, sp)
    for (const p of parts) p.lo = coarse(p.g)
    return sp.axo ? import('./axolotl.js').then(A => A.axolotl(parts, sp.axo)) : parts
  })
}

/* ============ 群れ（水槽ひとつの、ひと種類） ============ */
const ST_GO = 0, ST_HOVER = 1, ST_REST = 2
class School {
  constructor(key, n, box, root, U) {
    this.U = U
    const sp = this.sp = SP[key]; this.key = key; this.n = n; this.box = box
    this.lo = LOCO[sp.lo]
    this.mat = new T.Matrix4(); this.q = new T.Quaternion(); this.e = new T.Euler(0, 0, 0, 'YZX'); this.v = new T.Vector3(); this.sc = new T.Vector3()
    const L = sp.L
    this.p = new Float32Array(n * 3); this.th = new Float32Array(n); this.ps = new Float32Array(n)
    this.s = new Float32Array(n); this.w = new Float32Array(n); this.ph = new Float32Array(n)
    this.goal = new Float32Array(n * 3); this.tm = new Float32Array(n); this.st = new Uint8Array(n)
    this.kick = new Float32Array(n); this.cr = new Float32Array(n)
    this.sw = new Float32Array(n * 3)
    // 体の大きさ・速さの個体差
    this.size = new Float32Array(n)
    // 群れ全体の行き先
    this.G = new T.Vector3(); this.Gt = 0
    const lo = this.lim(L)
    for (let i = 0; i < n; i++) {
      this.size[i] = L * (.88 + Math.random() * .24)
      this.cr[i] = sp.v * (.85 + Math.random() * .3)
      this.p[i * 3] = lo.min.x + Math.random() * (lo.max.x - lo.min.x)
      this.p[i * 3 + 1] = sp.b === 'bottom' ? lo.min.y : lo.min.y + (.25 + .55 * Math.random()) * (lo.max.y - lo.min.y)
      this.p[i * 3 + 2] = lo.min.z + Math.random() * (lo.max.z - lo.min.z)
      this.th[i] = Math.random() * TAU; this.s[i] = this.cr[i] * .7; this.ph[i] = Math.random() * TAU
      this.tm[i] = Math.random() * 3
      this.pick(i)
    }
    if (sp.b === 'school') {
      // 群れははじめ、ひとかたまりで置く
      const c = new T.Vector3(); this.schoolGoal(c); const r = Math.cbrt(n) * L * 1.2
      for (let i = 0; i < n; i++) {
        this.p[i * 3] = clamp(c.x + (Math.random() - .5) * r * 2, lo.min.x, lo.max.x)
        this.p[i * 3 + 1] = clamp(c.y + (Math.random() - .5) * r, lo.min.y, lo.max.y)
        this.p[i * 3 + 2] = clamp(c.z + (Math.random() - .5) * r * 2, lo.min.z, lo.max.z)
        this.th[i] = 0
      }
      this.schoolGoal(this.G)
    }
    this.meshes = []; this.root = root
    this.dead = false
    assets(key).then(parts => { if (!this.dead) this.attach(parts) }).catch(e => console.warn('魚のモデルを読み込めませんでした:', key, e))
  }
  // 体の大きさのぶん、壁から離した範囲
  lim(L) {
    const m = Math.max(.05, L * .55), b = this.box
    const r = { min: b.min.clone().addScalar(m), max: b.max.clone().addScalar(-m) }
    r.min.y = b.min.y + Math.max(.04, L * (this.sp.ray ? .08 : .25)); r.max.y = Math.max(r.min.y + .01, b.max.y - L * .3)
    for (const a of ['x', 'z']) if (r.min[a] > r.max[a]) r.min[a] = r.max[a] = (b.min[a] + b.max[a]) / 2
    return r
  }
  rndIn(out, zone = [.15, .9]) {
    const r = this.lim(this.sp.L), tb = this.box.tube
    for (let k = 0; k < 10; k++) {
      out.set(r.min.x + Math.random() * (r.max.x - r.min.x), r.min.y + (zone[0] + Math.random() * (zone[1] - zone[0])) * (r.max.y - r.min.y), r.min.z + Math.random() * (r.max.z - r.min.z))
      // トンネルの管の中（空気）は避ける
      if (!tb || Math.hypot((tb.axis === 'x' ? out.z : out.x) - tb.c, out.y - tb.cy) > tb.R + this.sp.L * 1.2) break
    }
    return out
  }
  schoolGoal(out) { return this.rndIn(out, [.25, .8]) }
  // ひとりで泳ぐ魚の、次の行き先と過ごし方
  pick(i) {
    const sp = this.sp, g = this.v
    if (sp.b === 'cruise') {
      // 回遊魚：水槽の遠い側へ大きく
      const r = this.lim(sp.L), px = this.p[i * 3], pz = this.p[i * 3 + 2]
      for (let k = 0; k < 6; k++) { this.rndIn(g, [.2, .85]); if (Math.hypot(g.x - px, g.z - pz) > .45 * Math.hypot(r.max.x - r.min.x, r.max.z - r.min.z)) break }
      this.st[i] = ST_GO; this.tm[i] = 6 + Math.random() * 10
    } else if (sp.b === 'bottom') {
      const [rp, r0, r1] = sp.rest || [.45, 4, 12]
      // たまに水面まで上がって息をする（ウーパールーパー）
      if (sp.gulp && this.st[i] !== ST_GO && Math.random() < sp.gulp) { this.rndIn(g, [.97, 1]); this.st[i] = ST_GO; this.tm[i] = 9 + Math.random() * 5; this.goal[i * 3] = g.x; this.goal[i * 3 + 1] = g.y; this.goal[i * 3 + 2] = g.z; return }
      this.rndIn(g, [0, .12]); const rest = Math.random() < rp
      if (sp.rest && !rest) { const px = this.p[i * 3], pz = this.p[i * 3 + 2], a = Math.random() * TAU, d = sp.L * (2 + Math.random() * 6); g.x = clamp(px + Math.cos(a) * d, g.x - 99, g.x + 99); g.z = pz + Math.sin(a) * d; const r = this.lim(sp.L); g.x = clamp(g.x, r.min.x, r.max.x); g.z = clamp(g.z, r.min.z, r.max.z) }
      this.st[i] = rest ? ST_REST : ST_GO; this.tm[i] = rest ? r0 + Math.random() * (r1 - r0) : 5 + Math.random() * 6
    } else {
      const hover = sp.b === 'solo' && Math.random() < .4
      this.rndIn(g, [.1, .9])
      if (hover) g.set(this.p[i * 3], this.p[i * 3 + 1], this.p[i * 3 + 2])
      this.st[i] = hover ? ST_HOVER : ST_GO; this.tm[i] = hover ? 2 + Math.random() * 5 : 4 + Math.random() * 6
    }
    this.goal[i * 3] = g.x; this.goal[i * 3 + 1] = g.y; this.goal[i * 3 + 2] = g.z
  }
  attach(parts) {
    const n = this.n
    this.im = new T.InstancedBufferAttribute(new Float32Array(n * 16), 16); this.im.setUsage(T.DynamicDrawUsage)
    this.swA = new T.InstancedBufferAttribute(this.sw, 3); this.swA.setUsage(T.DynamicDrawUsage)
    // 画面から外れた群れは描かない：水槽の範囲を包む球で判定する（魚1匹ずつは見ない）
    const b = this.box, sph = new T.Sphere(new T.Vector3((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2), Math.hypot(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z) / 2 + this.sp.L)
    const mk = g => { if (!g) return null; const geo = new T.BufferGeometry(); for (const k in g.attributes) geo.setAttribute(k, g.attributes[k]); if (g.index) geo.setIndex(g.index); geo.setAttribute('aSw', this.swA); return geo }
    this.geos = []
    for (const { g, mat, lo } of parts) {
      const m = swimMaterial(mat, this.sp, this.U)
      const geo = mk(g), lg = mk(lo)
      const mesh = new T.InstancedMesh(lg && this.tier < 3 ? lg : geo, m, n)
      this.geos.push([geo, lg])
      mesh.instanceMatrix = this.im; mesh.boundingSphere = sph; mesh.frustumCulled = true; mesh.castShadow = false; mesh.receiveShadow = false
      // 読み込みより先に「隠す・間引く」が決まっていたら、それに合わせる
      mesh.visible = this.shown !== false
      if (this.tier) mesh.count = Math.max(1, Math.round(n * THIN[this.tier]))
      this.root.add(mesh); this.meshes.push(mesh)
    }
    this.write()
  }
  // lite：遠くて小さく見えるときは、仲間を見ずに行き先だけで泳ぐ（軽い）
  step(dt, t, lite = false) {
    const sp = this.sp, lo = this.lo, n = this.n, P = this.p, school = sp.b === 'school'
    const r = this.lim(sp.L), D = new T.Vector3(), G = this.G
    if (school) {
      // 群れの行き先：着いたら次へ。ときどき、その場で渦を巻く
      let cx = 0, cy = 0, cz = 0; for (let i = 0; i < n; i++) { cx += P[i * 3]; cy += P[i * 3 + 1]; cz += P[i * 3 + 2] }
      cx /= n; cy /= n; cz /= n
      this.Gt -= dt
      if (this.Gt < 0 || Math.hypot(G.x - cx, G.y - cy, G.z - cz) < sp.L * 4) { this.schoolGoal(G); this.Gt = 6 + Math.random() * 8 }
      this.cx = cx; this.cy = cy; this.cz = cz
    }
    const K = lite ? 0 : Math.min(n - 1, 14), stride = Math.max(1, Math.floor((n - 1) / Math.max(K, 1)))
    for (let i = 0; i < n; i++) {
      const i3 = i * 3, L = this.size[i], cr = this.cr[i]
      let px = P[i3], py = P[i3 + 1], pz = P[i3 + 2]
      const th = this.th[i], ps = this.ps[i], cp = Math.cos(ps)
      const fx = Math.cos(th) * cp, fy = Math.sin(ps), fz = -Math.sin(th) * cp
      let want = cr
      D.set(0, 0, 0)
      if (school) {
        // 仲間：近すぎれば離れ、向きと速さをそろえ、群れの中心へ寄る。真後ろの仲間は見えない
        let ax = 0, ay = 0, az = 0, sx = 0, sy = 0, sz = 0, cnt = 0, vs = 0
        const R = L * 4, Rs = L * 1.1
        for (let k = 1; k <= K; k++) {
          const j = (i + k * stride + (t * 7 | 0)) % n; if (j === i) continue
          const dx = P[j * 3] - px, dy = P[j * 3 + 1] - py, dz = P[j * 3 + 2] - pz, d = Math.hypot(dx, dy, dz)
          if (d > R || d < 1e-5) continue
          if ((dx * fx + dy * fy + dz * fz) / d < -.75) continue
          const cj = Math.cos(this.ps[j])
          ax += Math.cos(this.th[j]) * cj; ay += Math.sin(this.ps[j]); az += -Math.sin(this.th[j]) * cj; vs += this.s[j]; cnt++
          if (d < Rs) { const k2 = (Rs - d) / Rs / d; sx -= dx * k2; sy -= dy * k2; sz -= dz * k2 }
        }
        if (cnt) {
          D.x += ax / cnt * 1.1; D.y += ay / cnt * .6; D.z += az / cnt * 1.1
          want = clamp(vs / cnt, cr * .6, cr * 1.3) * .4 + cr * .6
        }
        D.x += sx * 2.2; D.y += sy * 2.2; D.z += sz * 2.2
        const tx = (G.x - px) * .7 + (this.cx - px) * .5, ty = (G.y - py) * .7 + (this.cy - py) * .5, tz = (G.z - pz) * .7 + (this.cz - pz) * .5
        const tl = Math.hypot(tx, ty, tz) || 1; D.x += tx / tl * .8; D.y += ty / tl * .5; D.z += tz / tl * .8
        // 小さな魚は「尾を振って加速し、すっと滑る」を繰り返す
        if (L < .3) { this.kick[i] -= dt; if (this.kick[i] < 0) this.kick[i] = .5 + Math.random() * 1.2; want *= .8 + .45 * Math.exp(-((1.7 - this.kick[i]) % 1.7) * 3) }
      } else {
        this.tm[i] -= dt
        const gx = this.goal[i3] - px, gy = this.goal[i3 + 1] - py, gz = this.goal[i3 + 2] - pz, gd = Math.hypot(gx, gy, gz)
        if (this.tm[i] < 0 || (this.st[i] === ST_GO && gd < L * 1.2)) this.pick(i)
        const st = this.st[i]
        if (st === ST_GO) { D.set(gx / (gd || 1), gy / (gd || 1), gz / (gd || 1)); if (gd < L * 4) want *= .55 + .45 * gd / (L * 4) }
        else {
          // 漂う・底で休む：少しだけ向きを変えながら、ほとんど止まっている
          want = st === ST_REST ? 0 : cr * .06
          D.set(fx + Math.sin(t * .3 + i) * .4, -fy * .5, fz + Math.cos(t * .27 + i * 2) * .4)
          if (gd > L * 1.3) { D.set(gx / gd, gy / gd, gz / gd); want = cr * .3 }
        }
        if (sp.b === 'bottom') D.y -= .3
      }
      // ガラスや水面・底：少し先を見て、ぶつかる前に向きを変える
      const s0 = Math.max(this.s[i], cr * .3)
      const la = s0 * 1.2 + Math.min(s0 / (s0 / (lo.rmin * L) + lo.piv), 3) * 1.3 + L * .3
      const lx = px + fx * la, ly = py + fy * la * .6, lz = pz + fz * la
      let urg = 0
      const push = (v, a, b) => v < a ? (a - v) / la : v > b ? (b - v) / la : 0
      const ux = push(lx, r.min.x, r.max.x), uy = push(ly, r.min.y, r.max.y), uz = push(lz, r.min.z, r.max.z)
      urg = Math.hypot(ux, uz)
      D.x += ux * 4; D.y += uy * 3; D.z += uz * 4
      // トンネルの管：少し先が管にかかりそうなら、管から離れる向きへ
      const tb = this.box.tube
      if (tb) {
        const ax = tb.axis === 'x', du = (ax ? lz : lx) - tb.c, dv = ly - tb.cy, rr = Math.hypot(du, dv), Rm = tb.R + L * .9
        if (rr < Rm) { const k = (Rm - rr) / Rm * 5 / (rr || 1); if (ax) D.z += du * k; else D.x += du * k; D.y += Math.max(dv, 0) * k; urg = Math.max(urg, .6) }
      }
      // 向きを決める（頭の向きに進む。体ごと弧を描いて曲がる）
      const dl = Math.hypot(D.x, D.z)
      let e = dl > 1e-4 ? wrap(Math.atan2(-D.z, D.x) - th) : 0
      if (Math.abs(e) > 2.3) {
        // ほぼ真後ろへ向き直すときは、水槽の広い側へ回る
        // 左へ曲がる向き（th が増える向き）＝ (-sinθ, -cosθ)
        const side = -Math.sin(th) * ((r.min.x + r.max.x) / 2 - px) - Math.cos(th) * ((r.min.z + r.max.z) / 2 - pz)
        e = Math.abs(e) * (side >= 0 ? 1 : -1)
      }
      const sNow = this.s[i]
      const wmax = sNow / (lo.rmin * L) + lo.piv * (L < .5 ? 1 : .6)
      const tau = L > 1 ? .6 : .3
      const wt = clamp(e * 2.2, -wmax, wmax)
      this.w[i] += (wt - this.w[i]) * Math.min(1, dt / tau)
      this.th[i] = wrap(th + this.w[i] * dt)
      const maxP = sp.ray || sp.b === 'bottom' ? .25 : sp.L > 1 ? .3 : .5
      const pt = clamp(Math.atan2(D.y, Math.max(dl, 1e-3)), -maxP, maxP)
      this.ps[i] += (pt - this.ps[i]) * Math.min(1, dt * 1.6)
      // 速さ：急に曲がるときやガラスの近くでは落とす
      want *= 1 - .45 * Math.min(Math.abs(e) / Math.PI, 1)
      if (urg > .3) want *= 1 - .35 * Math.min(urg - .3, 1)
      this.s[i] += (want - sNow) * Math.min(1, dt * (want > sNow ? 1.4 : .9))
      const s = this.s[i], c2 = Math.cos(this.ps[i])
      px += Math.cos(this.th[i]) * c2 * s * dt; py += Math.sin(this.ps[i]) * s * dt; pz += -Math.sin(this.th[i]) * c2 * s * dt
      P[i3] = clamp(px, r.min.x, r.max.x); P[i3 + 1] = clamp(py, r.min.y, r.max.y); P[i3 + 2] = clamp(pz, r.min.z, r.max.z)
      if (tb) {
        // 管のアクリルにめり込まない
        const ax = tb.axis === 'x', u = ax ? P[i3 + 2] : P[i3], du = u - tb.c, dv = P[i3 + 1] - tb.cy, rr = Math.hypot(du, dv), Rm = tb.R + L * .4
        if (rr < Rm) {
          const k = rr > 1e-3 ? Rm / rr : 0, nu = rr > 1e-3 ? tb.c + du * k : tb.c, nv = rr > 1e-3 ? tb.cy + Math.max(dv, 0) * k : tb.cy + Rm
          if (ax) P[i3 + 2] = nu; else P[i3] = nu
          P[i3 + 1] = dv < 0 ? Math.max(P[i3 + 1], tb.cy) : nv
          if (dv < 0) { if (ax) P[i3 + 2] = tb.c + Math.sign(du || 1) * Rm; else P[i3] = tb.c + Math.sign(du || 1) * Rm }
        }
      }
      // 尾の振り：1回振るごとに stride×体長 進む。止まっていても胸びれ・尾を小さく動かす
      const hz = Math.max(s / (lo.stride * L), sp.ray ? .25 : .9 / Math.sqrt(L * 4 + .2))
      this.ph[i] = (this.ph[i] + TAU * hz * dt) % (TAU * 100)
      this.sw[i3] = this.ph[i]
      this.sw[i3 + 1] = clamp(this.w[i] / Math.max(s, cr * .35) * L, -1.4, 1.4)
      this.sw[i3 + 2] = clamp(.3 + .7 * s / cr, .25, 1.25)
    }
    this.write()
  }
  write() {
    if (!this.im) return
    const a = this.im.array, P = this.p
    for (let i = 0; i < this.n; i++) {
      const roll = -this.w[i] * this.lo.bank * clamp(this.s[i] / this.cr[i], 0, 1.3)
      this.e.set(roll, this.th[i], this.ps[i])
      this.q.setFromEuler(this.e)
      this.v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); const L = this.size[i]; this.sc.set(L, L, L)
      this.mat.compose(this.v, this.q, this.sc); this.mat.toArray(a, i * 16)
    }
    this.im.needsUpdate = true; this.swA.needsUpdate = true
  }
  show(v) { if (this.shown === v) return; this.shown = v; for (const m of this.meshes) m.visible = v }
  // 遠くの群れは一部だけ描く（小さくて数えられないので、少なくても見た目は変わらない）
  thin(k) { const c = Math.max(1, Math.round(this.n * k)); for (const m of this.meshes) if (m.isInstancedMesh) m.count = c }
  // 大きく見えるとき（tier 3）だけ細かい形、それ以外は軽い形
  lod(t) { if (!this.geos) return; this.meshes.forEach((m, i) => { const [hi, lo] = this.geos[i] || []; const g = lo && t < 3 ? lo : hi; if (g && m.geometry !== g) m.geometry = g }) }
  dispose() { this.dead = true; for (const m of this.meshes) { this.root.remove(m); m.material.dispose() } for (const [a, b] of this.geos || [[]]) { a?.dispose(); b?.dispose() } this.meshes = [] }
}

/* ============ 館内への組み込み ============ */
// 魚を水槽に入れる。長い水槽では、群れを何組かに分けて端から端まで散らす
// （1つの群れは1か所に集まるので、そのままだと大水槽の端に魚がいなくなる）
function spawn(list, box, root, U) {
  const out = []
  const lx = box.max.x - box.min.x, lz = box.max.z - box.min.z, axis = lx >= lz ? 'x' : 'z', long = Math.max(lx, lz)
  for (const [k, n] of list) {
    let parts = SP[k].b === 'school' && long > 28 ? Math.min(6, Math.round(long / 16)) : 1
    while (parts > 1 && n / parts < 8) parts--
    if (parts === 1) { out.push(new School(k, n, box, root, U)); continue }
    const seg = long / parts
    for (let i = 0; i < parts; i++) {
      const b = { min: box.min.clone(), max: box.max.clone(), tube: box.tube }
      b.min[axis] = Math.max(box.min[axis], box.min[axis] + seg * (i - .2)); b.max[axis] = Math.min(box.max[axis], box.min[axis] + seg * (i + 1.2))
      out.push(new School(k, Math.round(n / parts), b, root, U))
    }
  }
  return out
}
function tankKey(o, m) { return [o.x, o.z, o.w, o.d, o.h, o.tone, themeOf(o), o.air || 0, o.air && m ? L.wallSide(m, o) : '', o.land || 0, o.landSide || '', o.wl || 0].join(',') }
function sync(s, m) {
  if (s.renderer?.soft) return
  if (!s.fish) { s.fish = new Map(); s.fishRoot = new T.Group(); s.fishRoot.name = 'fish'; s.scene.add(s.fishRoot) }
  // 地下の観覧室
  const gk = JSON.stringify(m.galleries || [])
  if (s.galleryKey !== gk) { s.gallery?.dispose(); s.gallery = makeGalleries(m); if (s.gallery) s.fishRoot.add(s.gallery.group); s.galleryKey = gk }
  // 床の案内灯
  const uk = JSON.stringify([m.walls, m.items.map(o => [o.x, o.z, o.w, o.d, o.kind]), m.galleries, m.features, Object.keys(m.tiles).length, m.moods])
  if (s.guideKey !== uk) { s.floorGuide?.dispose(); s.floorGuide = null; try { s.floorGuide = makeGuides(m) } catch (e) { console.warn('案内灯を作れませんでした', e) } if (s.floorGuide) s.fishRoot.add(s.floorGuide.group); s.guideKey = uk }
  // 解説パネル
  const pk = JSON.stringify([m.items.map(o => [o.id, o.kind, o.x, o.z, o.w, o.d, o.h, o.fish]), m.features, m.walls === s.panelWalls])
  if (s.panelKey !== pk) {
    s.panels?.dispose(); s.panels = null
    try { s.panels = makePanels(m, { tank: o => { const k = themeOf(o); return k === 'none' ? null : { name: THEMES[k].name, keys: [...Object.keys(THEMES[k].fish), ...Object.keys(THEMES[k].pods || {})] } }, pool: o => { const k = poolThemeOf(o); return k === 'whales' ? 'beluga' : k } }) } catch (e) { console.warn('解説パネルを作れませんでした', e) }
    if (s.panels) s.fishRoot.add(s.panels.group); s.panelKey = pk; s.panelWalls = m.walls
  }
  // クラゲの部屋・イルカのショー会場
  const fk = JSON.stringify([m.features || [], m.items.filter(o=>o.front).map(o=>[o.x,o.z,o.w,o.d,o.h,o.front])])
  if (s.featureKey !== fk) { s.features?.dispose(); s.features = makeFeatures(m); if (s.features) s.fishRoot.add(s.features.group); s.featureKey = fk }
  // 上の階の床と階段
  const dk = JSON.stringify([m.decks || [], m.backstage || []])
  if (s.deckKey !== dk) { s.decks?.dispose(); s.decks = makeDecks(m); if (s.decks) s.fishRoot.add(s.decks.group); s.deckKey = dk }
  const seen = new Set()
  for (const o of m.items) {
    if (o.kind === 'pool') { seen.add(o.id); syncPool(s, o); continue }
    if (o.kind !== 'tank') continue
    seen.add(o.id)
    const key = tankKey(o, m), old = s.fish.get(o.id)
    if (old && old.key === key) continue
    if (old) { old.schools.forEach(x => x.dispose()); old.tank.dispose() }
    const theme = themeOf(o), tank = makeTank(o, theme, { back: o.hex === 1 ? null : L.wallSide(m, o), sky: o.hex === 2 || (m.backstage || []).some(b => b.open && o.x < b.x + b.w && o.x + o.w > b.x && o.z < b.z + b.d && o.z + o.d > b.z) }), box = waterBox(o)
    if (tank.tube) box.tube = tank.tube
    s.fishRoot.add(tank.group)
    // 泡の装置（壁の側に置く。壁がなければ奥の辺）
    // 奥が陸の水槽：岩の壁・滝・小川・陸の植物と生き物
    if (o.land) { try { const p = paludarium(o, THEMES[theme]?.land || 'keiryu', tank.wbox, tank.U); tank.group.add(p.group); const d0 = tank.dispose; tank.dispose = () => { p.dispose(); d0.call(tank) } } catch (e) { console.warn('水辺の陸を作れませんでした', e) } }
    if (o.air) { const b = makeBubbles(o, box, L.wallSide(m, o) || 'n', o.air); tank.group.add(b.group); const d0 = tank.dispose; tank.dispose = () => { b.dispose(); d0.call(tank) } }
    const schools = spawn(plan(o), box, s.fishRoot, tank.U)
    // クジラなど海獣の大水槽：水面は水槽のてっぺん
    for (const [k, n] of Object.entries(THEMES[theme]?.pods || {})) schools.push(new Pod(k, n, { box: { min: box.min.clone(), max: box.max.clone() }, shelf: null, round: o.hex ? { cx: o.x + o.w / 2, cz: o.z + (o.hex === 2 ? 0 : o.d / 2), R: o.w / 2 * .866 - .5 } : null, surf: tank.wbox.max.y }, s.fishRoot, tank.U))
    s.fish.set(o.id, { key, box, tank, schools })
  }
  // アクリルトンネルの水槽
  ;(m.tunnels || []).forEach((t, i) => {
    const id = 'tunnel' + i, key = [t.x, t.z, t.w, t.d, t.fish || ''].join(','), old = s.fish.get(id)
    seen.add(id)
    if (old && old.key === key) return
    if (old) { old.schools.forEach(x => x.dispose()); old.tank.dispose() }
    const theme = THEMES[t.fish] ? t.fish : 'tunnel'
    const tank = makeTunnel({ ...t, h: L.TUNNEL_H }, theme === 'tunnelreef' ? 'reef' : 'kuroshio', L.TUNNEL_SIDE)
    s.fishRoot.add(tank.group)
    const box = { min: tank.wbox.min.clone().addScalar(.1), max: tank.wbox.max.clone().addScalar(-.15), tube: tank.tube }
    s.fish.set(id, { key, box, tank, schools: spawn(planBox(theme, box), box, s.fishRoot, tank.U) })
  })
  for (const [id, f] of s.fish) if (!seen.has(id)) { f.schools.forEach(x => x.dispose()); f.tank.dispose(); s.fish.delete(id) }
  // どの部屋にあるか（壁の向こうを描かないため）。部屋の分け方が変わることもあるので毎回
  if (s.rooms) {
    for (const o of m.items) { const f = s.fish.get(o.id); if (f) f.fp = Cull.footprint(s.rooms, o.x, o.z, o.w, o.d) }
    ;(m.tunnels || []).forEach((t, i) => { const f = s.fish.get('tunnel' + i); if (f) f.fp = Cull.footprint(s.rooms, t.x, t.z, t.w, t.d) })
  }
  // 海の魚（一度だけ）
  if (s.world && !s.seaFish) s.seaFish = World.SEA_SCHOOLS.map(({ theme, box }) => planBox(theme, box).map(([k, n]) => new School(k, n, box, s.fishRoot, s.world.U))).flat()
  // 魚のいない水槽も、水面や光は動き続ける
  s.hasFish = s.fish.size > 0 || !!s.seaFish?.length
}
// プール：澄んだ水と、海獣・ペンギン
function syncPool(s, o) {
  const outdoor = s.rooms?.at(o.x + o.w / 2, o.z + o.d / 2)?.mood === 'open'
  const win = s.model ? L.poolWindow(s.model, o) : null
  const key = [o.x, o.z, o.w, o.d, o.rot, o.depth, o.shelf, o.beach || 0, o.round || 0, o.profile, poolThemeOf(o), outdoor, o.show || 0, win ? [win.side, win.a0, win.a1, win.y0].join(':') : ''].join(','), old = s.fish.get(o.id)
  if (old && old.key === key) return
  if (old) { old.schools.forEach(x => x.dispose()); old.tank.dispose() }
  const water = makePool(o, outdoor, win), geo = poolGeom(o)
  geo.show = o.show === 1    // ショーのプール：イルカがよく跳ぶ
  s.fishRoot.add(water.group)
  if (o.beach && o.shelf > 0) water.group.add(makeBeach(o, water.U))
  // 見え方の判定には、跳ねたとき・上陸場にいるときの分も含める
  const box = { min: water.wbox.min.clone(), max: water.wbox.max.clone() }; box.max.y += 3
  const pods = poolPlan(o).map(([k, n]) => new Pod(k, n, geo, s.fishRoot, water.U))
  s.fish.set(o.id, { key, box, tank: water, schools: pods })
}
// 見え方ごとの動かし方：視界の外は止めて隠す。小さく見えるものは、まばらに軽く動かす
const FR = new T.Frustum(), PV = new T.Matrix4(), BX = new T.Box3(), CEN = new T.Vector3()
// 歩いているとき、これより遠い水槽は描かない（館内は壁で見えないことが多い。スマホは短め）
const FAR = globalThis.shiosaiLite ? 42 : 75
function tier(cam, box) {
  BX.min.copy(box.min); BX.max.copy(box.max)
  if (!FR.intersectsBox(BX)) return 0
  if (cam.isPerspectiveCamera && BX.distanceToPoint(cam.position) > FAR) return 0
  BX.getCenter(CEN); const r = BX.max.distanceTo(BX.min) * .5
  let frac
  if (cam.isPerspectiveCamera) {
    const d = Math.max(cam.position.distanceTo(CEN) - r * .5, .5)
    frac = r / (d * Math.tan(cam.fov * Math.PI / 360))
  } else {
    frac = r / ((cam.top - cam.bottom) / cam.zoom / 2)
    // スマホの俯瞰で館全体を見ているとき、点にしか見えない水槽の魚は描かない
    if (globalThis.shiosaiLite && frac < .045) return 0
  }
  return globalThis.shiosaiLite ? (frac > .3 ? 3 : frac > .1 ? 2 : 1) : (frac > .22 ? 3 : frac > .07 ? 2 : 1)
}
// スマホは遠くの魚をもっとまばらに動かす
const EVERY = globalThis.shiosaiLite ? [0, 10, 3, 1] : [0, 6, 2, 1]
const THIN = globalThis.shiosaiLite ? [0, .3, .6, 1] : [0, .5, .85, 1]
let last = 0, frame = 0
function run(list, t, dt, now) {
  for (const x of list) {
    x.show(t > 0)
    if (t > 0 && x.thin && x.tier !== t) x.thin(THIN[t])
    if (t > 0 && x.lod && x.tier !== t) x.lod(t)
    x.tier = t
    x.acc = (x.acc || 0) + dt
    // 海獣（数が少なく、大きく速く動く）は、見えていれば毎コマ動かす（間引くとジャンプがかくかくする）
    if (t === 0 || (frame + (x.n & 7)) % (t >= 2 && x instanceof Pod ? 1 : EVERY[t])) continue
    x.step(Math.min(x.acc, .25), now, t < 3); x.acc = 0
  }
}
function step(s) {
  if (!s.fish) return
  const now = performance.now() * .001, dt = clamp(now - (last || now), 0, .05); last = now
  TIME.value = now
  if (dt <= 0) return
  frame++
  const cam = s.camera; cam.updateMatrixWorld(); PV.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); FR.setFromProjectionMatrix(PV)
  s.lod = [0, 0, 0, 0]
  // 館内を歩いているときは、壁の向こうの部屋（扉・ガラスで2つ先より遠い部屋）のものを描かない
  const vis = Cull.visibleRooms(s, cam), lite = globalThis.shiosaiLite
  for (const f of s.fish.values()) {
    const g = f.tank?.group
    const hidden = vis && f.fp && !Cull.seen(vis, f.fp) && BX.copy(f.box).distanceToPoint(cam.position) > 12
    if (g) g.visible = !hidden
    const t = hidden ? 0 : tier(cam, f.box); s.lod[t]++; run(f.schools, t, dt, now)
    // 遠い水槽は、岩・サンゴ・水草だけ描かない。スマホで館全体を見ているときも
    if (g && !hidden) {
      // 岩や水草はあとから読み込まれて増えるので、ときどき（32 コマごと）は見直す
      const far = t === 0 || (lite && !cam.isPerspectiveCamera && t < 2), key = t * 2 + (far ? 1 : 0) + (frame >> 5) * 8
      // 段階が変わったときだけ：遠ければ岩・サンゴ・水草を描かない。遠い水槽では軽い形・半分の株で描く
      if (f.decoKey !== key) {
        f.decoKey = key
        g.traverse(c => {
          if (!c.userData.deco) return
          c.visible = !far
          if (!c.isMesh) return
          // 軽い形は遠い水槽（tier 1）だけ：中くらいの距離で使うと、岩が丸い饅頭のように見える
          const hi = c.userData.hiGeo ||= c.geometry, lo = hi.userData.lo; c.geometry = lo && t < (lite ? 3 : 2) ? lo : hi
          if (c.isInstancedMesh && !c.userData.keepCount) { c.userData.n0 ??= c.count; c.count = t < 2 ? Math.ceil(c.userData.n0 / 2) : c.userData.n0 }
        })
      }
    }
  }
  s.features?.update(FR, s.renderer, vis, s.rooms, cam)
  s.decks?.update?.(vis)
  // 外が見えない部屋の中では、外の景色（海・砂浜・広場）を描かない
  if (s.world?.grp) s.world.grp.visible = !vis || vis.outside
  s.panels?.update(s.eye)
  // 海の魚：海が見えるとき。「幻想の照明」の部屋（壁に海を映す）では、まばらに動かす
  if (s.seaFish) {
    for (const x of s.seaFish) run([x], s.seaActive === false ? 0 : s.seaFilm ? 2 : tier(cam, x.box), dt, now)
  }
}
const rebuild = Museum.prototype.rebuild
Museum.prototype.rebuild = function (m) {
  // 館内の色付きガラスの代わりに澄んだガラスを使い、水面は水槽ごとに描く
  if (!this.renderer?.soft) { this.mats.tankglass ||= clearGlass(); this.waterTanks = true }
  try { this.design = m; this.rooms = World.roomsOf(m); this.roomGraph = Cull.roomGraph(m, this.rooms); this.visCache = null } catch (e) { console.warn('部屋を分けられませんでした', e); this.rooms = this.roomGraph = null }
  rebuild.call(this, m)
  // 外の砂浜・海・部屋の照明：失敗しても館内はそのまま開く
  try { World.build(this, m) } catch (e) { console.warn('外の景色を作れませんでした', e); this.worldFailed = true; this.beforeRender = null }
  if (this.mats.tankglass) this.core.traverse(x => { if (x.material === this.mats.tankglass) x.renderOrder = 4 })
  try { sync(this, m) } catch (e) { console.warn('魚を入れられませんでした', e) }
  // 設計画面の方眼の地面：館の大きさに合わせて広げる
  try {
    const b = L.floorBounds(m), span = Math.max(152, 2 * Math.max(-b.l, b.r, -b.t, b.b) + 40), k = span / 152
    this.plane.scale.set(k, k, 1); this.mats.board.map?.repeat.set(19 * k, 19 * k)
    this.sunAim = null
  } catch (e) { console.warn(e) }
}
// 日差しの影：館が広いので、歩いている場所（設計画面では見ている範囲）のまわりだけ影を描く
function aimSun(s, walk, p) {
  const cx = walk && p ? p.x : s.focus.x, cz = walk && p ? p.z : s.focus.z
  const r = walk ? 36 : clamp(s.span * .62, 26, 140), a = s.sunAim ||= { x: 1e9, z: 0, r: 0 }
  if (Math.hypot(cx - a.x, cz - a.z) < r * .25 && Math.abs(r - a.r) < r * .2) return
  a.x = cx; a.z = cz; a.r = r
  s.sun.position.set(cx - 18, 34, cz + 19); s.sun.target.position.set(cx, 0, cz); s.sun.target.updateMatrixWorld()
  Object.assign(s.sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r }); s.sun.shadow.camera.updateProjectionMatrix()
  s.renderer.shadowMap.needsUpdate = true
}
const draw = Museum.prototype.draw
Museum.prototype.draw = function (walk, p) {
  const t0 = performance.now()
  try { step(this) } catch (e) { console.warn(e) }
  this.stepMs = (this.stepMs || 0) * .9 + (performance.now() - t0) * .1    // 魚の計算にかかった時間（調整用）
  try { if (this.sun && !this.renderer?.soft) aimSun(this, walk, p) } catch (e) { console.warn(e) }
  return draw.call(this, walk, p)
}

// 館内の設計画面から使う：テーマの一覧と、その水槽にいる魚の説明
globalThis.shiosaiFish = {
  themes: Object.entries(THEMES).map(([k, t]) => [k, t.name]),
  // 水槽なら魚の展示、プールなら海獣・ペンギン
  list: o => o.kind === 'pool' ? Object.entries(POOL_THEMES).map(([k, t]) => [k, t.name]) : Object.entries(THEMES).map(([k, t]) => [k, t.name]),
  current: o => o.kind === 'pool' ? poolThemeOf(o) : themeOf(o),
  isAuto: o => o.kind === 'pool' ? !POOL_THEMES[o.fish] : !THEMES[o.fish],
  poolName: o => { const k = poolThemeOf(o); return k === 'none' ? '' : POOL_THEMES[k].name },
  autoName: o => o.kind === 'pool' ? POOL_THEMES[poolAuto(o)].name : THEMES[autoTheme(o)].name,
  // 3D水槽ページで、いちばん近い水槽を開く
  // 3D水槽ページの、テーマが近い見本の水槽（合うものがなければ null：リンクを出さない）
  tankPage: o => {
    const id = { kuroshio: 'kuroshio', whaleshark: 'kuroshio', tunnel: 'kuroshio', reef: 'reef', tunnelreef: 'reef', river: 'lake', pond: 'goldfish', monster: 'monster' }[themeOf(o)]
    return id ? new URL('../tank/index.html#' + id, import.meta.url).href : null
  },
  describe: o => {
    if (o.kind === 'pool') {
      const p = poolPlan(o)
      return p.length ? p.map(([k, n]) => `${ANIMALS[k].name} ${n}`).join('、') : (POOL_THEMES[poolThemeOf(o)].name === '生き物を入れない' ? '（生き物はいません）' : '（この大きさ・深さでは暮らせません）')
    }
    const p=plan(o).map(([k,n])=>SP[k].name+' '+n)
    for(const [k,n] of Object.entries(THEMES[themeOf(o)]?.pods || {})){
      p.push(ANIMALS[k].name+' '+n+'頭')
    }
    return p.length ? p.join('、') : '（この大きさに合う魚がいません）'
  }
}

// 解説パネルの写真を作る道具などから使う
export { assets as fishParts, SP as FISH_SPECIES }
