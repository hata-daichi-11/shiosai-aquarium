// 実物スキャンが使えない生き物を、コードで作る：アカウミガメとマンボウ
// どちらも長さ 1、頭が +X、背が +Y。aU は泳ぎの動きの大きさ（0：動かない〜1：いちばん動く）
//  ・ウミガメ：前ひれを上下に大きく羽ばたく（エイと同じ動き。aU はひれの付け根 0 → 先 1、甲羅と頭は 0）
//  ・マンボウ：背びれとしりびれを左右に振って進む（aU は体 0 → ひれの先 1）
import * as T from '../three.js'

const TAU = Math.PI * 2
function build(P, UV, A, I) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(UV, 2))
  g.setAttribute('aU', new T.Float32BufferAttribute(A, 1))
  g.setIndex(I); g.computeVertexNormals()
  return g
}
function merge(list) {
  const P = [], N = [], UV = [], A = [], I = []
  for (const g of list) {
    const b = P.length / 3, p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, a = g.attributes.aU
    for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); UV.push(uv.getX(i), uv.getY(i)); A.push(a ? a.getX(i) : 0) }
    if (g.index) for (const k of g.index.array) I.push(b + k); else for (let i = 0; i < p.count; i++) I.push(b + i)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(UV, 2)); g.setAttribute('aU', new T.Float32BufferAttribute(A, 1)); g.setIndex(I)
  return g
}
// three の形に aU（一定の値）と、平面の UV を付ける
function prep(g, u = 0, uvf = null) {
  const p = g.attributes.position
  g.setAttribute('aU', new T.Float32BufferAttribute(new Array(p.count).fill(u), 1))
  if (uvf) { const uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { const [a, b] = uvf(p.getX(i), p.getY(i), p.getZ(i)); uv[i * 2] = a; uv[i * 2 + 1] = b } g.setAttribute('uv', new T.BufferAttribute(uv, 2)) }
  if (!g.attributes.normal) g.computeVertexNormals()
  return g
}
const interp = tab => u => {
  for (let i = 1; i < tab.length; i++) if (u <= tab[i][0]) { const [a, va] = tab[i - 1], [b, vb] = tab[i], t = (u - a) / (b - a), s = t * t * (3 - 2 * t); return va + (vb - va) * s }
  return tab[tab.length - 1][1]
}
let seed = 7
const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * (seed / 2147483647) }
function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h)
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; t.wrapS = t.wrapT = T.ClampToEdgeWrapping
  return t
}

/* ================= アカウミガメ ================= */
export function turtle() {
  seed = 11
  // 甲羅：上はなだらかなドーム、下（腹甲）は平ら。後ろほど細いハート形
  const sh = new T.SphereGeometry(1, 48, 24), sp = sh.attributes.position
  for (let i = 0; i < sp.count; i++) {
    const x = sp.getX(i), y = sp.getY(i), z = sp.getZ(i)
    const X = x * .36 - .03, Z = z * .275 * (1 - .24 * Math.max(0, -x)) * (1 - .06 * Math.max(0, x))
    const Y = y > 0 ? y * .125 * (1 - .12 * x * x) + .01 : y * .05 + .01
    sp.setXYZ(i, X, Y, Z)
  }
  sh.deleteAttribute('normal'); sh.computeVertexNormals()
  prep(sh, 0, (x, y, z) => [(x + .42) / .8, y > .012 ? .5 + .5 * (z + .3) / .6 : .5 * (z + .3) / .6])
  const shellTex = canvas(512, 512, (g, w, h) => {
    // 上半分：背甲（赤茶色の甲板、黒っぽい継ぎ目、縁の小さな甲板）。下半分：腹甲（クリーム色）
    const H = h / 2
    const grd = g.createRadialGradient(w * .52, H * .5, 10, w * .5, H * .5, w * .55)
    grd.addColorStop(0, '#8a4b2a'); grd.addColorStop(.6, '#6e3a22'); grd.addColorStop(1, '#3d2416')
    g.fillStyle = grd; g.fillRect(0, 0, w, H)
    g.strokeStyle = 'rgba(30,18,10,.85)'; g.lineWidth = 5
    // 背の甲板（中央5枚・左右4枚ずつ）
    const cx = x => x * w, cz = z => z * H
    for (let i = 0; i <= 5; i++) { g.beginPath(); g.moveTo(cx(.16 + i * .13), cz(.37)); g.lineTo(cx(.16 + i * .13), cz(.63)); g.stroke() }
    g.beginPath(); g.moveTo(cx(.16), cz(.37)); g.lineTo(cx(.81), cz(.37)); g.moveTo(cx(.16), cz(.63)); g.lineTo(cx(.81), cz(.63)); g.stroke()
    for (const s of [-1, 1]) for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(cx(.2 + i * .15), cz(.5 + s * .13)); g.lineTo(cx(.24 + i * .15), cz(.5 + s * .4)); g.stroke() }
    for (const s of [-1, 1]) { g.beginPath(); g.ellipse(w * .5, H * .5, w * .44, H * .42, 0, 0, TAU); g.stroke() }
    // 甲板ごとの年輪のような模様と、色むら
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${150 + rnd(0, 60)},${80 + rnd(0, 40)},${40 + rnd(0, 20)},${rnd(.04, .14)})`; g.beginPath(); g.arc(rnd(0, w), rnd(0, H), rnd(3, 16), 0, TAU); g.fill() }
    for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(20,12,8,${rnd(.05, .18)})`; g.fillRect(rnd(0, w), rnd(0, H), rnd(1, 3), rnd(6, 20)) }
    // 腹甲
    const pg = g.createLinearGradient(0, H, 0, h); pg.addColorStop(0, '#d8b27a'); pg.addColorStop(.5, '#ecd3a2'); pg.addColorStop(1, '#d8b27a')
    g.fillStyle = pg; g.fillRect(0, H, w, H)
    g.strokeStyle = 'rgba(150,110,60,.6)'; g.lineWidth = 3
    for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(w * (.2 + i * .14), H + H * .25); g.lineTo(w * (.2 + i * .14), H + H * .75); g.stroke() }
    g.beginPath(); g.moveTo(w * .15, H * 1.5); g.lineTo(w * .85, H * 1.5); g.stroke()
  })
  // 頭・首・ひれ・尾：うろこの皮膚
  const skin = []
  const head = new T.SphereGeometry(1, 24, 16); head.scale(.105, .072, .08); head.translate(.45, .015, 0); skin.push(prep(head, 0))
  const beak = new T.SphereGeometry(1, 16, 10); beak.scale(.05, .04, .05); beak.translate(.53, -.005, 0); skin.push(prep(beak, 0))
  const neck = new T.CylinderGeometry(.052, .062, .13, 14); neck.rotateZ(Math.PI / 2); neck.translate(.35, .01, 0); skin.push(prep(neck, 0))
  const tail = new T.ConeGeometry(.028, .08, 10); tail.rotateZ(Math.PI / 2); tail.translate(-.42, 0, 0); skin.push(prep(tail, 0))
  // ひれ：付け根から先へ、後ろへ反った細長い板（厚みのある楕円の断面）
  const flipper = (rx, rz, tx, tz, W, bend, y0, umax, sd) => {
    const N = 18, M = 10, P = [], UV = [], A = [], I = []
    const dx = tx - rx, dz = tz - rz, len = Math.hypot(dx, dz), ex = dx / len, ez = dz / len, px = -ez, pz = ex
    for (let i = 0; i <= N; i++) {
      const s = i / N, b = bend * Math.sin(Math.PI * s)
      const cxp = rx + dx * s + px * b * sd, czp = rz + dz * s + pz * b * sd
      const wd = W * Math.sin(Math.PI * (.18 + .82 * s)) * (1 - .45 * s) + .006, th = .026 * (1 - .75 * s) + .004
      for (let j = 0; j <= M; j++) {
        const a = j / M * TAU
        const off = Math.cos(a) * wd / 2
        P.push(cxp + px * off, y0 - .05 * s * s + Math.sin(a) * th / 2, czp + pz * off)
        UV.push((cxp + .5) * .9, (czp + .7) / 1.4); A.push(umax * s)
      }
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; I.push(a, b, a + 1, b, b + 1, a + 1) }
    return build(P, UV, A, I)
  }
  for (const s of [-1, 1]) {
    skin.push(flipper(.2, .2 * s, -.06, .64 * s, .15, .07, -.005, 1, -s))   // 前ひれ：長く、羽ばたく
    skin.push(flipper(-.27, .15 * s, -.44, .3 * s, .1, .02, -.01, .22, s))  // 後ろひれ：舵
  }
  for (const g of skin.slice(0, 4)) { const p = g.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uv[i * 2] = (p.getX(i) + .5) * .9; uv[i * 2 + 1] = (p.getZ(i) + .7) / 1.4 } g.setAttribute('uv', new T.BufferAttribute(uv, 2)) }
  const skinTex = canvas(512, 512, (g, w, h) => {
    g.fillStyle = '#9b6a3a'; g.fillRect(0, 0, w, h)
    // 大小のうろこ板：濃い縁取り、中は黄土色〜茶色
    for (let i = 0; i < 1400; i++) {
      const x = rnd(0, w), y = rnd(0, h), r = rnd(5, 14)
      g.fillStyle = `rgb(${150 + rnd(-30, 40)},${100 + rnd(-25, 35)},${55 + rnd(-20, 25)})`
      g.strokeStyle = 'rgba(40,24,12,.75)'; g.lineWidth = 2
      g.beginPath(); for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + rnd(-.2, .2); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r * .85) } g.closePath(); g.fill(); g.stroke()
    }
  })
  const eyes = []
  for (const s of [-1, 1]) { const e = new T.SphereGeometry(.014, 12, 8); e.translate(.5, .04, .052 * s); eyes.push(prep(e, 0, () => [.5, .5])) }
  const shellMat = new T.MeshStandardMaterial({ map: shellTex, roughness: .45, metalness: 0 })
  const skinMat = new T.MeshStandardMaterial({ map: skinTex, roughness: .7, metalness: 0 })
  const eyeMat = new T.MeshStandardMaterial({ color: 0x0b0b0b, roughness: .15 })
  return [{ g: sh, mat: shellMat }, { g: merge(skin), mat: skinMat }, { g: merge(eyes), mat: eyeMat }]
}

/* ================= マンボウ ================= */
// なめらかな補間（Catmull-Rom）：点ごとに傾きが 0 にならないので、輪郭に段（しま模様の陰）が出ない
const smooth = tab => u => {
  const n = tab.length
  if (u <= tab[0][0]) return tab[0][1]
  if (u >= tab[n - 1][0]) return tab[n - 1][1]
  let i = 1; while (u > tab[i][0]) i++
  const p0 = tab[Math.max(0, i - 2)], p1 = tab[i - 1], p2 = tab[i], p3 = tab[Math.min(n - 1, i + 1)]
  const h = p2[0] - p1[0], t = (u - p1[0]) / h
  const m1 = (p2[1] - p0[1]) / (p2[0] - p0[0] || 1) * h, m2 = (p3[1] - p1[1]) / (p3[0] - p1[0] || 1) * h
  const t2 = t * t, t3 = t2 * t
  return (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[1] + (t3 - t2) * m2
}
export function mola() {
  seed = 23
  // 体：横から見ると縦長の楕円。口は前に小さく突き出し、額から背びれの付け根へなだらかに上がる。後ろは尾がなく、舵びれ（クラバス）で終わる
  // 上の輪郭（TOP）と下の輪郭（BOT）は少し違う。体の幅は薄く、頭の側がいちばん厚い
  const TOP = smooth([[0, .035], [.025, .075], [.07, .15], [.14, .245], [.24, .33], [.38, .395], [.52, .425], [.66, .42], [.8, .385], [.92, .34], [1, .315]])
  const BOT = smooth([[0, .03], [.025, .06], [.07, .12], [.14, .2], [.24, .285], [.38, .355], [.52, .39], [.66, .39], [.8, .36], [.92, .32], [1, .3]])
  const W = smooth([[0, .02], [.04, .06], [.12, .1], [.28, .128], [.48, .124], [.68, .102], [.84, .07], [.95, .034], [1, .008]])
  const N = 72, M = 48, P = [], UV = [], A = [], I = []
  const uvOf = (x, y) => [.5 - x, (y + .95) / 1.9]
  for (let i = 0; i <= N; i++) {
    const u = i / N, x = .5 - u, w = W(u)
    for (let j = 0; j <= M; j++) {
      const a = j / M * TAU, c = Math.cos(a), s = Math.sin(a)
      const y = Math.sign(c) * Math.pow(Math.abs(c), .8) * (c > 0 ? TOP(u) : BOT(u)), z = Math.sign(s) * Math.pow(Math.abs(s), .78) * w
      P.push(x, y, z); UV.push(...uvOf(x, y)); A.push(u * .08)
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; I.push(a, b, a + 1, b, b + 1, a + 1) }
  const body = build(P, UV, A, I)
  // 背びれ・しりびれ：細長い鎌形。前の縁はまっすぐ長く、後ろの縁は少しへこみ、先はとがる。付け根は厚く、先は薄い
  const fin = (u0, u1, dir, Hf, sweep) => {
    const K = 22, F = 14, P2 = [], U2 = [], A2 = [], I2 = []
    const PR = dir > 0 ? TOP : BOT
    for (let f = 0; f <= F; f++) {
      const t = f / F
      // 付け根の長さ（前→後ろ）は先へ行くほど短くなる。後ろの縁は少しへこむ
      const lead = .5 - u0 - sweep * Math.pow(t, 1.25), chord = (u1 - u0) * (Math.pow(1 - t, .75) * .97 + .03), bow = .035 * Math.sin(Math.PI * t)
      for (let k = 0; k <= K; k++) {
        const s = k / K, x = lead - chord * s + (s > .5 ? bow * (s - .5) * 2 : 0), u = Math.min(1, Math.max(0, .5 - x))
        const y = dir * (PR(Math.min(1, .5 - (lead + (.5 - u0 - lead)) + (u1 - u0) * s)) * .9 + Hf * t)
        const z = (1 - t) * W(Math.min(1, u0 + (u1 - u0) * s)) * .22 * Math.sin(Math.PI * Math.min(1, s * 1.05))
        P2.push(x, y, z); U2.push(...uvOf(x, y)); A2.push(.12 + .88 * t)
      }
    }
    for (let f = 0; f < F; f++) for (let k = 0; k < K; k++) { const a = f * (K + 1) + k, b = a + K + 1; I2.push(a, a + 1, b, b, a + 1, b + 1) }
    // 裏側（同じ形で、厚みを反対へ）
    const n = P2.length / 3
    for (let i = 0; i < n; i++) { P2.push(P2[i * 3], P2[i * 3 + 1], -P2[i * 3 + 2]); U2.push(U2[i * 2], U2[i * 2 + 1]); A2.push(A2[i]) }
    for (let f = 0; f < F; f++) for (let k = 0; k < K; k++) { const a = n + f * (K + 1) + k, b = a + K + 1; I2.push(a, b, a + 1, b, b + 1, a + 1) }
    return build(P2, U2, A2, I2)
  }
  const dorsal = fin(.6, .77, 1, .7, .2), anal = fin(.62, .8, -1, .66, .19)
  // 舵びれ（クラバス）：体の後ろの縁を囲む、波打つ縁のひれ。骨の筋（すじ）が放射状に入り、縁は丸い山が並ぶ
  const clav = (() => {
    const K = 64, F = 6, P2 = [], U2 = [], A2 = [], I2 = []
    for (let k = 0; k <= K; k++) {
      const s = k / K, a = (s - .5) * Math.PI * .92, y0 = Math.sin(a) * ((a > 0 ? TOP(1) : BOT(1)) * 1.0), x0 = -.5 + .012
      const lobes = Math.pow(Math.abs(Math.sin(s * Math.PI * 9)), .6)
      const len = .125 * (.62 + .38 * lobes) * (1 - .25 * Math.abs(s - .5))
      for (let f = 0; f <= F; f++) {
        const t = f / F, x = x0 - Math.cos(a) * len * t, y = y0 + Math.sin(a) * len * t * .9
        for (const sd of [1, -1]) P2.push(x, y, sd * (1 - t) * .006)
        for (let q = 0; q < 2; q++) { U2.push(...uvOf(x, y)); A2.push(.1 + .35 * t * Math.abs(Math.sin(a))) }
      }
    }
    const R = (F + 1) * 2
    for (let k = 0; k < K; k++) for (let f = 0; f < F; f++) for (const sd of [0, 1]) {
      const a = k * R + f * 2 + sd, b = a + R, c = a + 2, d = b + 2
      if (sd === 0) I2.push(a, b, c, b, d, c); else I2.push(a, c, b, b, c, d)
    }
    return build(P2, U2, A2, I2)
  })()
  const parts = [body, dorsal, anal, clav]
  // 胸びれ：小さな丸いうちわ（濃い色）。その前にえらの穴
  const darkUV = (x, y) => [.5 - x, .66]
  for (const s of [-1, 1]) {
    const pc = new T.CircleGeometry(.05, 18, -Math.PI * .5, Math.PI); pc.scale(1, .7, 1); pc.rotateY(Math.PI)
    pc.rotateY(s * 1.25); pc.translate(.17, .015, W(.33) * s + .006 * s)
    parts.push(prep(pc, .14, darkUV))
  }
  // 口：前に少し突き出た、くちばしのような小さな口
  const lip = new T.TorusGeometry(.019, .009, 8, 18); lip.rotateY(Math.PI / 2); lip.scale(1, 1.15, .8); lip.translate(.497, .005, 0)
  parts.push(prep(lip, 0, () => [.02, .5]))
  // 目：大きめ。銀色の虹彩と黒いひとみ。少しくぼんだまぶたの輪
  const pupils = [], irises = []
  for (const s of [-1, 1]) {
    const ez = W(.115) * .9 * s
    const lid = new T.TorusGeometry(.04, .01, 8, 22); lid.translate(.385, .12, ez); parts.push(prep(lid, 0, (x, y) => uvOf(x, y)))
    const ir = new T.SphereGeometry(.034, 18, 12); ir.scale(1, 1, .42); ir.translate(.385, .12, ez); irises.push(prep(ir, 0, () => [.5, .5]))
    const pu = new T.SphereGeometry(.017, 14, 10); pu.scale(1, 1.1, .5); pu.translate(.388, .12, ez + .008 * s); pupils.push(prep(pu, 0, () => [.5, .5]))
  }
  const W2 = 1024, H2 = 512
  // 地の色：v（たて）＝ y の位置。背は灰褐色、横腹は銀灰色、腹は白っぽい。ひれ（体の外）は濃い灰褐色
  const yOf = py => py / H2 * 1.9 - .95
  const tex = canvas(W2, H2, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h)
    const stops = [[-.95, '#3a3934'], [-.5, '#4a4943'], [-.4, '#8f928c'], [-.3, '#aeb0aa'], [-.15, '#a2a6a2'], [0, '#8d9292'], [.14, '#767b7b'], [.26, '#62645f'], [.36, '#504f49'], [.5, '#403f39'], [.95, '#32312c']]
    for (const [y, c] of stops) grd.addColorStop((y + .95) / 1.9, c)
    g.fillStyle = grd; g.fillRect(0, 0, w, h)
    // 前（口のまわり）は少し明るく、後ろの縁と舵びれは濃く
    const gx = g.createLinearGradient(0, 0, w, 0)
    gx.addColorStop(0, 'rgba(220,222,214,.35)'); gx.addColorStop(.06, 'rgba(220,222,214,0)'); gx.addColorStop(.86, 'rgba(40,40,36,0)'); gx.addColorStop(.97, 'rgba(48,48,44,.6)'); gx.addColorStop(1, 'rgba(52,52,48,.85)')
    g.fillStyle = gx; g.fillRect(0, 0, w, h)
    // 横腹のまだら：大きくぼやけた明るい斑と、小さな白い点
    g.filter = 'blur(6px)'
    for (let i = 0; i < 90; i++) { const x = rnd(w * .08, w * .9), y = rnd(h * .3, h * .7); g.fillStyle = `rgba(214,218,212,${rnd(.06, .16)})`; g.beginPath(); g.ellipse(x, y, rnd(14, 40), rnd(8, 24), rnd(0, 3), 0, TAU); g.fill() }
    for (let i = 0; i < 70; i++) { const x = rnd(w * .1, w * .92), y = rnd(h * .22, h * .78); g.fillStyle = `rgba(60,58,52,${rnd(.05, .12)})`; g.beginPath(); g.ellipse(x, y, rnd(10, 34), rnd(6, 18), rnd(0, 3), 0, TAU); g.fill() }
    g.filter = 'blur(1px)'
    for (let i = 0; i < 260; i++) { const x = rnd(w * .1, w * .9), y = rnd(h * .3, h * .72); g.fillStyle = `rgba(232,236,230,${rnd(.12, .3)})`; g.beginPath(); g.arc(x, y, rnd(1.5, 4), 0, TAU); g.fill() }
    // 古い傷あと（細い明るい線）
    g.filter = 'none'; g.lineCap = 'round'
    for (let i = 0; i < 9; i++) { const x = rnd(w * .2, w * .8), y = rnd(h * .3, h * .7); g.strokeStyle = `rgba(225,226,218,${rnd(.12, .25)})`; g.lineWidth = rnd(1, 2.5); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + rnd(-30, 30), y + rnd(-20, 20), x + rnd(-60, 60), y + rnd(-30, 30)); g.stroke() }
    // えらの穴（胸びれの前の小さな黒い三日月）
    const ex = (.5 - .205) * w, ey = (.03 + .95) / 1.9 * h
    g.fillStyle = 'rgba(28,28,26,.8)'; g.beginPath(); g.ellipse(ex, ey, 5, 15, .1, 0, TAU); g.fill()
    // 舵びれの骨の筋
    g.strokeStyle = 'rgba(30,30,28,.35)'; g.lineWidth = 2
    for (let i = 0; i < 14; i++) { const y = h * (.32 + .36 * i / 13); g.beginPath(); g.moveTo(w * .985, y); g.lineTo(w, y + (y - h / 2) * .05); g.stroke() }
    // 細かなざらつき（皮膚の小さな突起）：ごく薄く
    for (let i = 0; i < 26000; i++) { g.fillStyle = `rgba(${rnd() < .5 ? '255,255,250' : '20,20,18'},${rnd(.015, .045)})`; g.fillRect(rnd(0, w), rnd(0, h), 1, 1) }
  })
  tex.flipY = false
  // でこぼこ：革のような細かなしわと、ざらざらした肌
  const bump = canvas(512, 256, (g, w, h) => {
    g.fillStyle = '#808080'; g.fillRect(0, 0, w, h)
    for (let i = 0; i < 14000; i++) { const v = rnd() < .5 ? 255 : 0; g.fillStyle = `rgba(${v},${v},${v},${rnd(.05, .14)})`; g.fillRect(rnd(0, w), rnd(0, h), rnd(1, 2), rnd(1, 2)) }
    g.lineCap = 'round'
    for (let i = 0; i < 160; i++) { const x = rnd(0, w), y = rnd(0, h), l = rnd(8, 30), a = rnd(-.6, .6) + (rnd() < .5 ? 0 : Math.PI / 2); g.strokeStyle = `rgba(0,0,0,${rnd(.08, .2)})`; g.lineWidth = rnd(.6, 1.4); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * .5 + rnd(-4, 4), y + Math.sin(a) * l * .5 + rnd(-4, 4), x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke() }
  })
  bump.colorSpace = T.NoColorSpace; bump.flipY = false
  const skin = new T.MeshStandardMaterial({ map: tex, bumpMap: bump, bumpScale: 1.6, roughness: .72, metalness: 0, side: T.DoubleSide })
  const eye = new T.MeshStandardMaterial({ color: 0x0b0c0d, roughness: .12 })
  const iris = new T.MeshStandardMaterial({ color: 0xa9a796, roughness: .35, metalness: .25 })
  return [{ g: merge(parts), mat: skin }, { g: merge(irises), mat: iris }, { g: merge(pupils), mat: eye }]
}
