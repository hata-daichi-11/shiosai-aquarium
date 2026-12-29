// 水の循環の展示（西館）：床に掘った深さ 4 m のピットに、水槽の水をきれいにする設備を、水が流れる順に並べる。
//  調整槽 → 粗ごみ取り → ポンプ（常用・待機） → 砂ろ過 → 温度調整・曝気 → 計測 → 返送
//  管の色：取水は橙、返送は青緑、逆洗の排水は紫の破線。管の中を流れる向きに、縞がゆっくり動く。
//  1階からは手すりごしに見下ろし、地下の見学路からはガラスごしに横から、2階のデッキからは上から見る。
// f = { type:'cycle', x, z, w, d, depth, win:[x0,x1] }（ピットの範囲。win は地下の見学路の窓の幅）
import * as T from '../three.js'

// 管の色：使い込んだ塗装の落ち着いた色（取水：くすんだ黄土、返送：灰みの青緑、排水：灰みの藤色）
const INTAKE = '#a98157', RETURN = '#5f8c88', DRAIN = '#7d7388'
const FONT = '-apple-system, "Hiragino Sans", "Noto Sans JP", "Noto Sans CJK JP", system-ui, sans-serif'

// 管の塗装の絵：落ち着いた色、長く使って少し色あせ、細かな擦れと継ぎ目の汚れ。ただし掃除はされている。
// 3 m ごとに、流れの向きを示す白い矢印と色帯のラベル（実際の配管の表示）
function paint(col, tag) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 512; const g = c.getContext('2d')
  const base = new T.Color(col)
  g.fillStyle = '#' + base.getHexString(); g.fillRect(0, 0, 128, 512)
  // 色あせのむら（上側ほど日焼け、下側に少しくすみ）
  const gr = g.createLinearGradient(0, 0, 128, 0)
  gr.addColorStop(0, 'rgba(255,255,255,.07)'); gr.addColorStop(.5, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(40,35,30,.12)')
  g.fillStyle = gr; g.fillRect(0, 0, 128, 512)
  // 細かな擦れと点状の汚れ
  let seed = col.length * 977 + (tag ? 13 : 0); const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 900; i++) { const v = rnd(); g.fillStyle = v < .5 ? `rgba(255,255,255,${.03 + rnd() * .05})` : `rgba(30,25,20,${.04 + rnd() * .07})`; g.fillRect(rnd() * 128, rnd() * 512, 1 + rnd() * 2, 1 + rnd() * 6) }
  for (let i = 0; i < 14; i++) { g.strokeStyle = `rgba(230,230,225,${.05 + rnd() * .06})`; g.lineWidth = .6; g.beginPath(); const x = rnd() * 128, y = rnd() * 512; g.moveTo(x, y); g.lineTo(x + rnd() * 8 - 4, y + 10 + rnd() * 30); g.stroke() }
  // 継ぎ目の帯（溶接やフランジの近くは少し暗い）
  g.fillStyle = 'rgba(40,36,30,.16)'; g.fillRect(0, 500, 128, 12)
  if (tag) {
    // 表示ラベル：色帯＋白地の矢印（管のまわりの手前側）
    g.fillStyle = '#ecebe4'; g.fillRect(30, 200, 68, 110)
    g.fillStyle = '#' + base.clone().multiplyScalar(.85).getHexString(); g.fillRect(30, 200, 68, 16); g.fillRect(30, 294, 68, 16)
    g.fillStyle = '#3a3a38'; g.beginPath(); g.moveTo(64, 286); g.lineTo(80, 260); g.lineTo(70, 260); g.lineTo(70, 230); g.lineTo(58, 230); g.lineTo(58, 260); g.lineTo(48, 260); g.closePath(); g.fill()
  }
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t
}
// 管の材質：塗装の鈍いつや。矢印は管の中の水が流れる向き
function flowMat(col) {
  return new T.MeshStandardMaterial({ map: paint(col, true), roughness: .58, metalness: .12 })
}
// 文字の板
function sign(lines, w, h, opt = {}) {
  const c = document.createElement('canvas'); c.width = Math.round(512 * Math.max(1, w / h)); c.height = Math.round(c.width * h / w)
  const g = c.getContext('2d'), W = c.width, H = c.height, u = H / 100
  g.fillStyle = opt.bg || '#1e2427'; g.fillRect(0, 0, W, H)
  if (opt.num != null) {
    g.fillStyle = opt.col || INTAKE; g.beginPath(); g.arc(H * .5, H * .5, H * .34, 0, Math.PI * 2); g.fill()
    g.fillStyle = '#111'; g.font = `800 ${38 * u}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(opt.num), H * .5, H * .53)
  }
  g.textAlign = 'left'; g.textBaseline = 'alphabetic'
  const x0 = opt.num != null ? H * .95 : 6 * u
  lines.forEach((l, i) => {
    g.fillStyle = i === 0 ? '#ffffff' : '#b9c7cc'
    const s = (i === 0 ? 34 : 19) * u * (opt.scale || 1); g.font = `${i === 0 ? 700 : 500} ${s}px ${FONT}`
    let ss = s; while (ss > s * .5 && g.measureText(l).width > W - x0 - 4 * u) { ss -= 1; g.font = `${i === 0 ? 700 : 500} ${ss}px ${FONT}` }
    g.fillText(l, x0, (i === 0 ? 46 : 46 + i * 26) * u * (opt.scale || 1))
  })
  if (opt.bar) { g.fillStyle = opt.bar; g.fillRect(0, H - 5 * u, W, 5 * u) }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4
  return new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: t, toneMapped: false }))
}
// 大きな見出しの板：流れの図つき
function header(w, h) {
  const c = document.createElement('canvas'); c.width = 2048; c.height = Math.round(2048 * h / w)
  const g = c.getContext('2d'), W = c.width, H = c.height, u = H / 100
  g.fillStyle = '#12191c'; g.fillRect(0, 0, W, H)
  g.fillStyle = '#ffffff'; g.font = `700 ${20 * u}px ${FONT}`; g.fillText('水の旅　―　水槽の水がきれいになるまで', 4 * u, 25 * u)
  g.fillStyle = '#8fd3e0'; g.font = `500 ${9 * u}px ${FONT}`; g.fillText('HOW THE AQUARIUM WATER IS CLEANED AND RETURNED', 4 * u, 38 * u)
  const steps = ['調整槽', '粗ごみ取り', 'ポンプ', '砂ろ過', '温度調整・曝気', '計測', '返送']
  const sw = (W - 8 * u) / steps.length
  steps.forEach((s, i) => {
    const x = 4 * u + i * sw, col = i < 3 ? INTAKE : RETURN
    g.fillStyle = col; g.fillRect(x, 52 * u, sw - 5 * u, 22 * u)
    g.fillStyle = '#111'; g.font = `700 ${9.5 * u}px ${FONT}`
    let fs = 9.5 * u; while (g.measureText(s).width > sw - 10 * u) { fs -= 1; g.font = `700 ${fs}px ${FONT}` }
    g.fillText(s, x + 3 * u, 67 * u)
    if (i < steps.length - 1) { g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(x + sw - 4.5 * u, 56 * u); g.lineTo(x + sw - 1 * u, 63 * u); g.lineTo(x + sw - 4.5 * u, 70 * u); g.fill() }
  })
  g.font = `500 ${8 * u}px ${FONT}`
  const key = [[INTAKE, '取水（水槽から）'], [RETURN, '返送（水槽へ）'], [DRAIN, '逆洗の排水']]
  key.forEach(([col, t], i) => { const x = 4 * u + i * W * .3; g.fillStyle = col; g.fillRect(x, 84 * u, 14 * u, 4 * u); g.fillStyle = '#d0d8da'; g.fillText(t, x + 17 * u, 89 * u) })
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8
  return new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: t, toneMapped: false }))
}
// 計測盤の画面
function screen() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 320; const g = c.getContext('2d')
  g.fillStyle = '#04121a'; g.fillRect(0, 0, 512, 320)
  const rows = [['水温', '18.2 ℃'], ['pH', '8.1'], ['塩分', '3.4 %'], ['濁り', '0.3 度'], ['流量', '2,640 m³/h']]
  g.font = '600 34px ' + FONT
  rows.forEach(([a, b], i) => { g.fillStyle = '#7fd8ff'; g.fillText(a, 24, 56 + i * 58); g.fillStyle = '#c8ffd8'; g.fillText(b, 240, 56 + i * 58) })
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace
  return new T.MeshBasicMaterial({ map: t, toneMapped: false })
}

export function cycleRoom(f, grp) {
  const lite = !!globalThis.shiosaiLite, seg = lite ? 12 : 20
  const x0 = f.x, z0 = f.z, x1 = f.x + f.w, z1 = f.z + (f.pit || 4), D = f.depth || 4, B = -D
  f = { ...f, d: z1 - z0 }
  const M = {
    wall: new T.MeshStandardMaterial({ color: 0x8d9497, roughness: .9 }),
    floor: new T.MeshStandardMaterial({ color: 0x5d676b, roughness: .8 }),
    concrete: new T.MeshStandardMaterial({ color: 0xb4b8b2, roughness: .85 }),
    frp: new T.MeshStandardMaterial({ color: 0x53687a, roughness: .55 }),
    steel: new T.MeshStandardMaterial({ color: 0xaab3b8, roughness: .35, metalness: .75 }),
    dark: new T.MeshStandardMaterial({ color: 0x2c3236, roughness: .6, metalness: .4 }),
    motor: new T.MeshStandardMaterial({ color: 0x46596a, roughness: .5, metalness: .3 }),
    green: new T.MeshStandardMaterial({ color: 0x2ba84a, emissive: 0x2ba84a, emissiveIntensity: 1.2 }),
    grey: new T.MeshStandardMaterial({ color: 0x777777, emissive: 0x333333 }),
    water: new T.MeshStandardMaterial({ color: 0x2a8fa8, roughness: .1, metalness: .1, transparent: true, opacity: .85 }),
    glass: new T.MeshPhysicalMaterial({ color: 0xcfe8ee, roughness: .05, transmission: .9, transparent: true, opacity: .18, depthWrite: false }),
    rail: new T.MeshStandardMaterial({ color: 0x9aa3a8, roughness: .35, metalness: .7 }),
    lamp: new T.MeshBasicMaterial({ color: 0xfff3dc }),
    intake: flowMat(INTAKE),
    ret: flowMat(RETURN),
    drain: flowMat(DRAIN)
  }
  const add = (g, m, x, y, z) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); grp.add(o); return o }
  const box = (w, h, d, m, x, y, z) => add(new T.BoxGeometry(w, h, d), m, x, y + h / 2, z)
  const cyl = (r, h, m, x, y, z, s = seg) => add(new T.CylinderGeometry(r, r, h, s), m, x, y + h / 2, z)
  // 管：点の列をつなぐ（向きの変わる所に継ぎ手）。縞は流れる向きに動く
  const pipe = (pts, r, m) => {
    for (let i = 1; i < pts.length; i++) {
      const a = new T.Vector3(...pts[i - 1]), b = new T.Vector3(...pts[i]), L = a.distanceTo(b); if (L < .01) continue
      const g = new T.CylinderGeometry(r, r, L, seg, 1, true)
      const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setY(k, uv.getY(k) * L / 3)
      const o = add(g, m, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
      // 円柱の +Y を a→b の向きへ（縞は uv の y が小さくなる向き＝a から b へ流れる）
      o.quaternion.setFromUnitVectors(new T.Vector3(0, -1, 0), b.clone().sub(a).normalize())
      if (i < pts.length - 1) add(new T.SphereGeometry(r * 1.08, seg, 8), m === M.drain ? M.dark : M.steel, b.x, b.y, b.z)
    }
  }
  // ---- ピット：壁、床、排水溝、1階の縁と手すり、地下の見学路の窓 ----
  const cx = (x0 + x1) / 2
  box(f.w, .2, f.d, M.floor, cx, B - .2, (z0 + z1) / 2)
  box(f.w, D, .3, M.wall, cx, B, z0 + .15)
  for (const x of [x0 + .15, x1 - .15]) box(.3, D, f.d, M.wall, x, B, (z0 + z1) / 2)
  // 南の壁（見学路の窓の外は壁）
  const [wa, wb] = f.win || [x0, x0]
  if (wa > x0 + .05) box(wa - x0, D, .3, M.wall, (x0 + wa) / 2, B, z1 - .15)
  if (wb < x1 - .05) box(x1 - wb, D, .3, M.wall, (wb + x1) / 2, B, z1 - .15)
  if (wb > wa) {
    add(new T.PlaneGeometry(wb - wa, D - .3), M.glass, (wa + wb) / 2, B + (D - .3) / 2 + .15, z1 - .02)
    box(wb - wa, .15, .3, M.dark, (wa + wb) / 2, B, z1 - .15); box(wb - wa, .15, .3, M.dark, (wa + wb) / 2, -.15, z1 - .15)
  }
  // 1階の縁：手すり（ガラス板＋笠木）
  box(f.w, .12, .3, M.concrete, cx, -.12, z1 + .15)
  add(new T.PlaneGeometry(f.w - .2, 1), M.glass, cx, .55, z1 + .06)
  box(f.w, .06, .1, M.rail, cx, 1.05, z1 + .06)
  for (let x = x0 + .5; x < x1; x += 2) box(.06, 1.08, .06, M.rail, x, 0, z1 + .06)
  // 排水溝（グレーチング）
  box(f.w - .8, .04, .35, M.dark, cx, B, z1 - .6)
  // ピットの照明（設備を照らす）
  for (let x = x0 + 2; x < x1 - 1; x += 4) add(new T.BoxGeometry(1.2, .05, .12), M.lamp, x, -.4, z0 + .6)
  const L1 = new T.PointLight(0xfff0dc, 18, 16, 1.6); L1.position.set(cx - 6, -1.2, (z0 + z1) / 2); grp.add(L1)
  const L2 = new T.PointLight(0xfff0dc, 18, 16, 1.6); L2.position.set(cx + 6, -1.2, (z0 + z1) / 2); grp.add(L2)

  // ---- 設備：西から東へ、水が流れる順 ----
  const zc = z0 + f.d * .45, zp = z1 - 1.1, yp = B + 1.2   // 設備の中心の z、手前の管の z と高さ
  const step = f.w / 7.6
  const X = i => x0 + .9 + step * (i + .5)
  const labels = []
  // 1 調整槽：コンクリートの水槽（水面が見える）
  { const x = X(0); box(step * .9, D + .4, f.d * .72, M.concrete, x, B, zc); add(new T.PlaneGeometry(step * .82, f.d * .64).rotateX(-Math.PI / 2), M.water, x, .32, zc)
    labels.push([x, 1, '調整槽', '水槽から戻った水をためて、量をならす']) }
  // 2 粗ごみ取り：かごの入ったストレーナー
  { const x = X(1); box(1.2, .2, 1.2, M.concrete, x, B, zc); cyl(.42, 1.3, M.steel, x, B + .2, zc); cyl(.5, .12, M.dark, x, B + 1.5, zc)
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; cyl(.025, .14, M.dark, x + Math.cos(a) * .46, B + 1.5, zc + Math.sin(a) * .46, 6) }
    labels.push([x, 2, '粗ごみ取り', '大きなごみや餌の残りを、かごで受け止める']) }
  // 3 ポンプ：常用と待機（緑のランプが運転中）
  { const x = X(2)
    for (const [dz, run] of [[-.9, 1], [.9, 0]]) {
      const zz = zc + dz * .8
      box(1.8, .2, .9, M.concrete, x, B, zz)
      const mo = add(new T.CylinderGeometry(.32, .32, .9, seg), M.motor, x - .35, B + .62, zz); mo.rotation.z = Math.PI / 2
      add(new T.SphereGeometry(.38, seg, 10), M.steel, x + .42, B + .62, zz)
      add(new T.SphereGeometry(.07, 8, 6), run ? M.green : M.grey, x - .35, B + 1.02, zz)
    }
    labels.push([x, 3, 'ポンプ', '常用1台が動き、もう1台は故障に備えて待機']) }
  // 4 砂ろ過：大きな FRP の円筒、上はドーム。のぞき窓、圧力計
  { const x = X(3), r = Math.min(1.15, f.d * .3), H = D + 2.4
    cyl(r, H, M.frp, x, B, zc); add(new T.SphereGeometry(r, seg, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.frp, x, B + H, zc)
    box(.35, 1.2, .05, M.glass, x, B + .8, zc + r + .01); box(.42, .08, .08, M.dark, x, B + .76, zc + r + .02); box(.42, .08, .08, M.dark, x, B + 2.02, zc + r + .02)
    cyl(.13, .05, M.steel, x + .45, B + H - .8, zc + r + .02).rotation.x = Math.PI / 2
    labels.push([x, 4, '砂ろ過', '砂の層に水を通し、細かい濁りをこし取る']) }
  // 5 温度調整・曝気：熱交換器（板の重なり）と、空気を吹き込む塔
  { const x = X(4)
    box(1.1, 1.5, 1.4, M.steel, x - .55, B + .2, zc); for (let k = 0; k < 9; k++) box(.03, 1.3, 1.42, M.dark, x - 1 + k * .11, B + .3, zc)
    cyl(.4, D + .6, M.frp, x + .7, B, zc + .2); cyl(.46, .1, M.dark, x + .7, B + D + .6, zc + .2)
    labels.push([x, 5, '温度調整・曝気', '水温を生き物に合わせ、空気を溶かしこむ']) }
  // 6 計測：計器の盤と画面
  { const x = X(5)
    box(1.6, 2.2, .5, M.dark, x, B, zc); const s = add(new T.PlaneGeometry(1.2, .75), screen(), x, B + 1.55, zc + .26)
    for (let k = 0; k < 4; k++) add(new T.SphereGeometry(.035, 8, 6), k ? M.green : M.grey, x - .45 + k * .3, B + .9, zc + .26)
    labels.push([x, 6, '計測', '水温・pH・塩分・濁り・流量を見張る']) }
  // 7 返送：送水ポンプと、立ち上がる返送管
  { const x = X(6)
    box(1.2, .2, .9, M.concrete, x, B, zc); const mo = add(new T.CylinderGeometry(.28, .28, .8, seg), M.motor, x - .2, B + .55, zc); mo.rotation.z = Math.PI / 2
    add(new T.SphereGeometry(.32, seg, 10), M.steel, x + .4, B + .55, zc)
    labels.push([x, 7, '返送', 'きれいになった水を、水槽の何か所かへ戻す']) }

  // ---- 管 ----
  const R = .16
  // 取水（橙）：西の壁の高い所から下りて調整槽へ
  pipe([[x0 + .5, 7.2, zc], [X(0) - .4, 7.2, zc], [X(0) - .4, .6, zc]], .22, M.intake)
  // 調整槽 → 粗ごみ取り → ポンプ → 砂ろ過（橙）
  pipe([[X(0), yp, zp], [X(1), yp, zp], [X(1), B + 1, zp], [X(1), B + 1, zc]], R, M.intake)
  pipe([[X(1), B + .9, zc - .6], [X(2) - 1.2, B + .62, zc - .72], [X(2) + .42, B + .62, zc - .72]], R * .8, M.intake)
  pipe([[X(2) + .42, B + 1, zc - .72], [X(2) + .42, yp + .6, zp], [X(3), yp + .6, zp], [X(3), yp + .6, zc + .9]], R, M.intake)
  // 砂ろ過 → 熱交換 → 曝気 → 計測 → 返送（青緑）
  pipe([[X(3), B + .5, zc + .9], [X(3), B + .5, zp], [X(4) - .55, B + .5, zp], [X(4) - .55, B + .5, zc + .7]], R, M.ret)
  pipe([[X(4), B + 1.2, zc + .7], [X(4), yp + .3, zp], [X(5), yp + .3, zp], [X(6) + .4, yp + .3, zp], [X(6) + .4, B + .55, zc]], R, M.ret)
  // 返送管：立ち上がって天井ぞいに西へ（水槽へ戻る）
  pipe([[X(6) + .4, B + .9, zc], [X(6) + .4, 7.6, zc], [x0 + .5, 7.6, zc]], .22, M.ret)
  // 逆洗の排水（紫の破線）：砂ろ過の下から排水溝へ
  pipe([[X(3) - .6, B + .3, zc - .9], [X(3) - .6, B + .3, z1 - .6], [x1 - .8, B + .3, z1 - .6]], .1, M.drain)
  // 管の支え（天井から吊る）
  for (let x = x0 + 2; x < x1 - 1; x += 3) { box(.04, 2.2, .04, M.rail, x, 7.4, zc); box(.5, .05, .05, M.rail, x, 7.35, zc) }

  // ---- 文字 ----
  // 番号つきの名札：1階から見える縁の上と、地下の窓から見える設備の前
  for (const [x, n, a, b] of labels) {
    const col = n <= 3 ? INTAKE : RETURN
    const s1 = sign([a, b], 1.9, .42, { num: n, col }); s1.position.set(x, 1.32, z1 + .08); s1.rotation.x = -.5; grp.add(s1)
    const s2 = sign([a, b], 1.5, .34, { num: n, col }); s2.position.set(x, B + 2.5, z1 - .35); grp.add(s2)
  }
  // 北の壁の大きな見出し（1階と2階から）
  const hd = header(Math.min(16, f.w - 4), 3.4); hd.position.set(cx, 4.6, z0 + .32); grp.add(hd)
  return grp
}
