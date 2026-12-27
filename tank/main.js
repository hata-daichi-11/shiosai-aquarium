// 水槽のある部屋 — Three.js で描く、ガラスと水と魚のリアルタイム水槽
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { SPECIES, speciesGeometry, fishMaterials, rand, rnd, clamp, setSeed } from './species.js';
import * as K from './tank.js';
const { G, patch } = K;

const $ = id => document.getElementById(id);
const TAU = Math.PI * 2;
const lerp = (a, b, k) => a + (b - a) * k;
const V3 = THREE.Vector3;

/* ============ 照明の色 ============ */
let VOLK = 6;
const LIGHTS = {
  day: { name: '自然光', col: '#fff4e4', act: .15 },
  blue: { name: 'アクティニック', col: '#8fb4ff', act: 1 },
  warm: { name: '夕暮れ', col: '#ffc58a', act: .1 },
  moon: { name: '月光', col: '#5d7dc8', act: .5, dim: .35 },
  rainbow: { name: '虹色', col: '#ffffff', act: .6, cycle: true }
};

/* ============ 生き物ごとの暮らし方 ============ */
// zone: 水深のどのあたりを好むか（底=0〜水面=1） / R・sep：群れの距離（体長の何倍か）
const LIFE = {
  neon: { zone: [.25, .75], R: 7, sep: 1.6, coh: .9, ali: 1.2, goal: .5 },
  rummy: { zone: [.2, .7], R: 6, sep: 1.4, coh: 1.3, ali: 1.6, goal: .5 },
  chromis: { zone: [.45, .9], R: 8, sep: 2.2, coh: .5, ali: .6, goal: .7 },
  sardine: { zone: [.15, .9], R: 4, sep: 1.1, coh: .9, ali: 1.8, goal: .5 },
  fusilier: { zone: [.3, .8], R: 4, sep: 1.3, coh: .8, ali: 1.6, goal: .45 },
  angel: { zone: [.35, .85], hover: .5 }, discus: { zone: [.25, .75], hover: .6 }, goldfish: { zone: [.1, .85], hover: .4 },
  bluetang: { zone: [.2, .85] }, yellowtang: { zone: [.2, .85] }, butterfly: { zone: [.12, .7], hover: .3 },
  clown: { zone: [.05, .5] }, cory: { zone: [0, .1] }, barramundi: { zone: [.2, .75], hover: .35, forage: .05, look: .15, follow: .05 },
  yellowfin: { zone: [.3, .8], R: 5, sep: 1.6, coh: .7, ali: 1.4, goal: .4 }, blueshark: { zone: [.15, .6] },
  kinchaku: { zone: [.15, .7], hover: .3, forage: .3 }, lionfish: { zone: [.1, .5], hover: .7 }, parrot: { zone: [.1, .6], hover: .2, forage: .5 },
  funa: { zone: [.05, .7], hover: .25, forage: .45, follow: .1 }, koi: { zone: [.15, .7], hover: .3, forage: .35, look: .14, follow: .15 },
  hammer: { zone: [.2, .65] }, nekozame: { zone: [0, .08] }, akaei: { zone: [0, .06] }, tobiei: { zone: [.25, .8] },
  maguro: { zone: [.3, .8], R: 5, sep: 1.8, coh: .6, ali: 1.3, goal: .35 }, katsuo: { zone: [.3, .85], R: 5, sep: 1.3, coh: .9, ali: 1.6, goal: .45 }, buri: { zone: [.25, .8], R: 5, sep: 1.4, coh: .8, ali: 1.5, goal: .4 },
  medaka: { zone: [.6, .95], R: 6, sep: 1.6, coh: .8, ali: 1.2, goal: .5, mill: .35 }, mugitsuku: { zone: [.1, .6], hover: .2, forage: .3 }, paradise: { zone: [.3, .9], hover: .5 }, matsukasa: { zone: [.05, .45], hover: .6, forage: .1 }, unagi: { zone: [0, .35], hover: .45, forage: .3 },
  wakin: { zone: [.1, .85], hover: .25, forage: .3, look: .2, follow: .1 }, hatatate: { zone: [.25, .85], hover: .3, forage: .2, follow: .25 }, fugu: { zone: [.1, .6], hover: .45, forage: .2 }, akahata: { zone: [0, .1] },
  tabira: { zone: [.2, .7], R: 6, sep: 1.5, coh: .8, ali: 1, goal: .5, mill: .4 }, oikawa: { zone: [.3, .85], R: 6, sep: 1.5, coh: .7, ali: 1.3, goal: .45 }, kawamutsu: { zone: [.15, .7], R: 6, sep: 1.5, coh: .8, ali: 1.2, goal: .45 },
  shark: { zone: [.1, .55] }, whale: { zone: [.25, .7] }, manta: { zone: [.35, .9] }, jelly: { zone: [.1, .95] }
};

/* ============ 水槽のテンプレート ============ */
const TANKS = {
  planted: {
    name: '水草レイアウト水槽', kind: 'box', room: 'home', W: 1.2, D: .45, H: .45, level: .42, gt: .01, y0: .75, rs: 12,
    gear: 'canister',
    species: ['tabira', 'oikawa', 'kawamutsu', 'medaka', 'paradise', 'neon', 'rummy', 'angel', 'discus', 'cory'], def: { tabira: 16, oikawa: 10, kawamutsu: 4, medaka: 0, paradise: 1, neon: 0, rummy: 0, angel: 0, discus: 0, cory: 0 },
    abs: [.9, .3, .38], scat: '#041a14', scatTop: '#2c6e57', light: 'day', caus: 5, bloom: .35, lampI: 1.4,
    label: ['水草レイアウト水槽', 'W120 × D45 × H45cm ・ 約230L ・ 淡水 24℃', '流木と水草の森を、タナゴとオイカワが群れで泳ぐ'],
    note: '流木と赤い有茎草の森、手前は丸い葉の絨毯。背面は光を透かすすりガラス調のフィルム。',
    cabinet: { color: '#7a5a3c', wood: true }, wall: '#2a2e33', backdrop: ['#e8f3ff', '#7fb6d8'],
    cam: { d: 1.55, ty: .2, fov: 40, min: .5, max: 3, az: 1.6 },
    fy(x, z) { const t = (this.D / 2 - z) / this.D; return this.y0 + .03 + .075 * Math.pow(clamp(t, 0, 1), 1.3) + .006 * K.noise(x * 9, z * 9, 1); },
    build(sc, T, X) {
      K.substrate(sc, T, { base: '#24180f', cols: ['#3b2a1c', '#1e140d', '#4a3524', '#2f2218', '#55402c'], r: [1.4, 3.2], tile: .16, ns: 140, side: '#1d140c' });
      const rm = K.rockMat(60);
      const rs = [[-.08, -.02, .09], [.17, .05, .06], [.3, -.07, .045], [-.4, .06, .04]];
      rs.forEach(([x, z, r]) => { K.rock(sc, rm, x, T.fy(x, z) - r * .15, z, r, { sy: 1.3, c1: '#77786f', c2: '#2c2e2d', c3: '#9a9c93', strata: 10, rough: .45 }); X.obst.push({ x, y: T.fy(x, z) + r * .4, z, r: r * 1.05 }); });
      const tips = [
        ...K.driftwood(sc, new V3(-.22, T.fy(-.22, -.05), -.05), new V3(-.6, .9, -.3), .34, .022, 40),
        ...K.driftwood(sc, new V3(.08, T.fy(.08, -.08), -.08), new V3(.5, .85, -.2), .3, .02, 40)
      ];
      K.fern(sc, T, tips, 70, X.wenv);
      K.stemBush(sc, T, -.42, -.14, .12, 26, .34, ['#3f7d2c', '#d2452a'], X.wenv);
      K.stemBush(sc, T, .38, -.15, .13, 24, .3, ['#4e9a32', '#9bcf3e'], X.wenv);
      K.stemBush(sc, T, .05, -.17, .1, 18, .26, ['#3f7d2c', '#e06a3a'], X.wenv);
      K.ribbons(sc, T, -.52, -.16, .06, 40, .4, ['#4d8f34', '#5fa23a', '#3c7a2a'], X.wenv);
      K.ribbons(sc, T, .53, -.16, .05, 34, .38, ['#4d8f34', '#6aae40'], X.wenv);
      K.carpet(sc, T, [-.59, .59, .0, .215], 4200, X.wenv);
      X.shafts = K.shafts(sc, T, 9, T.level, .035, X.rayI);
      X.motes = K.motes(sc, T, 380, .0011);
    }
  },
  monster: {
    name: '大型魚の水槽', kind: 'box', room: 'home', W: 2.4, D: .9, H: .9, level: .85, gt: .019, y0: .65, rs: 9,
    gear: 'canister', volK: .5,
    species: ['barramundi', 'koi', 'unagi', 'angel', 'discus'], def: { barramundi: 4, koi: 3, unagi: 1, angel: 0, discus: 0 },
    abs: [.55, .2, .26], scat: '#0a1a15', scatTop: '#3f7564', light: 'day', caus: 3.2, bloom: .3, lampI: 1.6,
    label: ['大型魚の水槽', 'W240 × D90 × H90cm ・ 約1,900L ・ 汽水 27℃', 'バラマンディとコイは実物の3Dモデル（CC0）'],
    note: '太い流木と岩組みの間を、バラマンディとコイがゆったり泳ぐ。どちらも実物から作られた3Dモデル。',
    cabinet: { color: '#2a2a2c', wood: false }, wall: '#24282b', backdrop: ['#c8d8d0', '#5f7f78'],
    cam: { d: 3.4, ty: .42, fov: 40, min: 1, max: 6, az: 1.6 },
    fy(x, z) { const t = (this.D / 2 - z) / this.D; return this.y0 + .05 + .12 * Math.pow(clamp(t, 0, 1), 1.4) + .012 * K.noise(x * 4, z * 4, 2); },
    build(sc, T, X) {
      K.substrate(sc, T, { base: '#8a7a62', cols: ['#a8977c', '#6f604c', '#bfae92', '#7d6d58', '#5c4f3f'], r: [1.4, 3.4], tile: .3, ns: 70, side: '#5e5040' });
      const rm = K.rockMat(30);
      [[-.75, -.18, .17], [-.5, -.28, .12], [.62, -.22, .2], [.9, -.3, .13], [.15, -.33, .1]].forEach(([x, z, r]) => { K.rock(sc, rm, x, T.fy(x, z) - r * .15, z, r, { sy: 1.1, c1: '#6c6a60', c2: '#2a2824', c3: '#8a867a', strata: 8, rough: .6 }); X.obst.push({ x, y: T.fy(x, z) + r * .4, z, r: r * 1.05 }); });
      K.driftwood(sc, new V3(-.2, T.fy(-.2, -.2), -.2), new V3(-.7, .8, -.25), .75, .075, 60);
      K.driftwood(sc, new V3(.35, T.fy(.35, -.25), -.25), new V3(.6, .75, -.3), .7, .065, 60);
      K.ribbons(sc, T, -1.0, -.36, .14, 60, .8, ['#4d8f34', '#5fa23a', '#3c7a2a'], X.wenv, .015);
      K.ribbons(sc, T, 1.02, -.36, .14, 60, .75, ['#4d8f34', '#6aae40'], X.wenv, .015);
      X.shafts = K.shafts(sc, T, 10, T.level, .07, X.rayI);
      X.motes = K.motes(sc, T, 700, .0016);
    }
  },
  reef: {
    name: 'サンゴ礁水槽', kind: 'box', room: 'home', W: 1.5, D: .6, H: .6, level: .56, gt: .012, y0: .8, rs: 10,
    gear: 'reef',
    species: ['hatatate', 'kinchaku', 'lionfish', 'fugu', 'akahata', 'matsukasa', 'parrot', 'clown', 'bluetang', 'yellowtang', 'butterfly', 'chromis'], def: { hatatate: 3, kinchaku: 1, lionfish: 1, fugu: 2, akahata: 1, matsukasa: 1, parrot: 0, clown: 0, bluetang: 0, yellowtang: 0, butterfly: 0, chromis: 0 },
    abs: [.75, .16, .09], scat: '#021a33', scatTop: '#1e5f9a', light: 'blue', caus: 4, bloom: .5, lampI: 1.5,
    label: ['サンゴ礁水槽', 'W150 × D60 × H60cm ・ 約540L ・ 海水 25℃', 'ライブロックの上にミドリイシとイソギンチャク'],
    note: '青い光（アクティニック）でサンゴが蛍光色に光る。クマノミはイソギンチャクのそばから離れない。',
    cabinet: { color: '#e9e7e2', wood: false }, wall: '#22262c', backdrop: ['#05070c', '#0b1830'],
    cam: { d: 1.95, ty: .26, fov: 40, min: .6, max: 3.2, az: 1.6 },
    fy(x, z) { return this.y0 + .035 + .008 * K.noise(x * 6, z * 6, 3) + .02 * clamp((-z) / this.D, 0, 1); },
    build(sc, T, X) {
      K.substrate(sc, T, { base: '#d8d1c2', cols: ['#efe9dc', '#cfc6b3', '#f6f2ea', '#bfb7a5', '#e8d9d0', '#ffffff'], r: [.8, 2.4], tile: .12, ns: 160, tint: 0xd8d2c6, side: '#cfc6b3' });
      const rm = K.rockMat(30), rc = { c1: '#6c645c', c2: '#2c2622', c3: '#9c6c80', c3k: .35, rough: .85, sy: .75 };
      const RK = [[-.5, -.17, .14], [-.3, -.2, .12], [-.38, -.05, .09], [-.15, -.2, .1], [.15, -.18, .11], [.35, -.19, .13], [.52, -.12, .1], [.3, -.03, .08], [-.38, -.16, .08, .14], [.33, -.16, .07, .15]];
      const tops = [];
      RK.forEach(([x, z, r, lift = 0]) => { const y = T.fy(x, z) + lift; K.rock(sc, rm, x, y, z, r, rc); X.obst.push({ x, y: y + r * .3, z, r: r * .95 }); tops.push(new V3(x, y + r * .7, z)); });
      const on = (i, dy = -.012) => [tops[i].x, tops[i].y + dy, tops[i].z];
      K.REEF.branchCoral(sc, ...on(8), .2, '#4e5a78', '#8fd4ff', { len: .4, trunks: 7 });
      K.REEF.branchCoral(sc, ...on(9), .19, '#5e6040', '#c4ff86', { len: .42, trunks: 6, spread: .75 });
      K.REEF.branchCoral(sc, ...on(3), .15, '#5a405e', '#e59aff', { len: .42, trunks: 6 });
      K.REEF.branchCoral(sc, ...on(4), .13, '#5e5340', '#ffd27a', { len: .4, trunks: 5 });
      K.REEF.branchCoral(sc, ...on(1), .12, '#3e5a5a', '#7affe0', { len: .38, trunks: 6, spread: .8 });
      K.REEF.brainCoral(sc, -.12, T.fy(-.12, .12), .12, .07, ['#4e6a34', '#c9e86e']);
      K.REEF.brainCoral(sc, .56, T.fy(.56, .1), .1, .05, ['#6a3a4a', '#ff9ab0']);
      K.REEF.polyps(sc, tops, 260, ['#ff8a3a', '#7aff6a', '#3affd8', '#ff5ab0', '#ffe05a'], .006);
      K.REEF.seaFan(sc, -.62, T.fy(-.62, -.22), -.22, .36, 0xc8402a);
      K.REEF.toadstool(sc, .55, T.fy(.55, -.05) + .04, -.05, .14);
      const ax = .22, az = .12; K.REEF.anemone(sc, ax, T.fy(ax, az), az, .15, X.wenv);
      X.home = new V3(ax, T.fy(ax, az) + .06, az);
      X.shafts = K.shafts(sc, T, 10, T.level, .04, X.rayI);
      X.motes = K.motes(sc, T, 420, .0012);
    }
  },
  goldfish: {
    name: '金魚の和水槽', kind: 'box', room: 'home', W: .6, D: .3, H: .36, level: .32, gt: .006, y0: .72, rs: 14,
    gear: 'hob', air: { x: -.26, z: -.1 },
    species: ['wakin', 'medaka', 'funa', 'mugitsuku', 'goldfish', 'cory'], def: { wakin: 5, medaka: 12, funa: 0, mugitsuku: 0, goldfish: 0, cory: 0 },
    abs: [.9, .45, 1.1], scat: '#0f1d0c', scatTop: '#4a6a32', light: 'warm', caus: 7, bloom: .35, lampI: 1.3,
    label: ['金魚の和水槽', 'W60 × D30 × H36cm ・ 約57L ・ 淡水 22℃', '玉砂利と水草、ぶくぶくの泡の中を和金が泳ぐ'],
    note: '黒い背景に玉砂利と水草。エアストーンから泡が立ちのぼり、金魚は長い尾を揺らしてゆっくり泳ぐ。',
    cabinet: { color: '#3a2618', wood: true }, wall: '#3a3430', backdrop: ['#050505', '#0c0c0b'],
    cam: { d: .95, ty: .17, fov: 40, min: .35, max: 2.2, az: 1.6 },
    fy(x, z) { return this.y0 + .025 + .015 * clamp((-z) / this.D + .5, 0, 1); },
    build(sc, T, X) {
      K.substrate(sc, T, { base: '#2a2622', cols: ['#4a4038', '#2e2925'], r: [2, 4], tile: .2, ns: 120 });
      K.pebbles(sc, T, 2200, ['#8b7d6b', '#a89a86', '#5e544a', '#c9bfae', '#6b5d4f', '#d8cfc0', '#9a8a74']);
      const rm = K.rockMat(80);
      [[-.16, -.06, .055], [.18, -.08, .04]].forEach(([x, z, r]) => { K.rock(sc, rm, x, T.fy(x, z), z, r, { sy: 1.1, c1: '#6e6a62', c2: '#2a2826', c3: '#8e8a80' }); X.obst.push({ x, y: T.fy(x, z) + r * .4, z, r }); });
      K.stemBush(sc, T, .2, -.1, .06, 14, .3, ['#2f7a2a', '#68b83e'], X.wenv);
      K.stemBush(sc, T, -.24, -.1, .05, 10, .27, ['#2f7a2a', '#5fb03a'], X.wenv);
      K.ribbons(sc, T, -.05, -.11, .04, 14, .26, ['#4d8f34', '#5fa23a'], X.wenv, .006);
      X.bubbles = new K.Bubbles(sc, T, { x: -.26, z: -.1 }, 140);
      X.shafts = K.shafts(sc, T, 5, T.level, .02, X.rayI);
      X.motes = K.motes(sc, T, 260, .0009);
    }
  },
  jelly: {
    name: 'クラゲの円柱水槽', kind: 'cyl', room: 'hall', R: .45, H: 1.5, level: 1.44, gt: .012, y0: .55, rs: 8,
    species: ['jelly'], def: { jelly: 14 },
    abs: [.5, .3, .25], scat: '#05040f', scatTop: '#1a1438', light: 'rainbow', caus: 0, bloom: .8, lampI: 1.2,
    label: ['クラゲの円柱水槽', '直径90 × 高さ150cm ・ 約950L ・ 海水 20℃', '下から当てる光の色が、ゆっくり移り変わる'],
    note: '台座の LED が色を変えながら、ミズクラゲの透きとおった傘を下から照らす。',
    cam: { d: 3, ty: .72, fov: 42, min: 1, max: 5.5 },
    fy() { return this.y0 + .01; },
    build(sc, T, X) {
      const floor = new THREE.Mesh(new THREE.CircleGeometry(T.R, 64), patch(new THREE.MeshStandardMaterial({ color: 0x0b0b12, roughness: .3 })));
      floor.rotation.x = -Math.PI / 2; floor.position.y = T.y0 + .005; sc.add(floor);
      X.motes = K.motes(sc, T, 900, .0012);
    }
  },
  sardine: {
    name: 'イワシの円柱大水槽', kind: 'cyl', room: 'hall', R: 2.4, H: 5.4, level: 5.2, gt: .1, y0: .5, rs: 2.2,
    gear: 'cyl', volK: .4,
    species: ['sardine', 'blueshark', 'shark'], def: { sardine: 1400, blueshark: 2, shark: 0 },
    abs: [.3, .07, .042], scat: '#031b3a', scatTop: '#3c8fd0', light: 'day', caus: .7, bloom: .45, lampI: 1.6, tornado: true,
    label: ['イワシの円柱大水槽', '直径4.8 × 高さ5.4m ・ 約94t ・ 海水', '数千匹のマイワシが銀色の渦を巻く'],
    note: '天井から差す光の中で、マイワシの群れがトルネードをつくる。サメが近づくと群れが割れる。',
    cam: { d: 10.5, ty: 2.8, fov: 45, min: 4, max: 15 },
    fy(x, z) { return this.y0 + .12 + .08 * K.noise(x * .8, z * .8, 2); },
    build(sc, T, X) {
      K.substrate(sc, T, { base: '#bdb6a4', cols: ['#d6cfbd', '#a8a08c', '#e6e0d2', '#8e8776'], r: [1, 3], tile: 1.2, ns: 6, tint: 0xc8c2b4 });
      const rm = K.rockMat(2.5);
      for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + rnd(-.1, .1), r = T.R - rnd(.35, .6), x = Math.cos(a) * r, z = Math.sin(a) * r, s = rnd(.4, .75); K.rock(sc, rm, x, T.fy(x, z), z, s, { sy: rnd(.9, 1.6), c1: '#56604f', c2: '#1d2224', c3: '#79806a' }); X.obst.push({ x, y: T.fy(x, z) + s * .4, z, r: s }); }
      X.shafts = K.shafts(sc, T, 12, T.level, .35, X.rayI);
      X.motes = K.motes(sc, T, 1800, .012);
    }
  },
  lake: {
    name: '湖の大型水槽', kind: 'box', room: 'home', W: 3.6, D: 1.2, H: 1.2, level: 1.14, gt: .025, y0: .55, rs: 7,
    gear: 'canister', volK: .55,
    species: ['koi', 'funa', 'wakin', 'oikawa', 'kawamutsu', 'tabira', 'mugitsuku', 'unagi', 'medaka'], def: { koi: 4, funa: 6, wakin: 0, oikawa: 24, kawamutsu: 14, tabira: 30, mugitsuku: 4, unagi: 1, medaka: 0 },
    abs: [.62, .26, .34], scat: '#0b1c16', scatTop: '#3f7a62', light: 'day', caus: 3, bloom: .32, lampI: 1.7,
    label: ['湖の大型水槽', '', 'コイとフナの下を、オイカワとタナゴの群れが行き交う'],
    note: '幅3.6mの大きな水槽に、湖の岸辺の岩と倒木、揺れる水草。日本の淡水魚がのびのび泳ぐ。',
    cabinet: { color: '#2a2a2c', wood: false }, wall: '#23272a', backdrop: ['#cfe2dc', '#55786c'],
    cam: { d: 4.4, ty: .55, fov: 40, min: 1.2, max: 8, az: 1.6 },
    fy(x, z) { const t = (this.D / 2 - z) / this.D; return this.y0 + .05 + .16 * Math.pow(clamp(t, 0, 1), 1.4) + .015 * K.noise(x * 3, z * 3, 4); },
    build(sc, T, X) {
      K.substrate(sc, T, { base: '#6e6250', cols: ['#8c7d66', '#5a4f40', '#a3937a', '#6b5e4c', '#4a4136'], r: [1.4, 3.4], tile: .4, ns: 50, side: '#4f4537' });
      const rm = K.rockMat(25);
      [[-1.3, -.3, .22], [-1.05, -.42, .15], [-.4, -.4, .14], [.55, -.38, .2], [.85, -.3, .13], [1.4, -.4, .18], [-.1, .1, .09], [1.15, .05, .1]].forEach(([x, z, r]) => { K.rock(sc, rm, x, T.fy(x, z) - r * .15, z, r, { sy: 1.05, c1: '#6a675d', c2: '#272522', c3: '#8b877b', strata: 8, rough: .6 }); X.obst.push({ x, y: T.fy(x, z) + r * .4, z, r: r * 1.05 }); });
      K.driftwood(sc, new V3(-.7, T.fy(-.7, -.3), -.3), new V3(-.8, .7, -.2), .95, .08, 50);
      K.driftwood(sc, new V3(.2, T.fy(.2, -.38), -.38), new V3(.6, .8, -.25), .85, .07, 50);
      K.driftwood(sc, new V3(1.0, T.fy(1.0, -.2), -.2), new V3(-.3, .9, -.3), .6, .05, 50);
      K.ribbons(sc, T, -1.55, -.45, .2, 70, 1.05, ['#4d8f34', '#5fa23a', '#3c7a2a'], X.wenv, .016);
      K.ribbons(sc, T, 1.58, -.45, .18, 60, 1.0, ['#4d8f34', '#6aae40'], X.wenv, .016);
      K.ribbons(sc, T, -.05, -.5, .3, 60, .9, ['#4d8f34', '#5fa23a'], X.wenv, .014);
      K.stemBush(sc, T, -1.1, -.15, .18, 30, .55, ['#3f7d2c', '#7fbf3e'], X.wenv);
      K.stemBush(sc, T, 1.25, -.15, .18, 30, .5, ['#3f7d2c', '#68b83e'], X.wenv);
      X.shafts = K.shafts(sc, T, 12, T.level, .08, X.rayI);
      X.motes = K.motes(sc, T, 900, .0016);
    }
  },
  kelp: {
    name: 'カジメの森の円柱水槽', kind: 'cyl', room: 'hall', R: 1.8, H: 4.2, level: 4.05, gt: .08, y0: .5, rs: 2.8,
    gear: 'cyl', volK: .5,
    species: ['sardine', 'buri', 'akahata', 'matsukasa', 'kinchaku', 'nekozame', 'akaei'], def: { sardine: 260, buri: 5, akahata: 2, matsukasa: 3, kinchaku: 1, nekozame: 1, akaei: 1 },
    abs: [.42, .12, .09], scat: '#062a2a', scatTop: '#4fa89a', light: 'day', caus: 1.1, bloom: .42, lampI: 1.6,
    label: ['カジメの森の円柱水槽', '', '揺れる海藻の森を、イワシの群れとブリが抜けていく'],
    note: '背の高い海藻（カジメ）が天井近くまで伸び、光の筋が葉の間から差し込む。岩陰にはアカハタとマツカサウオ。',
    cam: { d: 8, ty: 2.2, fov: 45, min: 3, max: 13 },
    fy(x, z) { return this.y0 + .1 + .1 * K.noise(x * .9, z * .9, 6); },
    build(sc, T, X) {
      K.substrate(sc, T, { base: '#a9a08a', cols: ['#c2b9a2', '#8f8672', '#d6cfbc', '#7a725f'], r: [1, 3], tile: .9, ns: 8, tint: 0xb8b09c });
      const rm = K.rockMat(3);
      for (let i = 0; i < 11; i++) { const a = i / 11 * TAU + rnd(-.2, .2), r = rnd(.2, T.R - .45), x = Math.cos(a) * r, z = Math.sin(a) * r, s = rnd(.3, .55); K.rock(sc, rm, x, T.fy(x, z), z, s, { sy: rnd(.8, 1.4), c1: '#5a5f4f', c2: '#1d2120', c3: '#7d7a62' }); X.obst.push({ x, y: T.fy(x, z) + s * .4, z, r: s }); }
      for (let i = 0; i < 13; i++) { const a = i / 13 * TAU + rnd(-.25, .25), r = rnd(.35, T.R - .3); K.ribbons(sc, T, Math.cos(a) * r, Math.sin(a) * r, .2, 16, rnd(2.2, 3.8), ['#4a3f18', '#5c4d1e', '#3e3514', '#6b5a24'], X.wenv, rnd(.06, .11)); }
      X.shafts = K.shafts(sc, T, 12, T.level, .3, X.rayI);
      X.motes = K.motes(sc, T, 1500, .01);
    }
  },
  kuroshio: {
    name: '黒潮の大水槽', kind: 'wall', room: 'hall', W: 30, D: 14, level: 10.5, gt: .6, y0: .3, rs: .45, win: { w: 22, y0: .7, y1: 8.2 },
    gear: 'wall',
    species: ['whale', 'manta', 'tobiei', 'hammer', 'blueshark', 'shark', 'maguro', 'yellowfin', 'katsuo', 'buri', 'fusilier', 'sardine', 'akaei', 'nekozame'],
    def: { whale: 2, manta: 3, tobiei: 4, hammer: 2, blueshark: 2, shark: 0, maguro: 6, yellowfin: 12, katsuo: 60, buri: 30, fusilier: 500, sardine: 0, akaei: 2, nekozame: 2 },
    abs: [.34, .085, .052], scat: '#03224a', scatTop: '#3d93d6', light: 'day', caus: .25, bloom: .45, lampI: 1.7,
    label: ['黒潮の大水槽', '幅22.5 × 高さ8.2m のアクリル窓 ・ 水量 約7,500t', 'ジンベエザメとナンヨウマンタが回遊する'],
    note: '厚さ60cmのアクリル窓の向こうを、ジンベエザメとマンタがゆったり回る。',
    cam: { d: 17, ty: 4.4, tz: 7, fov: 50, min: 6, max: 26, az: .95 },
    fy(x, z) { return this.y0 + .2 + .35 * K.noise(x * .15, z * .15, 5) + 1.6 * Math.pow(clamp((-z - 2) / 5, 0, 1), 2); },
    build(sc, T, X) {
      K.substrate(sc, T, { base: '#c9c1ad', cols: ['#ddd5c2', '#b2a992', '#eae4d6', '#9b927e'], r: [1, 3], tile: 3, ns: 3, tint: 0xb8b2a2 });
      const rm = K.rockMat(1.2);
      for (let i = 0; i < 12; i++) { const x = rnd(-14, 14), z = rnd(-6.8, -4.5), s = rnd(1.4, 2.8); K.rock(sc, rm, x, T.fy(x, z), z, s, { sy: rnd(.9, 1.8), c1: '#4b5446', c2: '#161b1f', c3: '#7a6f55' }); }
      for (const sx of [-1, 1]) for (let i = 0; i < 5; i++) { const x = sx * rnd(12.5, 14.5), z = rnd(-6, 5), s = rnd(1.2, 2.4); K.rock(sc, rm, x, T.fy(x, z), z, s, { sy: rnd(.8, 1.6) }); }
      for (let i = 0; i < 6; i++) { const x = rnd(-9, 9), z = rnd(-2, 4), s = rnd(.5, 1.1); K.rock(sc, rm, x, T.fy(x, z), z, s, { sy: .7 }); X.obst.push({ x, y: T.fy(x, z) + s * .3, z, r: s }); }
      X.shafts = K.shafts(sc, T, 9, T.level, 1.1, X.rayI);
      X.motes = K.motes(sc, T, 1800, .016);
    }
  }
};
for (const k in TANKS) { const T = TANKS[k]; T.key = k; T.fy = T.fy.bind(T); T.scale = T.R ? T.R * 2 : Math.min(T.W, T.D * 2); }

/* ============ 水槽の大きさ：選んだ倍率で寸法を変える。魚は実物の大きさのまま ============ */
const SIZES = { planted: [.75, 1, 1.5, 2], monster: [.75, 1, 1.25, 1.5], reef: [.6, 1, 1.4, 2], goldfish: [1, 1.5, 2, 3], lake: [.75, 1, 1.25], jelly: [.7, 1, 1.4], sardine: [.75, 1, 1.3], kelp: [.75, 1, 1.3] };
const cm = v => Math.round(v * 100);
function dimsText(T) {
  if (T.kind === 'wall') return T.label[1];
  const water = T.key === 'goldfish' || T.key === 'planted' || T.key === 'lake' ? '淡水' : T.key === 'monster' ? '汽水' : '海水';
  if (T.kind === 'cyl') { const v = Math.PI * T.R * T.R * T.level; return `直径${(T.R * 2).toFixed(1)} × 高さ${T.H.toFixed(1)}m ・ 約${v >= 10 ? Math.round(v) + 't' : (Math.round(v * 100) * 10).toLocaleString() + 'L'} ・ ${water}`; }
  const L = T.W * T.D * T.level * 1000;
  return `W${cm(T.W)} × D${cm(T.D)} × H${cm(T.H)}cm ・ 約${L >= 1000 ? (L / 1000).toFixed(1) + 't' : Math.round(L / 10) * 10 + 'L'} ・ ${water}`;
}
for (const k in TANKS) if (TANKS[k].label[1] === '') TANKS[k].label[1] = dimsText(TANKS[k]);
function tankAt(key) {
  const B = TANKS[key], k = SIZES[key]?.includes(S.size[key]) ? S.size[key] : 1;
  const T = Object.create(B), c = B.cam;
  Object.assign(T, {
    base: B, k, gt: B.gt * Math.sqrt(k), rs: B.rs / Math.sqrt(k),
    cam: { ...c, d: c.d * k, ty: (c.ty ?? B.level / 2) * k, tz: (c.tz || 0) * k, min: c.min * k, max: c.max * k },
    fy: (x, z) => B.y0 + k * (B.fy(x / k, z / k) - B.y0)
  });
  for (const p of ['W', 'D', 'H', 'level', 'R']) if (B[p] != null) T[p] = B[p] * k;
  if (B.air) T.air = { x: B.air.x * k, z: B.air.z * k };
  T.scale = T.R ? T.R * 2 : Math.min(T.W, T.D * 2);
  T.label = [B.label[0], k === 1 ? B.label[1] : dimsText(T), B.label[2]];
  return T;
}

/* ============ 状態 ============ */
const S = {
  tank: 'planted', counts: {}, size: {}, clarity: 70, light: 75, lightMode: {}, bubbles: true, gear: true, vol: true, scan: true, sound: false, dof: true, auto: false, hq: false,
  paused: matchMedia('(prefers-reduced-motion: reduce)').matches
};
const countsOf = k => (S.counts[k] = { ...TANKS[k].def, ...(S.counts[k] || {}) });
const lightOf = k => S.lightMode[k] || TANKS[k].light;

/* ============ レンダラー ============ */
const canvas = $('gl');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); }
catch (e) { $('load').textContent = 'この端末では WebGL が使えないため、水槽を表示できません。'; throw e; }
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
RectAreaLightUniformsLib.init();
const camera = new THREE.PerspectiveCamera(40, 1, .02, 200);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = .07; controls.rotateSpeed = .6; controls.autoRotateSpeed = .35;
const GRADE = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime; uniform vec2 uRes; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec2 d = vUv - .5; float r2 = dot(d, d); vec2 o = d * r2 * .01;
      vec3 c = vec3(texture2D(tDiffuse, vUv + o).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - o).b);
      c *= 1.0 - smoothstep(.15, .7, r2 * 1.5) * .45;
      c += (h(vUv * uRes + fract(uTime) * 97.0) - .5) * .022;
      gl_FragColor = vec4(c, 1.0);
    }`
};
// 輪郭のギザギザを消すため、4倍のマルチサンプリングで描く
const crt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
crt.depthTexture = new THREE.DepthTexture(1, 1); crt.depthTexture.type = THREE.UnsignedIntType;
const composer = new EffectComposer(renderer, crt);
const renderPass = new RenderPass(new THREE.Scene(), camera);
// 物が接するところの影（高画質のとき）
const gtao = new GTAOPass(renderPass.scene, camera, 1, 1);
gtao.blendIntensity = .85; gtao.enabled = false;
// ピントのぼけ（被写界深度）
const bokeh = new BokehPass(renderPass.scene, camera, { focus: 1.5, aperture: .01, maxblur: .006 });
// ガラス・水・光の筋など透けるものは、深さの計算から外す
const hideClear = (pass, fn) => { const orig = pass[fn].bind(pass); pass[fn] = (...a) => { const hid = []; pass.scene.traverse(o => { if (o.visible && !o.userData.depth && (o.isPoints || o.isLine || (o.material && !Array.isArray(o.material) && (o.material.transparent || o.material.isShaderMaterial)))) { o.visible = false; hid.push(o); } }); try { return orig(...a); } finally { hid.forEach(o => o.visible = true); } }; };
hideClear(gtao, 'render'); hideClear(bokeh, 'render');
const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), .4, .55, .85);
const grade = new ShaderPass(GRADE);
// 水中の光の筋（画面の奥行きを使って、物の手前の水にも光を足す）
const volMat = K.volumeMaterial(camera), vol = new ShaderPass(volMat);
{ const r0 = vol.render.bind(vol); vol.render = (r, w, rb, ...a) => { volMat.uniforms.tDepth.value = rb.depthTexture; r0(r, w, rb, ...a); }; }
composer.addPass(renderPass); composer.addPass(vol); composer.addPass(gtao); composer.addPass(bokeh); composer.addPass(bloom); composer.addPass(new OutputPass()); composer.addPass(grade);
const pmrem = new THREE.PMREMGenerator(renderer);

/* ============ 生き物の素材（種類ごとに一度だけ作る） ============ */
const ASSET = {};
let fishEnv = null;
function assets(key) {
  if (MODEL[key]?.ready) return MODEL[key].ready;
  if (SPECIES[key].model && !MODEL[key]) loadModel(key, SPECIES[key].model);
  if (ASSET[key]) return ASSET[key];
  const sp = SPECIES[key];
  setSeed(key.length * 977 + key.charCodeAt(0));
  const lo = sp.loco, body = lo.env ? { amp: lo.amp * (sp.ampK ?? 1), wave: lo.wave, env: lo.env } : { amp: sp.amp, wave: sp.wave || 3 };
  const P = (m, extra) => patch(m, Object.assign({ swim: true, flut: sp.flut, pec: sp.pec, flF: sp.flF || 1 }, body, extra));
  const geo = speciesGeometry(sp), mat = fishMaterials(sp, P, null);
  for (const p in mat) mat[p].envMap = fishEnv;
  return (ASSET[key] = { geo, mat });
}
function setFishEnv(env) { for (const A of [...Object.values(ASSET), ...Object.values(MODEL).map(m => m.ready).filter(Boolean)]) for (const p in A.mat) { const m = A.mat[p]; m.envMap = env; m.needsUpdate = true; } fishEnv = env; }

/* ============ 本物の3Dモデル（glTF / .glb）で魚を描く ============ */
// モデルの向きと大きさをそろえる：一番長い軸を前後（X、頭が +X）、次に長い軸を上下（Y）にし、全長を1にする。
// 頭の向きは「端の厚み」で決める（尾びれは薄く、頭は厚い）。外れたら「前後を反転」で直せる。
const MODEL = {};
const gltf = new GLTFLoader();
function normalizeModel(root, flipX, flipY, fixed, rotX) {
  root.updateMatrixWorld(true);
  const parts = [];
  root.traverse(o => { if (o.isMesh && o.geometry?.attributes.position) { const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld); if (rotX) g.applyMatrix4(new THREE.Matrix4().makeRotationX(rotX)); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'tangent', 'color'].includes(k)) g.deleteAttribute(k); g.morphAttributes = {}; parts.push({ g, mat: o.material }); } });
  if (!parts.length) throw new Error('メッシュが見つかりません');
  const box = new THREE.Box3(); parts.forEach(p => { p.g.computeBoundingBox(); box.union(p.g.boundingBox); });
  const size = box.getSize(new V3()).toArray(), c = box.getCenter(new V3());
  let ax = [0, 1, 2].sort((a, b) => size[b] - size[a]);
  // glTF は Y が上。高さが2番目でなくても、Y がほぼ同じ長さなら Y を上にする
  if (ax[1] !== 1 && ax[2] === 1 && size[1] > size[ax[1]] * .8) ax = [ax[0], 1, ax[1]];
  if (fixed) ax = [0, 1, 2];
  const L = size[ax[0]];
  const build = (sx, sy) => {
    const e = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; e[0][ax[0]] = sx / L; e[1][ax[1]] = sy / L;
    // 右手系を保つように Z の符号を決める
    const det = (a, b, c) => a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
    e[2][ax[2]] = 1 / L; if (det(e[0], e[1], e[2]) < 0) e[2][ax[2]] = -1 / L;
    const M = new THREE.Matrix4().set(...e[0], 0, ...e[1], 0, ...e[2], 0, 0, 0, 0, 1);
    return M.multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
  };
  // 頭の向きを推定：両端15%の幅（Z）の平均を比べる
  const M0 = build(1, 1), v = new V3(); let wh = 0, nh = 0, wt = 0, nt = 0;
  for (const p of parts) { const a = p.g.attributes.position; for (let i = 0; i < a.count; i += 3) { v.fromBufferAttribute(a, i).applyMatrix4(M0); if (v.x > .35) { wh += Math.abs(v.z); nh++; } else if (v.x < -.35) { wt += Math.abs(v.z); nt++; } } }
  const autoFlip = nh && nt && wh / nh < wt / nt;
  const M = build((autoFlip !== !!flipX) ? -1 : 1, flipY ? -1 : 1);
  for (const p of parts) {
    p.g.applyMatrix4(M); if (!p.g.attributes.normal) p.g.computeVertexNormals();
    const a = p.g.attributes.position, u = new Float32Array(a.count);
    for (let i = 0; i < a.count; i++) u[i] = clamp(.5 - a.getX(i), 0, 1);
    p.g.setAttribute('aU', new THREE.BufferAttribute(u, 1));
  }
  return parts;
}
function modelAssets(key, parts) {
  const sp = SPECIES[key], geo = {}, mat = {};
  parts.forEach((p, i) => {
    const src = Array.isArray(p.mat) ? p.mat[0] : p.mat;
    let m = src && (src.isMeshStandardMaterial || src.isMeshPhysicalMaterial) ? src.clone() : new THREE.MeshStandardMaterial({ map: src?.map || null, color: src?.color || 0xbbbbbb, roughness: .5 });
    m.envMap = fishEnv; m.envMapIntensity = 1.25; m.side = THREE.DoubleSide;
    if (sp.tint) m.color.setRGB(...sp.tint);
    if (sp.ray) {
      // エイ：翼の付け根(0)から先(1)へ。羽ばたきは中心から外へ伝わる
      const a = p.g.attributes.position; let zm = 1e-4; for (let k = 0; k < a.count; k++) zm = Math.max(zm, Math.abs(a.getZ(k)));
      const u = p.g.attributes.aU.array; for (let k = 0; k < a.count; k++) u[k] = clamp(Math.abs(a.getZ(k)) / zm, 0, 1);
    }
    geo['m' + i] = p.g;
    const lo = sp.loco;
    mat['m' + i] = patch(m, sp.ray || !lo.env ? { swim: true, manta: !!sp.ray, amp: sp.amp, wave: sp.wave || 3 } : { swim: true, amp: lo.amp * (sp.ampK ?? 1), wave: lo.wave, env: lo.env });
  });
  return { geo, mat, model: true };
}
// url（文字列）か ArrayBuffer を読み込み、読み終わったら水槽の中のその魚を入れ替える
function loadModel(key, src, opt = {}) {
  const rec = MODEL[key] = { src, flipX: !!opt.flipX, flipY: !!opt.flipY, name: opt.name || src, ready: null, loading: true };
  const done = g => {
    if (MODEL[key] !== rec) return;
    rec.scene = g.scene; rec.loading = false;
    try { rec.ready = modelAssets(key, normalizeModel(g.scene, rec.flipX !== (typeof src === 'string' && !!SPECIES[key].flip), rec.flipY, typeof src === 'string' && SPECIES[key].prenorm, typeof src === 'string' && SPECIES[key].rotX)); }
    catch (e) { rec.error = e.message; flash(`${SPECIES[key].name}のモデルを使えませんでした：${e.message}`, 4000); return; }
    swapGroup(key); fishPanel(); if (opt.onReady) opt.onReady();
  };
  const fail = e => { if (MODEL[key] !== rec) return; rec.loading = false; rec.error = String(e?.message || e); flash(`${SPECIES[key].name}のモデルを読み込めませんでした`, 4000); fishPanel(); };
  if (typeof src === 'string') fetchGLB(src).then(buf => gltf.parse(buf, '', done, fail)).catch(fail); else gltf.parse(src, '', done, fail);
  return rec;
}
// 向きだけ直す（読み込み直さない）
function reorient(key, flipX, flipY) {
  const rec = MODEL[key]; if (!rec?.scene) return;
  rec.flipX = flipX; rec.flipY = flipY; rec.ready = modelAssets(key, normalizeModel(rec.scene, flipX !== (typeof rec.src === 'string' && !!SPECIES[key].flip), flipY, typeof rec.src === 'string' && SPECIES[key].prenorm, typeof rec.src === 'string' && SPECIES[key].rotX)); swapGroup(key);
}
// 作りの形に戻す
function resetModel(key) {
  delete MODEL[key];
  if (SPECIES[key].model) loadModel(key, SPECIES[key].model); else swapGroup(key);
  fishPanel();
}
// 水槽の中の、その種類の群れだけを作り直す（位置は引き継ぐ）
function swapGroup(key) {
  if (!W) return;
  const i = W.groups.findIndex(g => g.key === key); if (i < 0) return;
  const old = W.groups[i], g = new Group(key, old.cap, W);
  g.setCount(old.n);
  const n = old.n * 3; g.p.set(old.p.subarray(0, n)); g.v.set(old.v.subarray(0, n)); g.f.set(old.f.subarray(0, n));
  old.dispose(); W.groups[i] = g;
}

// 位置・進行方向・ロールから行列を直接書き込む（X=前、Y=背、Z=横）
function setBasis(arr, off, px, py, pz, fx, fy, fz, s, roll) {
  let sx = -fz, sz = fx; const l = Math.hypot(sx, sz) || 1e-4; sx /= l; sz /= l;
  let ux = -sz * fy, uy = sz * fx - sx * fz, uz = sx * fy;
  if (roll) { const c = Math.cos(roll), r = Math.sin(roll); ux = ux * c + sx * r; uy = uy * c; uz = uz * c + sz * r; }
  const zx = fy * uz - fz * uy, zy = fz * ux - fx * uz, zz = fx * uy - fy * ux;
  arr[off] = fx * s; arr[off + 1] = fy * s; arr[off + 2] = fz * s; arr[off + 3] = 0;
  arr[off + 4] = ux * s; arr[off + 5] = uy * s; arr[off + 6] = uz * s; arr[off + 7] = 0;
  arr[off + 8] = zx * s; arr[off + 9] = zy * s; arr[off + 10] = zz * s; arr[off + 11] = 0;
  arr[off + 12] = px; arr[off + 13] = py; arr[off + 14] = pz; arr[off + 15] = 1;
}

/* ============ 魚の泳ぎ方（体の動かし方） ============ */
// stride: 尾を1回振るあいだに進む距離（体長の何倍か）  rmin: いちばん小さく曲がれる半径（体長）
// piv: ほとんど止まったまま向きを変える速さ（rad/s、体長10cm前後の魚の値）
// env: 体の各部の横の振れ幅（頭0→尾1、尾で1になる2次式）  wave: 体に乗る波の数（2π/波長）  amp: 尾の振れ幅（体長）
const LOCO = {
  sub:   { stride: .6,  rmin: .22, piv: 1.3, env: [.22, -.62, 1.4], wave: 6,   amp: .075, bank: .1 },   // コイ・金魚など：体の後ろ半分をくねらせる
  car:   { stride: .68, rmin: .3,  piv: 1,   env: [.2, -.82, 1.62], wave: 6.3, amp: .07,  bank: .1 },   // イワシ・ブリなど：後ろ3分の1を中心に
  thun:  { stride: .85, rmin: 1,   piv: .25, env: [.12, -.5, 1.38], wave: 5,   amp: .06,  bank: .16 },  // マグロ・カツオ：胴はほぼ動かさず尾だけ振る
  shark: { stride: .55, rmin: .8,  piv: .15, env: [.3, -.6, 1.3],   wave: 5.4, amp: .085, bank: .2 },   // サメ：ゆっくり大きく
  ang:   { stride: .42, rmin: .12, piv: 1,   env: [.45, .15, .4],   wave: 10,  amp: .09,  bank: .05 },  // ウナギ：体全体を波打たせる
  pec:   { stride: .6,  rmin: .15, piv: 2.2, env: [.2, -.6, 1.4],   wave: 5.5, amp: .06,  bank: .06 },  // チョウチョウウオ・フグなど：ふだんは胸びれで進む
  ray:   { stride: 1.1, rmin: .9,  piv: .3,  env: null, wave: 0, amp: 0, bank: .45 }                    // エイ：翼を羽ばたく
};
const MODE = {
  car: ['sardine', 'fusilier', 'buri', 'oikawa', 'kawamutsu', 'tabira', 'medaka', 'neon', 'rummy', 'chromis', 'mugitsuku'],
  thun: ['maguro', 'katsuo', 'yellowfin'],
  shark: ['shark', 'blueshark', 'hammer', 'nekozame', 'whale'],
  ang: ['unagi'],
  pec: ['kinchaku', 'hatatate', 'lionfish', 'matsukasa', 'fugu', 'parrot', 'angel', 'discus', 'butterfly', 'bluetang', 'yellowtang', 'clown', 'paradise']
};
for (const k in SPECIES) {
  const sp = SPECIES[k];
  let mode = sp.custom === 'manta' || sp.ray ? 'ray' : 'sub';
  for (const m in MODE) if (MODE[m].includes(k)) mode = m;
  sp.loco = Object.assign({ mode }, LOCO[mode]);
}
const wrapA = a => a - TAU * Math.floor((a + Math.PI) / TAU);

/* ============ 魚の群れと個体（ひとつの仕組みで泳がせる） ============ */
// 個体の行動：0 目的地へ泳ぐ / 1 止まって漂う / 2 底や岩をつつく / 3 正面のガラスに寄る / 4 底で休む / 5 仲間について行く
const ST_GO = 0, ST_HOVER = 1, ST_FORAGE = 2, ST_LOOK = 3, ST_REST = 4, ST_FOLLOW = 5;
class Group {
  constructor(key, cap, X) {
    const sp = SPECIES[key], A = assets(key);
    this.key = key; this.sp = sp; this.life = LIFE[key] || {}; this.cap = cap; this.n = 0; this.X = X;
    this.sw = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); this.sw.setUsage(THREE.DynamicDrawUsage);
    this.meshes = []; let im = null;
    for (const part of Object.keys(A.geo)) {
      const src = A.geo[part]; if (!src) continue;
      const g = new THREE.BufferGeometry(); g.index = src.index; for (const k in src.attributes) g.setAttribute(k, src.attributes[k]);
      g.setAttribute('aSw', this.sw);
      const m = new THREE.InstancedMesh(g, A.mat[part], cap);
      if (!im) { im = m.instanceMatrix; im.setUsage(THREE.DynamicDrawUsage); } else m.instanceMatrix = im;
      m.frustumCulled = false; m.count = 0; m.castShadow = part === 'body' || part === 'm0';
      X.sc.add(m); this.meshes.push(m);
    }
    this.im = im;
    const f3 = () => new Float32Array(cap * 3), f1 = () => new Float32Array(cap);
    this.p = f3(); this.v = f3(); this.f = f3(); this.tg = f3();
    this.s = f1(); this.ph = f1(); this.bend = f1(); this.roll = f1();
    this.mul = f1(); this.tm = f1(); this.spd = f1(); this.kick = f1(); this.amp = f1(); this.ang = f1(); this.dir = f1(); this.hy = f1();
    this.th = f1(); this.ps = f1(); this.w = f1(); this.stT = f1(); this.pk = f1(); this.wd = f1(); this.st = new Uint8Array(cap); this.mate = new Int32Array(cap);
    this.grid = new Map();
    this.gt = new V3(); this.gtPh = rnd(0, 100); this.sT = 0; this.smode = 0; this.mc = new V3(); this.ma = rnd(0, TAU);
    const T = X.T, L = sp.size;
    this.lo = sp.loco;
    this.cruise = sp.speed * (T.R && T.R < 1 ? .9 : 1);
    this.scale = sp.custom === 'manta' ? 1 : 1 / 1.25;
    this.burst = sp.burst ?? (L < .08 && sp.beh === 'school');
    const Lv = L * this.scale;
    this.tau = clamp(.06 + .22 * Math.sqrt(Lv), .07, 1.1);         // 向きを変える反応の遅れ（s）：大きい魚ほどゆっくり
    this.kth = clamp(.6 / this.tau, .8, 4);                         // 向きのずれ1radあたりの曲がる速さ
    this.acc = clamp(1.6 / Math.sqrt(Lv + .02), .35, 6);           // 速さの変わりやすさ（1/s）
    this.piv = this.lo.piv * clamp(.35 / Math.sqrt(Lv), .15, 1.5);
  }
  // 水槽の中で、その魚が居てよい範囲
  zoneY(u) { const T = this.X.T; return T.y0 + T.level * u; }
  // 壁から十分離れた点（行き先に使う）
  inner(m) { const T = this.X.T; return Math.min(Math.max(m * 1.6, this.sp.size * .7, T.scale * .04), (T.R ? T.R : Math.min(T.W, T.D) / 2) * .75); }
  randPoint(out, m) {
    const T = this.X.T, z = this.life.zone || [.1, .9];
    let x, zz;
    if (T.R) { const a = rnd(0, TAU), r = Math.sqrt(rand()) * Math.max(T.R - m, .01); x = Math.cos(a) * r; zz = Math.sin(a) * r; }
    else { x = rnd(-T.W / 2 + m, T.W / 2 - m); zz = rnd(-T.D / 2 + m, T.D / 2 - m); }
    const fl = T.fy(x, zz) + m;
    out.set(x, Math.max(fl, rnd(this.zoneY(z[0]), this.zoneY(z[1]))), zz);
    return out;
  }
  // 次の行き先：今の向きから大きく外れない、ほどよく離れた点を選ぶ（岩や流木のそばを好む）
  pickGoal(i, out, near) {
    const T = this.X.T, m = this.inner(this.margin()), P = this.p, i3 = i * 3, X = this.X;
    const fx = Math.cos(this.th[i]), fz = Math.sin(this.th[i]);
    let best = -1e9;
    for (let k = 0; k < 5; k++) {
      const q = this.randPoint(_w, m);
      if (near && X.obst.length && rand() < .6) {
        const o = X.obst[Math.floor(rand() * X.obst.length)], a = rnd(0, TAU), r = o.r + m * .6;
        q.set(o.x + Math.cos(a) * r, Math.max(q.y, o.y + rnd(-.2, .6) * o.r), o.z + Math.sin(a) * r);
        if (T.R) { const rr = Math.hypot(q.x, q.z), lim = T.R - m; if (rr > lim) { q.x *= lim / rr; q.z *= lim / rr; } }
        else { q.x = clamp(q.x, -T.W / 2 + m, T.W / 2 - m); q.z = clamp(q.z, -T.D / 2 + m, T.D / 2 - m); }
        q.y = clamp(q.y, T.fy(q.x, q.z) + m * .8, T.y0 + T.level - m);
      }
      const ex = q.x - P[i3], ez = q.z - P[i3 + 2], d = Math.hypot(ex, ez) + 1e-4;
      const ahead = (ex * fx + ez * fz) / d;
      const sc = -Math.abs(d / T.scale - .4) * 2 + ahead * .8 + rnd(0, .5);
      if (sc > best) { best = sc; out.copy(q); }
    }
    return out;
  }
  spawn(i) {
    const sp = this.sp, m = this.margin(), q = this.randPoint(new V3(), this.inner(m));
    if (this.X.T.tornado && sp.beh === 'school') { const a = rnd(0, TAU), r = this.X.T.R * rnd(.3, .6); q.set(Math.cos(a) * r, this.zoneY(rnd(.25, .75)), Math.sin(a) * r); }
    if (this.life.zone && this.life.zone[1] <= .1) q.y = this.X.T.fy(q.x, q.z) + sp.size * .25;
    this.p.set([q.x, q.y, q.z], i * 3);
    const h = rnd(0, TAU); this.th[i] = h; this.ps[i] = 0; this.w[i] = 0;
    this.v.set([Math.cos(h) * this.cruise, 0, Math.sin(h) * this.cruise], i * 3); this.f.set([Math.cos(h), 0, Math.sin(h)], i * 3);
    this.spd[i] = this.cruise * rnd(.5, .9); this.kick[i] = 0; this.amp[i] = .6; this.pk[i] = 0;
    this.s[i] = sp.size * this.scale * (sp.beh === 'cruise' ? rnd(.85, 1.08) : rnd(.82, 1.15));
    this.ph[i] = rnd(0, TAU); this.mul[i] = rnd(.75, 1.15); this.tm[i] = rnd(0, 4); this.wd[i] = rnd(0, 100);
    this.st[i] = sp.beh === 'bottom' && rand() < .5 ? ST_REST : ST_GO; this.stT[i] = rnd(2, 8); this.mate[i] = -1;
    this.pickGoal(i, q, true); this.tg.set([q.x, q.y, q.z], i * 3);
    this.ang[i] = rnd(0, TAU); this.dir[i] = rand() < .5 ? -1 : 1; this.hy[i] = rnd(.3, .9);
  }
  margin() { return Math.max(this.sp.size * (this.sp.custom === 'manta' ? .55 : .45), .01); }
  setCount(n) {
    n = clamp(Math.round(n), 0, this.cap);
    for (let i = this.n; i < n; i++) this.spawn(i);
    this.n = n; for (const m of this.meshes) m.count = n;
  }
  // 単独で泳ぐ魚の次の行動を決める
  nextState(i) {
    const sp = this.sp, life = this.life, T = this.X.T, beh = sp.beh, n = this.n;
    const W = beh === 'bottom'
      ? [[ST_REST, .55], [ST_GO, .35], [ST_FORAGE, .1]]
      : beh === 'home' ? [[ST_GO, .6], [ST_HOVER, .4]]
      : [[ST_GO, .42], [ST_HOVER, life.hover ?? .15], [ST_FORAGE, life.forage ?? .18], [ST_LOOK, T.R || T.kind === 'wall' ? 0 : (life.look ?? .08)], [ST_FOLLOW, n > 1 ? (life.follow ?? .08) : 0]];
    let tot = 0; for (const [, w] of W) tot += w;
    let r = rand() * tot, st = ST_GO; for (const [s, w] of W) { if ((r -= w) <= 0) { st = s; break; } }
    const m = this.inner(this.margin()), q = _w, i3 = i * 3, L = sp.size;
    this.st[i] = st; this.pk[i] = 0;
    if (st === ST_GO) {
      if (beh === 'home' && this.X.home) q.copy(this.X.home).add(_v.set(rnd(-1, 1), rnd(0, 1.2), rnd(-1, 1)).multiplyScalar(L * 2.2));
      else this.pickGoal(i, q, true);
      if (beh === 'bottom') q.y = T.fy(q.x, q.z) + L * .3;
      this.stT[i] = rnd(6, 14); this.mul[i] = rnd(.75, 1.15);
    } else if (st === ST_HOVER) { q.set(this.p[i3], this.p[i3 + 1], this.p[i3 + 2]); this.stT[i] = rnd(2, 7); }
    else if (st === ST_FORAGE) {
      this.pickGoal(i, q, true); q.y = T.fy(q.x, q.z) + L * .35;
      this.stT[i] = rnd(5, 11); this.mul[i] = rnd(.7, .95);
    } else if (st === ST_LOOK) {
      q.set(rnd(-T.W * .35, T.W * .35), this.zoneY(rnd(.35, .7)), T.D / 2 - this.margin() - L * .5);
      q.y = Math.max(q.y, T.fy(q.x, q.z) + m);
      this.stT[i] = rnd(8, 14); this.mul[i] = rnd(.8, 1);
    } else if (st === ST_REST) {
      this.pickGoal(i, q, true); q.y = T.fy(q.x, q.z) + L * .14; this.stT[i] = rnd(6, 18);
    } else if (st === ST_FOLLOW) { this.mate[i] = (i + 1 + Math.floor(rand() * (n - 1))) % n; this.stT[i] = rnd(5, 12); q.set(this.p[i3], this.p[i3 + 1], this.p[i3 + 2]); }
    this.tg.set([q.x, q.y, q.z], i3);
    this.kick[i] = 0; // 0 = まだ着いていない
  }
  // 群れの行き先：水槽の中の離れた点へ向かう「移動」と、その場で渦を巻く「たむろ」を切り替える
  schoolGoal(dt, t, cx, cy, cz, hx, hz) {
    const T = this.X.T, life = this.life, m = this.inner(this.margin()), z = life.zone || [.2, .8];
    this.sT -= dt;
    const d = Math.hypot(this.gt.x - cx, this.gt.z - cz, (this.gt.y - cy) * 2);
    if (this.sT < 0 || (this.smode === 0 && d < T.scale * .12)) {
      this.smode = rand() < (life.mill ?? .3) ? 1 : 0;
      if (this.smode === 1) { this.mc.set(cx, cy, cz); this.sT = rnd(6, 14); }
      else {
        let best = -1e9; const hl = Math.hypot(hx, hz) || 1;
        for (let k = 0; k < 6; k++) {
          let x, zz;
          if (T.R) { const a = rnd(0, TAU), r = Math.sqrt(rnd(.1, 1)) * (T.R - m) * .75; x = Math.cos(a) * r; zz = Math.sin(a) * r; }
          else { x = rnd(-1, 1) * (T.W / 2 - m) * .8; zz = rnd(-1, 1) * (T.D / 2 - m) * .7; }
          const y = this.zoneY(lerp(z[0], z[1], rnd(.2, .8)));
          const ex = x - cx, ez = zz - cz, dd = Math.hypot(ex, ez) + 1e-4, ahead = (ex * hx + ez * hz) / dd / hl;
          const sc = -Math.abs(dd / T.scale - .5) * 2 + (rand() < .2 ? -ahead : ahead) * .9 + rnd(0, .4);
          if (sc > best) { best = sc; this.gt.set(x, y, zz); }
        }
        this.sT = rnd(9, 20);
      }
    }
    if (this.smode === 1) {
      this.ma += dt * .35 * (this.gtPh > 50 ? 1 : -1);
      const r = Math.min(T.R ? T.R * .3 : Math.min(T.W, T.D) * .25, this.sp.size * 6);
      this.gt.set(this.mc.x + Math.cos(this.ma) * r, this.mc.y + Math.sin(t * .2) * this.sp.size, this.mc.z + Math.sin(this.ma) * r);
      if (T.R) { const rr = Math.hypot(this.gt.x, this.gt.z), lim = T.R - m; if (rr > lim) { this.gt.x *= lim / rr; this.gt.z *= lim / rr; } }
      else { this.gt.x = clamp(this.gt.x, -T.W / 2 + m, T.W / 2 - m); this.gt.z = clamp(this.gt.z, -T.D / 2 + m, T.D / 2 - m); }
    }
  }
  step(dt, t) {
    const X = this.X, T = X.T, sp = this.sp, life = this.life, n = this.n; if (!n) return;
    const P = this.p, V = this.v, F = this.f, arr = this.im.array, sw = this.sw.array, lo = this.lo;
    const L = sp.size, m = this.margin(), cr = this.cruise, beh = sp.beh;
    const school = beh === 'school', tornado = school && T.tornado;
    // 群れ全体の中心と向き
    if (school && !tornado) {
      let cx = 0, cy = 0, cz = 0, hx = 0, hz = 0;
      for (let i = 0; i < n; i++) { cx += P[i * 3]; cy += P[i * 3 + 1]; cz += P[i * 3 + 2]; hx += F[i * 3]; hz += F[i * 3 + 2]; }
      this.schoolGoal(dt, t, cx / n, cy / n, cz / n, hx, hz);
    }
    // 近所を探すための格子
    let R = L * (life.R || 5), inv = 1 / R, grid = this.grid;
    const key = (x, y, z) => (x * 73856093) ^ (y * 19349663) ^ (z * 83492791);
    if (school) {
      grid.clear();
      for (let i = 0; i < n; i++) { const k = key(Math.floor(P[i * 3] * inv), Math.floor(P[i * 3 + 1] * inv), Math.floor(P[i * 3 + 2] * inv)); let b = grid.get(k); if (!b) grid.set(k, b = []); b.push(i); }
    }
    const R2 = R * R, sepR = L * (life.sep || 1.5), sepR2 = sepR * sepR;
    const ray = X.ray, preds = X.preds, food = X.food;
    const top = T.y0 + T.level - m * .8;
    const ea = 1 - Math.exp(-dt / .08);
    for (let i = 0; i < n; i++) {
      const i3 = i * 3; let px = P[i3], py = P[i3 + 1], pz = P[i3 + 2];
      const Li = this.s[i];
      let th = this.th[i], ps = this.ps[i], spd = this.spd[i];
      const fx0 = F[i3], fy0 = F[i3 + 1], fz0 = F[i3 + 2];
      let dx = 0, dy = 0, dz = 0, boost = 1, want = cr * this.mul[i], psd = null, hold = false, peck = false;
      // ---- それぞれの暮らし方 ----
      if (school) {
        let c = 0, cx = 0, cy = 0, cz = 0, ax = 0, ay = 0, az = 0, sx = 0, sy = 0, sz = 0, vs = 0;
        const gx = Math.floor(px * inv), gy = Math.floor(py * inv), gz = Math.floor(pz * inv);
        search: for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let e = -1; e < 2; e++) {
          const Lst = grid.get(key(gx + a, gy + b, gz + e)); if (!Lst) continue;
          for (const j of Lst) {
            if (j === i) continue;
            const j3 = j * 3, ex = P[j3] - px, ey = P[j3 + 1] - py, ez = P[j3 + 2] - pz, d2 = ex * ex + ey * ey + ez * ez;
            if (d2 > R2) continue;
            const dd = Math.sqrt(d2) + 1e-5;
            if (d2 < sepR2) { const k = (sepR - dd) / sepR / dd; sx -= ex * k; sy -= ey * k; sz -= ez * k; }
            // 真後ろの仲間は見えない
            if ((ex * fx0 + ey * fy0 + ez * fz0) / dd < -.55) continue;
            c++; cx += ex; cy += ey; cz += ez; ax += F[j3]; ay += F[j3 + 1]; az += F[j3 + 2]; vs += this.spd[j];
            if (c > 12) break search;
          }
        }
        if (c) {
          dx += ax / c * life.ali + cx / c / R * life.coh * 2; dy += ay / c * life.ali + cy / c / R * life.coh * 2; dz += az / c * life.ali + cz / c / R * life.coh * 2;
        }
        dx += sx * 2.2; dy += sy * 2.2; dz += sz * 2.2;
        if (tornado) {
          const ring = T.R * .42 * (.85 + .2 * Math.sin(py * .8 + t * .4)), r = Math.hypot(px, pz) + 1e-3, cy0 = this.zoneY(.52), hh = T.level * .3;
          const pull = (ring - r) / ring * 3;
          dx += (-pz / r * 2.2 + px / r * pull) * 1.2; dz += (px / r * 2.2 + pz / r * pull) * 1.2;
          dy += Math.abs(py - cy0) > hh ? -Math.sign(py - cy0) * 1.2 : Math.sin(t * .3 + r * 2) * .25;
          want = cr * 1.1;
        } else {
          const ex = this.gt.x - px, ey = this.gt.y - py, ez = this.gt.z - pz, d = Math.hypot(ex, ey, ez) + 1e-4, k = life.goal * (this.smode ? .8 : 1) * Math.min(d / (T.scale * .2), 1.4) / d;
          dx += ex * k; dy += ey * k * 1.2; dz += ez * k;
          want = cr * (this.smode ? .7 : 1.05) * (.9 + .2 * this.hy[i]);
        }
        if (c) want = lerp(want, clamp(vs / c, cr * .5, cr * 1.3), .4);   // まわりの仲間と速さをそろえる（逃げている仲間につられすぎない）
      } else if (beh === 'cruise') {
        // 大きな生き物：水槽の外周に沿ってゆったり回る
        const rx = (T.R ? T.R : T.W / 2) - m * 1.1 - (T.R ? 0 : T.W * .08), rz = (T.R ? T.R : T.D / 2) - m * 1.1;
        const fr = .55 + .35 * this.hy[i];
        const tx = Math.cos(this.ang[i]) * rx * fr, tz = Math.sin(this.ang[i]) * rz * fr;
        const z = life.zone, ty = this.zoneY(lerp(z[0], z[1], .5 + .5 * Math.sin(this.ang[i] * 1.3 + this.hy[i] * 9)));
        const ex = tx - px, ey = ty - py, ez = tz - pz, d = Math.hypot(ex, ey, ez) + 1e-4;
        if (d < Math.max(L * .9, Math.min(rx, rz) * .35)) this.ang[i] += this.dir[i] * .45;
        dx += ex / d * 1.4; dy += ey / d * .8; dz += ez / d * 1.4;
        for (const q of preds) {
          if (q.g === this && q.i === i) continue;
          const ex2 = px - q.x, ey2 = py - q.y, ez2 = pz - q.z, rr = (L + q.L) * .55, d2 = ex2 * ex2 + ey2 * ey2 + ez2 * ez2;
          if (d2 < rr * rr) { const dd = Math.sqrt(d2) + 1e-4, k = (rr - dd) / rr * 2.5 / dd; dx += ex2 * k; dy += ey2 * k * .5; dz += ez2 * k; }
        }
        want = cr * (.85 + .15 * Math.sin(t * .1 + i * 1.7));
      } else {
        // 単独で泳ぐ魚：行動を切り替えながら暮らす
        this.stT[i] -= dt;
        let st = this.st[i];
        const tx = this.tg[i3], ty = this.tg[i3 + 1], tz = this.tg[i3 + 2];
        let ex = tx - px, ey = ty - py, ez = tz - pz, d = Math.hypot(ex, ey, ez) + 1e-4;
        const arrive = Math.max(L * .8, T.scale * .025);
        if (st === ST_FOLLOW) {
          const j = this.mate[i], j3 = j * 3;
          if (j >= 0 && j < n) {
            const bx = P[j3] - F[j3] * L * 1.3, by = P[j3 + 1] - F[j3 + 1] * L * 1.3, bz = P[j3 + 2] - F[j3 + 2] * L * 1.3;
            ex = bx - px; ey = by - py; ez = bz - pz; d = Math.hypot(ex, ey, ez) + 1e-4;
            want = clamp(this.spd[j] * (d > L * 2 ? 1.3 : .95), cr * .3, cr * 1.4);
          } else this.stT[i] = -1;
          dx += ex / d * 1.6; dy += ey / d * 1.6; dz += ez / d * 1.6;
        } else if (this.kick[i] === 0 && st !== ST_HOVER) {
          // 行き先へ向かう途中
          dx += ex / d * 1.6; dy += ey / d * 1.6; dz += ez / d * 1.6;
          want = cr * this.mul[i] * (st === ST_GO ? 1 : clamp(d / (L * 3), .45, 1));
          if (beh === 'home') want *= 1.15;
          if (d < arrive) { if (st === ST_GO) this.stT[i] = -1; else { this.kick[i] = 1; this.stT[i] = st === ST_LOOK ? rnd(3, 7) : st === ST_FORAGE ? rnd(4, 10) : this.stT[i]; } }
        } else if (st === ST_HOVER || st === ST_REST || st === ST_LOOK) {
          // その場にとどまる：胸びれで姿勢を保ち、向きだけゆっくり変える
          hold = true;
          this.wd[i] += dt * (st === ST_REST ? .05 : .25);
          const back = d > L * (st === ST_LOOK ? .9 : 1.3);
          if (back && st !== ST_REST) { dx += ex / d; dy += ey / d; dz += ez / d; want = cr * .3; }   // 離れすぎたら短く泳いで戻る
          else {
            let ht = this.th[i] + Math.sin(this.wd[i]) * .6 * dt;
            if (st === ST_LOOK) ht = Math.PI / 2 + Math.sin(this.wd[i] * 1.3) * .45;   // 正面（見ている人）のほうを向く
            dx += Math.cos(ht); dz += Math.sin(ht); dy += ey / d * .3;
            want = st === ST_REST ? 0 : cr * .03;
          }
          if (st === ST_REST) psd = 0;
        } else if (st === ST_FORAGE) {
          // 底をつつく：頭を下げてゆっくり進み、ときどき短く突っ込む
          psd = -.38;
          this.pk[i] -= dt;
          if (this.pk[i] < -rnd(.6, 1.8)) {
            this.pk[i] = rnd(.15, .3);
            const a = this.th[i] + rnd(-1.2, 1.2), r = L * rnd(.4, 1.1);
            let nx = px + Math.cos(a) * r, nz = pz + Math.sin(a) * r;
            if (T.R) { const rr = Math.hypot(nx, nz), lim = T.R - m * 1.4; if (rr > lim) { nx *= lim / rr; nz *= lim / rr; } }
            else { nx = clamp(nx, -T.W / 2 + m * 1.4, T.W / 2 - m * 1.4); nz = clamp(nz, -T.D / 2 + m * 1.4, T.D / 2 - m * 1.4); }
            this.tg.set([nx, T.fy(nx, nz) + L * .3, nz], i3);
          }
          peck = this.pk[i] > 0;
          dx += ex / d * 1.2; dy += ey / d * 1.2; dz += ez / d * 1.2;
          want = peck ? cr * .65 : cr * .08;
        }
        if (this.stT[i] < 0) this.nextState(i);
        // 同じ種類どうしは少し離れる
        for (let j = 0; j < n; j++) {
          if (j === i) continue;
          const j3 = j * 3, ex2 = px - P[j3], ey2 = py - P[j3 + 1], ez2 = pz - P[j3 + 2], d2 = ex2 * ex2 + ey2 * ey2 + ez2 * ez2, rr = L * 1.3;
          if (d2 < rr * rr) { const dd = Math.sqrt(d2) + 1e-5, k = (rr - dd) / rr * 2 / dd; dx += ex2 * k; dy += ey2 * k; dz += ez2 * k; }
        }
      }
      // ---- 岩をよける ----
      for (const o of X.obst) {
        const ex = px - o.x, ey = py - o.y, ez = pz - o.z, rr = o.r + m, d2 = ex * ex + ey * ey + ez * ez;
        if (d2 < rr * rr * 1.5) { const dd = Math.sqrt(d2) + 1e-5, k = Math.max(0, (rr * 1.22 - dd) / rr) * 3 / dd; dx += ex * k; dy += ey * k; dz += ez * k; }
      }
      // ---- 天敵・カーソルから逃げる ----
      if (beh !== 'cruise') {
        for (const q of preds) {
          const ex = px - q.x, ey = py - q.y, ez = pz - q.z, rr = q.L * .55 + L * 4, d2 = ex * ex + ey * ey + ez * ez;
          if (d2 < rr * rr) { const dd = Math.sqrt(d2) + 1e-4, k = (rr - dd) / rr * 5 / dd; dx += ex * k; dy += ey * k * .5; dz += ez * k; boost = Math.max(boost, 1 + (rr - dd) / rr * 1.6); }
        }
        // カーソルは動かしたときだけ驚く（止めておくと、すぐに慣れる）
        if (ray.on && ray.act > .05) {
          const ox = px - ray.o.x, oy = py - ray.o.y, oz = pz - ray.o.z, tt = ox * ray.d.x + oy * ray.d.y + oz * ray.d.z;
          if (tt > 0) {
            const qx = ox - ray.d.x * tt, qy = oy - ray.d.y * tt, qz = oz - ray.d.z * tt, d2 = qx * qx + qy * qy + qz * qz, r = Math.max(T.scale * .1, L * 2.5);
            if (d2 < r * r) { const dd = Math.sqrt(d2) + 1e-5, k = (r - dd) / r * 6 * ray.act / dd; dx += qx * k; dy += qy * k; dz += qz * k; boost = Math.max(boost, 1 + (r - dd) / r * 1.8 * ray.act); }
          }
        }
        // ---- エサ ----
        if (food.n) {
          let best = -1, bd = (T.scale * .45) ** 2;
          for (let k = 0; k < food.n; k++) { const f3 = k * 3, ex = food.p[f3] - px, ey = food.p[f3 + 1] - py, ez = food.p[f3 + 2] - pz, d2 = ex * ex + ey * ey + ez * ez; if (d2 < bd) { bd = d2; best = k; } }
          if (best >= 0) {
            const f3 = best * 3, ex = food.p[f3] - px, ey = food.p[f3 + 1] - py, ez = food.p[f3 + 2] - pz, d = Math.sqrt(bd) + 1e-5;
            dx += ex / d * 4; dy += ey / d * 4; dz += ez / d * 4; boost = Math.max(boost, 1.7); hold = false; psd = null;
            want = Math.max(want, cr);
            if (d < Math.max(L * .45, .008)) food.eat(best);
          }
        }
      }
      if (boost > 1.05) { want = Math.max(want, cr); hold = false; }
      // ---- 壁・底・水面の手前で向きを変える（曲がれる半径のぶん先を見る） ----
      const wmax0 = spd / (lo.rmin * Li) + this.piv;
      const look = beh === 'cruise' ? spd * 2.4 + Math.min(spd / Math.max(wmax0, .05), T.scale * .3) + L * .6
        : spd * (this.tau * 2.5 + .25) + Math.min(spd / Math.max(wmax0, .05), T.scale * .3) * 1.3 + L * .15;   // 反応の遅れ＋曲がれる半径のぶん先を見る
      const qx = px + fx0 * look, qy = py + fy0 * look, qz = pz + fz0 * look;
      const wk = beh === 'cruise' ? 3 : 6;
      let urg = 0;
      if (T.R) {
        const r = Math.hypot(qx, qz), lim = T.R - m;
        if (r > lim) { const e = (r - lim) / look; dx -= qx / r * e * wk; dz -= qz / r * e * wk; urg = Math.max(urg, e); }
      } else {
        const x0 = -T.W / 2 + m, x1 = T.W / 2 - m, z0 = -T.D / 2 + m, z1 = T.D / 2 - m;
        if (qx < x0) { const e = (x0 - qx) / look; dx += e * wk; urg = Math.max(urg, e); } else if (qx > x1) { const e = (qx - x1) / look; dx -= e * wk; urg = Math.max(urg, e); }
        if (qz < z0) { const e = (z0 - qz) / look; dz += e * wk; urg = Math.max(urg, e); } else if (qz > z1) { const e = (qz - z1) / look; dz -= e * wk; urg = Math.max(urg, e); }
      }
      const fl = T.fy(qx, qz) + m * .6;
      if (qy < fl && psd !== 0) dy += (fl - qy) / look * wk;
      if (qy > top) dy -= (qy - top) / look * wk;
      if (urg > .05 && hold) { hold = false; want = Math.max(want, cr * .4); }
      // ---- 頭の向き：ずれに応じた速さで、なめらかに曲がり始め、なめらかに戻す ----
      const hd = Math.hypot(dx, dz);
      if (hd > 1e-4) {
        let e = wrapA(Math.atan2(dz, dx) - th);
        if (Math.abs(e) > 2.3) {                                             // 大きく向きを変えるときは、広い側（水槽の中央側）へ回る
          const cx = -px, cz = -pz, side = -Math.sin(th) * cx + Math.cos(th) * cz;
          if (Math.abs(side) > T.scale * .03) this.dir[i] = side > 0 ? 1 : -1;
          e = this.dir[i] * Math.abs(e);
        }
        const wmax = wmax0 * (boost > 1.2 ? 1.7 : 1) * (1 + Math.min(urg, 1));
        const wd = clamp(e * this.kth * (1 + Math.min(urg, 1)), -wmax, wmax);
        this.w[i] += (wd - this.w[i]) * (1 - Math.exp(-dt / (this.tau * (boost > 1.2 ? .5 : 1))));
      } else this.w[i] *= Math.exp(-dt / this.tau);
      th = wrapA(th + this.w[i] * dt);
      // 上下の向き：魚は体を水平に保ちたがる
      const plim = sp.custom === 'manta' ? .3 : beh === 'bottom' ? .45 : .4;
      if (psd === null) psd = clamp(Math.atan2(dy * (beh === 'bottom' ? 1 : .6), Math.max(hd, 1e-3)), -plim, plim);
      ps += (psd - ps) * (1 - Math.exp(-dt / (this.tau * 3)));
      const cp = Math.cos(ps); let fx = cp * Math.cos(th), fy = Math.sin(ps), fz = cp * Math.sin(th);
      // ---- 速さ ----
      const cs = hd > 1e-4 ? (fx * dx + fz * dz) / hd : 1;
      const big = clamp(Li / (T.R ? T.R * 2 : Math.min(T.W, T.D)) * 2.5, 0, 1);   // 水槽に対して体が大きいほど、曲がるときにしっかり減速する
      let tw = want * boost * (hold ? 1 : (.75 - .3 * big) + (.25 + .3 * big) * Math.max(0, cs));
      if (urg > .3) tw *= 1 - .35 * Math.min(urg - .3, 1);
      let thrust;
      if (this.burst && boost < 1.3 && !hold && tw > cr * .3) {
        // 小さな魚：尾を数回振って加速し、すっと滑る
        if (this.pk[i] > 0) { this.pk[i] -= dt; spd += (tw * 1.35 - spd) * (1 - Math.exp(-dt * this.acc * 1.3)); thrust = 1.15; }
        else { spd *= Math.exp(-dt * 1.1); thrust = .12; if (spd < tw * (.72 + .1 * this.hy[i])) this.pk[i] = rnd(.14, .26); }
      } else {
        const up = tw > spd;
        spd += (tw - spd) * (1 - Math.exp(-dt * this.acc * (up ? 1 : .55) * (boost > 1.2 ? 2.5 : 1)));
        thrust = up ? clamp(.6 + .45 * spd / cr + (tw - spd) / cr * 1.4, .3, 1.35) : clamp(.25 + .55 * spd / cr, .12, 1);
        if (spd < cr * .2) thrust = .22;                                       // ほぼ止まっているときは小さくゆっくり
        if (lo.mode === 'pec' && boost < 1.2 && spd < cr * 1.3) thrust *= .4;  // ふだんは胸びれで進む魚
      }
      if (peck) thrust = Math.max(thrust, .8);
      spd = clamp(spd, 0, cr * 3.2);
      this.amp[i] += (thrust - this.amp[i]) * (1 - Math.exp(-dt * 6));
      // 体の向きに沿って進む（横滑りや後ろ向きには進まない）
      const vx = fx * spd, vy = fy * spd, vz = fz * spd;
      px += vx * dt; py += vy * dt; pz += vz * dt;
      // 外へ出ないように押しとどめる：当たったときは壁に沿う向きへ逃がす
      let hit = false;
      if (T.R) { const r = Math.hypot(px, pz), lim = T.R - m * .7; if (r > lim) { px *= lim / r; pz *= lim / r; const rc = (fx * px + fz * pz) / lim; if (rc > 0) { fx -= px / lim * rc; fz -= pz / lim * rc; } hit = true; } }
      else {
        const x0 = -T.W / 2 + m * .7, x1 = -x0, z0 = -T.D / 2 + m * .7, z1 = -z0;
        if (px < x0) { px = x0; if (fx < 0) fx = 0; hit = true; } else if (px > x1) { px = x1; if (fx > 0) fx = 0; hit = true; }
        if (pz < z0) { pz = z0; if (fz < 0) fz = 0; hit = true; } else if (pz > z1) { pz = z1; if (fz > 0) fz = 0; hit = true; }
      }
      if (hit) {
        if (Math.hypot(fx, fz) < .15) { fx = -Math.sin(th) * this.dir[i]; fz = Math.cos(th) * this.dir[i]; }
        th = Math.atan2(fz, fx); fx = cp * Math.cos(th); fz = cp * Math.sin(th); spd *= .97;
      }
      const fl2 = T.fy(px, pz) + Math.min(m * .5, L * .2); if (py < fl2) { py = fl2; if (ps < 0) ps *= .5; }
      const tp = T.y0 + T.level - m * .4; if (py > tp) { py = tp; if (ps > 0) ps *= .5; }
      this.spd[i] = spd; this.th[i] = th; this.ps[i] = ps;
      P[i3] = px; P[i3 + 1] = py; P[i3 + 2] = pz; V[i3] = vx; V[i3 + 1] = vy; V[i3 + 2] = vz;
      F[i3] = fx; F[i3 + 1] = fy; F[i3 + 2] = fz;
      // 体のしなり：曲がるときは体全体が通り道の弧に沿う（曲率 × 体長）
      const w = this.w[i];
      this.bend[i] += (clamp(w * Li / Math.max(spd, cr * .5), -1.3, 1.3) - this.bend[i]) * ea;
      // 傾き：曲がる内側へ少しだけ。胸びれで泳ぐ魚は小さく揺れる
      let rl = clamp(-w * lo.bank * clamp(spd / cr, .3, 1.5), -.5, .5);
      if (lo.mode === 'pec') rl += Math.sin(this.ph[i] * .5) * .035 * (1 - clamp(spd / cr, 0, 1) * .5);
      this.roll[i] += (rl - this.roll[i]) * (1 - Math.exp(-dt * 3));
      // 尾びれのリズム：1回振るごとに体長の stride 倍だけ進む。止まっているときは小さくゆっくり
      const fIdle = clamp(.3 / Math.sqrt(Li), .15, 1.8);
      const fr = Math.min(Math.max(spd / (lo.stride * Li) * (this.amp[i] > .9 ? 1.15 : 1), fIdle), 14);
      this.ph[i] += dt * TAU * fr;
      sw[i3] = this.ph[i] % (TAU * 400); sw[i3 + 1] = this.bend[i]; sw[i3 + 2] = clamp(this.amp[i], .1, 1.4);
      setBasis(arr, i * 16, px, py, pz, fx, fy, fz, this.s[i], this.roll[i]);
    }
    this.im.needsUpdate = true; this.sw.needsUpdate = true;
  }
  predList(out) {
    if (this.sp.beh !== 'cruise') return;
    for (let i = 0; i < this.n; i++) out.push({ x: this.p[i * 3], y: this.p[i * 3 + 1], z: this.p[i * 3 + 2], L: this.sp.size * (this.sp.custom === 'manta' ? .7 : 1), g: this, i });
  }
  dispose() { for (const m of this.meshes) { m.parent?.remove(m); m.dispose?.(); } }
}
const _v = new V3(), _w = new V3();

/* ============ クラゲ ============ */
const BELL_V = `uniform float uTime, uPh, uSpd; varying vec3 vN, vV, vL, vWP;
  void main(){
    float p = sin(uTime * uSpd + uPh);
    vec3 pos = position; float k = clamp(1.0 - (pos.y + .19) / 1.19, 0.0, 1.0);
    pos.xz *= 1.0 - .16 * p * (.35 + k);
    pos.xz *= 1.0 + .12 * k * k * (1.0 - p);
    pos.y *= .62 + .08 * p;
    vL = position; vec4 w = modelMatrix * vec4(pos, 1.0); vWP = w.xyz; vec4 mv = viewMatrix * w; vV = -mv.xyz; vN = normalMatrix * normal;
    gl_Position = projectionMatrix * mv;
  }`;
const BELL_F = `uniform vec3 uCol; uniform float uI; varying vec3 vN, vV, vL, vWP; ${K.WATER}
  void main(){
    float fr = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0);
    float rim = smoothstep(.1, -.19, vL.y);
    vec2 q = vL.xz; float g = 0.0;
    for (int k = 0; k < 4; k++) { float a = float(k) * 1.5708 + .785; vec2 c = vec2(cos(a), sin(a)) * .3; float d = length(q - c); g += smoothstep(.16, .11, d) * smoothstep(.04, .09, d); }
    g *= smoothstep(.5, .8, vL.y);
    float a = atan(q.y, q.x);
    float can = pow(abs(sin(a * 8.0)), 30.0) * smoothstep(.95, .2, vL.y) * .35;
    vec3 col = uCol * (.05 + fr * .9 + rim * .7 + can) + vec3(1.0, .55, .75) * g * .5;
    vec3 sc; vec3 T = waterT(vWP, sc);
    gl_FragColor = vec4(col * uI * T, 1.0);
  }`;
const TENT_V = `attribute float aA, aT, aK; uniform float uTime, uPh, uSpd, uLen; varying float vA; varying vec3 vWP;
  void main(){
    float rr = aK > .5 ? .14 * (1.0 - aT * .4) : .98 * (1.0 - .16 * sin(uTime * uSpd + uPh) * 1.35) * (1.0 - aT * .25);
    float len = aK > .5 ? uLen * .55 : uLen;
    vec3 pos = vec3(cos(aA) * rr, -.12 - aT * len, sin(aA) * rr);
    float sw = aT * aT;
    pos.x += sin(uTime * .8 + aT * 5.0 + aA * 3.0 + uPh) * .35 * sw + sin(aT * 14.0 + uTime * 2.0) * .05 * aK;
    pos.z += cos(uTime * .6 + aT * 4.0 + aA * 2.0 + uPh) * .35 * sw;
    vA = (1.0 - aT) * (aK > .5 ? 1.0 : .55);
    vec4 w = modelMatrix * vec4(pos, 1.0); vWP = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
class Jellies {
  constructor(cap, X) {
    this.X = X; this.cap = cap; this.n = 0; this.items = []; this.sp = SPECIES.jelly; this.meshes = [];
    this.I = { value: 1 };
    const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
    this.bellGeo = new THREE.SphereGeometry(1, 48, 20, 0, TAU, 0, Math.PI * .56);
    const A = [], Tt = [], Kk = [];
    const strand = (a, k) => { for (let s = 0; s < 22; s++) { A.push(a, a); Tt.push(s / 22, (s + 1) / 22); Kk.push(k, k); } };
    for (let i = 0; i < 56; i++) strand(i / 56 * TAU, 0);
    for (let arm = 0; arm < 4; arm++) for (let s = 0; s < 7; s++) strand(arm / 4 * TAU + .4 + s * .05, 1);
    this.tGeo = new THREE.BufferGeometry();
    this.tGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(A.length * 3), 3));
    this.tGeo.setAttribute('aA', new THREE.Float32BufferAttribute(A, 1)); this.tGeo.setAttribute('aT', new THREE.Float32BufferAttribute(Tt, 1)); this.tGeo.setAttribute('aK', new THREE.Float32BufferAttribute(Kk, 1));
    for (let i = 0; i < cap; i++) {
      const uni = Object.assign({ uPh: { value: rnd(0, TAU) }, uSpd: { value: rnd(1.3, 2) }, uCol: { value: new THREE.Color() }, uI: this.I, uLen: { value: rnd(.5, 1.1) } }, G);
      const grp = new THREE.Group();
      const bell = new THREE.Mesh(this.bellGeo, new THREE.ShaderMaterial({ uniforms: uni, vertexShader: BELL_V, fragmentShader: BELL_F, side: THREE.DoubleSide, ...add }));
      bell.userData.depth = true; grp.add(bell);
      const lines = new THREE.LineSegments(this.tGeo, new THREE.ShaderMaterial({ uniforms: uni, vertexShader: TENT_V, fragmentShader: `uniform vec3 uCol; uniform float uI; varying float vA; varying vec3 vWP; ${K.WATER} void main(){ vec3 sc; vec3 T = waterT(vWP, sc); gl_FragColor = vec4(uCol * vA * .5 * uI * T, 1.0); }`, ...add }));
      lines.frustumCulled = false; grp.add(lines);
      grp.visible = false; X.sc.add(grp);
      this.items.push({ grp, uni, v: new V3(), hue: rnd(-.04, .04), s: this.sp.size * .5 * rnd(.6, 1.15) });
      this.meshes.push(grp);
    }
  }
  setCount(n) {
    n = clamp(Math.round(n), 0, this.cap); const T = this.X.T;
    for (let i = this.n; i < n; i++) { const it = this.items[i], a = rnd(0, TAU), r = Math.sqrt(rand()) * (T.R - it.s * 1.6); it.grp.position.set(Math.cos(a) * r, T.y0 + rnd(.2, .9) * T.level, Math.sin(a) * r); it.grp.scale.setScalar(it.s); }
    this.items.forEach((it, i) => it.grp.visible = i < n); this.n = n;
  }
  step(dt, t) {
    const T = this.X.T, lc = G.uLampCol.value;
    for (let i = 0; i < this.n; i++) {
      const it = this.items[i], p = it.grp.position, u = it.uni, s = it.s;
      const pulse = Math.max(0, Math.sin(t * u.uSpd.value + u.uPh.value + 1.2));
      it.v.y += (pulse * .045 - .012) * dt * 2; it.v.y *= 1 - dt * .8;
      it.v.x += Math.sin(t * .13 + i * 1.7) * .004 * dt; it.v.z += Math.cos(t * .11 + i) * .004 * dt; it.v.x *= 1 - dt * .3; it.v.z *= 1 - dt * .3;
      p.addScaledVector(it.v, dt);
      const r = Math.hypot(p.x, p.z), lim = T.R - s * 1.4; if (r > lim) { p.x *= lim / r; p.z *= lim / r; it.v.x *= -.5; it.v.z *= -.5; }
      if (p.y > T.y0 + T.level - s * .8) { p.y = T.y0 + T.level - s * .8; it.v.y = -.01; }
      if (p.y < T.y0 + s * 1.5) { p.y = T.y0 + s * 1.5; it.v.y = .02; }
      u.uCol.value.copy(lc).offsetHSL(it.hue, 0, 0).lerp(_c.set(1, 1, 1), .25);
      it.grp.rotation.z = Math.sin(t * .2 + i) * .15; it.grp.rotation.x = Math.cos(t * .17 + i) * .15;
    }
  }
  predList() {}
  dispose() { for (const it of this.items) it.grp.parent?.remove(it.grp); }
}
const _c = new THREE.Color();

/* ============ エサ ============ */
class Food {
  constructor(X) {
    this.X = X; this.cap = 120; this.n = 0; this.p = new Float32Array(this.cap * 3); this.v = new Float32Array(this.cap);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setDrawRange(0, 0);
    const T = X.T;
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: Object.assign({ uSz: { value: T.scale * .006 }, uPR: { value: 1 } }, G), transparent: true, depthWrite: false,
      vertexShader: 'uniform float uSz, uPR; varying vec3 vWP; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vWP = w.xyz; vec4 mv = viewMatrix * w; gl_Position = projectionMatrix * mv; gl_PointSize = uSz * uPR * 900.0 / -mv.z; }',
      fragmentShader: `uniform vec3 uLampCol; varying vec3 vWP; ${K.WATER} void main(){ float d = length(gl_PointCoord - .5); if (d > .5) discard; vec3 c = vec3(.55, .32, .15) * (uLampCol * .8 + .15); gl_FragColor = vec4(waterTint(c, vWP), smoothstep(.5, .3, d)); }`
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; X.sc.add(this.mesh);
  }
  drop(x, z) {
    const T = this.X.T, r = T.scale * .05;
    for (let k = 0; k < 9 && this.n < this.cap; k++) {
      let px = x + rnd(-r, r), pz = z + rnd(-r, r);
      if (T.R) { const d = Math.hypot(px, pz), lim = T.R * .95; if (d > lim) { px *= lim / d; pz *= lim / d; } }
      else { px = clamp(px, -T.W / 2 * .97, T.W / 2 * .97); pz = clamp(pz, -T.D / 2 * .97, T.D / 2 * .97); }
      this.p.set([px, T.y0 + T.level - .002, pz], this.n * 3); this.v[this.n] = T.scale * rnd(.02, .05); this.n++;
    }
    this.mesh.geometry.setDrawRange(0, this.n);
  }
  eat(k) { const l = --this.n; this.p.copyWithin(k * 3, l * 3, l * 3 + 3); this.v[k] = this.v[l]; this.mesh.geometry.setDrawRange(0, this.n); }
  step(dt, t) {
    const T = this.X.T;
    for (let k = 0; k < this.n; k++) {
      const j = k * 3, fl = T.fy(this.p[j], this.p[j + 2]) + .002;
      if (this.p[j + 1] > fl) { this.p[j + 1] -= this.v[k] * dt; this.p[j] += Math.sin(t * 2 + k) * this.v[k] * .3 * dt; }
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
  }
}

/* ============ 世界をつくる ============ */
let W = null;
function disposeScene(sc) {
  sc.traverse(o => {
    if (o.isInstancedMesh && o.material?.userData?.shared) return;
    o.geometry?.dispose?.();
    const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of ms) { if (Object.values(ASSET).some(a => Object.values(a.mat).includes(m))) continue; for (const k in m) if (m[k]?.isTexture && m[k] !== fishEnv) m[k].dispose(); m.dispose(); }
  });
}
/* ============ 実物スキャンの岩・サンゴ・水草 ============ */
// 水槽ごとに、どのスキャンを使うか。tint は色の掛け合わせ（白いサンゴの骨格に生きた色を付ける）
const ENV = {
  planted: { rock: ['lava', 'scoria'], stem: 'egeria_lo', carpet: 'marsilea_lo', wood: ['dead_quiver_branch_01', 'dead_quiver_branch_02'] },
  monster: { rock: ['lava', 'gabbro', 'scoria'], wood: ['dead_quiver_branch_02', 'dead_quiver_branch_01'] },
  reef: { rock: ['scoria', 'lava'], rockTint: new THREE.Color(1.35, 1.12, 1.25), branch: ['seriatopora', 'pocillopora'], brain: ['goniastrea', 'diploria', 'scolymia'], fan: 'stylaster' },
  goldfish: { rock: ['scoria', 'gabbro'], stem: 'egeria_lo' },
  lake: { rock: ['gabbro', 'lava', 'scoria'], stem: 'egeria_lo', wood: ['dead_quiver_branch_01', 'dead_quiver_branch_02'] },
  kelp: { rock: ['lava', 'scoria', 'gabbro'], rockTint: new THREE.Color(1, 1.08, 1.02) },
  sardine: { rock: ['lava', 'scoria', 'gabbro'], rockTint: new THREE.Color(1.05, 1.12, 1.05) },
  kuroshio: { rock: ['lava', 'scoria', 'gabbro'], rockTint: new THREE.Color(1, 1.08, 1.02) }
};
const ENVM = {};
// スキャンのファイルは .glb をそのまま置かず、Base64 の JSON にして読む（バイナリのファイルは表示画面で読み込めないことがあるため）
function fetchGLB(url) {
  // GitHub Pages などでは .glb をそのまま読む。返せない場所では Base64 にした .glb.json を読む
  return fetch(url).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); }).catch(() => fetchGLB64(url));
}
function fetchGLB64(url) {
  return fetch(url + '.json').then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(b64 => {
    if (Uint8Array.fromBase64) return Uint8Array.fromBase64(b64).buffer;
    const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer;
  });
}
function loadEnv(name) {
  return ENVM[name] ||= fetchGLB('models/env/' + name + '.glb').then(buf => gltf.parseAsync(buf, '')).then(g => {
    let mesh; g.scene.traverse(o => { if (o.isMesh && !mesh) mesh = o; });
    const geo = mesh.geometry, m = mesh.material; geo.computeBoundingBox();
    const nmap = m.emissiveMap; if (nmap) nmap.colorSpace = THREE.NoColorSpace;
    return { geo, map: m.map, nmap, bb: geo.boundingBox, credit: g.parser.json.asset?.extras };
  });
}
function scanMat(e, o = {}) {
  const m = new THREE.MeshStandardMaterial({ map: e.map, color: o.tint ?? 0xffffff, roughness: o.rough ?? .9, side: o.double ? THREE.DoubleSide : THREE.FrontSide });
  // 元のスキャンの細かい凹凸（法線）。複製して並べる水草は向きがばらばらなので使わない
  if (!o.inst && e.nmap) { m.normalMap = e.nmap; m.normalMapType = THREE.ObjectSpaceNormalMap; }
  if (o.glow) { m.emissive = new THREE.Color(o.glow); m.emissiveMap = e.map; K.FLUOR.push(m); }
  return patch(m, o.sway ? { sway: true, trans: !!o.trans, swK: o.swK ?? .1, swF: o.swF ?? 5, base: o.base ?? 0 } : {});
}
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
async function scanProps(X) {
  const T = X.Tb || X.T, E = ENV[T.key]; if (!E || !X.slots.length) return;
  const names = new Set([...(E.rock || []), ...(E.branch || []), ...(E.brain || []), ...(E.wood || []), E.fan, E.stem, E.carpet].filter(Boolean));
  try { await Promise.all([...names].map(loadEnv)); } catch (err) { console.warn('scan props', err); return; }
  if (W !== X) return;
  const R = mulberry(T.key.length * 977 + 3), rr = (a, b) => a + (b - a) * R(), pick = a => a[Math.floor(R() * a.length)];
  const grp = new THREE.Group(); grp.name = 'scans';
  const add = (e, mat, x, y, z, sx, sy, sz, ry) => { const m = new THREE.Mesh(e.geo, mat); m.scale.set(sx, sy, sz); m.rotation.y = ry; m.position.set(x, y - e.bb.min.y * sy, z); m.castShadow = m.receiveShadow = true; grp.add(m); return m; };
  const tl = c => new THREE.Color(c).lerp(new THREE.Color(1, 1, 1), .25);
  const done = [], tips = []; let wi = 0;
  for (const S0 of X.slots) {
    if (S0.k === 'wood' && E.wood) {
      // 流木：元の枝と同じ根元・向き・長さに合わせ、枝先に水草（シダ）を付け直す
      const e = await loadEnv(E.wood[wi++ % E.wood.length]), h = e.bb.max.y - e.bb.min.y, k = S0.len * 1.15 / h;
      const q = new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), S0.dir.clone().normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), rr(0, TAU)));
      const m = new THREE.Mesh(e.geo, scanMat(e, { tint: new THREE.Color(.62, .5, .4), rough: .85 }));
      m.quaternion.copy(q); m.scale.set(k * .72, k, k * .72);
      const off = new V3(0, e.bb.min.y * k, 0).applyQuaternion(q);
      m.position.copy(S0.root).sub(off).addScaledVector(S0.dir, -S0.r0 * 1.5); m.castShadow = m.receiveShadow = true; grp.add(m); m.updateMatrixWorld();
      const pa = e.geo.attributes.position, v = new V3(), cand = [];
      for (let i = 0; i < pa.count; i += 3) { v.fromBufferAttribute(pa, i).applyMatrix4(m.matrixWorld); cand.push(v.clone()); }
      cand.sort((a, b) => b.y - a.y);
      const my = []; for (const c of cand) { if (my.length >= 5) break; if (c.y > T.y0 + T.level - .03) continue; if (my.every(t => t.distanceTo(c) > S0.len * .22)) my.push(c); }
      tips.push(...my); done.push(S0); continue;
    }
    if (S0.k === 'fern') {
      if (!tips.length) continue;
      K.fern(grp, T, tips, S0.n, S0.env); done.push(S0); continue;
    }
    if (S0.k === 'rock' && E.rock) {
      const e = await loadEnv(pick(E.rock)), w = Math.max(e.bb.max.x - e.bb.min.x, e.bb.max.z - e.bb.min.z), sc = S0.r * 2.25 / w, sy = clamp((S0.o.sy || 1) * .95, .65, 1.6);
      add(e, scanMat(e, { tint: E.rockTint }), S0.x, S0.y - S0.r * .3 * sy, S0.z, sc, sc * sy, sc, rr(0, TAU));
    } else if (S0.k === 'branch' && E.branch) {
      const e = await loadEnv(pick(E.branch)), h = e.bb.max.y - e.bb.min.y, sc = S0.s * 1.25 / h, c = tl(S0.tip);
      add(e, scanMat(e, { tint: c, glow: new THREE.Color(S0.tip).multiplyScalar(.6), rough: .7 }), S0.x, S0.y - .01 * S0.s, S0.z, sc, sc, sc, rr(0, TAU));
    } else if (S0.k === 'brain' && E.brain) {
      const e = await loadEnv(pick(E.brain)), w = Math.max(e.bb.max.x - e.bb.min.x, e.bb.max.z - e.bb.min.z), sc = S0.s * 2.1 / w, c = tl(S0.col[1]);
      add(e, scanMat(e, { tint: c, glow: new THREE.Color(S0.col[1]).multiplyScalar(.45), rough: .75 }), S0.x, S0.y - S0.s * .12, S0.z, sc, sc * .85, sc, rr(0, TAU));
    } else if (S0.k === 'fan' && E.fan) {
      const e = await loadEnv(E.fan), h = e.bb.max.y - e.bb.min.y, sc = S0.s / h;
      add(e, scanMat(e, { tint: new THREE.Color(S0.col).lerp(new THREE.Color(1, 1, 1), .35), glow: new THREE.Color(S0.col).multiplyScalar(.3), double: true, sway: true, swK: .12, swF: 4, base: S0.y }), S0.x, S0.y, S0.z, sc, sc, sc, rr(-.5, .5));
    } else if (S0.k === 'stem' && E.stem) {
      // 先が赤い有茎草は、緑のオオカナダモでは置き換えない
      const hsl = {}; new THREE.Color(S0.col[1]).getHSL(hsl); if (hsl.h < .12 || hsl.h > .9) continue;
      const e = await loadEnv(E.stem), h0 = e.bb.max.y - e.bb.min.y, im = new THREE.InstancedMesh(e.geo, scanMat(e, { inst: true, double: true, sway: true, trans: true, base: T.y0, rough: .6 }), S0.n);
      const mt = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler(), p = new V3(), sv = new V3(), col = new THREE.Color();
      for (let i = 0; i < S0.n; i++) {
        const a = rr(0, TAU), r = Math.sqrt(R()) * S0.rad, x = S0.cx + Math.cos(a) * r, z = S0.cz + Math.sin(a) * r, y0 = T.fy(x, z);
        const h = Math.min(S0.hgt * rr(.7, 1.1), T.y0 + T.level - .02 - y0), k = h / h0;
        q.setFromEuler(eu.set(rr(-.12, .12), rr(0, TAU), rr(-.12, .12)));
        p.set(x, y0 - e.bb.min.y * k - .01, z); sv.set(k * .75, k, k * .75);
        im.setMatrixAt(i, mt.compose(p, q, sv)); im.setColorAt(i, col.set(S0.col[1]).lerp(new THREE.Color(1, 1, 1), .6).multiplyScalar(rr(1.7, 2.2)));
      }
      im.castShadow = true; grp.add(im);
    } else if (S0.k === 'carpet' && E.carpet) {
      const e = await loadEnv(E.carpet), n = Math.round(S0.n / 5), w = e.bb.max.x - e.bb.min.x, im = new THREE.InstancedMesh(e.geo, scanMat(e, { inst: true, double: true, sway: true, trans: true, base: T.y0, swK: .15, swF: 30, rough: .55 }), n);
      const mt = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler(), p = new V3(), sv = new V3(), col = new THREE.Color(); const A = S0.area;
      for (let i = 0; i < n; i++) {
        const x = rr(A[0], A[1]), z = rr(A[2], A[3]), k = rr(.026, .04) / w;
        q.setFromEuler(eu.set(rr(-.2, .2), rr(0, TAU), rr(-.2, .2)));
        p.set(x, T.fy(x, z) - e.bb.min.y * k - .004, z); sv.setScalar(k);
        im.setMatrixAt(i, mt.compose(p, q, sv)); im.setColorAt(i, col.setRGB(1, 1, 1).multiplyScalar(rr(.8, 1.2)));
      }
      grp.add(im);
    } else continue;
    done.push(S0);
  }
  (X.deco || X.sc).add(grp); X.scan = { grp, done };
  applyScan();
}
function applyScan() {
  if (!W?.scan) return;
  W.scan.grp.visible = S.scan;
  for (const s0 of W.scan.done) for (const o of s0.hide) o.visible = !S.scan;
}
function build(key) {
  const T = tankAt(key), B = T.base, k = T.k;
  if (W) { W.groups.forEach(g => g.dispose()); disposeScene(W.sc); W.env.dispose(); W.wenv.dispose(); }
  setSeed(key.length * 131 + 7);
  K.FLUOR.length = 0;
  const sc = new THREE.Scene();
  const X = { T, Tb: B, sc, obst: [], groups: [], preds: [], ray: { on: false, act: 0, o: new V3(), d: new V3() }, rayI: { value: .1 }, home: null };
  const scat = new THREE.Color(T.scat), scatTop = new THREE.Color(T.scatTop);
  const lc = new THREE.Color(LIGHTS[lightOf(key)].col);
  X.env = K.roomEnv(pmrem, scatTop, T.room === 'home');
  X.wenv = K.waterEnv(pmrem, lc.clone().multiplyScalar(1.2), scatTop.clone(), scat.clone().multiplyScalar(.5));
  setFishEnv(X.wenv);
  // 部屋と水槽
  if (T.room === 'home') X.fix = K.homeRoom(sc, T, X.env);
  else K.hallRoom(sc, T, X.env, T.kind === 'wall' ? { r: 40, h: 16 } : { r: Math.max(9, T.R * 4.5 + 6), h: Math.max(5, T.y0 + T.H + 2.5) });
  if (T.kind === 'box') K.boxTank(sc, T, X.env);
  else if (T.kind === 'cyl') { K.cylTank(sc, T, X.env); X.fix = K.cylFixtures(sc, T, X.env); }
  else K.viewingWall(sc, T, X.env);
  // 背面のフィルム（箱形の水槽）
  if (T.kind === 'box' && T.backdrop) {
    const tex = makeBackdrop(T.backdrop);
    const bd = new THREE.Mesh(new THREE.PlaneGeometry(T.W - .004, T.level), patch(new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: T.key === 'planted' ? .55 : .25, roughness: 1 })));
    bd.position.set(0, T.y0 + T.level / 2, -T.D / 2 + .004); sc.add(bd);
    X.backdrop = bd.material;
  }
  K.SLOTS.length = 0;
  // 岩・流木・水草などは元の大きさで作り、水槽の倍率に合わせて丸ごと拡大する
  const deco = new THREE.Group(); deco.position.y = T.y0 * (1 - k); deco.scale.setScalar(k); sc.add(deco); X.deco = deco;
  B.build(deco, B, X);
  X.slots = K.SLOTS.slice();
  for (const o of X.obst) { o.x *= k; o.z *= k; o.y = T.y0 + k * (o.y - T.y0); o.r *= k; }
  if (X.home) { X.home.x *= k; X.home.z *= k; X.home.y = T.y0 + k * (X.home.y - T.y0); }
  // ろ過・配管・給排水
  X.gear = K.equipment(sc, T, X.env, T.gear || (T.kind === 'cyl' ? 'cyl' : T.kind === 'wall' ? 'wall' : 'canister'));
  // 解説パネル
  if (T.room === 'home') K.plaque(sc, T.label, .32, .13, new V3(T.W / 2 - .16, T.y0 * .78, T.D / 2 + .041), 0, X.env);
  else if (T.kind === 'cyl') K.plaque(sc, T.label, T.R * .9, T.R * .36, new V3(0, T.y0 * .55, T.R + T.gt + .125), 0, X.env);
  else K.plaque(sc, T.label, 3, 1.2, new V3(T.win.w / 2 + 2.8, 3.2, T.D / 2 + T.gt + .51), 0, X.env);
  // 光
  const hemi = new THREE.HemisphereLight(T.room === 'home' ? 0xffe2c0 : 0x9fc8ff, 0x101010, T.room === 'home' ? .25 : .12); sc.add(hemi);
  const lampY = T.kind === 'wall' ? T.y0 + T.level + 6 : T.y0 + (T.H || T.level) + (T.R ? T.R * .5 + .3 : .25);
  const lamp = new THREE.SpotLight(lc, 3, 0, 1, .55, 0);
  const span = T.R ? T.R : Math.hypot(T.W, T.D) / 2;
  lamp.angle = Math.min(1.35, Math.atan(span / (lampY - T.y0)) * 1.08);
  lamp.position.set(0, lampY, T.kind === 'wall' ? -1 : 0); lamp.target.position.set(0, T.y0, 0);
  lamp.shadow.mapSize.set(2048, 2048); lamp.shadow.camera.near = Math.max(.05, lampY - T.y0 - (T.level + .2) * 1.2); lamp.shadow.camera.far = lampY - T.y0 + 1;
  lamp.shadow.bias = -.0004; lamp.shadow.normalBias = T.scale * .002;
  sc.add(lamp, lamp.target);
  // 水槽の光が部屋を照らす（ガラス面から外へ）
  const ra = T.kind === 'wall' ? new THREE.RectAreaLight(scatTop, 2.2, T.win.w, T.win.y1 - T.win.y0) : T.kind === 'cyl' ? new THREE.RectAreaLight(scatTop, 2, T.R * 1.2, T.level) : new THREE.RectAreaLight(scatTop, 2.5, T.W, T.level);
  if (T.kind === 'wall') ra.position.set(0, (T.win.y0 + T.win.y1) / 2, T.D / 2 + T.gt + .55);
  else if (T.kind === 'cyl') ra.position.set(0, T.y0 + T.level / 2, T.R + .02);
  else ra.position.set(0, T.y0 + T.level / 2, T.D / 2 + T.gt + .002);
  ra.lookAt(ra.position.x, ra.position.y, ra.position.z + 5);
  sc.add(ra);
  if (T.kind === 'cyl') { const rb = ra.clone(); rb.position.z = -ra.position.z; rb.lookAt(0, rb.position.y, rb.position.z - 5); sc.add(rb); X.ra2 = rb; }
  if (T.room === 'home') { const room = new THREE.SpotLight(0xffd2a0, 1.2, 0, .5, .8, 0); room.position.set(1.8, 3.1, 1.6); room.target.position.set(1.2, 0, .4); sc.add(room, room.target); }
  Object.assign(X, { lamp, ra, hemi, scat, scatTop });
  // 生き物
  for (const k of T.species) {
    const sp = SPECIES[k], cap = sp.max;
    const g = sp.beh === 'jelly' ? new Jellies(cap, X) : new Group(k, cap, X);
    g.setCount(countsOf(key)[k] || 0);
    X.groups.push(g);
  }
  X.food = new Food(X);
  G.uCausS.value = 1 / (B.scale * .22);
  W = X; renderPass.scene = sc; gtao.scene = sc; bokeh.scene = sc;
  scanProps(X);
  bloom.strength = T.bloom;
  applyAll(); applyCamera(true);
}
function makeBackdrop([a, b]) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, a); gr.addColorStop(1, b); g.fillStyle = gr; g.fillRect(0, 0, 64, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/* ============ 光と水の設定を反映 ============ */
/* ============ 水の音（ポンプの低い音・流れ・泡のはじける音）：WebAudio で合成 ============ */
let AC = null, SND = null;
function sound() {
  const kind = W ? W.T.gear || (W.T.kind === 'cyl' ? 'cyl' : W.T.kind === 'wall' ? 'wall' : 'canister') : null;
  const want = S.sound && S.gear && !S.paused && kind;
  if (SND && (!want || SND.kind !== kind)) { SND.stop(); SND = null; }
  if (!want || SND) return;
  AC ||= new AudioContext(); AC.resume();
  const P = { hob: [1500, .32, 3.1, 10], canister: [800, .07, .8, 2.5], reef: [1100, .16, 1.6, 4], cyl: [700, .1, .5, 2.5], wall: [380, .28, .35, 6] }[kind] || [800, .1, 1, 3];
  const out = AC.createGain(); out.gain.value = 0; out.connect(AC.destination);
  const buf = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = AC.createBufferSource(); src.buffer = buf; src.loop = true;
  const bp = AC.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = P[0]; bp.Q.value = .7;
  const fg = AC.createGain(); fg.gain.value = P[1]; src.connect(bp).connect(fg).connect(out);
  const lfo = AC.createOscillator(), lg = AC.createGain(); lfo.frequency.value = P[2]; lg.gain.value = P[1] * .55; lfo.connect(lg).connect(fg.gain);
  const hum = AC.createOscillator(), hg = AC.createGain(); hum.frequency.value = 50; hg.gain.value = .01; hum.connect(hg).connect(out);
  src.start(); lfo.start(); hum.start();
  const plop = () => {
    if (!S.bubbles) return;
    const t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain(), f = rnd(450, 1300) * (kind === 'wall' ? .45 : 1);
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * rnd(1.6, 2.6), t + .05);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(rnd(.015, .06), t + .004); g.gain.exponentialRampToValueAtTime(.0004, t + rnd(.04, .1));
    o.connect(g).connect(out); o.start(t); o.stop(t + .14);
  };
  const timer = setInterval(() => { if (Math.random() < P[3] * .1) plop(); }, 100);
  out.gain.setTargetAtTime(.55, AC.currentTime, .4);
  SND = { kind, stop() { out.gain.setTargetAtTime(0, AC.currentTime, .1); clearInterval(timer); setTimeout(() => { src.stop(); lfo.stop(); hum.stop(); out.disconnect(); }, 600); } };
}
function applyAll() {
  if (!W) return;
  const T = W.T, L = LIGHTS[lightOf(T.key)], l = S.light / 100, c = S.clarity / 100;
  const m = lerp(2.4, .22, c);
  G.uAbs.value.set(T.abs[0] * m, T.abs[1] * m, T.abs[2] * m);
  const lc = new THREE.Color(L.col), dim = L.dim || 1;
  G.uLampCol.value.copy(lc).multiplyScalar((.35 + 1.1 * l) * dim * T.lampI);
  G.uCaus.value = T.caus * (.3 + .9 * l) * .12;
  G.uScat.value.copy(W.scat).multiplyScalar(lerp(1.5, .7, c) * (.5 + .7 * l) * dim);
  G.uScatTop.value.copy(W.scatTop).lerp(lc, .2).multiplyScalar(lerp(1.4, .75, c) * (.45 + .8 * l) * dim);
  W.lamp.color.copy(lc); W.lamp.intensity = (.5 + 3.2 * l) * dim * T.lampI;
  W.ra.color.copy(G.uScatTop.value); W.ra.intensity = (.6 + 2.6 * l) * (T.kind === 'wall' ? .8 : 1);
  if (W.ra2) { W.ra2.color.copy(W.ra.color); W.ra2.intensity = W.ra.intensity; }
  W.rayI.value = (.02 + .2 * l) * (T.kind === 'box' ? .55 : 1) * dim;
  // 光の筋は体積で計算するので、板の光の筋は消す
  if (W.shafts) W.shafts.visible = !S.vol;
  G.uVolI.value = S.vol ? W.rayI.value * VOLK * (T.room === 'home' ? 1.2 : 1) * (T.volK ?? 1) / Math.max(T.level, .1) : 0;
  G.uShaftS.value = (T.room === 'home' ? 5.5 : 2.4) / Math.max(T.level, .1);
  volMat.uniforms.uSteps.value = S.hq ? 28 : 14;
  G.uRoomC.value = (.25 + 1.1 * l) * dim * (T.room === 'home' ? .6 : T.kind === 'cyl' ? .15 : .9);
  G.uRoomF.value = (T.kind === 'cyl' ? 5 : 3) / Math.max(T.level, .1);
  for (const mat of K.FLUOR) mat.emissiveIntensity = .05 + .55 * L.act * (.4 + .6 * l);
  if (W.fix?.led) W.fix.led.color.copy(lc).multiplyScalar(2 + 3 * l);
  if (W.fix?.ring) W.fix.ring.color.copy(lc).multiplyScalar(1.5 + 2 * l);
  if (W.backdrop) W.backdrop.emissiveIntensity = (T.key === 'planted' ? .7 : .2) * (.3 + .8 * l) * dim;
  renderer.toneMappingExposure = .75 + .3 * l;
  W.lamp.castShadow = S.hq;
  if (W.bubbles) W.bubbles.mesh.visible = S.bubbles;
  W.gear.parts.visible = S.gear; for (const j of W.gear.jets) j.mesh.visible = S.gear && S.bubbles;
  for (let i = 0; i < 3; i++) { const v = W.gear.src[i]; G.uSrc.value[i].set(...(v && S.gear ? v : [0, 0, 0, 1])); }
  sound();
  gtao.enabled = S.hq; bokeh.enabled = S.dof;
  for (const g of W.groups) g.I && (g.I.value = .35 + .7 * l);
}

/* ============ カメラ ============ */
const camAnim = { t: 1, from: new V3(), to: new V3() };
function camTarget(T) { return new V3(0, T.y0 + (T.cam.ty ?? T.level / 2), T.cam.tz || 0); }
function applyCamera(instant) {
  const T = W.T, c = T.cam;
  camera.fov = c.fov; camera.near = T.scale * .02; camera.far = T.kind === 'wall' ? 160 : T.room === 'hall' ? 60 : 20; camera.updateProjectionMatrix();
  controls.target.copy(camTarget(T));
  controls.minDistance = c.min; controls.maxDistance = c.max;
  controls.minAzimuthAngle = c.az ? -c.az : -Infinity; controls.maxAzimuthAngle = c.az ? c.az : Infinity;
  controls.minPolarAngle = .18 * Math.PI; controls.maxPolarAngle = T.kind === 'wall' ? .52 * Math.PI : .56 * Math.PI;
  view('front', instant);
}
const VIEWS = { front: [0, 1.5, 1], angle: [.62, 1.3, 1.05], top: [.15, .62, .95], near: [-.12, 1.52, .5] };
function view(name, instant) {
  const T = W.T; let [az, pol, dk] = VIEWS[name]; if (T.kind === 'wall' && name === 'top') pol = 1.22;
  // 縦長の画面では、水槽の幅が収まるところまで下がる
  const span = T.kind === 'wall' ? T.win.w * .75 : T.R ? T.R * 2.6 : T.W + .12;
  const hf = Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * camera.aspect);
  const fit = span / 2 / Math.tan(hf) + (T.R ? T.R : T.D / 2);
  const base = Math.min(Math.max(T.cam.d, fit), T.kind === 'wall' ? 30 : T.key === 'sardine' ? 14.5 : 99);
  controls.maxDistance = Math.max(T.cam.max, base * 1.25);
  const d = clamp(base * dk, T.cam.min, controls.maxDistance), tg = camTarget(T);
  const pos = new V3().setFromSphericalCoords(d, pol, az).add(tg);
  if (T.kind !== 'wall' && T.room === 'home') pos.y = Math.max(pos.y, .3);
  controls.target.copy(tg);
  if (instant) { camera.position.copy(pos); camAnim.t = 1; controls.update(); }
  else { camAnim.from.copy(camera.position); camAnim.to.copy(pos); camAnim.t = 0; }
  document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === name)));
}

/* ============ 指・マウス ============ */
const ndc = new THREE.Vector2(), rc = new THREE.Raycaster();
let downAt = null;
canvas.addEventListener('pointermove', e => {
  const r = canvas.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
  if (W) { rc.setFromCamera(ndc, camera); const mv = W.ray.d.distanceTo(rc.ray.direction); W.ray.o.copy(rc.ray.origin); W.ray.d.copy(rc.ray.direction); W.ray.on = !e.buttons; W.ray.act = Math.min(1, W.ray.act + mv * 25); }
});
canvas.addEventListener('pointerleave', () => W && (W.ray.on = false));
canvas.addEventListener('pointerdown', e => { downAt = { x: e.clientX, y: e.clientY, t: performance.now() }; if (S.auto) { S.auto = false; $('auto').checked = false; controls.autoRotate = false; snap(); } });
canvas.addEventListener('pointerup', e => {
  if (!downAt || !W) return;
  const moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y), dt = performance.now() - downAt.t; downAt = null;
  if (moved > 6 || dt > 400) return;
  const r = canvas.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
  rc.setFromCamera(ndc, camera);
  const hit = entry(rc.ray.origin, rc.ray.direction);
  if (hit) { W.food.drop(hit.x, hit.z); flash('エサを落としました'); }
});
// 視線が水に入る点（エサを落とす位置）
function entry(o, d) {
  const T = W.T, mn = G.uBoxMin.value, mx = G.uBoxMax.value;
  let t0 = 0, t1 = 1e9;
  for (const a of ['x', 'y', 'z']) {
    if (T.R && a !== 'y') continue;
    const iv = 1 / (d[a] || 1e-9), ta = (mn[a] - o[a]) * iv, tb = (mx[a] - o[a]) * iv;
    t0 = Math.max(t0, Math.min(ta, tb)); t1 = Math.min(t1, Math.max(ta, tb));
  }
  if (T.R) {
    const a = d.x * d.x + d.z * d.z, b = o.x * d.x + o.z * d.z, c = o.x * o.x + o.z * o.z - T.R * T.R, h = b * b - a * c;
    if (h < 0) return null; const s = Math.sqrt(h); t0 = Math.max(t0, (-b - s) / a); t1 = Math.min(t1, (-b + s) / a);
  }
  if (t0 > t1) return null;
  return o.clone().addScaledVector(d, t0 + 1e-4);
}
let flashT = 0;
function flash(msg, ms = 1400) { const el = $('toast'); el.textContent = msg; el.hidden = false; clearTimeout(flashT); flashT = setTimeout(() => el.hidden = true, ms); }

/* ============ 画面の部品 ============ */
function thumb(key) {
  const sp = SPECIES[key], c = document.createElement('canvas'); c.width = 120; c.height = 56; c.setAttribute('aria-hidden', 'true');
  const g = c.getContext('2d');
  // 実物スキャンを読み込み済みなら、その横から撮った画像を見本にする
  const md = MODEL[key], img = sp.prenorm && md?.ready && md.src === sp.model ? md.ready.mat.m0?.map?.image : null;
  if (img) {
    const w = img.width, h = img.height / 2, k = Math.min(116 / w, 52 / h);
    g.drawImage(img, 0, 0, w, h, 60 - w * k / 2, 28 - h * k / 2, w * k, h * k);
    return c;
  }
  if (sp.paint) {
    setSeed(5);
    const src = document.createElement('canvas'); src.width = 1024; src.height = 256; sp.paint(src.getContext('2d'), 1024, 256);
    const B = sp.body, f = (pts, u) => { let i = 0; while (i < pts.length - 2 && u > pts[i + 1][0]) i++; const [u0, v0] = pts[i], [u1, v1] = pts[i + 1]; return v0 + (v1 - v0) * clamp((u - u0) / (u1 - u0 || 1), 0, 1); };
    const x0 = 10, x1 = 96, cy = 28, k = 86;
    g.save(); g.beginPath();
    for (let i = 0; i <= 40; i++) { const u = i / 40; g.lineTo(x0 + u * (x1 - x0), cy - f(B.top, u) * k); }
    g.lineTo(x1 + 18, cy - 16); g.lineTo(x1 + 10, cy); g.lineTo(x1 + 18, cy + 16);
    for (let i = 40; i >= 0; i--) { const u = i / 40; g.lineTo(x0 + u * (x1 - x0), cy + f(B.bot, u) * k); }
    g.closePath(); g.clip();
    g.drawImage(src, 0, 0, 1024, 256, x0, cy - .5 * k, x1 - x0, .5 * k); g.drawImage(src, 0, 0, 1024, 256, x0, cy + .5 * k, x1 - x0, -.5 * k);
    g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x1, 0, 30, 56);
    g.restore();
    g.fillStyle = '#0a0a0a'; g.beginPath(); g.arc(x0 + (x1 - x0) * sp.eye.u, cy - f(B.top, sp.eye.u) * k * sp.eye.y, 2.6, 0, TAU); g.fill();
  } else if (sp.custom === 'manta') {
    g.fillStyle = '#2a3138'; g.beginPath(); g.moveTo(60, 12); g.quadraticCurveTo(100, 22, 114, 40); g.quadraticCurveTo(80, 34, 60, 44); g.quadraticCurveTo(40, 34, 6, 40); g.quadraticCurveTo(20, 22, 60, 12); g.fill();
    g.strokeStyle = '#2a3138'; g.lineWidth = 2; g.beginPath(); g.moveTo(60, 44); g.lineTo(60, 56); g.stroke();
  } else {
    const gr = g.createRadialGradient(60, 22, 2, 60, 22, 30); gr.addColorStop(0, 'rgba(255,200,240,.9)'); gr.addColorStop(1, 'rgba(160,190,255,.2)');
    g.fillStyle = gr; g.beginPath(); g.ellipse(60, 24, 26, 15, 0, Math.PI, 0); g.fill();
    g.strokeStyle = 'rgba(200,210,255,.55)'; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(38 + i * 5.5, 24); g.quadraticCurveTo(36 + i * 6, 40, 40 + i * 5, 54); g.stroke(); }
  }
  return c;
}
const SIZE_TXT = s => s >= 1 ? `${s.toFixed(s >= 4 ? 0 : 1)}m` : `${Math.round(s * 100)}cm`;
function fishPanel() {
  const T = TANKS[S.tank], C = countsOf(S.tank), ul = $('fishList'); ul.textContent = '';
  for (const k of T.species) {
    const sp = SPECIES[k], li = document.createElement('li'), big = sp.max > 60, step = sp.max > 400 ? 50 : sp.max > 60 ? 10 : 1;
    li.appendChild(thumb(k));
    const info = document.createElement('div'); info.className = 'fi';
    const md = MODEL[k];
    info.innerHTML = `<b>${sp.name}${md?.ready ? '<i class="tag3d">実物スキャン</i>' : md?.loading ? '<i class="tag3d">モデル読み込み中</i>' : sp.custom === 'jelly' ? '' : '<i class="tagcode">コードで作った形</i>'}</b><span>${SIZE_TXT(sp.size)} ・ ${{ school: '群れで泳ぐ', solo: 'ゆったり単独', home: 'イソギンチャクに住む', bottom: '底を歩くように泳ぐ', cruise: '外周を回遊', jelly: '漂う' }[sp.beh]}</span>`;
    li.appendChild(info);
    const ctl = document.createElement('div'); ctl.className = 'step';
    const minus = document.createElement('button'), plus = document.createElement('button'), range = document.createElement('input'), out = document.createElement('output');
    minus.type = plus.type = 'button'; minus.textContent = '−'; plus.textContent = '+'; minus.setAttribute('aria-label', sp.name + 'を減らす'); plus.setAttribute('aria-label', sp.name + 'を増やす');
    range.type = 'range'; range.min = 0; range.max = sp.max; range.step = step; range.value = C[k] || 0; range.setAttribute('aria-label', sp.name + 'の数');
    const set = v => { v = clamp(Math.round(v / step) * step, 0, sp.max); C[k] = v; range.value = v; out.textContent = v + (sp.custom === 'jelly' ? '匹' : big ? '匹' : '匹'); const g = W?.groups.find(g => g.sp === sp); g?.setCount(v); totals(); snap(); };
    minus.onclick = () => set((C[k] || 0) - step); plus.onclick = () => set((C[k] || 0) + step); range.oninput = () => set(+range.value);
    out.textContent = (C[k] || 0) + '匹';
    ctl.append(minus, range, plus, out); li.appendChild(ctl);
    ul.appendChild(li);
  }
  totals(); modelUI();
}
function modelUI() {
  const T = TANKS[S.tank], sel = $('modelSp'), cur = sel.value;
  sel.textContent = '';
  for (const k of T.species) { if (SPECIES[k].custom) continue; const o = document.createElement('option'); o.value = k; o.textContent = SPECIES[k].name; sel.appendChild(o); }
  if (T.species.includes(cur)) sel.value = cur;
  const k = sel.value, md = MODEL[k], sp = SPECIES[k];
  $('modelInfo').textContent = !k ? 'この水槽には差し替えられる魚がいません。'
    : md?.error ? `読み込めませんでした（${md.error}）`
    : md?.loading ? 'モデルを読み込んでいます…'
    : md?.ready ? `いまは 3Dモデル「${md.name === sp.model ? sp.credit : md.name}」で泳いでいます。`
    : 'いまはコードで作った形で泳いでいます。';
  $('flipX').disabled = $('flipY').disabled = !md?.ready;
  $('modelReset').disabled = !md || (md.src === sp.model && !md.flipX && !md.flipY);
}
function wireModel() {
  $('modelSp').onchange = modelUI;
  $('modelFile').onchange = async e => {
    const f = e.target.files[0], k = $('modelSp').value; e.target.value = '';
    if (!f || !k) return;
    if (f.size > 60e6) { flash('60MBより大きいファイルは読み込めません', 3000); return; }
    loadModel(k, await f.arrayBuffer(), { name: f.name, onReady: () => flash(`${SPECIES[k].name}を「${f.name}」に差し替えました`, 2500) });
    modelUI(); fishPanel();
  };
  $('flipX').onclick = () => { const k = $('modelSp').value, m = MODEL[k]; if (m) reorient(k, !m.flipX, m.flipY); };
  $('flipY').onclick = () => { const k = $('modelSp').value, m = MODEL[k]; if (m) reorient(k, m.flipX, !m.flipY); };
  $('modelReset').onclick = () => resetModel($('modelSp').value);
}
function totals() { const C = countsOf(S.tank); const n = TANKS[S.tank].species.reduce((a, k) => a + (C[k] || 0), 0); $('total').textContent = `いま ${n.toLocaleString()} 匹 ・ ${TANKS[S.tank].species.filter(k => C[k]).length} 種類`; }
function lightChips() {
  const box = $('lightMode'); box.textContent = '';
  for (const k in LIGHTS) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = LIGHTS[k].name; b.setAttribute('aria-pressed', String(lightOf(S.tank) === k));
    b.onclick = () => { S.lightMode[S.tank] = k; lightChips(); const lc = new THREE.Color(LIGHTS[k].col); W.wenv.dispose(); W.wenv = K.waterEnv(pmrem, lc.clone().multiplyScalar(1.2), W.scatTop.clone(), W.scat.clone().multiplyScalar(.5)); setFishEnv(W.wenv); applyAll(); snap(); };
    box.appendChild(b);
  }
}
function sizeChips() {
  const key = S.tank, el = $('sizes'), opts = SIZES[key];
  el.textContent = ''; el.parentElement.hidden = !opts; if (!opts) return;
  const cur = W.T.k, B = TANKS[key];
  for (const v of opts) {
    const b = document.createElement('button'); b.type = 'button';
    b.textContent = (B.R ? `直径${(B.R * 2 * v).toFixed(1)}m` : `幅${cm(B.W * v)}cm`) + (v === 1 ? '（標準）' : '');
    b.setAttribute('aria-pressed', String(v === cur));
    b.onclick = () => { if (W.T.k === v) return; S.size[key] = v; build(key); $('sub').textContent = W.T.label[1]; sizeChips(); snap(); flash(W.T.label[1]); };
    el.appendChild(b);
  }
}
function selectTank(key, instant) {
  S.tank = key;
  document.querySelectorAll('#tabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.s === key)));
  const T = TANKS[key]; $('tname').textContent = T.name; $('note').textContent = T.note;
  build(key); $('sub').textContent = W.T.label[1]; sizeChips(); fishPanel(); lightChips(); snap();
  void instant;
}

/* ============ ループ ============ */
const clock = new THREE.Clock(); let simT = 0, last = 0, fpsN = 0, fpsT = 0;
function update(dt) {
  simT += dt; G.uTime.value = simT;
  const T = W.T;
  if (lightOf(T.key) === 'rainbow') {
    const h = (.62 + .2 * Math.sin(simT * .05) + 1) % 1, c = new THREE.Color().setHSL(h, .8, .6);
    if (T.key === 'jelly') { W.scat.setHSL(h, .7, .03); W.scatTop.setHSL(h, .7, .12); }
    LIGHTS.rainbow.col = '#' + c.getHexString(); applyAll();
  }
  W.ray.act *= Math.exp(-dt * 1.3);
  W.preds.length = 0; for (const g of W.groups) g.predList(W.preds);
  for (const g of W.groups) g.step(dt, simT);
  W.food.step(dt, simT); W.bubbles?.step(dt, simT);
  if (S.gear && S.bubbles) for (const j of W.gear.jets) j.step(dt, simT);
}
function loop() {
  requestAnimationFrame(loop);
  if (!W || document.hidden) return;
  const dt = Math.min(clock.getDelta(), 1 / 20);
  if (!S.paused) update(dt);
  if (camAnim.t < 1) { camAnim.t = Math.min(1, camAnim.t + dt / 1.1); const k = camAnim.t * camAnim.t * (3 - 2 * camAnim.t); camera.position.lerpVectors(camAnim.from, camAnim.to, k); }
  controls.update();
  grade.uniforms.uTime.value = simT;
  // ピントは水槽の中心（見回しの中心）に合わせる
  { const d = camera.position.distanceTo(controls.target), u = bokeh.uniforms; u.focus.value = d; u.aperture.value = .022 / Math.pow(Math.max(d, .3), 1.5); }
  composer.render();
  fpsN++; fpsT += dt; if (fpsT > 1) { window.__fps = fpsN / fpsT; fpsN = 0; fpsT = 0; }
  void last;
}
function resize() {
  const r = $('stage').getBoundingClientRect(), pr = Math.min(devicePixelRatio, S.hq ? 2 : 1.5);
  renderer.setPixelRatio(pr); renderer.setSize(r.width, r.height, false); composer.setPixelRatio(pr); composer.setSize(r.width, r.height);
  camera.aspect = r.width / r.height; camera.updateProjectionMatrix();
  grade.uniforms.uRes.value.set(r.width * pr, r.height * pr); gtao.setSize(r.width * pr, r.height * pr);
  if (W) W.sc.traverse(o => { if (o.material?.uniforms?.uPR) o.material.uniforms.uPR.value = pr * r.height / 900; });
}
new ResizeObserver(resize).observe($('stage'));

/* ============ 保存と復元 ============ */
function snap() { window.claude?.hot?.snapshot?.(() => ({ cv: 2, tank: S.tank, counts: S.counts, size: S.size, clarity: S.clarity, light: S.light, lightMode: S.lightMode, bubbles: S.bubbles, gear: S.gear, vol: S.vol, scan: S.scan, dof: S.dof, auto: S.auto, hq: S.hq })); }
function wire() {
  wireModel();
  document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => selectTank(b.dataset.s));
  $('tabs').addEventListener('keydown', e => {
    const bs = [...document.querySelectorAll('#tabs button')], i = bs.indexOf(document.activeElement);
    if (i < 0 || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    const n = bs[(i + (e.key === 'ArrowRight' ? 1 : bs.length - 1)) % bs.length]; n.focus(); n.click();
  });
  const rng = (id, k) => { const el = $(id), out = $(id + 'V'); el.value = S[k]; out.textContent = S[k]; el.oninput = () => { S[k] = +el.value; out.textContent = el.value; applyAll(); snap(); }; };
  rng('clarity', 'clarity'); rng('light', 'light');
  const chk = (id, k, f) => { const el = $(id); el.checked = S[k]; el.onchange = () => { S[k] = el.checked; f?.(); applyAll(); snap(); }; };
  chk('bubbles', 'bubbles'); chk('gear', 'gear'); chk('vol', 'vol'); chk('scan', 'scan', applyScan); chk('sound', 'sound'); chk('dof', 'dof'); chk('auto', 'auto', () => controls.autoRotate = S.auto); chk('hq', 'hq', resize);
  controls.autoRotate = S.auto;
  document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => view(b.dataset.view));
  $('reset').onclick = () => { S.counts[S.tank] = { ...TANKS[S.tank].def }; for (const g of W.groups) g.setCount(S.counts[S.tank][g.sp === SPECIES.jelly ? 'jelly' : g.key] || 0); fishPanel(); snap(); };
  $('pause').onclick = () => { S.paused = !S.paused; $('pause').textContent = S.paused ? '再生' : '一時停止'; sound(); };
  $('pause').textContent = S.paused ? '再生' : '一時停止';
  $('copy').onclick = async () => { try { await navigator.clipboard.writeText($('src').textContent); $('copy').textContent = 'コピーしました'; } catch { $('copy').textContent = 'コピーできませんでした'; } setTimeout(() => $('copy').textContent = 'コードをコピー', 1600); };
  Promise.all(['index.html', 'main.js', 'tank.js', 'species.js'].map(f => fetch(f).then(r => r.ok ? r.text() : '').then(t => `// ===== ${f} =====\n${t}`).catch(() => ''))).then(a => $('src').textContent = a.join('\n\n'));
}
function start(d) {
  if (d && typeof d === 'object' && Object.keys(d).length) Object.assign(S, { tank: TANKS[d.tank] ? d.tank : S.tank, counts: d.cv === 2 ? d.counts || {} : {}, size: d.size || {}, clarity: d.clarity ?? S.clarity, light: d.light ?? S.light, lightMode: d.lightMode || {}, bubbles: d.bubbles ?? true, gear: d.gear ?? true, vol: d.vol ?? true, scan: d.scan ?? true, dof: d.dof ?? true, auto: !!d.auto, hq: !!d.hq });
  // 館内から開いたとき：#reef のように、開く水槽をアドレスで選べる
  { const h = decodeURIComponent(location.hash.slice(1)); if (TANKS[h]) S.tank = h; }
  wire(); resize(); selectTank(S.tank, true);
  $('load').hidden = true; window.__aq = { S, W: () => W, update, view, TANKS, MODEL, G, applyAll, setVolK: k => { VOLK = k; applyAll(); }, normalizeModel, fetchGLB, gltf, SPECIES, THREE, camera, controls, renderer };
  loop();
}
// 表示環境の「再読み込み時に状態を戻す」仕組み：ready は関数で、保存した状態を start に渡す
const hot = window.claude?.hot;
let started = false;
const boot = d => { if (started) return; started = true; start(d); };
if (typeof hot?.ready === 'function') { try { hot.ready(boot); } catch (e) { boot(); } setTimeout(() => boot(), 4000); }
else boot(hot?.data);
