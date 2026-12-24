/* Canvas shortcuts for the existing assembly selection and mate editor.
   The editor owns every preview, validation check and commit. */
;window.MatePopup26=(()=>{
 'use strict'
 let active=null
 const paths={
  ghost:'M4 7 15 3v14L4 21zM9 5l11 3v13L9 18z',
  hide:'M3 3 21 21M9 5.5Q16 3 22 12l-3 3.5M5 8l-3 4q6 9 14 6m-7-9a4 4 0 0 0 6 6',
  only:'M3 8V3h5m8 0h5v5m0 8v5h-5M8 21H3v-5M7 7h10v10H7z'
 }
 function icon(k){
  return paths[k]?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+paths[k]+'"/></svg>':I(k)
 }
 function clear(){
  if(!active)return
  active.events.abort()
  active.resize.disconnect()
  active.changes?.disconnect()
  active.bar.remove()
  active=null
 }
 // CadView replaces tris on rebuild, visibility changes and sections. Cache the
 // component bounds once per geometry, then project only eight corners per part.
 const bounds=new WeakMap()
 function projectedParts(){
  if(!view.tris?.length||!view.project)return []
  let boxes=bounds.get(view.tris)
  if(!boxes){
   boxes=new Map()
   for(const {id,pts} of view.tris){
    let box=boxes.get(id)
    if(!box)boxes.set(id,box=[pts[0].slice(),pts[0].slice()])
    for(const p of pts)for(let i=0;i<3;i++){
     if(p[i]<box[0][i])box[0][i]=p[i]
     if(p[i]>box[1][i])box[1][i]=p[i]
    }
   }
   bounds.set(view.tris,boxes)
  }
  const parts=[]
  for(const [lo,hi] of boxes.values()){
   let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity
   for(let i=0;i<8;i++){
    const [x,y]=view.project([i&1?hi[0]:lo[0],i&2?hi[1]:lo[1],i&4?hi[2]:lo[2]])
    l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)
   }
   parts.push({l:Math.floor(l)-9,r:Math.ceil(r)+9,t:Math.floor(t)-9,b:Math.ceil(b)+9})
  }
  return parts
 }
 function position(pt,w,top,bottom,bw,bh,previous){
  const x=pt?.[0]??w/2,y=pt?.[1]??(top+bottom)/2
  const right=Math.max(8,w-bw-8),low=Math.max(top,bottom-bh)
  const left=Math.round(Math.max(8,Math.min(x-32,right)))
  const parts=projectedParts().filter(p=>p.r>8&&p.l<w-8&&p.b>top&&p.t<bottom)
  const clear=(u,v)=>u>=8&&u<=right&&v>=top&&v<=low&&
   (v+bh<=y-14||v>=y+14||u+bw<=x-14||u>=x+14)&&
   !parts.some(p=>u<p.r&&u+bw>p.l&&v<p.b&&v+bh>p.t)
  // Do not move the controls under the pointer when a preview is ready.
  if(previous&&clear(...previous))return previous
  const xs=new Set([left,8,right])
  for(const p of parts){
   xs.add(p.l-bw);xs.add(p.r)
  }
  // Sweep the free vertical gaps once per horizontal position. Trying all
  // pairs of box edges against every part becomes costly on large assemblies.
  parts.push({l:x-14,r:x+14,t:Math.floor(y-14),b:Math.ceil(y+14)})
  parts.sort((a,b)=>a.t-b.t)
  let best,score=Infinity
  function gap(u,from,to){
   if(to-from<bh)return
   const v=Math.max(from,Math.min(Math.round(y-bh/2),to-bh))
   const distance=(u-left)**2+(v+bh/2-y)**2
   if(distance<score){best=[u,v];score=distance}
  }
  for(const u of xs){
   if(u<8||u>right||(u-left)**2>=score)continue
   let from=top
   for(const p of parts){
    if(p.l>=u+bw||p.r<=u)continue
    gap(u,from,Math.min(p.t,bottom))
    from=Math.max(from,p.b)
    if(from>low)break
   }
   gap(u,from,bottom)
  }
  // An enlarged model may fill the whole viewport. Dock away from the pick.
  return best||[left,y-top>bottom-y?top:low]
 }
 function popup(pt,label){
  const stage=$('stage'),bar=document.createElement('div')
  bar.id='matePopup26'
  bar.setAttribute('role','group')
  bar.setAttribute('aria-label',label)
  stage.append(bar)
  const above=[$('viewTools'),$('corner'),$('notice')],below=[$('docTabs'),$('bottom'),$('docRecover')]
  let last
  function place(){
   if(!bar.isConnected)return
   const h=stage.clientHeight
   let top=52,bottom=h-8
   for(const el of above)if(el?.offsetHeight)top=Math.max(top,el.offsetTop+el.offsetHeight+8)
   for(const el of below)if(el?.offsetHeight)bottom=Math.min(bottom,el.offsetTop-8)
   top=Math.max(8,Math.min(top,bottom-41))
   bar.style.maxHeight=Math.max(41,bottom-top)+'px'
   last=position(pt,stage.clientWidth,top,bottom,bar.offsetWidth,bar.offsetHeight,last)
   bar.style.left=last[0]+'px'
   bar.style.top=last[1]+'px'
  }
  const events=new AbortController(),resize=new ResizeObserver(place)
  active={bar,events,resize}
  resize.observe(stage)
  resize.observe(bar)
  for(const el of [...above,...below])if(el)resize.observe(el)
  const listen=(el,type,fn)=>el.addEventListener(type,fn,{signal:events.signal})
  // Move the camera freely without keeping a stale toolbar over the model.
  listen($('view'),'wheel',clear)
  listen($('view'),'pointermove',e=>{if(e.buttons&&view.dragged)clear()})
  listen($('viewTools'),'click',clear)
  bar.onkeydown=e=>{if(e.key===' ')e.stopPropagation()}
  function button(action,title,html,run){
   const b=document.createElement('button')
   b.type='button'
   b.dataset.popup26=action
   b.title=title
   b.setAttribute('aria-label',title)
   b.innerHTML=html
   if(run)b.onclick=()=>{if(!waiting&&bar.isConnected&&mode==='assembly')run()}
   else b.dataset.do=action
   bar.append(b)
   return b
  }
  return {button,listen,place}
 }
 function pre(r,pt,both=false,first=null){
  clear()
  const {button,listen,place}=popup(pt,both?'İki yüz seçildi':'Seçili bileşen')
  const measurement=window.Measure34?.assembly42?.(view,r,pt,first)
  if(measurement){
   const info=document.createElement('strong')
   info.textContent=measurement
   info.style.cssText='padding:6px 9px;color:#075d9c;background:#e6f4ff;border-radius:5px;font-size:13px;white-space:nowrap'
   active.bar.append(info)
  }
  // A visibility edit rebuilds the assembly. Do not discard unsubmitted fields.
  const editor=$('editor')
  if(editor)listen(editor,'input',()=>Mate26.clear())
  const id=r.component,hidden=model().hiddenParts||[],others=components().filter(c=>c.id!==id)
  const multiple=others.some(c=>!hidden.includes(c.id))
  if(multiple&&r.face!=null){
   const title=both?'Montaj ilişkisi (M) · Seçilen iki yüzü önizle':'Montaj ilişkisi (M) · Diğer parçadan '+(r.localAxis?'silindirik bir yüz seç':'bir düz yüz seç')
   button('mate-new26',title,I('link')+'Montaj ilişkisi'+(both?'<span class="pairCount26">2 yüz</span>':''))
  }
  if(window.Ghost26){
   const ghost=button('ghost','Şeffaflık','',()=>Ghost26.toggle(id))
   function update(){
    const on=Ghost26.has(id),label=on?'Şeffaflığı kaldır':'Şeffaflaştır'
    ghost.setAttribute('aria-pressed',String(on))
    ghost.setAttribute('aria-label',label)
    ghost.title=label
    ghost.innerHTML=icon('ghost')+label
   }
   listen(document,'ghost26change',update)
   update()
  }
  const source=components().find(c=>c.id===id)
  if(!both&&source&&(!source.mate||source.mate.suppressed)&&!window.Groups7?.owner?.(id)?.rigid){
   const label=source.fixed?'Sabitlemeyi kaldır':'Sabitle'
   button('asm-fixed',label,I('lock')+label)
  }
  async function visibility(keys){
   try{await Groups7.visibility(keys,id)}
   catch(e){msg(errorText(e),true)}
  }
  if(multiple){
   button('hide','Bileşeni gizle',icon('hide'),()=>visibility([...hidden,id]))
   button('only','Yalnız bu bileşeni göster',icon('only'),()=>visibility(others.map(c=>c.id)))
  }
  if(hidden.length)button('asm-showall','Tüm bileşenleri göster',I('eye'))
  if(r.normal)button('normal','Yüze dik bak',I('plane'),()=>{
   view.faceNormal(r)
   $('viewName').innerHTML=I('plane')+'Dik bakış'+I('down')
   clear()
  })
  button('mate-clear26','Seçimi kaldır (Esc)',I('close'))
  place()
 }
 function pair(s){
  clear()
  if(!s.a||!s.b||!s.form.isConnected)return
  const f=s.form,commit=f.querySelector('#mateCommit26'),status=f.querySelector('#mateStatus26')
  const point=s.b.origin||s.b.center
  const {button,listen,place}=popup(s.pickPt||(point&&view.project(point)),'Montaj ilişkisi')
  for(const source of f.querySelectorAll('.m26modes button')){
   const name=source.dataset.m26
   const b=button(name,source.title,source.querySelector('svg').outerHTML,()=>{
    source.click()
    if(name==='mode-distance'||name==='mode-angle'){
     const field=f.elements.quantity
     field?.focus()
     field?.select()
    }
   })
   b.setAttribute('aria-pressed',String(source.classList.contains('picked')))
  }
  const flip=f.querySelector('[data-m26="flip"]')
  if(flip)button('flip',flip.title,I('back'),()=>flip.click())
  const ghost=f.elements.ghostPreview26
  if(ghost){
   const b=button('ghost','Hareketli parçayı şeffaf göster',icon('ghost'),()=>ghost.click())
   const sync=()=>b.setAttribute('aria-pressed',String(ghost.checked))
   listen(ghost,'change',sync)
   sync()
  }
  const ok=button('apply','Uygula',I('check')+'Uygula',()=>commit.click())
  button('cancel','İptal (Esc)',I('close'),()=>f.querySelector('[data-m26="cancel"]').click())
  function syncPreview(){
   ok.disabled=commit.disabled
   ok.title=status.textContent||'Uygula'
   ok.dataset.state=status.dataset.state
   place()
  }
  active.changes=new MutationObserver(syncPreview)
  active.changes.observe(commit,{attributes:true,attributeFilter:['disabled']})
  active.changes.observe(status,{attributes:true,childList:true})
  syncPreview()
 }
 return {pre,pair,clear}
})()
