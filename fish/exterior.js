// 建物の外まわり：箱のままに見えないように、外に面した壁に
//  ・石の腰壁（足もと）、明るい外壁パネルと目地、ところどころ木の縦ルーバー
//  ・屋根の縁の笠木（パラペット）と、その下の光の線
//  ・外への出入口ごとの小さなひさし
//  ・正面入口：波の形の大きな屋根と柱、屋上の館名の文字
// すべて単位立方体の InstancedMesh（材料ごとに1回で描く）
import * as T from '../three.js'
import * as L from '../layout.js'

const lite = () => !!globalThis.shiosaiLite

export function exterior(s, m) {
  const R = s.rooms
  if (!R) return null
  const grp = new T.Group(); grp.name = 'exterior'
  const low = lite()
  const boxes = { plinth: [], panel: [], dark: [], joint: [], fin: [], cap: [], led: [], canopy: [], canopyLed: [] }
  // 箱：中心 (x,y,z)、大きさ (sx,sy,sz)
  const put = (k, x, y, z, sx, sy, sz) => boxes[k].push([x, y, z, sx, sy, sz])
  const wm = L.wallMap(m), out = []
  for (const o of wm.values()) {
    const nb = L.neighbors(o.d, o.x, o.z)
    let A = !!L.at(m, ...nb[0]), B = !!L.at(m, ...nb[1])
    if (A === B) {
      // 屋外デッキ（屋根なし）と館の境の壁は、デッキ側から見ると外壁
      if (!A) continue
      const ma = R.moodOf(L.key(...nb[0])), mb = R.moodOf(L.key(...nb[1]))
      if ((ma === 'open') === (mb === 'open')) continue
      A = ma !== 'open'; B = !A
      // 屋根のない部屋の壁は、となりの屋内の部屋より高いことがある：外壁の仕上げは高いほうの高さまで
      o.hOpen = R.heightOf(L.key(...(A ? nb[1] : nb[0])))
    } else {
      const mood = R.wallMood(o.d, o.x, o.z)
      if (mood === 'tunnel') continue
      // 屋根のない部屋（スタジアムなど）のまわりの壁：部屋の側から見える面を仕上げる
      if (mood === 'open') { o.hOpen = R.heightOf(L.key(...(A ? nb[0] : nb[1]))); A = !A; B = !B; o.only = 1 }
    }
    const inside = A ? nb[0] : nb[1], H = o.only ? o.hOpen : Math.max(R.heightOf(L.key(...inside)) ?? m.ceiling, o.hOpen ?? 0)
    // 外向き：h の辺は z、v の辺は x の向き
    const nx = o.d === 'v' ? (A ? -1 : 1) : 0, nz = o.d === 'h' ? (A ? -1 : 1) : 0
    const cx = o.x + (o.d === 'h' ? .5 : 0), cz = o.z + (o.d === 'v' ? .5 : 0)
    out.push({ ...o, H, nx, nz, cx, cz, line: o.d + (o.d === 'h' ? o.z : o.x) + ':' + (nx + nz), u: o.d === 'h' ? o.x : o.z })
  }
  // 同じ線に並ぶ辺をつなげて「面」にする（ルーバーの帯や、出入口のまとまりに使う）
  const lines = new Map()
  for (const e of out) { if (!lines.has(e.line)) lines.set(e.line, []); lines.get(e.line).push(e) }
  const along = (e, u, f, y, w, h, t) => {
    // 辺の上の位置 u(0..1)、外への距離 f、高さ y の箱。w：辺に沿った幅、t：外への厚み
    const X = e.d === 'h' ? e.x + u : e.cx + e.nx * f, Z = e.d === 'v' ? e.z + u : e.cz + e.nz * f
    return [X, y, Z, e.d === 'h' ? w : t, h, e.d === 'h' ? t : w]
  }
  const F = .14                                   // 壁の外の面
  const doorRuns = []
  for (const list of lines.values()) {
    list.sort((a, b) => a.u - b.u)
    // 連続する区間に分ける
    let run = []
    const flush = () => {
      if (!run.length) return
      const len = run.length
      run.forEach((e, i) => {
        const solid = e.type === 'auto' || e.type === 'wall' || e.type === 'oak'
        const H = e.H
        const b = (k, u, f, y, w, h, t) => put(k, ...along(e, u, f, y, w, h, t))
        // 屋根の縁：笠木と、その下の光の線（全部の外壁）
        b('cap', .5, F + .14, H + .28, 1.002, .56, .34)
        if (!low) b('led', .5, F + .29, H - .02, 1.002, .035, .03)
        // 出入口の上（まぐさから屋根まで）もパネルで仕上げる
        if (e.type === 'door') { if (H > 3.2) b('panel', .5, F + .025, (2.68 + H) / 2, 1.002, H - 2.68, .05); return }
        // 足もとの石の腰壁
        b('plinth', .5, F + .05, solid ? .3 : .08, 1.002, solid ? .6 : .16, .1)
        if (!solid) return
        // 帯：長い面は 9 m ごとに、木のルーバーの帯と明るいパネルの帯を交互に
        const louver = len >= 10 && Math.floor((i + 3) / 9) % 2 === 1 && H >= 4
        // スマホではルーバーの板を省き、帯を木の色にする
        b(louver ? (low ? 'fin' : 'dark') : 'panel', .5, F + .025, (.6 + H) / 2, 1.002, H - .6, .05)
        if (louver && !low) { for (const u of [.25, .75]) b('fin', u, F + .2, (1.4 + H - .1) / 2, .06, H - 1.5, .34) }
        else if (i % 2 === 0) b('joint', 0, F + .055, (.6 + H) / 2, .025, H - .6, .012)
        // 横の目地（階の区切りのように 3 m ごと）
        if (!louver) for (let y = 3; y < H - .5; y += 3) b('joint', .5, F + .055, y, 1.002, .025, .012)
      })
      // 出入口のまとまり
      const ds = run.filter(e => e.type === 'door')
      if (ds.length) {
        let grpd = [ds[0]]
        for (let i = 1; i <= ds.length; i++) {
          if (i < ds.length && ds[i].u === ds[i - 1].u + 1) { grpd.push(ds[i]); continue }
          doorRuns.push(grpd); if (i < ds.length) grpd = [ds[i]]
        }
      }
      run = []
    }
    for (const e of list) { if (run.length && e.u !== run[run.length - 1].u + 1) flush(); run.push(e) }
    flush()
  }
  // 正面入口：海（南）に向いた出入口のうち、館のまん中に近く、いちばん南のもの
  let main = null, best = Infinity
  for (const g of doorRuns) {
    const e0 = g[0]
    if (e0.d !== 'h' || e0.nz < 0 || g.length < 3) continue
    const sc = Math.abs(e0.u + g.length / 2) - e0.z * 2
    if (sc < best) { best = sc; main = g }
  }
  for (const g of doorRuns) {
    const e0 = g[0], e1 = g[g.length - 1]
    if (g === main) continue
    // 小さなひさし：扉の幅より少し広く、外へ 1.6 m
    const w = g.length + 1, mid = (e0.u + e1.u + 1) / 2, f = F + .8
    const X = e0.d === 'h' ? mid : e0.cx + e0.nx * f, Z = e0.d === 'v' ? mid : e0.cz + e0.nz * f
    put('canopy', X, 3.4, Z, e0.d === 'h' ? w : 1.6, .12, e0.d === 'h' ? 1.6 : w)
    if (!low) { const g2 = F + 1.55, X2 = e0.d === 'h' ? mid : e0.cx + e0.nx * g2, Z2 = e0.d === 'v' ? mid : e0.cz + e0.nz * g2; put('canopyLed', X2, 3.335, Z2, e0.d === 'h' ? w : .05, .02, e0.d === 'h' ? .05 : w) }
  }
  // 単位立方体を並べる
  const MAT = {
    plinth: new T.MeshStandardMaterial({ color: 0x8e8a80, roughness: .92 }),
    panel: new T.MeshStandardMaterial({ color: 0xe6e2d8, roughness: .78 }),
    dark: new T.MeshStandardMaterial({ color: 0x3b444b, roughness: .6, metalness: .2 }),
    joint: new T.MeshStandardMaterial({ color: 0x80878b, roughness: .7 }),
    fin: new T.MeshStandardMaterial({ color: 0x9a6b44, roughness: .72 }),
    cap: new T.MeshStandardMaterial({ color: 0xf1f3f4, roughness: .45, metalness: .25 }),
    led: new T.MeshBasicMaterial({ color: new T.Color(.75, 1.25, 1.35), toneMapped: false }),
    canopy: new T.MeshStandardMaterial({ color: 0xf4f5f5, roughness: .5, metalness: .2 }),
    canopyLed: new T.MeshBasicMaterial({ color: new T.Color(1.4, 1.25, 1.0), toneMapped: false })
  }
  const cube = new T.BoxGeometry(1, 1, 1), M = new T.Matrix4(), q = new T.Quaternion()
  for (const [k, list] of Object.entries(boxes)) {
    if (!list.length) continue
    const im = new T.InstancedMesh(cube, MAT[k], list.length)
    list.forEach(([x, y, z, sx, sy, sz], i) => { M.compose(new T.Vector3(x, y, z), q, new T.Vector3(sx, sy, sz)); im.setMatrixAt(i, M) })
    im.castShadow = !low && (k === 'fin' || k === 'cap' || k === 'canopy'); im.receiveShadow = true
    im.computeBoundingSphere(); grp.add(im)
  }
  if (main) entrance(grp, main, m, R, low)
  return {
    group: grp,
    dispose() { cube.dispose(); Object.values(MAT).forEach(x => x.dispose()); grp.traverse(c => { if (c.isMesh && c.geometry !== cube) { c.geometry.dispose(); c.material.map?.dispose(); c.material.dispose() } }); grp.removeFromParent() }
  }
}

/* 正面入口：波の形の大きな屋根（上は白、裏は木）、細い柱、屋上に館名の文字 */
function entrance(grp, g, m, R, low) {
  const e0 = g[0], e1 = g[g.length - 1]
  if (e0.d !== 'h') return                    // 南北向きの正面だけ
  const sgn = e0.nz, z0 = e0.cz + sgn * .14, mid = (e0.u + e1.u + 1) / 2
  const half = 12, depth = 3.4, H = e0.H
  // 波の屋根：横に波打ち、先へゆるく持ち上がる
  const nx = low ? 48 : 96, nzs = 10
  const top = new T.PlaneGeometry(1, 1, nx, nzs), bot = new T.PlaneGeometry(1, 1, nx, nzs)
  const yAt = (u, v) => Math.min(H - .35, 4.1) + .45 * Math.sin(u * .42 + .6) * (.35 + .65 * v) + .35 * v
  for (const [geo, off] of [[top, .14], [bot, 0]]) {
    const p = geo.attributes.position
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) * 2 * half, v = p.getY(i) + .5
      p.setXYZ(i, mid + u, yAt(u, v) + off, z0 + sgn * v * depth)
    }
    geo.computeVertexNormals()
  }
  // 上の面は上向き、裏の面は下向きに見えるよう、面の向きを合わせる
  const flip = g => { const I = g.index.array; for (let t = 0; t < I.length; t += 3) { const k = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = k } g.index.needsUpdate = true; g.computeVertexNormals() }
  if (sgn > 0) flip(top); else flip(bot)
  const tm = new T.Mesh(top, new T.MeshStandardMaterial({ color: 0xf5f6f6, roughness: .45, metalness: .15 }))
  const bm = new T.Mesh(bot, new T.MeshStandardMaterial({ color: 0xb07a4c, roughness: .7 }))
  tm.castShadow = true; tm.receiveShadow = bm.receiveShadow = true
  grp.add(tm, bm)
  // 先の縁：光の線
  const pts = []
  for (let i = 0; i <= 64; i++) { const u = -half + i / 64 * 2 * half; pts.push(new T.Vector3(mid + u, yAt(u, 1) + .07, z0 + sgn * depth)) }
  const edge = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 128, .07, 6), new T.MeshBasicMaterial({ color: new T.Color(1.3, 1.5, 1.6), toneMapped: false }))
  grp.add(edge)
  // 柱：屋根の先を支える、細い鋼の柱
  const colG = new T.CylinderGeometry(.1, .13, 1, 12), colM = new T.MeshStandardMaterial({ color: 0x3a464e, roughness: .4, metalness: .7 })
  const gap = g.length / 2 + 1.2
  for (let u = -half + 1.5; u <= half - 1.5; u += 3.5) {
    if (Math.abs(u) < gap) continue
    const h = yAt(u, .92), c = new T.Mesh(colG, colM); c.scale.y = h; c.position.set(mid + u, h / 2, z0 + sgn * depth * .92); c.castShadow = true; grp.add(c)
  }
  // 屋上の館名：白く光る文字。後ろに細い鋼の枠
  const c = document.createElement('canvas'); c.width = 2048; c.height = 360
  const x = c.getContext('2d')
  x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle'
  x.font = '600 200px "Hiragino Sans","Noto Sans JP","Yu Gothic",sans-serif'; x.fillText('しおさい水族館', 1024, 150)
  x.font = '500 64px "Helvetica Neue",Arial,sans-serif'; x.fillText('S H I O S A I   A Q U A R I U M', 1024, 305)
  const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 8
  const W = 17, Hs = W * 360 / 2048, y0 = H + .6 + Hs / 2 + .15, zs = e0.cz - sgn * .6
  const sign = new T.Mesh(new T.PlaneGeometry(W, Hs), new T.MeshBasicMaterial({ map: tx, transparent: true, color: new T.Color(1.6, 1.6, 1.6), toneMapped: false, depthWrite: false, side: T.DoubleSide }))
  sign.position.set(mid, y0, zs); if (sgn < 0) sign.rotation.y = Math.PI; sign.renderOrder = 4; grp.add(sign)
  const bar = new T.Mesh(new T.BoxGeometry(W * .96, .08, .08), colM); bar.position.set(mid, H + .62, zs - sgn * .05); grp.add(bar)
  for (const u of [-W * .4, -W * .13, W * .13, W * .4]) { const p = new T.Mesh(new T.BoxGeometry(.06, Hs + .2, .06), colM); p.position.set(mid + u, y0 - .05, zs - sgn * .08); grp.add(p) }
}
