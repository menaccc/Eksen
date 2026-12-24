/* Insert a loose component. Only the placement click commits geometry. */
;window.Insert26=(()=>{
 'use strict'
 const single=p=>!!p?.model&&!p.model.components&&!p.model.sketchOnly
 let session=null
 function geometry(data){
  const box=data?.bounds
  if(!Array.isArray(box)||box.length!==2||!box.every(p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite))||
   box[1].some((x,i)=>x<=box[0][i])||!data.vertices?.length||!data.faces?.length)
   throw Error('Parçanın üç boyutlu görünümü hazırlanamadı.')
  return {center:box[0].map((x,i)=>(x+box[1][i])/2),span:Math.hypot(...box[1].map((x,i)=>x-box[0][i]))}
 }
 const active=()=>!!session?.pane.open&&session.origin===project&&mode==='assembly'
 const offset=(a,b)=>a.map((x,i)=>x-b[i])
 const valid=pos=>pos.every(x=>Number.isFinite(x)&&Math.abs(x)<=100000)
 function update(s,point,typed=false){
  s.point=point
  s.part.position=offset(point,s.center)
  if(!typed)for(let i=0;i<3;i++)s.inputs[i].value=String(+point[i].toFixed(4))
  const ok=valid(s.part.position)
  s.submit.disabled=!ok
  s.error.textContent=ok?'':'Çalışma alanının dışında. Parçayı merkeze yaklaştır.'
  view.invalidate(false)
 }
 function move(v,pt){
  if(v!==view||!active())return false
  if(!waiting&&!session.pending&&!v.pointers.size){
   // The depth belongs to the floating part, never to geometry under the cursor.
   const z=v.project(session.point)[2]
   update(session,v.unproject(pt[0],pt[1],z))
  }
  return true
 }
 function depth(v,pt,e){
  if(v!==view||!active())return false
  if(waiting||session.pending)return true
  const s=session
  const ray=offset(s.point,v.target||v.center)
  const z=ray.reduce((n,x,i)=>n+x*v.eye[i],0)
  const ticks=Math.max(-4,Math.min(4,-e.deltaY*(e.deltaMode ? .3 : .01)))
  const step=Math.max(.01,Math.max(s.span,v.span)*.025)
  const distance=v.distance*v.span
  const next=Math.min(v.perspective?distance*.8:Infinity,z+ticks*step)
  const depth=v.perspective?next/(1-next/distance):next
  update(s,v.unproject(pt[0],pt[1],depth))
  return true
 }
 function draw(v,ctx){
  if(v!==view||!active())return
  const s=session
  s.paint(ctx,s.point)
  const [x,y]=v.project(s.point)
  ctx.save()
  ctx.beginPath()
  ctx.arc(x,y,4.5,0,2*Math.PI)
  ctx.fillStyle=valid(s.part.position)?'#086eb7':'#bc3827'
  ctx.fill()
  ctx.strokeStyle='#fff'
  ctx.lineWidth=1.6
  ctx.stroke()
  ctx.restore()
 }
 function place(v,pt){
  if(v!==view||!active())return false
  if(!waiting&&!session.pending){move(v,pt);commit(session)}
  return true
 }
 function end(s){
  if(s!==session)return
  session=null
  view.canvas.classList.remove('placing26')
  s.hint.remove()
  if(!s.pending&&mode==='assembly'&&project===s.origin){
   view.restoreCamera(s.before)
   view.history=s.history
   labelView(s.name)
   if(s.orbit)view.onOrbit?.()
  }
  view.invalidate(false)
 }
 async function commit(s){
  if(!active()||s!==session||waiting||s.pending||!valid(s.part.position))return false
  s.pending=true
  const restore=view.keepFrame26()
  try{
   const next=clone(s.origin)
   if(s.part.bundle42)Sub42.insert(next,s.part)
   else next.model.components.push(s.part)
   if(!await apply(next,s.part.id,false,'edit',true))return false
   restore()
   msg(s.part.bundle42?'Rijit alt montaj serbest yerleştirildi.':'Parça serbest. İki yüz seçip Montaj ilişkisi’ne tıkla.',false,4500)
   return true
  }catch(e){
   if(s===session)s.error.textContent=errorText(e)
   else msg(errorText(e),true)
   return false
  }finally{s.pending=false}
 }
 function begin(origin,part,data){
  const {center,span}=geometry(data)
  const paint=view.placementLayer(data)
  resetTool()
  const pane=InlineTools.open('Serbest yerleştir','<form class="pane floatPart26">'+
   '<div class="floatTitle26">'+I('cube')+'<strong>'+esc(part.name)+'</strong></div>'+
   '<p>Parçayı imleçle taşı. İstediğin yerde bir kez tıkla.</p>'+
   '<div class="floatGuide26"><div><kbd>Shift</kbd> + tekerlek <b>Derinlik</b></div><div>Orta tuş <b>Döndür</b></div><div><kbd>Esc</kbd> <b>Vazgeç</b></div></div>'+
   '<h3>Parça merkezi · mm</h3><div class="floatCoords26">'+
   ['X','Y','Z'].map(axis=>'<label>'+axis+'<input type="number" step="any" required name="'+axis+'"></label>').join('')+
   '</div><p class="detail">Montaj ilişkisi için yerleştirdikten sonra iki yüz seç.</p>'+
   '<div class="err" role="alert"></div><div class="actions">'+btn('close','close','Vazgeç')+
   '<button class="primary" type="submit">'+I('check')+'Yerleştir</button></div></form>')
  const hint=document.createElement('div')
  hint.className='floatHint26'
  hint.innerHTML='<b>Tıkla · Yerleştir</b><span>Shift + tekerlek · Derinlik</span><span>Esc · Vazgeç</span>'
  $('bottom').append(hint)
  const form=q('form',pane)
  const s=session={origin,part,pane,center,span,paint,hint,pending:false,inputs:qa('input',form),
   submit:q('[type=submit]',form),error:q('.err',form),before:view.camera(),history:view.history.slice(),
   name:viewName,orbit:$('viewName').textContent.includes('Serbest')}
  pane.addEventListener('close',()=>end(s),{once:true})
  try{
   view.canvas.classList.add('placing26')
   // Leave room for a large component on entry. The user can still pan,
   // zoom and orbit. Escape restores the original framing.
   const fit=Math.min(view.W*.39,view.H*.57)/span
   if(view.scale>fit){
    const factor=fit/view.scale
    view.scale=fit
    view.offset=view.offset.map(v=>v*factor)
    view.invalidate()
   }
   if(view.perspective&&view.distance*view.span<span*1.5){view.distance=span*1.5/view.span;view.invalidate()}
   update(s,view.unproject(view.W*.77,view.H*.5,0))
   form.oninput=()=>{
    if(!active()||s.pending)return
    const point=s.inputs.map(el=>el.valueAsNumber)
    if(point.every(Number.isFinite))update(s,point,true)
    else s.submit.disabled=true
   }
   form.onsubmit=e=>{e.preventDefault();return commit(s)}
   s.submit.focus({preventScroll:true})
   return true
  }catch(e){pane.close();throw e}
 }
 function ready(){
  if(mode!=='assembly'||waiting||componentSession||active())return false
  if($('editor')?.dataset.changed){showError('Önce açık düzenlemeyi uygula veya iptal et.');return false}
  return true
 }
 async function add(p,loaded=null){
  if(!ready())return false
  const origin=project
  try{
   if(p?.model?.components&&window.Sub42){
    busy(true)
    let data
    try{data=await api('mesh',{model:{...p.model,hiddenParts:[]}})}finally{busy(false)}
    if(origin!==project||mode!=='assembly')return false
    return begin(origin,Sub42.make(p,data,origin),data.mesh)
   }
   if(!single(p))throw Error('Montaja eklemek için tek katı içeren bir parça seç.')
   const c=makeComponent(p)
   if(!c.source30&&typeof p.documentId30==='string'&&/^[a-f0-9]{32}$/.test(p.documentId30)&&!window.Documents?.sources30?.().some(x=>x.key===p.documentId30)){
    c.source30={id:p.documentId30,name:cleanName(p.name),variant:cleanName(p.variant||'Ana')}
   }
   const names=new Set(origin.model.components.map(x=>x.name))
   const name=c.name
   for(let i=2;names.has(c.name);i++){
    const suffix=' ('+i+')'
    c.name=name.slice(0,64-suffix.length)+suffix
   }
   let data=loaded
   if(!data?.mesh?.bounds){
    busy(true)
    try{data=await api('mesh',{model:c.model})}
    finally{busy(false)}
   }
   if(origin!==project||mode!=='assembly')return false
   return begin(origin,c,data.mesh)
  }catch(e){
   if(origin===project){
    const error=$('insert26Error')
    if(error)error.textContent=errorText(e)
    else msg(errorText(e),true,5500)
   }
   return false
  }
 }
 function open(){
  if(!ready())return
  const tabs=(window.Documents?.partTabs?.(true)||[]).filter(p=>single(p)||window.Sub42&&p?.model?.components?.length)
  const items=examples.filter(single)
  function rows(parts,source){
   return parts.map((p,i)=>'<button type="button" data-from="'+source+'" data-part="'+i+'">'+I('cube')+
    '<span>'+esc(p.name)+(p.model.components?' · Alt montaj ('+p.model.components.length+')':'')+'</span>'+I('plus')+'</button>').join('')
  }
  resetTool()
  const pane=InlineTools.open('Parça ekle','<div class="pane insert26">'+
   '<button type="button" class="secondary" id="insert26File">'+I('open')+'Dosyadan ekle</button>'+
   '<p class="detail">Eksen parçası veya montajı, STEP, IGES, BREP, STL. Alt montajın çözülmüş konumu tek rijit grup olarak eklenir.</p>'+
   (tabs.length?'<h3>Açık parçalar ve montajlar</h3><p class="detail">Kaynak geometri montaja dönünce güncellenir.</p>'+rows(tabs,'tab'):'')+
   (items.length?'<details><summary>Örnek parçalar</summary>'+rows(items,'sample')+'</details>':'')+
   '<p class="detail">Bir parça seç. İmlecinle taşı ve tıklayarak serbest bırak.</p>'+
   '<div id="insert26Error" class="err" role="alert"></div>'+
   '<div class="actions">'+btn('close','close','Vazgeç')+'</div></div>')
  $('insert26File').onclick=()=>{
   if(!pane.open||waiting)return
   // The STL viewer can start an independent solid conversion after opening.
   pane.close()
   $('componentFile').click()
  }
  for(const b of qa('[data-part]',pane))b.onclick=()=>{
   if(!pane.open||waiting)return
   $('insert26Error').textContent=''
   return add((b.dataset.from==='tab'?tabs:items)[Number(b.dataset.part)])
  }
 }
 return {open,add,active,move,depth,place,draw}
})()
