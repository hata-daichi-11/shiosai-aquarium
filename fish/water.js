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
// トンネル水槽：x＝管の向き（0：x 方向、1：z 方向）、y＝管の中心の位置、z＝半径、w＝あり（1）。管の中は水がない
uniform vec4 uTube;
// 六角柱の水槽：x, y＝中心（x, z）、z＝中心から角までの長さ、w＝あり（1）。斜めの4つの辺で水を切る
uniform vec4 uHex;
bool outHex(vec3 p){
  if (uHex.w < .5) return false;
  vec2 d = p.xz - uHex.xy; float a = uHex.z * .8660254;
  return abs(d.y) > a || abs(d.x * .8660254 + d.y * .5) > a || abs(d.x * .8660254 - d.y * .5) > a;
}
vec2 waterSeg(vec3 ro, vec3 rd){
  vec3 inv = 1.0 / (rd + vec3(1e-6)), t0 = (uBoxMin - ro) * inv, t1 = (uBoxMax - ro) * inv, a = min(t0, t1), b = max(t0, t1);
  vec2 seg = vec2(max(max(max(a.x, a.y), a.z), 0.0), min(min(b.x, b.y), b.z));
  if (uTube.w > .5) {
    // 管の中から見るときは、視線が管を出たところから水が始まる
    vec2 o = uTube.x < .5 ? vec2(ro.z, ro.y) : vec2(ro.x, ro.y), d = uTube.x < .5 ? vec2(rd.z, rd.y) : vec2(rd.x, rd.y);
    vec2 oc = o - vec2(uTube.y, .2);
    float A = dot(d, d), B = dot(oc, d), C = dot(oc, oc) - uTube.z * uTube.z;
    if (C < 0.0) seg.x = max(seg.x, A > 1e-8 ? (-B + sqrt(max(B * B - A * C, 0.0))) / A : 1e9);
  }
  if (uHex.w > .5) {
    float a = uHex.z * .8660254;
    for (int k = 0; k < 2; k++) {
      vec2 n = vec2(.8660254, k == 0 ? .5 : -.5);
      float dn = dot(rd.xz, n), o = dot(ro.xz - uHex.xy, n);
      if (abs(dn) > 1e-6) { float t0 = (-a - o) / dn, t1 = (a - o) / dn; seg.x = max(seg.x, min(t0, t1)); seg.y = min(seg.y, max(t0, t1)); }
      else if (abs(o) > a) seg = vec2(1.0, 0.0);
    }
  }
  return seg;
}
vec3 waterT(vec3 wp, out vec3 sc){
  vec3 rd = wp - cameraPosition; float L = length(rd); rd /= L;
  // 視線が水の中を通った長さだけ（水の外、空中にあるものには色を付けない）
  vec2 sg = waterSeg(cameraPosition, rd); float path = max(min(L, sg.y) - sg.x, 0.0);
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
  { abs: [.26, .06, .05],  scat: '#08303c', top: '#3a9db4', lamp: '#ffffff' },  // クリア
  { abs: [.62, .4, .78],   scat: '#141a0d', top: '#4d5a30', lamp: '#fff0d4' }   // 水路：にごった緑（ソチミルコ）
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
    uCaus: { value: 1.6 }, uCausS: { value: 1.6 }, uShaftS: { value: 1.25 }, uVolI: { value: .9 },
    // 光の筋を集める回数（スマホは少なく）
    uSteps: { value: globalThis.shiosaiLite ? 8 : 14 },
    uTube: { value: new T.Vector4(0, 0, 0, 0) },
    uHex: { value: o.hex ? new T.Vector4(o.x + o.w / 2, o.z + (o.hex === 2 ? 0 : o.d / 2), o.w / 2 - .075, 1) : new T.Vector4(0, 0, 0, 0) }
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
          // 深いほど光の網目は弱く、ぼやける（深さ m ごとに弱まる）
          float dep = mix(.12, 1.0, exp(-(uBoxMax.y - vWP.y) * .14));
          vec2 cuv = vWP.xz * uCausS + vWP.y * uCausS * .2;
          float dd = (uBoxMax.y - vWP.y) * uCausS * .007 + .004, tt = uTime * .5;
          vec3 cs = vec3(caustic(cuv - dd, tt), caustic(cuv, tt), caustic(cuv + dd, tt));
          float sl = .35 + .75 * shaftLight(vWP, uTime);
          // 照明は水面の上から：上を向いた面ほど明るく、深いほど暗い
          outgoingLight += diffuseColor.rgb * uLampCol * (cs * (.04 + cU * cU * .9) * uCaus * sl + cU * .18) * dep * (1.0 - smoothstep(uBoxMax.y - .12, uBoxMax.y + .03, vWP.y));
          ${o.fill ? `// 大きな生き物：水が散らした光が下や横からも回り込む（腹が真っ黒な切り絵に見えないように）
          { float dn = clamp(-vWN.y * (gl_FrontFacing ? 1.0 : -1.0), 0.0, 1.0);
            outgoingLight += diffuseColor.rgb * mix(uScatTop, vec3(.55, .7, .8), .45) * (.32 + .55 * dn) * ${o.fill.toFixed(2)} * (1.0 - smoothstep(uBoxMax.y - .12, uBoxMax.y + .03, vWP.y)); }` : ''}
        }
        #include <opaque_fragment>
        if (outHex(vWP)) discard;
        gl_FragColor.rgb = waterTint(gl_FragColor.rgb, vWP);`)
  }
  const key = mat.customProgramCacheKey?.() || ''
  mat.customProgramCacheKey = () => key + '|water' + (o.sway ? 's' : '') + (o.sand ? 'd' : '') + (o.fill ? 'f' + o.fill : '')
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
        vec2 sg = waterSeg(cameraPosition, rd); float path = max(min(L, sg.y) - sg.x, 0.0);
        gl_FragColor = vec4(exp(-uAbs * path * 1.15), 1.0);
      }`
  })
  const scatter = new T.ShaderMaterial({
    uniforms: U, vertexShader: vs, side: T.BackSide, transparent: true, depthWrite: false,
    blending: T.AdditiveBlending,
    fragmentShader: `uniform float uTime, uVolI; uniform int uSteps; uniform vec3 uLampCol; varying vec3 vWP; ${VNOISE}${WATER}${SHAFT}
      void main(){
        vec3 rd = vWP - cameraPosition; float L = length(rd); rd /= L;
        vec2 sg = waterSeg(cameraPosition, rd); float t0 = sg.x, path = max(min(L, sg.y) - t0, 0.0);
        vec3 Tr = exp(-uAbs * path * 1.15);
        float k = clamp((vWP.y - uBoxMin.y) / max(uBoxMax.y - uBoxMin.y, .01), 0.0, 1.0);
        vec3 col = mix(uScat, uScatTop, k * k) * (1.0 - tMean(Tr));
        // 光の筋：視線に沿って水の中を少しずつ進み、照らされた水が散らす光を集める
        // 長い視線（トンネルや大水槽を奥まで見通すとき）でも間引きの模様が出ないよう、光の筋を集めるのは手前 12 m まで
        // 等間隔に集める（画素ごとのばらつきを入れると、ざらつきとちらつきになる）
        float dt = min(path, 10.0) / float(uSteps);
        float j = .5;
        vec3 acc = vec3(0.0);
        for (int i = 0; i < 14; i++) {
          if (i >= uSteps) break;
          float t = t0 + (float(i) + j) * dt; vec3 p = cameraPosition + rd * t;
          float dep = max(uBoxMax.y - p.y, 0.0);
          acc += exp(-uAbs * (dep + t - t0)) * shaftLight(p, uTime);
        }
        acc *= dt;
        float mu = dot(rd, -uLDir), g = .55, hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5);
        // 上から見下ろすと光の筋を真上から見ることになり、網目のまだらに見えるので弱める
        col += uLampCol * acc * uVolI * (.25 + hg * .4) * mix(1.0, .2, smoothstep(.3, .85, -rd.y));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`
  })
  return [absorb, scatter]
}

/* ---------- 水面 ---------- */
// さざ波は規則的な波（sin の重ね合わせ）ではなく、流れていく雑音の重ね合わせ：同じ模様の繰り返しが見えない
// 上から見ると、屋外は空、屋内は天井（暗め）と照明を映す。浅い角度ほどよく映し、真上からは透けて中が見える
// 水面の高さ：向きと長さの違う波の重ね合わせ（短い波ほど速く進む：深い水の波の速さ）、
// 生き物の航跡（ケルビン波：後ろへ 19.5° の V 字に開く）、しぶきの輪の波。頂点を上下させ、法線も同じ式から
const WAVES = `
uniform vec4 uWake[8], uWakeS[8], uHits[4]; uniform float uCalm, uFine; uniform vec2 uWind;
float waveH(vec2 p, float t, float fine){
  float h = 0.0;
  for (int i = 0; i < NWAVE; i++) {
    float fi = float(i), u = fi / float(NWAVE - 1);
    // 風の向きのまわりに広がる向き（屋内は風がないので、どの向きにも）
    float ang = atan(uWind.y, uWind.x) + (fract(fi * .618 + .13) - .5) * mix(6.2832, 2.2, length(uWind));
    vec2 d = vec2(cos(ang), sin(ang));
    float lam = mix(3.6, .32, u), k = 6.2832 / lam, w = sqrt(9.81 * k);
    float A = uCalm * .042 / k * (.45 + 1.1 * fract(fi * .754 + .31)) * (i > NWAVE / 2 ? fine : 1.0);
    h += A * sin(k * dot(d, p) - w * t + fi * 1.93);
  }
  // 生き物の航跡
  for (int i = 0; i < NWAKE; i++) {
    vec4 W = uWake[i], S = uWakeS[i];
    if (S.y <= 0.0) continue;
    vec2 q = p - W.xy; float sp = length(W.zw), L = S.x, r2 = dot(q, q);
    if (r2 > L * L * 64.0) continue;
    // 体の上の盛り上がりと、体のまわりのくぼみ
    h += S.y * L * .012 * (exp(-r2 / (L * L * .05)) - .5 * exp(-r2 / (L * L * .3)));
    if (sp < .15) continue;
    vec2 dir = W.zw / sp; float along = -dot(q, dir), lat = abs(dot(q, vec2(-dir.y, dir.x)));
    if (along <= 0.0) { h += S.y * L * .01 * exp(-(along * along + lat * lat) / (L * L * .03)) * min(sp / 2.0, 1.0); continue; }
    float kk = 9.81 / max(sp * sp, .6), edge = lat - along * .354;
    float amp = S.y * .035 * sqrt(min(L, 6.0)) * min(sp / 2.5, 1.2) * exp(-along / (L * 5.0));
    float tr = cos(kk * along) * smoothstep(L * .3, -L * .6, edge) * .55;
    float dv = cos(kk * 1.7 * (along * .55 + lat)) * exp(-edge * edge / (L * L * .06 + .05));
    h += amp * (tr + dv);
  }
  // しぶきの輪の波：外へ広がりながら弱まる
  for (int i = 0; i < 4; i++) {
    vec4 hh = uHits[i]; float age = uTime - hh.z;
    if (hh.w > 0.0 && age >= 0.0 && age < 3.5) {
      float r = length(p - hh.xy), q = r - age * 2.6;
      h += hh.w * .09 * cos(q * 7.0) * exp(-2.2 * q * q - .8 * age) * (1.0 - smoothstep(2.4, 3.5, age)) / (1.0 + r * .35);
    }
  }
  return h;
}`
// 細かいさざ波：three.js の水面の法線テクスチャ（MIT ライセンス）を2枚、向きと速さを変えて流す
let NRM = null
function waterNormals() {
  if (!NRM) {
    NRM = new T.TextureLoader().load(new URL('../tank/textures/waternormals.jpg', import.meta.url).href)
    NRM.wrapS = NRM.wrapT = T.RepeatWrapping
  }
  return NRM
}
function surfaceMaterial(U, o = {}) {
  U.uHits = { value: Array.from({ length: 4 }, () => new T.Vector4(0, 0, -5, 0)) }
  U.uWake = { value: Array.from({ length: 8 }, () => new T.Vector4()) }
  U.uWakeS = { value: Array.from({ length: 8 }, () => new T.Vector4()) }
  U.wakeN = 0
  if (!U.uSky) U.uSky = { value: 0 }
  U.uCalm = { value: o.calm ?? .5 }
  U.uWind = { value: new T.Vector2(...(o.wind || [0, 0])) }
  U.uFine = { value: o.fine ?? 1 }
  U.uRim = { value: o.rim ?? 0 }
  const round = o.round ? new T.Vector3(...o.round) : new T.Vector3(0, 0, 0)
  const lite = !!globalThis.shiosaiLite
  const defs = `#define NWAVE ${lite ? 5 : 9}\n#define NWAKE ${lite ? 4 : 8}\n`
  return new T.ShaderMaterial({
    uniforms: { ...U, uRound: { value: round }, uNrm: { value: waterNormals() } }, transparent: true, depthWrite: false, side: T.DoubleSide,
    vertexShader: `${defs}uniform float uTime; varying vec3 vWP; ${WAVES}
      void main(){ vec4 w = modelMatrix * vec4(position, 1.0);
        float far = clamp(9.0 / length(cameraPosition - w.xyz), 0.0, 1.0);
        w.y += waveH(w.xz, uTime, 0.0) * mix(.35, 1.0, far);
        vWP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `${defs}uniform float uTime, uCausS, uSky, uRim; uniform vec3 uLampCol, uLDir, uRound; uniform sampler2D uNrm; varying vec3 vWP; ${CAUSTIC}${VNOISE}${WATER}${WAVES}
      vec2 fineN(vec2 p, float t){
        vec2 a = texture2D(uNrm, p * .23 + vec2(t * .021, t * .013)).rg, b = texture2D(uNrm, p * .41 * mat2(.8, -.6, .6, .8) - vec2(t * .017, -t * .026)).rg;
        vec2 c = texture2D(uNrm, p * .07 + vec2(-t * .008, t * .006)).rg;
        return (a + b - 1.0) * .7 + (c - .5) * .8;
      }
      vec3 env(vec3 r){
        vec3 e;
        if (uSky > .5) {
          // 空：地平線は白っぽく、上ほど青い。雲のむら。太陽のきらめき
          e = mix(vec3(.80, .87, .92), vec3(.30, .52, .78), smoothstep(.0, .65, r.y));
          vec2 cl = r.xz / max(r.y, .08) * 1.3 + uTime * .01;
          e = mix(e, vec3(.93, .95, .97), smoothstep(.55, .8, vnoise(vec3(cl, 1.0))) * .55 * smoothstep(.02, .3, r.y));
          // 太陽は斜め上（真上だと、見下ろした水面に大きな白い点が浮かんで見える）。きらめきは細かく、控えめに
          vec3 sd = normalize(vec3(.5, .62, .42));
          e += vec3(1.0, .95, .85) * (pow(max(dot(r, sd), 0.0), 3000.0) * 3.0 + pow(max(dot(r, sd), 0.0), 80.0) * .12);
          // まわりの観客席や建物：浅い角度では空ではなく、まわりの暗い色を映す
          e = mix(vec3(.13, .17, .23) + vec3(.05, .07, .1) * vnoise(vec3(r.xz * 9.0, 2.0)), e, smoothstep(uRim - .03, uRim + .07, r.y));
        } else {
          // 天井：暗め。照明の列が細長く揺れて映る
          e = mix(vec3(.05, .065, .08), vec3(.30, .34, .37), smoothstep(-.05, .7, r.y));
          float lamp = pow(max(sin(r.x * 7.0 + vWP.x * .25) * sin(r.z * 5.0 + vWP.z * .2), 0.0), 30.0) * smoothstep(.3, .8, r.y);
          e += uLampCol * lamp * 1.8;
        }
        return e;
      }
      void main(){
        if (uRound.z > 0.0 && length(vWP.xz - uRound.xy) > uRound.z) discard;
        if (outHex(vWP)) discard;
        float dist = length(cameraPosition - vWP);
        // 遠くの水面は細かいさざ波を弱める（ちらつかないように）
        float far = clamp(7.0 / dist, .12, 1.0);
        float e = .02 + dist * .002, t = uTime;
        float h0 = waveH(vWP.xz, t, far);
        float hx = waveH(vWP.xz + vec2(e, 0.0), t, far);
        float hz = waveH(vWP.xz + vec2(0.0, e), t, far);
        vec3 n = vec3(-(hx - h0) / e, 1.0, -(hz - h0) / e);
        // 遠くは細かいさざ波をぼかす（ちらつかないよう、弱める）
        n.xz += fineN(vWP.xz, t) * .16 * uFine * (.25 + .75 * uCalm) * mix(.35, 1.0, far);
        n = normalize(n);
        vec3 v = normalize(cameraPosition - vWP);
        bool below = cameraPosition.y < vWP.y;
        // 航跡の白い泡：生き物のすぐ後ろ
        float foam = 0.0;
        for (int i = 0; i < NWAKE; i++) {
          vec4 W = uWake[i], S = uWakeS[i]; if (S.y <= 0.0) continue;
          float sp = length(W.zw); vec2 q = vWP.xz - W.xy, dir = sp > .01 ? W.zw / sp : vec2(1.0, 0.0);
          float along = -dot(q, dir), lat = abs(dot(q, vec2(-dir.y, dir.x))), L = S.x;
          foam += S.y * smoothstep(1.2, 3.5, sp) * exp(-lat * lat / (L * L * .025 + along * .04 * L)) * exp(-max(along, 0.0) / (L * 1.6)) * step(-L * .45, along);
        }
        foam = clamp(foam * (.6 + .8 * vnoise(vec3(vWP.xz * 3.0, t * .8))), 0.0, .85);
        vec3 col; float a;
        if (!below) {
          float c = clamp(dot(v, n), 0.0, 1.0);
          float F = .02 + .98 * pow(1.0 - c, 5.0);
          vec3 r = reflect(-v, n); r.y = abs(r.y);
          // 水の中から上がってくる色：波の斜面ほど少し明るい（光が波を通り抜ける）
          vec3 body = mix(uScat, uScatTop, .35) * .55 + uScatTop * .18 * clamp(1.0 - n.y * 1.0 + .02, 0.0, 1.0) * 8.0;
          col = mix(body, env(r), F);
          a = clamp(mix(.16, 1.0, F), 0.0, .95);
          col = mix(col, vec3(.92, .96, .98) * (uSky > .5 ? 1.0 : .75), foam); a = max(a, foam);
        } else {
          n = -n;
          float c = clamp(dot(v, n), 0.0, 1.0);
          // 水の中から見上げると：真上の円（スネルの窓）の中は空や天井が明るく見え、外は水の中の景色を映す鏡（全反射）
          vec3 tr = refract(-v, n, 1.333);
          float win = dot(tr, tr) > 0.0 ? smoothstep(.0, .12, -tr.y) * smoothstep(.0, .06, dot(tr, tr)) : 0.0;
          float cs = mix(.35, caustic(vWP.xz * uCausS * .7, t * .5), far);
          vec3 mirror = mix(uScat, uScatTop, .55) * 1.25 + uLampCol * cs * .12;
          vec3 through = env(normalize(vec3(tr.x, abs(tr.y), tr.z))) * 1.15 + uLampCol * .12;
          col = mix(mirror, through, win);
          col = mix(col, vec3(.85, .92, .95), foam * .6);
          col = waterTint(col, vWP);
          a = mix(.88, .62, win);
        }
        gl_FragColor = vec4(col, a);
        #include <colorspace_fragment>
      }`
  })
}
// 水面の板：波で上下させるので、細かく分ける（携帯は粗く）
function surfaceGeo(w, d) {
  const lite = globalThis.shiosaiLite, cell = lite ? 1.1 : .55, max = lite ? 70 : 150
  return new T.PlaneGeometry(w, d, Math.max(4, Math.min(max, Math.round(w / cell))), Math.max(4, Math.min(max, Math.round(d / cell))))
}

/* ---------- 水の中を漂う細かい粒：水がゆっくり流れているのが見える ---------- */
function driftMotes(wbox, U, n) {
  const lite = globalThis.shiosaiLite, N = Math.round(n * (lite ? .4 : 1))
  if (N < 4) return null
  const size = wbox.max.clone().sub(wbox.min), pos = new Float32Array(N * 3), seed = new Float32Array(N)
  for (let i = 0; i < N; i++) { pos[i * 3] = Math.random(); pos[i * 3 + 1] = Math.random(); pos[i * 3 + 2] = Math.random(); seed[i] = Math.random() }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('aS', new T.BufferAttribute(seed, 1))
  const m = new T.ShaderMaterial({
    uniforms: { ...U, uMin: { value: wbox.min.clone() }, uSize: { value: size } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `uniform float uTime; uniform vec3 uMin, uSize; attribute float aS; varying float vA; varying vec3 vWP;
      void main(){
        // ゆっくりした流れ（ポンプの水の回り）と、粒ごとの小さなゆらぎ。箱の中でくり返す
        vec3 f = position + vec3(uTime * (.006 + aS * .006), sin(uTime * .05 + aS * 40.0) * .01 - uTime * .0015, uTime * .003 * (aS - .5));
        f += vec3(sin(uTime * .4 + aS * 17.0), sin(uTime * .33 + aS * 29.0), cos(uTime * .37 + aS * 11.0)) * .25 / uSize;
        vec3 w = uMin + fract(f) * uSize; vWP = w;
        vec4 mv = viewMatrix * vec4(w, 1.0);
        vA = smoothstep(18.0, 2.0, -mv.z) * smoothstep(.0, .02, fract(f.x)) * (1.0 - smoothstep(.98, 1.0, fract(f.x)));
        gl_PointSize = clamp(26.0 * (.5 + aS) / -mv.z, 1.0, 5.0);
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uLampCol; varying float vA; varying vec3 vWP; ${WATER}
      void main(){ float r = length(gl_PointCoord - .5) * 2.0; if (r > 1.0 || outHex(vWP)) discard;
        vec3 sc; vec3 Tr = waterT(vWP, sc);
        gl_FragColor = vec4(uLampCol * .28 * (1.0 - r * r) * vA * tMean(Tr), 1.0); }`
  })
  const p = new T.Points(g, m); p.frustumCulled = false; p.renderOrder = 2.2
  return p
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
        // 照明が映るのは立った面だけ（上を向いた面に映すと、上から見たとき水面に白い点が浮かんで見える）
        float lamp = pow(max(sin(r.x * 9. + w.y * .3) * sin(r.z * 7. + w.x * .2), 0.), 40.) * smoothstep(.2, .7, r.y) * 1.4 * (1. - smoothstep(.3, .7, abs(n.y)));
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
const SANDS = { xochimilco: ['#4b4231', '#2c261b'], kuroshio: ['#9c9583', '#6f6b5f'], reef: ['#e3dccb', '#b9ad95'], river: ['#8a8070', '#5d5549'], pond: ['#8f8577', '#61584d'], monster: ['#6e6455', '#4a4339'], none: ['#c9bfa9', '#988e7a'] }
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
// 遠くの魚用の軽い形：頂点を細かい格子（体長の 1/34）でまとめ、つぶれた三角形を捨てる。部品ごとに1対1で作るので入れ替えられる
export function coarse(g, cell = .03) {
  const P = g.attributes.position, N = g.attributes.normal, UV = g.attributes.uv, A = g.attributes.aU
  const src = g.index ? g.index.array : null, nTri = (src ? src.length : P.count) / 3
  if (nTri < 2500) return null
  const map = new Map(), remap = new Int32Array(P.count), keep = []
  for (let i = 0; i < P.count; i++) {
    const k = Math.floor(P.getX(i) / cell) + ',' + Math.floor(P.getY(i) / cell) + ',' + Math.floor(P.getZ(i) / cell) + ',' + (N && N.getZ(i) > 0 ? 1 : 0)
    let j = map.get(k); if (j == null) { j = keep.length; map.set(k, j); keep.push(i) } remap[i] = j
  }
  const idx = []
  for (let t = 0; t < nTri; t++) {
    const a = remap[src ? src[t * 3] : t * 3], b = remap[src ? src[t * 3 + 1] : t * 3 + 1], c = remap[src ? src[t * 3 + 2] : t * 3 + 2]
    if (a !== b && b !== c && a !== c) idx.push(a, b, c)
  }
  const out = new T.BufferGeometry(), pick = (attr, n) => { if (!attr) return; const arr = new Float32Array(keep.length * n); keep.forEach((i, j) => { for (let q = 0; q < n; q++) arr[j * n + q] = attr.array[i * n + q] }); out.setAttribute(attr === P ? 'position' : attr === N ? 'normal' : attr === UV ? 'uv' : 'aU', new T.BufferAttribute(arr, n)) }
  pick(P, 3); pick(N, 3); pick(UV, 2); pick(A, 1)
  out.setIndex(idx)
  return idx.length / 3 < nTri * .8 ? out : null
}
export function loadEnv(name) {
  return ENVM[name] ||= (async () => {
    const url = new URL(name + '.glb', ENVDIR).href
    let buf
    try { const r = await fetch(url); if (!r.ok) throw 0; buf = await r.arrayBuffer() }
    catch { const r = await fetch(url + '.json'); const s = atob(await r.json()), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); buf = u.buffer }
    const g = await new Promise((res, rej) => loader.parse(buf, '', res, rej))
    let mesh; g.scene.traverse(o => { if (o.isMesh && !mesh) mesh = o })
    const geo = mesh.geometry, m = mesh.material; geo.computeBoundingBox()
    // 遠くから見るとき用の軽い形（大きさの 1/34 の格子でまとめる）
    const bs = geo.boundingBox.getSize(new T.Vector3()), lo = coarse(geo, Math.max(bs.x, bs.y, bs.z) / 34)
    if (lo) { lo.computeBoundingBox(); lo.computeBoundingSphere(); geo.userData.lo = lo }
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
  // 水路：黒い泥に、沈んだ枝と水草。岩は少し
  xochimilco: { rock: ['gabbro'], tint: [.8, .82, .74], n: .12, r: [.08, .2], stem: 'egeria_lo', wood: ['dead_quiver_branch_01', 'dead_quiver_branch_02'] },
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
  const hole = floor.userData.hole
  const edgePoint = (m) => {
    for (let k = 0; k < 12; k++) { const p = edgePoint1(m); if (!hole || !hole(p[0])) return p }
    return [hole ? -1e4 : 0, 0]
  }
  const edgePoint1 = (m) => {
    const side = R()
    let x, z
    if (side < .5) { x = rr(box.min.x + m, box.max.x - m); z = R() < .5 ? box.min.z + m + rr(0, d * .2) : box.max.z - m - rr(0, d * .2) }
    else { z = rr(box.min.z + m, box.max.z - m); x = R() < .5 ? box.min.x + m + rr(0, w * .2) : box.max.x - m - rr(0, w * .2) }
    return [x, z]
  }
  const add = (e, mat, x, z, sx, sy, sz, ry, sink = 0) => {
    const m = new T.Mesh(e.geo, mat); m.scale.set(sx, sy, sz); m.rotation.y = ry
    m.position.set(x, fy(x, z) - e.bb.min.y * sy - sink, z); m.castShadow = false; m.receiveShadow = true; m.userData.deco = true; grp.add(m); return m
  }
  // スマホは岩とサンゴの数を減らす（1つずつ描くので、数がそのまま重さになる）
  const LITE = !!globalThis.shiosaiLite
  const rocks = Math.max(2, Math.min(LITE ? 8 : 18, Math.round(w * d * E.n * (LITE ? .6 : 1))))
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
    for (const [x0, z0, r] of spots) for (let k = 0; k < (LITE ? 2 : 3); k++) {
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
      m.position.set(x, fy(x, z) - e.bb.min.y * k * .2 - .03, z); m.userData.deco = true; grp.add(m)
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
        if (hole && hole(x)) continue
        const h = Math.min(hgt * rr(.6, 1.1), box.max.y - .03 - y0), k = h / h0
        q.setFromEuler(eu.set(rr(-.12, .12), rr(0, TAU), rr(-.12, .12)))
        p.set(x, y0 - e.bb.min.y * k - .01, z); sv.set(k * .75, k, k * .75)
        im.setMatrixAt(i, mt.compose(p, q, sv)); im.setColorAt(i, col.setRGB(.75, 1, .6).multiplyScalar(rr(1.3, 1.8)))
      }
      im.frustumCulled = false; im.userData.deco = true; grp.add(im)
    }
  }
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))

/* ---------- 水槽ひとつ分 ---------- */
// 大水槽の奥：館の壁が透けて黒く見えないよう、深い海の青のグラデーションを貼る
let DEEP = null
const BACKS = new Map()
function backTex(top, deep) {
  const k = top.getHexString() + deep.getHexString()
  if (BACKS.has(k)) return BACKS.get(k)
  const c = document.createElement('canvas'); c.width = 256; c.height = 256
  const g = c.getContext('2d'), r = g.createLinearGradient(0, 0, 0, 256)
  const t = top.clone().multiplyScalar(1.05), m2 = top.clone().lerp(deep, .55), d = deep.clone().multiplyScalar(.7)
  r.addColorStop(0, '#' + t.getHexString()); r.addColorStop(.4, '#' + m2.getHexString()); r.addColorStop(1, '#' + d.getHexString())
  g.fillStyle = r; g.fillRect(0, 0, 256, 256)
  // 上から差し込むうっすらとした光の帯と、にじんだまだら
  g.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 9; i++) {
    const x = Math.random() * 256, w = 8 + Math.random() * 26, lg = g.createLinearGradient(0, 0, 0, 220)
    lg.addColorStop(0, 'rgba(255,255,255,.10)'); lg.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = lg; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + w, 0); g.lineTo(x + w * 1.8 + 20, 220); g.lineTo(x - 20, 220); g.fill()
  }
  g.globalCompositeOperation = 'source-over'
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * .05})`; g.beginPath(); g.arc(Math.random() * 256, 120 + Math.random() * 136, 10 + Math.random() * 30, 0, 7); g.fill() }
  const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; tx.wrapS = T.RepeatWrapping
  BACKS.set(k, tx); return tx
}
function deepTex() {
  if (DEEP) return DEEP
  const c = document.createElement('canvas'); c.width = 4; c.height = 256
  const g = c.getContext('2d'), r = g.createLinearGradient(0, 0, 0, 256)
  r.addColorStop(0, '#3fa6e0'); r.addColorStop(.35, '#1a6fb0'); r.addColorStop(1, '#06294d')
  g.fillStyle = r; g.fillRect(0, 0, 4, 256)
  DEEP = new T.CanvasTexture(c); DEEP.colorSpace = T.SRGBColorSpace
  return DEEP
}
// 奥が陸の水槽（川やジャングルの水辺）：水は手前の水位まで。奥の land(m) は陸
export function landClip(o, b) {
  if (!o.land) return b
  const s = o.landSide, d = o.land
  if (s === 'n') b.min.z = Math.max(b.min.z, o.z + d)
  if (s === 's') b.max.z = Math.min(b.max.z, o.z + o.d - d)
  if (s === 'w') b.min.x = Math.max(b.min.x, o.x + d)
  if (s === 'e') b.max.x = Math.min(b.max.x, o.x + o.w - d)
  b.max.y = Math.min(b.max.y, o.wl - .13)
  return b
}
export function makeTank(o, theme, opt = {}) {
  const f = Math.min(.49, o.h * .28)
  // 水の入っている範囲：ガラスの内側、底の砂利の上から水面まで（奥が陸なら、手前の水位まで）
  const b0 = o.base || 0
  const wbox = landClip(o, { min: new T.Vector3(o.x + .075, b0 + f + .075, o.z + .075), max: new T.Vector3(o.x + o.w - .075, b0 + o.h - .13, o.z + o.d - .075) })
  if (o.land && theme !== 'xochimilco') theme = 'river'
  const U = tankUniforms(o, wbox)
  const grp = new T.Group(); grp.name = 'tank-water'
  const size = wbox.max.clone().sub(wbox.min), mid = wbox.max.clone().add(wbox.min).multiplyScalar(.5)
  const boxGeo = new T.BoxGeometry(size.x, size.y, size.z)
  const [absorb, scatter] = volumeMaterials(U)
  const v1 = new T.Mesh(boxGeo, absorb), v2 = new T.Mesh(boxGeo, scatter)
  v1.position.copy(mid); v2.position.copy(mid); v1.renderOrder = 1; v2.renderOrder = 1.5
  const surf = new T.Mesh(surfaceGeo(size.x, size.z), surfaceMaterial(U, { calm: o.h >= 6 ? .45 : .3 }))
  surf.rotation.x = -Math.PI / 2; surf.position.set(mid.x, wbox.max.y, mid.z); surf.renderOrder = 2.5
  const floor = sandFloor(wbox, theme, U, o.id * 31 + 7)
  grp.add(v1, v2, surf, floor)
  const motes = driftMotes(wbox, U, Math.min(700, size.x * size.y * size.z * .35) * (o.tone === 4 ? .25 : 1)); if (motes) grp.add(motes)
  // 水槽の中を通るトンネル：手前のガラスから奥へ、アクリルの管。管の中は空気（水の描き方で抜く）、砂と岩も管の下には置かない
  let tubeInfo = null
  if (o.tube != null) {
    const c = o.tube
    U.uTube.value.set(1, c, TUBE_R, 1)
    const fp = floor.geometry.attributes.position
    for (let i = 0; i < fp.count; i++) if (Math.abs(fp.getX(i) + floor.position.x - c) < TUBE_R + .15) fp.setY(i, -floor.position.y - .4)
    fp.needsUpdate = true; floor.geometry.computeVertexNormals()
    const prev = floor.userData.height
    floor.userData.hole = (x) => Math.abs(x - c) < TUBE_R + 1.2
    floor.userData.height = (x, z) => prev(x, z)
    grp.add(tubeShell('z', c, wbox.min.z - .3, wbox.max.z + .3, false))
    tubeInfo = { axis: 'z', c, cy: TUBE_CY, R: TUBE_R }
  }
  // 外洋の大水槽：澄んだ明るい青、奥と左右の青い背景、水面の上の照明
  const ocean = theme === 'whaleshark' || theme === 'kuroshio'
  if (ocean) {
    const big = theme === 'whaleshark' || o.h >= 6
    U.uAbs.value.set(.24, .05, .028); U.uScat.value.set(big ? '#0b4f86' : '#08406c'); U.uScatTop.value.set(big ? '#3aa6e6' : '#2a8fcc')
    U.uVolI.value = big ? .55 : .45; U.uCaus.value = 1.4
    const mat = new T.MeshBasicMaterial({ map: deepTex(), toneMapped: false, fog: false })
    const H = size.y, back = { n: 'n', s: 's', e: 'e', w: 'w' }[opt.back] || 'n'
    const sides = back === 'n' || back === 's' ? [back, 'e', 'w'] : [back, 'n', 's']
    for (const sd of sides) {
      const along = sd === 'n' || sd === 's', w = along ? size.x : size.z
      let geo = new T.PlaneGeometry(w, H)
      if (o.tube != null && sd === back && along) {
        // 管が奥へ抜ける所：半円の穴
        const sh = new T.Shape(); sh.moveTo(-w / 2, -H / 2); sh.lineTo(w / 2, -H / 2); sh.lineTo(w / 2, H / 2); sh.lineTo(-w / 2, H / 2); sh.lineTo(-w / 2, -H / 2)
        const hx = (o.tube - mid.x) * (sd === 's' ? -1 : 1), hy = TUBE_CY - mid.y, hole = new T.Path()
        hole.moveTo(hx - TUBE_R - .05, -H / 2); hole.lineTo(hx - TUBE_R - .05, hy); hole.absarc(hx, hy, TUBE_R + .05, Math.PI, 0, true); hole.lineTo(hx + TUBE_R + .05, -H / 2); hole.lineTo(hx - TUBE_R - .05, -H / 2)
        sh.holes.push(hole); geo = new T.ShapeGeometry(sh, 48)
        const p = geo.attributes.position, uv = geo.attributes.uv
        for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + w / 2) / w, (p.getY(i) + H / 2) / H)
      }
      const pl = new T.Mesh(geo, mat)
      // 奥の壁から離す（遠くから見ると、近すぎる面どうしがちらついて、壁の目地が点々に透ける）
      const e = Math.max(size.x, size.z) > 60 ? 1.2 : .5
      if (sd === 'n') { pl.position.set(mid.x, mid.y, wbox.min.z + e) }
      if (sd === 's') { pl.position.set(mid.x, mid.y, wbox.max.z - e); pl.rotation.y = Math.PI }
      if (sd === 'w') { pl.position.set(wbox.min.x + e, mid.y, mid.z); pl.rotation.y = Math.PI / 2 }
      if (sd === 'e') { pl.position.set(wbox.max.x - e, mid.y, mid.z); pl.rotation.y = -Math.PI / 2 }
      if (sd !== back) pl.scale.x = .999
      pl.renderOrder = .5; grp.add(pl)
    }
    // 水面の上の照明（天井の梁を隠し、上から明るく照らす）
    // 上が空の水槽（屋上に飼育員の場所がある）には付けない：上から見ると、水面に光る板が浮いて見える
    if (!opt.sky) {
      const lamp = new T.Mesh(new T.PlaneGeometry(size.x, size.z), new T.MeshBasicMaterial({ color: new T.Color(1.15, 1.3, 1.45), toneMapped: false, fog: false }))
      lamp.rotation.x = Math.PI / 2; lamp.position.set(mid.x, o.h + .12, mid.z); grp.add(lamp)
    }
  }
  if (!ocean && opt.back && o.h >= 1.2 && !o.land) {
    // 奥の壁：水槽の水の色の背景（上ほど明るい）。建物の壁が透けて見えると、空の箱のように見えるので
    const H = size.y, sd = opt.back, along = sd === 'n' || sd === 's', w = along ? size.x : size.z
    const pl = new T.Mesh(new T.PlaneGeometry(w, H + .1), new T.MeshBasicMaterial({ map: backTex(U.uScatTop.value, U.uScat.value), toneMapped: false, fog: false }))
    // 大きな水槽ほど奥の壁から離す（遠くから見ると、近すぎる面どうしで壁の目地が点々に透ける）
    const e = Math.min(Math.max(size.x, size.z) > 60 ? 1.2 : .25, (along ? size.z : size.x) * .06)
    if (sd === 'n') pl.position.set(mid.x, mid.y, wbox.min.z + e)
    if (sd === 's') { pl.position.set(mid.x, mid.y, wbox.max.z - e); pl.rotation.y = Math.PI }
    if (sd === 'w') { pl.position.set(wbox.min.x + e, mid.y, mid.z); pl.rotation.y = Math.PI / 2 }
    if (sd === 'e') { pl.position.set(wbox.max.x - e, mid.y, mid.z); pl.rotation.y = -Math.PI / 2 }
    pl.renderOrder = .5; grp.add(pl)
  }
  if (opt.sky) { if (U.uSky) U.uSky.value = 1; else U.uSky = { value: 1 } }
  let alive = true
  decorate(grp, wbox, theme, U, floor, o.id, () => alive)
  return {
    group: grp, U, wbox, tube: tubeInfo,
    dispose() {
      alive = false
      // 岩や水草のスキャンの形は、ほかの水槽と共有しているので捨てない
      boxGeo.dispose(); surf.geometry.dispose(); floor.geometry.dispose(); motes?.geometry.dispose()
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
export function makePool(o, outdoor = false, win = null) {
  const h = o.depth
  // 水の入っている範囲：プールの内壁の内側、底から水面まで
  const wbox = { min: new T.Vector3(o.x + .25, -h + .02, o.z + .25), max: new T.Vector3(o.x + o.w - .25, .074, o.z + o.d - .25) }
  // 観覧窓の辺は、窓のアクリル（プールの外枠）まで水が来る
  const inner = { min: wbox.min.clone(), max: wbox.max.clone() }
  if (win) { if (win.side === 'n') wbox.min.z = o.z; if (win.side === 's') wbox.max.z = o.z + o.d; if (win.side === 'w') wbox.min.x = o.x; if (win.side === 'e') wbox.max.x = o.x + o.w }
  const U = tankUniforms(o, wbox)
  U.uAbs.value.set(...POOL_WATER.abs); U.uScat.value.set(POOL_WATER.scat); U.uScatTop.value.set(POOL_WATER.top)
  U.uLampCol.value.set(outdoor ? '#fff3dc' : '#e8f6ff')
  U.uCaus.value = outdoor ? 1.5 : 1.05; U.uCausS.value = .9; U.uShaftS.value = .9; U.uVolI.value = outdoor ? .3 : .22
  if (outdoor) U.uLDir.value.set(-.35, -1, .3).normalize()
  U.uSky = { value: outdoor ? 1 : 0 }
  const grp = new T.Group(); grp.name = 'pool-water'
  const size = wbox.max.clone().sub(wbox.min), mid = wbox.max.clone().add(wbox.min).multiplyScalar(.5)
  const RR = o.round ? o.w / 2 - .25 : 0
  const boxGeo = o.round ? new T.CylinderGeometry(RR, RR, size.y, 96) : new T.BoxGeometry(size.x, size.y, size.z)
  const [absorb, scatter] = volumeMaterials(U)
  const v1 = new T.Mesh(boxGeo, absorb), v2 = new T.Mesh(boxGeo, scatter)
  v1.position.copy(mid); v2.position.copy(mid); v1.renderOrder = 1; v2.renderOrder = 1.5
  const surf = new T.Mesh(o.round ? surfaceGeo(RR * 2, RR * 2) : surfaceGeo(size.x, size.z), surfaceMaterial(U, { calm: outdoor ? 1 : .55, wind: outdoor ? [.8, .35] : [0, 0], round: o.round ? [mid.x, mid.z, RR] : null, rim: o.show ? .3 : .1 }))
  surf.rotation.x = -Math.PI / 2; surf.position.set(mid.x, wbox.max.y, mid.z); surf.renderOrder = 2.5
  // タイル張りの底と内壁（1枚 .5 m）
  const geos = []
  if (o.round) {
    const fl = new T.CircleGeometry(RR, 96), fu = fl.attributes.uv, fp = fl.attributes.position
    for (let i = 0; i < fu.count; i++) fu.setXY(i, fp.getX(i) / 4, fp.getY(i) / 4)
    fl.rotateX(-Math.PI / 2); fl.translate(mid.x, wbox.min.y - .015, mid.z); geos.push(fl)
    const wl = new T.CylinderGeometry(RR + .002, RR + .002, size.y + .1, 96, 1, true), wu = wl.attributes.uv
    for (let i = 0; i < wu.count; i++) wu.setXY(i, wu.getX(i) * Math.PI * 2 * RR / 4, wu.getY(i) * (size.y + .1) / 4)
    wl.translate(mid.x, mid.y, mid.z); geos.push(wl)
  }
  const tile = (w, ht, x, y, z, ry, rx = 0) => {
    const g = new T.PlaneGeometry(w, ht); const uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 4, uv.getY(i) * ht / 4)
    g.rotateX(rx); g.rotateY(ry); g.translate(x, y, z); geos.push(g)
  }
  const e = .002, ib = inner, isz = ib.max.clone().sub(ib.min), imid = ib.max.clone().add(ib.min).multiplyScalar(.5)
  const y0 = ib.min.y - .05, y1 = ib.max.y + .05
  tile(size.x, size.z, mid.x, wbox.min.y - .015, mid.z, 0, -Math.PI / 2)
  // 内壁の1面を、窓の穴を避けて張る（a：壁に沿った位置、y：高さ）
  const side = (sd, A0, A1, Y0, Y1) => {
    if (A1 - A0 < .01 || Y1 - Y0 < .01) return
    const a = (A0 + A1) / 2, y = (Y0 + Y1) / 2, w = A1 - A0, ht = Y1 - Y0
    if (sd === 'n') tile(w, ht, a, y, ib.min.z + e, 0); else if (sd === 's') tile(w, ht, a, y, ib.max.z - e, Math.PI)
    else if (sd === 'w') tile(w, ht, ib.min.x + e, y, a, Math.PI / 2); else tile(w, ht, ib.max.x - e, y, a, -Math.PI / 2)
  }
  for (const sd of o.round ? [] : ['n', 's', 'w', 'e']) {
    const A0 = sd === 'n' || sd === 's' ? ib.min.x : ib.min.z, A1 = sd === 'n' || sd === 's' ? ib.max.x : ib.max.z
    if (win && win.side === sd) {
      side(sd, A0, win.a0, y0, y1); side(sd, win.a1, A1, y0, y1)
      side(sd, win.a0, win.a1, y0, win.y0); side(sd, win.a0, win.a1, win.y1, y1)
    } else side(sd, A0, A1, y0, y1)
  }
  const shellGeo = mergeGeos(geos)
  const shell = new T.Mesh(shellGeo, waterPatch(new T.MeshStandardMaterial({ map: tileTex(), roughness: .35, metalness: 0, side: o.round ? T.DoubleSide : T.FrontSide }), U))
  shell.receiveShadow = true
  grp.add(v1, v2, surf, shell)
  // 観覧窓の厚いアクリル（プールの外枠の面）
  if (win) {
    const w = win.a1 - win.a0, ht = win.y1 - win.y0, g = new T.PlaneGeometry(w, ht), a = (win.a0 + win.a1) / 2, y = (win.y0 + win.y1) / 2
    if (win.side === 'n') g.translate(a, y, o.z - .005); else if (win.side === 's') { g.rotateY(Math.PI); g.translate(a, y, o.z + o.d + .005) }
    else if (win.side === 'w') { g.rotateY(Math.PI / 2); g.translate(o.x - .005, y, a) } else { g.rotateY(-Math.PI / 2); g.translate(o.x + o.w + .005, y, a) }
    const pane = new T.Mesh(g, tubeGlass()); pane.renderOrder = 3; grp.add(pane)
  }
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


/* ---------- アクリルトンネルの水槽 ----------
   t：トンネルの通路（床のマス x, z, w, d）と水の高さ h。通路の両側に side m ずつ水が広がり、
   通路の上を半円のアクリルの管が通る。管の中は水がない（uTube） */
export const TUBE_R = 2.75, TUBE_CY = .2
// アクリルの管と継ぎ目の金具・足もとの明かり（axis の向きに a0 から a1 まで、中心 c）
function tubeShell(axis, c, a0, a1, capped = true) {
  const along = axis === 'x', grp = new T.Group()
  const basis = along ? new T.Matrix4().makeBasis(new T.Vector3(0, 0, 1), new T.Vector3(1, 0, 0), new T.Vector3(0, 1, 0)) : new T.Matrix4().makeBasis(new T.Vector3(-1, 0, 0), new T.Vector3(0, 0, 1), new T.Vector3(0, 1, 0))
  const at = new T.Matrix4().makeTranslation(along ? (a0 + a1) / 2 : c, TUBE_CY, along ? c : (a0 + a1) / 2)
  const tg = new T.CylinderGeometry(TUBE_R, TUBE_R, a1 - a0, 96, 1, true, -Math.PI / 2, Math.PI); tg.applyMatrix4(new T.Matrix4().multiplyMatrices(at, basis))
  const tube = new T.Mesh(tg, tubeGlass()); tube.renderOrder = 3
  // 奥の端：半円のアクリルの板
  const cap = new T.Mesh(new T.CircleGeometry(TUBE_R, 48, 0, Math.PI), tubeGlass()); cap.renderOrder = 3
  if (along) { cap.rotation.y = Math.PI / 2; cap.position.set(a0, TUBE_CY, c) } else cap.position.set(c, TUBE_CY, a0)
  const ribs = [], n = Math.max(2, Math.round((a1 - a0) / 3.2))
  for (let i = 0; i <= n; i++) {
    const g = new T.TorusGeometry(TUBE_R + .02, .05, 8, 64, Math.PI)
    if (along) g.rotateY(Math.PI / 2)
    const u = a0 + (a1 - a0) * i / n
    g.translate(along ? u : c, TUBE_CY, along ? c : u); ribs.push(g)
  }
  for (const sgn of [-1, 1]) { const b = new T.BoxGeometry(along ? a1 - a0 : .14, TUBE_CY + .05, along ? .14 : a1 - a0); b.translate(along ? (a0 + a1) / 2 : c + sgn * (TUBE_R - .02), (TUBE_CY + .05) / 2, along ? c + sgn * (TUBE_R - .02) : (a0 + a1) / 2); ribs.push(b) }
  const rib = new T.Mesh(mergeAny(ribs), new T.MeshStandardMaterial({ color: '#8b98a0', roughness: .35, metalness: .7 }))
  const leds = []
  for (const sgn of [-1, 1]) { const b = new T.BoxGeometry(along ? a1 - a0 : .03, .025, along ? .03 : a1 - a0); b.translate(along ? (a0 + a1) / 2 : c + sgn * (TUBE_R - .12), .03, along ? c + sgn * (TUBE_R - .12) : (a0 + a1) / 2); leds.push(b) }
  const led = new T.Mesh(mergeAny(leds), new T.MeshBasicMaterial({ color: '#7fe9ff' }))
  grp.add(tube, rib, led); if (capped) grp.add(cap)
  return grp
}
export function makeTunnel(t, theme, side) {
  const along = t.w >= t.d, len = along ? t.w : t.d, cu = along ? t.z + t.d / 2 : t.x + t.w / 2, H = t.h, END = .35
  const a0 = (along ? t.x : t.z) + END, a1 = (along ? t.x + t.w : t.z + t.d) - END
  const box = (u0, u1, y0, y1) => along ? { min: new T.Vector3(a0, y0, u0), max: new T.Vector3(a1, y1, u1) } : { min: new T.Vector3(u0, y0, a0), max: new T.Vector3(u1, y1, a1) }
  const wbox = box(cu - side, cu + side, 0, H)
  const U = tankUniforms({ tone: 2 }, wbox)
  U.uTube.value.set(along ? 0 : 1, cu, TUBE_R, 1)
  U.uLampCol.value.set('#eaf6ff'); U.uLDir.value.set(.12, -1, .08).normalize()
  U.uCaus.value = 1.5; U.uCausS.value = 1.1; U.uShaftS.value = .95; U.uVolI.value = .5
  if (theme === 'reef') { U.uAbs.value.set(.36, .07, .05); U.uScat.value.set('#03344f'); U.uScatTop.value.set('#1a7fa3'); U.uVolI.value = .38 }
  const grp = new T.Group(); grp.name = 'tunnel-water'
  const size = wbox.max.clone().sub(wbox.min), mid = wbox.max.clone().add(wbox.min).multiplyScalar(.5)
  const boxGeo = new T.BoxGeometry(size.x, size.y, size.z)
  const [absorb, scatter] = volumeMaterials(U)
  const v1 = new T.Mesh(boxGeo, absorb), v2 = new T.Mesh(boxGeo, scatter)
  v1.position.copy(mid); v2.position.copy(mid); v1.renderOrder = 1; v2.renderOrder = 1.5
  const surf = new T.Mesh(surfaceGeo(size.x, size.z), surfaceMaterial(U, { calm: .4 }))
  surf.rotation.x = -Math.PI / 2; surf.position.set(mid.x, H, mid.z); surf.renderOrder = 2.5
  grp.add(v1, v2, surf)
  // 両側の砂地と岩（管のすぐ脇まで）
  const sand = theme === 'reef' ? 'reef' : 'kuroshio', floors = [], geos = []
  let alive = true
  for (const [u0, u1, k] of [[cu - side, cu - TUBE_R + .05, 1], [cu + TUBE_R - .05, cu + side, 2]]) {
    const sb = box(u0, u1, 0, H), f = sandFloor(sb, sand, U, Math.round(cu * 7 + k * 13))
    grp.add(f); floors.push(f)
    decorate(grp, sb, sand, U, f, Math.round(a0 * 3 + k), () => alive)
  }
  // 水槽の壁：両側と両端（端の壁には管の形の穴）。外から見るとコンクリート、水の中からは深い青に見える
  const wall = waterPatch(new T.MeshStandardMaterial({ color: '#56656c', roughness: .95 }), U)
  const place = (g, mtx) => { g.applyMatrix4(mtx); geos.push(g) }
  const basis = along ? new T.Matrix4().makeBasis(new T.Vector3(0, 0, -1), new T.Vector3(0, 1, 0), new T.Vector3(1, 0, 0)) : new T.Matrix4()
  for (const sgn of [-1, 1]) {
    const g = new T.BoxGeometry(along ? len : .35, H + .45, along ? .35 : len)
    g.translate(along ? (a0 + a1) / 2 : cu + sgn * (side + .175), (H + .45) / 2, along ? cu + sgn * (side + .175) : (a0 + a1) / 2); geos.push(g)
  }
  const sh = new T.Shape(); sh.moveTo(-side - .35, -.04); sh.lineTo(side + .35, -.04); sh.lineTo(side + .35, H + .45); sh.lineTo(-side - .35, H + .45); sh.closePath()
  const hole = new T.Path(); const r = TUBE_R + .06
  hole.moveTo(r, 0); hole.lineTo(r, TUBE_CY); hole.absarc(0, TUBE_CY, r, 0, Math.PI, false); hole.lineTo(-r, 0); hole.closePath(); sh.holes.push(hole)
  // 端の壁は水の外（館内の側）にあるので、水の色を乗せない暗いコンクリートにする
  const ends = []
  for (const at of [a0 - END, a1]) {
    const g = new T.ExtrudeGeometry(sh, { depth: END, bevelEnabled: false, curveSegments: 40 })
    g.deleteAttribute('uv'); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2))
    g.applyMatrix4(new T.Matrix4().makeTranslation(along ? at : cu, 0, along ? cu : at).multiply(basis)); ends.push(g)
  }
  const endWalls = new T.Mesh(mergeAny(ends), new T.MeshStandardMaterial({ color: '#1d2a33', roughness: .9 })); endWalls.receiveShadow = true
  grp.add(endWalls)
  const walls = new T.Mesh(mergeAny(geos), wall); walls.castShadow = true; walls.receiveShadow = true
  grp.add(walls)
  // 水の内側の四方に深い青の背景（館の壁が透けて縞や黒い箱に見えないように）。端の面には管の形の穴
  {
    const deep = new T.MeshBasicMaterial({ map: deepTex(), toneMapped: false, fog: false, side: T.DoubleSide }), bg = [], IN = .3
    for (const sgn of [-1, 1]) {
      const g = new T.PlaneGeometry(a1 - a0, H); if (along) g.translate((a0 + a1) / 2, H / 2, cu + sgn * (side - IN)); else { g.rotateY(Math.PI / 2); g.translate(cu + sgn * (side - IN), H / 2, (a0 + a1) / 2) }
      bg.push(g)
    }
    const s2 = new T.Shape(); s2.moveTo(-side, 0); s2.lineTo(side, 0); s2.lineTo(side, H); s2.lineTo(-side, H); s2.closePath()
    const h2 = new T.Path(), r2 = TUBE_R + .12
    h2.moveTo(r2, 0); h2.lineTo(r2, TUBE_CY); h2.absarc(0, TUBE_CY, r2, 0, Math.PI, false); h2.lineTo(-r2, 0); h2.closePath(); s2.holes.push(h2)
    for (const at of [a0 + IN, a1 - IN]) {
      const g = new T.ShapeGeometry(s2, 40)
      // 背景の色は高さで決まるので、形の高さを uv にする
      const p = g.attributes.position, uv = g.attributes.uv
      for (let i = 0; i < p.count; i++) uv.setXY(i, .5, p.getY(i) / H)
      g.applyMatrix4(new T.Matrix4().makeTranslation(along ? at : cu, 0, along ? cu : at).multiply(basis)); bg.push(g)
    }
    for (const g of bg) { const m = new T.Mesh(g, deep); m.renderOrder = .5; grp.add(m) }
  }
  // アクリルの管・継ぎ目の金具・足もとの明かり
  const tubeBasis = along ? new T.Matrix4().makeBasis(new T.Vector3(0, 0, 1), new T.Vector3(1, 0, 0), new T.Vector3(0, 1, 0)) : new T.Matrix4().makeBasis(new T.Vector3(-1, 0, 0), new T.Vector3(0, 0, 1), new T.Vector3(0, 1, 0))
  const at = new T.Matrix4().makeTranslation(along ? (a0 + a1) / 2 - END / 2 + END / 2 : cu, TUBE_CY, along ? cu : (a0 + a1) / 2)
  const tg = new T.CylinderGeometry(TUBE_R, TUBE_R, a1 - a0 + 2 * END, 96, 1, true, -Math.PI / 2, Math.PI); tg.applyMatrix4(new T.Matrix4().multiplyMatrices(at, tubeBasis))
  const tube = new T.Mesh(tg, tubeGlass()); tube.renderOrder = 3
  const ribs = []
  const n = Math.max(2, Math.round((a1 - a0) / 3.2))
  for (let i = 0; i <= n; i++) {
    const g = new T.TorusGeometry(TUBE_R + .02, .05, 8, 64, Math.PI)
    if (along) g.rotateY(Math.PI / 2)
    const u = a0 + (a1 - a0) * i / n
    g.translate(along ? u : cu, TUBE_CY, along ? cu : u); ribs.push(g)
    // 管の足もと：柱の付け根
    for (const sgn of [-1, 1]) { const b = new T.BoxGeometry(.16, TUBE_CY + .02, .16); b.translate(along ? u : cu + sgn * TUBE_R, (TUBE_CY + .02) / 2, along ? cu + sgn * TUBE_R : u); ribs.push(b) }
  }
  for (const sgn of [-1, 1]) { const b = new T.BoxGeometry(along ? a1 - a0 : .14, TUBE_CY, along ? .14 : a1 - a0); b.translate(along ? (a0 + a1) / 2 : cu + sgn * (TUBE_R - .02), TUBE_CY / 2, along ? cu + sgn * (TUBE_R - .02) : (a0 + a1) / 2); ribs.push(b) }
  const rib = new T.Mesh(mergeAny(ribs), new T.MeshStandardMaterial({ color: '#8b98a0', roughness: .35, metalness: .7 }))
  const leds = []
  for (const sgn of [-1, 1]) { const b = new T.BoxGeometry(along ? a1 - a0 : .03, .025, along ? .03 : a1 - a0); b.translate(along ? (a0 + a1) / 2 : cu + sgn * (TUBE_R - .12), .03, along ? cu + sgn * (TUBE_R - .12) : (a0 + a1) / 2); leds.push(b) }
  const led = new T.Mesh(mergeAny(leds), new T.MeshBasicMaterial({ color: '#7fe9ff' }))
  grp.add(tube, rib, led)
  return {
    group: grp, U, wbox, tube: { axis: along ? 'x' : 'z', c: cu, cy: TUBE_CY, R: TUBE_R },
    dispose() { alive = false; grp.traverse(o => { if (o.isMesh && o.geometry && !o.userData.shared) o.geometry.dispose() }); grp.removeFromParent() }
  }
}
// 形をまとめて1つにする（uv のない形も可）
function mergeAny(list) {
  const P = [], N = [], I = []
  for (const g0 of list) {
    const g = g0.index ? g0 : g0, b = P.length / 3, p = g.attributes.position
    if (!g.attributes.normal) g.computeVertexNormals()
    const n = g.attributes.normal
    for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)) }
    if (g.index) for (const k of g.index.array) I.push(b + k); else for (let i = 0; i < p.count; i++) I.push(b + i)
    g0.dispose()
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setIndex(I)
  return g
}
// アクリルの管：ほとんど透明。浅い角度ほど部屋や水面の明るさを映し、厚みの縁がうっすら見える
function tubeGlass() {
  return new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide,
    vertexShader: `varying vec3 n, w; void main(){ vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; n = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `varying vec3 n, w;
      void main(){
        vec3 d = normalize(cameraPosition - w);
        float c = abs(dot(d, n));
        float F = .03 + .97 * pow(1. - c, 5.);
        vec3 r = reflect(-d, faceforward(n, -d, n));
        vec3 env = mix(vec3(.02, .08, .12), vec3(.45, .7, .8), smoothstep(-.3, .8, r.y));
        float a = clamp(F * .85 + .025, 0., .8);
        gl_FragColor = vec4(env * F / max(a, .001) + vec3(.6, .85, .95) * .03, a);
        #include <colorspace_fragment>
      }`
  })
}
