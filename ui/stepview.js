/* Eksen STEP — one immutable GPU buffer, one draw per visible component.
   The first pass stores camera normals and component IDs. Outlines, lighting,
   grid and selection only need the screen-sized buffers, including for picks. */
(() => {
'use strict';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const middle=([a,b])=>a.map((v,i)=>(v+b[i])/2);
const radius=([a,b])=>a.map((v,i)=>(b[i]-v)/2);
const GL_MESSAGE='3B görünüm için WebGL 2 gerekiyor. Tarayıcıda donanım hızlandırmayı açıp uygulamayı yeniden başlatın.';
const GEOMETRY=`#version 300 es
layout(location=0) in vec3 position;
uniform mat3 camera;
uniform vec3 origin, scale;
uniform vec4 part;
out float z;
flat out vec2 code;
void main(){
  vec3 p=camera*((position-origin)+part.xyz);
  gl_Position=vec4(p*scale,1.);
  z=p.z;
  code=vec2(mod(part.w,256.),floor(part.w/256.))/255.;
}`;
const NORMALS=`#version 300 es
precision highp float;
in float z;
flat in vec2 code;
uniform float pixels;
out vec4 data;
void main(){
  vec3 n=normalize(vec3(-dFdx(z)*pixels,-dFdy(z)*pixels,1.));
  data=vec4(.5+.5*n.xy/(1.+n.z), code);
}`;
const FULLSCREEN=`#version 300 es
void main(){
  vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(p*2.-1.,0.,1.);
}`;
const LIGHTING=`#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D surface, depths, paints, compass;
uniform vec2 resolution;
uniform vec3 gridX,gridY;
uniform float gridAlpha,depthToPixels,compassSize;
uniform int picked;
out vec4 outputColor;
int number(vec4 s){return int(s.z*255.+.5)+int(s.w*255.+.5)*256;}
vec3 normalOf(vec2 c){
  vec2 xy=2.*c-1.;
  return normalize(vec3(2.*xy,1.-dot(xy,xy)));
}
vec4 background(vec2 pixel){
  if(gridAlpha<=0.)return vec4(1.);
  vec3 p=vec3(pixel-resolution*.5,1.);
  vec2 uv=vec2(dot(gridX,p),dot(gridY,p));
  vec2 units=vec2(length(gridX.xy),length(gridY.xy));
  vec2 d=abs(fract(uv+.5)-.5)/units;
  vec2 m=abs(fract(uv*.2+.5)-.5)*5./units;
  float fade=1.-smoothstep(.05,.76,length(p.xy/resolution));
  float alpha=.135*(1.-smoothstep(.0,.98,min(d.x,d.y)))+
              .12*(1.-smoothstep(.0,1.1,min(m.x,m.y)));
  vec3 tint=vec3(.40,.46,.53);
  if(abs(uv.y)<units.y)tint=vec3(.78,.21,.26);
  else if(abs(uv.x)<units.x)tint=vec3(.12,.58,.42);
  alpha*=gridAlpha*fade;
  return vec4(mix(vec3(1.),tint,alpha),1.);
}
float boundary(ivec2 pos,int id,vec3 n,float depth){
  vec4 s=texelFetch(surface,pos,0);
  int other=number(s);
  if(other==0)return 1.;
  float stepZ=(texelFetch(depths,pos,0).x-depth)*depthToPixels;
  if(other!=id)return stepZ>=0.?1.:.17;
  float crease=1.-smoothstep(.81,.96,dot(n,normalOf(s.xy)));
  float gap=smoothstep(1.7,5.,stepZ*n.z);
  return max(.73*crease,gap);
}
void main(){
  vec2 pixel=gl_FragCoord.xy;
  ivec2 p=ivec2(pixel);
  vec4 s=texelFetch(surface,p,0);
  int id=number(s);
  vec4 color;
  if(id==0){
    color=background(pixel);
  }else{
    vec3 n=normalOf(s.xy);
    vec3 albedo=texelFetch(paints,ivec2(id&255,id>>8),0).rgb;
    float depth=texelFetch(depths,p,0).x;
    float edge=max(max(boundary(p+ivec2(1,0),id,n,depth),boundary(p-ivec2(1,0),id,n,depth)),
                   max(boundary(p+ivec2(0,1),id,n,depth),boundary(p-ivec2(0,1),id,n,depth)));
    float diffuse=max(0.,dot(n,vec3(-.485,.717,.5)));
    float light=.405+.143*n.y+.095*n.z+.444*diffuse;
    float rim=pow(max(0.,1.-n.z),3.);
    float gloss=.15*pow(max(0.,dot(n,normalize(vec3(-.57,.36,.76)))),18.)
               +.092*pow(max(0.,dot(n,normalize(vec3(.72,.68,.43)))),25.);
    vec2 strips=(n.xx-vec2(-.72,.41))*vec2(6.2,7.);
    gloss+=(1.-smoothstep(-.3,.5,n.y))*dot(exp(-strips*strips),vec2(.12,.095));
    float gradient=dot(pixel/resolution-.5,vec2(-.09,.07));
    if(id==picked)albedo=mix(albedo,vec3(.13,.92,.81),.64);
    vec3 rgb=albedo*(light+gradient)+vec3(.94,.98,1.)*(gloss+.065*rim);
    vec3 ink=id==picked?vec3(.03,.92,.76):vec3(.08,.135,.192);
    color=vec4(mix(rgb,ink,edge*(id==picked?.88:.61)),1.);
  }
  vec2 uv=pixel/compassSize;
  if(max(uv.x,uv.y)<1.){
    vec4 axis=texture(compass,vec2(uv.x,1.-uv.y));
    color=axis+color*(1.-axis.a);
  }
  outputColor=color;
}`;
function program(gl,vs,fs){
 const p=gl.createProgram();
 for(const [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
   const shader=gl.createShader(type);
   gl.shaderSource(shader,src);gl.compileShader(shader);
   if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){
     console.error(gl.getShaderInfoLog(shader));gl.deleteShader(shader);gl.deleteProgram(p);
     throw Error(GL_MESSAGE);
   }
   gl.attachShader(p,shader);gl.deleteShader(shader);
 }
 gl.linkProgram(p);
 if(!gl.getProgramParameter(p,gl.LINK_STATUS)){
   console.error(gl.getProgramInfoLog(p));gl.deleteProgram(p);throw Error(GL_MESSAGE);
 }
 const uniforms={};
 for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
   const name=gl.getActiveUniform(p,i).name;
   uniforms[name]=gl.getUniformLocation(p,name);
 }
 return {program:p,...uniforms};
}
class StepView{
 constructor(canvas,meta,vertices){
   if(!meta?.parts?.length||!meta.bounds||!(vertices instanceof Float32Array)||!vertices.length)
     throw Error('Dosyada görüntülenecek geometri yok.');
   if(meta.parts.length>65535)throw Error('Bu görünüm en fazla 65.535 parça destekliyor.');
   this.canvas=canvas;this.meta=meta;this.vertices=vertices;
   this.parts=meta.parts.map((p,i)=>{
     if(p.id!==i||!Number.isInteger(p.start)||!Number.isInteger(p.count)||p.start<0||p.count<0||p.count%3||p.start+p.count>vertices.length/3)
       throw Error('Parça ve üçgen bilgileri birbiriyle uyuşmuyor.');
     const box=p.bounds||meta.bounds;
     return {id:i,start:p.start,count:p.count,center:middle(box),half:radius(box),shift:[0,0,0]};
   });
   this.main=middle(meta.bounds);this.center=this.main.slice();
   this.span=Math.max(1e-6,Math.hypot(...sub(meta.bounds[1],meta.bounds[0])));
   this.upAxis=meta.up==='Y'?'Y':'Z';this.yaw=.54;this.elevation=.647;
   this.hidden=new Set();this.selected=null;this.grid=true;this.amount=0;this.maxShift=0;
   this.pointers=new Map();this.events=new AbortController();
   this.onPick=null;this.onOrbit=null;this.onError=null;
   this.axisCanvas=document.createElement('canvas');this.axisCanvas.width=this.axisCanvas.height=224;
   this.gl=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:false});
   if(!this.gl)throw Error(GL_MESSAGE);
   try{
     this.startGPU();this.bind();this.axes();this.resize();
     this.observer=new ResizeObserver(()=>this.resize());this.observer.observe(canvas);
   }catch(error){this.destroy();throw error}
 }
 startGPU(){
   const gl=this.gl;
   this.model=program(gl,GEOMETRY,NORMALS);this.shade=program(gl,FULLSCREEN,LIGHTING);
   this.vao=gl.createVertexArray();gl.bindVertexArray(this.vao);
   this.buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
   gl.bufferData(gl.ARRAY_BUFFER,this.vertices,gl.STATIC_DRAW);
   if(gl.getError()!==gl.NO_ERROR)throw Error('Ekran belleği yetersiz. Diğer 3B pencereleri kapatıp dosyayı tekrar açın.');
   gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
   gl.bindVertexArray(null);gl.bindBuffer(gl.ARRAY_BUFFER,null);
   gl.disable(gl.DITHER);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);
   this.frame=gl.createFramebuffer();this.tex=[];
   for(let i=0;i<4;i++){
     const tex=gl.createTexture();this.tex.push(tex);
     gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,tex);
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,i===3?gl.LINEAR:gl.NEAREST);
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,i===3?gl.LINEAR:gl.NEAREST);
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   }
   gl.useProgram(this.shade.program);
   ['surface','depths','paints','compass'].forEach((name,i)=>gl.uniform1i(this.shade[name],i));
   const rows=Math.ceil((this.parts.length+1)/256),paints=new Uint8Array(256*rows*4);
   const metal=[[201,216,230],[169,192,212],[210,218,226],[183,203,210],[162,187,215]];
   this.meta.parts.forEach(({color,id})=>{
     const c=color||metal[id%metal.length];
     for(let j=0;j<3;j++)paints[(id+1)*4+j]=clamp(Math.round(c[j]),0,255);
     paints[(id+1)*4+3]=255;
   });
   gl.activeTexture(gl.TEXTURE2);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,256,rows,0,gl.RGBA,gl.UNSIGNED_BYTE,paints);
   gl.activeTexture(gl.TEXTURE3);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,this.axisCanvas);
   this.axisDirty=true;
 }
 allocate(){
   const gl=this.gl,w=this.canvas.width,h=this.canvas.height;
   gl.bindFramebuffer(gl.FRAMEBUFFER,this.frame);
   gl.activeTexture(gl.TEXTURE0);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
   gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.tex[0],0);
   gl.activeTexture(gl.TEXTURE1);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,w,h,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
   gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,this.tex[1],0);
   if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error(GL_MESSAGE);
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 }
 destroy(){
   if(this.dead)return;
   this.dead=true;this.events.abort();this.observer?.disconnect();cancelAnimationFrame(this.raf);
   const gl=this.gl;
   if(this.fence)gl.deleteSync(this.fence);
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindVertexArray(null);gl.useProgram(null);
   if(this.model)gl.deleteProgram(this.model.program);
   if(this.shade)gl.deleteProgram(this.shade.program);
   if(this.vao)gl.deleteVertexArray(this.vao);
   if(this.frame)gl.deleteFramebuffer(this.frame);
   if(this.buffer)gl.deleteBuffer(this.buffer);
   for(const t of this.tex||[])gl.deleteTexture(t);
   this.vertices=null;this.pointers.clear();
 }
 resize(){
   const rect=this.canvas.getBoundingClientRect();
   if(this.dead||this.lost||rect.width<1||rect.height<1)return;
   const ratio=Math.min(2,Math.max(1.25,devicePixelRatio||1),3000/Math.max(rect.width,rect.height));
   if(this.W===rect.width&&this.H===rect.height&&this.ratio===ratio)return;
   this.W=rect.width;this.H=rect.height;this.ratio=ratio;
   this.canvas.width=Math.round(this.W*ratio);this.canvas.height=Math.round(this.H*ratio);
   this.allocate();this.fit();
 }
 axes(){
   const c=Math.cos(this.yaw),s=Math.sin(this.yaw),q=Math.sin(this.elevation),p=Math.cos(this.elevation);
   const xyz=(x,y,z)=>this.upAxis==='Y'?[x,z,-y]:[x,y,z];
   this.right=xyz(c,s,0);this.up=xyz(-s*q,c*q,p);this.eye=xyz(s*p,-c*p,q);
   this.rx=this.right.map(Math.abs);this.ry=this.up.map(Math.abs);
   this.matrix=new Float32Array([0,1,2].flatMap(i=>[this.right[i],this.up[i],this.eye[i]]));
   this.axisDirty=true;
 }
 fit(id=null){
   this.focused=id;this.autoFit=true;
   if(!this.W)return;
   let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
   for(const p of this.parts){
     if(id==null?this.hidden.has(p.id):id!==p.id)continue;
     const v=p.center.map((n,k)=>n-this.main[k]+p.shift[k]);
     const x=dot(v,this.right),y=dot(v,this.up),dx=dot(this.rx,p.half),dy=dot(this.ry,p.half);
     x0=Math.min(x0,x-dx);x1=Math.max(x1,x+dx);y0=Math.min(y0,y-dy);y1=Math.max(y1,y+dy);
   }
   if(Number.isFinite(x0)){
     const ref=this.parts[id];
     const depth=ref?dot(ref.center.map((x,k)=>x+ref.shift[k]-this.main[k]),this.eye):0;
     this.center=this.main.map((x,k)=>x+this.right[k]*(x0+x1)/2+this.up[k]*(y0+y1)/2+this.eye[k]*depth);
     this.scale=Math.min(.835*this.W/Math.max(x1-x0,1e-6),.765*this.H/Math.max(y1-y0,1e-6));
   }else if(!this.scale)this.scale=Math.min(this.W,this.H)/this.span;
   this.request();
 }
 focus(id){if(this.parts[id])this.fit(id)}
 setUp(axis){this.upAxis=axis==='Y'?'Y':'Z';this.axes();this.fit()}
 setView(name){
   const angles={iso:[.54,.647],top:[0,Math.PI/2],front:[0,0],right:[Math.PI/2,0]};
   if(angles[name])[this.yaw,this.elevation]=angles[name];
   this.axes();this.fit();
 }
 setGrid(value){this.grid=!!value;this.request(false)}
 highlight(id){this.selected=this.parts[id]?id:null;this.request(false)}
 setHidden(ids){this.hidden=new Set(ids);this.request()}
 separate(){
   const count=this.parts.length,epsilon=this.span*1e-5;
   const mean=[0,1,2].map(k=>this.parts.reduce((sum,p)=>sum+p.center[k],0)/count);
   const groups=new Map(),gap=this.span*Math.min(.18,.48/Math.sqrt(count));
   for(const p of this.parts){
     const v=sub(p.center,mean),distance=Math.hypot(...v);
     p.travel=distance<epsilon?[0,0,0]:v.map(x=>x*(1.15+gap/distance));
     const key=v.map(x=>Math.round(x/epsilon)).join('/');
     if(!groups.has(key))groups.set(key,[]);
     groups.get(key).push(p);
   }
   // Concentric bearings and rings share a center. Spread them along their
   // shortest common axis instead of giving every ring the same displacement.
   for(const group of groups.values()){
     if(group.length<2)continue;
     const sizes=[0,1,2].map(k=>group.reduce((sum,p)=>sum+2*p.half[k],0));
     const axis=sizes.indexOf(Math.min(...sizes));
     let pos=-(sizes[axis]+gap*(group.length-1))/2;
     for(const p of group){
       p.travel[axis]+=pos+p.half[axis];
       pos+=2*p.half[axis]+gap;
     }
   }
   for(const p of this.parts)this.maxShift=Math.max(this.maxShift,Math.hypot(...p.travel));
 }
 explode(value){
   this.amount=clamp(value,0,1);
   if(!this.parts[0].travel)this.separate();
   for(const p of this.parts)p.shift=p.travel.map(x=>x*this.amount);
   if(this.autoFit)this.fit(this.focused);
   else this.request();
 }
 pan(dx,dy){
   this.center=this.center.map((x,k)=>x+(-dx*this.right[k]+dy*this.up[k])/this.scale);
   this.autoFit=false;this.request();
 }
 zoom(factor,x=this.W/2,y=this.H/2){
   if(!this.scale||!(factor>0))return;
   const base=Math.min(this.W,this.H)/this.span;
   const next=clamp(this.scale*factor,base*.025,base*20000),f=next/this.scale;
   this.scale=next;this.pan((1-f)*(x-this.W/2),(1-f)*(y-this.H/2));
 }
 request(geometry=true){
   if(geometry)this.dirty=true;
   if(this.dead||this.lost||!this.W||this.raf)return;
   this.raf=requestAnimationFrame(()=>{
     this.raf=0;
     if(this.fence){
       const state=this.gl.clientWaitSync(this.fence,0,0);
       if(state===this.gl.TIMEOUT_EXPIRED){this.request(false);return}
       this.gl.deleteSync(this.fence);this.fence=null;
     }
     this.render();
   });
 }
 geometry(){
   const gl=this.gl,m=this.model,W=this.W,H=this.H;
   this.depthRange=this.span+this.amount*this.maxShift+Math.abs(dot(sub(this.center,this.main),this.eye));
   gl.bindFramebuffer(gl.FRAMEBUFFER,this.frame);gl.viewport(0,0,this.canvas.width,this.canvas.height);
   gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   gl.enable(gl.DEPTH_TEST);gl.useProgram(m.program);gl.bindVertexArray(this.vao);
   gl.uniformMatrix3fv(m.camera,false,this.matrix);gl.uniform3fv(m.origin,this.center);
   gl.uniform3f(m.scale,2*this.scale/W,2*this.scale/H,-1/this.depthRange);
   gl.uniform1f(m.pixels,this.scale*this.ratio);
   const hw=W/2/this.scale,hh=H/2/this.scale;
   for(const p of this.parts){
     if(this.hidden.has(p.id))continue;
     const shift=p.shift,v=p.center.map((x,i)=>x-this.center[i]+shift[i]);
     if(Math.abs(dot(v,this.right))>hw+dot(this.rx,p.half)||Math.abs(dot(v,this.up))>hh+dot(this.ry,p.half))continue;
     gl.uniform4f(m.part,shift[0],shift[1],shift[2],p.id+1);
     gl.drawArrays(gl.TRIANGLES,p.start,p.count);
   }
   gl.bindVertexArray(null);gl.disable(gl.DEPTH_TEST);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
   this.dirty=false;
 }
 drawAxis(){
   const ctx=this.axisCanvas.getContext('2d');
   ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,112,112);
   ctx.lineWidth=1.8;ctx.lineCap='round';ctx.font='600 11px system-ui';
   ctx.textAlign='center';ctx.textBaseline='middle';
   for(const k of [0,1,2].sort((a,b)=>this.eye[a]-this.eye[b])){
     const dx=this.right[k],dy=-this.up[k];if(Math.hypot(dx,dy)<.2)continue;
     ctx.strokeStyle=ctx.fillStyle=['#c02c41','#087f52','#1867c0'][k];
     ctx.beginPath();ctx.moveTo(56,53);ctx.lineTo(56+dx*30,53+dy*30);ctx.stroke();
     ctx.beginPath();ctx.arc(56+dx*30,53+dy*30,2.6,0,Math.PI*2);ctx.fill();
     ctx.fillText('XYZ'[k],56+dx*43,53+dy*43);
   }
   ctx.beginPath();ctx.arc(56,53,3.4,0,Math.PI*2);ctx.fillStyle='#283b50';ctx.fill();
   const gl=this.gl;gl.activeTexture(gl.TEXTURE3);
   gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,this.axisCanvas);
   this.axisDirty=false;
 }
 gridUniforms(){
   const gl=this.gl,s=this.shade,q=Math.sin(this.elevation);
   if(!this.grid||Math.abs(q)<.04){gl.uniform1f(s.gridAlpha,0);return}
   const pixels=this.scale*this.ratio,desired=26/this.scale,b=Math.pow(10,Math.floor(Math.log10(desired)));
   const step=b*[1,2,5,10].find(n=>n*b>=desired),index=this.upAxis==='Y'?1:2;
   const z=this.meta.bounds[0][index]-this.center[index];
   for(const [uniform,k] of [[s.gridX,0],[s.gridY,index===1?2:1]]){
     const origin=this.center[k]+this.eye[k]*z/q;
     const dx=this.right[k]/pixels,dy=(this.up[k]-this.eye[k]*this.up[index]/q)/pixels;
     gl.uniform3f(uniform,dx/step,dy/step,origin/step);
   }
   gl.uniform1f(s.gridAlpha,Math.min(1,Math.abs(q)*3));
 }
 render(){
   if(this.dead||this.lost||!this.W)return;
   const gl=this.gl,s=this.shade;
   if(this.dirty)this.geometry();
   if(this.axisDirty)this.drawAxis();
   gl.useProgram(s.program);gl.uniform1i(s.picked,this.selected==null?0:this.selected+1);
   gl.uniform2f(s.resolution,this.canvas.width,this.canvas.height);
   gl.uniform1f(s.depthToPixels,2*this.depthRange*this.scale*this.ratio);
   gl.uniform1f(s.compassSize,112*this.ratio);this.gridUniforms();
   gl.drawArrays(gl.TRIANGLES,0,3);
   this.fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush();
   this.onRender?.();
 }
 // The STL view has one untransformed vertex buffer and an orthographic
 // projection. Intersect only on measurement clicks. No per-face objects,
 // second spatial index or GPU readback is needed for a multi-million mesh.
 projectPoint(point){
   const d=sub(point,this.center);
   return [this.W/2+dot(d,this.right)*this.scale,this.H/2-dot(d,this.up)*this.scale];
 }
 measurePoint(x,y,snap=6){
   if(this.dead||this.lost||!this.scale||!this.vertices||this.parts.length!==1||this.hidden.size)return null;
   const [rx,ry,rz]=this.right,[ux,uy,uz]=this.up,[nx,ny,nz]=this.eye;
   const [cx,cy,cz]=this.center,V=this.vertices;
   const tx=(x-this.W/2)/this.scale,ty=(this.H/2-y)/this.scale;
   let nearest=-Infinity,base=-1;
   for(let i=0;i<V.length;i+=9){
     const ax=V[i]-cx,ay=V[i+1]-cy,az=V[i+2]-cz;
     const bx=V[i+3]-cx,by=V[i+4]-cy,bz=V[i+5]-cz;
     const dx=V[i+6]-cx,dy=V[i+7]-cy,dz=V[i+8]-cz;
     const a=ax*rx+ay*ry+az*rz-tx,b=bx*rx+by*ry+bz*rz-tx,c=dx*rx+dy*ry+dz*rz-tx;
     if((a<0&&b<0&&c<0)||(a>0&&b>0&&c>0))continue;
     const A=ax*ux+ay*uy+az*uz-ty,B=bx*ux+by*uy+bz*uz-ty,C=dx*ux+dy*uy+dz*uz-ty;
     if((A<0&&B<0&&C<0)||(A>0&&B>0&&C>0))continue;
     const u=b*C-B*c,v=c*A-C*a,w=a*B-A*b,den=u+v+w;
     if(!den||(den>0?(u<0||v<0||w<0):(u>0||v>0||w>0)))continue;
     const z=(u*(ax*nx+ay*ny+az*nz)+v*(bx*nx+by*ny+bz*nz)+w*(dx*nx+dy*ny+dz*nz))/den;
     if(z>nearest){nearest=z;base=i}
   }
   if(base<0)return null;
   let point=this.center.map((n,i)=>n+this.right[i]*tx+this.up[i]*ty+this.eye[i]*nearest);
   let distance=snap,vertex=false;
   for(let i=base;i<base+9;i+=3){
     const corner=[V[i],V[i+1],V[i+2]],xy=this.projectPoint(corner);
     const d=Math.hypot(xy[0]-x,xy[1]-y);
     if(d<distance){distance=d;point=corner;vertex=true}
   }
   return {point,vertex};
 }
 pick(x,y){
   if(this.dead||this.lost||!this.W)return null;
   if(this.dirty)this.geometry();
   const gl=this.gl,data=new Uint8Array(4);
   gl.bindFramebuffer(gl.FRAMEBUFFER,this.frame);
   gl.readPixels(clamp(Math.floor(x*this.ratio),0,this.canvas.width-1),
     clamp(this.canvas.height-1-Math.floor(y*this.ratio),0,this.canvas.height-1),1,1,gl.RGBA,gl.UNSIGNED_BYTE,data);
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);
   const id=data[2]+256*data[3]-1;
   return this.parts[id]?id:null;
 }
 bind(){
   const c=this.canvas,pointers=this.pointers;
   c.style.touchAction='none';
   const listen=(name,fn)=>c.addEventListener(name,fn,{passive:false,signal:this.events.signal});
   const pos=e=>{const b=c.getBoundingClientRect();return [e.clientX-b.left,e.clientY-b.top]};
   const gap=()=>{const [a,b]=pointers.values();return Math.hypot(a[0]-b[0],a[1]-b[1])};
   listen('webglcontextlost',e=>{
     e.preventDefault();this.lost=true;cancelAnimationFrame(this.raf);this.raf=0;this.fence=null;
     this.onError?.('Ekran kartı bağlantısı kesildi. Görünüm yeniden başlatılıyor.');
   });
   listen('webglcontextrestored',()=>{
     this.lost=false;this.W=0;
     try{this.startGPU();this.resize();this.onError?.('')}catch(error){this.onError?.(error.message)}
   });
   listen('contextmenu',e=>e.preventDefault());
   listen('wheel',e=>{e.preventDefault();this.zoom(Math.exp(clamp(-e.deltaY*(e.deltaMode ? .045 : .0013),-.6,.6)),...pos(e))});
   listen('pointerdown',e=>{
     e.preventDefault();c.setPointerCapture(e.pointerId);this.start=pos(e);
     pointers.set(e.pointerId,this.start);this.dragged=pointers.size>1;this.panning=e.button!==0||e.shiftKey;
   });
   listen('pointermove',e=>{
     const last=pointers.get(e.pointerId);if(!last)return;
     const p=pos(e),dx=p[0]-last[0],dy=p[1]-last[1];
     if(!this.dragged&&Math.hypot(dx,dy)<3)return;
     if(!this.dragged&&!this.panning)this.onOrbit?.();
     this.dragged=true;this.autoFit=false;
     if(pointers.size===2){
       const distance=gap();pointers.set(e.pointerId,p);const [a,b]=pointers.values();
       if(distance>1)this.zoom(gap()/distance,(a[0]+b[0])/2,(a[1]+b[1])/2);
       this.pan(dx/2,dy/2);
     }else if(this.panning)this.pan(dx,dy);
     else{
       this.yaw-=dx*.008;this.elevation=clamp(this.elevation+dy*.008,-Math.PI/2,Math.PI/2);
       this.axes();this.request();
     }
     pointers.set(e.pointerId,p);
   });
   listen('pointerup',e=>{
     if(!pointers.delete(e.pointerId)||this.dragged||this.panning)return;
     if(this.onMeasure){this.onMeasure(this.measurePoint(...pos(e),e.altKey?0:6));return}
     const id=this.pick(...pos(e));if(id!=null)this.onPick?.(id);
   });
   listen('dblclick',e=>{if(!this.onMeasure)this.fit(this.pick(...pos(e)))});
   listen('lostpointercapture',e=>pointers.delete(e.pointerId));
   listen('pointercancel',e=>pointers.delete(e.pointerId));
 }
}
window.StepView=StepView;
})();
