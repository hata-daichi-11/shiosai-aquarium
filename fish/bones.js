// 骨格標本の展示：シロナガスクジラを天井から吊るし、シャチ・バンドウイルカ・カリフォルニアアシカを展示台に置く
// 骨は形の組み合わせで作る（背骨・肋骨・頭の骨・あご・胸びれの中の指の骨・骨盤の名残）
import * as T from '../three.js'
import * as L from '../layout.js'
import { Kit } from './backyard.js'

const V = (x, y, z) => new T.Vector3(x, y, z)
// 曲がった骨（肋骨・あご・指）
function tube(kit, mat, pts, r, seg = 10, rad = 6) {
  const g = new T.TubeGeometry(new T.CatmullRomCurve3(pts), seg, r, rad, false)
  kit.add(mat, g)
}
function ball(kit, mat, r, p, s = [1, 1, 1]) { const g = new T.SphereGeometry(r, 14, 10); g.scale(...s); g.translate(p.x, p.y, p.z); kit.add(mat, g) }
function rod(kit, mat, a, b, r, r2 = r) {
  const d = b.clone().sub(a), len = d.length(), g = new T.CylinderGeometry(r2, r, len, 8)
  g.translate(0, len / 2, 0)
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()))
  g.translate(a.x, a.y, a.z); kit.add(mat, g)
}
function block(kit, mat, w, h, d, p, rz = 0) { const g = new T.BoxGeometry(w, h, d); if (rz) g.rotateZ(rz); g.translate(p.x, p.y, p.z); kit.add(mat, g) }

// クジラ・イルカの仲間。頭は +x、尾は -x、y は背骨の高さを 0 にとる
const CET = {
  bluewhale: { skull: .23, wide: .11, beak: .6, n: 56, ribs: 15, chest: .15, flip: .12, r: .022, teeth: 0, arch: .025, neck: 7 },
  orca:      { skull: .14, wide: .1, beak: .35, n: 50, ribs: 12, chest: .17, flip: .13, r: .03, teeth: 12, arch: .03, neck: 7 },
  dolphin:   { skull: .2, wide: .07, beak: .55, n: 58, ribs: 13, chest: .14, flip: .1, r: .025, teeth: 22, arch: .03, neck: 7 }
}
function cetacean(kit, mat, Lm, sp) {
  const skullL = Lm * sp.skull, spineL = Lm - skullL, x0 = Lm / 2 - skullL
  const spine = t => V(x0 - t * spineL, Math.sin(Math.PI * Math.min(1, t * 1.15)) * sp.arch * Lm - Math.max(0, t - .7) * .05 * Lm, 0)
  const R = sp.r * Lm
  // 背骨：椎骨（円柱）と、上へ伸びる突起・横へ伸びる突起、尾の下の V 字の骨
  for (let i = 0; i < sp.n; i++) {
    const t = (i + .5) / sp.n, p = spine(t), q = spine(t + .45 / sp.n), k = Math.max(.12, 1 - Math.pow(t, 1.3) * .92)
    const r = R * k, len = spineL / sp.n * .72
    const g = new T.CylinderGeometry(r, r, len, 10); g.rotateZ(Math.PI / 2)
    g.rotateZ(Math.atan2(q.y - p.y, q.x - p.x)); g.translate(p.x, p.y, p.z); kit.add(mat, g)
    if (i < sp.neck) continue
    if (t < .85) block(kit, mat, len * .45, r * (t < .6 ? 2.6 : 1.6), r * .35, V(p.x - len * .15, p.y + r * (t < .6 ? 1.9 : 1.4), 0), .35)
    if (t > .2 && t < .8) block(kit, mat, len * .35, r * .3, r * (t < .5 ? 4.4 : 3.2), V(p.x, p.y, 0))
    if (t > .5 && t < .9) block(kit, mat, len * .3, r * 1.4, r * .3, V(p.x, p.y - r * 1.5, 0), -.3)
  }
  // 肋骨：胸の椎骨から外へ張り出して、下へ丸く回る
  const W = Lm * sp.wide * 1.25, D = Lm * sp.chest
  for (let i = 0; i < sp.ribs; i++) {
    const t = (sp.neck + i * 1.1 + .5) / sp.n, p = spine(t), k = 1 - Math.pow(i / sp.ribs, 1.6) * .55
    const r = R * .28 * (i === 0 ? 1.4 : 1)
    for (const s of [-1, 1]) tube(kit, mat, [
      V(p.x, p.y, s * R * 1.3), V(p.x - D * .05, p.y - D * .12, s * W * .5 * k), V(p.x - D * .18, p.y - D * .55 * k, s * W * .62 * k), V(p.x - D * .25, p.y - D * .92 * k, s * W * .35 * k)
    ], r, 10, 5)
  }
  // 頭の骨：後ろの丸い部分と、前へ伸びる平たいくちばし
  const hx = x0, cw = Lm * sp.wide
  ball(kit, mat, 1, V(hx + skullL * .16, 0, 0), [skullL * .24, cw * .42, cw * .5])
  const beakL = skullL * (1 - .1), sh = new T.Shape()
  sh.moveTo(0, -cw * .48); sh.quadraticCurveTo(beakL * sp.beak, -cw * .42, beakL, -cw * .06); sh.lineTo(beakL, cw * .06); sh.quadraticCurveTo(beakL * sp.beak, cw * .42, 0, cw * .48); sh.closePath()
  const bg = new T.ExtrudeGeometry(sh, { depth: cw * .09, bevelEnabled: true, bevelThickness: cw * .03, bevelSize: cw * .03, bevelSegments: 2, curveSegments: 10 })
  bg.rotateX(Math.PI / 2); bg.rotateZ(-.04); bg.translate(hx + skullL * .1, cw * .06, 0); kit.add(mat, bg)
  // 下あご：左右2本の弓なりの骨
  for (const s of [-1, 1]) tube(kit, mat, [V(hx + skullL * .12, -cw * .22, s * cw * .44), V(hx + skullL * .5, -cw * .3, s * cw * (sp.beak > .5 ? .4 : .36)), V(hx + skullL * .97, -cw * .12, s * cw * .05)], cw * .05, 12, 6)
  // 歯：上下のあごに並ぶ円すい
  for (let i = 0; i < sp.teeth; i++) {
    const u = .35 + .6 * i / sp.teeth, z = cw * .42 * (1 - u) + cw * .04
    for (const s of [-1, 1]) for (const up of [1, -1]) {
      const g = new T.ConeGeometry(cw * .025, cw * (sp.r > .028 ? .14 : .08), 5); if (up > 0) g.rotateX(Math.PI)
      g.translate(hx + skullL * u, up > 0 ? cw * .0 : -cw * .17, s * z * .95); kit.add(mat, g)
    }
  }
  // 胸びれ：肩甲骨（扇形）、上腕、前腕2本、指の骨
  const sp0 = spine((sp.neck + 1) / sp.n)
  for (const s of [-1, 1]) {
    const sh0 = V(sp0.x - D * .05, sp0.y - D * .45, s * W * .52)
    ball(kit, mat, 1, V(sh0.x, sh0.y + D * .18, sh0.z), [D * .2, D * .22, D * .02])
    const F = Lm * sp.flip, dir = V(-.35, -.75, s * .55).normalize()
    const el = sh0.clone().addScaledVector(dir, F * .25), wr = el.clone().addScaledVector(dir, F * .3)
    rod(kit, mat, sh0, el, F * .06, F * .05)
    rod(kit, mat, el, wr, F * .035); rod(kit, mat, el.clone().add(V(F * .05, 0, 0)), wr.clone().add(V(F * .05, 0, 0)), F * .03)
    for (let d = 0; d < 5; d++) {
      const fan = (d - 2) * .12, n = [2, 5, 6, 4, 2][d], seg = F * .45 / 6
      let a = wr.clone().add(V(F * .03 * (d - 2), 0, 0))
      const dd = V(dir.x + fan, dir.y, dir.z).normalize()
      for (let j = 0; j < n; j++) { const b = a.clone().addScaledVector(dd, seg); rod(kit, mat, a, b, F * .016 * (1 - j / 8)); ball(kit, mat, F * .02 * (1 - j / 8), b); a = b }
    }
  }
  // 骨盤の名残：背骨の下に浮かぶ小さな棒
  const pp = spine(.42)
  for (const s of [-1, 1]) rod(kit, mat, V(pp.x + R, pp.y - D * .45, s * R * 1.2), V(pp.x - R * 2, pp.y - D * .35, s * R * .8), R * .2)
}

// アシカ：前あしで体を起こした姿勢。頭は +x
function sealion(kit, mat, Lm) {
  const R = Lm * .028
  const spine = t => V(Lm * .32 - t * Lm * .78, Lm * (.42 - t * .3 + Math.sin(Math.PI * t) * .04), 0)
  for (let i = 0; i < 34; i++) {
    const t = (i + .5) / 34, p = spine(t), r = R * Math.max(.25, 1 - t * .7)
    ball(kit, mat, r, p, [1.3, 1, 1])
    if (t > .2 && t < .75) block(kit, mat, r * .8, r * 2.4, r * .3, V(p.x, p.y + r * 1.6, 0))
  }
  for (let i = 0; i < 14; i++) {
    const t = .2 + i * .028, p = spine(t), k = 1 - i / 18, D = Lm * .17 * k, W = Lm * .1 * k
    for (const s of [-1, 1]) tube(kit, mat, [V(p.x, p.y, s * R), V(p.x - D * .1, p.y - D * .2, s * W), V(p.x - D * .2, p.y - D * .7, s * W * .8), V(p.x - D * .15, p.y - D, s * W * .2)], R * .22, 8, 5)
  }
  const h = spine(0).add(V(Lm * .08, Lm * .04, 0))
  ball(kit, mat, 1, h, [Lm * .07, Lm * .05, Lm * .055])
  ball(kit, mat, 1, h.clone().add(V(Lm * .07, -Lm * .015, 0)), [Lm * .05, Lm * .028, Lm * .03])
  for (const s of [-1, 1]) tube(kit, mat, [V(h.x - Lm * .03, h.y - Lm * .04, s * Lm * .035), V(h.x + Lm * .05, h.y - Lm * .05, s * Lm * .03), V(h.x + Lm * .11, h.y - Lm * .035, s * Lm * .01)], Lm * .008, 8, 5)
  // 前あし：肩から地面へ、指は前に広がる
  const sh = spine(.18)
  for (const s of [-1, 1]) {
    const a = V(sh.x, sh.y - Lm * .05, s * Lm * .07), e = V(sh.x + Lm * .02, Lm * .16, s * Lm * .1), w = V(sh.x + Lm * .05, Lm * .03, s * Lm * .12)
    ball(kit, mat, 1, a.clone().add(V(-Lm * .02, Lm * .05, 0)), [Lm * .06, Lm * .07, Lm * .008])
    rod(kit, mat, a, e, Lm * .018); rod(kit, mat, e, w, Lm * .012)
    for (let d = 0; d < 5; d++) { const b = w.clone().add(V(Lm * (.16 - d * .015), -Lm * .025, s * Lm * (d - 2) * .025)); rod(kit, mat, w, b, Lm * .007) }
  }
  // 骨盤と後ろあし：後ろへ伸びる
  const hp = spine(.72)
  ball(kit, mat, 1, hp.clone().add(V(0, -Lm * .02, 0)), [Lm * .07, Lm * .03, Lm * .05])
  for (const s of [-1, 1]) {
    const k = V(hp.x - Lm * .05, Lm * .06, s * Lm * .06), f = V(hp.x - Lm * .14, Lm * .02, s * Lm * .08)
    rod(kit, mat, hp, k, Lm * .014); rod(kit, mat, k, f, Lm * .01)
    for (let d = 0; d < 5; d++) rod(kit, mat, f, V(f.x - Lm * .14, Lm * .01, f.z + s * Lm * (d - 2) * .02), Lm * .006)
  }
}

export function skeleton(key, Lm, mat) {
  const kit = new Kit(), grp = new T.Group()
  if (key === 'sealion') sealion(kit, mat, Lm); else cetacean(kit, mat, Lm, CET[key])
  kit.build(grp)
  grp.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false } })
  return grp
}

// 部屋の設備としての組み立て（features.js から呼ぶ）
export function boneRoom(f, grp) {
  const lite = !!globalThis.shiosaiLite
  const bone = new T.MeshStandardMaterial({ color: 0xf0e6d0, roughness: .7, emissive: 0x8a7f69 })
  const kit = new Kit()
  const stone = new T.MeshStandardMaterial({ color: 0x23272b, roughness: .55 }), edge = new T.MeshBasicMaterial({ color: 0xffe2ad })
  const steel = new T.MeshStandardMaterial({ color: 0x9aa3a8, roughness: .3, metalness: .8 })
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,236,200,.55)'); r.addColorStop(1, 'rgba(255,236,200,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c) })()
  const pool = new T.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false })
  for (const b of L.boneSpots(f)) {
    if (b.hang) {
      const s = skeleton(b.k, b.L, bone); s.position.set(b.x, b.y, b.z); s.rotation.y = .12; grp.add(s)
      // 天井から下げるワイヤー
      for (const u of [-.4, -.15, .1, .35]) for (const side of [-1, 1]) {
        const x = b.x + Math.cos(.12) * u * b.L, z = b.z - Math.sin(.12) * u * b.L + side * b.L * .03
        kit.add(steel, Object.assign(new T.CylinderGeometry(.012, .012, f.h - b.y, 4).translate(x, b.y + (f.h - b.y) / 2, z)))
      }
      if (!lite) { const fl = new T.Mesh(new T.PlaneGeometry(b.L * 1.1, b.L * .45), pool); fl.rotation.x = -Math.PI / 2; fl.rotation.z = .12; fl.position.set(b.x, .02, b.z); grp.add(fl) }
      continue
    }
    // 展示台：黒い石の台と、足もとの細い明かり
    const H = .55
    kit.add(stone, new T.BoxGeometry(b.w, H, b.d).translate(b.x, H / 2, b.z))
    kit.add(edge, new T.BoxGeometry(b.w + .02, .015, b.d + .02).translate(b.x, .06, b.z))
    const s = skeleton(b.k, b.L, bone)
    const box = new T.Box3().setFromObject(s)
    s.position.set(b.x - (box.min.x + box.max.x) / 2, H - box.min.y + (b.k === 'sealion' ? 0 : .35), b.z)
    grp.add(s)
    const top = s.position.y - H
    if (b.k !== 'sealion') for (const u of [-.25, .2]) kit.add(steel, new T.CylinderGeometry(.025, .03, top, 8).translate(b.x + u * b.L, H + top / 2, b.z))
    const fl = new T.Mesh(new T.PlaneGeometry(b.w + 1.4, b.d + 1.4), pool); fl.rotation.x = -Math.PI / 2; fl.position.set(b.x, .015, b.z); grp.add(fl)
  }
  kit.build(grp)
}
