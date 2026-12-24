/* Eksen · B-rep mesh viewer. Input and picking are in machine millimetres. */
(() => {
'use strict';
const TAU=Math.PI*2, clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const unit=a=>{const d=Math.hypot(...a)||1;return a.map(n=>n/d)};
const normal=(a,b)=>unit([a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]);
const mix=(a,b,k)=>[a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,a[2]+(b[2]-a[2])*k];
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
const metals=[[1,1,1],[1.14,.87,.57],[.61,.80,.98],[.71,.92,.81],[.88,.80,.97],[1.08,.74,.63]];
const defaultKey35=[-.31,-.77,.56];
const softbox35=t=>{const d=1+t*t;return 1/(d*d)};
const ghostOpacity=.24;
const xy=(f,x,y)=>{
  x=Math.abs(x-(f.x||0));y=Math.abs(y-(f.y||0));
  if(f.type==='hole'||f.type==='disc')return Math.hypot(x,y)-(f.d||f.w)/2;
  const r=f.r||0,dx=x-f.w/2+r,dy=y-f.h/2+r;
  return Math.min(Math.max(dx,dy),0)+Math.hypot(Math.max(dx,0),Math.max(dy,0))-r;
};
function createLayer(){return document.createElement('canvas')}
// Display-only bounds during camera movement. The original mesh stays the
// source of all picks, sections, measurements and downstream operations.
const NAV_FACE_MIN=24000,NAV_PART_MIN=250,NAV_BOX_MAX=1600,NAV_IDLE_MS=140;
const BOX_EDGES=Array.from({length:8},(_,i)=>[1,2,4].filter(d=>!(i&d)).map(d=>[i,i|d])).flat();
function navBox(lo,hi){
 return Array.from({length:8},(_,i)=>lo.map((x,k)=>i&(1<<k)?hi[k]:x));
}
function buildNavBoxes({components=[],faces=[],vertices=[]},lo,hi,focus=new Set()){
 const visible=components.filter(c=>c.faceCount!==0)
 if(!visible.length||(visible.length<NAV_PART_MIN&&faces.length<NAV_FACE_MIN))return null
 const boxes=[],cells=new Map(),cluster=visible.length>NAV_BOX_MAX
 const scale=[0,1,2].map(k=>10/Math.max(hi[k]-lo[k],1e-6))
 for(const {id,bounds,faceStart,faceCount} of visible){
   if(focus.has(id))continue
   if(!Number.isInteger(faceStart)||!Number.isInteger(faceCount)||faceStart<0||faceCount<1||faceStart+faceCount>faces.length)return null
   const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity]
   if(bounds?.length===2&&bounds.every(v=>v.length===3&&v.every(Number.isFinite))){
     for(let k=0;k<3;k++){low[k]=bounds[0][k];high[k]=bounds[1][k]}
   }else{
     for(let i=faceStart;i<faceStart+faceCount;i++)for(const j of faces[i]){
       const pt=vertices[j];if(!pt)return null
       for(let k=0;k<3;k++){low[k]=Math.min(low[k],pt[k]);high[k]=Math.max(high[k],pt[k])}
     }
   }
   if(!low.every(Number.isFinite)||!high.every(Number.isFinite))return null
   if(!cluster){boxes.push(navBox(low,high));continue}
   // Combine nearby background instances, never the selected or moving parts.
   const cell=low.map((x,k)=>clamp(Math.floor(((x+high[k])*.5-lo[k])*scale[k]),0,9)).join(',')
   const pair=cells.get(cell)
   if(!pair)cells.set(cell,[low,high])
   else for(let k=0;k<3;k++){pair[0][k]=Math.min(pair[0][k],low[k]);pair[1][k]=Math.max(pair[1][k],high[k])}
 }
 for(const pair of cells.values())boxes.push(navBox(...pair))
 return boxes.length?boxes:null
}


// Slice an arbitrary closed cross-section into strips between contour vertices.
// Even-odd pairs preserve through holes and disconnected islands within one solid.
function capSection(tris,segments,id,{axis,sign,direction,offset}){
 // Perform strip triangulation in the actual cutting plane's local frame.
 if(direction){
   const n=direction,u=normal(Math.abs(n[2])<.9?[0,0,1]:[1,0,0],n),v=normal(n,u);
   const local=p=>[dot(p,u),dot(p,v),0],world=([x,y])=>n.map((a,i)=>offset*a+x*u[i]+y*v[i]);
   const parts=[];
   capSection(parts,segments.map(line=>line.map(local)),id,{axis:2,sign});
   for(const piece of parts)tris.push({...piece,pts:piece.pts.map(world),n:n.map(x=>x*sign)});
   return;
 }
 const u=(axis+1)%3,v=(axis+2)%3,n=[0,0,0];n[axis]=sign;
 const events=[],active=new Set();
 for(let [a,b] of segments){
   if(a[u]>b[u])[a,b]=[b,a];
   const width=b[u]-a[u];if(width<1e-10)continue;
   const at=x=>mix(a,b,(x-a[u])/width);
   events.push([a[u],at,true],[b[u],at,false]);
 }
 events.sort((a,b)=>a[0]-b[0]);
 let left;
 for(const [right,at,starts] of events){
   if(right-left>1e-10&&active.size){
     const mid=(left+right)/2;
     const lines=Array.from(active,f=>({f,y:f(mid)[v]})).sort((a,b)=>a.y-b.y);
     for(let i=1;i<lines.length;i+=2){
       const low=lines[i-1],high=lines[i];if(high.y-low.y<1e-10)continue;
       const a=low.f(left),b=low.f(right),c=high.f(right),d=high.f(left);
       if(c[v]-b[v]>1e-10)tris.push({pts:[a,b,c],n,id,plane:null,cap:true});
       if(d[v]-a[v]>1e-10)tris.push({pts:[a,c,d],n,id,plane:null,cap:true});
     }
   }
   if(starts)active.add(at);else active.delete(at);
   left=right;
 }
}

// Render triangles and their actual CAD edges into a transparent, depth-tested layer.
function hardware(canvas){
 const g=canvas.getContext('webgl',{antialias:true,alpha:true,preserveDrawingBuffer:false});
 if(!g)return null;
 const program=g.createProgram();
 function shader(type,src){
   const s=g.createShader(type);g.shaderSource(s,src);g.compileShader(s);
   if(!g.getShaderParameter(s,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(s));
   g.attachShader(program,s);g.deleteShader(s);
 }
 shader(g.VERTEX_SHADER,`attribute vec3 p,c; varying vec3 color; void main(){gl_Position=vec4(p,1.);color=c/255.;}`);
 shader(g.FRAGMENT_SHADER,`precision mediump float; varying vec3 color; void main(){gl_FragColor=vec4(color,1.);}`);
 g.linkProgram(program);
 if(!g.getProgramParameter(program,g.LINK_STATUS))throw Error(g.getProgramInfoLog(program));
 g.useProgram(program);g.bindBuffer(g.ARRAY_BUFFER,g.createBuffer());
 ['p','c'].forEach((name,i)=>{const loc=g.getAttribLocation(program,name);g.enableVertexAttribArray(loc);g.vertexAttribPointer(loc,3,g.FLOAT,false,24,12*i)});
 g.clearColor(0,0,0,0);g.depthFunc(g.LEQUAL);
 return (tris,lines,hidden,ghosts)=>{
   if(g.isContextLost())throw Error('WebGL');
   g.viewport(0,0,canvas.width,canvas.height);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);
   g.enable(g.DEPTH_TEST);
   const draw=(list,mode)=>{if(!list.length)return;g.bufferData(g.ARRAY_BUFFER,new Float32Array(list),g.STREAM_DRAW);g.drawArrays(mode,0,list.length/6)};
   g.enable(g.POLYGON_OFFSET_FILL);g.polygonOffset(1.2,3);draw(tris,g.TRIANGLES);
   if(ghosts?.length){
     // One temporary layer over the opaque depth buffer. Keep the GPU path
     // while orbiting or hovering large assemblies, including their CAD edges.
     g.depthMask(false);g.enable(g.BLEND);
     g.blendColor(0,0,0,ghostOpacity);g.blendFunc(g.CONSTANT_ALPHA,g.ONE_MINUS_CONSTANT_ALPHA);
     draw(ghosts,g.TRIANGLES);
     g.disable(g.BLEND);g.depthMask(true);
   }
   g.disable(g.POLYGON_OFFSET_FILL);draw(lines,g.LINES);
   if(hidden.length){g.depthFunc(g.GREATER);draw(hidden,g.LINES);g.depthFunc(g.LEQUAL)}
 };
}
// Fallback for machines without GPU acceleration. Linear interpolation is exact in orthographic view.
function raster(canvas){
 const ctx=canvas.getContext('2d');
 return (tri,lines,hidden=[],depthOnly=false,translucent=[])=>{
   const W=canvas.width,H=canvas.height,image=ctx.createImageData(W,H),pix=image.data;
   const zbuf=new Float32Array(W*H);zbuf.fill(2);
   const X=v=>(v+1)*W/2,Y=v=>(1-v)*H/2;
   // Order-independent, depth-tested weighted transparency. A transparent
   // surface occluded by an opaque part must never tint the foreground.
   const accum=translucent.length?new Float32Array(W*H*5):null;
   function fill(tri,blend){
   for(let i=0;i<tri.length;i+=blend?19:18){
     const x=X(tri[i]),y=Y(tri[i+1]),x2=X(tri[i+6]),y2=Y(tri[i+7]),x3=X(tri[i+12]),y3=Y(tri[i+13]);
     const x0=Math.max(0,Math.floor(Math.min(x,x2,x3))),x1=Math.min(W-1,Math.ceil(Math.max(x,x2,x3)));
     const y0=Math.max(0,Math.floor(Math.min(y,y2,y3))),y1=Math.min(H-1,Math.ceil(Math.max(y,y2,y3)));
     let a=x2-x,b=y2-y,c=x3-x,d=y3-y,det=a*d-b*c;
     if(Math.abs(det)<1e-8)continue;
     // A shared edge belongs to exactly one translucent triangle. Otherwise
     // the coverage sum shows diagonal seams on flat triangulated faces.
     const topLeft=(dx,dy)=>dy===0?dx>0:dy<0;
     const owned=(dx,dy)=>det>0?topLeft(dx,dy):topLeft(-dx,-dy);
     const edgeU=blend&&owned(-c,-d),edgeV=blend&&owned(a,b),edgeW=blend&&owned(c-a,d-b);
     a/=det;b/=det;c/=det;d/=det;
     for(let yy=y0;yy<=y1;yy++){
       let u=(x0+.5-x)*d-(yy+.5-y)*c,v=(yy+.5-y)*a-(x0+.5-x)*b;
       for(let xx=x0,k=yy*W+x0;xx<=x1;xx++,k++,u+=d,v-=b){
         const w=1-u-v;
         if(blend){
           if(u< -1e-10||v< -1e-10||w< -1e-10||
             (u<=1e-10&&!edgeU)||(v<=1e-10&&!edgeV)||(w<=1e-10&&!edgeW))continue;
         }else if(u< -1e-6||v< -1e-6||w< -1e-6)continue;
         const z=w*tri[i+2]+u*tri[i+8]+v*tri[i+14];if(z>zbuf[k])continue;
         if(blend){
           const opacity=tri[i+18],weight=opacity*Math.pow(Math.max(.05,1-z),3),p=5*k;
           for(let j=0;j<3;j++)accum[p+j]+=weight*(w*tri[i+3+j]+u*tri[i+9+j]+v*tri[i+15+j]);
           accum[p+3]+=weight;accum[p+4]+=(1-accum[p+4])*opacity;
           continue;
         }
         zbuf[k]=z;
         if(depthOnly)continue;
         for(let j=0;j<3;j++)pix[k*4+j]=w*tri[i+3+j]+u*tri[i+9+j]+v*tri[i+15+j];
         pix[k*4+3]=255;
       }
     }
   }
   }
   fill(tri,false);
   if(depthOnly)return zbuf;
   if(accum){
     fill(translucent,true);
     for(let p=0,k=0;p<accum.length;p+=5,k+=4){
       if(!accum[p+3])continue;
       const alpha=accum[p+4],bg=(1-alpha)*pix[k+3]/255;
       for(let j=0;j<3;j++)pix[k+j]=(alpha*accum[p+j]/accum[p+3]+bg*pix[k+j])/(alpha+bg);
       pix[k+3]=255*(alpha+bg);
     }
   }
   function strokes(lines,behind){
   for(let i=0;i<lines.length;i+=12){
     const x=X(lines[i]),y=Y(lines[i+1]),dx=X(lines[i+6])-x,dy=Y(lines[i+7])-y;
     const steps=Math.min(4*(W+H),Math.ceil(Math.hypot(dx,dy)*1.15))||1;
     for(let j=0;j<=steps;j++){
       const f=j/steps,xx=Math.floor(x+dx*f),yy=Math.floor(y+dy*f);
       if(xx<0||xx>=W||yy<0||yy>=H)continue;
       const k=yy*W+xx,z=lines[i+2]*(1-f)+lines[i+8]*f;
       if((z>zbuf[k]+.0009)!==behind)continue;
       pix[k*4]=lines[i+3];pix[k*4+1]=lines[i+4];pix[k*4+2]=lines[i+5];pix[k*4+3]=255;
     }
   }
   }
   strokes(lines,false);strokes(hidden,true);
   ctx.putImageData(image,0,0);
 };
}

// Small, screen-space depth samples darken creases without shading a sloped
// plane. A symmetric pair of neighbors cancels its linear depth gradient.
function ambientShade(layer,tri,w,h,scale){
 const r=Math.min(1,450/Math.max(w,h)),W=layer.width=Math.round(w*r),H=layer.height=Math.round(h*r);
 const z=raster(layer)(tri,[],[],true),ctx=layer.getContext('2d'),out=ctx.createImageData(W,H);
 const weight=scale*r;
 for(let y=5;y<H-5;y++)for(let x=5;x<W-5;x++){
   const i=y*W+x,v=z[i];if(v===2)continue;
   let occlusion=0;
   for(const j of [2,2*W,5,5*W,3*W+3,3*W-3]){
     const a=z[i-j],b=z[i+j];if(a===2||b===2)continue;
     occlusion+=clamp((2*v-a-b)*weight*.25,0,1);
   }
   out.data[i*4+3]=occlusion*19;
 }
 ctx.putImageData(out,0,0);
}
class CadView {
 constructor(canvas){
   this.canvas=canvas;this.ctx=canvas.getContext('2d');this.base=createLayer();this.surface=createLayer();
   try{this.drawGeometry=hardware(this.surface)}catch(e){this.surface=createLayer()}
   this.gpu=!!this.drawGeometry;
   if(!this.drawGeometry)this.drawGeometry=raster(this.surface);
   this.grid=true;this.wire=false;this.dim=false;
   this.moves=[];this.frac=null;this.tool=6;this.model=null;
   this.center=[0,0,0];this.span=100;this.scale=1;this.offset=[0,0];
   this.target=null;this.perspective=false;this.distance=2.5;this.history=[];this.standard=null;
   this.style='edges';this.shadows=true;this.studio35=true;this.opacity=1;this.paints=new Map();this.alphas=new Map();this.light=null;
   this.yaw=.54;this.elevation=.647;this.roll=0;this.ratio=1;this.selected=null;
   this.onPoint=null;this.onPick=null;this.onHover=null;this.onOrbit=null;
   this.onFace=null;this.onMateFace=null;this.selectedFace=null;this.hoverFace=null;this.section=null;
   this._onEdge=null;this.selectedEdges=new Set();this.hoverEdge=null;
   this.pointers=new Map();this.bind();
   this.ro=new ResizeObserver(()=>this.resize());this.ro.observe(canvas);this.resize();
 }
 destroy(){this.endNav41(false);this.ro.disconnect();this.events.abort();cancelAnimationFrame(this.raf)}
 resize(){
   const rect=this.canvas.getBoundingClientRect();if(rect.width<1||rect.height<1)return;
   const r=Math.min(window.devicePixelRatio||1,2,3200/Math.max(rect.width,rect.height));
   const w=Math.round(rect.width*r),h=Math.round(rect.height*r);
   if(this.W===rect.width&&this.H===rect.height&&this.ratio===r)return;
   this.W=rect.width;this.H=rect.height;this.ratio=r;
   this.canvas.width=this.base.width=w;this.canvas.height=this.base.height=h;
   this.fit();this.invalidate();
 }
 axes(){
   const snap=n=>Math.abs(n)<1e-12?0:n;
   const a=this.yaw,b=this.elevation,s=snap(Math.sin(a)),c=snap(Math.cos(a)),q=snap(Math.sin(b)),p=snap(Math.cos(b));
   this.right=[c,s,0];this.up=[-s*q,c*q,p];this.eye=[s*p,-c*p,q];
   if(this.roll){
     const r=this.right,u=this.up,C=snap(Math.cos(this.roll)),S=snap(Math.sin(this.roll));
     this.right=r.map((x,i)=>x*C+u[i]*S);this.up=u.map((x,i)=>x*C-r[i]*S);
   }
 }
 project(v){
   const p=sub(v,this.target||this.center),z=dot(p,this.eye);
   // Interpolate z/(1-z/D) in screen space. It stays affine across each
   // projected triangle for both the depth buffer and CPU picking.
   const q=this.perspective?1/Math.max(.03,1-z/(this.distance*(this.blank44?.span||this.span))):1;
   return [this.W/2+this.offset[0]+this.scale*q*dot(p,this.right),this.H/2+this.offset[1]-this.scale*q*dot(p,this.up),z*q];
 }
 unproject(x,y,depth){
   const u=(x-this.W/2-this.offset[0])/this.scale,v=(this.H/2+this.offset[1]-y)/this.scale;
   const q=this.perspective?1+depth/(this.distance*(this.blank44?.span||this.span)):1;
   return (this.target||this.center).map((n,k)=>n+(this.right[k]*u+this.up[k]*v+this.eye[k]*depth)/q);
 }
 direction(p){
   if(!this.perspective)return this.eye;
   const v=sub(p,this.target||this.center);
   return this.eye.map((n,k)=>n-v[k]/(this.distance*(this.blank44?.span||this.span)));
 }
 topPoint(x,y){
   const p=this.unproject(x,y,0),d=this.direction(p);
   if(Math.abs(d[2])<.025)return null;
   return [0,1].map(k=>p[k]-d[k]*p[2]/d[2]);
 }
 hit(x,y){
   return this.stock&&this.model?.features?.find(f=>xy(f,x,y)<=.05)?.id||'stock';
 }
 // Project once per camera position. Horizontal bands keep point queries local.
 pickData(){
   if(this.screen)return this.screen;
   const bands=Array.from({length:Math.ceil(this.H/32)+1},()=>[]);
   for(const {pts,n,id,plane,source} of this.tris){
     if(dot(n,this.direction(pts[0]))<=0)continue;
     const a=this.project(pts[0]),p=this.project(pts[1]),q=this.project(pts[2]);
     const b=sub(p,a),c=sub(q,a),det=b[0]*c[1]-b[1]*c[0];
     if(Math.abs(det)<1e-9)continue;
     const tri={a,b,c,det,id,plane,source,left:Math.min(a[0],p[0],q[0]),right:Math.max(a[0],p[0],q[0])};
     const first=Math.max(0,Math.floor(Math.min(a[1],p[1],q[1])/32));
     const last=Math.min(bands.length-1,Math.floor(Math.max(a[1],p[1],q[1])/32));
     for(let i=first;i<=last;i++)bands[i].push(tri);
   }
   const edges=this.components.size?[]:this.edges.filter(e=>!e.cap).map(({number,poly})=>({number,points:poly.map(v=>this.project(v))}));
   return this.screen={bands,edges};
 }
 ray(x,y){
   let depth=-Infinity,id=null,plane=null,source=null,rank=-1;
   const ghosts=this.ghost26;
   for(const t of this.pickData().bands[Math.floor(y/32)]||[]){
     if(x<t.left||x>t.right)continue;
     const {a,b,c,det}=t,dx=x-a[0],dy=y-a[1];
     const u=(dx*c[1]-dy*c[0])/det,v=(dy*b[0]-dx*b[1])/det;
     if(u< -1e-7||v< -1e-7||u+v>1.0000001)continue;
     const z=a[2]+b[2]*u+c[2]*v;
     // Prefer the nearest solid behind a ghost. If only ghosts are under
     // the cursor, they remain selectable, with the first mate picked last.
     const priority=ghosts?.has(t.id)?t.id===this.ghostSkip26?0:1:2;
     if(priority>rank||priority===rank&&z>depth){
       rank=priority;depth=z;id=t.id;plane=t.plane;source=t.source;
     }
   }
   return {id,depth,plane,source};
 }
 faceAt(x,y){
   const {plane,id,depth,source}=this.ray(x,y);
   return {id:plane,point:Number.isFinite(depth)?this.unproject(x,y,depth):null,featureId:id,source};
 }
 pick(x,y){
   if(!this.mesh)return null;
   const plane=this.topPoint(x,y);
   // The opening of a through hole is selectable even where the ray misses the mesh.
   if(!this.section&&this.stock&&this.eye[2]>0&&plane&&xy(this.stock,...plane)<=.05)return this.hit(...plane);
   return this.ray(x,y).id;
 }
 edgeVisible(p){
   const tolerance=Math.max(this.span*1e-7,Math.min(.04,.5/this.scale));
   return this.wire||p[2]+tolerance>=this.ray(p[0],p[1]).depth;
 }
 edgeAt(x,y,radius=8,hit=null){
   if(!this.mesh||this.components.size)return null;
   let best=radius*radius,depth=-Infinity,id=null;
   for(const {number,points} of this.pickData().edges){
     for(let i=1;i<points.length;i++){
       const a=points[i-1],b=points[i],dx=b[0]-a[0],dy=b[1]-a[1],len=dx*dx+dy*dy;
       if(len<1e-8)continue;
       const t=clamp(((x-a[0])*dx+(y-a[1])*dy)/len,0,1);
       const p=mix(a,b,t),d=(x-p[0])**2+(y-p[1])**2;
       if(d>best+1e-6||(Math.abs(d-best)<1e-6&&p[2]<=depth)||!this.edgeVisible(p))continue;
       best=d;depth=p[2];id=number;
       if(hit)hit.point=this.unproject(...p);
     }
   }
   return id;
 }
 get onEdge(){return this._onEdge}
 set onEdge(fn){
   this._onEdge=fn;this.hoverEdge=null;this.invalidate();
 }
 setEdges(ids){this.selectedEdges=new Set(ids||[]);this.invalidate(false)}
 hover(id){if(this.hoverEdge!==id){this.hoverEdge=id;this.invalidate(false)}}
 setFace(id){
   const next=id>0?id:null;
   if(this.selectedFace===next)return;
   this.selectedFace=next;this.changed=true;this.invalidate(false);
 }
 hoverPlane(id){
   const next=id>0?id:null;
   if(this.hoverFace===next)return;
   this.hoverFace=next;this.changed=true;this.invalidate(false);
 }
 get faceHandler(){
   if(!this.mesh?.facePlanes?.length||this.mesh.facePlanes.length!==this.mesh.faces.length)return null;
   return this.components.size?this.onMateFace:this.onFace;
 }
 setModel(model,replacing=false){this.model=model;if(this.mesh&&!replacing)this.prepare();this.invalidate()}
 setMesh(data,fit=true,anchor=null){
   // A mate preview changes the assembly bounds. Keep its stationary
   // reference at the same pixel even when the new bounds have a new centre.
   const pin=anchor&&!fit&&this.home?this.project(anchor):null;
   if(this.mesh!==data){this.blank44=null;this.selectedFace=null;this.target=null;if(this.canvas?.id==='view')window.Measure34?.clear()}
   this.endNav41(false);this.navBoxes41=undefined;this.detail42=null;this.mesh=data;this.hoverEdge=null;
   if(!data?.vertices?.length&&!data?.sketchOnly){this.mesh=null;this.lo=this.hi=this.original=null;this.invalidate();return}
   // Curved solids seldom have vertices exactly at their geometric extrema.
   const [lo,hi]=data.bounds||[[Infinity,Infinity,Infinity],[-Infinity,-Infinity,-Infinity]];
   if(!data.bounds)for(const v of data.vertices)for(let i=0;i<3;i++){lo[i]=Math.min(lo[i],v[i]);hi[i]=Math.max(hi[i],v[i])}
   this.lo=lo;this.hi=hi;this.center=mix(lo,hi,.5);this.span=dist(lo,hi)||1;
   this.prepare();
   if(fit||!this.home)this.fit();
   else if(pin){
     const next=this.project(anchor);
     this.offset[0]+=pin[0]-next[0];
     this.offset[1]+=pin[1]-next[1];
   }
   this.invalidate();
 }
 prepare(){
   const {vertices,faces,edges=[],edgeIds=[],components=[],facePlanes=[]}=this.mesh;
   const faceOwner=new Array(faces.length),edgeOwner=new Array(edges.length);
   this.components=new Map();
   components.forEach(({id,faceStart,faceCount,edgeStart,edgeCount},i)=>{
     faceOwner.fill(id,faceStart,faceStart+faceCount);
     edgeOwner.fill(id,edgeStart,edgeStart+edgeCount);
     this.components.set(id,metals[i%metals.length]);
   });
   this.stock=components.length?null:this.model?.stock;
   // Average only adjoining smooth faces, never across machined corners.
   const normals=new Map();
   this.tris=faces.map(([a,b,c],index)=>{
     const pts=[vertices[a],vertices[b],vertices[c]],n=normal(sub(pts[1],pts[0]),sub(pts[2],pts[0]));
     const m=mix(mix(pts[0],pts[1],.5),pts[2],1/3);
     const id=faceOwner[index]??(m[2]<-.00001&&n[2]>-.98?this.hit(m[0],m[1]):'stock');
     const groups=pts.map(p=>{
       const key=(faceOwner[index]||'')+'/'+p.map(x=>Math.round(x*1e5)).join('/');
       let all=normals.get(key);if(!all)normals.set(key,all=[]);
       let group=all.find(g=>dot(g.first,n)>.92);
       if(!group){group={first:n,sum:[0,0,0]};all.push(group)}
       for(let i=0;i<3;i++)group.sum[i]+=n[i];return group;
     });
     return {pts,n,id,groups,plane:facePlanes[index]??null,source:this.mesh.faceSources?.[index]??null};
   });
   for(const list of normals.values())for(const g of list)g.sum=unit(g.sum);
   this.edges=[];
   for(const [i,poly] of edges.entries()){
     if(poly.length<2)continue;
     const a=poly[0],b=poly[poly.length-1],id=edgeOwner[i]??this.hit(a[0],a[1]);
     const def=id==='stock'?this.stock:this.stock&&this.model?.features?.find(x=>x.id===id);
     const smooth=def&&(def.r>0||def.type==='hole'||def.type==='disc');
     const vertical=Math.abs(a[2]-b[2])>.00001&&Math.hypot(a[0]-b[0],a[1]-b[1])<.0001;
     this.edges.push({poly,id,seam:vertical&&smooth,number:edgeIds[i]??i+1});
   }
   for(const poly of this.mesh.threadLines||[])this.edges.push({poly,id:'stock',seam:false,cap:true,number:null});
   this.original={tris:this.tris,edges:this.edges};
   if(this.section)this.slice();
 }
 setSection(axis,offset=0,reverse=false){
   this.setSections(axis==null||axis===''?[]:[{axis,offset,reverse}]);
 }
 setSections(input){
   if(!Array.isArray(input)||input.length>3)throw new RangeError('En fazla üç kesit düzlemi seçin.');
   const sections=input.map(({axis,offset=0,reverse=false})=>{
     const k=typeof axis==='string'?['x','y','z'].indexOf(axis.toLowerCase()):axis;
     const orientation=Array.isArray(k)&&k.length===3&&k.every(Number.isFinite)&&Math.hypot(...k)>1e-10;
     if((!orientation&&![0,1,2].includes(k))||!Number.isFinite(Number(offset)))throw new RangeError('Kesit ekseni veya konumu geçersiz.');
     return {...(orientation?{direction:unit(k)}:{axis:k}),offset:Number(offset),sign:reverse?-1:1};
   });
   this.sections=sections;this.section=sections[0]||null;
   if(this.original)this.slice();
   this.invalidate();
 }
 clipLine(a,b,plane){
   if(!plane){
     for(const sec of this.sections||[]){
       const result=this.clipLine(a,b,sec);if(!result)return null;
       [a,b]=result;
     }
     return [a,b];
   }
   const {axis,offset,sign,direction}=plane;
   const da=((direction?dot(a,direction):a[axis])-offset)*sign,db=((direction?dot(b,direction):b[axis])-offset)*sign;
   if(da<=0&&db<=0)return [a,b];
   if(da>=0&&db>=0)return null;
   const cut=mix(a,b,da/(da-db));
   return da<0?[a,cut]:[cut,b];
 }
 slice(){
   this.tris=this.original.tris;this.edges=this.original.edges;
   for(const sec of this.sections||[])this.slicePlane(sec);
 }
 slicePlane(sec){
   const {tris,edges}=this;
   const {axis,offset,sign,direction}=sec;
   const clipped=[],outlines=[],contours=new Map();
   for(const tri of tris){
     const {pts}=tri,groups=tri.groups||pts.map(()=>({sum:tri.n}));
     const d=pts.map(p=>((direction?dot(p,direction):p[axis])-offset)*sign).map(x=>Math.abs(x)<1e-10?0:x);
     if(d.every(v=>v<=0)){
       if(d.some(v=>v<0)||(direction?dot(tri.n,direction):tri.n[axis])*sign>0)clipped.push(tri);
       continue;
     }
     if(d.every(v=>v>0))continue;
     const polygon=[],smooth=[],cuts=[];
     for(let i=0;i<3;i++){
       const j=(i+1)%3;
       if(d[i]<=0){polygon.push(pts[i]);smooth.push(groups[i])}
       if((d[i]>0)===(d[j]>0))continue;
       const t=d[i]/(d[i]-d[j]),p=mix(pts[i],pts[j],t);
       if(!direction)p[axis]=offset;cuts.push(p);
       if(d[i]===0||d[j]===0)continue;
       polygon.push(p);smooth.push({sum:unit(mix(groups[i].sum,groups[j].sum,t))});
     }
     for(let i=2;i<polygon.length;i++){
       const indices=[0,i-1,i];
       clipped.push({...tri,pts:indices.map(j=>polygon[j]),groups:indices.map(j=>smooth[j])});
     }
     if(cuts.length!==2||dist(...cuts)<1e-10)continue;
     const id=this.components.size?tri.id:'stock';
     if(!contours.has(id))contours.set(id,[]);
     contours.get(id).push(cuts);outlines.push({poly:cuts,cap:true,id});
   }
   for(const [id,segments] of contours)capSection(clipped,segments,id,sec);
   for(const edge of edges){
     for(let i=1;i<edge.poly.length;i++){
       const poly=this.clipLine(edge.poly[i-1],edge.poly[i],sec);
       if(poly)outlines.push({...edge,poly});
     }
   }
   this.tris=clipped;this.edges=outlines;
 }
 setPath(moves,dia,kind=null){
   this.operation37=kind;this.hideLinks37=false;
   this.moves=moves||[];this.tool=dia||6;this.frac=null;this.lengths=[0];this.total=0;
   for(let i=1;i<this.moves.length;i++){this.total+=dist(this.moves[i],this.moves[i-1]);this.lengths.push(this.total)}
   this.invalidate(false);
 }
 progress(f){this.frac=f==null?null:clamp(f,0,1);this.invalidate(false)}
 setGrid(on){this.grid=!!on;this.invalidate()}
 setWire(on){this.wire=!!on;this.invalidate()}
 setDimensions(on){
   this.dim=!!on;
   if(this.scale===this.home&&!this.offset.some(Boolean))this.fit();
   this.invalidate();
 }
 highlight(id){if(this.selected!==id){this.selected=id;this.invalidate()}}
 // Capture absolute projection before a placement changes the assembly bounds.
 keepFrame26(){
   const target=(this.target||this.center).slice(),scale=this.scale,pan=this.offset.slice(),distance=this.span*this.distance;
   return ()=>{
     this.target=target;
     if(this.perspective)this.distance=distance/this.span;
     this.fit();this.scale=scale;this.offset=pan;this.invalidate();
   };
 }
 camera(){
   return {yaw:this.yaw,elevation:this.elevation,roll:this.roll,perspective:this.perspective,
     distance:this.distance,zoom:this.scale*this.span/Math.min(this.W,this.H),
     pan:[this.offset[0]/this.W,this.offset[1]/this.H],
     target:this.target?sub(this.target,this.center).map(x=>x/this.span):null};
 }
 remember(){
   if(!this.mesh||!this.home)return;
   const state=this.camera();
   if(JSON.stringify(state)===JSON.stringify(this.history.at(-1)))return;
   this.history.push(state);if(this.history.length>32)this.history.shift();
 }
 restoreCamera(state){
   if(!state)return;
   this.yaw=state.yaw;this.elevation=state.elevation;this.roll=state.roll;
   this.perspective=state.perspective;this.distance=state.distance;
   this.target=state.target?.map((x,i)=>x*this.span+this.center[i])||null;
   this.fit();
   this.scale=clamp(state.zoom*Math.min(this.W,this.H)/this.span,this.home*.1,this.home*40);
   this.offset=[state.pan[0]*this.W,state.pan[1]*this.H];this.invalidate();
 }
 previous(){
   const current=JSON.stringify(this.camera());
   while(this.history.length){
     const c=this.history.pop();
     if(JSON.stringify(c)!==current){this.restoreCamera(c);return true}
   }
   return false;
 }
 orient(eye,right){
   const [x,y,z]=unit(eye);
   this.yaw=Math.hypot(x,y)<1e-10?0:Math.atan2(x,-y);
   this.elevation=Math.asin(clamp(z,-1,1));this.roll=0;this.axes();
   if(right)this.roll=Math.atan2(dot(right,this.up),dot(right,this.right));
   this.axes();
 }
 setView(name){
   this.remember();this.target=null;
   const quarter=Math.PI/2;
   const angles={iso:[Math.PI/4,Math.asin(1/Math.sqrt(3))],dimetric:[Math.atan(1/3),Math.atan(1/Math.sqrt(10))],trimetric:[.54,.647],top:[0,quarter],bottom:[0,-quarter],
     front:[0,0],back:[Math.PI,0],right:[quarter,0],left:[-quarter,0]};
   if(angles[name]){
     [this.yaw,this.elevation]=angles[name];this.roll=0;
     if(this.standard){
       const {right,up,eye}=this.standard;
       const map=([x,y,z])=>right.map((r,i)=>x*r-y*eye[i]+z*up[i]);
       this.axes();this.orient(map(this.eye),map(this.right));
     }
   }
   this.fit();this.invalidate();
 }
 faceNormal(plane){
   this.remember();this.target=null;this.orient(plane.normal,plane.u);
   this.fit();this.invalidate();
 }
 fit(){
   this.offset=[0,0];this.axes();
   if(!this.mesh||!this.W)return;
   let w=.001,h=.001;
   const points=this.mesh.sketchOnly?Array.from({length:8},(_,i)=>this.lo.map((x,j)=>i&(1<<j)?this.hi[j]:x)):this.mesh.vertices;
   for(const group of [points,this.blank44?.points||[]])for(const p of group){
     const v=sub(p,this.target||this.center);
     const k=this.perspective?1/(1-dot(v,this.eye)/(this.distance*(this.blank44?.span||this.span))):1;
     w=Math.max(w,k*Math.abs(dot(v,this.right)));h=Math.max(h,k*Math.abs(dot(v,this.up)));
   }
   let scale=Math.min(.395*this.W/w,.345*this.H/h);
   if(this.dim){
     const half=sub(this.hi,this.center);
     const extent=axis=>Math.max(.001,dot(half,axis.map(Math.abs)));
     scale=Math.min(scale,Math.max(25,this.W/2-56)/extent(this.right),Math.max(25,this.H/2-56)/extent(this.up));
   }
   this.scale=this.home=scale;
 }
 zoom(factor,x=this.W/2,y=this.H/2,remember=true){
   if(!this.home)return;if(remember)this.remember();
   const z=clamp(this.scale*factor,this.home*.12,this.home*28)/this.scale;
   this.offset=this.offset.map((v,i)=>v*z+(1-z)*(i?y-this.H/2:x-this.W/2));
   this.scale*=z;this.invalidate();
 }
 frame(x,y,w,h){
   if(w<1||h<1||!this.home)return;
   this.remember();
   const k=clamp(this.scale*Math.min(this.W/w,this.H/h)*.87,this.home*.12,this.home*28)/this.scale;
   this.offset=[(this.offset[0]+this.W/2-x)*k,(this.offset[1]+this.H/2-y)*k];
   this.scale*=k;this.invalidate();
 }
 bind(){
   const c=this.canvas;this.events=new AbortController();
   const listen=(event,fn)=>c.addEventListener(event,fn,{passive:false,signal:this.events.signal});
   c.style.touchAction='none';
   const pos=e=>{const b=c.getBoundingClientRect();return [e.clientX-b.left,e.clientY-b.top]};
   const gap=()=>{const [a,b]=this.pointers.values();return Math.hypot(a[0]-b[0],a[1]-b[1])};
   let mode,previousMiddle,canTranslate=false,lastWheel=-Infinity;
   listen('contextmenu',e=>e.preventDefault());
   listen('auxclick',e=>{if(e.button===1)e.preventDefault()});
   listen('wheel',e=>{
     e.preventDefault();previousMiddle=null;
     if(c.id==='view'&&window.Move26?.wheel?.(this,e,pos(e)))return;
     if(c.id==='view'&&e.shiftKey&&window.Insert26?.depth?.(this,pos(e),e))return;
     this.beginNav41(true);
     this.zoom(Math.exp(clamp(-e.deltaY*(e.deltaMode ? .045 : .0013)*(window.System9?.value.zoom||1)*(window.System9?.value.reverse?-1:1),-.6,.6)),...pos(e),e.timeStamp-lastWheel>300);
     lastWheel=e.timeStamp;
   });
   listen('dblclick',e=>{if(c.id==='view'&&(window.Insert26?.active?.()||window.Move26?.active?.()))return;if(e.button===0&&!this.onPoint&&!this.onEdge&&!this.onMateFace)this.setView('fit')});
   listen('pointerleave',()=>{this.hover(null);this.hoverPlane(null)});
   listen('pointerdown',e=>{
     if(c.id==='view'&&window.Move26?.active?.()&&!this.pointers.size){e.preventDefault();return}
     this.endNav41();
     e.preventDefault();const p=pos(e);c.setPointerCapture(e.pointerId);
     this.pointers.set(e.pointerId,p);this.start=p;this.dragged=this.pointers.size>1;
     if(this.dragged&&c.id==='view')window.Move26?.cancel();
     canTranslate=!this.dragged&&c.id==='view'&&window.Move26?.canStart?.(this,e);
     if(this.pointers.size===2)this.remember();
     if(e.button===1)mode=e.ctrlKey?'pan':e.shiftKey?'zoom':'orbit';
     else mode=e.button===0&&!e.shiftKey?'orbit':'pan';
     if(e.button!==1||mode!=='orbit')previousMiddle=null;
   });
   listen('pointermove',e=>{
     const p=pos(e),old=this.pointers.get(e.pointerId);
     if(!old){
       if(c.id==='view'&&window.Insert26?.move?.(this,p))return;
       const v=this.topPoint(...p);if(v)this.onHover?.(...v);
       if(this.onEdge)this.hover(this.edgeAt(...p));
       this.hoverPlane(!this.onEdge&&!this.onPoint&&this.faceHandler?this.ray(...p).plane:null);
       return;
     }
     const dx=p[0]-old[0],dy=p[1]-old[1];
     if(!this.dragged&&Math.hypot(p[0]-this.start[0],p[1]-this.start[1])<3)return;
     if(!this.dragged&&canTranslate&&window.Move26?.begin(this,e,this.start,p)){
       mode='translate';this.dragged=true;
       this.pointers.set(e.pointerId,p);return;
     }
     if(mode==='translate'){
       window.Move26?.move(this,e.pointerId,p);
       this.pointers.set(e.pointerId,p);return;
     }
     if(!this.dragged){this.remember();if(mode==='orbit')this.onOrbit?.()}
     previousMiddle=null;
     this.dragged=true;
     if(this.pointers.size===2){
       const last=gap();this.pointers.set(e.pointerId,p);
       const [a,b]=this.pointers.values();
       if(last>1)this.zoom(gap()/last,(a[0]+b[0])/2,(a[1]+b[1])/2,false);
       this.offset[0]+=dx/2;this.offset[1]+=dy/2;
     }else if(mode==='zoom'){
       this.zoom(Math.exp(-dy*.01),...this.start,false);
     }else if(mode==='pan'){
       this.offset[0]+=dx;this.offset[1]+=dy;
     }else{
       this.yaw-=dx*.008;this.elevation=clamp(this.elevation+dy*.008,-Math.PI/2,Math.PI/2);
       this.axes();
     }
     this.beginNav41();this.pointers.set(e.pointerId,p);this.invalidate();
   });
   listen('pointerup',e=>{
     if(!this.pointers.delete(e.pointerId))return;
     if(!this.pointers.size)this.endNav41();
     if(mode==='translate'){window.Move26?.finish(this,e.pointerId,pos(e));return}
     if(this.dragged||mode!=='orbit')return;
     const p=pos(e);
     // Browsers normally emit dblclick only for the primary button.
     if(e.button===1){
       if(previousMiddle&&e.timeStamp-previousMiddle.time<450&&
          Math.hypot(p[0]-previousMiddle.x,p[1]-previousMiddle.y)<=5){
         previousMiddle=null;this.setView('fit');
       }else previousMiddle={time:e.timeStamp,x:p[0],y:p[1]};
       return;
     }
     if(e.button!==0)return;
     if(c.id==='view'&&window.Insert26?.place?.(this,p))return;
     if(c.id==='view'&&window.Bend26?.active())return;
     if(c.id==='view'&&(window.SketchFeature?.active()||window.DirectDrag?.active()))return;
     if(c.id==='view'&&window.InlineTools?.active()){
       if(InlineTools.allowFacePick()&&this.faceHandler){const {id,point,featureId,source}=this.faceAt(...p);this.faceHandler(id,point,featureId,source)}
       return
     }
     if(c.id==='view'&&this.components.size&&!this.onPoint&&!this.onEdge&&window.Mate26?.pick(this,p,e))return;
     if(c.id==='view'&&!this.onPoint&&!this.onEdge&&window.Context26?.edge(this,p,e))return;
     if(c.id==='view'&&window.Select9?.pick(...p,e))return;
     if(c.id==='view'&&!this.onPoint&&!this.onEdge&&window.SketchFlow?.pick(this,p))return;
     if(this.onEdge){const id=this.edgeAt(...p,e.pointerType==='touch'?15:8);if(id!=null)this.onEdge(id)}
     else if(this.onPoint){const v=this.topPoint(...p);if(v)this.onPoint(...v)}
     else if(this.faceHandler){const {id,point,featureId,source}=this.faceAt(...p);this.faceHandler(id,point,featureId,source)}
     else if(this.onPick){const id=this.pick(...p);if(id)this.onPick(id)}
   });
   for(const event of ['lostpointercapture','pointercancel'])listen(event,e=>{
     this.pointers.delete(e.pointerId);
     if(!this.pointers.size)this.endNav41();
     if(c.id==='view')window.Move26?.interrupted?.(e.pointerId);
   });
 }
 navigation42(){
   if(this.full42||!this.mesh||!this.components?.size||this.section||this.moves?.length||this.onPoint||this.onEdge)return false
   const ids=[this.moving26?.id,this.selected,...(this.mateMarks26?.keys()||[])].filter(id=>id&&this.components.has(id))
   const key=JSON.stringify([...new Set(ids)])
   if(this.navBoxes41===undefined||this.navKey42!==key){
     this.navKey42=key
     const keep=new Set(ids)
     this.navBoxes41=buildNavBoxes(this.mesh,this.lo,this.hi,keep)
     const rows=this.navBoxes41&&keep.size?this.mesh.components.filter(c=>keep.has(c.id)&&c.faceCount):[]
     this.detail42=rows.length?rows:null
   }
   return !!this.navBoxes41
 }
 beginNav41(wheel=false){
   if(this.canvas.id==='view'&&window.Insert26?.active?.())return
   if(!this.navigation42())return
   this.navMoving41=true;
   clearTimeout(this.navTimer41);
   if(wheel)this.navTimer41=setTimeout(()=>this.endNav41(),NAV_IDLE_MS);
 }
 endNav41(redraw=true){
   if(this.navTimer41!=null)clearTimeout(this.navTimer41);this.navTimer41=null;
   if(!this.navMoving41)return;
   this.navMoving41=false;if(redraw)this.invalidate();
 }
 drawNav41(ctx){
   if(this.detail42){
     const src=this.moving26||this
     const tris=[],edges=[]
     for(const c of this.detail42){
       for(let i=0;i<c.faceCount;i++)tris.push(src.tris[c.faceStart+i])
       for(let i=0;i<c.edgeCount;i++)edges.push(src.edges[c.edgeStart+i])
     }
     this.geometry(ctx,{tris,edges,extra:src.extra})
   }
   ctx.save();ctx.beginPath();ctx.strokeStyle='#486f91';ctx.lineWidth=.8;
   for(const box of this.navBoxes41){
     const points=box.map(p=>this.project(p));
     if(points.some(p=>!Number.isFinite(p[0])||!Number.isFinite(p[1])))continue;
     for(const [a,b] of BOX_EDGES){
       ctx.moveTo(points[a][0],points[a][1]);ctx.lineTo(points[b][0],points[b][1]);
     }
   }
   ctx.stroke();ctx.font='12px system-ui';ctx.fillStyle='#405970';
   ctx.fillText('Hafif görünüm · hareket sırasında',12,20);ctx.restore();
 }
 invalidate(full=true){
   if(full){this.changed=true;this.screen=null;this.hoverEdge=null;this.hoverFace=null}
   if(!this.raf)this.raf=requestAnimationFrame(()=>{this.raf=0;this.draw()});
 }
 appearance(map,id,plane,source){
   if(!map?.size)return;
   const component=this.components.has(id);
   const face=component?'partface:'+id+':'+source:'face:'+(source||plane);
   return map.get(face)??map.get((component?'component:':'feature:')+id)??map.get('body');
 }
 color(p,n,id,plane,source){
   const metal=this.components.get(id);
   const paint=this.appearance(this.paints,id,plane,source);
   const rgb=this.studio35!==false&&this.style!=='toon'
     ?this.studioColor35(p,n,id,metal,paint):this.classicColor(p,n,id,metal,paint);
   return (this.multiNodes9?.size?this.multiNodes9.has(id):this.selected===id&&id!=='stock')?mix(rgb,[24,111,233],metal ? .55 : .42):rgb;
 }
 studioColor35(p,n,id,metal,paint){
   // Analytic matcap: smooth camera-space normals sweep the two strip
   // reflections across turns and fillets. No environment map or extra pass.
   const x=dot(n,this.right),y=dot(n,this.up),facing=clamp(dot(n,this.eye),0,1);
   const grazing=1-facing,flat=n[2]*n[2],key=dot(n,this.light?.direction||defaultKey35);
   const dx=p[0]-this.center[0],dy=p[1]-this.center[1],dz=p[2]-this.center[2];
   const r=this.right,t=this.up;
   // Affine variation avoids a visible diagonal across triangulated planes.
   const grad=((t[0]*dx+t[1]*dy+t[2]*dz)*32-(r[0]*dx+r[1]*dy+r[2]*dz)*44)/this.span;
   const strips=82*softbox35((x+.52)*6)+68*softbox35((x-.38)*8)-19*softbox35((x+.045)*5);
   const shine=strips*(1-.72*flat)+18*softbox35((y-.8)*3)+32*grazing*grazing*grazing;
   const intensity=this.light?.intensity??1,ambient=this.light?.ambient??0;
   let light=98+22*n[2]+26*y-6*x+40*key+7*facing+29*flat+clamp(grad,-31,31);
   if(!metal&&id!=='stock'){
     const depth=(this.hi[2]-p[2])/(this.hi[2]-this.lo[2]||1);
     light=light*.83-16*depth;
   }
   // Keep a neutral highlight on tinted coatings while retaining dark paint.
   if(paint)return paint.map(c=>clamp(((c+8)*light/194+shine*(.34+.66*c/255))*intensity+ambient,3,254));
   // Fill dark faces enough to keep the actual CAD edges legible.
   const tone=light+shine,value=(tone<108?108+(tone-108)*.55:tone)*intensity+ambient;
   const tint=clamp((248-value)/95,.38,1);
   return [clamp((value-13*tint)*(metal?.[0]??1),9,247),
     clamp((value+3*tint)*(metal?.[1]??1),9,249),clamp((value+17*tint)*(metal?.[2]??1),9,251)];
 }
 classicColor(p,n,id,metal,paint){
   const z=(p[2]-this.lo[2])/(this.hi[2]-this.lo[2]||1),inner=!metal&&id!=='stock',top=n[2]>.98;
   const gloss=dot(this.right,n),dir=dot(n,[-.34,-.85,.62]),view=dot(this.eye,n);
   let val;
   if(top){
     const relative=sub(p,this.center),u=dot(this.right,relative)/this.span,v=dot(this.up,relative)/this.span;
     val=193-36*u+18*v+10*Math.cos(4*u+1.5*v);
     if(inner)val-=31+19*(1-z);
     else if(!this.stock)val-=18*(1-z);
   }else if(n[2]<-.98)val=140;
   else{
     val=79+45*dir+16*z+13*(1-view)+44*Math.exp(-Math.pow((gloss+.72)*5,2))+39*Math.exp(-Math.pow((gloss-.4)*7,2));
     if(inner)val=val*.79-22*(1-z);
   }
   const shift=top?13:18;
   if(this.light){
     const {direction,intensity,ambient}=this.light;
     val=(val+54*(dot(n,direction)-dir))*intensity+ambient;
   }
   if(this.style==='toon')val=Math.round(val/52)*52;
   return paint?paint.map(v=>clamp((v+8)*val/194,3,254)):
     [val-7,val+shift*.5,val+shift+6].map((v,i)=>clamp(v*(metal?.[i]??1),9,250));
 }
 geometry(ctx,subset42=null){
   const moving=subset42||this.moving26;
   const tris=[],translucent=[],lines=[],hidden=[],W=this.W,H=this.H,depthScale=(this.span+(moving?.extra||0))*(this.target?1.3:1)*(this.perspective?2.5:1);
   // Material alpha, multiple ghosts and software rendering use the weighted
   // transparency pass. A single temporary ghost on solid parts is cheaper.
   const ghostTris=this.gpu&&this.ghost26?.size===1&&this.opacity===1&&!this.alphas?.size?[]:null;
   const ink=this.style==='hidden'||this.style==='clean';
   const vert=(list,p,col,shift=0,dx=0,dy=0)=>{
     const [x,y,d]=this.project(p);
     list.push(2*(x+dx)/W-1,1-2*(y+dy)/H,-d/depthScale-shift,...col);
   };
   if(!this.wire){
     for(const {pts,n,groups,id,plane,cap,source} of moving?.tris||this.tris){
       if(dot(n,this.direction(pts[0]))<-1e-6)continue;
       const mateColor=this.mateMarks26?.get(id)?.get(source);
       const selected=(plane>0&&plane===this.selectedFace)||(source>0&&source===this.curved34)||this.multiFaces9?.has(plane>0?plane:-source),hot=plane>0&&plane===this.hoverFace;
       const alpha=this.appearance(this.alphas,id,plane,source)??this.opacity;
       const ghost=this.ghost26?.has(id);
       const opacity=ghost?Math.min(ghostOpacity,alpha):alpha;
       const target=ghost&&ghostTris?ghostTris:opacity<1?translucent:tris;
       for(let j=0;j<3;j++){
         let rgb=cap?[245,190,109]:ink?[250,251,253]:this.color(pts[j],this.style==='toon'?n:groups[j].sum,id,plane,source);
         if(mateColor)rgb=mix(rgb,mateColor,.76);
         else if(selected)rgb=mix(rgb,[16,112,243],this.faceTint??.61);
         else if(hot)rgb=mix(rgb,[62,155,255],.3);
         vert(target,pts[j],rgb);
       }
       if(target===translucent)target.push(opacity);
     }
   }
   let phase=0;
   const edge=(a,b,color)=>{
     const k=lines.length;
     vert(lines,a,color,.00025);vert(lines,b,color,.00025);
     if(this.wire||this.style!=='hidden')return;
     const dx=lines[k+6]-lines[k],dy=lines[k+7]-lines[k+1],dz=lines[k+8]-lines[k+2];
     const len=Math.hypot(dx*W,dy*H)/2;
     if(!len)return;
     const pt=t=>hidden.push(lines[k]+t*dx,lines[k+1]+t*dy,lines[k+2]+t*dz-.0004,123,140,161);
     for(let d=-phase;d<len;d+=Math.max(8,len/1200)){
       if(d+4<=0)continue;
       pt(Math.max(d/len,0));pt(Math.min((d+4)/len,1));
     }
     phase=(phase+len)%8;
   };
   if(this.style!=='shade'||this.wire||this.onEdge)for(const {poly,id,seam,cap} of moving?.edges||this.edges){
     if(seam&&!this.wire&&!this.onEdge)continue;
     const highlight=(this.multiNodes9?.size?this.multiNodes9.has(id):id===this.selected&&id!=='stock');
     const col=cap?[149,79,18]:this.ghost26?.has(id)?[126,164,197]:highlight?[0,70,180]:this.wire?[54,77,104]:[38,55,74];
     phase=0;for(let i=1;i<poly.length;i++)edge(poly[i-1],poly[i],col);
   }
   if(!subset42&&(ink||this.style==='toon')&&!this.wire){
     // The silhouette of a smooth cylinder is not an analytic B-rep edge.
     const seen=new Map(),N=this.mesh.vertices.length;
     for(const [i,face] of this.mesh.faces.entries()){
       const {n,pts}=(moving||this.original).tris[i],front=dot(n,this.direction(pts[0]))>0;
       for(let j=0;j<3;j++){
         const a=face[j],b=face[(j+1)%3],key=Math.min(a,b)*N+Math.max(a,b);
         if(!seen.has(key)){seen.set(key,front);continue}
         if(seen.get(key)!==front){
           const line=this.clipLine(pts[j],pts[(j+1)%3]);if(line)edge(...line,this.ghost26?.has(this.original.tris[i].id)?[126,164,197]:[38,55,74]);
         }
         seen.delete(key);
       }
     }
   }
   // Feed the real outer and inner wires through the geometry depth buffer.
   for(const plane of (subset42?[]:this.mesh.planes||[])){
     const selected=plane.id===this.selectedFace||this.multiFaces9?.has(plane.id);
     if((!selected&&plane.id!==this.hoverFace)||dot(plane.normal,this.direction(plane.origin))<=0)continue;
     const col=selected?(this.sketchRim?[54,96,132]:[0,62,178]):[6,112,213];
     for(const loop of plane.loops||[]){
       const poly=loop.map(([u,v])=>plane.origin.map((o,i)=>o+plane.u[i]*u+plane.v[i]*v));
       for(let i=0;i<poly.length;i++){
         const segment=this.clipLine(poly[i],poly[(i+1)%poly.length]);if(!segment)continue;
         const [a,b]=segment,d=sub(b,a),x=dot(d,this.right),y=dot(d,this.up),len=Math.hypot(x,y);
         if(len<1e-9)continue;
         for(const width of this.sketchRim?[0]:[-.65,0,.65]){
           const dx=y/len*width,dy=x/len*width;
           vert(lines,a,col,.0006,dx,dy);vert(lines,b,col,.0006,dx,dy);
         }
       }
     }
   }
   const r=Math.min(Math.max(this.ratio,1.25),3200/Math.max(W,H));
   const size=()=>{const w=Math.round(W*r),h=Math.round(H*r);if(this.surface.width!==w)this.surface.width=w;if(this.surface.height!==h)this.surface.height=h};
   let image=this.surface;
   if(translucent.length){
     image=this.alphaLayer??=createLayer();
     const scale=Math.min(r,1700/Math.max(W,H));
     image.width=Math.max(1,Math.round(W*scale));image.height=Math.max(1,Math.round(H*scale));
     raster(image)(tris,lines,hidden,false,translucent);
   }else{
   size();
   try{this.drawGeometry(tris,lines,hidden,ghostTris||undefined)}catch(e){
     this.surface=createLayer();size();this.gpu=false;this.drawGeometry=raster(this.surface);
     if(ghostTris)for(let i=0;i<ghostTris.length;i+=18)translucent.push(...ghostTris.slice(i,i+18),ghostOpacity);
     this.drawGeometry(tris,lines,hidden,false,translucent);
   }
   image=this.surface;
   }
   ctx.save();
   if(this.shadows&&!ink&&(!this.stock||this.section||this.perspective)&&!this.wire){
     ctx.shadowColor='rgba(39,55,75,.17)';ctx.shadowBlur=16*this.ratio;ctx.shadowOffsetY=6*this.ratio;
   }
   ctx.drawImage(image,0,0,W,H);ctx.restore();
   if(this.ambientShade&&!this.wire&&!ink){
     this.aoLayer??=createLayer();
     ambientShade(this.aoLayer,tris,W,H,depthScale*this.scale);
     ctx.save();ctx.globalAlpha=this.opacity;ctx.drawImage(this.aoLayer,0,0,W,H);ctx.restore();
   }
 }
 // Keep the loose part out of the model, depth buffer and hit testing until
 // the placement click. Reuse the viewport renderer and prepare normals once.
 placementLayer(data){
   const [lo,hi]=data.bounds,center=mix(lo,hi,.5),span=dist(lo,hi);
   const p=Object.assign(Object.create(CadView.prototype),{
     mesh:data,lo,hi,center,span,style:'edges',opacity:1,offset:[0,0],
     paints:new Map([['body',[76,177,229]]]),alphas:new Map(),shadows:false,
     surface:this.surface,drawGeometry:this.drawGeometry,gpu:this.gpu
   });
   p.prepare();
   const tile=createLayer();
   let cached='';
   return (ctx,point)=>{
     const {W,H,ratio,right,up,eye,scale,perspective,studio35}=this;
     const [x,y]=this.project(point);
     Object.assign(p,{W,H,ratio,right,up,eye,scale,perspective,studio35});
     ctx.save();
     ctx.globalAlpha=.72;
     // Orthographic translation does not change lighting or silhouette.
     // Redraw in 3D after an orbit, on a scale change or in perspective.
     if(!perspective&&span*scale+4<Math.min(W,H)){
       const key=[W,H,ratio,scale,studio35,...right,...up].join('/');
       if(cached!==key){
         tile.width=this.canvas.width;tile.height=this.canvas.height;
         const layer=tile.getContext('2d');
         layer.setTransform(ratio,0,0,ratio,0,0);
         p.target=null;p.offset=[0,0];p.span=span;
         p.geometry(layer);
         cached=key;
       }
       ctx.drawImage(tile,x-W/2,y-H/2,W,H);
     }else{
       p.target=sub(this.target||this.center,sub(point,center));
       p.span=Math.max(span,this.span,Math.abs(dot(sub(center,p.target),eye))*2+span);
       p.distance=this.distance*(this.blank44?.span||this.span)/p.span;
       p.offset=this.offset;
       p.geometry(ctx);
     }
     ctx.restore();
   };
 }
 edgeHighlights(ctx){
   if(!this.mesh||this.components.size||(!this.selectedEdges.size&&this.hoverEdge==null))return;
   ctx.save();ctx.lineCap=ctx.lineJoin='round';
   for(const edge of this.pickData().edges){
     const hot=this.hoverEdge===edge.number;
     if(!hot&&!this.selectedEdges.has(edge.number))continue;
     if(!edge.path){
       const path=new Path2D(),points=edge.points;
       // Clip the highlight at intervening faces using the same depth test as clicks.
       for(let i=1;i<points.length;i++){
         const a=points[i-1],b=points[i];
         const count=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/2);
         let drawing=false;
         for(let j=0;j<count;j++){
           const mid=mix(a,b,(j+.5)/count);
           if(mid[0]<-2||mid[0]>this.W+2||mid[1]<-2||mid[1]>this.H+2||!this.edgeVisible(mid)){drawing=false;continue}
           if(!drawing){const p=mix(a,b,j/count);path.moveTo(p[0],p[1]);drawing=true}
           const p=mix(a,b,(j+1)/count);path.lineTo(p[0],p[1]);
         }
       }
       edge.path=path;
     }
     ctx.lineWidth=5;ctx.strokeStyle='#ffffffc0';ctx.stroke(edge.path);
     ctx.lineWidth=3;ctx.strokeStyle=hot?'#d86309':'#035ad1';ctx.stroke(edge.path);
   }
   ctx.restore();
 }
 floor(ctx){
   if(!this.grid||Math.abs(this.eye[2])<.04)return;
   const z=this.blank44?this.blank44.b.top-this.blank44.b.t:this.lo?.[2]||0;
   ctx.save();
   const desired=25/this.scale,base=Math.pow(10,Math.floor(Math.log10(desired)));
   const step=[1,2,5,10].find(n=>n*base>=desired)*base;
   const [cx,cy]=this.project([0,0,z]),rad=Math.hypot(this.W,this.H);
   const reach=(rad+Math.hypot(cx,cy))/this.scale/Math.max(Math.abs(this.eye[2]),.08);
   const count=Math.min(Math.ceil(reach/step),240);
   const fade=ctx.createRadialGradient(this.W/2,this.H/2,0,this.W/2,this.H/2,rad*.56);
   fade.addColorStop(0,'#8593a3');fade.addColorStop(.65,'#8593a3ab');fade.addColorStop(1,'#8593a300');
   ctx.strokeStyle=fade;ctx.lineWidth=.85;
   const line=(a,b)=>{
     if(this.perspective){
       const near=this.distance*(this.blank44?.span||this.span)*.94,t=this.target||this.center;
       const da=dot(sub(a,t),this.eye)-near,db=dot(sub(b,t),this.eye)-near;
       if(da>0&&db>0)return;
       if(da>0)a=mix(a,b,da/(da-db));else if(db>0)b=mix(a,b,da/(da-db));
     }
     const p=this.project(a),q=this.project(b);ctx.moveTo(p[0],p[1]);ctx.lineTo(q[0],q[1])
   };
   for(const major of [false,true]){
     ctx.beginPath();
     for(let i=-count;i<=count;i++)if(i!==0&&(i%5===0)===major){
       const d=i*step;line([-reach,d,z],[reach,d,z]);line([d,-reach,z],[d,reach,z]);
     }
     ctx.globalAlpha=(major ? .27 : .14)*Math.min(1,Math.abs(this.eye[2])*3);ctx.stroke();
   }
   ctx.globalAlpha=.28;
   ctx.beginPath();line([-reach,0,z],[reach,0,z]);ctx.strokeStyle='#c94a50';ctx.stroke();
   ctx.beginPath();line([0,-reach,z],[0,reach,z]);ctx.strokeStyle='#328a64';ctx.stroke();
   ctx.restore();
 }
 shadow(ctx){
   if(!this.shadows||this.section||this.wire||this.perspective||this.style==='hidden'||this.style==='clean'||this.eye[2]<.08)return;
   const s=this.stock;if(!s)return;
   const a=this.project([0,0,this.lo[2]]),w=s.w,h=s.type==='disc'?w:s.h;
   ctx.save();ctx.translate(a[0]+3,a[1]+8);
   ctx.transform(this.right[0]*this.scale,-this.up[0]*this.scale,this.right[1]*this.scale,-this.up[1]*this.scale,0,0);
   ctx.fillStyle='rgba(39,55,75,.09)';ctx.shadowColor='rgba(39,55,75,.26)';ctx.shadowBlur=18*this.ratio;
   ctx.beginPath();
   if(s.type==='disc')ctx.arc(0,0,w/2,0,TAU);
   else ctx.roundRect(-w/2,-h/2,w,h,s.r||0);
   ctx.fill();ctx.restore();
 }
 triad(ctx){
   const x=57,y=this.H-61;
   ctx.save();ctx.lineWidth=1.8;ctx.lineCap='round';ctx.font='600 11px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
   const colors=['#bd3445','#14764b','#155cb9'];
   for(const k of [0,1,2].sort((a,b)=>this.eye[a]-this.eye[b])){
     const dx=this.right[k],dy=-this.up[k];if(Math.hypot(dx,dy)<.2)continue;
     ctx.fillStyle=ctx.strokeStyle=colors[k];
     ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+dx*30,y+dy*30);ctx.stroke();
     ctx.beginPath();ctx.arc(x+dx*30,y+dy*30,2.6,0,TAU);ctx.fill();
     ctx.fillText('XYZ'[k],x+dx*43,y+dy*43);
   }
   ctx.beginPath();ctx.arc(x,y,3.4,0,TAU);ctx.fillStyle='#354b64';ctx.fill();ctx.restore();
 }
 dimensions(ctx){
   const stock=this.model?.operations?.length?null:this.stock,disc=stock?.type==='disc';
   const [x0,y0,z0]=this.lo,[x1,y1,z1]=this.hi;
   let axis=0;
   const mm=length=>(this.dimensionNames?'XYZ'[axis++]+' = ':'')+Number(length.toFixed(3))+' mm';
   const measure=(p,q,label)=>{
     const [x,y]=this.project(p),[X,Y]=this.project(q),dx=X-x,dy=Y-y;
     const len=Math.hypot(dx,dy);if(len<12)return;
     let angle=Math.atan2(dy,dx);if(Math.abs(angle)>Math.PI/2)angle+=Math.PI;
     const dir=(-(x+X-this.W-2*this.offset[0])*Math.sin(angle)+(y+Y-this.H-2*this.offset[1])*Math.cos(angle))>0?1:-1;
     ctx.save();ctx.translate((x+X)/2,(y+Y)/2);ctx.rotate(angle);ctx.strokeStyle='#48678c';ctx.fillStyle='#213f66';ctx.lineWidth=1;
     ctx.beginPath();ctx.moveTo(-len/2,24*dir);ctx.lineTo(len/2,24*dir);
     for(const k of [-1,1]){
       ctx.moveTo(k*len/2,dir*4);ctx.lineTo(k*len/2,dir*30);
       ctx.moveTo(k*(len/2-6),dir*21);ctx.lineTo(k*len/2,dir*24);ctx.lineTo(k*(len/2-6),dir*27);
     }
     ctx.stroke();ctx.font='500 12px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
     ctx.lineWidth=3;ctx.strokeStyle='#ffffffe6';ctx.strokeText(label,0,dir*35);ctx.fillText(label,0,dir*35);ctx.restore();
   };
   const z=this.eye[2]>=0?z0:z1,x=this.eye[0]>=0?x1:x0,y=this.eye[1]>=0?y1:y0;
   measure([x0,y,z],[x1,y,z],(disc?'Ø':'')+mm(stock?.w??x1-x0));
   if(!disc)measure([x,y0,z],[x,y1,z],mm(stock?.h??y1-y0));
   axis=2;
   const back=y===y1?y0:y1;
   measure([x,back,z0],[x,back,z1],mm(stock?.t??z1-z0));
 }
 path(ctx){
   if(this.moves.length<1)return;
   const upto=this.frac==null?this.total:this.total*this.frac;
   let tip=this.moves[0];
   ctx.save();ctx.lineJoin='round';ctx.lineCap='round';
   const paths={rapid:new Path2D(),cut:new Path2D(),plunge:new Path2D()};
   const holes=[];
   let prev=this.project(tip);
   for(let i=1;i<this.moves.length;i++){
     if(this.lengths[i-1]>upto)break;
     const m=this.moves[i],fraction=clamp((upto-this.lengths[i-1])/(this.lengths[i]-this.lengths[i-1]||1),0,1);
     tip=fraction>=1?m:mix(this.moves[i-1],m,fraction);
     const next=this.project(tip),g=paths[m[3]]||paths.cut;
     g.moveTo(prev[0],prev[1]);g.lineTo(next[0],next[1]);
     if(!this.operation37&&m[3]==='plunge')holes.push(next);
     prev=next;if(fraction<1)break;
   }
   for(const [kind,col] of [['rapid','#c55507'],['cut','#065aca'],['plunge','#7e35b5']]){
     if(this.hideLinks37&&kind!=='cut')continue;
     const p=paths[kind];ctx.setLineDash(kind==='rapid'?[5,5]:[]);
     if(!this.operation37){ctx.lineWidth=kind==='rapid'?2.9:3.1;ctx.strokeStyle='#ffffffaa';ctx.stroke(p)}
     ctx.lineWidth=this.operation37?1.15:kind==='rapid'?1.4:1.55;ctx.strokeStyle=col;ctx.stroke(p);
   }
   ctx.setLineDash([]);ctx.strokeStyle='#7e35b5';ctx.lineWidth=1.6;
   for(const [x,y] of holes){ctx.beginPath();ctx.arc(x,y,3,0,TAU);ctx.stroke()}
   if(this.frac!=null)this.cutter(ctx,tip);
   ctx.restore();
 }
 cutter(ctx,tip){
   const ball=this.operation37==='surface37';
   const [x,y]=this.project(ball?[tip[0],tip[1],tip[2]+this.tool/2]:tip);
   const r=Math.max(2,this.tool*this.scale/2),b=Math.abs(this.eye[2])*r,L=Math.max(25,4.6*r)*this.up[2];
   const grad=ctx.createLinearGradient(x-r,y,x+r,y);
   [[0,'#aa6b1f'],[.26,'#ffce62'],[.49,'#fff1ae'],[.79,'#e79d30'],[1,'#915316']].forEach(([t,c])=>grad.addColorStop(t,c));
   ctx.lineWidth=1.3;ctx.fillStyle=grad;ctx.strokeStyle='#6e4928';ctx.beginPath();ctx.moveTo(x-r,y-L);ctx.lineTo(x-r,y);
   if(ball)ctx.arc(x,y,r,Math.PI,0,true);else ctx.ellipse(x,y,r,b,0,Math.PI,0,true);ctx.lineTo(x+r,y-L);ctx.closePath();ctx.fill();ctx.stroke();
   ctx.beginPath();ctx.ellipse(x,y-L,r,b,0,0,TAU);ctx.fillStyle='#ffdf8d';ctx.fill();ctx.stroke();
   ctx.strokeStyle='#fff6c7';ctx.beginPath();ctx.arc(...this.project(tip).slice(0,2),3.3,0,TAU);ctx.stroke();
 }
 draw(){
   if(!this.W||!this.H)return;
   const ctx=this.ctx;
   if(this.changed){
     this.changed=false;this.axes();
     const c=this.base.getContext('2d');c.setTransform(this.ratio,0,0,this.ratio,0,0);c.clearRect(0,0,this.W,this.H);
     this.background?.(c,this);this.floor(c);
     if(this.mesh&&!this.mesh.sketchOnly){
       if(!this.full42&&!this.section&&!this.moves.length&&(this.moving26?this.navigation42():this.navMoving41))this.drawNav41(c);
       else {this.shadow(c);this.geometry(c);if(this.dim)this.dimensions(c)}
     }
     this.annotations?.(c,this);this.triad(c);
   }
   ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,this.canvas.width,this.canvas.height);ctx.drawImage(this.base,0,0);
   ctx.setTransform(this.ratio,0,0,this.ratio,0,0);this.edgeHighlights(ctx);
   if(this.blank44)window.Blank44?.draw(ctx,this);
   this.path(ctx);
   if(this.mesh?.camPlacement)window.AutoCam36?.mark(ctx,this);
   this.overlay?.(ctx,this);
   if(this.canvas.id==='view'){window.Pick10?.draw(ctx,this);window.Draft13?.draw(ctx,this);window.DirectDrag?.draw(this);window.Gesture33?.draw(this);window.Measure34?.draw(this);window.Insert26?.draw?.(this,ctx)}
 }
}
window.CadView=CadView;
})();
