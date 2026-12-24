/* Read and validate in isolation. The workspace decides whether to create a tab. */
;window.Source26=(()=>{
 'use strict'
 const routes={eksen:'mesh',json:'mesh',step:'step',stp:'step',iges:'iges',igs:'iges',brep:'brep',stl:'stl-solid'}
 const accept=Object.keys(routes).map(k=>'.'+k).join(',')
 const invalid=()=>Error('Geçerli bir Eksen projesi seç.')
 function check(model,kind){
  if(!model||typeof model!=='object'||Array.isArray(model))throw invalid()
  if(model.sketchOnly)throw Error('Bu belgede yalnızca eskiz var. Katı içeren bir model seç.')
  if('components' in model){
   if(kind==='assembly')throw Error('İlk bileşen için tek katı içeren bir parça seç.')
   if(!Array.isArray(model.components)||!model.components.length)throw invalid()
  }
 }
 async function binary(file,route,status){
  const r=route==='step'?await Step45.request(file,{status}):await fetch(route,{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:file})
  if(r.ok&&r.headers.get('Content-Type')?.includes('application/octet-stream')){
   await r.body?.cancel()
   throw Error('Bu dosya yalnızca önizlemede açılabiliyor. Dosya → Aç ile bir katı seç.')
  }
  let result
  try{result=await r.json()}catch{}
  if(!r.ok||!result?.model||!result.mesh)throw Error(result?.error||'Dosyadaki katı model okunamadı.')
  return result
 }
 async function read(file,kind,status){
  if(kind!=='assembly'&&kind!=='drawing')throw Error('Montaj veya teknik resim alanını seç.')
  const ext=/\.([^.]+)$/.exec(file?.name||'')?.[1].toLowerCase()
  if(!Object.hasOwn(routes,ext))throw Error('Eksen, STEP, IGES, BREP veya STL dosyası seç.')
  const route=routes[ext],native=route==='mesh',cap=native?32:128
  if(!Number.isSafeInteger(file.size)||file.size<=0)throw Error('Dosya boş.')
  if(route!=='step'&&file.size>cap*1024*1024)throw Error('Dosya '+cap+' MB sınırını aşıyor.')
  const label=cleanName(file.name.replace(/\.[^.]+$/,''))
  let p,loaded
  try{
   if(native){
    p=JSON.parse((await file.text()).replace(/^\uFEFF/,''))
    if(!Number.isInteger(p?.version)||p.version<1||p.version>8)throw invalid()
    check(p.model,kind)
    p.name=cleanName(p.name||label)
    Object.assign(p,PackLinks9.properties(p))
    for(const c of p.model.components||[])PackLinks9.properties(c)
    // Keep the native document intact for apply(), including component
    // metadata omitted from the server's canonical geometry.
    loaded=await api('mesh',{model:p.model})
   }else{
    loaded=await binary(file,route)
    if(loaded.model.exchange)loaded.model.exchange.label=label
    p={version:8,name:label,model:loaded.model}
   }
   check(loaded?.model,kind)
   if(!loaded.mesh||loaded.mesh.sketchOnly)throw Error('Katının üç boyutlu görünümü hazırlanamadı.')
   const original=await Step45.capture(file)
   if(!native&&original)p.links9=[original]
   else if(native&&kind==='assembly'){
    p.model=loaded.model
    if(!p.links9?.some(r=>r.sha256===original.sha256))p.links9=[original,...(p.links9||[])]
    PackLinks9.properties(p)
   }
   return {project:p,loaded,original}
  }catch(e){
   if(e instanceof SyntaxError)throw invalid()
   if(e?.message==='Failed to fetch')throw Error('Yerel FreeCAD bağlantısı kesildi. Eksen’i yeniden başlat.')
   if(e?.name==='NotReadableError'||e?.name==='NotFoundError')throw Error('Dosya okunamadı. Dosyayı yeniden seç.')
   throw e
  }
 }
 return {accept,read}
})()
