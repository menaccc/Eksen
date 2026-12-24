
;(()=>{
'use strict'
const rows=()=>model().refs||[]
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0)
const add=(a,b,k=1)=>a.map((x,i)=>x+k*b[i])
const cross=([a,b,c],[d,e,f])=>[b*f-c*e,c*d-a*f,a*e-b*d]
const unit=v=>{const n=Math.hypot(...v);if(n<1e-8)throw Error('A, B ve C farklı ve aynı doğru dışında olmalı.');return v.map(x=>x/n)}
const normalize=v=>v.map(a=>Math.abs(a)<1e-12?0:Number(a.toFixed(12)))
const vectorText=p=>p.map(n=>Number(n.toFixed(3)).toLocaleString('tr-TR',{useGrouping:false})).join(' / ')
function frame(origin,u,v){
 const x=unit(u),normal=unit(cross(x,unit(v))),y=unit(cross(normal,x))
 return {id:0,origin:normalize(origin),u:normalize(x),v:normalize(y),normal:normalize(normal)}
}
function sources(){
 const world=[0,0,0],x=[1,0,0],y=[0,1,0],z=[0,0,1]
 const list=[{name:'Üst düzlem · XY',plane:frame(world,x,y)},
  {name:'Ön düzlem · XZ',plane:frame(world,x,z)},
  {name:'Sağ düzlem · YZ',plane:frame(world,y,z)},...rows()]
 for(const p of mesh.planes||[])list.push({name:`Yüz ${p.id} · ${vectorText(p.origin)}`,plane:p})
 const base=getPlane()
 if(base){
  if(base.id&&clickedPoint)list.unshift({name:`Yüz ${base.id} · Seçim noktası`,plane:{...base,origin:[...clickedPoint]}})
  const idx=list.findIndex(c=>c.plane===base)
  if(idx>=0)list.unshift(...list.splice(idx,1))
  else list.unshift({name:'Seçili düzlem',plane:base})
 }
 return list
}
function build(form,options){
 const e=k=>form.elements.namedItem(k)
 const value=k=>{
  const n=e(k).valueAsNumber
  if(!Number.isFinite(n)||Math.abs(n)>1e9)throw Error('Geçerli koordinatlar gir.')
  return n
 }
 const method=e('method').value,base=options[+e('source').value].plane
 if(method==='points'){
  const [a,b,c]=['a','b','c'].map(p=>['x','y','z'].map(i=>value(p+i)))
  return frame(a,add(b,a,-1),add(c,a,-1))
 }
 if(method==='mid'){
  if(e('other').value==='')throw Error('Farklı konumlarda iki paralel düzlem gerekli.')
  const other=options[+e('other').value].plane
  if(Math.abs(dot(other.normal,base.normal))<.9999999)throw Error('İki paralel düzlem seç.')
  const height=dot(add(other.origin,base.origin,-1),base.normal)
  if(Math.abs(height)<1e-6)throw Error('İki düzlem çakışıyor.')
  return frame(add(base.origin,base.normal,height/2),base.u,base.v)
 }
 const angle=value('angle')*Math.PI/180
 const cos=Math.cos(angle),sin=Math.sin(angle)
 const origin=add(base.origin,base.normal,value('distance'))
 const axis=e('axis').value==='u'?base.u:base.v
 const rotate=p=>add(add(p.map(x=>x*cos),cross(axis,p),sin),axis,dot(axis,p)*(1-cos))
 return frame(origin,rotate(base.u),rotate(base.v))
}
// Project the plane onto the same 3D viewport as the solid and the live sketches.
function drawPlane(ctx,v,plane,source){
 const {origin:o,u,v:y,normal:n}=plane
 const a=Math.max(.1,v.span)*.33
 const at=(x,z)=>v.project(add(add(o,u,a*x),y,a*z))
 const corners=[at(-1,-1),at(1,-1),at(1,1),at(-1,1)]
 const center=v.project(o),xy=([x,y])=>Number.isFinite(x)&&Number.isFinite(y)
 if(![...corners,center].every(xy))return
 const line=([x,y],[a,b])=>{ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(a,b);ctx.stroke()}
 ctx.save()
 ctx.beginPath()
 corners.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y))
 ctx.closePath()
 ctx.fillStyle='#3495e431';ctx.fill()
 ctx.strokeStyle='#0969b4';ctx.lineWidth=1.7;ctx.stroke()
 ctx.strokeStyle='#287bb24a';ctx.lineWidth=1
 for(let i=-3;i<=3;i++){
  line(at(i/4,-1),at(i/4,1))
  line(at(-1,i/4),at(1,i/4))
 }
 if(source){ctx.setLineDash([4,3]);ctx.strokeStyle='#274d6f';line(v.project(source.origin),center);ctx.setLineDash([])}
 ctx.font='bold 12px Arial'
 for(const [axis,label,c] of [[u,'X','#a53620'],[y,'Y','#0a7541'],[n,'N','#084b96']]){
  const end=v.project(add(o,axis,a*.72))
  if(!xy(end)||Math.hypot(end[0]-center[0],end[1]-center[1])<8)continue
  ctx.strokeStyle=ctx.fillStyle=c;ctx.lineWidth=2;line(center,end)
  ctx.beginPath();ctx.arc(end[0],end[1],2.5,0,2*Math.PI);ctx.fill()
  ctx.lineWidth=3;ctx.strokeStyle='#ffffffe6'
  ctx.strokeText(label,end[0]+4,end[1]-4);ctx.fillText(label,end[0]+4,end[1]-4)
 }
 ctx.restore()
}
function use(i){
 const row=rows()[i]
 if(!row)return
 setWorkingPlane(row.plane)
 const label=document.querySelector('#bottom .face-actions span')
 if(label)label.textContent=row.name
 surfaceAction('surface-normal')
}
function open(){
 if(rows().length>=64)return msg('En fazla 64 referans düzlemi oluşturabilirsin.',true)
 const options=sources()
 const list=options.map(({name},i)=>`<option value="${i}">${esc(name)}</option>`).join('')
 if(!sketchReady())return
 const start=project,route=pendingSketch
 let seq=1
 while(rows().some(r=>r.name==='Düzlem '+seq))seq++
 const field=(id,v,name,unit='mm')=>`<div class="num"><input type="number" name="${id}" step="any" aria-label="${name}" value="${v}">${unit?`<span>${unit}</span>`:''}</div>`
 const xyz=[['a',0,0,0],['b',20,0,0],['c',0,20,0]].map(([k,...v])=>`<b>${k.toUpperCase()}</b>`+['x','y','z'].map((axis,i)=>field(k+axis,v[i],k.toUpperCase()+' '+axis.toUpperCase(),'')).join('')).join('')
 const d=InlineTools.open('Referans düzlemi',`<form class="ref-editor">
 <div class="ref-fields">
 <label class="field">Düzlem adı<input type="text" required maxlength="60" name="label" value="Düzlem ${seq}"></label>
 <label class="field">Yöntem<select name="method"><option value="offset">Ofset ve açı</option><option value="mid">Orta düzlem</option><option value="points">Üç nokta</option></select></label>
 <label class="field">Kaynak<select name="source">${list}</select></label>
 <label class="field">İkinci düzlem<select name="other"></select></label>
 <label class="field">Normal yönde ofset${field('distance',10,'Ofset')}</label>
 <div class="ref-col"><label class="field">Dönme ekseni<select name="axis"><option value="u">Yerel X</option><option value="v">Yerel Y</option></select></label><label class="field">Açı${field('angle',0,'Açı','°')}</label></div>
 <div class="ref-xyz"><span></span><b>X</b><b>Y</b><b>Z</b>${xyz}</div>
 <div class="ref-help"></div></div>
 <div class="ref-demo"><small></small><small></small></div>
 <div role="alert" class="err"></div>
 <div class="actions">${btn('close','close','Vazgeç')}${confirmBtn('Oluştur ve seç')}</div></form>`)
 const form=d.querySelector('form'),el=k=>form.elements.namedItem(k),notice=d.querySelector('.err')
 const confirm=d.querySelector('[type=submit]'),[p,n]=d.querySelectorAll('.ref-demo small')
 const previous={overlay:view.overlay,onFace:view.onFace,selected:view.selectedFace,camera:view.camera(),name:viewName,title:$('viewName').innerHTML}
 let plane=null,source=null
 const overlay=(ctx,v)=>{
  previous.overlay?.call(v,ctx,v)
  if(plane&&d.open)drawPlane(ctx,v,plane,source)
 }
 const pick=id=>{
  if(!d.open||waiting||!id||el('method').value==='points')return
  const ix=options.findIndex(o=>o.plane.id===id&&mesh.planes?.includes(o.plane))
  if(ix<0){msg('Kaynak için düz bir yüz seç.');return}
  el('source').value=String(ix)
  d.dataset.changed='1'
  update('source')
 }
 d.allowFacePick=true
 view.overlay=overlay;view.onFace=pick
 d.addEventListener('close',()=>{
  if(view.overlay===overlay)view.overlay=previous.overlay
  if(view.onFace===pick)view.onFace=previous.onFace
  if(project===start){
   view.setFace(previous.selected)
   view.restoreCamera(previous.camera)
   viewName=previous.name;$('viewName').innerHTML=previous.title
  }
  view.invalidate(false)
 },{once:true})
 // Leave an oblique view alone. Show the depth of an offset in a straight-on view.
 if(Math.abs(dot(view.eye,options[0].plane.normal))>.99999){
  view.orient(unit([1,-1,1]));view.fit();labelView('iso')
 }
 function update(change){
  const point=el('method').value==='points',mid=el('method').value==='mid'
  source=point?null:options[+el('source').value].plane
  view.setFace(source?.id||null)
  el('source').parentElement.hidden=point;el('other').parentElement.hidden=!mid
  el('distance').closest('label').hidden=mid||point;d.querySelector('.ref-col').hidden=mid||point
  d.querySelector('.ref-xyz').hidden=!point
  for(const input of form.querySelectorAll('input[type=number],select'))input.disabled=!!input.closest('[hidden]')
  d.querySelector('.ref-help').textContent=point?'A yerel orijin, AB yerel X yönüdür. Koordinatlar mm cinsindendir.':mid?'Paralel yüzler ve düzlemler listelenir.':'Düzlem önce ötelenir, sonra kendi orijini etrafında döner.'
  if(mid&&change!=='other'){
   const a=options[+el('source').value].plane
   const prev=el('other').value
   const valid=options.map(({name,plane:b},i)=>Math.abs(dot(a.normal,b.normal))>.9999999&&Math.abs(dot(add(a.origin,b.origin,-1),a.normal))>1e-6?`<option value="${i}">${esc(name)}</option>`:'').join('')
   el('other').innerHTML=valid||'<option value="">Paralel düzlem yok</option>'
   if(change!=='source'&&prev&&el('other').querySelector('option[value="'+prev+'"]'))el('other').value=prev
  }
  try{
   plane=build(form,options)
   p.textContent='Orijin · '+vectorText(plane.origin)+' mm'
   n.textContent='Normal · '+vectorText(plane.normal)
   notice.textContent='';confirm.disabled=false
  }catch(e){plane=null;p.textContent=n.textContent='';confirm.disabled=true;notice.textContent=e.message}
  view.invalidate(false)
 }
 form.oninput=e=>update(e.target.name)
 form.onsubmit=async e=>{
  e.preventDefault()
  if(waiting||!d.open||form.inert||project!==start||confirm.disabled)return
  try{
   const next=clone(project)
   next.model.refs??=[]
   const i=next.model.refs.length
   next.model.refs.push({name:el('label').value.trim(),plane:build(form,options)})
   form.inert=true
   if(await apply(next,selected,false,'edit',true)){d.close();pendingSketch=route;use(i)}
  }catch(err){notice.textContent=errorText(err)}
  finally{form.inert=false}
 }
 update()
}
window.Refs={
 tree(){
  if(!rows().length)return ''
  return `<div class="referenceList customRefs">${rows().map(({name,plane},i)=>`<div>${btn('ref-use-'+i,'plane','<span class="el">'+esc(name)+'</span>',getPlane()===plane?'active':'',name)}${btn('ref-remove-'+i,'trash','','','Düzlemi kaldır')}</div>`).join('')}</div>`
 },
 tools(){return btn('ref-new','plane','Referans<br>düzlemi')},
 command(a){
  if(mode!=='design'||waiting)return
  if(a==='ref-new')return open()
  const i=Number(a.split('-')[2])
  if(!Number.isInteger(i)||!rows()[i])return
  if(a.startsWith('ref-use-'))return use(i)
  if(a.startsWith('ref-remove-')){
   const p=clone(project)
   p.model.refs.splice(i,1)
   if(!p.model.refs.length)delete p.model.refs
   return apply(p,selected,false)
  }
 }
}
})()

