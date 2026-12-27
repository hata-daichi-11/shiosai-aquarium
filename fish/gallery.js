// 地下の観覧室：プールのとなりの床下にある、暗い部屋。階段で下り、厚いアクリルの窓からプールの中を見る
// m.galleries の1つ1つを、床・天井・壁・階段・手すり・足もとの明かりで組み立てる
import * as T from '../three.js'
import * as L from '../layout.js'

const box = (list, w, h, d, x, y, z) => { const g = new T.BoxGeometry(w, h, d); g.translate(x, y, z); list.push(g) }
function merge(list) {
  const P = [], N = [], I = []
  for (const g of list) {
    const b = P.length / 3, p = g.attributes.position, n = g.attributes.normal
    for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)) }
    for (const k of g.index.array) I.push(b + k)
    g.dispose()
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setIndex(I)
  return g
}

export function makeGalleries(m) {
  const grp = new T.Group(); grp.name = 'galleries'
  const concrete = [], dark = [], steps = [], rails = [], leds = [], glass = []
  for (const g of m.galleries || []) {
    const D = g.depth, x0 = g.x, x1 = g.x + g.w, z0 = g.z, z1 = g.z + g.d, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2
    const s = g.stair, alongX = s.side === 'e' || s.side === 'w'
    // 床（黒い石）と天井（上の床の裏）。階段の吹き抜けには天井を張らない
    box(dark, g.w, .1, g.d, cx, -D - .05, cz)
    let c0x = x0, c1x = x1, c0z = z0, c1z = z1
    if (s.side === 'e') c1x = x1 - s.len; else if (s.side === 'w') c0x = x0 + s.len; else if (s.side === 's') c1z = z1 - s.len; else c0z = z0 + s.len
    box(concrete, c1x - c0x, .3, c1z - c0z, (c0x + c1x) / 2, -.17, (c0z + c1z) / 2)
    // 壁：窓のある辺（プールの壁）以外の3辺。上の床の高さまで
    const wall = (side) => {
      if (side === g.win) return
      if (side === 'n') box(concrete, g.w + .3, D, .3, cx, -D / 2, z0 - .15)
      if (side === 's') box(concrete, g.w + .3, D, .3, cx, -D / 2, z1 + .15)
      if (side === 'w') box(concrete, .3, D, g.d + .3, x0 - .15, -D / 2, cz)
      if (side === 'e') box(concrete, .3, D, g.d + .3, x1 + .15, -D / 2, cz)
    }
    for (const sd of ['n', 's', 'e', 'w']) if (sd !== s.side) wall(sd)
    // 階段：段の高さ約 17 cm。吹き抜けの横幅いっぱい
    const n = Math.max(4, Math.round(D / .17)), run = s.len / n, wid = alongX ? g.d : g.w
    for (let i = 0; i < n; i++) {
      const top = -D * (i + .5) / n, h = D + top   // 段の上面から床まで詰める
      const t = (i + .5) / n * s.len
      let x = cx, z = cz
      if (s.side === 'e') x = x1 - t; else if (s.side === 'w') x = x0 + t; else if (s.side === 's') z = z1 - t; else z = z0 + t
      const gy = top - h / 2 + .0
      if (alongX) box(steps, run + .01, Math.max(.05, h), wid, x, gy, cz); else box(steps, wid, Math.max(.05, h), run + .01, cx, gy, z)
      // 段鼻の明かり
      if (alongX) box(leds, .03, .02, wid - .2, x + (s.side === 'e' ? -run / 2 : run / 2), top + .012, cz)
      else box(leds, wid - .2, .02, .03, cx, top + .012, z + (s.side === 's' ? -run / 2 : run / 2))
    }
    // 吹き抜けのまわりの手すり（上の床に立つ人が落ちないように。入り口の辺はあける）
    const railAt = (ax, az, bx, bz) => {
      const len = Math.hypot(bx - ax, bz - az), mx = (ax + bx) / 2, mz = (az + bz) / 2, along = Math.abs(bx - ax) > Math.abs(bz - az)
      box(rails, along ? len : .05, .05, along ? .05 : len, mx, 1.05, mz)
      box(glass, along ? len : .02, .9, along ? .02 : len, mx, .55, mz)   // ガラスの手すり
      for (let k = 0; k <= Math.ceil(len / 1.5); k++) { const f = k / Math.ceil(len / 1.5); box(rails, .05, 1.05, .05, ax + (bx - ax) * f, .525, az + (bz - az) * f) }
    }
    if (alongX) {
      const xa = s.side === 'e' ? x1 - s.len : x0 + s.len
      railAt(xa, z0, xa, z1)                                // 奥の端（地下の部屋の上）
      railAt(Math.min(xa, s.side === 'e' ? x1 : x0), z1, Math.max(xa, s.side === 'e' ? x1 : x0), z1)
      if (g.win !== 'n') railAt(Math.min(xa, s.side === 'e' ? x1 : x0), z0, Math.max(xa, s.side === 'e' ? x1 : x0), z0)
    } else {
      const za = s.side === 's' ? z1 - s.len : z0 + s.len
      railAt(x0, za, x1, za)
      railAt(x1, Math.min(za, s.side === 's' ? z1 : z0), x1, Math.max(za, s.side === 's' ? z1 : z0))
      if (g.win !== 'w') railAt(x0, Math.min(za, s.side === 's' ? z1 : z0), x0, Math.max(za, s.side === 's' ? z1 : z0))
    }
    // 床の縁の青い明かり（窓の下と、奥の壁ぎわ）
    if (g.win === 'n' || g.win === 's') box(leds, g.w - .4, .03, .06, cx, -D + .015, g.win === 'n' ? z0 + .35 : z1 - .35)
    else box(leds, .06, .03, g.d - .4, g.win === 'w' ? x0 + .35 : x1 - .35, -D + .015, cz)
  }
  if (!concrete.length) return null
  const add = (list, mat) => { if (!list.length) return; const mesh = new T.Mesh(merge(list), mat); mesh.receiveShadow = true; grp.add(mesh) }
  add(concrete, new T.MeshStandardMaterial({ color: '#2a333a', roughness: .92 }))
  add(dark, new T.MeshStandardMaterial({ color: '#0f1418', roughness: .35, metalness: .1 }))
  add(steps, new T.MeshStandardMaterial({ color: '#3a4249', roughness: .8 }))
  add(rails, new T.MeshStandardMaterial({ color: '#8f9aa1', roughness: .35, metalness: .7 }))
  add(leds, new T.MeshBasicMaterial({ color: '#5fd2ff' }))
  add(glass, new T.MeshStandardMaterial({ color: '#cfe6ee', roughness: .05, metalness: 0, transparent: true, opacity: .18, depthWrite: false }))
  return { group: grp, dispose() { grp.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose() } }); grp.removeFromParent() } }
}
