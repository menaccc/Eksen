
'use strict'
const stepName=file=>/\.(step|stp)$/i.test(file.name)
// ZIP dependencies have a separate memory budget. Never hash, persist or
// re-read a large STEP in JS. Store local picker tokens only for the viewer.
const Step45=(()=>{
 const disk=new WeakMap()
 const large=file=>!!file&&stepName(file)&&file.size>128*1024**2
 const note=file=>large(file)?' Özgün STEP, ZIP paketine eklenmez. Kaynağı ayrı sakla.':''
 const capture=file=>large(file)?null:PackLinks9.capture(file)
 function fromDisk({name,size,modified,id}){
  const file=Object.freeze({name,size,lastModified:modified})
  disk.set(file,{id,size,modified})
  return file
 }
 async function request(file,{selected=null,signal,viewOnly=false,status}={}){
  const local=disk.get(file)
  let url=viewOnly?'step-view':'step',mime='application/octet-stream',body=file
  if(local){
   url='files9';mime='application/json'
   body=JSON.stringify({op:'step',...local,viewOnly,...(selected===null?{}:{selected})})
  }else if(selected!==null){
   const index=new ArrayBuffer(4)
   new DataView(index).setUint32(0,selected,true)
   url='step-part42';body=new Blob([index,file])
  }
  let timer,previous,cancel,controller
  if(file.size>=32*1024**2&&status){
   previous=status.textContent
   const start=Date.now(),size=(file.size/1024**2).toLocaleString('tr-TR',{maximumFractionDigits:1})
   const paint=()=>{status.textContent=(selected===null?'STEP açılıyor':'Katı okunuyor')+' · '+size+' MiB · '+Math.floor((Date.now()-start)/1000)+' sn'}
   paint();timer=setInterval(paint,1000)
   if(!signal&&status.parentElement?.id==='busy'){
    controller=new AbortController()
    signal=controller.signal
    cancel=document.createElement('button')
    cancel.type='button';cancel.className='secondary';cancel.textContent='İptal'
    cancel.onclick=e=>{e.preventDefault();e.stopPropagation();controller.abort()}
    status.parentElement.append(cancel)
   }
  }
  try{
   return await fetch(url,{method:'POST',signal,headers:{'Content-Type':mime},body})
  }catch(e){
   if(controller?.signal.aborted)throw Error('STEP açma işlemi iptal edildi.')
   throw e
  }finally{
   cancel?.remove()
   if(timer!==undefined){clearInterval(timer);status.textContent=previous}
  }
 }
 return {large,note,capture,fromDisk,request}
})()
function readFileActions(){
 for(const id of ['file','componentFile','quickStep']){
  $(id).onchange=e=>{
   const f=e.target.files[0];e.target.value=''
   if(f)readProject(f,id==='componentFile',id==='quickStep')
  }
 }
 const files=e=>e.dataTransfer?.types?.includes('Files')
 document.addEventListener('dragover',e=>{
  if(!files(e))return
  e.preventDefault()
  if(!waiting&&!q('dialog[open]')&&!componentSession&&!HistoryTools.rolling()){
   $('dropLayer').hidden=false;e.dataTransfer.dropEffect='copy'
  }
 })
 document.addEventListener('dragleave',e=>{if(!e.relatedTarget)$('dropLayer').hidden=true})
 document.addEventListener('drop',e=>{
  e.preventDefault();$('dropLayer').hidden=true
  if(window.InlineTools?.active()||window.DirectDrag?.active()||window.Move26?.active()||window.SketchFeature?.active())return msg('Önce işlemi onayla veya Esc ile iptal et.')
  const f=e.dataTransfer?.files?.[0]
  if(f&&!q('dialog[open]'))e.shiftKey&&!stepName(f)?Files9.readonly(f):readProject(f,false,e.shiftKey)
 })
}
async function readProject(f,add=false,viewOnly=false){
 if(HistoryTools.rolling())return
 if(waiting||(!project&&!$('empty9'))||!f||componentSession)return
 if(add&&mode!=='assembly')return
 const ext=f.name.split('.').pop().toLowerCase()
 if(ext==='dxf'&&!add&&!viewOnly)return DxfProfile.open(f)
 const isStep=stepName(f)||['igs','iges','brep','stl'].includes(ext)
 const endpoint=stepName(f)?'step':ext==='igs'?'iges':ext
 const format=endpoint.toUpperCase()
 if(viewOnly&&!stepName(f))return msg('STEP veya STP dosyası seç.',true)
 if(!isStep&&!/\.(eksen|json)$/i.test(f.name))return msg('STEP, IGES, BREP, STL veya Eksen dosyası seç.',true)
 if(!f.size)return msg('Dosya boş.',true)
 const cap=isStep?128:32
 if(!stepName(f)&&f.size>cap*1024*1024)return msg('Dosya '+cap+' MB sınırını aşıyor.',true)
 // A preview never replaces a document. Defer confirmation until a solid is ready.
 const mayPreview=stepName(f)||ext==='stl'
 if(!add&&!viewOnly&&!mayPreview&&!canReplace())return
 pause();msg('')
 const label=cleanName(f.name.replace(/\.[^.]+$/,''))
 let p,m
 try{
  busy(true);$('busy').lastChild.textContent=isStep?format+' okunuyor…':'Proje açılıyor…'
  if(isStep){
   const r=stepName(f)?await Step45.request(f,{viewOnly,status:$('busy').lastChild}):
    await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:f})
   if(!r.ok){
    let data
    try{data=await r.json()}catch{}
    throw Error(data?.error||format+' dosyası açılamadı.')
   }
   if(r.headers.get('Content-Type')?.includes('application/octet-stream')){
    if(add&&!mayPreview)throw Error('Montaja eklemek için tek katılı bir dosya seç.')
    $('busy').lastChild.textContent='3B önizleme hazırlanıyor…'
    const scene=window.StepReader.decode(f,await r.arrayBuffer())
    return window.StepReader.open({...scene,add})
   }
   if(mayPreview&&!add&&!canReplace())return
   m=await r.json()
   if(m.model.exchange)m.model.exchange.label=label
   p={version:3,name:label,model:m.model}
  }else{
   p=JSON.parse((await f.text()).replace(/^\uFEFF/,''))
   if(![1,2,3,4,5,6,7,8].includes(p?.version)||!p?.model)throw Error('Geçerli bir .eksen projesi seç.')
  }
  const raw9=await Step45.capture(f)
  if(raw9&&(add||isStep))p.links9=[raw9]
  busy(false);$('busy').lastChild.textContent='Model hesaplanıyor'
  if(add){
   const ok=await insertComponent(p,m)
   if(ok&&Step45.large(f))msg('Yerleştirmek için tıkla.'+Step45.note(f),false,7500)
   return ok
  }
  if(await apply(p,'stock',true,'reset',true,m)){
   window.Documents?.opened(f,null,raw9)
   if(!isStep&&p.model.components){await window.Linked30?.refreshOpen();window.Sources42?.check()}
   if(isStep)msg((p.model.components?`${p.model.components.length} katı montaj olarak açıldı.`:format+' katısı açıldı.')+Step45.note(f),false,Step45.large(f)?7500:undefined)
  }
 }catch(e){msg(e instanceof SyntaxError?'Dosya okunamadı. Geçerli bir proje seç.':errorText(e),true,5500)}
 finally{busy(false);$('busy').lastChild.textContent='Model hesaplanıyor'}
}
function exchangePanel(){
 const [lo,hi]=mesh.bounds
 const size=hi.map((v,i)=>v-lo[i])
 $('right').innerHTML=rightTitle('cube',model().exchange.label,(model().exchange.source||'step').toUpperCase()+' · İçe aktarılan katı')+
 `<div class="pane"><h3>Boyutlar</h3>${size.map((v,i)=>kv('XYZ'[i],nice(v)+' mm')).join('')}${kv('Hacim',nice(mesh.volume/1000)+' cm³')}</div>
 <div class="pane"><h3>Katı işlemleri</h3><div class="stepops">
 ${btn('step-add','extrude','Katı ekle','secondary')}${btn('step-cut','pocket','Kes','secondary')}${btn('step-hole','hole','Delik','secondary')}${btn('step-round','fillet','Yuvarlat','secondary')}
 </div>${model().exchange.route?btn('routing','routeIcon','Güzergâhı düzenle','secondary'):btn('recognize','tree','Unsurları tanı','secondary','Plaka ve diski düzenlenebilir hale getir',!!componentSession)}${errorBox}</div>`
}
function importedOp(op){
 if(getPlane()&&op==='step-hole')return surfaceAction('surface-hole')
 if(op==='step-round')return startFinish('fillet')
 return openSketch('extrude',op==='step-add'?'add':'cut',null,op==='step-hole'?'circle':null)
}

async function recognizeImport(){
 if(!model().exchange||componentSession)return
 let result
 try{
  busy(true)
  result=await api('recognize',{model:model()})
 }catch(e){showError(errorText(e));return}finally{busy(false)}
 const {stock:s,features}=result.model
 const contour=s.type==='disc'?'Disk · Ø'+nice(s.w):'Plaka · '+nice(s.w)+' × '+nice(s.h)
 modal('Unsurları tanı',`<div class="pane" id="recognized">
  <h3>${contour} × ${nice(s.t)} mm</h3>
  ${features.map((f,i)=>kv((i+1)+'. '+(f.type==='hole'?'Delik Ø'+nice(f.d):'Cep '+nice(f.w)+' × '+nice(f.h)),f.through?'Boydan boya':nice(f.depth)+' mm')).join('')}
  <p>Yeni modelin sıfır noktası üst yüzün merkezinde olacak. Öteleme (X, Y, Z) ${result.shift.map(nice).join(' / ')} mm.</p>
  <p>İçe aktarılan gövde bu unsurlarla değiştirilir. Ctrl+Z ile geri alabilirsin.</p>
  <div class="actions">${btn('close','close','Vazgeç','secondary')}<button class="primary" id="acceptRecognition">Düzenlenebilir yap</button></div>
 </div>`)
 $('acceptRecognition').onclick=async()=>{
  $('modal').close()
  const p=clone(project)
  p.model=result.model
  delete p.jobs;delete p.cam;delete p.setups
  if(await apply(p,'stock',true))msg('Gövde ve '+features.length+' kesim tanındı.')
 }
}
