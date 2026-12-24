/* Orthographic view of a sketch on a real, shaded solid.
   The editor stores coordinates in mm in the local u/v frame. Only the
   display and the inverse pointer mapping change when the camera moves. */
(function(root){
 'use strict'
 const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0)
 const plus=(a,b,scale=1)=>a.map((v,i)=>v+b[i]*scale)
 const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x]
 const unit=v=>v.map(x=>x/(Math.hypot(...v)||1))
 const turn=(v,axis,t)=>plus(plus(v.map(x=>x*Math.cos(t)),cross(axis,v),Math.sin(t)),axis,dot(axis,v)*(1-Math.cos(t)))
 // Both canvases use downward screen Y. A front view is exactly the identity.
 function frame(plane,right,up,w,h){
  const a=dot(plane.u,right), b=-dot(plane.u,up), c=-dot(plane.v,right), d=dot(plane.v,up)
  const det=a*d-b*c
  if(!Number.isFinite(det)||det<.235)return null
  const x=w/2,y=h/2
  return {
   det, matrix:[a,b,c,d,x-a*x-c*y,y-b*x-d*y],
   project:([u,v])=>[x+a*(u-x)+c*(v-y),y+b*(u-x)+d*(v-y)],
   inverse:([u,v])=>[x+(d*(u-x)-c*(v-y))/det,y+(a*(v-y)-b*(u-x))/det],
   distance:(p,q)=>Math.hypot(a*(p[0]-q[0])+c*(p[1]-q[1]),b*(p[0]-q[0])+d*(p[1]-q[1]))
  }
 }
 const at=(p,x,y,z)=>plus(plus(plus(p.origin,p.u,x),p.v,y),p.normal,z)
 // The sketch overlay has its own camera. Rebuilding the parent mesh on
 // commit can still reset its pivot and zoom. Keep the original framing
 // unless the geometry has grown or moved, in which case fit the new part.
 function bookmark(viewer,camera=viewer?.camera?.()){
  if(!viewer?.restoreCamera||!Number.isFinite(camera?.zoom)||!camera.pan)return null
  const bounds=viewer.mesh?.bounds
  return ()=>{
   const next=viewer.mesh?.bounds
   const changed=bounds&&next&&bounds.some((p,i)=>p.some((x,k)=>Math.abs(x-next[i][k])>1e-6))
   viewer.restoreCamera(changed?{...camera,target:null,pan:[0,0]}:camera)
   if(changed){viewer.fit();viewer.invalidate()}
  }
 }
 function mount({dialog,canvas,mesh,model,plane,face,camera,viewer}){
  if(!mesh?.faces?.length||!mesh.vertices?.length||!plane||!root.CadView)return null
  const bg=document.createElement('canvas')
  bg.className='sk-solid'
  bg.setAttribute('aria-hidden','true')
  canvas.before(bg)
  const solid=new root.CadView(bg)
  solid.grid=false
  if(viewer?.mesh===mesh){
   if(viewer.paints?.size)solid.paints=new Map(viewer.paints)
   if(viewer.light)solid.light=viewer.light
   solid.studio35=viewer.studio35!==false
  }
  solid.setModel(model||null)
  solid.setMesh(mesh,true)
  // In the drawing viewport the workpiece keeps its material. Identify
  // the support with a thin rim instead of tinting the entire silhouette.
  solid.faceTint=0
  solid.sketchRim=true
  const n=plane.normal
  let fromModel=false
  const fallback=()=>{
   const eye=unit(plus(plus(n,plane.u,.66),plane.v,-.75))
   solid.orient(eye,unit(cross(plane.v,eye)))
  }
  if(camera&&['yaw','elevation','roll'].every(k=>Number.isFinite(camera[k]))){
   solid.yaw=camera.yaw;solid.elevation=camera.elevation;solid.roll=camera.roll
   solid.axes()
   const facing=dot(solid.eye,n)
   fromModel=facing>=.28&&facing<.985
   if(facing<.28||facing>.94)fallback()
  }else fallback()
  const saved=()=>({eye:solid.eye.slice(),right:solid.right.slice()})
  let oblique=saved(),isFront=false,stamp='',map
  const controls=dialog.querySelector('.sk-camera')
  dialog.classList.add('sk-inplace')
  controls.hidden=false
  function refresh(){
   stamp=''
   map=frame(plane,solid.right,solid.up,solid.W,solid.H)
   for(const button of controls.querySelectorAll('button')){
    const pressed=(button.dataset.sk==='frontSketch')===isFront
    button.classList.toggle('active',pressed)
    button.setAttribute('aria-pressed',String(pressed))
   }
  }
  function direction(front){
   if(front){if(!isFront)oblique=saved();solid.perspective=false;solid.orient(n,plane.u)}
   else solid.orient(oblique.eye,oblique.right)
   isFront=front
   refresh()
  }
  // Always begin perpendicular, even when the incoming view is parallel
  // to the face or looks at its reverse side. Keep that safe oblique view
  // above only for the user's explicit 3D button.
  direction(true)
  function orbit(dx,dy){
   const yaw=-dx*.008,pitch=-dy*.008
   const axis=solid.up, r=turn(solid.right,axis,yaw)
   let e=unit(turn(turn(solid.eye,axis,yaw),r,pitch))
   // Do not cross the sketch plane: a side-on view cannot be inverted.
   if(dot(e,n)<.26){
    const side=unit(plus(e,n,-dot(e,n)))
    e=unit(plus(side,n,.28))
   }
   const right=unit(plus(r,e,-dot(e,r)))
   if(Math.hypot(...right)<.9)return
   solid.orient(e,right);isFront=false;oblique=saved();refresh()
  }
  // Fit the projected body, not just the wires of one small face. A profile
  // extending beyond the bounding box is included when F is used.
  function fit(points,z){
   solid.resize();refresh()
   const {W,H,right,up}=solid
   if(!map||!W||!H)return null
   const origin=at(plane,0,0,z)
   let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity
   const add=p=>{
    const r=plus(p,origin,-1),x=dot(r,right),y=dot(r,up)
    x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)
   }
   for(const p of mesh.vertices)add(p)
   for(const [x,y] of points)add(at(plane,x,y,z))
   const [x,y]=map.inverse([W/2+(x1+x0)/2,H/2-(y1+y0)/2])
   return {cx:x-W/2,cy:H/2-y,scale:Math.min(350,.78*W/Math.max(1,x1-x0),.69*H/Math.max(1,y1-y0))}
  }
  function sync(cx,cy,scale,z,reference){
   solid.resize()
   const key=[solid.W,solid.H,solid.ratio,cx,cy,scale,z,reference].join('|')
   if(key===stamp)return
   stamp=key
   map=frame(plane,solid.right,solid.up,solid.W,solid.H)
   const target=at(plane,cx,cy,z),diff=plus(solid.center,target,-1)
   // Keep the depth buffer centred on the solid even if the editor is panned far away.
   solid.target=null
   solid.offset=[dot(diff,solid.right)*scale,-dot(diff,solid.up)*scale]
   solid.scale=scale
   solid.selectedFace=reference&&face?.id>0?face.id:null
   solid.changed=true;solid.screen=null
   cancelAnimationFrame(solid.raf);solid.raf=0;solid.draw()
  }
  // Show the solid turning into the sketch plane instead of replacing it
  // with an unrelated-looking flat outline. No input waits for the turn.
  let finishTurn=null
  function enter(redraw){
   if(!fromModel||!isFront||mesh.faces.length>16000||!root.matchMedia?.('(prefers-reduced-motion: no-preference)').matches)return
   const start=oblique.eye,axis=unit(cross(start,n))
   const angle=Math.acos(Math.min(1,dot(start,n)))
   const last=turn(oblique.right,axis,angle)
   const roll=Math.atan2(dot(cross(last,plane.u),n),dot(last,plane.u))
   const events=['pointerdown','keydown','wheel'],begin=performance.now()
   let id=0
   finishTurn=()=>{
    cancelAnimationFrame(id)
    for(const key of events)dialog.removeEventListener(key,finishTurn,true)
    finishTurn=null
    solid.orient(n,plane.u);refresh();redraw()
   }
   for(const key of events)dialog.addEventListener(key,finishTurn,{capture:true,passive:true})
   const step=now=>{
    const u=Math.max(0,(now-begin)/260)
    if(u>=1){finishTurn();return}
    const t=u*u*(3-2*u),eye=turn(start,axis,angle*t)
    solid.orient(eye,turn(turn(oblique.right,axis,angle*t),eye,roll*t))
    refresh();redraw();id=requestAnimationFrame(step)
   }
   step(begin)
  }
  // One cached rendering per direction. Reuse the already prepared solid
  // and its depth buffer, never allocate a further WebGL context or prepare
  // the model again for a pointer move. The small view has its own camera.
  function overview(canvas){
   const W=244,H=148,D=2
   canvas.width=W*D;canvas.height=H*D
   const ctx=canvas.getContext('2d'),cache=new Map()
   function snapshot(front){
    const orientation=front?null:oblique
    if(cache.get(front)?.orientation===orientation)return cache.get(front)
    const tile=document.createElement('canvas')
    tile.width=W*D;tile.height=H*D
    const c=tile.getContext('2d')
    c.setTransform(D,0,0,D,0,0)
    const v=Object.assign(Object.create(solid),{
     W,H,ratio:D,offset:[0,0],target:null,shadows:false,perspective:false,
     selectedFace:face?.id>0?face.id:null,faceTint:front?0:.15,sketchRim:true
    })
    if(front)v.orient(n,plane.u)
    else v.orient(oblique.eye,oblique.right)
    v.fit()
    v.scale*=1.11
    v.geometry(c)
    const value={v,tile,orientation}
    cache.set(front,value)
    return value
   }
   return (cx,cy,scale,z,path)=>{
    const {v,tile}=snapshot(!isFront)
    ctx.setTransform(1,0,0,1,0,0)
    ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(tile,0,0)
    ctx.setTransform(D,0,0,D,0,0)
    // Map the same unrotated sketch paths into this camera. Stroke after
    // restoring the transform so line weights do not depend on editor zoom.
    const [x,y]=v.project(at(plane,cx,cy,z)),k=v.scale/scale
    ctx.save()
    ctx.translate(x,y)
    ctx.transform(k*dot(plane.u,v.right),-k*dot(plane.u,v.up),-k*dot(plane.v,v.right),k*dot(plane.v,v.up),0,0)
    ctx.translate(-solid.W/2,-solid.H/2)
    ctx.beginPath()
    path(ctx)
    ctx.restore()
    ctx.lineJoin='round';ctx.lineCap='round'
    ctx.strokeStyle='#fff';ctx.lineWidth=3.3;ctx.stroke()
    ctx.strokeStyle='#07579d';ctx.lineWidth=1.8;ctx.stroke()
   }
  }
  return {sync,fit,direction,orbit,overview,enter,get map(){return map},get front(){return isFront},
   dispose(){finishTurn?.();solid.destroy();bg.remove()}}
 }
 const api={mount,frame,at,bookmark}
 if(typeof module==='object'&&module.exports)module.exports=api
 else root.FaceSketch=api
})(typeof window==='undefined'?globalThis:window)
