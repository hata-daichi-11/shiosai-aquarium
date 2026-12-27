// 同じ材質の動かない部品を1つにまとめて描く（部品の数がそのまま描く手間になる）
import * as T from '../three.js'
import { mergeGeometries } from './lib/BufferGeometryUtils.js'

// grp の直下の、ふつうの Mesh（重ねる順番の指定なし・userData.keep なし）を材質ごとにまとめる
export function mergeByMaterial(grp) {
  const by = new Map()
  for (const o of grp.children) {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.userData.keep || o.renderOrder || Array.isArray(o.material) || o.children.length) continue
    const a = o.geometry.attributes; if (!a.position || !a.normal || !a.uv) continue
    if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(o)
  }
  for (const [mat, list] of by) {
    if (list.length < 2) continue
    const indexed = list.every(o => o.geometry.index)
    const geos = list.map(o => {
      o.updateMatrix()
      let g = o.geometry.clone().applyMatrix4(o.matrix); if (!indexed && g.index) g = g.toNonIndexed()
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k)
      g.morphAttributes = {}; return g
    })
    const g = mergeGeometries(geos); geos.forEach(x => x.dispose()); if (!g) continue
    const mesh = new T.Mesh(g, mat); mesh.castShadow = list.some(o => o.castShadow); mesh.receiveShadow = list.some(o => o.receiveShadow)
    for (const o of list) { o.geometry.dispose(); grp.remove(o) }
    grp.add(mesh)
  }
}
