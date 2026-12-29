// 見えない部屋を描かない：館内を歩いているとき、いま居る部屋と、扉・ガラスでつながった部屋（2つ先まで）だけを描く
// 壁の向こうの水槽・飾り・中庭は、画面の向きに入っていても見えないので、描く手間を省く（とくにスマホ）
import * as L from '../layout.js'

// 部屋のつながり：扉かガラスでつながった部屋どうし、外（床のないマス）へ出られる部屋
export function roomGraph(m, rooms) {
  const n = rooms.list.length, adj = Array.from({ length: n }, () => new Set()), out = new Array(n).fill(false)
  for (const [k, t] of Object.entries(m.walls || {})) {
    if (t !== 'door' && t !== 'glass') continue
    const [d, u, v] = k.split(','), x = +u, z = +v
    const a = d === 'v' ? [x - 1, z] : [x, z - 1], b = [x, z]
    const ia = rooms.id.get(L.key(...a)), ib = rooms.id.get(L.key(...b))
    if (ia != null && ib != null) { if (ia !== ib) { adj[ia].add(ib); adj[ib].add(ia) } }
    else if (ia != null) out[ia] = true
    else if (ib != null) out[ib] = true
  }
  // 屋根のない部屋は空が見える：外とつながっているのと同じに扱う
  rooms.list.forEach((r, i) => { if (r.mood === 'open') out[i] = true })
  return { adj, out }
}
// 長方形の下にある部屋（2 m ごとに見る）と、床のないマスがあるか
export function footprint(rooms, x, z, w, d) {
  const ids = new Set(); let outside = false
  for (let a = x; a < x + w; a += Math.min(2, w / 2)) for (let b = z; b < z + d; b += Math.min(2, d / 2)) {
    const i = rooms.id.get(L.key(Math.floor(a), Math.floor(b)))
    if (i == null) outside = true; else ids.add(i)
  }
  return { ids: [...ids], outside }
}
// いまの場所から見える部屋。null は「しぼらない」（外にいる・屋上にいる・設計画面）
export function visibleRooms(s, cam) {
  const R = s.rooms, G = s.roomGraph
  if (!R || !G || !s.mode || !cam.isPerspectiveCamera) return null
  const x = Math.floor(cam.position.x), z = Math.floor(cam.position.z), hi = cam.position.y > 12 ? 1 : 0
  const c = s.visCache
  if (c && c.x === x && c.z === z && c.hi === hi) return c.v
  let v = null
  const i0 = R.id.get(L.key(x, z))
  if (i0 != null && !hi) {
    const seen = new Set([i0]); let front = [i0], outside = G.out[i0]
    for (let depth = 0; depth < 2; depth++) {
      const next = []
      for (const i of front) for (const j of G.adj[i]) if (!seen.has(j)) { seen.add(j); next.push(j); if (depth === 0 && G.out[j]) outside = true }
      front = next
    }
    v = { rooms: seen, outside }
  } else if (i0 == null && !hi && G.out) {
    // 外を歩いているとき：壁と屋根で囲まれた部屋の中は見えない。外へ扉・ガラス・空でつながった部屋のうち近いもの（45 m 以内）と、
    // その奥の部屋（25 m 以内）だけを描く
    const B = boxes(R), near = (i, r) => { const b = B[i]; if (!b) return false; const dx = Math.max(b[0] - x, 0, x - b[2]), dz = Math.max(b[1] - z, 0, z - b[3]); return Math.hypot(dx, dz) < r }
    const seen = new Set()
    G.out.forEach((o, i) => { if (o && near(i, 45)) seen.add(i) })
    for (const i of [...seen]) for (const j of G.adj[i]) if (near(j, 25)) seen.add(j)
    v = { rooms: seen, outside: true }
  }
  s.visCache = { x, z, hi, v }
  return v
}
// 部屋ごとの外接の長方形 [x0,z0,x1,z1]
const boxCache = new WeakMap()
function boxes(R) {
  let b = boxCache.get(R); if (b) return b
  b = []
  for (const [k, i] of R.id) { const [x, z] = k.split(',').map(Number), q = b[i] ||= [x, z, x + 1, z + 1]; if (x < q[0]) q[0] = x; if (z < q[1]) q[1] = z; if (x + 1 > q[2]) q[2] = x + 1; if (z + 1 > q[3]) q[3] = z + 1 }
  boxCache.set(R, b); return b
}
// その長方形が見えるか（fp は footprint の結果）
export const seen = (v, fp) => !v || (v.outside && fp.outside) || fp.ids.some(i => v.rooms.has(i))
