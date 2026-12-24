/* Sketches are independent project objects. Preview and commit use exactly the
   same operation builder. No transient geometry is stored in the project. */
;window.SketchFeature=(()=>{
 'use strict'
 let session=null
 function clear(){
  const s=session
  if(!s)return
  session=null
  window.Gesture33?.clear()
  clearTimeout(s.timer)
  delete s.form.dataset.changed
  s.restore()
 }
 const active=()=>!!session?.form.isConnected
 const choice=(key,label,opts,initial)=>'<label class="field full">'+label+
  '<select name="'+key+'" aria-label="'+label+'">'+opts.map(([k,t])=>'<option value="'+k+'"'+(k===initial?' selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label>'
 const num=(key,label,val,unit='mm')=>fields([[key,label,val,unit,'full']])
 const signedAxis=(v,sign=1)=>{
  const i=v.findIndex(a=>Math.abs(a)>.999999)
  return i<0?'':(v[i]*sign<0?'−':'+')+'XYZ'[i]
 }
 // Unlike a new revolve, a saved sketch with no explicit plane was drawn on XY.
 const xy=()=>({id:0,origin:[0,0,0],normal:[0,0,1],u:[1,0,0],v:[0,1,0]})
 function axes(spec){
  const p=spec.profile,frame=spec.plane||xy()
  const list=[['y','Dikey · '+(signedAxis(frame.v)||'Yerel Y')],['x','Yatay · '+(signedAxis(frame.u)||'Yerel X')]]
  const add=(label,a,b,source)=>{
   if(Math.hypot(a[0]-b[0],a[1]-b[1])>=.01)list.push(['l'+list.length,label,[a,b],source])
  }
  for(const [i,g] of (spec.guides||[]).entries())if(g.points.length===2)add((g.kind==='center'?'Merkez çizgisi ':'Yardımcı çizgi ')+(i+1),...g.points,{kind:'guide',index:i})
  let best=list.length>2?list[2][0]:'y'
  if(p.type==='polygon'){
   const valid=k=>p.points.every(pt=>pt[k]>=0)||p.points.every(pt=>pt[k]<=0)
   for(let i=0;i<p.points.length-(spec.open?1:0);i++){
    if(!p.bulges?.[i])add('Profil kenarı '+(i+1),p.points[i],p.points[(i+1)%p.points.length],{kind:'edge',index:i})
   }
   if(best==='y'&&!valid(0))best=valid(1)?'x':list[2]?.[0]||'y'
  }else if(best==='y'&&Math.abs(p.y)>Math.abs(p.x))best='x'
  return {list,best}
 }
 const supports=(m,kind,action)=>['sheet','extrude','revolve'].includes(kind)
  &&['base','add','cut'].includes(action)&&(kind!=='sheet'||action==='base')
  &&(action==='base')===!!m.sketchOnly
 function candidate(row,kind,action,v){
  const p=clone(project),m=p.model,seed=Draft13.seed(row)
  const base=action==="base",sheet=kind==="sheet",rev=kind==="revolve",thin=seed.open&&!sheet
  if(!supports(m,kind,action))throw Error('Seçili eskiz için uygun bir işlem seç.')
  if(sheet){
   m.sheet={...SketchSheet.make(row,v.thickness,{length:v.length,r:v.r}),linkedDraft:true}
   delete m.sketchOnly
   return [p,'stock']
  }
  const op={...seed,kind,mode:action,sourceDraft:row.id,linkedDraft:true}
  if(['spline','control-spline'].includes(op.profile.type))throw Error('Açık spline için Yol boyunca süpür işlemini seç.')
  if(thin)op.thin=v.thin
  if(rev){
   op.plane??=xy()
   op.angle=v.angle
   const axis=axes(seed).list.find(([key])=>key===v.axis),line=axis?.[2]
   op.axis=line?'line':v.axis
   if(line){op.axisPoints=clone(line);op.axisSource=clone(axis[3])}
  }else{
   op.length=(v.direction==='out'?-1:1)*(v.length??1)
   if(v.end&&v.end!=='blind')op.end=v.end
  }
  if(base){
   delete m.sketchOnly
   m.base=op
   return [p,'stock']
  }
  op.finishCount=rounds().length
  m.operations??=[]
  m.operations.push(op)
  return [p,'@s'+(m.operations.length-1)]
 }
 function open(row,kind,action,defaults={}){
  if(waiting||mode!=='design')return
  const base=action==='base',cut=action==='cut',sheet=kind==='sheet',rev=kind==='revolve'
  if(!row||!Draft13.get(row.id))return msg('Önce model ağacından bir eskiz seç.')
  if(!supports(model(),kind,action))return msg('Seçili eskiz için uygun bir işlem seç.')
  if(!session&&($('editor')?.dataset.changed||draft||edgeTool))return msg('Önce düzenlemeyi uygula veya iptal et.')
  clear()
  row=Draft13.get(row.id)
  if(selected!==row.id)select(row.id)
  else resetTool()
  const origin=project,seed=Draft13.seed(row),thin=seed.open&&!sheet
  const periodic=seed.profile.type==='periodic-spline'
  const normal=(seed.plane||xy()).normal
  const dirLabel=(sign,title)=>title+(signedAxis(normal,sign)?' · '+signedAxis(normal,sign):'')
  const directions=seed.plane?.id
   ?[['out',dirLabel(1,'Yüzden dışarı')],['in',dirLabel(-1,'Yüzün içine')]]
   :[['out',dirLabel(1,'Normal yönü')],['in',dirLabel(-1,'Ters yön')]]
  const ends=[['blind','Belirli mesafe'],['mid','Orta düzlem']]
  if(cut)ends.push(['through','Boydan boya'],['both','İki yönde tümü'])
  const axis=rev?axes(seed):null
  const title=sheet?'Sac levha':rev?(cut?'Döndürerek kes':'Döndürerek katı'):thin?(cut?'İnce kanal':'İnce cidar'):cut?'Ekstrüzyonla kes':'Ekstrüzyon'
  const confirm=sheet?'Sac oluştur':base?'Katı oluştur':cut?'Gövdeyi kes':'Gövdeye ekle'
  const shape=seed.open?'Açık profil':(1+(seed.innerProfiles?.length||0))+' kapalı kontur'
  let controls=''
  if(sheet){
   controls=num('thickness','Sac kalınlığı',2)
   if(seed.open){
    controls+=num('length','Sac boyu',100)
    if(seed.profile.points?.length>2)controls+=num('r','İç büküm yarıçapı',2)
    controls+='<div class="sf-size full">Kesit orta çizgisi · İki yöne eşit</div>'
   }
   try{
    const info=SketchSheet.info(row,2)
    if(!seed.open)controls+='<div class="sf-size full"><div id="sfBounds">'+(info.freeform?'Serbest kontur':kv('Taban',nice(info.width)+' × '+nice(info.length)+' mm'))+'</div>'+kv('Yön',dirLabel(-1,'Alt yüz'))+'</div>'
   }catch{} // make() supplies the actionable geometry error in the shared alert.
  }else if(rev){
   controls=choice('axis','Dönüş ekseni',axis.list,axis.best)+num('angle','Dönüş açısı',360,'°')
  }else{
   const distance=cut&&mesh.bounds?Math.max(.01,Math.min(10,+((mesh.bounds[1].reduce((a,n,i)=>a+Math.abs(normal[i])*(n-mesh.bounds[0][i]),0))/2).toFixed(3))):10
   controls=(!periodic?choice('end','Bitiş koşulu',ends,defaults.end||'blind'):'')+
    num('length',cut?'Derinlik':'Yükseklik',distance)+choice('direction','Yön',directions,action==='add'?'out':'in')
  }
  if(thin)controls+=num('thin',cut?'Kanal genişliği':'Cidar kalınlığı',2)
  $('right').innerHTML=rightTitle(sheet?'layer':cut?'cut':kind,title,row.name)+
   '<form class="pane sf-panel" id="editor" data-changed="1">'+
   '<div class="sf-source">'+I('sketch')+'<span>'+esc(sheet?(seed.open?'Kesitten sac':'Düz levha'):shape)+'</span></div>'+
   '<div class="fields">'+controls+'</div>'+
   '<div id="sfSheet42" aria-live="polite"></div>'+
   '<output id="sfStatus" role="status" aria-live="polite"></output><div id="formerr" class="err" role="alert"></div>'+
   '<div class="actions"><button type="button" id="sfCancel" title="İptal (Esc)">İptal</button>'+confirmBtn(confirm)+'</div>'+
   '<p class="detail">Eskizi düzenlediğinde bu unsur da güncellenir.</p></form>'
  $('right').scrollTop=0
  const form=$('editor'),status=$('sfStatus'),err=$('formerr'),submit=q('button[type=submit]',form)
  const ctl=k=>form.elements.namedItem(k)
  const previous={mesh:view.mesh,model:view.model,camera:view.camera(),name:viewName}
  const s=session={form,restore,timer:null}
  let previewMesh=null,serial=0,ready33=null
  for(const field of qa('input[type=number]',form)){
   field.min='0.01';field.max=field.name==='angle'?'360':'2000'
  }
  function current(){
   return session===s&&form.isConnected&&origin===project&&mode==='design'&&selected===row.id&&Draft13.get(row.id)===row
  }
  function restore(){
   if(previewMesh&&view.mesh===previewMesh){
    view.setModel(previous.model)
    view.setMesh(previous.mesh,false)
    view.restoreCamera(previous.camera)
    labelView(previous.name)
    view.highlight(selected)
   }
   previewMesh=null
  }
  function show(k,on){
   const el=ctl(k)
   if(!el)return
   el.disabled=!on;el.closest('label').hidden=!on
  }
  const build=()=>candidate(row,kind,action,values(form))
  function report(state,message){
   status.dataset.state=state;status.textContent=message
  }
  function fail(e){
   restore()
   report('','')
   err.textContent=errorText(e)
   submit.disabled=true
  }
  async function preview(n){
   if(n!==serial||!current()||waiting)return
   try{
    const [p]=build()
    const data=await api('mesh',{model:p.model})
    if(n!==serial||!current()||waiting)return
    ready33={model:JSON.stringify(p.model),data}
    const first=!previewMesh
    previewMesh=data.mesh
    view.setModel(data.model)
    view.setMesh(previewMesh,base&&first)
    if(base&&first)face('iso')
    if(sheet&&data.model?.sheet&&$('sfBounds')){
     const s=data.model.sheet
     $('sfBounds').innerHTML=kv(s.outline?'Dış ölçü':'Taban',nice(s.w)+' × '+nice(s.length)+' mm')
    }
    const volume=Math.abs(previewMesh.volume-mesh.volume)
    const delta=base?'':cut?'−':'+'
    report('ok','Önizleme hazır'+(Number.isFinite(volume)?' · '+delta+nice(volume/1000)+' cm³':''))
   }catch(e){if(n===serial&&current()&&!waiting)fail(e)}
  }
  function change(){
   const n=++serial
   if(!base&&project.model.sheet&&window.Sheet?.advice42){
    const box=$('sfSheet42')
    try{
     const [p]=build()
     box.innerHTML=Sheet.advice42(p.model.sheet,[p.model.operations.at(-1)])
    }catch{box.innerHTML=''}
   }
   ready33=null
   view.invalidate?.(false)
   clearTimeout(s.timer)
   const end=ctl('end')?.value
   show('length',!['through','both'].includes(end))
   show('direction',!['mid','both'].includes(end))
   err.textContent=''
   submit.disabled=!form.checkValidity()
   if(submit.disabled){
    restore();return report('invalid','Geçerli bir ölçü gir.')
   }
   report('loading','Önizleme hesaplanıyor…')
   s.timer=setTimeout(()=>preview(n),170)
  }
  form.oninput=change
  $('sfCancel').onclick=()=>{if(current()&&!waiting)select(row.id)}
  form.onsubmit=async event=>{
   event.preventDefault()
   if(waiting||!current()||form.dataset.committing9||submit.disabled||!form.reportValidity())return
   form.dataset.committing9='1'
   ++serial;clearTimeout(s.timer)
   try{
    const [p,id]=build()
    report('loading','Uygulanıyor…')
    const cached=ready33?.model===JSON.stringify(p.model)?ready33.data:null
    const ok=await apply(p,id,true,'edit',true,cached)
    if(ok){
     if(base)face('iso')
     q('#left .node.active')?.scrollIntoView({block:'nearest'})
    }else if(current())fail(Error('İşlem uygulanamadı. Ölçüleri kontrol et.'))
   }catch(e){if(current())fail(e)}
   finally{delete form.dataset.committing9}
  }
  if(kind==='extrude')window.Gesture33?.begin(seed,ctl('length'),form,current,change,cut?'Derinlik':'Yükseklik')
  change()
  const first=q('input[type="number"]:not(:disabled)',form)||q('select',form)
  first?.focus();first?.select?.()
 }
 return {open,active,clear,candidate}
})()
