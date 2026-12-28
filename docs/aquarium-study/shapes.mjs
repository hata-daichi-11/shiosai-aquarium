// ローカル座標 m。+Y が上。plan と section、俯瞰と一人称で同じ頂点を共有。
const pi=Math.PI
function arc(a,b,r,s=r,c=0,n=96){
  return Array.from({length:n+1},(_,i)=>{
    const t=a+(b-a)*i/n
    return [c+r*Math.cos(t),s*Math.sin(t)]
  })
}
const ring=(a,b=a)=>arc(0,2*pi,a,b,0,192).slice(0,-1)
export const catalog={
  arena:{title:'円形ショープール',outline:ring(18),depth:10,area:pi*18**2},
  oval:{title:'楕円の浅槽',outline:ring(3.5,2),depth:.8,area:7*pi},
  annulus:{title:'環状回遊槽',outline:ring(15),holes:[ring(8)],depth:4,area:pi*(225-64)},
  capsule:{title:'両端を丸めた長槽',outline:[...arc(-pi/2,pi/2,8,8,12),...arc(pi/2,3*pi/2,8,8,-12)],depth:5,area:24*16+pi*64},
  column:{title:'独立円柱',outline:ring(2),depth:3,area:4*pi},
  gallery:{title:'弧を描く回廊',outline:[...arc(pi/4,pi*.75,14),...arc(pi*.75,pi/4,8)],depth:3,area:pi*(196-64)/4}
}
export const volume=p=>p.area*p.depth
// 正は水域内。ガラス・魚・身体の半径と余裕を引いた後の値で移動可否を判定。
export function clearance(p,x,z){
  function signed(points){
    let within=false,d=Infinity
    for(let i=0;i<points.length;i++){
      const [a,b]=points[i],[c,e]=points[(i+1)%points.length]
      if((b>z)!==(e>z)&&x<(c-a)*(z-b)/(e-b)+a)within=!within
      const u=c-a,v=e-b
      const t=Math.max(0,Math.min(1,((x-a)*u+(z-b)*v)/(u*u+v*v||1)))
      d=Math.min(d,Math.hypot(x-a-u*t,z-b-v*t))
    }
    return within?d:-d
  }
  return Math.min(signed(p.outline),...(p.holes||[]).map(h=>-signed(h)))
}
export function shell(T,p){
  const path=points=>points.map(([x,z])=>new T.Vector2(x,-z))
  const s=new T.Shape(path(p.outline))
  for(const hole of p.holes||[])s.holes.push(new T.Path(path(hole)))
  const geo=new T.ExtrudeGeometry(s,{depth:p.depth,bevelEnabled:false,steps:1})
  geo.rotateX(-Math.PI/2)
  return geo
}
// 断面が前に張り出すアクリル。頭上の張り出しは最大1.45m、始点は床上2.20m
export function canopy(T,length=7){
  const a=[]
  for(let i=0;i<=32;i++){
    const t=pi/2*i/32
    a.push([1.45*(1-Math.cos(t)),2.2+1.45*Math.sin(t)])
  }
  const profile=[[0,.32],...a],v=[],ix=[]
  for(const [z,y] of profile){
    const i=v.length/3
    v.push(-length/2,y,z,length/2,y,z)
    if(i>0)ix.push(i-2,i-1,i,i,i-1,i+1)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setIndex(ix);g.computeVertexNormals()
  return g
}
// 入口から見て左側の長窓・丸い舞台・曲がる回廊・見上げるクラゲ。実施設の仕様値ではない。
export const settings=[
 {key:'night',length:18,frontHeight:3.6,sill:.32,aisle:4.5,lights:[0x67ceff,0xffaf7e],spill:.08},
 {key:'arena',shape:'arena',seatRing:[19.6,25.5],rows:8,gap:[-1.96,-1.18],walkwayHeight:12},
 {key:'bend',shape:'gallery',walkRadius:6.5,railRadius:7.3,eye:1.62,turnDegrees:90},
 {key:'medusa',bay:7,bays:3,post:.42,walkDepth:4,glass:canopy}
]
