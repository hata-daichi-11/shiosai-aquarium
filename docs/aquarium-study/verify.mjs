import assert from 'node:assert/strict'
import {catalog,volume,shell,clearance,canopy} from './shapes.mjs'
import * as T from '../../three.js'
import {Pod,animalParts,poolGeom} from '../../fish/mammals.js'
import {makePool,TIME} from '../../fish/water.js'
import * as H from '../../hydro.js'
import * as L from '../../layout.js'
import {mola} from '../../fish/creatures.js'
import {makeFeatures,jellyNames,jellyStudy} from '../../fish/features.js'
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
 }));console.log('wall/frame/posts',hits);assert(hits.flat().every(n=>n===0))
}
let f=structuredClone(m.features.find(f=>f.plain));seats(f)
const parts=mola(),bounds=new T.Box3()
for(const {g} of parts){
  g.computeBoundingBox();bounds.union(g.boundingBox)
  for(const x of g.attributes.uv.array)assert(x>=0 && x<=1)
}
assert(Math.abs(bounds.max.x-bounds.min.x-1)<.00001)
for(const key of ['walrus','otter']){
  for(const {g} of animalParts(key))assert(g.attributes.position.array.every(Number.isFinite))
}
for(const shape of Object.values(catalog)){
  const g=shell(T,shape);assert(g.attributes.position.count>12)
  assert(g.attributes.position.array.every(Number.isFinite))
  g.dispose()
}
assert.equal(canopy(T).attributes.position.count,68)
assert(clearance(catalog.annulus,0,0)<0 && clearance(catalog.annulus,10,0)>1.9)
assert(clearance(catalog.gallery,0,11)>2.9)
assert.equal(Math.round(volume(catalog.capsule)),2925)
assert(L.validateProject(m))
assert(L.validateProject(L.unpack(JSON.parse(JSON.stringify(L.pack(m))))))
assert(L.validateProject(H.design('bluewhale')))
assert.equal(L.pathCheck(m).blocked,0)
assert(L.pathCheck(m).all.has('78,-91'))
assert(!L.featureHit(m,-22,-74,.225))
assert(L.featureHit(m,5.6,-98.45,.225))
assert.equal(Math.round(H.volume(m.items.find(o=>o.id===80))),10179)
for(const x of [45.5,112.5]){
  let base=0
  for(let i=0;i<=290;i++){
    const z=-63.5-i*.05
    assert(L.canWalk(m,x,z,.225,base));base=L.levelAt(m,x,z,base)
  }
  assert.equal(base,7)
}
for(let i=0;i<=1340;i++)assert(L.canWalk(m,45.5+i*.05,-78,.225,7))
for(let x=55;x<71;x+=.1)assert(L.canWalk(m,x,-77.5))
assert.equal(m.features.filter(f=>f.type==='cafe').length,3)
assert.equal(m.features.filter(f=>f.type==='works').length,2)
assert.equal(jellyNames.length,7)
for(const i of jellyNames.keys()){
  const specimen=jellyStudy(i)
  assert(specimen.children.length>0)
  for(const mesh of specimen.children){
    const g=mesh.geometry
    assert.equal(g.attributes.iC.getX(0),i)
    assert(g.attributes.position.array.every(Number.isFinite))
    g.dispose();mesh.material.dispose()
  }
}
for(const key of ['jellyArc','nightGlass','rockWalk','sunArena'])assert(L.validateProject(H.design(key)),key)

const copy=structuredClone(m)
H.connectAll(copy)
const network=H.report(copy)
console.log('automatic',network.ok,Array.from(network.links.values()).filter(l=>l.state!=='正常').map(l=>H.serial(copy,l.o)))
assert.equal(network.ok,37)
for(const key of ['orca','dolphin','penguin']){
 for(const fps of [15,30,60]){
  const o=m.items.find(o=>o.fish===key&&o.kind==='pool')
  const geo=poolGeom(o),root=new T.Group(),water=makePool(o)
  const pod=new Pod(key,1,geo,root,water.U)
  const j=pod.spl; const events=[]
  const emit=j.emit.bind(j); j.emit=(...args)=>{events.push(args[3]);emit(...args)}
  pod.p.set([(geo.box.min.x+geo.box.max.x)/2,1.3,(geo.box.min.z+geo.box.max.z)/2]);pod.st[0]=2;pod.th[0]=0;pod.vy[0]=1;pod.s[0]=1
  for(let t=0;t<fps*2;t++)pod.step(1/fps,t/fps)
  const contacts=events.filter(e=>e.type==='hit')
  assert(contacts.length>=1&&contacts.length<=3,key+' contact @'+fps)
  assert.equal(new Set(contacts.map(e=>e.weight)).size,contacts.length)
  for(let t=0;t<fps*4;t++)j.step(1/fps)
  assert(j.life.every(x=>x<=0)&&j.rings.every(o=>!o.m.visible))
  j.emit((geo.box.min.x+geo.box.max.x)/2,(geo.box.min.z+geo.box.max.z)/2,5,{type:"hit",fx:1,fz:0,vn:9,weight:1})
  assert(j.life.some(x=>x>0)&&j.drag.some(x=>x<0))
  for(let t=0;t<fps*3;t++){
   j.step(1/fps)
   for(let i=0;i<j.N;i++)if(j.life[i]>0)assert(j.gap(j.p[i*3],j.p[i*3+2])>=0)
  }
  pod.dispose();water.dispose()
 }
}
seed=42
const box={min:new T.Vector3(-99.9,.63,-203.9),max:new T.Vector3(99.9,20.78,-144.1)}
const geo={box,shelf:null,round:null,surf:20.87}, water=makePool({...H.pool(1),fish:'dolphin'}),root=new T.Group()
let pod=new Pod('bluewhale',3,geo,root,water.U)
let blows=0
const spray=pod.spl.emit.bind(pod.spl)
pod.spl.emit=(x,z,l,event)=>{if(event.type==='breath')blows++;spray(x,z,l,event)}
const hull=animalParts('bluewhale')[0].g.attributes
console.log('vertices',hull.position.count,'sizes',[...pod.size])
const stats=[0,0,0,0,0,0],counts=[0,0,0,0,0,0],sideMax=[],corner=[]
let hits=0,samples=0
function test(i,t){
 let a=pod.im.array,M=16*i,ph=pod.sw[3*i],A=pod.sw[3*i+2],bend=pod.sw[3*i+1],d=pod.d
 assert(Math.hypot(a[M],a[M+1],a[M+2])>30)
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


console.log('blows',blows); assert(blows>0);assert.equal(hits,0);assert.equal(counts[2],0);assert.equal(samples,5400);console.log('PASS')
import {windowIndex,panelMesh,example,allocate,river} from './extension.mjs'
assert.equal(windowIndex(0,-2.38,-56),1)
assert.equal(windowIndex(0,-.23,-56),-1)
assert.equal(windowIndex(0,-2.38,-92),-1)
for(let i=0;i<3;i++){
 const {vertices,indices}=panelMesh(i)
 assert.equal(indices.length,216)
 for(let k=0;k<vertices.length;k+=3)assert(Math.abs(Math.hypot(vertices[k],vertices[k+2]+74)-18)<1e-6)
}
assert.equal(example().shortage,0)
assert(Math.abs(example(true).shortage-4069.302208)<.001)
assert.equal(allocate({group:'fresh',demand:50,capacity:{x:90},branches:[
 {supply:'sea',plant:'x',edges:[],length:5,nominal:95}]}).delivered,0)
assert(river(.1,.5,0)[0]>river(.1,.05,0)[0])
console.log('PASS / windows, parallel pipes, isolation, stream')
