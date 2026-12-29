// 奥が陸の水槽（パルダリウム）：手前は水、奥は岸から岩の壁までの陸。岩の壁を水が流れ落ち、陸を小川が流れて水へ注ぐ
//  keiryu：日本の山あいの渓流（シダ・ヨシ・苔むした岩、サワガニとカジカガエル）
//  jungle：熱帯雨林の川（カラテア・アンスリウム・シンゴニウム・パキラ、垂れ下がるつる、ヤドクガエル）
// 植物・岩・質感は Poly Haven の CC0 スキャン。地形・水・生き物の形はコードで作る
import * as T from '../three.js'
import { TIME, waterPatch, coarse } from './water.js'
import { waterMat, reeds, pieces, fallAt, NOISE } from './creek.js'
import { loadProp, tex } from './garden.js'
import { mergeGeometries } from './lib/BufferGeometryUtils.js'
import { canal } from './canal.js'

const lite = () => !!globalThis.shiosaiLite
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const mix = (a, b, t) => a + (b - a) * t
// なめらかな値のゆらぎ（-1..1）
const wob = (x, z, s = 0) => Math.sin(x * 1.3 + s) * .5 + Math.sin(z * 1.7 - x * .6 + s * 2.1) * .3 + Math.sin(x * 3.1 + z * 2.3 + s * 3.7) * .2

const KINDS = {
  keiryu: { ground: 'forest_ground_04', rockTint: [1, 1, 1], plants: [['fern_02', .55, 1.1, 1]], rocks: 'rock_moss_set_01', crabs: 9, frogs: [[.36, .33, .26], [.26, .24, .19]], reeds: true },
  // ソチミルコ（メキシコ市の水路）：ウーパールーパーのふるさと。岩の壁も滝もなく、低い畑の島（チナンパ）の岸と、泥の底の静かな水
  xochimilco: { ground: 'brown_mud_leaves_01', bed: 'brown_mud_leaves_01_col', rockTint: [.9, .95, .85], plants: [['fern_02', .28, .5, 1]], rocks: 'rock_moss_set_01', crabs: 0, frogs: null, reeds: true, calm: true },
  jungle: { ground: 'brown_mud_leaves_01', rockTint: [.92, 1, .9], plants: [['calathea_orbifolia_01', .5, .85, .9], ['anthurium_botany_01', .55, 1.05, .9], ['potted_plant_02', .6, .95, .7, [0]], ['fern_02', .45, .8, .6], ['pachira_aquatica_01', 1.5, 2.6, .22]], rocks: 'rock_moss_set_02', crabs: 0, frogs: [[.05, .32, .95], [.95, .78, .06], [.12, .75, .35]], vines: true }
}

export function paludarium(o, kind, wbox, U) {
  const K = KINDS[kind] || KINDS.keiryu, low = lite()
  const grp = new T.Group(); grp.name = 'paludarium'
  const own = []   // この水槽だけの形（捨てるもの）
  let alive = true
  // 水槽の向き：手前のガラスを z=0、奥を z=-D、横を x=0..W にとる
  const s = o.landSide, ns = s === 'n' || s === 's', W = ns ? o.w : o.d, D = ns ? o.d : o.w
  if (s === 'n') { grp.position.set(o.x, 0, o.z + o.d) }
  if (s === 's') { grp.position.set(o.x + o.w, 0, o.z); grp.rotation.y = Math.PI }
  if (s === 'w') { grp.position.set(o.x + o.w, 0, o.z + o.d); grp.rotation.y = Math.PI / 2 }
  if (s === 'e') { grp.position.set(o.x, 0, o.z); grp.rotation.y = -Math.PI / 2 }
  const Ld = o.land, Wz = D - Ld, f = Math.min(.49, o.h * .28), floor = f + .02
  const surf = wbox.max.y, cliffTop = o.h - .2
  const seed = Math.abs(o.x * 13.1 + o.z * 7.3) % 10

  /* ---------- 地形：岸の線（ゆらぐ）から奥へ、ゆるい陸、そして岩の壁 ---------- */
  // 岸の線は、水の範囲の奥の端より必ず手前（すき間から水の箱の端が見えないように）
  const shore = x => .5 + .22 * Math.sin(x * .73 + seed) + .14 * Math.sin(x * 1.91 + seed * 1.7) + .09 * Math.sin(x * 3.37 + seed * .6)
  const landTop = K.calm ? x => surf + .26 + .08 * Math.sin(x * .45 + seed) + .04 * Math.sin(x * 1.3) : x => surf + .9 + .3 * Math.sin(x * .45 + seed) + .15 * Math.sin(x * 1.3)
  // 岩の壁のてっぺんの、ごつごつした線
  const rug = x => .22 * Math.abs(Math.sin(x * 2.3 + seed)) + .18 * Math.abs(Math.sin(x * 5.1 + seed * 2)) + .12 * Math.sin(x * .7)
  function base(x, z) {
    const t = -z - Wz + shore(x)                      // 岸からの奥行き（水の中は負）
    // 静かな水路：水の中はゆるい泥の底
    if (t < 0 && K.calm) return Math.max(floor + .1 + .035 * wob(x * 1.7, z * 1.7, seed + 4), surf + .08 + t * 2.6)
    if (t < 0) return surf + .1 + t * 4.5 + Math.max(0, wob(x * 2.6, z * 2, seed + 2)) * .3 * Math.min(1, -t * 2)
    let y = mix(surf + .12, landTop(x), smooth(0, Ld - 1.6, t)) + wob(x, z, seed) * .12 * smooth(0, 1.2, t)
    // 岩の壁：奥の 1.6 m ほどで、ほぼまっすぐ立ち上がる（岸のゆらぎに関係なく、奥の壁ぞい）
    const tb = -z - Wz, c = K.calm ? 0 : smooth(Ld - 1.75, Ld - .45, tb)
    y = mix(y, cliffTop - rug(x), c) + c * (1 - c) * 4 * wob(x * 2.2, z * 3, seed + 6) * .35
    return y
  }
  // 小川の道すじ：岩の壁の足もとの淵から、曲がりながら岸へ
  const xs = W * (kind === 'jungle' ? .34 : .66), xm = W * (kind === 'jungle' ? .62 : .4), ts = Ld - 2.3
  const path = []
  if (!K.calm) for (let k = 0, n = Math.max(12, Math.round((ts + Math.abs(xs - xm)) / .3)); k <= n; k++) {
    const u = k / n, x = mix(xs, xm, u) + .9 * Math.sin(u * Math.PI * 1.6) * (1 - u * .4), t = mix(ts, -.1, u)
    path.push({ x, z: -(t + Wz - shore(x)), hw: .32 + .22 * u })
  }
  // 水面の高さ：上流から下流へ、地形より少し低く、決して上がらない
  let lo = Infinity
  for (const p of path) { lo = Math.min(lo, base(p.x, p.z) - .1); p.y = Math.max(surf + .32, lo) }
  path.forEach((p, i) => { const q = path[Math.min(path.length - 1, i + 1)], r = path[Math.max(0, i - 1)], tx = q.x - r.x, tz = q.z - r.z, l = Math.hypot(tx, tz) || 1; p.tx = tx / l; p.tz = tz / l; p.nx = -p.tz; p.nz = p.tx })
  const src = path[0] || { x: -1e3, z: -1e3, y: surf, tx: 0, tz: 1, hw: 0 }, mouth = path[path.length - 1] || src
  function nearPath(x, z) {
    let best = src, bd = 1e9
    for (const p of path) { const d = Math.hypot(x - p.x, z - p.z); if (d < bd) { bd = d; best = p } }
    return [bd, best]
  }
  function height(x, z) {
    let y = base(x, z)
    if (K.calm) return Math.max(y, floor - .3)
    const [d, p] = nearPath(x, z)
    if (d < p.hw + .55) { const bank = mix(p.y + .06, y, smooth(p.hw, p.hw + .55, d)); y = Math.min(y, bank) }
    if (d < p.hw) y = Math.min(y, p.y - .26 * (1 - (d / p.hw) ** 2))
    // 岩の壁の足もとの淵
    const ds = Math.hypot(x - src.x, z - src.z)
    if (ds < 1.1) y = Math.min(y, mix(src.y - .38, y, smooth(.6, 1.1, ds)))
    return Math.max(y, floor - .3)
  }
  // 格子にして、まわりの縁はガラスの横で土の断面になるよう床まで下げる
  const step = low ? .32 : .2, z0 = -D + .08, z1 = K.calm ? -.1 : Math.min(-.1, -(Wz - 3.4)), x0 = .08, x1 = W - .08
  const nx = Math.ceil((x1 - x0) / step) + 1, nz = Math.ceil((z1 - z0) / step) + 1
  const P = new Float32Array(nx * nz * 3), RK = new Float32Array(nx * nz), I = []
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = Math.min(x1, x0 + i * step), z = Math.min(z1, z0 + j * step), k = j * nx + i
    let y = height(x, z)
    if (i === 0 || i === nx - 1 || (j === 0 && !K.calm) || (j === nz - 1 && K.calm)) y = floor
    P[k * 3] = x; P[k * 3 + 1] = y; P[k * 3 + 2] = z
    RK[k] = Math.max(0, wob(x * 1.9, z * 1.9, seed + 9)) * .8           // 平らな所にも、ところどころ岩肌
  }
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + nx; I.push(a, b, a + 1, b, b + 1, a + 1) }
  const tg = new T.BufferGeometry(); tg.setAttribute('position', new T.BufferAttribute(P, 3)); tg.setAttribute('aR', new T.BufferAttribute(RK, 1)); tg.setIndex(I); tg.computeVertexNormals(); own.push(tg)
  const terrain = new T.Mesh(tg, K.calm && U ? waterPatch(terrainMat(K, surf), U) : terrainMat(K, surf)); terrain.receiveShadow = true; terrain.castShadow = !low; grp.add(terrain)
  const H = (x, z) => height(x, z)

  /* ---------- 水：小川、淵、岩の壁を流れ落ちる水、岸からの落ち込み ---------- */
  if (!K.calm) {
    const Pw = [], A = [], Tn = [], Iw = [], cols = 7
    let sl = 0
    path.forEach((p, i) => {
      if (i) sl += Math.hypot(p.x - path[i - 1].x, p.z - path[i - 1].z)
      const w = p.hw + .1
      for (let c = 0; c < cols; c++) { const t = c / (cols - 1) * 2 - 1; Pw.push(p.x + p.nx * t * w, p.y, p.z + p.nz * t * w); A.push(sl, t * w, Math.abs(t), 0); Tn.push(p.tx, p.tz) }
    })
    for (let i = 0; i < path.length - 1; i++) for (let c = 0; c < cols - 1; c++) { const a = i * cols + c, b = a + cols; Iw.push(a, b, a + 1, b, b + 1, a + 1) }
    // 淵：円い水面
    const bse = Pw.length / 3, R = 1.0, N = 20
    Pw.push(src.x, src.y, src.z); A.push(0, 0, 0, 1); Tn.push(src.tx, src.tz)
    for (let k = 0; k <= N; k++) { const a = k / N * Math.PI * 2; Pw.push(src.x + Math.cos(a) * R, src.y, src.z + Math.sin(a) * R); A.push(Math.sin(a) * R, Math.cos(a) * R, 1, 1); Tn.push(src.tx, src.tz) }
    for (let k = 0; k < N; k++) Iw.push(bse, bse + 1 + k, bse + 2 + k)
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(Pw, 3)); g.setAttribute('aF', new T.Float32BufferAttribute(A, 4)); g.setAttribute('aT', new T.Float32BufferAttribute(Tn, 2)); g.setIndex(Iw)
    // 面を上向きに
    const pa = g.attributes.position; let up = 0
    for (let t = 0; t < Iw.length; t += 3) { const a = Iw[t], b = Iw[t + 1], c = Iw[t + 2]; up += (pa.getZ(b) - pa.getZ(a)) * (pa.getX(c) - pa.getX(a)) - (pa.getX(b) - pa.getX(a)) * (pa.getZ(c) - pa.getZ(a)) }
    if (up < 0) { for (let t = 0; t < Iw.length; t += 3) { const k = Iw[t + 1]; Iw[t + 1] = Iw[t + 2]; Iw[t + 2] = k } g.setIndex(Iw) }
    own.push(g)
    const wm = new T.Mesh(g, waterMat()); wm.renderOrder = 3; grp.add(wm)
  }
  // 岩の壁を流れ落ちる水：壁の面に沿った白い筋の幕
  if (!K.calm) {
    const rows = 22, cols = 8, top = cliffTop - .15, wz0 = -D + .35, ww = .42
    const Pc = [], Uc = [], Ic = []
    for (let r = 0; r <= rows; r++) {
      const t = r / rows, z = mix(wz0, src.z - .55, t)
      for (let c = 0; c <= cols; c++) {
        const u = c / cols * 2 - 1, x = src.x + u * ww * (1 + t * .5)
        const y = r === 0 ? top : Math.min(top, H(x, z) + .07)
        Pc.push(x, Math.max(y, src.y), z); Uc.push(u, t)
      }
    }
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const a = r * (cols + 1) + c, b = a + cols + 1; Ic.push(a, b, a + 1, b, b + 1, a + 1) }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(Pc, 3)); g.setAttribute('aU', new T.Float32BufferAttribute(Uc, 2)); g.setIndex(Ic); own.push(g)
    const sheet = new T.Mesh(g, new T.ShaderMaterial({
      uniforms: { uTime: TIME }, transparent: true, depthWrite: false, side: T.DoubleSide,
      vertexShader: 'attribute vec2 aU; varying vec2 vU; void main(){ vU = aU; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uTime; varying vec2 vU; ${NOISE}
        void main(){ float s = vn(vec2(vU.x * 9.0, vU.y * 5.0 - uTime * 2.6)) * .6 + vn(vec2(vU.x * 21.0 + 5.0, vU.y * 11.0 - uTime * 3.4)) * .4;
          float edge = smoothstep(1.0, .55, abs(vU.x));
          vec3 c = mix(vec3(.62, .74, .76), vec3(.97, .99, 1.0), smoothstep(.35, .75, s));
          gl_FragColor = vec4(c, (.35 + s * .55) * edge); }`
    }))
    sheet.renderOrder = 3.2; grp.add(sheet)
    fallAt(grp, { lip: [src.x, src.z - .55], top: src.y + .5, bottom: src.y, tx: 0, tz: 1, ww: .4, lite: low, reach: .2 })
  }
  // 小川の出口：岸の岩の縁から、手前の水面へ落ちる
  if (!K.calm && mouth.y > surf + .12) fallAt(grp, { lip: [mouth.x, mouth.z], top: mouth.y, bottom: surf + .01, tx: mouth.tx, tz: mouth.tz, ww: mouth.hw * .9, lite: low, reach: .3, mist: .35 })

  /* ---------- 置く場所 ---------- */
  let rs = (Math.floor(seed * 1000) % 2147483646) + 17
  const rnd = () => (rs = (rs * 16807) % 2147483647) / 2147483647
  const plants = [], rocks = [], stones = [], reedSpots = [], frogSpots = [], crabSpots = []
  const gap = low ? .58 : .42
  for (let z = -D + .5; z < -Wz + 1.6; z += gap) for (let x = .4; x < W - .4; x += gap) {
    const px = x + (rnd() - .5) * gap * .8, pz = z + (rnd() - .5) * gap * .8, t = -pz - Wz + shore(px)
    const [d] = nearPath(px, pz), y = H(px, pz)
    if (Math.hypot(px - src.x, pz - src.z) < 1.3) continue
    if (t < -.05) continue
    if (d < .35) { if (rnd() < .3) stones.push({ x: px, z: pz, y: y, h: .14 + rnd() * .14, rot: rnd() * 6 }); continue }
    if (t < .35 && d > .9) { if (K.reeds && rnd() < .55) reedSpots.push({ x: px, z: pz, h: .8 + rnd() * .7, n: 7 + Math.floor(rnd() * 6) }); else if (rnd() < .35) rocks.push({ x: px, z: pz, y, h: .35 + rnd() * .35, rot: rnd() * 6, piece: Math.floor(rnd() * 9) }); continue }
    const cliff = !K.calm && -pz - Wz > Ld - 1.8
    if (cliff) { if (rnd() < (kind === 'jungle' ? .4 : .25)) plants.push({ x: px, z: pz, y, k: kind === 'jungle' ? Math.floor(rnd() * 3) : 0, s: .7 }); continue }
    if (d < .85 && rnd() < .35) { rocks.push({ x: px, z: pz, y, h: .3 + rnd() * .4, rot: rnd() * 6, piece: Math.floor(rnd() * 9) }); continue }
    const r = rnd()
    let acc = 0, pick = -1
    for (let i = 0; i < K.plants.length; i++) { acc += K.plants[i][3] / K.plants.reduce((a, p) => a + p[3], 0); if (r < acc) { pick = i; break } }
    if (rnd() < .9 && pick >= 0) plants.push({ x: px, z: pz, y, k: pick, s: 1 })
  }
  // 岩の壁の足もとの大きな岩（淵のまわりと、壁ぞい）
  if (!K.calm) for (let i = 0; i < (low ? 5 : 9); i++) { const x = .6 + rnd() * (W - 1.2); if (Math.abs(x - src.x) < 1.2) continue; const z = -D + Ld * .35 + rnd() * .8 - .4 - Ld * .0; rocks.push({ x, z: -(Ld - 2.2 + Wz - shore(x)) + (rnd() - .5) * .6, h: .7 + rnd() * .6, rot: rnd() * 6, piece: i, big: 1 }) }
  if (!K.calm) for (const sd of [-1, 1]) rocks.push({ x: src.x + sd * 1.25, z: src.z - .2, h: .9, rot: sd, piece: sd > 0 ? 2 : 4, big: 1 })
  // 岩の壁に埋まった大岩（壁の面をごつごつに）
  if (!K.calm) for (let i = 0, n = Math.round(W / (low ? 2.4 : 1.5)); i < n; i++) {
    const x = (i + .2 + rnd() * .6) * W / n; if (Math.abs(x - src.x) < .9) continue
    const tb = Ld - 1.2 + rnd() * .8, z = -(tb + Wz), y0 = H(x, z), hh = 1.0 + rnd() * 1.0
    rocks.push({ x, z, y: y0 - hh * .6, h: hh, rot: rnd() * 6, piece: Math.floor(rnd() * 9), big: 1, set: 1 })
  }
  // 水の中：岸ぎわの石
  for (let i = 0; i < (K.calm ? 0 : low ? 14 : 34); i++) { const x = .4 + rnd() * (W - .8); const z = -(Wz - shore(x)) + .25 + rnd() * .9; stones.push({ x, z, y: Math.max(floor, H(x, z)), h: .14 + rnd() * .3, rot: rnd() * 6 }) }
  // 水の中の岸の足もと：大きめの苔むした岩を並べて、岸の面を隠す
  if (!K.calm) for (let i = 0, n = Math.round(W / (low ? 1.6 : 1.0)); i < n; i++) { const x = (i + rnd()) * W / n, z = -(Wz - shore(x)) + .15 + rnd() * .35; rocks.push({ x, z, y: floor - .05, h: .55 + rnd() * .75, rot: rnd() * 6, piece: Math.floor(rnd() * 9), set: 1 }) }
  for (const g of rocks) g.y = g.y ?? H(g.x, g.z)
  // カエル：水ぎわの岩の上や葉のあいだ。サワガニ：小川の岸
  if (K.frogs) for (let i = 0; i < (kind === 'jungle' ? 10 : 6); i++) { const g = rocks[Math.floor(rnd() * rocks.length)] || { x: W / 2, z: -Wz - .5, h: .3 }; const a = rnd() * 6.28; const x = g.x + Math.cos(a) * .15, z = g.z + Math.sin(a) * .15; frogSpots.push({ x, z, y: Math.max(H(x, z), g.y + g.h * .78), rot: rnd() * 6.28, c: i % K.frogs.length }) }
  for (let i = 0; i < K.crabs; i++) { const p = path[Math.floor(rnd() * path.length)], sd = rnd() < .5 ? -1 : 1, x = p.x + p.nx * sd * (p.hw + .3), z = p.z + p.nz * sd * (p.hw + .3); crabSpots.push({ x, z, y: H(x, z), rot: rnd() * 6.28 }) }
  reeds(grp, reedSpots.slice(0, low ? 18 : 60))

  /* ---------- スキャンを並べる（形ごとに1回で描く） ---------- */
  const place = (name, list, fn, only) => list.length && loadProp(name).then(({ parts }) => {
    if (!alive) return
    let P0 = pieces(parts); if (only) P0 = only.map(i => P0[i]).filter(Boolean)
    const by = new Map()
    for (const g of list) { const k = (g.piece ?? Math.floor(rnd() * 97)) % P0.length; if (!by.has(k)) by.set(k, []); by.get(k).push(g) }
    const m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler()
    for (const [k, gs] of by) {
      const pc = P0[k], im = new T.InstancedMesh(pc.geo, pc.mat, gs.length)
      gs.forEach((g, i) => { const { s, y } = fn(g, pc); e.set(0, g.rot ?? rnd() * 6.28, 0); q.setFromEuler(e); m.compose(new T.Vector3(g.x, y, g.z), q, s); im.setMatrixAt(i, m) })
      im.castShadow = !low; im.receiveShadow = true; im.frustumCulled = false
      // 遠くからは軽い形（植物の数はそのまま）
      if (!pc.geo.userData.lo && !pc.geo.userData.loTried) { pc.geo.userData.loTried = true; pc.geo.computeBoundingBox(); const b = pc.geo.boundingBox.getSize(new T.Vector3()); pc.geo.userData.lo = coarse(pc.geo, Math.max(b.x, b.y, b.z) / 34) }
      im.userData.deco = true; im.userData.keepCount = true; grp.add(im)
    }
  }).catch(e => console.warn('水辺の部品を読めませんでした', name, e))
  place(K.rocks, rocks, (g, pc) => { const k = g.h / pc.ht, kw = g.set ? Math.min(k, 1.6 / Math.max(pc.sz.x, pc.sz.z)) : g.big ? k * 1.3 : k; return { s: new T.Vector3(kw, k, kw), y: g.set ? g.y : g.y - g.h * .3 } })
  place('rock_09', stones, (g, pc) => { const k = (.2 + g.h * 1.5) / Math.max(pc.sz.x, pc.sz.z); return { s: new T.Vector3(k, k * 1.3, k), y: g.y - g.h * .45 } })
  K.plants.forEach(([name, h0, h1, , only], i) => place(name, plants.filter(g => g.k === i).slice(0, low ? 120 : 400), (g, pc) => { const k = mix(h0, h1, rnd()) * g.s * (low ? 1.15 : 1) / pc.ht; return { s: new T.Vector3(k, k, k), y: g.y - .04 } }, only))

  /* ---------- つる（熱帯雨林）：岩の壁の上から垂れ下がる ---------- */
  if (K.vines) grp.add(vines(W, D, Ld, Wz, cliffTop, H, rnd, low, own))
  /* ---------- 生き物 ---------- */
  if (frogSpots.length) grp.add(frogs(frogSpots, K.frogs, own))
  /* ---------- 静かな水路（ソチミルコ）：岸の杭、ヤナギの幹と根、スイレン、水草、沈んだ枝 ---------- */
  if (K.calm) grp.add(canal({ W, D, Wz, Ld, surf, floor, top: o.h - .08, shore, H, rnd, low, own, U }))
  if (crabSpots.length) grp.add(crabs(crabSpots, own))

  return {
    group: grp,
    dispose() { alive = false; own.forEach(g => g.dispose()); grp.traverse(c => { if (c.isPoints || (c.isMesh && !c.geometry.userData.shared && !own.includes(c.geometry))) c.geometry.dispose?.() }); grp.removeFromParent() }
  }
}

/* 地面の質感：平らな所は土や落ち葉、急な所と岩肌は苔むした岩、水ぎわから下は川の小石 */
function terrainMat(K, surf) {
  const m = new T.MeshStandardMaterial({ map: tex(K.ground + '_col', [1, 1]), roughness: .95 })
  // 水路の泥は黒っぽい（ソチミルコの底は火山灰まじりの黒い泥）
  if (K.calm) m.color.setRGB(.42, .38, .31)
  const rock = tex('mossy_rock_col', [1, 1]), bed = tex(K.bed || 'river_small_rocks_col', [1, 1])
  m.onBeforeCompile = sh => {
    sh.uniforms.tRock = { value: rock }; sh.uniforms.tBed = { value: bed }; sh.uniforms.uPt = TIME
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aR; varying float vR; varying vec3 vWp; varying vec3 vNw;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vR = aR; vWp = (modelMatrix * vec4(transformed, 1.0)).xyz; vNw = normalize(mat3(modelMatrix) * objectNormal);')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tRock, tBed; uniform float uPt; varying float vR; varying vec3 vWp; varying vec3 vNw;\n' + NOISE)
      .replace('#include <map_fragment>', `
        vec3 n = normalize(vNw);
        float steep = 1.0 - smoothstep(.55, .82, n.y);
        vec3 g = texture2D(map, vWp.xz * .42).rgb;
        vec2 ru = abs(n.x) > abs(n.z) ? vWp.zy : vWp.xy; if (n.y > .8) ru = vWp.xz;
        vec3 r = texture2D(tRock, ru * .3).rgb * vec3(${K.rockTint.map(v => v.toFixed(2)).join(',')});
        vec3 b = texture2D(tBed, (n.y > .6 ? vWp.xz : ru) * .8).rgb;
        float rk = clamp(max(steep, vR), 0.0, 1.0);
        vec3 c = mix(g, r, rk);
        float wet = smoothstep(${(surf + .3).toFixed(2)}, ${(surf - .02).toFixed(2)}, vWp.y);
        c = mix(c, b * .8, wet);
        // 水の中：ゆらめく光
        float uw = smoothstep(${(surf + .02).toFixed(2)}, ${(surf - .1).toFixed(2)}, vWp.y);
        vec2 q = vWp.xz * 2.0; float c1 = vn(q + vec2(uPt * .5, uPt * .25)), c2 = vn(q * 1.3 - vec2(uPt * .35, -uPt * .45));
        c = mix(c, c * vec3(.6, .78, .7) * (.8 + pow(1.0 - abs(c1 - c2), 8.0) * 1.3), uw);
        diffuseColor.rgb *= c;`)
  }
  return m
}

/* つる：岩の壁の上の縁から垂れる細い茎と、小さな葉 */
function vines(W, D, Ld, Wz, top, H, rnd, low, own) {
  const gs = [], leaf = new T.PlaneGeometry(.11, .07); leaf.translate(.05, 0, 0)
  const n = low ? 8 : 18
  for (let i = 0; i < n; i++) {
    const x = .5 + rnd() * (W - 1), zt = -D + .5 + rnd() * .6, len = 1.4 + rnd() * 2.2
    const pts = []
    for (let k = 0; k <= 8; k++) { const t = k / 8, y = top + .1 - len * t, z = zt + t * (.6 + rnd() * .05) + Math.sin(t * 3 + i) * .08; pts.push(new T.Vector3(x + Math.sin(t * 5 + i) * .12, Math.max(y, H(x, z) + .05), z)) }
    const cv = new T.CatmullRomCurve3(pts)
    gs.push(new T.TubeGeometry(cv, 16, .009, 4, false))
    for (let k = 0; k < 14; k++) {
      const t = (k + rnd() * .5) / 14, p = cv.getPoint(t), l = leaf.clone()
      l.rotateZ(-.6 + rnd() * .4); l.rotateY(rnd() * 6.28); l.translate(p.x, p.y, p.z); gs.push(l)
    }
  }
  const g = mergeGeometries(gs.map(x => { x.deleteAttribute('uv'); return x.index ? x.toNonIndexed() : x })); own.push(g)
  const m = new T.Mesh(g, new T.MeshStandardMaterial({ color: 0x3f6a2a, roughness: .7, side: T.DoubleSide }))
  m.castShadow = !low; return m
}

/* カエル：丸い胴、頭、出た目、折りたたんだ後ろ足。のどがふくらんだりしぼんだりする */
function frogGeometry() {
  const parts = []
  const add = (g, w = 0) => { const n = g.attributes.position.count; g.setAttribute('aW', new T.BufferAttribute(new Float32Array(n).fill(w), 1)); g.deleteAttribute('uv'); parts.push(g.index ? g.toNonIndexed() : g) }
  const body = new T.SphereGeometry(1, 14, 10); body.scale(.022, .016, .03); body.translate(0, .016, -.004); add(body)
  const head = new T.SphereGeometry(1, 12, 9); head.scale(.019, .012, .016); head.translate(0, .02, .024); add(head)
  const throat = new T.SphereGeometry(1, 10, 8); throat.scale(.014, .008, .012); throat.translate(0, .01, .022); add(throat, 1)
  for (const sx of [-1, 1]) {
    const eye = new T.SphereGeometry(.0065, 8, 6); eye.translate(sx * .012, .03, .028); add(eye, 2)
    const thigh = new T.SphereGeometry(1, 8, 6); thigh.scale(.009, .009, .02); thigh.rotateY(sx * .5); thigh.translate(sx * .022, .01, -.02); add(thigh)
    const foot = new T.SphereGeometry(1, 8, 6); foot.scale(.008, .004, .02); foot.translate(sx * .026, .003, -.006); add(foot)
    const arm = new T.CylinderGeometry(.003, .003, .018, 5); arm.rotateX(.4); arm.translate(sx * .014, .008, .03); add(arm)
  }
  const g = mergeGeometries(parts); g.computeVertexNormals(); return g
}
function frogs(spots, colors, own) {
  const g = frogGeometry(); own.push(g)
  const ph = new Float32Array(spots.length), col = new Float32Array(spots.length * 3)
  spots.forEach((s, i) => { ph[i] = Math.random(); col.set(colors[s.c], i * 3) })
  g.setAttribute('aPh', new T.InstancedBufferAttribute(ph, 1)); g.setAttribute('aCol', new T.InstancedBufferAttribute(col, 3))
  const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: .35, metalness: 0 })
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = TIME
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; attribute float aW; attribute float aPh; attribute vec3 aCol; varying vec3 vCol; varying float vW;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vCol = aCol; vW = aW;
        float th = step(.5, aW) * step(aW, 1.5) * (.5 + .5 * sin(uTime * 6.0 + aPh * 40.0)) * step(.55, fract(uTime * .07 + aPh));
        transformed += normal * th * .006;`)
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCol; varying float vW;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 fc = vCol;
        if (vW > 1.5) fc = vec3(.02);                  // 目
        else if (vW > .5) fc = mix(fc, vec3(.85, .82, .7), .55);   // のど
        diffuseColor.rgb = fc;`)
  }
  const im = new T.InstancedMesh(g, m, spots.length), M = new T.Matrix4(), q = new T.Quaternion()
  spots.forEach((s, i) => { q.setFromAxisAngle(new T.Vector3(0, 1, 0), s.rot); M.compose(new T.Vector3(s.x, s.y, s.z), q, new T.Vector3(2.2, 2.2, 2.2)); im.setMatrixAt(i, M) })
  im.frustumCulled = false; im.castShadow = true; return im
}

/* サワガニ：赤茶の甲羅、はさみ、8本の脚。ときどき横歩きして、また戻る */
function crabs(spots, own) {
  const parts = []
  const add = (g, leg = 0) => { const n = g.attributes.position.count; g.setAttribute('aL', new T.BufferAttribute(new Float32Array(n).fill(leg), 1)); g.deleteAttribute('uv'); parts.push(g.index ? g.toNonIndexed() : g) }
  const shell = new T.SphereGeometry(1, 14, 8); shell.scale(.026, .011, .021); shell.translate(0, .016, 0); add(shell)
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      const leg = new T.CylinderGeometry(.0022, .0016, .03, 4); leg.rotateZ(sx * 1.05); leg.translate(sx * .032, .01, -.012 + k * .009); add(leg, k % 2 ? 1 : -1)
    }
    const claw = new T.SphereGeometry(1, 8, 6); claw.scale(.011, .007, .008); claw.translate(sx * .02, .014, .026); add(claw)
    const eye = new T.SphereGeometry(.003, 6, 4); eye.translate(sx * .007, .026, .016); add(eye)
  }
  const g = mergeGeometries(parts); g.computeVertexNormals(); own.push(g)
  const ph = new Float32Array(spots.length).map(() => Math.random())
  g.setAttribute('aPh', new T.InstancedBufferAttribute(ph, 1))
  const m = new T.MeshStandardMaterial({ color: 0x9c3a1f, roughness: .45 })
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = TIME
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; attribute float aL; attribute float aPh;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float p = fract(uTime * .05 + aPh);
        float walk = smoothstep(.05, .2, p) - smoothstep(.55, .7, p);
        float moving = step(.05, p) * step(p, .2) + step(.55, p) * step(p, .7);
        transformed.x += walk * .16;
        transformed.y += abs(aL) * moving * max(0.0, sin(uTime * 22.0 + aL * 1.6)) * .006;`)
  }
  const im = new T.InstancedMesh(g, m, spots.length), M = new T.Matrix4(), q = new T.Quaternion()
  spots.forEach((s, i) => { q.setFromAxisAngle(new T.Vector3(0, 1, 0), s.rot); M.compose(new T.Vector3(s.x, s.y, s.z), q, new T.Vector3(1.6, 1.6, 1.6)); im.setMatrixAt(i, M) })
  im.frustumCulled = false; im.castShadow = true; return im
}
