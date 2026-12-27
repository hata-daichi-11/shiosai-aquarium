// 床の案内灯：部屋ごとに、出入口どうしと地下への降り口を最短の道でつなぎ、床に光の点線を引く
// （暗い展示室でも足もとと進む向きがわかるように。客の入らない部屋には引かない）
import * as T from '../three.js'
import * as L from '../layout.js'
import { roomsOf } from './world.js'

const STEP = 1.1          // 点の間隔（m）
const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]

export function guidePoints(m) {
  const R = roomsOf(m)
  const blocked = new Set()
  for (const a of m.items) for (let x = a.x - (a.kind === 'pool' ? 1 : 0); x < a.x + a.w + (a.kind === 'pool' ? 1 : 0); x++) for (let z = a.z - (a.kind === 'pool' ? 1 : 0); z < a.z + a.d + (a.kind === 'pool' ? 1 : 0); z++) blocked.add(L.key(x, z))
  for (const g of m.galleries || []) for (let x = g.x; x < g.x + g.w; x++) for (let z = g.z; z < g.z + g.d; z++) if (L.stairT(g, x + .5, z + .5) <= 1) blocked.add(L.key(x, z))
  const staff = (m.features || []).filter(f => f.type === 'yard' || f.type === 'plant')
  const isStaff = (x, z) => staff.some(f => x >= f.x && x < f.x + f.w && z >= f.z && z < f.z + f.d)
  const free = (x, z) => { const k = L.key(x, z); return !!m.tiles[k] && !blocked.has(k) && !(m.features && L.featureHit(m, x + .5, z + .5, .35)) }
  // 出入口：つながった扉の辺をひとまとめにし、両側の部屋の真ん中のマスを点にする
  const nodes = new Map()   // 部屋の番号 → [[x, z], ...]
  const addNode = (x, z) => { const i = R.id.get(L.key(x, z)); if (i == null) return; (nodes.get(i) || nodes.set(i, []).get(i)).push([x, z]) }
  const doorEdges = Object.entries(m.walls).filter(([, k]) => k === 'door').map(([e]) => { const [d, u, v] = e.split(','); return [d, +u, +v] })
  const seen = new Set()
  for (const [d, u, v] of doorEdges) {
    const id = d + ',' + u + ',' + v; if (seen.has(id)) continue
    // 同じ向きに続く扉の辺を集める
    const run = [[u, v]]; seen.add(id)
    for (const s of [1, -1]) for (let k = 1; ; k++) {
      const a = d === 'h' ? [u + s * k, v] : [u, v + s * k], e = d + ',' + a[0] + ',' + a[1]
      if (m.walls[e] !== 'door' || seen.has(e)) break
      seen.add(e); run.push(a)
    }
    run.sort((p, q) => p[0] - q[0] || p[1] - q[1])
    const [mu, mv] = run[run.length >> 1]
    if (d === 'h') { addNode(mu, mv - 1); addNode(mu, mv) } else { addNode(mu - 1, mv); addNode(mu, mv) }
  }
  // 地下への降り口
  for (const g of m.galleries || []) {
    const s = g.stair, cx = Math.floor(g.x + g.w / 2), cz = Math.floor(g.z + g.d / 2)
    if (s.side === 'e') addNode(g.x + g.w, cz); else if (s.side === 'w') addNode(g.x - 1, cz); else if (s.side === 's') addNode(cx, g.z + g.d); else addNode(cx, g.z - 1)
  }
  const pts = []
  for (const [ri, list] of nodes) {
    const room = R.list[ri]
    if (!room || room.mood === 'open') continue
    const cells = list.filter(([x, z]) => free(x, z) && !isStaff(x, z))
    if (cells.length < 2) continue
    const inRoom = (x, z) => R.id.get(L.key(x, z)) === ri
    // 点ごとの最短距離（8方向、角をすり抜けない）
    const bfs = ([sx, sz]) => {
      const dist = new Map([[L.key(sx, sz), 0]]), prev = new Map(), q = [[sx, sz]]
      for (let h = 0; h < q.length; h++) {
        const [x, z] = q[h], d0 = dist.get(L.key(x, z))
        for (const [dx, dz] of N8) {
          const nx = x + dx, nz = z + dz, k = L.key(nx, nz)
          if (dist.has(k) || !inRoom(nx, nz) || !free(nx, nz)) continue
          if (dx && dz && (!free(x + dx, z) || !free(x, z + dz) || !inRoom(x + dx, z) || !inRoom(x, z + dz))) continue
          if (!dx || !dz) { const e = dx ? L.edge('v', dx > 0 ? x + 1 : x, z) : L.edge('h', x, dz > 0 ? z + 1 : z); if (m.walls[e] && m.walls[e] !== 'door') continue }
          dist.set(k, d0 + (dx && dz ? 1.41 : 1)); prev.set(k, L.key(x, z)); q.push([nx, nz])
        }
        if (q.length > 60000) break
      }
      return { dist, prev }
    }
    const trees = cells.map(bfs)
    // いちばん短い道から順につなぐ（全部の組み合わせは引かない）
    const done = new Set([0])
    while (done.size < cells.length) {
      let best = null
      for (const i of done) for (let j = 0; j < cells.length; j++) {
        if (done.has(j)) continue
        const d = trees[i].dist.get(L.key(...cells[j]))
        if (d != null && (!best || d < best[0])) best = [d, i, j]
      }
      if (!best) break
      const [, i, j] = best; done.add(j)
      // 道筋（マスの中心）→ 見通せるところは直線にまとめる
      const path = []; let k = L.key(...cells[j])
      while (k) { const [x, z] = k.split(',').map(Number); path.push([x + .5, z + .5]); k = trees[i].prev.get(k) }
      const clear = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .3); for (let t = 1; t < n; t++) { const x = a[0] + (b[0] - a[0]) * t / n, z = a[1] + (b[1] - a[1]) * t / n, fx = Math.floor(x), fz = Math.floor(z); if (!inRoom(fx, fz) || !free(fx, fz)) return false } return true }
      const line = [path[0]]
      for (let a = 0; a < path.length - 1;) { let b = path.length - 1; while (b > a + 1 && !clear(path[a], path[b])) b--; line.push(path[b]); a = b }
      // 点を等間隔に
      let carry = STEP / 2
      for (let s = 0; s < line.length - 1; s++) {
        const [ax, az] = line[s], [bx, bz] = line[s + 1], len = Math.hypot(bx - ax, bz - az)
        for (let t = carry; t < len; t += STEP) pts.push([ax + (bx - ax) * t / len, az + (bz - az) * t / len, room.mood])
        carry = (carry - len) % STEP; if (carry < 0) carry += STEP
      }
    }
  }
  // 重なった点を間引く
  const grid = new Map(), out = []
  for (const p of pts) {
    const g = Math.round(p[0] / .6) + ',' + Math.round(p[1] / .6)
    if (grid.has(g)) continue
    grid.set(g, 1); out.push(p)
  }
  return out
}

let DOT = null
function dotTexture() {
  if (DOT) return DOT
  const c = document.createElement('canvas'); c.width = c.height = 64
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.18, 'rgba(255,255,255,.95)'); r.addColorStop(.32, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r; g.fillRect(0, 0, 64, 64)
  DOT = new T.CanvasTexture(c); return DOT
}

export function makeGuides(m) {
  const pts = guidePoints(m)
  if (!pts.length) return null
  const grp = new T.Group(); grp.name = 'guides'
  // 暗い部屋ははっきり、明るい部屋は控えめに
  const bright = { sun: .28, normal: .45, tunnel: .7 }
  const geo = new T.PlaneGeometry(.56, .56); geo.rotateX(-Math.PI / 2)
  const mat = new T.MeshBasicMaterial({ map: dotTexture(), transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false, vertexColors: false })
  const mesh = new T.InstancedMesh(geo, mat, pts.length)
  const M = new T.Matrix4(), col = new T.Color()
  pts.forEach(([x, z, mood], i) => {
    M.makeTranslation(x, .012, z); mesh.setMatrixAt(i, M)
    const k = bright[mood] ?? 1
    mesh.setColorAt(i, col.setRGB(.45 * k, .85 * k, 1 * k))
  })
  mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  mesh.frustumCulled = false; mesh.renderOrder = 2
  grp.add(mesh)
  return { group: grp, count: pts.length, dispose() { geo.dispose(); mat.dispose(); grp.removeFromParent() } }
}
