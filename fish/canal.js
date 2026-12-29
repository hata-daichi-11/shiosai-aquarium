// ソチミルコの水路（メキシコ市）：ウーパールーパーが野生でくらす、ゆるやかな水路と畑の島（チナンパ）の岸
//  ・岸：泥の土手を、打ちこんだ杭と、編んだ枝で押さえる。ヤナギ（アウエホテ）の細い幹が並び、岸ぎわの幹は赤い根を水の中へ垂らす
//  ・水面：スイレンの葉と、ところどころに白や桃色の花
//  ・水の中：泥の底、沈んだ枝、ゆれる水草（オオカナダモのような細い葉の草）
//  形と模様はすべてコードで作る（地面と岸の草は paludarium.js の CC0 スキャン）
// 座標：手前のガラスが z=0、奥が z=-D、横が x=0..W。岸の線は z = shore(x) - Wz
import * as T from '../three.js'
import { TIME, waterPatch } from './water.js'
import { mergeGeometries } from './lib/BufferGeometryUtils.js'

function canvasTex(w, h, draw, opt = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h)
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4
  if (opt.wrap) t.wrapS = t.wrapT = T.RepeatWrapping
  return t
}
// 古い木肌：縦の筋と、ところどころの濃いしみ
function barkTex(base, seed) {
  return canvasTex(64, 256, (g, w, h) => {
    let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647
    g.fillStyle = base; g.fillRect(0, 0, w, h)
    for (let i = 0; i < 160; i++) { g.fillStyle = r() < .5 ? `rgba(20,16,12,${.12 + r() * .2})` : `rgba(200,190,170,${.05 + r() * .08})`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 10 + r() * 50) }
    for (let i = 0; i < 12; i++) { g.fillStyle = `rgba(25,30,18,${.15 + r() * .2})`; g.beginPath(); g.ellipse(r() * w, r() * h, 3 + r() * 8, 4 + r() * 14, 0, 0, 7); g.fill() }
  }, { wrap: true })
}

export function canal({ W, D, Wz, surf, floor, top, shore, H, rnd, low, own, U }) {
  const grp = new T.Group(); grp.name = 'canal'
  const shoreZ = x => shore(x) - Wz
  const keep = g => { own.push(g); return g }
  // 水の中に入る物は、通ってきた水の色に染める（水槽の水と同じ）
  const mesh = (geos, mat) => { if (!geos.length) return; const g = keep(mergeGeometries(geos)); geos.forEach(x => x.dispose()); const m = new T.Mesh(g, U ? waterPatch(mat, U) : mat); m.castShadow = !low; m.receiveShadow = true; grp.add(m); return m }
  const along = (g, a, b) => {   // 円柱を a→b に置く
    const d = b.clone().sub(a), L = d.length(); g.scale(1, L, 1); g.translate(0, L / 2, 0)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize())); g.translate(a.x, a.y, a.z); return g
  }

  /* ---- 岸の杭と、杭のあいだに編んだ枝 ---- */
  {
    const posts = [], wattle = []
    let x = .3, prev = null
    while (x < W - .3) {
      const z = shoreZ(x) + .08 + rnd() * .1, r = .035 + rnd() * .025, h = surf + .12 + rnd() * .38
      const lean = new T.Vector3((rnd() - .5) * .12, 1, (rnd() - .3) * .1)
      const a = new T.Vector3(x, floor - .05, z), b = a.clone().addScaledVector(lean.normalize(), h - floor + .05)
      posts.push(along(new T.CylinderGeometry(r * .85, r, 1, 7, 1), a, b))
      // 杭の頭：切り口
      if (prev && rnd() < .65) for (const y of [surf - .12, surf + .04]) {
        const p0 = new T.Vector3(prev.x, y + (rnd() - .5) * .04, prev.z + .03), p1 = new T.Vector3(x, y + (rnd() - .5) * .04, z + .03)
        wattle.push(along(new T.CylinderGeometry(.014, .016, 1, 5, 1), p0, p1))
      }
      prev = { x, z }
      x += .32 + rnd() * .3
    }
    mesh(posts, new T.MeshStandardMaterial({ map: barkTex('#5e5444', 11), roughness: .95 }))
    mesh(wattle, new T.MeshStandardMaterial({ color: 0x4a3e30, roughness: .9 }))
  }

  /* ---- ヤナギ（アウエホテ）：細くまっすぐな幹。岸ぎわの幹は、赤みのある根を水へ垂らす ---- */
  {
    const trunks = [], roots = [], twigs = [], leaves = []
    const n = low ? 6 : 10
    for (let i = 0; i < n; i++) {
      const x = (i + .3 + rnd() * .4) * W / n, sz = shoreZ(x)
      const edge = i % 3 === 1
      const z = edge ? sz - .28 : Math.max(-D + .35, sz - .9 - rnd() * (sz + D - 1.4))
      const y0 = H(x, z) - .1, r = .09 + rnd() * .07
      const a = new T.Vector3(x, y0, z), b = new T.Vector3(x + (rnd() - .5) * .25, top + .3, z + (rnd() - .5) * .15)
      trunks.push(along(new T.CylinderGeometry(r * .8, r * 1.15, 1, 10, 6), a, b))
      // 細い枝と、細長い葉（幹の上の方）
      for (let k = 0; k < 5; k++) {
        const t = .45 + k * .11 + rnd() * .05, p = a.clone().lerp(b, t), ang = rnd() * 6.28
        const q = p.clone().add(new T.Vector3(Math.cos(ang) * .35, .5 + rnd() * .3, Math.sin(ang) * .35 * .6))
        twigs.push(along(new T.CylinderGeometry(.008, .016, 1, 5, 1), p, q))
        for (let j = 0; j < 14; j++) {
          const u = .3 + rnd() * .7, c = p.clone().lerp(q, u).add(new T.Vector3((rnd() - .5) * .08, 0, (rnd() - .5) * .08))
          const lg = new T.PlaneGeometry(.035, .16); lg.translate(0, -.08, 0)
          lg.rotateZ((rnd() - .5) * 1.2); lg.rotateY(rnd() * 6.28); lg.translate(c.x, c.y, c.z); leaves.push(lg)
        }
      }
      // 根：幹の足もとから水の中の泥へ、ゆるい曲線で
      if (edge) for (let k = 0; k < (low ? 5 : 9); k++) {
        const ang = -Math.PI / 2 + (rnd() - .5) * 2.2, reach = .3 + rnd() * .7
        const p0 = new T.Vector3(x + Math.cos(ang) * r * .7, y0 + .15 + rnd() * .2, z - Math.sin(ang) * r * .7)
        const p2 = new T.Vector3(x + Math.cos(ang) * reach, floor + .05, z + .25 + Math.abs(Math.sin(ang)) * reach)
        const p1 = new T.Vector3((p0.x + p2.x) / 2, surf + .02, (p0.z + p2.z) / 2 + .05)
        roots.push(new T.TubeGeometry(new T.QuadraticBezierCurve3(p0, p1, p2), 10, .012 + rnd() * .014, 5))
        // 水の中のひげ根
        for (let j = 0; j < 4; j++) {
          const s = new T.Vector3().lerpVectors(p1, p2, .3 + j * .15), e = s.clone().add(new T.Vector3((rnd() - .5) * .15, -.12 - rnd() * .2, (rnd() - .5) * .15))
          if (e.y < floor + .03) e.y = floor + .03
          roots.push(along(new T.CylinderGeometry(.002, .005, 1, 4, 1), s, e))
        }
      }
    }
    mesh(trunks, new T.MeshStandardMaterial({ map: barkTex('#6b655a', 23), roughness: .9 }))
    mesh(twigs, new T.MeshStandardMaterial({ color: 0x5a5244, roughness: .9 }))
    mesh(roots, new T.MeshStandardMaterial({ color: 0x6e3b2c, roughness: .75 }))
    const leafTex = canvasTex(32, 128, (g, w, h) => {
      g.fillStyle = '#7d9a55'; g.beginPath(); g.ellipse(w / 2, h / 2, w * .42, h * .48, 0, 0, 7); g.fill()
      g.strokeStyle = 'rgba(220,235,190,.6)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(w / 2, 4); g.lineTo(w / 2, h - 4); g.stroke()
    })
    mesh(leaves, new T.MeshStandardMaterial({ map: leafTex, alphaTest: .5, side: T.DoubleSide, roughness: .6 }))
  }

  /* ---- スイレン：岸ぎわと両脇に多く、手前のまん中はあける ---- */
  {
    const n = low ? 46 : 120, pads = [], flowers = []
    const padTex = canvasTex(128, 128, (g, w, h) => {
      const gr = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2); gr.addColorStop(0, '#5f7f35'); gr.addColorStop(1, '#3f5e25')
      g.fillStyle = gr; g.fillRect(0, 0, w, h)
      g.strokeStyle = 'rgba(160,190,110,.35)'; g.lineWidth = 1
      for (let k = 0; k < 18; k++) { const a = k / 18 * 6.28; g.beginPath(); g.moveTo(w / 2, h / 2); g.lineTo(w / 2 + Math.cos(a) * w / 2, h / 2 + Math.sin(a) * h / 2); g.stroke() }
      for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(120,60,40,${Math.random() * .25})`; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 1 + Math.random() * 5, 0, 7); g.fill() }
    })
    for (let i = 0; i < n; i++) {
      // 大きな群れ（岸ぎわと両脇）から少しずつ散らす
      const side = rnd()
      const x = side < .3 ? rnd() * W * .22 : side < .6 ? W - rnd() * W * .22 : rnd() * W
      const sz = shoreZ(x), span = -sz
      const z = side < .6 ? sz + .25 + rnd() * span * .8 : sz + .2 + Math.pow(rnd(), 2.2) * span * .55
      if (z > -.3) continue
      const r = .09 + rnd() * .13, a0 = rnd() * 6.28
      const g = new T.CircleGeometry(r, 20, a0 + .2, Math.PI * 2 - .4); g.rotateX(-Math.PI / 2); g.translate(x, surf + .004 + rnd() * .002, z); pads.push(g)
      if (rnd() < (low ? .06 : .09)) {
        // 花：二重の花びらの輪
        const pink = rnd() < .45, fl = []
        for (let ring = 0; ring < 2; ring++) for (let k = 0; k < 9; k++) {
          const pg = new T.CircleGeometry(1, 8); pg.scale(.016, .045 - ring * .01, 1); pg.translate(0, .04 - ring * .008, 0)
          pg.rotateX(-.55 - ring * .45); pg.rotateY(k / 9 * 6.28 + ring * .35); fl.push(pg)
        }
        const f = mergeGeometries(fl); fl.forEach(q => q.dispose())
        const col = new Float32Array(f.attributes.position.count * 3)
        for (let k = 0; k < col.length / 3; k++) { const y = f.attributes.position.getY(k), t = Math.min(1, y / .07); col.set(pink ? [1, .78 - t * .2, .84 - t * .1] : [1, 1, .95 - t * .1], k * 3) }
        f.setAttribute('color', new T.BufferAttribute(col, 3)); f.translate(x + r * .3, surf + .01, z + r * .2); flowers.push(f)
      }
    }
    const pm = new T.MeshStandardMaterial({ map: padTex, roughness: .38, side: T.DoubleSide })
    const pmesh = mesh(pads, pm); if (pmesh) { pmesh.castShadow = false; pmesh.renderOrder = 4 }
    mesh(flowers, new T.MeshStandardMaterial({ vertexColors: true, roughness: .5, side: T.DoubleSide, emissive: 0x332a2a }))
  }

  /* ---- 水草：細い茎に小さな葉が輪のようにつく草。水の流れでゆっくりゆれる ---- */
  {
    const tex = canvasTex(64, 256, (g, w, h) => {
      g.strokeStyle = '#4f7a34'; g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, 0); g.stroke()
      for (let y = h - 6; y > 4; y -= 9) for (const s of [-1, 1]) {
        g.fillStyle = y % 2 ? '#5e8f3c' : '#6fa247'; g.save(); g.translate(w / 2, y); g.rotate(s * (.9 + Math.random() * .3)); g.beginPath(); g.ellipse(0, -9, 3, 10, 0, 0, 7); g.fill(); g.restore()
      }
    })
    const geos = []
    const clumps = low ? 10 : 26
    for (let c = 0; c < clumps; c++) {
      const side = rnd(), x = side < .35 ? .3 + rnd() * W * .2 : side < .7 ? W - .3 - rnd() * W * .2 : .3 + rnd() * (W - .6)
      const sz = shoreZ(x), z = sz + .3 + Math.pow(rnd(), 1.6) * (-sz - .8)
      const y0 = H(x, z) - .02
      for (let k = 0; k < 4 + Math.floor(rnd() * 5); k++) {
        const h = Math.min(surf - y0 - .08, .3 + rnd() * .8); if (h < .15) continue
        const px = x + (rnd() - .5) * .3, pz = z + (rnd() - .5) * .3
        for (const ry of [0, Math.PI / 2]) {
          const g = new T.PlaneGeometry(.09, h, 1, 6); g.translate(0, h / 2, 0); g.rotateY(ry + rnd() * .5); g.translate(px, y0, pz)
          const sw = new Float32Array(g.attributes.position.count); for (let i = 0; i < sw.length; i++) sw[i] = (g.attributes.position.getY(i) - y0) / 1.2
          g.setAttribute('aSway', new T.BufferAttribute(sw, 1)); geos.push(g)
        }
      }
    }
    const m = new T.MeshStandardMaterial({ map: tex, alphaTest: .45, side: T.DoubleSide, roughness: .7 })
    m.onBeforeCompile = sh => {
      sh.uniforms.uT = TIME
      sh.vertexShader = 'uniform float uT; attribute float aSway;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float k = aSway * aSway;
        transformed.x += sin(uT * .7 + position.z * 1.3 + position.x * .4) * .09 * k;
        transformed.z += sin(uT * .55 + position.x * 1.1) * .06 * k;`)
    }
    m.customProgramCacheKey = () => 'canal-weed'
    const wm = mesh(geos, m); if (wm) wm.castShadow = false
  }

  /* ---- 沈んだ枝 ---- */
  {
    const br = []
    for (let i = 0; i < (low ? 4 : 8); i++) {
      const x = .6 + rnd() * (W - 1.2), sz = shoreZ(x), z = sz + .4 + rnd() * (-sz - 1.2), L = .8 + rnd() * 1.4, a = rnd() * 6.28
      const p0 = new T.Vector3(x, floor + .06, z), p2 = new T.Vector3(x + Math.cos(a) * L, floor + .05, Math.min(-.4, z + Math.sin(a) * L * .5))
      const p1 = p0.clone().lerp(p2, .5).add(new T.Vector3(0, .12 + rnd() * .1, 0))
      const r = .02 + rnd() * .03
      br.push(new T.TubeGeometry(new T.QuadraticBezierCurve3(p0, p1, p2), 8, r, 6))
      if (rnd() < .7) { const s = p0.clone().lerp(p2, .4 + rnd() * .3), e = s.clone().add(new T.Vector3((rnd() - .5) * .5, .15 + rnd() * .25, (rnd() - .5) * .4)); br.push(along(new T.CylinderGeometry(r * .3, r * .7, 1, 5, 1), s, e)) }
    }
    mesh(br, new T.MeshStandardMaterial({ map: barkTex('#3e3428', 37), roughness: .95 }))
  }

  /* ---- 奥：遠くの水路の岸。ぼんやりした緑と幹の影（部屋の壁を見せない） ---- */
  {
    const tex = canvasTex(1024, 256, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2d3a30'); gr.addColorStop(.6, '#3d4c33'); gr.addColorStop(1, '#2a3222')
      g.fillStyle = gr; g.fillRect(0, 0, w, h)
      g.filter = 'blur(6px)'
      for (let i = 0; i < 26; i++) { const x = Math.random() * w; g.fillStyle = `rgba(30,32,26,${.35 + Math.random() * .3})`; g.fillRect(x, 0, 6 + Math.random() * 10, h) }
      for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${90 + Math.random() * 40},${110 + Math.random() * 40},70,${.25 + Math.random() * .25})`; g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h * .7, 20 + Math.random() * 50, 14 + Math.random() * 30, 0, 0, 7); g.fill() }
    })
    const y0 = surf + .1, g = keep(new T.PlaneGeometry(W - .16, top - y0)); g.translate(W / 2, (top + y0) / 2, -D + .05)
    const bd = new T.Mesh(g, new T.MeshStandardMaterial({ map: tex, roughness: 1, emissive: 0x0c100c })); grp.add(bd)
  }
  return grp
}
