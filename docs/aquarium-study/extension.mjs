// 試算用。既存のセーブ形式やシーンには登録しない。
// P07 の窓を作るとき、内壁と水の境界から同じ長方形領域を切り抜くための頂点列。
export const south={
  x:0,z:-74,r:18,low:-3.45,high:-.65,
  spans:[[60,78],[81,99],[102,120]],
  eye:[0,-2.38,-54],floor:-4,
  hall:{x:-29,z:-51,w:58,d:4},
  stairs:[-29,25].map(x=>({x,z:-61,w:4,d:10,depth:4,stair:{side:'n',len:10}})),
  elevators:[-24,20].map(x=>({x,z:-56,w:4,d:4}))
}
export function windowIndex(x,y,z){
  const g=south
  if(y<=g.low||y>=g.high||Math.abs(Math.hypot(x-g.x,z-g.z)-g.r)>.25)return -1
  const angle=Math.atan2(z-g.z,x-g.x)*180/Math.PI
  return g.spans.findIndex(([a,b])=>a<angle&&angle<b)
}
export function panelMesh(index,r=south.r,count=36){
  if(!Number.isInteger(count)||count<2||count>360||!(r>0))throw RangeError('segments or radius')
  const [a,b]=south.spans[index],vertices=[],indices=[]
  for(let i=0;i<=count;i++){
    const t=(a+(b-a)*i/count)*Math.PI/180
    for(const y of [south.low,south.high])vertices.push(south.x+r*Math.cos(t),y,south.z+r*Math.sin(t))
    const j=2*i
    if(i)indices.push(j-2,j-1,j,j,j-1,j+1)
  }
  return {vertices,indices}
}
// 空き容量は、既存の需要を取り除いた値を与える。経路が共有する幹線は同一 id で登録。
// 一つの展示に対する増設検討。優先順に配分するので大域最適化ではない。
export function allocate({group,demand,capacity,branches}){
  if(!group||!Number.isFinite(demand)||demand<0)throw RangeError('group or demand')
  const remaining=new Map(Object.entries(capacity))
  for(const cap of remaining.values())if(!Number.isFinite(cap)||cap<0)throw RangeError('capacity')
  let shortage=demand
  const details=branches.map(({supply,plant,edges,length,nominal,share=1,stop=false})=>{
    if(![length,nominal,share].every(x=>Number.isFinite(x)&&x>=0)||share>1)throw RangeError('invalid branch')
    const ids=[plant,...edges]
    const reason=supply!==group?'系統違い':stop?'停止':ids.some(id=>!remaining.has(id))?'未接続':''
    if(reason)return {plant,flow:0,reason}
    if(new Set(ids).size!==ids.length)throw RangeError('duplicate edge')
    const limit=nominal/(1+length*.0028)
    const flow=Math.min(shortage,demand*share,limit,...ids.map(id=>remaining.get(id)))
    for(const id of ids)remaining.set(id,remaining.get(id)-flow)
    shortage=Math.max(0,shortage-flow)
    return {plant,limit,flow,reason:flow?'':'流量なし'}
  })
  return {details,shortage,delivered:demand-shortage,remaining:Object.fromEntries(remaining)}
}
export function example(shared=false){
  const group='T22-sea'
  const branch=(plant,length,edge)=>({plant,supply:group,length,edges:[edge],share:.5,nominal:15000})
  return allocate({group,demand:16050.132208,capacity:{P113:12500,P114:12500,lineA:11980.83,lineB:11718.75},
   branches:[branch('P113',90,'lineA'),branch('P114',100,shared?'lineA':'lineB')]})
}
// 簡易流れ場。流れに逆らう魚の頭の向き、浮遊物、水草に同じ値を渡せる。
// u と v は水槽内の流下方向と横断方向を 0〜1 で表現。値はゲーム用。
export function river(u,v,time,habitat='run'){
  const bank=Math.max(0,Math.min(1,4*v*(1-v)))
  const speed=({riffle:.42,run:.22,pool:.055,pond:.008})[habitat]
  if(!Number.isFinite(speed))throw RangeError('habitat')
  const wake=Math.exp(-(((u-.61)/.11)**2+((v-.28)/.15)**2))
  const dx=speed*(.11+.89*bank)*(1-.89*wake)
  return [dx,speed*.11*Math.sin(time*1.2-7*u)*bank+dx*wake*.34]
}
