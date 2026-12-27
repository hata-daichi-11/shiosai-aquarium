// 生き物の図鑑：体の形・ひれ・模様・泳ぎ方
import * as THREE from 'three';

const TAU = Math.PI * 2;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
let seed = 3;
export const setSeed = s => { seed = s; };
export const rand = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const rnd = (a, b) => a + rand() * (b - a);

// 制御点 [[u, 値], …] をなめらかにつなぐ（Catmull-Rom）
function curve(pts) {
  return u => {
    let i = 0;
    while (i < pts.length - 2 && u > pts[i + 1][0]) i++;
    const [u0, v0] = pts[i], [u1, v1] = pts[i + 1];
    const k = clamp((u - u0) / (u1 - u0 || 1), 0, 1);
    const p0 = pts[Math.max(0, i - 1)][1], p3 = pts[Math.min(pts.length - 1, i + 2)][1];
    const k2 = k * k, k3 = k2 * k;
    return .5 * (2 * v0 + (-p0 + v1) * k + (2 * p0 - 5 * v0 + 4 * v1 - p3) * k2 + (-p0 + 3 * v0 - 3 * v1 + p3) * k3);
  };
}

/* ---------- テクスチャ ---------- */
export function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const vg = (g, w, h, stops) => { const gr = g.createLinearGradient(0, 0, 0, h); for (const [o, c] of stops) gr.addColorStop(o, c); g.fillStyle = gr; g.fillRect(0, 0, w, h); };
const hg = (g, x0, x1, stops) => { const gr = g.createLinearGradient(x0, 0, x1, 0); for (const [o, c] of stops) gr.addColorStop(o, c); return gr; };
const blob = (g, x, y, rx, ry, c, rot = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); g.fill(); };

// 横から見た模様（上＝背、下＝腹）を描き、上下に鏡写しして体に巻く
function bodyTextures(sp) {
  const W = 1024, H = 512, h2 = H / 2;
  const side = document.createElement('canvas'); side.width = W; side.height = h2;
  const g = side.getContext('2d');
  sp.paint(g, W, h2);
  // 鱗：頭側の鱗が尾側の鱗に重なるように、尾から頭へ描く。
  // 一枚ずつ傾きを変えるので、光が鱗ごとにきらめく。粗さも鱗の中心と縁で変える。
  const bump = document.createElement('canvas'); bump.width = W; bump.height = h2;
  const b = bump.getContext('2d'); b.fillStyle = '#808080'; b.fillRect(0, 0, W, h2);
  const rough = document.createElement('canvas'); rough.width = W; rough.height = h2;
  const rr = rough.getContext('2d'); rr.fillStyle = `rgb(${Math.round(sp.rough * 255)},${Math.round(sp.rough * 255)},${Math.round(sp.rough * 255)})`; rr.fillRect(0, 0, W, h2);
  const cols = sp.scales || 0, rows = Math.max(1, Math.round(cols * .32)), sw = cols ? W / cols : 0, sh = h2 / rows;
  for (let c = cols; c >= 0 && cols; c--) for (let r = 0; r <= rows; r++) {
    const x = (c + (r % 2) * .5) * sw, y = r * sh, R = sw * .72;
    if (x < W * .11) continue;
    const tilt = rnd(-1, 1), lum = 128 + tilt * 34;
    const rg = b.createRadialGradient(x - R * .45, y, 0, x - R * .2, y, R);
    rg.addColorStop(0, `rgb(${lum + 30},${lum + 30},${lum + 30})`); rg.addColorStop(.75, `rgb(${lum},${lum},${lum})`); rg.addColorStop(1, 'rgb(70,70,70)');
    b.fillStyle = rg; b.beginPath(); b.moveTo(x - R * .6, y - R * .95); b.quadraticCurveTo(x + R * 1.05, y - R * .9, x + R * .85, y); b.quadraticCurveTo(x + R * 1.05, y + R * .9, x - R * .6, y + R * .95); b.closePath(); b.fill();
    const k = clamp(sp.rough + rnd(-.12, .05), .05, 1), ro = rr.createRadialGradient(x, y, 0, x, y, R);
    ro.addColorStop(0, `rgb(${k * 255 | 0},${k * 255 | 0},${k * 255 | 0})`); ro.addColorStop(.8, `rgb(${k * 255 | 0},${k * 255 | 0},${k * 255 | 0})`); ro.addColorStop(1, `rgb(${Math.min(255, (k + .35) * 255) | 0},0,0)`);
    rr.fillStyle = ro; rr.beginPath(); rr.arc(x, y, R, -Math.PI / 2, Math.PI / 2); rr.fill();
    // 色：鱗の縁の細い影と、中心のわずかな明るさ
    g.strokeStyle = `rgba(0,0,0,${rnd(.04, .1)})`; g.lineWidth = 1.2; g.beginPath(); g.arc(x - 1, y, R * .92, -1.25, 1.25); g.stroke();
    g.fillStyle = `rgba(255,255,255,${(tilt + 1) * .025})`; g.beginPath(); g.arc(x, y, R * .55, 0, TAU); g.fill();
  }
  // 皮膚の細かい凹凸と色素の点（背側に多い）
  for (let i = 0; i < (cols ? 2500 : 9000); i++) {
    const x = rnd(0, W), y = rnd(0, h2), dark = rand() < Math.pow(1 - y / h2, 1.5);
    b.fillStyle = `rgba(${rand() < .5 ? '0,0,0' : '255,255,255'},${rnd(.05, .18)})`; b.fillRect(x, y, rnd(1, 3), rnd(1, 3));
    if (dark && rand() < .5) { g.fillStyle = `rgba(20,15,10,${rnd(.05, .22)})`; g.beginPath(); g.arc(x, y, rnd(.6, 2.2), 0, TAU); g.fill(); }
  }
  g.filter = 'blur(14px)';
  for (let i = 0; i < 18; i++) { g.fillStyle = `rgba(${rand() < .5 ? '0,0,0' : '255,255,255'},${rnd(.03, .07)})`; g.beginPath(); g.ellipse(rnd(0, W), rnd(0, h2), rnd(30, 110), rnd(15, 50), 0, 0, TAU); g.fill(); }
  g.filter = 'none';
  // 側線とえらぶた
  g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(W * .2, h2 * .3); g.quadraticCurveTo(W * .6, h2 * .38, W, h2 * .5); g.stroke();
  g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 3;
  g.beginPath(); g.arc(W * (sp.gill || .17) - h2 * .5, h2 * .5, h2 * .5, -1.1, 1.1); g.stroke();
  b.strokeStyle = '#404040'; b.lineWidth = 4; b.beginPath(); b.arc(W * (sp.gill || .17) - h2 * .5, h2 * .5, h2 * .5, -1.1, 1.1); b.stroke();
  const mk = (src) => canvasTex(W, H, (x) => { x.drawImage(src, 0, 0); x.save(); x.translate(0, H); x.scale(1, -1); x.drawImage(src, 0, 0); x.restore(); }, src === side);
  return { map: mk(side), bump: mk(bump), rough: mk(rough) };
}

// ひれのテクスチャ：4段（0=背びれ・しりびれ、1=尾びれ、2=胸びれ・腹びれ、3=予備）
function finTexture(sp) {
  return canvasTex(512, 512, (g, w, h) => {
    for (let row = 0; row < 4; row++) {
      const st = Object.assign({ c0: 'rgba(225,235,240,.45)', c1: 'rgba(225,235,240,.12)', ray: 'rgba(255,255,255,.35)', edge: null, rays: 14 }, (sp.fin || [])[row] || (sp.fin || [])[0]);
      const y0 = (3 - row) * h / 4, bh = h / 4;
      g.save(); g.beginPath(); g.rect(0, y0, w, bh); g.clip();
      g.fillStyle = hg(g, 0, w, [[0, st.c0], [1, st.c1]]); g.fillRect(0, y0, w, bh);
      if (st.edge) { g.fillStyle = hg(g, w * .72, w, [[0, 'rgba(0,0,0,0)'], [.5, st.edge], [1, st.edge]]); g.fillRect(0, y0, w, bh); }
      g.strokeStyle = st.ray; g.lineWidth = 2;
      for (let k = 0; k <= st.rays; k++) { const y = y0 + bh * (.02 + .96 * k / st.rays); g.beginPath(); g.moveTo(0, y); g.lineTo(w * .97, y + Math.sin(k) * 3); g.stroke(); }
      st.paint && st.paint(g, 0, y0, w, bh);
      // ひれの先は薄く透けて、ふちがぼける
      if (!sp.finOpaque) {
        g.globalCompositeOperation = 'destination-in';
        const fx = g.createLinearGradient(0, 0, w, 0); fx.addColorStop(0, 'rgba(0,0,0,1)'); fx.addColorStop(.62, 'rgba(0,0,0,.95)'); fx.addColorStop(.9, 'rgba(0,0,0,.45)'); fx.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = fx; g.fillRect(0, y0, w, bh);
        const fy = g.createLinearGradient(0, y0, 0, y0 + bh); fy.addColorStop(0, 'rgba(0,0,0,.2)'); fy.addColorStop(.06, 'rgba(0,0,0,1)'); fy.addColorStop(.94, 'rgba(0,0,0,1)'); fy.addColorStop(1, 'rgba(0,0,0,.2)');
        g.fillStyle = fy; g.fillRect(0, y0, w, bh);
        g.globalCompositeOperation = 'source-over';
      }
      g.restore();
    }
  });
}

function eyeTexture(iris) {
  return canvasTex(64, 64, (g, w, h) => {
    vg(g, w, h, [[0, '#020304'], [.2, '#020304'], [.23, iris], [.36, iris], [.42, '#d8dde0'], [1, '#9aa3a8']]);
  });
}

/* ---------- 形を作る ---------- */
export function buildFish(sp) {
  const B = sp.body, top = curve(B.top), bot = curve(B.bot), wid = curve(B.wid), sq = B.sq || .85;
  const seg = 72, rad = 36, P = [], UV = [], AU = [], I = [];
  // 鼻先は円錐にせず、丸く閉じる
  const nose = (f, u) => u < .1 ? Math.max(f(u), f(.1) * Math.sqrt(u / .1) * .92) : f(u);
  for (let i = 0; i <= seg; i++) {
    const u = i / seg, x = .5 - u, ht = Math.max(nose(top, u), .002), hb = Math.max(nose(bot, u), .002), w = Math.max(nose(wid, u), .002);
    for (let j = 0; j <= rad; j++) {
      const a = j / rad * TAU, c = Math.cos(a), s = Math.sin(a);
      const cy = Math.sign(c) * Math.pow(Math.abs(c), sq), sz = Math.sign(s) * Math.pow(Math.abs(s), sq);
      P.push(x, cy > 0 ? cy * ht : cy * hb, sz * w); UV.push(u, j / rad); AU.push(u);
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < rad; j++) { const a = i * (rad + 1) + j, b = a + rad + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
  const body = geo(P, UV, I, { aU: AU });

  const F = { P: [], UV: [], AU: [], AF: [], AK: [], I: [] };
  const add = (roots, tips, row, kind) => {
    const K = roots.length - 1, M = 12, base = F.P.length / 3;
    for (let k = 0; k <= K; k++) for (let m = 0; m <= M; m++) {
      const f = m / M, r = roots[k], t = tips[k];
      const x = r[0] + (t[0] - r[0]) * f, y = r[1] + (t[1] - r[1]) * f, z = r[2] + (t[2] - r[2]) * f;
      F.P.push(x, y, z); F.UV.push(f, (row + .03 + .94 * k / K) / 4); F.AU.push(clamp(.5 - x, 0, 2)); F.AF.push(f); F.AK.push(kind);
    }
    for (let k = 0; k < K; k++) for (let m = 0; m < M; m++) { const a = base + k * (M + 1) + m, b = a + M + 1; F.I.push(a, b, a + 1, b, b + 1, a + 1); }
  };
  const rotX = (p, phi) => [p[0], p[1] * Math.cos(phi) - p[2] * Math.sin(phi), p[1] * Math.sin(phi) + p[2] * Math.cos(phi)];
  const ctx = {
    top, bot, wid,
    // 背びれ（dir=1）・しりびれ（dir=-1）
    median(u0, u1, dir, hF, swF, row = 0, K = 10) {
      K = Math.round(K * 1.8);
      const R = [], T = [];
      for (let k = 0; k <= K; k++) { const s = k / K, u = u0 + (u1 - u0) * s, x = .5 - u, y = dir > 0 ? top(u) * .9 : -bot(u) * .9; R.push([x, y, 0]); T.push([x - swF(s), y + dir * hF(s), 0]); }
      add(R, T, row, 0);
    },
    // 尾びれ：s=0 が上端、s=1 が下端
    tail(len, spread, shape, row = 1, phi = 0, spreadB = spread, K = 14) {
      K = Math.round(K * 2);
      const R = [], T = [], yt = top(1) * .9, yb = -bot(1) * .9;
      for (let k = 0; k <= K; k++) {
        const s = k / K, th = s < .5 ? spread * (1 - 2 * s) : -spreadB * (2 * s - 1), r = len * shape(s);
        R.push(rotX([-.49, yt + (yb - yt) * s, 0], phi)); T.push(rotX([-.5 - Math.cos(th) * r, Math.sin(th) * r, 0], phi));
      }
      add(R, T, row, 0);
    },
    // 胸びれ・腹びれ（左右一対）
    paired(u, yf, len, down, out, shape = s => Math.sin(Math.PI * (.15 + .85 * s)), row = 2, K = 6) {
      K = Math.round(K * 2);
      for (const sd of [-1, 1]) {
        const x = .5 - u, y0 = yf > 0 ? top(u) * yf : bot(u) * yf, z = wid(u) * .92 * sd, R = [], T = [];
        for (let k = 0; k <= K; k++) {
          const s = k / K, l = len * shape(s);
          R.push([x + .02 - .04 * s, y0 - .01 * s, z]);
          T.push([x - l * (.55 + .45 * s), y0 - l * down * (1 - .4 * s), z + sd * l * out]);
        }
        add(R, T, row, 1);
      }
    }
  };
  sp.fins(ctx);
  const fins = geo(F.P, F.UV, F.I, { aU: F.AU, aF: F.AF, aK: F.AK });

  // 目
  const e = sp.eye, eu = e.u, ex = .5 - eu, ey = top(eu) * e.y, ez = wid(eu) * .82, eg = [];
  for (const sd of [-1, 1]) {
    const s = new THREE.SphereGeometry(e.r, 18, 12); s.rotateX(sd * Math.PI / 2); s.translate(ex, ey, ez * sd);
    s.setAttribute('aU', new THREE.Float32BufferAttribute(new Array(s.attributes.position.count).fill(eu), 1));
    eg.push(s);
  }
  const eyes = mergeTwo(eg[0], eg[1]);
  return { body, fins, eyes };
}
function geo(P, UV, I, attrs) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  for (const k in attrs) g.setAttribute(k, new THREE.Float32BufferAttribute(attrs[k], 1));
  g.setIndex(I); g.computeVertexNormals();
  return g;
}
function mergeTwo(a, b) {
  const g = new THREE.BufferGeometry(), n = a.attributes.position.count;
  for (const k of ['position', 'normal', 'uv', 'aU']) {
    const A = a.attributes[k].array, Bv = b.attributes[k].array, out = new Float32Array(A.length + Bv.length);
    out.set(A); out.set(Bv, A.length); g.setAttribute(k, new THREE.BufferAttribute(out, a.attributes[k].itemSize));
  }
  const ia = Array.from(a.index.array), ib = Array.from(b.index.array, v => v + n);
  g.setIndex(ia.concat(ib));
  return g;
}

// マンタ：平たい菱形の翼（下から見ると白い腹）
function mantaGeo() {
  const NI = 34, NJ = 44, P = [], UV = [], AU = [], I = [];
  const hw = s => s < .5 ? .14 + .36 * Math.pow(Math.sin(s / .5 * Math.PI / 2), 1.2) : .06 + .44 * Math.pow(1 - (s - .5) / .5, 1.7);
  for (let i = 0; i <= NI; i++) {
    const s = i / NI, w = hw(s);
    for (let j = 0; j <= NJ; j++) {
      const k = j / NJ * 2 - 1, z = k * w, az = Math.abs(z);
      P.push(.3 - s * .6 - Math.pow(az, 1.6) * .35, .05 * Math.max(0, 1 - (z / .17) ** 2) * Math.sqrt(Math.sin(Math.PI * s)) - az * az * .1, z);
      UV.push(s, (k + 1) / 2); AU.push(az / .5);
    }
  }
  for (let i = 0; i < NI; i++) for (let j = 0; j < NJ; j++) { const a = i * (NJ + 1) + j, b = a + NJ + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
  const base = P.length / 3;
  for (const s of [-1, 1]) { const o = P.length / 3; P.push(.3, 0, s * .1, .3, 0, s * .15, .42, -.03, s * .12); UV.push(.5, .5, .5, .5, .5, .5); AU.push(.2, .3, .25); I.push(o, o + 1, o + 2); }
  const o = P.length / 3; P.push(-.28, .01, -.012, -.28, .01, .012, -.85, 0, 0); UV.push(.5, .5, .5, .5, .5, .5); AU.push(0, 0, .1); I.push(o, o + 1, o + 2);
  const g = geo(P, UV, I, { aU: AU });
  if (g.attributes.normal.getY(Math.floor(NI / 2) * (NJ + 1) + NJ / 2) < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } g.computeVertexNormals(); }
  void base;
  return g;
}

/* ---------- 尾びれの形 ---------- */
const forked = (d = .55) => s => (1 - d) + d * Math.pow(Math.abs(2 * s - 1), 1.3);
const rounded = s => .82 + .18 * Math.sin(Math.PI * s);
const lunate = s => .5 + .5 * Math.pow(Math.abs(2 * s - 1), .7);
const truncate = s => .88 + .12 * Math.pow(Math.abs(2 * s - 1), 2);
const sinH = (h, a = .15) => s => h * Math.sin(Math.PI * (a + (1 - a) * s)) + .01;

/* ---------- 図鑑 ---------- */
// size: 全長に近い体長(m) / speed: 巡航速度(m/s) / beh: 泳ぎ方
export const SPECIES = {
  neon: {
    name: 'ネオンテトラ', water: 'fresh', size: .032, speed: 0.06, max: 160, beh: 'school', beat: 16, amp: .05, wave: 4.5, flut: .02, pec: .06,
    metal: .25, rough: .32, irid: 1, iris: '#7d8f9c', scales: 34,
    body: { top: [[0, 0], [.05, .045], [.2, .1], [.45, .12], [.7, .085], [.9, .05], [1, .045]], bot: [[0, 0], [.05, .035], [.2, .08], [.45, .1], [.7, .07], [.9, .045], [1, .04]], wid: [[0, 0], [.06, .035], [.25, .055], [.5, .05], [.8, .03], [1, .015]] },
    eye: { u: .09, y: .15, r: .045 },
    paint(g, w, h) {
      vg(g, w, h, [[0, '#4a4a30'], [.26, '#6b6a45'], [.33, '#a9e3ee'], [.5, '#e3eaee'], [1, '#f3f5f6']]);
      g.fillStyle = hg(g, 0, w, [[0, 'rgba(40,200,255,0)'], [.08, '#22e4ff'], [.55, '#2a90ff'], [.85, '#2a5cff'], [.95, 'rgba(40,90,255,0)']]); g.fillRect(0, h * .26, w, h * .14);
      g.fillStyle = hg(g, 0, w, [[.4, 'rgba(230,30,40,0)'], [.5, '#e8222c'], [.95, '#d41f28'], [1, 'rgba(200,30,40,.3)']]); g.fillRect(0, h * .41, w, h * .42);
    },
    fin: [{}, { c0: 'rgba(230,240,245,.35)', c1: 'rgba(230,240,245,.08)' }],
    fins(f) {
      f.median(.42, .55, 1, s => .14 * (1 - s * .6), s => .07 * s, 0, 6);
      f.median(.78, .84, 1, s => .03 * Math.sin(Math.PI * s), () => .01, 0, 3);
      f.median(.6, .86, -1, s => .09 * (1 - s * .5), s => .04 * s, 0, 8);
      f.tail(.32, .6, forked(.5));
      f.paired(.2, -.1, .14, .3, .3); f.paired(.45, -.9, .1, 1, .12);
    }
  },
  rummy: {
    name: 'ラミーノーズテトラ', water: 'fresh', size: .04, speed: 0.07, max: 120, beh: 'school', beat: 15, amp: .05, wave: 4.5, flut: .02, pec: .06,
    metal: .3, rough: .32, irid: .5, iris: '#c8262a', scales: 34,
    body: { top: [[0, 0], [.05, .04], [.2, .09], [.45, .105], [.7, .075], [.9, .045], [1, .04]], bot: [[0, 0], [.05, .03], [.2, .075], [.45, .09], [.7, .06], [.9, .04], [1, .035]], wid: [[0, 0], [.06, .035], [.25, .05], [.5, .045], [.8, .028], [1, .014]] },
    eye: { u: .09, y: .15, r: .042 },
    paint(g, w, h) {
      vg(g, w, h, [[0, '#8c907c'], [.3, '#c9cfc4'], [.6, '#e8ece6'], [1, '#f4f4f0']]);
      g.fillStyle = hg(g, 0, w, [[0, '#e3202a'], [.13, '#e3202a'], [.22, 'rgba(227,32,42,0)']]); g.fillRect(0, 0, w, h);
      g.fillStyle = hg(g, 0, w, [[.85, 'rgba(10,10,10,0)'], [.95, 'rgba(10,10,10,.8)']]); g.fillRect(0, h * .4, w, h * .25);
    },
    fin: [{}, { c0: 'rgba(240,240,240,.7)', c1: 'rgba(240,240,240,.55)', paint(g, x, y, w, h) { const n = 7; for (let i = 0; i < n; i++) if (i % 2) { g.fillStyle = 'rgba(8,8,8,.9)'; g.fillRect(0, y + h * i / n, w * .9, h / n); } } }],
    fins(f) {
      f.median(.42, .55, 1, s => .13 * (1 - s * .6), s => .07 * s, 0, 6);
      f.median(.6, .86, -1, s => .08 * (1 - s * .5), s => .04 * s, 0, 8);
      f.tail(.32, .6, forked(.55));
      f.paired(.2, -.1, .13, .3, .3); f.paired(.45, -.9, .09, 1, .12);
    }
  },
  angel: {
    name: 'エンゼルフィッシュ', water: 'fresh', size: .08, speed: .05, max: 14, beh: 'solo', beat: 8, amp: .035, wave: 3.5, flut: .03, pec: .09,
    metal: .45, rough: .3, irid: .3, iris: '#c0302a', scales: 40, gill: .2,
    body: { top: [[0, 0], [.06, .1], [.2, .26], [.4, .33], [.6, .3], [.8, .17], [1, .08]], bot: [[0, 0], [.06, .1], [.25, .26], [.45, .32], [.65, .27], [.85, .15], [1, .08]], wid: [[0, 0], [.1, .05], [.35, .06], [.7, .04], [1, .02]] },
    eye: { u: .12, y: .2, r: .04 },
    paint(g, w, h) {
      vg(g, w, h, [[0, '#9a9c8a'], [.4, '#d9dcd2'], [1, '#eef0ec']]);
      g.fillStyle = 'rgba(20,20,20,.85)';
      for (const [x, ww] of [[.1, .05], [.4, .07], [.72, .05]]) { g.beginPath(); g.ellipse(w * x, h * .5, w * ww / 2, h * .62, .08, 0, TAU); g.fill(); }
      g.fillStyle = 'rgba(20,20,20,.35)'; g.fillRect(w * .88, 0, w * .04, h);
    },
    fin: [{ c0: 'rgba(225,228,220,.55)', c1: 'rgba(225,228,220,.15)', rays: 20, paint(g, x, y, w, h) { g.fillStyle = 'rgba(18,18,18,.75)'; g.fillRect(0, y + h * .2, w * .8, h * .2); g.fillRect(0, y + h * .65, w * .7, h * .16); } },
      { c0: 'rgba(230,230,225,.45)', c1: 'rgba(230,230,225,.12)', rays: 18 }],
    fins(f) {
      f.median(.26, .76, 1, s => .65 * Math.pow(Math.sin(Math.PI * Math.min(1, s * .85 + .1)), .8) + .02, s => .1 + .6 * s * s, 0, 14);
      f.median(.3, .78, -1, s => .6 * Math.pow(Math.sin(Math.PI * Math.min(1, s * .85 + .1)), .8) + .02, s => .1 + .55 * s * s, 0, 14);
      f.tail(.38, .55, s => .8 + .45 * Math.pow(Math.abs(2 * s - 1), 4));
      f.paired(.18, -.1, .13, .25, .3);
      f.paired(.28, -.95, .75, 1.3, .06, s => s < .3 ? .4 : 1);
    }
  },
  discus: {
    name: 'ディスカス', water: 'fresh', size: .13, speed: 0.06, max: 16, beh: 'solo', beat: 7, amp: .03, wave: 3, flut: .025, pec: .09,
    metal: .2, rough: .35, irid: .35, iris: '#d4282a', scales: 46, gill: .16,
    body: { top: [[0, 0], [.04, .14], [.15, .32], [.35, .42], [.6, .4], [.85, .24], [1, .1]], bot: [[0, 0], [.05, .14], [.2, .32], [.45, .42], [.7, .36], [.9, .2], [1, .09]], wid: [[0, 0], [.1, .07], [.4, .08], [.75, .05], [1, .02]] },
    eye: { u: .1, y: .12, r: .035 },
    paint(g, w, h) {
      vg(g, w, h, [[0, '#6e2a18'], [.5, '#b24a2a'], [1, '#c8683a']]);
      g.strokeStyle = 'rgba(60,215,215,.85)'; g.lineWidth = 5;
      for (let k = 0; k < 11; k++) { const y0 = (k + .5) / 11 * h; g.beginPath(); for (let x = w * .08; x < w; x += 8) g.lineTo(x, y0 + Math.sin(x * .03 + k * 1.7) * 6 + Math.sin(x * .011 + k) * 5); g.stroke(); }
      g.fillStyle = 'rgba(40,10,5,.22)'; for (let i = 0; i < 8; i++) g.fillRect(w * (.12 + i * .1), 0, w * .025, h);
    },
    fin: [{ c0: 'rgba(170,70,40,.9)', c1: 'rgba(60,200,210,.75)', edge: 'rgba(230,60,40,.9)', rays: 22 }, { c0: 'rgba(200,110,60,.55)', c1: 'rgba(200,120,70,.2)' }],
    fins(f) {
      f.median(.2, .96, 1, sinH(.13), s => .05 + .05 * s, 0, 16);
      f.median(.42, .96, -1, sinH(.12), s => .04 + .05 * s, 0, 12);
      f.tail(.22, .7, rounded);
      f.paired(.2, -.2, .12, .2, .3); f.paired(.35, -.9, .1, 1, .1);
    }
  },
  goldfish: {
    name: '金魚（琉金）', water: 'fresh', size: .08, speed: .045, max: 24, beh: 'solo', beat: 6, amp: .045, wave: 3, flut: .09, flF: 2.4, pec: .1,
    metal: .35, rough: .28, irid: .2, iris: '#d8a030', scales: 26, gill: .2,
    body: { top: [[0, 0], [.06, .15], [.25, .36], [.5, .4], [.75, .28], [1, .1]], bot: [[0, 0], [.08, .15], [.35, .34], [.6, .32], [.85, .2], [1, .09]], wid: [[0, 0], [.1, .15], [.35, .22], [.65, .19], [1, .06]], sq: .92 },
    eye: { u: .12, y: .3, r: .05 },
    paint(g, w, h) {
      vg(g, w, h, [[0, '#d23c0c'], [.4, '#f0661c'], [.75, '#f6a058'], [1, '#fbe2c6']]);
      for (let i = 0; i < 6; i++) { g.filter = 'blur(10px)'; blob(g, rnd(.15, .9) * w, rnd(.3, .9) * h, rnd(40, 110), rnd(30, 70), 'rgba(250,244,236,.85)'); }
      g.filter = 'none';
    },
    fin: [{ c0: 'rgba(240,90,30,.85)', c1: 'rgba(250,200,170,.25)', rays: 18 }, { c0: 'rgba(240,90,30,.8)', c1: 'rgba(255,220,200,.18)', rays: 26 }, { c0: 'rgba(245,110,40,.7)', c1: 'rgba(250,210,180,.2)' }],
    fins(f) {
      f.median(.3, .64, 1, s => .38 * Math.pow(Math.sin(Math.PI * (.1 + .9 * s)), .7) + .02, s => .08 + .12 * s, 0, 8);
      const tl = s => .62 + .38 * Math.pow(Math.abs(2 * s - 1), .8) + .08 * Math.sin(s * 18);
      f.tail(.95, .8, tl, 1, .55); f.tail(.95, .8, tl, 1, -.55);
      f.paired(.18, -.4, .2, .5, .35); f.paired(.42, -.95, .2, 1, .25);
      f.paired(.78, -.95, .16, 1, .2);
    }
  },
  cory: {
    name: 'コリドラス', water: 'fresh', size: .045, speed: .04, max: 24, beh: 'bottom', beat: 12, amp: .04, wave: 4, flut: .02, pec: .12,
    metal: .3, rough: .4, irid: .2, iris: '#bdbd90', scales: 18, gill: .22,
    body: { top: [[0, 0], [.08, .12], [.3, .2], [.55, .17], [.8, .1], [1, .07]], bot: [[0, 0], [.08, .06], [.3, .1], [.6, .09], [1, .06]], wid: [[0, 0], [.08, .1], [.3, .13], [.6, .1], [1, .04]] },
    eye: { u: .17, y: .55, r: .04 },
    paint(g, w, h) {
      vg(g, w, h, [[0, '#4e5248'], [.5, '#868a78'], [1, '#ddd6c2']]);
      g.fillStyle = 'rgba(25,25,20,.6)'; for (let i = 0; i < 70; i++) blob(g, rnd(.15, .95) * w, rnd(.05, .6) * h, rnd(4, 9), rnd(4, 9), 'rgba(25,25,20,.55)');
    },
    fin: [{ c0: 'rgba(200,200,190,.55)', c1: 'rgba(200,200,190,.18)', paint(g, x, y, w, h) { for (let i = 0; i < 30; i++) blob(g, rnd(0, w * .8), y + rnd(0, h), 5, 5, 'rgba(30,30,25,.6)'); } }],
    fins(f) {
      f.median(.3, .42, 1, s => .32 * (1 - s) + .04, s => .08 * s, 0, 6);
      f.median(.8, .86, 1, s => .04 * Math.sin(Math.PI * s), () => .01, 0, 3);
      f.median(.68, .82, -1, s => .07, s => .03, 0, 4);
      f.tail(.32, .6, forked(.4));
      f.paired(.2, -.85, .26, .08, .4); f.paired(.45, -.95, .12, .5, .2);
    }
  },
  clown: {
    name: 'カクレクマノミ', water: 'salt', size: .06, speed: .05, max: 8, beh: 'home', beat: 11, amp: .05, wave: 3.5, flut: .03, pec: .12,
    metal: .1, rough: .3, irid: .15, iris: '#d86a10', scales: 36, gill: .2,
    body: { top: [[0, 0], [.06, .13], [.25, .24], [.5, .24], [.75, .17], [1, .11]], bot: [[0, 0], [.07, .12], [.3, .2], [.6, .18], [.85, .13], [1, .1]], wid: [[0, 0], [.08, .08], [.3, .11], [.65, .08], [1, .04]] },
    eye: { u: .1, y: .25, r: .045 },
    paint(g, w, h) {
      vg(g, w, h, [[0, '#f06a0c'], [.6, '#ff8a20'], [1, '#ffab50']]);
      const band = (x, ww, bulge) => {
        g.fillStyle = '#111'; g.beginPath(); g.ellipse(w * x, h * .5, w * ww * .5 + 7, h * .62, 0, 0, TAU); g.fill();
        if (bulge) { g.beginPath(); g.ellipse(w * (x - ww * .5), h * .5, w * .03 + 7, h * .2, 0, 0, TAU); g.fill(); }
        g.fillStyle = '#fbfbf8'; g.beginPath(); g.ellipse(w * x, h * .5, w * ww * .5, h * .62, 0, 0, TAU); g.fill();
        if (bulge) { g.beginPath(); g.ellipse(w * (x - ww * .5), h * .5, w * .03, h * .18, 0, 0, TAU); g.fill(); }
      };
      band(.17, .055, false); band(.52, .07, true); band(.93, .04, false);
    },
    fin: [{ c0: 'rgba(250,120,20,.95)', c1: 'rgba(250,130,30,.9)', edge: 'rgba(15,15,15,.95)', ray: 'rgba(255,200,150,.3)' }, { c0: 'rgba(250,120,20,.95)', c1: 'rgba(250,130,30,.9)', edge: 'rgba(15,15,15,.95)', ray: 'rgba(255,200,150,.3)' }, { c0: 'rgba(250,130,30,.9)', c1: 'rgba(250,140,40,.7)' }],
    fins(f) {
      f.median(.24, .82, 1, s => s < .42 ? .08 + .04 * Math.sin(s / .42 * Math.PI) : .06 + .11 * Math.sin((s - .42) / .58 * Math.PI), s => .03 * s, 0, 14);
      f.median(.6, .84, -1, sinH(.12), () => .03, 0, 6);
      f.tail(.32, .75, rounded);
      f.paired(.22, -.2, .17, .2, .35); f.paired(.38, -.95, .12, 1, .15);
    }
  },
  bluetang: {
    name: 'ナンヨウハギ', water: 'salt', size: .15, speed: .11, max: 6, beh: 'solo', beat: 8, amp: .03, wave: 3, flut: .02, pec: .14,
    metal: .1, rough: .3, irid: .3, iris: '#1a1a1a', scales: 60, gill: .2,
    body: { top: [[0, 0], [.06, .12], [.2, .28], [.45, .34], [.7, .28], [.9, .14], [1, .07]], bot: [[0, 0], [.08, .1], [.25, .24], [.5, .3], [.75, .24], [1, .07]], wid: [[0, 0], [.1, .05], [.4, .065], [.8, .04], [1, .02]] },
    eye: { u: .12, y: .3, r: .035 },
    paint(g, w, h) {
      vg(g, w, h, [[0, '#1838b8'], [.5, '#2358e0'], [1, '#3a72ea']]);
      g.strokeStyle = '#0a0d1a'; g.lineWidth = h * .17; g.lineCap = 'round';
      g.beginPath(); g.moveTo(w * .1, h * .38); g.bezierCurveTo(w * .35, h * .02, w * .8, h * .05, w * .9, h * .25); g.bezierCurveTo(w * .75, h * .7, w * .45, h * .62, w * .28, h * .5); g.stroke();
      g.fillStyle = '#ffd51a'; g.fillRect(w * .93, h * .35, w * .07, h * .3);
    },
    fin: [{ c0: 'rgba(25,60,200,.95)', c1: 'rgba(40,80,220,.9)', edge: 'rgba(10,10,20,.95)' }, { c0: 'rgba(255,214,30,.98)', c1: 'rgba(255,214,30,.95)', paint(g, x, y, w, h) { g.fillStyle = 'rgba(10,10,20,.95)'; g.fillRect(0, y, w, h * .14); g.fillRect(0, y + h * .86, w, h * .14); } }, { c0: 'rgba(40,80,220,.85)', c1: 'rgba(255,214,30,.9)' }],
    fins(f) {
      f.median(.14, .93, 1, s => .09 + .03 * Math.sin(Math.PI * s), () => .04, 0, 16);
      f.median(.42, .93, -1, () => .09, () => .04, 0, 10);
      f.tail(.3, .8, lunate);
      f.paired(.22, -.1, .16, .2, .3);
    }
  },
  yellowtang: {
    name: 'キイロハギ', water: 'salt', size: .12, speed: .1, max: 8, beh: 'solo', beat: 8, amp: .03, wave: 3, flut: .025, pec: .14,
    metal: .1, rough: .28, irid: .2, iris: '#1a1a14', scales: 60, gill: .26,
    body: { top: [[0, 0], [.04, .05], [.12, .18], [.3, .36], [.55, .36], [.8, .2], [1, .08]], bot: [[0, 0], [.04, .03], [.15, .16], [.35, .32], [.6, .32], [.85, .16], [1, .07]], wid: [[0, 0], [.1, .04], [.4, .055], [.8, .035], [1, .02]] },
    eye: { u: .18, y: .3, r: .04 },
    paint(g, w, h) { vg(g, w, h, [[0, '#f0bf08'], [.5, '#ffd61c'], [1, '#ffe45a']]); blob(g, w * .9, h * .48, 10, 5, '#fff'); },
    fin: [{ c0: 'rgba(255,212,25,.95)', c1: 'rgba(255,220,40,.8)' }],
    fins(f) {
      f.median(.14, .9, 1, sinH(.17, .2), () => .06, 0, 14);
      f.median(.4, .9, -1, sinH(.16, .2), () => .06, 0, 10);
      f.tail(.25, .65, truncate);
      f.paired(.25, -.1, .14, .2, .3);
    }
  },
  butterfly: {
    name: 'トゲチョウチョウウオ', water: 'salt', size: .12, speed: .08, max: 6, beh: 'solo', beat: 8, amp: .03, wave: 3, flut: .025, pec: .14,
    metal: .1, rough: .3, irid: .1, iris: '#222', scales: 50, gill: .2,
    body: { top: [[0, 0], [.04, .06], [.12, .2], [.35, .38], [.6, .36], [.85, .2], [1, .09]], bot: [[0, 0], [.04, .04], [.15, .18], [.4, .34], [.65, .3], [.9, .15], [1, .08]], wid: [[0, 0], [.1, .04], [.4, .06], [.8, .035], [1, .02]] },
    eye: { u: .13, y: .12, r: .035 },
    paint(g, w, h) {
      vg(g, w, h, [[0, '#ecebe2'], [1, '#faf9f4']]);
      g.strokeStyle = 'rgba(40,36,30,.6)'; g.lineWidth = 4;
      for (let i = -6; i < 14; i++) { g.beginPath(); g.moveTo(w * (.12 + i * .05), h); g.lineTo(w * (.32 + i * .05), 0); g.stroke(); }
      g.fillStyle = hg(g, 0, w, [[.55, 'rgba(248,196,24,0)'], [.7, '#f8c418'], [1, '#f6b810']]); g.fillRect(0, 0, w, h);
      g.fillStyle = '#121212'; g.fillRect(w * .1, 0, w * .04, h * .75);
    },
    fin: [{ c0: 'rgba(248,196,24,.95)', c1: 'rgba(248,200,30,.9)', edge: 'rgba(20,20,20,.9)', paint(g, x, y, w, h) { blob(g, w * .4, y + h * .85, 28, 18, 'rgba(15,15,15,.95)'); } }, { c0: 'rgba(248,196,24,.9)', c1: 'rgba(250,240,220,.5)' }],
    fins(f) {
      f.median(.18, .96, 1, s => .15 * Math.sin(Math.PI * (.15 + .85 * s)) + .03, s => .05 + .07 * s, 0, 14);
      f.median(.42, .96, -1, sinH(.14), s => .04 + .05 * s, 0, 10);
      f.tail(.2, .65, truncate);
      f.paired(.22, -.1, .13, .2, .3);
    }
  },
  chromis: {
    name: 'デバスズメダイ', water: 'salt', size: .055, speed: .09, max: 50, beh: 'school', beat: 12, amp: .045, wave: 4, flut: .02, pec: .1,
    metal: .25, rough: .3, irid: .8, iris: '#3a4a50', scales: 36,
    body: { top: [[0, 0], [.06, .1], [.3, .2], [.55, .19], [.8, .11], [1, .07]], bot: [[0, 0], [.07, .09], [.35, .17], [.6, .15], [1, .06]], wid: [[0, 0], [.08, .06], [.3, .08], [.7, .06], [1, .025]] },
    eye: { u: .1, y: .2, r: .045 },
    paint(g, w, h) { vg(g, w, h, [[0, '#3aa0b6'], [.4, '#6fd8d2'], [1, '#c8f2ea']]); },
    fin: [{ c0: 'rgba(130,220,220,.55)', c1: 'rgba(150,230,230,.2)' }],
    fins(f) {
      f.median(.25, .78, 1, () => .1, () => .03, 0, 12);
      f.median(.6, .82, -1, () => .08, () => .03, 0, 6);
      f.tail(.36, .6, forked(.6));
      f.paired(.22, -.2, .14, .2, .3);
    }
  },
  // 本物の3Dモデル（glTF公式サンプル・CC0）で描く。読み込むまでは下の形で代わりに描く
  barramundi: {
    name: 'バラマンディ', water: 'brackish', size: .8, speed: 0.4, max: 12, beh: 'solo', beat: 3.2, amp: .045, wave: 3.6, flut: .006, pec: .02,
    model: 'barramundi.glb', credit: 'Barramundi Fish ・ Microsoft ・ CC0（glTF Sample Assets）',
    metal: .5, rough: .4, irid: .15, iris: '#c8a030', scales: 46,
    body: { top: [[0, 0], [.05, .07], [.2, .15], [.45, .16], [.75, .08], [1, .045]], bot: [[0, 0], [.05, .06], [.3, .12], [.6, .09], [1, .04]], wid: [[0, 0], [.06, .04], [.3, .065], [.7, .04], [1, .016]] },
    eye: { u: .07, y: .1, r: .022 },
    paint(g, w, h) { vg(g, w, h, [[0, '#4a5048'], [.25, '#7d867c'], [.45, '#c9cfc8'], [1, '#eef0ea']]); },
    fin: [{ c0: 'rgba(90,90,80,.75)', c1: 'rgba(60,60,55,.5)' }, { c0: 'rgba(100,100,90,.75)', c1: 'rgba(60,60,55,.6)' }],
    fins(f) {
      f.median(.25, .7, 1, () => .1, () => .03, 0, 10);
      f.tail(.2, .4, t => 1);
      f.paired(.25, -.3, .1, .3, .25);
    }
  },
  sardine: {
    name: 'マイワシ', water: 'salt', size: .18, speed: 0.55, max: 2400, beh: 'school', beat: 18, amp: .055, wave: 5, flut: .01, pec: .04,
    metal: .9, rough: .25, irid: .4, iris: '#9aa4aa', scales: 50,
    body: { top: [[0, 0], [.05, .05], [.25, .095], [.5, .095], [.8, .05], [1, .022]], bot: [[0, 0], [.05, .045], [.3, .085], [.6, .07], [1, .02]], wid: [[0, 0], [.06, .035], [.3, .052], [.7, .034], [1, .012]] },
    eye: { u: .08, y: .1, r: .028 },
    paint(g, w, h) {
      vg(g, w, h, [[0, '#14324a'], [.18, '#285a72'], [.3, '#8fa9b8'], [.42, '#d9e2e8'], [1, '#f6f8fa']]);
      for (let i = 0; i < 9; i++) blob(g, w * (.15 + i * .045), h * .32, 8, 8, 'rgba(20,35,45,.8)');
    },
    fin: [{ c0: 'rgba(160,180,190,.6)', c1: 'rgba(200,210,215,.2)' }],
    fins(f) {
      f.median(.42, .52, 1, s => .07 * (1 - s * .5), s => .04 * s, 0, 5);
      f.tail(.22, .55, forked(.55));
      f.paired(.22, -.3, .1, .3, .25);
    }
  },
  fusilier: {
    name: 'タカサゴ', water: 'salt', size: .26, speed: 0.6, max: 900, beh: 'school', beat: 14, amp: .06, wave: 4.5, flut: .01, pec: .04,
    metal: .45, rough: .32, irid: .3, iris: '#2a3a50', scales: 50,
    body: { top: [[0, 0], [.05, .06], [.25, .12], [.5, .12], [.8, .06], [1, .03]], bot: [[0, 0], [.05, .05], [.3, .1], [.6, .08], [1, .025]], wid: [[0, 0], [.06, .035], [.3, .055], [.7, .035], [1, .014]] },
    eye: { u: .08, y: .15, r: .03 },
    paint(g, w, h) {
      vg(g, w, h, [[0, '#173f8f'], [.22, '#2f6fd0'], [.28, '#f0c62a'], [.33, '#f0c62a'], [.38, '#6aa0e6'], [.55, '#d6e4f3'], [1, '#f3f6fa']]);
    },
    fin: [{ c0: 'rgba(60,110,200,.6)', c1: 'rgba(90,140,220,.25)' }, { c0: 'rgba(240,200,60,.7)', c1: 'rgba(40,40,60,.8)' }],
    fins(f) {
      f.median(.15, .7, 1, () => .06, () => .03, 0, 10);
      f.tail(.24, .55, forked(.6));
      f.paired(.22, -.3, .1, .3, .25);
    }
  },
  shark: {
    name: 'シロワニ', water: 'salt', size: 2.2, speed: 0.9, max: 8, beh: 'cruise', beat: 4.5, amp: .07, wave: 3.5, flut: .005, pec: .01, finOpaque: true,
    metal: .05, rough: .5, irid: 0, iris: '#111', scales: 0,
    body: { top: [[0, 0], [.05, .03], [.15, .07], [.35, .085], [.6, .06], [.85, .03], [1, .018]], bot: [[0, 0], [.05, .03], [.2, .07], [.4, .08], [.7, .045], [1, .015]], wid: [[0, 0], [.05, .04], [.25, .08], [.5, .065], [1, .012]] },
    eye: { u: .12, y: .1, r: .012 },
    paint(g, w, h) {
      vg(g, w, h, [[0, '#4d5963'], [.45, '#6f7c86'], [.6, '#cfd6db'], [1, '#eef1f3']]);
      for (let i = 0; i < 40; i++) blob(g, rnd(.3, .9) * w, rnd(.2, .5) * h, 6, 5, 'rgba(70,50,40,.35)');
      g.strokeStyle = 'rgba(30,35,40,.5)'; g.lineWidth = 3; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(w * (.17 + i * .012), h * .35); g.lineTo(w * (.17 + i * .012), h * .65); g.stroke(); }
    },
    fin: [{ c0: 'rgba(80,92,102,1)', c1: 'rgba(90,100,110,1)', ray: 'rgba(0,0,0,0)' }],
    fins(f) {
      f.median(.3, .44, 1, s => .17 * (s < .6 ? s / .6 : Math.pow(1 - (s - .6) / .4, 1.5)) + .005, s => .1 * s, 0, 8);
      f.median(.68, .74, 1, s => .05 * Math.sin(Math.PI * s), s => .03 * s, 0, 4);
      f.median(.66, .72, -1, s => .045 * Math.sin(Math.PI * s), s => .03 * s, 0, 4);
      f.tail(.32, .62, s => s < .45 ? 1 - s * 1.2 : .48 + (s - .45) * .3, 1, 0, .45);
      f.paired(.25, -.7, .26, .55, .3, s => Math.sin(Math.PI * (.1 + .9 * s)) * (1 - .3 * s));
    }
  },
  whale: {
    name: 'ジンベエザメ', water: 'salt', size: 8, speed: 0.9, max: 2, beh: 'cruise', beat: 1.8, amp: .05, wave: 3, flut: .004, pec: .008, finOpaque: true,
    metal: .05, rough: .55, irid: 0, iris: '#111', scales: 0, gill: .14,
    body: { top: [[0, 0], [.02, .045], [.1, .07], [.35, .075], [.65, .05], [.9, .025], [1, .02]], bot: [[0, 0], [.02, .04], [.1, .07], [.4, .07], [.7, .04], [1, .015]], wid: [[0, 0], [.02, .07], [.1, .1], [.35, .105], [.65, .06], [1, .02]] },
    eye: { u: .04, y: -.1, r: .006 },
    paint(g, w, h) {
      vg(g, w, h, [[0, '#23313d'], [.5, '#2f4252'], [.66, '#6d7f8c'], [.78, '#dfe6ea'], [1, '#f1f4f5']]);
      g.strokeStyle = 'rgba(225,235,240,.55)'; g.lineWidth = 4;
      for (let x = w * .13; x < w * .92; x += w * .028) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + w * .004, h * .68); g.stroke(); }
      for (let k = 1; k < 5; k++) { g.beginPath(); g.moveTo(w * .13, k * h * .13); g.lineTo(w * .92, k * h * .13); g.stroke(); }
      for (let i = 0; i < 1100; i++) { const x = rnd(.02, .94) * w; blob(g, x, rnd(0, .68) * h, x < w * .14 ? 2.5 : 5, x < w * .14 ? 2.5 : 5, 'rgba(232,240,244,.9)'); }
    },
    fin: [{ c0: 'rgba(40,55,68,1)', c1: 'rgba(45,60,72,1)', ray: 'rgba(0,0,0,0)', paint(g, x, y, w, h) { for (let i = 0; i < 80; i++) blob(g, rnd(0, w), y + rnd(0, h), 4, 4, 'rgba(225,235,240,.8)'); } }],
    fins(f) {
      f.median(.46, .62, 1, s => .11 * (s < .55 ? s / .55 : Math.pow(1 - (s - .55) / .45, 1.3)) + .005, s => .07 * s, 0, 8);
      f.median(.74, .8, 1, s => .045 * Math.sin(Math.PI * s), s => .02 * s, 0, 4);
      f.tail(.25, .85, s => s < .5 ? 1 - s * .9 : .55 + (s - .5) * .5, 1, 0, .6);
      f.paired(.22, -.7, .28, .45, .45, s => Math.sin(Math.PI * (.1 + .9 * s)) * (1 - .4 * s));
    }
  },
  manta: {
    name: 'ナンヨウマンタ', water: 'salt', size: 4, speed: 1.2, max: 6, beh: 'cruise', beat: 1.3, amp: .11, custom: 'manta',
    metal: .05, rough: .5, irid: 0
  },
  jelly: { name: 'ミズクラゲ', water: 'salt', size: .14, speed: .02, max: 30, beh: 'jelly', custom: 'jelly' }
};

/* ---------- 材質 ---------- */
// 実物の3Dスキャン（Sketchfab の ffishAsia-and-floraZia さん作、すべて CC0 パブリックドメイン）。
// 元の数十万〜百万面のスキャンを軽くし、左右から撮った画像を貼り直したもの。読み込むまでは近い魚の形で代わりに描く。
const SCAN = 'ffishAsia-and-floraZia（Sketchfab）・ CC0';
const derive = (base, o) => Object.assign({}, SPECIES[base], { prenorm: true, credit: SCAN }, o);
Object.assign(SPECIES.sardine, { model: 'models/sardine.glb', prenorm: true, credit: SCAN });
Object.assign(SPECIES.fusilier, { name: 'ニセタカサゴ', model: 'models/fusilier.glb', prenorm: true, credit: SCAN });
SPECIES.blueshark = derive('shark', { name: 'ヨシキリザメ', size: 2.4, speed: 1.1, max: 8, amp: .06, wave: 3.2, model: 'models/blueshark.glb' });
SPECIES.yellowfin = derive('fusilier', { name: 'キハダ', size: 1.3, speed: 1.5, max: 40, beat: 6, amp: .04, wave: 4, model: 'models/yellowfin.glb' });
SPECIES.kinchaku = derive('angel', { name: 'キンチャクダイ', water: 'salt', size: .24, speed: 0.16, max: 4, beh: 'solo', amp: .03, model: 'models/kinchaku.glb' });
SPECIES.lionfish = derive('angel', { name: 'ミノカサゴ', water: 'salt', size: .26, speed: 0.1, max: 4, beh: 'solo', amp: .025, beat: 2, model: 'models/lionfish.glb' });
SPECIES.parrot = derive('bluetang', { name: 'ナンヨウブダイ', size: .42, speed: 0.3, max: 3, beh: 'solo', amp: .035, model: 'models/parrot.glb' });
SPECIES.funa = derive('goldfish', { name: 'フナ', size: .16, speed: 0.2, max: 10, beh: 'solo', amp: .04, wave: 3.6, model: 'models/funa.glb' });
SPECIES.koi = derive('goldfish', { name: 'コイ', water: 'fresh', size: .7, speed: 0.3, max: 10, beh: 'solo', amp: .045, wave: 3.4, model: 'models/koi.glb' });

SPECIES.hammer = derive('shark', { name: 'シロシュモクザメ', size: 2.6, speed: 1.1, max: 6, amp: .06, wave: 3.2, model: 'models/hammer.glb' });
SPECIES.nekozame = derive('shark', { name: 'ネコザメ', size: 1.0, speed: 0.35, max: 6, beh: 'bottom', noSurf: true, amp: .07, model: 'models/nekozame.glb' });
SPECIES.maguro = derive('fusilier', { name: 'クロマグロ', size: 2.0, speed: 1.8, max: 24, beat: 5, amp: .035, wave: 4, flip: true, model: 'models/maguro.glb' });
SPECIES.katsuo = derive('fusilier', { name: 'カツオ', size: .6, speed: 1.3, max: 160, beat: 8, amp: .04, model: 'models/katsuo.glb' });
SPECIES.buri = derive('fusilier', { name: 'ブリ', size: .9, speed: 1.1, max: 100, beat: 7, amp: .045, model: 'models/buri.glb' });
// エイ：平たいので上下から撮って模様を貼り、体の中心から翼の先へ羽ばたかせる
SPECIES.tobiei = derive('manta', { name: 'トビエイ', size: 1.3, speed: 0.8, max: 8, beat: 1.6, amp: .09, flip: true, model: 'models/tobiei.glb', ray: true, rotX: Math.PI / 2 });
SPECIES.akaei = derive('manta', { name: 'アカエイ', size: 1.1, speed: 0.3, max: 6, beh: 'bottom', noSurf: true, beat: 1.4, amp: .06, flip: true, model: 'models/akaei.glb', ray: true, rotX: Math.PI / 2 });
SPECIES.medaka = derive('neon', { name: 'メダカ', water: 'fresh', size: .035, speed: 0.07, max: 60, model: 'models/medaka.glb' });
SPECIES.mugitsuku = derive('goldfish', { name: 'ムギツク', size: .13, speed: 0.2, max: 8, beh: 'solo', amp: .04, wave: 4, model: 'models/mugitsuku.glb' });
SPECIES.paradise = derive('angel', { name: 'タイワンキンギョ', water: 'fresh', size: .09, speed: 0.09, max: 6, beh: 'solo', amp: .035, flip: true, model: 'models/paradise.glb' });
SPECIES.matsukasa = derive('angel', { name: 'マツカサウオ', water: 'salt', size: .15, speed: 0.08, max: 4, beh: 'solo', amp: .02, model: 'models/matsukasa.glb' });
SPECIES.unagi = derive('goldfish', { name: 'ニホンウナギ', size: .75, speed: 0.25, max: 4, beh: 'solo', amp: .13, wave: 7, model: 'models/unagi.glb' });
// 実物スキャン（ffishAsia-and-floraZia、CC0）：コードで作った魚の代わり
SPECIES.wakin = derive('goldfish', { name: '和金', size: .14, speed: 0.15, max: 24, beh: 'solo', amp: .045, wave: 3.4, beat: 5, model: 'models/kingyo.glb', tint: [1.75, .8, .42] });
SPECIES.hatatate = derive('angel', { name: 'ハタタテダイ', water: 'salt', size: .18, speed: 0.14, max: 8, beh: 'solo', amp: .03, beat: 6, model: 'models/hatatate.glb' });
SPECIES.fugu = derive('angel', { name: 'シマキンチャクフグ', water: 'salt', size: .09, speed: 0.07, max: 6, beh: 'solo', amp: .03, beat: 9, model: 'models/fugu.glb' });
SPECIES.akahata = derive('angel', { name: 'アカハタ', water: 'salt', size: .3, speed: 0.16, max: 4, beh: 'bottom', noSurf: true, amp: .035, beat: 4, model: 'models/akahata.glb' });
SPECIES.tabira = derive('rummy', { name: 'タビラ（タナゴの仲間）', size: .07, speed: 0.13, max: 60, beh: 'school', beat: 9, amp: .045, wave: 4, flip: true, model: 'models/tabira.glb' });
SPECIES.oikawa = derive('rummy', { name: 'オイカワ', size: .13, speed: 0.26, max: 40, beh: 'school', beat: 9, amp: .045, wave: 4.2, model: 'models/oikawa.glb' });
SPECIES.kawamutsu = derive('rummy', { name: 'カワムツ', size: .14, speed: 0.24, max: 40, beh: 'school', beat: 8, amp: .045, wave: 4, model: 'models/kawamutsu.glb' });


export function fishMaterials(sp, patch, env) {
  if (sp.custom === 'manta') {
    const map = canvasTex(256, 256, (g, w, h) => {
      vg(g, w, h, [[0, '#2a3138'], [.1, '#aeb8bf'], [.25, '#eef2f4'], [.75, '#eef2f4'], [.9, '#aeb8bf'], [1, '#2a3138']]);
      for (let i = 0; i < 14; i++) blob(g, rnd(.3, .7) * w, rnd(.4, .6) * h, rnd(2, 6), rnd(2, 6), 'rgba(30,35,42,.55)');
    });
    return { body: patch(new THREE.MeshPhysicalMaterial({ map, roughness: .5, side: THREE.DoubleSide, envMap: env, clearcoat: .3 }), { manta: true, top: 0x16191d }) };
  }
  const tx = bodyTextures(sp);
  const body = patch(new THREE.MeshPhysicalMaterial({
    // 光沢は「濡れた粘膜」程度に抑え、鱗ごとの凹凸と粗さで光を散らす
    map: tx.map, bumpMap: tx.bump, bumpScale: sp.scales ? 3 : 1.5, roughnessMap: tx.rough, roughness: 1, metalness: sp.metal * .8, envMap: env, envMapIntensity: .85,
    clearcoat: .28, clearcoatRoughness: .38, sheen: .25, sheenRoughness: .6, sheenColor: 0x9fb4c0,
    iridescence: (sp.irid || 0) * .7, iridescenceIOR: 1.35, iridescenceThicknessRange: [180, 520]
  }), { swim: true });
  const fins = patch(new THREE.MeshPhysicalMaterial({
    map: finTexture(sp), transparent: !sp.finOpaque, depthWrite: !!sp.finOpaque, side: THREE.DoubleSide, roughness: .45, envMap: env, envMapIntensity: .6
  }), { swim: true, fin: true, trans: !sp.finOpaque });
  const eyes = patch(new THREE.MeshPhysicalMaterial({ map: eyeTexture(sp.iris || '#c9a040'), roughness: .1, clearcoat: 1, clearcoatRoughness: .02, envMap: env }), { swim: true });
  return { body, fins, eyes };
}

export function speciesGeometry(sp) {
  if (sp.custom === 'manta') return { body: mantaGeo() };
  return buildFish(sp);
}
