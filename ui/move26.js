/* Direct translation in the assembly viewport. A click selects a face.
   A drag owns only a temporary render buffer until the solver accepts it. */
;window.Move26=(()=>{
 'use strict'
 const add=(a,b)=>a.map((x,i)=>x+b[i])
 const sub=(a,b)=>a.map((x,i)=>x-b[i])
 const mul=(a,k)=>a.map(x=>x*k)
 const dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0)
 const unit=a=>mul(a,1/Math.hypot(...a))
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
 const normalTo=(a,n)=>sub(a,mul(n,dot(a,n)))
 const close=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((x,i)=>Math.abs(x-b[i])<1e-5)
 const axes={x:[1,0,0],y:[0,1,0],z:[0,0,1]}
 let session=null
 const active=()=>!!session
 const sameDoc=s=>session===s&&mode==='assembly'&&project===s.origin&&mesh===s.mesh&&view===s.view
 const canStart=(v,e)=>mode==='assembly'&&v===view&&!waiting&&!session&&e.button===0&&
   !e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.shiftKey&&e.pointerType!=='touch'&&
   v.components.size&&!v.onEdge&&!v.onMateFace&&!v.onPoint&&!v.section&&!spread&&
   !HistoryTools.rolling()&&Select9.safe()&&!Select9.items().length&&!window.Insert26?.active()
 function translation(v,s,pt){
  const {point,basis,axis,depth}=s
  const from=v.unproject(...pt,depth)
  const delta=sub(from,point)
  if(basis.length===3&&!axis)return delta
  const ray=unit(v.direction(from)),initial=unit(v.direction(point))
  if(basis.length===2){
   const n=unit(cross(...basis))
   const denom=dot(ray,n)
   // A plane viewed edge-on has only one stable screen direction.
   if(Math.abs(dot(initial,n))<.10||Math.abs(denom)<.07)
    return normalTo(delta,n)
   return sub(delta,mul(ray,dot(delta,n)/denom))
  }
  const line=axis?axes[axis]:basis[0]
  const projected=normalTo(line,ray)
  const length2=dot(projected,projected)
  if(Math.abs(dot(initial,line))>.994||length2<.006){
   // End-on axis. Vertical dragging changes depth in model units.
   return mul(line,(s.start[1]-pt[1])*Math.sign(dot(initial,line))/v.scale)
  }
  return mul(line,dot(projected,delta)/length2)
 }
 // Clone only points shared by the moving triangles and their edge polylines.
 // Normals do not change under a translation. Model geometry stays untouched.
 function buffer(v,id){
  const points=new Map()
  const copy=p=>{
   if(!points.has(p))points.set(p,p.slice())
   return points.get(p)
  }
  const tris=v.tris.map(t=>t.id===id?{...t,pts:t.pts.map(copy)}:t)
  const edges=v.edges.map(e=>e.id===id?{...e,poly:e.poly.map(copy)}:e)
  return {id,tris,edges,extra:0,update(delta){
   for(const [src,dst] of points)for(let i=0;i<3;i++)dst[i]=src[i]+delta[i]
   this.extra=Math.abs(dot(delta,v.eye))
  }}
 }
 function status(s){
  const {basis,axis,delta}=s
  const label=axis?axis.toUpperCase()+' ekseni':s.label
  const amount=delta.map((x,i)=>'XYZ'[i]+' '+nice(Math.abs(x)<.005?0:x)).join('   ')
  s.hint.textContent=label+'   ·   '+amount+' mm   ·   '+(basis.length===3?'X / Y / Z   ·   ':'')+'Esc'
 }
 function clear(s){
  if(!s||session!==s)return
  session=null
  const v=s.view
  s.hint.remove()
  v.canvas.classList.remove('dragPart26')
  v.moving26=null
  if(v.mesh===s.base)v.highlight(s.previous)
  v.invalidate()
 }
 function cancel(){
  const s=session
  if(!s)return
  s.view.pointers.delete(s.pointer)
  clear(s)
 }
 function begin(v,e,start,pt){
  // Test the original pressed point, not the point reached after crossing the threshold.
  if(waiting||mode!=='assembly'||v!==view||!Select9.safe()||session)return false
  const hit=v.faceAt(...start)
  if(!hit?.point||!hit.featureId)return false
  const id=hit.featureId,freedom=Freedom26.analyze(model(),mesh,id)
  const pose=mesh.components.find(c=>c.id===id)
  Mate26.clear()
  if(!freedom.basis.length){msg(freedom.reason,false,2800);return true}
  const hint=document.createElement('div')
  hint.className='dragReadout26'
  $('bottom').append(hint)
  const depth=v.project(hit.point)[2]
  const s=session={...freedom,id,pose,origin:project,mesh,base:v.mesh,view:v,previous:v.selected,
   point:hit.point,start,pointer:e.pointerId,depth,axis:null,hint,delta:[0,0,0],pending:false}
  v.moving26=buffer(v,id)
  v.canvas.classList.add('dragPart26')
  v.highlight(id)
  move(v,e.pointerId,pt)
  return true
 }
 function move(v,pointer,pt){
  const s=session
  if(!s||s.pointer!==pointer||s.pending||v!==s.view)return
  if(!sameDoc(s)||v.mesh!==s.base){cancel();return}
  s.pt=pt
  const delta=translation(v,s,pt)
  const near=v.perspective&&dot(sub(add(s.point,delta),v.target||v.center),v.eye)>.85*v.span*v.distance
  s.invalid=near||!add(s.pose.position,delta).every(n=>Number.isFinite(n)&&Math.abs(n)<=100000)
  if(s.invalid){
   s.hint.textContent='Konum sınırı aşıldı. Parçayı geri çek veya Esc ile vazgeç.'
   return
  }
  s.delta=delta
  v.moving26.update(delta)
  status(s)
  v.invalidate()
 }
 function wheel(v,e,pt){
  const s=session
  if(!s||v!==s.view)return false
  if(!s.pending&&e.shiftKey&&!s.axis&&s.basis.length===3){
   const distance=v.distance*v.span
   const before=v.perspective?s.depth/(1+s.depth/distance):s.depth
   const clicks=Math.max(-4,Math.min(4,-e.deltaY*(e.deltaMode ? .3 : .01)))
   const after=Math.min(v.perspective ? .8*distance : Infinity,before+clicks*v.span*.025)
   s.depth=v.perspective?after/(1-after/distance):after
   move(v,s.pointer,pt)
  }
  return true
 }
 function checkResult(s,data,end){
  const poses=data?.mesh?.components
  if(!data?.model||!Array.isArray(poses)||poses.length!==s.mesh.components.length)return false
  const matrix=AssemblyTools.geometry.matrix
  const byId=new Map(poses.map(c=>[c.id,c]))
  for(const before of s.mesh.components){
   const after=byId.get(before.id)
   if(!after||!close(after.position,before.id===s.id?end:before.position)||
      !close(matrix(before.rotation).flat(),matrix(after.rotation).flat()))return false
  }
  return true
 }
 async function finish(v,pointer,pt){
  const s=session
  if(!s||s.pointer!==pointer||s.pending||s.view!==v)return false
  move(v,pointer,pt)
  if(!sameDoc(s)||s.invalid||Math.hypot(...s.delta)<1e-6||waiting){clear(s);return false}
  const next=clone(s.origin),part=next.model.components.find(c=>c.id===s.id)
  const start=s.pose.position.slice(),end=add(start,s.delta)
  part.position=end
  if(part.mate?.mode==='set'&&!part.mate.suppressed)part.rotation=s.pose.rotation.slice()
  const motionStart={[s.id]:{position:start,rotation:part.rotation.slice()}}
  const request={...next.model,...(next.model.collisionGuard?{motionStart}:{})}
  s.pending=true
  try{
   let data
   busy(true)
   try{data=await api('mesh',{model:request})}finally{busy(false)}
   if(!sameDoc(s))return false
   if(!checkResult(s,data,end))throw Error('İlişkiler bu harekete izin vermedi. Konum korunuyor.')
   delete data.model.motionStart
   const restore=v.keepFrame26()
   clear(s)
   if(!await apply(next,part.id,false,'edit',true,data))return false
   restore()
   if(data.mesh.clashes?.some(([a,b])=>a===s.id||b===s.id))msg('Bu konumda çakışma var. Ctrl+Z ile geri alabilirsin.',false,4500)
   return true
  }catch(e){
   if(project===s.origin)msg(errorText(e),true,5500)
   return false
  }finally{clear(s)}
 }
 function interrupted(pointer){
  if(session?.pointer===pointer&&!session.pending)cancel()
 }
 function key(e){
  const s=session
  if(!s)return
  const k=e.key.toLowerCase()
  if(k==='escape')cancel()
  else if(!s.pending&&!e.repeat&&s.basis.length===3&&Object.hasOwn(axes,k)&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
   s.axis=s.axis===k?null:k
   move(s.view,s.pointer,s.pt)
  }
  if(!['alt','control','shift','meta'].includes(k)){e.preventDefault();e.stopImmediatePropagation()}
 }
 function bind(v){
  const options={capture:true,signal:v.events.signal}
  window.addEventListener('keydown',key,options)
  window.addEventListener('blur',()=>{if(!session?.pending)cancel()},options)
  window.addEventListener('resize',()=>{if(!session?.pending)cancel()},options)
 }
 return {active,canStart,begin,move,finish,interrupted,cancel,bind,wheel}
})()
