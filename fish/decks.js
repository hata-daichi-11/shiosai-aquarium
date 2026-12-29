// 上の階の床（m.decks）を描く：床の板、階段、手すり、床下の明かり
//  ・お客さんの2階：明るい石の床、ガラスの手すり、床下にダウンライト
//  ・飼育員通路（staff）：鋼のグレーチングの床、黄色い幅木のパイプ手すり、餌のバケツや道具
import * as T from '../three.js'
import * as L from '../layout.js'
import { rooftopPlant } from './rooftop.js'
import { mergeByMaterial } from './merge.js'

function grating() {
  const c = document.createElement('canvas'); c.width = c.height = 128
  const g = c.getContext('2d'); g.fillStyle = '#3a3f43'; g.fillRect(0, 0, 128, 128)
  g.fillStyle = '#8b9297'
  for (let i = 0; i < 128; i += 16) { g.fillRect(i, 0, 4, 128); g.fillRect(0, i, 128, 2) }
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8
  return t
}
function stoneTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256
  const g = c.getContext('2d'); g.fillStyle = '#cfcac0'; g.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${90 + Math.random() * 60},${85 + Math.random() * 60},${80 + Math.random() * 50},${Math.random() * .12})`; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2) }
  g.strokeStyle = 'rgba(90,85,78,.35)'; g.lineWidth = 2; g.strokeRect(1, 1, 254, 254)
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8
  return t
}

export function makeDecks(m) {
  if (!m.decks?.length && !m.backstage?.length) return null
  const group = new T.Group(); group.name = 'decks'
  const gt = grating(), st = stoneTex()
  const M = {
    // 暗い部屋の中の2階でも床が見えるよう、少しだけ自分で光らせる
    floor: new T.MeshStandardMaterial({ map: st, roughness: .55, emissive: 0xffffff, emissiveMap: st, emissiveIntensity: .16 }),
    grate: new T.MeshStandardMaterial({ map: gt, roughness: .6, metalness: .3, emissive: 0xffffff, emissiveMap: gt, emissiveIntensity: .18 }),
    tube: new T.MeshBasicMaterial({ color: new T.Color(1.4, 1.38, 1.3), toneMapped: false }),
    under: new T.MeshStandardMaterial({ color: 0xe4e6e8, roughness: .9 }),
    edge: new T.MeshStandardMaterial({ color: 0x23292e, roughness: .5, metalness: .6 }),
    glass: new T.MeshPhysicalMaterial({ color: 0xbfd8e0, roughness: .05, transparent: true, opacity: .22, depthWrite: false, side: T.DoubleSide }),
    steel: new T.MeshStandardMaterial({ color: 0xb9c0c5, roughness: .35, metalness: .8 }),
    rail: new T.MeshStandardMaterial({ color: 0x8e979d, roughness: .45, metalness: .7 }),
    yellow: new T.MeshStandardMaterial({ color: 0xe5b52d, roughness: .6 }),
    lamp: new T.MeshBasicMaterial({ color: 0xfff3dc }),
    step: new T.MeshStandardMaterial({ color: 0xd8d3c9, roughness: .6 }),
    nose: new T.MeshStandardMaterial({ color: 0xffe3a8, emissive: 0xffc670, emissiveIntensity: .9 })
  }
  const add = (geo, mat, x, y, z, shadow = true) => { const o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; group.add(o); return o }
  const box = (w, h, d, mat, x, y, z, s) => add(new T.BoxGeometry(w, h, d), mat, x, y, z, s)
  // 手すり：(x0,z0,y0) から (x1,z1,y1) まで
  const railing = (x0, z0, y0, x1, z1, y1, staff) => {
    const L2 = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(z1 - z0, x1 - x0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, cy = (y0 + y1) / 2
    const slope = Math.atan2(y1 - y0, L2)
    const put = (geo, mat, dy) => { const o = add(geo, mat, cx, cy + dy, cz, false); o.rotation.order = 'YZX'; o.rotation.y = -ang; o.rotation.z = slope; return o }
    if (staff) {
      put(new T.BoxGeometry(L2 / Math.cos(slope), .05, .05), M.rail, 1.08)
      put(new T.BoxGeometry(L2 / Math.cos(slope), .04, .04), M.rail, .55)
      put(new T.BoxGeometry(L2 / Math.cos(slope), .12, .015), M.yellow, .06)
      for (let k = 0; k <= Math.ceil(L2 / 1.5); k++) { const t = k / Math.ceil(L2 / 1.5); add(new T.CylinderGeometry(.025, .025, 1.1, 8), M.rail, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + .55, z0 + (z1 - z0) * t, false) }
    } else {
      const g = put(new T.PlaneGeometry(L2 / Math.cos(slope), .95), M.glass, .55); g.renderOrder = 3
      put(new T.BoxGeometry(L2 / Math.cos(slope), .06, .09), M.steel, 1.06)
      put(new T.BoxGeometry(L2 / Math.cos(slope), .05, .06), M.edge, .05)
    }
  }
  const near = (x, z, y) => { const v = L.deckLevel(m, x, z, y); return v != null && Math.abs(v - y) < .5 }
  for (const g of m.decks || []) {
    // エレベーターとエスカレーターは、あとで別に描く
    if (g.lift || g.esc) continue
    const f = g.from || 0, s = g.stair, staff = !!g.staff
    // 床の板（階段の部分を除く）
    let x0 = g.x, z0 = g.z, x1 = g.x + g.w, z1 = g.z + g.d
    if (s) { if (s.side === 'w') x0 += s.len; else if (s.side === 'e') x1 -= s.len; else if (s.side === 'n') z0 += s.len; else z1 -= s.len }
    if (x1 > x0 + .01 && z1 > z0 + .01) {
      const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2
      const top = new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2), uv = top.attributes.uv
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / (staff ? 1 : 2), uv.getY(i) * d / (staff ? 1 : 2))
      add(top, staff ? M.grate : M.floor, cx, g.h + .002, cz, false)
      box(w, .36, d, M.under, cx, g.h - .18, cz)
      // 縁の帯（床の厚み）
      for (const [ax, az, bx, bz] of [[x0, z0, x1, z0], [x0, z1, x1, z1], [x0, z0, x0, z1], [x1, z0, x1, z1]]) {
        const lx = Math.abs(bx - ax), lz = Math.abs(bz - az)
        box(Math.max(lx, .04), .38, Math.max(lz, .04), M.edge, (ax + bx) / 2, g.h - .19, (az + bz) / 2, false)
        // 手すり：1m ずつ、外側に同じ高さの床がない所だけ
        const n = Math.max(1, Math.round(Math.max(lx, lz)))
        const ox = lz > lx ? (ax === x0 ? -.3 : .3) : 0, oz = lx > lz ? (az === z0 ? -.3 : .3) : 0
        let run = null
        const flush = () => { if (run) railing(run[0], run[1], g.h, run[2], run[3], g.h, staff); run = null }
        for (let k = 0; k < n; k++) {
          const t0 = k / n, t1 = (k + 1) / n, mx = ax + (bx - ax) * (t0 + t1) / 2, mz = az + (bz - az) * (t0 + t1) / 2
          if (near(mx + ox, mz + oz, g.h)) { flush(); continue }
          const p0 = [ax + (bx - ax) * t0, az + (bz - az) * t0], p1 = [ax + (bx - ax) * t1, az + (bz - az) * t1]
          if (run) { run[2] = p1[0]; run[3] = p1[1] } else run = [p0[0], p0[1], p1[0], p1[1]]
        }
        flush()
      }
      // 床下の明かり
      if (!staff) for (let a = x0 + 2; a < x1 - 1; a += 4) for (let b = z0 + 1.5; b < z1 - .5; b += 3) add(new T.CircleGeometry(.14, 16).rotateX(Math.PI / 2), M.lamp, a, g.h - .365, b, false)
    }
    // 階段：踏み板と、両側の手すり
    if (s) {
      const n = Math.max(2, Math.ceil((g.h - f) / .175)), alongX = s.side === 'e' || s.side === 'w'
      const width = alongX ? g.d : g.w
      for (let k = 0; k < n; k++) {
        const t = (k + .5) / n, y = f + (g.h - f) * (k + 1) / n
        let x, z
        if (s.side === 'e') x = g.x + g.w - t * s.len; else if (s.side === 'w') x = g.x + t * s.len; else x = g.x + g.w / 2
        if (s.side === 's') z = g.z + g.d - t * s.len; else if (s.side === 'n') z = g.z + t * s.len; else z = g.z + g.d / 2
        const tread = s.len / n
        box(alongX ? tread + .01 : width, .08, alongX ? width : tread + .01, staff ? M.grate : M.step, x, y - .04, z, k % 3 === 0)
        // 段の鼻に細い明かり（暗くても段が分かる）
        if (!staff) { const dx = alongX ? (s.side === 'e' ? tread / 2 : -tread / 2) : 0, dz = alongX ? 0 : (s.side === 's' ? tread / 2 : -tread / 2); box(alongX ? .03 : width - .1, .02, alongX ? width - .1 : .03, M.nose, x + dx, y + .005, z + dz, false) }
      }
      // 階段の下の板（斜めの裏）と両側の手すり
      const ends = []
      for (const sgn of [-1, 1]) {
        let ax, az, bx, bz
        if (alongX) { const zz = sgn < 0 ? g.z : g.z + g.d; ax = s.side === 'e' ? g.x + g.w : g.x; bx = s.side === 'e' ? g.x + g.w - s.len : g.x + s.len; az = bz = zz }
        else { const xx = sgn < 0 ? g.x : g.x + g.w; az = s.side === 's' ? g.z + g.d : g.z; bz = s.side === 's' ? g.z + g.d - s.len : g.z + s.len; ax = bx = xx }
        ends.push([ax, az, bx, bz])
        railing(ax, az, f, bx, bz, g.h, staff)
        // 側桁
        const L2 = Math.hypot(bx - ax, bz - az), ang = Math.atan2(bz - az, bx - ax), sl = Math.atan2(g.h - f, L2)
        const o = add(new T.BoxGeometry(L2 / Math.cos(sl), .32, .06), M.edge, (ax + bx) / 2, (f + g.h) / 2 - .12, (az + bz) / 2, false)
        o.rotation.order = 'YZX'; o.rotation.y = -ang; o.rotation.z = sl
      }
      // 裏の斜めの板
      const [a0, b0] = ends, L2 = Math.hypot(a0[2] - a0[0], a0[3] - a0[1]), sl = Math.atan2(g.h - f, L2)
      const cx = (a0[0] + a0[2] + b0[0] + b0[2]) / 4, cz = (a0[1] + a0[3] + b0[1] + b0[3]) / 4
      const o = add(new T.BoxGeometry(L2 / Math.cos(sl), .12, width), M.under, cx, (f + g.h) / 2 - .32, cz)
      o.rotation.order = 'YZX'; o.rotation.y = -Math.atan2(a0[3] - a0[1], a0[2] - a0[0]); o.rotation.z = sl
      if (alongX) { /* 回す向きは上で合わせた */ } else { o.geometry.rotateY(0) }
    }
  }
  // 飼育員通路の道具：餌のバケツ、ホースの巻き取り、たも網。上には作業灯（蛍光灯の列と、光が床に落ちたように見える明るい帯）
  const top = (x, z, y) => L.headroom(m, x, z, y)
  for (const g of m.decks || []) if (g.staff && !g.stair) {
    const y = g.h, cx = g.x + g.w / 2, cz = g.z + g.d / 2
    const sky = (m.backstage || []).some(b => b.open && g.x >= b.x && g.x < b.x + b.w && g.z >= b.z && g.z < b.z + b.d)
    if (!sky) for (let a = g.x + 1.5; a < g.x + g.w - 1; a += 4) {
      add(new T.BoxGeometry(1.3, .05, .12), M.tube, a, y + 2.6, cz, false)
      const pool = add(new T.CircleGeometry(1.3, 20).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0xfff2d6, transparent: true, opacity: .1, depthWrite: false, blending: T.AdditiveBlending }), a, y + .012, cz, false)
      pool.renderOrder = 2
      const c = top(a, cz, y); add(new T.CylinderGeometry(.006, .006, c - y - 2.6, 4), M.rail, a, y + 2.6 + (c - y - 2.6) / 2, cz, false)
    }
    for (let k = 0; k < Math.min(6, Math.floor(g.w / 4)); k++) {
      const bx = g.x + 1.5 + k * 3.3, bz = g.z + .5
      add(new T.CylinderGeometry(.17, .14, .34, 16), new T.MeshStandardMaterial({ color: [0x2f7fc1, 0xe8e8e8, 0xd94f3a][k % 3], roughness: .5 }), bx, y + .17, bz)
    }
    if (g.d >= 4) {
      add(new T.TorusGeometry(.32, .07, 8, 20), new T.MeshStandardMaterial({ color: 0x2f8a46, roughness: .6 }), g.x + g.w - 1, y + .5, g.z + .4).rotation.y = Math.PI / 2
      const pole = add(new T.CylinderGeometry(.02, .02, 3.2, 6), M.rail, g.x + g.w - 2.5, y + .05, g.z + .6, false); pole.rotation.z = Math.PI / 2 - .05
    }
  }
  // 飼育員の部屋（上の階のバックヤード）：コンクリートの壁と天井、壁ぞいの配管、ポンプと貯水タンク、作業灯
  const wall = new T.MeshStandardMaterial({ map: stoneTex(), color: 0xa9aeb2, roughness: .95, side: T.BackSide, emissive: 0x6b7074, emissiveIntensity: .55 })
  wall.map.repeat.set(12, 2)
  const pipe = new T.MeshStandardMaterial({ color: 0x6f7b82, roughness: .5, metalness: .6 })
  const blue = new T.MeshStandardMaterial({ color: 0x2c6f9e, roughness: .55 })
  const plants = []
  for (const b of m.backstage || []) {
    const cx = b.x + b.w / 2, cz = b.z + b.d / 2, y0 = b.y - .45, H = b.h + .45
    if (b.open) {
      // 屋上の南の屋根：ろ過の設備一式（歩けない屋根の上。屋上の通路から見下ろせる）
      if (b.plant) { const pg = rooftopPlant(b, b.plant, b.plant[4], !!globalThis.shiosaiLite); group.add(pg); plants.push(pg) }
      // 空の下の屋上：まわりに低い立ち上がりと手すり、照明柱
      const para = new T.MeshStandardMaterial({ color: 0xc9c6bf, roughness: .9 })
      if (b.visit) {
        // お客さんのテラス：北は飼育員の通路とのすき間をふさぐ低い壁。ほかの3辺は、屋根の高さまでの壁（階段の口だけ開ける）
        const top = (b.roof ?? b.y + 2.4) + .35, hh = top - (b.y - .45), yc = (b.y - .45 + top) / 2
        for (const [side, ax, az, bx, bz] of [['s', b.x, b.z + b.d, b.x + b.w, b.z + b.d], ['w', b.x, b.z, b.x, b.z + b.d], ['e', b.x + b.w, b.z, b.x + b.w, b.z + b.d]]) {
          const alongX = az === bz, a0 = alongX ? ax : az, a1 = alongX ? bx : bz
          const cuts = (b.gap || []).filter(g => g[0] === side).map(g => [g[1], g[2]]).sort((p, q) => p[0] - q[0])
          let u = a0
          for (const [c0, c1] of [...cuts, [a1, a1]]) {
            if (c0 > u + .05) { const l = c0 - u, mid = (u + c0) / 2; alongX ? box(l, hh, .3, para, mid, yc, az) : box(.3, hh, l, para, ax, yc, mid) }
            u = Math.max(u, c1)
          }
        }
        for (let a2 = b.x + 8; a2 < b.x + b.w - 2; a2 += 16) {
          add(new T.CylinderGeometry(.06, .08, 4.5, 10), M.rail, a2, b.y + 2.25, b.z + b.d - .5, false)
          box(.6, .12, .3, M.edge, a2, b.y + 4.5, b.z + b.d - .75, false)
          box(.5, .03, .22, M.tube, a2, b.y + 4.43, b.z + b.d - .75, false)
        }
        continue
      }
      for (const [ax, az, bx, bz] of [[b.x, b.z, b.x + b.w, b.z], [b.x, b.z + b.d, b.x + b.w, b.z + b.d], [b.x, b.z, b.x, b.z + b.d], [b.x + b.w, b.z, b.x + b.w, b.z + b.d]]) {
        const lx = Math.abs(bx - ax), lz = Math.abs(bz - az)
        // お客さんのテラスが接する所は、立ち上がりも手すりも置かない（テラスから水面が見えるように）
        const cuts = lx ? (m.backstage || []).filter(v => v.visit && v !== b && (v.z === az || v.z + v.d === az)).map(v => [v.x - 1, v.x + v.w + 1]) : []
        // 半分の六角柱の水槽に接する所は、立ち上がりを置かず手すりだけ（飼育員が水面を見下ろす）
        if (lx) for (const o of m.items) if (o.hex === 2 && o.z === az && o.x < Math.max(ax, bx) && o.x + o.w > Math.min(ax, bx)) { cuts.push([o.x, o.x + o.w]); const zz = az + (az === b.z ? .2 : -.2); railing(o.x, zz, b.y + .1, o.x + o.w, zz, b.y + .1, true) }
        let u = Math.min(ax, bx); const e1 = Math.max(ax, bx)
        for (const [c0, c1] of [...cuts.sort((p, q) => p[0] - q[0]), [e1, e1]]) {
          if (c0 > u + .05) {
            const l = c0 - u, mid = (u + c0) / 2, zz = az + (az === b.z ? .2 : -.2)
            if (lx) { box(l, 1.55, .3, para, mid, b.y - .45 + .775, az); railing(u, zz, b.y + .1, c0, zz, b.y + .1, true) }
            else { box(.3, 1.55, Math.max(lz, .3), para, ax, b.y - .45 + .775, (az + bz) / 2); railing(ax + (ax === b.x ? .2 : -.2), az, b.y + .1, bx + (ax === b.x ? .2 : -.2), bz, b.y + .1, true) }
          }
          u = Math.max(u, c1)
          if (!lx) break
        }
      }
      for (let a2 = b.x + 6; a2 < b.x + b.w - 2; a2 += 16) for (const zz of [b.z + .5, b.z + b.d - .5]) {
        add(new T.CylinderGeometry(.06, .08, 4.5, 10), M.rail, a2, b.y + 2.25, zz, false)
        box(.6, .12, .3, M.edge, a2, b.y + 4.5, zz + (zz < cz ? .25 : -.25), false)
        box(.5, .03, .22, M.tube, a2, b.y + 4.43, zz + (zz < cz ? .25 : -.25), false)
      }
    } else {
    const room = add(new T.BoxGeometry(b.w - .02, H, b.d - .02), wall, cx, y0 + H / 2, cz, false)
    // 下の面（床）は描かない：水槽の水面と通路の床が見えるように
    const idx = room.geometry.index.array, keep = []
    for (let i = 0; i < idx.length; i += 6) if (i / 6 !== 3) keep.push(...idx.slice(i, i + 6))
    room.geometry.setIndex(keep)
    // 天井の梁と蛍光灯
    for (let a = b.x + 3; a < b.x + b.w; a += 6) box(.25, .4, b.d, M.edge, a, b.y + b.h - .2, cz, false)
    for (let a = b.x + 6; a < b.x + b.w - 2; a += 6) for (let c = b.z + 4; c < b.z + b.d - 2; c += 7) box(1.4, .06, .14, M.tube, a, b.y + b.h - .45, c, false)
    // 壁ぞいの配管（3本、高さ違い）と、支えの金具
    for (const [k, r] of [[0, .16], [1, .1], [2, .07]]) {
      const y = b.y + b.h - .9 - k * .45, z = b.z + .35 + k * .05
      const p = add(new T.CylinderGeometry(r, r, b.w - .4, 14), pipe, cx, y, z, false); p.rotation.z = Math.PI / 2
    }
    for (let a = b.x + 2; a < b.x + b.w; a += 4) box(.05, 1.4, .08, M.edge, a, b.y + b.h - 1.3, b.z + .22, false)
    }
    // 東の奥：ポンプ2台と、青い貯水タンク、配電盤
    for (let k = 0; k < 2; k++) {
      const px = b.x + b.w - 1.6, pz = b.z + b.d - 3 - k * 2.4
      box(.9, .5, .7, new T.MeshStandardMaterial({ color: 0x3f6f5a, roughness: .5, metalness: .3 }), px, b.y + .25, pz)
      add(new T.CylinderGeometry(.22, .22, .7, 16), new T.MeshStandardMaterial({ color: 0x3f6f5a, roughness: .5 }), px - .55, b.y + .35, pz).rotation.z = Math.PI / 2
    }
    add(new T.CylinderGeometry(.9, .9, 2.2, 24), blue, b.x + 2.5, b.y + 1.1, b.z + b.d - 1.6)
    box(1.2, 1.6, .25, new T.MeshStandardMaterial({ color: 0xcfd3d6, roughness: .6 }), b.x + b.w - 4.5, b.y + 1.2, b.z + .2)
    // 水槽のガラスの上の縁（客席の天井とのすき間を隠す帯）
    for (const o of m.items) if (o.kind === 'tank' && o.x >= b.x && o.x + o.w <= b.x + b.w && o.z >= b.z && o.z + o.d <= b.z + b.d) {
      const hh = b.y - o.h + .1, yy = o.h - .1 + hh / 2
      box(o.w, hh, .3, M.edge, o.x + o.w / 2, yy, o.z + o.d + .15, false)
      box(o.w, hh, .3, M.edge, o.x + o.w / 2, yy, o.z - .15, false)
      box(.3, hh, o.d, M.edge, o.x - .15, yy, o.z + o.d / 2, false)
      box(.3, hh, o.d, M.edge, o.x + o.w + .15, yy, o.z + o.d / 2, false)
      // 水面のふち（コンクリートの立ち上がり）
      box(o.w, .3, .25, M.under, o.x + o.w / 2, b.y - .05, o.z + o.d + .12, false)
    }
  }
  // 壁で囲まれた階段（shaft）：両わきの壁、上り口の壁と「STAFF ONLY」の扉、上の端の壁
  for (const g of m.decks || []) if (g.shaft && g.stair) {
    const f = g.from || 0, alongX = g.stair.side === 'e' || g.stair.side === 'w', sw = new T.MeshStandardMaterial({ color: 0x3a434a, roughness: .9 })
    const top = g.h + 2.8
    if (!alongX) {
      for (const x of [g.x, g.x + g.w]) box(.2, top, g.d, sw, x, top / 2, g.z + g.d / 2, false)
      const zf = g.stair.side === 's' ? g.z + g.d : g.z, zt = g.stair.side === 's' ? g.z : g.z + g.d
      box(g.w, f, .2, sw, g.x + g.w / 2, f / 2, zf, false)
      box(g.w, top - f - 2.5, .2, sw, g.x + g.w / 2, f + 2.5 + (top - f - 2.5) / 2, zf, false)
      box(g.w, g.h, .2, sw, g.x + g.w / 2, g.h / 2, zt, false)
      // 扉の枠と表示
      for (const s of [-1, 1]) box(.1, 2.5, .25, M.yellow, g.x + g.w / 2 + s * (g.w / 2 - .05), f + 1.25, zf, false)
      const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x2 = c.getContext('2d')
      x2.fillStyle = '#e5b52d'; x2.fillRect(0, 0, 512, 128); x2.fillStyle = '#111'; x2.font = '700 54px sans-serif'; x2.textAlign = 'center'; x2.fillText('STAFF ONLY', 256, 62); x2.font = '500 30px sans-serif'; x2.fillText('飼育員通路・関係者以外立入禁止', 256, 108)
      const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace
      const sg = add(new T.PlaneGeometry(2.4, .6), new T.MeshBasicMaterial({ map: t }), g.x + g.w / 2, f + 2.85, zf + (g.stair.side === 's' ? .12 : -.12), false)
      if (g.stair.side !== 's') sg.rotation.y = Math.PI
    }
  }
  mergeByMaterial(group)
  const moving = makeMovers(m, group, M, add, box, railing)
  return {
    group,
    // 屋上の機械は、屋上か外にいるときだけ描く。エスカレーターの段は上へ流れる
    update(vis, now) { for (const g of plants) g.visible = !vis || vis.outside; moving.tick(now) },
    // エレベーターのかごの高さと、扉（下の階・上の階）の開き具合
    lift(g, y, at) { moving.lift(g, y, at) },
    dispose() { group.removeFromParent(); group.traverse(o => { o.geometry?.dispose(); if (o.material?.map) o.material.map.dispose() }); for (const k in M) M[k].dispose() }
  }
}

// ---- エスカレーターとエレベーター ----
function treadTex() {
  // アルミの踏み板：細い溝が奥へ続き、手前と両わきに黄色の注意線
  const c = document.createElement('canvas'); c.width = 256; c.height = 64
  const g = c.getContext('2d'); g.fillStyle = '#7d8389'; g.fillRect(0, 0, 256, 64)
  for (let x = 0; x < 256; x += 6) { g.fillStyle = '#4b5055'; g.fillRect(x, 0, 2, 64); g.fillStyle = '#a7adb2'; g.fillRect(x + 3, 0, 1, 64) }
  g.fillStyle = '#e2b437'; g.fillRect(0, 0, 14, 64); g.fillRect(242, 0, 14, 64); g.fillRect(0, 58, 256, 6)
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8
  return t
}
function makeMovers(m, group, M, add, box, railing) {
  const steps = [], cars = new Map()
  // 暗いホールの中でも形が分かるよう、踏み板は少し自分で光らせる
  const tt = treadTex(), alu = new T.MeshStandardMaterial({ map: tt, roughness: .45, metalness: .5, emissive: 0xffffff, emissiveMap: tt, emissiveIntensity: .22 })
  const skirt = new T.MeshStandardMaterial({ color: 0xc7ccd0, roughness: .25, metalness: .9 })
  const black = new T.MeshStandardMaterial({ color: 0x15171a, roughness: .55 })
  const glass = new T.MeshPhysicalMaterial({ color: 0xcfe3ea, roughness: .04, transparent: true, opacity: .16, depthWrite: false, side: T.DoubleSide })
  const lamp = new T.MeshBasicMaterial({ color: new T.Color(1.5, 1.45, 1.35), toneMapped: false })
  const door = new T.MeshStandardMaterial({ color: 0xd6dade, roughness: .2, metalness: .9 })
  const tilt = (o, ang, sl) => { o.rotation.order = 'YZX'; o.rotation.y = -ang; o.rotation.z = sl; return o }
  for (const g of m.decks || []) if (g.esc && g.stair) {
    const s = g.stair, f = g.from || 0, alongX = s.side === 'e' || s.side === 'w', width = alongX ? g.d : g.w
    // 下の端 (ax,az) から上の端 (bx,bz)
    const ax = s.side === 'e' ? g.x + g.w : s.side === 'w' ? g.x : g.x + g.w / 2, az = s.side === 's' ? g.z + g.d : s.side === 'n' ? g.z : g.z + g.d / 2
    const bx = s.side === 'e' ? ax - s.len : s.side === 'w' ? ax + s.len : ax, bz = s.side === 's' ? az - s.len : s.side === 'n' ? az + s.len : az
    const ux = (bx - ax) / s.len, uz = (bz - az) / s.len, rise = g.h - f, n = Math.max(2, Math.ceil(rise / .2)), run = s.len / n
    const ang = Math.atan2(uz, ux), sl = Math.atan2(rise, s.len), slope = s.len / Math.cos(sl), mid = width - .5
    // 段（1本の形にまとめ、時間で1段ぶん上へずらして流す）
    const parts = []
    for (let k = 0; k < n - 1; k++) {
      const t = (k + .5) / n, y = f + rise * (k + 1) / n
      const tr = new T.BoxGeometry(run + .01, .06, mid); tr.rotateY(-ang); tr.translate(ax + ux * s.len * t, y - .03, az + uz * s.len * t); parts.push(tr)
      const ri = new T.BoxGeometry(.03, rise / n, mid); ri.rotateY(-ang); ri.translate(ax + ux * (s.len * t + run / 2), y - rise / n / 2, az + uz * (s.len * t + run / 2)); parts.push(ri)
    }
    const geo = mergeGeos(parts); const sm = add(geo, alu, 0, 0, 0, false)
    steps.push({ mesh: sm, dx: ux * run, dy: rise / n, dz: uz * run })
    // 両側：ステンレスのスカート、ガラスの欄干、黒い手すり。下と上の乗り口に、くし板と床の目印
    for (const sg of [-1, 1]) {
      const ox = alongX ? 0 : sg * (width / 2 - .12), oz = alongX ? sg * (width / 2 - .12) : 0
      const cx = (ax + bx) / 2 + ox, cz = (az + bz) / 2 + oz, cy = (f + g.h) / 2
      tilt(add(new T.BoxGeometry(slope, .55, .08), skirt, cx, cy + .05, cz, false), ang, sl)
      // スカートの上の明かりの線（段のふちを照らす）
      tilt(add(new T.BoxGeometry(slope, .025, .03), lamp, cx - (alongX ? 0 : sg * .05), cy + .34, cz - (alongX ? sg * .05 : 0), false), ang, sl)
      const gl = tilt(add(new T.PlaneGeometry(slope, .9), glass, cx, cy + .75, cz, false), ang, sl); gl.renderOrder = 3
      tilt(add(new T.BoxGeometry(slope + .6, .09, .12), black, cx, cy + 1.22, cz, false), ang, sl)
      // 外側の化粧板（斜めの帯）
      tilt(add(new T.BoxGeometry(slope, .9, .05), skirt, cx + (alongX ? 0 : sg * .1), cy - .55, cz + (alongX ? sg * .1 : 0), false), ang, sl)
      // 乗り口の手すりの曲がり（下と上）
      for (const [px, pz, py] of [[ax, az, f], [bx, bz, g.h]]) {
        const o = add(new T.TorusGeometry(.35, .05, 8, 16, Math.PI), black, px + ox - ux * (py === f ? .3 : -.3), py + .87, pz + oz - uz * (py === f ? .3 : -.3), false)
        o.rotation.y = -ang + Math.PI / 2 * (py === f ? 1 : -1)
      }
    }
    // 裏の斜めの板（ステンレス）
    tilt(add(new T.BoxGeometry(slope, .14, width), skirt, (ax + bx) / 2, (f + g.h) / 2 - .5, (az + bz) / 2, false), ang, sl)
    // くし板（乗り口の床）
    for (const [px, pz, py, d] of [[ax, az, f, 1], [bx, bz, g.h, -1]]) {
      const pl = new T.BoxGeometry(1.2, .03, mid); pl.rotateY(-ang); add(pl, alu, px - ux * .6 * d, py + .015, pz - uz * .6 * d, false)
      const ln = new T.BoxGeometry(.08, .012, mid); ln.rotateY(-ang); add(ln, M.yellow, px, py + .035, pz, false)
    }
    // 床下の明かり（裏の板にそって）
    for (let k = 1; k < 8; k++) { const t = k / 8; add(new T.BoxGeometry(.5, .02, .5), lamp, ax + ux * s.len * t, f + rise * t - .58, az + uz * s.len * t, false) }
  }
  // エレベーター：ガラスの昇降路、四隅のステンレスの柱、かご（床・天井の明かり・手すり）、下と上の階の扉
  for (const g of m.decks || []) if (g.lift) {
    const top = g.h + 3.2, cx = g.x + g.w / 2, cz = g.z + g.d / 2
    for (const [x, z] of [[g.x, g.z], [g.x + g.w, g.z], [g.x, g.z + g.d], [g.x + g.w, g.z + g.d]]) {
      box(.16, top, .16, skirt, x, top / 2, z, false)
      // 柱の内側の細い明かり（暗いホールで昇降路の形が見える）
      box(.03, top - .4, .03, lamp, x + (x > cx ? -.1 : .1), top / 2, z + (z > cz ? -.1 : .1), false)
    }
    // 1階の扉の上の案内板
    {
      const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x2 = c.getContext('2d')
      x2.fillStyle = '#10161b'; x2.fillRect(0, 0, 512, 128); x2.fillStyle = '#fff'; x2.font = '700 46px sans-serif'; x2.textAlign = 'center'; x2.fillText('▲ 屋上テラス  ROOF', 256, 60); x2.font = '500 28px sans-serif'; x2.fillStyle = '#9fd3e6'; x2.fillText('エレベーター  ELEVATOR', 256, 106)
      const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace
      const [fx0, fz0, fx1, fz1] = { n: [g.x, g.z, g.x + g.w, g.z], s: [g.x, g.z + g.d, g.x + g.w, g.z + g.d], w: [g.x, g.z, g.x, g.z + g.d], e: [g.x + g.w, g.z, g.x + g.w, g.z + g.d] }[g.lift.down]
      const out = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] }[g.lift.down]
      const sg = add(new T.PlaneGeometry(2.2, .55), new T.MeshBasicMaterial({ map: t, toneMapped: false }), (fx0 + fx1) / 2 + out[0] * .1, 3.05, (fz0 + fz1) / 2 + out[1] * .1, false)
      sg.rotation.y = Math.atan2(out[0], out[1])
    }
    box(g.w + .3, .3, g.d + .3, skirt, cx, top + .15, cz, false)
    box(g.w + .3, .12, g.d + .3, skirt, cx, .06, cz, false)
    // 面ごとのガラス：扉の穴を除く。face: 'n','s','e','w'
    const faces = { n: [g.x, g.z, g.x + g.w, g.z], s: [g.x, g.z + g.d, g.x + g.w, g.z + g.d], w: [g.x, g.z, g.x, g.z + g.d], e: [g.x + g.w, g.z, g.x + g.w, g.z + g.d] }
    const holes = { [g.lift.down]: [[1.2, 0, 2.5]] }; (holes[g.lift.up] ||= []).push([1.2, g.h, g.h + 2.5])
    const doorsAt = []
    for (const k in faces) {
      const [x0, z0, x1, z1] = faces[k], len = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(z1 - z0, x1 - x0)
      const quad = (u0, u1, y0, y1) => { if (u1 - u0 < .01 || y1 - y0 < .01) return; const o = add(new T.PlaneGeometry(u1 - u0, y1 - y0), glass, x0 + (x1 - x0) * (u0 + u1) / 2 / len, (y0 + y1) / 2, z0 + (z1 - z0) * (u0 + u1) / 2 / len, false); o.rotation.y = -ang; o.renderOrder = 3 }
      const hs = (holes[k] || []).sort((a, b) => a[1] - b[1]); let y = 0
      for (const [hw, y0, y1] of hs) {
        quad(0, len, y, y0); quad(0, len / 2 - hw, y0, y1); quad(len / 2 + hw, len, y0, y1); y = y1
        // 扉の枠と、2枚の引き戸（閉まっているとき）
        const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2
        for (const sg of [-1, 1]) box(.1, y1 - y0, .1, skirt, mx + Math.cos(ang) * sg * hw, (y0 + y1) / 2, mz + Math.sin(ang) * sg * hw, false)
        box(Math.abs(Math.cos(ang)) * 2 * hw + .1, .12, Math.abs(Math.sin(ang)) * 2 * hw + .1, skirt, mx, y1, mz)
        const leaves = [-1, 1].map(sg => { const o = new T.Mesh(new T.BoxGeometry(hw, y1 - y0 - .05, .04), door); o.rotation.y = -ang; group.add(o); return { o, sg } })
        doorsAt.push({ level: y0 > 1 ? 'top' : 'bottom', leaves, mx, mz, ang, hw, y0, y1 })
      }
      quad(0, len, y, top)
    }
    // かご
    const car = new T.Group()
    const fl = new T.Mesh(new T.BoxGeometry(g.w - .3, .12, g.d - .3), skirt); fl.position.y = -.06; car.add(fl)
    const cl = new T.Mesh(new T.BoxGeometry(g.w - .3, .08, g.d - .3), skirt); cl.position.y = 2.6; car.add(cl)
    const lp = new T.Mesh(new T.PlaneGeometry(g.w - 1.2, g.d - 1.2).rotateX(Math.PI / 2), lamp); lp.position.y = 2.55; car.add(lp)
    const light = new T.PointLight(0xfff0dc, 6, 7, 1.6); light.position.y = 2.2; car.add(light)
    car.position.set(cx, 0, cz); group.add(car)
    cars.set(g, { car, doorsAt })
  }
  const setDoors = (c, at, y) => {
    for (const d of c.doorsAt) {
      const open = d.level === at && Math.abs(y - (d.level === 'top' ? d.y0 : 0)) < .05 ? 1 : 0
      for (const { o, sg } of d.leaves) {
        const off = sg * (d.hw / 2 + open * (d.hw * .95))
        o.position.set(d.mx + Math.cos(d.ang) * off, (d.y0 + d.y1) / 2, d.mz + Math.sin(d.ang) * off)
      }
    }
  }
  for (const c of cars.values()) setDoors(c, 'bottom', 0)
  return {
    tick(now) { const p = ((now ?? performance.now() * .001) * .9) % 1; for (const st of steps) st.mesh.position.set(st.dx * p, st.dy * p, st.dz * p) },
    lift(g, y, at) { const c = cars.get(g); if (!c) return; c.car.position.y = y; setDoors(c, at, y) }
  }
}
function mergeGeos(list) {
  // 同じ材料の箱を1つの形にまとめる（位置・法線・UV）
  let n = 0, ni = 0; for (const g of list) { n += g.attributes.position.count; ni += g.index.count }
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = new Uint32Array(ni)
  let o = 0, oi = 0
  for (const g of list) {
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); uv.set(g.attributes.uv.array, o * 2)
    const a = g.index.array; for (let i = 0; i < a.length; i++) idx[oi + i] = a[i] + o
    o += g.attributes.position.count; oi += a.length; g.dispose()
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('normal', new T.BufferAttribute(nor, 3)); geo.setAttribute('uv', new T.BufferAttribute(uv, 2)); geo.setIndex(new T.BufferAttribute(idx, 1))
  return geo
}
