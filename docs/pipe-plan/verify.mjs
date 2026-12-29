// しおさい水族館 • 0497977f • 全館の初期配置をメモリ内だけで検証
import assert from 'node:assert/strict'
import {testWing,westWing} from './rooms.mjs'
import * as H from '../../hydro.js'
import * as L from '../../layout.js'

const world = H.design('world')
const serial = o => H.serial(world,o)
const wells = new Map(H.basins(world).map(o=>[serial(o),o]))
assert.equal(wells.size,41)
assert.equal(wells.get('T29').fish,'bluewhale')
assert.equal(wells.get('T22').fish,'whaleshark')
assert.equal(wells.get('T30').fish,'belugas')
assert.equal(H.manifold(world).length,12)
const p = o => [o.x,o.z,o.w,o.d]
const round = n => Number(n.toFixed(3))
function summary(m,r=H.report(m)) {
  const {connected,running,ok,meters} = r
  const errors = [...r.links.values()].filter(l=>l.node && l.state!=='正常')
    .map(l=>[H.serial(m,l.o),l.state,round(l.rate),l.length,H.serial(m,l.node.a)])
  return {connected,running,ok,meters,errors}
}
function access(m) {
  const {goals}=L.pathCheck(m)
  return H.basins(m).filter(o=>!goals.get(o.id)).map(o=>H.serial(m,o))
}
const initial=summary(world)
const before=access(world)
const auto=structuredClone(world)
H.connectAll(auto)
const automatic=summary(auto)
const byPlant = [
  // 既設はシリアル順。末尾の [level,x,z] は追加設備の北西角
  ['アザラシ','P03'],['セイウチ','P01'],['ラッコ','P02'],
  ['アシカ控え','P05'],['ナイトイルカ','P10'],['東・礁','T18 T26'],
  ['シャチ','P06'],['北西・黒潮','T20'],['北東・黒潮','T21'],
  ['ジンベエザメ','T22'],['アシカ主槽','P04'],['シロナガスクジラ','T29'],
  ['シロイルカ','T30',[2,-150,-23]],
  ['マンボウ','T23',[2,-137,-77]],
  ['ウミガメ','P09',[1,-153,-76]],
  ['渓流','T24',[2,-118,-51]],
  ['熱帯河川','T25',[2,-157,-31]],
  ['アザラシ隔離','P11',[1,-116,-9]],
  ['ペンギン','P07',[1,-102,8]],
  ['屋外イルカ','P08',[2,95,17]],
  ['本館・黒潮','T01 T10 T11',[1,-26,19]],
  ['本館・礁','T02 T03 T04 T05 T06 T07 T12 T13 T14',[1,23,-7]],
  ['本館・川','T08 T09 T15 T16',[0,-10,-33]],
  ['東・川','T19',[0,59,7]],
  ['西・礁','T27 T28',[1,-66,-73]],
  ['本館・池','T17',[0,-1,-32]]
]
// 既設小系統を東の機械室から各展示の裏へ。操作対象は新規生成した world のみ。
const moves={F04:[50,-15],F06:[93,-36]}
const seen=new Set()
const plants=byPlant.map(([name,ids,loc],i)=>{
  const a=loc ? H.plant(...loc) : H.manifold(world)[i]
  const from=p(a)
  if(!loc && moves[serial(a)]) {
    const [x,z]=moves[serial(a)]
    assert.equal(L.verify(world,{...a,x,z}),'',name)
    Object.assign(a,{x,z})
  }
  if(loc) {
    assert.equal(L.verify(world,a),'',name)
    L.part(world,a)
  }
  for(const k of ids.split(' ')) {
    assert(!seen.has(k),k)
    const o=wells.get(k)
    H.detach(o)
    o.filter=a.id
    seen.add(k)
  }
  return {key:serial(a),id:a.id,name,ids,rect:p(a),rated:H.units[a.level][4],added:Boolean(loc),from}
})
assert.equal(seen.size,wells.size)
const paths=H.report(world)
for(const l of paths.links.values()) {
  assert(l.path,serial(l.o))
  // 目標流量の110%を距離補正後に通せる最小径。見た目用に内径≒呼び径、2 m/s も目安にする。
  const i=H.bores.findIndex(([label,q],j)=>j>0 && Math.min(q/(1+.0028*l.length),
    Math.PI*(parseInt(label)/2000)**2*3600*2)>=1.1*l.need)
  l.o.bore=i>0 ? i : 4
}
const net=H.report(world)
const planned=summary(world,net)
const after=access(world)
const valid=L.validateProject(world)
for (const a of plants) {
  const n=net.nodes.get(a.id)
  a.need=round(n.need)
  a.load=round(n.need/n.rated*100)
}
const rows=[...net.links.values()].map(l=>{
  const o=l.o,a=l.node.a
  const bends=l.path.filter(([x,z],i,v)=>!i||i===v.length-1 ||
    2*x!==v[i-1][0]+v[i+1][0] || 2*z!==v[i-1][1]+v[i+1][1])
  return {key:serial(o),id:o.id,rect:p(o),circle:!!o.round,plant:serial(a),
    volume:round(H.volume(o)),cycle:o.cycle||2,need:round(l.need),
    L:l.length,mm:parseInt(H.bores[l.bore][0]),limit:round(l.limit),
    flow:round(l.rate),state:l.state,bends}
}).sort((a,b)=>a.key.localeCompare(b.key))
const banks=['T22','T29'].map((key,j)=>{
  // 追加仕様の机上試算。既存コードの単機式を並列に適用し、既設機を加算しない。
  const l=net.links.get(wells.get(key).id), Lmax=[90,160][j]
  const duty=[2,13][j], pipes=[2,3][j], target=l.need*1.10
  const one=Math.min(H.units[3][4],H.bores[4][1]/(1+.0028*Lmax))
  const v=target/duty/pipes/(Math.PI*.45**2)/3600
  assert(one*duty>=target && one*(duty-1)<target && v<=2)
  const pads=Array.from({length:duty+1},(_,i)=>j ?
    [-45+14*(i%7),-219+9*Math.floor(i/7),9,5] : [86+i*10,-71,9,5])
  const box=j?[-50,-220,100,16]:[84,-80,34,24]
  assert(box[0]>=-L.LIM && box[1]>=-L.LIM && box[0]+box[2]<=L.LIM && box[1]+box[3]<=L.LIM)
  if(key==='T22')assert(box[0]>wells.get(key).tube+3)
  for(const [i,[x,z,w,d]] of pads.entries()){
    assert(x>=box[0]&&z>=box[1]&&x+w<=box[0]+box[2]&&z+d<=box[1]+box[3])
    for(const [X,Z,W,D] of pads.slice(0,i))assert(X+W<=x||Z+D<=z||x+w<=X||z+d<=Z)
  }
  return {key,Lmax,duty,standby:1,pipes,one:round(one),target:round(target),
    available:round(one*duty),twoOut:round(one*(duty-1)),v:round(v),box,pads}
})
const wing=testWing(world)
const combined=summary(westWing(world))
assert(wing.valid && !wing.blocked && !wing.spawnBlocked && wing.beluga)
assert.equal(combined.ok,39)
const data={initial,automatic,planned,valid,before,after,banks,plants,rows,wing,combined}
if (process.argv.includes('--csv')) {
  console.log('basin,id,plant,plant_id,system,x,z,plant_x,plant_z,rated_m3h,plant_total_m3h,volume_m3,cycle_h,demand_m3h,game_length_m,bore_mm,limit_m3h,flow_m3h,status')
  for(const r of rows){
    const f=plants.find(a=>a.key===r.plant)
    console.log([r.key,r.id,f.key,f.id,f.name,...r.rect.slice(0,2),...f.rect.slice(0,2),
      f.rated,f.need,r.volume,r.cycle,r.need,r.L,r.mm,r.limit,r.flow,r.state].join(','))
  }
} else if(process.argv.includes('--json')) console.log(JSON.stringify(data,null,2))
else console.log({initial,automatic,planned,valid,before,after,banks,wing,combined})
assert(valid)
assert.deepEqual(after,before)
assert.deepEqual(after,['T30'])
assert.equal(planned.connected,41)
assert.equal(planned.ok,39)
assert.deepEqual(planned.errors.map(r=>r[0]),['T22','T29'])

