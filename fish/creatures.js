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
export function mola() {
  seed = 23
  // 体：横から見ると円に近い。後ろは尾がなく、舵びれ（クラバス）で終わる。体の幅は薄い
  const H = interp([[0, .03], [.04, .15], [.12, .29], [.25, .39], [.45, .43], [.65, .41], [.82, .36], [.95, .31], [1, .29]])
  const W = interp([[0, .02], [.05, .07], [.2, .115], [.45, .125], [.7, .1], [.88, .06], [.97, .02], [1, .006]])
  const N = 64, M = 44, P = [], UV = [], A = [], I = []
  const uvOf = (x, y) => [.5 - x, (y + .95) / 1.9]
  for (let i = 0; i <= N; i++) {
    const u = i / N, x = .5 - u, h = H(u), w = W(u)
    for (let j = 0; j <= M; j++) {
      const a = j / M * TAU, c = Math.cos(a), s = Math.sin(a)
      const y = Math.sign(c) * Math.pow(Math.abs(c), .85) * h * (c > 0 ? 1 : .97), z = Math.sign(s) * Math.pow(Math.abs(s), .8) * w
      P.push(x, y, z); UV.push(...uvOf(x, y)); A.push(u * .1)
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; I.push(a, b, a + 1, b, b + 1, a + 1) }
  const body = build(P, UV, A, I)
  // 背びれ・しりびれ：高く、少し後ろへ反った鎌形。左右に振って進む
  const fin = (u0, u1, dir, Hf) => {
    const K = 20, F = 10, P2 = [], U2 = [], A2 = [], I2 = []
    for (let k = 0; k <= K; k++) {
      const s = k / K, u = u0 + (u1 - u0) * s, bx = .5 - u, by = dir * H(u) * .93
      const hh = Hf * Math.pow(Math.sin(Math.PI * (.08 + .92 * s)), .55) * (1 - .25 * s)
      for (let f = 0; f <= F; f++) {
        const t = f / F, x = bx - .1 * t * t, y = by + dir * hh * t, z = (1 - t) * W(u) * .25
        for (const sd of [1]) { P2.push(x, y, z * sd); U2.push(...uvOf(x, y)); A2.push(.1 + .9 * (hh * t) / Hf) }
      }
    }
    for (let k = 0; k < K; k++) for (let f = 0; f < F; f++) { const a = k * (F + 1) + f, b = a + F + 1; I2.push(a, b, a + 1, b, b + 1, a + 1) }
    return build(P2, U2, A2, I2)
  }
  const dorsal = fin(.6, .76, 1, .6), anal = fin(.62, .79, -1, .58)
  // 舵びれ（クラバス）：体の後ろの縁を、波打つ縁取りのひれがぐるりと囲む
  const clav = (() => {
    const K = 40, F = 6, P2 = [], U2 = [], A2 = [], I2 = []
    for (let k = 0; k <= K; k++) {
      const s = k / K, a = (s - .5) * Math.PI * .9, y0 = Math.sin(a) * H(1) * 1.02, x0 = -.5 + .015
      const len = .1 * (.7 + .3 * Math.pow(Math.abs(Math.sin(s * Math.PI * 7)), .7))
      for (let f = 0; f <= F; f++) {
        const t = f / F, x = x0 - Math.cos(a) * len * t, y = y0 + Math.sin(a) * len * t
        P2.push(x, y, 0); U2.push(...uvOf(x, y)); A2.push(.1 + .35 * t * Math.abs(Math.sin(a)))
      }
    }
    for (let k = 0; k < K; k++) for (let f = 0; f < F; f++) { const a = k * (F + 1) + f, b = a + F + 1; I2.push(a, b, a + 1, b, b + 1, a + 1) }
    return build(P2, U2, A2, I2)
  })()
  // 胸びれ（小さな丸いうちわ）・目・口
  const parts = [body, dorsal, anal, clav]
  for (const s of [-1, 1]) {
    const pc = new T.CircleGeometry(.07, 16); pc.scale(1, .6, 1); pc.rotateY(s * 1.2); pc.translate(.16, .02, W(.34) * s + .01 * s)
    parts.push(prep(pc, .14, (x, y) => uvOf(x, y)))
  }
  const eyes = []
  for (const s of [-1, 1]) {
    const e = new T.SphereGeometry(.03, 14, 10); e.scale(1, 1, .5); e.translate(.39, .11, W(.11) * .92 * s); eyes.push(prep(e, 0, () => [.5, .5]))
    const ring = new T.TorusGeometry(.034, .008, 6, 18); ring.translate(.39, .11, W(.11) * .9 * s); parts.push(prep(ring, 0, (x, y) => uvOf(x, y)))
  }
  const mouth = new T.TorusGeometry(.022, .01, 8, 16); mouth.rotateY(Math.PI / 2); mouth.translate(.495, .0, 0); eyes.push(prep(mouth, 0, () => [.5, .5]))
  const tex = canvas(512, 512, (g, w, h) => {
    // 背は灰褐色、腹は白っぽい銀色。体じゅうに薄いまだら、ひれは濃い色
    const grd = g.createLinearGradient(0, 0, 0, h)
    grd.addColorStop(0, '#3e4043'); grd.addColorStop(.2, '#4f5357'); grd.addColorStop(.3, '#6f767b'); grd.addColorStop(.5, '#a4adb1')
    grd.addColorStop(.62, '#c9cfd0'); grd.addColorStop(.74, '#d8dcda'); grd.addColorStop(.82, '#9aa1a5'); grd.addColorStop(1, '#3f4245')
    g.fillStyle = grd; g.fillRect(0, 0, w, h)
    g.save(); g.scale(1, -1); g.translate(0, -h)                    // テクスチャの上下（v は下が 0）
    g.restore()
    for (let i = 0; i < 700; i++) { const x = rnd(0, w), y = rnd(h * .25, h * .78); g.fillStyle = `rgba(235,240,240,${rnd(.04, .16)})`; g.beginPath(); g.ellipse(x, y, rnd(4, 16), rnd(3, 10), rnd(0, 3), 0, TAU); g.fill() }
    for (let i = 0; i < 400; i++) { const x = rnd(0, w), y = rnd(0, h); g.fillStyle = `rgba(40,42,44,${rnd(.03, .1)})`; g.beginPath(); g.arc(x, y, rnd(2, 9), 0, TAU); g.fill() }
    // ざらざらした肌（細かな点）
    for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${rnd() < .5 ? '255,255,255' : '0,0,0'},${rnd(.02, .07)})`; g.fillRect(rnd(0, w), rnd(0, h), 1.5, 1.5) }
  })
  tex.flipY = false
  const skin = new T.MeshStandardMaterial({ map: tex, roughness: .8, metalness: 0 })
  const dark = new T.MeshStandardMaterial({ color: 0x111316, roughness: .2 })
  return [{ g: merge(parts), mat: skin }, { g: merge(eyes), mat: dark }]
}
