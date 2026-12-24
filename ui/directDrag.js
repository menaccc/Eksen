/* One end-face handle, one validated edit. All distances in model mm. */
;window.DirectDrag=(()=>{
 'use strict'
 const dot=(a,b)=>a.reduce((s,n,i)=>s+n*b[i],0)
 const sub=(a,b)=>a.map((n,i)=>n-b[i])
 const shift=(p,d,k)=>p.map((x,i)=>x+d[i]*k)
 const mul=(a,k)=>a.map(x=>x*k)
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n))
 const xy={origin:[0,0,0],u:[1,0,0],v:[0,1,0],normal:[0,0,1]}
 const aligned=(a,b)=>dot(a,b)>1-1e-7
 const EPS=2e-5
 // Narrow coplanar matches using the actual source footprint. A face index
 // alone does not encode which feature generated the face after a boolean.
 function inside(profile,x,y){
  if(profile?.type==='circle')return Math.hypot(x-profile.x,y-profile.y)<profile.r-EPS
  if(profile?.type!=='polygon'||profile.bulges?.some(Boolean)||profile.r||profile.radii?.some(Boolean))return null
  const pts=profile.points
  let hit=false
  for(let i=0,j=pts.length-1;i<pts.length;j=i++){
   const [a,b]=pts[i],[c,d]=pts[j]
   if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)hit=!hit
  }
  return hit
 }
 function contains(spec,frame,point){
  const p=sub(point,frame.origin),x=dot(p,frame.u),y=dot(p,frame.v)
  return inside(spec.profile,x,y)===true&&!(spec.innerProfiles||[]).some(hole=>inside(hole,x,y)!==false)
 }
 function info(face,point,m=model()){
  if(!(face?.id>0)||!point?.every(Number.isFinite)||point.length!==3||m.components||m.sketchOnly)return null
  const hits=[]
  function cap(id,key,spec,label,frame,depth,sign,cut=false,mid=false,check=false){
   const value=Math.abs(spec[key]),axis=mul(frame.normal,sign)
   const origin=shift(frame.origin,frame.normal,depth)
   const d=dot(sub(face.origin,origin),axis),half=mid ? .5 : 1
   const end=mid?Math.sign(d):1
   const moving=Math.abs(d-end*value*half)<EPS&&aligned(face.normal,mul(axis,(cut?-1:1)*end))
   const fixed=id==='stock'&&!mid&&Math.abs(d)<EPS&&aligned(face.normal,mul(axis,-1))
   if(!(moving||fixed)||!(value>0))return
   if(check&&!contains(spec,frame,point))return
   const direction=mul(axis,end)
   hits.push({id,key,value,label,sign:Math.sign(spec[key]),min:m.stock&&id==='stock' ? .1 : .01,
    anchor:fixed?shift(point,axis,value):point.slice(),direction,half})
  }
  const base=m.base
  if(m.stock&&face.stockSide&&!m.equations?.links?.some(l=>l.target==='stock.t'&&!l.off))
   cap('stock','t',m.stock,'Kalınlık',xy,0,-1)
  if(m.sheet?.type==='P'&&!m.draftSketches?.some(row=>row.id===m.sheet.sourceDraft&&row.spec.open))cap('stock','t',m.sheet,'Sac kalınlığı',m.sheet.sketchFrame||xy,0,-1)
  const ops=m.operations||[]
  const hasAdds=ops.some(op=>!op.node?.off&&op.mode==='add')
  const extrude=(s,id)=>{
   if(s?.kind!=='extrude'||s.node?.off||s.start||s.slopingStart||s.pattern||s.reverseLength||!['blind','mid'].includes(s.end||'blind'))return
   const base=id==='stock',cut=s.mode==='cut',check=!base||hasAdds
   if(check&&(s.thin||s.taper||s.open||s.regions||s.relations))return
   let frame=s.plane||xy
   if(frame.stockFace&&m.stock)frame={...frame,origin:[...frame.origin.slice(0,2),frame.stockFace.side==='bottom'?-m.stock.t:0]}
   cap(id,'length',s,cut?'Derinlik':'Yükseklik',frame,s.z||0,-Math.sign(s.length),cut,s.end==='mid',check)
  }
  extrude(base,'stock')
  ops.forEach((op,i)=>extrude(op,'@s'+i))
  return hits.length===1?hits[0]:null
 }
 function candidate(original,item,value){
  const copy=clone(original),m=copy.model
  const spec=item.id==='stock'?(m.stock||m.sheet||m.base):m.operations[Number(item.id.slice(2))]
  spec[item.key]=item.sign*value
  return copy
 }
 // Exact inverse along a projected 3D axis. For perspective cameras, the
 // projected distance is a rational function of the distance in mm.
 function projection(v,item){
  const {anchor,direction,half}=item
  const start=v.project(anchor).slice(0,2)
  const relative=sub(anchor,v.target||v.center)
  const D=v.distance*v.span
  const k=v.perspective?dot(direction,v.eye)/(D-dot(relative,v.eye)):0
  const step=sub(v.project(shift(anchor,direction,1)).slice(0,2),start)
  let rate=Math.hypot(...step)*(1-k)
  const fallback=!(rate>=.08*v.scale&&Number.isFinite(rate))
  const u=fallback?[0,-1]:mul(step,1/Math.hypot(...step))
  if(fallback)rate=v.scale
  const b=fallback?0:k
  return {start,u,fallback,
   delta:(dx,dy)=>{
    const px=dx*u[0]+dy*u[1]
    return px/Math.max(rate*.03,rate+b*px)/half
   },
   at:mm=>shift(start,u,mm*half*rate/Math.max(.03,1-b*mm*half))
  }
 }
 let handle,stem,badge,session=null
 const active=()=>session!==null
 const hide=()=>{if(handle)handle.hidden=stem.hidden=badge.hidden=true}
 const eligible=v=>mode==='design'&&project&&!waiting&&mesh===v.mesh&&!v.section&&!v.onEdge&&!v.onPoint&&
  !window.InlineTools?.active()&&!window.Select9?.items?.().length&&!activeTool&&!edgeTool&&!draft&&!pendingSketch&&!pendingFace&&!window.SketchFeature?.active()&&
  !window.HistoryTools?.rolling()&&!$('editor')?.dataset.changed&&!q('dialog[open]')&&!q('#pick9Tools:not([hidden])')
 function draw(v){
  if(!handle||view!==v)return
  if(session){position(v,session);return}
  if(!eligible(v)||!v.selectedFace||v.selectedFace!==getPlane()?.id)return hide()
  const item=info(getPlane(),clickedPoint)
  if(!item||dot(getPlane().normal,v.direction(clickedPoint))<.025)return hide()
  const [x,y]=v.project(clickedPoint)
  if(v.faceAt(x,y).id!==getPlane().id)return hide()
  position(v,{item,projected:projection(v,item),value:item.value})
 }
 function position(v,s){
  const {item,projected:p,value}=s
  const [x,y]=p.at(value-item.value),[ux,uy]=p.u
  const pad=18
  const bx=clamp(x+ux*41,pad,v.W-pad),by=clamp(y+uy*41,pad,v.H-pad)
  if(!session&&(x<0||x>v.W||y<0||y>v.H))return hide()
  handle.hidden=stem.hidden=badge.hidden=false
  const angle=Math.atan2(uy,ux)+'rad'
  stem.style.left=x+'px';stem.style.top=y+'px'
  stem.style.width=Math.hypot(bx-x,by-y)+'px'
  stem.style.transform='rotate('+Math.atan2(by-y,bx-x)+'rad)'
  handle.style.left=bx+'px';handle.style.top=by+'px'
  handle.style.setProperty('--angle',angle)
  handle.classList.toggle('dragging',!!session)
  const label=item.label+' · '+nice(value)+' mm'
  handle.setAttribute('aria-label',label+' · Sürükleyerek değiştir')
  badge.textContent=label
  badge.classList.toggle('invalid',!!s.error)
  // The measurement sits across the shaft rather than over its arrowhead.
  const w=badge.offsetWidth
  badge.style.left=clamp(bx+w+26<v.W?bx+22:bx-w-22,4,v.W-w-4)+'px'
  badge.style.top=clamp(by-14,3,v.H-32)+'px'
 }
 function valid(s){
  return session===s&&project===s.origin&&mode==='design'&&getPlane()===s.plane&&mesh===s.mesh&&!waiting
 }
 function restore(s){
  if(!s.preview||view.mesh!==s.preview)return
  view.setModel(s.model)
  view.setMesh(s.mesh,false)
  view.restoreCamera(s.camera)
  view.setFace(s.plane.id)
  s.preview=null
 }
 function clear(){
  const s=session
  if(!s)return hide()
  session=null;clearTimeout(s.timer)
  if(handle.hasPointerCapture(s.pointer))handle.releasePointerCapture(s.pointer)
  restore(s)
  hide()
  view.invalidate(false)
 }
 function cancel(){
  if(!session)return
  clear()
  msg('Ölçü değişikliği iptal edildi.')
 }
 function start(e){
  if(e.button!==0||session||!eligible(view)||view.pointers.size)return
  const plane=getPlane(),item=info(plane,clickedPoint)
  if(!item||view.selectedFace!==plane.id)return
  e.preventDefault();e.stopPropagation()
  handle.setPointerCapture(e.pointerId)
  session={origin:project,mesh,model:view.model,plane,item,projected:projection(view,item),value:item.value,
   x:e.clientX,y:e.clientY,pointer:e.pointerId,moved:false,pending:false,done:false,
   camera:view.camera(),target:(view.target||view.center).slice(),distance:view.distance*view.span}
  position(view,session)
 }
 function update(s,e){
  const dx=e.clientX-s.x,dy=e.clientY-s.y
  if(!s.moved&&Math.hypot(dx,dy)<3)return false
  s.moved=true
  const step=e.shiftKey ? .01 : e.ctrlKey ? 1 : .1
  const delta=Math.round(s.projected.delta(dx,dy)/step)*step
  const value=+clamp(s.item.value+delta,s.item.min,2000).toFixed(6)
  if(value===s.value)return false
  s.value=value;s.error=null
  if(value===s.item.value)restore(s)
  position(view,s)
  return true
 }
 function move(e){
  const s=session
  if(!s||s.done||e.pointerId!==s.pointer)return
  if(!valid(s))return clear()
  if(update(s,e))queue(s)
 }
 function end(e){
  const s=session
  if(!s||s.done||e.pointerId!==s.pointer)return
  if(!valid(s))return clear()
  update(s,e)
  s.done=true
  if(s.value===s.item.value)return clear()
  clearTimeout(s.timer);s.timer=null
  run(s)
 }
 function queue(s){
  if(!s.pending&&!s.timer&&s.value!==s.item.value)
   s.timer=setTimeout(()=>{s.timer=null;return run(s)},85)
 }
 // At most one outstanding FreeCAD rebuild. Reuse the final verified mesh
 // on pointerup so releasing the handle creates one Undo entry.
 async function run(s){
  if(!valid(s)||s.pending||s.value===s.item.value)return
  const value=s.value,p=candidate(s.origin,s.item,value)
  s.pending=true
  try{
   const data=s.cache?.value===value?s.cache.data:await api('mesh',{model:p.model})
   if(!valid(s)||value!==s.value)return
   s.cache={value,data}
   if(!s.done){
    s.preview=data.mesh
    view.setModel({...data.model,features:(data.model.features||[]).filter(f=>!f.node?.off)})
    view.setMesh(data.mesh,false)
    view.target=s.target.slice()
    if(view.perspective)view.distance=s.distance/view.span
    return
   }
   clear()
   if(await apply(p,s.item.id,false,'edit',true,data)){
    view.target=s.target.slice()
    if(view.perspective)view.distance=s.distance/view.span
    view.invalidate()
    msg(s.item.label+' · '+nice(value)+' mm')
   }
  }catch(e){
   if(session!==s){if(s.done&&s.origin===project)msg(errorText(e),true);return}
   if(!valid(s)||value!==s.value)return
   restore(s);s.error=e
   if(s.done){clear();msg(errorText(e),true)}
   else position(view,s)
  }finally{
   s.pending=false
   if(session===s){
    if(!valid(s))clear()
    else if(value!==s.value){if(s.done)run(s);else queue(s)}
   }
  }
 }
 function key(e){
  if(!session)return
  if(e.key==='Escape'||e.key==='z'&&(e.ctrlKey||e.metaKey)){
   e.preventDefault();e.stopImmediatePropagation();cancel();return
  }
  if(!['Shift','Control','Meta'].includes(e.key)){
   e.stopImmediatePropagation()
   if(e.key==='Tab'||e.key==='Enter')e.preventDefault()
  }
 }
 function bind(v){
  if(handle)return
  const stage=v.canvas.parentElement
  handle=document.createElement('button');handle.id='directDrag';handle.type='button'
  handle.title='Ölçüyü değiştirmek için oku sürükle · Shift 0,01 mm · Ctrl 1 mm · Esc iptal'
  handle.innerHTML='<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 10H16M10 4l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  stem=document.createElement('div');stem.id='dragShaft'
  badge=document.createElement('output');badge.id='dragValue'
  hide();stage.append(stem,handle,badge)
  handle.addEventListener('pointerdown',start)
  handle.addEventListener('pointermove',move)
  handle.addEventListener('pointerup',end)
  for(const event of ['pointercancel','lostpointercapture'])
   handle.addEventListener(event,e=>{if(!session?.done&&session?.pointer===e.pointerId)cancel()})
  handle.addEventListener('keydown',e=>{
   if(session||!['Enter',' '].includes(e.key)||!eligible(v))return
   const item=info(getPlane(),clickedPoint)
   if(!item)return
   e.preventDefault();e.stopPropagation()
   select(item.id)
   q('#editor input[name="'+item.key+'"]')?.select()
  })
  window.addEventListener('keydown',key,true)
  window.addEventListener('blur',cancel)
  window.addEventListener('resize',cancel)
  document.addEventListener('pointerdown',e=>{if(session&&e.target!==handle&&!handle.contains(e.target))cancel()},true)
  stage.addEventListener('wheel',e=>{if(session){e.preventDefault();e.stopImmediatePropagation()}},{passive:false,capture:true})
 }
 return {active,clear,bind,draw,info,projection,candidate}
})()
