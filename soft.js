import * as T from './three.js'
export { SoftwareRenderer }

// A software depth buffer for browsers that do not provide a WebGL context.
// Both backends consume the same geometry, instance transforms, UVs and cameras.
const clampByte=x=>x>255?255:x<0?0:x|0
const cache=new WeakMap(),images=new WeakMap()
const vec=()=>new T.Vector3()
const ramp=x=>x<.00313?x*12.92:1.055*Math.pow(x,1/2.4)-.055
function imageFor(mat){
 let map=mat.map
 if(!map)return null
 let image=map.image
 if(!images.has(image)){
  let px=image.getContext('2d').getImageData(0,0,image.width,image.height),data=new Uint32Array(px.data.buffer)
  images.set(image,{data,w:image.width,h:image.height,mult:map.repeat.x})
 }
 return images.get(image)
}
function geometryData(obj){
 let cached=cache.get(obj)
 if(cached&&cached.world.equals(obj.matrixWorld))return cached
 let g=obj.geometry,mat=obj.material,v=g.attributes.position,n=g.attributes.normal,uv=g.attributes.uv,index=g.index?.array
 let instances=obj.isInstancedMesh?obj.count:1
 let verts=[],faces=[],matrix=new T.Matrix4(),series=[],norm=new T.Matrix3(),color=new T.Color()
 let isGlass=mat.isShaderMaterial,isLeaf=g.attributes.color!=null
 for(let i=0;i<instances;i++){
  matrix.copy(obj.matrixWorld);color.setHex(0xffffff)
  if(obj.isInstancedMesh){
   obj.getMatrixAt(i,matrix);matrix.premultiply(obj.matrixWorld)
   if(obj.instanceColor)obj.getColorAt(i,color)
  }
  norm.getNormalMatrix(matrix)
  if(mat.color)color.multiply(mat.color);color.convertLinearToSRGB()
  let start=verts.length
  for(let j=0;j<v.count;j++){
   let p=vec().fromBufferAttribute(v,j).applyMatrix4(matrix)
   verts.push(p.x,p.y,p.z,uv?.getX(j)||0,1-(uv?.getY(j)||0))
  }
  let end=verts.length,first=faces.length
  for(let j=0;j<(index?.length||v.count);j+=3){
   let ia=index?index[j]:j,ib=index?index[j+1]:j+1,ic=index?index[j+2]:j+2
   let normal=vec().fromBufferAttribute(n,ia).applyMatrix3(norm).normalize()
   let r=color.r,b=color.b,green=color.g
   if(isLeaf){
    let a=g.attributes.color;r=ramp(a.getX(ib));green=ramp(a.getY(ib));b=ramp(a.getZ(ib))
   }
   let lum=mat.isMeshBasicMaterial?1:.71+.194*normal.y+.158*Math.max(0,-.48*normal.x+.72*normal.y+.5*normal.z)+.059*normal.z-.038*normal.x
   if(isGlass)lum=.92
   if(isLeaf)lum=.8+.35*Math.abs(normal.y)
   faces.push([start+ia*5,start+ib*5,start+ic*5,normal.x,normal.y,normal.z,r*255*lum,green*255*lum,b*255*lum])
  }
  series.push([start,end,first,faces.length,matrix.elements[12],matrix.elements[13],matrix.elements[14],matrix.getMaxScaleOnAxis()*.89])
 }
 let res={verts:new Float32Array(verts),faces,series,uv:imageFor(mat),glass:isGlass,two:mat.side===T.DoubleSide,alpha:mat.opacity??1,basic:mat.isMeshBasicMaterial}
 res.world=obj.matrixWorld.clone()
 cache.set(obj,res)
 return res
}
class SoftwareRenderer{
 constructor(canvas){
  this.el=canvas;this.ctx=canvas.getContext('2d',{alpha:false});this.shadowMap={}
  this.ratio=1;this.dims=[1,1];this.soft=true;this.quick=false
 }
 setSize(w,h){this.dims=[w,h]}
 setPixelRatio(r){this.ratio=r}
 render(scene,camera){
  let [w,h]=this.dims,ortho=!!camera.isOrthographicCamera
  let scale=Math.min(this.quick?.61:1.28,(this.quick?760:1780)/Math.max(w,h))
  let W=Math.max(1,Math.round(w*scale)),H=Math.max(1,Math.round(h*scale))
  if(this.el.width!==W||this.el.height!==H||!this.buf){
   this.el.width=W;this.el.height=H;this.buf=this.ctx.createImageData(W,H);this.rgb=new Uint32Array(this.buf.data.buffer);this.depth=new Float32Array(W*H)
  }
  this.depth.fill(-1e8);this.rgb.fill(0xff2e1f11)
  this.W=W;this.H=H
  scene.updateMatrixWorld();camera.updateMatrixWorld()
  let model=camera.matrixWorldInverse.elements,proj=camera.projectionMatrix.elements,F=proj[0]*W/2,fy=proj[5]*H/2
  let view=vec();camera.getWorldDirection(view)
  let eye=camera.position,dist=.042,groups=[],lines=[]
  scene.traverseVisible(o=>{if(o.isMesh)groups.push(o);if(o.isLineSegments)lines.push(o)})
  let mult=Math.sqrt(scene.children[0].intensity/(ortho?1.9:1.75))
  groups.sort((a,b)=>Number(a.material.transparent)-Number(b.material.transparent)||a.renderOrder-b.renderOrder)
  for(let obj of groups){
   let {verts:pos,faces,series,uv,glass,two,alpha,basic}=geometryData(obj)
   let exposure=basic?1:mult
   if(!this.scratch||this.scratch.length<pos.length)this.scratch=new Float32Array(pos.length)
   let tmp=this.scratch
   for(let [i0,end,begin,last,x,y,z,radius] of series){
    let X=model[0]*x+model[4]*y+model[8]*z+model[12],Y=model[1]*x+model[5]*y+model[9]*z+model[13],Z=-(model[2]*x+model[6]*y+model[10]*z+model[14])
    if(Z+radius<dist)continue
    if((Math.abs(X)-radius)*F>W*.5*(ortho?1:Z+radius)||(Math.abs(Y)-radius)*fy>H*.5*(ortho?1:Z+radius))continue
    for(let i=i0;i<end;i+=5){
     let u=pos[i],v=pos[i+1],s=pos[i+2]
     tmp[i]=model[0]*u+model[4]*v+model[8]*s+model[12];tmp[i+1]=model[1]*u+model[5]*v+model[9]*s+model[13]
     tmp[i+2]=-(model[2]*u+model[6]*v+model[10]*s+model[14]);tmp[i+3]=pos[i+3];tmp[i+4]=pos[i+4]
    }
    for(let f=begin;f<last;f++){
     let [ia,ib,ic,nx,ny,nz,R,G,B]=faces[f]
     let dot=ortho?-(nx*view.x+ny*view.y+nz*view.z):nx*(eye.x-pos[ia])+ny*(eye.y-pos[ia+1])+nz*(eye.z-pos[ia+2])
     if(!two&&dot<.00001)continue
     let a=tmp[ia+2],b=tmp[ib+2],c=tmp[ic+2]
     if(a<dist&&b<dist&&c<dist)continue
     let pts=[]
     if(a<dist||b<dist||c<dist){
      let j=ic
      for(let i of [ia,ib,ic]){
       if((tmp[j+2]<dist)!==(tmp[i+2]<dist)){
        let v=(dist-tmp[j+2])/(tmp[i+2]-tmp[j+2]),p=[]
        for(let k=0;k<5;k++)p[k]=tmp[j+k]+(tmp[i+k]-tmp[j+k])*v
        pts.push(p)
       }
       if(tmp[i+2]>=dist)pts.push([tmp[i],tmp[i+1],tmp[i+2],tmp[i+3],tmp[i+4]])
       j=i
      }
     }else for(let i of [ia,ib,ic])pts.push([tmp[i],tmp[i+1],tmp[i+2],tmp[i+3],tmp[i+4]])
     for(let p of pts){
      let q=ortho?1:1/p[2]
      p[0]=W*.5+F*p[0]*q;p[1]=H*.5-fy*p[1]*q;p[2]=ortho?200-p[2]:q;p[3]*=q;p[4]*=q
     }
     let shade=glass?(Math.abs(ny)>.5?.15:.39):0
     for(let k=2;k<pts.length;k++)this.triangle(pts[0],pts[k-1],pts[k],uv,R*exposure,G*exposure,B*exposure,alpha,shade,ortho)
    }
   }
  }
  this.ctx.putImageData(this.buf,0,0)
  for(let line of lines){
   let p=line.geometry.attributes.position
   let c=this.ctx;c.lineWidth=1.55;c.strokeStyle='#'+line.material.color.getHexString();c.beginPath()
   for(let k=0;k<p.count;k++){
    let v=vec().fromBufferAttribute(p,k).applyMatrix4(line.matrixWorld).project(camera)
    let x=(v.x+1)*W/2,y=(1-v.y)*H/2
    if(k%2)c.lineTo(x,y);else c.moveTo(x,y)
   }
   c.stroke()
  }
 }
 triangle(a,b,c,tex,R,G,B,opacity,glass,ortho){
  let W=this.W,H=this.H,depth=this.depth,rgb=this.rgb
  if(a[1]>b[1]){let t=b;b=a;a=t}
  if(b[1]>c[1]){let t=b;b=c;c=t}
  if(a[1]>b[1]){let t=b;b=a;a=t}
  if(a[1]>=H||c[1]<=0||Math.max(a[0],b[0],c[0])<0||Math.min(a[0],b[0],c[0])>=W)return
  let x0=a[0],y0=a[1],bx=b[0]-x0,by=b[1]-y0,cx=c[0]-x0,cy=c[1]-y0,det=bx*cy-by*cx
  if(Math.abs(det)<.001)return
  let Z=a[2],U=a[3],V=a[4]
  let dzx=((b[2]-Z)*cy-(c[2]-Z)*by)/det,dzy=((c[2]-Z)*bx-(b[2]-Z)*cx)/det
  let dux=((b[3]-U)*cy-(c[3]-U)*by)/det,duy=((c[3]-U)*bx-(b[3]-U)*cx)/det
  let dvx=((b[4]-V)*cy-(c[4]-V)*by)/det,dvy=((c[4]-V)*bx-(b[4]-V)*cx)/det
  let k1=cx/cy,k2=bx/by,k3=(c[0]-b[0])/(c[1]-b[1])
  let yEnd=Math.min(H,Math.ceil(c[1]-.5)),tdata=tex?.data,tw=tex?.w||1,th=tex?.h||1,repeat=tex?.mult||1
  for(let y=Math.max(0,Math.ceil(y0-.5));y<yEnd;y++){
   let fy=y+.5-y0,lo=x0+k1*fy,hi=fy<by?x0+k2*fy:b[0]+(fy-by)*k3
   if(hi<lo){let a=lo;lo=hi;hi=a}
   let start=Math.max(0,Math.ceil(lo-.5)),stop=Math.min(W,Math.ceil(hi-.5))
   let j=start+y*W,fx=start+.5-x0,z=Z+dzx*fx+dzy*fy,u=U+dux*fx+duy*fy,v=V+dvx*fx+dvy*fy
   for(let x=start;x<stop;x++,j++,z+=dzx,u+=dux,v+=dvx){
    if(depth[j]>=z)continue
    let red=R,green=G,blue=B,alpha=opacity
    if(tdata){
     let scale=ortho?repeat:repeat/z
     let xx=(u*scale*tw|0)%tw,yy=(v*scale*th|0)%th,k=tdata[yy*tw+xx]
     if(!(k>>>24))continue
     alpha*=(k>>>24)/255;red*=((k&255)/255);green*=((k>>8&255)/255);blue*=((k>>16&255)/255)
    }else if(glass){
     let du=ortho?u:u/z,dv=ortho?v:v/z
     let f=Math.max(0,1-Math.min(du,dv,1-du,1-dv)*14)
     let streak=Math.max(0,1-Math.abs((du+dv*.44)*3.6%1-.35)*5)
     let white=f*f*.32+streak**3*.062
     alpha=glass+white*.49
     red=red*(1.2-dv*.75)+white*170;green=green*(1.25-dv*.59)+white*97;blue=blue*(1.25-dv*.48)+white*65
    }
    if(alpha<.999){
     let prev=rgb[j],rest=1-alpha
     red=red*alpha+(prev&255)*rest;green=green*alpha+(prev>>8&255)*rest;blue=blue*alpha+(prev>>16&255)*rest
    }else depth[j]=z
    rgb[j]=0xff000000|clampByte(red)|(clampByte(green)<<8)|(clampByte(blue)<<16)
   }
  }
 }
}


