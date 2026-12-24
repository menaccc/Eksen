/* No model mutation here. All actions use the normal sketch feature transaction. */
;window.Gesture33=(()=>{
 'use strict'
 let bar,slider,held=null,active=null,signature=''
 function choices(row,first,used,face){
  if(face)return [['draw-circle','circle','Daire'],['draw-rect','rect','Dikdörtgen'],['surface-normal','plane','Dik bak']]
  if(!row||used)return []
  const list=Context26.options(row,first)
  if(!list.length)return []
  const primary=list[0],secondary=first?(primary[0]==='sheet'?list.find(x=>x[0]==='extrude'):list.find(x=>x[0]==='sheet')):list[1]
  return [primary,secondary,['draft13-edit','edit','Düzenle']].filter(Boolean)
 }
 function anchor(seed){
  const p=seed.profile,points=p.points
  const center=points?.length?[0,1].map(i=>{
   const v=points.map(a=>a[i])
   return (Math.min(...v)+Math.max(...v))/2
  }):[p.x,p.y]
  if(!center.every(Number.isFinite))return
  const f=seed.plane||{u:[1,0,0],v:[0,1,0],origin:[0,0,0],normal:[0,0,1]}
  return {anchor:f.origin.map((t,i)=>t+f.u[i]*center[0]+f.v[i]*center[1]+f.normal[i]*(seed.z||0)),axis:f.normal}
 }
 function dragValue(start,distance,shift,ctrl){
  const step=shift ? .01 : ctrl?1:.1
  return Number(Math.min(2000,Math.max(.01,start+Math.round(distance/step)*step)).toFixed(6))
 }
 function stop(restore=false){
  const old=held
  held=null
  if(!old)return
  if(slider.hasPointerCapture(old.id))slider.releasePointerCapture(old.id)
  slider.classList.remove('pressed')
  if(restore&&active===old.owner&&active.current()){
   active.input.value=old.start
   active.change()
  }
 }
 function clear(){
  stop();active=null;signature=''
  if(slider)slider.hidden=bar.hidden=true
 }
 function begin(seed,input,form,current,change,label){
  clear()
  const base=anchor(seed)
  if(!base||!input)return
  active={...base,input,form,current,change,label}
 }
 function frame(a){
  const len=a.input.valueAsNumber,dir=a.form.elements.namedItem('direction')?.value==='out'?1:-1
  const half=a.form.elements.namedItem('end')?.value==='mid' ? .5 : 1
  const direction=a.axis.map(x=>x*dir),start=a.anchor.map((n,i)=>n+direction[i]*half*len)
  return DirectDrag.projection(view,{anchor:start,direction,half})
 }
 function draw(v){
  if(!bar||v!==view)return
  const enabled=project&&mode==='design'&&!waiting&&!v.section&&!draft&&!edgeTool&&!activeTool&&!pendingFace&&!pendingSketch&&!window.InlineTools?.active()&&!window.HistoryTools?.rolling()&&!q('dialog[open]')
  const a=active
  if(!enabled||window.SketchFeature?.active()){
   bar.hidden=true
   if(!enabled||!a||!a.current()||a.input.disabled||!a.input.checkValidity()||!v.mesh?.vertices?.length){slider.hidden=true;return}
   const value=a.input.valueAsNumber
   const proj=held?.projected||frame(a)
   const [x,y]=proj.at(held?value-held.start:0),[dx,dy]=proj.u
   if(!Number.isFinite(x+y)||v.W<160||v.H<170){slider.hidden=true;return}
   slider.hidden=false
   const label=a.label+' '+nice(value)+' mm'
   if(slider.lastElementChild.textContent!==label)slider.lastElementChild.textContent=label
   slider.style.setProperty('--dir',Math.atan2(dy,dx)+'rad')
   const pad=slider.offsetWidth/2+7
   slider.style.left=Math.max(pad,Math.min(v.W-pad,x+dx*50))+'px'
   slider.style.top=Math.max(68,Math.min(v.H-38,y+dy*50))+'px'
   return
  }
  slider.hidden=true
  if(a||v.mesh!==mesh||window.DirectDrag?.active()||$('editor')?.dataset.changed||window.Select9?.items?.().length||window.Bend26?.active?.()||q('#pick9Tools:not([hidden])')){
   bar.hidden=true;return
  }
  const row=Draft13.get(),face=getPlane()?.id>0
  if(!row&&!face){bar.hidden=true;return}
  const opts=choices(row,!!model().sketchOnly,row&&SketchFlow.consumed(row.id),face)
  const id=JSON.stringify(opts)
  if(id!==signature){
   signature=id
   bar.innerHTML=opts.map(([action,icon,text],i)=>btn(action,icon,text,i?'':'primary',text)).join('')
  }
  bar.hidden=!opts.length||v.W<260
 }
 function bind(v){
  const parent=v.canvas.parentElement
  bar=document.createElement('nav');bar.id='suggest33';bar.hidden=true
  bar.setAttribute('aria-label','Seçime uygun işlemler')
  slider=document.createElement('button');slider.id='slide33';slider.hidden=true;slider.type='button'
  slider.title='Sürükleyerek önizle · Tıkla ve ölçü gir · Enter ile onayla'
  slider.innerHTML='<svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.8"><path d="M1 10h18m-5-5 5 5-5 5M6 5l-5 5 5 5"/></svg><span></span>'
  parent.append(bar,slider)
  slider.onpointerdown=e=>{
   if(e.button!==0||!active?.current()||held||waiting)return
   e.stopPropagation();e.preventDefault()
   held={owner:active,projected:frame(active),x:e.clientX,y:e.clientY,id:e.pointerId,start:active.input.valueAsNumber}
   slider.setPointerCapture(e.pointerId);slider.classList.add('pressed')
  }
  function move(e){
   const s=held
   if(!s||e.pointerId!==s.id||!s.owner.current())return
   const dx=e.clientX-s.x,dy=e.clientY-s.y
   if(!s.moved&&Math.hypot(dx,dy)<3)return
   s.moved=true
   const value=dragValue(s.start,s.projected.delta(dx,dy),e.shiftKey,e.ctrlKey)
   if(value===active.input.valueAsNumber)return
   active.input.value=value;active.change();v.invalidate(false)
  }
  slider.onpointermove=move
  slider.onpointerup=e=>{
   if(!held||e.pointerId!==held.id)return
   move(e);stop()
   if(active?.current()){active.input.focus();active.input.select()}
  }
  slider.onpointercancel=slider.onlostpointercapture=()=>stop(true)
  slider.onkeydown=e=>{
   if(!active?.current())return
   if(e.key==='Enter'){e.preventDefault();e.stopPropagation();active.form.requestSubmit();return}
   if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return
   e.preventDefault();e.stopPropagation()
   const step=e.shiftKey ? .01 : e.ctrlKey?1:.1
   active.input.value=dragValue(active.input.valueAsNumber,(['ArrowUp','ArrowRight'].includes(e.key)?1:-1)*step,e.shiftKey,e.ctrlKey)
   active.change()
  }
  window.addEventListener('blur',()=>stop(true))
  window.addEventListener('keydown',e=>{
   if(!held)return
   if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();stop(true);v.invalidate(false)}
   if(e.key==='Enter'){e.preventDefault();e.stopImmediatePropagation()}
  },true)
 }
 return {bind,draw,begin,clear,choices,anchor,dragValue}
})()
