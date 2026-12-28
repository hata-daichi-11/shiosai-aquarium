import * as T from '../../three.js'
import {Pod,animalParts} from '../../fish/mammals.js'
import {makePool,TIME} from '../../fish/water.js'
import * as H from '../../hydro.js'
import * as L from '../../layout.js'
import {mola} from '../../fish/creatures.js'
import {makeFeatures} from '../../fish/features.js'
let seed=42
Math.random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
const ctx=new Proxy({getImageData(w,h){return {data:new Uint8Array(4)}},createImageData(w,h){return {data:new Uint8ClampedArray(4*w*h)}},createLinearGradient(){return this},createRadialGradient(){return this},measureText(){return {width:100}}},{get:(o,k)=>o[k]||(()=>{})})
globalThis.document={createElement(){let canvas={getContext:()=>ctx};ctx.canvas=canvas;return canvas}}
globalThis.Image=class{async decode(){}}
const m=H.design('world')
function seats(f){
 const objs=makeFeatures({features:[f]}).group.children[0].children
 const boxes=objs.map(obj=>new T.Box3().setFromObject(obj));console.log('boxes zmin',boxes.map(b=>b.min.z.toFixed(3)))
 const w=new T.Box3(new T.Vector3(-26,0,-99.103),new T.Vector3(26,18,-98.897))
 const hits=[w,boxes[4],boxes[5],boxes[6]].map(b=>objs.slice(0,3).map(o=>{
   let g=o.geometry, count=0,tri=new T.Triangle()
   for(let i=0;i<g.index.count;i+=3){tri.setFromAttributeAndIndices(g.attributes.position,...g.index.array.subarray(i,i+3)); if(b.intersectsTriangle(tri))count++}
   return count
 }));console.log('north wall, frame, left/right post triangles in seats/backs/strips',hits)
}
let f=structuredClone(m.features.find(f=>f.plain));seats(f)
let parts=mola();for(let {g}of parts){g.computeBoundingBox();console.log('mola',g.boundingBox.min.toArray(),g.boundingBox.max.toArray(),'U>1',Array.from(g.attributes.uv.array).filter((x,i)=>i%2===0&&x>1).length)}
seed=42
const box={min:new T.Vector3(-99.9,.63,-203.9),max:new T.Vector3(99.9,20.78,-144.1)}
const geo={box,shelf:null,round:null,surf:20.87}, water=makePool({...H.pool(1),fish:'dolphin'}),root=new T.Group()
let pod=new Pod('bluewhale',3,geo,root,water.U)
const hull=animalParts('bluewhale')[0].g.attributes
console.log('vertices',hull.position.count,'sizes',[...pod.size])
const stats=[0,0,0,0,0,0],counts=[0,0,0,0,0,0],sideMax=[],corner=[]
let hits=0,samples=0
function test(i,t){
 let a=pod.im.array,M=16*i,ph=pod.sw[3*i],A=pod.sw[3*i+2],bend=pod.sw[3*i+1],d=pod.d
 if(Math.hypot(a[M],a[M+1],a[M+2])<30)throw Error("scale")
 let v=hull.position.array, u=hull.aU.array, F=hull.aF.array
 let x0=1e4,x1=-1e4,y0=1e4,y1=-1e4,z0=1e4,z1=-1e4,mx=-1,mj=-1
 for(let j=0;j<u.length;j++){
   let x=v[3*j],y=v[3*j+1],z=v[3*j+2],f=j*4
   if(Math.abs(F[f])>.01){
     let ang=F[f]*.25*A*Math.sin(ph*.5+1.3),c=Math.cos(ang),s=Math.sin(ang),dy=y-F[f+2],dz=z-F[f+3]
     y=F[f+2]+c*dy-s*dz;z=F[f+3]+s*dy+c*dz
   }
   y+=Math.sin(ph-u[j]*d.wave)*d.amp*A*Math.max(0,d.env[0]+d.env[1]*u[j]+d.env[2]*u[j]*u[j])
   z+=bend*(u[j]-.5)**2*.45
   let X=a[M]*x+a[M+4]*y+a[M+8]*z+a[M+12],Y=a[M+1]*x+a[M+5]*y+a[M+9]*z+a[M+13],Z=a[M+2]*x+a[M+6]*y+a[M+10]*z+a[M+14]
   x0=Math.min(x0,X);x1=Math.max(x1,X);y0=Math.min(y0,Y);y1=Math.max(y1,Y);z0=Math.min(z0,Z);z1=Math.max(z1,Z)
   let dv=Math.max(-99.925-X,X-99.925,-203.925-Z,Z+144.075)
   if(dv>mx){mx=dv;mj=j}
 }
 const vals=[-99.925-x0,x1-99.925,.565-y0,y1-20.87,-203.925-z0,z1+144.075]
 for(let j=0;j<6;j++){if(vals[j]>0)counts[j]++;if(vals[j]>stats[j]){stats[j]=vals[j];sideMax[j]=[i,t,u[mj]]}}
 if(mx>0){hits++;if(corner.length<2)corner.push([i,t,mx,u[mj]])}
 samples++
}
for(let f=0;f<360*30;f++){
 TIME.value=f/30;pod.step(1/30,TIME.value)
 if((f+1)%6===0)for(let i=0;i<3;i++)test(i,(f+1)/30)
}
console.log({stats,counts,hits,corner,samples,sideMax})

