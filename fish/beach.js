// 陸に上がれるプールの岸：四角い段ではなく、砂浜（1）や岩場（2）が水の中へなだらかに下る
// 水面はプール全体に張ってあるので、岸が水面と交わる所が、そのまま曲がった水ぎわになる
import * as T from '../three.js'
import { waterPatch } from './water.js'

const SURF = .074, TOP = .345
// 岸の高さ（プールの向きに合わせた座標：x は横、t は奥の壁からの距離）
export function beachHeight(o, x, t) {
  const side = o.rot % 2 === 1, D = side ? o.w : o.d, len = D * o.shelf / 100, rock = o.beach === 2
  const t0 = len * .5, t1 = len - .3 + .55 * Math.sin(x * .8 + o.id) + .3 * Math.sin(x * 2.1 + 1.3)
  const n = rock ? .09 * Math.sin(x * 3.1 + t * 2.3) * Math.sin(x * 1.3 - t * 3.7) + .05 * Math.sin(x * 7.3 + t * 5.1) : .015 * Math.sin(x * 4.1 + t * 3.3)
  let y
  if (t < t0) y = TOP + n
  else if (t < t1) y = TOP - (t - t0) / Math.max(t1 - t0, .3) * (TOP - SURF) + n * .6
  else y = SURF - (t - t1) * (rock ? .55 : .3) + n * .3
  return Math.max(y, -o.depth + .05)
}
export function makeBeach(o, U) {
  const side = o.rot % 2 === 1, W = side ? o.d : o.w, D = side ? o.w : o.d, len = D * o.shelf / 100, rock = o.beach === 2
  const C = Math.cos(o.rot * Math.PI / 2), S = Math.sin(o.rot * Math.PI / 2), cx = o.x + o.w / 2, cz = o.z + o.d / 2
  const tMax = Math.min(D - .3, len + (o.depth + .4) / (rock ? .55 : .3) + .5)
  const x0 = -W / 2 + .26, x1 = W / 2 - .26, nx = Math.max(8, Math.round((x1 - x0) / .35)), nt = Math.max(8, Math.round(tMax / .22))
  const P = [], N = [], UV = [], Cc = [], I = []
  const dry = rock ? new T.Color(.46, .43, .39) : new T.Color(.86, .78, .6), wet = rock ? new T.Color(.25, .24, .22) : new T.Color(.55, .47, .34), deep = rock ? new T.Color(.34, .33, .3) : new T.Color(.72, .65, .5)
  const col = new T.Color()
  for (let j = 0; j <= nt; j++) for (let i = 0; i <= nx; i++) {
    const x = x0 + (x1 - x0) * i / nx, t = .25 + (tMax - .25) * j / nt, y = beachHeight(o, x, t)
    const lz = -D / 2 + t
    P.push(cx + x * C + lz * S, y, cz + lz * C - x * S); UV.push(x / 2, t / 2)
    // 水ぎわは濡れて暗い色、水の中は少し明るい砂
    const w = Math.exp(-Math.pow((y - SURF) / (rock ? .12 : .07), 2))
    col.copy(y > SURF ? dry : deep).lerp(wet, w)
    const v = rock ? .85 + .3 * Math.abs(Math.sin(x * 5.3 + t * 3.1) * Math.sin(x * 1.7 - t * 2.2)) : .94 + .06 * Math.sin(x * 9 + t * 7)
    Cc.push(col.r * v, col.g * v, col.b * v)
  }
  for (let j = 0; j < nt; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; I.push(a, b, a + 1, b, b + 1, a + 1) }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(UV, 2)); g.setAttribute('color', new T.Float32BufferAttribute(Cc, 3))
  g.setIndex(I); g.computeVertexNormals()
  // 法線の向き（裏返っていれば直す）
  if (g.attributes.normal.getY(0) < 0) { for (let k = 0; k < I.length; k += 3) { const t = I[k + 1]; I[k + 1] = I[k + 2]; I[k + 2] = t } g.setIndex(I); g.computeVertexNormals() }
  const mat = waterPatch(new T.MeshStandardMaterial({ vertexColors: true, roughness: rock ? .8 : .95, side: T.DoubleSide }), U)
  const mesh = new T.Mesh(g, mat); mesh.receiveShadow = true; mesh.castShadow = false
  const grp = new T.Group(); grp.name = 'beach'; grp.add(mesh)
  // 岩場：大小の丸い岩を岸に並べる
  if (rock) {
    const rg = new T.IcosahedronGeometry(1, 2), rp = rg.attributes.position
    for (let k = 0; k < rp.count; k++) { const x = rp.getX(k), y = rp.getY(k), z = rp.getZ(k), f = 1 + .18 * Math.sin(x * 4.1 + y * 3.3) * Math.sin(z * 3.7 - y * 2.1); rp.setXYZ(k, x * f, y * f * .65, z * f) }
    rg.computeVertexNormals()
    const n = Math.max(4, Math.round(W * len / 6)), im = new T.InstancedMesh(rg, waterPatch(new T.MeshStandardMaterial({ color: 0x77716a, roughness: .85 }), U), n)
    const m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler()
    for (let k = 0; k < n; k++) {
      const x = x0 + .6 + (x1 - x0 - 1.2) * ((k * .618 + .13) % 1), t = .6 + (len * .95) * ((k * .382 + .41) % 1), r = .25 + .45 * ((k * .7548) % 1)
      const lz = -D / 2 + t; e.set(0, k * 2.4, 0); q.setFromEuler(e)
      m.compose(new T.Vector3(cx + x * C + lz * S, beachHeight(o, x, t) + r * .2, cz + lz * C - x * S), q, new T.Vector3(r, r, r)); im.setMatrixAt(k, m)
    }
    im.receiveShadow = true; im.castShadow = true; grp.add(im)
  }
  return grp
}
