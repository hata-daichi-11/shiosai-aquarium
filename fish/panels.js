// 解説パネル：水槽の窓の前の斜めの解説台、プールの手すりの前の解説台、骨格標本の解説台と壁の大きな案内板
// 文字の絵は、近づいたパネルの分だけ作り、離れたら捨てる（スマホのメモリを使いすぎないように）
import * as T from '../three.js'
import * as L from '../layout.js'
import { Kit } from './backyard.js'
import { drawPanel, tankPanel, mammalPanel, bonePanel } from './info.js'

const NEAR = 16, FAR = 26, SHOW = 45
const OUT = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }
const OPP = { n: 's', s: 'n', e: 'w', w: 'e' }

// 置き場所を決める（ここは描画なしで、テストからも呼べる）
export function panelSpots(m, info) {
  const out = []
  const staff = (m.features || []).filter(f => f.type === 'yard' || f.type === 'plant')
  const isStaff = (x, z) => staff.some(f => x >= f.x && x < f.x + f.w && z >= f.z && z < f.z + f.d)
  const ok = (x, z, r) => L.canWalk(m, x, z, r) && !isStaff(x, z) && Math.abs(L.levelAt(m, x, z, 0)) < .05
  for (const o of m.items) {
    if (o.kind === 'tank') {
      const t = info.tank(o); if (!t || !t.keys.length) continue
      const side = OPP[L.wallSide(m, o)] || 's', [nx, nz] = OUT[side]
      const along = side === 'n' || side === 's', len = along ? o.w : o.d
      const big = len >= 9 || o.h >= 4
      const solo = t.keys.length === 1 && mammalPanel(t.keys[0])
      if (solo) {
        // 海獣1種の水槽：写真の大きな解説台
        const a = Math.min(len / 2, 1.6), x = along ? o.x + a : (side === 'e' ? o.x + o.w : o.x) + nx * .62, z = along ? (side === 's' ? o.z + o.d : o.z) + nz * .62 : o.z + a
        if (ok(x, z, .12)) out.push({ x, z, nx, nz, w: 1.3, h: .8125, y: .98, tilt: .55, stand: .8, data: solo, key: 'tank:' + o.id })
        continue
      }
      if (big) {
        // 大水槽：窓の端に、黒い柱（写真のカードが縦に並ぶ）
        const data = tankPanel(t.name, t.keys, 'column', 5); if (!data) continue
        const a = Math.min(len / 2, .7), x = along ? o.x + a : (side === 'e' ? o.x + o.w : o.x) + nx * .5, z = along ? (side === 's' ? o.z + o.d : o.z) + nz * .5 : o.z + a
        const h = .45 + data.cards.length * .42
        if (ok(x, z, .2)) out.push({ x, z, nx, nz, w: .72, h, y: .3 + h / 2, tilt: 0, stand: .3, col: 1, data, key: 'tank:' + o.id })
        continue
      }
      // ふつうの水槽：窓の下の解説の帯（見出しと、写真のカードが横に並ぶ）
      const n = Math.max(1, Math.min(5, Math.floor((len - .2) / .5)))
      const data = tankPanel(t.name, t.keys, 'strip', n); if (!data) continue
      const w = .5 * data.cards.length + .14, h = .78, tilt = .88
      const a = Math.min(len / 2, w / 2 + .15)
      const x = along ? o.x + a : (side === 'e' ? o.x + o.w : o.x) + nx * .62
      const z = along ? (side === 's' ? o.z + o.d : o.z) + nz * .62 : o.z + a
      if (!ok(x, z, .12)) continue
      out.push({ x, z, nx, nz, w, h, y: .6 + h / 2 * Math.cos(tilt), tilt, stand: .62, data, key: 'tank:' + o.id })
    }
    if (o.kind === 'pool') {
      const key = info.pool(o); const data = mammalPanel(key); if (!data) continue
      const sides = ['s', 'n', 'e', 'w'].sort((p, q) => ((q === 'n' || q === 's') ? o.w : o.d) - ((p === 'n' || p === 's') ? o.w : o.d))
      for (const side of sides) {
        const [nx, nz] = OUT[side]
        const x = side === 'e' ? o.x + o.w + 1.1 : side === 'w' ? o.x - 1.1 : o.x + o.w / 2 + 2.2
        const z = side === 's' ? o.z + o.d + 1.1 : side === 'n' ? o.z - 1.1 : o.z + o.d / 2 + 2.2
        if (!ok(x, z, .3)) continue
        out.push({ x, z, nx, nz, w: 1.3, h: .8125, y: 1.12, tilt: .5, stand: 1, data, key: 'pool:' + o.id, back: 1 })
        break
      }
    }
  }
  // 骨格標本：台の前（北側）に解説台、吊るしたクジラはベンチの向こうに、南の壁に大きな案内板
  for (const f of m.features || []) {
    if (f.type !== 'bones') continue
    for (const b of L.boneSpots(f)) {
      const data = bonePanel(b.k); if (!data) continue
      if (b.hang) out.push({ x: b.x + 4, z: b.z + 7.5, nx: 0, nz: 1, w: 1.3, h: .8125, y: 1.1, tilt: .45, stand: 1, data, key: 'bone:' + b.k, back: 1, flip: 1 })
      else out.push({ x: b.x + b.w / 2 - .7, z: b.z - b.d / 2 - .55, nx: 0, nz: -1, w: .9, h: .5625, y: .9, tilt: .62, stand: .74, data, key: 'bone:' + b.k })
    }
    const sp = L.boneSpots(f).filter(b => !b.hang), cx = (sp[0].x - sp[0].w / 2 + sp.at(-1).x + sp.at(-1).w / 2) / 2
    out.push({ x: cx, z: f.z + f.d - .22, nx: 0, nz: -1, w: 4, h: 2.5, y: 3.1, tilt: 0, stand: 0, wall: 1, key: 'bone:title',
      data: { title: '海の哺乳類の骨', sub: 'Skeletons of marine mammals', accent: '#e8c17a',
        rows: [['ここでは', 'クジラ・イルカ・アシカの全身の骨を見くらべられます。どれも祖先は陸を歩いていた動物です。'],
          ['くらべよう', 'クジラとイルカは後ろあしがなくなり、骨盤の小さな骨だけが残りました。アシカは4本のあしの骨がそろっています。'],
          ['見上げよう', '頭の上には、地球でいちばん大きな動物、シロナガスクジラの骨格があります。']] } })
  }
  return out
}

export function makePanels(m, info) {
  const spots = panelSpots(m, info)
  if (!spots.length) return null
  const lite = !!globalThis.shiosaiLite
  const grp = new T.Group(); grp.name = 'panels'
  const kit = new Kit()
  const steel = new T.MeshStandardMaterial({ color: 0x2a3138, roughness: .4, metalness: .6 })
  const blank = new T.MeshBasicMaterial({ color: 0x0d1b2a })
  const geos = new Map(), faces = []
  for (const p of spots) {
    const ry = Math.atan2(p.nx, p.nz)
    const holder = new T.Group(); holder.position.set(p.x, p.y, p.z); holder.rotation.y = ry
    // 台（斜めの板と支柱）。壁の案内板は薄い枠だけ
    const frame = new T.Object3D(); frame.position.copy(holder.position); frame.rotation.y = ry
    if (p.stand) {
      const dep = p.col ? .16 : .05, b = new T.BoxGeometry(p.w + .08, p.h + .08, dep); b.translate(0, 0, -dep / 2 - .005); b.rotateX(-p.tilt); b.applyMatrix4(holderMatrix(p, ry)); kit.add(steel, b)
      const post = new T.BoxGeometry(Math.min(.5, p.w * .4), p.stand, .12); post.translate(0, p.stand / 2, p.back ? -.12 : -.06)
      post.applyMatrix4(new T.Matrix4().makeRotationY(ry).setPosition(p.x, 0, p.z)); kit.add(steel, post)
    } else {
      const b = new T.BoxGeometry(p.w + .1, p.h + .1, .04); b.translate(0, 0, -.025); b.applyMatrix4(holderMatrix(p, ry)); kit.add(steel, b)
    }
    const gk = p.w + 'x' + p.h
    if (!geos.has(gk)) geos.set(gk, new T.PlaneGeometry(p.w, p.h))
    const face = new T.Mesh(geos.get(gk), blank); face.rotation.x = -p.tilt; face.position.z = .004
    holder.add(face); grp.add(holder)
    faces.push({ p, face, holder, tex: null, mat: null })
  }
  kit.build(grp)
  const cam = new T.Vector3()
  let budget = 0
  return {
    group: grp, count: spots.length,
    update(camera) {
      if (!camera) return
      camera.getWorldPosition(cam)
      budget = 2                                       // 1コマに作る文字の絵は2枚まで
      for (const f of faces) {
        const d = Math.hypot(cam.x - f.p.x, cam.z - f.p.z), dy = Math.abs(cam.y - f.p.y)
        f.holder.visible = d < SHOW && dy < 12
        if (d < NEAR && dy < 8 && !f.tex && budget > 0) {
          budget--
          // 文字の細かさ：横長の帯は幅を、縦長の柱は高さを基準に
          const c = document.createElement('canvas'), px = (lite ? 640 : 1100) * (f.p.data.style === 'strip' ? Math.min(1.6, f.p.w / 1.2) : 1)
          if (f.p.h > f.p.w) { c.height = Math.round(px * 1.6); c.width = Math.round(c.height * f.p.w / f.p.h) } else { c.width = Math.round(px); c.height = Math.round(c.width * f.p.h / f.p.w) }
          const wait = drawPanel(c, f.p.data)
          f.tex = new T.CanvasTexture(c); f.tex.colorSpace = T.SRGBColorSpace; f.tex.anisotropy = 4
          // 写真が読めたら描き直す
          const tex = f.tex
          for (const im of new Set(wait)) im.addEventListener('load', () => { if (f.tex === tex) { drawPanel(c, f.p.data); tex.needsUpdate = true } }, { once: true })
          f.mat = new T.MeshBasicMaterial({ map: f.tex, toneMapped: false }); f.face.material = f.mat
        } else if (f.tex && (d > FAR || dy > 12)) {
          f.face.material = blank; f.mat.dispose(); f.tex.dispose(); f.tex = f.mat = null
        }
      }
    },
    dispose() {
      for (const f of faces) if (f.tex) { f.tex.dispose(); f.mat.dispose() }
      for (const g of geos.values()) g.dispose()
      grp.traverse(o => { if (o.isMesh && o.geometry && !geos.has(o.geometry)) o.geometry.dispose() })
      steel.dispose(); blank.dispose(); grp.removeFromParent()
    }
  }
}
function holderMatrix(p, ry) { return new T.Matrix4().makeRotationY(ry).setPosition(p.x, p.y, p.z) }
