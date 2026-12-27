// 水槽の泡の装置：エアストーン（底の石から泡の柱）と、バブルカーテン（底のパイプから泡の幕）
// 泡は頂点シェーダーだけで上がる（毎フレームの計算なし）。ふちが光る小さな玉で描く
import * as T from '../three.js'
import { TIME } from './water.js'

const VS = `attribute vec4 seed; uniform float uTime, uH, uY0; varying float vA;
  void main(){
    float sp = .28 + seed.w * .22, k = fract(seed.z + uTime * sp / uH);
    vec3 p = vec3(seed.x, uY0 + k * uH, seed.y);
    float w = k * uH * .04 + .01;
    p.x += sin(uTime * (3.0 + seed.w * 4.0) + seed.z * 40.0) * w; p.z += cos(uTime * (2.6 + seed.w * 3.0) + seed.z * 31.0) * w;
    vA = smoothstep(0.0, .06, k) * (1.0 - smoothstep(.93, 1.0, k));
    vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
    gl_PointSize = (.006 + seed.w * seed.w * .016) * (1.0 + k * .6) * 900.0 / max(-mv.z, .2);
  }`
const FS = `varying float vA;
  void main(){ vec2 c = gl_PointCoord - .5; float r = length(c); if (r > .5) discard;
    float rim = smoothstep(.28, .45, r) * (1.0 - smoothstep(.45, .5, r)), hi = smoothstep(.16, .0, length(c - vec2(-.15, .15)));
    gl_FragColor = vec4(vec3(.9, .97, 1.0), (rim * .75 + hi * .9 + .05) * vA);
    #include <colorspace_fragment>
  }`

// o：水槽、box：水の範囲、side：壁の側（'n' 's' 'e' 'w'）、kind：1 エアストーン、2 バブルカーテン
export function makeBubbles(o, box, side, kind) {
  const grp = new T.Group(); grp.name = 'bubbles'
  const inset = .25, y0 = box.min.y + .05, H = box.max.y - y0 - .02
  const along = side === 'n' || side === 's'
  const a0 = along ? box.min.x + .3 : box.min.z + .3, a1 = along ? box.max.x - .3 : box.max.z - .3
  const back = side === 'n' ? box.min.z + inset : side === 's' ? box.max.z - inset : side === 'w' ? box.min.x + inset : box.max.x - inset
  const at = a => along ? [a, back] : [back, a]
  const S = []
  let sources = []
  if (kind === 2) {
    const n = Math.min(2400, Math.round((a1 - a0) * 90))
    for (let i = 0; i < n; i++) { const [x, z] = at(a0 + Math.random() * (a1 - a0)); S.push(x, z, Math.random(), Math.random()) }
  } else {
    const len = a1 - a0, count = Math.max(1, Math.min(4, Math.round(len / 2.5)))
    for (let j = 0; j < count; j++) sources.push(at(a0 + len * (j + .5) / count))
    for (const [x, z] of sources) for (let i = 0; i < 140; i++) { const r = Math.random() * .05, t = Math.random() * 6.283; S.push(x + Math.cos(t) * r, z + Math.sin(t) * r, Math.random(), Math.random()) }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(S.length / 4 * 3), 3))
  g.setAttribute('seed', new T.Float32BufferAttribute(S, 4))
  g.boundingSphere = new T.Sphere(new T.Vector3((box.min.x + box.max.x) / 2, (box.min.y + box.max.y) / 2, (box.min.z + box.max.z) / 2), box.max.distanceTo(box.min) / 2 + 1)
  const pts = new T.Points(g, new T.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, uniforms: { uTime: TIME, uH: { value: H }, uY0: { value: y0 } } }))
  pts.renderOrder = 2.8; grp.add(pts)
  // 装置そのもの：エアストーン（小さな灰色の石）か、底に沿った細いパイプ
  const mat = new T.MeshStandardMaterial({ color: '#5d6468', roughness: .85 })
  if (kind === 2) {
    const len = a1 - a0, pipe = new T.Mesh(new T.CylinderGeometry(.018, .018, len, 8), mat)
    const [x, z] = at((a0 + a1) / 2); pipe.position.set(x, y0 - .02, z); pipe.rotation.set(along ? 0 : Math.PI / 2, 0, along ? Math.PI / 2 : 0); grp.add(pipe)
  } else for (const [x, z] of sources) { const st = new T.Mesh(new T.CylinderGeometry(.04, .045, .05, 10), mat); st.position.set(x, y0 - .02, z); grp.add(st) }
  return { group: grp, dispose() { g.dispose(); pts.material.dispose(); mat.dispose(); grp.traverse(c => c.isMesh && c.geometry.dispose()); grp.removeFromParent() } }
}
