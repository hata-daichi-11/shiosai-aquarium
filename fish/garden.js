// 中庭：芝生と石畳の小道、噴水とクジラの像、本物の木（Poly Haven の CC0 スキャン）、ベンチ・街灯・パラソルのテラス席、旗飾り
// レストランの中（水槽に向いたテーブル席）とお土産屋さんの中（棚・ぬいぐるみの台・レジ）の家具も
// 置き場所と当たり判定は layout.js の gardenSpots
import * as T from '../three.js'
import * as L from '../layout.js'
import { GLTFLoader } from './lib/GLTFLoader.js'
import { TIME } from './water.js'
import { mergeByMaterial } from './merge.js'
import { creek } from './creek.js'

const DIR = new URL('../tank/models/props/', import.meta.url)
const loader = new GLTFLoader(), cache = {}, texs = {}
const lite = () => !!globalThis.shiosaiLite

// 部品の形と質感は、館を作り直しても使い回す（shared の印で、捨てないようにする）
function share(o) { o.userData.shared = true; return o }
export function loadProp(name) {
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
export function tex(name, rep, color = true) {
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


const lambert = c => new T.MeshStandardMaterial({ color: c, roughness: .75 })
function put(grp, geo, mat, x, y, z, ry = 0, shadow = true) { const o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = shadow; o.receiveShadow = true; grp.add(o); return o }
// 平らな面：寸法に合わせて質感を並べる
function flat(grp, mat, x0, z0, x1, z1, y, tile) {
  const w = x1 - x0, d = z1 - z0, g = new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2), uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / tile + x0 / tile, uv.getY(i) * d / tile - z1 / tile)
  const o = new T.Mesh(g, mat); o.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); o.receiveShadow = true; grp.add(o); return o
}
function sign(text, sub, w, h, fg = '#fff4e0', bg = null) {
  const c = document.createElement('canvas'); c.height = 192; c.width = Math.min(4096, Math.round(192 * w / h))
  const g = c.getContext('2d')
  if (bg) { g.fillStyle = bg; g.beginPath(); g.roundRect(0, 0, c.width, c.height, 40); g.fill() }
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'
  g.font = `600 ${c.height * .46}px "Helvetica Neue", Arial, sans-serif`; g.letterSpacing = `${c.height * .1}px`; g.fillText(text, c.width / 2, c.height * (sub ? .36 : .52)); g.letterSpacing = '0px'
  if (sub) { g.font = `500 ${c.height * .22}px sans-serif`; g.globalAlpha = .9; g.fillText(sub, c.width / 2, c.height * .78) }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8
  return new T.MeshStandardMaterial({ map: t, transparent: true, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .7, roughness: .6, side: T.DoubleSide })
}

// 噴水：石のふち、揺れる水面、まん中にクジラのブロンズ像、像のまわりから上がる水の弧（シェーダーで動かす）
function fountain(grp, g) {
  const R = g.r
  const stone = texMat('concrete_slab_wall', [6, 1], { color: 0xd8d2c6, roughness: .8 })
  const rim = new T.LatheGeometry([[R - .35, 0], [R + .05, 0], [R + .1, .45], [R + .02, .55], [R - .3, .55], [R - .35, .45], [R - .35, .1]].map(p => new T.Vector2(...p)), 64)
  put(grp, rim, stone, g.x, 0, g.z)
  put(grp, new T.CylinderGeometry(.9, 1.1, .7, 32), stone, g.x, .35, g.z)
  const water = new T.ShaderMaterial({
    uniforms: { uTime: TIME }, transparent: true,
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uTime; varying vec2 vP;
      void main(){ float r = length(vP); float w = sin(r * 9.0 - uTime * 3.2) * .5 + .5; w = pow(w, 6.0) * smoothstep(${(R - .35).toFixed(2)}, .9, r);
        float c = sin(vP.x * 3.1 + uTime * .9) * sin(vP.y * 2.7 - uTime * 1.1);
        vec3 col = mix(vec3(.10, .32, .40), vec3(.35, .66, .74), .5 + .25 * c) + vec3(.55, .62, .62) * w;
        gl_FragColor = vec4(col, .88); }`
  })
  const surf = put(grp, new T.CircleGeometry(R - .34, 64).rotateX(-Math.PI / 2), water, g.x, .4, g.z, 0, false); surf.geometry.rotateX(0)
  surf.material.vertexShader = 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'
  // 水の弧：8本の噴き出しから、粒が放物線を描いて池に落ちる
  const N = lite() ? 700 : 1800, pos = new Float32Array(N * 3), seed = new Float32Array(N)
  for (let i = 0; i < N; i++) seed[i] = Math.random()
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('aS', new T.BufferAttribute(seed, 1))
  geo.boundingSphere = new T.Sphere(new T.Vector3(0, 2, 0), R + 2)
  const jets = new T.Points(geo, new T.ShaderMaterial({
    uniforms: { uTime: TIME, uPx: { value: 900 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `uniform float uTime; uniform float uPx; attribute float aS; varying float vA;
      void main(){
        float k = floor(aS * 8.0), a = k / 8.0 * 6.2832 + .2, ph = fract(aS * 37.13 + uTime * .55);
        float sp = .92 + .16 * fract(aS * 91.7);
        vec3 dir = vec3(cos(a), 0.0, sin(a));
        vec3 p = dir * (.95 + ph * ${(R - 1.6).toFixed(2)} * sp) + vec3(0.0, .7 + ph * 2.6 * sp - ph * ph * 3.0 * sp, 0.0);
        p += vec3(fract(aS * 13.1) - .5, fract(aS * 7.7) - .5, fract(aS * 5.3) - .5) * .12 * (.3 + ph);
        vA = (1.0 - ph * .6) * step(.42, p.y);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(uPx * .045 / -mv.z, 1.0, 14.0);
      }`,
    fragmentShader: `varying float vA; void main(){ vec2 c = gl_PointCoord - .5; float d = dot(c, c); if (d > .25) discard; gl_FragColor = vec4(vec3(.8, .92, 1.0), vA * .55 * (1.0 - d * 4.0)); }`
  }))
  jets.position.set(g.x, 0, g.z); jets.frustumCulled = true; grp.add(jets)
  jets.onBeforeRender = (r) => { const v = new T.Vector2(); r.getDrawingBufferSize(v); jets.material.uniforms.uPx.value = v.y }
}

// パラソル：布は8枚の三角、縞の色ちがい
const PARASOL = [[0xf6efe1, 0x2a8fb8], [0xf6efe1, 0xe8784f], [0xf6efe1, 0x3aa37a], [0xf6efe1, 0xf0b63c]]
function parasol(grp, x, z, i) {
  const [c1, c2] = PARASOL[i % 4], R = 1.45, H = 2.45
  const pos = [], col = [], A = new T.Color(c1), B = new T.Color(c2)
  for (let k = 0; k < 8; k++) {
    const a0 = k / 8 * Math.PI * 2, a1 = (k + 1) / 8 * Math.PI * 2, c = k % 2 ? A : B
    pos.push(0, H + .35, 0, Math.cos(a0) * R, H, Math.sin(a0) * R, Math.cos(a1) * R, H, Math.sin(a1) * R)
    for (let j = 0; j < 3; j++) col.push(c.r, c.g, c.b)
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.computeVertexNormals()
  put(grp, g, new T.MeshStandardMaterial({ vertexColors: true, roughness: .85, side: T.DoubleSide }), x, 0, z)
  put(grp, new T.CylinderGeometry(.03, .03, H + .35, 8), lambert(0xd9d9d9), x, (H + .35) / 2, z, 0, false)
}

// 旗飾り：街灯から街灯へ、色とりどりの三角の旗
function bunting(grp, pts) {
  const pos = [], col = [], cols = [0xe8784f, 0xf0b63c, 0x3aa37a, 0x2a8fb8, 0xf6efe1, 0x8f6cc9].map(c => new T.Color(c))
  const line = []
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(4, Math.round(L / .55))
    const y = t => 3.55 - Math.sin(t * Math.PI) * .7
    for (let k = 0; k <= n; k++) line.push([ax + (bx - ax) * k / n, y(k / n), az + (bz - az) * k / n])
    for (let k = 0; k < n; k++) {
      const t0 = k / n + .08 / n, t1 = (k + 1) / n - .08 / n, tm = (t0 + t1) / 2
      const p0 = [ax + (bx - ax) * t0, y(t0), az + (bz - az) * t0], p1 = [ax + (bx - ax) * t1, y(t1), az + (bz - az) * t1], pm = [ax + (bx - ax) * tm, y(tm) - .34, az + (bz - az) * tm]
      pos.push(...p0, ...p1, ...pm); const c = cols[(i * 7 + k) % cols.length]; for (let j = 0; j < 3; j++) col.push(c.r, c.g, c.b)
    }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.computeVertexNormals()
  const o = put(grp, g, new T.MeshStandardMaterial({ vertexColors: true, roughness: .9, side: T.DoubleSide }), 0, 0, 0, 0, false)
  const lg = new T.BufferGeometry().setFromPoints(line.map(p => new T.Vector3(...p)))
  grp.add(new T.Line(lg, new T.LineBasicMaterial({ color: 0x444444 })))
  return o
}

// ぬいぐるみ：海の生き物の形を、丸い形の組み合わせで
function plush(grp, x, y, z, kind, s, ry) {
  const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s); grp.add(g)
  const add = (geo, c, px, py, pz, sx = 1, sy = 1, sz = 1) => { const o = new T.Mesh(geo, new T.MeshStandardMaterial({ color: c, roughness: .95 })); o.position.set(px, py, pz); o.scale.set(sx, sy, sz); o.castShadow = true; g.add(o) }
  const sph = new T.SphereGeometry(.5, 16, 12)
  if (kind === 0) { add(sph, 0x4f7fa8, 0, .2, 0, .5, .36, .3); add(sph, 0xe9eef2, 0, .15, .02, .44, .22, .26); add(new T.ConeGeometry(.12, .25, 8), 0x4f7fa8, -.3, .22, 0, 1, 1, .3) }
  else if (kind === 1) { add(sph, 0x8d9aa6, 0, .17, 0, .48, .3, .26); add(new T.ConeGeometry(.08, .16, 8), 0x8d9aa6, 0, .35, 0) }
  else if (kind === 2) { add(sph, 0xf2f2f2, 0, .18, 0, .3, .34, .28); add(sph, 0x222222, 0, .22, -.02, .3, .3, .22); add(sph, 0xf0a030, 0, .2, .14, .06, .04, .06) }
  else { add(sph, 0xf0a7b8, 0, .25, 0, .3, .22, .3); for (let k = 0; k < 5; k++) add(new T.CylinderGeometry(.015, .01, .3, 5), 0xf0a7b8, Math.cos(k * 1.26) * .08, .07, Math.sin(k * 1.26) * .08) }
}

export function gardenRoom(f, grp) {
  const spots = L.gardenSpots(f)
  const lawn = texMat('leafy_grass', [1, 1], { color: 0xb8d68a, roughness: 1 }), pave = texMat('concrete_pavers_02', [1, 1], { roughness: .85 })
  const edge = new T.MeshStandardMaterial({ color: 0xa29e94, roughness: .8 })
  for (const g of spots) {
    if (g.k === 'lawn') flat(grp, lawn, g.x0, g.z0, g.x1, g.z1, .012, 3)
    else if (g.k === 'path') {
      flat(grp, pave, g.x0, g.z0, g.x1, g.z1, .022, 2.5)
      for (const [a, b, c, e] of [[g.x0, g.z0, g.x1, g.z0], [g.x0, g.z1, g.x1, g.z1], [g.x0, g.z0, g.x0, g.z1], [g.x1, g.z0, g.x1, g.z1]])
        put(grp, new T.BoxGeometry(Math.max(c - a, .12), .06, Math.max(e - b, .12)), edge, (a + c) / 2, .03, (b + e) / 2, 0, false)
    } else if (g.k === 'plaza') {
      const c = new T.CircleGeometry(g.r, 64).rotateX(-Math.PI / 2), uv = c.attributes.uv
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * g.r * 2 / 2.5, uv.getY(i) * g.r * 2 / 2.5)
      put(grp, c, pave, g.x, .026, g.z, 0, false)
      put(grp, new T.RingGeometry(g.r - .08, g.r + .06, 64).rotateX(-Math.PI / 2), edge, g.x, .03, g.z, 0, false)
    } else if (g.k === 'fountain') fountain(grp, g)
    else if (g.k === 'counter') {
      const w = g.x1 - g.x0, d = g.z1 - g.z0, wood = texMat('wood_plank_wall', [w / 2, 1], { roughness: .6 })
      put(grp, new T.BoxGeometry(w, 1.0, d), wood, g.x, .5, g.z)
      put(grp, new T.BoxGeometry(w + .08, .05, d + .08), new T.MeshStandardMaterial({ color: 0xece6da, roughness: .35 }), g.x, 1.03, g.z)
      if (g.shop) put(grp, new T.BoxGeometry(.4, .25, .35), lambert(0x2c2f33), g.x + w / 2 - .5, 1.18, g.z, 0)
      else for (let k = 0; k < 3; k++) put(grp, new T.SphereGeometry(.16, 12, 8), new T.MeshStandardMaterial({ color: 0xfff0d0, emissive: 0xffc98a, emissiveIntensity: 2 }), g.x, 2.9, g.z0 + d * (k + .5) / 3, 0, false)
    } else if (g.k === 'island') {
      put(grp, new T.BoxGeometry(g.w, .8, g.d), texMat('wood_plank_wall', [1, 1], { roughness: .6 }), g.x, .4, g.z)
      for (let k = 0; k < 10; k++) plush(grp, g.x - g.w / 2 + .25 + (k % 5) * (g.w - .5) / 4, .8, g.z + (k < 5 ? -.3 : .3), k % 4, .7 + (k % 3) * .15, k * 1.3)
    } else if (g.k === 'shelf') {
      // 棚の中身：色とりどりの箱とぬいぐるみ（棚の板の高さに並べる）
      for (let r = 0; r < 3; r++) for (let k = 0; k < 2; k++) {
        const lx = Math.abs(Math.sin(g.rot)) > .5, off = (k - .5) * .22
        if ((r + k) % 2) put(grp, new T.BoxGeometry(.16, .2, .18), lambert([0x2a8fb8, 0xe8784f, 0xf0b63c, 0x3aa37a][(r * 2 + k) % 4]), g.x + (lx ? 0 : off), .24 + r * .5 * 1.45, g.z + (lx ? off : 0), 0, false)
        else plush(grp, g.x + (lx ? 0 : off), .15 + r * .5 * 1.45, g.z + (lx ? off : 0), (r + k) % 4, .5, g.rot)
      }
    }
  }
  // サインと、レストランの吊り下げの明かり
  if (!f.rest) put(grp, new T.PlaneGeometry(7, 1), sign('RESTAURANT', 'しおさい  水槽を見ながらランチ', 7, 1, '#ffffff', 'rgba(20,40,52,.85)'), 72, 4.25, -32.85, 0, false)
  if (!f.rest) put(grp, new T.PlaneGeometry(4.6, .9), sign('SHOP', 'おみやげ', 4.6, .9, '#ffffff', 'rgba(20,40,52,.85)'), 23, 3.35, -36.85, 0, false)
  const bulb = new T.MeshStandardMaterial({ color: 0xfff0d0, emissive: 0xffc98a, emissiveIntensity: 2.4 })
  for (const g of spots) if (g.k === 'table') {
    put(grp, new T.SphereGeometry(.14, 12, 8), bulb, g.x, 2.7, g.z, 0, false)
    put(grp, new T.CylinderGeometry(.005, .005, 2.2), lambert(0x222222), g.x, 3.8, g.z, 0, false)
  }
  // 芝生・小道・縁石・明かりなど、同じ材質の平らなものは1つにまとめて描く（部品の数がそのまま重さになる）
  mergeByMaterial(grp)
  // パラソル
  spots.filter(g => g.k === 'set').forEach((g, i) => parasol(grp, g.x, g.z, i))
  // 旗飾り：大通りの街灯をつなぐ
  bunting(grp, spots.filter(g => g.k === 'lamp').map(g => [g.x, g.z]))
  // 本物の木・ベンチ・街灯・テラス席・植木箱・テーブルといす・棚（同じ種類は1回でまとめて描く）
  const kinds = { tree: ['jacaranda_tree'], bench: ['modular_street_seating'], lamp: ['street_lamp_01'], set: ['outdoor_table_chair_set_01'], planter: ['planter_box_02'], table: ['round_wooden_table_02', 'painted_wooden_chair_02'], shelf: ['painted_wooden_shelves'], fountain: ['bronze_whale_statue'] }
  const by = {}
  for (const g of spots) for (const [i, k] of (kinds[g.k] || []).entries()) {
    if (k === 'painted_wooden_chair_02') { for (const s of [-1, 1]) (by[k] ||= []).push({ x: g.x + s * .5, z: g.z + .72, rot: Math.PI }) }
    else if (k === 'bronze_whale_statue') (by[k] ||= []).push({ x: g.x, z: g.z, h: 2.3, y: .7, rot: .6 })
    else if (k === 'painted_wooden_shelves') (by[k] ||= []).push({ ...g, h: 1.7 })
    else (by[k] ||= []).push(g)
  }
  let alive = true
  grp.userData.dispose = () => { alive = false }
  if (f.stream) try { creek(grp, f, spots, tex, loadProp, lite(), () => alive) } catch (e) { console.warn('小川を作れませんでした', e) }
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
          m.compose(new T.Vector3(g.x, (g.y || 0) - box.min.y * s + .01, g.z), q, new T.Vector3(s, s, s)); im.setMatrixAt(i, m)
        })
        im.castShadow = k !== 'street_lamp_01'; im.receiveShadow = true; im.frustumCulled = false
        grp.add(im)
      }
    }).catch(e => console.warn('中庭の部品を読めませんでした', k, e))
  }
}
