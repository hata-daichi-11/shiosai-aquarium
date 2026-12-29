import * as L from './layout.js'
export const profiles=[
 ['多目的',12,8,3,0,'プール'],
 ['イルカ',30,18,6,0,'イルカプール'],
 ['アシカ・アザラシ',16,10,3,30,'上陸場付きプール'],
 ['隔離・ケア',9,6,2,10,'ケアプール'],
 ['大型鯨類',48,28,12,0,'大回遊プール']
]
export const units=[
 ['小型ろ過機',2,2,1.79,80],
 ['標準ろ過機',4,3,2.55,650],
 ['大型プラント',7,4,3.38,3600],
 ['大水量プラント',9,5,3.66,12500]
]
export const bores=[['自動',0],['100 mm',95],['250 mm',750],['600 mm',4100],['900 mm',15000]]
export const fmt=n=>Math.round(n).toLocaleString('ja-JP')
export const dec=n=>Number(n.toFixed(1)).toLocaleString('ja-JP')
export const pool=(n,x=0,z=0)=>{
 let [,w,d,depth,shelf]=profiles[n]
 return L.newItem('pool',x,z,{w,d,depth,shelf,profile:n,tone:[0,0,1,3,2][n],quality:98})
}
export const plant=(level,x=0,z=0)=>{
 let [,w,d,h]=units[level]
 return L.newItem('plant',x,z,{w,d,h,level,dirt:0,speed:100})
}
// 表示・ろ過は両方とも公称寸法で換算
export const surfaceArea=o=>o.round ? Math.PI*o.w*o.d/4 : o.w*o.d*(1-o.shelf/100)
export function volume(o){
 if(o.kind==='pool')return surfaceArea(o)*o.depth
 const base=Math.min(.49,o.h*.28)
 return Math.max(.05,(o.w-.14)*(o.d-.14)*(o.h-base-.15))
}
export const demand=o=>volume(o)/(o.cycle||2)
export const center=o=>[Math.floor(o.x+o.w*.5),Math.floor(o.z+o.d*.5)]
export const qFor=o=>o.quality??98
const num=(m,o)=>String(m.items.filter(k=>k.kind===o.kind).findIndex(k=>k.id===o.id)+1).padStart(2,'0')
export function name(m,o){
 if(!o)return '未接続'
 const k=o.kind
 return (k==='plant'?'ろ過機 ':k==='tank'?'水槽 ':k==='pool'?profiles[o.profile][5]+' ':L.itemNames[k])+num(m,o)
}
export const serial=(m,o)=>(o.kind==='plant'?'F':o.kind==='pool'?'P':'T')+num(m,o)
export const manifold=m=>m.items.filter(o=>o.kind==='plant')
export const basins=m=>m.items.filter(L.isWater)
const dirs=[[1,0],[0,1],[-1,0],[0,-1]]
// Pipes run within the service floor, may cross partitions and never cross a pool pit.
function borePath(m,pits,start,end,target){
 const first=L.key(...start),goal=L.key(...end)
 if(!m.tiles[first]||!m.tiles[goal]||pits.has(first))return null
 const entries=new Map([[first,null]]),q=[start]
 for(let p of q){
  let id=L.key(...p)
  if(target?.kind==='pool'?pits.get(id)===target.id:id===goal){
   let out=[]
   while(p){out.push([p[0]+.5,p[1]+.5]);p=entries.get(L.key(...p))}
   return out.reverse()
  }
  for(let [dx,dz] of dirs){
   let x=p[0]+dx,z=p[1]+dz,key=L.key(x,z)
   if(entries.has(key)||!m.tiles[key]||pits.has(key)&&pits.get(key)!==target?.id)continue
   entries.set(key,p);q.push([x,z])
  }
 }
 return null
}
function pitsFor(m){
 const pits=new Map()
 for(let o of m.items)if(o.kind==='pool')for(let i=o.x;i<o.x+o.w;i++)for(let j=o.z;j<o.z+o.d;j++)pits.set(L.key(i,j),o.id)
 return pits
}
function route(m,pits,a,o){
 let start=center(a),end=center(o)
 if(o.via){
  let from=borePath(m,pits,start,o.via),to=from&&borePath(m,pits,o.via,end,o)
  return to?[...from.slice(0,-1),...to]:null
 }
 return borePath(m,pits,start,end,o)
}
export function detach(o){delete o.filter;delete o.via}
export function connectAll(m){
 let plants=manifold(m),pits=pitsFor(m),used=new Map(plants.map(a=>[a.id,0]))
 if(!plants.length)return '先にろ過機を置いてください'
 for(let o of basins(m))if(used.has(o.filter))used.set(o.filter,used.get(o.filter)+demand(o))
 for(let o of basins(m).filter(o=>!o.filter).sort((a,b)=>volume(b)-volume(a))){
  let best=null,score=Infinity
  for(let a of plants){
   const next=(used.get(a.id)+demand(o))/units[a.level][4]
   if(next>1&&score<1000)continue
   const path=route(m,pits,a,o)
   if(!path)continue
   let cost=path.length+Math.max(0,next-1)*1300+next*5+(a.speed?0:900)
   if(cost<score){best=a;score=cost}
  }
  if(best){o.filter=best.id;used.set(best.id,used.get(best.id)+demand(o))}
 }
}
export function report(m){
 const nodes=new Map(),links=new Map(),pits=pitsFor(m)
 let water=0,flow=0,energy=0,running=0,ok=0,connected=0,meters=0
 for(let a of manifold(m)){
  let rated=units[a.level][4],capacity=rated*(a.speed/100)*(1-.0065*a.dirt)
  nodes.set(a.id,{a,rated,capacity,need:0,out:0,links:[],power:0})
 }
 for(let o of basins(m)){
  let node=nodes.get(o.filter),path=node&&route(m,pits,node.a,o),need=demand(o)
  let length=path?path.length+1:0
  let bore=o.bore||bores.findIndex(b=>b[1]>need*1.1)
  if(bore<1)bore=4
  let limit=bores[bore][1]/(1+length*.0028)
  let link={o,path,node,bore,length,limit,need,rate:0,hours:0,ratio:0}
  if(node){
   node.links.push(link)
   if(path){node.need+=need;connected++;meters+=length*2}
  }
  water+=volume(o);links.set(o.id,link)
 }
 for(let node of nodes.values()){
  const active=node.links.filter(l=>l.path),spare=node.capacity
  let remain=spare,share=node.need
  for(let l of active.sort((a,b)=>a.limit/a.need-b.limit/b.need)){
   l.rate=Math.min(l.limit,remain*l.need/Math.max(.001,share),l.need*1.5)
   remain=Math.max(0,remain-l.rate);share-=l.need
   l.ratio=l.rate/l.need;l.hours=l.rate>0?volume(l.o)/l.rate:0
   node.out+=l.rate
  }
  let a=node.a
  node.power=node.out?(.2+node.out*.043*(1+a.dirt*.004)*(a.speed/100)**.7):0
  energy+=node.power;flow+=node.out
 }
 for(let l of links.values()){
  if(l.rate>0)running++
  l.state=!l.node?'未接続':!l.path?'配管が途切れています':!l.rate?'ポンプ停止中':l.ratio<.999?l.limit<l.need?'管径不足':'処理能力不足':qFor(l.o)<75?'透明度低下':'正常'
  if(l.state==='正常')ok++
 }
 return {nodes,links,water,flow,energy,running,connected,ok,meters}
}
export function simulate(m,hours){
 let net=report(m)
 m.hours=m.hours||0;m.kwh=m.kwh||0
 for(let i=0;i<hours;i++){
  if(i)net=report(m)
  for(let l of net.links.values()){
   let q=qFor(l.o),rate=l.ratio
   l.o.quality=L.clamp(q+((98-q)*Math.min(rate,1.4)*.15)-(1-Math.min(1,rate))*3,5,100)
  }
  for(let node of net.nodes.values())if(node.out>0)node.a.dirt=L.clamp(node.a.dirt+.55+1.1*node.out/node.rated,0,100)
  m.hours++;m.kwh+=net.energy
 }
}
// しおさい全館：中央の6部屋の館に、海獣ケア館（西）・海獣スタジアム（東）・大回遊ホール（北）・
// ジンベエザメの大水槽ホール（北東）を廊下でつなぐ。南の出口から広場・浜辺・海へ出られる
function campus(){
 const m=L.blueprint('world')
 const put=o=>L.part(m,o),add=(k,x,z,o={})=>put(L.newItem(k,x,z,o))
 // 別の設計をずらして写す（水槽とろ過設備のつながりも写す）
 const graft=(sub,dx,dz)=>{
  const cells=[]
  for(const [k,v] of Object.entries(sub.tiles)){const [x,z]=k.split(',').map(Number),n=L.key(x+dx,z+dz);m.tiles[n]=v;cells.push(n)}
  for(const [k,v] of Object.entries(sub.walls)){const e=L.parseEdge(k);m.walls[L.edge(e.d,e.x+dx,e.z+dz)]=v}
  const ids=new Map()
  for(const o of sub.items){const c={...o,x:o.x+dx,z:o.z+dz};if(o.via)c.via=[o.via[0]+dx,o.via[1]+dz];ids.set(o.id,c);put(c)}
  for(const c of ids.values())if(c.filter!=null)c.filter=ids.get(c.filter)?.id
  return cells
 }
 // 部屋ごとの天井高
 const raise=(cells,h)=>{const done=new Set();for(const k of cells){if(done.has(k))continue;const [x,z]=k.split(',').map(Number);for(const c of L.setRoomHeight(m,x,z,h))done.add(c)}}
 // 廊下：建物とのつなぎ目は壁にし、両端だけ出入口にする
 const corridor=(x,z,w,d,h,doors)=>{
  const before=new Set(Object.keys(m.tiles)),cells=[]
  L.rect(m,x,z,w,d,'stone')
  for(let a=x;a<x+w;a++)for(let b=z;b<z+d;b++){
   cells.push(L.key(a,b))
   for(const [e,u,v] of L.sides(a,b)){
    const other=L.neighbors(e,u,v).map(p=>L.key(...p)).find(k=>k!==L.key(a,b))
    if(before.has(other)&&m.walls[L.edge(e,u,v)]!=='door')m.walls[L.edge(e,u,v)]='wall'
   }
  }
  for(const [e,u,v,n] of doors)L.partition(m,e,u,v,n,'door')
  raise(cells,h)
 }
 m.wing='campus'
 // 海獣ケア館（西・天窓）と海獣スタジアム（東）：南の出入口から浜辺へも出られる
 raise(graft(design('rescue'),-73,0),10)
 raise(graft(design('arena'),80,0),14)
 // 大回遊ホール（北・天井高 18 m）
 raise(graft(design('abyss'),0,-77),18)
 // ジンベエザメの大水槽ホール（北東・天井高 16 m）：幅 72 m・高さ 15.6 m の水槽が北の壁一面
 const X=38,Z=-100
 // 水槽は奥行き 30 m：ホールを北へ 11 m 広げ、その分も水槽にする
 L.rect(m,X,Z-11,80,67,'slate');L.rect(m,X+2,Z+18,76,36,'stone')
 const mega=add('tank',X+4,Z-10,{w:72,d:30,h:15.6,tone:2,fish:'whaleshark',tube:X+40})
 for(const x of [X+7,X+35,X+63])add('stand',x,Z+38)
 for(const x of [X+18,X+30,X+48,X+60])add('bench',x,Z+30)
 for(const [x,z] of [[X+2,Z+52],[X+77,Z+52],[X+2,Z+20],[X+77,Z+20]])add('tree',x,z)
 add('sign',X+33,Z+50);add('sign',X+46,Z+50)
 raise(Object.keys(m.tiles).filter(k=>{const [x,z]=k.split(',').map(Number);return x>=X&&x<X+80&&z>=Z-11&&z<Z+56}),16)
 // ろ過の機械室：大水槽の水をまわす大水量プラント。スタジアムへ向かう廊下から中が見える
 L.rect(m,93,-42,11,17,'slate')
 const p1=put(plant(3,94,-41)),p2=put(plant(3,94,-31))
 mega.filter=p1.id
 // 廊下
 L.partition(m,'v',34,3,4,'door');L.partition(m,'v',-34,3,4,'door');L.partition(m,'h',-3,-36,6,'door')
 corridor(34,3,16,4,4,[['v',50,3,4]])                       // 中央の館 → 海獣スタジアム
 corridor(-50,3,16,4,4,[['v',-50,3,4]])                     // 中央の館 → 海獣ケア館
 corridor(-3,-46,6,10,5,[])                                 // 中央の館（川と湖の部屋）→ 大回遊ホール
 corridor(34,-74,4,4,5,[['v',34,-74,4],['v',38,-74,4]])     // 大回遊ホール → 大水槽ホール
 corridor(104,-44,4,21,5,[['h',104,-44,4],['h',104,-23,4],['v',104,-40,2],['v',104,-31,2]]) // 大水槽ホール → 機械室の前 → スタジアム
 // 屋外デッキ：屋内のプールと壁1枚へだてて、屋根のないプールを並べる
 const deck=(x,z,w,d,door,exit)=>{
  L.rect(m,x,z,w,d,'sand')
  L.partition(m,'h',x,z,w,'wall');L.partition(m,'h',door,z,4,'door')
  L.partition(m,'h',exit,z+d,4,'door')
 }
 const basin=(n,x,z,o)=>put({...pool(n,x,z),...o})
 // 海獣ケア館の南：ペンギンの岩場とアザラシのプール
 deck(-96,18,46,14,-75,-75)
 basin(2,-94,20,{w:14,d:9,depth:2.5,shelf:40,fish:'penguin'})
 basin(2,-68,20,{w:12,d:9,depth:3,shelf:30,fish:'seal'})
 for(const x of [-79,-70])add('bench',x,29)
 for(const [x,z] of [[-95,30],[-52,30],[-52,19]])add('tree',x,z)
 // 海獣スタジアムの南：シロイルカとイルカの屋外プール
 deck(52,24,56,13,78,78)
 basin(1,55,26,{w:18,d:8,depth:5,shelf:0,fish:'beluga'})
 basin(1,86,26,{w:18,d:8,depth:4,shelf:0,fish:'dolphin'})
 for(const x of [75,83])add('bench',x,34)
 for(const [x,z] of [[53,35],[106,35],[106,25]])add('tree',x,z)
 // 屋内のプールの生き物
 for(const o of m.items)if(o.kind==='pool'&&!o.fish){
  const at=k=>Math.abs(o.x-k[0])<1&&Math.abs(o.z-k[1])<1
  if(at([-93,-7]))o.fish='seal';else if(at([-69,-7]))o.fish='walrus';else if(at([-93,7]))o.fish='penguin';else if(at([-63,7]))o.fish='seal'
  else if(at([64,-11]))o.fish='dolphin';else if(at([52,-10]))o.fish='seal';else if(at([100,-10]))o.fish='penguin';else if(at([-24,-93]))o.fish='orca'
 }
 // 生き物ごとに場所を分ける（1つのエリアに1種類）
 const poolAt=(x,z)=>m.items.find(o=>o.kind==='pool'&&o.x===x&&o.z===z)
 const drop=o=>{if(o)m.items=m.items.filter(v=>v!==o)}
 // 海獣ケア館：シロイルカ（地下の観覧室から窓ごしに見る）、セイウチ、ラッコ、アザラシ
 // シロイルカは西のシアターへ移る（ケア館のこのプールはなくす）
 drop(poolAt(-93,-7))
 Object.assign(poolAt(-93,7),{fish:'otter',shelf:30})
 // 屋外デッキ（西）：ペンギンだけの広い岩場
 drop(poolAt(-68,20));Object.assign(poolAt(-94,20),{w:28,shelf:40})
 // 海獣スタジアム（屋内）：アシカのショー。裏の小プールもアシカ、ペンギンは屋外へ移す
 Object.assign(poolAt(64,-11),{fish:'sealion',depth:5});Object.assign(poolAt(52,-10),{fish:'sealion'});drop(poolAt(100,-10))
 // 陸でも暮らす生き物（アザラシ・セイウチ・ラッコ・ペンギン・アシカ）：上陸場を、水の中へなだらかに下る砂浜や岩場にする
 for(const [x,z,b,sh] of [[-69,-7,1,24],[-93,7,2,30],[-63,7,2,30],[-94,20,2,40],[52,-10,2,30],[-122,0,2,30]]){const o=poolAt(x,z);if(o)Object.assign(o,{beach:b,shelf:sh})}
 // 屋外デッキ（東）：イルカだけの長いプール
 drop(poolAt(86,26));Object.assign(poolAt(55,26),{w:49,d:8,depth:5,fish:'dolphin'})
 // 地下の観覧室：シャチ（大回遊ホールの南の岸から下りる）、シロイルカ
 // シャチのスタジアム（大回遊ホール）：空の下の直径 36 m・水深 10 m の円いプールを、8段の階段席がぐるりと囲む
 {const o=poolAt(-24,-93);if(o)Object.assign(o,{x:-18,z:-92,w:36,d:36,depth:10,round:1,shelf:0,show:1,fish:'orca'})
  for(const id of [83,84,85,86,87,88,93,94,95,96,97,98])drop(m.items.find(v=>v.id===id))
  const gaps=[[-.13,.13],[1.44,1.7],[2.99,3.1416],[-3.1416,-2.99],[-1.7,-1.44],[.66,.8],[2.34,2.48],[-.8,-.66],[-2.48,-2.34]]
  // 席の後ろの高い水槽2つ（屋内ホールのころの名残）はなくす。まわりの壁は 18 m ではなく、席の上に少し出る高さ（10 m）
  for(const id of [81,82])drop(m.items.find(v=>v.id===id))
  for(const k of Object.keys(m.heights||{})){const [x,z]=k.split(',').map(Number);if(x>=-34&&x<34&&z>=-99&&z<-46)m.heights[k]=10}
  m.features=[...(m.features||[]),{type:'show',plain:1,x:-34,z:-99,w:68,d:53,h:10,rows:8,seatRing:[0,-74,19.6,25.5],gaps,screen:[0,-98.2,16,5,4.2]}]
  m.moods={...m.moods,[L.key(0,-60)]:'open'}}
 const galleries=[]
 for(const g of galleries)m.items=m.items.filter(o=>L.isWater(o)||!(o.x<g.x+g.w&&o.x+o.w>g.x&&o.z<g.z+g.d&&o.z+o.d>g.z))
 m.galleries=galleries
 // 観覧室の真上（階段の吹き抜け）を横切るしきりは取り除く
 for(const g of galleries)for(const e of Object.keys(m.walls)){const [d,u,v]=e.split(','),x=+u,z=+v
  if(d==='v'&&x>g.x&&x<g.x+g.w&&z>=g.z&&z<g.z+g.d||d==='h'&&z>g.z&&z<g.z+g.d&&x>=g.x&&x<g.x+g.w)delete m.walls[e]}
 // クラゲの部屋（円形の部屋の西）：暗い部屋に、黒い柱を囲む円柱水槽と、宙に浮かぶ光の玉
 {const x=-124,z=-84,cells=[]
  L.rect(m,x,z,28,28,'slate')
  for(let a=x;a<x+28;a++)for(let b=z;b<z+28;b++)cells.push(L.key(a,b))
  raise(cells,6)
  m.moods={...m.moods,[L.key(x+14,z+14)]:'dark'}
  corridor(-96,-72,8,4,6,[['v',-96,-72,4],['v',-88,-72,4]])
  m.features=[...(m.features||[]),{type:'jelly',x,z,w:28,d:28,h:6,door:'e'}]}
 // マンボウとウミガメの館（クラゲの部屋の西）：北の壁いっぱいのマンボウの大水槽、西の壁にウミガメの水槽
 {const x=-168,z=-88,cells=[]
  L.rect(m,x,z,40,36,'slate')
  for(let a=x;a<x+40;a++)for(let b=z;b<z+36;b++)cells.push(L.key(a,b))
  L.partition(m,'h',-152,-52,4,'door')
  raise(cells,9)
  m.moods={...m.moods,[L.key(x+20,z+18)]:'sun'}
  corridor(-128,-72,4,4,6,[['v',-128,-72,4],['v',-124,-72,4]])
  // マンボウの大水槽：てっぺんは天井を抜けて空の下。まわりに飼育員の通路（北は水面の上の足場）。東のすみの壁で囲まれた階段から上がる
  // 南の屋根の上には、この水槽の水をまわすろ過の設備一式
  add('tank',-164,-88,{w:32,d:10,h:8.6,tone:2,fish:'mola'})
  m.decks=[...(m.decks||[]),
   {x:-132,z:-86,w:4,d:12,h:9.3,stair:{side:'s',len:12},staff:1,shaft:1},{x:-132,z:-88,w:4,d:2,h:9.3,staff:1},
   {x:-164,z:-88,w:32,d:2,h:9.3,staff:1},{x:-168,z:-88,w:4,d:13,h:9.3,staff:1},{x:-164,z:-78,w:32,d:3,h:9.3,staff:1}]
  m.backstage=[...(m.backstage||[]),{x:-168,z:-88,w:40,d:13,y:9.3,h:4.4,open:1,plant:[-168,-75,-128,-52,9.08]}]
  // ウミガメ：砂浜のあるプール（泳いだり、浜に上がって休んだり）
  add('pool',-166,-75,{w:12,d:22,depth:2.5,shelf:36,beach:1,fish:'turtle',profile:2})}
 // 川の水辺の館（マンボウ館の南）：奥が陸の大きな水槽2つ。北の壁に日本の渓流、西の壁に熱帯雨林の川
 {const x=-168,z=-52,cells=[]
  L.rect(m,x,z,64,28,'slate')
  for(let a=x;a<x+64;a++)for(let b=z;b<z+28;b++)cells.push(L.key(a,b))
  L.partition(m,'v',-104,-42,4,'door')                    // 東：外へ
  raise(cells,9)
  m.moods={...m.moods,[L.key(x+32,z+14)]:'sun'}
  corridor(-116,-24,4,4,6,[['h',-116,-24,4],['h',-116,-20,4]])   // 南：海獣ケア館へ
  add('tank',-144,-52,{w:24,d:10,h:7,tone:1,fish:'keiryu',land:5.5,landSide:'n',wl:1.7})
  add('tank',-168,-48,{w:10,d:22,h:7,tone:3,fish:'jungle',land:5.5,landSide:'w',wl:2.0})
  // 南の壁：ソチミルコの水路（ウーパールーパー）。奥は畑の島（チナンパ）の低い岸とヤナギ、手前はにごった緑の静かな水と泥の底
  add('tank',-154,-32,{w:30,d:8,h:4.2,tone:4,fish:'xochimilco',land:3,landSide:'s',wl:2.1})}
 // イルカのナイトショー会場（海獣スタジアムの東）：光の輪・水のカーテン・動くスポットライト・階段席
 {const x=122,z=-30,cells=[]
  L.rect(m,x,z,44,44,'slate')
  for(let a=x;a<x+44;a++)for(let b=z;b<z+44;b++)cells.push(L.key(a,b))
  raise(cells,14)
  m.moods={...m.moods,[L.key(x+22,z+30)]:'dark'}
  corridor(110,-7,12,4,6,[['v',110,-7,4],['v',122,-7,4]])
  basin(1,132,-20,{w:24,d:24,depth:6,shelf:0,fish:'dolphin',show:1,round:1})
  // 席のあいだの通路：北は舞台（水のカーテン）と機械室への扉、東西は出入口、南に3本
  const gaps=[[-2.25,-.55],[-.12,.3],[.72,.86],[1.5,1.64],[2.28,2.42],[2.8,3.1416],[-3.1416,-3.0]]
  m.features=[...(m.features||[]),{type:'show',x,z,w:44,d:44,h:14,ring:[144,-8,10],curtain:[134,154,-21.6],seatRing:[144,-8,14.6,20.9],gaps}]}
 // 客に見せない裏側：海獣ケア館の西に飼育員のバックヤード、ショー会場の舞台裏の奥に機械室
 const move=(id,x,z)=>{const o=m.items.find(o=>o.id===id);if(o){o.x=x;o.z=z}}
 {const x=-124,z=-20,w=28,d=32,cells=[]
  L.rect(m,x,z,w,d,'slate');for(let a=x;a<x+w;a++)for(let b=z;b<z+d;b++)cells.push(L.key(a,b))
  L.partition(m,'v',-96,z,d,'wall');L.partition(m,'v',-96,-14,4,'door')
  raise(cells,5)
  // 海獣ケア館のろ過装置は、バックヤードの北の壁へ（トンネルの入口の前を空ける）
  for(const [id,X] of [[32,-111],[33,-106],[34,-101]])move(id,X,-19)
  basin(2,-122,0,{w:12,d:10,depth:3,shelf:30,fish:'seal'})                       // 体調を見るための予備プール
  m.features=[...(m.features||[]),{type:'yard',x,z,w,d,h:5,door:'e',at:-14}]}
 {const x=130,z=-54,w=36,d=24,cells=[]
  L.rect(m,x,z,w,d,'slate');for(let a=x;a<x+w;a++)for(let b=z;b<z+d;b++)cells.push(L.key(a,b))
  L.partition(m,'h',x,-30,w,'wall');L.partition(m,'h',161,-30,4,'door')
  raise(cells,6)
  // スタジアムの客席の前にあったろ過装置も、機械室へ
  move(50,157,-50);move(49,159,-44);move(51,159,-39)
  m.features=[...(m.features||[]),{type:'plant',x,z,w,d,h:6,door:'s',at:161}]}
 // 骨格標本：シロナガスクジラ館の入口側の床。頭の上に全長24 mの骨格を吊るす
 m.features=[...(m.features||[]),{type:'bones',x:-67,z:-128,w:57,d:16,h:16,hang:[-30,-120,10,24]}]
 // 行き止まりを減らす：シャチ館の裏からシロナガスクジラ館へ直接。クラゲの部屋・ナイトショー会場・クジラ館からは屋外へも出られる
 {const keep=Object.keys(m.walls).filter(k=>m.walls[k]==='door')
  corridor(-2,-112,4,4,8,[['h',-2,-108,4],['h',-2,-112,4]])
  L.partition(m,'h',-111,-56,3,'door')
  L.partition(m,'v',166,-8,4,'door')
  L.partition(m,'v',110,-128,4,'door')
  // サメパラダイス（ジンベエザメ館の北東、シロナガスクジラ館の東）：ネコザメのなかまから大きなシュモクザメまで、サメだけの部屋
  // 北は回遊するサメの大水槽。まん中をガラスのトンネルがくぐり、奥の通路から両わきを回って戻る。てっぺんは空の下で、奥のデッキから飼育員が世話をする
  // 南の壁ぞいは、海底でじっとしているサメの低い水槽。入口はジンベエザメ館（南）、シロナガスクジラ館（西）、屋外（東）
  {const x=112,z=-140,w=36,d=29,cells=[]
   L.rect(m,x,z,w,d,'slate');for(let a=x;a<x+w;a++)for(let b=z;b<z+d;b++)cells.push(L.key(a,b))
   // ジンベエザメ館との境は壁（扉は1か所）。壁で部屋を分けてから天井の高さを決める
   L.partition(m,'h',x,-111,w,'wall');L.partition(m,'h',114,-111,3,'door')
   L.partition(m,'v',148,-120,4,'door')
   raise(cells,9)
   m.moods={...m.moods,[L.key(130,-118)]:'dark'}
   corridor(110,-128,2,4,6,[['v',112,-128,4]])
   add('tank',115,-136,{w:30,d:12,h:8.6,tone:2,fish:'sharks',tube:130})
   add('tank',120,-116,{w:26,d:5,h:2.4,tone:2,fish:'sharkfloor'})
   for(const bx of [116,140])add('bench',bx,-120)
   m.decks=[...(m.decks||[]),
    {x:112,z:-140,w:36,d:4,h:9.3,staff:1},{x:112,z:-136,w:3,d:12,h:9.3,staff:1},
    {x:145,z:-136,w:3,d:12,h:9.3,stair:{side:'s',len:12},staff:1,shaft:1}]
   m.backstage=[...(m.backstage||[]),{x,z,w,d:16,y:9.3,h:4.4,open:1,plant:[112,-124,148,-111,9.08]}]}
  // ジンベエザメの大水槽ホール：両わきに2階のバルコニー（ガラスの前から上の方を見る）。
  // 水槽のてっぺんは客席の天井を突き抜け、その上は飼育員の部屋（バックヤード）。水面がむき出しで、まわりに通路と餌やりの足場。
  // 飼育員の部屋へは、西のバルコニーの奥の「STAFF ONLY」の扉から、壁で囲まれた階段で上がる
  m.decks=[...(m.decks||[]),
   {x:38,z:-80,w:26,d:4,h:7},{x:92,z:-80,w:26,d:4,h:7},
   {x:44,z:-76,w:3,d:12,h:7,stair:{side:'s',len:12}},{x:111,z:-76,w:3,d:12,h:7,stair:{side:'s',len:12}},
   {x:38,z:-84,w:4,d:4,h:7,staff:1},
   {x:38,z:-106,w:4,d:22,h:16.3,from:7,stair:{side:'s',len:22},staff:1,shaft:1},
   {x:38,z:-110,w:80,d:4,h:16.3,staff:1},{x:114,z:-106,w:4,d:26,h:16.3,staff:1},{x:38,z:-80,w:80,d:4,h:16.3,staff:1},
   {x:70,z:-106,w:16,d:5,h:16.3,staff:1}
  ]
  m.backstage=[...(m.backstage||[]),{x:38,z:-110,w:80,d:34,y:16.3,h:4.4,open:1,plant:[38,-76,118,-52,16.08]}]
  // 水槽の下のガラスのトンネルは、そのまま奥のシロナガスクジラ館へ抜ける
  L.rect(m,75,-112,6,1,'stone')
  // 中庭（北と南の館のあいだ）：芝生・石畳の小道・噴水・木、北東にレストラン（大きな水槽を見ながら食事）、北西にお土産屋さん
  {
   // 床を敷き、壁と扉を付けてから天井の高さを決める（先に決めると、隣の館まで同じ高さになる）
   const room=(x,z,w,d,h,mood,doors)=>{const cells=[];L.rect(m,x,z,w,d,'stone');for(let a=x;a<x+w;a++)for(let b=z;b<z+d;b++)cells.push(L.key(a,b));doors();raise(cells,h);m.moods={...m.moods,[L.key(x+1,z+1)]:mood}}
   // レストラン：北の壁いっぱいの水槽。北の大水槽ホールとも、中庭とも出入りできる
   room(58,-44,32,11,5,'sun',()=>{L.partition(m,'h',58,-44,32,'wall');L.partition(m,'h',62,-44,4,'door')
    L.partition(m,'h',58,-33,32,'glass');L.partition(m,'h',63,-33,3,'door');L.partition(m,'h',80,-33,3,'door');L.partition(m,'v',58,-38,3,'door')})
   add('tank',67,-44,{w:22,d:3,h:3.4,tone:0,fish:'reef',air:2})
   // お土産屋さん：北の館から入って、中庭へ抜けられる。中庭側はガラス張り
   room(14,-46,18,9,4,'sun',()=>{L.partition(m,'h',14,-46,18,'wall');L.partition(m,'h',21,-46,4,'door')
    L.partition(m,'h',14,-37,18,'glass');L.partition(m,'h',21,-37,4,'door');L.partition(m,'v',32,-42,3,'door')})
   // 南の館からも中庭へ
   L.partition(m,'h',52,-23,4,'door');L.partition(m,'h',74,-23,4,'door')
   m.features=[...(m.features||[]),{type:'garden',x:12,z:-46,w:80,d:22,h:10}]
   // ほかの館と館のあいだ：休憩所と通路（芝生・小道・木・ベンチ・街灯）
   for(const [x,z,w,d] of [[-57,-111,22,46],[-70,-58,35,24],[-49,-33,14,34],[-49,8,14,28],[35,-32,14,34],[35,8,14,28],[111,-43,10,38],[120,-107,40,50]])
    m.features.push({type:'garden',rest:1,x,z,w,d,h:10,...(w*d>=1000?{stream:1}:{})})
  }
  // 外へ出る出口を増やす（大きな展示室から、館と館のあいだの屋外へ）
  for(const [d,u,v,n] of [['v',-18,-21,3],['v',18,-21,3],['h',-25,-46,4],['h',21,-46,4],['v',118,-62,4],['h',62,-44,4],['v',-50,-9,3],['v',110,10,4]])L.partition(m,d,u,v,n,'door')
  // 大水槽の部屋のドリンクスタンド（ジンベエザメ・シロナガスクジラ・マンボウ）
  for(const [x,z,w,d,menu] of [[100,-56,14,12,0],[20,-124,20,12,1],[-142,-64,14,12,2]])m.features.push({type:'cafe',x,z,w,d,h:9,menu})
  // 屋外のろ過設備置き場（金網で囲う）：シロナガスクジラ館の北と、マンボウ館の北。送水管は壁を上って屋根の上へ
  m.features.push({type:'works',x:-40,z:-232,w:80,d:22,h:10,door:'s',roof:24,gap:2},{type:'works',x:-168,z:-114,w:40,d:22,h:10,door:'s',roof:9,gap:4})
  // 正面入口（いちばん最初の出入口）は変えない
  const w={};for(const k of keep)w[k]=m.walls[k];for(const k in m.walls)if(!(k in w))w[k]=m.walls[k];m.walls=w}
 // アクリルトンネル：海獣ケア館の北から、暗い円形の部屋を通って大回遊ホールへ。通路の両側に幅 10 m の水槽が広がる
 corridor(-76,-59,5,41,8,[['h',-76,-18,5]])                    // ケア館 → 円形の部屋（長さ 41 m）
 corridor(-88,-81,30,22,8,[['h',-76,-59,5]])                   // 円形の部屋
 corridor(-58,-64,24,5,8,[['v',-58,-64,5],['v',-34,-64,5]])    // 円形の部屋 → 大回遊ホール（長さ 24 m）
 m.tunnels=[{x:-76,z:-59,w:5,d:41},{x:-58,z:-64,w:24,d:5,fish:'tunnelreef'}]
 // 円形の部屋の北の壁：サンゴの水槽を2つに分け、あいだにシロナガスクジラ館への出入口
 add('tank',-86,-80,{w:9,d:3,h:5.2,tone:0,fish:'reef'});add('tank',-71,-80,{w:11,d:3,h:5.2,tone:0,fish:'reef'})
 // シロナガスクジラ館（いちばん北）：長さ 200 m・水深 20 m のプール。南の岸の階段から地下の観覧室へ下りる
 {const sub=build('bluewhale'),dz=-144,gs=sub.galleries
  for(const k of Object.keys(sub.walls))if(sub.walls[k]==='door')delete sub.walls[k]     // 単独の施設用の入口は使わない
  raise(graft(sub,0,dz),24)
  m.galleries=[...(m.galleries||[]),...gs.map(g=>({...g,z:g.z+dz}))]
  // 客席は暗くして水槽を浮かび上がらせる。水槽の上は空の下の屋上（2階）：まわりに飼育員の通路、東の壁で囲まれた階段で上がる
  m.moods={...m.moods,[L.key(0,-124)]:'dark'}
  m.decks=[...(m.decks||[]),
   {x:100,z:-200,w:4,d:40,h:21.7,stair:{side:'s',len:40},staff:1,shaft:1},{x:100,z:-208,w:4,d:8,h:21.7,staff:1},
   {x:-100,z:-204,w:200,d:4,h:21.7,staff:1},{x:104,z:-208,w:4,d:67,h:21.7,staff:1},{x:-100,z:-144,w:200,d:3,h:21.7,staff:1},{x:100,z:-144,w:4,d:3,h:21.7,staff:1},{x:-104,z:-204,w:4,d:63,h:21.7,staff:1}]
  // 南の飼育員通路は、まん中（お客さんのテラスの前）で切る
  {const i=m.decks.findIndex(g=>g.x===-100&&g.z===-144&&g.w===200);m.decks.splice(i,1,{x:-100,z:-144,w:59,d:3,h:21.7,staff:1},{x:41,z:-144,w:59,d:3,h:21.7,staff:1})}
  m.backstage=[...(m.backstage||[]),{x:-104,z:-208,w:212,d:67,y:21.7,h:4.4,open:1,plant:[-100,-140,100,-114,24.08]}]
  // お客さんの屋上テラス：水槽の南のふちの上、空の下から水面とクジラの背を見下ろす。テラスは水槽のふちまで出て、手すりごしに水面を見下ろす。
  // 飼育員の通路とは 1 m 離して手すりで分ける。上がり方は、ホールの両はし：
  //  ・西のはし：奥の壁ぞいの長いエスカレーター（上り）。上の乗り口から西の壁ぞいの通路、ガラスの上の高い回廊を通ってテラスへ
  //  ・東のはし：ガラス張りのエレベーター（上の階では西の回廊へ出る）
  // 水槽の前のガラスには何も置かない（回廊は天井の高さ）
  m.decks.push({x:-40,z:-144,w:80,d:10,h:21.7},
   {x:-110,z:-115,w:34,d:2,h:21.7,stair:{side:'e',len:32},esc:1},{x:-110,z:-136,w:3,d:21,h:21.7},{x:-110,z:-140,w:70,d:4,h:21.7},
   {x:40,z:-140,w:58,d:4,h:21.7},{x:98,z:-140,w:4,d:4,h:21.7,lift:{down:'s',up:'w'}})
  m.backstage.push({x:-40,z:-141,w:80,d:7,y:21.7,h:4.4,open:1,visit:1,roof:24,gap:[['w',-140,-136],['e',-140,-136]]})
  corridor(-76,-112,5,31,8,[['h',-76,-81,4],['h',-76,-112,5]])}
 for(const x of [-82,-68])add('bench',x,-67)
 // シロイルカのホール（海獣ケア館の西）：六角形の暗い音楽ホール。北の壁のまん中に、六角柱の水槽（完全な六角形）を、中心が壁の線にくるよう埋めて置く。
 // 部屋に出ているのは手前の半分（ガラス3面）。奥の半分は壁の裏で、上から飼育員が見下ろす。
 // 客席は水槽のまわりに放射状に広がり、床に掘り下げてある：いちばん後ろの席が床の高さ、前ほど低い（深さ 3.6 m）。赤いビロードの座席。
 // 水槽の奥の半分は壁の裏で、上は空の下の飼育員の屋上（2階）：西の壁ぞいの通路の、壁で囲まれた階段で上がる
 {const TX=-170,TZ=-16
  corridor(TX-4,TZ,52,52,14,[['v',-122,25,4],['h',-149,36,6]])
  // 水槽の裏の機械室（天井 9 m）：屋根の上に、ろ過の設備一式。西の通路の奥の扉から入る
  corridor(TX-4,TZ-8,48,8,9,[['h',TX-4,TZ,3]])
  add('tank',TX+13,TZ,{w:22,d:20,h:11.6,base:-3.6,hex:1,tone:3,fish:'belugas'})
  for(const x of [-128,-164])add('bench',x,33)
  m.decks=[...(m.decks||[]),
   // 奥の通路は水槽の奥の端の上を渡る橋。左右のデッキは水槽の脇まで
   {x:TX-4,z:TZ,w:52,d:3,h:8.7,staff:1},{x:TX-1,z:TZ+3,w:13,d:7,h:8.7,staff:1},{x:TX+35,z:TZ+3,w:13,d:7,h:8.7,staff:1},
   {x:TX-4,z:TZ+3,w:3,d:12,h:8.7,stair:{side:'s',len:12},staff:1,shaft:1}]
  m.backstage=[...(m.backstage||[]),{x:TX-4,z:TZ,w:52,d:10,y:8.7,h:4.4,open:1,plant:[TX-4,TZ-8,TX+44,TZ,9.08]}]
  const gaps=[[-3.1416,.14],[3,3.1416],[.86,.96],[1.52,1.62],[2.18,2.28]]
  // 客席は水槽のガラスから 4 m 以上離す（いちばん前の列は半径 15 m）
  m.features.push({type:'show',x:TX-4,z:TZ,w:52,d:52,h:14,rows:6,sunk:3.6,seatRing:[-146,-6,15,21],gaps,tank:[-146,-6,11,8,1],
   hex:[-168,-6,-124,-6,-122.5,14,-134,34,-158,34,-169.5,14],hexGap:[[3,.38,.62],[0,.25,.75,14]],art:[-146,-6,11,4.6,9.1]})
  m.moods={...m.moods,[L.key(-146,16)]:'dark'}}
 // 西館（Issue #10 の増築）：シロイルカのホールの東扉の先。北は水の循環の展示室、南は通り抜け（天井 10 m）。
 // 展示室の北の床には深さ 4 m のピットがあり、水槽の水をきれいにする設備が流れる順に並ぶ。
 // 1階は手すりごしに見下ろし、地下の見学路（西から階段で下りる）はガラスごしに横から、2階のデッキ（南の階段）からは上から見る
 {const wall=(d,x,z,n,k='wall')=>L.partition(m,d,x,z,n,k)
  L.rect(m,-122,12,26,11,'slate');L.rect(m,-122,23,26,10,'stone')
  wall('h',-122,12,26);wall('v',-122,12,13);wall('v',-122,29,4);wall('v',-96,12,20);wall('v',-96,25,4,'door')
  wall('h',-122,23,26,'glass');wall('h',-121,23,3,'door')
  L.setRoomHeight(m,-119,14,10);L.setRoomHeight(m,-119,27,10)
  m.decks.push({x:-120,z:29,w:22,d:3,h:5,stair:{side:'w',len:11}},{x:-109,z:23,w:11,d:6,h:5})
  m.galleries=[...(m.galleries||[]),{x:-120,z:16,w:21,d:5,depth:4,stair:{side:'w',len:8},win:'n'}]
  m.features.push({type:'cycle',x:-122,z:12,w:26,d:11,h:10,pit:4,depth:4,win:[-120,-99]})
  for(const x of [-116,-104])add('bench',x,31)}
 m.moods={...m.moods,[L.key(X+40,Z+40)]:'dark',[L.key(-73,0)]:'sun',[L.key(-60,30)]:'open',[L.key(100,35)]:'open',[L.key(-74,-40)]:'tunnel',[L.key(-45,-62)]:'tunnel',[L.key(-73,-72)]:'dark'}
 m.name='しおさい水族館'
 return m
}
// 部屋の中にぽつんと立つ壁や扉の枠（間取りを変えたときの名残）を取る：
// 辺の片側から反対側へ、壁を越えずに回り込めるなら、その辺は部屋を分けていない。壁は、水槽などが背を付けていなければ取る
function strayWalls(m){
 // 壁と扉で区切った床のまとまりに番号を付ける（1回だけ塗り分ける）
 const comp=new Map();let n=0
 for(const k0 of Object.keys(m.tiles)){
  if(comp.has(k0))continue
  comp.set(k0,++n);const q=[k0.split(',').map(Number)]
  for(let qi=0;qi<q.length;qi++){
   const [x,z]=q[qi]
   for(const [nx,nz,ek] of [[x+1,z,'v,'+(x+1)+','+z],[x-1,z,'v,'+x+','+z],[x,z+1,'h,'+x+','+(z+1)],[x,z-1,'h,'+x+','+z]]){
    const k=nx+','+nz
    if(comp.has(k)||!m.tiles[k]||m.walls[ek])continue
    comp.set(k,n);q.push([nx,nz])
   }
  }
 }
 const touches=(d,x,z)=>m.items.some(o=>d==='h'?(z===o.z||z===o.z+o.d)&&x>=o.x&&x<o.x+o.w:(x===o.x||x===o.x+o.w)&&z>=o.z&&z<o.z+o.d)
 for(const k of Object.keys(m.walls)){
  const [d,xs,zs]=k.split(','),x=+xs,z=+zs,t=m.walls[k]
  if(t!=='door'&&t!=='wall')continue
  const a=d==='h'?x+','+(z-1):(x-1)+','+z,b=x+','+z
  if(!comp.has(a)||comp.get(a)!==comp.get(b))continue
  if(t==='wall'&&touches(d,x,z))continue
  delete m.walls[k]
 }
}
// どの設計も、水槽は壁に付ける（卓上水槽を除く）
export function design(kind){
 const m=build(kind);if(!m||!m.items)return m
 L.backWalls(m)
 strayWalls(m)
 // 水槽の下を通り抜けるトンネル：奥の壁に出口を開ける
 for(const o of m.items)if(o.tube!=null)for(const z of [o.z,o.z-1,o.z-2])if(m.tiles[L.key(Math.round(o.tube),z-1)])L.partition(m,'h',Math.round(o.tube)-3,z,6,'door')
 // 泡の装置：小さめの水槽はひとつおきにエアストーン、長いサンゴの水槽にはバブルカーテン
 let i=0
 for(const o of m.items)if(o.kind==='tank'&&!L.isTabletop(o)&&!o.land&&o.fish!=='sharkfloor'){if(o.w>=20&&o.h<=6)o.air=2;else if(o.w<=6&&i++%2===0)o.air=1}
 if(kind==='world')funSpots(m)
 return m
}
// お楽しみスポット：館内のあちこちの壁ぎわに、ベンチ・カップルシート・撮影スポット・ガチャガチャを置く
// 置くのは客の入る部屋だけ（機械室・飼育員の作業場・トンネルは除く）。出入口と階段の前、水槽の正面（解説パネル）はあけ、
// 正面に通路を残す。置くたびに、入口からすべての水槽・プールへ行けることを確かめる
function funSpots(m){
 const rooms=[],id=new Map()
 for(const k of Object.keys(m.tiles)){
  if(id.has(k))continue
  const r={cells:[],backs:new Set()},q=[k];id.set(k,rooms.length)
  while(q.length){const c=q.pop();r.cells.push(c);const [x,z]=c.split(',').map(Number)
   // 背中にできる壁（rot：北 0、東 1、南 2、西 3）もいっしょに記録する
   for(const [i,j,d,u,v,rot] of [[x-1,z,'v',x,z,3],[x+1,z,'v',x+1,z,1],[x,z-1,'h',x,z,0],[x,z+1,'h',x,z+1,2]]){
    const e=L.getEdge(m,d,u,v)
    if(e==='wall'||e==='auto')r.backs.add(x+','+z+','+rot)
    const n=L.key(i,j);if(id.has(n)||!m.tiles[n]||e)continue;id.set(n,rooms.length);q.push(n)}}
  rooms.push(r)
 }
 const roomOf=(x,z)=>id.get(L.key(Math.floor(x),Math.floor(z)))
 const hash=(x,z,k)=>{const s=Math.sin(x*12.9898+z*78.233+k*37.719)*43758.5453;return s-Math.floor(s)}
 const overlap=(a,b,pad=0)=>a.x-pad<b.x+b.w&&a.x+a.w+pad>b.x&&a.z-pad<b.z+b.d&&a.z+a.d+pad>b.z
 const water=m.items.filter(o=>L.isWater(o)),blocks=[...(m.decks||[]),...(m.galleries||[])]
 const doorCells=new Set()
 for(const [e,t] of Object.entries(m.walls))if(t==='door'){const {d,x,z}=L.parseEdge(e);for(const c of L.neighbors(d,x,z))doorCells.add(L.key(...c))}
 const doorNear=(o,r)=>{for(let x=o.x-r;x<o.x+o.w+r;x++)for(let z=o.z-r;z<o.z+o.d+r;z++)if(doorCells.has(L.key(x,z)))return true;return false}
 const tanks=m.items.filter(t=>t.kind==='tank')
 const fun=[]
 // 正面が水槽・プールに向いているほど高い点（ベンチ・カップルシート向け）
 const view=(o,F)=>{const cx=o.x+o.w/2,cz=o.z+o.d/2;let best=0
  for(const t of water){const tx=t.x+t.w/2,tz=t.z+t.d/2,dx=tx-cx,dz=tz-cz,along=dx*F[0]+dz*F[1],lat=Math.abs(dx*F[1]-dz*F[0])
   if(along>3&&along<26&&lat<Math.max(t.w,t.d)/2+2)best=Math.max(best,30-along)}return best}
 const tryAt=(kind,x,z,rot,extra={})=>{
  const o=L.newItem(kind,x,z,{rot,...extra});if(rot%2)[o.w,o.d]=[o.d,o.w]
  // 安い判定から先に
  if(fun.some(f=>Math.hypot(f.x+f.w/2-o.x-o.w/2,f.z+f.d/2-o.z-o.d/2)<7))return null
  if(doorNear(o,2)||blocks.some(b=>overlap(o,b,1)))return null
  if(tanks.some(t=>overlap(o,t,2.5))||water.some(t=>overlap(o,t,1.5)))return null
  if(L.verify(m,o))return null
  // 正面の2マスは空いた通路
  const F=L.FRONT[rot],len=Math.max(o.w,o.d)
  for(let k=1;k<=2;k++)for(let i=0;i<len;i++){
   const cx=(rot%2?o.x:o.x+i)+.5+F[0]*k,cz=(rot%2?o.z+i:o.z)+.5+F[1]*k
   if(roomOf(cx,cz)!==roomOf(o.x+.5,o.z+.5)||!L.canWalk(m,cx,cz,.3,0)||m.items.some(t=>cx>t.x&&cx<t.x+t.w&&cz>t.z&&cz<t.z+t.d))return null
  }
  return o
 }
 // 壁を背にした置き場所の候補（その部屋のマスから）
 const spots=(room,kind)=>{const out=[],W=L.sizes[kind][0]
  for(const b of room.backs){const [x,z,rot]=b.split(',').map(Number)
   // 背中の壁が品物の長さぶん続いていること
   let ok=true;for(let i=1;i<W&&ok;i++)ok=room.backs.has((rot%2?x:x+i)+','+(rot%2?z+i:z)+','+rot)
   if(ok)out.push([x,z,rot])}
  return out}
 const place=(room,kind,n,score,extra=()=>({}))=>{
  let got=0
  const cand=spots(room,kind).map(([x,z,rot])=>{const o=L.newItem(kind,x,z,{rot});if(rot%2)[o.w,o.d]=[o.d,o.w];return [x,z,rot,score(o,L.FRONT[rot])+hash(x,z,kind.length)*4]}).sort((a,b)=>b[3]-a[3])
  for(const [x,z,rot] of cand){if(got>=n)break
   const o=tryAt(kind,x,z,rot,extra());if(!o)continue
   L.part(m,o);fun.push(o);got++}
  return got}
 let photo=0,gacha=0
 const order=rooms.map((r,i)=>({r,i,n:r.cells.length})).filter(({r})=>r.cells.length>=150).sort((a,b)=>b.n-a.n)
 for(const {r,i} of order){
  const set=new Set(r.cells),inRoom=o=>set.has(L.key(o.x,o.z))
  const its=m.items.filter(inRoom)
  if(its.some(o=>o.kind==='plant')||(m.features||[]).some(f=>['yard','plant'].includes(f.type)&&set.has(L.key(Math.floor(f.x+f.w/2),Math.floor(f.z+f.d/2)))))continue
  if(r.cells.some(c=>m.moods?.[c]==='tunnel'))continue
  const wet=its.some(o=>L.isWater(o)),n=r.cells.length
  if(n>=500&&gacha<7&&place(r,'gacha',1,()=>0))gacha++
  if(wet&&n>=300&&photo<10&&place(r,'photo',1,()=>0,()=>({tone:photo%5})))photo++
  if(wet)place(r,'couple',n>=1500?2:1,view)
  const benches=its.filter(o=>o.kind==='bench').length
  if(wet&&benches<2)place(r,'bench',2-benches,view)
 }
 // 置き方は乱数を使わず毎回同じ。入口からすべての水槽・プールへ行けることは、設計を変えたときに確かめる（読み込みを重くしないため、ここでは調べない）
 return fun
}
// 既存のワールドに手を加えず、新しい間取りの候補を返す。
const roomNames={
 nightGlass:'夜の大窓',sunArena:'光のアリーナ',rockWalk:'岩礁の回廊',jellyArc:'クラゲの光廊'
}
function studyRoom(plan){
 const m=L.blueprint('land'), show=plan==='sunArena', w=show?44:36,d=show?48:18,h=show?14:6
 m.name=roomNames[plan]; m.ceiling=h; m.wing=plan
 m.light=show?1.18:plan==='rockWalk' ? .89:.72
 L.rect(m,-w/2,-d/2,w,d,'slate')
 const sx=show?18:0
 L.partition(m,'h',sx-2,d/2,4,'door'); m.spawn=[sx,d/2-2.5]
 m.moods={[L.key(sx,d/2-3)]:show?'sun':'dark'}
 const f={type:'gallery',plan,x:-w/2,z:-d/2,w,d,h}
 m.features=[f]
 const put=o=>L.part(m,o)
 const wall=(x,width,height,fish,tone)=>put(L.newItem('tank',x,-9,
  {w:width,d:7,h:height,fish,tone,front:plan}))
 if(plan==='nightGlass'){
  wall(-17,18,4.6,'kuroshio',2)
  wall(2,13,4.6,'kuroshio',2)
 }
 if(plan==='rockWalk'){
  wall(-8,21,4.4,'reef',0)
  put(L.newItem('tree',-16,-2))
 }
 if(show){
  put({...pool(1,-12,-17),w:24,d:24,depth:6,shelf:0,fish:'dolphin',show:1,round:1})
  m.features.push({type:'show',x:-22,z:-24,w:44,d:48,h,
   ring:[0,-5,9],curtain:[-7,7,-12],seat:[-16,10,16,19]})
 }
 if(plan!=='jellyArc'){
  put(plant(2,show?-21:-17,show?-23:4))
  connectAll(m)
 }
 return m
}
function build(kind){
 if(Object.hasOwn(roomNames,kind))return studyRoom(kind)
 if(kind==='world')return campus()
 if(!['arena','abyss','rescue','atrium','bluewhale'].includes(kind))return L.blueprint(kind)
 const m=L.blueprint('land'),put=o=>L.part(m,o)
 m.wing=kind;m.ceiling=kind==='rescue'?10:kind==='abyss'?18:kind==='bluewhale'?16:14
 const add=(k,x,z,o={})=>put(L.newItem(k,x,z,o))
 const tiles=(...p)=>L.rect(m,...p)
 const fixture=(type,list)=>list.forEach(([x,z])=>add(type,x,z))
 const filter=(n,x,z)=>put(plant(n,x,z)).id
 const basin=(n,x,z,id,options={})=>put({...pool(n,x,z),filter:id,...options})
 const tank=(x,z,w,d,h,id,tone=0)=>add('tank',x,z,{w,d,h,filter:id,tone})
 const stand=(x,z)=>add('stand',x,z)
 const entry=(z,span)=>{L.partition(m,'h',-span/2,z,span,'door');m.spawn=[0,z-2.5]}
 const equipment=(w,z,side)=>{
  L.partition(m,'h',-w,z,w*2,'wall')
  for(let x of [-side-1,side-1])L.partition(m,'h',x,z,2,'door')
 }
 if(kind==='bluewhale'){
  // シロナガスクジラ館：長さ 200 m・水深 24 m の大プール。南の岸から長い階段でプールの底の高さまで下りると、
  // 底から水面まで高さ 24 m・長さ 120 m の窓で、泳ぐクジラを真横から見られる（水面の上は空）
  tiles(-110,-64,220,96);entry(32,8)
  L.setRoomHeight(m,0,0,24)
  const a=filter(3,98,24)
  // 1階の床から高さ 21 m の大水槽：お客さんは1階で横から見上げる。水槽の上は空の下の飼育員の屋上（2階）
  add('tank',-100,-60,{w:200,d:60,h:21,tone:2,fish:'bluewhale'})
  m.galleries=[]
  fixture('bench',[[-40,12],[-20,12],[0,12],[20,12],[40,12]])
  fixture('sign',[[66,2]])
  fixture('tree',[[-104,26],[-90,26],[86,26]])
  m.moods={[L.key(0,20)]:'dark'}
  m.spawn=[0,28]
  return m
 }
 if(kind==='atrium'){
  tiles(-32,-25,64,50);entry(25,6);return m
 }
 if(kind==='arena'){
  tiles(-30,-23,60,44);tiles(-20,21,40,3)
  tiles(-30,-23,60,8,'slate');tiles(-19,-13,38,23,'sand')
  tiles(-30,10,60,10,'slate');tiles(-5,10,10,14,'stone')
  entry(24,4);equipment(30,-15,21)
  let left=filter(1,-25,-22),main=filter(2,-4,-22),right=filter(1,20,-22)
  basin(1,-16,-11,main,{w:32,d:19,depth:7})
  basin(2,-28,-10,left,{w:8,d:14,rot:1})
  basin(3,20,-10,right,{w:8,d:11,rot:3})
  tank(21,4,6,3,2.6,right);tank(-27,6,6,2,2.4,left,1)
  for(let x of [-26,-14,4,16])stand(x,12)
  fixture('sign',[[-4,18],[3,18]])
  fixture('tree',[[-18,9],[17,9],[-29,18],[28,18],[-19,22],[18,22],[-18,-12],[17,-12]])
  fixture('counter',[[-15,20],[11,20]])
  fixture('bench',[[-10,21],[8,21],[-25,9],[23,9]])
  m.spawn=[0,14]
 }
 if(kind==='rescue'){
  tiles(-23,-18,46,36)
  tiles(-23,-18,46,8,'slate')
  tiles(-22,-9,44,14,'sand');tiles(-3,-9,6,27)
  entry(18,4);equipment(23,-10,17)
  let a=filter(1,-18,-16),b=filter(1,12,-16),c=filter(1,-2,-16)
  basin(2,-20,-7,a,{w:16,d:10,shelf:30})
  basin(2,4,-7,b,{w:16,d:10,shelf:40,tone:0})
  basin(3,-20,7,c,{w:10,d:8})
  basin(3,10,7,c,{w:10,d:8})
  for(let x of [-8,8]){
   L.partition(m,'v',x,5,13,'oak')
   L.partition(m,'v',x,8,3,'door')
  }
  fixture('sign',[[2,9],[-3,9]])
  fixture('bench',[[-6,12],[4,12],[-13,4],[11,4]])
  fixture('tree',[[-21,5],[20,5],[-7,15],[6,15]])
 }
 if(kind==='abyss'){
  tiles(-34,-31,68,62);tiles(-34,-31,68,9,'slate');tiles(-29,-20,58,36,'sand')
  tiles(-34,17,68,11,'slate');tiles(-4,16,8,15);entry(31,6)
  equipment(34,-22,28)
  const a=filter(3,-5,-29),b=filter(2,-27,-29),c=filter(2,20,-29)
  basin(4,-24,-16,a)
  tank(-32,-15,5,24,8,b);tank(27,-15,5,24,8,c,2)
  tank(-19,21,12,5,5,b,1);tank(7,21,12,5,5,c)
  stand(-31,20);stand(21,20)
  fixture('sign',[[-4,24],[3,24]])
  fixture('tree',[[-25,14],[24,14],[-26,-19],[25,-19],[-6,27],[5,27]])
  fixture('bench',[[-10,17],[8,17],[-19,17],[17,17]])
  m.spawn=[0,18]
 }
 return m
}


export function servicePoint(m,check,o){
 if(!o||o.kind!=='plant')return null
 const sides=[
  [0,1,o.w], [1,0,o.d],[0,-1,o.w],[-1,0,o.d]
 ]
 for(const delta of [0,1,3,2]){
  const [nx,nz,span]=sides[(o.rot+delta)%4]
  for(let i=0;i<span;i++){
   const p=Math.floor(span/2)+(i%2?-1:1)*Math.ceil(i/2)
   const x=o.x+(nx>0?o.w:nx<0?-1:p)
   const z=o.z+(nz>0?o.d:nz<0?-1:p)
   let cell=L.key(x,z)
   if(check.reached.has(cell)&&!L.getEdge(m,nx?'v':'h',x+(nx<0?1:0),z+(nz<0?1:0)))return cell
  }
 }
 return null
}
