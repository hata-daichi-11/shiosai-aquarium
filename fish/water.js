// 館内の水槽の「水」と「光」：3D水槽ページと同じ作り方を、館内の 3D 表示に持ち込む
//  ・視線が水の中を通った距離だけ、赤→緑→青の順に光が吸収され、水の色が混ざる
//  ・水面の揺らぎで集まった光が、砂・岩・魚の背中に網目模様を落とす
//  ・その光が照明の向きに沿って水中に伸びる（光の筋）
//  ・水面は上からは揺れる鏡、ガラス越しに見上げると銀色の膜
//  ・砂の起伏、実物スキャンの岩・サンゴ・流木・水草
import * as T from '../three.js'
import { GLTFLoader } from './lib/GLTFLoader.js'

const TAU = Math.PI * 2
const ENVDIR = new URL('../tank/models/env/', import.meta.url)
export const TIME = { value: 0 }
export { VNOISE, CAUSTIC, WATER }

/* ---------- GLSL（3D水槽ページの tank.js と同じもの） ---------- */
const CAUSTIC = `
float caustic(vec2 uv, float time){
  vec2 p = mod(uv*6.28318, 6.28318) - 250.0;
  vec2 i = p; float c = 1.0; float inten = .005;
  for (int n = 0; n < 4; n++) {
    float t = time * (1.0 - (3.5 / float(n+1)));
    i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
    c += 1.0/length(vec2(p.x / (sin(i.x+t)/inten), p.y / (cos(i.y+t)/inten)));
  }
  c /= 4.0; c = 1.17 - pow(c, 1.4);
  return clamp(pow(abs(c), 8.0), 0.0, 2.0);
}`
const VNOISE = `
float hash3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z); }`
const WATER = `
uniform vec3 uBoxMin, uBoxMax, uAbs, uScat, uScatTop;
vec2 waterSeg(vec3 ro, vec3 rd){
  vec3 inv = 1.0 / (rd + vec3(1e-6)), t0 = (uBoxMin - ro) * inv, t1 = (uBoxMax - ro) * inv, a = min(t0, t1), b = max(t0, t1);
  return vec2(max(max(max(a.x, a.y), a.z), 0.0), min(min(b.x, b.y), b.z));
}
vec3 waterT(vec3 wp, out vec3 sc){
  vec3 rd = wp - cameraPosition; float L = length(rd); rd /= L;
  float path = max(L - waterSeg(cameraPosition, rd).x, 0.0);
  float k = clamp((wp.y - uBoxMin.y) / max(uBoxMax.y - uBoxMin.y, .01), 0.0, 1.0);
  sc = mix(uScat, uScatTop, k * k);
  return exp(-uAbs * path);
}
float tMean(vec3 Tr){ return dot(Tr, vec3(.15, .45, .4)); }
vec3 waterTint(vec3 col, vec3 wp){ vec3 sc; vec3 Tr = waterT(wp, sc); return col * Tr + sc * (1.0 - tMean(Tr)); }`
const SHAFT = `
uniform vec3 uLDir; uniform float uShaftS;
float shaftLight(vec3 p, float t){
  float dep = max(uBoxMax.y - p.y, 0.0);
  vec2 s = (p.xz - uLDir.xz * dep / -uLDir.y) * uShaftS;
  float n = vnoise(vec3(s, t * .21)) * .6 + vnoise(vec3(s * 2.6 + 3.1, t * .34 + 7.0)) * .4;
  float c = smoothstep(.47, .8, n);
  return mix(.12, c * c * 1.4, exp(-dep * uShaftS * .05)) * 1.6;
}`

/* ---------- 水の種類（館内の「ガラスの色」の4つに合わせる） ----------
   abs：1m あたりの吸収（赤・緑・青）  scat：深い所／水面近くの水の色  lamp：照明の色 */
const WATERS = [
  { abs: [.42, .085, .06], scat: '#03304a', top: '#1f8db0', lamp: '#f2fbff' },  // アクア：南の海
  { abs: [.62, .15, .21],  scat: '#052a1f', top: '#2f7f5b', lamp: '#fff4df' },  // ヒスイ：川と湖
  { abs: [.5, .11, .045],  scat: '#021637', top: '#155fa6', lamp: '#dfeeff' },  // ブルー：外洋
  { abs: [.26, .06, .05],  scat: '#08303c', top: '#3a9db4', lamp: '#ffffff' }   // クリア
]

export function tankUniforms(o, wbox) {
  const W = WATERS[o.tone] || WATERS[0]
  return {
    uTime: TIME,
    uBoxMin: { value: wbox.min.clone() }, uBoxMax: { value: wbox.max.clone() },
    uAbs: { value: new T.Vector3(...W.abs) },
    uScat: { value: new T.Color(W.scat) }, uScatTop: { value: new T.Color(W.top) },
    uLampCol: { value: new T.Color(W.lamp) },
    uLDir: { value: new T.Vector3(.08, -1, .05).normalize() },
    uCaus: { value: 1.6 }, uCausS: { value: 1.6 }, uShaftS: { value: 1.25 }, uVolI: { value: .9 }
  }
}

/* ---------- 材質に「水の色」「光の網目」を足す（魚・砂・岩・水草で共通） ---------- */
// o.sway：水草のゆらぎ（根元の高さ base から上ほど大きく揺れる）  o.sand：砂の細かな凹凸
export function waterPatch(mat, U, o = {}) {
  const prev = mat.onBeforeCompile
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r)
    for (const k in U) sh.uniforms[k] = U[k]
    sh.uniforms.uBase = { value: o.base || 0 }; sh.uniforms.uSwK = { value: o.swK || 0 }
    sh.vertexShader = 'uniform float uTime, uBase, uSwK; varying vec3 vWP; varying vec3 vWN;\n' + sh.vertexShader
      .replace('#include <project_vertex>', `
        vec4 lp = vec4(transformed, 1.0); vec3 wn = objectNormal;
        #ifdef USE_INSTANCING
          lp = instanceMatrix * lp; wn = mat3(instanceMatrix) * wn;
        #endif
        vec4 wq = modelMatrix * lp;
        ${o.sway ? `{ float hh = max(wq.y - uBase, 0.0), sw = hh * hh * uSwK;
          wq.x += (sin(uTime * 1.1 + wq.z * 5.0 + wq.x * 3.5) + .5 * sin(uTime * 2.3 + wq.x * 10.0)) * sw;
          wq.z += cos(uTime * .8 + wq.x * 4.0) * sw * .7; }` : ''}
        vWP = wq.xyz; vWN = normalize(mat3(modelMatrix) * wn);
        vec4 mvPosition = viewMatrix * wq;
        gl_Position = projectionMatrix * mvPosition;`)
    sh.fragmentShader = 'uniform float uTime, uCaus, uCausS; uniform vec3 uLampCol; varying vec3 vWP; varying vec3 vWN;\n' + CAUSTIC + VNOISE + WATER + SHAFT + '\n' + sh.fragmentShader
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        ${o.sand ? `{ vec3 sp = vWP * 22.0; normal = normalize(normal + (viewMatrix * vec4(vnoise(sp) - .5, 0.0, vnoise(sp + 7.0) - .5, 0.0)).xyz * .5); }` : ''}`)
      .replace('#include <opaque_fragment>', `{
          // 水面の網目模様。深いほど色が少しずつずれてにじむ。光の筋が当たるところほど明るい
          float cU = clamp(vWN.y * (gl_FrontFacing ? 1.0 : -1.0), 0.0, 1.0);
          float dep = clamp(1.0 - (uBoxMax.y - vWP.y) / max(uBoxMax.y - uBoxMin.y, .01) * .55, .3, 1.0);
          vec2 cuv = vWP.xz * uCausS + vWP.y * uCausS * .2;
          float dd = (uBoxMax.y - vWP.y) * uCausS * .007 + .004, tt = uTime * .5;
          vec3 cs = vec3(caustic(cuv - dd, tt), caustic(cuv, tt), caustic(cuv + dd, tt));
          float sl = .35 + .75 * shaftLight(vWP, uTime);
          // 照明は水面の上から：上を向いた面ほど明るく、深いほど暗い
          outgoingLight += diffuseColor.rgb * uLampCol * (cs * (.04 + cU * cU * .9) * uCaus * sl + cU * .18) * dep * (1.0 - smoothstep(uBoxMax.y - .12, uBoxMax.y + .03, vWP.y));
        }
        #include <opaque_fragment>
        gl_FragColor.rgb = waterTint(gl_FragColor.rgb, vWP);`)
  }
  const key = mat.customProgramCacheKey?.() || ''
  mat.customProgramCacheKey = () => key + '|water' + (o.sway ? 's' : '') + (o.sand ? 'd' : '')
  return mat
}

/* ---------- 水そのもの：水の奥の面に、通ってきた水の量だけ色を付ける ----------
   ① 奥にあるもの（部屋・ガラスの向こう）を、水の吸収で暗く青くする（掛け算）
   ② 水が散らした光と、光の筋を足す（足し算）。魚や岩の手前はそれぞれの材質が受け持つ */
export function volumeMaterials(U) {
  const vs = `varying vec3 vWP; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vWP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`
  const absorb = new T.ShaderMaterial({
    uniforms: U, vertexShader: vs, side: T.BackSide, transparent: true, depthWrite: false,
    blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.ZeroFactor, blendDst: T.SrcColorFactor,
    fragmentShader: `varying vec3 vWP; ${WATER}
      void main(){
        vec3 rd = vWP - cameraPosition; float L = length(rd); rd /= L;
        float path = max(L - waterSeg(cameraPosition, rd).x, 0.0);
        gl_FragColor = vec4(exp(-uAbs * path * 1.15), 1.0);
      }`
  })
  const scatter = new T.ShaderMaterial({
    uniforms: U, vertexShader: vs, side: T.BackSide, transparent: true, depthWrite: false,
    blending: T.AdditiveBlending,
    fragmentShader: `uniform float uTime, uVolI; uniform vec3 uLampCol; varying vec3 vWP; ${VNOISE}${WATER}${SHAFT}
      void main(){
        vec3 rd = vWP - cameraPosition; float L = length(rd); rd /= L;
        float t0 = waterSeg(cameraPosition, rd).x, path = max(L - t0, 0.0);
        vec3 Tr = exp(-uAbs * path * 1.15);
        float k = clamp((vWP.y - uBoxMin.y) / max(uBoxMax.y - uBoxMin.y, .01), 0.0, 1.0);
        vec3 col = mix(uScat, uScatTop, k * k) * (1.0 - tMean(Tr));
        // 光の筋：視線に沿って水の中を少しずつ進み、照らされた水が散らす光を集める
        float dt = path / 14.0;
        float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))) + fract(uTime * 7.31));
        vec3 acc = vec3(0.0);
        for (int i = 0; i < 14; i++) {
          float t = t0 + (float(i) + j) * dt; vec3 p = cameraPosition + rd * t;
          float dep = max(uBoxMax.y - p.y, 0.0);
          acc += exp(-uAbs * (dep + t - t0)) * shaftLight(p, uTime);
        }
        acc *= dt;
        float mu = dot(rd, -uLDir), g = .55, hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5);
        col += uLampCol * acc * uVolI * (.25 + hg * .4);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`
  })
  return [absorb, scatter]
}

/* ---------- 水面 ---------- */
function surfaceMaterial(U) {
  return new T.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, side: T.DoubleSide,
    vertexShader: `varying vec3 vWP; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vWP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uTime, uCausS; uniform vec3 uLampCol; varying vec3 vWP; ${CAUSTIC}${WATER}
      vec3 rip(vec2 p, float t){
        float e = .02;
        float h0 = sin(p.x * 7.0 + t * 1.3) * .5 + sin(p.y * 9.0 - t * 1.1) * .4 + sin((p.x + p.y) * 15.0 + t * 2.1) * .2 + sin((p.x - p.y) * 23.0 - t * 2.6) * .1;
        float hx = sin((p.x + e) * 7.0 + t * 1.3) * .5 + sin(p.y * 9.0 - t * 1.1) * .4 + sin((p.x + e + p.y) * 15.0 + t * 2.1) * .2 + sin((p.x + e - p.y) * 23.0 - t * 2.6) * .1;
        float hz = sin(p.x * 7.0 + t * 1.3) * .5 + sin((p.y + e) * 9.0 - t * 1.1) * .4 + sin((p.x + p.y + e) * 15.0 + t * 2.1) * .2 + sin((p.x - p.y - e) * 23.0 - t * 2.6) * .1;
        return normalize(vec3(-(hx - h0) / e * .012, 1.0, -(hz - h0) / e * .012));
      }
      void main(){
        vec3 n = rip(vWP.xz, uTime);
        vec3 v = normalize(cameraPosition - vWP);
        bool below = cameraPosition.y < vWP.y;
        if (below) n = -n;
        float c = clamp(dot(v, n), 0.0, 1.0);
        vec3 col; float a;
        if (!below) {
          // 上から：部屋の明かりを映す、揺れる鏡。真上から見ると透けて中が見える
          float F = .02 + .98 * pow(1.0 - c, 5.0);
          vec3 r = reflect(-v, n);
          vec3 room = mix(vec3(.10, .14, .17), vec3(.75, .82, .86), smoothstep(-.1, .6, r.y));
          float glint = pow(max(dot(r, normalize(vec3(-.2, 1.0, .15))), 0.0), 300.0) * 2.0;
          col = room * F + uLampCol * glint;
          a = clamp(F * 1.2 + glint + .04, 0.0, .92);
          col /= max(a, .001);
        } else {
          // ガラス越しに見上げると：浅い角度では水中の景色を映す銀色の膜（全反射）
          float tir = smoothstep(.62, .4, c);
          float cs = caustic(vWP.xz * uCausS * .7, uTime * .5);
          col = mix(uScatTop * 1.3 + uLampCol * cs * .25, uScatTop * 2.2 + uLampCol * .35, tir);
          col = waterTint(col, vWP);
          a = .45 + .45 * tir;
        }
        gl_FragColor = vec4(col, a);
        #include <colorspace_fragment>
      }`
  })
}

/* ---------- 水槽のガラス：館内の色付きガラスの代わりに、澄んだ厚いガラス ---------- */
export function clearGlass() {
  return new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true,
    vertexShader: `varying vec3 n, w; varying vec2 uvT;
      void main(){
        uvT = uv;
        vec4 p = instanceMatrix * vec4(position, 1.);
        w = (modelMatrix * p).xyz;
        n = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
      }`,
    fragmentShader: `varying vec3 n, w; varying vec2 uvT;
      void main(){
        vec3 d = normalize(cameraPosition - w);
        float c = abs(dot(d, n));
        float F = .04 + .96 * pow(1. - c, 5.);
        vec3 r = reflect(-d, faceforward(n, -d, n));
        // 天井の照明と部屋の明るさが、ガラスにうっすら映る
        vec3 room = mix(vec3(.05, .07, .09), vec3(.55, .62, .66), smoothstep(-.2, .7, r.y));
        float lamp = pow(max(sin(r.x * 9. + w.y * .3) * sin(r.z * 7. + w.x * .2), 0.), 40.) * smoothstep(.2, .7, r.y) * 1.4;
        // 板の切り口は緑がかって見える
        float edge = max(pow(abs(uvT.x - .5) * 2., 60.), pow(abs(uvT.y - .5) * 2., 60.));
        vec3 col = room * F + vec3(1.) * lamp + vec3(.35, .6, .55) * edge * .5;
        float a = clamp(F * .9 + lamp * .6 + edge * .45 + .015, 0., .9);
        gl_FragColor = vec4(col / max(a, .001), a);
        #include <colorspace_fragment>
      }`
  })
}

/* ---------- 砂の底 ---------- */
function hash(x, z, s) { const t = Math.sin(x * 127.1 + z * 311.7 + s * 74.7) * 43758.5453; return t - Math.floor(t) }
function vnoise2(x, z, s) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi, u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf)
  const a = hash(xi, zi, s), b = hash(xi + 1, zi, s), c = hash(xi, zi + 1, s), d = hash(xi + 1, zi + 1, s)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
const SANDS = { kuroshio: ['#9c9583', '#6f6b5f'], reef: ['#e3dccb', '#b9ad95'], river: ['#8a8070', '#5d5549'], pond: ['#8f8577', '#61584d'], monster: ['#6e6455', '#4a4339'], none: ['#c9bfa9', '#988e7a'] }
function sandFloor(box, theme, U, seed) {
  const w = box.max.x - box.min.x, d = box.max.z - box.min.z
  const sx = Math.max(8, Math.min(120, Math.round(w * 10))), sz = Math.max(8, Math.min(120, Math.round(d * 10)))
  const g = new T.PlaneGeometry(w, d, sx, sz); g.rotateX(-Math.PI / 2)
  const p = g.attributes.position, col = new Float32Array(p.count * 3)
  const [c1, c2] = (SANDS[theme] || SANDS.none).map(c => new T.Color(c)), c = new T.Color()
  const amp = Math.min(.12, Math.min(w, d) * .03)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i)
    // 奥ほど少し高く盛り、ゆるい起伏と細かな砂紋をのせる
    const rx = Math.abs(x) / (w / 2), rz = Math.abs(z) / (d / 2), rim = Math.max(rx, rz)
    let y = vnoise2(x * .6, z * .6, seed) * amp + vnoise2(x * 2.2, z * 2.2, seed + 3) * amp * .35 + Math.sin(x * 9 + vnoise2(x, z, seed + 5) * 4) * amp * .06
    y *= .4 + .6 * Math.min(1, rim * 1.3)
    p.setY(i, y)
    const k = vnoise2(x * 3, z * 3, seed + 9) * .6 + vnoise2(x * 11, z * 11, seed + 2) * .4
    c.copy(c1).lerp(c2, k * .8); col.set([c.r, c.g, c.b], i * 3)
  }
  g.setAttribute('color', new T.BufferAttribute(col, 3)); g.computeVertexNormals()
  const m = waterPatch(new T.MeshStandardMaterial({ vertexColors: true, roughness: .95 }), U, { sand: true })
  const mesh = new T.Mesh(g, m); mesh.position.set((box.min.x + box.max.x) / 2, box.min.y + .005, (box.min.z + box.max.z) / 2)
  mesh.receiveShadow = true
  mesh.userData.height = (x, z) => {
    const lx = x - mesh.position.x, lz = z - mesh.position.z
    const rx = Math.abs(lx) / (w / 2), rz = Math.abs(lz) / (d / 2), rim = Math.max(rx, rz)
    return mesh.position.y + (vnoise2(lx * .6, lz * .6, seed) * amp + vnoise2(lx * 2.2, lz * 2.2, seed + 3) * amp * .35) * (.4 + .6 * Math.min(1, rim * 1.3))
  }
  return mesh
}

/* ---------- 実物スキャンの岩・サンゴ・流木・水草 ---------- */
const loader = new GLTFLoader()
const ENVM = {}
export function loadEnv(name) {
  return ENVM[name] ||= (async () => {
    const url = new URL(name + '.glb', ENVDIR).href
    let buf
    try { const r = await fetch(url); if (!r.ok) throw 0; buf = await r.arrayBuffer() }
    catch { const r = await fetch(url + '.json'); const s = atob(await r.json()), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); buf = u.buffer }
    const g = await new Promise((res, rej) => loader.parse(buf, '', res, rej))
    let mesh; g.scene.traverse(o => { if (o.isMesh && !mesh) mesh = o })
    const geo = mesh.geometry, m = mesh.material; geo.computeBoundingBox()
    const nmap = m.emissiveMap; if (nmap) nmap.colorSpace = T.NoColorSpace
    return { geo, map: m.map, nmap, bb: geo.boundingBox }
  })()
}
export function scanMat(e, U, o = {}) {
  const m = new T.MeshStandardMaterial({ map: e.map, color: o.tint ?? 0xffffff, roughness: o.rough ?? .9, side: o.double ? T.DoubleSide : T.FrontSide })
  if (!o.inst && e.nmap) { m.normalMap = e.nmap; m.normalMapType = T.ObjectSpaceNormalMap }
  if (o.glow) { m.emissive = new T.Color(o.glow); m.emissiveMap = e.map }
  return waterPatch(m, U, o.sway ? { sway: true, swK: o.swK ?? .1, base: o.base ?? 0 } : {})
}
const DECOR = {
  kuroshio: { rock: ['lava', 'scoria', 'gabbro'], tint: [1, 1.08, 1.02], n: .12, r: [.35, .9] },
  reef:     { rock: ['scoria', 'lava'], tint: [1.35, 1.12, 1.25], n: .5, r: [.18, .45], branch: ['seriatopora', 'pocillopora'], brain: ['goniastrea', 'diploria', 'scolymia'] },
  river:    { rock: ['gabbro', 'lava', 'scoria'], n: .35, r: [.15, .4], stem: 'egeria_lo', wood: ['dead_quiver_branch_01', 'dead_quiver_branch_02'] },
  pond:     { rock: ['scoria', 'gabbro'], n: .6, r: [.07, .16], stem: 'egeria_lo' },
  monster:  { rock: ['lava', 'gabbro', 'scoria'], n: .25, r: [.25, .55], wood: ['dead_quiver_branch_02', 'dead_quiver_branch_01'] },
  none:     { rock: ['gabbro', 'scoria'], n: .2, r: [.15, .35] }
}
const CORAL = ['#ff7a9a', '#ffb347', '#b58cff', '#7fe0c8', '#ff9f6e', '#f2e27a']
function rng(seed) { let a = seed | 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
async function decorate(grp, box, theme, U, floor, seed, alive) {
  const E = DECOR[theme] || DECOR.none
  const R = rng(seed * 977 + 13), rr = (a, b) => a + (b - a) * R(), pick = a => a[Math.floor(R() * a.length)]
  const w = box.max.x - box.min.x, d = box.max.z - box.min.z, hw = box.max.y - box.min.y
  const lim = Math.min(w, d, hw)
  const names = [...(E.rock || []), ...(E.branch || []), ...(E.brain || []), ...(E.wood || []), E.fan, E.stem].filter(Boolean)
  try { await Promise.all(names.map(loadEnv)) } catch (e) { console.warn('岩や水草のスキャンを読み込めませんでした', e); return }
  if (!alive()) return
  const fy = floor.userData.height
  // 縁に沿って置く（まん中は泳ぐ場所として空けておく）
  const edgePoint = (m) => {
    const side = R()
    let x, z
    if (side < .5) { x = rr(box.min.x + m, box.max.x - m); z = R() < .5 ? box.min.z + m + rr(0, d * .2) : box.max.z - m - rr(0, d * .2) }
    else { z = rr(box.min.z + m, box.max.z - m); x = R() < .5 ? box.min.x + m + rr(0, w * .2) : box.max.x - m - rr(0, w * .2) }
    return [x, z]
  }
  const add = (e, mat, x, z, sx, sy, sz, ry, sink = 0) => {
    const m = new T.Mesh(e.geo, mat); m.scale.set(sx, sy, sz); m.rotation.y = ry
    m.position.set(x, fy(x, z) - e.bb.min.y * sy - sink, z); m.castShadow = false; m.receiveShadow = true; grp.add(m); return m
  }
  const rocks = Math.max(2, Math.min(18, Math.round(w * d * E.n)))
  const tint = E.tint ? new T.Color(...E.tint) : undefined
  const spots = []
  for (let i = 0; i < rocks; i++) {
    const e = await loadEnv(pick(E.rock)), bw = Math.max(e.bb.max.x - e.bb.min.x, e.bb.max.z - e.bb.min.z), bh = e.bb.max.y - e.bb.min.y
    const r = Math.min(rr(...E.r) * Math.max(1, lim * .35), lim * .3), sc = r * 2 / bw, sy = Math.min(sc * rr(.7, 1.2), hw * .38 / bh)
    const [x, z] = edgePoint(r)
    add(e, scanMat(e, U, { tint }), x, z, sc, sy, sc, rr(0, TAU), r * .25)
    spots.push([x, z, r])
  }
  if (E.branch || E.brain || E.fan) {
    // サンゴ：岩の上やそばに
    for (const [x0, z0, r] of spots) for (let k = 0; k < 3; k++) {
      const x = x0 + rr(-r, r) * 1.2, z = z0 + rr(-r, r) * 1.2, col = pick(CORAL), s = clamp(r * rr(.5, .9), .06, hw * .25)
      const kind = R(), c = new T.Color(col).lerp(new T.Color(1, 1, 1), .25)
      if (kind < .45) { const e = await loadEnv(pick(E.branch)), h = e.bb.max.y - e.bb.min.y, sc = s * 1.25 / h; add(e, scanMat(e, U, { tint: c, glow: new T.Color(col).multiplyScalar(.5), rough: .7 }), clampX(x), clampZ(z), sc, sc, sc, rr(0, TAU), h * sc * .14) } // 台座を砂に埋める
      // ウミトサカ類のスキャンは台座ごと写っているので、館内では使わない
      else if (kind < 1.01 || !E.fan) { const e = await loadEnv(pick(E.brain)), bw = Math.max(e.bb.max.x - e.bb.min.x, e.bb.max.z - e.bb.min.z), sc = s * 1.6 / bw; add(e, scanMat(e, U, { tint: c, glow: new T.Color(col).multiplyScalar(.4), rough: .75 }), clampX(x), clampZ(z), sc, sc * .85, sc, rr(0, TAU), s * .1) }
      else { const e = await loadEnv(E.fan), h = e.bb.max.y - e.bb.min.y, sc = s * 1.6 / h; add(e, scanMat(e, U, { tint: new T.Color(col).lerp(new T.Color(1, 1, 1), .35), glow: new T.Color(col).multiplyScalar(.3), double: true, sway: true, swK: .12 / Math.max(s, .1), base: box.min.y }), clampX(x), clampZ(z), sc, sc, sc, rr(-.5, .5)) }
    }
  }
  function clampX(x) { return clamp(x, box.min.x + .08, box.max.x - .08) }
  function clampZ(z) { return clamp(z, box.min.z + .08, box.max.z - .08) }
  if (E.wood) {
    const n = Math.max(1, Math.min(4, Math.round(w * d / 8)))
    for (let i = 0; i < n; i++) {
      const e = await loadEnv(pick(E.wood)), h = e.bb.max.y - e.bb.min.y, len = Math.min(hw * .75, lim * .9, rr(.6, 1.4)), k = len / h
      const [x, z] = edgePoint(len * .3)
      const m = new T.Mesh(e.geo, scanMat(e, U, { tint: new T.Color(.62, .5, .4), rough: .85 }))
      // 寝かせて斜めに立てかける（根元を砂に埋める）
      m.scale.set(k * .72, k, k * .72); m.rotation.set(0, 0, 0)
      m.quaternion.setFromEuler(new T.Euler(rr(-.25, .25), rr(0, TAU), rr(1.2, 1.45) * (R() < .5 ? -1 : 1), 'YXZ'))
      m.position.set(x, fy(x, z) - e.bb.min.y * k * .2 - .03, z); grp.add(m)
    }
  }
  if (E.stem) {
    // 水草（オオカナダモ）の茂み：根元から上ほど水の流れで揺れる
    const e = await loadEnv(E.stem), h0 = e.bb.max.y - e.bb.min.y
    const bushes = Math.max(2, Math.min(10, Math.round(w * d * .4)))
    for (let b = 0; b < bushes; b++) {
      const rad = Math.min(lim * .18, rr(.12, .35)), n = Math.round(rr(10, 22) * Math.max(1, rad / .15)), hgt = Math.min(hw * .8, rr(.35, .9) * Math.max(.6, hw * .5))
      const [cx, cz] = edgePoint(rad)
      const im = new T.InstancedMesh(e.geo, scanMat(e, U, { inst: true, double: true, sway: true, swK: .25 / Math.max(hgt, .2), base: box.min.y, rough: .6 }), n)
      const mt = new T.Matrix4(), q = new T.Quaternion(), eu = new T.Euler(), p = new T.Vector3(), sv = new T.Vector3(), col = new T.Color()
      for (let i = 0; i < n; i++) {
        const a = rr(0, TAU), r = Math.sqrt(R()) * rad, x = clampX(cx + Math.cos(a) * r), z = clampZ(cz + Math.sin(a) * r), y0 = fy(x, z)
        const h = Math.min(hgt * rr(.6, 1.1), box.max.y - .03 - y0), k = h / h0
        q.setFromEuler(eu.set(rr(-.12, .12), rr(0, TAU), rr(-.12, .12)))
        p.set(x, y0 - e.bb.min.y * k - .01, z); sv.set(k * .75, k, k * .75)
        im.setMatrixAt(i, mt.compose(p, q, sv)); im.setColorAt(i, col.setRGB(.75, 1, .6).multiplyScalar(rr(1.3, 1.8)))
      }
      im.frustumCulled = false; grp.add(im)
    }
  }
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))

/* ---------- 水槽ひとつ分 ---------- */
export function makeTank(o, theme) {
  const f = Math.min(.49, o.h * .28)
  // 水の入っている範囲：ガラスの内側、底の砂利の上から水面まで
  const wbox = { min: new T.Vector3(o.x + .075, f + .075, o.z + .075), max: new T.Vector3(o.x + o.w - .075, o.h - .13, o.z + o.d - .075) }
  const U = tankUniforms(o, wbox)
  const grp = new T.Group(); grp.name = 'tank-water'
  const size = wbox.max.clone().sub(wbox.min), mid = wbox.max.clone().add(wbox.min).multiplyScalar(.5)
  const boxGeo = new T.BoxGeometry(size.x, size.y, size.z)
  const [absorb, scatter] = volumeMaterials(U)
  const v1 = new T.Mesh(boxGeo, absorb), v2 = new T.Mesh(boxGeo, scatter)
  v1.position.copy(mid); v2.position.copy(mid); v1.renderOrder = 1; v2.renderOrder = 1.5
  const surf = new T.Mesh(new T.PlaneGeometry(size.x, size.z), surfaceMaterial(U))
  surf.rotation.x = -Math.PI / 2; surf.position.set(mid.x, wbox.max.y, mid.z); surf.renderOrder = 2.5
  const floor = sandFloor(wbox, theme, U, o.id * 31 + 7)
  grp.add(v1, v2, surf, floor)
  let alive = true
  decorate(grp, wbox, theme, U, floor, o.id, () => alive)
  return {
    group: grp, U, wbox,
    dispose() {
      alive = false
      // 岩や水草のスキャンの形は、ほかの水槽と共有しているので捨てない
      boxGeo.dispose(); surf.geometry.dispose(); floor.geometry.dispose()
      grp.removeFromParent()
    }
  }
}

/* ---------- プール：澄んだ水・タイルの壁と底・水面 ----------
   壁と底にも水の色と光の網目をのせる。屋外のプールは日の光の色 */
const POOL_WATER = { abs: [.3, .055, .04], scat: '#06405c', top: '#2aa8c9' }
let TILE = null
function tileTex() {
  if (TILE) return TILE
  const c = document.createElement('canvas'); c.width = c.height = 256
  const g = c.getContext('2d')
  g.fillStyle = '#5f98a8'; g.fillRect(0, 0, 256, 256)
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const k = (Math.random() - .5) * 18
    g.fillStyle = `rgb(${92 + k},${150 + k},${168 + k * .6})`; g.fillRect(x * 32 + 1.5, y * 32 + 1.5, 29, 29)
  }
  g.fillStyle = 'rgba(196,214,218,.85)'
  for (let i = 0; i <= 8; i++) { g.fillRect(i * 32 - 1.5, 0, 3, 256); g.fillRect(0, i * 32 - 1.5, 256, 3) }
  TILE = new T.CanvasTexture(c); TILE.colorSpace = T.SRGBColorSpace; TILE.wrapS = TILE.wrapT = T.RepeatWrapping; TILE.anisotropy = 8
  return TILE
}
export function makePool(o, outdoor = false) {
  const h = o.depth
  // 水の入っている範囲：プールの内壁の内側、底から水面まで
  const wbox = { min: new T.Vector3(o.x + .25, -h + .02, o.z + .25), max: new T.Vector3(o.x + o.w - .25, .074, o.z + o.d - .25) }
  const U = tankUniforms(o, wbox)
  U.uAbs.value.set(...POOL_WATER.abs); U.uScat.value.set(POOL_WATER.scat); U.uScatTop.value.set(POOL_WATER.top)
  U.uLampCol.value.set(outdoor ? '#fff3dc' : '#e8f6ff')
  U.uCaus.value = outdoor ? 1.5 : 1.05; U.uCausS.value = .9; U.uShaftS.value = .9; U.uVolI.value = outdoor ? .3 : .22
  if (outdoor) U.uLDir.value.set(-.35, -1, .3).normalize()
  const grp = new T.Group(); grp.name = 'pool-water'
  const size = wbox.max.clone().sub(wbox.min), mid = wbox.max.clone().add(wbox.min).multiplyScalar(.5)
  const boxGeo = new T.BoxGeometry(size.x, size.y, size.z)
  const [absorb, scatter] = volumeMaterials(U)
  const v1 = new T.Mesh(boxGeo, absorb), v2 = new T.Mesh(boxGeo, scatter)
  v1.position.copy(mid); v2.position.copy(mid); v1.renderOrder = 1; v2.renderOrder = 1.5
  const surf = new T.Mesh(new T.PlaneGeometry(size.x, size.z, 1, 1), surfaceMaterial(U))
  surf.rotation.x = -Math.PI / 2; surf.position.set(mid.x, wbox.max.y, mid.z); surf.renderOrder = 2.5
  // タイル張りの底と内壁（1枚 .5 m）
  const geos = []
  const tile = (w, ht, x, y, z, ry, rx = 0) => {
    const g = new T.PlaneGeometry(w, ht); const uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 4, uv.getY(i) * ht / 4)
    g.rotateX(rx); g.rotateY(ry); g.translate(x, y, z); geos.push(g)
  }
  const e = .002, yc = (wbox.min.y + wbox.max.y + .1) / 2, hh = size.y + .1
  tile(size.x, size.z, mid.x, wbox.min.y - .015, mid.z, 0, -Math.PI / 2)
  tile(size.x, hh, mid.x, yc, wbox.min.z + e, 0); tile(size.x, hh, mid.x, yc, wbox.max.z - e, Math.PI)
  tile(size.z, hh, wbox.min.x + e, yc, mid.z, Math.PI / 2); tile(size.z, hh, wbox.max.x - e, yc, mid.z, -Math.PI / 2)
  const shellGeo = mergeGeos(geos)
  const shell = new T.Mesh(shellGeo, waterPatch(new T.MeshStandardMaterial({ map: tileTex(), roughness: .35, metalness: 0 }), U))
  shell.receiveShadow = true
  grp.add(v1, v2, surf, shell)
  return {
    group: grp, U, wbox,
    dispose() { boxGeo.dispose(); surf.geometry.dispose(); shellGeo.dispose(); grp.removeFromParent() }
  }
}
function mergeGeos(list) {
  const P = [], N = [], UV = [], I = []
  for (const g of list) {
    const b = P.length / 3, p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv
    for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); UV.push(uv.getX(i), uv.getY(i)) }
    for (const k of g.index.array) I.push(b + k)
    g.dispose()
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(UV, 2)); g.setIndex(I)
  return g
}
