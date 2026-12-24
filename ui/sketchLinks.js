/* A sketch owns its plane and contours. Each dependent feature keeps its own
   end condition, depth or angle. Work on the transaction copy until validation. */
;window.SketchLinks=(()=>{
 'use strict'
 const keys=['profile','innerProfiles','plane','open','z','guides','blocks','relations']
 const xy={origin:[0,0,0],u:[1,0,0],v:[0,1,0],normal:[0,0,1]}
 function equal(a,b){
  if(a===b)return true
  if(typeof a==='number'&&typeof b==='number')return Math.abs(a-b)<1e-7
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false
  return Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&equal(a[k],b[k]))
 }
 function frame(plane){
  const {id,...p}=plane||xy
  return p
 }
 function identity(s){
  return [s.profile,s.innerProfiles||[],frame(s.plane),s.z||0,!!s.open,s.guides||[],s.relations||[],s.blocks||[]]
 }
 function sheetIdentity(s){
  return [s.type,s.w,s.length,s.outline||null,frame(s.sketchFrame),s.corner||null,s.holes||[]]
 }
 function compatible(row,s){
  if(!row||!s||s.sourceDraft!==row.id)return false
  if(s.linkedDraft)return true
  if(s.kind==='extrude'||s.kind==='revolve')return equal(identity(row.spec),identity(s))
  if(!s.kind&&s.type==='P'&&s.sketchFrame){
   try{return equal(sheetIdentity(s),sheetIdentity(SketchSheet.make(row,s.t,s)))}catch{return false}
  }
  return false
 }
 const stepsOf=m=>[m.base,m.sheet,...(m.operations||[])].filter(Boolean)
 function inUse(id,m=model()){
  return stepsOf(m).some(s=>s.linkedDraft&&s.sourceDraft===id)
 }
 function related(m,row){
  return stepsOf(m).filter(s=>s.sourceDraft===row.id||s.pathDraft?.id===row.id)
 }
 function source(s,m=model()){
  if(!s?.sourceDraft)return null
  const row=m.draftSketches?.find(d=>d.id===s.sourceDraft)
  return compatible(row,s)?row:null
 }
 function sheetUpdate(current,oldRow,saved){
  if(!!oldRow.spec.open!==!!saved.spec.open)throw Error('Bağlı sacın açık veya kapalı kesit türü değiştirilemez. Yeni bir eskiz başlat.')
  const next=SketchSheet.make(saved,current.t,{length:current.length,r:current.r,k:current.k})
  if(oldRow.spec.open){
   // Keep the unfold state and manufacturing parameters where topology permits.
   if(current.type!==next.type)throw Error('Bağlı sacın büküm sayısı veya yönü değişti. Kesit türünü koru veya yeni bir eskiz başlat.')
   return {...current,...next,sourceDraft:saved.id,linkedDraft:true}
  }
  if(current.type!=='P'&&next.outline)throw Error('Bükümlü sacın tabanında dikdörtgen profili koru.')
  const output={...current}
  for(const key of ['outline','corner','holes','sketchFrame'])delete output[key]
  Object.assign(output,next,{linkedDraft:true,sourceDraft:saved.id})
  for(const key of ['r','k','h','type'])if(Object.hasOwn(current,key))output[key]=current[key]
  return output
 }
 function update(p,previous,saved){
  const m=p.model
  for(const s of related(m,previous)){
   if(s.pathDraft?.id===previous.id)continue // the kernel resolves a sweep path
   if(!compatible(previous,s))continue
   if(s===m.sheet){m.sheet=sheetUpdate(s,previous,saved);continue}
   if(!!previous.spec.open!==!!saved.spec.open)throw Error('Bağlı unsur için profilin açık veya kapalı durumunu koru. Farklı bir işlem için yeni eskiz oluştur.')
   s.linkedDraft=true
   // Keep the previous contours until the kernel resolves this reference.
   // A guide/edge count change must be detected against the old topology.
  }
 }
 // Explicit plane changes and constraint solves also edit the source, even
 // when started from a feature instead of the sketch tree node.
 function fromFeature(p,old,edited){
  const m=p.model
  if(!old?.sourceDraft)return
  const i=(m.draftSketches||[]).findIndex(r=>r.id===old.sourceDraft)
  if(i<0||!compatible(m.draftSketches[i],old))return
  const row=m.draftSketches[i]
  const next={...row,spec:Object.fromEntries(keys.filter(k=>Object.hasOwn(edited,k)).map(k=>[k,clone(edited[k])]))}
  edited.linkedDraft=true
  update(p,row,next)
  m.draftSketches[i]=next
 }
 return {inUse,related,update,compatible,source,fromFeature}
})()
