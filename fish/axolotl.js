// ウーパールーパー（メキシコサラマンダー）：自由に使える実物スキャンがないので、
// 体つきの近い仲間（ブチサンショウウオ、CC0 の実物スキャン）の体に、ウーパールーパーだけが持つ形を足す。
//  ・頭を少し幅広く平たく
//  ・頭のうしろ両側に、3本ずつの外えら（羽毛のような細い糸がびっしり）
//  ・背中の首のうしろから尾の先まで、腹は後ろあしから尾の先まで、うすい膜のひれ
//  ・小さな目（色の型ごとに黒・赤）
// 体の色の型：野生型（黒っぽいオリーブ）、リューシスティック（白桃色、いわゆるウーパールーパー）、ゴールデン、ブラック
// 入力は museum-fish.js の normalize() の結果（長さ1、頭が +X、背が +Y、aU＝頭0〜尾1）
import * as T from '../three.js'

export const MORPHS = {
  wild: { gill: '#5c4752', fin: '#4d4a3c', eye: '#14120f', tint: [.82, .86, .74] },
  leu:  { gill: '#d9546c', fin: '#f0d0c8', eye: '#0d0b0b', recolor: ['#b88580', '#f1cfc7'] },
  gold: { gill: '#e2707c', fin: '#f2dba4', eye: '#b8505c', recolor: ['#cf9a48', '#f6dd94'] },
  mel:  { gill: '#3a2c34', fin: '#2a2628', eye: '#0a0909', recolor: ['#17151a', '#3c3639'] }
}

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

// 体の色を置きかえた模様：スキャンの濃淡（明るさ）だけを残して、型の色の間で塗り直す
const recolored = new Map()
function recolor(map, [c0, c1], key) {
  if (recolored.has(key)) return recolored.get(key)
  const img = map.image, w = img.width, h = img.height
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d')
  g.drawImage(img, 0, 0); const d = g.getImageData(0, 0, w, h), px = d.data
  const a = new T.Color(c0), b = new T.Color(c1)
  const A = [a.r, a.g, a.b].map(v => v * 255), B = [b.r, b.g, b.b].map(v => v * 255)
  for (let i = 0; i < px.length; i += 4) {
    const l = (px[i] * .3 + px[i + 1] * .59 + px[i + 2] * .11) / 255
    const t = Math.min(1, Math.max(0, (l - .04) / .34)), s = t * t * (3 - 2 * t)
    px[i] = A[0] + (B[0] - A[0]) * s; px[i + 1] = A[1] + (B[1] - A[1]) * s; px[i + 2] = A[2] + (B[2] - A[2]) * s
  }
  g.putImageData(d, 0, 0)
  const t = new T.CanvasTexture(cv); t.colorSpace = map.colorSpace; t.flipY = map.flipY; t.wrapS = map.wrapS; t.wrapT = map.wrapT; t.anisotropy = 4
  recolored.set(key, t); return t
}

export function axolotl(parts, morph) {
  const M = MORPHS[morph] || MORPHS.wild
  const body = parts.map(p => {
    let mat = p.mat
    if (M.recolor && mat?.map?.image) { mat = mat.clone(); mat.map = recolor(mat.map, M.recolor.map(c => new T.Color(c).convertLinearToSRGB().getHexString()).map(h => '#' + h), morph) }
    return { g: p.g.clone(), mat }
  })
  // ---- 向き：あし（体の横に張り出した所）が背より上にあれば、腹が上なので体の軸まわりに半回転 ----
  let up = 0, nLeg = 0
  for (const { g } of body) { const a = g.attributes.position; for (let i = 0; i < a.count; i++) if (Math.abs(a.getZ(i)) > .06) { up += a.getY(i); nLeg++ } }
  const flip = nLeg && up / nLeg > 0 ? -1 : 1
  // 体を少しずんぐりに、頭を幅広く平たく
  for (const { g } of body) {
    const a = g.attributes.position, n = g.attributes.normal
    for (let i = 0; i < a.count; i++) {
      const x = a.getX(i), k = smooth(.2, .42, x), sz = 1.22 * (1 + .26 * k), sy = 1.12 * (1 - .06 * k)
      a.setY(i, flip * a.getY(i) * sy); a.setZ(i, flip * a.getZ(i) * sz)
      if (n) { const v = new T.Vector3(n.getX(i), flip * n.getY(i) / sy, flip * n.getZ(i) / sz).normalize(); n.setXYZ(i, v.x, v.y, v.z) }
    }
    a.needsUpdate = true; if (n) n.needsUpdate = true
  }
  // ---- 体の輪郭：長さ方向に区切って、背の高さ・腹の低さ・半分の幅 ----
  const N = 64, top = new Float32Array(N).fill(-1), bot = new Float32Array(N).fill(1), hw = new Float32Array(N)
  const bin = x => Math.min(N - 1, Math.max(0, Math.floor((x + .5) * N)))
  for (const { g } of body) {
    const a = g.attributes.position
    for (let i = 0; i < a.count; i++) { if (Math.abs(a.getZ(i)) > .03) continue; const b = bin(a.getX(i)), y = a.getY(i); if (y > top[b]) top[b] = y; if (y < bot[b]) bot[b] = y }
  }
  for (const { g } of body) {
    const a = g.attributes.position
    for (let i = 0; i < a.count; i++) { const b = bin(a.getX(i)); if (a.getY(i) > (top[b] + bot[b]) / 2) hw[b] = Math.max(hw[b], Math.abs(a.getZ(i))) }
  }
  // 区切りの間をならす
  const at = (arr, x) => { const f = (x + .5) * N - .5, i = Math.max(0, Math.min(N - 2, Math.floor(f))), t = Math.min(1, Math.max(0, f - i)); return arr[i] + (arr[i + 1] - arr[i]) * t }
  for (const arr of [top, bot, hw]) for (let i = 1; i < N; i++) if (arr === top ? arr[i] < -.9 : arr === bot ? arr[i] > .9 : arr[i] === 0) arr[i] = arr[i - 1]

  const out = [...body]
  const finish = (P, I, mat) => {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals()
    const u = new Float32Array(P.length / 3); for (let i = 0; i < u.length; i++) u[i] = Math.min(1, Math.max(0, .5 - P[i * 3]))
    g.setAttribute('aU', new T.BufferAttribute(u, 1))
    out.push({ g, mat })
  }

  // ---- ひれ：背は首のうしろ（x=.14）から、腹は後ろあしのうしろ（x=-.14）から、尾の先まで ----
  {
    const P = [], I = []
    const strip = (x0, x1, edge, hgt, sign) => {
      const n = 40, base = P.length / 3
      for (let k = 0; k <= n; k++) {
        const x = x0 + (x1 - x0) * k / n, e = at(edge, x), h = hgt(x) * (1 + .12 * Math.sin(x * 70))
        P.push(x, e - sign * .004, 0, x, e + sign * h, 0)
      }
      for (let k = 0; k < n; k++) { const a = base + k * 2; I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3) }
    }
    strip(.14, -.5, top, x => .03 * smooth(.14, -.02, x) * (1 - smooth(-.36, -.5, x)) + .012 * smooth(-.4, -.5, x) * (1 - smooth(-.47, -.5, x)), 1)
    strip(-.14, -.5, bot, x => .026 * smooth(-.14, -.24, x) * (1 - smooth(-.38, -.5, x)), -1)
    finish(P, I, new T.MeshStandardMaterial({ color: M.fin, roughness: .35, transparent: true, opacity: .55, depthWrite: false }))
  }

  // ---- 外えら：首の両側に3本ずつ。上の1本は上うしろへ、下の1本は横うしろへ ----
  {
    const P = [], I = []
    const xg = .3, b = bin(xg), mid = (top[b] + bot[b]) / 2
    const yb = mid + (top[b] - mid) * .45, zb = at(hw, xg) * .92
    const v = new T.Vector3(), side = new T.Vector3(), up = new T.Vector3()
    const tube = (p0, d, len, r0, r1) => {
      // 細い円すいの柄
      const s = 6, base = P.length / 3
      side.set(0, 1, 0).cross(d).normalize(); if (side.lengthSq() < .1) side.set(1, 0, 0); up.copy(d).cross(side).normalize()
      for (let k = 0; k <= 1; k++) for (let j = 0; j < s; j++) {
        const a = j / s * Math.PI * 2, r = k ? r1 : r0
        v.copy(p0).addScaledVector(d, len * k).addScaledVector(side, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r); P.push(v.x, v.y, v.z)
      }
      for (let j = 0; j < s; j++) { const a = base + j, c = base + (j + 1) % s; I.push(a, c, a + s, c, c + s, a + s) }
    }
    const blade = (p, dir, len, w) => {
      // 糸のように細い葉：根元が太く、先が細い（2枚の三角形）
      side.set(0, 1, 0).cross(dir); if (side.lengthSq() < .01) side.set(0, 0, 1); side.normalize().multiplyScalar(w / 2)
      const base = P.length / 3
      P.push(p.x - side.x, p.y - side.y, p.z - side.z, p.x + side.x, p.y + side.y, p.z + side.z)
      v.copy(p).addScaledVector(dir, len); P.push(v.x + side.x * .25, v.y + side.y * .25, v.z + side.z * .25, v.x - side.x * .25, v.y - side.y * .25, v.z - side.z * .25)
      I.push(base, base + 1, base + 2, base, base + 2, base + 3)
    }
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    // 柄の曲線：根元から外へ出て、先は後ろへ流れる
    const curve = (p0, d, len, t, out) => out.copy(p0).addScaledVector(d, len * t).add(new T.Vector3(-len * .38 * t * t, -len * .06 * t * t, 0))
    for (const s of [-1, 1]) {
      const rami = [[.78, .95, .18, .1], [.28, 1.05, .0, .108], [-.18, 1.1, -.16, .094]]   // 仰角、後ろから外への角度、根元の高さ、長さ
      rami.forEach(([el, yaw, dy, len]) => {
        const p0 = new T.Vector3(xg - .012, yb + dy * (top[b] - mid), s * zb)
        const d = new T.Vector3(-Math.cos(el) * Math.cos(yaw), Math.sin(el), s * Math.cos(el) * Math.sin(yaw)).normalize()
        // 柄：曲線にそって5つの円すいをつなぐ
        const segs = 5, q0 = new T.Vector3(), q1 = new T.Vector3()
        for (let k = 0; k < segs; k++) {
          curve(p0, d, len, k / segs, q0); curve(p0, d, len, (k + 1) / segs, q1)
          const dd = q1.clone().sub(q0), l = dd.length(); dd.normalize()
          tube(q0, dd, l * 1.08, .0064 - .0042 * k / segs, .0064 - .0042 * (k + 1) / segs)
        }
        // 糸：柄の後ろ側に、ふさふさと2列。中ほどが長く、先へ短く。少し垂れる
        const back = new T.Vector3(-1, -.12, 0).normalize(), perp = new T.Vector3().crossVectors(d, back).normalize()
        for (let k = 0; k < 34; k++) {
          const t = .08 + k / 33 * .9, p = curve(p0, d, len, t, new T.Vector3())
          const L = (.01 + .022 * Math.sin(Math.PI * Math.min(1, .15 + t * .95))) * (.8 + rnd() * .4)
          for (const q of [-1, 1]) {
            const dir = back.clone().multiplyScalar(.8).addScaledVector(perp, q * (.35 + rnd() * .3)).addScaledVector(d, .1 + rnd() * .1).normalize()
            blade(p, dir, L, .0068)
          }
        }
      })
    }
    finish(P, I, new T.MeshStandardMaterial({ color: M.gill, emissive: new T.Color(M.gill).multiplyScalar(.18), roughness: .55 }))
  }

  // ---- 目：小さく、頭の上の横 ----
  {
    const xe = .415, b = bin(xe), mid = (top[b] + bot[b]) / 2, P = [], I = []
    const sph = new T.SphereGeometry(.0105, 10, 8)
    for (const s of [-1, 1]) {
      const base = P.length / 3, a = sph.attributes.position
      for (let i = 0; i < a.count; i++) P.push(a.getX(i) + xe, a.getY(i) + mid + (top[b] - mid) * .5, a.getZ(i) + s * at(hw, xe) * .9)
      for (const k of sph.index.array) I.push(base + k)
    }
    sph.dispose()
    finish(P, I, new T.MeshStandardMaterial({ color: M.eye, roughness: .12 }))
  }
  return out
}
