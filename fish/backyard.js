// 客に見せない裏側：機械室（ろ過槽・ポンプ・受水槽・泡で汚れを取る塔・制御盤・天井の配管）と、
// 飼育員のバックヤード（流し・作業台・冷凍庫・棚・ロッカー・給餌の予定表）
// 色は実際の設備に合わせて落ち着いた色（ステンレス・灰色・くすんだ緑）。動くのは水面と泡だけ
import * as T from '../three.js'
import * as L from '../layout.js'
import { TIME } from './water.js'

const TAU = Math.PI * 2
const lite = () => !!globalThis.shiosaiLite

// 材料ごとに形を集めて、最後に1つずつまとめる
export class Kit {
  constructor() { this.b = new Map() }
  add(mat, g) { if (!this.b.has(mat)) this.b.set(mat, []); this.b.get(mat).push(g); return g }
  box(mat, w, h, d, x, y, z, ry = 0) { const g = new T.BoxGeometry(w, h, d); if (ry) g.rotateY(ry); g.translate(x, y, z); return this.add(mat, g) }
  // axis：円柱の向き（'x' 'y' 'z'）。y は下端ではなく中心
  cyl(mat, r, len, x, y, z, axis = 'y', seg = 16, r2 = r) {
    const g = new T.CylinderGeometry(r2, r, len, seg); if (axis === 'x') g.rotateZ(Math.PI / 2); if (axis === 'z') g.rotateX(Math.PI / 2)
    g.translate(x, y, z); return this.add(mat, g)
  }
  ball(mat, r, x, y, z, sx = 1, sy = 1, sz = 1) { const g = new T.SphereGeometry(r, 12, 8); g.scale(sx, sy, sz); g.translate(x, y, z); return this.add(mat, g) }
  dome(mat, r, x, y, z, down = false) { const g = new T.SphereGeometry(r, 20, 8, 0, TAU, 0, Math.PI / 2); g.scale(1, .55, 1); if (down) g.rotateX(Math.PI); g.translate(x, y, z); return this.add(mat, g) }
  wheel(mat, r, x, y, z, axis = 'z') { const g = new T.TorusGeometry(r, r * .14, 6, 16); if (axis === 'x') g.rotateY(Math.PI / 2); if (axis === 'y') g.rotateX(Math.PI / 2); g.translate(x, y, z); return this.add(mat, g) }
  // 配管：直角に曲がる折れ線。曲がり角に継ぎ手、ところどころにつなぎ目のフランジ
  pipe(mat, r, pts, flange = null) {
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(...d)
      if (len < .01) continue
      const axis = Math.abs(d[0]) > .01 ? 'x' : Math.abs(d[2]) > .01 ? 'z' : 'y'
      this.cyl(mat, r, len, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, axis, 12)
      if (flange) for (let s = 1.6; s < len - .3; s += 2.4) { const k = s / len; this.cyl(flange, r * 1.35, .06, a[0] + d[0] * k, a[1] + d[1] * k, a[2] + d[2] * k, axis, 12) }
      if (i < pts.length - 1) this.ball(mat, r * 1.12, b[0], b[1], b[2])
    }
  }
  build(grp) {
    for (const [mat, list] of this.b) { const m = new T.Mesh(merge(list), mat); m.castShadow = false; m.receiveShadow = true; m.frustumCulled = false; grp.add(m) }
    this.b.clear()
  }
}
function merge(list) {
  const P = [], N = [], I = []
  for (const g of list) {
    const base = P.length / 3, p = g.attributes.position, n = g.attributes.normal
    P.push(...p.array); N.push(...n.array)
    if (g.index) for (const k of g.index.array) I.push(base + k); else for (let k = 0; k < p.count; k++) I.push(base + k)
    g.dispose()
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setIndex(I)
  return g
}

const std = (color, roughness = .6, metalness = 0) => new T.MeshStandardMaterial({ color, roughness, metalness })
function materials() {
  return {
    steel: std(0xa9b2b7, .32, .85), steelDark: std(0x6e787d, .45, .7), pump: std(0x3f6650, .5, .3), fiber: std(0x9ea7ab, .55, .05),
    concrete: std(0x5c6366, .92), red: std(0x7d3530, .6, .1), yellow: std(0xa38f3a, .75), dark: std(0x1c2226, .6, .3),
    white: std(0xd8dcdd, .5), blue: std(0x2e5f8c, .55), grey: std(0x7f8a90, .5, .2), rubber: std(0x15191b, .9),
    lamp: new T.MeshBasicMaterial({ color: 0x7dffa8 }), amber: new T.MeshBasicMaterial({ color: 0xffc35a }), redLamp: new T.MeshBasicMaterial({ color: 0xff5a4a }),
    gauge: new T.MeshBasicMaterial({ color: 0xe9ecea }), fish: std(0xbfc9cf, .3, .6)
  }
}

// 文字の札（キャンバスに描いて貼る）
function label(lines, w, h, opt = {}) {
  const c = document.createElement('canvas'), W = 512, H = Math.round(512 * h / w); c.width = W; c.height = H
  const g = c.getContext('2d'); g.fillStyle = opt.bg || '#f2f3f1'; g.fillRect(0, 0, W, H)
  if (opt.band) { g.fillStyle = opt.band; g.fillRect(0, 0, W, H * .42) }
  let y = opt.top || H * .1
  for (const [text, size, color, align = 'center'] of lines) {
    g.font = `600 ${size * H}px -apple-system, "Hiragino Sans", "Noto Sans JP", sans-serif`; g.fillStyle = color; g.textAlign = align; g.textBaseline = 'top'
    g.fillText(text, align === 'left' ? W * .06 : W / 2, y); y += size * H * 1.25
  }
  if (opt.grid) { g.strokeStyle = '#9aa3a6'; g.lineWidth = 2; for (let i = 0; i < opt.grid; i++) { const yy = H * (.33 + i * .6 / opt.grid); g.beginPath(); g.moveTo(W * .04, yy); g.lineTo(W * .96, yy); g.stroke() } }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4
  return new T.MeshBasicMaterial({ map: t })
}
function plate(grp, mat, w, h, x, y, z, ry) { const m = new T.Mesh(new T.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.y = ry; grp.add(m); return m }

// 出入口の札：客の側に「関係者以外立入禁止」
function staffSign(f, grp, name) {
  const mat = label([['STAFF ONLY', .26, '#ffffff'], ['関係者以外立入禁止', .14, '#ffffff'], [name, .16, '#1e2a30']], 1.4, .7, { bg: '#e6e9e8', band: '#9c3b33', top: .05 * 256 })
  const at = (f.at ?? 0) + 2
  if (f.door === 's') plate(grp, mat, 1.4, .7, at, 3.05, f.z + f.d + .3, 0)
  if (f.door === 'n') plate(grp, mat, 1.4, .7, at, 3.05, f.z - .3, Math.PI)
  if (f.door === 'e') plate(grp, mat, 1.4, .7, f.x + f.w + .3, 3.05, at, Math.PI / 2)
  if (f.door === 'w') plate(grp, mat, 1.4, .7, f.x - .3, 3.05, at, -Math.PI / 2)
}
// 床：塗り床と、設備のまわりの黄色い線
function floorAndLines(f, grp, kit, M, color) {
  const fl = new T.Mesh(new T.PlaneGeometry(f.w - .1, f.d - .1), new T.MeshStandardMaterial({ color, roughness: .38, metalness: .08 }))
  fl.rotation.x = -Math.PI / 2; fl.position.set(f.x + f.w / 2, .011, f.z + f.d / 2); fl.receiveShadow = true; grp.add(fl)
  for (const s of L.featureSolids(f)) {
    if (s.c) { const g = new T.RingGeometry(s.r + .25, s.r + .33, 40); g.rotateX(-Math.PI / 2); g.translate(s.x, .016, s.z); kit.add(M.yellow, g); continue }
    const a = s.x0 - .3, b = s.z0 - .3, c = s.x1 + .3, d = s.z1 + .3
    for (const [w, dd, x, z] of [[c - a, .08, (a + c) / 2, b], [c - a, .08, (a + c) / 2, d], [.08, d - b, a, (b + d) / 2], [.08, d - b, c, (b + d) / 2]]) kit.box(M.yellow, w, .006, dd, x, .016, z)
  }
}

/* ---- 水面（受水槽）：泡立った海水 ---- */
const SUMP_V = `varying vec2 vP; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }`
const NOISE = `float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p){ float s = 0.0, a = .5; for (int i = 0; i < 4; i++) { s += a * n2(p); p = p * 2.03 + 1.7; a *= .5; } return s; }`
const SUMP_F = `uniform float uTime; varying vec2 vP; ${NOISE}
  void main(){
    vec2 p = vP * 1.6;
    float f = fbm(p + vec2(uTime * .25, -uTime * .18)) + .5 * fbm(p * 2.3 - vec2(uTime * .4, uTime * .1));
    float foam = smoothstep(.72, 1.05, f);
    float bub = smoothstep(.86, .98, n2(p * 7.0 + uTime * 1.5));
    vec3 water = vec3(.05, .16, .17) + vec3(.03, .07, .06) * f;
    gl_FragColor = vec4(mix(water, vec3(.86, .9, .88), clamp(foam + bub * .5, 0.0, 1.0)), 1.0);
  }`
/* ---- 泡で汚れを取る塔：下は水、上は泡。泡は上へ流れる ---- */
const SKIM_V = `varying vec3 vN, vV; varying vec2 vUv; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`
const SKIM_F = `uniform float uTime; varying vec3 vN, vV; varying vec2 vUv; ${NOISE}
  void main(){
    vec2 p = vec2(vUv.x * 9.0, vUv.y * 6.0 - uTime * .35);
    float b = smoothstep(.8, .97, n2(p * 3.0)) * smoothstep(.7, .2, vUv.y);
    float top = smoothstep(.58, .74, vUv.y + (fbm(vec2(vUv.x * 6.0, uTime * .2)) - .5) * .08);
    float foam = .78 + .22 * fbm(vec2(vUv.x * 14.0, vUv.y * 18.0 - uTime * .6));
    float fr = pow(1.0 - abs(dot(vN, vV)), 2.0);
    vec3 water = vec3(.18, .32, .33) + vec3(.6) * b;
    vec3 col = mix(water, vec3(.9, .9, .84) * foam, top) + fr * .12;
    gl_FragColor = vec4(col, mix(.55, .95, top));
  }`

/* ================= 機械室 ================= */
export function plantRoom(f, grp) {
  const M = materials(), k = new Kit(), H = f.h, x0 = f.x, z0 = f.z, x1 = f.x + f.w, z1 = f.z + f.d
  floorAndLines(f, grp, k, M, 0x4c565b)
  const uTime = TIME
  for (const s of L.featureSolids(f)) {
    if (s.k === 'filters') {
      // 砂ろ過槽：灰色の縦長の槽が並ぶ。前に上下2本の集合管、槽ごとに弁と圧力計
      const n = Math.floor((s.x1 - s.x0) / 2.8), zc = (s.z0 + s.z1) / 2 - .25, zf = s.z1 - .18
      for (let i = 0; i < n; i++) {
        const x = s.x0 + 1.4 + i * 2.8
        k.cyl(M.concrete, 1.1, .2, x, .1, zc, 'y', 20)
        for (const a of [0, 1, 2, 3]) k.box(M.steelDark, .1, .35, .1, x + Math.cos(a * TAU / 4 + .78) * .75, .37, zc + Math.sin(a * TAU / 4 + .78) * .75)
        k.cyl(M.fiber, .95, 2.5, x, 1.8, zc, 'y', 24)
        k.dome(M.fiber, .95, x, 3.05, zc); k.dome(M.fiber, .95, x, .55, zc, true)
        k.cyl(M.steelDark, .22, .14, x, 3.58, zc, 'y', 14)                     // 点検口
        for (const y of [.75, 2.9]) { k.pipe(M.steel, .09, [[x, y, zc + .9], [x, y, zf]]); k.wheel(M.red, .16, x + .28, y, zc + 1.25, 'x') }
        k.cyl(M.gauge, .1, .03, x - .3, 1.7, zc + .96, 'z', 16); k.cyl(M.dark, .115, .02, x - .3, 1.7, zc + .95, 'z', 16)
      }
      for (const y of [.75, 2.9]) k.pipe(M.steel, .13, [[s.x0 + .3, y, zf], [s.x1 - .3, y, zf]], M.steelDark)
      // 集合管から天井の配管へ
      k.pipe(M.steel, .13, [[s.x1 - .3, 2.9, zf], [s.x1 + .4, 2.9, zf], [s.x1 + .4, H - .7, zf], [s.x1 + .4, H - .7, z0 + 4.5]])
    }
    if (s.k === 'pump') {
      // ポンプ：コンクリートの台に、緑のモーターと渦巻きの胴。出口から天井へ立ち上がる管
      const zc = (s.z0 + s.z1) / 2
      k.box(M.concrete, s.x1 - s.x0, .22, s.z1 - s.z0, (s.x0 + s.x1) / 2, .11, zc)
      k.cyl(M.pump, .3, 1.05, s.x0 + .9, .62, zc, 'x', 18)
      k.cyl(M.steelDark, .31, .12, s.x0 + .34, .62, zc, 'x', 18)            // 冷却ファンのふた
      k.box(M.pump, .5, .18, .5, s.x0 + .9, .3, zc)
      k.cyl(M.grey, .14, .3, s.x0 + 1.57, .62, zc, 'x', 12)                   // 軸継手
      k.cyl(M.pump, .4, .32, s.x0 + 1.95, .66, zc, 'x', 22)                   // 渦巻きの胴
      k.pipe(M.steel, .11, [[s.x0 + 2.2, .66, zc], [s.x1 + .5, .66, zc], [s.x1 + .5, .02, zc]])  // 吸い込み（床下の槽から）
      k.wheel(M.red, .17, s.x1 + .2, .66, zc + .2, 'z')
      k.pipe(M.steel, .1, [[s.x0 + 1.95, 1.06, zc], [s.x0 + 1.95, H - 1.05, zc], [x0 + .35, H - 1.05, zc]])
      k.box(M.dark, .3, .4, .14, s.x0 + .9, 1.15, zc + .6)                    // 制御箱
      k.box(M.lamp, .04, .04, .01, s.x0 + .82, 1.22, zc + .675); k.box(M.amber, .04, .04, .01, s.x0 + .98, 1.22, zc + .675)
    }
    if (s.k === 'pit') {
      // 受水槽：水槽から戻る水が集まる。泡立った水面と、まわりの手すり
      const w = s.x1 - s.x0, d = s.z1 - s.z0, cx = (s.x0 + s.x1) / 2, cz = (s.z0 + s.z1) / 2, hh = 1.0
      for (const [ww, dd, x, z] of [[w, .25, cx, s.z0 + .125], [w, .25, cx, s.z1 - .125], [.25, d, s.x0 + .125, cz], [.25, d, s.x1 - .125, cz]]) k.box(M.concrete, ww, hh, dd, x, hh / 2, z)
      const water = new T.Mesh(new T.PlaneGeometry(w - .5, d - .5), new T.ShaderMaterial({ uniforms: { uTime }, vertexShader: SUMP_V, fragmentShader: SUMP_F }))
      water.rotation.x = -Math.PI / 2; water.position.set(cx, hh - .18, cz); grp.add(water)
      for (let x = s.x0 + .1; x <= s.x1; x += w / 4) for (const z of [s.z0 + .1, s.z1 - .1]) k.box(M.yellow, .05, .95, .05, x, hh + .47, z)
      for (const z of [s.z0 + .1, s.z1 - .1]) k.box(M.yellow, w, .05, .05, cx, hh + .95, z)
      for (const x of [s.x0 + .1, s.x1 - .1]) { k.box(M.yellow, .05, .95, .05, x, hh + .47, cz); k.box(M.yellow, .05, .05, d, x, hh + .95, cz) }
      // 水槽からの戻りの管（天井から落ちてくる）
      for (const t of [.25, .5, .75]) k.pipe(M.steel, .12, [[s.x0 + w * t, H - .5, s.z0 - .6], [s.x0 + w * t, H - .5, s.z0 + .5], [s.x0 + w * t, hh + .2, s.z0 + .5]], M.steelDark)
      // 受水槽から塔へ
      k.pipe(M.steel, .1, [[s.x1, .45, cz - 1.5], [s.x1 + 2.2, .45, cz - 1.5], [s.x1 + 2.2, .45, cz - 1.0]])
      k.pipe(M.steel, .1, [[s.x1, .45, cz + 1.5], [s.x1 + 2.2, .45, cz + 1.5], [s.x1 + 2.2, .45, cz + 2.4]])
    }
    if (s.k === 'skim') {
      k.cyl(M.concrete, s.r + .15, .3, s.x, .15, s.z, 'y', 20)
      const body = new T.Mesh(new T.CylinderGeometry(s.r, s.r, s.h - .9, 28, 1, true), new T.ShaderMaterial({ uniforms: { uTime }, vertexShader: SKIM_V, fragmentShader: SKIM_F, transparent: true, side: T.DoubleSide, depthWrite: false }))
      body.position.set(s.x, .3 + (s.h - .9) / 2, s.z); body.renderOrder = 2; grp.add(body)
      k.cyl(M.steelDark, s.r + .05, .1, s.x, .32, s.z, 'y', 24); k.cyl(M.steelDark, s.r + .05, .1, s.x, s.h - .6, s.z, 'y', 24)
      k.cyl(M.steel, s.r * .5, .45, s.x, s.h - .33, s.z, 'y', 18, s.r + .05)            // 泡を集めるかさ
      k.pipe(M.steel, .09, [[s.x, s.h - .1, s.z], [s.x, H - .7, s.z], [s.x + 2.5, H - .7, s.z]])
    }
    if (s.k === 'panel') {
      // 制御盤：灰色の盤が並び、ランプと流量の画面
      const n = 3, w = (s.x1 - s.x0) / n
      for (let i = 0; i < n; i++) {
        const x = s.x0 + w * (i + .5)
        k.box(M.grey, w - .05, s.h, s.z1 - s.z0, x, s.h / 2, (s.z0 + s.z1) / 2)
        for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) k.box([M.lamp, M.lamp, M.amber, M.redLamp][(r * 4 + c + i) % 4 === 3 && r === 2 ? 3 : (r + c) % 3 === 0 ? 2 : 0], .05, .05, .01, x - .45 + c * .3, 1.75 - r * .18, s.z1 + .005)
        k.box(M.dark, .02, s.h - .2, .01, x, s.h / 2, s.z1 + .004)
      }
      const scr = label([['水処理　運転状況', .12, '#bff5d6', 'left'], ['ろ過 流量   1,240 m³/h', .1, '#e7fff1', 'left'], ['水温 22.4℃   pH 8.1', .1, '#e7fff1', 'left'], ['塩分 3.4%   ORP 312 mV', .1, '#e7fff1', 'left'], ['ポンプ  ●●●○', .1, '#9df7b8', 'left']], 1.2, .62, { bg: '#0d1f1a', top: 18 })
      plate(grp, scr, 1.2, .62, s.x0 + w * 1.5, 1.25, s.z1 + .012, 0)
      k.box(M.dark, s.x1 - s.x0, .12, .4, (s.x0 + s.x1) / 2, H - .4, s.z0 + .3)        // 電線の通り道
      k.box(M.dark, .4, H - s.h - .4, .12, s.x0 + .4, s.h + (H - s.h - .4) / 2, s.z0 + .3)
    }
  }
  // 天井の配管棚：太さの違う管が部屋を横切る。吊り金具とケーブルの通り道
  const zr = z0 + 4.5
  const runs = [[.16, H - .7, zr], [.12, H - 1.05, zr + .45], [.09, H - .7, zr + .9], [.2, H - 1.1, zr + 1.5]]
  for (const [r, y, z] of runs) k.pipe(M.steel, r, [[x0 + .5, y, z], [x1 - .5, y, z]], M.steelDark)
  for (let x = x0 + 2; x < x1 - 1; x += 3) { k.box(M.steelDark, .05, .65, .05, x, H - .33, zr + .45); k.box(M.steelDark, .05, 1.1, .05, x, H - .55, zr + 1.5); k.box(M.steelDark, .06, .05, 2, x, H - 1.32, zr + .75) }
  // 西の壁ぞいの管（ポンプから）
  for (const [r, y] of [[.12, H - 1.05], [.1, H - .7]]) k.pipe(M.steel, r, [[x0 + .35, y, z0 + 4], [x0 + .35, y, z1 - 1]], M.steelDark)
  k.box(M.dark, f.w - 1, .1, .35, (x0 + x1) / 2, H - .25, z1 - 1.2)
  // 壁の消火器と、床の排水溝
  for (const [x, z] of [[x1 - .35, z1 - 5], [x0 + 6, z1 - .35]]) { k.cyl(M.red, .09, .5, x, .45, z, 'y', 12); k.box(M.red, .22, .3, .02, x, 1.2, z) }
  for (let x = x0 + 5; x < x1 - 2; x += 8) k.box(M.dark, 1.2, .006, .2, x, .02, z0 + 6.5)
  k.build(grp)
  staffSign(f, grp, '機械室（水処理）')
}

/* ================= 飼育員のバックヤード ================= */
export function yardRoom(f, grp) {
  const M = materials(), k = new Kit(), H = f.h, x0 = f.x, z0 = f.z, x1 = f.x + f.w, z1 = f.z + f.d
  floorAndLines(f, grp, k, M, 0x55636b)
  for (const s of L.featureSolids(f)) {
    const cx = (s.x0 + s.x1) / 2, cz = (s.z0 + s.z1) / 2, w = s.x1 - s.x0, d = s.z1 - s.z0
    if (s.k === 'counter') {
      // ステンレスの調理台：魚を下ごしらえする流しが2つ。蛇口と、まな板
      k.box(M.steelDark, w, s.h - .05, d, cx, (s.h - .05) / 2, cz)
      k.box(M.steel, w + .04, .04, d + .04, cx, s.h - .02, cz)
      for (const z of [s.z0 + 2, s.z0 + 5.2]) {
        k.box(M.dark, w - .25, .02, 1.3, cx, s.h + .002, z)
        k.pipe(M.steel, .025, [[s.x0 + .12, s.h, z], [s.x0 + .12, s.h + .35, z], [s.x0 + .42, s.h + .35, z]])
      }
      k.box(M.white, w - .3, .03, 1.1, cx, s.h + .015, s.z0 + 7.6)
      for (let i = 0; i < 4; i++) k.ball(M.fish, .06, cx + (i % 2 - .5) * .2, s.h + .06, s.z0 + 7.3 + i * .18, 1, .45, 2.8)
      k.box(M.white, .5, .2, .4, cx, s.h + .1, s.z1 - .5)                     // はかり
    }
    if (s.k === 'table') {
      k.box(M.steel, w, .04, d, cx, s.h, cz)
      for (const [a, b] of [[s.x0 + .1, s.z0 + .1], [s.x1 - .1, s.z0 + .1], [s.x0 + .1, s.z1 - .1], [s.x1 - .1, s.z1 - .1]]) k.box(M.steelDark, .05, s.h, .05, a, s.h / 2, b)
      k.box(M.steelDark, w - .2, .03, d - .2, cx, .25, cz)
      // 青いトレーに、動物ごとに分けた魚
      for (let i = 0; i < 4; i++) {
        const x = s.x0 + .55 + i * .95
        k.box(M.blue, .75, .08, .55, x, s.h + .06, cz)
        for (let j = 0; j < 5; j++) k.ball(M.fish, .055, x - .25 + j * .12, s.h + .11, cz + ((j % 2) - .5) * .18, 1, .45, 2.6)
      }
      // 台の下のバケツ
      for (let i = 0; i < 3; i++) { k.cyl(M.blue, .17, .32, s.x0 + .6 + i * 1.3, .16, cz, 'y', 16, .2); k.cyl(M.dark, .16, .02, s.x0 + .6 + i * 1.3, .33, cz, 'y', 16) }
    }
    if (s.k === 'freezer') {
      // 魚を保管する冷凍庫（中に入れる大きさ）
      k.box(M.white, w, s.h, d, cx, s.h / 2, cz)
      k.box(M.grey, .05, 2.05, 1.05, s.x1 + .02, 1.05, cz)
      k.box(M.steel, .07, .5, .07, s.x1 + .07, 1.1, cz + .38)
      const t = label([['−22℃', .5, '#7dffa8']], .36, .18, { bg: '#0b1410', top: 6 })
      plate(grp, t, .36, .18, s.x1 + .03, 1.85, cz - .45, Math.PI / 2)
      k.box(M.dark, w, .3, d + .02, cx, s.h + .15, cz)
    }
    if (s.k === 'shelf') {
      for (const x of [s.x0 + .05, s.x1 - .05]) for (const z of [s.z0 + .05, s.z1 - .05]) k.box(M.steelDark, .04, s.h, .04, x, s.h / 2, z)
      for (const y of [.15, .7, 1.25, 1.8]) k.box(M.steel, w, .03, d, cx, y, cz)
      for (let i = 0; i < 7; i++) { const y = [.15, .7, 1.25][i % 3] + .17; k.box([M.blue, M.white, M.yellow][i % 3], .5, .3, .38, s.x0 + .5 + i * .78, y, cz) }
    }
    if (s.k === 'lockers') {
      const n = Math.floor(d / .5)
      for (let i = 0; i < n; i++) { const z = s.z0 + .25 + i * .5; k.box(M.grey, w, s.h, .48, cx, s.h / 2, z); for (let v = 0; v < 3; v++) k.box(M.dark, .01, .02, .26, s.x0 - .002, 1.65 + v * .06, z) }
      for (let i = 0; i < 3; i++) k.box(M.rubber, .3, .35, .14, s.x0 - .35, .175, s.z0 + .5 + i * .3)   // 長靴
    }
  }
  // 給餌の予定表（流しの上の壁）
  const board = label([['本日の給餌', .1, '#20303a'], ['9:00   ゴマフアザラシ　アジ 3.2kg', .07, '#2b4f8a', 'left'], ['10:30  セイウチ　ホッケ・イカ 18kg', .07, '#2b4f8a', 'left'], ['11:00  ラッコ　ホタテ・エビ 4.5kg', .07, '#2b4f8a', 'left'], ['13:30  シロイルカ　ニシン 9kg', .07, '#2b4f8a', 'left'], ['15:00  体重測定・健康チェック', .07, '#a33a33', 'left']], 3, 1.3, { bg: '#f4f6f4', top: 14 })
  plate(grp, board, 3, 1.3, x0 + .06, 1.85, z0 + 5.5, Math.PI / 2)
  k.box(M.steel, .05, 1.36, 3.06, x0 + .035, 1.85, z0 + 5.5)
  // ホースの巻き取り（壁）と、床の排水溝
  k.wheel(M.yellow, .3, x0 + .2, 1.2, z0 + 17, 'x'); k.cyl(M.steelDark, .08, .2, x0 + .1, 1.2, z0 + 17, 'x', 12)
  for (let z = z0 + 3; z < z1 - 2; z += 7) k.box(M.dark, .2, .006, 1.4, x0 + 9, .02, z)
  // 天井の配管：ろ過装置から予備プールと、ケア館のプールへ
  for (const [r, z] of [[.12, z0 + .5], [.09, z0 + .85]]) k.pipe(M.steel, r, [[x0 + 12, H - .5, z], [x1 - .4, H - .5, z]], M.steelDark)
  k.pipe(M.steel, .1, [[x0 + 13, H - .5, z0 + .5], [x0 + 13, H - .5, z0 + 19], [x0 + 6, H - .5, z0 + 19], [x0 + 6, 1.2, z0 + 19]], M.steelDark)
  k.pipe(M.steel, .08, [[x0 + 14, H - .75, z0 + .85], [x0 + 14, H - .75, z0 + 22], [x0 + 3, H - .75, z0 + 22], [x0 + 3, 1.0, z0 + 22]])
  k.build(grp)
  staffSign(f, grp, '海獣バックヤード')
}
