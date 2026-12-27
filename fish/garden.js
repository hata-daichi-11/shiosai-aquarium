// 中庭：芝生と石畳の小道、本物の木（Poly Haven の CC0 スキャン）、ベンチ・街灯・植木鉢、
// 北側にレストランと売店の建物（中には入れない。ガラス越しに、明かりのついた店内が見える）
// 置き場所と当たり判定は layout.js の gardenSpots
import * as T from '../three.js'
import * as L from '../layout.js'
import { GLTFLoader } from './lib/GLTFLoader.js'

const DIR = new URL('../tank/models/props/', import.meta.url)
const loader = new GLTFLoader(), cache = {}, texs = {}
const lite = () => !!globalThis.shiosaiLite

// 部品の形と質感は、館を作り直しても使い回す（shared の印で、捨てないようにする）
function share(o) { o.userData.shared = true; return o }
function loadProp(name) {
  return cache[name] ||= (async () => {
    const url = new URL(name + '.glb', DIR).href
    let buf
    try { const r = await fetch(url); if (!r.ok) throw 0; buf = await r.arrayBuffer() }
    catch { const r = await fetch(url + '.json'); const s = atob(await r.json()), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); buf = u.buffer }
    const g = await new Promise((res, rej) => loader.parse(buf, '', res, rej))
    g.scene.updateMatrixWorld(true)
    const parts = [], box = new T.Box3()
    g.scene.traverse(o => {
      if (!o.isMesh) return
      const geo = share(o.geometry.clone().applyMatrix4(o.matrixWorld)), mat = share(o.material)
      // 葉は半透明ではなく「切り抜き」にする（重なりの順番で、ちらつかないように）
      if (mat.transparent && /leaves|leaf/i.test(mat.name)) { mat.transparent = false; mat.alphaTest = .45; mat.side = T.DoubleSide; mat.depthWrite = true }
      if (/glass/i.test(mat.name)) { mat.emissive = new T.Color(0xffd9a0); mat.emissiveIntensity = 1.2 }
      geo.computeBoundingBox(); box.union(geo.boundingBox)
      parts.push({ geo, mat })
    })
    return { parts, box }
  })()
}
function tex(name, rep, color = true) {
  const k = name + rep
  if (texs[k]) return texs[k]
  const t = new T.TextureLoader().load(new URL(name + '.jpg', DIR).href)
  t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep[0], rep[1]); t.anisotropy = 8
  if (color) t.colorSpace = T.SRGBColorSpace
  return texs[k] = t
}
function texMat(name, rep, o = {}) {
  return new T.MeshStandardMaterial({ map: tex(name + '_col', rep), normalMap: tex(name + '_nrm', rep, false), roughness: .9, ...o })
}
function sign(text, sub, w, h, fg = '#fff1d8') {
  const c = document.createElement('canvas'); c.height = 192; c.width = Math.min(4096, Math.round(192 * w / h))
  const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height)
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'
  g.font = `600 ${c.height * .5}px "Helvetica Neue", Arial, sans-serif`; g.letterSpacing = `${c.height * .12}px`; g.fillText(text, c.width / 2, c.height * (sub ? .36 : .52)); g.letterSpacing = '0px'
  if (sub) { g.font = `500 ${c.height * .24}px sans-serif`; g.globalAlpha = .9; g.fillText(sub, c.width / 2, c.height * .8) }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8
  return new T.MeshStandardMaterial({ map: t, transparent: true, emissive: 0xffd9a8, emissiveMap: t, emissiveIntensity: .9, roughness: .6 })
}

// 店の建物：コンクリートの壁、南面は大きなガラス（木の縦枠）、上に木の帯と看板、張り出した屋根
function store(grp, x, z, w, d, title, sub, kind) {
  const H = 4.2, wall = texMat('concrete_slab_wall', [w / 4, H / 4], { roughness: .85 }), wood = texMat('wood_plank_wall', [w / 3, 1], { roughness: .7 })
  const add = (g, m, px, py, pz) => { const o = new T.Mesh(g, m); o.position.set(px, py, pz); o.castShadow = o.receiveShadow = true; grp.add(o); return o }
  const z0 = z - d / 2, z1 = z + d / 2
  add(new T.BoxGeometry(w + .4, .2, d + .4), new T.MeshStandardMaterial({ color: 0x8a8f92, roughness: .9 }), x, .1, z)
  add(new T.BoxGeometry(w, H, .3), wall, x, H / 2, z0 + .15)
  for (const s of [-1, 1]) add(new T.BoxGeometry(.3, H, d), texMat('concrete_slab_wall', [d / 4, H / 4], { roughness: .85 }), x + s * (w / 2 - .15), H / 2, z)
  // 店の中：暖かい色の奥の壁、カウンター、吊り下げの明かり、テーブル
  add(new T.PlaneGeometry(w - .6, H - .3), new T.MeshStandardMaterial({ color: 0x5a4632, emissive: 0xffb877, emissiveIntensity: .32, roughness: .9 }), x, H / 2, z0 + .32)
  add(new T.BoxGeometry(w * .45, 1.05, .7), new T.MeshStandardMaterial({ color: 0x3b2d22, roughness: .6 }), x - w * .18, .72, z0 + 1.4)
  add(new T.BoxGeometry(w * .45, .05, .8), new T.MeshStandardMaterial({ color: 0xd9cdb8, roughness: .4 }), x - w * .18, 1.27, z0 + 1.4)
  add(new T.PlaneGeometry(w - .6, d - .6).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: 0x6d5a45, roughness: .55 }), x, .205, z)
  const bulbs = []
  for (let i = 0; i < Math.floor(w / 2.2); i++) { const g = new T.SphereGeometry(.16, 12, 8); g.translate(x - w / 2 + 1.2 + i * 2.2, 2.75, z + (i % 2 ? .4 : -.6)); bulbs.push(g); const c = new T.CylinderGeometry(.006, .006, 1.2); c.translate(x - w / 2 + 1.2 + i * 2.2, 3.4, z + (i % 2 ? .4 : -.6)); bulbs.push(c) }
  for (const g of bulbs) add(g, new T.MeshStandardMaterial({ color: 0xfff0d0, emissive: 0xffc98a, emissiveIntensity: 2.2 }), 0, 0, 0)
  if (kind === 'shop') for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) add(new T.BoxGeometry(w * .18, .3, .35), new T.MeshStandardMaterial({ color: [0x3f8fc9, 0xf2b84b, 0xe56b6f, 0x7fc8a9][(i + j) % 4], roughness: .7 }), x - w * .3 + i * w * .3, .6 + j * .55, z0 + .6)
  // 南面のガラスと木の縦枠
  const glass = new T.MeshPhysicalMaterial({ color: 0x9fb4bd, roughness: .04, metalness: .1, transparent: true, opacity: .26, depthWrite: false, side: T.DoubleSide, envMapIntensity: 1.4 })
  const gl = add(new T.PlaneGeometry(w - .3, 3.3), glass, x, .2 + 1.65, z1 - .05); gl.renderOrder = 3; gl.castShadow = false
  const frame = new T.MeshStandardMaterial({ color: 0x4a3626, roughness: .6 })
  for (let u = -w / 2 + .15; u <= w / 2 - .1; u += (w - .3) / Math.round(w / 2.2)) add(new T.BoxGeometry(.09, 3.3, .14), frame, x + u, 1.85, z1 - .05)
  add(new T.BoxGeometry(w, .14, .18), frame, x, 3.56, z1 - .05)
  add(new T.BoxGeometry(w, .1, .2), frame, x, .25, z1 - .05)
  // 木の帯と看板
  add(new T.BoxGeometry(w + .2, .75, .25), wood, x, 3.98, z1 - .02)
  const sw = Math.min(w * .8, 9), sg = add(new T.PlaneGeometry(sw, .7), sign(title, sub, sw, .7), x, 3.98, z1 + .14); sg.castShadow = false
  // 屋根：南へ張り出す
  add(new T.BoxGeometry(w + 1, .32, d + 1.8), new T.MeshStandardMaterial({ color: 0x3e4447, roughness: .8 }), x, H + .52, z + .7)
  add(new T.BoxGeometry(w + 1, .04, 1.5), new T.MeshStandardMaterial({ color: 0x6b5038, roughness: .7 }), x, H + .34, z1 + .8)
  // 軒下の明かり
  for (let u = -w / 2 + 1; u < w / 2; u += 3) add(new T.CylinderGeometry(.09, .09, .03, 16), new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffe2b8, emissiveIntensity: 2 }), x + u, H + .31, z1 + .9)
}

export function gardenRoom(f, grp) {
  const W = f.w, D = f.d, X = f.x, Z = f.z
  // 芝生
  const lawn = new T.Mesh(new T.PlaneGeometry(W, D).rotateX(-Math.PI / 2), texMat('leafy_grass', [W / 3, D / 3], { color: 0xb8d68a, roughness: 1 }))
  lawn.position.set(X + W / 2, .012, Z + D / 2); lawn.receiveShadow = true; grp.add(lawn)
  // 石畳の小道（東西の大通りと、北の出入口から南へ2本）と、テラス
  const pave = texMat('concrete_pavers_02', [1, 1], { roughness: .85 }), edge = new T.MeshStandardMaterial({ color: 0x9a9890, roughness: .8 })
  const path = (u0, v0, u1, v1) => {
    const w = u1 - u0, d = v1 - v0, g = new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2), uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 2.5, uv.getY(i) * d / 2.5)
    const m = new T.Mesh(g, pave); m.position.set(X + (u0 + u1) / 2, .022, Z + (v0 + v1) / 2); m.receiveShadow = true; grp.add(m)
    // ふちの石
    for (const [a, b, c, e] of [[u0, v0, u1, v0], [u0, v1, u1, v1], [u0, v0, u0, v1], [u1, v0, u1, v1]]) {
      const lx = Math.abs(c - a), lz = Math.abs(e - b), k = new T.Mesh(new T.BoxGeometry(Math.max(lx, .12), .07, Math.max(lz, .12)), edge)
      k.position.set(X + (a + c) / 2, .035, Z + (b + e) / 2); grp.add(k)
    }
  }
  path(0, 9.2, W, 11.8); path(9, 0, 13, 9.2); path(9, 11.8, 13, D); path(50, 0, 54, 9.2); path(50, 11.8, 54, D)
  path(55, 9.2, 79, D - .3); path(15, 7, 27, 9.2); path(55, 9.2, 79, 9.2 + .01)
  for (const g of L.gardenSpots(f)) if (g.k === 'restaurant') store(grp, g.x, g.z, g.w, g.d, 'RESTAURANT', 'しおさい  シーフードレストラン', 'restaurant')
    else if (g.k === 'shop') store(grp, g.x, g.z, g.w, g.d, 'SHOP', 'おみやげ', 'shop')
  // 本物の木・ベンチ・街灯・テーブル・植木鉢（同じ種類は1回でまとめて描く）
  const kinds = { jacaranda: 'jacaranda_tree', island: 'jacaranda_tree', bench: 'modular_street_seating', lamp: 'street_lamp_01', picnic: 'wooden_picnic_table', planter: 'planter_box_02' }
  const by = {}
  for (const g of L.gardenSpots(f)) if (kinds[g.k]) (by[kinds[g.k]] ||= []).push(g)
  let alive = true
  grp.userData.dispose = () => { alive = false }
  for (const [k, list] of Object.entries(by)) {
    if (lite() && k === 'jacaranda_tree') list.length = 3
    loadProp(k).then(({ parts, box }) => {
      if (!alive) return
      const ht = box.max.y - box.min.y, m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler()
      for (const { geo, mat } of parts) {
        const im = new T.InstancedMesh(geo, mat, list.length); share(im)
        list.forEach((g, i) => {
          const s = g.h ? g.h / ht : 1
          e.set(0, g.rot ?? (i * 2.39), 0); q.setFromEuler(e)
          m.compose(new T.Vector3(g.x, -box.min.y * s + .01, g.z), q, new T.Vector3(s, s, s)); im.setMatrixAt(i, m)
        })
        im.castShadow = k !== 'street_lamp_01'; im.receiveShadow = true; im.frustumCulled = false
        grp.add(im)
      }
    }).catch(e => console.warn('中庭の部品を読めませんでした', k, e))
  }
}
