window.Manager9=(()=>{
 'use strict'
 let ticket=0,timer,original=null
 const auto={basic:true,advanced:false}
 // Keep the feature selected for tree navigation without immediately opening
 // a second editor for the feature that was just committed. No model state.
 let outcome=null
 const resetResult=()=>{outcome=null}
 const showing=()=>!!outcome&&mode==='design'&&project===outcome.project&&selected===outcome.id
 // Tab state only. Never retain the model, form, or a transient preview.
 const snapshotResult=()=>showing()?{id:outcome.id,saved:outcome.saved}:null
 const finishing=()=>!!($('editor')?.dataset.committing9||window.InlineTools?.active()||edgeTool)
 function finished(saved=true){
  if(mode!=='design'||!project||model().sketchOnly||Draft13.get())return
  // Native plates and bends already have a read-only summary with unfold/DXF.
  if(selected==='stock'&&model().sheet&&!model().sheet.outline)return
  outcome={project,id:selected,saved}
 }
 function result(){
  if(!showing())return false
  const spec=specAt(selected),sheet=selected==='stock'&&model().sheet
  const name=selected!=='stock'?HistoryTools.name(selected):sheet?'Sac levha':spec?labelSpec(spec):'Ana gövde'
  const link=spec&&window.SketchLinks?.source(spec)
  const value=spec?.kind==='extrude'&&['blind','mid'].includes(spec.end||'blind')&&Number.isFinite(spec.length)
   ?kv(spec.mode==='cut'?'Derinlik':'Yükseklik',nice(Math.abs(spec.length))+' mm'):''
  const pane=$('right')
  pane.innerHTML=rightTitle(outcome.saved?'check':'back',name,outcome.saved?'Uygulandı':'Düzenleme iptal edildi')+
   '<section class="pane" id="pmResult9" role="status">'+kv('Parça',esc(project.name))+value+
   (Number.isFinite(mesh.volume)?kv('Hacim',nice(mesh.volume/1000)+' cm³'):'')+
   '</section><section class="pane"><button type="button" class="secondary fullbtn" data-do="node" data-id="'+esc(selected)+'">'+
   I('edit')+(sheet?'Sac ayrıntıları':'Yeniden düzenle')+'</button>'+
   (link?'<div class="actions">'+btn('edit-profile','link',esc(link.name)+' · Düzenle','fullbtn')+'</div>':'')+'</section>'
  pane.scrollTop=0
  return true
 }
 function dismiss(){
  if(showing())return true
  if(mode!=='design'||waiting||!$('pmStatus9')||(activeTool&&!draft))return false
  resetTool()
  finished(false)
  render()
  return true
 }
 function clear(){
  ++ticket
  clearTimeout(timer)
  if(original){
   const prev=original
   original=null
   if(view.mesh===prev.temporary){
    view.setModel(prev.model);view.setMesh(prev.mesh,false)
    view.highlight(selected)
   }
  }
 }
 function bind(form,build,{basic=false,initial=false}={}){
  const origin=project,id=selected
  const profile=basic?'basic':'advanced'
  const box=document.createElement('div')
  box.className='pmTools9'
  box.innerHTML='<div class="pmRow9"><label class="check"><input type="checkbox" id="pmAuto9">Otomatik önizle</label><button type="button" id="pmTry9" class="secondary">Önizle</button></div><output id="pmStatus9" aria-live="polite"></output>'
  q('#formerr',form).before(box)
  const cancel=document.createElement('button')
  cancel.id='pmCancel9';cancel.type='button';cancel.textContent='İptal';cancel.title='Düzenlemeyi iptal et (Esc)'
  q('button[type=submit]',form).before(cancel)
  const status=$('pmStatus9'),opt=$('pmAuto9'),manual=$('pmTry9')
  opt.checked=auto[profile];manual.hidden=opt.checked
  const report=(key,text)=>{status.dataset.state=key;status.textContent=text}
  const current=n=>n===ticket&&form.isConnected&&project===origin&&selected===id&&!waiting
  async function preview(){
   clear()
   const n=ticket
   if(!current(n))return
   $('formerr').textContent=''
   if(!form.checkValidity()){
    const field=q(':invalid',form)
    report('error',(field?.getAttribute('aria-label')||'Ölçü')+' için geçerli bir değer gir.')
    return
   }
   try{
    const [p]=build()
    report('loading','Katı hesaplanıyor…')
    const fresh=await api('mesh',{model:p.model})
    if(!current(n))return
    const out=fresh.mesh
    original={model:view.model,mesh:view.mesh,temporary:out}
    view.setModel(fresh.model);view.setMesh(out,false)
    const delta=out.volume-mesh.volume
    report('ok','Önizleme hazır'+(Number.isFinite(delta)?'  ·  ΔV '+(delta>0?'+':'')+nice(delta)+' mm³':''))
   }catch(e){
    if(current(n)){clear();report('error',errorText(e))}
   }
  }
  function changed(){
   clear()
   if(!opt.checked){report('','');return}
   report('loading','Önizleme güncelleniyor…')
   timer=setTimeout(preview,260)
  }
  opt.addEventListener('input',e=>e.stopPropagation())
  opt.onchange=()=>{auto[profile]=opt.checked;manual.hidden=opt.checked;changed()}
  form.addEventListener('input',changed)
  manual.onclick=preview
  cancel.onclick=()=>{if(current(ticket)&&!dismiss()){clear();select(id)}}
  if(initial&&opt.checked)changed()
  form.onsubmit=async e=>{
   e.preventDefault()
   if(!current(ticket)||form.dataset.committing9||!form.checkValidity())return
   clear();report('','')
   form.dataset.committing9='1'
   try{await apply(...build())}catch(err){showError(errorText(err))}
   finally{delete form.dataset.committing9}
  }
 }
 function specFields(form,spec){
  const area=q('.fields',form)
  const selectField=(key,label,choices,current)=>'<label class="field full">'+label+'<select name="'+key+'">'+Object.entries(choices).map(([id,t])=>'<option value="'+id+'" '+(id===current?'selected':'')+'>'+t+'</option>').join('')+'</select></label>'
  const control=name=>form.elements.namedItem(name)
  const enable=(name,yes)=>{
   const el=control(name)
   if(!el)return
   el.disabled=!yes;el.closest('label').hidden=!yes
  }
  const rot=spec.kind==='revolve'
  const ex={blind:'Belirli mesafe',mid:'Orta düzlem',two:'İki mesafe'}
  if(spec.mode!=='base')ex.next='Sonraki yüz'
  if(spec.mode==='cut')Object.assign(ex,{through:'Tümünü kes',both:'İki yönde tümü'})
  if(spec.endPlane)Object.assign(ex,{face:'Yüze kadar',offset:'Yüzden ofset'})
  const opts=rot?selectField('angleMode','Dönüş',{one:'Tek yön',mid:'Orta düzlem',two:'İki açı'},spec.angleMode||'one')+selectField('axis','Dönüş ekseni',{x:'X',y:spec.plane?'Y':'Z',...(spec.axis==='line'?{line:'Seçili çizgi'}:{})},spec.axis):
   selectField('end','Bitiş koşulu',ex,spec.end||'blind')
  area.insertAdjacentHTML('afterbegin',opts)
  const extra=rot?[['reverseAngle','İkinci açı',spec.reverseAngle??45,'°','full']]:
   [['reverseLength','İkinci mesafe',spec.reverseLength??5,'mm','full'],['endOffset','Bitiş ofseti',spec.endOffset??0,'mm','full']]
  if(!spec.innerProfiles?.length){
   if(!spec.pattern)extra.push(['thin','Cidar kalınlığı',spec.thin??0])
   if(!rot)extra.push(['taper','Eğim açısı',spec.taper??0,'°'])
  }
  area.insertAdjacentHTML('beforeend',fields(extra))
  if(!rot){
   area.insertAdjacentHTML('beforeend',selectField('direction9',spec.plane?'Yön':'Kesim yönü',{'1':'İçeri','-1':'Dışarı'},spec.length<0?'-1':'1'))
   control('length').closest('label').firstChild.textContent='Mesafe'
   if(spec.plane){
    control('length').min='0.01'
    control('length').value=Math.abs(spec.length)
   }
  }
  function sync(){
   if(rot){enable('reverseAngle',control('angleMode').value==='two');return}
   const end=control('end').value
   enable('reverseLength',end==='two');enable('endOffset',end==='offset')
   enable('direction9',end==='through'||end==='next'||!!spec.plane&&['blind','two'].includes(end))
   enable('length',!['through','both','next','face','offset'].includes(end))
  }
  sync();form.addEventListener('input',sync,true)
  return target=>{
   const v=values(form)
   if(v.direction9){v.length=Number(v.direction9)*Math.abs(v.length??spec.length);delete v.direction9}
   if(v.end==='mid')v.length=Math.abs(v.length)
   if(v.end==='blind'&&!spec.end)delete v.end
   if(v.angleMode==='one'&&!spec.angleMode)delete v.angleMode
   for(const k of ['reverseLength','endOffset','reverseAngle'])delete target[k]
   if(!['face','offset'].includes(v.end))delete target.endPlane
   if(rot&&v.axis!=='line'){delete target.axisPoints;delete target.axisSource}
   Object.assign(target,v)
  }
 }
 return {bind,clear,specFields,finishing,finished,showing,result,snapshotResult,resetResult,cancel:dismiss}
})()
