// 空の下の屋上の機械設備：大水槽の水を回すろ過の設備一式（形はすべてコードで作り、材料ごとにまとめて描く）
//  ・砂ろ過槽（大きな円筒、上はドーム）が並び、前に太い集合管、槽ごとに弁とハンドル
//  ・泡で汚れを取る塔（プロテインスキマー）、水を冷やす冷却機（上に送風機）
//  ・太い送水管：設備から屋上の通路の上を越え、水槽の水面へ戻る
//  ・配管の架台、ケーブルラック、制御盤、はしご
import * as T from '../three.js'

function merge(list) {
  const P = [], N = [], I = []
  for (const g of list) {
    const b = P.length / 3, p = g.attributes.position
    if (!g.attributes.normal) g.computeVertexNormals()
    const n = g.attributes.normal
    for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)) }
    if (g.index) for (const k of g.index.array) I.push(b + k); else for (let i = 0; i < p.count; i++) I.push(b + i)
    g.dispose()
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setIndex(I)
  return g
}

// b：屋上（m.backstage の open）。zone：設備を置く屋根の範囲 [x0,z0,x1,z1]。y：屋根の上面
export function rooftopPlant(b, zone, y, lite) {
  const grp = new T.Group(); grp.name = 'rooftop-plant'
  const parts = { frp: [], steel: [], pipe: [], dark: [], green: [], red: [], yellow: [], white: [], pad: [], grey: [] }
  const seg = lite ? 14 : 24
  const at = (g, x, yy, z) => { g.translate(x, yy, z); return g }
  const cyl = (k, r, h, x, yy, z, s = seg) => parts[k].push(at(new T.CylinderGeometry(r, r, h, s), x, yy + h / 2, z))
  const cube = (k, w, h, d, x, yy, z) => parts[k].push(at(new T.BoxGeometry(w, h, d), x, yy + h / 2, z))
  // 水平の管：(x0,z0) から (x1,z1)、高さ yy、半径 r
  const run = (k, r, x0, z0, x1, z1, yy, flanges = true) => {
    const L2 = Math.hypot(x1 - x0, z1 - z0); if (L2 < .01) return
    const g = new T.CylinderGeometry(r, r, L2, seg); g.rotateZ(Math.PI / 2); g.rotateY(-Math.atan2(z1 - z0, x1 - x0)); parts[k].push(at(g, (x0 + x1) / 2, yy, (z0 + z1) / 2))
    if (flanges) for (let t = 0; t <= L2; t += 6) {
      const f = new T.CylinderGeometry(r * 1.28, r * 1.28, .07, seg); f.rotateZ(Math.PI / 2); f.rotateY(-Math.atan2(z1 - z0, x1 - x0))
      parts.steel.push(at(f, x0 + (x1 - x0) * t / L2, yy, z0 + (z1 - z0) * t / L2))
    }
  }
  const rise = (k, r, x, z, y0, y1) => { parts[k].push(at(new T.CylinderGeometry(r, r, y1 - y0, seg), x, (y0 + y1) / 2, z)) }
  const elbow = (k, r, x, yy, z) => parts[k].push(at(new T.SphereGeometry(r * 1.02, seg, 10), x, yy, z))
  const valve = (x, yy, z, r) => {
    parts.dark.push(at(new T.BoxGeometry(r * 2.6, r * 2.6, r * 2.6), x, yy, z))
    rise('steel', .04, x, z, yy, yy + r * 2.4)
    const w = new T.TorusGeometry(r * 1.4, .045, 6, 18); w.rotateX(Math.PI / 2); parts.red.push(at(w, x, yy + r * 2.4, z))
  }
  const [x0, z0, x1, z1] = zone, W = x1 - x0, D = z1 - z0
  // 屋根の上の機械の床：コンクリートの台と、通り道の黄色い線
  cube('pad', W - 1, .18, D - 1, (x0 + x1) / 2, y, (z0 + z1) / 2)
  for (const zz of [z0 + 3.2, z1 - 3.2]) cube('yellow', W - 3, .02, .12, (x0 + x1) / 2, y + .18, zz)
  const Y = y + .18
  // 砂ろ過槽の列
  const nF = Math.max(3, Math.min(lite ? 5 : 7, Math.floor((W - 26) / 7.5))), fz = z0 + 7.5, fr = 1.55, fh = 4.4
  const fx = i => x0 + 6 + i * ((W - 26) / (nF - 1 || 1))
  const hdrA = fz - fr - 1.4, hdrB = fz + fr + 1.4
  for (let i = 0; i < nF; i++) {
    const x = fx(i)
    cyl('dark', fr * .9, .5, x, Y, fz)                          // 脚の台
    cyl('frp', fr, fh, x, Y + .5, fz)                            // 胴
    const dome = new T.SphereGeometry(fr, seg, 10, 0, Math.PI * 2, 0, Math.PI / 2); dome.scale(1, .45, 1); parts.frp.push(at(dome, x, Y + .5 + fh, fz))
    cyl('steel', fr * 1.03, .12, x, Y + .5 + fh * .5, fz)          // 胴の継ぎ目
    cyl('steel', .45, .25, x, Y + .5 + fh + fr * .45 - .05, fz)    // 上の点検口
    const pg = new T.SphereGeometry(.12, 10, 8); parts.white.push(at(pg, x + fr + .1, Y + 2.2, fz))
    // 集合管へつなぐ短い管と弁
    run('pipe', .22, x, fz - fr, x, hdrA, Y + 1.1, false); valve(x, Y + 1.1, fz - fr - .7, .22)
    run('pipe', .22, x, fz + fr, x, hdrB, Y + 2.0, false); valve(x, Y + 2.0, fz + fr + .7, .22)
    // はしご
    for (const s of [-.25, .25]) cube('steel', .05, fh + .3, .05, x + s, Y + .5, fz - fr - .05)
    for (let r2 = .6; r2 < fh + .4; r2 += .35) cube('steel', .5, .035, .05, x, Y + .5 + r2, fz - fr - .05)
  }
  // 集合管（太い2本）と架台
  const hx0 = fx(0) - 2, hx1 = fx(nF - 1) + 6
  run('pipe', .42, hx0, hdrA, hx1, hdrA, Y + 1.1); run('pipe', .42, hx0, hdrB, hx1, hdrB, Y + 2.0)
  for (let x = hx0 + 1; x < hx1; x += 4) for (const [zz, hh] of [[hdrA, 1.1], [hdrB, 2.0]]) { cube('dark', .12, hh - .42, .12, x, Y, zz); cube('dark', 1.1, .1, .14, x, Y + hh - .5, zz) }
  // ポンプ（集合管の端に3台）：緑の胴、モーター、台
  for (let k = 0; k < 3; k++) {
    const px = hx1 + 1.5, pz = hdrA + 1.2 + k * 2.2
    cube('pad', 2.2, .3, 1.5, px, Y, pz)
    const g = new T.CylinderGeometry(.42, .42, 1.2, seg); g.rotateZ(Math.PI / 2); parts.green.push(at(g, px - .2, Y + .85, pz))
    const v = new T.SphereGeometry(.55, seg, 10); v.scale(1, 1, .7); parts.green.push(at(v, px + .7, Y + .85, pz))
    run('pipe', .2, px + .7, pz, px + .7, hdrA, Y + 1.1, false)
  }
  // 泡で汚れを取る塔（背の高い円筒、上は泡を集める筒）
  const sk = [[x1 - 9, z0 + 6.5], [x1 - 5, z0 + 6.5]]
  for (const [x, z] of sk) {
    cyl('dark', 1.05, .4, x, Y, z); cyl('white', 1, 6.2, x, Y + .4, z); cyl('steel', 1.06, .1, x, Y + 3.2, z); cyl('grey', .7, 1.2, x, Y + 6.6, z); cyl('steel', .75, .08, x, Y + 7.8, z)
    run('pipe', .2, x, z + 1, x, hdrB, Y + 2.0, false)
  }
  // 冷却機（箱の上に送風機3つ）
  for (let i = 0; i < (lite ? 3 : 5); i++) {
    const x = x0 + 6 + i * 6.2, z = z1 - 6
    cube('pad', 5, .2, 3.2, x, Y, z); cube('grey', 4.6, 2.6, 2.8, x, Y + .2, z)
    for (let k = -1; k <= 1; k++) { cyl('dark', .62, .12, x + k * 1.45, Y + 2.8, z); const f = new T.TorusGeometry(.62, .05, 6, 20); f.rotateX(Math.PI / 2); parts.steel.push(at(f, x + k * 1.45, Y + 2.95, z)) }
    for (let k = 0; k < 9; k++) cube('dark', .03, 2.2, 2.6, x - 2.3, Y + .4, z - 1.3 + k * .3 + .1)
    run('pipe', .16, x + 1.5, z - 1.4, x + 1.5, hdrB + .1, Y + .9, false)
  }
  // 制御盤
  for (let i = 0; i < 3; i++) { const x = x1 - 15 + i * 1.3, z = z1 - 5.5; cube('grey', 1.2, 2.1, .6, x, Y, z); cube('white', .9, .5, .02, x, Y + 1.3, z - .31) }
  // ケーブルラック（屋上を東西に）
  for (let x = x0 + 3; x < x1 - 3; x += 3) cube('dark', .08, 2.6, .08, x, Y, z1 - 2.4)
  cube('steel', W - 6, .08, .6, (x0 + x1) / 2, Y + 2.6, z1 - 2.4)
  // 太い送水管：集合管から北へ、屋上の通路の上を越え（頭より上）、水槽の水面に戻る
  // 地上の設備置き場（b.yard）：送水管は建物の壁を上って屋根を越え、館の中の水槽へ
  if (b.yard) {
    const wz = z0 - b.gap, topY = b.roof + 1.3
    for (const x of [fx(0) + 1.2, fx(Math.floor(nF / 2)) + 1.2, fx(nF - 1) + 1.2]) {
      rise('pipe', .34, x, hdrA, Y + 1.1, topY); elbow('pipe', .34, x, topY, hdrA)
      run('pipe', .34, x, hdrA, x, wz - 3, topY); elbow('pipe', .34, x, topY, wz - 3); rise('pipe', .34, x, wz - 3, topY - 1.4, topY)
      for (let z = hdrA - 3; z > wz + .5; z -= 4.5) { cube('dark', .16, topY - .34 - Y, .16, x, Y, z); cube('dark', 1, .12, .16, x, topY - .42, z) }
      const fl = new T.CylinderGeometry(.6, .6, .1, seg); fl.rotateX(Math.PI / 2); parts.steel.push(at(fl, x, topY, wz + .05))
    }
    // 金網のフェンス（柱）。網はあとで線で描く
    for (let x = x0 + .3; x <= x1 - .3; x += 3) for (const z of [z1 - .3]) cube('dark', .08, 2.4, .08, x, Y - .18, z)
    for (let z = z0 + .3; z <= z1 - .3; z += 3) for (const x of [x0 + .3, x1 - .3]) cube('dark', .08, 2.4, .08, x, Y - .18, z)
  } else {
  const top = b.y + 2.6, edge = b.z + b.d, sink = b.y - .9
  for (const x of [fx(0) + 1.2, fx(Math.floor(nF / 2)) + 1.2, fx(nF - 1) + 1.2]) {
    rise('pipe', .34, x, hdrA, Y + 1.1, top); elbow('pipe', .34, x, top, hdrA)
    run('pipe', .34, x, hdrA, x, edge - 5.5, top); elbow('pipe', .34, x, top, edge - 5.5)
    rise('pipe', .34, x, edge - 5.5, sink, top)
    for (const z of [edge + 1, edge - 2.5]) { cube('dark', .14, top - .34 - (z > edge ? Y : b.y - .45), .14, x, z > edge ? Y : b.y - .45, z); cube('dark', 1, .12, .16, x, top - .4, z) }
    const outlet = new T.CylinderGeometry(.5, .34, .5, seg); parts.steel.push(at(outlet, x, sink - .1, edge - 5.5))
  }
  }
  // 吸い込みの管：水槽の北のふちから設備へ（屋上の北の外を通る）
  const mats = {
    frp: new T.MeshStandardMaterial({ color: 0xc9cdc6, roughness: .55 }),
    steel: new T.MeshStandardMaterial({ color: 0xa9b0b4, roughness: .35, metalness: .75 }),
    pipe: new T.MeshStandardMaterial({ color: 0x8d969b, roughness: .5, metalness: .35 }),
    dark: new T.MeshStandardMaterial({ color: 0x353b40, roughness: .6, metalness: .4 }),
    green: new T.MeshStandardMaterial({ color: 0x4f6b5a, roughness: .5, metalness: .3 }),
    red: new T.MeshStandardMaterial({ color: 0xa8322a, roughness: .5 }),
    yellow: new T.MeshStandardMaterial({ color: 0xd9ac2c, roughness: .7 }),
    white: new T.MeshStandardMaterial({ color: 0xe8ebec, roughness: .45 }),
    pad: new T.MeshStandardMaterial({ color: 0xa7a49d, roughness: .95 }),
    grey: new T.MeshStandardMaterial({ color: 0xb4b9bb, roughness: .6, metalness: .2 })
  }
  for (const k in parts) {
    if (!parts[k].length) continue
    const mesh = new T.Mesh(merge(parts[k]), mats[k]); mesh.castShadow = !lite; mesh.receiveShadow = true; grp.add(mesh)
  }
  if (b.yard) {
    // 金網：細かい格子の線（南・東・西の3辺。北は建物の壁）
    const P = [], step = .25, yb = Y - .18, yt = yb + 2.3
    const side = (ax, az, bx, bz) => { const Lr = Math.hypot(bx - ax, bz - az); for (let t = 0; t <= Lr; t += step) { const x = ax + (bx - ax) * t / Lr, z = az + (bz - az) * t / Lr; P.push(x, yb, z, x, yt, z) } for (let yy = yb; yy <= yt; yy += step) P.push(ax, yy, az, bx, yy, bz) }
    side(x0 + .3, z1 - .3, x1 - .3, z1 - .3); side(x0 + .3, z0 + .3, x0 + .3, z1 - .3); side(x1 - .3, z0 + .3, x1 - .3, z1 - .3)
    const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(P, 3))
    grp.add(new T.LineSegments(lg, new T.LineBasicMaterial({ color: 0x7d868c, transparent: true, opacity: .55 })))
    // 南向き（建物が南）は、まるごと半回転
    if (b.dir === 's') { const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; grp.traverse(o => { if (o.geometry) { o.geometry.translate(-cx, 0, -cz); o.geometry.rotateY(Math.PI); o.geometry.translate(cx, 0, cz) } }) }
  }
  return grp
}
