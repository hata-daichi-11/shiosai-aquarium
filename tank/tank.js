// 水槽のしくみ：シェーダー（水の吸収・コースティクス・ゆらぎ）、ガラス、水、部屋、レイアウト素材
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rand, rnd, clamp, canvasTex } from './species.js';

const TAU = Math.PI * 2;
const lerp = (a, b, k) => a + (b - a) * k;

/* ---------- ノイズ ---------- */
const PERM = new Uint8Array(512);
{ const p = Array.from({ length: 256 }, (_, i) => i); for (let i = 255; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) PERM[i] = p[i & 255]; }
const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
function grad(h, x, y, z) { h &= 15; const u = h < 8 ? x : y, v = h < 4 ? y : h === 12 || h === 14 ? x : z; return ((h & 1) ? -u : u) + ((h & 2) ? -v : v); }
export function noise(x, y, z) {
  const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255;
  x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
  const u = fade(x), v = fade(y), w = fade(z), P = PERM;
  const A = P[X] + Y, AA = P[A] + Z, AB = P[A + 1] + Z, B = P[X + 1] + Y, BA = P[B] + Z, BB = P[B + 1] + Z;
  return lerp(lerp(lerp(grad(P[AA], x, y, z), grad(P[BA], x - 1, y, z), u), lerp(grad(P[AB], x, y - 1, z), grad(P[BB], x - 1, y - 1, z), u), v),
    lerp(lerp(grad(P[AA + 1], x, y, z - 1), grad(P[BA + 1], x - 1, y, z - 1), u), lerp(grad(P[AB + 1], x, y - 1, z - 1), grad(P[BB + 1], x - 1, y - 1, z - 1), u), v), w);
}
export const fbm = (x, y, z, o = 4) => { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * noise(x, y, z); x *= 2.03; y *= 2.03; z *= 2.03; a *= .5; } return s; };

/* ---------- 共有ユニフォーム ---------- */
export const G = {
  uTime: { value: 0 },
  uBoxMin: { value: new THREE.Vector3() }, uBoxMax: { value: new THREE.Vector3() },
  uShape: { value: 0 }, uCyl: { value: new THREE.Vector3() },
  uAbs: { value: new THREE.Vector3(.4, .1, .06) },
  uScat: { value: new THREE.Color() }, uScatTop: { value: new THREE.Color() },
  uLampCol: { value: new THREE.Color(1, 1, 1) }, uCaus: { value: 1 }, uCausS: { value: 4 },
  // 水面を揺らす源（給水口・落水など）：x, z, 強さ, 広がり
  uSrc: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] },
  // 光の筋：照明の向き・模様の細かさ・強さ。部屋へ漏れる揺らぎの光：強さ・減り方
  uLDir: { value: new THREE.Vector3(.06, -1, .04).normalize() }, uShaftS: { value: 4 }, uVolI: { value: 0 },
  uRoomC: { value: 0 }, uRoomF: { value: 1 }
};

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
}`;
const VNOISE = `
float hash3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z); }`;
// 視線が水の中を通った距離だけ、赤→緑→青の順に光が吸収され、水の色が混ざる
export const WATER = `
uniform vec3 uBoxMin, uBoxMax, uAbs, uScat, uScatTop, uCyl; uniform float uShape;
float waterEntry(vec3 ro, vec3 rd){
  vec3 inv = 1.0 / (rd + vec3(1e-6));
  vec3 t0 = (uBoxMin - ro) * inv, t1 = (uBoxMax - ro) * inv, tm = min(t0, t1);
  float tn;
  if (uShape < .5) tn = max(max(tm.x, tm.y), tm.z);
  else {
    vec2 o = ro.xz - uCyl.xy, d = rd.xz;
    float a = max(dot(d, d), 1e-6), b = dot(o, d), c = dot(o, o) - uCyl.z * uCyl.z, h = b * b - a * c;
    tn = max(h > 0.0 ? (-b - sqrt(h)) / a : 0.0, tm.y);
  }
  return max(tn, 0.0);
}
vec3 waterT(vec3 wp, out vec3 sc){
  vec3 rd = wp - cameraPosition; float L = length(rd); rd /= L;
  float path = max(L - waterEntry(cameraPosition, rd), 0.0);
  float k = clamp((wp.y - uBoxMin.y) / max(uBoxMax.y - uBoxMin.y, .01), 0.0, 1.0);
  sc = mix(uScat, uScatTop, k * k);
  return exp(-uAbs * path);
}
float tMean(vec3 T){ return dot(T, vec3(.15, .45, .4)); }
vec3 waterTint(vec3 col, vec3 wp){ vec3 sc; vec3 T = waterT(wp, sc); return col * T + sc * (1.0 - tMean(T)); }`;
// 水面の揺らぎで光が集まったり散ったりした模様を、照明の向きに沿って水中へ伸ばす（＝光の筋）
export const SHAFT = `
uniform vec3 uLDir; uniform float uShaftS;
float shaftLight(vec3 p, float t){
  float dep = max(uBoxMax.y - p.y, 0.0);
  vec2 s = (p.xz - uLDir.xz * dep / -uLDir.y) * uShaftS;
  float n = vnoise(vec3(s, t * .21)) * .6 + vnoise(vec3(s * 2.6 + 3.1, t * .34 + 7.0)) * .4;
  float c = smoothstep(.47, .8, n);
  return mix(.12, c * c * 1.4, exp(-dep * uShaftS * .05)) * 1.6;
}`;

/* ---------- 材質に「泳ぎ」「ゆらぎ」「水の色」を足す ---------- */
// o: swim / fin / manta / sway / rock / sand / water(既定 true)
export function patch(mat, o = {}) {
  const flags = ['swim', 'fin', 'manta', 'sway', 'rock', 'sand', 'line', 'trans', 'room'].filter(k => o[k]);
  const water = o.water !== false;
  if (water) flags.push('water');
  const defs = flags.map(f => '#define P_' + f.toUpperCase() + '\n').join('');
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, G, {
      uAmp: { value: o.amp || 0 }, uWave: { value: o.wave || 4 }, uFlut: { value: o.flut || 0 }, uPec: { value: o.pec || 0 }, uFlF: { value: o.flF || 1 }, uEnv: { value: new THREE.Vector3(...(o.env || [.12, 0, .88])) },
      uTop: { value: new THREE.Color(o.top || 0xffffff) }, uSwK: { value: o.swK || 0 }, uSwF: { value: o.swF || 3 }, uBase: { value: o.base || 0 }, uNS: { value: o.ns || 3 }
    });
    sh.vertexShader = defs + `uniform float uTime, uAmp, uWave, uFlut, uPec, uFlF, uSwK, uSwF, uBase; uniform vec3 uEnv; varying vec3 vWP; varying vec3 vWN;
      #ifdef P_SWIM
        attribute float aU; attribute vec3 aSw;
      #endif
      #ifdef P_FIN
        attribute float aF; attribute float aK;
      #endif
      ` + sh.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef P_SWIM
          float ph = aSw.x;
          #ifdef P_MANTA
            float fl = sin(ph - aU * 1.6);
            transformed.y += fl * uAmp * (.5 + .5 * aSw.z) * pow(aU, 1.6);
            transformed.z *= 1.0 - abs(fl) * .08 * aU;
          #else
            // 頭から尾へ進む波。振れ幅は泳ぎ方ごとの分布（頭も少し振れる＝反動）
            float env = uAmp * aSw.z * max(uEnv.x + uEnv.y * aU + uEnv.z * aU * aU, 0.0);
            // 曲がるときは、体全体が通り道の弧に沿う（aSw.y＝曲率×体長）
            float xc = aU - .5;
            transformed.z += sin(ph - aU * uWave) * env + aSw.y * xc * xc * .5;
            #ifdef P_FIN
              if (aK > .5) {
                float fp = sin(ph * .55 * uFlF + 1.3);
                transformed.z += sign(transformed.z) * uPec * aF * (fp * .9 + .4);
                transformed.x += uPec * aF * cos(ph * .55 * uFlF + 1.3) * .5;
              }
              transformed.z += sin(uTime * 6.0 * uFlF + aU * 11.0 - aF * 2.0 + aSw.x * .2) * uFlut * aF;
            #endif
          #endif
        #endif`)
      .replace('#include <project_vertex>', `
        vec4 lp = vec4(transformed, 1.0);
        #ifdef P_LINE
          vec3 wn = vec3(0.0, 1.0, 0.0);
        #else
          vec3 wn = objectNormal;
        #endif
        #ifdef USE_INSTANCING
          lp = instanceMatrix * lp; wn = mat3(instanceMatrix) * wn;
        #endif
        vec4 wq = modelMatrix * lp;
        #ifdef P_SWAY
          float hh = max(wq.y - uBase, 0.0);
          float sw = hh * hh * uSwK;
          wq.x += (sin(uTime * 1.1 + wq.z * uSwF + wq.x * uSwF * .7) + .5 * sin(uTime * 2.3 + wq.x * uSwF * 2.0)) * sw;
          wq.z += cos(uTime * .8 + wq.x * uSwF * .8) * sw * .7;
        #endif
        vWP = wq.xyz; vWN = normalize(mat3(modelMatrix) * wn);
        vec4 mvPosition = viewMatrix * wq;
        gl_Position = projectionMatrix * mvPosition;`);
    sh.fragmentShader = defs + `uniform float uTime, uCaus, uCausS, uNS, uRoomC, uRoomF; uniform vec3 uLampCol, uTop; varying vec3 vWP; varying vec3 vWN;
      ${CAUSTIC}${VNOISE}${WATER}${SHAFT}
      ` + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        #ifdef P_MANTA
          if (gl_FrontFacing) diffuseColor.rgb *= uTop;
        #endif
        #ifdef P_ROCK
          diffuseColor.rgb *= .84 + .32 * vnoise(vWP * uNS * 2.2) * vnoise(vWP * uNS * .9 + 4.0);
        #endif`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        #ifdef P_TRANS
          totalEmissiveRadiance += diffuseColor.rgb * uLampCol * .28;
        #endif`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        #ifdef P_ROCK
          { vec3 rp = vWP * uNS; vec3 bn = vec3(vnoise(rp), vnoise(rp + 17.3), vnoise(rp + 31.7)) + .5 * vec3(vnoise(rp * 3.1), vnoise(rp * 3.1 + 5.0), vnoise(rp * 3.1 + 9.0)) - .75;
            normal = normalize(normal + (viewMatrix * vec4(bn, 0.0)).xyz * 1.1); }
        #endif
        #ifdef P_SAND
          { vec3 sp = vWP * uNS; normal = normalize(normal + (viewMatrix * vec4(vnoise(sp) - .5, 0.0, vnoise(sp + 7.0) - .5, 0.0)).xyz * .5); }
        #endif`)
      .replace('#include <opaque_fragment>', `
        #ifdef P_WATER
          {
            float cU = clamp(vWN.y * (gl_FrontFacing ? 1.0 : -1.0), 0.0, 1.0);
            float dep = clamp(1.0 - (uBoxMax.y - vWP.y) / max(uBoxMax.y - uBoxMin.y, .01) * .55, .3, 1.0);
            // 水面の網目模様。深いほど色が少しずつずれて（分散）にじむ。光の筋が当たるところほど明るい
            vec2 cuv = vWP.xz * uCausS + vWP.y * uCausS * .2;
            float dd = (uBoxMax.y - vWP.y) * uCausS * .018 + .012, tt = uTime * .5;
            vec3 cs = vec3(caustic(cuv - dd, tt), caustic(cuv, tt), caustic(cuv + dd, tt));
            float sl = .35 + .75 * shaftLight(vWP, uTime);
            outgoingLight += diffuseColor.rgb * uLampCol * cs * (.04 + cU * cU * .9) * dep * uCaus * sl;
          }
        #endif
        #ifdef P_ROOM
          // 水槽を抜けた光が、まわりの床や壁にゆらゆら映る
          {
            vec3 bc = (uBoxMin + uBoxMax) * .5, hs = (uBoxMax - uBoxMin) * .5;
            float d = uShape > .5 ? max(length(vWP.xz - uCyl.xy) - uCyl.z, 0.0) : length(max(abs(vWP.xz - bc.xz) - hs.xz, 0.0));
            float hy = smoothstep(uBoxMax.y + hs.y * .25, uBoxMax.y - hs.y * .15, vWP.y);
            float face = clamp(dot(normalize(vWN), normalize(bc - vWP)), 0.0, 1.0);
            vec3 an = abs(vWN); vec2 ruv = an.y > .5 ? vWP.xz : (an.x > an.z ? vWP.zy : vWP.xy);
            float cs = caustic(ruv * uCausS * .4, uTime * .42);
            outgoingLight += (diffuseColor.rgb * .7 + .03) * uScatTop * (cs * 1.1 + .2) * face * hy * exp(-d * uRoomF) * uRoomC;
          }
        #endif
        #include <opaque_fragment>
        #ifdef P_WATER
          gl_FragColor.rgb = waterTint(gl_FragColor.rgb, vWP);
        #endif`);
  };
  mat.customProgramCacheKey = () => 'aq-' + flags.join('-');
  return mat;
}

/* ---------- 光の環境マップ ---------- */
export function roomEnv(pmrem, glow, warm) {
  const sc = new THREE.Scene();
  const box = new THREE.Mesh(new THREE.BoxGeometry(20, 8, 20), new THREE.MeshBasicMaterial({ color: warm ? 0x16120e : 0x07090c, side: THREE.BackSide }));
  box.position.y = 3; sc.add(box);
  const panel = (w, h, col, x, y, z, ry = 0, rx = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide })); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); sc.add(m); };
  const lamp = new THREE.Color(warm ? 0xffd9a8 : 0xcfe0ff).multiplyScalar(warm ? 2.2 : 1.6);
  panel(4, 1, lamp, -3, 6.9, 2, 0, Math.PI / 2); panel(4, 1, lamp, 4, 6.9, -2, 0, Math.PI / 2);
  panel(6, 3, glow.clone().multiplyScalar(2.2), 0, 2, -9.9);
  panel(2, 5, lamp.clone().multiplyScalar(.5), 9.9, 3, 3, -Math.PI / 2);
  const rt = pmrem.fromScene(sc, .02);
  sc.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  return rt.texture;
}
export function waterEnv(pmrem, top, mid, bot) {
  const sc = new THREE.Scene();
  const m = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms: { a: { value: top }, b: { value: mid }, c: { value: bot } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 a, b, c; varying vec3 vP; void main(){ float y = normalize(vP).y; vec3 col = y > 0.0 ? mix(b, a, pow(y, .7)) : mix(b, c, pow(-y, .6)); col += a * pow(max(y, 0.0), 24.0) * 3.0; gl_FragColor = vec4(col, 1.0); }'
  }));
  sc.add(m);
  const rt = pmrem.fromScene(sc, .03);
  m.geometry.dispose(); m.material.dispose();
  return rt.texture;
}

/* ---------- 水そのもの（背面で吸収と散乱を合成） ---------- */
const VOL_V = 'varying vec3 vWP; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vWP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
export function waterVolume(geo) {
  const grp = new THREE.Group();
  const mul = new THREE.ShaderMaterial({
    uniforms: G, vertexShader: VOL_V, side: THREE.BackSide, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor,
    fragmentShader: `varying vec3 vWP; ${WATER} void main(){ vec3 sc; vec3 T = waterT(vWP, sc); gl_FragColor = vec4(T, 1.0); }`
  });
  const add = new THREE.ShaderMaterial({
    uniforms: G, vertexShader: VOL_V, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    fragmentShader: `varying vec3 vWP; ${WATER} void main(){ vec3 sc; vec3 T = waterT(vWP, sc); gl_FragColor = vec4(sc * (1.0 - tMean(T)), 1.0); }`
  });
  const a = new THREE.Mesh(geo, mul), b = new THREE.Mesh(geo, add);
  a.renderOrder = -20; b.renderOrder = -19;
  grp.add(a, b);
  return grp;
}

/* ---------- 水面（上からは反射、下からは全反射の銀色の膜） ---------- */
export function waterSurface(geo, level, rs) {
  const uni = Object.assign({ uRS: { value: rs }, uLevel: { value: level }, uRoom: { value: new THREE.Color(.05, .06, .07) } }, G);
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: uni, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: VOL_V,
    fragmentShader: `uniform float uTime, uRS; uniform vec3 uLampCol, uRoom; uniform vec4 uSrc[3]; varying vec3 vWP; ${WATER}
      vec2 hgt(vec2 p, float t){
        vec2 g = vec2(1.7, 0.0) * cos(p.x * 1.7 + t * 1.1);
        g += vec2(0.0, 2.3) * cos(p.y * 2.3 - t * .9) * .8;
        g += vec2(3.1, 3.1) * cos((p.x + p.y) * 3.1 + t * 1.7) * .4;
        g += vec2(3.7, -5.3) * cos((p.x * .7 - p.y) * 5.3 - t * 2.1) * .15;
        return g;
      }
      void main(){
        vec3 rd = normalize(vWP - cameraPosition);
        vec2 g = hgt(vWP.xz * uRS, uTime) * .045;
        // 給水口や落水のまわりは、細かい波紋と泡で水面が乱れる
        float foam = 0.0;
        for (int i = 0; i < 3; i++) {
          vec4 s = uSrc[i]; if (s.z <= 0.0) continue;
          vec2 dv = vWP.xz - s.xy; float d = length(dv) + 1e-4, a = s.z * exp(-d / s.w);
          float ph = d / s.w * 9.0 - uTime * 11.0;
          g += dv / d * a * (cos(ph) + .55 * cos(ph * 1.9 - uTime * 7.0 + 1.3) + .3 * sin(dv.x / s.w * 23.0 + uTime * 13.0)) * .22;
          foam += a * a * exp(-d / (s.w * .35)) * (.55 + .45 * sin(ph * 1.7 + 3.0 * sin(uTime * 5.0 + d * 40.0)));
        }
        vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
        vec3 col; float al;
        if (cameraPosition.y < vWP.y) {
          float up = rd.y;
          float win = smoothstep(.6, .72, up + (n.x + n.z) * .25);
          float rip = .5 + .5 * sin((vWP.x + vWP.z) * uRS * 1.3 + (g.x - g.y) * 6.0 + uTime * .7);
          vec3 mirror = mix(uScatTop * 1.4, uScatTop * 2.6 + uLampCol * .08, rip * rip);
          col = mix(mirror, uLampCol * 1.4 + uScatTop, win);
          col = waterTint(col + foam * (uLampCol * .6 + .4), vWP); al = .92;
        } else {
          float fr = .02 + .98 * pow(1.0 - clamp(dot(-rd, n), 0.0, 1.0), 5.0);
          vec3 r = reflect(rd, n);
          float sp = pow(max(r.y, 0.0), 300.0) * 6.0 + pow(max(dot(r, normalize(vec3(.3, 1.0, .2))), 0.0), 900.0) * 20.0;
          col = uRoom * fr + uLampCol * sp * .4 + uScatTop * .2 + foam * (uLampCol * .7 + .25); al = clamp(fr * .9 + .1 + sp * .2 + foam * .6, 0.0, 1.0);
        }
        gl_FragColor = vec4(col, al);
      }`
  }));
  m.renderOrder = 2;
  return m;
}

/* ---------- ガラス（映り込みは強く、色はほとんど付かない） ---------- */
export function glassMat(env, side = THREE.FrontSide) {
  return new THREE.MeshPhysicalMaterial({
    color: 0x000000, roughness: .035, metalness: 0, envMap: env, envMapIntensity: 1.6, specularIntensity: 1, ior: 1.52,
    transparent: true, opacity: .07, depthWrite: false, side,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor
  });
}
const edgeMat = () => new THREE.MeshPhysicalMaterial({ color: 0x8fe3cf, emissive: 0x0f2a24, roughness: .1, transparent: true, opacity: .55, depthWrite: false });
const box = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m; };

// 箱形の水槽：ガラス5枚・緑がかったガラスの断面・シリコンの目地・水・水面・メニスカス
export function boxTank(sc, T, env) {
  const { W, D, H, level, gt, y0 } = T, gm = glassMat(env), em = edgeMat(), sil = new THREE.MeshStandardMaterial({ color: 0x111312, roughness: .5 });
  const yc = y0 + H / 2;
  const panes = [
    box(W + 2 * gt, H, gt, gm, 0, yc, D / 2 + gt / 2), box(W + 2 * gt, H, gt, gm, 0, yc, -D / 2 - gt / 2),
    box(gt, H, D, gm, -W / 2 - gt / 2, yc, 0), box(gt, H, D, gm, W / 2 + gt / 2, yc, 0),
    box(W + 2 * gt, gt, D + 2 * gt, gm, 0, y0 - gt / 2, 0)
  ];
  panes.forEach(p => { p.renderOrder = 10; sc.add(p); });
  // ガラスの断面（上端と角）は厚みの分だけ緑に見える
  const e = .0025;
  for (const z of [D / 2 + gt / 2, -D / 2 - gt / 2]) sc.add(box(W + 2 * gt, e, gt, em, 0, y0 + H, z));
  for (const x of [-W / 2 - gt / 2, W / 2 + gt / 2]) sc.add(box(gt, e, D, em, x, y0 + H, 0));
  for (const x of [-1, 1]) for (const z of [-1, 1]) sc.add(box(gt * 1.02, H, gt * 1.02, em, x * (W / 2 + gt / 2), yc, z * (D / 2 + gt / 2)));
  // シリコンの目地
  const s = Math.max(.004, gt * .5);
  for (const x of [-1, 1]) for (const z of [-1, 1]) sc.add(box(s, H - .004, s, sil, x * (W / 2 - s / 2), yc, z * (D / 2 - s / 2)));
  for (const z of [-1, 1]) sc.add(box(W, s, s, sil, 0, y0 + s / 2, z * (D / 2 - s / 2)));
  // 水
  const vg = new THREE.BoxGeometry(W - .002, level, D - .002); vg.translate(0, y0 + level / 2, 0);
  sc.add(waterVolume(vg));
  const sg = new THREE.PlaneGeometry(W - .002, D - .002); sg.rotateX(-Math.PI / 2); sg.translate(0, y0 + level, 0);
  sc.add(waterSurface(sg, y0 + level, T.rs || 14));
  // メニスカス：ガラスと水面が接する線が細く光る
  const men = new THREE.MeshBasicMaterial({ color: new THREE.Color(.55, .75, .8), transparent: true, opacity: .5, depthWrite: false });
  sc.add(box(W, .0025, .001, men, 0, y0 + level - .001, D / 2 - .001));
  G.uShape.value = 0;
  G.uBoxMin.value.set(-W / 2, y0, -D / 2); G.uBoxMax.value.set(W / 2, y0 + level, D / 2);
}

// 円柱水槽
export function cylTank(sc, T, env) {
  const { R, H, level, gt, y0 } = T;
  const gm = glassMat(env, THREE.DoubleSide);
  const gl = new THREE.Mesh(new THREE.CylinderGeometry(R + gt, R + gt, H, 128, 1, true), gm);
  gl.position.y = y0 + H / 2; gl.renderOrder = 10; sc.add(gl);
  const em = edgeMat();
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R + gt / 2, gt * .5, 8, 128), em); rim.rotation.x = Math.PI / 2; rim.position.y = y0 + H; sc.add(rim);
  const vg = new THREE.CylinderGeometry(R - .002, R - .002, level, 96); vg.translate(0, y0 + level / 2, 0);
  sc.add(waterVolume(vg));
  const sg = new THREE.CircleGeometry(R - .002, 96); sg.rotateX(-Math.PI / 2); sg.translate(0, y0 + level, 0);
  sc.add(waterSurface(sg, y0 + level, T.rs || 3));
  G.uShape.value = 1; G.uCyl.value.set(0, 0, R);
  G.uBoxMin.value.set(-R, y0, -R); G.uBoxMax.value.set(R, y0 + level, R);
}

/* ---------- 部屋 ---------- */
function woodTex(base, dark, planks = 6, rot = false) {
  return canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const ph = h / planks;
    for (let p = 0; p < planks; p++) {
      const off = rnd(0, w);
      g.fillStyle = `rgba(0,0,0,${rnd(0, .12)})`; g.fillRect(0, p * ph, w, ph);
      for (let k = 0; k < 40; k++) {
        g.strokeStyle = `rgba(${dark},${rnd(.05, .22)})`; g.lineWidth = rnd(.5, 2.5);
        const y = p * ph + rnd(0, ph); g.beginPath(); g.moveTo(0, y);
        for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin((x + off) * .006 + k) * rnd(1, 4));
        g.stroke();
      }
      g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, p * ph, w, 2);
      g.fillRect((off) % w, p * ph, 2, ph);
    }
    if (rot) { const c = g.getImageData(0, 0, w, h); void c; }
  });
}
function plasterTex(col) {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = col; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${rand() < .5 ? '255,255,255' : '0,0,0'},${rnd(0, .035)})`; g.fillRect(rnd(0, w), rnd(0, h), rnd(1, 4), rnd(1, 4)); }
  });
}
export function homeRoom(sc, T, env) {
  const fl = woodTex('#3a2a1e', '20,10,5', 8); fl.wrapS = fl.wrapT = THREE.RepeatWrapping; fl.repeat.set(4, 4);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), patch(new THREE.MeshStandardMaterial({ map: fl, roughness: .32, envMap: env, envMapIntensity: .6 }), { water: false, room: true }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; sc.add(floor);
  const wt = plasterTex(T.wall || '#2b2f33'); wt.wrapS = wt.wrapT = THREE.RepeatWrapping; wt.repeat.set(4, 2);
  const wm = patch(new THREE.MeshStandardMaterial({ map: wt, roughness: .95, envMap: env, envMapIntensity: .2 }), { water: false, room: true });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(10, T.W + 4), 3.2), wm); back.position.set(0, 1.6, -T.D / 2 - .35); sc.add(back);
  const sx = Math.max(3.2, T.W / 2 + 1.6);
  const side = new THREE.Mesh(new THREE.PlaneGeometry(10, 3.2), wm); side.rotation.y = Math.PI / 2; side.position.set(-sx, 1.6, 0); sc.add(side);
  const side2 = side.clone(); side2.rotation.y = -Math.PI / 2; side2.position.x = sx; sc.add(side2);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshStandardMaterial({ color: 0x0c0c0d, roughness: 1 })); ceil.rotation.x = Math.PI / 2; ceil.position.y = 3.2; sc.add(ceil);
  const base = new THREE.Mesh(new THREE.BoxGeometry(10, .08, .015), new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: .6 })); base.position.set(0, .04, -T.D / 2 - .34); sc.add(base);
  // 水槽台
  const cab = T.cabinet || { color: '#5b3f28', wood: true };
  const cm = cab.wood ? new THREE.MeshStandardMaterial({ map: woodTex(cab.color, '30,15,5', 3), roughness: .55, envMap: env, envMapIntensity: .5 })
    : new THREE.MeshPhysicalMaterial({ color: cab.color, roughness: .35, clearcoat: .6, envMap: env, envMapIntensity: .8 });
  const cw = T.W + .06, cd = T.D + .08, ch = T.y0 - (T.gt || .01);
  const c = new THREE.Mesh(new RoundedBoxGeometry(cw, ch, cd, 3, .012), cm); c.position.set(0, ch / 2, 0); c.castShadow = c.receiveShadow = true; sc.add(c);
  const seam = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: .8 });
  const nDoor = Math.max(2, Math.round(T.W / .3));
  for (let i = 1; i < nDoor; i++) sc.add(box(.003, ch - .06, .002, seam, -cw / 2 + cw * i / nDoor, ch / 2, cd / 2 + .001));
  sc.add(box(cw - .04, .003, .002, seam, 0, ch - .05, cd / 2 + .001));
  // 照明（LEDバー）
  const lampY = T.y0 + T.H + (T.lampH || .14);
  const bar = new THREE.Mesh(new RoundedBoxGeometry(T.W * .94, .018, Math.min(.16, T.D * .4), 2, .006), new THREE.MeshStandardMaterial({ color: 0x1a1b1e, roughness: .4, metalness: .6, envMap: env }));
  bar.position.set(0, lampY, 0); sc.add(bar);
  const led = new THREE.Mesh(new THREE.PlaneGeometry(T.W * .9, Math.min(.12, T.D * .3)), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  led.rotation.x = Math.PI / 2; led.position.set(0, lampY - .0095, 0); sc.add(led);
  for (const x of [-1, 1]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(.0008, .0008, 3.2 - lampY), new THREE.MeshBasicMaterial({ color: 0x222222 })); w.position.set(x * T.W * .4, (3.2 + lampY) / 2, 0); sc.add(w); }
  return { led: led.material, lampY };
}
export function hallRoom(sc, T, env, o = {}) {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), patch(new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: .28, envMap: env, envMapIntensity: .8 }), { water: false, room: true }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; sc.add(floor);
  const wm = new THREE.MeshStandardMaterial({ color: 0x08090b, roughness: .9 });
  const r = o.r || 18, h = o.h || 10;
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 64, 1, true), patch(new THREE.MeshStandardMaterial({ color: 0x060708, roughness: .95, side: THREE.BackSide }), { water: false, room: true }));
  wall.position.y = h / 2; sc.add(wall);
  const ceil = new THREE.Mesh(new THREE.CircleGeometry(r, 64), wm); ceil.rotation.x = Math.PI / 2; ceil.position.y = h; sc.add(ceil);
}
// 円柱水槽の台座と天井キャップ（LEDリング付き）
export function cylFixtures(sc, T, env) {
  const { R, H, y0, gt } = T, m = new THREE.MeshPhysicalMaterial({ color: 0x0d0e10, roughness: .3, metalness: .4, clearcoat: .5, envMap: env });
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(R + gt + .06, R + gt + .12, y0, 96), m); ped.position.y = y0 / 2; ped.castShadow = true; sc.add(ped);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(R + gt + .06, R + gt + .06, Math.max(.12, R * .12), 96), m); cap.position.y = y0 + H + Math.max(.06, R * .06); sc.add(cap);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(R + gt + .065, .012 * Math.max(1, R), 8, 128), ringMat); ring.rotation.x = Math.PI / 2; ring.position.y = y0 - .01; sc.add(ring);
  const ring2 = ring.clone(); ring2.position.y = y0 + H + .005; sc.add(ring2);
  return { ring: ringMat };
}

// 解説パネル
export function plaque(sc, lines, w, h, pos, rotY = 0, env) {
  const t = canvasTex(1024, Math.round(1024 * h / w), (g, W, H) => {
    g.fillStyle = '#0f1216'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#e8edf2'; g.font = `700 ${Math.round(H * .2)}px "Zen Kaku Gothic New", sans-serif`; g.fillText(lines[0], W * .06, H * .34);
    g.fillStyle = '#9fb0bf'; g.font = `500 ${Math.round(H * .11)}px "Zen Kaku Gothic New", sans-serif`;
    lines.slice(1).forEach((l, i) => g.fillText(l, W * .06, H * (.58 + i * .18)));
    g.fillStyle = '#ffd36b'; g.fillRect(W * .06, H * .42, W * .1, H * .015);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: .5, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .25, envMap: env }));
  m.position.copy(pos); m.rotation.y = rotY; sc.add(m);
}

/* ---------- 底床 ---------- */
export function substrate(sc, T, o) {
  let g;
  if (T.R) { g = new THREE.RingGeometry(.001, T.R - .002, 128, 48); g.rotateX(-Math.PI / 2); }
  else { g = new THREE.PlaneGeometry(T.W - .002, T.D - .002, 220, 90); g.rotateX(-Math.PI / 2); }
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, T.fy(p.getX(i), p.getZ(i)));
  g.computeVertexNormals();
  const tex = canvasTex(512, 512, (c, w, h) => {
    c.fillStyle = o.base; c.fillRect(0, 0, w, h);
    for (let i = 0; i < (o.n || 26000); i++) {
      const col = o.cols[Math.floor(rand() * o.cols.length)], r = rnd(o.r[0], o.r[1]);
      c.fillStyle = col; c.globalAlpha = rnd(.4, 1); c.beginPath(); c.ellipse(rnd(0, w), rnd(0, h), r, r * rnd(.6, 1), rnd(0, 3), 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  const span = T.R ? T.R * 2 : T.W;
  tex.repeat.set(span / o.tile, (T.R ? T.R * 2 : T.D) / o.tile);
  if (T.R) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (p.getX(i) + T.R) / (2 * T.R), (p.getZ(i) + T.R) / (2 * T.R)); }
  const m = new THREE.Mesh(g, patch(new THREE.MeshStandardMaterial({ map: tex, roughness: .95, color: o.tint || 0xffffff }), { sand: true, ns: o.ns || 60 }));
  m.receiveShadow = true; sc.add(m);
  // 前面ガラス越しに見える底床の断面
  if (!T.R && o.side) {
    const sg = new THREE.PlaneGeometry(T.W - .004, 1, 200, 1), sp = sg.attributes.position;
    for (let i = 0; i < sp.count; i++) { const x = sp.getX(i); sp.setY(i, sp.getY(i) > 0 ? T.fy(x, T.D / 2 - .003) : T.y0 + .001); }
    sg.computeVertexNormals();
    const st = canvasTex(1024, 256, (c, w, h) => {
      c.fillStyle = o.side; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 9000; i++) { c.fillStyle = o.cols[Math.floor(rand() * o.cols.length)]; c.globalAlpha = rnd(.3, 1); const r = rnd(o.r[0], o.r[1]) * 1.6; c.beginPath(); c.arc(rnd(0, w), rnd(0, h), r, 0, TAU); c.fill(); }
      c.globalAlpha = 1;
    });
    st.wrapS = THREE.RepeatWrapping; st.repeat.set(T.W / .3, 1);
    const sm = new THREE.Mesh(sg, patch(new THREE.MeshStandardMaterial({ map: st, roughness: 1, color: o.tint || 0xffffff })));
    sm.position.z = T.D / 2 - .003; sc.add(sm);
  }
  return m;
}

/* ---------- 岩 ---------- */
// 実物スキャンの岩・サンゴ・水草に差し替える場所（作った物と、その位置・大きさ）
export const SLOTS = [];
export function rockMat(ns) { return patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92 }), { rock: true, ns }); }
export function rock(sc, mat, x, y, z, r, o = {}) {
  let g = new THREE.IcosahedronGeometry(1, o.detail ?? 5); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g);
  const p = g.attributes.position, col = new Float32Array(p.count * 3), s = rnd(0, 100);
  const c1 = new THREE.Color(o.c1 || '#5b6058'), c2 = new THREE.Color(o.c2 || '#1c2022'), c3 = new THREE.Color(o.c3 || '#8a8270'), tmp = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i);
    const n = fbm(vx * 1.2 + s, vy * 1.2, vz * 1.2, 5), rid = 1 - Math.abs(noise(vx * 3 + s, vy * 3, vz * 3)), fine = fbm(vx * 9 + s, vy * 9, vz * 9, 3);
    let d = 1 + n * (o.rough ?? .6) + rid * .16 + fine * .05;
    if (o.strata) d += Math.sin(vy * o.strata + n * 3) * .03;
    p.setXYZ(i, vx * d * (o.sx || 1), Math.max(vy * d * (o.sy || .8), o.flat ?? -.35), vz * d * (o.sz || 1));
    tmp.copy(c2).lerp(c1, clamp(n * .8 + .68 + fine * 1.4, 0, 1));
    if (vy > .1) tmp.lerp(c3, clamp((vy - .1) * (.6 + n) * 1.3 + fine, 0, o.c3k ?? .7));
    tmp.multiplyScalar(.75 + rid * .35);
    col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.scale.setScalar(r); m.rotation.set(o.rx || 0, rnd(0, TAU), o.rz || 0);
  m.castShadow = m.receiveShadow = true;
  sc.add(m);
  SLOTS.push({ k: 'rock', hide: [m], x, y, z, r, o });
  return m;
}

/* ---------- 流木（先細りの枝） ---------- */
function taperTube(pts, r0, r1, seg = 40, rad = 10) {
  const curve = new THREE.CatmullRomCurve3(pts), fr = curve.computeFrenetFrames(seg, false);
  const P = [], N = [], C = [], I = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, c = curve.getPointAt(t), r = lerp(r0, r1, Math.pow(t, .8)) * (1 + .12 * noise(t * 9, r0 * 50, 0));
    for (let j = 0; j <= rad; j++) {
      const a = j / rad * TAU, nx = fr.normals[i].clone().multiplyScalar(Math.cos(a)).add(fr.binormals[i].clone().multiplyScalar(Math.sin(a)));
      const k = 1 + .25 * fbm(t * 14, a * 1.3, r0 * 30, 3);
      P.push(c.x + nx.x * r * k, c.y + nx.y * r * k, c.z + nx.z * r * k); N.push(nx.x, nx.y, nx.z);
      const v = .5 + .5 * fbm(t * 30, a * 2, 0, 3), d = .7 + .3 * Math.sin(a * 3 + t * 40) * fbm(t * 6, a, 3, 2);
      C.push(.34 * v * d, .22 * v * d, .14 * v * d);
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < rad; j++) { const a = i * (rad + 1) + j, b = a + rad + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I); g.computeVertexNormals();
  return { g, curve };
}
export function driftwood(sc, root, dir, len, r0, ns) {
  const geos = [], tips = [];
  const grow = (p, d, L, r, depth) => {
    const pts = [p.clone()]; let q = p.clone(), dd = d.clone();
    for (let k = 1; k <= 4; k++) { dd.add(new THREE.Vector3(rnd(-.35, .35), rnd(-.1, .3), rnd(-.35, .35))).normalize(); q = q.clone().addScaledVector(dd, L / 4); pts.push(q); }
    const { g, curve } = taperTube(pts, r, r * .25, 36, 9); geos.push(g);
    if (depth < 2) for (let b = 0; b < 2 + (depth === 0 ? 1 : 0); b++) {
      const t = rnd(.35, .8), bp = curve.getPointAt(t), bd = curve.getTangentAt(t).add(new THREE.Vector3(rnd(-.8, .8), rnd(0, .7), rnd(-.8, .8))).normalize();
      grow(bp, bd, L * rnd(.4, .6), r * lerp(1, .25, t) * .8, depth + 1);
    } else tips.push(q);
  };
  grow(root, dir.normalize(), len, r0, 0);
  const m = new THREE.Mesh(mergeGeometries(geos), patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 }), { rock: true, ns }));
  m.castShadow = m.receiveShadow = true; sc.add(m);
  SLOTS.push({ k: 'wood', hide: [m], root: root.clone(), dir: dir.clone(), len, r0 });
  return tips;
}

/* ---------- 水草 ---------- */
// 葉：曲がった板に、葉脈とふちの切り抜きを描いた模様を貼る（色は個体ごとに付ける）
const LEAF_SHAPE = {
  round: t => Math.pow(Math.sin(Math.PI * t), .55),
  narrow: t => Math.pow(Math.sin(Math.PI * t), .85) * (1 - .25 * t),
  fern: t => Math.pow(Math.sin(Math.PI * Math.pow(t, .8)), .7) * (1 + .08 * Math.sin(t * 40))
};
const LEAF_TEX = {};
function leafTex(kind) {
  if (LEAF_TEX[kind]) return LEAF_TEX[kind];
  const f = LEAF_SHAPE[kind];
  const t = canvasTex(128, 256, (g, w, h) => {
    const X = (k, t) => w / 2 + k * f(t) * w * .48, Y = t => h - t * h;
    g.beginPath(); g.moveTo(w / 2, h);
    for (let i = 0; i <= 40; i++) g.lineTo(X(1, i / 40), Y(i / 40));
    for (let i = 40; i >= 0; i--) g.lineTo(X(-1, i / 40), Y(i / 40));
    g.closePath(); g.save(); g.clip();
    const gr = g.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, '#9c9c94'); gr.addColorStop(.35, '#d8dccf'); gr.addColorStop(1, '#f2f6e8');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const sg = g.createLinearGradient(0, 0, w, 0); sg.addColorStop(0, 'rgba(0,0,0,.25)'); sg.addColorStop(.5, 'rgba(0,0,0,0)'); sg.addColorStop(1, 'rgba(0,0,0,.25)');
    g.fillStyle = sg; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,240,.55)'; g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, h * .04); g.stroke();
    g.lineWidth = 1.2; g.strokeStyle = 'rgba(255,255,235,.28)';
    for (let i = 1; i < 12; i++) { const t0 = i / 12; for (const k of [-1, 1]) { g.beginPath(); g.moveTo(w / 2, Y(t0)); g.quadraticCurveTo(w / 2 + k * w * .18, Y(t0 + .05), X(k * .92, t0 + .1), Y(t0 + .12)); g.stroke(); } }
    for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${rand() < .5 ? '0,0,0' : '255,255,255'},${rnd(0, .06)})`; g.fillRect(rnd(0, w), rnd(0, h), 2, 2); }
    g.restore();
  });
  return (LEAF_TEX[kind] = t);
}
function leafGeo(kind, curl = .18, fold = .22) {
  const seg = 8, P = [], UV = [], I = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, z = -curl * t * t;
    for (let j = 0; j <= 2; j++) { const u = j / 2, x = u - .5; P.push(x, t, z - Math.abs(x) * fold); UV.push(u, t); }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < 2; j++) { const a = i * 3 + j, b = a + 3; I.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals();
  g.userData.kind = kind;
  return g;
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _c = new THREE.Color();
function leafMesh(sc, geo, list, o) {
  const mat = patch(new THREE.MeshStandardMaterial({ map: leafTex(geo.userData.kind), alphaTest: .4, alphaToCoverage: true, side: THREE.DoubleSide, roughness: o.rough ?? .55, envMap: o.env, envMapIntensity: .4 }), { sway: true, trans: true, swK: o.swK, swF: o.swF || 6, base: o.base });
  const m = new THREE.InstancedMesh(geo, mat, list.length);
  list.forEach((L, i) => {
    _e.set(L.rx, L.ry, L.rz, 'YXZ'); _q.setFromEuler(_e); _s.set(L.w, L.l, L.w); _p.set(L.x, L.y, L.z);
    _m.compose(_p, _q, _s); m.setMatrixAt(i, _m); m.setColorAt(i, _c.set(L.c));
  });
  m.castShadow = !!o.shadow; m.receiveShadow = true; sc.add(m);
  return m;
}
// 前景の絨毯（グロッソスティグマのような小さな丸い葉）
export function carpet(sc, T, area, n, env) {
  const L = [];
  for (let i = 0; i < n; i++) {
    const x = rnd(area[0], area[1]), z = rnd(area[2], area[3]);
    if (T.R && Math.hypot(x, z) > T.R - .01) continue;
    const y = T.fy(x, z) + rnd(-.002, .012), sz = rnd(.006, .011);
    L.push({ x, y, z, rx: rnd(-1.2, -.2), ry: rnd(0, TAU), rz: 0, w: sz * .8, l: sz, c: _c.setHSL(rnd(.24, .3), rnd(.55, .75), rnd(.22, .36)).getHex() });
  }
  const lm = leafMesh(sc, leafGeo('round', .1, .3), L, { swK: .15, swF: 30, base: T.y0, env });
  SLOTS.push({ k: 'carpet', hide: [lm], area, n });
  return lm;
}
// 有茎草の茂み（ロタラ：上に行くほど赤い）
export function stemBush(sc, T, cx, cz, rad, n, hgt, col, env) {
  const L = [], stems = [];
  for (let s = 0; s < n; s++) {
    const a = rnd(0, TAU), r = Math.sqrt(rand()) * rad, x0 = cx + Math.cos(a) * r, z0 = cz + Math.sin(a) * r, y0 = T.fy(x0, z0), h = Math.min(hgt * rnd(.65, 1.05), T.y0 + T.level - .015 - y0);
    const lean = new THREE.Vector3(rnd(-.15, .15), 1, rnd(-.15, .15)).normalize();
    stems.push(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x0 + lean.x * h, y0 + lean.y * h, z0 + lean.z * h));
    const nodes = Math.round(h / .008);
    for (let k = 1; k < nodes; k++) {
      const t = k / nodes, px = x0 + lean.x * h * t, py = y0 + lean.y * h * t, pz = z0 + lean.z * h * t;
      for (let q = 0; q < 4; q++) {
        const c = _c.set(col[0]).lerp(_c.clone().set(col[1]), Math.pow(t, 2.2)).offsetHSL(rnd(-.015, .015), 0, rnd(-.05, .03)).getHex();
        const ll = lerp(.022, .012, t);
        L.push({ x: px, y: py, z: pz, rx: lerp(-1.1, -.35, t), ry: q * Math.PI / 2 + k * .7, rz: 0, w: ll * .42, l: ll * 1.1, c });
      }
    }
  }
  const sgs = [];
  for (let k = 0; k < stems.length; k += 2) {
    const a = stems[k], b = stems[k + 1], len = a.distanceTo(b), cg = new THREE.CylinderGeometry(.0011, .0016, len, 5, 1, true);
    cg.translate(0, len / 2, 0); cg.applyQuaternion(_q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())); cg.translate(a.x, a.y, a.z); sgs.push(cg);
  }
  const sm = new THREE.Mesh(mergeGeometries(sgs), patch(new THREE.MeshStandardMaterial({ color: 0x4a7a32, roughness: .6 }), { sway: true, trans: true, swK: .1, swF: 5, base: T.y0 })); sc.add(sm);
  const lm = leafMesh(sc, leafGeo('narrow', .2, .2), L, { swK: .1, swF: 5, base: T.y0, env, shadow: true });
  SLOTS.push({ k: 'stem', hide: [sm, lm], cx, cz, rad, n, hgt, col });
  return lm;
}
let RIB_TEX = null;
// リボン状の長い葉（バリスネリア）
export function ribbons(sc, T, cx, cz, rad, n, hgt, cols, env, wid = .007) {
  const geos = [];
  for (let b = 0; b < n; b++) {
    const a = rnd(0, TAU), r = Math.sqrt(rand()) * rad, x0 = cx + Math.cos(a) * r, z0 = cz + Math.sin(a) * r, y0 = T.fy(x0, z0);
    const h = Math.min(hgt * rnd(.55, 1.1), (T.y0 + T.level - .01 - y0) * 1.05), yaw = rnd(0, TAU), bend = rnd(.1, .5), seg = 24, P = [], C = [], I = [], UV = [];
    const col = _c.set(cols[Math.floor(rand() * cols.length)]).offsetHSL(rnd(-.02, .02), 0, rnd(-.05, .05)).clone();
    for (let i = 0; i <= seg; i++) {
      const t = i / seg, cy = y0 + h * t, off = bend * h * t * t, w = wid * (1 - t * .4);
      const ox = Math.cos(yaw) * off, oz = Math.sin(yaw) * off, tx = -Math.sin(yaw + t * 1.5) * w, tz = Math.cos(yaw + t * 1.5) * w;
      P.push(x0 + ox - tx, cy, z0 + oz - tz, x0 + ox + tx, cy, z0 + oz + tz);
      const k = .55 + .5 * t; C.push(col.r * k, col.g * k, col.b * k, col.r * k, col.g * k, col.b * k); UV.push(0, t, 1, t);
    }
    for (let i = 0; i < seg; i++) { const q = i * 2; I.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals();
    geos.push(g);
  }
  const rt = RIB_TEX || (RIB_TEX = canvasTex(64, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, 'rgba(200,205,190,0)'); gr.addColorStop(.12, 'rgba(215,222,205,1)'); gr.addColorStop(.5, 'rgba(240,245,230,1)'); gr.addColorStop(.88, 'rgba(215,222,205,1)'); gr.addColorStop(1, 'rgba(200,205,190,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,240,.35)'; for (const x of [.3, .5, .7]) { g.lineWidth = x === .5 ? 2 : 1; g.beginPath(); g.moveTo(w * x, 0); g.lineTo(w * x, h); g.stroke(); }
    for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(0,0,0,${rnd(0, .08)})`; g.fillRect(rnd(0, w), rnd(0, h), 1, rnd(2, 8)); }
    g.globalCompositeOperation = 'destination-in'; const tg = g.createLinearGradient(0, 0, 0, h * .06); tg.addColorStop(0, 'rgba(0,0,0,0)'); tg.addColorStop(1, 'rgba(0,0,0,1)'); g.fillStyle = tg; g.fillRect(0, 0, w, h);
  }));
  const m = new THREE.Mesh(mergeGeometries(geos), patch(new THREE.MeshStandardMaterial({ vertexColors: true, map: rt, alphaTest: .3, alphaToCoverage: true, side: THREE.DoubleSide, roughness: .5, envMap: env, envMapIntensity: .4 }), { sway: true, trans: true, swK: .03 / Math.max(hgt * hgt, .01), swF: 4, base: T.y0 }));
  m.castShadow = true; sc.add(m);
}
// 流木に着生するシダ（ミクロソリウム）
export function fern(sc, T, pts, n, env) {
  const L = [];
  for (let i = 0; i < n; i++) {
    const p = pts[Math.floor(rand() * pts.length)], l = rnd(.05, .09);
    L.push({ x: p.x + rnd(-.02, .02), y: p.y + rnd(-.01, .01), z: p.z + rnd(-.02, .02), rx: rnd(-1.1, -.2), ry: rnd(0, TAU), rz: rnd(-.4, .4), w: l * .2, l, c: _c.setHSL(rnd(.27, .31), rnd(.45, .6), rnd(.14, .22)).getHex() });
  }
  const lm = leafMesh(sc, leafGeo('fern', .25, .3), L, { swK: .12, swF: 5, base: T.y0, env, rough: .45 });
  SLOTS.push({ k: 'fern', hide: [lm], n, env });
  return lm;
}

/* ---------- サンゴ礁 ---------- */
export const FLUOR = [];
function branchCoral(sc, x, y, z, s, base, tip, o = {}) {
  const geos = [];
  const grow = (p, d, L, r, depth) => {
    const q = p.clone().addScaledVector(d, L);
    const g = new THREE.CylinderGeometry(r * .78, r, L * 1.04, 8, 2, false); g.translate(0, L / 2, 0);
    g.applyQuaternion(_q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d)); g.translate(p.x, p.y, p.z);
    const cnt = g.attributes.position.count, C = new Float32Array(cnt * 3), cb = new THREE.Color(base), ct = new THREE.Color(tip);
    for (let i = 0; i < cnt; i++) { const k = clamp((depth + (g.attributes.position.getY(i) - p.y) / L) / (o.depth || 4), 0, 1); _c.copy(cb).lerp(ct, Math.pow(k, 2)); C.set([_c.r, _c.g, _c.b], i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.deleteAttribute('uv'); geos.push(g);
    if (depth < (o.depth || 4)) {
      const nb = depth === 0 ? (o.trunks || 5) : (rand() < .45 ? 3 : 2);
      for (let b = 0; b < nb; b++) {
        const nd = (depth === 0 ? new THREE.Vector3(rnd(-1, 1), rnd(.25, .9), rnd(-1, 1)) : d.clone().add(new THREE.Vector3(rnd(-1, 1), rnd(0, .7) + (o.up || .15), rnd(-1, 1)).multiplyScalar(o.spread || .55))).normalize();
        grow(q, nd, L * rnd(.75, .95), r * .78, depth + 1);
      }
    } else {
      const tg = new THREE.SphereGeometry(r * .8, 6, 4); tg.translate(q.x, q.y, q.z); const tc = new Float32Array(tg.attributes.position.count * 3);
      for (let i = 0; i < tc.length; i += 3) tc.set([_c.set(tip).r * 1.3, _c.g * 1.3, _c.b * 1.3], i);
      tg.setAttribute('color', new THREE.BufferAttribute(tc, 3)); tg.deleteAttribute('uv'); geos.push(tg);
    }
  };
  grow(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0), (o.len || .5) * .35, o.r || .1, 0);
  const mat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .75, emissive: new THREE.Color(tip).multiplyScalar(.5) }));
  FLUOR.push(mat);
  const m = new THREE.Mesh(mergeGeometries(geos), mat); m.position.set(x, y, z); m.scale.setScalar(s); m.castShadow = true; sc.add(m);
  SLOTS.push({ k: 'branch', hide: [m], x, y, z, s, base, tip });
}
function brainCoral(sc, x, y, z, s, col) {
  const g = new THREE.SphereGeometry(1, 64, 32, 0, TAU, 0, Math.PI * .55);
  const t = canvasTex(1024, 512, (c, w, h) => {
    c.fillStyle = col[0]; c.fillRect(0, 0, w, h); c.strokeStyle = col[1]; c.lineWidth = 7; c.lineCap = 'round';
    for (let k = 0; k < 260; k++) { let px = rnd(0, w), py = rnd(0, h), a = rnd(0, TAU); c.beginPath(); c.moveTo(px, py); for (let i = 0; i < 30; i++) { a += rnd(-.6, .6); px += Math.cos(a) * 7; py += Math.sin(a) * 7; c.lineTo(px, py); } c.stroke(); }
  });
  const b = canvasTex(1024, 512, (c, w, h) => { c.drawImage(t.image, 0, 0); c.globalCompositeOperation = 'saturation'; c.fillStyle = '#000'; c.fillRect(0, 0, w, h); }, false);
  const mat = patch(new THREE.MeshStandardMaterial({ map: t, bumpMap: b, bumpScale: 4, roughness: .75, emissive: new THREE.Color(col[1]).multiplyScalar(.25) }));
  FLUOR.push(mat);
  const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.scale.set(s, s * .75, s); m.castShadow = true; sc.add(m);
  SLOTS.push({ k: 'brain', hide: [m], x, y, z, s, col });
}
function polyps(sc, pts, n, cols, s) {
  const g = new THREE.CylinderGeometry(1, .6, .5, 12); g.translate(0, .25, 0);
  const mat = patch(new THREE.MeshStandardMaterial({ roughness: .6, emissive: 0xffffff, emissiveIntensity: .25 }));
  FLUOR.push(mat);
  const m = new THREE.InstancedMesh(g, mat, n);
  for (let i = 0; i < n; i++) {
    const p = pts[Math.floor(rand() * pts.length)], r = s * rnd(.6, 1.2);
    _p.set(p.x + rnd(-.03, .03), p.y + rnd(-.005, .01), p.z + rnd(-.03, .03)); _q.setFromEuler(_e.set(rnd(-.4, .4), 0, rnd(-.4, .4))); _s.set(r, r, r);
    m.setMatrixAt(i, _m.compose(_p, _q, _s)); m.setColorAt(i, _c.set(cols[Math.floor(rand() * cols.length)]));
  }
  sc.add(m);
}
// イソギンチャク（クマノミの家）
function anemone(sc, x, y, z, s, env) {
  const tg = new THREE.CapsuleGeometry(.06, 1, 3, 6); tg.translate(0, .55, 0);
  const tc = new Float32Array(tg.attributes.position.count * 3);
  for (let i = 0; i < tg.attributes.position.count; i++) { const k = clamp(tg.attributes.position.getY(i) / 1.1, 0, 1); _c.set('#c9b48a').lerp(new THREE.Color('#c06bd8'), Math.pow(k, 4)); tc.set([_c.r, _c.g, _c.b], i * 3); }
  tg.setAttribute('color', new THREE.BufferAttribute(tc, 3));
  const n = 240, mat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .45, envMap: env, envMapIntensity: .5, emissive: 0x3a1048 }), { sway: true, swK: 1.5 / s, swF: 25, base: y });
  FLUOR.push(mat);
  const m = new THREE.InstancedMesh(tg, mat, n);
  for (let i = 0; i < n; i++) {
    const a = rnd(0, TAU), r = Math.sqrt(rand()) * s * .5, tilt = (r / (s * .5)) * 1.1 + rnd(-.2, .2);
    _p.set(x + Math.cos(a) * r, y + s * .12, z + Math.sin(a) * r); _q.setFromEuler(_e.set(Math.sin(a) * tilt, 0, -Math.cos(a) * tilt)); const l = s * rnd(.18, .3); _s.set(l * .5, l, l * .5);
    m.setMatrixAt(i, _m.compose(_p, _q, _s));
  }
  sc.add(m);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(s * .45, s * .3, s * .15, 24), patch(new THREE.MeshStandardMaterial({ color: 0x8d6a4a, roughness: .6 })));
  base.position.set(x, y + s * .05, z); sc.add(base);
}
function seaFan(sc, x, y, z, s, col) {
  const pts = [];
  const grow = (p, a, L, depth) => {
    const q = new THREE.Vector3(p.x + Math.cos(a) * L, p.y + Math.sin(a) * L, p.z);
    pts.push(p, q);
    if (depth < 6) for (const d of [-1, 1]) grow(q, a + d * rnd(.2, .5), L * rnd(.7, .85), depth + 1);
  };
  grow(new THREE.Vector3(0, 0, 0), Math.PI / 2, .25, 0);
  const g = new THREE.BufferGeometry().setFromPoints(pts);
  const m = new THREE.LineSegments(g, patch(new THREE.LineBasicMaterial({ color: col }), { line: true, sway: true, swK: .12, swF: 4, base: y }));
  m.position.set(x, y, z); m.scale.setScalar(s); m.rotation.y = rnd(-.5, .5); sc.add(m);
  SLOTS.push({ k: 'fan', hide: [m], x, y, z, s, col });
}
function toadstool(sc, x, y, z, s) {
  const st = new THREE.CylinderGeometry(.18, .25, .5, 16); st.translate(0, .25, 0);
  const cap = new THREE.SphereGeometry(.5, 40, 12, 0, TAU, 0, Math.PI * .5); cap.scale(1, .25, 1); cap.translate(0, .5, 0);
  const cp = cap.attributes.position; for (let i = 0; i < cp.count; i++) { const a = Math.atan2(cp.getZ(i), cp.getX(i)), r = Math.hypot(cp.getX(i), cp.getZ(i)); cp.setY(i, cp.getY(i) + Math.sin(a * 7) * .05 * r * 2); }
  cap.computeVertexNormals();
  const t = canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#c8b27a'; c.fillRect(0, 0, w, h); for (let i = 0; i < 1600; i++) { c.fillStyle = `rgba(250,240,200,${rnd(.3, .8)})`; c.fillRect(rnd(0, w), rnd(0, h), 2, 2); } });
  const mat = patch(new THREE.MeshStandardMaterial({ map: t, roughness: .8 }), { sway: true, swK: .1 / s, swF: 3, base: y });
  const m = new THREE.Mesh(mergeGeometries([st.toNonIndexed(), cap.toNonIndexed()]), mat);
  m.position.set(x, y, z); m.scale.setScalar(s); m.castShadow = true; sc.add(m);
}
export const REEF = { branchCoral, brainCoral, polyps, anemone, seaFan, toadstool };

/* ---------- 玉砂利（金魚水槽） ---------- */
export function pebbles(sc, T, n, cols) {
  let g = new THREE.IcosahedronGeometry(1, 2); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g); g.computeVertexNormals();
  const mat = patch(new THREE.MeshPhysicalMaterial({ roughness: .35, clearcoat: .4, clearcoatRoughness: .3 }), { rock: true, ns: 200 });
  const m = new THREE.InstancedMesh(g, mat, n);
  for (let i = 0; i < n; i++) {
    const x = rnd(-T.W / 2 + .006, T.W / 2 - .006), z = rnd(-T.D / 2 + .006, T.D / 2 - .006), r = rnd(.004, .009);
    _p.set(x, T.fy(x, z) - r * .2 + rnd(0, .004), z); _q.setFromEuler(_e.set(rnd(0, TAU), rnd(0, TAU), 0)); _s.set(r * rnd(1, 1.5), r * rnd(.6, .9), r);
    m.setMatrixAt(i, _m.compose(_p, _q, _s)); m.setColorAt(i, _c.set(cols[Math.floor(rand() * cols.length)]).offsetHSL(0, 0, rnd(-.08, .08)));
  }
  m.receiveShadow = true; sc.add(m);
}

/* ---------- 光の筋・浮遊物・泡 ---------- */
export function shafts(sc, T, n, len, wid, I) {
  const grp = new THREE.Group();
  const mat = new THREE.ShaderMaterial({
    uniforms: Object.assign({ uI: I, uLen: { value: len } }, G), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; varying vec3 vWP; varying float vF; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vWP = w.xyz; vec3 n = normalize(mat3(modelMatrix) * normal); vF = abs(dot(n, normalize(cameraPosition - w.xyz))); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uTime, uI; uniform vec3 uLampCol; varying vec2 vUv; varying vec3 vWP; varying float vF; ${WATER}
      void main(){
        float a = pow(vF, 2.0) * smoothstep(0.0, .25, vUv.y) * pow(vUv.y, .6);
        a *= .55 + .45 * sin(vUv.x * 18.0 + uTime * .7 + vWP.x * 3.0) * sin(vUv.x * 7.0 - uTime * .4);
        vec3 sc; vec3 T = waterT(vWP, sc);
        gl_FragColor = vec4(uLampCol * a * uI * T, 1.0);
      }`
  });
  for (let i = 0; i < n; i++) {
    const r = wid * rnd(.5, 1.2), g = new THREE.CylinderGeometry(r, r * rnd(1.3, 1.8), len, 20, 1, true); g.translate(0, -len / 2, 0);
    const m = new THREE.Mesh(g, mat);
    let x, z;
    if (T.R) { const a = rnd(0, TAU), rr = Math.sqrt(rand()) * (T.R - r * 1.8); x = Math.cos(a) * rr; z = Math.sin(a) * rr; }
    else { x = rnd(-T.W / 2 + r * 1.8, T.W / 2 - r * 1.8); z = rnd(-T.D / 2 + r * 1.8, T.D / 2 - r * 1.8); }
    m.position.set(x, T.y0 + T.level - .002, z); m.rotation.set(rnd(-.08, .08), 0, rnd(-.08, .08));
    m.renderOrder = 3; grp.add(m);
  }
  sc.add(grp);
  return grp;
}
export function motes(sc, T, n, sz) {
  const P = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    let x, z; if (T.R) { const a = rnd(0, TAU), r = Math.sqrt(rand()) * T.R * .97; x = Math.cos(a) * r; z = Math.sin(a) * r; } else { x = rnd(-T.W / 2, T.W / 2); z = rnd(-T.D / 2, T.D / 2); }
    P.set([x, T.y0 + rnd(0, T.level), z], i * 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: Object.assign({ uSz: { value: sz }, uPR: { value: 1 } }, G), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uTime, uSz, uPR; varying vec3 vWP; void main(){ vec3 p = position; p.x += sin(uTime * .2 + p.y * 9.0) * uSz * 6.0; p.y += sin(uTime * .13 + p.x * 7.0) * uSz * 4.0; vec4 w = modelMatrix * vec4(p, 1.0); vWP = w.xyz; vec4 mv = viewMatrix * w; gl_Position = projectionMatrix * mv; gl_PointSize = uSz * uPR * 900.0 / -mv.z; }`,
    fragmentShader: `uniform float uTime; uniform vec3 uLampCol; varying vec3 vWP; ${VNOISE}${WATER}${SHAFT} void main(){ float d = length(gl_PointCoord - .5); float a = smoothstep(.5, .0, d); vec3 sc; vec3 T = waterT(vWP, sc); float sl = shaftLight(vWP, uTime); gl_FragColor = vec4(uLampCol * a * (.08 + .55 * sl * sl) * exp(-uAbs * max(uBoxMax.y - vWP.y, 0.0)) * T, 1.0); }`
  }));
  m.renderOrder = 4; m.frustumCulled = false; sc.add(m);
  return m;
}
function bubbleMat() {
  return new THREE.ShaderMaterial({
    uniforms: Object.assign({ uPR: { value: 1 } }, G), transparent: true, depthWrite: false,
    vertexShader: 'attribute float aS; uniform float uPR; varying vec3 vWP; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vWP = w.xyz; vec4 mv = viewMatrix * w; gl_Position = projectionMatrix * mv; gl_PointSize = aS * uPR * 1100.0 / -mv.z; }',
    fragmentShader: `uniform vec3 uLampCol; varying vec3 vWP; ${WATER}
      void main(){ vec2 q = gl_PointCoord - .5; float d = length(q); if (d > .5) discard;
        float ring = smoothstep(.36, .5, d) * smoothstep(.5, .44, d); float hi = smoothstep(.16, .0, length(q - vec2(-.15, -.15)));
        vec3 sc; vec3 T = waterT(vWP, sc);
        gl_FragColor = vec4((uLampCol * .9 + .2) * (ring * .8 + hi) * T, (ring * .7 + hi + .06)); }`
  });
}
// 吐出口から出る泡：勢いよく噴き出し、水の抵抗で減速して浮き上がる
export class Jet {
  constructor(sc, T, o) {
    this.T = T; this.o = o; const n = this.n = o.n;
    this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.s = new Float32Array(n); this.age = new Float32Array(n);
    for (let i = 0; i < n; i++) { this.reset(i); const k = rand() * (o.life || 3); for (let t = 0; t < k; t += .1) this.adv(i, .1, t); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(this.s, 1));
    this.mat = bubbleMat(); this.mesh = new THREE.Points(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; sc.add(this.mesh);
  }
  reset(i) {
    const o = this.o, j = i * 3, sp = o.speed * rnd(.6, 1.2), w = o.spread || .3;
    this.p[j] = o.p.x + rnd(-1, 1) * o.r; this.p[j + 1] = o.p.y + rnd(-1, 1) * o.r; this.p[j + 2] = o.p.z + rnd(-1, 1) * o.r;
    this.v[j] = (o.d.x + rnd(-w, w)) * sp; this.v[j + 1] = (o.d.y + rnd(-w, w)) * sp; this.v[j + 2] = (o.d.z + rnd(-w, w)) * sp;
    this.s[i] = rnd(o.size[0], o.size[1]); this.age[i] = 0;
  }
  adv(i, dt, t) {
    const o = this.o, T = this.T, j = i * 3, k = Math.min(1, dt * (o.drag || 2.5)), rise = (o.rise || .25) * (.6 + this.s[i] / o.size[1] * .6);
    this.v[j] -= this.v[j] * k; this.v[j + 2] -= this.v[j + 2] * k; this.v[j + 1] += (rise - this.v[j + 1]) * k;
    this.p[j] += this.v[j] * dt + Math.sin(t * 9 + i) * .03 * dt * o.r * 40; this.p[j + 1] += this.v[j + 1] * dt; this.p[j + 2] += this.v[j + 2] * dt + Math.cos(t * 8 + i) * .03 * dt * o.r * 40;
    this.age[i] += dt;
    const x = this.p[j], y = this.p[j + 1], z = this.p[j + 2], top = T.y0 + T.level - .003;
    const out = T.R ? Math.hypot(x, z) > T.R - .01 : Math.abs(x) > T.W / 2 - .005 || Math.abs(z) > T.D / 2 - .005;
    if (y > top || out || this.age[i] > (o.life || 3) || y < T.y0) this.reset(i);
  }
  step(dt, t) { for (let i = 0; i < this.n; i++) this.adv(i, dt, t); this.mesh.geometry.attributes.position.needsUpdate = true; }
}
export class Bubbles {
  constructor(sc, T, src, n) {
    this.T = T; this.src = src; this.n = n;
    this.p = new Float32Array(n * 3); this.s = new Float32Array(n); this.v = new Float32Array(n);
    for (let i = 0; i < n; i++) this.reset(i, rand());
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(this.s, 1));
    this.mat = new THREE.ShaderMaterial({
      uniforms: Object.assign({ uPR: { value: 1 } }, G), transparent: true, depthWrite: false,
      vertexShader: 'attribute float aS; uniform float uPR; varying vec3 vWP; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vWP = w.xyz; vec4 mv = viewMatrix * w; gl_Position = projectionMatrix * mv; gl_PointSize = aS * uPR * 1100.0 / -mv.z; }',
      fragmentShader: `uniform vec3 uLampCol; varying vec3 vWP; ${WATER}
        void main(){ vec2 q = gl_PointCoord - .5; float d = length(q); if (d > .5) discard;
          float ring = smoothstep(.36, .5, d) * smoothstep(.5, .44, d); float hi = smoothstep(.16, .0, length(q - vec2(-.15, -.15)));
          vec3 sc; vec3 T = waterT(vWP, sc);
          gl_FragColor = vec4((uLampCol * .9 + .2) * (ring * .8 + hi) * T, (ring * .7 + hi + .06)); }`
    });
    this.mesh = new THREE.Points(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
    sc.add(this.mesh);
    const stone = new THREE.Mesh(new THREE.CylinderGeometry(.012, .014, .02, 16), patch(new THREE.MeshStandardMaterial({ color: 0x8a8278, roughness: 1 }), { rock: true, ns: 300 }));
    stone.position.set(src.x, T.fy(src.x, src.z) + .006, src.z); sc.add(stone);
  }
  reset(i, k = 0) {
    const T = this.T;
    this.p.set([this.src.x + rnd(-.006, .006), T.fy(this.src.x, this.src.z) + .015 + k * T.level * .95, this.src.z + rnd(-.006, .006)], i * 3);
    this.s[i] = rnd(.0015, .005); this.v[i] = rnd(.18, .3);
  }
  step(dt, t) {
    const top = this.T.y0 + this.T.level - .004;
    for (let i = 0; i < this.n; i++) {
      const j = i * 3; this.p[j + 1] += this.v[i] * dt;
      this.p[j] += Math.sin(t * 9 + i) * .02 * dt + .012 * dt; this.p[j + 2] += Math.cos(t * 8 + i * 1.3) * .02 * dt;
      if (this.p[j + 1] > top) this.reset(i);
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
  }
}

/* ---------- 観客のシルエット（水槽の光で浮かび上がる） ---------- */
export function audience(sc, n, zMin, zMax, xr) {
  const mat = new THREE.MeshStandardMaterial({ color: 0x0a0b0d, roughness: .7 });
  const phoneMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.7, 2) });
  const grp = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const kid = rand() < .25, h = kid ? rnd(1.05, 1.3) : rnd(1.55, 1.85), p = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(h * .13, h * .42, 4, 12), mat); body.position.y = h * .55; body.scale.z = .7;
    const head = new THREE.Mesh(new THREE.SphereGeometry(h * .075, 16, 12), mat); head.position.y = h * .93;
    const legs = new THREE.Mesh(new THREE.CapsuleGeometry(h * .1, h * .35, 4, 8), mat); legs.position.y = h * .24; legs.scale.set(1, 1, .6);
    p.add(body, head, legs);
    if (rand() < .3) {
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(h * .03, h * .3, 4, 6), mat); arm.position.set(h * .12, h * .88, -h * .12); arm.rotation.x = 1.2; p.add(arm);
      const ph = new THREE.Mesh(new THREE.PlaneGeometry(.07, .14), phoneMat); ph.position.set(h * .12, h * 1.02, -h * .3); ph.rotation.x = -.2; ph.rotation.y = Math.PI; p.add(ph);
    }
    p.position.set(rnd(-xr, xr), 0, rnd(zMin, zMax)); p.rotation.y = rnd(-.3, .3);
    grp.add(p);
  }
  sc.add(grp);
  return grp;
}

/* ---------- 大水槽の壁（アクリルの窓） ---------- */
export function viewingWall(sc, T, env) {
  const { W, D, level, y0, win } = T, z = D / 2 + T.gt;
  const wm = new THREE.MeshStandardMaterial({ color: 0x101215, roughness: .85, envMap: env, envMapIntensity: .3 });
  const ww = 60, wh = 16;
  sc.add(box(ww, wh - win.y1, .5, wm, 0, win.y1 + (wh - win.y1) / 2, z + .25));
  sc.add(box(ww, win.y0, .5, wm, 0, win.y0 / 2, z + .25));
  sc.add(box((ww - win.w) / 2, win.y1 - win.y0, .5, wm, -(win.w / 2 + (ww - win.w) / 4), (win.y0 + win.y1) / 2, z + .25));
  sc.add(box((ww - win.w) / 2, win.y1 - win.y0, .5, wm, (win.w / 2 + (ww - win.w) / 4), (win.y0 + win.y1) / 2, z + .25));
  // 窓の縁（金属のトリム）
  const tm = new THREE.MeshStandardMaterial({ color: 0x2a2d31, metalness: .8, roughness: .35, envMap: env });
  sc.add(box(win.w + .3, .15, .12, tm, 0, win.y0 - .07, z + .52), box(win.w + .3, .15, .12, tm, 0, win.y1 + .07, z + .52));
  sc.add(box(.15, win.y1 - win.y0, .12, tm, -win.w / 2 - .07, (win.y0 + win.y1) / 2, z + .52), box(.15, win.y1 - win.y0, .12, tm, win.w / 2 + .07, (win.y0 + win.y1) / 2, z + .52));
  // アクリルの窓（厚い板。手前の面だけ映り込みを描く）
  const gl = new THREE.Mesh(new THREE.PlaneGeometry(win.w, win.y1 - win.y0), glassMat(env)); gl.position.set(0, (win.y0 + win.y1) / 2, z + .5); gl.renderOrder = 10; sc.add(gl);
  // 窓の内側の厚み（断面が見える）
  const em = new THREE.MeshStandardMaterial({ color: 0x0d3a4a, roughness: .2, transparent: true, opacity: .6 });
  const fr = (w, h, x, y, rx, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), em); m.position.set(x, y, z + .25); m.rotation.set(rx, ry, 0); sc.add(m); };
  fr(win.w, .5, 0, win.y0, -Math.PI / 2, 0); fr(win.w, .5, 0, win.y1, Math.PI / 2, 0); fr(.5, win.y1 - win.y0, -win.w / 2, (win.y0 + win.y1) / 2, 0, Math.PI / 2); fr(.5, win.y1 - win.y0, win.w / 2, (win.y0 + win.y1) / 2, 0, -Math.PI / 2);
  // 水槽の内壁（擬岩の背景）
  const vg = new THREE.BoxGeometry(W, level, D); vg.translate(0, y0 + level / 2, 0);
  sc.add(waterVolume(vg));
  const sg = new THREE.PlaneGeometry(W, D); sg.rotateX(-Math.PI / 2); sg.translate(0, y0 + level, 0);
  sc.add(waterSurface(sg, y0 + level, T.rs || .5));
  const back = new THREE.Mesh(new THREE.PlaneGeometry(W, level), patch(new THREE.MeshStandardMaterial({ color: 0x1a2a33, roughness: 1 }), { rock: true, ns: .8 }));
  back.position.set(0, y0 + level / 2, -D / 2 + .05); sc.add(back);
  G.uShape.value = 0;
  G.uBoxMin.value.set(-W / 2, y0, -D / 2); G.uBoxMax.value.set(W / 2, y0 + level, D / 2);
}

/* ---------- 水槽の設備：ろ過・配管・給排水・エアレーション ---------- */
const tube = (pts, r, mat, seg = 64) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', .2), seg, r, 12, false), mat);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
function pipeGlass(env) { return new THREE.MeshPhysicalMaterial({ color: 0xcfe8dc, roughness: .03, metalness: 0, envMap: env, envMapIntensity: 2.2, clearcoat: 1, transparent: true, opacity: .38, depthWrite: false, side: THREE.DoubleSide }); }
function hoseMat() { return new THREE.MeshStandardMaterial({ color: 0x5f7d6c, roughness: .3, transparent: true, opacity: .62 }); }
const darkMat = () => patch(new THREE.MeshStandardMaterial({ color: 0x141516, roughness: .45 }));
// 細い溝の入った吸水口（ストレーナー）
function strainer(sc, x, y, z, r, len, mat) {
  const g = new THREE.Group(); g.position.set(x, y, z); sc.add(g);
  const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 20, 1, true), mat); g.add(c);
  const dm = darkMat();
  for (let i = 0; i < 9; i++) { const ring = new THREE.Mesh(new THREE.TorusGeometry(r * .99, r * .08, 6, 24), dm); ring.rotation.x = Math.PI / 2; ring.position.y = -len / 2 + len * (i + .5) / 9; g.add(ring); }
  const cap = new THREE.Mesh(new THREE.CircleGeometry(r, 20), mat); cap.rotation.x = Math.PI / 2; cap.position.y = -len / 2; g.add(cap);
}
// 吐出口（リリーパイプのラッパ口）：+Z へ向けて開く
function lily(sc, x, y, z, r, mat) {
  const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new THREE.Vector2(r * (1 + 1.8 * t * t), t * r * 6)); }
  const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 24), mat); m.rotation.x = Math.PI / 2; m.position.set(x, y, z); sc.add(m);
}
export function equipment(sc, T, env, kind) {
  const R = { jets: [], src: [], parts: new THREE.Group(), fall: null }; sc.add(R.parts);
  const add = o => (R.parts.add(o), o);
  const yw = T.y0 + T.level;
  if (kind === 'canister') {
    // 外部式フィルター：ガラスの吸水パイプと排水パイプ、ホースは水槽の裏から台の中へ
    const r = T.W > 2 ? .011 : .0065, gm = pipeGlass(env), hm = hoseMat(), top = T.y0 + T.H + r * 4, zb = -T.D / 2 - T.gt;
    const zi = -T.D / 2 + r * 5, xi = -T.W / 2 + r * 11, xo = T.W / 2 - r * 11;
    add(tube([V3(xi, T.y0 + .1, zi), V3(xi, yw - .02, zi), V3(xi, top, zi), V3(xi, top + r, zb + r), V3(xi, top - r * 3, zb - r * 4)], r, gm));
    strainer(R.parts, xi, T.y0 + .06, zi, r * 1.6, .08 * (r / .0065) * .7, gm);
    add(tube([V3(xo, yw - r * 6, zi), V3(xo, yw - .01, zi), V3(xo, top, zi), V3(xo, top + r, zb + r), V3(xo, top - r * 3, zb - r * 4)], r, gm));
    lily(R.parts, xo, yw - r * 6, zi, r, gm);
    for (const x of [xi, xo]) add(tube([V3(x, top - r * 3, zb - r * 4), V3(x, top - .1, zb - r * 6), V3(x, T.y0 + .02, zb - r * 6), V3(x * .7, T.y0 - .03, zb - r * 6)], r * 1.35, hm));
    R.jets.push({ p: V3(xo, yw - r * 6, zi + r * 6.5), d: V3(-.25, .08, 1), r: r * 1.2, speed: .3 * (r / .0065) ** .5, spread: .3, n: 140, size: [.0006 * (r / .0065), .0018 * (r / .0065)], rise: .12, drag: 2, life: 5 });
    R.src.push([xo - .02, zi + .09 * (r / .0065) ** .6, .45, .06 * (r / .0065) ** .7]);
  } else if (kind === 'hob') {
    // 掛け式フィルター：水槽の縁に掛けた箱から、水が滝のように落ちる（ちゃぽちゃぽ）
    const x = T.W / 2 - .13, w = .1, zb = -T.D / 2 - T.gt, lipY = yw + .022, lipZ = -T.D / 2 + .045;
    const bm = new THREE.MeshStandardMaterial({ color: 0x2a2c2e, roughness: .4 });
    const body = add(new THREE.Mesh(new RoundedBoxGeometry(w + .02, .16, .075, 3, .006), bm)); body.position.set(x, T.y0 + T.H - .045, zb - .04);
    const lid = add(new THREE.Mesh(new RoundedBoxGeometry(w + .024, .012, .08, 2, .004), new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: .35 }))); lid.position.set(x, T.y0 + T.H + .04, zb - .04);
    const lip = add(new THREE.Mesh(new THREE.BoxGeometry(w, .003, .05), bm)); lip.position.set(x, lipY, -T.D / 2 + .02); lip.rotation.x = .12;
    add(tube([V3(x - .03, T.y0 + .06, -T.D / 2 + .02), V3(x - .03, T.y0 + T.H + .01, -T.D / 2 + .02), V3(x - .03, T.y0 + T.H + .02, zb - .02)], .006, new THREE.MeshStandardMaterial({ color: 0x1a1b1c, roughness: .4, transparent: true, opacity: .85 })));
    strainer(R.parts, x - .03, T.y0 + .05, -T.D / 2 + .02, .01, .05, darkMat());
    // 落ちる水の膜
    const fm = new THREE.ShaderMaterial({ uniforms: G, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; vec3 p = position; p.z += (1.0 - uv.y) * (1.0 - uv.y) * .012; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
      fragmentShader: `uniform float uTime; uniform vec3 uLampCol; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main(){ float s = n(vec2(vUv.x * 38.0, vUv.y * 5.0 + uTime * 9.0)) * .6 + n(vec2(vUv.x * 90.0, vUv.y * 11.0 + uTime * 14.0)) * .4;
          float edge = smoothstep(0.0, .08, vUv.x) * smoothstep(1.0, .92, vUv.x);
          float a = (.05 + .32 * smoothstep(.55, .95, s)) * edge * (.6 + .4 * (1.0 - vUv.y));
          gl_FragColor = vec4(uLampCol * .45 + .25, a); }` });
    const fall = add(new THREE.Mesh(new THREE.PlaneGeometry(w * .92, lipY - yw + .004, 1, 8), fm)); fall.position.set(x, (lipY + yw) / 2, lipZ); fall.renderOrder = 6;
    R.jets.push({ p: V3(x, yw - .006, lipZ + .01), d: V3(0, -1, .35), r: .02, speed: .32, spread: .6, n: 220, size: [.0008, .0035], rise: .2, drag: 3.2, life: 2.2 });
    R.src.push([x, lipZ + .01, 1.0, .035]);
    // エアストーンからのエアチューブ
    if (T.air) add(tube([V3(T.air.x, T.fy(T.air.x, T.air.z) + .01, T.air.z), V3(T.air.x - .02, T.y0 + .05, -T.D / 2 + .008), V3(-T.W / 2 + .02, T.y0 + .1, -T.D / 2 + .008), V3(-T.W / 2 + .02, T.y0 + T.H + .01, -T.D / 2 + .006), V3(-T.W / 2 + .02, T.y0 + T.H + .02, zb - .02), V3(-T.W / 2 + .02, T.y0 - .02, zb - .03)], .0022, hoseMat()));
    R.src.push([T.air ? T.air.x : 0, T.air ? T.air.z : 0, .55, .04]);
  } else if (kind === 'reef') {
    // オーバーフロー水槽：角の黒い筒（櫛状の口から水があふれ落ちる）と、リターンの吐出口、水流ポンプ
    const dm = darkMat(), ow = .16, od = .12, ox = T.W / 2 - ow / 2, oz = -T.D / 2 + od / 2, oh = T.level + .004;
    const ob = add(new THREE.Mesh(new THREE.BoxGeometry(ow, oh, od), dm)); ob.position.set(ox, T.y0 + oh / 2, oz);
    for (let i = 0; i < 12; i++) { const t = add(new THREE.Mesh(new THREE.BoxGeometry(.004, .018, .004), dm)); t.position.set(ox - ow / 2 + .006 + i * (ow - .012) / 11, yw + .003, oz + od / 2 + .002); }
    const rx = -T.W / 2 + .12, ry = yw - .05, rz = -T.D / 2 + .025;
    add(tube([V3(rx, T.y0 + T.H + .05, rz - .02), V3(rx, yw + .02, rz), V3(rx, ry + .012, rz), V3(rx, ry, rz + .02), V3(rx + .002, ry - .004, rz + .045)], .009, dm, 32));
    const ph = add(new THREE.Mesh(new RoundedBoxGeometry(.06, .045, .035, 3, .01), dm)); ph.position.set(-.2, T.y0 + T.level * .62, -T.D / 2 + .02);
    R.jets.push({ p: V3(rx + .002, ry - .004, rz + .05), d: V3(.15, .05, 1), r: .006, speed: .35, spread: .25, n: 90, size: [.0006, .0016], rise: .1, drag: 1.6, life: 5 });
    R.src.push([ox, oz + od / 2 + .02, .35, .05], [rx, rz + .15, .45, .08]);
  } else if (kind === 'cyl') {
    // 円柱水槽：上から下りる吐出管。水を接線方向に吐いて、ゆるい流れをつくる
    const big = T.R > 1, dm = darkMat(), r = big ? .05 : .009, n = big ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const a = k * Math.PI + .6, rr = T.R - r * 3, x = Math.cos(a) * rr, z = Math.sin(a) * rr, oy = yw - (big ? .45 : .06);
      const tx = -Math.sin(a), tz = Math.cos(a);
      add(tube([V3(x, T.y0 + T.H + .02, z), V3(x, oy + r * 2, z), V3(x + tx * r * 2, oy, z + tz * r * 2), V3(x + tx * r * 4, oy, z + tz * r * 4)], r, dm, 32));
      R.jets.push({ p: V3(x + tx * r * 5, oy, z + tz * r * 5), d: V3(tx, .06, tz), r: r * .7, speed: big ? 1.4 : .18, spread: .2, n: big ? 260 : 60, size: big ? [.004, .014] : [.0006, .0015], rise: big ? .5 : .08, drag: big ? 1.2 : 1.5, life: big ? 6 : 6 });
      R.src.push([x + tx * r * 6, z + tz * r * 6, .4, big ? .5 : .05]);
    }
  } else if (kind === 'wall') {
    // 大水槽：奥の壁の吐出口から泡まじりの水が入り、床に吸水口の格子
    const dm = darkMat();
    for (const x of [-7, 7]) {
      const y = T.y0 + T.level - 1.4, z = -T.D / 2 + .15;
      const nz = add(new THREE.Mesh(new THREE.CylinderGeometry(.35, .42, .5, 24), dm)); nz.rotation.x = Math.PI / 2; nz.position.set(x, y, z);
      R.jets.push({ p: V3(x, y, z + .4), d: V3(0, .08, 1), r: .2, speed: 2.4, spread: .18, n: 380, size: [.006, .022], rise: .6, drag: .9, life: 8 });
      R.src.push([x, z + 2.4, .3, 1.4]);
    }
    for (const x of [-10, 0, 10]) { const g = add(new THREE.Group()); g.position.set(x, T.fy(x, -T.D / 2 + 1.2) + .03, -T.D / 2 + 1.2); for (let i = 0; i < 9; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(.06, .05, 1.2), dm); b.position.x = (i - 4) * .14; g.add(b); } }
  }
  R.jets = R.jets.map(o => new Jet(sc, T, o));
  R.src.slice(0, 3).forEach((v, i) => G.uSrc.value[i].set(...v));
  for (let i = R.src.length; i < 3; i++) G.uSrc.value[i].set(0, 0, 0, 1);
  return R;
}

/* ---------- 光の筋（水中の光の散乱を、視線に沿って少しずつ足し合わせる） ---------- */
// 画面の奥行きから、視線が水の中を通る区間を求め、その区間で光の筋の明るさを積分する。
// 魚や岩の手前の水にも光が差すので、筋が物の前を横切って見える
export function volumeMaterial(camera) {
  return new THREE.ShaderMaterial({
    uniforms: Object.assign({ tDiffuse: { value: null }, tDepth: { value: null }, uPInv: { value: camera.projectionMatrixInverse }, uVInv: { value: camera.matrixWorld }, uCam: { value: camera.position }, uSteps: { value: 14 } }, G),
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse, tDepth; uniform mat4 uPInv, uVInv; uniform vec3 uCam, uLampCol; uniform float uTime, uSteps, uVolI; varying vec2 vUv;
      ${VNOISE}${WATER}${SHAFT}
      vec2 seg(vec3 ro, vec3 rd){
        vec3 inv = 1.0 / (rd + vec3(1e-6)), t0 = (uBoxMin - ro) * inv, t1 = (uBoxMax - ro) * inv, a = min(t0, t1), b = max(t0, t1);
        float tn = max(max(a.x, a.y), a.z), tf = min(min(b.x, b.y), b.z);
        if (uShape > .5) {
          vec2 o = ro.xz - uCyl.xy, d = rd.xz; float A = max(dot(d, d), 1e-6), B = dot(o, d), C = dot(o, o) - uCyl.z * uCyl.z, h = B * B - A * C;
          if (h < 0.0) return vec2(1.0, 0.0);
          h = sqrt(h); tn = max((-B - h) / A, a.y); tf = min((-B + h) / A, b.y);
        }
        return vec2(max(tn, 0.0), tf);
      }
      void main(){
        vec4 col = texture2D(tDiffuse, vUv);
        float z = texture2D(tDepth, vUv).x;
        vec4 v = uPInv * vec4(vUv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0); v /= v.w;
        vec3 wp = (uVInv * v).xyz, rd = wp - uCam; float tz = length(rd); rd /= tz; if (z >= 1.0) tz = 1e5;
        vec2 sg = seg(uCam, rd); float te = min(sg.y, tz);
        if (te <= sg.x || uVolI <= 0.0) { gl_FragColor = col; return; }
        float dt = (te - sg.x) / uSteps;
        float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))) + fract(uTime * 7.31));
        vec3 acc = vec3(0.0);
        for (int i = 0; i < 32; i++) {
          if (float(i) >= uSteps) break;
          float t = sg.x + (float(i) + j) * dt; vec3 p = uCam + rd * t;
          float dep = max(uBoxMax.y - p.y, 0.0);
          acc += exp(-uAbs * (dep + t - sg.x)) * shaftLight(p, uTime);
        }
        acc *= dt;
        float mu = dot(rd, -uLDir), g = .55, hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5);
        col.rgb += uLampCol * acc * uVolI * (.35 + hg * .5);
        gl_FragColor = col;
      }`
  });
}
