/* Linked geometry is always backed by a complete component snapshot.
   IDs are document-local metadata, never filenames or a request to read disk. */
;window.Linked30=(()=>{
 'use strict'
 const valid=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x)
 const key=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('')
 const docId=p=>valid(p?.documentId30)?p.documentId30:null
 const variant=p=>cleanName(p.variant||'Ana')
 function identity(p,how,current){
  if(p.model.components)return {}
  return {documentId30:how!=='reset'&&docId(current)||docId(p)||key()}
 }
 function copy(p){
  return p.model.components?{...p,...(p.assemblyId42?{assemblyId42:key()}:{})}:{...p,documentId30:key()}
 }
 function read(c){
  const v=c?.source30
  if(!valid(v?.id)||typeof v.name!=='string'||typeof v.variant!=='string')return null
  return {id:v.id,name:cleanName(v.name),variant:cleanName(v.variant),...(v.paused===true?{paused:true}:{})}
 }
 function bind(p){
  if(docId(p)){
   const entries=Documents.sources30().filter(t=>t.key===docId(p))
   if(entries.length===1&&entries[0].variant===variant(p)&&same(entries[0].project().model,p.model))
    return {source30:{id:docId(p),name:cleanName(p.name),variant:variant(p)}}
   return {}
  }
  const ref=p.id&&read(p)
  return ref?{source30:ref}:{}
 }
 function restore(c,input,old,how){
  const link=read(input)
  if(!link)return
  // A direct change of geometry within an assembly creates a local override.
  // Automatic refresh uses a separate, validated reset or history commit.
  if(how==='edit'&&old?.source30?.id===link.id&&!same(old.model,c.model))return
  c.source30=link
 }
 function resolve(ref,sources){
  const candidates=sources.filter(t=>t.key===ref.id)
  if(!candidates.length)return {note:'Kaynak kapalı'}
  if(candidates.length>1)return {note:'Birden fazla kaynak açık'}
  const tab=candidates[0]
  if(tab.blank)return {tab,note:'Kaynakta katı yok'}
  if(ref.variant!==tab.variant)return {tab,note:ref.variant+' varyantı kapalı'}
  return {tab}
 }
 // Never update by name, by tab order, or by a nearest-looking face.
 function propose(p,sources,resume=null){
  let next=null,undo=null,count=0
  const stale=new Set(),cache=new Map()
  for(const [i,c] of p.model.components.entries()){
   const ref=read(c)
   if(!ref||resume&&c.id!==resume||ref.paused&&!resume)continue
   const {tab,note}=resolve(ref,sources)
   if(note){stale.add(ref.name+' · '+note);continue}
   if(!cache.has(ref.id))cache.set(ref.id,tab.project())
   const src=cache.get(ref.id)
   if(!src?.model||src.model.components||src.model.sketchOnly||docId(src)!==ref.id||variant(src)!==ref.variant){
    stale.add(ref.name+' · Kaynak uygun değil');continue
   }
   if(!ref.paused&&same(c.model,src.model))continue
   next??=clone(p);undo??=clone(p)
   const item=next.model.components[i]
   item.model=clone(src.model)
   item.source30={id:ref.id,name:cleanName(src.name),variant:ref.variant}
   undo.model.components[i].source30={...ref,paused:true}
   count++
  }
  return {next,undo,count,note:[...stale].join(' · ')}
 }
 // Stage and solve all instances together. Rejected mates leave every original intact.
 async function prepare(p,sources,resume=null){
  if(!Array.isArray(p?.model?.components)||!p.model.components.some(c=>read(c)))return {}
  const plan=propose(p,sources,resume)
  if(!plan.next)return plan
  if(new Blob([JSON.stringify(plan.next)]).size>32*1024*1024)throw Error('Güncellenmiş montaj 32 MB sınırını aşıyor.')
  const loaded=await api('mesh',{model:plan.next.model})
  if(!loaded?.mesh||loaded.model?.components?.length!==p.model.components.length)throw Error('Montaj doğrulanamadı.')
  // Retain solved face references when saving an inactive assembly as well.
  for(const [i,c] of loaded.model.components.entries()){
   const item=plan.next.model.components[i]
   if(c.id!==item.id)throw Error('Bileşen sırası doğrulanamadı.')
   if(c.mate)item.mate=clone(c.mate)
  }
  return {...plan,loaded}
 }
 function record(back,plan){
  back.push(plan.undo)
  if(back.length>60)back.shift()
 }
 function notify(plan){
  if(plan.error)msg('Montaj güncellenemedi. Önceki geometri korundu. '+plan.error,true,8000)
  else if(plan.count||plan.note)msg([plan.count?plan.count+' bağlı bileşen güncellendi.':'',plan.note].filter(Boolean).join(' '),!!plan.note,5000)
 }
 async function refreshOpen(){
  if(!project?.model.components||waiting)return
  let plan
  try{
   busy(true)
   try{plan=await prepare(project,Documents.sources30())}finally{busy(false)}
   if(plan.next&&await apply(plan.next,selected,true,'history',true,plan.loaded)){
    record(historyBack,plan);historyNext=[];dirty=true;render()
   }
   notify(plan)
  }catch(e){notify({error:errorText(e)})}
 }
 function panel(c){
  const ref=read(c)
  if(!ref)return ''
  const {tab,note}=resolve(ref,Documents.sources30())
  const state=note||(ref.paused?'Güncelleme duraklatıldı':'Bağlı parça')
  return '<div class="footblock source30"><h3>'+I('link')+esc(state)+'</h3>'+
   (tab?btn('source30-open','cube',esc(tab.name),'secondary fullbtn','Kaynak parçaya git'):'<div class="el">'+esc(ref.name)+'</div>')+
   (!note&&ref.paused?btn('source30-update','reset','Güncelle','secondary fullbtn'):'')+
   btn('source30-unlink','','Bağlantıyı ayır','fullbtn','Mevcut geometriyi bağımsız kopya olarak tut')+'</div>'
 }
 async function command(action,c){
  if(waiting||!read(c))return
  if($('editor')?.dataset.changed||window.Mate26?.active()||window.InlineTools?.active())return msg('Önce işlemi uygula veya Esc ile iptal et.',true)
  try{
   if(action==='source30-open'){
    const {tab,note}=resolve(read(c),Documents.sources30())
    if(tab)return await Documents.activate26(tab.id)
    return msg(note+'. Kaynak belgeyi aç veya Bağlantıyı ayır ile bağımsız düzenle.',true,6500)
   }
   if(action==='source30-unlink'){
    const next=clone(project)
    delete next.model.components.find(x=>x.id===c.id).source30
    if(await apply(next,c.id,false,'edit',true))msg('Bu bileşen bağımsız. Geri al ile tekrar bağlayabilirsin.')
   }
   if(action==='source30-update'){
    let plan
    busy(true)
    try{plan=await prepare(project,Documents.sources30(),c.id)}finally{busy(false)}
    if(plan.next&&await apply(plan.next,c.id,false,'history',true,plan.loaded)){
     record(historyBack,plan);historyNext=[];dirty=true;render()
    }
    notify(plan)
   }
  }catch(e){notify({error:errorText(e)})}
 }
 return {identity,copy,read,bind,restore,propose,prepare,record,notify,panel,command,refreshOpen}
})()
