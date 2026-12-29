// 館の外と部屋の雰囲気：
//  ・部屋ごとの照明（標準／日差しの入る部屋／暗い展示室／幻想の照明）。歩いて入ると明るさが切り替わる
//  ・建物のまわりの広場、浜辺、海。海には歩いて入り、そのまま潜って泳げる
import * as T from '../three.js'
import { exterior } from './exterior.js'
import * as L from '../layout.js'
import { TIME, VNOISE, CAUSTIC, WATER, waterPatch, tankUniforms, loadEnv, scanMat } from './water.js'

const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const V = (x, y, z) => new T.Vector3(x, y, z)

/* ================= 部屋 ================= */
export const MOODS = {
  normal: ['標準の照明', '天井の照明で明るく'],
  sun: ['日差しの入る部屋', '天窓から光が差し込む'],
  dark: ['暗い展示室', '水槽の光だけが浮かぶ'],
  fantasy: ['幻想の照明', '壁一面に外の海の中を映す'],
  open: ['屋外デッキ', '屋根のない屋外。外との境は手すり']
}
const RANK = { dark: 3, fantasy: 2, sun: 1, normal: 0, open: -1, tunnel: -2 }
// 壁と出入口で区切られた床のまとまりを1つの部屋とする。照明は m.moods に、部屋のどこか1マスの位置で記録する
export function roomsOf(m) {
  const id = new Map(), list = []
  for (const k of L.floorKeys(m)) {
    if (id.has(k)) continue
    const room = { cells: [], mood: 'normal' }, q = [k]
    id.set(k, list.length)
    while (q.length) {
      const c = q.pop(); room.cells.push(c)
      const [x, z] = c.split(',').map(Number)
      for (const [i, j, d, u, v] of [[x - 1, z, 'v', x, z], [x + 1, z, 'v', x + 1, z], [x, z - 1, 'h', x, z], [x, z + 1, 'h', x, z + 1]]) {
        const n = L.key(i, j)
        if (id.has(n) || !m.tiles[n] || L.getEdge(m, d, u, v)) continue
        id.set(n, list.length); q.push(n)
      }
    }
    list.push(room)
  }
  if (m.moods) for (const [k, v] of Object.entries(m.moods)) { const i = id.get(k); if (i != null && (MOODS[v] || v === 'tunnel')) list[i].mood = v }
  // 部屋ごとの天井高（m.heights の目印のマス）
  for (const r of list) r.h = m.ceiling
  if (m.heights) for (const [k, v] of Object.entries(m.heights)) { const i = id.get(k); if (i != null) list[i].h = v }
  const moodOf = k => { const i = id.get(k); return i == null ? null : list[i].mood }
  const heightOf = k => { const i = id.get(k); return i == null ? m.ceiling : list[i].h }
  return {
    id, list, moodOf, heightOf,
    at: (x, z) => { const i = id.get(L.key(Math.floor(x), Math.floor(z))); return i == null ? null : list[i] },
    // 壁の色：両側の部屋のうち、暗いほうに合わせる
    wallMood(d, x, z) {
      let best = null
      for (const c of L.neighbors(d, x, z)) { const k = moodOf(L.key(...c)); if (k && (!best || RANK[k] > RANK[best])) best = k }
      return best
    }
  }
}

/* ================= 屋外：広場・浜辺・海 ================= */
export const SEA = -.35            // 海面の高さ
export const SHORE = 52            // 波打ち際（建てられる範囲の外）
const DEEP = -10
const BEACH = SHORE - 14
export function ground(x, z) {
  if (z < BEACH) return -.025
  if (z < SHORE) { const k = (z - BEACH) / 14; return -.025 + (SEA + .12 + .025) * k * k }
  const d = z - SHORE, k = Math.min(1, d / 25)
  const y = SEA + .12 - d * .16 + (Math.sin(x * .21 + z * .05) * .25 + Math.sin(x * .061 - z * .13) * .7) * k
  return Math.max(y, DEEP + Math.sin(x * .05) * .4 + Math.sin(z * .09 + x * .03) * .5)
}
const FAR = { x: 600, z: 430 }                  // 海底と海の水の広がり（歩ける範囲より広い）
const SUN = V(-.5, .72, .48).normalize()       // 太陽の向き（部屋の差し込む光も同じ向き）

const SKY = `
vec3 skyCol(vec3 d, vec3 sun){
  float y = d.y;
  vec3 hor = vec3(.80, .88, .93), zen = vec3(.20, .47, .83);
  vec3 c = y > 0.0 ? mix(hor, zen, pow(clamp(y, 0.0, 1.0), .55)) : mix(hor, vec3(.52, .64, .70), clamp(-y * 6.0, 0.0, 1.0));
  float sd = max(dot(d, sun), 0.0);
  c += vec3(1.0, .88, .66) * (pow(sd, 8.0) * .22 + pow(sd, 60.0) * .35);
  return c;
}`

function skyDome() {
  const mat = new T.ShaderMaterial({
    uniforms: { uSun: { value: SUN }, uTime: TIME }, depthWrite: false, side: T.BackSide,
    vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; gl_Position.z *= .99999; }`,
    fragmentShader: `uniform vec3 uSun; uniform float uTime; varying vec3 vD; ${VNOISE} ${SKY}
      float fbm(vec3 p){ float a = .5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p *= 2.03; a *= .5; } return s; }
      void main(){
        vec3 d = normalize(vD); vec3 c = skyCol(d, uSun);
        float sd = max(dot(d, uSun), 0.0);
        c += vec3(1.0, .97, .9) * smoothstep(.99945, .99975, sd) * 5.0;
        if (d.y > 0.0) {
          vec2 cp = d.xz / (d.y + .1) * 1.1;
          float n = fbm(vec3(cp + uTime * .006, uTime * .004));
          float cl = smoothstep(.52, .8, n) * smoothstep(0.0, .22, d.y);
          c = mix(c, vec3(.97, .98, 1.0) * (.86 + .14 * sd) - vec3(.08) * smoothstep(.7, .9, n), cl * .8);
        }
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`
  })
  const m = new T.Mesh(new T.SphereGeometry(1000, 48, 24), mat)
  m.frustumCulled = false; m.renderOrder = -10; m.name = 'sky'
  return m
}

function paving() {
  const c = document.createElement('canvas'); c.width = c.height = 512
  const g = c.getContext('2d')
  g.fillStyle = '#8d8a82'; g.fillRect(0, 0, 512, 512)
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    const v = 178 + r() * 30 | 0
    g.fillStyle = `rgb(${v},${v - 4},${v - 12})`; g.fillRect(x * 128 + 3, y * 128 + 3, 122, 122)
    for (let i = 0; i < 260; i++) { const a = r() * .12; g.fillStyle = `rgba(${r() < .5 ? 0 : 255},${r() < .5 ? 0 : 255},${r() < .5 ? 0 : 255},${a * .3})`; g.fillRect(x * 128 + 3 + r() * 120, y * 128 + 3 + r() * 120, 2 + r() * 3, 2 + r() * 3) }
  }
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8
  return t
}

function oceanMaterial(U) {
  return new T.ShaderMaterial({
    uniforms: { ...U, uSun: { value: SUN }, uDeep: { value: new T.Color('#0b4a66') } },
    transparent: true, depthWrite: false, side: T.DoubleSide,
    vertexShader: `varying vec3 vWP; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vWP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uTime; uniform vec3 uSun, uDeep, uLampCol; varying vec3 vWP; ${VNOISE}${CAUSTIC}${WATER}${SKY}
      float H(vec2 p, float t){
        return sin(p.y * .35 + t * 1.1) * .16 + sin(dot(p, vec2(.51, .86)) * .9 + t * 1.7) * .06 + sin(dot(p, vec2(-.57, .82)) * 1.7 + t * 2.3) * .03
             + sin(dot(p, vec2(.96, .29)) * 3.1 + t * 3.1) * .012 + sin(dot(p, vec2(-.2, .98)) * 5.3 + t * 4.0) * .008;
      }
      void main(){
        float t = uTime, dist = length(cameraPosition.xz - vWP.xz), fade = exp(-dist * .03), fine = exp(-dist * .06);
        vec2 p = vWP.xz; float e = .06, h0 = H(p, t);
        vec3 n = normalize(vec3(-(H(p + vec2(e, 0.0), t) - h0) / e * fade, 1.0, -(H(p + vec2(0.0, e), t) - h0) / e * fade));
        n = normalize(n + vec3(vnoise(vec3(p * 2.2, t * .6)) - .5, 0.0, vnoise(vec3(p * 2.2 + 9.0, t * .6)) - .5) * .18 * fine);
        vec3 v = normalize(cameraPosition - vWP);
        bool below = cameraPosition.y < vWP.y;
        // 海の箱の中ほど、下の砂や魚が透けて見える（遠くは不透明な海の色）
        float inside = smoothstep(uBoxMin.x, uBoxMin.x + 30.0, p.x) * smoothstep(uBoxMax.x, uBoxMax.x - 30.0, p.x) * smoothstep(uBoxMax.z, uBoxMax.z - 30.0, p.y);
        vec3 col; float a;
        if (!below) {
          float c = clamp(dot(v, n), 0.0, 1.0), F = .02 + .98 * pow(1.0 - c, 5.0);
          vec3 r = reflect(-v, n); r.y = abs(r.y);
          vec3 refl = skyCol(r, uSun);
          float spec = pow(max(dot(r, uSun), 0.0), 700.0) * 30.0 * (.3 + .7 * fade);
          // 波打ち際の白い泡
          float sh = p.y - ${SHORE.toFixed(1)} - .9 * sin(t * .55 + p.x * .03) - .5;
          float foam = smoothstep(2.6, 0.0, sh) * smoothstep(-1.6, -.2, sh) * smoothstep(.35, .75, vnoise(vec3(p * vec2(1.4, 2.4), t * .5))) * fine;
          vec3 opaque = mix(uDeep, refl, F) + spec;
          vec3 clear = refl * F + spec;
          float at = clamp(F + spec + foam * .85, 0.0, 1.0);
          a = mix(1.0, at, inside);
          col = (mix(opaque, clear, inside) + vec3(.95) * foam * .85) / max(a, .001);
        } else {
          // 水中から見上げる：真上は空が明るく抜け（スネルの窓）、斜めは全反射で銀色に光る
          vec3 nn = -n; float c = clamp(dot(v, nn), 0.0, 1.0);
          float win = smoothstep(.62, .72, c);
          float cs = caustic(p * .35, t * .5);
          col = mix(uScatTop * 1.5 + uLampCol * cs * .15, skyCol(refract(-v, nn, 1.33), uSun) * 1.4 + .25, win);
          col = waterTint(col, vWP);
          a = 1.0;
        }
        gl_FragColor = vec4(col, a);
        #include <colorspace_fragment>
      }`
  })
}

function seabed(U) {
  const x0 = -FAR.x, x1 = FAR.x, z0 = BEACH, z1 = FAR.z
  const g = new T.PlaneGeometry(x1 - x0, z1 - z0, 300, 170); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2)
  const pos = g.attributes.position, col = new Float32Array(pos.count * 3), c = new T.Color()
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), y = ground(x, z); pos.setY(i, y)
    const wet = clamp((SEA + .4 - y) / .5, 0, 1), deep = clamp((SEA - 2 - y) / 6, 0, 1)
    const n = Math.sin(x * 1.7 + z * .9) * .03 + Math.sin(x * .37 - z * 1.1) * .04
    c.set('#e2d6b8').lerp(new T.Color('#b9a988'), wet).lerp(new T.Color('#b4ab92'), deep).offsetHSL(0, 0, n)
    c.toArray(col, i * 3)
  }
  g.setAttribute('color', new T.BufferAttribute(col, 3)); g.computeVertexNormals()
  const m = new T.Mesh(g, waterPatch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), U, { sand: true }))
  m.receiveShadow = true; m.name = 'seabed'
  return m
}

// 海の水：吸収と散乱は水槽と同じ仕組み。箱が大きいので光の網目と光の筋は大きめ
function seaWater() {
  const box = { min: V(-FAR.x, DEEP - 1.2, SHORE - 3), max: V(FAR.x, SEA, FAR.z) }
  const U = tankUniforms({ tone: 0 }, box)
  U.uAbs.value.set(.30, .066, .046); U.uScat.value.set('#03344c'); U.uScatTop.value.set('#2a9cbc'); U.uLampCol.value.set('#fff3e2')
  U.uLDir.value.copy(SUN).negate(); U.uCausS.value = .55; U.uShaftS.value = .3; U.uCaus.value = 1.4
  return { box, U }
}

// 浜辺と海の中の岩（実物スキャン）
async function rocks(grp, U) {
  let seed = 11; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const kinds = ['lava', 'scoria', 'gabbro']
  const env = await Promise.all(kinds.map(k => loadEnv(k).catch(() => null)))
  const mats = env.map(e => e && scanMat(e, U, { rough: .95 }))
  const place = (x, z, size) => {
    const i = r() * 3 | 0, e = env[i]; if (!e) return
    const bb = e.bb, s = size / Math.max(bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z)
    const m = new T.Mesh(e.geo, mats[i])
    m.scale.set(s * (.8 + r() * .5), s * (.6 + r() * .5), s * (.8 + r() * .5))
    m.rotation.set((r() - .5) * .5, r() * 6.3, (r() - .5) * .5)
    m.position.set(x, ground(x, z) - (bb.min.y + (bb.max.y - bb.min.y) * .3) * m.scale.y, z)
    m.castShadow = m.receiveShadow = true; grp.add(m)
  }
  // 岬：浜の左右の岩場
  for (const side of [-1, 1]) for (let i = 0; i < 16; i++) place(side * (34 + r() * 26), SHORE - 6 + r() * 26, 1.2 + r() * 3.6)
  // 沖の岩礁（魚が集まる）
  for (let i = 0; i < 34; i++) place((r() - .5) * 70, SHORE + 16 + r() * 34, .8 + r() * 3.2)
  for (let i = 0; i < 18; i++) place((r() - .5) * 120, SHORE + 50 + r() * 60, 2 + r() * 5)
}

function promenade(grp) {
  const stone = new T.MeshStandardMaterial({ color: 0xc9c2b2, roughness: .9 })
  const steel = new T.MeshStandardMaterial({ color: 0x2e3a42, roughness: .45, metalness: .6 })
  const glow = new T.MeshBasicMaterial({ color: 0xfff2d6 })
  const cube = new T.BoxGeometry(1, 1, 1), pole = new T.CylinderGeometry(.06, .08, 1, 10), head = new T.SphereGeometry(.16, 12, 8)
  // 広場と浜の境の低い石垣。階段の切れ目を空ける
  for (let x = -L.OUT.x; x < L.OUT.x; x += 12) {
    const w = (Math.abs(x + 6) < 10) ? 0 : 8.5
    if (!w) continue
    const b = new T.Mesh(cube, stone); b.scale.set(w, .42, .7); b.position.set(x + 6, .19, BEACH + .1); b.castShadow = b.receiveShadow = true; grp.add(b)
  }
  for (let x = -60; x <= 60; x += 12) {
    if (Math.abs(x) < 8) continue      // 正面入口の前は空ける
    const p = new T.Mesh(pole, steel); p.scale.y = 4.2; p.position.set(x, 2.1, BEACH - .9); grp.add(p)
    const h = new T.Mesh(head, glow); h.position.set(x, 4.3, BEACH - .9); grp.add(h)
  }
}

/* ================= 部屋の飾り（天窓・差し込む光・足元の灯り・壁の映像） ================= */
// 「幻想の照明」の壁：光のアート。暗い壁に、水の中の光のゆらぎ・流れる光の帯・光の魚の群れが動く
function lightArtMaterial(H) {
  return new T.ShaderMaterial({
    uniforms: { uTime: TIME, uH: { value: H } }, side: T.DoubleSide,
    vertexShader: `varying vec3 vWP; void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vWP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uTime, uH; varying vec3 vWP; ${CAUSTIC}
      vec3 hue(float h){ return clamp(abs(fract(h + vec3(0.0, 2.0, 1.0) / 3.0) * 6.0 - 3.0) - 1.0, 0.0, 1.0); }
      float hsh(float n){ return fract(sin(n * 91.3458) * 47453.5453); }
      void main(){
        float s = vWP.x + vWP.z, y = vWP.y, v = clamp(y / uH, 0.0, 1.0), t = uTime;
        // 地：深い海の暗い青。下ほど暗い
        vec3 col = mix(vec3(.004, .01, .03), vec3(.01, .03, .08), v);
        // 水面から差す光のゆらぎ（上ほど強い）
        float c = caustic(vec2(s * .22, y * .3), t * .3);
        col += vec3(.05, .25, .45) * c * c * (.25 + .75 * v) * .9;
        // 流れる光の帯：ゆっくり形を変えながら、色が少しずつ移る
        for (int k = 0; k < 4; k++) {
          float fk = float(k);
          float yc = uH * (.32 + .12 * fk + .12 * sin(s * (.16 + fk * .05) + t * (.18 + fk * .05) + fk * 2.1) + .05 * sin(s * .41 - t * .3 + fk));
          float d = abs(y - yc), w = .05 + .03 * sin(s * .2 + t + fk);
          vec3 hc = mix(vec3(.2, .7, 1.0), hue(fk * .17 + s * .004 - t * .02), .55);
          col += hc * (smoothstep(w * 2.5, 0.0, d) * .45 + smoothstep(.9, 0.0, d) * .1);
        }
        // 光の魚の群れ：うねる道筋に沿って、細い光が同じ向きに泳いでいく
        for (int k = 0; k < 3; k++) {
          float fk = float(k), dir = mod(fk, 2.0) < .5 ? 1.0 : -1.0, sp = 1.3 + fk * .45;
          float path = uH * (.45 + .2 * sin(s * .045 + t * .1 + fk * 2.4)) + (fk - 1.0) * .5;
          float q = s - dir * t * sp, cw = .55, cell = floor(q / cw), lx = fract(q / cw) - .5;
          float r1 = hsh(cell + fk * 17.0), r2 = hsh(cell * 1.7 + fk * 5.0);
          float fy = path + (r1 - .5) * 1.6 * (.7 + .3 * sin(t * .4 + cell));
          vec2 dp = vec2(lx * cw * dir, y - fy);
          // 体（前が丸く、後ろへ細く尾を引く）
          float body = exp(-pow(dp.x / .07, 2.0) - pow(dp.y / .03, 2.0)) + .45 * exp(-pow((dp.x + .11) / .07, 2.0) - pow((abs(dp.y) - .012 * (dp.x + .11) / -.1) / .012, 2.0)) * step(dp.x, -.04);
          float on = step(.35, r2);
          col += mix(vec3(.6, .95, 1.0), hue(.55 + r2 * .25), .35) * body * on * 1.6;
        }
        // 上下の端は暗く
        col *= smoothstep(0.0, .08, v) * (1.0 - smoothstep(.9, 1.0, v) * .7);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`
  })
}
function moodMaterials() {
  const led = new T.ShaderMaterial({
    uniforms: { uTime: TIME },
    vertexShader: `varying vec3 vWP; void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vWP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uTime; varying vec3 vWP;
      vec3 hue(float h){ return clamp(abs(fract(h + vec3(0.0, 2.0, 1.0) / 3.0) * 6.0 - 3.0) - 1.0, 0.0, 1.0); }
      void main(){ gl_FragColor = vec4(mix(vec3(1.0), hue((vWP.x + vWP.z) * .025 - uTime * .07), .8) * 1.6, 1.0);
        #include <colorspace_fragment>
      }`
  })
  const floorGlow = new T.ShaderMaterial({
    uniforms: { uTime: TIME }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `varying vec3 vWP; void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vWP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uTime; varying vec3 vWP; ${CAUSTIC}
      void main(){ float c = caustic(vWP.xz * .18, uTime * .35);
        vec3 col = mix(vec3(.05, .12, .5), vec3(.35, .2, .7), .5 + .5 * sin(uTime * .2 + vWP.x * .05)) * (.12 + c * .5);
        gl_FragColor = vec4(col, 1.0); }`
  })
  return { led, floorGlow }
}

const MASK = 256   // 天窓の位置の表：館の中心から ±128 m
function sunMaterials(mask, H) {
  const common = {
    uMask: { value: mask }, uS: { value: SUN }, uH: { value: H }, uTime: TIME, uCol: { value: new T.Color('#ffe2b0') }
  }
  const LIT = `uniform sampler2D uMask; uniform vec3 uS; uniform float uH, uTime; uniform vec3 uCol;
    float lit(vec3 p){
      vec3 c = p + uS * ((uH - p.y) / uS.y);
      float m = texture2D(uMask, (c.xz + ${(MASK / 2).toFixed(1)}) / ${MASK.toFixed(1)}).r;
      vec2 f = fract(c.xz * .5);
      float mull = smoothstep(.0, .05, f.x) * smoothstep(.0, .05, 1.0 - f.x) * smoothstep(.0, .05, f.y) * smoothstep(.0, .05, 1.0 - f.y);
      return m * mull;
    }`
  const vs = `varying vec3 vWP; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vWP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`
  // 空中の光の筋：箱の中を視線に沿って調べ、天窓から差した光の中にある点の明るさを足す
  const beams = new T.ShaderMaterial({
    uniforms: { ...common, uMin: { value: V(0, 0, 0) }, uMax: { value: V(0, 0, 0) } }, side: T.BackSide, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: vs,
    fragmentShader: `${LIT} uniform vec3 uMin, uMax; varying vec3 vWP; ${VNOISE}
      void main(){
        vec3 ro = cameraPosition, rd = vWP - ro; float Lm = length(rd); rd /= Lm;
        vec3 inv = 1.0 / (rd + 1e-6), a = (uMin - ro) * inv, b = (uMax - ro) * inv, lo = min(a, b);
        float t0 = max(max(max(lo.x, lo.y), lo.z), 0.0), t1 = Lm;
        float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453), acc = 0.0;
        for (int i = 0; i < 14; i++) {
          vec3 p = ro + rd * mix(t0, t1, (float(i) + j) / 14.0);
          float dust = .55 + .45 * vnoise(p * .9 + vec3(0.0, uTime * .05, uTime * .03));
          acc += lit(p) * dust * (.35 + .65 * clamp(p.y / uH, 0.0, 1.0));
        }
        acc *= (t1 - t0) / 14.0 * .045;
        gl_FragColor = vec4(uCol * acc, 1.0);
      }`
  })
  // 床に落ちる日だまり
  const patch = new T.ShaderMaterial({
    uniforms: common, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: vs, fragmentShader: `${LIT} varying vec3 vWP; void main(){ gl_FragColor = vec4(uCol * lit(vWP) * .42, 1.0); }`
  })
  return { beams, patch }
}

function instanced(geo, mat, list, group) {
  if (!list.length) return
  const im = new T.InstancedMesh(geo, mat, list.length), o = new T.Object3D()
  list.forEach(([x, y, z, sx, sy, sz, ry = 0], i) => { o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.scale.set(sx, sy, sz); o.updateMatrix(); im.setMatrixAt(i, o.matrix) })
  im.frustumCulled = false; group.add(im); return im
}

function decorateRooms(s, m) {
  const R = s.rooms, g = new T.Group(); g.name = 'room-moods'; let H = m.ceiling
  const cube = new T.BoxGeometry(1, 1, 1), sheet = new T.PlaneGeometry(1, 1)
  const steel = new T.MeshStandardMaterial({ color: 0x2a343c, roughness: .5, metalness: .5 })
  const glass = new T.MeshBasicMaterial({ color: 0xcfe9ff, transparent: true, opacity: .07, side: T.DoubleSide, depthWrite: false })
  const blue = new T.MeshBasicMaterial({ color: 0x3a8cff })
  const mm = moodMaterials()
  const mask = new Uint8Array(MASK * MASK); let anySun = false
  const mull = [], panes = [], leds = [], strips = [], glowCells = [], dots = [], pools = []
  // 部屋の内側から見た壁：その壁に面したマスの側
  const inward = (d, x, z, cell) => {
    const [cx, cz] = cell
    return d === 'h' ? [x + .5, z + (cz === z ? .15 : -.15), 0] : [x + (cx === x ? .15 : -.15), z + .5, Math.PI / 2]
  }
  for (const [k, room] of R.list.entries()) {
    if (room.mood === 'normal') continue
    H = room.h
    const set = new Set(room.cells), walls = []
    for (const c of room.cells) {
      const [x, z] = c.split(',').map(Number)
      if (room.mood === 'sun') {
        anySun = true; if (Math.abs(x) < MASK / 2 && Math.abs(z) < MASK / 2) mask[(z + MASK / 2) * MASK + (x + MASK / 2)] = 255
        // プールの上は屋根も天窓もない（空の下）。それ以外は天窓のガラスと桟
        const open = (m.items || []).some(o => o.kind === 'pool' && x >= o.x - 1 && x < o.x + o.w + 1 && z >= o.z - 1 && z < o.z + o.d + 1)
        if (!open) {
          panes.push([x + .5, H + .02, z + .5, 1, 1, 1])
          if (x % 4 === 0) mull.push([x, H, z + .5, .1, .16, 1])
          if (z % 4 === 0) mull.push([x + .5, H, z, 1, .16, .1])
        }
      }
      if (room.mood === 'fantasy') glowCells.push([x + .5, .006, z + .5, 1, 1, 1])
      // ショー会場は照明を落とす（光の輪とスポットライトだけ）
      const show = (m.features || []).some(f => f.type === 'show' && x >= f.x && x < f.x + f.w && z >= f.z && z < f.z + f.d)
      if (!show && (room.mood === 'dark' || room.mood === 'fantasy') && ((x % 4) + 4) % 4 === 2 && ((z % 4) + 4) % 4 === 2) {
        dots.push([x + .5, H - .012, z + .5, .26, .26, 1, room.mood])
        if (room.mood === 'dark') pools.push([x + .5, .008, z + .5, 3.2, 3.2, 1])
      }
      // 部屋の外周（壁や出入口）の内側
      for (const [d, u, v] of L.sides(x, z)) {
        const type = L.getEdge(m, d, u, v); if (!type) continue
        const other = L.neighbors(d, u, v).map(p => L.key(...p)).find(q => q !== c)
        if (set.has(other)) continue
        const [px, pz, ry] = inward(d, u, v, [x, z])
        if (type === 'door') continue
        if (room.mood === 'dark') leds.push([px, .06, pz, d === 'h' ? .8 : .03, .025, d === 'h' ? .03 : .8])
        if (room.mood === 'fantasy') {
          walls.push([px, H / 2, pz, 1.002, H, 1, ry])
          strips.push([px, H - .12, pz, d === 'h' ? 1 : .05, .05, d === 'h' ? .05 : 1])
          strips.push([px, .1, pz, d === 'h' ? 1 : .04, .03, d === 'h' ? .04 : 1])
        }
        if (room.mood === 'sun') mull.push([d === 'h' ? u + .5 : u, H, d === 'h' ? v : v + .5, d === 'h' ? 1 : .16, .2, d === 'h' ? .16 : 1])
      }
    }
    if (room.mood === 'fantasy' && walls.length) {
      instanced(sheet, lightArtMaterial(H), walls, g)
    }
    if (room.mood === 'sun') {
      // 差し込む光の筋（部屋ごとの箱の中）
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9
      for (const c of room.cells) { const [x, z] = c.split(',').map(Number); x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); z0 = Math.min(z0, z); z1 = Math.max(z1, z + 1) }
      room.box = [x0, z0, x1, z1]
    }
  }
  for (const pn of panes) pn.push(0)
  const paneMesh = instanced(sheet, glass, panes, g)
  if (paneMesh) { const o = new T.Object3D(); panes.forEach(([x, y, z], i) => { o.position.set(x, y, z); o.rotation.set(-Math.PI / 2, 0, 0); o.scale.set(1, 1, 1); o.updateMatrix(); paneMesh.setMatrixAt(i, o.matrix) }) }
  instanced(cube, steel, mull, g)
  instanced(cube, blue, leds, g)
  instanced(cube, mm.led, strips, g)
  const down = (list, mat, y) => {
    const im = instanced(sheet, mat, list, g); if (!im) return
    const o = new T.Object3D(); list.forEach(([x, yy, z, sx, sz], i) => { o.position.set(x, yy, z); o.rotation.set(y, 0, 0); o.scale.set(sx, sz, 1); o.updateMatrix(); im.setMatrixAt(i, o.matrix) })
  }
  const disc = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide,
    vertexShader: `varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 vU; void main(){ float d = length(vU - .5) * 2.0; gl_FragColor = vec4(vec3(1.0, .93, .82) * 1.6, 1.0 - smoothstep(.75, 1.0, d)); }` })
  const pool = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 vU; void main(){ float d = length(vU - .5) * 2.0; float k = pow(1.0 - smoothstep(0.0, 1.0, d), 2.2); gl_FragColor = vec4(vec3(1.0, .86, .66) * k * .34, 1.0); }` })
  down(dots, disc, Math.PI / 2); down(pools, pool, -Math.PI / 2)
  const gl = instanced(sheet, mm.floorGlow, glowCells, g)
  if (gl) { const o = new T.Object3D(); glowCells.forEach(([x, y, z], i) => { o.position.set(x, y, z); o.rotation.set(-Math.PI / 2, 0, 0); o.updateMatrix(); gl.setMatrixAt(i, o.matrix) }) }
  if (anySun) {
    const tex = new T.DataTexture(mask, MASK, MASK, T.RedFormat); tex.needsUpdate = true; tex.magFilter = T.NearestFilter
    for (const room of R.list) {
      if (room.mood !== 'sun' || !room.box) continue
      const H = room.h, sm = sunMaterials(tex, H)
      const [x0, z0, x1, z1] = room.box
      const bm = sm.beams.clone(); bm.uniforms = { ...sm.beams.uniforms, uMin: { value: V(x0 + .02, .02, z0 + .02) }, uMax: { value: V(x1 - .02, H - .05, z1 - .02) } }
      const b = new T.Mesh(cube, bm); b.scale.set(x1 - x0 - .04, H - .07, z1 - z0 - .04); b.position.set((x0 + x1) / 2, (H - .03) / 2, (z0 + z1) / 2); b.renderOrder = 6; g.add(b)
      const p = new T.Mesh(sheet, sm.patch); p.rotation.x = -Math.PI / 2; p.scale.set(x1 - x0, z1 - z0, 1); p.position.set((x0 + x1) / 2, .007, (z0 + z1) / 2); g.add(p)
    }
  }
  s.inner.add(g)
}

/* ================= 明るさの切り替え（歩いている部屋・屋外・海の中） ================= */
const LOOK = {
  normal: { hemi: 1, sky: 0xf2f7fa, gnd: 0xd9dfe3, sun: 1, fill: 1 },
  sun: { hemi: 1.12, sky: 0xfff3dc, gnd: 0xeadcc0, sun: 1.55, fill: .5 },
  dark: { hemi: .055, sky: 0x4a6aa8, gnd: 0x0d141c, sun: 0, fill: .04 },
  fantasy: { hemi: .12, sky: 0x6c5cff, gnd: 0x0e1030, sun: 0, fill: .22 },
  outdoor: { hemi: 1.05, sky: 0xd8ecff, gnd: 0xcdbf9f, sun: 1.75, fill: .45 },
  under: { hemi: .75, sky: 0x8fd4ff, gnd: 0x1a4c62, sun: .55, fill: .3 },
  tunnel: { hemi: .32, sky: 0x4aa3d8, gnd: 0x0a2230, sun: .5, fill: .12 },
  gallery: { hemi: .2, sky: 0x5ab8e0, gnd: 0x061520, sun: 0, fill: .1 }
}
const cur = { hemi: 1, sky: new T.Color(0xf2f7fa), gnd: new T.Color(0xd9dfe3), sun: 1, fill: 1 }
let lastT = 0
// 水中で遠くを見たときの色（水槽と同じ散乱の色を、その深さで混ぜる）
function filmSea(s) {
  const w = s.world, keep = [s.light.intensity, s.sun.intensity, s.fill.intensity, s.light.color.getHex(), s.light.groundColor.getHex(), s.scene.background.getHex()]
  const u = LOOK.under
  s.light.intensity = 1.6 * u.hemi; s.sun.intensity = 1.4 * u.sun; s.fill.intensity = .55 * u.fill
  s.light.color.set(u.sky); s.light.groundColor.set(u.gnd); s.scene.background.copy(waterColor(w.U, w.cubeCam.position.y))
  const vis = [w.sky.visible, s.inner.visible, w.plaza.visible]
  w.sky.visible = false; s.inner.visible = false; w.plaza.visible = false
  w.cubeCam.update(s.renderer, s.scene)
  ;[w.sky.visible, s.inner.visible, w.plaza.visible] = vis
  s.light.intensity = keep[0]; s.sun.intensity = keep[1]; s.fill.intensity = keep[2]; s.light.color.setHex(keep[3]); s.light.groundColor.setHex(keep[4]); s.scene.background.setHex(keep[5])
}
function waterColor(U, y) {
  const k = clamp((y - U.uBoxMin.value.y) / (U.uBoxMax.value.y - U.uBoxMin.value.y), 0, 1)
  return U.uScat.value.clone().lerp(U.uScatTop.value, k * k)
}
function look(s, walk, p) {
  const now = performance.now() * .001, dt = clamp(now - (lastT || now), 0, .1); lastT = now
  const cam = s.camera.position
  const room = walk && p ? s.rooms?.at(p.x, p.z) : null
  const under = walk && cam.y < SEA && cam.z > SHORE - 3 && Math.abs(cam.x) < L.OUT.x
  // 地下の観覧室では、プールの窓の光だけの暗い部屋
  const roofTop = walk && p && (s.lofts || []).some(b => (p.base ?? 0) > b.y - 1 && p.x > b.x && p.x < b.x + b.w && p.z > b.z && p.z < b.z + b.d)
  // 部屋の天井より上（屋根の上・飛んでいるとき）は、下の部屋が暗くても屋外の明るさ
  const aboveRoof = walk && room && cam.y > (room.h ?? 99) + .05
  const k = !walk ? 'normal' : under ? 'under' : roofTop || aboveRoof ? 'outdoor' : p && (p.base ?? 0) < -1 && !L.inBowl(s.design || {}, p.x, p.z) ? 'gallery' : room && room.mood !== 'open' ? room.mood : 'outdoor'
  const tg = LOOK[k], a = walk ? 1 - Math.exp(-dt * 3.5) : 1
  cur.hemi += (tg.hemi - cur.hemi) * a; cur.sun += (tg.sun - cur.sun) * a; cur.fill += (tg.fill - cur.fill) * a
  cur.sky.lerp(new T.Color(tg.sky), a); cur.gnd.lerp(new T.Color(tg.gnd), a)
  s.light.intensity *= cur.hemi; s.sun.intensity *= cur.sun; s.fill.intensity = .55 * cur.fill
  s.light.color.copy(cur.sky); s.light.groundColor.copy(cur.gnd)
  s.world.sky.visible = walk && !under; s.world.plaza.visible = walk
  s.world.sky.position.copy(cam)
  if (under) s.scene.background.copy(waterColor(s.world.U, cam.y)); else s.scene.background.set(0x132437)
  s.seaActive = !walk || under || !room || aboveRoof || room.mood === 'fantasy' || room.mood === 'open'
  s.seaFilm = walk && !aboveRoof && room?.mood === 'fantasy'
  if (walk && !aboveRoof && room?.mood === 'fantasy' && s.world.frame++ % (globalThis.shiosaiLite ? 8 : 2) === 0) filmSea(s)
}

/* ================= 組み立て ================= */
export function setup(s) {
  if (s.world || s.worldFailed || s.renderer?.soft) return
  const grp = new T.Group(); grp.name = 'outdoors'
  const sky = skyDome()
  const pt = paving(); pt.repeat.set(350, 150)
  const plaza = new T.Mesh(new T.PlaneGeometry(1400, 600), new T.MeshStandardMaterial({ map: pt, roughness: .92 }))
  plaza.rotation.x = -Math.PI / 2; plaza.position.set(0, -.025, BEACH - 300); plaza.receiveShadow = true
  const { box, U } = seaWater()
  const ocean = new T.Mesh(new T.PlaneGeometry(5000, 2600), oceanMaterial(U))
  ocean.rotation.x = -Math.PI / 2; ocean.position.set(0, SEA, BEACH + 1300); ocean.renderOrder = 2.5
  grp.add(plaza, seabed(U), ocean)
  promenade(grp)
  rocks(grp, U).catch(e => console.warn('岩を置けませんでした', e))
  s.scene.add(sky, grp)
  s.eye.far = 2400; s.eye.updateProjectionMatrix()
  // 海の中のカメラ：「幻想の照明」の部屋の壁に映す
  const cube = new T.WebGLCubeRenderTarget(globalThis.shiosaiLite ? 192 : 384, { generateMipmaps: false })
  const cubeCam = new T.CubeCamera(.1, 260, cube); cubeCam.position.set(4, -5.2, SHORE + 86)
  s.world = { sky, plaza, grp, U, box, cube, cubeCam, frame: 0 }
  s.beforeRender = (walk, p) => look(s, walk, p)
}
export function build(s, m) {
  if (s.renderer?.soft || s.worldFailed) return
  s.lofts = (m.backstage || []).filter(b => b.open)
  setup(s)
  try { decorateRooms(s, m) } catch (e) { console.warn('部屋の飾りを作れませんでした', e) }
  try { cutPlaza(s, m) } catch (e) { console.warn('広場の床を作れませんでした', e) }
  try { s.exterior?.dispose(); s.exterior = exterior(s, m); if (s.exterior) s.inner.add(s.exterior.group) } catch (e) { console.warn('建物の外まわりを作れませんでした', e) }
}
// 広場の床は館の下にも続いているので、プールの掘り込みと、地下の観覧室へ下りる階段の吹き抜けに穴を開ける
function cutPlaza(s, m) {
  const pl = s.world?.plaza; if (!pl) return
  const pools = m.items.filter(o => o.kind === 'pool').map(o => ({ x: o.x, z: o.z, w: o.w, d: o.d }))
  for (const g of m.galleries || []) {
    const s = g.stair, e = .02
    if (s.side === 'e') pools.push({ x: g.x + g.w - s.len + e, z: g.z + e, w: s.len - 2 * e, d: g.d - 2 * e })
    else if (s.side === 'w') pools.push({ x: g.x + e, z: g.z + e, w: s.len - 2 * e, d: g.d - 2 * e })
    else if (s.side === 's') pools.push({ x: g.x + e, z: g.z + g.d - s.len + e, w: g.w - 2 * e, d: s.len - 2 * e })
    else pools.push({ x: g.x + e, z: g.z + e, w: g.w - 2 * e, d: s.len - 2 * e })
  }
  // 休憩所の小川も、地面に穴を開けて掘り下げる
  const creeks = []
  for (const f of m.features || []) if (f.type === 'garden' && f.stream) { const c = L.gardenSpots(f).find(g => g.k === 'creek'); if (c) creeks.push(L.creekOutline(c.pts, .6)) }
  // 床に掘り下げた客席のすり鉢（半円）。掘り下げた水槽（base<0）は、すり鉢の中にあればすり鉢の穴に含まれる
  const bowls = (m.features || []).filter(f => f.sunk && f.seatRing).map(f => { const [cx, cz, , r1] = f.seatRing, r = r1 - .05, pts = []; for (let i = 0; i <= 40; i++) { const t = i / 40 * Math.PI; pts.push([cx + Math.cos(t) * r, cz + Math.sin(t) * r]) } return { cx, cz, r, pts } })
  for (const o of m.items) if (o.base < 0 && !bowls.some(b => [[o.x, o.z], [o.x + o.w, o.z], [o.x, o.z + o.d], [o.x + o.w, o.z + o.d]].every(([x, z]) => z >= b.cz - .01 && Math.hypot(x - b.cx, z - b.cz) <= b.r + .01))) pools.push({ x: o.x, z: o.z, w: o.w, d: o.d })
  for (const b of bowls) creeks.push(b.pts)
  const key = pools.map(o => [o.x, o.z, o.w, o.d].join(',')).join(';') + '|' + creeks.map(c => c.length + ':' + c[0].join(',')).join(';')
  if (pl.userData.cut === key) return
  pl.userData.cut = key
  const z0 = pl.position.z, sh = new T.Shape()
  sh.moveTo(-700, -300); sh.lineTo(700, -300); sh.lineTo(700, 300); sh.lineTo(-700, 300); sh.closePath()
  for (const o of pools) {
    // 平面を寝かせると、平面の y は世界の -z になる
    const h = new T.Path(), a = z0 - o.z, b = z0 - (o.z + o.d)
    h.moveTo(o.x, b); h.lineTo(o.x, a); h.lineTo(o.x + o.w, a); h.lineTo(o.x + o.w, b); h.closePath()
    sh.holes.push(h)
  }
  for (const c of creeks) { const h = new T.Path(); c.forEach(([x, z], i) => i ? h.lineTo(x, z0 - z) : h.moveTo(x, z0 - z)); h.closePath(); sh.holes.push(h) }
  const g = new T.ShapeGeometry(sh)
  pl.geometry.dispose(); pl.geometry = g
  pl.material.map.repeat.set(.25, .25); pl.material.map.needsUpdate = true
}
// 海で泳ぐ魚の範囲（沖の深いところと、手前の岩礁）
export const SEA_SCHOOLS = [
  { theme: 'kuroshio', box: { min: V(-50, DEEP + .8, SHORE + 64), max: V(50, SEA - 1.6, SHORE + 112) } },
  { theme: 'reef', box: { min: V(-30, -3.1, SHORE + 22), max: V(30, SEA - .7, SHORE + 48) } }
]

/* ================= 歩く・泳ぐ ================= */
// 屋外では地面の高さに合わせ、深いところでは泳ぐ（見ている向きに進み、ジャンプで浮かぶ）
export function settle(m, p, dt, ahead) {
  const onFloor = !!L.at(m, p.x, p.z)
  // 館内の床は 0。地下の観覧室と階段では、その高さ
  const gy = onFloor ? L.levelAt(m, p.x, p.z, p.base ?? 0) : ground(p.x, p.z)
  p.base = gy
  if (!onFloor && SEA - gy > 1.45) {
    if (p.swimY == null) p.swimY = Math.min(gy + 1.62, SEA + .2)
    p.swimY += Math.sin(p.pitch) * ahead * 1.7 * dt + (p.rise > 0 ? 1.8 * dt : 0) - (p.swimY > SEA - .3 ? 0 : .05 * dt)
    if (p.rise > 0) p.rise -= dt
    p.swimY = clamp(p.swimY, gy + .45, SEA + .22)
    p.eye = p.swimY + (p.swimY > SEA ? Math.sin(performance.now() * .0017) * .04 : 0)
    return true
  }
  if (p.swimY != null) { p.swimY = null; p.rise = 0 }
  if (p.jump == null) p.eye = gy + 1.62 + ((p.eye ?? 1.62) - (p.lastBase ?? gy) - 1.62)
  p.lastBase = gy
  return false
}
