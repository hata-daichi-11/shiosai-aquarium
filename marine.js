import * as T from './three.js'
import * as L from './layout.js'
import * as H from './hydro.js'
const PI=Math.PI,half=PI/2
const canvas=(w,h)=>{let e=document.createElement('canvas');e.width=w;e.height=h;return e.getContext('2d')}
const basic=(c,props={})=>{
 let tex=new T.CanvasTexture(c.canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
 return new T.MeshBasicMaterial({map:tex,...props})
}
const bay=new Image()
bay.src=new URL('./bay.jpg',import.meta.url).href
// 写真の読み込みを待つ（モジュールの最上位で await すると、iPhone の Safari で読み込み順が崩れる）
export const ready=bay.decode().catch(()=>{})
function poolTexture(){
 const c=canvas(1024,1024)
 c.fillStyle='#008ac7';c.fillRect(0,0,1024,1024)
 if(bay.naturalWidth){
  for(let x=0;x<2;x++)for(let z=0;z<2;z++){
   c.save();c.translate(x*1024,z*1024);c.scale(x?-1:1,z?-1:1)
   c.drawImage(bay,318,675,1000,264,0,0,512,512);c.restore()
  }
 }
 return c
}
let photo=null
const waterPhoto={get canvas(){return (photo||=poolTexture()).canvas}}
function water(s,o,w,d){
 const key=o.tone+'-'+Math.round(H.qFor(o))+'-'+(o.kind==='tank'?'t':'p')
 if(s.waterMaps.has(key))return s.waterMaps.get(key)
 const c=canvas(1024,1024),p=H.qFor(o),tone=['#018fc5','#03bbaf','#0849ae','#5fbbcc'][o.tone]
 c.drawImage(waterPhoto.canvas,0,0)
 c.globalAlpha=.43;c.fillStyle=tone;c.fillRect(0,0,1024,1024)
 let seed=37,rand=()=>((seed=seed*16807%2147483647)/2147483647)
 c.globalCompositeOperation='screen'
 c.fillStyle='#dbffff'
 for(let i=0;i<5400;i++){
  let u=rand(),v=rand(),n=.8+Math.sin(7*u+v)*.52
  c.globalAlpha=rand()**4*n*.61
  c.fillRect(u*1024,v*1024,1+rand()*8,.5+rand()*2)
 }
 c.globalCompositeOperation='source-over'
 c.globalAlpha=Math.min(.87,(100-p)*.009);c.fillStyle='#516856';c.fillRect(0,0,1024,1024)
 c.globalAlpha=1
 for(let j=0;j<4;j++){
  let g=c.createLinearGradient(0,0,0,60);g.addColorStop(0,'#002744ac');g.addColorStop(1,'#00386100')
  c.fillStyle=g;c.fillRect(0,0,1024,60);c.translate(1024,0);c.rotate(half)
 }
 const mat=basic(c,{transparent:true,opacity:.88,depthWrite:false})
 mat.userData.water=true
 mat.onBeforeCompile=shader=>{
  shader.uniforms.seaTime=s.time
  shader.fragmentShader='uniform float seaTime;\n'+shader.fragmentShader.replace('#include <map_fragment>',[
   'vec2 coord=vMapUv;',
   'float w1 = sin(coord.x*83.0+coord.y*58.0+seaTime*1.6);',
   'float w2 = sin(coord.y*154.0+coord.x*39.0-seaTime*1.27);',
   'float w3 = sin(coord.x*189.0-coord.y*106.0+seaTime*1.32);',
   'vec2 drift=vec2(w2+w1,w1+w3)*0.0021;',
   'vec4 surface=texture2D(map,coord+drift);',
   'float glint = pow(clamp((w1+w2+w3)*.16+.50,0.0,1.0),15.0);',
   'surface.rgb+=vec3(.62,.85,1.0)*glint;',
   'diffuseColor*=surface;'
  ].join('\n'))
 }
 s.waterMaps.set(key,mat)
 s.hasWater=true
 return mat
}
export function prepare(s){
 s.time={value:0};s.pipes=new T.Group();s.scene.add(s.pipes)
 s.shapes.ball=new T.SphereGeometry(.5,14,8)
 s.shapes.tube=new T.CylinderGeometry(.5,.5,1,9)
 s.shapes.loop=new T.TorusGeometry(.44,.06,7,20)
 s.mats.clear=new T.MeshBasicMaterial({color:0x89cddc,transparent:true,opacity:.13,depthWrite:false})
 s.mats.screen=new T.MeshBasicMaterial({color:0xffffff})
}
function markings(title,sub,fill='#102f43',ink='#e8feff'){
 let c=canvas(800,200);c.fillStyle=fill;c.fillRect(0,0,800,200)
 c.fillStyle=ink;c.font='bold 71px sans-serif';c.textAlign='center';c.fillText(title,400,92,748)
 c.font='500 37px sans-serif';c.fillText(sub,400,165,766)
 return basic(c)
}
function project(s,o){
 let turn=o.rot*half,side=o.rot%2===1,W=side?o.d:o.w,D=side?o.w:o.d
 let C=Math.cos(turn),S=Math.sin(turn)
 const pos=(x,z)=>[o.x+o.w/2+x*C+z*S,o.z+o.d/2+z*C-x*S]
 const box=(x,y,z,w,h,d,col,mat='stone',shape='cube',rx=0,rz=0)=>{
  let [a,b]=pos(x,z)
  s.put(a,y,b,w,h,d,col,mat,s.core,turn,shape,rx,rz)
 }
 const sign=(text,x,y,z,w,h,rot=0)=>{let [a,b]=pos(x,z);s.graphic(text,a,y,b,w,h,rot+turn)}
 return {box,pos,W,D,sign}
}
function dial(node){
 const c=canvas(256,256)
 c.fillStyle='#f7f7e9';c.beginPath();c.arc(128,128,125,0,2*PI);c.fill()
 c.translate(128,128)
 c.lineWidth=11
 for(let [fr,to,col] of [[.8,1.15,'#c2cccf'],[1.15,1.92,'#21b89a'],[1.92,2.22,'#dd6142']]){
  c.strokeStyle=col;c.beginPath();c.arc(0,0,101,fr*PI,to*PI);c.stroke()
 }
 for(let i=0;i<=30;i++){
  c.save();c.rotate((.8+i*1.4/30)*PI)
  c.fillStyle='#243440';c.fillRect(i%5?88:74,-2,i%5?8:22,i%5?2:5);c.restore()
 }
 c.fillStyle='#14364b';c.font='bold 25px sans-serif';c.textAlign='center';c.fillText('FLOW',0,55)
 c.font='bold 24px sans-serif';c.fillText(Math.round(node.out/node.rated*100)+'%',0,86)
 c.rotate(PI*(.8+Math.min(1,node.out/node.rated/1.2)*1.4))
 c.fillStyle='#ca4429';c.fillRect(-16,-4,105,8)
 c.fillStyle='#152738';c.beginPath();c.arc(0,0,11,0,2*PI);c.fill()
 return basic(c,{alphaTest:.2})
}
function steelworks(s,o){
 const {W,D,box,sign}=project(s,o),h=o.h,n=[1,2,3,4][o.level]
 let r=Math.min(.93,(W-.45)/n*.42,D*.227),height=h-.51
 const steel=0xb5d2dc,body=[0x5a666c,0x4f6656,0x56625a,0x3e4a50][o.level]
 const tube=(x,y,z,L,diam,col,dir)=>box(x,y,z,diam,L,diam,col,'steel','cyl',dir==='z'?half:0,dir==='x'?half:0)
 const node=s.net.nodes.get(o.id),meter=dial(node)
 box(0,.084,0,W-.085,.165,D-.07,0x354854,'steel')
 box(0,.18,0,W-.16,.04,D-.18,0xa8b6bc,'steel')
 for(let a of [-1,1]){
  let col=a>0?0x8d969b:0xa9b2b6,z=D*.5-(a>0?.25:.54)
  tube(0,.48,z,W-.43,.155,col,'x')
  tube(W*.43*a,.33,z,.66,.155,col,'y')
  for(let j=-1;j<=1;j++)tube(j*W*.31,.48,z,.055,.215,steel,'x')
 }
 for(let i=0;i<n;i++){
  let x=(i-(n-1)*.5)*(W-.22)/n,z=-D*.126
  tube(x,.31,z,.25,r*1.8,0x1d3747,'y')
  tube(x,height*.5+.31,z,height-.22,r*2,body,'y')
  box(x,height+.16,z,r*2,r*.78,r*2,body,'steel','ball')
  for(let y of [.36,.49,height*.54+.31,height+.08]){
   tube(x,y,z,.068,r*2+.055,steel,'y')
  }
  tube(x,height+.43,z,.19,.31,steel,'y')
  tube(x,height+.52,z,.55,.102,0x2d4051,'x')
  let side=x===0?1:Math.sign(x)
  tube(x-.19*side,.98,z+r+.14,r*.68,.12,0x8d969b,'z')
  tube(x-.19*side,.72,z+r+.39,.57,.12,0x8d969b,'y')
  tube(x-.19*side,.48,(z+r+.39+D*.5-.25)*.5,Math.max(.13,Math.abs(D*.5-.25-z-r-.39)),.133,0x8d969b,'z')
  for(let y of [.58,.87])tube(x-.19*side,y,z+r+.39,.069,.158,steel,'y')
  box(x-.19*side,.98,z+r+.39,.15,.15,.15,steel,'steel','ball')
  let yy=.57*height+.39
  tube(x,yy,z+r+.012,.118,.285,0x24323d,'z')
  tube(x,yy,z+r+.078,.025,.22,0xfaf9ec,'z')
  sign(meter,x,yy,z+r+.094,.223,.223)
  const tag=markings('FILTER   '+String(i+1).padStart(2,'0'),H.serial(s.model,o)+'   /   '+(node.out?'ONLINE':'IDLE'),'#153548','#e6f7f8')
  sign(tag,x,yy+.289,z+r+.009,Math.min(r, .61),.16)
  for(let k=0;k<7;k++){
   let ang=(k-3)*.46
   box(x+Math.sin(ang)*(r+.023),height*.54+.31,z+Math.cos(ang)*(r+.023),.054,.047,.054,0xd6e9ed,'steel','ball')
  }
  box(x-.19*side,1.03,z+r+.48,.32,.32,.32,0x8a3a32,'steel','loop')
  box(x-.19*side,1.03,z+r+.48,.26,.04,.035,0xc5413d,'steel')
  box(x-.19*side,1.03,z+r+.48,.04,.26,.035,0xc5413d,'steel')
  tube(x-.19*side,1.03,z+r+.449,.155,.074,steel,'z')
  if(o.level>0){
   let u=x+.38*side,front=D*.305
   tube(u,.668,front,.48,.32,0x135280,'z')
   for(let j=0;j<5;j++)tube(u,.668,front+j*.064-.11,.024,.35,steel,'z')
   tube(u,.668,front+.26,.06,.276,0x1b3746,'z')
   box(u,.38,front,.27,.35,.34,0x263c44,'steel')
  }
 }
 if(o.level>0){
  const u=-D*.42
  tube(0,h-.135,u,W-.45,.235,0xb7cfd8,'x')
  for(let side of [-1,1]){
   let x=side*(W*.5-.32)
   tube(x,h*.5,u,h-.23,.146,side>0?0x00d3c7:0xef9144,'y')
   for(let y=.56;y<h-.3;y+=.65)tube(x,y,u,.079,.238,steel,'y')
   box(x,h-.135,u,.225,.23,.225,steel,'steel','ball')
  }
  for(let i=-1;i<=1;i++)tube(i*W*.275,h-.135,u,.09,.294,0x1c415b,'x')
  box(0,h-.135,u+.119,.64,.18,.023,0x5588fb,'lit')
  sign(markings('UV','UNIT'),0,h-.12,u+.135,.49,.16)
 }
 const width=Math.min(W*.41,1.5),X=-W*.38+width*.32
 box(X,.72,D*.444,.086,1.2,.08,steel,'steel')
 box(X,1.28,D*.443,width,.5,.125,0x0c2531,'steel')
 box(X,1.481,D*.443+.067,width*.84,.034,.02,node.out>0?0x5affc1:0xff806d,'lit')
 sign(markings(H.serial(s.model,o)+'   '+H.dec(node.out)+' m³/h',node.out?'C I R C U L A T I O N':'S T A N D B Y'),X,1.25,D*.443+.07,width*.98,width*.22)
}
function seats(s,o){
 const {box,W,D}=project(s,o)
 const cols=Math.max(3,Math.floor((W-1.4)/.62))
 for(let row=0;row<5;row++){
  let y=.32*(row+1),z=-D/2+.5+row
  box(0,y/2,z,W-.045,y,.994,0x647783)
  box(0,y+.016,z-.462,W-.07,.033,.057,0xfed985,'lit')
  for(let i=0;i<cols;i++){
   let x=((i+.5)/cols-.5)*(W-1.1)
   if(Math.abs(x)<.49)continue
   let color=[0x246381,0x2877a2,0x3394b7,0x3c96b7,0x1f5878][row]
   box(x,y+.18,z,.155,.38,.245,0x263b49,'steel')
   box(x,y+.376,z,.51,.088,.426,color)
   box(x,y+.637,z+.2,.515,.5,.104,color,'stone','cube',.12)
  }
  for(let side of [-1,1]){
   box(side*(W/2-.091),y+.45,z,.051,.92,.058,0xbad6de,'steel')
   box(side*(W/2-.091),y+.89,z,.062,.068,1.062,0xafcbd3,'steel','cube',-.314)
  }
 }
 box(0,2.38,D*.5-.09,W-.1,.06,.068,0xbfe3ea,'steel')
 for(let j=-4;j<=4;j++)box(j*(W-.23)/8,1.98,D*.5-.09,.05,.77,.05,0x9fb6bf,'steel')
}
// 丸いプール：床の四隅をふさぐ板、ふちの石、低いアクリルの柵、足もとの明かり
function roundShell(s,o){
 const R=o.w/2,cx=o.x+R,cz=o.z+R,h=o.depth,seg=128
 const mesh=(g,mat,y=0)=>{const m=new T.Mesh(g,mat);m.position.set(cx,y,cz);m.receiveShadow=true;s.core.add(m);return m}
 // 床：プールの四角の範囲のうち、円の外を床と同じ高さでふさぐ
 const sq=new T.Shape();sq.moveTo(-R,-R);sq.lineTo(R,-R);sq.lineTo(R,R);sq.lineTo(-R,R);sq.closePath()
 const hole=new T.Path();hole.absarc(0,0,R-.02,0,PI*2,true);sq.holes.push(hole)
 const deck=new T.ShapeGeometry(sq,64);deck.rotateX(-half)
 mesh(deck,new T.MeshStandardMaterial({color:0x2b3846,roughness:.85}),-.004)
 // ふち（石の笠木）と外側の立ち上がり
 const lathe=(pts,mat,y=0)=>mesh(new T.LatheGeometry(pts.map(([r,y])=>new T.Vector2(r,y)),seg),mat,y)
 lathe([[R-.05,-h],[R-.05,.02],[R-.08,.17],[R+.32,.2],[R+.36,.02],[R+.36,-.01]],new T.MeshStandardMaterial({color:0xcfdde2,roughness:.6,side:T.DoubleSide}))
 // 足もとの明かり（青く光る細い輪）
 const glow=new T.Mesh(new T.TorusGeometry(R+.37,.025,6,seg),new T.MeshBasicMaterial({color:0x69ffff}));glow.rotation.x=half;glow.position.set(cx,.09,cz);s.core.add(glow)
 // 低いアクリルの柵と、上の手すり
 const fence=new T.Mesh(new T.CylinderGeometry(R+.27,R+.27,.85,seg,1,true),new T.MeshPhysicalMaterial({color:0xe8f6fb,transparent:true,opacity:.16,roughness:.05,side:T.DoubleSide,depthWrite:false}))
 fence.position.set(cx,.2+.425,cz);fence.renderOrder=2;s.core.add(fence)
 const rail=new T.Mesh(new T.TorusGeometry(R+.27,.03,8,seg),new T.MeshStandardMaterial({color:0xdaf1f5,metalness:.6,roughness:.3}));rail.rotation.x=half;rail.position.set(cx,1.07,cz);s.core.add(rail)
 const posts=[];for(let i=0;i<40;i++){const a=i/40*PI*2,g=new T.BoxGeometry(.04,.88,.05);g.rotateY(-a);g.translate(Math.cos(a)*(R+.27),.62,Math.sin(a)*(R+.27));posts.push(g)}
 for(const g of posts)mesh(g,new T.MeshStandardMaterial({color:0x93adbc,metalness:.5,roughness:.4}))
 if(!s.waterTanks)s.graphic(water(s,o,o.w,o.d),cx,.074,cz,o.w-.43,o.d-.43,0,s.core,-half)
}
function poolShell(s,o){
 if(o.round)return roundShell(s,o)
 const {box,W,D,sign}=project(s,o),len=D*o.shelf/100
 const h=o.depth,trim=0xcce2e8,base=0x206186
 box(0,-h-.05,0,W,.1,D,base)
 for(let side of [-1,1]){
  for(let axis of [true,false]){
   let u=(axis?D:W)*.5,span=axis?W:D
   const wall=(a,y,r,w,ht,t,c,mat='stone')=>{
    let q=(u-r)*side
    box(axis?a:q,y,axis?q:a,axis?w:t,ht,axis?t:w,c,mat)
   }
   // 地下の観覧室に面した辺：壁に窓の穴を開ける（窓のアクリルは fish/water.js が描く）
   const sd=axis?(side<0?'n':'s'):(side<0?'w':'e'),win=s.model&&L.poolWindow(s.model,o)
   if(win&&win.side===sd){
    const c=axis?o.x+o.w/2:o.z+o.d/2,l0=win.a0-c,l1=win.a1-c,half0=span/2
    wall((-half0+l0)/2,-h/2,.12,l0+half0,h,.24,0x549bb2)
    wall((l1+half0)/2,-h/2,.12,half0-l1,h,.24,0x549bb2)
    wall((l0+l1)/2,(-h+win.y0)/2,.12,l1-l0,win.y0+h,.24,0x549bb2)
    wall((l0+l1)/2,win.y1/2,.12,l1-l0,-win.y1,.24,0x549bb2)
   }else wall(0,-h/2,.12,span,h,.24,0x549bb2)
   wall(0,.092,.18,span,.184,.355,trim)
   wall(0,.187,.15,span-.06,.024,.096,0x263a44,'steel')
   wall(0,.2,.154,span-.08,.018,.022,0x92adba,'steel')
   wall(0,.137,.355,span-.61,.09,.023,0x69ffff,'lit')
   wall(0,.625,.282,span-.25,.851,.024,0xffffff,'clear')
   wall(0,1.071,.282,span-.35,.044,.051,0xdaf1f5,'steel')
   let steps=Math.ceil(span/2.65)
   for(let i=0;i<=steps;i++)wall((i/steps-.5)*(span-.52),.62,.276,.038,.91,.052,0x93adbc,'steel')
   for(let i=-1;i<=1;i++){
    wall(i*span*.27,-.43,.25,.35,.22,.035,0x254457)
    wall(i*span*.27,-.43,.273,.29,.16,.04,0x8bf2ff,'lit')
   }
  }
 }
 if(len>0&&o.beach&&s.waterTanks){
  // 砂浜・岩場の岸は fish/beach.js が描く（水の中へなだらかに下る）。ここでは岸の下の土台だけ
  box(0,-h/2-.1,-D*.5+len*.25,W-.65,h-.3,len*.5,0x8c8474)
 }else if(len>0){
  box(0,-h/2+.154,-D*.5+len*.5,W-.65,h+.25,len,0xbab39d)
  box(0,.31,-D*.5+len*.5,W-.73,.068,len,0xe0cfad)
  for(let i=1;i<=4;i++)box(0,.34-i*.061,-D*.5+len+i*.19,Math.min(W*.51,4),.12,.245,0xd9cbb5)
  for(let i=0;i<7;i++){
   let sz=Math.min(len*.68,1.12),y=.36+Math.sin(i*6.74)*.14
   box((i-3)*(W-.96)/7,y,-D*.5+len*.46,sz*1.1,sz*.68,sz,[0x8d8776,0x928878,0xb2a494][i%3],'stone','ball')
  }
 }
 // 水槽の水を描く仕組み（fish/water.js）があるときは、プールの水もそちらが描く
 if(!s.waterTanks)s.graphic(water(s,o,o.w,o.d),o.x+o.w/2,.074,o.z+o.d/2,o.w-.43,o.d-.43,0,s.core,-half)
 const code=H.serial(s.model,o)
 // 生き物がいるプールは、その名前を札に出す
 const life=globalThis.shiosaiFish?.poolName?.(o)
 const title=markings(code+'   '+(life||H.profiles[o.profile][5]),W+' m  ×  '+D+' m      水深 '+h+' m')
 for(let k of [-1,1]){
  box(0,.718,k*(D/2-.296),1.37,.386,.044,0x183140,'steel')
  sign(title,0,.718,k*(D/2-.263),1.34,.35,k>0?0:PI)
 }
}
export function feature(s,o){
 if(o.kind==='plant')steelworks(s,o)
 if(o.kind==='pool')poolShell(s,o)
 if(o.kind==='stand')seats(s,o)
 if(o.kind==='tank'&&o.filter&&!s.waterTanks){
  s.graphic(water(s,o,o.w,o.d),o.x+o.w/2,o.h-.165,o.z+o.d/2,o.w-.16,o.d-.16,0,s.core,-half)
 }
}


export function pipes(s){
 for(let l of s.net.links.values()){
  if(!l.path)continue
  let path=l.path.filter((p,i,a)=>i===0||i===a.length-1||(a[i-1][0]!==a[i+1][0]&&a[i-1][1]!==a[i+1][1]))
  for(let j of [-1,1]){
   let c=!l.rate?0xa1b1c0:j<0?0xfa8845:0x00dace
   let r=.088+l.bore*.028,dy=.11+l.bore*.015
   let off=j*.143
   const pipe=(x,y,z,w,h,d,color,kind='tube',rx=0,rz=0,mat='steel')=>s.put(x+off,y,z+off,w,h,d,color,mat,s.pipes,0,kind,rx,rz)
   let prev=null
   for(let [x,z] of path){
    pipe(x,dy,z,r*1.24,r*1.24,r*1.24,c,'ball',0,0,'lit')
    if(prev){
     let [u,v]=prev,along=x!==u,len=Math.abs(x-u)+Math.abs(z-v)
     pipe((x+u)/2,dy,(z+v)/2,r,len,r,c,'tube',along?0:half,along?half:0,'lit')
     for(let step=1;step<len;step+=2.5){
      const k=step/len
      pipe(x+(u-x)*k,dy,z+(v-z)*k,r*1.18,.08,r*1.18,0xa7c9d5,'tube',along?0:half,along?half:0)
     }
    }
    prev=[x,z]
   }
  }
 }
}
function panorama(){
 const c=canvas(2048,580)
 c.fillStyle='#86c8ee';c.fillRect(0,0,2048,580)
 if(bay.naturalWidth)c.drawImage(bay,361,305,899,276,0,0,2048,580)
 let wash=c.createLinearGradient(0,0,0,580)
 wash.addColorStop(0,'#00284917');wash.addColorStop(.8,'#defdff14');wash.addColorStop(1,'#002d4957')
 c.fillStyle=wash;c.fillRect(0,0,2048,580)
 return basic(c)
}
export function hall(s,m){
 let Ht=m.ceiling
 // 部屋ごとの天井高：8 m 以上の部屋だけ、屋根の骨組みを渡す
 const hOf=(x,z)=>L.at(m,x,z)?(s.rooms?.heightOf?.(L.key(x,z))??m.ceiling):0
 const {l,r,t,b}=L.floorBounds(m),front=m.wing==='arena'?-15:m.wing==='rescue'?-10:m.wing==='abyss'?-22:t
 const ww=Math.min(42,(r-l)*.64),c=Math.floor((l+r)/2)
 const beam=(x,y,z,w,h,d,col,mat='steel',rz=0)=>s.put(x,y,z,w,h,d,col,mat,s.inner,0,'cube',0,rz)
 let good=Ht>=8&&['arena','rescue','abyss','atrium'].includes(m.wing)
 for(let x=Math.floor(c-ww*.5);x<c+ww*.5;x++){
  let k=L.getEdge(m,'h',x,front)
  if(!k||k==='door')good=false
 }
 if(good&&ww>8){
  let h=Math.min(Ht-2.8,ww*.28),y=Ht*.49,base=front+.18
  s.graphic(panorama(),c,y,base,ww,h,0,s.inner)
  for(let k of [-1,1]){
   beam(c,y+k*h*.5,base,ww+.21,.18,.36,0x10283a)
   beam(c,y+k*h*.5+.12,base,ww+.21,.04,.39,0xb8f5ff,'lit')
  }
  for(let i=0;i<=10;i++)beam(c+ww*(i/10-.5),y,base+.05,.103,h,.153,0x1a3846)
  const d=m.wing==='arena'?'MARINE   STADIUM':m.wing==='rescue'?'MARINE   CARE':'OCEAN   HALL'
  s.graphic(markings(d,m.name,'#0e2c43','#9ffaf5'),c,Math.max(1.18,y-h/2-.74),base+.12,6.4,1.38,0,s.inner)
 }
 // Roof trusses follow the continuous runs of occupied floor.
 for(let z=t+3;z<b;z+=6){
  for(let x=l;x<r;){
   Ht=hOf(x,z)
   // 屋根のない部屋（アクリルトンネル・屋外デッキ・天窓）には骨組みを渡さない
   const bare=(x,z)=>['tunnel','open'].includes(s.rooms?.moodOf?.(L.key(x,z)))||(m.backstage||[]).some(b=>b.open&&x>=b.x&&x<b.x+b.w&&z>=b.z&&z<b.z+b.d)||m.items.some(o=>o.kind==='pool'&&x>=o.x-1&&x<o.x+o.w+1&&z>=o.z-1&&z<o.z+o.d+1)||m.items.some(o=>o.kind==='tank'&&o.h>hOf(x,z)-1.7&&x>=o.x-1&&x<o.x+o.w+1&&z>=o.z-1&&z<o.z+o.d+1)
   if(Ht<8||bare(x,z)){x++;continue}
   let start=x
   while(x<r&&hOf(x,z)===Ht&&!bare(x,z))x++
   let span=x-start,mid=start+span/2
   for(let y of [Ht-.3,Ht-1.22])beam(mid,y,z,span,.16,.22,0x536571)
   for(let u=start;u<x;u+=2){
    let len=Math.min(2,x-u)
    beam(u+len*.5,Ht-.76,z,Math.hypot(len,.92),.115,.117,0x768d9a,'steel',Math.atan2(.92,len)*((u-start)%4?1:-1))
   }
   for(let u=start+3;u<x;u+=6){
    beam(u,Ht-1.4,z,1.67,.18,.52,0x0a1824)
    // 暗い部屋では、骨組みの照明を点けない
    if(!['dark','fantasy'].includes(s.rooms?.moodOf?.(L.key(Math.floor(u),z))))beam(u,Ht-1.5,z,1.57,.06,.43,0xf4ffff,'lit')
   }
  }
 }
}
export function seatView(o){
 let a=o.rot*half
 return {x:o.x+o.w/2+Math.sin(a)*1.52,z:o.z+o.d/2+Math.cos(a)*1.52,yaw:-a,pitch:-.24,eye:2.83,seated:true}
}
