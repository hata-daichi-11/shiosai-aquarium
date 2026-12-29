
const LIM=220
// 建物の外：広場・浜辺・海。この範囲なら床がなくても歩ける（m.outdoor===false で閉じる）
const OUT={x:185,zmin:-235,zmax:172}
// アクリルトンネル：m.tunnels の通路（床のマス）の両側 TUNNEL_SIDE m に水槽が広がる。水槽の上は歩けない
const TUNNEL_SIDE=10.5,TUNNEL_H=7
function tunnelTank(t){
 const along=t.w>=t.d,c=along?t.z+t.d/2:t.x+t.w/2,s=TUNNEL_SIDE+.4
 return along?{x0:t.x,x1:t.x+t.w,z0:c-s,z1:c+s}:{x0:c-s,x1:c+s,z0:t.z,z1:t.z+t.d}
}
const inTank=(m,x,z)=>(m.tunnels||[]).some(t=>{const b=tunnelTank(t);return x>b.x0-.3&&x<b.x1+.3&&z>b.z0-.3&&z<b.z1+.3})
const outside=(m,x,z)=>m.outdoor!==false&&Math.abs(x)<OUT.x&&z>OUT.zmin&&z<OUT.zmax&&!inTank(m,x,z)
const key=(x,z)=>x+','+z
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v))
const edge=(d,x,z)=>d+','+x+','+z
const floorKeys=m=>Object.keys(m.tiles)
function floorBounds(m){
 let l=999,t=l,r=-l,b=-l
 for(let id of floorKeys(m)){let [x,z]=id.split(',').map(Number);l=Math.min(l,x);t=Math.min(t,z);r=Math.max(r,x+1);b=Math.max(b,z+1)}
 if(l===999)return {l:-9,r:9,t:-7,b:7}
 return {l,t,r,b}
}
const at=(m,x,z)=>m.tiles[key(Math.floor(x),Math.floor(z))]
const parseEdge=id=>{let [d,x,z]=id.split(',');return {d,x:+x,z:+z}}
const neighbors=(d,x,z)=>d==='h'?[[x,z],[x,z-1]]:[[x,z],[x-1,z]]
function getEdge(m,d,x,z){
 let [a,b]=neighbors(d,x,z),A=at(m,...a),B=at(m,...b)
 if(!A&&!B)return null
 return m.walls[edge(d,x,z)]||((!A||!B)?'auto':null)
}
const sides=(x,z)=>[['h',x,z],['h',x,z+1],['v',x,z],['v',x+1,z]]
function wallMap(m){
 let walls=new Map()
 for(let pos of floorKeys(m))for(let [d,x,z] of sides(...pos.split(',').map(Number))){
  let type=getEdge(m,d,x,z)
  if(type)walls.set(edge(d,x,z),{type,d,x,z})
 }
 return walls
}
const itemNames={pool:'プール',plant:'ろ過設備',stand:'観客席',tank:'水槽',tree:'植栽',bench:'ベンチ',counter:'受付カウンター',sign:'フロアサイン',couple:'カップルシート',photo:'撮影スポット',gacha:'ガチャガチャ'}
const sizes={pool:[16,10,1.09],plant:[4,3,2.52],stand:[10,5,2.76],tank:[3,2,2.1],tree:[1,1,2.3],bench:[2,1,.48],counter:[4,1,1.06],sign:[1,1,1.85],couple:[2,1,1.5],photo:[3,1,2.8],gacha:[4,1,2.2]}
// お楽しみスポットの正面の向き（rot ごと）：0 南、1 西、2 北、3 東。背中を壁に付けて置く
const FRONT=[[0,1],[-1,0],[0,-1],[1,0]]
const funFront=o=>FRONT[o.rot]
const newItem=(kind,x,z,o={})=>({kind,x,z,w:sizes[kind][0],d:sizes[kind][1],h:sizes[kind][2],rot:0,tone:0,...o})
// 水槽の中を通るアクリルのトンネル（o.tube：管の中心の x。手前のガラスから奥へ）：管の中は歩ける
const TUBE_HALF=2.75
// 六角柱の水槽（o.hex）：中心から辺までの距離が a＝R√3/2 の六角形の中
const inHex=(o,x,z,pad=0)=>{const R=o.w/2,a=R*.8660254,dx=x-o.x-R,dz=z-o.z-(o.hex===2?0:o.d/2);if(o.hex===2&&dz<-pad)return false;return Math.abs(dz)<a+pad&&Math.abs(dx*.8660254+dz*.5)<a+pad&&Math.abs(dx*.8660254-dz*.5)<a+pad}
const occupied=(o,x,z,pad=0)=>o.hex?inHex(o,x,z,pad):o.tube!=null&&Math.abs(x-o.tube)+pad<TUBE_HALF-.55&&z>o.z-pad-.5&&z<o.z+o.d+pad+.5?false:o.round?Math.hypot(x-o.x-o.w/2,z-o.z-o.d/2)<o.w/2+pad:x>o.x-pad&&x<o.x+o.w+pad&&z>o.z-pad&&z<o.z+o.d+pad
function part(m,o){o.id=m.seed++;m.items.push(o);return o}
function rect(m,x,z,w,d,sty='stone'){
 for(let a=x;a<x+w;a++)for(let b=z;b<z+d;b++)m.tiles[key(a,b)]=sty
}
function partition(m,d,x,z,n,style='wall'){
 for(let i=0;i<n;i++)m.walls[edge(d,x+(d==='h'?i:0),z+(d==='v'?i:0))]=style
}
const isWater=o=>o?.kind==='tank'||o?.kind==='pool'
// 部屋ごとの天井高：m.heights{部屋の中のマス:高さ}。書いていない部屋は m.ceiling
// 部屋の中に目印のマスを数m おきに置いておくので、そのマスまで部屋の中をたどれば分かる
function ceilAt(m,x,z){
 const k0=key(x,z)
 if(!m.heights||!m.tiles[k0])return m.ceiling
 if(m.heights[k0]!=null)return m.heights[k0]
 const seen=new Set([k0]),q=[[x,z]]
 for(let i=0;i<q.length&&i<20000;i++){
  const [a,b]=q[i]
  for(let [u,v,d,ex,ez] of [[a-1,b,'v',a,b],[a+1,b,'v',a+1,b],[a,b-1,'h',a,b],[a,b+1,'h',a,b+1]]){
   const k=key(u,v)
   if(seen.has(k)||!m.tiles[k]||getEdge(m,d,ex,ez))continue
   if(m.heights[k]!=null)return m.heights[k]
   seen.add(k);q.push([u,v])
  }
 }
 return m.ceiling
}
const ceilFor=(m,o)=>ceilAt(m,o.x,o.z)
// その部屋の天井高を決める：部屋の中に目印のマスを置く（前の目印は消す）
function setRoomHeight(m,x,z,h){
 m.heights||={}
 const k0=key(x,z),seen=new Set([k0]),q=[[x,z]]
 for(let i=0;i<q.length;i++){
  const [a,b]=q[i]
  for(let [u,v,d,ex,ez] of [[a-1,b,'v',a,b],[a+1,b,'v',a+1,b],[a,b-1,'h',a,b],[a,b+1,'h',a,b+1]]){
   const k=key(u,v)
   if(seen.has(k)||!m.tiles[k]||getEdge(m,d,ex,ez))continue
   seen.add(k);q.push([u,v])
  }
 }
 for(let [a,b] of q){const k=key(a,b);delete m.heights[k];if(h!==m.ceiling&&(k===k0||(((a%5)+5)%5===0&&((b%5)+5)%5===0)))m.heights[k]=h}
 return q.map(([a,b])=>key(a,b))
}
// 卓上水槽：高さ 1.3 m 以下で、床の広さ 2 m² まで。これだけは部屋のまん中に置ける
const isTabletop=o=>o?.kind==='tank'&&o.h<=1.3&&o.w*o.d<=2
// 水槽の1辺がまるごと壁（間仕切り壁か、建物の外壁）に付いているか
function againstWall(m,o){
 const rows=[],cols=[]
 for(let z=o.z;z<o.z+o.d;z++)rows.push(z)
 for(let x=o.x;x<o.x+o.w;x++)cols.push(x)
 return rows.every(z=>getEdge(m,'v',o.x,z)||!at(m,o.x-1,z))||rows.every(z=>getEdge(m,'v',o.x+o.w,z)||!at(m,o.x+o.w,z))
  ||cols.every(x=>getEdge(m,'h',x,o.z)||!at(m,x,o.z-1))||cols.every(x=>getEdge(m,'h',x,o.z+o.d)||!at(m,x,o.z+o.d))
}
// 飛んでいるときの当たり判定（y は目の高さ）。
// 屋外と屋根の上は自由。部屋の中では、壁・出入口の上の壁（高さ 2.6 m から上）・設備の高さまでに当たる
function canFly(m,x,z,y,r=.3){
 if(Math.abs(x)>700||Math.abs(z)>700)return false
 const room=(cx,cz)=>{const i=Math.floor(cx),j=Math.floor(cz);return at(m,i,j)?ceilAt(m,i,j)+.35:0}
 // 地下（観覧室・階段）は歩くときと同じ判定
 if(y<.2)return canWalk(m,x,z,r,y-1.62)
 for(let i=Math.floor(x-r);i<=Math.floor(x+r);i++)for(let j=Math.floor(z-r);j<=Math.floor(z+r);j++){
  for(let [d,u,v] of sides(i,j)){
   const k=getEdge(m,d,u,v);if(!k||Math.abs(d==='v'?x-u:z-v)>=r+.07)continue
   const top=Math.max(room(d==='v'?u-.5:u+.5,d==='v'?v+.5:v-.5),room(d==='v'?u+.5:u+.5,d==='v'?v+.5:v+.5))
   if(y<top&&(k!=='door'||y>2.45))return false
  }
 }
 for(const a of m.items){
  if(!occupied(a,x,z,r-.03))continue
  const top=a.kind==='pool'?.3:(a.h||1.4)+.25
  if(y<top)return false
 }
 if(m.features&&y<5&&featureHit(m,x,z,r))return false
 return true
}
// 保存・書き出し用に、床を「行ごとの連続（z, x, 長さ）」にまとめる。
// 全館の床は数万マスあり、1マスずつ書くと 1 MB を超えて読み込めなくなるため。
function pack(m){
 const rows=Object.keys(m.tiles).map(k=>{const [x,z]=k.split(',').map(Number);return [z,x,m.tiles[k]]}).sort((a,b)=>a[0]-b[0]||a[1]-b[1])
 const runs={};let cur=null
 for(const [z,x,t] of rows){
  if(cur&&cur[3]===t&&cur[0]===z&&cur[1]+cur[2]===x){cur[2]++;continue}
  cur=[z,x,1,t];(runs[t]||(runs[t]=[])).push(cur)
 }
 const out={...m};delete out.tiles
 out.tileRuns={};for(const t in runs)out.tileRuns[t]=runs[t].flatMap(r=>r.slice(0,3))
 return out
}
// pack の逆。まとめていない（古い形の）設計はそのまま返す。形がおかしければ手を付けずに返す（検証で落ちる）
function unpack(d){
 if(!d||typeof d!=='object'||Array.isArray(d)||d.tiles||!d.tileRuns||typeof d.tileRuns!=='object'||Array.isArray(d.tileRuns))return d
 const tiles={};let n=0
 for(const t in d.tileRuns){
  const a=d.tileRuns[t];if(!Array.isArray(a)||a.length%3)return d
  for(let i=0;i<a.length;i+=3){
   const z=a[i],x=a[i+1],len=a[i+2]
   if(![z,x,len].every(Number.isInteger)||len<1||len>1000||(n+=len)>500000)return d
   for(let k=0;k<len;k++)tiles[key(x+k,z)]=t
  }
 }
 const out={...d};delete out.tileRuns;out.tiles=tiles;return out
}
// 壁に付いていない水槽の後ろに壁を立てる。いちばん近くの外壁・間仕切りの側を「裏」にする
// （水槽と壁のあいだのすき間は、客の入れない作業用の通路になる）
function backWalls(m){
 for(const o of m.items){
  if(o.kind!=='tank'||isTabletop(o)||againstWall(m,o))continue
  const gap=(dx,dz,cells)=>Math.min(...cells.map(([x,z])=>{let k=0;while(k<30&&at(m,x+dx*(k+1),z+dz*(k+1))&&!(dx?getEdge(m,'v',dx>0?x+k+1:x-k,z):getEdge(m,'h',x,dz>0?z+k+1:z-k)))k++;return k}))
  const rows=[],cols=[]
  for(let z=o.z;z<o.z+o.d;z++)rows.push(z)
  for(let x=o.x;x<o.x+o.w;x++)cols.push(x)
  const opts=[
   [gap(-1,0,rows.map(z=>[o.x,z])),()=>partition(m,'v',o.x,o.z,o.d)],
   [gap(1,0,rows.map(z=>[o.x+o.w-1,z])),()=>partition(m,'v',o.x+o.w,o.z,o.d)],
   [gap(0,-1,cols.map(x=>[x,o.z])),()=>partition(m,'h',o.x,o.z,o.w)],
   [gap(0,1,cols.map(x=>[x,o.z+o.d-1])),()=>partition(m,'h',o.x,o.z+o.d,o.w)]
  ]
  // 長い辺を優先（観覧面が短い辺にならないように）
  const long=o.w>=o.d?[2,3]:[0,1],cand=long.map(i=>opts[i]).sort((a,b)=>a[0]-b[0])
  cand[0][1]()
 }
 return m
}
// 水槽が付いている壁の側（'n' 's' 'w' 'e'）。なければ null
function wallSide(m,o){
 const rows=[],cols=[]
 for(let z=o.z;z<o.z+o.d;z++)rows.push(z)
 for(let x=o.x;x<o.x+o.w;x++)cols.push(x)
 if(cols.every(x=>getEdge(m,'h',x,o.z)||!at(m,x,o.z-1)))return 'n'
 if(cols.every(x=>getEdge(m,'h',x,o.z+o.d)||!at(m,x,o.z+o.d)))return 's'
 if(rows.every(z=>getEdge(m,'v',o.x,z)||!at(m,o.x-1,z)))return 'w'
 if(rows.every(z=>getEdge(m,'v',o.x+o.w,z)||!at(m,o.x+o.w,z)))return 'e'
 return null
}
// 特別な部屋の固定設備（クラゲの柱水槽・ショーの客席）。歩けない場所で、描画にも同じ位置を使う
const solidCache=new WeakMap()
// 骨格標本の置き場所：南の壁ぞいに展示台3つ、頭の上にシロナガスクジラ
function boneSpots(f){
 const z=f.z+f.d-2.6,x=f.x
 return [
  {k:'orca',x:x+7.5,z,w:9,d:2.6,L:7},
  {k:'dolphin',x:x+16,z,w:4,d:1.7,L:2.6},
  {k:'sealion',x:x+22,z,w:3.4,d:1.7,L:2.1},
  {k:'bluewhale',x:f.hang[0],z:f.hang[1],y:f.hang[2],L:f.hang[3]||24,hang:1}
 ]
}
// 中庭：芝生・石畳の小道・噴水・木・ベンチ・街灯・テラス席。レストランとお土産屋さんの中の家具も（x, z は館の座標）
function gardenSpots(f){
 if(spotCache.has(f))return spotCache.get(f)
 const out=[],P=(k,x,z,o={})=>out.push({k,x,z,...o}),R=(k,x0,z0,x1,z1,o={})=>out.push({k,x0,z0,x1,z1,x:(x0+x1)/2,z:(z0+z1)/2,...o})
 if(f.rest){restSpots(f,P,R);spotCache.set(f,out);return out}
 // 芝生
 R('lawn',4,-37,50,-24);R('lawn',50,-37,58,-23);R('lawn',32,-44,58,-37);R('lawn',4,-46,14,-37);R('lawn',58,-33,94,-24)
 // 小道：東西の大通り、店の扉から大通りへ、南の館の扉へ、テラス
 R('path',10,-31,104,-28);R('path',20.5,-37,24.5,-24);R('path',32,-42.5,37,-39.5);R('path',47,-38.5,58,-35.5)
 R('path',62.5,-33,66.5,-31);R('path',79.5,-33,83.5,-31);R('path',51.5,-28,55.5,-24);R('path',58,-28,92,-24);R('path',73.5,-28,77.5,-24)
 // 噴水の広場（まん中にクジラの像）
 P('plaza',42,-36,{r:6.6});P('fountain',42,-36,{r:3.2})
 for(const [x,z,h] of [[14,-25.5,8],[33,-24.5,9],[47,-25.5,7.5],[53,-41,8.5],[12,-33,7],[28,-42.5,6.5]])P('tree',x,z,{h})
 P('bench',34.6,-36,{rot:Math.PI/2});P('bench',49.4,-36,{rot:-Math.PI/2});P('bench',16,-26.6,{rot:0});P('bench',40,-26.6,{rot:0})
 for(let x=14,i=0;x<=100;x+=8,i++)P('lamp',x,i%2?-27.4:-31.6)
 // レストランのテラス席（パラソル付き）
 for(const x of [61,67.5,81,87.5])P('set',x,-25.6,{rot:x*.7})
 for(const x of [61.5,67.5,77.5,83.5])P('planter',x,-32.4);for(const x of [19.6,25.4])P('planter',x,-36.4)
 // レストランの中：水槽に向いたテーブル席、西の壁ぎわにカウンター
 for(let i=0;i<6;i++)for(const z of [-38.6,-35.6])P('table',67.5+i*4,z)
 R('counter',58.4,-43.4,60.6,-39.6)
 // お土産屋さんの中：壁ぎわの棚、まん中の台、会計カウンター
 for(let z=-45;z<=-38.5;z+=1.3)P('shelf',14.5,z,{rot:Math.PI/2})
 for(const x of [15.6,16.9,18.2,26.2,27.5,28.8,30.1])P('shelf',x,-45.6,{rot:0})
 P('island',17.5,-41,{w:2.4,d:1.4});P('island',28,-41.5,{w:2.4,d:1.4});R('counter',27,-38.6,30.4,-37.6,{shop:1})
 spotCache.set(f,out)
 return out
}
const spotCache=new WeakMap()
// 館と館のあいだの休憩所・通路：長い向きにまん中の小道、両側に芝生・木・ベンチ・街灯。広ければまん中に丸い広場
function restSpots(f,P,R){
 const X=f.w>=f.d,len=X?f.w:f.d,wid=X?f.d:f.w,c=X?f.z+f.d/2:f.x+f.w/2,p0=X?f.x:f.z
 const at=(u,v)=>X?[p0+u,c+v]:[c+v,p0+u]
 const rect=(u0,v0,u1,v1,k)=>{const [a,b]=at(u0,v0),[e,g]=at(u1,v1);R(k,Math.min(a,e),Math.min(b,g),Math.max(a,e),Math.max(b,g))}
 const half=Math.min(1.6,wid/4),S=f.stream?1:0
 const plaza=len>=22&&wid>=16,mid=len/2,pr=Math.min(4.5,wid/2-3)
 rect(0,half,len,wid/2,'lawn');rect(0,-half,len,half,'path')
 if(S)rect(0,-wid/2,len,-half,'bank');else rect(0,-wid/2,len,-half,'lawn')
 if(plaza){const [x,z]=at(mid,0);P('plaza',x,z,{r:pr});P('tree',x,z,{h:7.5})
  for(const [du,dv,r] of [[pr+.9,0,X?Math.PI/2:0],[-pr-.9,0,X?-Math.PI/2:Math.PI],[0,pr+.9,X?Math.PI:-Math.PI/2],[0,-pr-.9,X?0:Math.PI/2]]){if(S&&dv<0)continue;const [bx,bz]=at(mid+du,dv);P('bench',bx,bz,{rot:r})}}
 const side=wid/2-half
 let i=0
 for(let u=4;u<=len-4;u+=8,i++){
  if(plaza&&Math.abs(u-mid)<pr+4)continue
  const s=S?1:i%2?1:-1,[bx,bz]=at(u,s*(half+.75));P('bench',bx,bz,{rot:X?(s>0?Math.PI:0):(s>0?-Math.PI/2:Math.PI/2)})
  const ts=S?1:-s
  if(side>=4.2){const [tx,tz]=at(u+4,ts*(half+Math.min(3.2,side-1.2)));P('tree',tx,tz,{h:6+(i%3)})}
  else if(!S){const [px,pz]=at(u+4,-s*(half+.6));P('planter',px,pz,{rot:X?0:Math.PI/2})}
 }
 for(let u=8,j=0;u<=len-6;u+=12,j++){if(plaza&&Math.abs(u-mid)<pr+1.5)continue;const [lx,lz]=at(u,(S?1:j%2?1:-1)*(half+.35));P('lamp',lx,lz)}
 if(S)creekSpots(f,P,at,len,wid,plaza?pr:half,X)
}
// 渓流：休憩所の片側を流れる小川。上流の端は苔むした岩から落ちる小さな滝、下流の端は小さな淵
//  岸には苔の地面、シダ、ヨシ（水ぎわ）、苔むした岩。小川の中にも石
// 小川の外形：中心線の各点の向きと、両岸（＋下流の端の半円）。地面の穴・岸の地面・川床の形で共通に使う
function creekFrame(pts){
 return pts.map((p,i)=>{const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1;return {x:p[0],z:p[1],hw:p[2]/2,tx:dx/l,tz:dz/l,nx:-dz/l,nz:dx/l}})
}
const CAP=10
function creekOutline(pts,m){
 const F=creekFrame(pts),Lt=[],Rt=[]
 for(const f of F){Lt.push([f.x+f.nx*(f.hw+m),f.z+f.nz*(f.hw+m)]);Rt.push([f.x-f.nx*(f.hw+m),f.z-f.nz*(f.hw+m)])}
 const e=F[F.length-1],arc=[]
 for(let k=1;k<CAP;k++){const a=Math.PI*k/CAP,c=Math.cos(a),s=Math.sin(a),r=e.hw+m;arc.push([e.x+(e.nx*c+e.tx*s)*r,e.z+(e.nz*c+e.tz*s)*r])}
 return [...Lt,...arc,...Rt.reverse()]
}
const hash=(a,b)=>{const t=Math.sin(a*127.1+b*311.7)*43758.5453;return t-Math.floor(t)}
function creekSpots(f,P,at,len,wid,inner,X){
 // 岸の外形（水の幅＋岸の斜面 .6 m、淵は川幅の 1.6 倍）が、休憩所の端と小道からはみ出さない大きさにする
 const sideW=wid/2-inner,vc=-(inner+sideW/2),A=Math.min(1.2,sideW*.09),avail=sideW/2-.3,cw=Math.min(3,Math.max(1.2,(avail-.6-A*1.35)/.8)),ph=f.x*.13+f.z*.07
 const pts=[],u0=2.4,u1=len-(cw*.8+.6)-.5
 for(let u=u0;u<=u1+1e-6;u+=.8){
  const v=vc+A*Math.sin(u*.31+ph)+A*.35*Math.sin(u*.83+ph*2),w=cw*(.82+.36*Math.sin(u*.47+ph+1.3)**2)
  const [x,z]=at(u,v);pts.push([+x.toFixed(3),+z.toFixed(3),+w.toFixed(3)])
 }
 // 下流の端は少し広がって淵になる
 const rp=cw*.8;for(let k=1;k<=3;k++){const q=pts[pts.length-k];q[2]=+(q[2]+(rp*2-q[2])*(1-(k-1)/3)).toFixed(3)}
 const [cx,cz]=at(len/2,vc)
 P('creek',cx,cz,{pts})
 // 滝：上流の端の岩組み。流れの向き（X なら +x、そうでなければ +z）
 const dir=X?0:Math.PI/2,[fx,fz]=at(u0-1.1,vc+A*Math.sin((u0)*.31+ph)*.6)
 P('falls',fx,fz,{w:cw+1.2,dir,r:Math.max(1.6,(cw+1.6)/2)})
 const last=pts[pts.length-1];P('pool',last[0],last[1],{r:last[2]*.85})
 // 岸の植物と岩
 for(let k=1;k<pts.length-1;k++){
  const [x,z,w]=pts[k],[x0,z0]=pts[k-1],[x1,z1]=pts[k+1],dx=x1-x0,dz=z1-z0,l=Math.hypot(dx,dz)||1,nx=-dz/l,nz=dx/l
  for(const sd of [-1,1]){
   const r1=hash(k*1.7+f.x,sd*3.1+f.z),r2=hash(k*2.3+sd,f.z*.7+f.x)
   // 水ぎわのヨシ
   if(r1<.55)P('reed',x+nx*sd*(w/2+.12),z+nz*sd*(w/2+.12),{h:.9+r2*.9,n:5+Math.floor(r2*7),rot:r1*6.28})
   // 少し離れてシダ
   if(r2<.6){const o=w/2+.7+r1*1.1;P('fern',x+nx*sd*o,z+nz*sd*o,{h:.45+r1*.35,rot:r2*6.28,piece:Math.floor(r1*4)})}
   // ときどき苔むした岩
   if(k%4===2&&r1>.5){const o=w/2+.35+r2*.5;P('mossrock',x+nx*sd*o,z+nz*sd*o,{h:.45+r2*.55,rot:r1*6.28,piece:Math.floor(r2*6)})}
  }
  // 流れの中の石
  if(hash(k*.9,f.x+f.z)<.28){const o=(hash(k,f.z)-.5)*w*.6;P('stone',x+nx*o,z+nz*o,{h:.1+hash(k*3.1,1)*.16,rot:hash(k,2)*6.28})}
 }
 // 小道と小川のあいだにもシダを散らす
 const strip=Math.max(.3,(-vc-inner)-(cw*.59+.6+A)-.9),rows=Math.max(1,Math.round(strip/2.2))
 for(let u=3,j=0;u<len-3;u+=1.6,j++)for(let r0=0;r0<rows;r0++){
  const r=hash(j*4.1+r0*1.3+f.x,f.z+r0),v=-(inner+.5+(r0+r)*strip/rows);if(hash(j+r0*7.3,f.x)>.72)continue
  const [x,z]=at(u+(r-.5)*.9,v);P('fern',x,z,{h:.4+r*.45,rot:r*9,piece:(j+r0)%4})
 }
}
// ドリンクスタンド：奥の壁ぎわにカウンターと棚、手前（水槽の側）に立ち飲みの丸テーブル。椅子は水槽の方を向く
function cafeSpots(f){
 const out=[],x0=f.x,z0=f.z,x1=f.x+f.w,z1=f.z+f.d,cx=(x0+x1)/2,L=Math.min(f.w-3,9)
 out.push({k:'bar',x0:cx-L/2-.15,z0:z1-2.75,x1:cx+L/2+.15,z1,L,cx,zf:z1-2.75,zb:z1})
 const cols=Math.max(1,Math.floor((f.w-2.4)/2.8)),rows=Math.max(1,Math.floor((f.d-5.2)/2.7))
 for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
  const x=x0+f.w/2+(c-(cols-1)/2)*2.8,z=z0+1.6+r*2.7
  out.push({k:'table',x,z})
 }
 return out
}
// 六角形のシアター：f.hex は頂点の列 [x,z,...]（最初の辺＝水槽のガラスの辺は壁にしない）。f.hexGap は [辺の番号, 始め, 終わり] の開口
// シアターの客席の角度の範囲（北の窓の側の通路を除いたところ）
function standSpan(f){
 const g=f.gaps||[];let a0=-Math.PI,a1=Math.PI
 for(const [p,q] of g){if(p<=-Math.PI+.01)a0=Math.max(a0,q);if(q>=Math.PI-.01)a1=Math.min(a1,p)}
 return [a0,a1]
}
// シアターの客席の床の高さ：前から後ろへなだらかに上がる（段の高さ .45 m × 列の数）
function standLevel(f,x,z){
 if(f.type!=='show'||!f.hex||!f.seatRing)return null
 const [cx,cz,r0,r1]=f.seatRing,d=Math.hypot(x-cx,z-cz)
 // 床に掘り下げた客席（f.sunk）：いちばん後ろの席が床の高さ、前ほど低い。前の通路は f.sunk の深さ
 if(f.sunk){if(d>=r1||z<cz-.6)return null;return -f.sunk*Math.min(1,(r1-d)/(r1-r0))}
 if(d<=r0||d>=r1)return null
 const a=Math.atan2(z-cz,x-cx),[a0,a1]=standSpan(f)
 if(a<=a0||a>=a1)return null
 return .45*(f.rows||6)*(d-r0)/(r1-r0)
}
export function hexSides(f){
 const p=f.hex,n=p.length/2,out=[]
 // 最初の辺は、開口（hexGap の辺 0：水槽の幅）があるときだけ、その両脇を壁にする。4つめの値は開口の上のまぐさの高さ
 for(let i=(f.hexGap||[]).some(q=>q[0]===0)?0:1;i<n;i++){const a=i,b=(i+1)%n,g=(f.hexGap||[]).find(q=>q[0]===i);out.push([p[2*a],p[2*a+1],p[2*b],p[2*b+1],g?.[1],g?.[2],g?.[3]])}
 return out
}
function featureSolids(f){
 if(solidCache.has(f))return solidCache.get(f)
 const out=[],cx=f.x+f.w/2,cz=f.z+f.d/2
 if(f.type==='gallery'&&f.plan==='rockWalk'){
  // 見える手すりと同じ曲線を短い区間に分ける。
  for(let i=0;i<96;i++){
   const u=i/96, v=(i+1)/96
   const at=t=>cz-.25+2.05*Math.sin(Math.PI*t)
   out.push({k:'rail',x0:cx-11+24*u,x1:cx-11+24*v,
    z0:Math.min(at(u),at(v))-.085,z1:Math.max(at(u),at(v))+.085})
  }
  out.push({k:'column',c:1,x:cx-13,z:cz+1.55,r:.76})
 }
 if(f.type==='gallery'&&f.plan==='jellyArc'){
  out.push({k:'bow',x0:cx-15.2,x1:cx+15.2,z0:f.z,z1:f.z+4.3})
 }
 if(f.type==='jelly'){
  out.push({c:1,x:cx,z:cz,r:2.2,h:f.h,k:'pillar'})
  // まん中の柱を囲む円柱水槽
  const n=10,R=7
  for(let i=0;i<n;i++){const a=i/n*Math.PI*2+.31;out.push({c:1,x:cx+Math.cos(a)*R,z:cz+Math.sin(a)*R,r:.8,h:3,k:'ring'})}
  // 壁ぞいの大きな円柱水槽（出入口の辺は空ける）
  for(const side of 'nsew')if(side!==f.door)for(const t of [-9,-3,3,9]){
   const x=side==='w'?f.x+1.8:side==='e'?f.x+f.w-1.8:cx+t,z=side==='n'?f.z+1.8:side==='s'?f.z+f.d-1.8:cz+t
   out.push({c:1,x,z,r:1,h:3.6,k:'wall'})
  }
 }
 const x0=f.x,z0=f.z,x1=f.x+f.w,z1=f.z+f.d,B=(a,b,c,d,k,h)=>out.push({c:0,x0:a,z0:b,x1:c,z1:d,k,h})
 // 機械室：北の壁にろ過槽、西の壁にポンプ、まん中に受水槽、その東に泡で汚れを取る塔、北東に制御盤
 if(f.type==='plant'){
  B(x0+1,z0+.6,x0+15,z0+3.2,'filters',3.4)
  for(let j=0;j<4;j++){const z=z0+6+j*3.2;B(x0+.6,z-.7,x0+3.2,z+.7,'pump',1.4)}
  B(x0+8,z0+9,x0+16,z0+15,'pit',1.1)
  out.push({c:1,x:x0+19,z:z0+10,r:.8,h:4.6,k:'skim'},{c:1,x:x0+19,z:z0+14,r:.8,h:4.6,k:'skim'})
  B(x0+21,z0+.4,x0+27,z0+1.2,'panel',2.2)
 }
 // 飼育員のバックヤード：調理台（流し）、作業台、冷凍庫、棚、ロッカー
 if(f.type==='yard'){
  B(x0+.4,z0+1,x0+1.3,z0+10,'counter',.95)
  B(x0+4,z0+4,x0+8,z0+5.4,'table',.9)
  B(x0+.4,z0+11,x0+4,z0+15,'freezer',2.6)
  B(x0+6,z0+.4,x0+12,z0+1,'shelf',2)
  B(x1-1,z1-7,x1-.4,z1-1,'lockers',2)
 }
 // 骨格標本：低い展示台（吊るしたクジラは頭の上なので当たらない）
 if(f.type==='bones')for(const b of boneSpots(f))if(!b.hang)B(b.x-b.w/2,b.z-b.d/2,b.x+b.w/2,b.z+b.d/2,'plinth',.6)
 if(f.type==='works')B(x0,z0,x1,z1,'works',5)
 // 水の循環の展示：床のピット（1階からは手すりの向こう）
 if(f.type==='cycle')B(x0,z0,x1,z0+(f.pit||4),'pit',1.1)
 if(f.type==='cafe')for(const g of cafeSpots(f)){if(g.k==='bar')B(g.x0,g.z0,g.x1,g.z1,'bar',1.1);else if(g.k==='table')out.push({c:1,x:g.x,z:g.z+.2,r:.78,h:1.1,k:'table'})}
 if(f.type==='garden')for(const g of gardenSpots(f)){
  const k=g.k
  if(k==='fountain')out.push({c:1,x:g.x,z:g.z,r:g.r+.25,h:1,k})
  else if(k==='tree')out.push({c:1,x:g.x,z:g.z,r:.45,h:g.h,k})
  else if(k==='lamp')out.push({c:1,x:g.x,z:g.z,r:.22,h:4,k})
  else if(k==='set')out.push({c:1,x:g.x,z:g.z,r:1.05,h:1,k})
  else if(k==='bench'){const a=Math.abs(Math.sin(g.rot))>.5;B(g.x-(a?.45:2.6),g.z-(a?2.6:.45),g.x+(a?.45:2.6),g.z+(a?2.6:.45),k,.5)}
  else if(k==='planter'){const a=Math.abs(Math.sin(g.rot||0))>.5;B(g.x-(a?.25:.65),g.z-(a?.65:.25),g.x+(a?.25:.65),g.z+(a?.65:.25),k,.5)}
  else if(k==='table')B(g.x-.85,g.z-.45,g.x+.85,g.z+1.1,k,.8)
  else if(k==='counter')B(g.x0,g.z0,g.x1,g.z1,k,1.1)
  else if(k==='shelf'){const a=Math.abs(Math.sin(g.rot))>.5;B(g.x-(a?.32:.45),g.z-(a?.45:.32),g.x+(a?.32:.45),g.z+(a?.45:.32),k,1.8)}
  else if(k==='island')B(g.x-g.w/2,g.z-g.d/2,g.x+g.w/2,g.z+g.d/2,k,.9)
  else if(k==='creek')for(const [x,z,w] of g.pts)out.push({c:1,x,z,r:w/2+.45,h:1.2,k})
  else if(k==='falls')out.push({c:1,x:g.x,z:g.z,r:g.r,h:1.8,k})
  else if(k==='pool')out.push({c:1,x:g.x,z:g.z,r:g.r+.5,h:1.2,k})
  else if(k==='mossrock')out.push({c:1,x:g.x,z:g.z,r:g.h*.7,h:g.h,k})
 }

 if(f.type==='show'&&f.seat){
  const [x0,z0,x1,z1]=f.seat
  out.push({c:0,x0,z0,x1,z1,k:'seats'})
 }
 // プールを囲む階段席（あいだの通路は空ける）
 if(f.type==='show'&&f.seatRing&&!f.hex){
  const [x,z,r0,r1]=f.seatRing
  out.push({a:1,x,z,r0,r1,gaps:f.gaps||[],k:'seats'})
 }
 // シアターの客席は上り下りできる段：後ろの縁と、両はしの縁だけが当たる（落ちないように）
 if(f.type==='show'&&f.seatRing&&f.hex&&!f.sunk){
  const [x,z,r0,r1]=f.seatRing,[a0,a1]=standSpan(f)
  out.push({a:1,x,z,r0:r1-.2,r1:r1+.1,gaps:f.gaps.filter(g=>g[1]<=a0+.01||g[0]>=a1-.01),k:'seats'})
  for(const a of [a0,a1])for(let r=r0+.3;r<=r1;r+=.4)out.push({c:0,x0:x+Math.cos(a)*r-.2,z0:z+Math.sin(a)*r-.2,x1:x+Math.cos(a)*r+.2,z1:z+Math.sin(a)*r+.2,k:'seats'})
 }
 // 六角形のシアターの壁（斜めの辺も、小さな箱を並べて当たりにする）。辺の途中の開口（hexGap）は通れる
 if(f.type==='show'&&f.hex)for(const [ax,az,bx,bz,g0,g1] of hexSides(f)){
  const L=Math.hypot(bx-ax,bz-az),n=Math.ceil(L/.4)
  for(let i=0;i<=n;i++){const t=i/n;if(g0!=null&&t>g0&&t<g1)continue;const x=ax+(bx-ax)*t,z=az+(bz-az)*t;out.push({c:0,x0:x-.22,z0:z-.22,x1:x+.22,z1:z+.22,k:'hex'})}
 }
 solidCache.set(f,out)
 return out
}
// 輪の形の席：内と外の半径のあいだで、通路（角度の範囲）でなければ当たる。通路のふちには体の幅ぶんの余白
function ringHit(s,x,z,r){
 const d=Math.hypot(x-s.x,z-s.z)
 if(d<s.r0-r||d>s.r1+r)return false
 const a=Math.atan2(z-s.z,x-s.x),m=r/Math.max(d,1)
 return !s.gaps.some(([a0,a1])=>{for(const k of [-2*Math.PI,0,2*Math.PI])if(a+k>a0+m&&a+k<a1-m)return true;return false})
}
function featureHit(m,x,z,r=0){
 for(const f of m.features||[]){
  if(x<f.x-r||x>f.x+f.w+r||z<f.z-r||z>f.z+f.d+r)continue
  for(const s of featureSolids(f))if(s.a?ringHit(s,x,z,r):s.c?Math.hypot(x-s.x,z-s.z)<s.r+r:x+r>s.x0&&x-r<s.x1&&z+r>s.z0&&z-r<s.z1)return true
 }
 return false
}
function verify(m,o){
 if(!o||o.w<1||o.d<1)return '寸法を確認してください'
 if(o.kind==='pool'&&o.round){
  if(o.w!==o.d||o.shelf||o.beach)return '円形は幅と奥行きを揃え、上陸場のないプールに使えます'
  if(poolWindow(m,{...o,rot:0}))return '地下窓のあるプールは長方形を維持してください'
 }
 if(o.kind==='tank'&&!isTabletop(o)&&!againstWall(m,o))return '水槽は壁に付けて置きます（部屋のまん中に置けるのは卓上水槽だけです）'
 if(o.h>ceilFor(m,o)-.29)return '建物の設定で天井を高くしてください'
 for(let x=o.x;x<o.x+o.w;x++)for(let z=o.z;z<o.z+o.d;z++){
  if(!at(m,x,z))return '床のある場所に置けます'
  if((x>o.x&&getEdge(m,'v',x,z))||(z>o.z&&getEdge(m,'h',x,z)))return '壁や出入口をまたいでいます'
  if(sides(x,z).some(e=>getEdge(m,...e)==='door')&&!(o.tube!=null&&Math.abs(x+.5-o.tube)<3.1))return '出入口の前を空けてください'
 }
 if(m.items.some(a=>a.id!==o.id&&o.x<a.x+a.w&&o.x+o.w>a.x&&o.z<a.z+a.d&&o.z+o.d>a.z))return '別の設備と重なっています'
 if(m.features)for(let x=o.x;x<o.x+o.w;x++)for(let z=o.z;z<o.z+o.d;z++)if((!o.round||occupied(o,x+.5,z+.5,.5))&&featureHit(m,x+.5,z+.5,.45))return '別の設備と重なっています'
 return ''
}
function blueprint(layout='gallery'){
 let m={version:1,tiles:{},walls:{},items:[],seed:1,spawn:[0,6.87],style:'navy',ceiling:5,light:1,name:'しおさい水族館'}
 const tank=(x,z,w,d,h,tone=0)=>part(m,newItem('tank',x,z,{w,d,h,tone}))
 const fill=(k,p)=>p.forEach(([x,z])=>part(m,newItem(k,x,z)))
 if(layout==='land'){m.spawn=[.5,.5];return m}
 if(layout==='empty'){
  rect(m,-10,-7,20,14);partition(m,'h',-1,7,2,'door');m.spawn=[.5,5.5];return m
 }
 if(layout==='world'){
  // しおさい全館：6つの部屋が出入口でつながり、南の出口から浜辺と海へ出られる
  m.ceiling=6
  rect(m,-8,22,16,12)                          // エントランス（天窓）
  rect(m,-18,4,36,18);rect(m,-2,9,4,13,'sand')   // 黒潮の大水槽ホール
  rect(m,-18,-24,36,28)                        // 岩礁ギャラリー
  rect(m,-34,-12,16,34,'slate')                // 深海の部屋（暗い展示室）
  rect(m,18,-12,16,34,'slate')                 // 幻想の部屋
  rect(m,-10,-36,20,12,'sand')                 // 川と湖の部屋（天窓）
  partition(m,'h',-8,22,6);partition(m,'h',-2,22,4,'door');partition(m,'h',2,22,6)
  partition(m,'h',-18,4,3);partition(m,'h',-15,4,3,'door');partition(m,'h',-12,4,24);partition(m,'h',12,4,3,'door');partition(m,'h',15,4,3)
  for(let x of [-18,18]){partition(m,'v',x,-12,6);partition(m,'v',x,-6,3,'door');partition(m,'v',x,-3,16);partition(m,'v',x,13,3,'door');partition(m,'v',x,16,6)}
  partition(m,'h',-10,-24,8);partition(m,'h',-2,-24,4,'door');partition(m,'h',2,-24,8)
  partition(m,'h',-2,34,4,'door');partition(m,'v',-34,4,2,'door');partition(m,'v',34,4,2,'door');partition(m,'h',-1,-36,2,'door')
  // 壁一面の水槽：大水槽ホールの北の壁、深海の部屋の西の壁、岩礁ギャラリーの北の壁
  tank(-12,4,24,4,5.5,2);tank(-16,12,4,3,2.4);tank(12,12,4,3,2.4)
  tank(4,24,3,2,2.1)
  tank(-17,-24,14,3,4.2).fish='reef';tank(4,-24,14,3,4.2).fish='reef'
  tank(-3,-13,6,3,2.6);tank(-16,-9,2,4,2.2,1);tank(14,-9,2,4,2.2,1)
  tank(-34,-11,3,14,4.4,2);tank(-34,7,3,14,4.4,2);tank(-28,-4,4,4,3.2,2);tank(-24,13,4,2,2.4,2)
  tank(24,-2,5,3,2.6)
  tank(-9,-35,6,2,2.2,1);tank(3,-35,6,2,2.2,1);tank(-3,-30,6,2,1.6,1)
  fill('counter',[[-7,25]]);fill('sign',[[-4,29]])
  fill('tree',[[-7,32],[6,32],[-7,23],[6,28],[-9,-26],[8,-26]])
  fill('bench',[[-5,15],[3,15],[-6,-5],[4,-5],[-25,4],[23,4]])
  m.moods={'0,30':'sun','0,-30':'sun','-26,0':'dark','26,0':'fantasy'}
  m.spawn=[.5,31.5];return m
 }
 if(layout==='trial'){
  rect(m,-7,-6,15,8)
  partition(m,'v',0,1,1,'door');partition(m,'h',0,2,1,'door')
  partition(m,'v',2,-4,4,'door');partition(m,'h',-1,2,1,'door');partition(m,'h',1,2,1,'door')
  tank(-2,-5,3,2,2.1);tank(3,-6,3,2,2.1);fill('sign',[[-2,0]])
  m.spawn=[.5,.5];return m
 }
 if(layout==='loop'){
  m.ceiling=6
  rect(m,-20,-12,40,24)
  rect(m,-8,12,16,3)
  rect(m,-9,-12,18,6,'slate')
  rect(m,-9,-6,18,12,'sand')
  rect(m,-8,-3,16,6)
  rect(m,-2,-6,4,21,'sand')
  for(let x of [-9,9]){
   partition(m,'v',x,-12,6,'oak')
   partition(m,'v',x,-6,3,'door')
   partition(m,'v',x,-3,6,'wall')
   partition(m,'v',x,3,3,'door')
   partition(m,'v',x,6,6,'oak')
  }
  partition(m,'h',-2,15,4,'door')
  tank(-6,-11,12,4,4.6)
  tank(-7,-2,5,4,2.75,2);tank(2,-2,5,4,2.75,1)
  for(let side of [-1,1]){
   let west=side<0
   rect(m,west?-15:10,-7,5,15,'slate')
   tank(west?-19:14,-11,5,2,2.5,1);tank(west?-12:10,-11,2,2,1.4,2)
   for(let z of [-6,-1,4])tank(west?-19:17,z,2,3,2.15,(z+6)%3)
   tank(west?-19:11,9,8,2,3.2,west?0:2)
   for(let z of [-6,-2,2,6]){
    let mini=z===-2||z===6
    tank(west?-14:12,z,mini?1:2,mini?1:2,mini?1.15:1.73,mini?1:0)
   }
   tank(west?-7:4,6,3,2,1.66)
  }
  fill('counter',[[-7,11],[3,11]])
  fill('bench',[[-6,3],[4,3],[-12,-1],[10,-1],[-11,7],[10,7],[-6,13],[4,13]])
  fill('tree',[[-8,-10],[7,-10],[-8,10],[7,10],[-15,7],[14,7],[-16,-8],[15,-8],[-8,14],[7,14]])
  fill('sign',[[-3,10],[2,10]])
  m.spawn=[0,13.45]
  return m
 }
 if(layout==='compact'){
  rect(m,-8,-6,16,12);rect(m,-2,-6,4,12,'sand');partition(m,'h',-1,6,2,'door')
  for(let x of [-7,3])for(let z of [-5,0])tank(x,z,4,2,2.2)
  fill('bench',[[-5,4],[3,4]]);fill('tree',[[-7,4],[6,4]])
  tank(-2,-5,4,2,3);m.spawn=[.5,4.5];return m
 }
 rect(m,-14,-9,28,16);rect(m,-10,7,20,2);rect(m,-2,-9,4,18,'sand');rect(m,-14,-1,28,3,'sand')
 rect(m,-5,-9,10,6,'slate')
 for(let x of [-13,7]){rect(m,x,-8,6,6,'slate');rect(m,x,2,6,4,'slate')}
 rect(m,-6,4,12,5,'stone');partition(m,'h',-1,9,2,'door')
 for(let x of [-6,6]){
  partition(m,'v',x,-9,4,'oak');partition(m,'v',x,-5,2,'door');partition(m,'v',x,-3,2,'wall')
  partition(m,'v',x,2,3,'oak')
 }
 partition(m,'h',-14,0,3);partition(m,'h',11,0,3)
 tank(-4,-8,8,3,3.7)
 tank(-13,-8,5,2,2.45,1);tank(8,-8,5,2,2.45)
 tank(-13,-4,2,2,1.75);tank(11,-4,2,2,1.75,1)
 tank(-4,-1,2,2,1.45,1);tank(2,-1,2,2,1.45)
 tank(-13,2,4,2,2.1);tank(9,2,4,2,2.1,1)
 tank(-9,5,2,2,1.6,1);tank(7,5,2,2,1.6)
 fill('tree',[[-5,-8],[4,-8],[-13,5],[12,5],[-5,4],[4,4],[-8,-3],[7,-3],[-10,7],[9,7]])
 fill('bench',[[-4,2],[2,2],[-10,-4],[8,-4],[-5,7],[3,7]])
 fill('sign',[[-2,5],[1,5]])
 return m
}
function pathCheck(m,start,force=false){
 let all=new Set(floorKeys(m))
 for(let a of m.items)for(let x=a.x;x<a.x+a.w;x++)for(let z=a.z;z<a.z+a.d;z++)all.delete(key(x,z))
 if(m.features)for(let p of [...all]){let [x,z]=p.split(',').map(Number);if(featureHit(m,x+.5,z+.5))all.delete(p)}
 let first=null,doors=[]
 let [sx,sz]=start||m.spawn,dist=Infinity
 for(let p of all){let [x,z]=p.split(',').map(Number),d=(x+.5-sx)**2+(z+.5-sz)**2;if(d<dist){first=p;dist=d}}
 for(let [id,type] of Object.entries(m.walls))if(type==='door'){
  let {d,x,z}=parseEdge(id),arr=neighbors(d,x,z).map(a=>key(...a)).filter(k=>all.has(k))
  if(arr.length===1)doors.push(arr[0])
 }
 if(!force&&doors.length)first=doors[0]
 let reached=new Set(),q=first?[first]:[],prev={}
 if(first)reached.add(first)
 for(let p of q){
  let [x,z]=p.split(',').map(Number)
  for(let [i,j,d,u,v] of [[x-1,z,'v',x,z],[x+1,z,'v',x+1,z],[x,z-1,'h',x,z],[x,z+1,'h',x,z+1]]){
   let k=key(i,j),b=getEdge(m,d,u,v)
   if(!reached.has(k)&&all.has(k)&&(!b||b==='door')){reached.add(k);prev[k]=p;q.push(k)}
  }
 }
 let goals=new Map()
 for(let o of m.items)if(isWater(o)){
  let pick=q.find(k=>{let [x,z]=k.split(',').map(Number)
   if(x>=o.x&&x<o.x+o.w){
    if(z===o.z-1)return !getEdge(m,'h',x,z+1)
    if(z===o.z+o.d)return !getEdge(m,'h',x,z)
   }
   if(z>=o.z&&z<o.z+o.d){
    if(x===o.x-1)return !getEdge(m,'v',x+1,z)
    if(x===o.x+o.w)return !getEdge(m,'v',x,z)
   }
   return false
  })
  goals.set(o.id,pick)
 }
 return {first,doors,all,reached,prev,goals,blocked:[...goals.values()].filter(k=>!k).length}
}
const cellPoint=p=>p.split(',').map(n=>Number(n)+.5)
/* ---------- 地下の観覧室（m.galleries） ----------
 g={x,z,w,d,depth,stair:{side:'n'|'s'|'e'|'w',len},win:'n'|'s'|'e'|'w'}
 プールのとなりの床下にある部屋。上の床はそのまま歩ける。stair.side の端に階段の吹き抜けがあり、そこから下りる。
 win の辺はプールに接し、厚いアクリルの窓からプールの中が見える */
const inRect=(g,x,z,e=0)=>x>g.x-e&&x<g.x+g.w+e&&z>g.z-e&&z<g.z+g.d+e
// 階段の上り口からの距離の割合（0：上り口、1：下まで）。階段の帯の外は null
function stairT(g,x,z){
 const s=g.stair,L=s.len
 let t
 if(s.side==='e')t=(g.x+g.w-x)/L;else if(s.side==='w')t=(x-g.x)/L;else if(s.side==='s')t=(g.z+g.d-z)/L;else t=(z-g.z)/L
 return t
}
const lateral=(g,x,z,e=0)=>g.stair.side==='e'||g.stair.side==='w'?z>g.z+e&&z<g.z+g.d-e:x>g.x+e&&x<g.x+g.w-e
/* ---------- 上の階の床（m.decks） ----------
 g={x,z,w,d,h,from,stair:{side,len},staff}
 床の高さ h の板。stair があれば、その辺の端から len m が階段で、from（ふつうは 0）から h まで上がる。
 下の階からは、床が頭より高い所なら下をくぐれる。上の階にいるときは、上の階の床の上だけを歩ける（下の壁や水槽には当たらない） */
// 今の高さ base に近い、上の階の床の高さ（なければ null）
function deckLevel(m,x,z,base){
 let best=null
 for(const g of m.decks||[]){
  if(!inRect(g,x,z))continue
  const f=g.from||0,t=g.stair?stairT(g,x,z):2
  const y=t<=1?f+(g.h-f)*Math.max(0,t):g.h
  if(Math.abs(y-base)<1.3&&(best==null||Math.abs(y-base)<Math.abs(best-base)))best=y
 }
 return best
}
// 下の階を歩くとき、階段の横や裏には入れない（上り口からだけ）
function deckBlocks(m,x,z,r,base){
 for(const g of m.decks||[]){
  // 壁で囲まれた階段：下の階からは中に入れない
  if(g.shaft&&base<(g.from||0)-1&&[[x-r,z-r],[x+r,z-r],[x-r,z+r],[x+r,z+r]].some(([a,b])=>inRect(g,a,b,.05)))return true
  if(!g.stair||(g.from||0)>base+2.4||!inRect(g,x,z,r+.3))continue
  const f=g.from||0,corners=[[x-r,z-r],[x+r,z-r],[x-r,z+r],[x+r,z+r]]
  for(const [a,b] of corners){
   if(!inRect(g,a,b))continue
   const t=stairT(g,a,b)
   if(t>1){if(g.h<base+2.4)return true;continue}
   if(!lateral(g,a,b,.02)||f+(g.h-f)*Math.max(0,t)>base+1.2)return true
  }
 }
 return false
}
const onStand=(m,x,z)=>(m.features||[]).some(f=>standLevel(f,x,z)!=null)
// 床に掘り下げた客席の中（地下の部屋ではない）
export const inBowl=(m,x,z)=>(m.features||[]).some(f=>f.sunk&&standLevel(f,x,z)!=null)
const onDeck=(m,base,x,z)=>base>1&&!!m.decks?.length&&!(x!=null&&onStand(m,x,z))
// 頭の上の高さ：上の階の部屋（m.backstage）の中なら、その部屋の天井。そうでなければ部屋の天井
function headroom(m,x,z,y){
 for(const b of m.backstage||[])if(y>b.y-.5&&inRect(b,x,z))return b.y+b.h
 return ceilAt(m,Math.floor(x),Math.floor(z))
}
// 床の高さ：base は今いる高さ（地下にいるか、上の床にいるか）
function levelAt(m,x,z,base=0){
 if(m.decks){const y=deckLevel(m,x,z,base);if(y!=null)return y}
 for(const f of m.features||[]){const y=standLevel(f,x,z);if(y!=null)return y}
 for(const g of m.galleries||[]){
  if(!inRect(g,x,z))continue
  const t=stairT(g,x,z)
  if(t<=1)return -g.depth*Math.max(0,t)
  return base<-1?-g.depth:0
 }
 return 0
}
// 地下の観覧室の出入り：上の床からは階段の上り口からだけ吹き抜けに入れる。地下からは部屋の外へ出られない
function galleryBlocks(m,x,z,r,base){
 for(const g of m.galleries||[]){
  if(!inRect(g,x,z,r+.3))continue
  const corners=[[x-r,z-r],[x+r,z-r],[x-r,z+r],[x+r,z+r]]
  const inBand=([a,b])=>inRect(g,a,b)&&stairT(g,a,b)<=1
  const below=base<-.5
  if(!below){
   // 吹き抜けに触れるなら、横幅の中にいて、部屋の奥（階段の下より先）ではないこと
   if(corners.some(inBand)&&!(corners.every(([a,b])=>lateral(g,a,b,.02))&&stairT(g,x,z)<=1.02))return true
  }else{
   for(const [a,b] of corners){
    if(inRect(g,a,b,-.02)){
     // 階段の途中から横の床（地下）へは下りられない
     if(stairT(g,a,b)>1&&base>-g.depth*.8)return true
     continue
    }
    // 部屋の外：階段の上り口の先だけ
    if(!(stairT(g,a,b)<0&&lateral(g,a,b,.02)))return true
   }
  }
 }
 return false
}
// プールの観覧窓：プールに接する観覧室があれば、その辺と範囲（ワールド座標）
function poolWindow(m,o){
 if(o.kind!=='pool'||o.rot)return null
 for(const g of m.galleries||[]){
  const w=g.win,x0=Math.max(g.x,o.x),x1=Math.min(g.x+g.w,o.x+o.w),z0=Math.max(g.z,o.z),z1=Math.min(g.z+g.d,o.z+o.d)
  // win は観覧室から見たプールの向き。プールの側では逆の辺
  if(w==='n'&&g.z===o.z+o.d&&x1-x0>1)return {side:'s',a0:x0+.4,a1:x1-.4,y0:-g.depth+.12,y1:-.45,g}
  if(w==='s'&&g.z+g.d===o.z&&x1-x0>1)return {side:'n',a0:x0+.4,a1:x1-.4,y0:-g.depth+.12,y1:-.45,g}
  if(w==='w'&&g.x===o.x+o.w&&z1-z0>1)return {side:'e',a0:z0+.4,a1:z1-.4,y0:-g.depth+.12,y1:-.45,g}
  if(w==='e'&&g.x+g.w===o.x&&z1-z0>1)return {side:'w',a0:z0+.4,a1:z1-.4,y0:-g.depth+.12,y1:-.45,g}
 }
 return null
}
// エレベーター：かごがいる階でだけ、扉の面から出入りできる。ほかの面はガラスの壁
const liftAt=new WeakMap()
function liftBlocks(m,x,z,r,base){
 for(const g of m.decks){
  if(!g.lift||!inRect(g,x,z,r+.05))continue
  const top=base>g.h-1.5;if(!top&&base>1)continue
  const lvl=top?'top':'bottom',face=top?g.lift.up:g.lift.down,here=(liftAt.get(g)||'bottom')===lvl,cin=inRect(g,x,z)
  for(const [a,b] of [[x-r,z-r],[x+r,z-r],[x-r,z+r],[x+r,z+r]]){
   if(inRect(g,a,b)===cin)continue
   const [px,pz]=cin?[a,b]:[x,z],side=px<g.x?'w':px>g.x+g.w?'e':pz<g.z?'n':'s'
   if(side!==face||!here)return true
   const along='ns'.includes(side)?x-(g.x+g.w/2):z-(g.z+g.d/2)
   if(Math.abs(along)>1.2-r)return true
  }
 }
 return false
}
// 乗っているエスカレーター（上へ運ぶ向きの単位ベクトルつき）
function escalatorAt(m,x,z,base){
 for(const g of m.decks||[]){
  if(!g.esc||!g.stair||!inRect(g,x,z)||!lateral(g,x,z))continue
  const t=stairT(g,x,z),f=g.from||0
  if(t<-.02||t>=1)continue
  if(Math.abs(f+(g.h-f)*Math.max(0,t)-base)>.7)continue
  const s=g.stair.side
  return {g,dx:s==='e'?-1:s==='w'?1:0,dz:s==='s'?-1:s==='n'?1:0}
 }
 return null
}
function canWalk(m,x,z,r=.225,base=0){
 if(m.decks&&liftBlocks(m,x,z,r,base))return false
 // 上の階：四隅がすべて、今の高さに近い床の上にあること
 if(onDeck(m,base,x,z)){
  for(const [a,b] of [[x-r,z-r],[x+r,z-r],[x-r,z+r],[x+r,z+r],[x,z]]){const y=deckLevel(m,a,b,base);if(y==null||Math.abs(y-base)>.9)return false}
  return true
 }
 if(m.decks&&deckBlocks(m,x,z,r,base))return false
 if(m.features&&featureHit(m,x,z,r))return false
 if(m.galleries&&galleryBlocks(m,x,z,r,base))return false
 // 地下にいるときは、上の床の壁や物には当たらない（観覧室の中は空いている）
 if(base<-.5&&(m.galleries||[]).some(g=>inRect(g,x,z,.05)))return true
 for(let dx of [-r,r])for(let dz of [-r,r])if(!at(m,x+dx,z+dz)&&!outside(m,x+dx,z+dz))return false
 for(let i=Math.floor(x-r);i<=Math.floor(x+r);i++)for(let j=Math.floor(z-r);j<=Math.floor(z+r);j++){
  for(let [d,u,v] of sides(i,j)){
   let k=getEdge(m,d,u,v)
   if(k&&k!=='door'&&Math.abs(d==='v'?x-u:z-v)<r+.07)return false
  }
 }
 return !m.items.some(a=>occupied(a,x,z,r-.03))
}
function viewFrom(m,o,cell){
 let [x,z]=cellPoint(cell),cx=o.x+o.w/2,cz=o.z+o.d/2
 let sx=x<o.x?-1:x>o.x+o.w?1:0,sz=z<o.z?-1:z>o.z+o.d?1:0
 const freeMove=(dx,dz,distance,slide=false)=>{
  for(let i=0;i<Math.floor(distance*10);i++){
   const nx=x+dx*.1,nz=z+dz*.1
   if(!canWalk(m,nx,nz))break
   if(slide&&(sx?getEdge(m,'v',sx<0?o.x:o.x+o.w,Math.floor(nz)):getEdge(m,'h',Math.floor(nx),sz<0?o.z:o.z+o.d)))break
   x=nx;z=nz
  }
 }
 if(sx)freeMove(0,Math.sign(cz-z),Math.abs(cz-z),true)
 if(sz)freeMove(Math.sign(cx-x),0,Math.abs(cx-x),true)
 let along=sx?o.d:o.w
 if(o.kind!=='pool')freeMove(sx,sz,Math.min(8,Math.max(1.1,along*.47,o.h*.63)))
 let yaw=Math.atan2(cx-x,z-cz)
 let pitch=Math.atan2(o.h*.55-1.62,Math.max(.85,Math.hypot(cx-x,cz-z)-.5*(sx?o.w:o.d)))
 if(o.kind==='pool')pitch=-.29
 return {x,z,yaw,pitch}
}
function validateProject(m){
 if(!m||!m.tiles||!m.walls||m.tiles.constructor!==Object||m.walls.constructor!==Object)return false
 if(!m||m.version!==1||typeof m.name!=='string'||!Array.isArray(m.items)||m.items.length>1000||!Number.isInteger(m.seed)||m.seed<1||!Number.isFinite(m.light)||m.light<.4||m.light>2||(!Number.isInteger(m.ceiling)||m.ceiling<4||m.ceiling>18)||!['navy','stone','oak'].includes(m.style)||!Array.isArray(m.spawn)||m.spawn.length!==2||!m.spawn.every(Number.isFinite))return false
 if(Object.entries(m.tiles).some(([k,v])=>!/^(-?\d+),(-?\d+)$/.test(k)||k.split(',').some(i=>Math.abs(i)>LIM)||!['stone','sand','slate'].includes(v)))return false
 if(Object.entries(m.walls).some(([k,v])=>!/^[hv],-?\d+,-?\d+$/.test(k)||k.slice(2).split(',').some(i=>Math.abs(i)>LIM)||!['wall','door','oak','glass'].includes(v)))return false
 if(m.heights!=null&&(m.heights.constructor!==Object||Object.entries(m.heights).some(([k,v])=>!/^-?\d+,-?\d+$/.test(k)||!Number.isInteger(v)||v<3||v>24)))return false
 if(m.backstage!=null&&(!Array.isArray(m.backstage)||m.backstage.length>8||!m.backstage.every(b=>b&&[b.x,b.z,b.w,b.d].every(Number.isInteger)&&b.w>=2&&b.d>=2&&b.w<=220&&b.d<=200&&Number.isFinite(b.y)&&b.y>=3&&b.y<=22&&Number.isFinite(b.h)&&b.h>=2.6&&b.h<=8)))return false
 if(m.decks!=null&&(!Array.isArray(m.decks)||m.decks.length>40||!m.decks.every(g=>g&&[g.x,g.z,g.w,g.d].every(Number.isInteger)&&g.w>=1&&g.d>=1&&g.w<=200&&g.d<=200&&Number.isFinite(g.h)&&g.h>=3&&g.h<=22&&(g.from==null||Number.isFinite(g.from)&&g.from>=0&&g.from<g.h-1)&&(g.stair==null||'nsew'.includes(g.stair.side)&&Number.isInteger(g.stair.len)&&g.stair.len>=2&&g.stair.len<=('ew'.includes(g.stair.side)?g.w:g.d)))))return false
 if(m.galleries!=null&&(!Array.isArray(m.galleries)||m.galleries.length>8||!m.galleries.every(g=>g&&[g.x,g.z,g.w,g.d].every(Number.isInteger)&&g.depth>=2&&g.depth<=24&&g.stair&&'nsew'.includes(g.stair.side)&&g.stair.len>=2&&'nsew'.includes(g.win))))return false
 if(!m.items.every(o=>o.air==null||o.air===1||o.air===2))return false
 // 奥が陸の水槽：陸の奥行き land(m)、陸の側 landSide、水位 wl(m)。手前に水が 3 m 以上残ること
 if(!m.items.every(o=>o.land==null||o.kind==='tank'&&!o.rot&&o.h>=4&&'nsew'.includes(o.landSide)&&Number.isFinite(o.land)&&o.land>=2&&Number.isFinite(o.wl)&&o.wl>=1.2&&o.wl<=o.h-1.5&&(('ns'.includes(o.landSide)?o.d:o.w)-o.land)>=3))return false
 if(!m.items.every(o=>o.tube==null||o.kind==='tank'&&!o.rot&&o.h>=4&&Number.isFinite(o.tube)&&o.tube>o.x+3&&o.tube<o.x+o.w-3))return false
 if(!m.items.every(o=>o.show==null||(o.show===1&&o.kind==='pool')))return false
 if(!m.items.every(o=>o.beach==null||(o.beach===1||o.beach===2)&&o.kind==='pool'&&o.shelf>=10))return false
 if(!m.items.every(o=>o.round==null||(o.round===1&&o.kind==='pool'&&o.w===o.d&&!o.shelf)))return false
 const fin=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(Number.isFinite)
 if(m.features!=null&&(!Array.isArray(m.features)||m.features.length>26||!m.features.every(f=>f&&['jelly','show','plant','yard','bones','garden','gallery','cafe','works','cycle'].includes(f.type)&&(f.seatRing==null||f.seatRing.length===4&&f.seatRing.every(Number.isFinite)&&f.seatRing[2]>0&&f.seatRing[3]>f.seatRing[2]&&f.seatRing[3]<60)&&(f.gaps==null||Array.isArray(f.gaps)&&f.gaps.length<=12&&f.gaps.every(g=>Array.isArray(g)&&g.length===2&&g.every(Number.isFinite)&&g[0]<g[1]))&&(f.at==null||Number.isInteger(f.at))&&[f.x,f.z,f.w,f.d].every(Number.isInteger)&&(f.rest==null||f.rest===1&&f.type==='garden')&&(f.menu==null||[0,1,2].includes(f.menu)&&f.type==='cafe')&&f.w>=10&&f.w<=80&&f.d>=10&&f.d<=80&&Number.isFinite(f.h)&&f.h>=4&&f.h<=24&&(f.door==null||'nsew'.includes(f.door))&&(f.sunk==null||f.type==='show'&&f.hex&&Number.isFinite(f.sunk)&&f.sunk>0&&f.sunk<=8)&&(f.type!=='works'||'ns'.includes(f.door)&&Number.isFinite(f.roof)&&f.roof>=3&&f.roof<=30&&Number.isInteger(f.gap)&&f.gap>=0&&f.gap<=8)&&(f.rows==null||Number.isInteger(f.rows)&&f.rows>=2&&f.rows<=12)&&(f.type!=='show'||f.plain===1&&Array.isArray(f.seatRing)&&f.seatRing.length===4||Array.isArray(f.hex)&&f.hex.length>=8&&f.hex.length<=24&&f.hex.every(Number.isFinite)&&fin(f.art,5)&&Array.isArray(f.seatRing)&&(f.hexGap==null||Array.isArray(f.hexGap)&&f.hexGap.length<=6&&f.hexGap.every(g=>fin(g,3)||fin(g,4)))||fin(f.ring,3)&&fin(f.curtain,3)&&(fin(f.seat,4)||f.seatRing!=null))&&(f.type!=='bones'||fin(f.hang,4)&&f.hang[3]>=2&&f.hang[3]<=40))))return false
 if((m.features||[]).some(f=>f.type==='gallery'&&!(
    f.plan==='sunArena'&&f.w===44&&f.d===48&&f.h===14 ||
    ['nightGlass','rockWalk','jellyArc'].includes(f.plan)&&f.w===36&&f.d===18&&f.h===6)))return false
 if(m.tunnels!=null&&(!Array.isArray(m.tunnels)||m.tunnels.length>8||!m.tunnels.every(t=>t&&[t.x,t.z,t.w,t.d].every(Number.isInteger)&&Math.min(t.w,t.d)>=3&&Math.max(t.w,t.d)<=210)))return false
 if(m.moods!=null&&(m.moods.constructor!==Object||Object.entries(m.moods).some(([k,v])=>!/^-?\d+,-?\d+$/.test(k)||!['normal','sun','dark','fantasy','open','tunnel'].includes(v))))return false
 if(new Set(m.items.map(o=>o.id)).size!==m.items.length)return false
 if(m.hours!=null&&(!Number.isInteger(m.hours)||m.hours<0))return false
 if(m.kwh!=null&&(!Number.isFinite(m.kwh)||m.kwh<0))return false
 if(!m.items.every(o=>o&&Object.hasOwn(sizes,o.kind)&&o.rot>=0&&o.rot<=3&&[o.x,o.z,o.w,o.d,o.rot,o.id,o.tone].every(Number.isInteger)&&o.id>0&&o.id<m.seed&&o.w>=1&&o.w<=210&&o.d>=1&&o.d<=210&&o.tone>=0&&o.tone<=4&&Number.isFinite(o.h)&&o.h>=.35&&o.h<Math.max(m.ceiling,...Object.values(m.heights||{}))))return false
 return m.items.every(o=>{
  if(o.kind==='plant'&&(![0,1,2,3].includes(o.level)||![0,1,2,3].includes(o.rot)||![0,50,75,100,120].includes(o.speed)||!Number.isFinite(o.dirt)||o.dirt<0||o.dirt>100))return false
  if(o.kind==='pool'&&(!Number.isFinite(o.depth)||o.depth<1||o.depth>30||!Number.isFinite(o.shelf)||o.shelf<0||o.shelf>40||o.w<4||o.d<4||![0,1,2,3,4].includes(o.profile)))return false
  if(o.filter!=null&&(!Number.isInteger(o.filter)||!m.items.some(p=>p.id===o.filter&&p.kind==='plant')))return false
  if(o.via!=null&&(!Array.isArray(o.via)||o.via.length!==2||!o.via.every(n=>Number.isInteger(n)&&Math.abs(n)<=LIM)))return false
  if(o.cycle!=null&&![1,2,4].includes(o.cycle))return false
  if(o.bore!=null&&![0,1,2,3,4].includes(o.bore))return false
  if(o.quality!=null&&(!Number.isFinite(o.quality)||o.quality<0||o.quality>100))return false
  return !verify(m,o)
 })
}

export {liftAt,escalatorAt,FRONT,funFront,creekFrame,creekOutline,cafeSpots,headroom,deckLevel,gardenSpots,boneSpots,canFly,pack,unpack,featureSolids,featureHit,wallSide,backWalls,isTabletop,againstWall,levelAt,poolWindow,stairT,TUNNEL_SIDE,TUNNEL_H,tunnelTank,ceilAt,ceilFor,setRoomHeight,LIM,OUT,outside,key,clamp,edge,floorKeys,floorBounds,at,parseEdge,neighbors,getEdge,sides,wallMap,itemNames,sizes,newItem,occupied,part,rect,partition,verify,blueprint,pathCheck,cellPoint,canWalk,validateProject,viewFrom,isWater}
