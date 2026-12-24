/* Structured local command plan; preview has no write side effects. */
window.Plan25=(()=>{
'use strict'
async function open(){
 if(componentSession||mode!=='design'||waiting)return msg('Önce bağımsız parça sekmesine dön.',true)
 const dialog=$('modal')
 modal('Eksen Komut Köprüsü',`<form id="plan25Form" class="pane">
 <p class="detail">AI’den aldığın veya kendin hazırladığın mm tabanlı JSON planı yapıştır. Örnek, 12 düzenlenebilir unsur oluşturur. Plan kod çalıştırmaz.</p>
 <div class="actions"><button type="button" id="plan25Demo">Flanş örneği</button><label class="field">Plan dosyası<input id="plan25File" type="file" accept=".ekplan,.json"></label></div>
 <label class="field">Komut planı<textarea id="plan25Input" rows="6" maxlength="32768" spellcheck="false" required></textarea></label>
 <p id="plan25Status" class="detail" aria-live="polite">Önizleme mevcut belgeye dokunmaz.</p>
 <canvas id="plan25Canvas" width="560" height="234" hidden></canvas>
 <div class="actions">${btn('close','close','Kapat')}<button type="submit" class="primary">Önizle</button><button type="button" id="plan25Apply" disabled>Yeni sekmeye al</button></div>
 </form>`)
 const f=$('plan25Form'),input=$('plan25Input'),status=$('plan25Status'),file=$('plan25File'),draw=$('plan25Canvas'),adopt=$('plan25Apply')
 let revision=0,candidate=null,viewer=null
 const live=()=>f.isConnected&&dialog.open
 function reset(note='Önizleme mevcut belgeye dokunmaz.'){
  revision++;candidate=null;adopt.disabled=true;draw.hidden=true
  if(viewer){viewer.destroy();viewer=null}
  status.textContent=note;status.className='detail'
  return revision
 }
 const bad=(e)=>{status.className='err';status.textContent=errorText(e)}
 dialog.addEventListener('close',()=>{if(viewer)viewer.destroy();viewer=null;candidate=null;revision++},{once:true})
 input.oninput=()=>reset()
 file.onchange=async()=>{
  const seq=reset(),selected=file.files[0];file.value=''
  if(!selected)return
  try{
   if(selected.size>32768)throw Error('Plan dosyası en fazla 32 KB olmalı.')
   const s=await selected.text()
   if(live()&&seq===revision)input.value=s.replace(/^\uFEFF/,'')
  }catch(e){if(live()&&seq===revision)bad(e)}
 }
 $('plan25Demo').onclick=async()=>{
  const seq=reset()
  try{
   const sample=await api('plan25',{op:'sample'})
   if(live()&&seq===revision)input.value=JSON.stringify(sample,null,2)
  }catch(e){if(live()&&seq===revision)bad(e)}
 }
 f.onsubmit=async e=>{
  e.preventDefault()
  const seq=reset('Geometri üretiliyor…'),t=performance.now()
  try{
   let data
   try{data=JSON.parse(input.value)}catch{throw Error('JSON okunamadı. Plan biçimine bak veya örneği dene.')}
   const r=await api('plan25',{plan:data})
   if(!live()||seq!==revision)return
   draw.hidden=false;viewer=new CadView(draw);viewer.setGrid(false)
   viewer.setModel(r.model);viewer.setMesh(r.mesh,true);viewer.setView('iso')
   await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
   if(!live()||seq!==revision)return
   candidate=r;adopt.disabled=false
   const total=performance.now()-t,n=r.steps.reduce((sum,row)=>sum+row.native,0)
   status.dataset.totalMs=String(total)
   status.dataset.geometryMs=String(r.geometryMs)
   status.textContent=r.project.name+' · '+n+' unsur · motor '+nice(r.geometryMs/1000)+' sn · yerel önizleme '+nice(total/1000)+' sn'
  }catch(e){if(live()&&seq===revision)bad(e)}
 }
 adopt.onclick=async()=>{
  if(!candidate)return
  const r=candidate
  f.inert=true
  try{
   const ok=await Documents.newPart(r.project,{model:r.model,mesh:r.mesh})
   if(ok){dialog.close();msg('Parça yeni sekmede açıldı. Önceki belge değişmedi.')}
  }catch(e){if(live())bad(e)}
  finally{f.inert=false}
 }
}
return {open}
})()
