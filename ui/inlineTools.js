// A single editor in the properties pane. A pending preview or a late completion
// can only close its own handle. Geometry/history commits still run through apply().
;window.InlineTools=(()=>{
 'use strict'
 let current=null
 const active=()=>!!current?.isConnected
 const changed=()=>active()&&current.dataset.changed==='1'
 const allowFacePick=()=>active()&&current.allowFacePick===true
 function clear(){
  const pane=current
  if(!pane)return
  current=null
  pane.remove()
  pane.dispatchEvent(new Event('close'))
 }
 function submit(pane){
  if(!pane.open||waiting)return
  const form=q('form',pane)
  if(!form||form.inert)return
  const button=q('button[type=submit],input[type=submit]',form)
  if(button?.disabled)return
  if(button)form.requestSubmit(button)
  else form.requestSubmit()
 }
 // Return true if the action has been consumed, including blocked navigation.
 function handle(a,b){
  if(!active())return false
  if(a==='close'&&b&&!current.contains(b))return false
  if(waiting)return true
  if(a==='commit'){submit(current);return true}
  if(['cancel','close','revert'].includes(a)){
   current.close()
   return true
  }
  if(a.startsWith('face-')||['views','fit','plus','minus','grid','wire','dims','surface-normal'].includes(a))return false
  if(!q('form',current)){current.close();return false}
  msg('Sağ panelde işlemi onayla veya Esc ile iptal et.')
  return true
 }
 function open(title,inner,{wide=false}={}){
  if(active()||$('editor')?.dataset.changed)throw Error('Önce sağ paneldeki işlemi onayla veya iptal et.')
  if(current)clear()
  const host=$('right'),pane=document.createElement('section')
  pane.className='inlineTools'+(wide?' inlineWide':'')
  pane.setAttribute('aria-label',title)
  pane.innerHTML='<h2>'+I('sliders')+'<span>'+esc(title)+'</span>'+btn('close','close','','solo','Kapat (Esc)')+'</h2>'+inner
  pane.root=pane
  Object.defineProperty(pane,'open',{get:()=>current===pane&&pane.isConnected})
  pane.close=()=>{
   if(current!==pane)return
   clear()
   if(project)render()
  }
  const mark=()=>{pane.dataset.changed='1'}
  pane.addEventListener('input',mark,true)
  pane.addEventListener('change',mark,true)
  pane.addEventListener('click',e=>{
   const b=e.target.closest('button')
   if(b?.dataset.do==='close'){
    e.preventDefault()
    e.stopPropagation()
    if(!waiting)pane.close()
   }else if(b?.type==='button'&&b.closest('form'))mark()
  })
  const keys=e=>{
   if(!pane.open||waiting||e.isComposing||q('dialog[open]'))return
   if(e.key==='Escape'||(e.key==='Enter'&&(e.ctrlKey||e.metaKey))){
    e.preventDefault()
    e.stopPropagation()
    if(e.key==='Escape')pane.close()
    else if(!e.repeat)submit(pane)
   }
  }
  document.addEventListener('keydown',keys,true)
  // Form errors may appear below the fold after an asynchronous rebuild.
  const errors=new MutationObserver(entries=>{
   if(!pane.open)return
   for(const {target} of entries){
    if(target.textContent.trim()&&target.getClientRects().length){
     target.scrollIntoView({block:'nearest'});break
    }
   }
  })
  for(const el of qa('.err,[role=alert]',pane))errors.observe(el,{childList:true})
  pane.addEventListener('close',()=>{
   document.removeEventListener('keydown',keys,true)
   errors.disconnect()
  },{once:true})
  current=pane
  host.replaceChildren(pane)
  host.scrollTop=0
  queueMicrotask(()=>{
   if(!pane.open||pane.contains(document.activeElement))return
   const first=qa('input[type=number],input[type=text],select',pane).find(el=>!el.matches(':disabled')&&el.getClientRects().length)
   first?.focus({preventScroll:true})
  })
  return pane
 }
 return {open,active,changed,allowFacePick,handle,clear}
})()
