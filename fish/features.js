// 特別な部屋の設備：m.features の1つ1つを組み立てる
//  ・クラゲの部屋：黒い柱を囲む円柱水槽。下から色の変わる光で照らされたクラゲが漂い、宙には光の玉が浮かぶ
//  ・イルカのナイトショー：プールの上の光の輪、色の付いた水のカーテン、動くスポットライト、階段席
// 動きはすべてシェーダーの中で時間から決める（毎フレームの計算は、見えているかの判定だけ）
import * as T from '../three.js'
import { cycleRoom } from './cycle.js'
import { footprint, seen } from './cull.js'
import * as L from '../layout.js'
import { TIME } from './water.js'
import { plantRoom, yardRoom } from './backyard.js'
import { boneRoom } from './bones.js'
import { gardenRoom } from './garden.js'
import { cafeRoom } from './cafe.js'
import { rooftopPlant } from './rooftop.js'

const TAU = Math.PI * 2
const lite = () => !!globalThis.shiosaiLite
// 決まった並びの乱数（部屋を作り直しても同じ配置）
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }

const HUE = `vec3 hue(float h){ return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }`
// 水槽の光の色：青・水色・紫・桃色のあいだを、ゆっくり移る
const TANKCOL = `vec3 tankCol(float h, float t){ float k = h + .07 * sin(t * .045 + h * 40.0); return mix(hue(k), vec3(1.0), .22); }`

// いくつもの形を1つにまとめる（属性は同じ名前のものだけ）
function merge(list, extra = []) {
  const names = ['position', 'normal', 'uv', ...extra]
  const out = {}; for (const n of names) out[n] = []
  const I = []
  for (const g of list) {
    const base = out.position.length / 3
    for (const n of names) { const a = g.attributes[n]; if (a) out[n].push(...a.array) }
    if (g.index) for (const k of g.index.array) I.push(base + k)
    else for (let k = 0; k < g.attributes.position.count; k++) I.push(base + k)
    g.dispose()
  }
  const g = new T.BufferGeometry()
  const size = { position: 3, normal: 3, uv: 2 }
  for (const n of names) if (out[n].length) g.setAttribute(n, new T.Float32BufferAttribute(out[n], size[n] || (out[n].length / (out.position.length / 3))))
  g.setIndex(I)
  return g
}
// 形の全頂点に同じ値の属性を付ける
function tag(g, name, vals) {
  const n = g.attributes.position.count, a = new Float32Array(n * vals.length)
  for (let i = 0; i < n; i++) a.set(vals, i * vals.length)
  g.setAttribute(name, new T.BufferAttribute(a, vals.length)); return g
}

const darkMetal = () => new T.MeshStandardMaterial({ color: 0x0b1117, roughness: .32, metalness: .65 })
const additive = { transparent: true, depthWrite: false, blending: T.AdditiveBlending }

/* ================= クラゲの部屋 ================= */
// 円柱水槽の水：下から照らされた、厚みのある光の柱
const COL_V = `attribute vec4 aT; varying vec3 vN, vV; varying vec4 vT; varying float vY;
  void main(){ vT = aT; vY = uv.y; vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz);
    gl_Position = projectionMatrix * viewMatrix * w; }`
const COL_F = `uniform float uTime; varying vec3 vN, vV; varying vec4 vT; varying float vY; ${HUE} ${TANKCOL}
  void main(){
    vec3 c = tankCol(vT.x, uTime);
    float face = abs(dot(vN, vV));
    float glow = mix(1.0, .28, pow(vY, .7)) + smoothstep(.93, 1.0, vY) * .5;
    float core = pow(face, 1.6);
    vec3 col = c * (.05 + .62 * glow * core) + c * .1 * (1.0 - face);
    gl_FragColor = vec4(col, .86);
  }`
// ガラスのふちの光
const GLASS_F = `varying vec3 vN, vV; varying vec4 vT; varying float vY;
  void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 3.0); gl_FragColor = vec4(vec3(.55, .75, .95) * (f * .45 + .02), 1.0); }`
// 台座とふたの、光る帯
const RING_F = `uniform float uTime; varying vec3 vN, vV; varying vec4 vT; varying float vY; ${HUE} ${TANKCOL}
  void main(){ gl_FragColor = vec4(tankCol(vT.x, uTime) * 1.15, 1.0); }`
// 床に落ちる、水槽の光だまり
const POOL_V = `attribute vec4 aT; varying vec4 vT; varying vec2 vP; void main(){ vT = aT; vP = position.xz; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }`
const POOL_F = `uniform float uTime; varying vec4 vT; varying vec2 vP; ${HUE} ${TANKCOL}
  void main(){ float r = length(vP - vT.zw) / vT.y; float a = exp(-r * r * 3.2) * .32; gl_FragColor = vec4(tankCol(vT.x, uTime) * a, 1.0); }`

// クラゲ：傘と触手。位置は時間から決め、水槽の中をゆっくり漂う
// 種類（iC.x）：0 ミズクラゲ（平たい傘、4つの馬蹄形の生殖腺、短い縁の触手）、1 シーネットル（赤い縞の傘、長い触手と、らせんの口腕）
//   2 タコクラゲ（白い水玉の丸い傘、太く短い口腕、縁の触手なし）、3 オワンクラゲ（透明な傘に細かい放射管、縁が緑に光る）
// 拍動（iC.y：1秒あたりの回数）：すばやく縮んで、ゆっくり開く。縮むときに少し上がる
const JELLY_POS = `attribute vec4 iA, iB, iC; uniform float uTime;
  vec3 jellyPos(){
    float ph = iB.z, s = iB.y, R = max(0.0, iA.z - s * 1.6), t = uTime;
    vec3 p;
    p.x = iA.x + R * .8 * sin(t * .07 + ph * 3.1) * cos(t * .031 + ph);
    p.z = iA.y + R * .8 * cos(t * .06 + ph * 2.3) * sin(t * .027 + ph * 1.3 + 1.0);
    p.y = iA.w + s * 1.5 + max(0.0, iB.x - s * 4.0) * (.5 + .5 * sin(t * .043 + ph * 1.7));
    return p;
  }
  float jPulse(){ float f = fract(uTime * iC.y + iB.z); return f < .25 ? smoothstep(0.0, .25, f) : 1.0 - smoothstep(.25, 1.0, f); }
  vec2 jShape(float sp){ return sp < .5 ? vec2(1.15, .36) : sp < 1.5 ? vec2(1.0, .74) : sp < 2.5 ? vec2(.95, .88) : vec2(1.12, .44); }`
const BELL_V = `${JELLY_POS} varying vec3 vN, vV, vL; varying float vH, vS;
  void main(){
    float s = iB.y, sp = iC.x, p = jPulse();
    vec2 sh = jShape(sp);
    vec3 q = position; float k = clamp(1.0 - (q.y + .19) / 1.19, 0.0, 1.0);
    q.xz *= sh.x * (1.0 - .2 * p * (.3 + k));
    q.y *= sh.y * (1.0 + .2 * p);
    float an = atan(position.z, position.x);
    q.xz *= 1.0 + k * k * .045 * sin(an * (sp < .5 ? 8.0 : 16.0));
    vL = position; vH = iB.w; vS = sp;
    float a = .14 * sin(uTime * .2 + iB.z * 5.0), b = .14 * cos(uTime * .17 + iB.z * 3.0);
    mat3 rx = mat3(1.0, 0.0, 0.0, 0.0, cos(a), sin(a), 0.0, -sin(a), cos(a)), rz = mat3(cos(b), sin(b), 0.0, -sin(b), cos(b), 0.0, 0.0, 0.0, 1.0);
    vec3 w = jellyPos() + vec3(0.0, s * .22 * p, 0.0) + rx * rz * q * s;
    vN = rx * rz * normalize(vec3(normal.x / sh.x, normal.y / sh.y, normal.z / sh.x)); vV = normalize(cameraPosition - w);
    gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
  }`
const BELL_F = `uniform float uTime; varying vec3 vN, vV, vL; varying float vH, vS; ${HUE} ${TANKCOL}
  void main(){
    vec3 lightC = tankCol(vH, uTime);
    float fr = pow(1.0 - abs(dot(normalize(vN), vV)), 2.0);
    float rim = smoothstep(.1, -.19, vL.y);
    vec2 q = vL.xz; float an = atan(q.y, q.x);
    vec3 col;
    if (vS < .5) {
      float g = 0.0;
      for (int k = 0; k < 4; k++) { float a = float(k) * 1.5708 + .785; vec2 cc = vec2(cos(a), sin(a)) * .3; float d = length(q - cc); g += smoothstep(.16, .11, d) * smoothstep(.04, .09, d); }
      g *= smoothstep(.5, .8, vL.y);
      float canal = pow(abs(sin(an * 8.0)), 40.0) * smoothstep(.95, .2, vL.y) * .3;
      col = vec3(.72, .84, 1.0) * (.08 + fr * .8 + rim * .6 + canal) + vec3(1.0, .5, .85) * g * .9;
    } else if (vS < 1.5) {
      float st = smoothstep(.45, .95, abs(sin(an * 8.0))) * smoothstep(.98, .3, vL.y);
      vec3 base = mix(vec3(1.0, .62, .28), vec3(.78, .16, .05), st);
      col = base * (.22 + fr * .9 + rim * .45);
    } else if (vS < 2.5) {
      vec2 cell = vec2(an * 3.2, vL.y * 6.0); vec2 gq = fract(cell) - .5;
      float id = fract(sin(dot(floor(cell), vec2(12.9898, 78.233))) * 43758.5);
      float spot = smoothstep(.24, .14, length(gq)) * step(.3, id);
      col = mix(vec3(.55, .47, .28), vec3(1.0, .97, .9), spot) * (.25 + fr * .75 + rim * .35 + spot * .45);
    } else {
      float canal = pow(abs(sin(an * 45.0)), 24.0) * smoothstep(.95, .05, vL.y);
      col = vec3(.8, .9, 1.0) * (.03 + fr * .55 + canal * .5) + vec3(.35, 1.0, .55) * rim * .85;
    }
    col = col * .85 + lightC * (fr * .5 + .04);
    gl_FragColor = vec4(col * .8, 1.0);
  }`
const TENT_V = `${JELLY_POS} attribute float aA, aT, aK; varying float vA, vH, vS, vK;
  void main(){
    float s = iB.y, sp = iC.x, p = jPulse(), idx = aA / 6.28318 * 40.0;
    vec2 sh = jShape(sp);
    float mL = sp < .5 ? .2 : sp < 1.5 ? 2.8 : sp < 2.5 ? 0.0 : 1.3;
    float oL = sp < .5 ? .5 : sp < 1.5 ? 2.0 : sp < 2.5 ? .55 : .12;
    float show = 1.0;
    if (aK < .5 && sp > 1.5 && sp < 2.5) show = 0.0;
    if (aK < .5 && sp > .5 && sp < 1.5 && mod(floor(idx + .5), 5.0) >= 3.0) show = 0.0;
    float rimR = .98 * sh.x * (1.0 - .2 * p * 1.3);
    float rr = aK > .5 ? (sp > 1.5 && sp < 2.5 ? .24 : .12) * (1.0 - aT * .3) : rimR * (1.0 - aT * .15);
    float L = aK > .5 ? oL : mL;
    vec3 q = vec3(cos(aA) * rr, (aK > .5 ? -.05 : -.19 * sh.y) - aT * L, sin(aA) * rr);
    float sw = aT * aT, amp = aK > .5 ? (sp > .5 && sp < 1.5 ? .22 : .07) : .3;
    q.x += sin(uTime * .8 + aT * 5.0 + aA * 3.0 + iB.z) * amp * sw * (1.0 + L * .3) + sin(aT * (aK > .5 ? 22.0 : 14.0) + uTime * 2.0) * (aK > .5 ? .05 : .02);
    q.z += cos(uTime * .6 + aT * 4.0 + aA * 2.0 + iB.z) * amp * sw * (1.0 + L * .3);
    if (aK > .5 && sp > .5 && sp < 1.5) { float a2 = aT * 9.0 + uTime * .4 + aA; q.x += cos(a2) * .13 * aT; q.z += sin(a2) * .13 * aT; }
    q.y += p * .08 * aT * L;
    vA = (1.0 - aT * .8) * (aK > .5 ? 1.0 : .55) * show; vH = iB.w; vS = sp; vK = aK;
    gl_Position = projectionMatrix * viewMatrix * vec4(jellyPos() + vec3(0.0, s * .22 * p, 0.0) + q * s, 1.0);
  }`
const TENT_F = `uniform float uTime; varying float vA, vH, vS, vK; ${HUE} ${TANKCOL}
  void main(){
    vec3 c = vS < .5 ? vec3(.8, .9, 1.0) : vS < 1.5 ? mix(vec3(.9, .32, .14), vec3(1.0, .86, .66), vK) : vS < 2.5 ? vec3(.9, .85, .66) : vec3(.85, .95, 1.0);
    gl_FragColor = vec4((c * .55 + tankCol(vH, uTime) * .22) * vA * .55, 1.0);
  }`
// クシクラゲ：卵形の透明な体に、8本の櫛の列が虹色に光って波打つ
const COMB_V = `${JELLY_POS} varying vec3 vN, vV, vL; varying float vH;
  void main(){
    float s = iB.y; vec3 q = position * vec3(.62, 1.0, .62);
    float a = uTime * .3 + iB.z, b = .25 * sin(uTime * .2 + iB.z * 3.0);
    mat3 ry = mat3(cos(a), 0.0, -sin(a), 0.0, 1.0, 0.0, sin(a), 0.0, cos(a)), rx = mat3(1.0, 0.0, 0.0, 0.0, cos(b), sin(b), 0.0, -sin(b), cos(b));
    vec3 w = jellyPos() + rx * ry * q * s;
    vN = rx * ry * normalize(normal * vec3(1.0 / .62, 1.0, 1.0 / .62)); vV = normalize(cameraPosition - w); vL = position; vH = iB.w;
    gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
  }`
const COMB_F = `uniform float uTime; varying vec3 vN, vV, vL; varying float vH; ${HUE} ${TANKCOL}
  void main(){
    float fr = pow(1.0 - abs(dot(normalize(vN), vV)), 2.0), an = atan(vL.z, vL.x);
    float row = smoothstep(.13, .0, abs(sin(an * 4.0))) * smoothstep(.95, .55, abs(vL.y));
    float wave = .5 + .5 * sin(vL.y * 30.0 - uTime * 9.0);
    vec3 rb = hue(fract(vL.y * 1.5 - uTime * .6 + an * .3));
    vec3 col = vec3(.7, .85, 1.0) * (.03 + fr * .35) + rb * row * wave * 1.1 + tankCol(vH, uTime) * fr * .2;
    gl_FragColor = vec4(col * .9, 1.0);
  }`
// 水の中の、細かい浮遊物
const SNOW_V = `attribute vec4 aP, aQ; uniform float uTime, uPx; varying float vH, vA;
  void main(){
    float sd = aQ.y, H = aQ.x;
    float y = aP.w + mod(sd * H + uTime * (.03 + .04 * fract(sd * 5.1)), H);
    float r = aP.z * sqrt(fract(sd * 3.7)), a = sd * 40.0 + uTime * .02;
    vec4 mv = viewMatrix * vec4(aP.x + cos(a) * r, y, aP.y + sin(a) * r, 1.0);
    vH = aQ.z; vA = smoothstep(0.0, .25, y - aP.w) * smoothstep(H, H - .25, y - aP.w);
    gl_PointSize = clamp(uPx * .012 / -mv.z, 1.0, 4.0);
    gl_Position = projectionMatrix * mv;
  }`
const SNOW_F = `uniform float uTime; varying float vH, vA; ${HUE} ${TANKCOL}
  void main(){ vec2 d = gl_PointCoord - .5; float a = smoothstep(.5, .1, length(d)); gl_FragColor = vec4(tankCol(vH, uTime) * a * vA * .5, 1.0); }`
// 宙に浮かぶ光の玉：芯と、まわりのにじみ
const ORB_V = `attribute vec4 iP, iH; uniform float uTime; varying vec3 vN, vV; varying float vH;
  void main(){ vec3 c = iP.xyz + vec3(0.0, .07 * sin(uTime * .5 + iH.y), 0.0); vec3 w = c + position * iP.w;
    vN = normal; vV = normalize(cameraPosition - w); vH = iH.x; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`
const ORB_F = `varying vec3 vN, vV; varying float vH; ${HUE}
  void main(){ float f = abs(dot(normalize(vN), vV)); vec3 c = mix(hue(vH), vec3(1.0), .55); gl_FragColor = vec4(c * (.75 + .6 * f), 1.0); }`
const HALO_V = `attribute vec4 iP, iH; uniform float uTime, uPx; varying float vH;
  void main(){ vec4 mv = viewMatrix * vec4(iP.xyz + vec3(0.0, .07 * sin(uTime * .5 + iH.y), 0.0), 1.0); vH = iH.x;
    gl_PointSize = min(uPx * iP.w * 5.0 / -mv.z, 260.0); gl_Position = projectionMatrix * mv; }`
const HALO_F = `varying float vH; ${HUE}
  void main(){ float r = length(gl_PointCoord - .5) * 2.0; float a = exp(-r * r * 5.0) * .55; gl_FragColor = vec4(mix(hue(vH), vec3(1.0), .25) * a, 1.0); }`

const PALETTE = [.5, .54, .6, .68, .76, .86]
// クラゲの種類：id（シェーダーでの番号、4はクシクラゲ）、1つの水槽の数の倍率、大きさ、拍動の回数（1秒あたり）
const SPECIES = [{ id: 0, n: 1.3, size: 1, hz: .75 }, { id: 1, n: .6, size: 1.25, hz: .45 }, { id: 2, n: 1, size: .95, hz: .95 }, { id: 3, n: .9, size: 1.05, hz: .55 }, { id: 4, n: 1.6, size: .55, hz: 0 }]

function jellyRoom(f, grp, U) {
  const solids = L.featureSolids(f), rand = rng(f.x * 31 + f.z * 7 + 3)
  const cols = [], glass = [], metal = [], rings = [], pools = []
  const jI = [], jB = [], jC = [], snowP = [], snowQ = []
  const per = { ring: lite() ? 4 : 6, wall: lite() ? 5 : 8 }, snowN = lite() ? 16 : 34
  let k = 0
  for (const s of solids) {
    if (s.k === 'pillar') {
      const g = new T.CylinderGeometry(s.r, s.r, s.h, 48, 1, true); g.translate(s.x, s.h / 2, s.z); metal.push(g)
      // 柱の足もとと天井ぎわの細い光
      for (const y of [.06, s.h - .1]) { const r = new T.CylinderGeometry(s.r + .02, s.r + .02, .05, 48, 1, true); r.translate(s.x, y, s.z); rings.push(tag(r, 'aT', [.58, 0, 0, 0])) }
      continue
    }
    const h0 = s.k === 'wall' ? .55 : .62, H = s.h - h0 - .22, hu = PALETTE[k % PALETTE.length] + (rand() - .5) * .04; k++
    // 台座・ふた（黒い金属）と、その光る帯
    const base = new T.CylinderGeometry(s.r + .16, s.r + .2, h0, 40); base.translate(s.x, h0 / 2, s.z); metal.push(base)
    const lid = new T.CylinderGeometry(s.r + .16, s.r + .12, .22, 40); lid.translate(s.x, h0 + H + .11, s.z); metal.push(lid)
    for (const y of [h0 - .02, h0 + H + .01]) { const r = new T.CylinderGeometry(s.r + .17, s.r + .17, .035, 40, 1, true); r.translate(s.x, y, s.z); rings.push(tag(r, 'aT', [hu, 0, 0, 0])) }
    // 水の柱とガラス
    const w = new T.CylinderGeometry(s.r, s.r, H, 40, 1, true); w.translate(s.x, h0 + H / 2, s.z); cols.push(tag(w, 'aT', [hu, 0, 0, 0]))
    const gl = new T.CylinderGeometry(s.r + .015, s.r + .015, H, 40, 1, true); gl.translate(s.x, h0 + H / 2, s.z); glass.push(tag(gl, 'aT', [hu, 0, 0, 0]))
    // 床の光だまり
    const pd = new T.CircleGeometry(s.r * 3.2, 32); pd.rotateX(-Math.PI / 2); pd.translate(s.x, .018, s.z)
    pools.push(tag(pd, 'aT', [hu, s.r * 3.2, s.x, s.z]))
    // クラゲ
    // 水槽ごとに1種類（ミズクラゲ・シーネットル・タコクラゲ・オワンクラゲ・クシクラゲの順に回す）
    const sp = SPECIES[(k - 1) % SPECIES.length], n = Math.round((per[s.k] || 5) * sp.n)
    for (let i = 0; i < n; i++) {
      const size = (s.k === 'wall' ? .17 : .14) * sp.size * (.75 + rand() * .45)
      jI.push(s.x, s.z, s.r, h0); jB.push(H, size, rand() * TAU * 3, hu); jC.push(sp.id, sp.hz * (.85 + rand() * .3), 0, 0)
    }
    for (let i = 0; i < snowN; i++) { snowP.push(s.x, s.z, s.r * .92, h0); snowQ.push(H, rand() * 100, hu, 0) }
  }
  const uTime = TIME, uPx = U.uPx
  const sh = (v, f, o = {}) => new T.ShaderMaterial({ uniforms: { uTime, uPx }, vertexShader: v, fragmentShader: f, ...o })
  // 床：光を映す、黒い石
  const floor = new T.Mesh(new T.PlaneGeometry(f.w - .1, f.d - .1), new T.MeshStandardMaterial({ color: 0x05080c, roughness: .16, metalness: .55 }))
  floor.rotation.x = -Math.PI / 2; floor.position.set(f.x + f.w / 2, .012, f.z + f.d / 2); floor.receiveShadow = true
  grp.add(floor)
  const add = (geo, mat, order = 0) => { const m = new T.Mesh(geo, mat); m.renderOrder = order; m.frustumCulled = false; grp.add(m); return m }
  add(merge(metal), darkMetal())
  add(merge(rings, ['aT']), sh(COL_V, RING_F))
  add(merge(pools, ['aT']), sh(POOL_V, POOL_F, additive), 1)
  add(merge(cols, ['aT']), sh(COL_V, COL_F, { transparent: true, depthWrite: false }), 3)
  drawJellies(add,sh,grp,jI,jB,jC)
  // 浮遊物
  const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(snowP.length / 4 * 3), 3))
  sg.setAttribute('aP', new T.Float32BufferAttribute(snowP, 4)); sg.setAttribute('aQ', new T.Float32BufferAttribute(snowQ, 4))
  const snow = new T.Points(sg, sh(SNOW_V, SNOW_F, additive)); snow.renderOrder = 4; snow.frustumCulled = false; grp.add(snow)
  add(merge(glass, ['aT']), sh(COL_V, GLASS_F, additive), 5)
  // 宙に浮かぶ光の玉（天井から細い線で吊る）
  const oP = [], oH = [], wires = []
  const nOrb = lite() ? 34 : 56
  for (let i = 0, tries = 0; i < nOrb && tries < 900; tries++) {
    const x = f.x + 1 + rand() * (f.w - 2), z = f.z + 1 + rand() * (f.d - 2)
    if (L.featureHit({ features: [f] }, x, z, .6)) continue
    const y = 2.6 + rand() * (f.h - 3.4), r = .09 + rand() * .2
    oP.push(x, y, z, r); oH.push(PALETTE[(rand() * PALETTE.length) | 0] + (rand() - .5) * .05, rand() * TAU, 0, 0)
    wires.push(x, y + r, z, x, f.h, z); i++
  }
  const orbSrc = new T.SphereGeometry(1, 16, 10), orb = new T.InstancedBufferGeometry(); orb.index = orbSrc.index
  orb.setAttribute('position', orbSrc.attributes.position); orb.setAttribute('normal', orbSrc.attributes.normal)
  orb.setAttribute('iP', new T.InstancedBufferAttribute(new Float32Array(oP), 4)); orb.setAttribute('iH', new T.InstancedBufferAttribute(new Float32Array(oH), 4))
  orb.instanceCount = oP.length / 4
  add(orb, sh(ORB_V, ORB_F))
  const hg = new T.BufferGeometry(); hg.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(oP.length / 4 * 3), 3))
  hg.setAttribute('iP', new T.Float32BufferAttribute(oP, 4)); hg.setAttribute('iH', new T.Float32BufferAttribute(oH, 4))
  const halo = new T.Points(hg, sh(HALO_V, HALO_F, additive)); halo.renderOrder = 6; halo.frustumCulled = false; grp.add(halo)
  const wg = new T.BufferGeometry(); wg.setAttribute('position', new T.Float32BufferAttribute(wires, 3))
  const wire = new T.LineSegments(wg, new T.LineBasicMaterial({ color: 0x3a4652, transparent: true, opacity: .45 })); wire.frustumCulled = false; grp.add(wire)
}

/* ================= イルカのナイトショー ================= */
// 光の輪：色が回り、粒が走る
const RINGL_V = `varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`
const RINGL_F = `uniform float uTime; uniform float uK; varying vec2 vUv; varying vec3 vN, vV; ${HUE}
  void main(){
    float t = uTime, a = vUv.x;
    float mode = smoothstep(-.2, .2, sin(t * .21));
    vec3 rainbow = hue(a * 2.0 + t * .09), solid = hue(.55 + .12 * sin(t * .13));
    vec3 c = mix(solid, rainbow, mode);
    float chase = .5 + .5 * smoothstep(.35, .5, fract(a * 72.0 - t * 1.6));
    gl_FragColor = vec4(c * (.6 + .9 * chase) * uK, 1.0);
  }`
const RINGH_F = `uniform float uTime; varying vec2 vUv; varying vec3 vN, vV; ${HUE}
  void main(){ float t = uTime; float mode = smoothstep(-.2, .2, sin(t * .21));
    vec3 c = mix(hue(.55 + .12 * sin(t * .13)), hue(vUv.x * 2.0 + t * .09), mode);
    float f = pow(abs(dot(vN, vV)), 2.5); gl_FragColor = vec4(c * f * .22, 1.0); }`
// 水のカーテン：落ちる水の筋に、下から色の光
const CURT_V = `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`
const CURT_F = `uniform float uTime; uniform vec2 uSize; varying vec2 vUv; varying vec3 vW; ${HUE}
  float h1(float n){ return fract(sin(n * 127.1) * 43758.5453); }
  void main(){
    float x = vUv.x * uSize.x * 14.0, id = floor(x), fx = fract(x), r = h1(id), r2 = h1(id + 7.3);
    float y = vUv.y * uSize.y;
    float fall = fract(y * (.08 + r * .05) + uTime * (.55 + r * .5) + r * 9.0);
    float streak = smoothstep(.0, .25, fall) * smoothstep(1.0, .5, fall);
    float thread = smoothstep(.5, .0, abs(fx - .5)) * (.35 + .65 * r2);
    float sheet = .18 + .82 * streak * thread;
    float t = uTime;
    vec3 c = mix(hue(.55 + .12 * sin(t * .13) + vUv.x * .15), hue(vUv.x * 1.3 + t * .09), smoothstep(-.2, .2, sin(t * .21)));
    float lit = mix(1.0, .25, vUv.y);
    float edge = smoothstep(0.0, .06, vUv.x) * smoothstep(1.0, .94, vUv.x) * smoothstep(1.0, .85, vUv.y);
    gl_FragColor = vec4(mix(c, vec3(1.0), .25) * sheet * lit * edge * .5, 1.0);
  }`
// しぶきの霧
const MIST_V = `attribute vec4 aM; uniform float uTime, uPx; varying float vA;
  void main(){ float k = fract(aM.w + uTime * .12); vec3 p = aM.xyz + vec3(sin(aM.w * 30.0 + uTime) * .3, k * 2.2, k * .9);
    vA = sin(k * 3.1416); vec4 mv = viewMatrix * vec4(p, 1.0); gl_PointSize = min(uPx * .9 / -mv.z, 140.0); gl_Position = projectionMatrix * mv; }`
const MIST_F = `uniform float uTime; varying float vA; ${HUE}
  void main(){ float r = length(gl_PointCoord - .5) * 2.0; float a = exp(-r * r * 4.0) * vA * .07; gl_FragColor = vec4(mix(hue(.55 + .12 * sin(uTime * .13)), vec3(1.0), .5) * a, 1.0); }`
// スポットライト：天井から、ゆっくり首を振る光の円すい
const SPOT_POS = `attribute vec4 aS; uniform float uTime; uniform vec4 uAim;
  vec3 spotDir(){ float i = aS.w, t = uTime;
    vec2 tgt = uAim.xz + vec2(sin(t * .37 + i * 2.1), cos(t * .29 + i * 1.3)) * vec2(9.0, 5.0);
    return normalize(vec3(tgt.x - aS.x, uAim.y - aS.y, tgt.y - aS.z)); }`
const SPOT_V = `${SPOT_POS} varying float vL; varying vec3 vN, vV; varying float vI;
  void main(){
    vec3 d = spotDir(), up = abs(d.y) > .99 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
    vec3 xa = normalize(cross(up, d)), za = cross(d, xa);
    // 形の -Y 方向を光の向きに合わせる
    vec3 w = aS.xyz + xa * position.x + d * (-position.y) + za * position.z;
    vL = -position.y; vI = aS.w; vN = normalize(xa * normal.x + d * (-normal.y) + za * normal.z); vV = normalize(cameraPosition - w);
    gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
  }`
const SPOT_F = `uniform float uTime; uniform vec4 uAim; varying float vL; varying vec3 vN, vV; varying float vI; ${HUE}
  void main(){ float k = vL / uAim.w;
    float soft = pow(abs(dot(vN, vV)), 1.8);
    vec3 c = mix(vec3(1.0), hue(vI * .17 + uTime * .05), .35);
    gl_FragColor = vec4(c * soft * (1.0 - k) * smoothstep(0.0, .05, k) * .26, 1.0); }`
// 水面・床に落ちるスポットライトの光の円
const SPOTD_V = `${SPOT_POS} varying vec2 vP; varying float vI;
  void main(){ vec3 d = spotDir(); float k = (aS.y - uAim.y) / max(.2, -d.y); vec3 hit = aS.xyz + d * k;
    vP = position.xy; vI = aS.w; vec3 w = vec3(hit.x + position.x * 2.6, uAim.y + .02, hit.z - position.y * 2.6 / max(.4, -d.y));
    gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`
const SPOTD_F = `uniform float uTime; varying vec2 vP; varying float vI; ${HUE}
  void main(){ float r = length(vP); float a = smoothstep(1.0, .55, r) * .45; vec3 c = mix(vec3(1.0), hue(vI * .17 + uTime * .05), .35); gl_FragColor = vec4(c * a, 1.0); }`
// 階段席の足もとの光
const STRIP_F = `uniform float uTime; varying vec2 vUv; varying vec3 vN, vV; ${HUE}
  void main(){ float t = uTime; vec3 c = mix(hue(.55 + .12 * sin(t * .13)), hue(vUv.x * 2.0 + t * .09), smoothstep(-.2, .2, sin(t * .21))); gl_FragColor = vec4(c * .9, 1.0); }`
const STRIP_V = `attribute float aX; varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv = vec2(aX, 0.0); vN = normal; vV = vec3(0.0, 0.0, 1.0); gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }`

// スタジアムの大きな画面：黒い枠の中に、海とシャチの名前（文字は館の中の札と同じ書き方）
function stadiumScreen(f, add) {
  const [x, z, w, h, y] = f.screen
  const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * h / w); const g = c.getContext('2d')
  const gr = g.createLinearGradient(0, 0, 0, c.height); gr.addColorStop(0, '#0a3a66'); gr.addColorStop(.6, '#0b6aa6'); gr.addColorStop(1, '#0c86b8')
  g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height)
  for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(255,255,255,${.04 + .05 * Math.random()})`; g.lineWidth = 2 + Math.random() * 6; g.beginPath(); const yy = c.height * (.15 + .7 * Math.random()); g.moveTo(0, yy); g.bezierCurveTo(c.width * .3, yy - 30, c.width * .6, yy + 30, c.width, yy); g.stroke() }
  g.fillStyle = '#ffffff'; g.font = `700 ${c.height * .2 | 0}px system-ui, sans-serif`; g.textAlign = 'center'; g.fillText('ORCA STADIUM', c.width / 2, c.height * .46)
  g.font = `500 ${c.height * .11 | 0}px system-ui, sans-serif`; g.fillText('シャチのスタジアム', c.width / 2, c.height * .7)
  const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace
  const scr = add(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: tex, toneMapped: false })); scr.position.set(x, y + h / 2, z)
  const frame = new T.BoxGeometry(w + .6, h + .6, .4); frame.translate(x, y + h / 2, z - .25); add(frame, darkMetal())
  for (const s of [-1, 1]) { const leg = new T.BoxGeometry(.5, y, .5); leg.translate(x + s * w * .35, y / 2, z - .25); add(leg, darkMetal()) }
}
// プールを囲む階段席：後ろほど高い段を、通路のあいだごとに回して作る
function ringSeats(f, add, sh) {
  const [cx, cz, r0, r1] = f.seatRing, rows = f.rows || 6, dep = (r1 - r0) / rows, rise = f.sunk ? f.sunk / rows : .45, TAU2 = Math.PI * 2
  // 通路を除いた角度の範囲
  const gaps = (f.gaps || []).map(([a, b]) => [a, b]).sort((p, q) => p[0] - q[0]), spans = []
  let a = -Math.PI
  for (const [g0, g1] of gaps) { if (g0 > a + .02) spans.push([a, g0]); a = Math.max(a, g1) }
  if (a < Math.PI - .02) spans.push([a, Math.PI])
  // つながる範囲（-π と π をまたぐ）をまとめる
  if (spans.length > 1 && spans[0][0] <= -Math.PI + 1e-3 && spans.at(-1)[1] >= Math.PI - 1e-3) { const f0 = spans.shift(); spans[spans.length - 1][1] = f0[1] + TAU2 }
  const prof = [[r0, 0]]
  for (let r = 0; r < rows; r++) prof.push([r0 + r * dep, (r + 1) * rise], [r0 + (r + 1) * dep, (r + 1) * rise])
  prof.push([r1, 0])
  const steps = [], backs = [], strips = [], stripX = []
  const lathe = (pts, a0, a1) => new T.LatheGeometry(pts.map(([r, y]) => new T.Vector2(r, y)), Math.max(4, Math.ceil((a1 - a0) * 40)), Math.PI / 2 - a1, a1 - a0)
  const Y = -(f.sunk || 0)
  for (const [a0, a1] of spans) {
    const g = lathe(prof, a0, a1); g.translate(cx, Y, cz); steps.push(g)
    // 端のふた（段の横の面）
    for (const aa of [a0, a1]) {
      const shp = new T.Shape(); prof.forEach(([r, y], i) => i ? shp.lineTo(r, y) : shp.moveTo(r, y)); shp.closePath()
      const c = new T.ShapeGeometry(shp); c.rotateY(-aa); c.translate(cx, Y, cz); steps.push(c)
    }
    for (let r = 0; r < rows; r++) {
      const ra = r0 + (r + 1) * dep - .12, top = (r + 1) * rise
      if (!f.sunk) { const bk = lathe([[ra - .05, top], [ra - .05, top + .42], [ra + .04, top + .42], [ra + .04, top]], a0 + .01, a1 - .01); bk.translate(cx, 0, cz); backs.push(bk) }
      const st = lathe([[r0 + r * dep + .03, top + .002], [r0 + r * dep + .03, top + .03], [r0 + r * dep + .07, top + .03], [r0 + r * dep + .07, top + .002]], a0 + .01, a1 - .01); st.translate(cx, Y, cz)
      const p = st.attributes.position; for (let i = 0; i < p.count; i++) stripX.push((Math.atan2(p.getZ(i) - cz, p.getX(i) - cx) + Math.PI) / TAU2)
      strips.push(st)
    }
  }
  // 屋根のないスタジアム（f.plain）は明るいコンクリートの段と青い座席。夜のショー会場は暗い段
  const steel = new T.MeshStandardMaterial({ color: f.plain ? 0x9aa0a4 : f.sunk ? 0x2b1d18 : 0x101820, roughness: .85, side: T.DoubleSide, emissive: f.sunk ? 0x120a08 : 0 })
  add(merge(steps), steel)
  if (backs.length) add(merge(backs), new T.MeshStandardMaterial({ color: f.plain ? 0x1f6fb5 : 0x173a66, roughness: .55, side: T.DoubleSide }))
  if (f.sunk) hallChairs(f, spans, add)
  const sg = merge(strips); sg.setAttribute('aX', new T.Float32BufferAttribute(stripX, 1))
  add(sg, sh(STRIP_V, STRIP_F))
}
// 音楽ホールの座席：赤いビロードの座面と背もたれ、黒い脚、木のひじ掛け。1列ごとに段の上に並べ、水槽の方を向く
function hallChairs(f, spans, add) {
  const [cx, cz, r0, r1] = f.seatRing, rows = f.rows || 6, dep = (r1 - r0) / rows, rise = f.sunk / rows, gap = globalThis.shiosaiLite ? .7 : .56
  const parts = { seat: [], back: [], leg: [], arm: [] }, d = new T.Object3D()
  const put = (list, a, rr, y, lx, w, h, dd, tilt = 0) => {
    d.position.set(cx + Math.cos(a) * rr - Math.sin(a) * lx * 0, y, cz + Math.sin(a) * rr)
    d.rotation.set(tilt, Math.PI / 2 - a, 0, 'YXZ'); d.scale.set(w, h, dd); d.updateMatrix(); list.push(d.matrix.clone())
  }
  for (let r = 0; r < rows; r++) {
    const top = (r + 1) * rise - f.sunk, rc = r0 + r * dep + dep * .52
    for (const [a0, a1] of spans) {
      const n = Math.floor((a1 - a0 - .02) * rc / gap)
      for (let i = 0; i < n; i++) {
        const a = a0 + .01 + (i + .5) * (a1 - a0 - .02) / n
        put(parts.seat, a, rc - .04, top + .44, 0, .5, .12, .47)
        put(parts.back, a, rc + .25, top + .8, 0, .52, .66, .1, -.17)
        put(parts.leg, a, rc + .05, top + .2, 0, .1, .4, .34)
        // ひじ掛けは席と席のあいだ（角度を半分ずらす）
        put(parts.arm, a + .5 * (a1 - a0 - .02) / n, rc, top + .66, 0, .07, .06, .48)
      }
    }
  }
  const box = new T.BoxGeometry(1, 1, 1)
  // 暗いホールでも座席の赤が見えるよう、足元の明かりに照らされた分だけ少し光らせる
  const velvet = new T.MeshPhysicalMaterial({ color: 0x8a1020, roughness: .82, sheen: 1, sheenColor: new T.Color(0xff6070), sheenRoughness: .45, emissive: 0x3a080c })
  const mats = { seat: velvet, back: velvet, leg: new T.MeshStandardMaterial({ color: 0x141012, roughness: .5, metalness: .4 }), arm: new T.MeshStandardMaterial({ color: 0x5b3a22, roughness: .42 }) }
  for (const k in parts) {
    if (!parts[k].length) continue
    const im = new T.InstancedMesh(box, mats[k], parts[k].length)
    parts[k].forEach((mm, i) => im.setMatrixAt(i, mm)); im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere()
    add(im, null)
  }
}
// シロイルカのシアター：六角形の暗い部屋。北の辺は水槽の大きな窓、その上に白い画面（ゆらぐ線のデジタルアート）。
// 窓の前から放射状に、段々の客席が広がる
const ART_V = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const ART_F = `uniform float uTime; uniform sampler2D uText; varying vec2 vUv;
  void main(){
    vec2 u = vUv; float t = uTime;
    vec3 col = mix(vec3(.66, .70, .75), vec3(.80, .83, .86), u.y);
    // ゆらぐ線：何本もの細い線が、ゆっくり形を変えながら横に流れる
    for (int k = 0; k < 9; k++) {
      float fk = float(k);
      float y = .5 + .22 * sin(u.x * (5.0 + fk * .9) + t * (.15 + fk * .03) + fk * 1.7) * sin(t * .07 + fk)
                    + .12 * sin(u.x * (13.0 - fk) - t * (.22 + fk * .02) + fk * 2.3);
      float d = abs(u.y - y), w = .006 + .004 * sin(fk * 3.1 + t * .3);
      float a = smoothstep(w, 0.0, d) * (.75 + .2 * sin(fk * 1.3));
      vec3 c = fk < 3.0 ? vec3(.22, .42, .70) : fk < 6.0 ? vec3(.78, .32, .52) : vec3(.18, .58, .58);
      col = mix(col, c, a);
      col += c * smoothstep(w * 6.0, 0.0, d) * .12;
    }
    // 周波数の目盛りの点
    float g = step(.985, fract(u.x * 24.0)) * step(abs(u.y - .5), .006);
    col = mix(col, vec3(.45, .52, .6), g * .6);
    vec4 tx = texture2D(uText, u);
    col = mix(col, tx.rgb, tx.a);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }`
function theater(f, grp, U) {
  const add = (geo, mat, order = 0) => { const m = geo.isObject3D ? geo : new T.Mesh(geo, mat); m.renderOrder = order; grp.add(m); return m }
  const sh = (v, fr, extra = {}, o = {}) => new T.ShaderMaterial({ uniforms: { uTime: TIME, uPx: U.uPx, ...extra }, vertexShader: v, fragmentShader: fr, ...o })
  // 壁：吸音パネルの暗い壁。開口の上はまぐさ
  const panel = new T.MeshStandardMaterial({ color: 0x161b22, roughness: .9 }), walls = [], leds = []
  const wallSeg = (ax, az, bx, bz, y0, y1) => {
    const L2 = Math.hypot(bx - ax, bz - az); if (L2 < .05) return
    const g = new T.BoxGeometry(L2, y1 - y0, .3); g.rotateY(-Math.atan2(bz - az, bx - ax)); g.translate((ax + bx) / 2, (y0 + y1) / 2, (az + bz) / 2); walls.push(g)
    const e = new T.BoxGeometry(L2, .04, .06); e.rotateY(-Math.atan2(bz - az, bx - ax)); e.translate((ax + bx) / 2, .12, (az + bz) / 2); leds.push(e)
  }
  const D = f.sunk || 0, cz0 = f.seatRing?.[1] ?? 0
  for (const [ax, az, bx, bz, g0, g1, gy] of L.hexSides(f)) {
    // 掘り下げた客席の、壁ぎわ（最初の辺）は、すり鉢の底から
    const y0 = D && Math.abs(az - cz0) < .3 && Math.abs(bz - cz0) < .3 ? -D : 0
    if (g0 == null) { wallSeg(ax, az, bx, bz, y0, f.h); continue }
    // 水槽の脇の壁は、当たりの開口（少し広い）ではなく、水槽の角まで
    const tk = y0 && f.tank, L0 = Math.hypot(bx - ax, bz - az)
    const P = t => [ax + (bx - ax) * t, az + (bz - az) * t], [gx0, gz0] = P(tk ? Math.abs(tk[0] - tk[2] - ax) / L0 : g0), [gx1, gz1] = P(tk ? Math.abs(tk[0] + tk[2] - ax) / L0 : g1)
    wallSeg(ax, az, gx0, gz0, y0, f.h); wallSeg(gx1, gz1, bx, bz, y0, f.h); wallSeg(gx0, gz0, gx1, gz1, gy ?? 3, f.h)
  }
  if (D) sunkBowl(f, add)
  add(merge(walls), panel)
  add(merge(leds), new T.MeshBasicMaterial({ color: 0x4a7fa8 }))
  // 客席（暗い段と、紫がかった青の座席）
  ringSeats(f, add, sh)
  // 六角柱の上の部分（水面から屋上まで）：ガラスの3面の上に、黒い壁が屋上まで立ち上がる。上は空に開き、飼育員が奥のデッキから世話をする
  // 画面は六角柱の3つの面に1枚ずつ（横一列ではなく、面に沿って折れる）。まん中の面に題、左右は線だけ
  const [cx, cz, R, sh2, sy] = f.art, a = R * .8660254, top = f.tank ? f.tank[3] : sy - 1
  const wallM = new T.MeshStandardMaterial({ color: 0x0d1117, roughness: .9 }), frameM = darkMetal(), up = [], lining = []
  const texFor = title => {
    const c = document.createElement('canvas'); c.width = 1024; c.height = Math.max(64, Math.round(1024 * sh2 / (R - .9))); const g = c.getContext('2d')
    if (title) {
      g.fillStyle = 'rgba(50,62,74,.9)'; g.font = `500 ${c.height * .085 | 0}px system-ui, sans-serif`; g.fillText('シロイルカの声、シロイルカの会話', c.width * .06, c.height * .3)
      g.fillStyle = 'rgba(70,170,120,.9)'; g.fillRect(c.width * .04, c.height * .21, 4, c.height * .12)
      g.fillStyle = 'rgba(50,62,74,.7)'; g.font = `500 ${c.height * .045 | 0}px system-ui, sans-serif`; g.fillText('LIVE   BELUGA THEATER', c.width * .06, c.height * .9)
    }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t
  }
  for (const [i, th] of [Math.PI / 6, Math.PI / 2, Math.PI * 5 / 6].entries()) {
    const rot = -(th + Math.PI / 2), px = Math.cos(th), pz = Math.sin(th)
    // 面の壁（水面の少し下から屋上まで）
    const wg = new T.BoxGeometry(R + .3, f.h - top + .3, .3); wg.rotateY(rot); wg.translate(cx + px * (a + .2), (top - .3 + f.h) / 2, cz + pz * (a + .2)); up.push(wg)
    // 水槽の側（飼育員から見える面）は明るいコンクリート
    const ln = new T.BoxGeometry(R - .1, f.h - top + .2, .04); ln.rotateY(rot); ln.translate(cx + px * (a + .03), (top + f.h) / 2, cz + pz * (a + .03)); lining.push(ln)
    // 画面と、その黒い縁
    const scr = add(new T.PlaneGeometry(R - .9, sh2), sh(ART_V, ART_F, { uText: { value: texFor(i === 1) } }))
    scr.rotation.y = Math.PI / 2 - th; scr.position.set(cx + px * (a + .4), sy + sh2 / 2, cz + pz * (a + .4))
    // 縁の前の面は画面より 4 cm 奥（同じ面に重なると、ちらつく）
    const fr = new T.BoxGeometry(R - .6, sh2 + .3, .08); fr.rotateY(rot); fr.translate(cx + px * (a + .32), sy + sh2 / 2, cz + pz * (a + .32)); add(fr, frameM)
  }
  // 角の柱（面と面のつなぎ目）
  for (const th of [0, Math.PI / 3, Math.PI * 2 / 3, Math.PI]) { const g = new T.BoxGeometry(.45, f.h - top + .3, .45); g.translate(cx + Math.cos(th) * (R + .15), (top - .3 + f.h) / 2, cz + Math.sin(th) * (R + .15)); up.push(g) }
  add(merge(up), wallM)
  add(merge(lining), new T.MeshStandardMaterial({ color: 0xb9bcb8, roughness: .85 }))
  // 屋根の穴のふち：六角柱のまわりを 1.6 m の帯でふさぐ（屋根の板は 1 m 角なので、穴のふちがぎざぎざにならない）
  const ring = new T.Shape(), hole = new T.Path(), Ro = R + 1.9, Ri = R + .05
  ring.moveTo(Ro, 0); ring.lineTo(Ro / 2, Ro * .8660254); ring.lineTo(-Ro / 2, Ro * .8660254); ring.lineTo(-Ro, 0); ring.closePath()
  hole.moveTo(Ri, .01); hole.lineTo(Ri / 2, Ri * .8660254); hole.lineTo(-Ri / 2, Ri * .8660254); hole.lineTo(-Ri, .01); hole.closePath(); ring.holes.push(hole)
  const rg = new T.ExtrudeGeometry(ring, { depth: .25, bevelEnabled: false }); rg.rotateX(Math.PI / 2); rg.translate(cx, f.h + .2, cz); add(rg, new T.MeshStandardMaterial({ color: 0x2a3138, roughness: .8 }))
  // 上のふちの手すり（屋上から水へ落ちない）
  const rail = []
  for (const th of [Math.PI / 6, Math.PI / 2, Math.PI * 5 / 6]) {
    const rot = -(th + Math.PI / 2), px = Math.cos(th), pz = Math.sin(th)
    for (const y of [f.h + .7, f.h + 1.15]) { const g = new T.BoxGeometry(R + .4, .06, .06); g.rotateY(rot); g.translate(cx + px * (a + .35), y, cz + pz * (a + .35)); rail.push(g) }
  }
  add(merge(rail), frameM)
}
// 床に掘り下げた客席のすり鉢：前の通路（底）から、いちばん後ろの席（床の高さ）まで。まわりの床の穴もふさぐ。
// 六角柱の水槽の、部屋に出ている半分の台とふた
function sunkBowl(f, add) {
  const [cx, cz, r0, r1] = f.seatRing, D = f.sunk
  const prof = [[0, -D], [r0, -D], [r1, 0], [r1 + 1.3, 0]].map(([r, y]) => new T.Vector2(r, y))
  const g = new T.LatheGeometry(prof, 72, -Math.PI / 2, Math.PI); g.translate(cx, 0, cz)
  add(g, new T.MeshStandardMaterial({ color: 0x3a141a, roughness: .95, side: T.DoubleSide, emissive: 0x16070a }))
  // 天井の小さなダウンライト（客席の上に輪になって並ぶ）
  const dots = []
  for (const [rr, n] of [[r0 + 2, 14], [r1 - 1.5, 22]]) for (let i = 0; i < n; i++) {
    const a = (i + .5) / n * Math.PI, c = new T.CylinderGeometry(.16, .16, .04, 12); c.translate(cx + Math.cos(a) * rr, f.h - .03, cz + Math.sin(a) * rr); dots.push(c)
  }
  add(merge(dots), new T.MeshBasicMaterial({ color: 0xffe2b8 }))
  const tank = f.tank
  if (!tank) return
  const [tx, tz, R, top] = tank, a = R * .8660254
  const half = (rr, t, y) => {
    const s = new T.Shape(); s.moveTo(rr, 0); s.lineTo(rr / 2, rr * .8660254); s.lineTo(-rr / 2, rr * .8660254); s.lineTo(-rr, 0); s.closePath()
    const e = new T.ExtrudeGeometry(s, { depth: t, bevelEnabled: false }); e.rotateX(Math.PI / 2); e.translate(tx, y, tz); return e
  }
  const dark = new T.MeshStandardMaterial({ color: 0x0c0f13, roughness: .6, metalness: .3 })
  if (tank[4]) {
    // 完全な六角形で、奥の半分は壁の中に埋まっている：奥の3面は水槽の内壁（打ち放しのコンクリートに薄い青の塗装）。
    // 壁のかたまりは六角形の奥の半分をくりぬいた形で、床（すり鉢の底）から水槽のふちまで。上から見ると六角形の水面のまわりがコンクリート
    const plinth = new T.CylinderGeometry(R + .12, R + .12, .49, 6); plinth.rotateY(Math.PI / 6); plinth.translate(tx, -D + .245, tz); add(plinth, dark)
    const W = R + 1.6, B = a + .7, sh = new T.Shape()
    sh.moveTo(-W, 0); sh.lineTo(-R, 0); sh.lineTo(-R / 2, -a); sh.lineTo(R / 2, -a); sh.lineTo(R, 0); sh.lineTo(W, 0); sh.lineTo(W, -B); sh.lineTo(-W, -B); sh.closePath()
    const blk = new T.ExtrudeGeometry(sh, { depth: top + D, bevelEnabled: false }); blk.rotateX(Math.PI / 2); blk.translate(tx, top, tz)
    const c = document.createElement('canvas'); c.width = c.height = 256; const g2 = c.getContext('2d')
    g2.fillStyle = '#8fb2bf'; g2.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 1800; i++) { g2.fillStyle = `rgba(${40 + Math.random() * 60},${70 + Math.random() * 60},${80 + Math.random() * 60},${Math.random() * .1})`; g2.fillRect(Math.random() * 256, Math.random() * 256, 3, 3) }
    g2.strokeStyle = 'rgba(40,70,80,.25)'; g2.lineWidth = 2; g2.strokeRect(1, 1, 254, 254)
    const tex = new T.CanvasTexture(c); tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.repeat.set(.35, .35); tex.colorSpace = T.SRGBColorSpace
    add(blk, new T.MeshStandardMaterial({ map: tex, roughness: .92, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: .28 }))
    // 水槽のふち（上）に、壁のかたまりの上の縁取り
    const rim = new T.BoxGeometry(2 * W, .12, .3); rim.translate(tx, top + .06, tz - B + .15); add(rim, dark)
  } else add(half(R + .12, .49, -D + .49), dark)
  // ふたの下のふちと、台の上のふちに細い光
  const lit = new T.MeshBasicMaterial({ color: 0x9bd6ff })
  const strip = []
  for (const th of [Math.PI / 6, Math.PI / 2, Math.PI * 5 / 6]) for (const [y, rr] of [[top - .02, a + .2], [-D + .5, a + .1]]) {
    const b = new T.BoxGeometry(R, .03, .04); b.rotateY(-(th + Math.PI / 2)); b.translate(tx + Math.cos(th) * rr, y, tz + Math.sin(th) * rr); strip.push(b)
  }
  add(merge(strip), lit)
}
function showHall(f, grp, U) {
  const uTime = TIME, uPx = U.uPx
  if (f.hex) { theater(f, grp, U); return }
  // シャチのスタジアム（f.plain）：空の下の円いプールと、まわりの階段席。北に大きな画面
  if (f.plain) {
    const add = (geo, mat, order = 0) => { const m = new T.Mesh(geo, mat); m.renderOrder = order; grp.add(m); return m }
    const sh = (v, fr, extra = {}, o = {}) => new T.ShaderMaterial({ uniforms: { uTime, uPx, ...extra }, vertexShader: v, fragmentShader: fr, ...o })
    if (f.seatRing) ringSeats(f, add, sh)
    if (f.screen) stadiumScreen(f, add)
    return
  }
  const [rx, rz, R] = f.ring, ringY = Math.min(f.h - 3.5, 8.8)
  const add = (geo, mat, order = 0) => { const m = new T.Mesh(geo, mat); m.renderOrder = order; m.frustumCulled = false; grp.add(m); return m }
  const sh = (v, fr, extra = {}, o = {}) => new T.ShaderMaterial({ uniforms: { uTime, uPx, ...extra }, vertexShader: v, fragmentShader: fr, ...o })
  // 光の輪（太い輪と細い輪）と、まわりのにじみ
  const ringMat = sh(RINGL_V, RINGL_F, { uK: { value: 1 } }), ring2 = sh(RINGL_V, RINGL_F, { uK: { value: .7 } })
  const r1 = add(new T.TorusGeometry(R, .3, 10, 220), ringMat); r1.rotation.x = Math.PI / 2; r1.position.set(rx, ringY, rz)
  const r2 = add(new T.TorusGeometry(R - 1.1, .11, 8, 200), ring2); r2.rotation.x = Math.PI / 2; r2.position.set(rx, ringY - .35, rz)
  const hl = add(new T.TorusGeometry(R, 1.3, 10, 120), sh(RINGL_V, RINGH_F, {}, additive), 6); hl.rotation.x = Math.PI / 2; hl.position.set(rx, ringY, rz)
  // 吊るす線
  const cab = []
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; cab.push(rx + Math.cos(a) * R, ringY + .3, rz + Math.sin(a) * R, rx + Math.cos(a) * R * .9, f.h, rz + Math.sin(a) * R * .9) }
  const cg = new T.BufferGeometry(); cg.setAttribute('position', new T.Float32BufferAttribute(cab, 3))
  grp.add(new T.LineSegments(cg, new T.LineBasicMaterial({ color: 0x2b333b })))
  // 水のカーテン：プールの奥の辺に沿って、何枚かの水の幕
  const [cx0, cx1, cz] = f.curtain, n = 6, gap = .5, cw = (cx1 - cx0 - gap * (n - 1)) / n, ch = ringY + 1.2
  const sheets = []
  for (let i = 0; i < n; i++) { const g = new T.PlaneGeometry(cw, ch); g.translate(cx0 + cw / 2 + i * (cw + gap), ch / 2 - .1, cz); sheets.push(g) }
  add(merge(sheets), sh(CURT_V, CURT_F, { uSize: { value: new T.Vector2(cw, ch) } }, { ...additive, side: T.DoubleSide }), 5)
  // カーテンの上の、水を落とす樋（黒い金属）
  const gut = new T.BoxGeometry(cx1 - cx0 + .4, .35, .6); gut.translate((cx0 + cx1) / 2, ch - .05, cz)
  add(gut, darkMetal())
  const mist = [], nm = lite() ? 60 : 140, rand = rng(f.x * 13 + f.z)
  for (let i = 0; i < nm; i++) mist.push(cx0 + rand() * (cx1 - cx0), .05, cz + .2, rand())
  const mg = new T.BufferGeometry(); mg.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(nm * 3), 3)); mg.setAttribute('aM', new T.Float32BufferAttribute(mist, 4))
  const mp = new T.Points(mg, sh(MIST_V, MIST_F, {}, additive)); mp.renderOrder = 6; mp.frustumCulled = false; grp.add(mp)
  // スポットライト：天井の6か所から
  const aim = { uAim: { value: new T.Vector4(rx, .09, rz, f.h - .4) } }
  const sp = [], nS = 6
  for (let i = 0; i < nS; i++) { const a = i / nS * TAU + .3; sp.push(rx + Math.cos(a) * (R + 6), f.h - .4, rz + Math.sin(a) * (R + 3) + 4, i) }
  const cone = new T.ConeGeometry(1.7, f.h + 6, 28, 1, true); cone.translate(0, -(f.h + 6) / 2, 0)
  const cs = new T.InstancedBufferGeometry(); cs.index = cone.index; cs.setAttribute('position', cone.attributes.position); cs.setAttribute('normal', cone.attributes.normal)
  cs.setAttribute('aS', new T.InstancedBufferAttribute(new Float32Array(sp), 4)); cs.instanceCount = nS
  aim.uAim.value.w = f.h + 6
  add(cs, sh(SPOT_V, SPOT_F, aim, { ...additive, side: T.DoubleSide }), 6)
  const disc = new T.CircleGeometry(1, 32), ds = new T.InstancedBufferGeometry(); ds.index = disc.index; ds.setAttribute('position', disc.attributes.position)
  ds.setAttribute('aS', cs.attributes.aS); ds.instanceCount = nS
  add(ds, sh(SPOTD_V, SPOTD_F, aim, additive), 2)
  // 照明の器具（天井の黒い箱）
  const fx = []
  for (let i = 0; i < nS; i++) { const g = new T.CylinderGeometry(.35, .45, .7, 16); g.translate(sp[i * 4], sp[i * 4 + 1] + .2, sp[i * 4 + 2]); fx.push(g) }
  add(merge(fx), darkMetal())
  if (f.seatRing) { ringSeats(f, add, sh); return }
  // 階段席：後ろほど高い。3つのかたまりに分け、あいだは通路
  const [sx0, sz0, sx1, sz1] = f.seat, rows = 9, depth = (sz1 - sz0) / rows, rise = .48
  const steps = [], backs = [], strips = [], stripX = []
  const blocks = [[sx0, sx0 + (sx1 - sx0) * .3 - .8], [sx0 + (sx1 - sx0) * .3 + .8, sx0 + (sx1 - sx0) * .7 - .8], [sx0 + (sx1 - sx0) * .7 + .8, sx1]]
  for (let r = 0; r < rows; r++) {
    const z0 = sz0 + r * depth, top = (r + 1) * rise
    const g = new T.BoxGeometry(sx1 - sx0, top, sz1 - z0); g.translate((sx0 + sx1) / 2, top / 2, (z0 + sz1) / 2); steps.push(g)
    for (const [a, b] of blocks) {
      const bk = new T.BoxGeometry(b - a, .42, .09); bk.translate((a + b) / 2, top + .21, z0 + depth - .12); backs.push(bk)
      const st = new T.BoxGeometry(b - a, .03, .04); st.translate((a + b) / 2, top + .015, z0 + .03); strips.push(st)
      const c = st.attributes.position.count; for (let i = 0; i < c; i++) stripX.push((st.attributes.position.getX(i) - sx0) / (sx1 - sx0))
    }
  }
  add(merge(steps), new T.MeshStandardMaterial({ color: 0x101820, roughness: .8 }))
  add(merge(backs), new T.MeshStandardMaterial({ color: 0x173a66, roughness: .6 }))
  const sg = merge(strips); sg.setAttribute('aX', new T.Float32BufferAttribute(stripX, 1))
  add(sg, sh(STRIP_V, STRIP_F))
}

/* ================= 組み立て ================= */
function drawJellies(add,sh,grp,jI,jB,jC) {
  // 種類の指定がない展示（写真の展示室）は、4種類を混ぜる
  if (!jC) { jC = []; for (let i = 0; i < jI.length / 4; i++) { const id = i % 4; jC.push(id, SPECIES[id].hz, 0, 0) } }
  // クシクラゲは別の形（卵形）なので分ける
  const pick = comb => { const a = [], b = [], c = []; for (let i = 0; i < jC.length / 4; i++) if ((jC[i * 4] === 4) === comb) { a.push(...jI.slice(i * 4, i * 4 + 4)); b.push(...jB.slice(i * 4, i * 4 + 4)); c.push(...jC.slice(i * 4, i * 4 + 4)) } return [a, b, c] }
  const [bI, bB, bC] = pick(false), [cI, cB, cC] = pick(true)
  const inst = (src, A, B, C) => { const g = new T.InstancedBufferGeometry(); g.index = src.index; g.setAttribute('position', src.attributes.position); g.setAttribute('normal', src.attributes.normal)
    g.setAttribute('iA', new T.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('iB', new T.InstancedBufferAttribute(new Float32Array(B), 4)); g.setAttribute('iC', new T.InstancedBufferAttribute(new Float32Array(C), 4)); g.instanceCount = A.length / 4; return g }
  if (bI.length) {
    const bell = inst(new T.SphereGeometry(1, 32, 14, 0, TAU, 0, Math.PI * .56), bI, bB, bC)
    add(bell, sh(BELL_V, BELL_F, { ...additive, side: T.DoubleSide }), 4)
    const A = [], Tt = [], Kk = []
    const strand = (a, kk, n = 18) => { for (let s = 0; s < n; s++) { A.push(a, a); Tt.push(s / n, (s + 1) / n); Kk.push(kk, kk) } }
    for (let i = 0; i < 40; i++) strand(i / 40 * TAU, 0, 22)
    for (let arm = 0; arm < 4; arm++) for (let s = 0; s < 7; s++) strand(arm / 4 * TAU + .4 + s * .05, 1, 26)
    const tent = new T.InstancedBufferGeometry()
    tent.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(A.length * 3), 3))
    tent.setAttribute('aA', new T.Float32BufferAttribute(A, 1)); tent.setAttribute('aT', new T.Float32BufferAttribute(Tt, 1)); tent.setAttribute('aK', new T.Float32BufferAttribute(Kk, 1))
    for (const k of ['iA', 'iB', 'iC']) tent.setAttribute(k, bell.attributes[k]); tent.instanceCount = bell.instanceCount
    const lines = new T.LineSegments(tent, sh(TENT_V, TENT_F, additive)); lines.renderOrder = 4; lines.frustumCulled = false; grp.add(lines)
  }
  if (cI.length) add(inst(new T.SphereGeometry(1, 24, 16), cI, cB, cC), sh(COMB_V, COMB_F, { ...additive, side: T.DoubleSide }), 4)
}

// 写真1〜4の展示室。座標は部屋の中心を基準にし、同じジオメトリを両視点で描く。
function galleryRoom(m,f,grp,U) {
  const X=f.x+f.w/2,Z=f.z+f.d/2, plan=f.plan
  const ink=0x0c1320, steel=0x556474, blue=0x152e59
  const batches=new Map(), rand=rng(732+f.x*31+f.z)
  const add=(g,mat,order=0)=>{
    const o=new T.Mesh(g,mat);o.renderOrder=order;grp.add(o);return o
  }
  // 同じ材質の静止物をまとめ、照明器具ごとにライトを増やさない。
  function batch(g,color,mode='solid'){
    const key=mode+'-'+color
    if(!batches.has(key))batches.set(key,{color,mode,list:[]})
    batches.get(key).list.push(g)
  }
  function box(x,y,z,w,h,d,color=ink,mode='solid',yaw=0) {
    batch(new T.BoxGeometry(w,h,d).rotateY(yaw).translate(X+x,y,Z+z),color,mode)
  }
  function tube(points,r,color=steel,mode='steel'){
    const path=new T.CatmullRomCurve3(points.map(([x,y,z])=>new T.Vector3(x+X,y,z+Z)))
    batch(new T.TubeGeometry(path,Math.max(2,points.length*2),r,8,false),color,mode)
  }
  function lamp(x,y,z,r,color) {
    tube([[x,f.h-.05,z],[x,y+r,z]],.009,ink)
    batch(new T.SphereGeometry(r,16,12).translate(x+X,y,z+Z),color,'lamp')
  }
  const sh=(v,frag,opts={})=>new T.ShaderMaterial({
    vertexShader:v,fragmentShader:frag,uniforms:{uTime:TIME,uPx:U.uPx},...opts})
  const vs=`varying vec2 vUV;void main(){vUV=uv;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`
  function shimmer(x,z,w,d,tint){
    const mat=sh(vs,`uniform float uTime;uniform vec3 tint;varying vec2 vUV;
      void main(){
        vec2 q=vUV*2.-1.; float t=uTime*.56;
        vec2 p=q*5.+.51*sin(q.yx*6.+t);
        float bands=sin(2.3*p.x+t)+sin(3.*p.y-t)+sin(dot(p,vec2(1.7,-1.6))+t*.63);
        float caustic=exp(-3.4*abs(bands));
        float a=(1.-smoothstep(.08,1.,length(q)))*(.18+.52*caustic);
        gl_FragColor=vec4(tint,a);
        #include <colorspace_fragment>
      }`,additive)
    mat.uniforms.tint={value:new T.Color(tint)}
    add(new T.PlaneGeometry(w,d).rotateX(-Math.PI/2).translate(X+x,.026,Z+z),mat,2)
  }
  if(plan==='nightGlass'||plan==='rockWalk'){
    const dark=plan==='nightGlass'
    // 既存のガラス・魚・水面を再利用。覆うのは縁だけ。
    for(const o of m.items.filter(t=>t.kind==='tank'&&t.front===plan&&
        t.x>=f.x&&t.x+t.w<=f.x+f.w&&t.z>=f.z&&t.z+t.d<=f.z+f.d)){
      const x=o.x+o.w/2-X,z=o.z+o.d-Z-.015
      const cap=Math.max(.12,f.h-o.h+.12)
      box(x,o.h-.12+cap/2,z,o.w,cap,.084)
      box(x,.28,z,o.w,.56,.085)
      for(const sign of [-1,1])box(x+sign*(o.w/2-.115),o.h/2,z,.23,o.h,.09)
      box(x,.56,z,.95*o.w,.011,.095,dark?0x407df9:0x54bec7,'lamp')
    }
    box(0,.004,0,35.96,.017,17.96,dark?0x111523:blue,'floor')
    if(dark){
      for(let j=-17;j<=17;j++)box(j,5.86,3,.028,.05,11.8)
      for(let j=-2;j<=8;j++)box(0,5.84,j,35.85,.045,.038)
      for(let j=0;j<13;j++)lamp(-15+j*2.5,4.7+rand()*.6,.25+rand()*3.4,
        .115+rand()*.055,[0xffaf72,0x818fff,0xe6dbff][j%3])
      for(let j=0;j<4;j++)shimmer(-12+8*j,.75+(j%2)*1.6,7.2,4.5,
        [0x537aff,0xc03cff,0x673aff,0x5571f9][j])
    }else{
      const parts=L.featureSolids(f),rail=parts.filter(s=>s.k==='rail')
      const col=parts.find(s=>s.k==='column')
      batch(new T.CylinderGeometry(col.r,col.r,f.h,40).translate(col.x,f.h/2,col.z),0x82909c)
      const pts=[]
      for(let i=0;i<rail.length;i++){
        const s=rail[i],x=s.x0-X,x1=s.x1-X
        const [za,zb]=i<rail.length/2?[s.z0+.085,s.z1-.085]:[s.z1-.085,s.z0+.085]
        const dz=zb-za
        box((x+x1)/2,.55,(za+zb)/2-Z,Math.hypot(.25,dz)+.002,.97,.021,
          0x8ad0df,'glass',-Math.atan2(dz,.25))
        if(i%8===0)tube([[x,.02,za-Z],[x,1.06,za-Z]],.026)
        pts.push([x,1.06,za-Z])
        if(i===rail.length-1)pts.push([x1,1.06,zb-Z])
      }
      tube(pts,.043,0x44312a);tube(pts.map(([x,y,z])=>[x,.09,z]),.023)
      // 曲線の足元に濃紺の歩行帯。段差は作らない。
      const lane=new T.PlaneGeometry(24,3.4,96,1).rotateX(-Math.PI/2)
      const pos=lane.attributes.position
      for(let i=0;i<pos.count;i++){
        const [x,y,z]=pts[i%97]
        pos.setXYZ(i,X+x,.016,Z+z+1.85+pos.getZ(i))
      }
      batch(lane,0x1e4386,'floor')
      shimmer(3,-.5,16,3.1,0x1f9eac)
    }
  }
  if(plan==='sunArena'){
    // 既設の水幕・ライト・段床席は showHall に任せ、明るいハイサイド窓と点検通路を重ねる。
    const R=9.65, y=9.55, z=-5
    for(let i=-7;i<=7;i++){
      box(i*2.75,6.35,-23.77,2.63,10.6,.055,0xd4effd,'lamp')
      box(i*2.75,4.5,-23.71,2.68,.07,.05,steel)
      box(i*2.75+1.35,6.32,-23.69,.095,11,.14,0xc4ced5)
    }
    for(const r of [R-.6,R+.6]){
      for(const h of [y,y+.95])batch(new T.TorusGeometry(r,.046,8,96)
        .rotateX(Math.PI/2).translate(X,h,Z+z),steel,'steel')
    }
    for(let i=0;i<72;i++){
      const a=i*TAU/72,c=Math.cos(a),s=Math.sin(a)
      box(R*c,y,z+R*s,1.25,.095,.824,0x5a6e80,'steel',-a)
      if(i%3===0){
        for(const r of [R-.6,R+.6])box(r*c,y+.48,z+r*s,.048,.96,.048,steel)
        batch(new T.CylinderGeometry(.145,.19,.41,16).translate(X+R*c,y-.34,Z+z+R*s),ink)
        batch(new T.CylinderGeometry(.14,.14,.017,16).translate(X+R*c,y-.55,Z+z+R*s),0xc3eaff,'lamp')
      }
    }
    for(const a of [-1,0,1])box(a*4,9.93,z,.11,.16,2*Math.sqrt(R*R-16*a*a),steel,'steel')
    for(let i=-2;i<=2;i++)lamp(i*2.35,7.25+.32*Math.abs(i),z,.235,i?0xfa5146:0xffc63e)
  }
  if(plan==='jellyArc'){
    box(0,.004,0,35.96,.017,17.96,0x090814,'floor')
    const jI=[],jB=[], count=lite()?32:72
    const z0=-8.85, y0=.58, height=3.95, w=7.15
    const bend=t=>-6.06+1.06*Math.pow(t,2.6)
    // 四枚の板を横に並べ、縦方向を弓なりに変形する。上端は約1 mせり出す。
    for(let k=0;k<4;k++){
      const x=(k-1.5)*7.5
      const mat=sh(vs,`varying vec2 vUV; uniform float uTime, offset;
        void main(){
          vec2 q=vUV;
          float t=uTime*.12+offset;
          float w=.5+.5*sin(q.x*4.+t+q.y);
          vec3 col=mix(vec3(.048,.012,.22),vec3(.48,.018,.33),w);
          col=mix(col,vec3(.015,.24,.55),.4*(1.+sin(t*.8+q.y*2.)));
          col+=vec3(.26,.17,.31)*exp(-14.*q.y);
          col+=vec3(.06,.085,.15)*exp(-8.*(1.-q.y));
          gl_FragColor=vec4(col,1.);
          #include <colorspace_fragment>
        }`)
      mat.uniforms.offset={value:k*.75}
      add(new T.PlaneGeometry(w,height).translate(X+x,y0+height/2,Z+z0),mat)
      // 水槽の上面を下から見た揺らぎ。上端の光を真下からも読めるようにする。
      const cap=sh(vs,`uniform float uTime; varying vec2 vUV;
        void main(){
          vec2 p=vUV*vec2(19.,41.);
          float t=uTime*.84;
          float q=sin(.8*p.x+t)+sin(1.3*p.y-t)+.28*sin(3.4*p.y+.7*p.x+t);
          float k=exp(-5.*abs(q));
          vec3 tint=mix(vec3(.18,.13,.47),vec3(.72,.96,1.),k);
          gl_FragColor=vec4(tint,.32+.46*k);
          #include <colorspace_fragment>
        }`,{transparent:true,depthWrite:false,side:T.DoubleSide})
      const waterY=4.32, end=bend((waterY-y0)/height)
      add(new T.PlaneGeometry(w,end-z0).rotateX(-Math.PI/2)
        .translate(X+x,waterY,Z+(z0+end)/2),cap,3)
      const pane=new T.PlaneGeometry(w,height,1,32)
      const v=pane.attributes.position
      for(let j=0;j<v.count;j++){
        const t=pane.attributes.uv.getY(j)
        v.setXYZ(j,X+x+v.getX(j),y0+height*t,Z+bend(t))
      }
      pane.computeVertexNormals()
      batch(pane,0xbdcaff,'glass')
      box(x,y0/2,-7.51,w,y0,2.96)
      box(x,y0+height+.72,-6.97,w,1.44,4.06)
      box(x,y0,-7.46,w,.045,2.81,0xe6baff,'lamp')
      box(x,4.49,-7.13,w,.043,4.14,0xb9d7ff,'lamp')
      // 各個体は専用の小さい遊泳域で動く。柱の隙間へ泳ぎ抜けない。
      for(let j=0;j<count;j++){
        const r=.092+.086*rand()
        jI.push(X+x+(rand()-.5)*(w-1.1),Z-8.17+1.37*rand(),.51,y0+.07)
        jB.push(height-.32,r,rand()*TAU*6,.5+rand()*.36)
      }
      shimmer(x,-4.5,8,6,[0xaa48cd,0x834cff,0x337bdd,0xeb67dd][k])
    }
    for(let i=0;i<=4;i++){
      const x=(i-2)*7.5
      box(x,3,-7.55,.35,6,2.86)
      const p=Array.from({length:25},(_,j)=>[x,y0+j*height/24,bend(j/24)])
      tube(p,.185,ink,'solid')
      for(let j=0;j<24;j++){
        const z=bend((j+.5)/24)
        box(x,y0+(j+.5)*height/24,(-6.2+z)/2,.35,height/24+.002,z+6.2)
      }
      box(x,5.23,-6.97,.35,1.48,4.05)
    }
    drawJellies(add,sh,grp,jI,jB)
  }
  for(const {color,mode,list} of batches.values()){
    const mat=mode==='lamp'?new T.MeshBasicMaterial({color,toneMapped:false}):
      new T.MeshStandardMaterial({color,roughness:mode==='floor' ? .23:.38,
        metalness:mode==='steel' ? .62:.08,
        ...(mode==='glass'?{transparent:true,depthWrite:false,opacity:.135,side:T.DoubleSide}:{})})
    const obj=add(merge(list),mat,mode==='glass'?5:0)
    obj.receiveShadow=mode==='floor'
  }
}

export function makeFeatures(m) {
  if (!m.features?.length) return null
  const group = new T.Group(); group.name = 'features'
  const U = { uPx: { value: 800 } }
  const parts = []
  for (const f of m.features) {
    const g = new T.Group(); g.name = f.type
    try { if (f.type==='gallery') galleryRoom(m,f,g,U); else if (f.type === 'jelly') jellyRoom(f, g, U); else if (f.type === 'show') showHall(f, g, U); else if (f.type === 'plant') plantRoom(f, g); else if (f.type === 'yard') yardRoom(f, g); else if (f.type === 'bones') boneRoom(f, g); else if (f.type === 'garden') gardenRoom(f, g); else if (f.type === 'cafe') cafeRoom(f, g); else if (f.type === 'cycle') cycleRoom(f, g); else if (f.type === 'works') g.add(rooftopPlant({ yard: 1, roof: f.roof, gap: f.gap, dir: f.door }, [f.x, f.z, f.x + f.w, f.z + f.d], 0, lite())) } catch (e) { console.warn('部屋の設備を作れませんでした', f.type, e); continue }
    group.add(g)
    parts.push({ g, f, box: new T.Box3(new T.Vector3(f.x, -1, f.z), new T.Vector3(f.x + f.w, f.h + 1, f.z + f.d)) })
  }
  const size = new T.Vector2()
  return {
    group,
    // 画面に入っている部屋だけ描く
    // 館内を歩いているときは、壁の向こうの部屋の飾りも描かない（vis：見える部屋）
    update(fr, renderer, vis, rooms, cam) {
      if (renderer?.getDrawingBufferSize) { renderer.getDrawingBufferSize(size); U.uPx.value = size.y }
      for (const p of parts) {
        if (p.rooms !== rooms) { p.rooms = rooms; p.fp = rooms ? footprint(rooms, p.f.x, p.f.z, p.f.w, p.f.d) : null }
        // 外の休憩所・中庭は、歩いているときは近いものだけ（館内からは見える部屋のぶんだけ）
        p.g.visible = (!fr || fr.intersectsBox(p.box)) && (!vis || !p.fp || seen(vis, p.fp)) && (!cam?.isPerspectiveCamera || p.f.type !== 'garden' && p.f.type !== 'works' || p.box.distanceToPoint(cam.position) < (globalThis.shiosaiLite ? 55 : p.f.type === 'works' ? 140 : 90))
      }
    },
    dispose() {
      group.removeFromParent()
      group.traverse(o => { o.userData.dispose?.(); if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); if (o.material && !o.material.userData.shared) o.material.dispose() })
    }
  }
}
