import * as Marine from './marine.js'
import {drawFun} from './fish/fun.js'
import {report} from './hydro.js'
import {SoftwareRenderer} from './soft.js'
import * as T from './three.js'
import * as L from './layout.js'
export {Museum}

const V=(x,y,z)=>new T.Vector3(x,y,z)
const half=Math.PI/2
const tau=Math.PI*2
const freshCanvas=(w,h)=>{let a=document.createElement('canvas');a.width=w;a.height=h;return a.getContext('2d')}
const std=(c,l=.7,m=.06)=>new T.MeshStandardMaterial({color:c,roughness:l,metalness:m})
const solid=c=>new T.MeshBasicMaterial({color:c})
function tex(c,repeat=0){
 let t=new T.CanvasTexture(c.canvas);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4
 if(repeat)t.wrapS=t.wrapT=T.RepeatWrapping
 return t
}
function texture(kind){
 let w=kind==='grid'?512:256,c=freshCanvas(w,w)
 if(kind==='grid'){
  c.fillStyle='#142536';c.fillRect(0,0,w,w)
  for(let n=0;n<8;n++){
   c.fillStyle=n%4?'#1d3346':'#284055'
   c.fillRect(n*w/8,0,1.55,w);c.fillRect(0,n*w/8,w,1.55)
   for(let j=0;j<8;j++){
    c.fillStyle=n%4||j%4?'#355367':'#52727c'
    c.fillRect(n*w/8,j*w/8,2.7,2.7)
   }
  }
  let g=tex(c,true);g.repeat.set(19,19);return new T.MeshBasicMaterial({map:g})
 }
 c.fillStyle='#f4f5f6';c.fillRect(0,0,w,w)
 let seed=317,rand=()=>{seed=seed*16807%2147483647;return seed/2147483647}
 for(let k=0;k<(kind==='wood'?1150:9100);k++){
  c.fillStyle=`rgba(12,20,32,${rand()*.12})`
  if(kind==='wood')c.fillRect(rand()*w,rand()*w,rand()*135,rand()*1.23)
  else c.fillRect(rand()*w,rand()*w,rand()*3,rand()*3)
 }
 if(kind==='tile'){
  c.strokeStyle='#969f9f';c.lineWidth=2.4;c.strokeRect(0,0,w,w);c.strokeStyle='#fff';c.lineWidth=.85;c.strokeRect(2,2,w-4,w-4)
 }
 let material=std(0xffffff,kind==='tile'?.54:.76);material.map=tex(c,true);return material
}
function panelMap(title,line,bg='#0d2939',letter='#c0fafb'){
 let c=freshCanvas(768,216)
 c.fillStyle=bg;c.fillRect(0,0,768,216);c.fillStyle=letter;c.font='600 68px sans-serif';c.textAlign='center'
 c.fillText(title,384,101,713);c.font='500 29px sans-serif';c.fillText(line,384,165,716)
 let mat=solid(0xffffff);mat.map=tex(c);return mat
}
function placard(m,o){
 const c=freshCanvas(512,1392)
 c.fillStyle='#0e293b';c.fillRect(0,0,512,1392)
 function line(text,y,size,col='#e3f9fb',weight=600){
  c.font=weight+' '+size+'px sans-serif';c.fillStyle=col;c.textAlign='left'
  c.fillText(text,30,y,452)
 }
 line('1F',140,103,'#8ef7e7')
 line('館内案内',239,67)
 line('F L O O R   G U I D E',295,28,'#a6cfdd',400)
 c.fillStyle='#1e4053';c.fillRect(24,366,464,472)
 const {l,t,r,b}=L.floorBounds(m),scale=Math.min(408/(r-l),412/(b-t))
 c.save();c.translate(256,602);c.scale(scale,scale);c.translate(-(l+r)/2,-(b+t)/2)
 c.fillStyle='#537283'
 for(let id of L.floorKeys(m))c.fillRect(...id.split(',').map(Number),1.025,1.025)
 for(let {d,x,z,type} of L.wallMap(m).values()){
  let a=d==='h'
  c.fillStyle=type==='door'?'#88ecd4':'#dcebf8';c.fillRect(x-.066,z-.066,a?1.13:.132,a?.132:1.13)
 }
 for(let item of m.items){
  c.fillStyle=L.isWater(item)?'#66eada':item.kind==='plant'?'#ffab62':item.kind==='stand'?'#33779c':'#acb8b5'
  c.fillRect(item.x+.055,item.z+.055,item.w-.11,item.d-.11)
 }
 c.beginPath();c.arc(o.x+.5,o.z+.5,11/scale,0,tau);c.fillStyle='#ffe077';c.fill()
 c.lineWidth=3/scale;c.strokeStyle='white';c.stroke();c.restore()
 line('●   現在地    You are here',920,32,'#ffdc90')
 line('■   水槽       Exhibit',983,32,'#82f4e0')
 c.fillStyle='#537283';c.fillRect(30,1120,450,3)
 line(m.name,1248,54)
 line('A Q U A R I U M',1317,29,'#a6cfdd',400)
 let mat=solid(0xffffff);mat.map=tex(c);return mat
}
function wallWash(){
 const c=freshCanvas(128,512)
 const fill=c.createLinearGradient(0,0,0,512)
 ;[[0,'#00112655'],[.035,'#c5eeff52'],[.16,'#68cdff1a'],[.44,'#587b9f08'],[.71,'#03152811'],[.94,'#020a1b80'],[.97,'#44c8fd44'],[1,'#00091815']].forEach(([y,color])=>fill.addColorStop(y,color))
 c.fillStyle=fill;c.fillRect(0,0,128,512)
 const mat=solid(0xffffff);mat.map=tex(c);mat.depthWrite=false;mat.transparent=true;return mat
}
function hallName(m){
 const c=freshCanvas(1536,288)
 c.font='500 118px serif';c.fillStyle='#d6eeff';c.textAlign='center'
 c.fillText(m.name.split('').join(' '),768,148,1390);c.font='400 37px sans-serif'
 c.fillStyle='#86dbc9';c.fillText('M  A  I  N      G  A  L  L  E  R  Y',768,229)
 const mat=solid(0xffffff);mat.map=tex(c);mat.depthWrite=false;mat.transparent=true;return mat
}
function clearGroup(group){
 const geo=new Set(),mat=new Set()
 group.traverse(m=>{if(m.geometry&&!m.geometry.userData.keep)geo.add(m.geometry);if(m.material&&!m.material.userData.keep)mat.add(m.material);if(m.isInstancedMesh)m.dispose()})
 for(let g of geo)g.dispose()
 for(let m of mat){m.map?.dispose();m.dispose()}
 group.clear()
}
function glassMat(){
 return new T.ShaderMaterial({
  transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
  vertexShader:`varying vec3 n,w,colorT;varying vec2 uvT;
  void main(){
    uvT=uv;
    vec4 p=instanceMatrix*vec4(position,1.);
    w=(modelMatrix*p).xyz;
    n=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal);
    colorT=instanceColor;
    gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
  }`,
  fragmentShader:`varying vec3 n,w,colorT;varying vec2 uvT;
  void main(){
   vec3 d=normalize(cameraPosition-w);
   float F=pow(1.-abs(dot(d,n)),2.);
   vec3 refl=reflect(-d,n);
   float streak=sin(refl.x*8.+refl.z*3.+w.x*.64+w.z*.37+w.y*.46);
   float rim=pow(abs(uvT.x-.5)*2.,14.)*.17+pow(abs(uvT.y-.5)*2.,14.)*.19;
   float spec=pow(max(streak,0.),45.);
   float grad=pow(uvT.y,1.65);
   vec3 col=colorT*(.42+.67*grad)+vec3(.12,.22,.26)*(F+spec+rim*1.8);
   col+=vec3(.05,.16,.18)*max(.0,refl.y);
   gl_FragColor=vec4(col,.28+.32*F+.16*spec+rim*.55);
   #include <colorspace_fragment>
  }`
 })
}
function leafGeom(){
 const positions=[],normals=[],indices=[],colors=[]
 for(let j=0;j<11;j++){
  let t=j/10,w=.12*(Math.sin(t*Math.PI)**.74)+.003
  for(let k=-1;k<=1;k++){
   positions.push(t,.56*Math.sin(t*2.55)-.08*t-Math.abs(k)*.034,k*w)
   let col=new T.Color(k===0?0x77b867:k===1?0x318759:0x409966);colors.push(col.r,col.g,col.b)
  }
  let i=j*3
  if(j)for(let k=0;k<2;k++)indices.push(i-3+k,i-2+k,i+k,i-2+k,i+1+k,i+k)
 }
 let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();return g
}
// スマホ・タブレット（指で操作する端末）では軽い設定で描く
const LITE=globalThis.shiosaiLite=matchMedia('(pointer:coarse)').matches
class Museum{
 constructor(canvas){
  this.canvas=canvas
  let opts={canvas,antialias:true,powerPreference:'high-performance',preserveDrawingBuffer:false,alpha:false}
  let context=null
  try{context=canvas.getContext('webgl2',opts)}catch{}
  this.renderer=context?new T.WebGLRenderer({...opts,context}):new SoftwareRenderer(canvas)
  this.renderer.shadowMap.enabled=true
  this.renderer.shadowMap.type=LITE?T.PCFShadowMap:T.PCFSoftShadowMap;this.renderer.shadowMap.autoUpdate=false
  this.scene=new T.Scene()
  this.scene.background=new T.Color('#132437')
  this.ortho=new T.OrthographicCamera(-20,20,15,-15,.1,320)
  this.eye=new T.PerspectiveCamera(71,1,.08,160)
  this.light=new T.HemisphereLight(0xe2f6ff,0xd4e3ef,1.85)
  this.sun=new T.DirectionalLight(0xfff7dc,2.1)
  this.sun.castShadow=true;this.sun.shadow.mapSize.set(LITE?1024:2048,LITE?1024:2048)
  Object.assign(this.sun.shadow.camera,{near:.1,far:160,left:-26,right:26,top:26,bottom:-26})
  this.sun.shadow.bias=-.0001;this.sun.shadow.normalBias=.028;this.sun.shadow.radius=2
  this.sun.position.set(-18,34,19)
  this.fill=new T.DirectionalLight(0x9bdcff,.55);this.fill.position.set(2,7,-7)
  this.core=new T.Group();this.top=new T.Group();this.inner=new T.Group();this.ghost=new T.Group();this.guides=new T.Group()
  this.scene.add(this.light,this.sun,this.fill,this.core,this.top,this.inner,this.guides,this.ghost)
  this.mats={wash:wallWash(),board:texture('grid'),tile:texture('tile'),stone:std(0xffffff),oak:texture('wood'),steel:std(0xffffff,.28,.41),lit:solid(0xffffff),glass:glassMat(),leaf:new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide})}
  this.shapes={cube:new T.BoxGeometry(1,1,1),sheet:new T.PlaneGeometry(1,1),pot:new T.CylinderGeometry(.5,.39,1,26),cyl:new T.CylinderGeometry(.5,.5,1,20),leaf:leafGeom(),ball:new T.SphereGeometry(.5,18,12),ring:new T.TorusGeometry(.5,.045,10,48)}
  Marine.prepare(this)
  for(let m of [...Object.values(this.mats),...Object.values(this.shapes)])m.userData.keep=true
  let plane=new T.Mesh(new T.PlaneGeometry(152,152),this.mats.board);plane.rotation.x=-half;plane.position.y=-.37;plane.receiveShadow=true;this.scene.add(plane)
  this.plane=plane
  this.arrow=new T.Group()
  let pointer=new T.Shape();pointer.moveTo(0,.58);pointer.lineTo(.32,-.34);pointer.lineTo(0,-.18);pointer.lineTo(-.32,-.34);pointer.closePath()
  let disk=new T.Mesh(new T.CircleGeometry(.61,60),solid(0x052e3e)),ring=new T.Mesh(new T.RingGeometry(.53,.59,60),solid(0x91ffe7)),p=new T.Mesh(new T.ShapeGeometry(pointer),solid(0x69ffdc))
  for(let [i,b] of [disk,ring,p].entries()){b.rotation.x=-half;b.position.y=.058+i*.015;this.arrow.add(b)}
  this.scene.add(this.arrow)
  this.ray=new T.Raycaster();this.yPlane=new T.Plane(V(0,1,0),0)
  this.screen=V(0,0,0);this.camera=this.ortho
  this.mode=false;this.bearing=.42;this.lift=.86;this.focus=V(0,0,0);this.span=34
 }
 resize(){
  this.width=this.canvas.clientWidth;this.height=this.canvas.clientHeight;this.aspect=this.width/this.height
  // 解像度：スマホは低めから始め、描くのが遅いときは自動で下げる（this.res）
  this.res??=LITE?1:1.25
  this.renderer.setPixelRatio(Math.min(this.res,Math.max(LITE?.55:1,devicePixelRatio),2200/Math.max(this.width,this.height)));this.renderer.setSize(this.width,this.height,false)
  this.eye.aspect=this.aspect;this.eye.updateProjectionMatrix()
 }
 // 館全体が画面に収まる幅（m）
 spanFor(m,aside=0){
  const {l,t,r,b}=L.floorBounds(m)
  let dx=(r-l+1),dz=(b-t+1),c=Math.abs(Math.cos(this.bearing)),s=Math.abs(Math.sin(this.bearing))
  let wide=(dx*c+dz*s),tall=(dz*c+dx*s)*Math.sin(this.lift)+4.3*Math.cos(this.lift)
  return Math.max(wide/(1-aside/this.width)*1.06,tall*this.aspect*(this.height<600?1.41:Math.max(dx,dz)>45?1.23:1.16))
 }
 fit(m,aside=0){
  const {l,t,r,b}=L.floorBounds(m)
  let dx=(r-l+1),dz=(b-t+1)
  this.span=this.spanFor(m,aside)
  this.focus.set((l+r)/2,.53,(t+b)/2)
  this.shift((aside/2),this.height*(Math.max(dx,dz)>45?.019:-.006))
 }
 shift(dx,dz){
  let a=this.span/this.width,c=Math.cos(this.bearing),s=Math.sin(this.bearing)
  this.focus.x+=a*(c*dx+s*dz/Math.sin(this.lift));this.focus.z+=a*(-s*dx+c*dz/Math.sin(this.lift))
 }
 setupCamera(walk,p){
  this.mode=walk;this.camera=walk?this.eye:this.ortho
  this.top.visible=!walk;this.inner.visible=walk
  this.arrow.visible=!walk&&!!p;this.ghost.visible=!walk;this.guides.visible=!walk;this.plane.visible=!walk
  if(p){this.arrow.position.set(p.x,.045,p.z);this.arrow.rotation.y=-p.yaw}
  if(walk){
   // 高く飛んでいるときは遠くまで描く
   {const far=p.fly||(p.eye||0)>8?700:160;if(this.eye.far!==far){this.eye.far=far;this.eye.updateProjectionMatrix()}}
   this.eye.position.set(p.x,p.eye||1.62,p.z);this.eye.rotation.order='YXZ';this.eye.rotation.set(p.pitch,-p.yaw,0)
  }else{
   let h=this.span/2/this.aspect,w=this.span/2
   Object.assign(this.ortho,{left:-w,right:w,top:h,bottom:-h})
   let radius=Math.cos(this.lift)*105
   this.ortho.position.copy(this.focus).add(V(Math.sin(this.bearing)*radius,Math.sin(this.lift)*105,Math.cos(this.bearing)*radius))
   this.ortho.lookAt(this.focus);this.ortho.updateProjectionMatrix()
  }
  this.camera.updateMatrixWorld()
 }
 draw(walk,p){
  this.setupCamera(walk,p)
  this.pipes.visible=!!this.showPipes
  this.time.value=performance.now()*.001
  this.light.intensity=(walk?1.62:1.89)*this.model.light
  this.sun.intensity=(walk?1.35:2.14)*this.model.light
  try{this.beforeRender?.(walk,p)}catch(e){console.warn('照明の切り替えを止めました',e);this.beforeRender=null}
  this.renderer.render(this.scene,this.camera)
 }
 locate(x,y){
  let b=this.canvas.getBoundingClientRect()
  this.ray.setFromCamera({x:(x-b.left)/b.width*2-1,y:1-(y-b.top)/b.height*2},this.camera)
  let q=this.ray.ray.intersectPlane(this.yPlane,V())
  return q?{x:q.x,z:q.z}:null
 }
 // 俯瞰でタップした所：見えている物（床・屋根・デッキ）に当てた点。上を向いた面だけを使う（壁の側面は飛ばす）
 surfaceAt(x,y){
  const floor=this.locate(x,y);if(!floor)return null
  this.ray.far=4000
  const hits=this.ray.intersectObjects([this.core,this.top,this.inner],true)
  for(const h of hits){if(!h.object.visible||!h.face)continue;const n=h.face.normal.clone().transformDirection(h.object.matrixWorld);if(n.y>.6)return {x:h.point.x,z:h.point.z,y:h.point.y}}
  return {...floor,y:0}
 }
 wallHit(x,y){
  const ray=this.ray.ray
  this.locate(x,y)
  const hit=V()
  let near=Infinity,ret=null
  for(let obj of this.wallBoxes){
   if(ray.intersectBox(obj.box,hit)){
    let dist=ray.origin.distanceToSquared(hit)
    if(dist<near){near=dist;ret=obj.point}
   }
  }
  return ret
 }
 pick(x,y){
  let floor=this.locate(x,y),near=Infinity,id=null
  for(let o of this.model.items){
   let b=new T.Box3(V(o.x+.04,.005,o.z+.04),V(o.x+o.w-.04,o.h,o.z+o.d-.04))
   let p=this.ray.ray.intersectBox(b,new T.Vector3())
   if(p&&this.ray.ray.origin.distanceTo(p)<near){near=this.ray.ray.origin.distanceTo(p);id=o.id}
  }
  return id
 }
 rebuild(m){
  this.model=m;this.net=report(m);this.hasWater=false;this.waterMaps=new Map()
  for(let g of [this.core,this.top,this.inner,this.pipes])clearGroup(g)
  this.renderer.shadowMap.needsUpdate=true
  this.packs=new Map()
  this.allMaterials=[]
  this.tiles(m);this.walls(m)
  let i=0
  for(let o of m.items){this.fixture(o,o.kind==='tank'?++i:0);Marine.feature(this,o)}
  this.lights(m);Marine.pipes(this);Marine.hall(this,m)
  for(let {a,group,mat,geo} of this.packs.values()){
   let mesh=new T.InstancedMesh(geo,mat,a.length)
   let transform=new T.Object3D()
   a.forEach(([x,y,z,w,h,d,rot,rx,rz,color],i)=>{
    transform.position.set(x,y,z);transform.rotation.set(rx,rot,rz,'YXZ');transform.scale.set(w,h,d);transform.updateMatrix()
    mesh.setMatrixAt(i,transform.matrix);mesh.setColorAt(i,new T.Color(color))
   })
   mesh.castShadow=group===this.core&&!mat.transparent&&!mat.isMeshBasicMaterial&&mat!==this.mats.tile;mesh.receiveShadow=true
   if(mat===this.mats.glass||mat===this.mats.clear)mesh.renderOrder=2
   group.add(mesh)
  }
  this.packs.clear()
 }
 put(x,y,z,w,h,d,color,mat='stone',group=this.core,rot=0,shape='cube',rx=0,rz=0){
  let label=group.id+':'+mat+':'+shape
  if(!this.packs.has(label))this.packs.set(label,{a:[],group,mat:this.mats[mat],geo:this.shapes[shape]})
  this.packs.get(label).a.push([x,y,z,w,h,d,rot,rx,rz,color])
 }
 graphic(mat,x,y,z,w,h,rot=0,group=this.core,rx=0){
  let mesh=new T.Mesh(this.shapes.sheet,mat);mesh.rotation.set(rx,rot,0,'YXZ');mesh.position.set(x,y,z);mesh.scale.set(w,h,1);group.add(mesh);return mesh
 }
 tiles(m){
  const colors={stone:0xcbd5db,sand:0xe4decd,slate:0x708294}
  const ta=L.floorKeys(m)
  const pits=new Set()
  for(let a of m.items)if(a.kind==='pool')for(let x=a.x;x<a.x+a.w;x++)for(let z=a.z;z<a.z+a.d;z++)pits.add(L.key(x,z))
  // 地下の観覧室へ下りる階段の吹き抜け
  for(const g of m.galleries||[])for(let x=g.x;x<g.x+g.w;x++)for(let z=g.z;z<g.z+g.d;z++)if(L.stairT(g,x+.5,z+.5)<=1)pits.add(L.key(x,z))
  // 床より下から立つ水槽（o.base）の下の床も抜く
  for(let a of m.items)if(a.base<0)for(let x=a.x;x<a.x+a.w;x++)for(let z=a.z;z<a.z+a.d;z++)pits.add(L.key(x,z))
  // 床に掘り下げた客席（f.sunk）：すり鉢の中の床は抜く（すり鉢の面は fish/features.js が描く）
  for(const f of m.features||[])if(f.sunk&&f.seatRing){const [cx,cz,,r1]=f.seatRing;for(let x=Math.floor(cx-r1);x<=cx+r1;x++)for(let z=Math.floor(cz-1);z<=cz+r1;z++)if(z+.5>=cz-.01&&Math.hypot(x+.5-cx,z+.5-cz)<=r1-.5)pits.add(L.key(x,z))}
  // 水の循環の展示のピット
  for(const f of m.features||[])if(f.type==='cycle')for(let x=f.x;x<f.x+f.w;x++)for(let z=f.z;z<f.z+(f.pit||4);z++)pits.add(L.key(x,z))
  const visible=ta.filter(k=>!pits.has(k))
  // 六角柱の水槽（hex 2）の上は屋根を抜く（空の下で飼育員が世話をする）。穴のふちは fish/features.js の帯がふさぐ
  const hexOpen=m.items.filter(o=>o.hex===2)
  const loft=k=>{const [x,z]=k.split(',').map(Number);return (m.backstage||[]).some(b=>x>=b.x&&x<b.x+b.w&&z>=b.z&&z<b.z+b.d)||hexOpen.some(o=>{const R=o.w/2,dx=x+.5-o.x-R,dz=z+.5-o.z,a=R*.8660254+.6;return dz>-.5&&dz<a&&Math.abs(dx*.8660254+dz*.5)<a&&Math.abs(dx*.8660254-dz*.5)<a})}
  for(let roof of [false,true]){
   // 部屋の照明：日差しの入る部屋は天井を開け（天窓は fish/world.js が描く）、床の色も部屋ごとに変える
   const mood=k=>this.rooms?.moodOf(k)||'normal'
   const hk=k=>this.rooms?.heightOf?.(k)??m.ceiling
   let todo=new Set((roof?ta:visible).filter(k=>!roof||mood(k)!=='sun'&&mood(k)!=='open'&&mood(k)!=='tunnel'&&!loft(k)))
   for(let id of todo){
    let [x,z]=id.split(',').map(Number),w=1
    while(todo.has(L.key(x+w,z))&&(roof?hk(id)===hk(L.key(x+w,z)):m.tiles[id]===m.tiles[L.key(x+w,z)]&&mood(id)===mood(L.key(x+w,z)))){todo.delete(L.key(x+w,z));w++}
    let shape='strip'+w
    if(!this.shapes[shape]){
     let g=this.shapes.cube.clone(),uv=g.attributes.uv
     for(let j=0;j<uv.count;j++)uv.setX(j,uv.getX(j)*w)
     g.userData.keep=true;this.shapes[shape]=g
    }
    const shade={dark:[0x2b3846,0x3a3229,0x25303c],fantasy:[0x262b4c,0x2e2a4a,0x1f2442]}[mood(id)]
    if(!roof)this.put(x+w/2,-.15,z+.5,w,.293,1,shade?shade[['stone','sand','slate'].indexOf(m.tiles[id])]:colors[m.tiles[id]],'tile',this.core,0,shape)
    else this.put(x+w/2,hk(id)+.04,z+.5,w,.076,1,0x202d3a,'tile',this.inner,0,shape)
   }
  }
  if(!ta.length)return
  let {l,r,t,b}=L.floorBounds(m),ratio=Math.min(72,2048/Math.max(r-l,b-t)),w=r-l,h=b-t
  let c=freshCanvas(Math.round(w*ratio),Math.round(h*ratio));c.scale(ratio,ratio);c.translate(-l,-t)
  const shadow=(x,z,w,d,a,blur,color='#001c33')=>{
   c.fillStyle=color;c.shadowColor=color;c.shadowBlur=blur*ratio;c.globalAlpha=a;c.fillRect(x,z,w,d)
  }
  for(let o of L.wallMap(m).values()){
   if(o.type==='door')continue
   let along=o.d==='h'
   shadow(o.x-.12,o.z-.12,along?1.24:.24,along?.24:1.24,.54,.46)
  }
  for(let o of m.items){
   if(L.isWater(o))shadow(o.x,o.z,o.w,o.d,.63,.79,'#21cdf9')
   shadow(o.x+.03,o.z+.025,o.w-.06,o.d-.05,.7,.41)
  }
  c.shadowBlur=0;c.globalAlpha=1;c.globalCompositeOperation='destination-in';c.beginPath()
  for(let id of visible)c.rect(...id.split(',').map(Number),1.01,1.01)
  c.fill()
  let mat=solid(0xffffff);mat.map=tex(c);mat.transparent=true;mat.depthWrite=false
  this.graphic(mat,(r+l)/2,.001,(t+b)/2,w,h,0,this.core,-half)
 }
 walls(m){
  let wm=L.wallMap(m),H=m.ceiling,room=0
  this.wallBoxes=[]
  // 壁の高さ：両側の部屋のうち、天井の高いほう
  const hk=k=>this.rooms?.heightOf?.(k)??m.ceiling
  for(let o of wm.values()){
   let {type,d,x,z}=o,a=d==='h',cx=x+(a?.5:0),cz=z+(a?0:.5)
   H=Math.max(...L.neighbors(d,x,z).filter(p=>L.at(m,...p)).map(p=>hk(L.key(...p))))
   let top=type==='door'?.66:type==='auto'?1.04:1.48
   let dx=a?.5:.163,dz=a?.163:.5
   this.wallBoxes.push({box:new T.Box3(V(cx-dx,-.08,cz-dz),V(cx+dx,top,cz+dz)),point:{x:cx,z:cz,wall:d}})
   let wood=type==='oak'||type==='auto'&&m.style==='oak',tone=wood?0x986b47:m.style==='stone'?0x9babb4:0x233a4b
   {const k=this.rooms?.wallMood(d,x,z);if(k==='dark')tone=wood?0x2c2017:0x0b121a;else if(k==='fantasy')tone=0x0a0d20;else if(k==='sun'&&!wood)tone=m.style==='stone'?0xd9d4c8:0xe9edf0}
   const line=(u,y,f,w,h,th,c,mat='stone',g=this.core)=>this.put(cx+(a?u:f),y,cz+(a?f:u),a?w:th,h,a?th:w,c,mat,g)
   // 屋外デッキ：外との境は低いガラスの手すり、外への出入口は手すりの切れ目だけ
   // アクリルトンネル：通路の両脇は水槽なので壁を描かない（歩けないのは同じ）
   if(type==='auto'&&this.rooms?.wallMood(d,x,z)==='tunnel')continue
   const open=this.rooms?.wallMood(d,x,z)==='open'
   if(open&&(type==='auto'||type==='door'&&L.neighbors(d,x,z).some(p=>!L.at(m,...p)))){
    if(type==='door'){line(0,.012,0,1,.018,.31,0x8a8f93,'steel');continue}
    line(0,.06,0,1.002,.12,.16,0x6f7a80,'stone')
    line(0,.6,0,1,.92,.02,0xffffff,'clear')
    line(0,1.08,0,1.01,.05,.07,0xd7e3e8,'steel')
    line(-.47,.56,0,.05,1.04,.05,0x8ea2ad,'steel')
    continue
   }
   if(type==='door'){
    let out=L.neighbors(d,x,z).some(p=>!L.at(m,...p))
    for(let side of [-1,1]){
     if(L.getEdge(m,d,x+(a?side:0),z+(a?0:side))==='door')continue
     for(let [g,height] of [[this.top,.63],[this.inner,2.72]]){
      line(.45*side,height*.5,0,.115,height,.27,0x09202c,'steel',g)
      line(.38*side,height*.5,0,.02,height,.255,0x8bf7ee,'lit',g)
     }
    }
    line(0,.012,0,1,.018,.31,0x4ac6b7,'steel')
    line(0,.025,0,1,.012,.052,0x8ffff6,'lit')
    line(0,(H+2.6)/2,0,1,H-2.6,.22,tone,'stone',this.inner)
    line(0,2.55,0,1,.1,.28,0x72ece1,'lit',this.inner)
    if(out){
     line(0,1.29,0,1,2.57,.035,0x32627a,'steel',this.inner)
     line(0,1.12,0,1,.03,.06,0xbdffff,'lit',this.inner)
     line(0,.9,0,.025,1.8,.056,0x182b38,'steel',this.inner)
    }
    if(L.getEdge(m,d,x-(a?1:0),z-(a?0:1))!=='door'){
     let span=1
     while(L.getEdge(m,d,x+(a?span:0),z+(a?0:span))==='door')span++
     let service=m.items.some(t=>t.kind==='plant'&&t.z+t.d<=z&&z-t.z-t.d<=4)&&a&&!out&&m.wing
     let label=out?'出入口':service?'機械室':'展示室  '+String(++room).padStart(2,'0')
     for(let sign of [-1,1])this.graphic(panelMap(label,out?'E N T R A N C E':service?'F I L T R A T I O N':'G A L L E R Y'),cx+(a?(span-1)/2:sign*.135),3.01,cz+(a?sign*.135:(span-1)/2),Math.min(1.54,span*.97),.398,(a?0:half)+(sign<0?Math.PI:0),this.inner)
    }
    continue
   }
   if(type==='glass'){
    line(0,.06,0,1.002,.12,.2,0x3b3f42,'steel')
    line(0,(H+.12)/2,0,1,H-.12,.03,0xffffff,'clear',this.inner)
    line(-.48,H/2,0,.05,H,.12,0x2f2620,'steel',this.inner)
    line(0,H-.05,0,1.004,.1,.16,0x2f2620,'steel',this.inner)
    continue
   }
   let low=type==='auto'?.93:1.36
   line(0,low*.5,0,1.002,low,.206,tone,wood?'oak':'stone')
   line(0,(low+H)/2,0,1.002,H-low,.206,tone,wood?'oak':'stone',this.inner)
   line(0,low+.046,0,1.01,.088,.248,0x738795,'steel',this.top)
   line(0,.078,0,1,.146,.24,0x1a2831,'steel')
   line(0,.168,0,1,.036,.231,wood?0xffd69a:0x94e4f5,'lit')
   line(0,H-.15,0,1,.072,.26,0xcbf4ff,'lit',this.inner)
   for(let s of [-1,1]){
    if(!L.at(m,cx+(a?0:s*.44),cz+(a?s*.44:0)))continue
    let f=(wood?.15:.105)*s
    this.put(cx+(a?0:f),H/2,cz+(a?f:0),1.001,H,1,0xffffff,'wash',this.inner,(a?0:half)+(s<0?Math.PI:0),'sheet')
   }
   if(wood)for(let i=0;i<7;i++){
    let u=i/7-.425
    for(let side of [-1,1]){
     line(u,low*.5+.08,side*.125,.072,low-.16,.044,0xd4a171,'oak')
     line(u,(H+low)/2-.07,side*.125,.072,H-low-.14,.044,0xd4a171,'oak',this.inner)
    }
   }else line(-.475,H/2,0,.019,H,.208,0x112431,'steel',this.inner)
  }
 }
 lights(m){
  let H=m.ceiling
  const hk=k=>this.rooms?.heightOf?.(k)??m.ceiling
  let main=m.items.filter(i=>m.ceiling<8&&!m.heights&&i.kind==='tank'&&i.w>=6).sort((a,b)=>b.w-a.w)[0]
  if(main&&H-main.h>=1){
   let line=main.z
   while(line>main.z-3&&!L.getEdge(m,'h',main.x+Math.floor(main.w/2),line))line--
   let valid=true
   for(let x=main.x;x<main.x+main.w;x++)if(L.getEdge(m,'h',x,line)!=='auto')valid=false
   if(valid)this.graphic(hallName(m),main.x+main.w/2,H-.625,line+.167,4.22,.746,0,this.inner)
  }
  for(let id of L.floorKeys(m)){
   let [x,z]=id.split(',').map(Number)
   if((this.rooms?.moodOf(id)||'normal')!=='normal')continue
   H=hk(id)
   if(H<8&&z%4===0){
    this.put(x+.5,H-.085,z+.5,1.005,.14,.2,0x121920,'steel',this.inner)
    this.put(x+.5,H-.158,z+.5,.993,.016,.056,0xecfbff,'lit',this.inner)
   }
   if(H<8&&x%3===0&&Math.abs(z%4)===2){
    this.put(x+.5,H-.026,z+.5,.31,.065,.31,0x031527,'steel',this.inner,0,'cyl')
    this.put(x+.5,H-.072,z+.5,.195,.036,.195,0xfff1d2,'lit',this.inner,0,'cyl')
   }
  }
 }
 fixture(o,n){
  let {x,z,w,d,h,kind}=o,X=x+w/2,Z=z+d/2
  const box=(dx,y,dz,width,height,depth,color,mat='stone',shape='cube',rot=0,rx=0,rz=0)=>this.put(X+dx,y,Z+dz,width,height,depth,color,mat,this.core,rot,shape,rx,rz)
  if(kind==='tank'&&o.tube!=null){
   // 水槽の下を通り抜けるトンネル：台は管の両側だけ、ガラスは管の所を切り抜く（管の上の部分は残す）
   let tint=[0x3dcedf,0x38dac2,0x68a9f0,0xc4e2ed][o.tone],f=Math.min(.49,h*.28),R=2.75,c=o.tube-X,gm=this.mats.tankglass?'tankglass':'glass'
   const segs=[[-w/2,c-R],[c+R,w/2]]
   for(const [a,b] of segs){const ww=b-a,cx=(a+b)/2
    box(cx,.072,0,ww-.15,.14,d-.15,0x112731,'steel');box(cx,(f+.17)/2,0,ww-.068,f-.17,d-.068,0x183346,'steel');box(cx,f+.018,0,ww-.095,.044,d-.095,rim(),'steel')
    for(const s of [-1,1])box(cx,(h+f)/2,s*(d/2-.057),ww,h-f,.03,tint,gm)
   }
   function rim(){return 0xb6dce1}
   const top=.2+R+.05
   for(const s of [-1,1])box(c,(h+top)/2,s*(d/2-.057),2*R,h-top,.03,tint,gm)
   for(const s of [-1,1])box(s*(w/2-.057),(h+f)/2,0,.03,h-f,d-.114,tint,gm)
   for(let s of [-1,1])for(let k of [-1,1])box((w/2-.072)*s,(h+f)/2,(d/2-.072)*k,.056,h-f,.056,0x6d9ba7,'steel')
   for(let s of [-1,1]){box(0,h-.03,s*(d/2-.074),w-.083,.052,.06,0xb6dce1,'steel');box(s*(w/2-.074),h-.03,0,.06,.052,d-.085,0xb6dce1,'steel')}
   // トンネルの入口の額縁と、上の案内
   for(const s of [-1,1]){box(c,top+.12,s*(d/2-.04),2*R+.3,.24,.12,0x1b2f3c,'steel');box(c,top+.02,s*(d/2+.03),2*R,.03,.04,0x7fe9ff,'lit')}
  }else if(kind==='tank'&&o.hex){
   // 六角柱の水槽：壁から部屋に出ている半分の3面がガラス。角に細い柱、上と下に縁（台とふたは fish/features.js）
   const tint=[0x3dcedf,0x38dac2,0x68a9f0,0xc4e2ed,0x9aa36a][o.tone],B=o.base||0,R=w/2,a=R*.8660254,f=Math.min(.49,h*.28),gm=this.mats.tankglass?'tankglass':'glass',Z=o.hex===2?-d/2:0
   for(const th of [Math.PI/6,Math.PI/2,Math.PI*5/6]){
    const fx=Math.cos(th)*(a-.05),fz=Z+Math.sin(th)*(a-.05),rot=-(th+Math.PI/2)
    box(fx,B+(h+f)/2,fz,R-.06,h-f,.03,tint,gm,'cube',rot)
    for(const y of [B+f+.05,B+h-.03])box(fx,y,fz,R,.07,.08,0x0d0f12,'steel','cube',rot)
   }
   for(const th of [0,Math.PI/3,Math.PI*2/3,Math.PI])box(Math.cos(th)*(R-.04),B+(h+f)/2,Z+Math.sin(th)*(R-.04),.07,h-f,.07,0x0d0f12,'steel')
  }else if(kind==='tank'){
   let tint=[0x3dcedf,0x38dac2,0x68a9f0,0xc4e2ed][o.tone]
   let f=Math.min(.49,h*.28),rim=0xb6dce1
   box(0,.072,0,w-.15,.14,d-.15,0x112731,'steel')
   box(0,.16,0,w-.11,.048,d-.11,tint,'lit')
   box(0,(f+.17)/2,0,w-.068,f-.17,d-.068,0x183346,'steel')
   box(0,f+.018,0,w-.095,.044,d-.095,rim,'steel')
   box(0,f+.05,0,w-.155,.046,d-.155,tint,'tile')
   box(0,(h+f)/2,0,w-.114,h-f,d-.114,tint,this.mats.tankglass?'tankglass':'glass')
   for(let s of [-1,1]){
    for(let k of [-1,1]){
     box((w/2-.07)*s,(h+f)/2,(d/2-.07)*k,.029,h-f,.029,0xaeedf5,'lit')
     box((w/2-.072)*s,(h+f)/2,(d/2-.072)*k,.056,h-f,.056,0x6d9ba7,'steel')
    }
    for(let y of [f+.092,h-.03]){
     box(0,y,s*(d/2-.074),w-.083,.052,.06,rim,'steel')
     box(s*(w/2-.074),y,0,.06,.052,d-.085,rim,'steel')
    }
    box(0,h-.009,s*(d/2-.074),w-.13,.021,.041,0xbefbfc,'lit')
    box(s*(w/2-.074),h-.009,0,.041,.021,d-.13,0xbefbfc,'lit')
    let plaque=panelMap('TANK   '+String(n).padStart(2,'0'),`${w} m   ×   ${d} m   ×   ${h.toFixed(1)} m`)
    this.graphic(plaque,X,f*.575+.052,Z+s*(d/2-.03),Math.min(.8,w*.81),Math.min(f*.47,.235),s>0?0:Math.PI)
   }
  }
  if(kind==='couple'||kind==='photo'||kind==='gacha'){drawFun(this,o);return}
  if(kind==='tree'){
   box(0,.33,0,.77,.66,.77,0xecede3,'stone','pot')
   box(0,.66,0,.706,.025,.706,0x3d3832,'stone','cyl')
   for(let i=0;i<6;i++){
    let a=i*2.4+o.id,dx=.18*Math.cos(a),dz=.18*Math.sin(a),y=1.18+Math.sin(i*12.2+o.id)*.38
    box(dx,.64+y*.5,dz,.039,y,.039,0x655533,'oak','cyl')
    for(let j=0;j<5;j++)box(dx,.56+y-j*.13,dz,.58+.16*Math.cos(i+j),.59,.75,0xffffff,'leaf','leaf',a+j*2.74,0,.4-j*.17)
   }
  }
  if(kind==='bench'||kind==='counter'){
   let rot=w<d,lg=Math.max(w,d),size=kind==='bench'?.66:.89
   const slab=(u,y,f,a,b,c,col,mat)=>box(rot?f:u,y,rot?u:f,rot?c:a,b,rot?a:c,col,mat)
   for(let s of [-1,1])slab(s*(lg/2-.31),.2,0,.12,.4,size-.1,0x122330,'steel')
   if(kind==='counter'){
    slab(0,.49,0,lg-.24,.96,.71,0xbb885b,'oak')
    for(let j=0;j<32;j++)slab((j-15.5)*(lg-.29)/32,.52,0,.035,.93,.74,0x89562d,'oak')
    slab(0,1,0,lg-.09,.12,.9,0xe1e4de,'stone')
   }else for(let j=0;j<5;j++)slab(0,.413,(j-2)*.135,lg-.09,.108,.118,0xdba067,'oak')
  }
  if(kind==='sign'){
   let sideways=o.rot%2===1
   const board=(y,w,h,depth,tone,mat)=>box(0,y,0,sideways?depth:w,h,sideways?w:depth,tone,mat)
   board(.06,.64,.12,.35,0x192232,'steel')
   board(.94,.48,1.77,.125,0x193141,'steel')
   board(1.83,.49,.047,.135,0x87fff5,'lit')
   const mat=placard(this.model,o)
   for(let sign of [-1,1]){
    this.graphic(mat,X+(sideways?sign*.065:0),1.15,Z+(sideways?0:sign*.065),.454,1.244,(sideways?half:0)+(sign>0?0:Math.PI))
   }
  }
 }
 highlight(o,color,fill=.16){
  let h=o.h||.04,geo=new T.BoxGeometry(o.w,h,o.d)
  let mat=new T.MeshBasicMaterial({color,opacity:fill,transparent:true,depthWrite:false})
  let cube=new T.Mesh(geo,mat);cube.position.set(o.x+o.w/2,h/2+.018,o.z+o.d/2)
  let lines=new T.LineSegments(new T.EdgesGeometry(geo),new T.LineBasicMaterial({color,transparent:true,depthTest:false}))
  lines.renderOrder=9;cube.renderOrder=7;lines.position.copy(cube.position);this.ghost.add(cube,lines)
 }
 eraseGuide(){clearGroup(this.ghost)}
 route(check,show){
  clearGroup(this.guides)
  if(!show)return
  let path=new Set()
  for(let end of check.goals.values())while(end){path.add(end);end=check.prev[end]}
  for(let [cells,col,alpha] of [[check.reached,0x48d7bb,.19],[path,0x02d9b6,.68],[[...check.all].filter(k=>!check.reached.has(k)),0xff5443,.73]]){
   let g=this.shapes.sheet,mat=solid(col);mat.transparent=true;mat.opacity=alpha;mat.depthWrite=false
   let im=new T.InstancedMesh(g,mat,cells.size||cells.length||0),i=0
   for(let k of cells){
    let [x,z]=L.cellPoint(k),t=new T.Object3D()
    t.position.set(x,alpha>.6?.032:.023,z);t.rotation.x=-half;t.scale.setScalar(alpha>.6?.85:.983);t.updateMatrix();im.setMatrixAt(i++,t.matrix)
   }
   im.renderOrder=3;this.guides.add(im)
  }
 }
}
