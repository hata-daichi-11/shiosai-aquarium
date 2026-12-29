// 海獣とペンギン：シャチ・イルカ・シロイルカ・アザラシ・セイウチ・フンボルトペンギン
// 自由に使える（CC0 の）実物スキャンが見つからなかったので、体の形と模様をコードで作る
// 泳ぎ方：クジラ・イルカは尾びれを上下に、アザラシ・セイウチは後ろあしを左右に、ペンギンは翼（フリッパー）で羽ばたく
import * as T from '../three.js'
import { waterPatch } from './water.js'

const TAU = Math.PI * 2
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
const rnd = (a, b) => a + Math.random() * (b - a)

/* ================= 形の道具 ================= */
// 制御点 [u, 値] をなめらかにつなぐ（エルミート補間）
function curve(pts) {
  const n = pts.length, m = pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]
    return (b[1] - a[1]) / Math.max(b[0] - a[0], 1e-6)
  })
  return u => {
    if (u <= pts[0][0]) return pts[0][1]
    if (u >= pts[n - 1][0]) return pts[n - 1][1]
    let i = 0; while (u > pts[i + 1][0]) i++
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], h = x1 - x0, t = (u - x0) / h, t2 = t * t, t3 = t2 * t
    return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * h * m[i + 1]
  }
}
// 胴体：頭 +X（x=+.5）から尾 -X（x=-.5）。断面は上下と左右の半径を変えた楕円
// uv：u＝頭0〜尾1、v＝背0 → 右体側 .25 → 腹 .5 → 左体側 .75 → 背1
function body(def, seg = 110, rad = 44) {
  const top = curve(def.top), bot = curve(def.bot), wid = curve(def.wid), mid = def.mid ? curve(def.mid) : () => 0, sq = def.sq || .92, sqT = def.sqTop ? curve(def.sqTop) : () => sq
  const P = [], UV = [], AU = [], I = []
  for (let i = 0; i <= seg; i++) {
    const u = .5 - .5 * Math.cos(Math.PI * i / seg), x = .5 - u
    const ht = Math.max(top(u), .0015), hb = Math.max(bot(u), .0015), w = Math.max(wid(u), .0015), yc = mid(u)
    for (let j = 0; j <= rad; j++) {
      const a = j / rad * TAU, c = Math.cos(a), s = Math.sin(a)
      const k = c > 0 ? sqT(u) : sq, cy = Math.sign(c) * Math.pow(Math.abs(c), k), sz = Math.sign(s) * Math.pow(Math.abs(s), k)
      P.push(x, yc + (cy > 0 ? cy * ht : cy * hb), sz * w); UV.push(u, j / rad); AU.push(u)
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < rad; j++) { const a = i * (rad + 1) + j, b = a + rad + 1; I.push(a, b, a + 1, b, b + 1, a + 1) }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(UV, 2))
  g.setIndex(I); g.computeVertexNormals()
  return g
}
// ひれ：輪郭を少し厚みのある板にする。tone＝貼る模様の場所（'top' 背の色、'belly' 腹の色、'auto' 上面は背・下面は腹）
function fin(outline, thick, matrix, tone = 'auto', flap = 0, root = null) {
  // 輪郭の点をなめらかな曲線でつなぐ（角のない、生き物のひれの形）
  const pts = outline.map(([a, b]) => new T.Vector2(a, b))
  const sh = new T.Shape(); sh.moveTo(pts[0].x, pts[0].y); sh.splineThru([...pts.slice(1), pts[0]])
  const g = new T.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: true, bevelThickness: thick * .45, bevelSize: thick * .55, bevelSegments: 3, curveSegments: 24, steps: 1 })
  g.translate(0, 0, -thick / 2)
  { const p = g.attributes.position, o = pts[0], far = Math.max(...pts.map(q => q.distanceTo(o))) || 1
    let cx = 0, cy = 0; for (const q of pts) { cx += q.x; cy += q.y } cx /= pts.length; cy /= pts.length
    const rim = Math.max(...pts.map(q => Math.hypot(q.x - cx, q.y - cy))) || 1
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), t = Math.hypot(x - o.x, y - o.y) / far, e = Math.hypot(x - cx, y - cy) / rim
      p.setZ(i, p.getZ(i) * Math.max(.18, (1 - .7 * t) * (1 - .45 * e * e))) } }
  g.applyMatrix4(matrix); g.computeVertexNormals()
  g.userData = { tone, flap, root }
  return g
}
// クジラの尾びれ：上から見ると後ろへ流れた三日月形で、先はとがり、後ろのふちのまん中に切れ込み。
// 断面は翼の形（前のふちが厚く丸く、後ろのふちへ向かって薄く鋭く）、先へ行くほど薄い。体の座標（+X が頭、Z が左右）でそのまま作る
// x0：付け根の前のふちの位置、b：片側の幅、c0：付け根の前後の長さ、t0：付け根のいちばん厚いところ、sweep：先が後ろへ流れる量
function fluke({ x0 = -.45, y0 = .003, b = .12, c0 = .075, t0 = .009, sweep = .06, notch = .018 } = {}) {
  const NS = 56, NC = 18, P = [], I = []
  const foil = c => Math.max(0, 2.969 * Math.sqrt(c) - 1.26 * c - 3.516 * c * c + 2.843 * c ** 3 - 1.015 * c ** 4) / 1.2
  for (const side of [1, -1]) {
    const base = P.length / 3
    for (let i = 0; i <= NS; i++) {
      const sN = -1 + 2 * i / NS, a = Math.abs(sN)
      const le = x0 - sweep * a ** 1.5
      const ch = Math.max(.004, c0 * Math.pow(1 - a, .85) + .003 - notch * Math.exp(-((sN / .07) ** 2)))
      const tk = t0 * Math.pow(Math.max(0, 1 - a ** 2.2), .7), lift = y0 + .004 * a * a
      for (let j = 0; j <= NC; j++) {
        const c = (1 - Math.cos(Math.PI * j / NC)) / 2
        P.push(le - c * ch, lift + side * tk * foil(c) * .5, sN * b)
      }
    }
    for (let i = 0; i < NS; i++) for (let j = 0; j < NC; j++) {
      const q = base + i * (NC + 1) + j, r = q + NC + 1
      if (side > 0) I.push(q, q + 1, r, q + 1, r + 1, r); else I.push(q, r, q + 1, q + 1, r, r + 1)
    }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(I)
  g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2))
  g.computeVertexNormals(); g.userData = { tone: 'auto', flap: 0, root: null }
  return g
}
// 胸びれ・前あし：輪郭は付け根が y=0、先が +y（後ろへ流す）。体の横から外へ、droop だけ下へ向けて付ける
function flipper(outline, thick, x, y, z, s, droop, tone = 'top', flap = .5) {
  const m = new T.Matrix4().makeTranslation(x, y, s * z).multiply(new T.Matrix4().makeRotationX(s * (Math.PI / 2 + droop)))
  return fin(outline, thick, m, tone, s * flap, [x, y, s * z])
}
// 後ろあし（アザラシ・セイウチ）：尾の先から後ろへ、左右に少し開き、立て気味に
const hind = (x, y, z, s) => new T.Matrix4().makeTranslation(x, y, z).multiply(new T.Matrix4().makeRotationY(s * .18)).multiply(new T.Matrix4().makeRotationX(-Math.PI / 2 + s * .8))
const M = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ')), new T.Vector3(s, s, s))
// 体とひれを1つにまとめる。aU＝頭0〜尾1、aF＝(羽ばたく向き, 付け根の位置)
function merge(parts) {
  const P = [], N = [], UV = [], AU = [], AF = [], I = []
  for (const g of parts) {
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, base = P.length / 3, d = g.userData || {}
    // ひれの模様：体の模様を長さの向きに引き伸ばすと、ひれに縞が出る。ひれの中ほどの色を、ほぼ一様に使う
    let um = 0; if (d.tone) { for (let i = 0; i < p.count; i++) um += clamp(.5 - p.getX(i), 0, 1); um /= p.count }
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
      P.push(x, y, z); N.push(n.getX(i), n.getY(i), n.getZ(i))
      const u = clamp(.5 - x, 0, 1); AU.push(u)
      if (d.tone) { const dv = Math.min((Math.abs(y) + Math.abs(z)) * .06, .015); UV.push(um + (u - um) * .12, d.tone === 'top' ? .005 + dv : d.tone === 'belly' ? .5 + dv : n.getY(i) > -.1 ? .005 + dv : .5 + dv) }
      else UV.push(uv.getX(i), uv.getY(i))
      if (d.flap) AF.push(d.flap, ...d.root); else AF.push(0, 0, 0, 0)
    }
    if (g.index) for (const k of g.index.array) I.push(base + k); else for (let i = 0; i < p.count; i++) I.push(base + i)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(UV, 2)); g.setAttribute('aU', new T.Float32BufferAttribute(AU, 1))
  g.setAttribute('aF', new T.Float32BufferAttribute(AF, 4)); g.setIndex(I)
  return g
}
// 目・牙などの小さな部品
function ball(r, x, y, z, sx = 1, sy = 1, sz = 1) { const g = new T.SphereGeometry(r, 14, 10); g.scale(sx, sy, sz); g.translate(x, y, z); return g }

/* ================= 模様（キャンバスに描いて貼る） ================= */
// 横＝頭(左)から尾(右)、縦＝背(上端) → 腹(中央) → 背(下端)
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const g = c.getContext('2d'); draw(g, w, h)
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.wrapT = T.RepeatWrapping
  return t
}
// 腹側からの距離 d（0＝背、1＝腹）で塗る。両体側に同じ模様を描く
function bands(g, w, h, stops) {
  for (const flip of [0, 1]) {
    const gr = flip ? g.createLinearGradient(0, h, 0, h / 2) : g.createLinearGradient(0, 0, 0, h / 2)
    stops.forEach(([k, c]) => gr.addColorStop(k, c)); g.fillStyle = gr; g.fillRect(0, flip ? h / 2 : 0, w, h / 2)
  }
}
// 両体側の同じ場所に描く（v：0＝背 .5＝腹）
function both(g, h, fn) { fn(v => v * h); fn(v => (1 - v) * h) }
function speckle(g, w, h, n, col, r0, r1, yMin = 0, yMax = 1) {
  g.fillStyle = col
  for (let i = 0; i < n; i++) { const x = Math.random() * w, y = (yMin + Math.random() * (yMax - yMin)) * h, r = rnd(r0, r1); g.beginPath(); g.ellipse(x, y, r * rnd(.7, 1.3), r, Math.random() * 3, 0, TAU); g.fill() }
}
function grain(g, w, h, a = .05) {
  const d = g.getImageData(0, 0, w, h), p = d.data
  for (let i = 0; i < p.length; i += 4) { const k = (Math.random() - .5) * 255 * a; p[i] += k; p[i + 1] += k; p[i + 2] += k }
  g.putImageData(d, 0, 0)
}
// 体の輪郭に沿った白い模様（シャチの腹）を、u ごとの幅で描く
function patch(g, w, h, from, to, half, col) {
  g.fillStyle = col
  for (const flip of [0, 1]) {
    g.beginPath()
    for (let i = 0; i <= 60; i++) { const u = from + (to - from) * i / 60, k = half(u); const y = flip ? h / 2 + k * h / 2 : h / 2 - k * h / 2; i ? g.lineTo(u * w, y) : g.moveTo(u * w, y) }
    g.lineTo(to * w, h / 2); g.lineTo(from * w, h / 2); g.closePath(); g.fill()
  }
}

/* ================= 肌の凹凸（法線マップ） =================
   高さの図を作って法線に直す。u＝頭→尾（横）、v＝背→腹→背（縦）。
   skin：wr 細かいしわ、fold 太いしわ（セイウチ）、rake 歯でひっかいた傷（イルカ・シャチ）、scar 古い傷、
   pleat のどの畝（ナガスクジラの仲間）[u0, u1, 本数]、bump こぶ、fur 毛並み */
function hash2(x, y) { const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h) }
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf)
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
function skinNormal(sk, W = 1024, H = 512) {
  const h = new Float32Array(W * H), at = (x, y) => ((y + H) % H) * W + ((x + W) % W)
  // 細かいしわ：横に長いしわ（体を曲げる向きに直角）と、ちりめん状の細かな凹凸
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const n1 = vnoise(x / 3.5, y / 14), n2 = vnoise(x / 9 + 50, y / 9), n3 = vnoise(x / 40 + 9, y / 30)
    let v = (sk.wr || 0) * ((n1 - .5) * .7 + (n2 - .5) * .5) + (sk.bump || 0) * (n3 - .5) * 2
    if (sk.fold) v += sk.fold * Math.sin(x / 7 + vnoise(x / 60, y / 40) * 8 + (vnoise(x / 15, y / 15) - .5) * 3) * (.5 + vnoise(x / 30 + 3, y / 30))
    if (sk.fur) v += sk.fur * (vnoise(x / 1.2, y / 6) - .5)
    h[y * W + x] = v
  }
  // ひっかき傷：3〜5本並んだ細い線（仲間の歯のあと）
  const line = (x0, y0, dx, dy, len, depth, wdt) => {
    for (let t = 0; t < len; t += .7) {
      const x = Math.round(x0 + dx * t), y = Math.round(y0 + dy * t), fade = Math.sin(Math.PI * t / len)
      for (let o = -wdt; o <= wdt; o++) { const k = at(x, y + o); h[k] -= depth * fade * (1 - Math.abs(o) / (wdt + 1)) }
    }
  }
  for (let i = 0; i < (sk.rake || 0); i++) {
    const x = Math.random() * W, y = Math.random() * H, a = rnd(-.9, .9), dx = Math.cos(a), dy = Math.sin(a), n = 3 + (Math.random() * 3 | 0), len = rnd(20, 70)
    for (let k = 0; k < n; k++) line(x - dy * k * 4, y + dx * k * 4, dx, dy, len, .5, 0)
  }
  for (let i = 0; i < (sk.scar || 0); i++) { const a = rnd(0, TAU); line(Math.random() * W, Math.random() * H, Math.cos(a), Math.sin(a) * .5, rnd(25, 90), .9, 1) }
  // のどの畝：あごから腹へ、腹側に並ぶ深い溝
  if (sk.pleat) {
    const [u0, u1, n] = sk.pleat
    for (let y = 0; y < H; y++) {
      const v = y / H, dv = Math.abs(v - .5); if (dv > .2) continue
      const g = Math.cos(dv / .2 * n * Math.PI), sideFade = 1 - Math.pow(dv / .2, 3)
      for (let x = Math.floor(u0 * W); x < u1 * W; x++) {
        const u = x / W, endFade = Math.min(1, (u - u0) / .03, (u1 - u) / .06)
        h[y * W + x] += 1.6 * Math.pow(Math.max(g, 0), 3) * sideFade * Math.max(endFade, 0) - .4 * sideFade * Math.max(endFade, 0)
      }
    }
  }
  // ひれの模様は背（v＝0）と腹（v＝.5）の1行から取るので、その行のまわりは平らにする
  for (let y = 0; y < H; y++) {
    const v = y / H, dd = Math.min(Math.abs(v), Math.abs(v - .5), Math.abs(1 - v)), f = clamp((dd - .02) / .025, 0, 1)
    if (f < 1) for (let x = 0; x < W; x++) h[y * W + x] *= f
  }
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const g = c.getContext('2d'), img = g.createImageData(W, H), px = img.data, S = sk.str || 2.2
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let nx = (h[at(x - 1, y)] - h[at(x + 1, y)]) * S, ny = (h[at(x, y - 1)] - h[at(x, y + 1)]) * S * .5
    const l = Math.hypot(nx, ny, 1), i = (y * W + x) * 4
    px[i] = (nx / l * .5 + .5) * 255; px[i + 1] = (ny / l * .5 + .5) * 255; px[i + 2] = (1 / l * .5 + .5) * 255; px[i + 3] = 255
  }
  g.putImageData(img, 0, 0)
  const t = new T.CanvasTexture(c); t.wrapS = T.RepeatWrapping; t.wrapT = T.RepeatWrapping; t.anisotropy = 8
  return t
}

/* ================= 生き物ごとの形と模様 ================= */
// L：全長(m)  v：ふだんの速さ  stride：尾を1回振るごとに進む距離（体長の何倍か）
// mode：0＝尾びれを上下（クジラ・イルカ）  1＝後ろあしを左右（アザラシ・セイウチ）  2＝翼で羽ばたく（ペンギン）
export const ANIMALS = {
  orca: {
    skin: { wr: .5, rake: 26, scar: 6, str: 2 },
    name: 'シャチ', glide: .12, L: 7.4, v: 2.4, stride: .85, mode: 0, amp: .07, wave: 2.4, env: [0, .05, 1.15], rmin: 1.1, piv: .15,
    breath: [25, 50], leap: .6, leapH: [1.2, 2.6], showH: [2.2, 4], wet: .55, hole: [.38, -.11], spout: 3.2, breach: { pitch: 1.2, vy: 9.5, every: [18, 36] }, soak: [16, 30],
    top: [[0, .004], [.025, .045], [.08, .085], [.2, .115], [.42, .125], [.65, .095], [.85, .042], [.95, .022], [1, .012]],
    bot: [[0, .004], [.025, .04], [.1, .095], [.3, .118], [.5, .11], [.72, .06], [.9, .024], [1, .01]],
    wid: [[0, .004], [.025, .05], [.1, .1], [.32, .125], [.55, .1], [.74, .05], [.86, .02], [.95, .012], [1, .01]],
    extras(add) {
      add(fin([[0, 0], [.09, 0], [.02, .2], [-.005, .2], [-.03, .05]], .012, M(.08, .1, 0), 'top'))          // 背びれ（高く、まっすぐ）
      for (const s of [-1, 1]) add(flipper([[.04, 0], [-.04, 0], [-.08, .07], [-.1, .13], [-.05, .15], [.02, .09]], .014, .32, -.07, .08, s, .75, 'top', .6))
      add(fin([[.03, 0], [.025, -.04], [-.02, -.12], [-.06, -.165], [-.1, -.15], [-.07, -.05], [-.085, 0], [-.07, .05], [-.1, .15], [-.06, .165], [-.02, .12], [.025, .04]], .011, M(-.46, .005, 0, -Math.PI / 2), 'auto'))  // 尾びれ
    },
    paint(g, w, h) {
      g.fillStyle = '#0b0d10'; g.fillRect(0, 0, w, h)
      // あご・のどの白（目の高さより下）。胸びれのあたりでくびれ、腹で広がり、背びれの後ろで体側へ大きく切れ上がる（フランクパッチ）
      patch(g, w, h, .004, .82, u => u < .04 ? .36 * Math.sqrt(u / .04) : u < .2 ? .36 : u < .3 ? .36 - (u - .2) * 1.6 : u < .44 ? .2 : u < .5 ? .2 + (u - .44) * 3 : u < .62 ? .38 + .2 * Math.sin(Math.PI * (u - .5) / .24) : u < .7 ? .54 - (u - .62) * 5 : Math.max(.05, .14 - (u - .7)), '#f2f2ef')
      // 目の上うしろの白い楕円（アイパッチ）：黒い地の中に、のどの白とは離して
      both(g, h, Y => { g.fillStyle = '#f3f3f0'; g.beginPath(); g.ellipse(.18 * w, Y(.19), .058 * w, .022 * h, -.34, 0, TAU); g.fill() })
      // 背びれの後ろの灰色（サドルパッチ）
      // 背びれのすぐ後ろ、背中にかかる鞍のような灰色（前のふちははっきり、後ろはぼける）
      g.save(); g.filter = 'blur(6px)'
      for (const Y0 of [0, 1]) { const Y = v => (Y0 ? 1 - v : v) * h
        g.fillStyle = 'rgba(132,136,142,.85)'; g.beginPath(); g.moveTo(.43 * w, Y(0)); g.quadraticCurveTo(.44 * w, Y(.09), .48 * w, Y(.11)); g.quadraticCurveTo(.54 * w, Y(.1), .6 * w, Y(.03)); g.lineTo(.6 * w, Y(0)); g.closePath(); g.fill() }
      g.restore()
      grain(g, w, h, .025)
    },
    eyes: [.118, .012, .05]
  },
  // シロナガスクジラ：地球最大の動物（全長 25 m 前後）。細長い体、小さな背びれが尾の近く、のどの畝、まだらな青灰色
  bluewhale: {
    skin: { wr: .45, bump: .5, pleat: [.035, .47, 30], scar: 9, str: 2.6, rough: .58, ns: 1.1 },
    name: 'シロナガスクジラ', L: 36, v: 3.6, stride: 1.1, mode: 0, amp: .045, wave: 2.0, env: [0, .03, 1.25], rmin: .55, piv: .03, dmax: 21, solo: true, glide: .06,
    breath: [40, 90], wet: .45, hole: [.29, -.048], spout: 9, breach: { pitch: .75, vy: 12.5, every: [240, 480] },
    top: [[0, .007], [.02, .014], [.07, .021], [.13, .027], [.17, .036], [.195, .04], [.22, .039], [.3, .05], [.45, .058], [.6, .054], [.72, .044], [.82, .034], [.9, .024], [.96, .012], [1, .006]],
    bot: [[0, .008], [.02, .018], [.06, .032], [.14, .05], [.24, .062], [.34, .062], [.48, .056], [.62, .044], [.76, .028], [.88, .016], [.96, .009], [1, .005]],
    wid: [[0, .012], [.02, .028], [.06, .044], [.12, .054], [.2, .058], [.32, .062], [.48, .058], [.62, .046], [.74, .03], [.84, .016], [.92, .009], [1, .007]],
    sqTop: [[0, .38], [.15, .42], [.22, .7], [.3, .92]],
    extras(add) {
      add(fin([[0, 0], [.03, 0], [.006, .016], [-.01, .02], [-.016, .016]], .004, M(-.25, .05, 0), 'top'))
      for (const s of [-1, 1]) add(flipper([[.022, 0], [-.014, 0], [-.04, .05], [-.058, .1], [-.05, .118], [-.03, .1], [.004, .045]], .005, .25, -.04, .05, s, .8, 'top', .35))
      add(fluke({ x0: -.452, y0: .003, b: .125, c0: .072, t0: .011, sweep: .062, notch: .02 }))
    },
    paint(g, w, h) {
      bands(g, w, h, [[0, '#4c6577'], [.35, '#5d7789'], [.7, '#6f899a'], [1, '#8aa1af']])
      for (let k = 0; k < 9000; k++) { const x = Math.random() * w, y = Math.random() * h, a = .05 + .12 * vnoise(x / 40, y / 25); g.fillStyle = Math.random() < .55 ? `rgba(175,198,212,${a})` : `rgba(35,52,64,${a})`; g.beginPath(); g.ellipse(x, y, rnd(1, 4), rnd(.7, 2.5), Math.random() * 3, 0, TAU); g.fill() }
      // 口のライン：鼻先から目の下まで、ゆるく弧を描く（上あごのふち）
      both(g, h, Y => { g.strokeStyle = 'rgba(14,22,30,.9)'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, Y(.3)); g.quadraticCurveTo(.08 * w, Y(.31), .165 * w, Y(.275)); g.stroke()
        g.strokeStyle = 'rgba(200,214,222,.25)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, Y(.31)); g.quadraticCurveTo(.08 * w, Y(.322), .165 * w, Y(.285)); g.stroke() })
      // 噴気孔（2つ並んだ細いすじ）と、その前の盛り上がりのかげ
      for (const dv of [-.01, .01]) { g.fillStyle = 'rgba(15,22,28,.7)'; g.beginPath(); g.ellipse(.2 * w, (dv < 0 ? dv + 1 : dv) * h, .005 * w, .0025 * h, 0, 0, TAU); g.fill() }
      // 背中の大きく濃いまだら（シロナガスクジラの特徴）
      for (let k = 0; k < 700; k++) { const x = (.18 + Math.random() * .8) * w, v = Math.random() * .34, y = (Math.random() < .5 ? v : 1 - v) * h; g.fillStyle = Math.random() < .5 ? 'rgba(150,175,190,.16)' : 'rgba(28,42,54,.18)'; g.beginPath(); g.ellipse(x, y, rnd(4, 14), rnd(2, 7), Math.random() * 3, 0, TAU); g.fill() }
      // のどの畝のあいだの、少し明るい肌
      g.fillStyle = 'rgba(190,205,214,.18)'; g.fillRect(.03 * w, .36 * h, .44 * w, .28 * h)
      grain(g, w, h, .03)
    },
    eyes: [.16, .01, .04], eyeR: .006
  },
  dolphin: {
    skin: { wr: .35, rake: 40, scar: 4 },
    name: 'バンドウイルカ', glide: .18, L: 2.7, v: 2.8, stride: .8, mode: 0, amp: .08, wave: 2.6, env: [0, .05, 1.1], rmin: .6, piv: .35,
    breath: [14, 30], leap: .75, leapH: [1.2, 3.2], wet: .6, hole: [.39, -.1], spout: .7,
    top: [[0, .006], [.035, .012], [.06, .018], [.08, .042], [.11, .072], [.18, .09], [.4, .1], [.62, .078], [.82, .035], [.94, .016], [1, .01]],
    bot: [[0, .006], [.035, .011], [.06, .016], [.1, .046], [.2, .08], [.42, .092], [.65, .058], [.85, .022], [1, .008]],
    wid: [[0, .006], [.04, .014], [.08, .036], [.14, .068], [.35, .092], [.6, .064], [.78, .028], [.88, .014], [1, .007]],
    extras(add) {
      add(fin([[0, 0], [.1, 0], [.03, .065], [-.04, .1], [-.02, .05]], .01, M(.03, .085, 0), 'top'))
      for (const s of [-1, 1]) add(flipper([[.035, 0], [-.03, 0], [-.07, .06], [-.1, .1], [-.06, .085], [.0, .04]], .01, .3, -.045, .06, s, .7))
      add(fin([[.025, 0], [.02, -.035], [-.02, -.1], [-.05, -.135], [-.085, -.125], [-.06, -.04], [-.07, 0], [-.06, .04], [-.085, .125], [-.05, .135], [-.02, .1], [.02, .035]], .009, M(-.455, .004, 0, -Math.PI / 2), 'auto'))
    },
    paint(g, w, h) {
      bands(g, w, h, [[0, '#38434d'], [.28, '#4a5660'], [.44, '#76828b'], [.6, '#b8bfc3'], [.74, '#e2e2df'], [1, '#efebe8']])
      // 目から胸びれへの、うすい筋
      both(g, h, Y => { g.strokeStyle = 'rgba(70,80,88,.35)'; g.lineWidth = 5; g.beginPath(); g.moveTo(.13 * w, Y(.27)); g.quadraticCurveTo(.2 * w, Y(.35), .3 * w, Y(.36)); g.stroke() })
      both(g, h, Y => { g.strokeStyle = 'rgba(60,70,78,.35)'; g.lineWidth = 6; g.beginPath(); g.moveTo(.1 * w, Y(.3)); g.quadraticCurveTo(.2 * w, Y(.35), .3 * w, Y(.27)); g.stroke() })
      speckle(g, w, h, 160, 'rgba(255,255,255,.05)', 2, 9); grain(g, w, h, .03)
    },
    eyes: [.135, .022, .045]
  },
  beluga: {
    skin: { wr: .4, bump: .1, scar: 10, rough: .55, ns: .6 },
    name: 'シロイルカ', glide: .1, L: 4, v: 1.3, stride: .7, mode: 0, amp: .085, wave: 2.4, env: [0, .1, 1.1], rmin: .5, piv: .45,
    breath: [20, 40], leap: 0, leapH: [0, 0], wet: .45, hole: [.4, -.12], spout: .8,
    top: [[0, .012], [.022, .04], [.055, .1], [.095, .118], [.15, .097], [.21, .108], [.42, .135], [.65, .1], [.84, .045], [.95, .02], [1, .012]],
    bot: [[0, .012], [.03, .04], [.08, .08], [.18, .11], [.42, .13], [.68, .08], [.88, .03], [1, .01]],
    wid: [[0, .012], [.03, .045], [.08, .09], [.15, .1], [.4, .13], [.66, .09], [.86, .035], [1, .01]],
    extras(add) {
      for (const s of [-1, 1]) add(flipper([[.04, 0], [-.04, 0], [-.07, .06], [-.08, .1], [-.03, .11], [.03, .05]], .013, .3, -.08, .085, s, .6))
      add(fin([[.03, 0], [.025, -.04], [-.02, -.11], [-.05, -.145], [-.09, -.13], [-.065, -.045], [-.075, 0], [-.065, .045], [-.09, .13], [-.05, .145], [-.02, .11], [.025, .04]], .011, M(-.455, .005, 0, -Math.PI / 2), 'auto'))
    },
    paint(g, w, h) {
      bands(g, w, h, [[0, '#d9dedd'], [.3, '#e6e8e4'], [.6, '#eeeee8'], [1, '#e4dfd3']])
      speckle(g, w, h, 90, 'rgba(160,170,175,.18)', 3, 14)
      g.strokeStyle = 'rgba(150,160,165,.22)'; g.lineWidth = 2
      for (let i = 0; i < 40; i++) { const x = rnd(.1, .9) * w, y = rnd(0, 1) * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + rnd(-30, 30), y + rnd(-8, 8)); g.stroke() }
      grain(g, w, h, .02)
    },
    eyes: [.135, .02, .06]
  },
  seal: {
    skin: { fur: .8, wr: .15, rough: .62 },
    name: 'ゴマフアザラシ', L: 1.6, v: 1.3, stride: .55, mode: 1, amp: .1, wave: 2.6, env: [0, .02, 1.3], rmin: .35, piv: .9,
    bottle: .3, haul: .35, wet: .5,
    top: [[0, .012], [.03, .06], [.08, .095], [.14, .1], [.2, .095], [.3, .13], [.48, .155], [.7, .11], [.86, .05], [.94, .025], [1, .01]],
    bot: [[0, .012], [.04, .055], [.1, .085], [.2, .1], [.42, .15], [.7, .1], [.88, .04], [1, .01]],
    wid: [[0, .012], [.04, .065], [.1, .095], [.2, .1], [.45, .16], [.7, .11], [.88, .05], [1, .015]],
    extras(add) {
      for (const s of [-1, 1]) {
        add(flipper([[.03, 0], [-.03, 0], [-.06, .05], [-.08, .08], [-.04, .085], [.01, .04]], .012, .26, -.08, .08, s, .9, 'top', .35))
        // 後ろあし：左右に開いた扇
        add(fin([[.02, 0], [-.04, -.03], [-.12, -.05], [-.15, -.01], [-.13, .04], [-.04, .03]], .008, hind(-.44, .01, s * .012, s), 'top'))
      }
    },
    paint(g, w, h) {
      bands(g, w, h, [[0, '#7d8288'], [.5, '#a4a8a8'], [1, '#d3d0c8']])
      for (let k = 0; k < 1400; k++) { const v = Math.random(), belly = 1 - Math.abs(v - .5) * 2, x = Math.random() * w, y = v * h
        if (Math.random() < belly * .8) continue
        const r = rnd(1.2, 4.5) * (1 - belly * .5), a = rnd(.35, .7) * (1 - belly * .6)
        g.fillStyle = `rgba(44,48,54,${a})`; g.beginPath(); g.ellipse(x, y, r * rnd(.8, 1.9), r * rnd(.6, 1.1), Math.random() * 3, 0, TAU); g.fill()
        if (Math.random() < .25) { g.strokeStyle = `rgba(225,225,218,${a * .5})`; g.lineWidth = 1; g.beginPath(); g.ellipse(x, y, r * 1.9, r * 1.4, 0, 0, TAU); g.stroke() } }
      speckle(g, w, h, 140, 'rgba(230,230,225,.18)', 3, 9)
      grain(g, w, h, .03)
    },
    eyes: [.07, .03, .07], eyeR: .022, whiskers: true
  },
  // セイウチ：大きな体に小さめの頭。鼻先はふくらんだ2つのひげの台（太く短いひげが密に生える）、上あごから下へ長い牙
  // 首のまわりに深いしわ、ほとんど毛のない桃色がかった茶色の厚い皮ふ
  walrus: {
    skin: { fold: .55, wr: .9, bump: .7, scar: 14, rough: .78, str: 2.4, ns: .9 },
    name: 'セイウチ', L: 3, v: .8, stride: .5, mode: 1, amp: .08, wave: 2.2, env: [0, .02, 1.3], rmin: .45, piv: .6,
    bottle: .25, haul: .5, wet: .25,
    top: [[0, .035], [.02, .07], [.05, .09], [.09, .1], [.13, .108], [.18, .135], [.28, .18], [.44, .22], [.62, .2], [.8, .12], [.92, .05], [1, .015]],
    bot: [[0, .045], [.02, .08], [.05, .095], [.09, .098], [.14, .115], [.24, .17], [.42, .225], [.64, .17], [.84, .07], [1, .012]],
    wid: [[0, .05], [.02, .085], [.05, .095], [.09, .098], [.14, .12], [.24, .19], [.42, .255], [.64, .21], [.84, .1], [1, .02]],
    extras(add) {
      for (const s of [-1, 1]) {
        add(flipper([[.06, 0], [-.04, 0], [-.085, .075], [-.115, .13], [-.05, .14], [.025, .065]], .02, .25, -.16, .17, s, .75, 'top', .3))
        add(fin([[.02, 0], [-.06, -.06], [-.19, -.09], [-.22, -.01], [-.2, .08], [-.06, .055]], .014, hind(-.42, 0, s * .035, s), 'top'))
        // 鼻先のひげの台（左右2つのふくらみ）
        const pad = ball(.058, .452, -.032, s * .036, .85, .95, 1.05); pad.userData = { tone: 'top' }; add(pad)
      }
      const chin = ball(.05, .43, -.075, 0, 1.1, .7, 1.3); chin.userData = { tone: 'top' }; add(chin)
    },
    paint(g, w, h) {
      bands(g, w, h, [[0, '#8f5a46'], [.5, '#a86f5b'], [.8, '#b98676'], [1, '#c49484']])
      // 頭の先（ひげの台）は明るく、首まわりは濃い
      const hg = g.createLinearGradient(0, 0, .3 * w, 0); hg.addColorStop(0, 'rgba(214,176,156,1)'); hg.addColorStop(.18, 'rgba(190,140,118,.6)'); hg.addColorStop(.45, 'rgba(110,62,48,.35)'); hg.addColorStop(1, 'rgba(110,62,48,0)')
      g.fillStyle = hg; g.fillRect(0, 0, .3 * w, h)
      // 首と体のしわ：首の近くほど深く密に
      for (let i = 0; i < 420; i++) {
        const u = Math.pow(Math.random(), 1.6) * .85 + .08, x = u * w, y = Math.random() * h, len = rnd(16, 46) * (1.4 - u)
        g.strokeStyle = `rgba(66,34,26,${(.35 - u * .25).toFixed(3)})`; g.lineWidth = rnd(1.5, 3.5)
        g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + rnd(-6, 6), y + len * .3, x + rnd(-6, 6), y + len * .7, x + rnd(-5, 5), y + len); g.stroke()
      }
      // 古い傷あと（白っぽい線）
      for (let i = 0; i < 26; i++) { const x = rnd(.15, .8) * w, y = rnd(0, 1) * h; g.strokeStyle = 'rgba(235,200,185,.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + rnd(-30, 30), y + rnd(-12, 12)); g.stroke() }
      speckle(g, w, h, 900, 'rgba(70,40,30,.18)', .6, 1.6); grain(g, w, h, .05)
      // ひれが使う上下のふちの帯は、しわを描かずに無地（ひれに縞が出ないように）
      for (const y of [0, h * .975]) { g.fillStyle = '#8a5747'; g.fillRect(0, y, w, h * .025) }
      speckle(g, w, h, 300, 'rgba(60,34,26,.25)', .6, 1.4, 0, .025); speckle(g, w, h, 300, 'rgba(60,34,26,.25)', .6, 1.4, .975, 1)
    },
    eyes: [.1, .055, .075], eyeR: .011, bristles: true, tusks: true
  },
  penguin: {
    skin: { fur: .55, rough: .7, ns: .6 },
    name: 'フンボルトペンギン', pulse: .25, L: .65, v: 1.6, stride: .9, mode: 2, amp: .02, wave: 2, env: [0, .2, .4], rmin: .4, piv: 2,
    float: .35, stand: .5, wet: .35, porpoise: .25,
    top: [[0, .004], [.05, .012], [.1, .03], [.14, .065], [.2, .1], [.28, .095], [.34, .1], [.55, .15], [.78, .13], [.92, .07], [1, .015]],
    bot: [[0, .004], [.05, .01], [.1, .025], [.16, .07], [.26, .09], [.5, .16], [.78, .13], [.92, .07], [1, .015]],
    wid: [[0, .003], [.05, .01], [.1, .028], [.16, .07], [.26, .085], [.5, .14], [.78, .12], [.92, .06], [1, .012]],
    extras(add) {
      for (const s of [-1, 1]) {
        add(flipper([[.05, 0], [-.04, 0], [-.1, .1], [-.17, .24], [-.12, .22], [.0, .08]], .012, .22, .02, .12, s, .35, 'top', 1))
        add(fin([[0, 0], [-.05, .02], [-.07, -.01], [-.05, -.035]], .015, M(-.42, -.1, s * .045, -Math.PI / 2), 'top'))    // あし
      }
    },
    paint(g, w, h) {
      g.fillStyle = '#16171a'; g.fillRect(0, 0, w, h)
      // 白い腹と、胸の黒い帯、目の上から首へ回る白い線
      patch(g, w, h, .2, 1, u => u < .26 ? .2 + (u - .2) * 5 : .5 + .25 * Math.sin(Math.min(1, (u - .26) / .5) * Math.PI / 2), '#f3f1ea')
      g.fillStyle = '#16171a'
      for (const flip of [0, 1]) { g.beginPath(); for (let i = 0; i <= 40; i++) { const u = .3 + .06 * Math.sin(i / 40 * Math.PI), y = flip ? h / 2 + (i / 40) * h * .48 : h / 2 - (i / 40) * h * .48; i ? g.lineTo(u * w, y) : g.moveTo(u * w, y) } for (let i = 40; i >= 0; i--) { const u = .345 + .06 * Math.sin(i / 40 * Math.PI), y = flip ? h / 2 + (i / 40) * h * .48 : h / 2 - (i / 40) * h * .48; g.lineTo(u * w, y) } g.fill() }
      both(g, h, Y => { g.strokeStyle = '#f3f1ea'; g.lineWidth = .016 * h; g.beginPath(); g.moveTo(.13 * w, Y(.2)); g.quadraticCurveTo(.2 * w, Y(.12), .26 * w, Y(.42)); g.stroke() })
      g.fillStyle = '#d98a86'; g.fillRect(.1 * w, 0, .03 * w, h)            // くちばしの付け根の桃色
      g.fillStyle = '#121214'; g.fillRect(0, 0, .1 * w, h)                  // くちばし
      speckle(g, w, h, 40, 'rgba(20,20,22,.8)', 2, 4, .4, .6); grain(g, w, h, .03)
    },
    eyes: [.135, .04, .045], eyeR: .009
  },
  // アカウミガメ：平たい甲羅、長い前ひれをゆっくり羽ばたいて泳ぐ。砂浜に上がって休む
  turtle: {
    skin: { wr: .3, bump: .5, rough: .6, ns: .7 },
    name: 'アカウミガメ', L: 1.0, v: .55, stride: 1.2, mode: 2, rest: 'flat', amp: .01, wave: 1, env: [0, .05, .1], rmin: .6, piv: .9,
    haul: .04, low: true, wet: .45,
    top: [[0, .02], [.04, .05], [.1, .055], [.16, .045], [.2, .07], [.3, .12], [.5, .14], [.7, .12], [.86, .07], [.95, .03], [1, .008]],
    bot: [[0, .02], [.04, .04], [.1, .045], [.16, .04], [.2, .045], [.3, .05], [.5, .055], [.7, .05], [.86, .035], [.95, .02], [1, .008]],
    wid: [[0, .02], [.04, .06], [.1, .07], [.16, .055], [.2, .14], [.3, .27], [.5, .3], [.7, .26], [.86, .17], [.95, .07], [1, .01]],
    sq: .7,
    extras(add) {
      for (const s of [-1, 1]) {
        // 前ひれ：長く、後ろへ反った翼の形
        add(flipper([[.06, 0], [-.04, 0], [-.12, .14], [-.24, .4], [-.19, .41], [-.06, .2], [.02, .07]], .02, .26, -.01, .2, s, .12, 'top', 1))
        // 後ろひれ：小さな舵
        add(fin([[.02, 0], [-.05, -.02], [-.12, -.03], [-.13, .02], [-.05, .04]], .012, M(-.32, -.02, s * .16, 0, s * .9, 0), 'top'))
      }
    },
    paint(g, w, h) {
      // 頭と首・ひれは黄土色のうろこ、背の甲羅は赤茶色の甲板、腹はクリーム色
      g.fillStyle = '#9a6a3b'; g.fillRect(0, 0, w, h)
      for (let i = 0; i < 900; i++) { const x = rnd(0, w), y = rnd(0, h), r = rnd(3, 8); g.fillStyle = `rgba(${170 + rnd(-30, 30) | 0},${115 + rnd(-25, 25) | 0},${60 + rnd(-15, 15) | 0},.8)`; g.strokeStyle = 'rgba(45,28,14,.7)'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.stroke() }
      // 甲羅（背：v が 0〜.3 と .7〜1）
      both(g, h, Y => {
        const gr = g.createLinearGradient(0, Y(0), 0, Y(.3)); gr.addColorStop(0, '#7a3f22'); gr.addColorStop(1, '#5a3220')
        g.fillStyle = gr; g.fillRect(.18 * w, Math.min(Y(0), Y(.3)), .8 * w, Math.abs(Y(.3) - Y(0)))
        g.strokeStyle = 'rgba(28,16,8,.85)'; g.lineWidth = 4
        for (let k = 0; k <= 5; k++) { g.beginPath(); g.moveTo((.2 + k * .14) * w, Y(0)); g.lineTo((.2 + k * .14) * w, Y(.12)); g.stroke() }
        g.beginPath(); g.moveTo(.2 * w, Y(.12)); g.lineTo(.92 * w, Y(.12)); g.stroke()
        for (let k = 0; k <= 4; k++) { g.beginPath(); g.moveTo((.24 + k * .15) * w, Y(.12)); g.lineTo((.27 + k * .15) * w, Y(.27)); g.stroke() }
        g.beginPath(); g.moveTo(.2 * w, Y(.27)); g.lineTo(.92 * w, Y(.27)); g.stroke()
      })
      speckle(g, w, h, 300, 'rgba(150,80,40,.25)', 3, 12, 0, .3); speckle(g, w, h, 300, 'rgba(150,80,40,.25)', 3, 12, .7, 1)
      // 腹甲
      g.fillStyle = '#e3c891'; g.fillRect(.2 * w, .36 * h, .74 * w, .28 * h)
      g.strokeStyle = 'rgba(150,110,60,.6)'; g.lineWidth = 2; for (let k = 0; k < 5; k++) { g.beginPath(); g.moveTo((.24 + k * .15) * w, .36 * h); g.lineTo((.24 + k * .15) * w, .64 * h); g.stroke() }
      grain(g, w, h, .04)
    },
    eyes: [.06, .02, .045], eyeR: .013
  },
  // カリフォルニアアシカ：首が長く、大きな前びれで「飛ぶように」泳ぐ。耳たぶがある。上陸して休む
  sealion: {
    skin: { fur: .45, wr: .2, rough: .55 },
    name: 'カリフォルニアアシカ', pulse: .65, L: 2.0, v: 2.1, stride: .8, mode: 2, rest: 'prop', raft: true, amp: .03, wave: 2.2, env: [0, .05, .6], rmin: .45, piv: 1.3,
    haul: .45, porpoise: .3, leap: .2, leapH: [.4, 1.1], wet: .75, float: .25,
    top: [[0, .008], [.025, .02], [.05, .042], [.09, .062], [.13, .062], [.19, .05], [.28, .074], [.42, .12], [.62, .12], [.8, .07], [.92, .035], [1, .01]],
    bot: [[0, .008], [.025, .018], [.06, .036], [.1, .046], [.17, .046], [.27, .08], [.44, .13], [.64, .11], [.83, .05], [1, .01]],
    wid: [[0, .008], [.025, .02], [.06, .046], [.1, .058], [.17, .048], [.27, .08], [.44, .12], [.64, .1], [.83, .05], [1, .015]],
    extras(add) {
      for (const s of [-1, 1]) {
        add(flipper([[.055, 0], [-.045, 0], [-.11, .09], [-.18, .2], [-.15, .215], [-.1, .17], [.0, .075]], .014, .3, -.06, .075, s, .55, 'top', 1))
        add(fin([[.02, 0], [-.04, -.03], [-.13, -.05], [-.16, -.01], [-.14, .04], [-.04, .03]], .007, hind(-.43, 0, s * .012, s), 'top'))
        add(fin([[0, 0], [-.014, .006], [-.022, -.004]], .004, M(.4, .05, s * .034, 0), 'top'))   // 小さな耳たぶ
      }
    },
    paint(g, w, h) {
      bands(g, w, h, [[0, '#2f2219'], [.45, '#3e2c20'], [.8, '#56402f'], [1, '#6a5240']])
      speckle(g, w, h, 160, 'rgba(120,95,70,.18)', 3, 10); grain(g, w, h, .04)
      g.fillStyle = 'rgba(30,22,16,.9)'; g.fillRect(0, 0, .03 * w, h)   // 鼻先
    },
    eyes: [.065, .035, .045], eyeR: .017, whiskers: true
  },
  // ラッコ：ほとんどの時間をあお向けに浮かんで過ごす。泳ぐときは体と平たい尾を上下にくねらせる
  // 丸い頭に短い鼻先と黒い鼻、小さな耳。首から上は白っぽい毛（年を取るほど白い）、体はこげ茶の密な毛。尾は平たく体の3分の1ほど
  otter: {
    skin: { fur: 1.6, rough: .9, ns: 1.2 },
    name: 'ラッコ', L: 1.25, v: .9, stride: .5, mode: 0, amp: .07, wave: 2.4, env: [0, .05, 1.2], rmin: .3, piv: 1.4,
    float: .75, back: true, wet: .3,
    top: [[0, .012], [.015, .032], [.04, .055], [.08, .07], [.12, .07], [.16, .066], [.2, .078], [.32, .105], [.46, .115], [.58, .1], [.65, .06], [.7, .03], [.85, .026], [.97, .02], [1, .008]],
    bot: [[0, .012], [.015, .03], [.04, .045], [.08, .058], [.12, .06], [.16, .06], [.22, .085], [.36, .115], [.5, .11], [.6, .085], [.66, .035], [.8, .022], [1, .008]],
    wid: [[0, .014], [.015, .035], [.04, .058], [.08, .072], [.12, .074], [.16, .07], [.22, .09], [.36, .125], [.5, .125], [.6, .1], [.66, .06], [.72, .05], [.88, .05], [.97, .035], [1, .01]],
    extras(add) {
      for (const s of [-1, 1]) {
        add(flipper([[.02, 0], [-.02, 0], [-.035, .03], [-.025, .05], [-.005, .052], [.015, .03]], .014, .3, -.06, .07, s, .9, 'top', .3))   // 前あし（短く丸い）
        add(fin([[.02, 0], [-.04, -.035], [-.13, -.06], [-.17, -.02], [-.16, .035], [-.05, .03]], .006, hind(-.16, -.02, s * .075, s), 'top'))   // 大きな水かきの後ろあし
        add(fin([[0, 0], [-.01, .012], [-.022, .01], [-.026, 0]], .006, M(.42, .062, s * .045, 0, 0, s * .3), 'top'))   // 小さな丸い耳
        const pad = ball(.022, .487, -.012, s * .016, 1, .9, 1); pad.userData = { tone: 'top' }; add(pad)   // ひげの生えるふくらみ
      }
    },
    paint(g, w, h) {
      bands(g, w, h, [[0, '#33241a'], [.5, '#3f2d21'], [1, '#4c392b']])
      // 頭から首へ白っぽい毛：境い目はぼかし、毛先の白いまだら
      const hg = g.createLinearGradient(0, 0, .3 * w, 0); hg.addColorStop(0, 'rgba(222,208,182,1)'); hg.addColorStop(.42, 'rgba(206,190,164,.92)'); hg.addColorStop(.7, 'rgba(150,128,104,.45)'); hg.addColorStop(1, 'rgba(120,100,80,0)')
      g.fillStyle = hg; g.fillRect(0, 0, .3 * w, h)
      speckle(g, w, h, 2600, 'rgba(225,212,190,.16)', .5, 1.4)
      speckle(g, w, h, 1800, 'rgba(18,12,8,.25)', .5, 1.3)
      grain(g, w, h, .07)
    },
    eyes: [.055, .035, .036], eyeR: .009, whiskers: true, nose: [.499, .004, .011]
  }

}

/* ================= 組み立て（形・材質） ================= */
const cache = {}
export function animalParts(key) {
  if (cache[key]) return cache[key]
  const d = ANIMALS[key], fins = []
  d.extras(g => fins.push(g))
  const geo = merge([(globalThis.shiosaiLite ? body(d, 64, 26) : body(d)), ...fins])
  const map = canvasTex(1024, 512, d.paint)
  const sk = d.skin || { wr: .6 }, nrm = skinNormal(sk), ns = sk.ns || .9
  const skin = new T.MeshPhysicalMaterial({ map, normalMap: nrm, normalScale: new T.Vector2(ns, ns), roughness: sk.rough ?? .5, metalness: 0,
    clearcoat: d.wet * .38, clearcoatRoughness: .5, clearcoatNormalMap: nrm, clearcoatNormalScale: new T.Vector2(ns * .6, ns * .6),
    sheen: sk.fur ? .6 : .12, sheenRoughness: sk.fur ? .5 : .8, sheenColor: new T.Color(sk.fur ? 0xd8c9a8 : 0x9fb8c8), side: T.DoubleSide })
  const parts = [{ g: geo, mat: skin }]
  // 目
  const [eu, ey, ez] = d.eyes, er = d.eyeR || .012, eg = []
  for (const s of [-1, 1]) eg.push(ball(er * .78, .5 - eu, ey, s * ez, 1, .8, .45))
  parts.push({ g: merge(eg), mat: new T.MeshPhysicalMaterial({ color: 0x0a0807, roughness: .22, clearcoat: .45, clearcoatRoughness: .2 }) })
  // セイウチの牙
  if (d.tusks) {
    const tg = []
    // 上あごから下へ、少し後ろへ反った長い牙（体長の約8％）
    for (const s of [-1, 1]) {
      const path = new T.QuadraticBezierCurve3(new T.Vector3(.455, -.06, s * .03), new T.Vector3(.46, -.17, s * .036), new T.Vector3(.425, -.3, s * .03))
      const tube = new T.TubeGeometry(path, 16, .015, 10, false), pos = tube.attributes.position
      // 先ほど細く
      for (let i = 0; i < pos.count; i++) { const t = Math.floor(i / 11) / 16, cx = path.getPoint(t); pos.setXYZ(i, cx.x + (pos.getX(i) - cx.x) * (1 - t * .8), cx.y + (pos.getY(i) - cx.y) * (1 - t * .8), cx.z + (pos.getZ(i) - cx.z) * (1 - t * .8)) }
      tube.computeVertexNormals(); tg.push(tube)
    }
    parts.push({ g: merge(tg), mat: new T.MeshPhysicalMaterial({ color: 0xefe6d2, roughness: .35, clearcoat: .4 }) })
  }
  // 黒い鼻（ラッコ）
  if (d.nose) { const [nx, ny, nr] = d.nose; parts.push({ g: merge([ball(nr, nx, ny, 0, .7, .8, 1.3)]), mat: new T.MeshPhysicalMaterial({ color: 0x0c0a09, roughness: .3, clearcoat: .8 }) }) }
  // セイウチのひげ：鼻先のふくらみに、太く短いひげがびっしり
  if (d.bristles) {
    const P = []
    for (const s of [-1, 1]) for (let i = 0; i < 110; i++) {
      const th = rnd(-1.2, .5), ph = rnd(-.9, .9), nx = Math.cos(th) * Math.cos(ph), ny = Math.sin(th), nz = Math.cos(th) * Math.sin(ph) * s
      if (nx < .25) continue
      const x = .452 + nx * .058 * .85, y = -.032 + ny * .058 * .95, z = s * .036 + nz * .058 * 1.05, l = rnd(.02, .035)
      P.push(x, y, z, x + nx * l, y + (ny - .5) * l, z + nz * l)
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3))
    parts.push({ g, mat: new T.LineBasicMaterial({ color: 0xe9dcc0, transparent: true, opacity: .85 }), lines: true })
  }
  // ひげ
  if (d.whiskers) {
    const P = []
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const y = -.01 - i * .006 - (d.tusks ? .04 : 0); P.push(.49, y, s * .02, .5 + rnd(-.01, .02), y - .01 - rnd(0, .02), s * (.09 + rnd(0, .04))) }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3))
    parts.push({ g, mat: new T.LineBasicMaterial({ color: 0xe8e2d6, transparent: true, opacity: .7 }), lines: true })
  }
  return cache[key] = parts
}
// 泳ぎの動き：頂点を、尾びれの波・曲がるときのしなり・羽ばたきで動かす
function swimMat(src, d, U) {
  const m = src.clone()
  m.onBeforeCompile = sh => {
    sh.uniforms.uAmp = { value: d.amp }; sh.uniforms.uWave = { value: d.wave }; sh.uniforms.uEnv = { value: new T.Vector3(...d.env) }
    sh.uniforms.uMode = { value: d.mode }
    sh.vertexShader = 'attribute float aU; attribute vec4 aF; attribute vec3 aSw; uniform float uAmp, uWave, uMode; uniform vec3 uEnv;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float ph = aSw.x, A = aSw.z;
        // ひれの羽ばたき：付け根を軸に、体の長さの向きのまわりに回す
        if (abs(aF.x) > .01) {
          vec3 q = transformed - aF.yzw;
          float ang = uMode > 1.5 ? aF.x * (.75 * A * sin(ph) - .15) : aF.x * .25 * A * sin(ph * .5 + 1.3);
          float c = cos(ang), s = sin(ang);
          q = vec3(q.x, c * q.y - s * q.z, s * q.y + c * q.z);
          transformed = aF.yzw + q;
        }
        float env = max(uEnv.x + uEnv.y * aU + uEnv.z * aU * aU, 0.0);
        float wv = sin(ph - aU * uWave) * uAmp * A * env;
        // 尾を打つたびに、頭はわずかに逆へ（体全体が上下にしなる）
        float hd = (1.0 - aU) * (1.0 - aU);
        if (uMode < .5) transformed.y += wv - sin(ph) * uAmp * A * .16 * hd; else transformed.z += wv - sin(ph) * uAmp * A * .1 * hd;
        // 尾びれ（後ろあし）の迎え角：付け根より後ろは、振る向きと逆へ遅れて傾く（水を押す板の角度）
        float uR = .5 - position.x;
        if (uR > .88 && uMode < 1.5) { float fk = (uR - .88) * (uMode < .5 ? .3 : .38) * A * cos(ph - .88 * uWave) * env;
          if (uMode < .5) transformed.y -= fk; else transformed.z -= fk; }
        float xc = aU - .5;
        transformed.z += aSw.y * xc * xc * .45;`)
  }
  m.customProgramCacheKey = () => 'shiosai-mammal'
  return waterPatch(m, U, { fill: d.L > 10 ? 2.2 : .7 })
}

/* ================= プール：泳げる範囲・水面・上陸場 ================= */
export const SURF = .074
// プールの水の範囲（上陸場の帯を除く）と、上陸場の範囲。marine.js の poolShell と同じ向きの決め方
export function poolGeom(o) {
  const side = o.rot % 2 === 1, W = side ? o.d : o.w, D = side ? o.w : o.d, len = D * o.shelf / 100
  const C = Math.cos(o.rot * Math.PI / 2), S = Math.sin(o.rot * Math.PI / 2), cx = o.x + o.w / 2, cz = o.z + o.d / 2
  const pos = (x, z) => [cx + x * C + z * S, cz + z * C - x * S]
  const aabb = pts => { const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]); return [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)] }
  // 砂浜・岩場の岸（o.beach）：岸は水の中へなだらかに続くので、泳ぐ範囲は少し沖から。上がって休めるのは平らな奥の半分
  const water = aabb([pos(-W / 2 + .3, -D / 2 + len + (o.beach ? 1.1 : .25)), pos(W / 2 - .3, D / 2 - .3)])
  const box = { min: new T.Vector3(water[0], -o.depth + .05, water[2]), max: new T.Vector3(water[1], SURF, water[3]) }
  let shelf = null
  if (len > .8) {
    const a = aabb([pos(-W / 2 + .5, -D / 2 + .3), pos(W / 2 - .5, -D / 2 + (o.beach ? len * .5 : len - .15))])
    // 水ぎわ（上陸場の端）の向き：上陸場から水へ向かう向き
    const [ex, ez] = pos(0, -D / 2 + len), [sx, sz] = pos(0, -D / 2)
    shelf = { min: [a[0], a[2]], max: [a[1], a[3]], top: .345, out: [ex - sx, ez - sz].map(v => v / Math.max(len, 1e-3)) }
  }
  return { box, shelf, round: o.round ? { cx: o.x + o.w / 2, cz: o.z + o.d / 2, R: o.w / 2 - .3 } : null }
}

/* ================= 群れ（プールひとつの、ひと種類） ================= */
// 陸で休む姿勢：[体の傾き, 体長に対する体の中心の高さ]。ペンギンは立つ、アシカは前ひれで上体を起こす、ウミガメは伏せる
const landPose = d => d.rest === 'prop' ? [.5, .24] : d.rest === 'flat' ? [0, .12] : d.mode === 2 ? [Math.PI / 2, .5] : [0, .11]
const SWIM = 0, BREATHE = 1, LEAP = 2, BOTTLE = 3, HAUL = 4, REST = 5, FLOAT = 6, RUN = 7, SOAK = 8, HOP = 9
export class Pod {
  constructor(key, n, pool, root, U) {
    const d = this.d = ANIMALS[key]; this.surf = pool.surf ?? SURF; this.key = key; this.n = n; this.pool = pool; this.box = pool.box; this.U = U; this.root = root
    this.mat = new T.Matrix4(); this.q = new T.Quaternion(); this.e = new T.Euler(0, 0, 0, 'YZX'); this.v = new T.Vector3(); this.sc = new T.Vector3()
    this.p = new Float32Array(n * 3); this.th = new Float32Array(n); this.ps = new Float32Array(n); this.rl = new Float32Array(n)
    this.s = new Float32Array(n); this.w = new Float32Array(n); this.ph = new Float32Array(n); this.vy = new Float32Array(n)
    this.st = new Uint8Array(n); this.tm = new Float32Array(n); this.br = new Float32Array(n); this.goal = new Float32Array(n * 3)
    this.ang = new Float32Array(n); this.size = new Float32Array(n); this.cr = new Float32Array(n); this.A = new Float32Array(n)
    this.home = new Float32Array(n * 3); this.sw = new Float32Array(n * 3)
    this.side = new Float32Array(n); this.sideDir = new Float32Array(n); this.burst = new Float32Array(n)
    this.bk = new Uint8Array(n); this.bcd = new Float32Array(n); this.vy0 = new Float32Array(n); this.slap = new Float32Array(n); this.lcd = new Float32Array(n); this.lie = new Uint8Array(n); this.hop = new Float32Array(n * 7)
    this.soakCD = d.soak ? rnd(6, 14) : 1e9
    const b = this.box, cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2
    this.dir = Math.random() < .5 ? 1 : -1; const a0 = Math.random() * TAU
    for (let i = 0; i < n; i++) {
      this.size[i] = d.L * rnd(.88, 1.1); this.cr[i] = d.v * rnd(.85, 1.15)
      // 群れで泳ぐ：はじめは輪の上に少しずつずらして並べる
      this.ang[i] = a0 + i * (d.solo ? TAU / n : .35) * this.dir
      const r = this.ring(this.ang[i])
      this.p[i * 3] = r[0] + rnd(-.5, .5); this.p[i * 3 + 1] = this.depthY(i, rnd(.3, .7)); this.p[i * 3 + 2] = r[1] + rnd(-.5, .5)
      this.th[i] = Math.atan2(-(r[1] - cz), r[0] - cx) - this.dir * Math.PI / 2
      this.s[i] = this.cr[i] * .7; this.ph[i] = Math.random() * TAU; this.br[i] = rnd(...(d.breath || [20, 40])) * Math.random()
      this.st[i] = SWIM; this.tm[i] = rnd(2, 8); this.A[i] = 1
      this.bcd[i] = d.breach ? rnd(...d.breach.every) * (.3 + Math.random()) : 1e9
      this.lcd[i] = this.leapWait() * Math.random()
      this.nextGoal(i)
      // ペンギン・アザラシ・セイウチの一部は、はじめから上陸場にいる
      if (pool.shelf && (d.stand || d.haul) && Math.random() < (d.stand || d.haul)) this.toLand(i, true)
      // ラッコは、はじめから水面にあお向けで浮かんでいる
      else if (d.back && Math.random() < d.float) { this.st[i] = FLOAT; this.tm[i] = rnd(10, 60); this.p[i * 3 + 1] = this.surf - d.L * .02 }
    }
    this.meshes = []; this.dead = false
    if (d.leap || d.porpoise || d.hole) {
      this.spl = new Splash(root, pool, U)
      this.contact = new Contact(this)
    }
    // 水面の航跡：水面のプールの枠（8つ）を、生き物の群れごとに分けて使う
    if (U?.uWake) { this.ws0 = U.wakeN || 0; U.wakeN = Math.min(8, this.ws0 + n); this.wsN = U.wakeN - this.ws0 }
    const parts = animalParts(key)
    this.attach(parts)
  }
  // 体の大きさのぶん、壁・底・水面から離した範囲
  lim(L) {
    const b = this.box, dim = Math.min(b.max.x - b.min.x, b.max.z - b.min.z), m = Math.min(L * .55, dim * (L > dim * .4 ? .22 : .45))
    return { x0: b.min.x + m, x1: b.max.x - m, z0: b.min.z + m, z1: b.max.z - m, y0: Math.max(b.min.y + L * .16, this.d.dmax ? this.surf - this.d.dmax : -1e9), y1: this.surf - L * .09 }
  }
  depthY(i, k) { const r = this.lim(this.size[i]); return r.y0 + (r.y1 - r.y0) * k }
  // 水槽の縁に沿った大きな輪（プールの動物はプールの壁沿いをめぐる）
  ring(a) {
    const b = this.box, cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2, L = this.d.L
    const hx = (b.max.x - b.min.x) / 2, hz = (b.max.z - b.min.z) / 2
    // 体の長さが水槽の幅に近い大きな動物は、短い辺の向きにはあまり振れない（長い辺の端でゆっくり回る）
    const rx = Math.max(hx - Math.max(Math.min(L * .9, hx * .45), L > hz ? L * .5 + hz * .5 : 0), .3), rz = Math.max(hz - Math.max(Math.min(L * .9, hz * .45), L > hz ? L * .5 + 2 : 0), .3)
    return [cx + Math.cos(a) * rx, cz + Math.sin(a) * rz]
  }
  nextGoal(i) {
    const d = this.d, i3 = i * 3
    this.ang[i] += this.dir * rnd(.5, 1) + (Math.random() < .08 ? Math.PI * this.dir : 0)
    if (Math.random() < .05) this.dir = -this.dir
    const r = this.ring(this.ang[i]), jitter = d.L * .6
    this.goal[i3] = r[0] + rnd(-jitter, jitter); this.goal[i3 + 2] = r[1] + rnd(-jitter, jitter)
    // ウミガメは底に近い所を泳ぐことが多い（ときどき息つぎに上がる）
    this.goal[i3 + 1] = this.depthY(i, d.low ? (Math.random() < .2 ? rnd(.75, .95) : rnd(.03, .45)) : d.mode === 2 ? rnd(.35, .95) : rnd(.15, .8))
  }
  // 上陸場へ（ペンギンは立つ、アザラシ・セイウチは寝そべる）
  toLand(i, now = false) {
    const sh = this.pool.shelf, i3 = i * 3, L = this.size[i], d = this.d
    const x = rnd(sh.min[0] + L * .4, Math.max(sh.min[0] + L * .4, sh.max[0] - L * .4)), z = rnd(sh.min[1] + L * .4, Math.max(sh.min[1] + L * .4, sh.max[1] - L * .4))
    const y = sh.top + landPose(d)[1] * L
    this.home[i3] = x; this.home[i3 + 1] = y; this.home[i3 + 2] = z
    this.st[i] = HAUL; this.tm[i] = rnd(12, 40)
    if (now) { this.p[i3] = x; this.p[i3 + 1] = y; this.p[i3 + 2] = z; this.st[i] = REST; this.th[i] = Math.random() * TAU; this.ps[i] = landPose(d)[0] }
  }
  attach(parts) {
    const n = this.n
    this.im = new T.InstancedBufferAttribute(new Float32Array(n * 16), 16); this.im.setUsage(T.DynamicDrawUsage)
    this.swA = new T.InstancedBufferAttribute(this.sw, 3); this.swA.setUsage(T.DynamicDrawUsage)
    for (const { g, mat, lines } of parts) {
      const geo = new T.BufferGeometry()
      for (const k in g.attributes) geo.setAttribute(k, g.attributes[k])
      if (g.index) geo.setIndex(g.index)
      const cnt = geo.attributes.position.count
      if (!geo.attributes.aU) geo.setAttribute('aU', new T.BufferAttribute(new Float32Array(cnt), 1))
      if (!geo.attributes.aF) geo.setAttribute('aF', new T.BufferAttribute(new Float32Array(cnt * 4), 4))
      if (!lines && !geo.attributes.normal) geo.computeVertexNormals()
      geo.setAttribute('aSw', this.swA)
      let mesh
      if (lines) {
        // ひげ：線は1本ずつ動かせないので、個体ごとに写す
        mesh = new T.Group(); mesh.userData.lines = []
        for (let k = 0; k < n; k++) { const l = new T.LineSegments(g, mat); l.matrixAutoUpdate = false; l.frustumCulled = false; mesh.add(l); mesh.userData.lines.push(l) }
      } else {
        mesh = new T.InstancedMesh(geo, swimMat(mat, this.d, this.U), n)
        mesh.instanceMatrix = this.im; mesh.frustumCulled = false; mesh.castShadow = false
      }
      mesh.visible = this.shown !== false
      this.root.add(mesh); this.meshes.push(mesh)
    }
    this.write()
  }
  // lite：遠くて小さく見えるときは、まばらに動かす（呼ぶ側が間引く）
  // 陸と水のあいだの移り：今の位置から (x,y,z) へ、0.9 秒の弧で。toLand=1 なら着いたら休む（pitch はそのときの姿勢）
  startHop(i, x, y, z, pitch, toLand) {
    const H = this.hop, j = i * 7, P = this.p, i3 = i * 3, dur = .7 + Math.hypot(x - P[i3], z - P[i3 + 2]) / Math.max(1.2, this.d.v * 1.2) + this.d.L * .1
    H[j] = P[i3]; H[j + 1] = P[i3 + 1]; H[j + 2] = P[i3 + 2]
    if (!toLand) {
      // 水へ飛び込むとき：着く所を、はじめから壁から離しておく（着いた次のコマで一度に押しもどされないように）
      const ps = this.ps[i]; P[i3] = x; P[i3 + 1] = y; P[i3 + 2] = z; this.ps[i] = -.2; this.st[i] = SWIM; this.keepIn(i, false)
      x = P[i3]; z = P[i3 + 2]; P[i3] = H[j]; P[i3 + 1] = H[j + 1]; P[i3 + 2] = H[j + 2]; this.ps[i] = ps
    }
    H[j + 3] = x; H[j + 4] = y; H[j + 5] = z; H[j + 6] = dur
    this.st[i] = HOP; this.tm[i] = dur; this.vy[i] = toLand; this.vy0[i] = pitch; this.s[i] = 0
  }
  // 次のジャンプまでの時間：ショーのプールでは多め
  leapWait() { const d = this.d; return d.leap && d.hole ? rnd(60, 140) / (d.leap * (this.pool.show ? 4 : 1)) : 1e9 }
  step(dt, t) {
    const n = this.contact ? Math.max(1,Math.ceil(Math.min(dt,.25)*60)) : 1
    for (let j=0;j<n;j++) this.integrate(dt/n,t)
    this.write()
  }
  integrate(dt, t) {
    const d = this.d, n = this.n, P = this.p
    this.spl?.step(dt); this.soakCD -= dt
    for (let i = 0; i < n; i++) {
      const i3 = i * 3, L = this.size[i], cr = this.cr[i], r = this.lim(L)
      let px = P[i3], py = P[i3 + 1], pz = P[i3 + 2], st = this.st[i]
      this.tm[i] -= dt; this.br[i] -= dt
      let want = cr, gx = this.goal[i3] - px, gy = this.goal[i3 + 1] - py, gz = this.goal[i3 + 2] - pz
      let A = 1, holdPitch = null
      this.side[i] -= dt; this.burst[i] -= dt; this.bcd[i] -= dt
      // ---- 大ジャンプ（ブリーチ）を始める：深めから速く斜め上へ泳ぎ上がり、水面を突き破る ----
      if (st === SWIM && d.breach && this.bcd[i] < 0 && (this.key === 'bluewhale' || this.pool.show)) {
        const need = this.key === 'bluewhale' ? L * 1.4 : L * 2.6
        if (py < this.surf - L * .22 && this.room(px, pz, this.th[i], r, L) > need) {
          st = this.st[i] = RUN; this.bk[i] = 1; this.tm[i] = 9; this.sideDir[i] = Math.random() < .5 ? -1 : 1
        } else this.bcd[i] = 2.5
      }
      // ---- ジャンプ（イルカ・シャチ）：深めから速く斜め上へ泳ぎ上がって、そのまま水面を飛び出す（水面でいきなり跳ねない） ----
      this.lcd[i] -= dt
      if (st === SWIM && d.leap && d.hole && this.lcd[i] < 0) {
        const h = rnd(...(this.pool.show && d.showH ? d.showH : d.leapH))
        if (py < this.surf - L * .5 && this.room(px, pz, this.th[i], r, L) > L * 2.4 + h * 1.2) { st = this.st[i] = RUN; this.bk[i] = 0; this.tm[i] = 7; this.vy0[i] = Math.sqrt(2 * 9.8 * h) }
        this.lcd[i] = this.leapWait()
      }
      // ---- 観客席へ水をかける（ショーのプールのシャチ）：ふちに沿って水面を泳ぎ、尾びれで水を外へはね上げる ----
      if (st === SWIM && d.soak && this.pool.round && this.pool.show && this.soakCD < 0) {
        st = this.st[i] = SOAK; this.tm[i] = rnd(4.5, 6.5); this.soakCD = rnd(...d.soak); this.slap[i] = 0
      }
      if (st === RUN) {
        const B = d.breach, floor = this.box.min.y + .5
        // 尾が底に当たらない角度まで（深さの足りない水槽では浅い角度で飛び出す）
        const big = this.bk[i] === 1, lim = Math.asin(clamp((py - floor) / (L * .5), 0, 1)), tgt = Math.max(.35, Math.min(big ? B.pitch : .9, lim))
        this.ps[i] += (tgt - this.ps[i]) * Math.min(1, dt * 1.6)
        // 水面を出る瞬間の上向きの速さ（大ジャンプは B.vy、ふつうのジャンプは跳ぶ高さから）が出る速さまで加速する
        const vyNeed = big ? B.vy : this.vy0[i], sGoal = clamp(vyNeed / Math.sin(tgt), cr * 1.6, cr * 4.2)
        this.s[i] += (sGoal - this.s[i]) * Math.min(1, dt * 1.4)
        this.w[i] *= 1 - Math.min(1, dt * 2)
        const s = this.s[i], cp = Math.cos(this.ps[i])
        px += Math.cos(this.th[i]) * cp * s * dt; pz += -Math.sin(this.th[i]) * cp * s * dt; py += Math.sin(this.ps[i]) * s * dt
        const rc = this.pool.round
        if (rc) { const dx = px - rc.cx, dz = pz - rc.cz, k = Math.max(1, Math.hypot(dx, dz) / Math.max(.01, rc.R - .5 * L)); px = rc.cx + dx / k; pz = rc.cz + dz / k }
        P[i3] = clamp(px, r.x0, r.x1); P[i3 + 1] = py; P[i3 + 2] = clamp(pz, r.z0, r.z1)
        this.keepIn(i, true); py = P[i3 + 1]
        // 泳いでいた速さと向きをそのまま、空中の動きへ引きつぐ（速さや角度が飛ばないように）
        if ((py > this.surf - L * .28 && this.ps[i] > tgt * .85) || py > this.surf - L * .18 || this.tm[i] < 0) { this.st[i] = LEAP; this.vy[i] = this.vy0[i] = Math.max(1.5, Math.sin(this.ps[i]) * s); this.s[i] = Math.max(1, s * cp) }
        this.rl[i] += (0 - this.rl[i]) * Math.min(1, dt * 2)
        this.A[i] = 1.7; this.anim(i, dt, s); continue
      }
      if (st === SOAK) {
        const rc = this.pool.round, a = Math.atan2(pz - rc.cz, px - rc.cx) + this.dir * .35, Rr = rc.R - L * .6
        gx = rc.cx + Math.cos(a) * Rr - px; gz = rc.cz + Math.sin(a) * Rr - pz; gy = this.surf - L * .05 - py
        want = cr * 1.15; A = 2.1; holdPitch = -.05
        if (this.tm[i] < 0) { st = this.st[i] = SWIM; this.nextGoal(i) }
      }
      // ---- 陸の上（上陸場）：休む ----
      if (st === REST) {
        this.s[i] = 0; A = d.mode === 2 ? .04 : 0
        if (d.rest === 'prop') {
          // アシカ：前ひれで上体を起こして座る。ときどき寝そべり、ときどき首をめぐらせる
          if (Math.random() < dt * .04) this.lie[i] ^= 1
          const lie = this.lie[i] === 1
          this.ps[i] += ((lie ? .06 : .5) - this.ps[i]) * Math.min(1, dt * 1.5)
          P[i3 + 1] += (this.home[i3 + 1] - (lie ? .12 : 0) * L - P[i3 + 1]) * Math.min(1, dt * 1.5)
          if (!lie && Math.random() < dt * .2) this.th[i] += rnd(-.5, .5)
          if (this.tm[i] >= 0) { this.A[i] = lie ? .02 : .06; this.anim(i, dt, 0); continue }
        } else if (d.mode === 2 && d.rest !== 'flat') { this.ps[i] += (Math.PI / 2 - this.ps[i]) * Math.min(1, dt * 3); if (Math.random() < dt * .25) this.th[i] += rnd(-.8, .8) }
        else if (d.rest === 'flat') this.ps[i] *= 1 - Math.min(1, dt * 2)
        else { this.ps[i] *= 1 - Math.min(1, dt * 2); this.rl[i] += ((i % 3 === 0 ? .9 : 0) - this.rl[i]) * Math.min(1, dt) }
        if (this.tm[i] < 0) {
          // 水へもどる：上陸場の水ぎわから飛び込む
          const sh = this.pool.shelf, o = sh.out
          this.th[i] = Math.atan2(-o[1], o[0]); this.rl[i] = 0; this.lie[i] = 0
          // 水ぎわから弧を描いて飛び込む（一瞬で水の中へ移らない）
          this.startHop(i, clamp(px + o[0] * L, r.x0, r.x1), this.surf - L * .2, clamp(pz + o[1] * L, r.z0, r.z1), -.55, 0)
        }
        this.A[i] = A; this.anim(i, dt, 0); continue
      }
      // ---- 上陸場へ向かう：水ぎわまで泳ぎ、陸へ上がる ----
      if (st === HAUL) {
        const sh = this.pool.shelf, hx = this.home[i3], hz = this.home[i3 + 2]
        const ex = clamp(hx, r.x0, r.x1), ez = clamp(hz, r.z0, r.z1)
        gx = ex - px; gy = this.surf - L * .12 - py; gz = ez - pz
        if (Math.hypot(gx, gz) < L * .7) {
          // 陸へ上がる
          // 陸へ上がる：水から体を持ち上げて、上陸場へ乗り上げる
          this.th[i] = Math.atan2(sh.out[1], -sh.out[0])
          this.startHop(i, hx, this.home[i3 + 1], hz, landPose(d)[0], 1); this.anim(i, dt, 0); continue
        }
      }
      // ---- 息つぎ（クジラ・イルカ）：水面へ上がり、背中を水面に出してから潜る ----
      if (d.breath && st === SWIM && this.br[i] < 0) { st = this.st[i] = BREATHE; this.tm[i] = this.key === "bluewhale" ? 22 : 9 }
      if (st===BREATHE && this.key==='bluewhale') {
        // 背を水面へ持ち上げる。噴気はContactが噴気孔の上向きの交差を検知した瞬間だけ。
        const target=this.surf-.055*L
        if(py>target-.01*L || this.vy[i]>0)this.vy[i]+=dt
        const phase=clamp(this.vy[i]/4.5,0,1)
        holdPitch=.108-.265*phase*phase*(3-2*phase)
        gy=target-py-.045*L*phase*phase
        if(phase>=1||this.tm[i]<0){
          this.st[i]=SWIM;this.vy[i]=0;this.br[i]=rnd(...d.breath)
          this.goal[i3+1]=this.depthY(i,rnd(.28,.56))
        }
      } else if (st === BREATHE) {
        const ty = this.surf - L * .07
        gy = ty - py
        if (py > ty - L * .06) {
          // 水面にいる間：背を丸めて、ゆっくり頭を下げる
          if (this.vy[i] === 0) this.vy[i] = .001
          this.vy[i] += dt
          holdPitch = .18 - this.vy[i] * .35
          // イルカ・シャチは、ときどき水面から跳ぶ
          const ahead = this.room(px, pz, this.th[i], r, L)
          const h = d.leap ? rnd(...(this.pool.show && d.showH ? d.showH : d.leapH)) : 0, sp = Math.max(this.s[i], cr * 1.5)
          if (this.vy[i] < .8 && d.leap && !d.hole && Math.random() < d.leap * (this.pool.show ? 4 : 1) * dt * 2.5 && ahead > sp * 2 * Math.sqrt(2 * h / 9.8) + L * .8) { this.vy[i] = Math.sqrt(2 * 9.8 * h); this.s[i] = Math.max(this.s[i], cr * 1.5)
            this.st[i] = LEAP; continue
          }
          if (this.vy[i] > 1.6) { this.st[i] = SWIM; this.vy[i] = 0; this.br[i] = rnd(...(d.breath || [20, 40])); this.goal[i3 + 1] = this.depthY(i, rnd(.2, .6)) }
        }
        if (this.tm[i] < 0) { this.st[i] = SWIM; this.vy[i] = 0; this.br[i] = rnd(...(d.breath || [20, 40])) }
      }
      // ---- ジャンプ：放物線を描いて水面の上へ ----
      // ---- 陸と水のあいだを移る（飛び込む・乗り上げる）：短い弧で ----
      if (st === HOP) {
        const H = this.hop, j = i * 7, k = clamp(1 - this.tm[i] / H[j + 6], 0, 1), e = k * k * (3 - 2 * k)
        P[i3] = H[j] + (H[j + 3] - H[j]) * e; P[i3 + 2] = H[j + 2] + (H[j + 5] - H[j + 2]) * e
        P[i3 + 1] = H[j + 1] + (H[j + 4] - H[j + 1]) * e + Math.sin(k * Math.PI) * L * .18
        this.ps[i] += ((this.vy[i] ? this.vy0[i] : -.55 * Math.sin(k * Math.PI) - .2 * k) - this.ps[i]) * Math.min(1, dt * 4)
        if (this.tm[i] < 0) {
          if (this.vy[i]) { this.st[i] = REST; this.tm[i] = rnd(12, 40); this.vy[i] = 0 }
          else { this.st[i] = SWIM; this.s[i] = cr; this.nextGoal(i); this.tm[i] = rnd(6, 14) }
        }
        this.A[i] = .5; this.anim(i, dt, cr * .5); continue
      }
      if (st === LEAP) {
        // 空中は重力だけ。水に入ったら、水の抵抗で落ちる速さが弱まる
        // 水の中では、急な下向きの体をゆっくり水平へもどす（深く刺さったまま泳ぎにもどると、底よけで体が跳ね上がる）
        if (P[i3 + 1] < this.surf && this.vy[i] < 0) { this.vy[i] -= 9.8 * .25 * dt; this.vy[i] *= 1 - Math.min(1, dt * 1.8); if (this.bk[i]) this.ps[i] += (clamp(this.ps[i], -.3, .1) - this.ps[i]) * Math.min(1, dt * 1.5) } else
        this.vy[i] -= 9.8 * dt
        const s = this.s[i], c = Math.cos(this.th[i])
        px += c * s * dt; pz += -Math.sin(this.th[i]) * s * dt; py += this.vy[i] * dt
        if (this.bk[i]) {
          // 大ジャンプ：上がるあいだは立ったまま、落ちながら横へ倒れて、体の側面から水面へ
          const up = this.vy[i] > 0, f = clamp(-this.vy[i] / (this.vy0[i] * .9), 0, 1), e = f * f * (3 - 2 * f)
          // 上がるあいだ：尾が底から離れるほど、立ち上がる
          if (up) this.ps[i] += (Math.min(d.breach.pitch, Math.asin(clamp((py - this.box.min.y - .5) / (L * .5), 0, 1))) - this.ps[i]) * Math.min(1, dt * 1.2)
          else this.ps[i] = Math.min(this.ps[i], d.breach.pitch * (1 - .85 * e))
          this.rl[i] += ((up ? .12 : 1.45 * e) * this.sideDir[i] - this.rl[i]) * Math.min(1, dt * 3)
        } else this.ps[i] += (Math.atan2(this.vy[i], s) * .95 - this.ps[i]) * Math.min(1, dt * 8)
        const circle=this.pool.round
        if(circle){
          const dx=px-circle.cx, dz=pz-circle.cz
          const k=Math.max(1,Math.hypot(dx,dz)/Math.max(.01,circle.R-.5*L))
          px=circle.cx+dx/k; pz=circle.cz+dz/k
        }
        P[i3] = clamp(px, r.x0, r.x1); P[i3 + 1] = py; P[i3 + 2] = clamp(pz, r.z0, r.z1)
        // 大ジャンプは、落ちてくる間も尾が底を突き抜けないように
        this.keepIn(i, this.bk[i] === 1)
        // 水に入ったら：空中の速さ（横と下向き）を合わせた速さで泳ぎにもどる。向きはそのまま、泳ぎの中でゆっくり水平へ
        if (this.vy[i] < 0 && (py < this.surf - L * .3 || (py < this.surf - L * .1 && this.vy[i] > -1.5))) { this.st[i] = SWIM; this.s[i] = Math.min(Math.hypot(s, this.vy[i]), cr * 3); this.vy[i] = 0; this.br[i] = rnd(...(d.breath || [20, 40])); this.goal[i3 + 1] = this.depthY(i, .35)
          if (this.bk[i]) { this.bk[i] = 0; this.bcd[i] = rnd(...d.breach.every) } }
        this.A[i] = this.bk[i] ? .25 : .6; this.anim(i, dt, s); continue
      }
      if(st===SWIM && this.key==='bluewhale'){
        // 巡航時に頭が何mも空へ突き出るのを防ぎ、浅いピッチで潜る。
        const target=Math.min(this.goal[i3+1],this.surf-.135*L)
        gy=target-py
        holdPitch=clamp(gy*.085,-.16,.14)
        gy=clamp(gy,-.42,.42)
      }
      // ---- 水面で立ち泳ぎ（アザラシ・セイウチ）・浮かぶ（ペンギン） ----
      if (st === SWIM && this.tm[i] < 0) {
        const k = Math.random()
        if (d.bottle && k < d.bottle) { st = this.st[i] = BOTTLE; this.tm[i] = rnd(4, 10) }
        else if (d.float && k < d.float) { st = this.st[i] = FLOAT; this.tm[i] = d.back ? rnd(25, 70) : d.raft ? rnd(5, 14) : rnd(4, 12); this.sideDir[i] = Math.random() < .5 ? -1 : 1 }
        else if (this.pool.shelf && (d.haul || d.stand) && k < (d.haul || d.stand) + (d.bottle || d.float || 0)) this.toLand(i)
        else this.tm[i] = rnd(5, 12)
        st = this.st[i]
      }
      if (st === BOTTLE) {
        want = 0; gy = this.surf - L * .4 - py; holdPitch = 1.35; A = .15
        if (this.tm[i] < 0) { this.st[i] = SWIM; this.tm[i] = rnd(6, 14); holdPitch = null }
      }
      if (st === FLOAT) {
        want = cr * (d.back ? .04 : .12); gy = this.surf - L * (d.back ? .02 : .1) - py; holdPitch = 0; A = d.back ? .05 : .3
        if (this.tm[i] < 0) { this.st[i] = SWIM; this.tm[i] = d.back ? rnd(3, 7) : rnd(5, 12) }
      }
      // ---- ときどき体を横に倒して泳ぐ（まわりを見る）、急に速く泳ぐ（イルカ・シャチ・シロイルカ） ----
      if (st === SWIM && d.mode === 0 && !d.solo) {
        if (this.side[i] <= -3 && Math.random() < dt * .04) { this.side[i] = rnd(2, 5); this.sideDir[i] = Math.random() < .5 ? -1 : 1 }
        if (d.leap && this.burst[i] <= -6 && Math.random() < dt * .03) this.burst[i] = rnd(1.5, 3.5)
        if (this.burst[i] > 0) want *= 1.7
      }
      // ---- 泳ぐ：輪をめぐる行き先へ。壁の手前で向きを変える ----
      if (st === SWIM && Math.hypot(gx, gz) < L * 1.5) this.nextGoal(i)
      const gl = Math.hypot(gx, gy, gz) || 1
      let Dx = gx / gl, Dy = gy / gl, Dz = gz / gl
      // 仲間：近すぎれば離れる
      for (let j = 0; j < n; j++) {
        if (j === i || this.st[j] === REST) continue
        const dx = P[j * 3] - px, dy = P[j * 3 + 1] - py, dz = P[j * 3 + 2] - pz, dd = Math.hypot(dx, dy, dz), R = (L + this.size[j]) * (d.solo ? 1.6 : .55)
        if (dd < R && dd > 1e-4) { const k = (R - dd) / R / dd * 2; Dx -= dx * k; Dy -= dy * k * .5; Dz -= dz * k }
      }
      const th = this.th[i], fx = Math.cos(th), fz = -Math.sin(th)
      const la = Math.max(this.s[i], cr * .5) * 1.4 + L * .6
      const push = (v, a, b) => v < a ? (a - v) / la : v > b ? (b - v) / la : 0
      let ux = push(px + fx * la, r.x0, r.x1), uz = push(pz + fz * la, r.z0, r.z1)
      const rd = this.pool.round
      if (rd) {
        // 丸いプール：先を見た点がふちに近ければ、中心へ向ける
        const Rm = rd.R - Math.min(L * .55, rd.R * .35), ax = px + fx * la - rd.cx, az = pz + fz * la - rd.cz, dd = Math.hypot(ax, az)
        ux = dd > Rm ? -ax / dd * (dd - Rm) / la : 0; uz = dd > Rm ? -az / dd * (dd - Rm) / la : 0
      }
      Dx += ux * 4; Dz += uz * 4
      const urg = Math.hypot(ux, uz)
      // 向き：頭の向きに進み、体ごと弧を描いて曲がる
      const dl = Math.hypot(Dx, Dz)
      let e = dl > 1e-4 ? wrap(Math.atan2(-Dz, Dx) - th) : 0
      if (Math.abs(e) > 2.4) e = Math.abs(e) * this.dir
      const s0 = this.s[i], wmax = s0 / (d.rmin * L) + d.piv
      this.w[i] += (clamp(e * 2, -wmax, wmax) - this.w[i]) * Math.min(1, dt / (L > 2 ? .7 : .35))
      this.th[i] = wrap(th + this.w[i] * dt)
      if (holdPitch == null) {
        const pt = clamp(Math.atan2(Dy, Math.max(dl, 1e-3)), -.6, .6)
        this.ps[i] += (pt - this.ps[i]) * Math.min(1, dt * 1.5)
      } else this.ps[i] += (holdPitch - this.ps[i]) * Math.min(1, dt * 2.5)
      // アシカは水面で横向きに浮かんで休む（ラフティング：ひれを水から出す）
      const roll = d.back && st === FLOAT ? Math.PI + Math.sin(this.ph[i] * .3) * .12 : d.raft && st === FLOAT ? this.sideDir[i] * 1.25 + Math.sin(this.ph[i] * .25) * .08 : -this.w[i] * .35 * clamp(s0 / cr, 0, 1.2) + (this.side[i] > 0 && st === SWIM ? this.sideDir[i] * 1.35 * Math.min(1, this.side[i]) : 0)
      this.rl[i] += (roll - this.rl[i]) * Math.min(1, dt * (d.back ? 1.2 : 2))
      want *= 1 - .4 * Math.min(Math.abs(e) / Math.PI, 1); if (urg > .3) want *= .7
      this.s[i] += (want - s0) * Math.min(1, dt * (want > s0 ? 1.2 : .8))
      const s = this.s[i], cp = Math.cos(holdPitch != null ? 0 : this.ps[i])
      px += Math.cos(this.th[i]) * cp * s * dt; pz += -Math.sin(this.th[i]) * cp * s * dt
      py += (holdPitch != null ? clamp(gy, -1, 1) * Math.min(1, dt * 1.5) : Math.sin(this.ps[i]) * s * dt)
      // ペンギン：水面近くでは、小さく跳ねながら進む（イルカ跳び）
      if (d.porpoise && st === SWIM && py > r.y1 - L * .3 && s > cr * .8 && Math.random() < dt * d.porpoise) { this.vy[i] = Math.sqrt(2 * 9.8 * rnd(.15, .35)); this.st[i] = LEAP }
      P[i3] = clamp(px, r.x0, r.x1); P[i3 + 1] = clamp(py, r.y0, Math.max(r.y1, this.surf - L * .04)); P[i3 + 2] = clamp(pz, r.z0, r.z1)
      if (rd) { const Rc = rd.R - L * .5, ax = P[i3] - rd.cx, az = P[i3 + 2] - rd.cz, dd = Math.hypot(ax, az); if (dd > Rc) { P[i3] = rd.cx + ax / dd * Rc; P[i3 + 2] = rd.cz + az / dd * Rc } }
      this.keepIn(i, true)
      // 尾びれを数回打っては、しばらく惰性で進む（クジラ・イルカ）
      if (d.glide && st === SWIM) { const g = Math.sin(t * d.glide * TAU + i * 2.3); if (g > .55) { A *= .25; this.s[i] = Math.max(this.s[i] - dt * .04 * cr, cr * .75) } }
      this.A[i] = A; this.anim(i, dt, s)
      if (this.st[i] === SOAK && this.spl) {
        // 尾びれが水面を打ち下ろす瞬間（尾の先の上下が＋から−へ）に、水を観客席の方へはね上げる
        const q = Math.sin(this.ph[i] - d.wave)
        if (this.slap[i] > 0 && q <= 0) {
          const rc = this.pool.round, tx = P[i3] - Math.cos(this.th[i]) * L * .48, tz = P[i3 + 2] + Math.sin(this.th[i]) * L * .48
          let ox = tx - rc.cx, oz = tz - rc.cz; const ol = Math.hypot(ox, oz) || 1
          this.spl.soak(tx, tz, ox / ol, oz / ol, L)
        }
        this.slap[i] = q
      }
    }
    this.contact?.read(this,dt)
  }
  // 頭と尾の先が水槽・プールの壁や底を突き抜けないよう、体の中心をずらす（大きなクジラは向きを変えるときに出やすい）
  keepIn(i, floor) {
    if (this.st[i] === REST || this.st[i] === HAUL) return
    // 壁からの間：頭と尾の先の点に、胸びれ・尾びれの横の張り出し（体長の約 1 割）を足す
    const P = this.p, i3 = i * 3, L = this.size[i], b = this.box, c = .25 + L * (.02 + (this.d.halfW ?? .11)), cp = Math.cos(this.ps[i])
    const hx = Math.cos(this.th[i]) * cp * L * .5, hz = -Math.sin(this.th[i]) * cp * L * .5
    const rd = this.pool.round
    if (rd) {
      for (const s of [1, -1]) {
        const ex = P[i3] + hx * s - rd.cx, ez = P[i3 + 2] + hz * s - rd.cz, dd = Math.hypot(ex, ez), over = dd - (rd.R - c)
        if (over > 0) { P[i3] -= ex / dd * over; P[i3 + 2] -= ez / dd * over }
      }
    }
    // 四角い範囲にも収める（半分の六角柱の水槽では、平らな奥の壁がここで効く）
    {
      const fit = (k, h, lo, hi) => { const a = Math.min(P[k] - Math.abs(h), P[k] + Math.abs(h)), z = Math.max(P[k] - Math.abs(h), P[k] + Math.abs(h)); if (a < lo + c) P[k] += lo + c - a; else if (z > hi - c) P[k] -= z - (hi - c) }
      fit(i3, hx, b.min.x, b.max.x); fit(i3 + 2, hz, b.min.z, b.max.z)
    }
    if (floor) { const low = P[i3 + 1] - Math.abs(Math.sin(this.ps[i])) * L * .5 - L * .06; if (low < b.min.y + c) P[i3 + 1] += b.min.y + c - low }
  }
  // 前方の壁までの距離（ジャンプしてよいか）
  room(px, pz, th, r, L=this.d.L) {
    const fx = Math.cos(th), fz = -Math.sin(th)
    const circle=this.pool.round
    if(circle){
      const dx=px-circle.cx, dz=pz-circle.cz, b=fx*dx+fz*dz
      const c=dx*dx+dz*dz-(circle.R-.55*L)**2
      return c>0 ? 0 : Math.max(0,-b+Math.sqrt(Math.max(0,b*b-c)))
    }
    const tx = fx > 1e-3 ? (r.x1 - px) / fx : fx < -1e-3 ? (r.x0 - px) / fx : 1e9
    const tz = fz > 1e-3 ? (r.z1 - pz) / fz : fz < -1e-3 ? (r.z0 - pz) / fz : 1e9
    return Math.min(tx, tz)
  }
  // 尾びれ・あし・翼の動き
  anim(i, dt, s) {
    const d = this.d, L = this.size[i], i3 = i * 3
    // 水かけの間は、尾びれを速く大きく打つ
    const hz = this.st[i] === SOAK ? 1.05 : Math.max(s / (d.stride * L), d.mode === 2 ? .6 : .25)
    // アシカ・ペンギン：強く打ち下ろし、ゆっくり戻す（打つ・滑るのくり返し）
    const pul = d.pulse && this.st[i] !== REST ? 1 + d.pulse * Math.cos(this.ph[i]) : 1
    this.ph[i] = (this.ph[i] + TAU * hz * pul * dt) % (TAU * 100)
    this.sw[i3] = this.ph[i]
    this.sw[i3 + 1] = clamp(this.w[i] / Math.max(s, this.cr[i] * .3) * L, -1.2, 1.2) * (this.st[i] === REST ? 0 : 1)
    this.sw[i3 + 2] = this.A[i] * clamp(.35 + .65 * s / this.cr[i], .2, 1.3)
  }
  write() {
    if (!this.im) return
    const a = this.im.array, P = this.p, lines = this.meshes.find(m => m.userData?.lines)?.userData.lines
    for (let i = 0; i < this.n; i++) {
      this.e.set(this.rl[i], this.th[i], this.ps[i]); this.q.setFromEuler(this.e)
      this.v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); const L = this.size[i]; this.sc.set(L, L, L)
      this.mat.compose(this.v, this.q, this.sc); this.mat.toArray(a, i * 16)
      if (lines) lines[i].matrix.copy(this.mat)
    }
    this.im.needsUpdate = true; this.swA.needsUpdate = true
    if (this.wsN) {
      const W = this.U.uWake.value, S = this.U.uWakeS.value
      for (let k = 0; k < this.wsN; k++) {
        const i = k, L = this.size[i], st = this.st[i], dy = this.surf - P[i * 3 + 1]
        // 水面に近いほど強く（空中・陸の上では出ない）
        const on = st === LEAP || st === REST || st === HAUL && dy < 0 ? 0 : clamp(1 - dy / (L * .55), 0, 1)
        const sp = this.s[i] * Math.cos(this.ps[i])
        W[this.ws0 + k].set(P[i * 3], P[i * 3 + 2], Math.cos(this.th[i]) * sp, -Math.sin(this.th[i]) * sp)
        S[this.ws0 + k].set(L, this.shown === false ? 0 : on, 0, 0)
      }
    }
  }
  show(v) { if (this.shown === v) return; this.shown = v; for (const m of this.meshes) m.visible = v; if (this.spl) this.spl.layer.visible = v }
  dispose() { this.dead = true; for (const m of this.meshes) { this.root.remove(m); m.material?.dispose?.() } this.meshes = []; this.spl?.dispose() }
}

/* ================= 着水のしぶき =================
   水の粒（大きさがばらばら。光を受けて白く光り、落ちながら薄れる）、細かい霧、
   水面に広がって消える泡の輪。体が大きいほど高く、多く */
// 体軸上の3点を追い、空中→水中の交差位置で1回だけ発火する。
const markers = [[.43,.025,.5],[.11,.09,1],[-.40,.025,.38]]
class Contact {
  constructor(p) {
    this.last = []
    this.read(p,0)
  }
  read(p,dt) {
    for(let i=0;i<p.n;i++) {
      const j=i*3, L=p.size[i], yaw=p.th[i], pitch=p.ps[i]
      const fx=Math.cos(yaw), fz=-Math.sin(yaw), c=Math.cos(pitch), s=Math.sin(pitch)
      const leap=p.st[i]===LEAP, old=this.last[i]
      const fresh=leap && !old?.leap
      const a=this.last[i]={leap, ttl:leap ? .85 : Math.max(0,(old?.ttl||0)-dt),
        wet:fresh ? 0 : old?.wet||0, exit:!fresh && !!old?.exit, points:[]}
      function point(u,r) {
        const t=L*(u*c+r*s)
        return [p.p[j]+fx*t, p.p[j+1]+L*(u*s-r*c)-p.surf, p.p[j+2]+fz*t]
      }
      const send=(type,P,Q,weight)=>{
        const f=clamp(P[1]/(P[1]-Q[1]||1),0,1)
        const x=P[0]+f*(Q[0]-P[0]), z=P[2]+f*(Q[2]-P[2])
        const vn=clamp(Math.abs(Q[1]-P[1])/dt,.2,12)
        p.spl.emit(x,z,L,{type,fx,fz,vn,weight,age:(1-f)*dt,spout:p.d.spout})
      }
      for(let k=0;k<markers.length;k++) {
        const [u,r,w]=markers[k], Q=point(u,r), P=old?.points[k]
        a.points.push(Q)
        if(!P||!dt||a.ttl<=0)continue
        if(!a.exit && leap && Q[1]>0 && (P[1]<=0||fresh)){
          a.exit=true
          send('exit',P[1]>0 ? [Q[0],0,Q[2]] : P,Q,L>10 ? .7 : .28)
        }
        if(!(a.wet & (1<<k)) && P[1]>0 && Q[1]<=0){
          a.wet|=1<<k
          send('hit',P,Q,w)
        }
      }
      if(p.d.hole){
        a.hole=point(...p.d.hole)
        a.blown=p.st[i]===BREATHE && !!old?.blown
        if(dt && old?.hole && !a.blown && p.st[i]===BREATHE &&
           old.hole[1]<=0 && a.hole[1]>0){
          a.blown=true; send('breath',old.hole,a.hole,.2)
        }
      }
    }
  }
}

const SPRAY_VS = `attribute float aSize,aLife,aType; varying float vLife,vType;
  void main(){
    vLife=aLife; vType=aType;
    vec4 mv=modelViewMatrix*vec4(position,1.);
    gl_Position=projectionMatrix*mv;
    gl_PointSize=clamp(aSize*560./max(-mv.z,.1),1.8,96.);
  }`
const SPRAY_FS = `varying float vLife,vType;
  void main(){
    vec2 q=gl_PointCoord-.5; float r=2.*length(q);
    if(vLife<=0. || r>1.)discard;
    float fade=clamp(vLife*2.,0.,1.);
    float edge=1.-smoothstep(.64,1.,r);
    float rim=smoothstep(.35,.8,r)*edge;
    float sheen=1.-smoothstep(0.,.22,length(q-vec2(-.15,-.17)));
    float a=vType<0. ? .12*edge+.58*rim+.54*sheen :
      vType>1.2&&vType<1.4 ? .11*(1.-smoothstep(.0,1.,r))*(1.-smoothstep(.0,1.,r)) :
      vType>1. ? .26*(1.-smoothstep(.0,1.,r)) : .85*(1.-smoothstep(.15,1.,r))+.15*sheen;
    gl_FragColor=vec4(mix(vec3(.74,.9,1.),vec3(1.),min(1.,sheen+.6)),fade*a);
    #include <colorspace_fragment>
  }`
let patchTex = null
// 着水のあとに残る白い泡のかたまり（中ほど濃く、ふちはちぎれた泡）
function whiteWaterTex() {
  if (patchTex) return patchTex
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')
  for (let i = 0; i < 2600; i++) {
    const a = Math.random() * TAU, r = 120 * Math.pow(Math.random(), .75), fade = 1 - r / 125
    g.fillStyle = `rgba(255,255,255,${(.08 + Math.random() * .35) * fade})`
    g.beginPath(); g.arc(128 + Math.cos(a) * r, 128 + Math.sin(a) * r * .85, .8 + Math.random() * 4.5 * fade, 0, TAU); g.fill()
  }
  const gr = g.createRadialGradient(128, 128, 0, 128, 128, 110)
  gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(.5, 'rgba(255,255,255,.25)'); gr.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256)
  patchTex = new T.CanvasTexture(c); patchTex.colorSpace = T.SRGBColorSpace
  return patchTex
}
let ringTex = null
function foamTex() {
  if (ringTex) return ringTex
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')
  // 輪の泡：ふちに細かい泡のつぶ、内側はうすい白
  const gr = g.createRadialGradient(128, 128, 30, 128, 128, 126)
  gr.addColorStop(0, 'rgba(255,255,255,.18)'); gr.addColorStop(.62, 'rgba(255,255,255,.08)'); gr.addColorStop(.82, 'rgba(255,255,255,.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 900; i++) {
    const a = Math.random() * TAU, r = 70 + Math.random() * 52 * Math.random() + 40 * Math.random()
    g.fillStyle = `rgba(255,255,255,${.15 + Math.random() * .5})`; g.beginPath(); g.arc(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, .6 + Math.random() * 2.2, 0, TAU); g.fill()
  }
  ringTex = new T.CanvasTexture(c); ringTex.colorSpace = T.SRGBColorSpace
  return ringTex
}
// 胸の接水直後だけ、縁がちぎれる薄い水膜を描く。変形は頂点側。
function makeSheet(root) {
  const g=new T.CylinderGeometry(1,1,1,64,4,true)
  const mat=new T.ShaderMaterial({
    uniforms:{phase:{value:0}},transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`
      uniform float phase; varying vec2 vSheet;
      void main(){
        vec3 p=position; float t=phase, v=uv.y;
        float a1=uv.x*6.2832;
        float tooth=.62+.22*sin(a1*7.+1.3)*sin(a1*3.+.4)+.12*sin(a1*19.-2.)+.08*sin(a1*31.+.7);
        p.xz*=.20+.47*t+.30*v*(.4+t*.6);
        p.y=v*tooth*(4.*t*(1.-t))*(1.+.14*p.x);
        vSheet=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      uniform float phase; varying vec2 vSheet;
      float hh(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y); }
      void main(){
        float t=phase,v=vSheet.y;
        // 水の幕：上へ行くほど、時間がたつほど、ちぎれて粒になる
        vec2 q=vec2(vSheet.x*40.,v*7.-t*3.);
        float n=vn(q)*.6+vn(q*2.3+7.)*.4;
        float breakup=smoothstep(.08+.62*t+.2*v, .3+.62*t+.2*v, n);
        float edge=smoothstep(.7,1.,v);
        float a=(.62+.35*edge)*breakup*(1.-smoothstep(.55,1.,t));
        gl_FragColor=vec4(mix(vec3(.72,.88,.96),vec3(1.),.55+.45*edge),a);
        #include <colorspace_fragment>
      }`
  })
  const m=new T.Mesh(g,mat)
  m.visible=false; m.frustumCulled=false; m.renderOrder=2.8; root.add(m)
  return m
}
class Splash {
  constructor(parent,pool,U) {
    const root=this.layer=new T.Group()
    parent.add(root); this.pool=pool; this.U=U; this.surf=pool.surf ?? SURF
    const N=this.N=globalThis.shiosaiLite?600:2000
    this.p = new Float32Array(N * 3).fill(-999); this.v = new Float32Array(N * 3); this.life = new Float32Array(N); this.size = new Float32Array(N); this.drag = new Float32Array(N); this.free = new Uint8Array(N); this.k = 0; this.root = root
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(this.p, 3).setUsage(T.DynamicDrawUsage))
    g.setAttribute('aSize', new T.BufferAttribute(this.size, 1))
    g.setAttribute('aType',new T.BufferAttribute(this.drag,1).setUsage(T.DynamicDrawUsage))
    g.setAttribute('aLife', new T.BufferAttribute(this.life, 1).setUsage(T.DynamicDrawUsage))
    this.pts = new T.Points(g, new T.ShaderMaterial({ vertexShader: SPRAY_VS, fragmentShader: SPRAY_FS, transparent: true, depthWrite: false }))
    this.pts.frustumCulled = false; this.pts.renderOrder = 3; root.add(this.pts); this.live = 0
    // 泡の輪（同時に 4 つまで）
    this.rings = []
    for (let i = 0; i < 4; i++) {
      const m = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: foamTex(), side:T.DoubleSide, transparent: true, depthWrite: false, opacity: 0 }))
      m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 2.6; root.add(m)
      this.rings.push({ m, t: 9, L: 1 })
    }
    this.rk = 0
    this.patches = []
    for (let i = 0; i < 3; i++) {
      const m = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: whiteWaterTex(), side: T.DoubleSide, transparent: true, depthWrite: false, opacity: 0 }))
      m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 2.65; root.add(m)
      this.patches.push({ m, t: 9, L: 1 })
    }
    this.pk = 0
    this.sheets=globalThis.shiosaiLite?[makeSheet(root)]:[makeSheet(root),makeSheet(root),makeSheet(root)]
    this.sk=0
  }
  // 噴気は霧だけ。離水より入水を強め、向き・接水速度・部位で広がりを変える。
  emit(x,z,L,{type,fx,fz,vn,weight,age=0,spout}) {
    const gap=this.gap(x,z)
    if(gap<=0)return
    const breath=type==='breath', hit=type==='hit'
    if(breath && spout){ this.spout(x,z,spout,fx,fz); return }
    // 体の大きさ：シャチを 1 として、クジラほど広く・高く・多く
    const big=Math.pow(clamp(L/7.4,1,5),.6), vb=Math.sqrt(big)
    const power=breath ? .45 : weight*clamp(vn/6,.12,1.6)
    const radius=breath ? .36 : Math.min(2*big,.28*Math.sqrt(L)*(.55+power))
    const n=Math.min(this.N>>1, Math.round((110+420*power)*(1+.6*(big-1))*this.N/2000*(globalThis.shiosaiLite?1.6:1)))
    const strength=clamp(.28+power,.15,1.45)*(breath?1:vb)
    for(let j=0;j<n;j++){
      const i=this.k=(this.k+1)%this.N, a=Math.random()*TAU, h=i*3
      this.free[i]=0
      const bubble=hit && Math.random()<.26
      const mist=!bubble && (breath||Math.random()<.3)
      // 白いかたまり（ちぎれた水の塊）：大きく、よく光る。冠のように外へ高く上がる
      const clump=!bubble && !mist && Math.random()<.35
      const r=Math.random()*Math.min(radius,.85*gap)
      const ca=Math.cos(a), sa=Math.sin(a)
      const side=.8+Math.random()*1.4
      const fwd=.5+ca*.75
      this.p[h]=x+r*ca; this.p[h+1]=this.surf+(bubble?-.04:.035); this.p[h+2]=z+r*sa
      const gain=breath ? .22:strength
      this.v[h]=(fwd*fx-side*sa*fz)*gain
      this.v[h+2]=(fwd*fz+side*sa*fx)*gain
      this.v[h+1]=bubble ? -rnd(1.5,5)*strength :
        breath ? rnd(4,10) : (clump ? rnd(3.5,8.5) : rnd(1.6,7))*strength*(1-.3*Math.abs(sa))
      if(clump){ this.v[h]+=ca*rnd(.6,1.8)*strength; this.v[h+2]+=sa*rnd(.6,1.8)*strength }
      this.life[i]=bubble ? rnd(1.4,2.8) : mist ? rnd(.45,1.4) : 2
      this.size[i]=mist ? rnd(.14,.5)*(.7+strength*.4) : bubble ? rnd(.022,.085) : clump ? rnd(.05,.13) : rnd(.02,.075)
      this.drag[i]=bubble ? -1 : mist ? 1.75 : .12
    }
    this.pts.geometry.attributes.aSize.needsUpdate=true
    this.pts.geometry.attributes.aType.needsUpdate=true
    this.pts.geometry.attributes.position.needsUpdate=true
    this.pts.geometry.attributes.aLife.needsUpdate=true
    this.live=Math.max(this.live,3)
    if(breath)return
    const rg=this.rings[this.rk=(this.rk+1)%this.rings.length]
    rg.t=0; rg.L=radius; rg.gap=gap; rg.power=power
    rg.m.position.set(x,this.surf+.016,z); rg.m.rotation.order='YXZ'
    rg.m.rotation.y=Math.atan2(-fz,fx); rg.m.scale.setScalar(.001)
    rg.m.material.opacity=0; rg.m.visible=true
    if(hit && power>.25){
      const pa=this.patches[this.pk=(this.pk+1)%this.patches.length]
      pa.t=0; pa.L=Math.min(radius*1.9,gap*1.6); pa.power=power
      pa.m.position.set(x,this.surf+.02,z); pa.m.rotation.z=Math.random()*TAU; pa.m.scale.setScalar(.001); pa.m.visible=true
    }
    if(hit && (weight===1 || power>.5) && this.sheets.length && gap>.18){
      const m=this.sheets[this.sk++%this.sheets.length]
      m.visible=true; m.material.uniforms.phase.value=0
      m.position.set(x,this.surf+.01,z);m.rotation.y=Math.atan2(-fz,fx)
      const r=Math.min(.95*gap,2.25*radius)
      m.scale.set(r*1.1,Math.min(12,Math.min(4.2*big,.06*vn*vn)*Math.min(1.4*big,Math.sqrt(L/3))),r*.85)
    }
    const hits=this.U.uHits
    if(hits && weight>=.5){
      const k=hits.cursor=((hits.cursor??-1)+1)%hits.value.length
      hits.value[k].set(x,z,this.U.uTime.value-age,power)
    }
  }
  // 潮吹き：噴気孔から霧の柱が立ち上がり、上で広がって風に流れる（高さは種類ごと：シロナガスクジラ 9 m、シャチ 3 m、イルカは小さな霧）
  spout(x,z,h,fx,fz) {
    const lite=globalThis.shiosaiLite, n=Math.min(this.N>>1, Math.round((60+45*h)*(lite?.5:1)))
    const v0=1.3*h+2.5*Math.log(1+h), wx=-fx*.25+.35, wz=-fz*.25+.12
    for(let j=0;j<n;j++){
      const i=this.k=(this.k+1)%this.N, h3=i*3, a=Math.random()*TAU, drop=Math.random()<.14
      this.free[i]=0
      const r=Math.random()*.06*(1+h*.05), sp=Math.random()*.11*v0
      this.p[h3]=x+Math.cos(a)*r; this.p[h3+1]=this.surf+.02; this.p[h3+2]=z+Math.sin(a)*r
      this.v[h3]=Math.cos(a)*sp+wx*(drop?.2:1); this.v[h3+2]=Math.sin(a)*sp+wz*(drop?.2:1)
      this.v[h3+1]=v0*(drop?rnd(.25,.6):rnd(.6,1.05))
      this.life[i]=drop?rnd(.8,1.6):rnd(1.6,3)*(h>4?1.4:1)
      this.size[i]=drop?rnd(.02,.05):(.08+.07*h)*rnd(.5,1.3)
      this.drag[i]=drop?.12:1.3
    }
    for(const k of ['aSize','aType','position','aLife'])this.pts.geometry.attributes[k].needsUpdate=true
    this.live=Math.max(this.live,4.5)
  }
  // 観客席への水かけ：尾びれで打った水が、プールのふちを越えて外へ大きく弧を描いて飛ぶ
  soak(x,z,ox,oz,L) {
    this.emit(x,z,L,{type:'hit',fx:ox,fz:oz,vn:7.5,weight:1})
    const lite=globalThis.shiosaiLite, n=lite?240:700, tx=-oz, tz=ox
    for(let j=0;j<n;j++){
      const i=this.k=(this.k+1)%this.N, h3=i*3, mist=Math.random()<.22, clump=!mist&&Math.random()<.5
      this.free[i]=1
      const t=rnd(-1,1), out=mist?rnd(2,5.5):rnd(4.5,11), side=rnd(-2.6,2.6)
      this.p[h3]=x+tx*t*.9; this.p[h3+1]=this.surf+.05; this.p[h3+2]=z+tz*t*.9
      this.v[h3]=ox*out+tx*side; this.v[h3+2]=oz*out+tz*side
      this.v[h3+1]=mist?rnd(1.5,4.5):rnd(3.5,9.5)
      this.life[i]=mist?rnd(1.8,3):2.8
      this.size[i]=mist?rnd(.3,.9):clump?rnd(.06,.15):rnd(.025,.08)
      this.drag[i]=mist?1.75:.1
    }
    for(const k of ['aSize','aType','position','aLife'])this.pts.geometry.attributes[k].needsUpdate=true
    this.live=Math.max(this.live,3.2)
  }
  gap(x,z){
    const {box:b,round}=this.pool
    if(round)return round.R-Math.hypot(x-round.cx,z-round.cz)
    const a=(b.max.x-b.min.x)/2, d=(b.max.z-b.min.z)/2
    const dx=x-b.min.x-a,dz=z-b.min.z-d
    return Math.min(a-Math.abs(dx),d-Math.abs(dz))
  }
  step(dt) {
    if (this.live <= 0) return
    this.live -= dt
    let grow = false
    for(const m of this.sheets)if(m.visible){
      const u=m.material.uniforms.phase
      u.value=Math.min(1,u.value+dt/.52)
      if(u.value>=1)m.visible=false
    }
    for (let i = 0; i < this.N; i++) {
      if (this.life[i] <= 0) continue
      this.life[i] -= dt
      // 潮吹きの霧：上がりながら広がる
      if (this.drag[i] > 1.2 && this.drag[i] < 1.4) { this.size[i] *= 1 + dt * .9; grow = true }
      const bubble=this.drag[i]<0, h=i*3
      const k=Math.exp(-(bubble ? 2.1 : this.drag[i])*dt)
      this.v[h]*=k; this.v[h+2]*=k
      this.v[h+1]=bubble ? .62+(this.v[h+1]-.62)*k :
        this.v[h+1]*k-(this.drag[i]>1 ? 2.3 : 9.81)*dt
      for(let j=0;j<3;j++)this.p[h+j]+=this.v[h+j]*dt
      const y=this.p[h+1], g=this.gap(this.p[h],this.p[h+2])
      // 観客席へ飛んだ水：プールの外では地面（席の高さは席の面で隠れる）まで落ちる
      if(this.free[i] ? this.life[i]<=0 || y<(g>0?this.surf:-.05) :
         this.life[i]<=0 || (bubble ? y>=this.surf || y<this.pool.box.min.y : y<this.surf) || g<=0){
        this.life[i]=0; this.p[h+1]=-999
      }
    }
    this.pts.geometry.attributes.position.needsUpdate = true; this.pts.geometry.attributes.aLife.needsUpdate = true
    if (grow) this.pts.geometry.attributes.aSize.needsUpdate = true
    for (const r of this.patches) {
      if (!r.m.visible) continue
      r.t += dt
      const k = r.t / 3.6, sz = r.L * (.6 + .7 * Math.sqrt(k))
      r.m.scale.set(sz, sz, 1)
      r.m.material.opacity = Math.min(.95, .4 + r.power * .5) * Math.min(1, k * 20) * Math.pow(Math.max(0, 1 - k), 1.6)
      if (k >= 1) r.m.visible = false
    }
    for (const r of this.rings) {
      if (!r.m.visible) continue
      r.t += dt
      const k=r.t/2.6, sz=Math.min(2*r.gap,r.L*(.55+5*Math.sqrt(k)))
      r.m.scale.set(sz,sz*.67,1)
      r.m.material.opacity=Math.min(.84,r.power)*Math.min(1,k*28)*Math.max(0,1-k)
      if (k >= 1) r.m.visible = false
    }
  }
  dispose() { this.layer.removeFromParent()
    for(const m of this.sheets){m.geometry.dispose();m.material.dispose()}
    for(const r of this.patches){r.m.geometry.dispose();r.m.material.dispose()}
    this.root.remove(this.pts); this.pts.geometry.dispose(); this.pts.material.dispose(); for (const r of this.rings) { this.root.remove(r.m); r.m.geometry.dispose(); r.m.material.dispose() } }
}

/* ================= プールの生き物（プールごとに選べる） ================= */
export const POOL_THEMES = {
  orca: { name: 'シャチ', a: { orca: 3 } },
  dolphin: { name: 'バンドウイルカ', a: { dolphin: 6 } },
  beluga: { name: 'シロイルカ（ベルーガ）', a: { beluga: 4 } },
  whales: { name: 'シロイルカとバンドウイルカ', a: { beluga: 3, dolphin: 5 } },
  seal: { name: 'ゴマフアザラシ', a: { seal: 5 } },
  walrus: { name: 'セイウチ', a: { walrus: 2 } },
  penguin: { name: 'フンボルトペンギン', a: { penguin: 14 } },
  bluewhale: { name: 'シロナガスクジラ', a: { bluewhale: 2 } },
  sealion: { name: 'カリフォルニアアシカ', a: { sealion: 5 } },
  turtle: { name: 'アカウミガメ', a: { turtle: 6 } },
  otter: { name: 'ラッコ', a: { otter: 3 } },
  none: { name: '生き物を入れない', a: {} }
}
// おまかせ：プールの種類から
export const poolAuto = o => ['seal', 'dolphin', 'seal', 'seal', 'whales'][o.profile] || 'seal'
export const poolThemeOf = o => POOL_THEMES[o.fish] ? o.fish : poolAuto(o)
// その大きさのプールで無理なく暮らせる数
export function poolPlan(o) {
  const { box } = poolGeom(o), w = box.max.x - box.min.x, dd = box.max.z - box.min.z, dep = box.max.y - box.min.y, out = []
  for (const [k, n0] of Object.entries(POOL_THEMES[poolThemeOf(o)].a)) {
    const a = ANIMALS[k]
    if (Math.min(w, dd) < a.L * 1.6 || Math.max(w, dd) < a.L * 3 || dep < a.L * (a.mode === 2 ? .3 : .45)) continue
    const n = Math.max(1, Math.min(n0, Math.floor(w * dd * (o.round ? Math.PI/4 : 1) / (a.L * a.L * (a.mode === 2 ? 1.5 : 4)))))
    out.push([k, n])
  }
  return out
}
