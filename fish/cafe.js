// 大水槽の前のドリンクスタンド：木のカウンター、光る棚とメニュー、吊り下げの照明、水槽を向いた立ち飲みテーブル
// 形はすべてコードで作り、材料ごとにまとめて描く
import * as T from '../three.js'
import * as L from '../layout.js'
import { mergeGeometries } from './lib/BufferGeometryUtils.js'

const lite = () => !!globalThis.shiosaiLite
let mats = null
function materials() {
  if (mats) return mats
  const s = m => { m.userData.shared = true; return m }
  mats = {
    walnut: s(new T.MeshStandardMaterial({ color: 0x6b4a30, roughness: .45, emissive: 0x3a2412, emissiveIntensity: .55 })),
    front: s(new T.MeshStandardMaterial({ color: 0xe9e4da, roughness: .35, emissive: 0x6a5a44, emissiveIntensity: .45 })),
    dark: s(new T.MeshStandardMaterial({ color: 0x1d2328, roughness: .6, metalness: .3 })),
    chrome: s(new T.MeshStandardMaterial({ color: 0xc9ced3, roughness: .22, metalness: .9, emissive: 0x3a3632, emissiveIntensity: .5 })),
    seat: s(new T.MeshStandardMaterial({ color: 0x2f6f8f, roughness: .55, emissive: 0x0d2a38, emissiveIntensity: .6 })),
    glow: s(new T.MeshBasicMaterial({ color: 0xffd7a0, toneMapped: false })),
    led: s(new T.MeshBasicMaterial({ color: 0x8fe3ff, toneMapped: false })),
    cups: s(new T.MeshStandardMaterial({ vertexColors: true, roughness: .3 })),
    floor: s(new T.MeshStandardMaterial({ color: 0x8a6a4c, roughness: .7, emissive: 0x2c1c0e, emissiveIntensity: .5 }))
  }
  return mats
}
const box = (w, h, d, x, y, z) => { const g = new T.BoxGeometry(w, h, d); g.translate(x, y, z); return g }
const cyl = (r0, r1, h, x, y, z, n = 18) => { const g = new T.CylinderGeometry(r0, r1, h, n); g.translate(x, y, z); return g }
const tint = (g, c) => { const col = new T.Color(c), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = col.r; a[i + 1] = col.g; a[i + 2] = col.b } g.setAttribute('color', new T.BufferAttribute(a, 3)); return g }
const strip = g => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k); if (!g.attributes.uv) g.setAttribute('uv', new T.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g.index ? g.toNonIndexed() : g }

// 部屋ごとのオリジナルドリンク（水槽の主役にちなむ、色も形もやりすぎなもの）と、どこにでもある定番
const ORIGINALS = [
  [['ジンベエザメの水玉ソーダ', '水色のソーダに白いタピオカの水玉', '780'], ['黒潮ブルーハワイ 大回遊盛り', '青いかき氷に魚のグミが泳ぐ', '880'], ['イワシのトルネードラテ', '銀色のパウダーで渦をえがく', '650']],
  [['シロナガスクジラ 全長36cmストローのブルーラテ', 'いちばん長いストローで飲む', '980'], ['クジラの潮吹きクリームソーダ', '頭から綿あめの潮が吹き出す', '850'], ['深海ブラックレモネード', '竹炭で真っ黒、光るゼリー入り', '700']],
  [['マンボウのぷかぷかゼリーフロート', 'まるいゼリーがうかぶ', '760'], ['ウミガメの甲羅メロンパンシェイク', 'メロンパンが一個のっている', '820'], ['砂浜サンセットスムージー', '三層の夕焼け色、貝のクッキー付き', '720']]
]
const BASICS = [['アイスコーヒー', '450'], ['オレンジジュース', '400'], ['ホットココア', '450'], ['ほうじ茶ラテ', '480']]
function menuTexture(n) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 640; const g = c.getContext('2d')
  g.fillStyle = '#16202a'; g.fillRect(0, 0, c.width, c.height)
  g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 4; g.strokeRect(14, 14, c.width - 28, c.height - 28)
  g.fillStyle = '#ffe2b0'; g.font = '700 70px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText('DRINK STAND', c.width / 2, 92)
  // オリジナル：名前を大きく、説明を小さく
  g.textAlign = 'left'; g.fillStyle = '#ff9ec7'; g.font = '700 34px system-ui, sans-serif'; g.fillText('★ ここだけのオリジナル', 56, 156)
  ;(ORIGINALS[n] || ORIGINALS[0]).forEach(([name, note, p], i) => {
    const y = 214 + i * 92
    g.textAlign = 'left'; g.fillStyle = '#ffffff'; g.font = '700 40px system-ui, sans-serif'
    let fs = 40; while (g.measureText(name).width > 740 && fs > 26) { fs -= 2; g.font = `700 ${fs}px system-ui, sans-serif` }
    g.fillText(name, 56, y)
    g.fillStyle = 'rgba(255,255,255,.6)'; g.font = '400 26px system-ui, sans-serif'; g.fillText(note, 60, y + 34)
    g.textAlign = 'right'; g.fillStyle = '#8fe3ff'; g.font = '700 40px system-ui, sans-serif'; g.fillText('¥' + p, 968, y)
  })
  // 定番は下に小さく2列
  g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(56, 492, 912, 2)
  g.font = '500 30px system-ui, sans-serif'
  BASICS.forEach(([name, p], i) => {
    const x = i % 2 ? 540 : 56, y = 542 + Math.floor(i / 2) * 44
    g.textAlign = 'left'; g.fillStyle = '#ffffff'; g.fillText(name, x, y)
    g.textAlign = 'right'; g.fillStyle = '#8fe3ff'; g.fillText('¥' + p, x + 428, y)
  })
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t
}

export function cafeRoom(f, grp) {
  const M = materials(), add = (gs, mat, opt = {}) => { if (!gs.length) return; const m = new T.Mesh(mergeGeometries(gs.map(strip)), mat); m.castShadow = !!opt.shadow; m.receiveShadow = true; grp.add(m); return m }
  const H = Math.min(f.h, 9), spots = L.cafeSpots(f), bar = spots.find(s => s.k === 'bar')
  const wood = [], front = [], dark = [], chrome = [], seat = [], glow = [], led = [], cups = []
  // 床：木の板の敷物（少し浮かせる）
  const fl = new T.PlaneGeometry(f.w - .6, f.d - .6); fl.rotateX(-Math.PI / 2); fl.translate(f.x + f.w / 2, .012, f.z + f.d / 2)
  const fm = new T.Mesh(fl, M.floor); fm.receiveShadow = true; grp.add(fm)
  // カウンター：白い前板、木の天板、足もとに水色の光の線
  const { L: len, cx, zf, zb } = bar, zc = zf + .4
  front.push(box(len, 1.0, .7, cx, .5, zc))
  wood.push(box(len + .2, .06, .86, cx, 1.03, zc - .04))
  led.push(box(len - .1, .025, .02, cx, .08, zf - .005))
  // 奥の棚：黒い枠に光る段、コップと瓶
  const zs = zb - .28
  // 背板と両端の側板、段の板。段の下に光の線（棚の中を照らす）
  dark.push(box(len + .2, 2.5, .06, cx, 1.25, zb - .05)); for (const sx of [-1, 1]) dark.push(box(.06, 2.5, .45, cx + sx * (len / 2 + .07), 1.25, zs))
  for (const y of [1.25, 1.75, 2.25]) { wood.push(box(len, .04, .42, cx, y - .04, zs)); glow.push(box(len - .2, .015, .03, cx, y + .42, zs - .17)) }
  const rand = (() => { let a = (f.x * 73 + f.z * 31) >>> 0 || 1; return () => (a = (a * 1664525 + 1013904223) >>> 0) / 4294967296 })()
  const palette = [0x3fa7d6, 0xf08a5d, 0xf9c74f, 0x90be6d, 0xffffff, 0xe56b8a]
  for (const y of [1.25, 1.75, 2.25]) for (let x = cx - len / 2 + .3; x < cx + len / 2 - .2; x += .22 + rand() * .1) {
    const tall = rand() < .5, h = tall ? .3 : .14
    cups.push(tint(cyl(tall ? .045 : .05, tall ? .05 : .04, h, x, y + h / 2, zs - .05 - rand() * .08, 10), palette[(rand() * palette.length) | 0]))
  }
  // カウンターの上：コーヒーの機械、ジュースのタンク、レジ
  chrome.push(box(.7, .45, .42, cx - len / 2 + .8, 1.28, zc + .05)); dark.push(box(.5, .12, .3, cx - len / 2 + .8, 1.06 + .5, zc + .05))
  for (let i = 0; i < 2; i++) { cups.push(tint(cyl(.13, .13, .38, cx - .3 + i * .34, 1.25, zc + .08, 16), i ? 0xf3a64a : 0x3fb7e6)); chrome.push(cyl(.14, .14, .04, cx - .3 + i * .34, 1.46, zc + .08, 16)) }
  dark.push(box(.32, .24, .26, cx + len / 2 - .7, 1.18, zc + .05))
  // メニューの看板（棚の上）
  const mw = Math.min(len, 4.2), mh = mw * .625, menu = new T.Mesh(new T.PlaneGeometry(mw, mh), new T.MeshBasicMaterial({ map: menuTexture(f.menu || 0), toneMapped: false }))
  menu.rotation.y = Math.PI; menu.position.set(cx, 2.65 + mh / 2, zb - .12); grp.add(menu)
  dark.push(box(mw + .12, mh + .12, .04, cx, 2.65 + mh / 2, zb - .08))
  // 吊り下げの照明（電球色）：コードと笠と光る玉。カウンターの上に等間隔
  const nP = Math.max(2, Math.round(len / 2.4))
  for (let i = 0; i < nP; i++) {
    const x = cx - len / 2 + (i + .5) * len / nP, y = 2.35
    dark.push(cyl(.006, .006, H - y, x, (H + y) / 2, zc, 4)); dark.push(cyl(.06, .2, .22, x, y + .1, zc, 18)); glow.push(cyl(.07, .07, .05, x, y - .02, zc, 12))
  }
  // 立ち飲みのテーブルと、水槽を向いたスツール2つ
  for (const s of spots) if (s.k === 'table') {
    wood.push(cyl(.4, .4, .04, s.x, 1.05, s.z, 24)); chrome.push(cyl(.03, .03, 1.0, s.x, .52, s.z, 8)); chrome.push(cyl(.26, .28, .03, s.x, .015, s.z, 20))
    for (const dx of [-.36, .36]) {
      const x = s.x + dx, z = s.z + .62
      seat.push(cyl(.19, .17, .07, x, .76, z, 18)); chrome.push(cyl(.022, .022, .72, x, .37, z, 6)); chrome.push(cyl(.15, .17, .02, x, .01, z, 16)); chrome.push(cyl(.16, .16, .015, x, .3, z, 16))
    }
    if (!lite()) cups.push(tint(cyl(.04, .035, .12, s.x + .1, 1.13, s.z - .05, 10), palette[(rand() * palette.length) | 0]))
  }
  add(wood, M.walnut, { shadow: true }); add(front, M.front, { shadow: true }); add(dark, M.dark); add(chrome, M.chrome); add(seat, M.seat); add(glow, M.glow); add(led, M.led); add(cups, M.cups)
  // 電球のまわりのやわらかい光（点の光源は重いので、明るい円を重ねる）
  const halo = new T.MeshBasicMaterial({ color: 0xffc98a, transparent: true, opacity: .16, depthWrite: false, blending: T.AdditiveBlending })
  const hg = []
  for (let i = 0; i < nP; i++) { const g = new T.CircleGeometry(1.1, 24); g.rotateX(-Math.PI / 2); g.translate(cx - len / 2 + (i + .5) * len / nP, 1.065, zc); hg.push(g) }
  const hm = new T.Mesh(mergeGeometries(hg), halo); hm.renderOrder = 3; grp.add(hm)
  // 床に広がる電球色のたまりと、棚の後ろの壁を照らす光（暗い展示室でも場所がわかるように）
  const pool = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uC; uniform float uK; varying vec2 vU; void main(){ vec2 d = vU - .5; float a = exp(-dot(d, d) * 9.0) * uK; gl_FragColor = vec4(uC * a, 1.0); }',
    uniforms: { uC: { value: new T.Color(0xffb46a) }, uK: { value: .22 } } })
  const pg = new T.PlaneGeometry(f.w + 2, f.d + 2); pg.rotateX(-Math.PI / 2); pg.translate(f.x + f.w / 2, .02, f.z + f.d / 2)
  const pm = new T.Mesh(pg, pool); pm.renderOrder = 2; grp.add(pm)
  const wash = pool.clone(); wash.uniforms = { uC: { value: new T.Color(0xffc68a) }, uK: { value: .3 } }
  const wg = new T.PlaneGeometry(len + 3, 4.2); wg.translate(cx, 2.1, zb - .02); wg.rotateY(0)
  const wm = new T.Mesh(wg, wash); wm.rotation.y = Math.PI; wm.position.set(0, 0, 0); wm.geometry.translate(0, 0, 0)
  const wg2 = new T.PlaneGeometry(len + 3, 4.2); wg2.rotateY(Math.PI); wg2.translate(cx, 2.1, zb - .03)
  const wm2 = new T.Mesh(wg2, wash); wm2.renderOrder = 2; grp.add(wm2)
}
