// 休憩所の渓流：掘り下げた川床（石の質感と水中のゆらめく光）、流れる水面、上流の小さな滝（水の幕・白い泡・しぶき）、
// 水ぎわのヨシ、岸のシダと苔むした岩（Poly Haven の CC0 スキャンを1つずつに分けて使う）
// 形は layout.js の creekFrame / creekOutline と同じ線から作るので、地面の穴とぴったり合う
import * as T from '../three.js'
import * as L from '../layout.js'
import { TIME } from './water.js'

const WY = -.24   // 水面の高さ
// 川の横断面（岸の外 → 中央）：[水面の幅からの距離, 高さ]。外側の端が地面（y=0）
const PROF = hw => [[hw + .6, 0], [hw + .28, -.12], [hw, -.34], [hw * .55, -.5], [0, -.56]]
export const NOISE = `
  float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }`

// 面の向きをそろえる：三角形の多くが下を向いていたら、並び順を逆にして上向きにする
function faceUp(g) {
  const p = g.attributes.position, I = g.index.array; let up = 0
  for (let t = 0; t < I.length; t += 3) { const a = I[t], b = I[t + 1], c = I[t + 2]; up += (p.getZ(b) - p.getZ(a)) * (p.getX(c) - p.getX(a)) - (p.getX(b) - p.getX(a)) * (p.getZ(c) - p.getZ(a)) }
  if (up < 0) { const J = I.slice(); for (let t = 0; t < J.length; t += 3) { const k = J[t + 1]; J[t + 1] = J[t + 2]; J[t + 2] = k } g.setIndex([...J]) }
  return g
}
// 川床と岸：中心線に沿った帯。下流の端は半円の淵
function bedGeometry(F) {
  const P = [], UV = [], C = [], I = [], prof = f => { const p = PROF(f.hw); return [...p.map(([d, y]) => [-d, y]), ...p.slice(0, -1).reverse().map(([d, y]) => [d, y])] }
  const cols = prof(F[0]).length
  let s = 0
  F.forEach((f, i) => {
    if (i) s += Math.hypot(f.x - F[i - 1].x, f.z - F[i - 1].z)
    for (const [d, y] of prof(f)) { P.push(f.x + f.nx * d, y, f.z + f.nz * d); UV.push(s / 1.6, d / 1.6); const wet = y < WY + .02 ? .62 : y < -.1 ? .8 : 1; C.push(wet, wet, wet * .96) }
  })
  for (let i = 0; i < F.length - 1; i++) for (let j = 0; j < cols - 1; j++) { const a = i * cols + j, b = a + cols; I.push(a, b, a + 1, b, b + 1, a + 1) }
  // 淵：最後の点のまわりの半円。同じ横断面を、角度ごとに回す
  const e = F[F.length - 1], half = PROF(e.hw).reverse(), base = P.length / 3   // 中央 → 外
  P.push(e.x, half[0][1], e.z); UV.push(s / 1.6, 0); C.push(.62, .62, .6)
  const ring = half.length - 1, N = 10
  for (let k = 0; k <= N; k++) {
    const a = Math.PI * k / N, c = Math.cos(a), sn = Math.sin(a), dx = e.nx * c + e.tx * sn, dz = e.nz * c + e.tz * sn
    for (let r = 1; r <= ring; r++) { const [d, y] = half[r]; P.push(e.x + dx * d, y, e.z + dz * d); UV.push((s + sn * d) / 1.6, c * d / 1.6); const wet = y < WY + .02 ? .62 : y < -.1 ? .8 : 1; C.push(wet, wet, wet * .96) }
  }
  for (let k = 0; k < N; k++) {
    const r0 = base + 1 + k * ring, r1 = r0 + ring
    I.push(base, r1, r0)
    for (let r = 0; r < ring - 1; r++) I.push(r0 + r, r1 + r, r0 + r + 1, r1 + r, r1 + r + 1, r0 + r + 1)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(UV, 2)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3))
  g.setIndex(I); faceUp(g); g.computeVertexNormals(); return g
}
// 水面：横断面で水面の高さに来る幅（岸の斜面に少しかかる）。aF = (流れに沿った距離, 横の距離, 岸までの近さ 0〜1, 下流の淵 0/1)
function waterGeometry(F) {
  const P = [], A = [], T2 = [], I = [], cols = 7
  let s = 0
  F.forEach((f, i) => {
    if (i) s += Math.hypot(f.x - F[i - 1].x, f.z - F[i - 1].z)
    const w = f.hw + .13
    for (let j = 0; j < cols; j++) { const t = j / (cols - 1) * 2 - 1, d = t * w; P.push(f.x + f.nx * d, WY, f.z + f.nz * d); A.push(s, d, Math.abs(t), 0); T2.push(f.tx, f.tz) }
  })
  for (let i = 0; i < F.length - 1; i++) for (let j = 0; j < cols - 1; j++) { const a = i * cols + j, b = a + cols; I.push(a, b, a + 1, b, b + 1, a + 1) }
  const e = F[F.length - 1], w = e.hw + .13, base = P.length / 3, N = 12
  P.push(e.x, WY, e.z); A.push(s, 0, 0, 1); T2.push(e.tx, e.tz)
  for (let k = 0; k <= N; k++) {
    const a = Math.PI * k / N, c = Math.cos(a), sn = Math.sin(a)
    for (const r of [.5, 1]) { P.push(e.x + (e.nx * c + e.tx * sn) * w * r, WY, e.z + (e.nz * c + e.tz * sn) * w * r); A.push(s + sn * w * r, c * w * r, r, 1); T2.push(e.tx, e.tz) }
  }
  for (let k = 0; k < N; k++) { const a = base + 1 + k * 2, b = a + 2; I.push(base, b, a, a, b, a + 1, b, b + 1, a + 1) }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('aF', new T.Float32BufferAttribute(A, 4)); g.setAttribute('aT', new T.Float32BufferAttribute(T2, 2))
  g.setIndex(I); return faceUp(g)
}
export const waterMat = () => new T.ShaderMaterial({
  uniforms: { uTime: TIME }, transparent: true, depthWrite: false,
  vertexShader: `attribute vec4 aF; attribute vec2 aT; varying vec4 vF; varying vec2 vT; varying vec3 vW;
    void main(){ vF = aF; vT = aT; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `uniform float uTime; varying vec4 vF; varying vec2 vT; varying vec3 vW;
    ${NOISE}
    float H(vec2 p){ float pool = vF.w; float sp = mix(1.0, .25, pool);
      return vn(vec2(p.x * 1.7 - uTime * 1.5 * sp, p.y * 2.4)) * .55 + vn(vec2(p.x * 4.1 - uTime * 2.6 * sp, p.y * 5.3 + 3.0)) * .28 + vn(vec2(p.x * .8 - uTime * .8 * sp, p.y * 1.1 + 7.0)) * .4; }
    void main(){
      vec2 p = vF.xy; float e = .04, h = H(p), hx = H(p + vec2(e, 0.0)) - h, hz = H(p + vec2(0.0, e)) - h;
      vec3 tan3 = vec3(vT.x, 0.0, vT.y), nor3 = vec3(-vT.y, 0.0, vT.x);
      vec3 N = normalize(vec3(0.0, 1.0, 0.0) - 1.6 * (hx / e * tan3 + hz / e * nor3) * .12);
      vec3 V = normalize(cameraPosition - vW);
      float fr = .02 + .98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
      vec3 r = reflect(-V, N);
      // 映り込み：岸の緑と建物の壁で、空はほとんど映らない（低い角度ほど暗い緑灰色、上を向くほど空の色）
      vec3 sky = mix(vec3(.10, .14, .12), vec3(.42, .55, .66), smoothstep(.15, .85, r.y));
      // 澄んだ水：浅い岸ぎわはほぼ透明、まん中と淵は緑がかって深い色
      float edge = vF.z, deep = (1.0 - edge * edge) * (1.0 + vF.w * .6);
      vec3 body = mix(vec3(.16, .26, .20), vec3(.04, .12, .11), deep);
      vec3 col = mix(body, sky, fr * .85);
      vec3 Ls = normalize(vec3(.35, .8, .45)), hv = normalize(Ls + V);
      col += vec3(1.0, .97, .9) * pow(max(dot(N, hv), 0.0), 220.0) * 2.4;
      // 白い泡：岸の石の流れ、滝の下、流れの筋
      float fall = exp(-p.x * 1.1) * (1.0 - vF.w);
      float st = vn(vec2(p.x * 1.1 - uTime * 1.3, p.y * 7.0)), st2 = vn(vec2(p.x * .5 - uTime * .9, p.y * 16.0 + 4.0));
      float foam = smoothstep(.6, .85, st) * (smoothstep(.7, 1.0, edge) * .7 + fall * 1.6) + smoothstep(.78, .95, st2) * .25 * (1.0 - vF.w) + fall * smoothstep(.35, .7, vn(vec2(p.x * 3.0 - uTime * 2.4, p.y * 5.0))) * 1.2;
      foam = clamp(foam, 0.0, 1.0);
      col = mix(col, vec3(.92, .96, .97), foam * .85);
      float a = mix(.28, .78, deep) ; a = max(a, fr * .75); a = clamp(a + foam * .5, 0.0, .97) * smoothstep(1.0, .9, edge);
      gl_FragColor = vec4(col, a);
    }`
})
// 川床の質感に、水の中だけゆらめく光（コースティクス）と緑がかった色
function bedMat(tex) {
  const m = new T.MeshStandardMaterial({ map: tex('river_small_rocks_col', [1, 1]), normalMap: tex('river_small_rocks_nrm', [1, 1], false), vertexColors: true, roughness: .85 })
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = TIME
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime; varying vec3 vWp;\n' + NOISE).replace('#include <map_fragment>', `#include <map_fragment>
      { float uw = smoothstep(${(WY + .02).toFixed(2)}, ${(WY - .06).toFixed(2)}, vWp.y);
        vec2 q = vWp.xz * 2.2; float c1 = vn(q + vec2(uTime * .6, uTime * .3)), c2 = vn(q * 1.3 - vec2(uTime * .4, -uTime * .5));
        float ca = pow(1.0 - abs(c1 - c2), 8.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.62, .78, .66) * (.8 + ca * 1.4), uw); }`)
  }
  return m
}
// 滝：岩の上の縁から、白く筋の入った水の幕が落ちる。下は白い泡の輪、しぶきの粒
function waterfall(grp, F, lite) {
  const f0 = F[0], lip = [f0.x - f0.tx * .55, f0.z - f0.tz * .55]
  fallAt(grp, { lip, top: 1.05, bottom: WY, tx: f0.tx, tz: f0.tz, ww: f0.hw * 1.1, lite })
  return { lip, top: 1.05 }
}
// 滝の本体：lip（落ち口）から、向き (tx,tz) へ少し飛び出して bottom の水面へ落ちる
export function fallAt(grp, { lip, top, bottom, tx, tz, ww, lite, reach = .38, mist: mk = 1 }) {
  const WY = bottom, nx = -tz, nz = tx
  const P = [], A = [], I = [], cols = 8, rows = 14
  for (let r = 0; r <= rows; r++) {
    const t = r / rows, fwd = .12 + reach * Math.sqrt(t), y = top - (top - WY) * Math.pow(t, 1.35), w = ww * (1 + .25 * t)
    for (let c = 0; c <= cols; c++) { const u = c / cols * 2 - 1; P.push(lip[0] + tx * fwd + nx * u * w, y, lip[1] + tz * fwd + nz * u * w); A.push(u, t) }
  }
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const a = r * (cols + 1) + c, b = a + cols + 1; I.push(a, b, a + 1, b, b + 1, a + 1) }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('aU', new T.Float32BufferAttribute(A, 2)); g.setIndex(I)
  const sheet = new T.Mesh(g, new T.ShaderMaterial({
    uniforms: { uTime: TIME }, transparent: true, depthWrite: false, side: T.DoubleSide,
    vertexShader: 'attribute vec2 aU; varying vec2 vU; void main(){ vU = aU; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uTime; varying vec2 vU; ${NOISE}
      void main(){ float s = vn(vec2(vU.x * 11.0, vU.y * 3.0 - uTime * 3.2)) * .6 + vn(vec2(vU.x * 23.0 + 5.0, vU.y * 6.0 - uTime * 4.1)) * .4;
        float edge = smoothstep(1.0, .7, abs(vU.x)) * smoothstep(0.0, .06, vU.y);
        vec3 c = mix(vec3(.55, .70, .72), vec3(.96, .98, 1.0), smoothstep(.35, .75, s) * .85 + vU.y * .25);
        gl_FragColor = vec4(c, (.45 + s * .5) * edge); }`
  }))
  sheet.renderOrder = 2; grp.add(sheet)
  // 滝つぼ：水の幕が水面に当たる線（幕のいちばん下）を中心に。泡は落ちた所でいちばん濃く、下流へ流れながら薄くなる
  const land = .12 + reach, base = [lip[0] + tx * land, lip[1] + tz * land], fr = ww * 1.6
  const foam = new T.Mesh(new T.PlaneGeometry(fr * 4.4, fr * 4.4).rotateX(-Math.PI / 2), new T.ShaderMaterial({
    uniforms: { uTime: TIME, uD: { value: new T.Vector2(tx, tz) } }, transparent: true, depthWrite: false,
    vertexShader: 'uniform vec2 uD; varying vec2 vP; void main(){ vec2 q = position.xz; vP = vec2(dot(q, vec2(-uD.y, uD.x)), dot(q, uD)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uTime; varying vec2 vP; ${NOISE}
      void main(){
        // x：幕に沿った向き、y：下流の向き（落ちた線が y=0、上流側はすぐ消える）
        float W = ${fr.toFixed(3)}, y = vP.y, x = vP.x / W;
        float down = y > 0.0 ? y / (W * 1.5) : -y / (W * .3);
        float shape = smoothstep(1.0, .15, abs(x) * (1.0 + down * .25)) * exp(-down * 1.6);
        // 泡の模様は下流へ流れる。落ちた所には、外へ広がる細かい輪（落ちる水が水面を押す）
        float n = vn(vec2(vP.x * 7.0, (y - uTime * .55) * 6.0)) * .55 + vn(vec2(vP.x * 15.0 + 3.0, (y - uTime * .8) * 13.0)) * .45;
        float ring = .5 + .5 * sin(length(vec2(vP.x * .7, max(y, 0.0) * 1.2)) * 26.0 - uTime * 7.0);
        float near = exp(-max(y, 0.0) / (W * .35)) * smoothstep(1.0, .3, abs(x));
        float f = smoothstep(.32, .72, n + near * .35) * shape + near * ring * .18 * shape;
        gl_FragColor = vec4(vec3(.94, .97, .98), clamp(f, 0.0, 1.0) * .88); }`
  }))
  foam.position.set(base[0], WY + .006, base[1]); foam.renderOrder = 3; grp.add(foam)
  // しぶき：落ちた線から低く小さくはね上がり、少し下流へ流れて消える（出るときも消えるときも、ふっと）
  const n = Math.round((lite ? 70 : 170) * mk), seed = new Float32Array(n), pos = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) seed[i] = Math.random()
  const pg = new T.BufferGeometry(); pg.setAttribute('position', new T.BufferAttribute(pos, 3)); pg.setAttribute('aS', new T.BufferAttribute(seed, 1))
  pg.boundingSphere = new T.Sphere(new T.Vector3(base[0], WY + .3, base[1]), 2.5)
  const hop = Math.min(.45, .12 + (top - WY) * .18)
  const mist = new T.Points(pg, new T.ShaderMaterial({
    uniforms: { uTime: TIME, uPx: { value: 900 }, uB: { value: new T.Vector3(base[0], WY, base[1]) }, uD: { value: new T.Vector2(tx, tz) }, uN: { value: new T.Vector2(nx, nz) } },
    transparent: true, depthWrite: false,
    vertexShader: `uniform float uTime, uPx; uniform vec3 uB; uniform vec2 uD, uN; attribute float aS; varying float vA;
      void main(){ float sp = .7 + fract(aS * 3.7) * .6, ph = fract(aS * 7.31 + uTime * sp);
        float sd = (fract(aS * 13.7) - .5) * ${(ww * 2.1).toFixed(3)}, fw = (fract(aS * 5.9) - .35) * .5;
        vec2 h = uB.xz + uN * sd + uD * (fw * ph + ph * .35);
        float up = ${hop.toFixed(3)} * (.4 + fract(aS * 5.3) * .6);
        vec3 p = vec3(h.x, uB.y + .02 + 4.0 * up * ph * (1.0 - ph), h.y);
        vA = sin(ph * 3.14159) * .5; vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(uPx * (.035 + ph * .05) / -mv.z, 1.0, 24.0); }`,
    fragmentShader: `varying float vA; void main(){ vec2 c = gl_PointCoord - .5; float d = dot(c, c); if (d > .25) discard; gl_FragColor = vec4(vec3(.92, .96, 1.0), vA * (1.0 - d * 4.0)); }`
  }))
  mist.onBeforeRender = r => { const v = new T.Vector2(); r.getDrawingBufferSize(v); mist.material.uniforms.uPx.value = v.y }
  grp.add(mist)
}
// ヨシ：水ぎわの細長い葉のかたまり。風で先のほうがゆれる
export function reeds(grp, spots) {
  const P = [], C = [], H = [], I = []
  let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (const g of spots) {
    for (let b = 0; b < g.n; b++) {
      const a = rnd() * 6.283, rr = rnd() * .22, bx = g.x + Math.cos(a) * rr, bz = g.z + Math.sin(a) * rr
      const h = g.h * (.55 + rnd() * .5), lean = (rnd() - .5) * .5, la = rnd() * 6.283, lx = Math.cos(la), lz = Math.sin(la), w0 = .022 + rnd() * .015
      const px = -lz, pz = lx, base = P.length / 3, seg = 5
      for (let k = 0; k <= seg; k++) {
        const t = k / seg, off = lean * h * t * t, y = h * t, w = w0 * (1 - t * .92)
        for (const sd of [-1, 1]) { P.push(bx + lx * off + px * w * sd, y - .02, bz + lz * off + pz * w * sd); const c = .75 + t * .35; C.push(.28 * c, .42 * c, .17 * c * (1 - t * .3)); H.push(t, a) }
      }
      for (let k = 0; k < seg; k++) { const q = base + k * 2; I.push(q, q + 2, q + 1, q + 1, q + 2, q + 3) }
    }
  }
  if (!P.length) return
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setAttribute('aH', new T.Float32BufferAttribute(H, 2)); g.setIndex(I); g.computeVertexNormals()
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: .8, side: T.DoubleSide })
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = TIME
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; attribute vec2 aH;').replace('#include <begin_vertex>', `#include <begin_vertex>
      float sw = sin(uTime * 1.6 + aH.y * 3.0 + position.x * .3) * .5 + sin(uTime * 2.7 + aH.y * 5.0) * .25;
      transformed.x += sw * aH.x * aH.x * .12; transformed.z += cos(uTime * 1.3 + aH.y * 2.0) * aH.x * aH.x * .06;`)
  }
  const o = new T.Mesh(g, m); o.castShadow = true; o.receiveShadow = true; grp.add(o)
}
// 1つのファイルに並んだ岩やシダを、つながった形ごとに分ける（それぞれ底を 0、中心を原点に）
export function pieces(parts) {
  const out = []
  for (const { geo, mat } of parts) {
    const pos = geo.attributes.position, idx = geo.index ? geo.index.array : [...Array(pos.count).keys()], par = new Int32Array(pos.count).map((_, i) => i)
    const find = a => { while (par[a] !== a) a = par[a] = par[par[a]]; return a }
    for (let t = 0; t < idx.length; t += 3) { const a = find(idx[t]), b = find(idx[t + 1]), c = find(idx[t + 2]); par[b] = a; par[c] = a }
    const groups = new Map()
    for (let t = 0; t < idx.length; t += 3) { const r = find(idx[t]); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(idx[t], idx[t + 1], idx[t + 2]) }
    // 重なり合うかたまり（シダの1株の葉どうし）は1つにまとめる。離れた岩・株は別々
    const G = [...groups.values()].map(tri => { const b = [1e9, 1e9, -1e9, -1e9]; for (const v of tri) { const x = pos.getX(v), z = pos.getZ(v); b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], z); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], z) } return { tri, b } })
    const gp = G.map((_, i) => i), gf = a => { while (gp[a] !== a) a = gp[a] = gp[gp[a]]; return a }, pad = .03
    for (let i = 0; i < G.length; i++) for (let j = i + 1; j < G.length; j++) { const a = G[i].b, c = G[j].b; if (a[0] - pad < c[2] && c[0] - pad < a[2] && a[1] - pad < c[3] && c[1] - pad < a[3]) gp[gf(j)] = gf(i) }
    const merged = new Map(); G.forEach((g, i) => { const r = gf(i); if (!merged.has(r)) merged.set(r, []); merged.get(r).push(...g.tri) })
    for (const tri of merged.values()) {
      if (tri.length < 60) continue
      const map = new Map(), keep = []
      for (const v of tri) { if (!map.has(v)) { map.set(v, keep.length); keep.push(v) } }
      const g = new T.BufferGeometry()
      // 詰めて並んだ頂点データ（interleaved・量子化）もあるので、getX〜getW で読んで普通の数の並びにする
      for (const [name, at] of Object.entries(geo.attributes)) { const n = at.itemSize, arr = new Float32Array(keep.length * n), get = [at.getX, at.getY, at.getZ, at.getW]; keep.forEach((v, i) => { for (let k = 0; k < n; k++) arr[i * n + k] = get[k].call(at, v) }); g.setAttribute(name, new T.BufferAttribute(arr, n)) }
      g.setIndex(tri.map(v => map.get(v)))
      g.computeBoundingBox(); const b = g.boundingBox; g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); g.computeBoundingBox()
      out.push({ geo: g, mat, ht: g.boundingBox.max.y, sz: g.boundingBox.getSize(new T.Vector3()) })
    }
  }
  return out.sort((a, b) => b.sz.x * b.sz.z - a.sz.x * a.sz.z)
}
// 小川をまるごと作る。tex は質感の読み込み、loadProp はスキャンの読み込み（garden.js から渡す）
export function creek(grp, f, spots, tex, loadProp, lite, alive) {
  const c = spots.find(g => g.k === 'creek'); if (!c) return
  const F = L.creekFrame(c.pts)
  const bed = new T.Mesh(bedGeometry(F), bedMat(tex)); bed.receiveShadow = true; grp.add(bed)
  const water = new T.Mesh(waterGeometry(F), waterMat()); water.renderOrder = 1; grp.add(water)
  // 岸の苔の地面（川の穴をあけた形）
  const bank = spots.find(g => g.k === 'bank')
  if (bank) {
    const sh = new T.Shape(); sh.moveTo(bank.x0, -bank.z0); sh.lineTo(bank.x1, -bank.z0); sh.lineTo(bank.x1, -bank.z1); sh.lineTo(bank.x0, -bank.z1); sh.closePath()
    const h = new T.Path(); L.creekOutline(c.pts, .6).forEach(([x, z], i) => i ? h.lineTo(x, -z) : h.moveTo(x, -z)); h.closePath(); sh.holes.push(h)
    const g = new T.ShapeGeometry(sh).rotateX(-Math.PI / 2), uv = g.attributes.uv, ps = g.attributes.position
    for (let i = 0; i < uv.count; i++) uv.setXY(i, ps.getX(i) / 2.5, -ps.getZ(i) / 2.5)
    const m = new T.MeshStandardMaterial({ map: tex('forest_ground_04_col', [1, 1]), normalMap: tex('forest_ground_04_nrm', [1, 1], false), roughness: .95 })
    const o = new T.Mesh(g, m); o.position.y = .012; o.receiveShadow = true; grp.add(o)
  }
  const fall = waterfall(grp, F, lite)
  reeds(grp, spots.filter(g => g.k === 'reed').slice(0, lite ? 30 : 999))
  // 岩とシダ（スキャン）。滝の岩組みは、大きい岩を3つ
  const f0 = F[0], rocks = spots.filter(g => g.k === 'mossrock').map(g => ({ ...g })), stones = spots.filter(g => g.k === 'stone'), ferns = spots.filter(g => g.k === 'fern').slice(0, lite ? 40 : 999)
  rocks.push({ x: fall.lip[0] - f0.tx * 1.1, z: fall.lip[1] - f0.tz * 1.1, h: fall.top + .55, rot: .3, piece: 0, w: f0.hw * 2 + 1.6 })
  for (const sd of [-1, 1]) rocks.push({ x: fall.lip[0] - f0.tx * .2 + f0.nx * sd * (f0.hw + .85), z: fall.lip[1] - f0.tz * .2 + f0.nz * sd * (f0.hw + .85), h: fall.top + .05 - (sd > 0 ? .25 : 0), rot: sd * 1.2, piece: sd > 0 ? 1 : 3 })
  const place = (name, list, fn) => loadProp(name).then(({ parts }) => {
    if (!alive()) return
    const P = pieces(parts), by = new Map()
    for (const g of list) { const k = (g.piece ?? 0) % P.length; if (!by.has(k)) by.set(k, []); by.get(k).push(g) }
    const m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler()
    for (const [k, gs] of by) {
      const pc = P[k], im = new T.InstancedMesh(pc.geo, pc.mat, gs.length)
      gs.forEach((g, i) => { const { s, y } = fn(g, pc); e.set(0, g.rot || 0, 0); q.setFromEuler(e); m.compose(new T.Vector3(g.x, y, g.z), q, s); im.setMatrixAt(i, m) })
      im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; grp.add(im)
    }
  }).catch(e => console.warn('小川の部品を読めませんでした', name, e))
  place('rock_moss_set_01', rocks, (g, pc) => { const k = g.h / pc.ht, kw = g.w ? Math.max(k, g.w / pc.sz.x) : k; return { s: new T.Vector3(kw, k, kw), y: -.15 } })
  place('rock_09', stones, (g, pc) => { const k = (.35 + g.h * 2) / Math.max(pc.sz.x, pc.sz.z); return { s: new T.Vector3(k, k * 1.6, k), y: -.5 } })
  place('fern_02', ferns, (g, pc) => { const k = g.h / pc.ht; return { s: new T.Vector3(k, k, k), y: 0 } })
}
