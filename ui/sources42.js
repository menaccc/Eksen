/* Closed sources are read only from the user's Eksen recent list or native picker.
   Imported documents never supply file paths. A refresh is always an explicit,
   validated, undoable change, even if a matching revision was found automatically. */
;window.Sources42=(()=>{
 'use strict'
 let scan=0,notice=null
 const key=p=>p?.model?.components?p.assemblyId42:p?.documentId30
 const variant=p=>cleanName(p.variant||'Ana')
 const read=async e=>{
  const b=await api('files9',{op:'bytes',id:e.id},true)
  if(!b.size||b.size>32*1024**2)throw Error('Dosya boyutu desteklenmiyor.')
  const p=JSON.parse((await b.text()).replace(/^\uFEFF/,''))
  if(!p?.model||![1,2,3,4,5,6,7,8].includes(p.version))throw Error('Geçerli bir Eksen dosyası seç.')
  return p
 }
 function references(p,all=false){
  const open=new Set(Documents.sources30().map(x=>x.key))
  const ids=new Map()
  for(const c of p.model.components){
   const ref=Linked30.read(c)
   if(ref&&!ref.paused&&(all||!open.has(ref.id)))ids.set(ref.id,c)
   if(c.sub42)ids.set(c.sub42.source,c)
  }
  return ids
 }
 async function candidates(p,all=false){
  const refs=references(p,all),matches=new Map()
  if(!refs.size)return matches
  const add=src=>{
   const id=key(src)
   if(!refs.has(id))return
   const ref=refs.get(id),expected=src.model.components?ref.sub42:ref.source30
   if(!expected||variant(expected)!==variant(src))return
   const prev=matches.get(id)
   if(prev===null||prev&&same(prev.model,src.model))return
   matches.set(id,prev?null:src)
  }
  for(const src of Documents.partTabs(true))if(all||src.model.components)add(src)
  const live=new Set(matches.keys())
  let left=64*1024**2
  for(const row of (await api('files9',{op:'list'})).items){
   if(row.unavailable||!/\.(eksen|json)$/i.test(row.name)||row.size>left)continue
   left-=row.size
   try{const src=await read(row);if(!live.has(key(src)))add(src)}catch{}
  }
  return matches
 }
 function planPart(p,src){
  if(!src.documentId30||src.model.components||src.model.sketchOnly)throw Error('Geçerli bir kaynak parça seç.')
  const items=p.model.components.filter(c=>Linked30.read(c)?.id===src.documentId30)
  if(!items.length||!items.some(c=>c.source30.variant===variant(src)))throw Error('Kaynak kimliği veya varyantı eşleşmedi. Eski parça korundu.')
  const plan=Linked30.propose(p,[{key:src.documentId30,variant:variant(src),project:()=>src}])
  const diffs=[]
  if(plan.next)for(const [i,c] of p.model.components.entries()){
   const model=plan.next.model.components[i].model
   if(c.source30?.id===src.documentId30&&!same(c.model,model))diffs.push({name:c.name,old:c.model,model})
  }
  return {...plan,diffs}
 }
 async function build(p,src){
  if(src.model.components){
   if(!src.assemblyId42||!p.model.components.some(c=>c.sub42?.source===src.assemblyId42))throw Error('Bu alt montajın kimliği eşleşmedi.')
   return Sub42.update(p,src,await api('mesh',{model:src.model}))
  }
  return planPart(p,src)
 }
 function panel(c){
  if(!c)return ''
  const changed=notice?.origin===project?notice.ids:[]
  const label=changed.length?'Kaynak değişti ('+changed.length+') · İncele':'Kaynak revizyonunu denetle'
  if(!changed.length&&(!c.source30||c.source30.paused)&&!c.sub42)return ''
  return '<div class="footblock">'+btn('sources42','reset',label,changed.length?'primary fullbtn':'secondary fullbtn')+'</div>'
 }
 async function check(){
  const origin=project,ticket=++scan
  notice=null
  if(!origin?.model?.components||!references(origin).size)return
  try{
   const ids=[]
   for(const [id,src] of await candidates(origin)){
    if(origin!==project||ticket!==scan)return
    if(!src){ids.push(id);continue}
    try{if((await build(origin,src)).count)ids.push(id)}catch{ids.push(id)}
   }
   if(origin!==project||ticket!==scan||!ids.length)return
   notice={origin,ids}
   if(!waiting&&mode==='assembly'&&!$('editor')?.dataset.changed&&!window.InlineTools?.active()&&!window.Mate26?.active()){
    const el=$('left')
    if(el&&!el.querySelector('[data-do="sources42"]'))el.insertAdjacentHTML('beforeend',panel(chosenPart()))
    else if(el)el.querySelector('[data-do="sources42"]').textContent='Kaynak değişti · İncele'
    msg('Kaynak revizyonu bulundu. Mevcut montaj korundu. Sol panelden incele.',false,6500)
   }
  }catch{} // An unavailable history never blocks loading a saved snapshot.
 }
 function difference(a,b,path='',out=[]){
  if(out.length>=5||a===b)return out
  if(a&&b&&typeof a==='object'&&typeof b==='object'){
   for(const k of new Set([...Object.keys(a),...Object.keys(b)])){
    if(out.length>=5)break
    difference(a[k],b[k],path?path+'.'+k:k,out)
   }
  }else out.push(path+' · '+String(a??'—').slice(0,28)+' → '+String(b??'—').slice(0,28))
  return out
 }
 async function review(c){
  if(waiting||$('editor')?.dataset.changed||window.Mate26?.active()||window.InlineTools?.active())return msg('Önce işlemi tamamla veya iptal et.',true)
  const origin=project
  try{
   busy(true)
   const pool=await candidates(origin,true),ids=[c?.sub42?.source,c?.source30?.id].filter(Boolean)
   const changed=notice?.origin===origin?notice.ids:[]
   const focus=ids.find(x=>changed.includes(x))||changed[0]||ids.find(x=>pool.get(x))
   const src=pool.get(focus)
   if(project!==origin)return
   busy(false)
   async function preview(source){
    if(origin!==project||waiting)return
    let plan
    try{
     busy(true)
     plan=await build(origin,source)
     if(!plan.count)return msg('Etkin bağlantılar güncel. Duraklatılmış kopyalar korundu.')
     if(new Blob([JSON.stringify(plan.next)]).size>32*1024**2)throw Error('Güncel montaj 32 MB sınırını aşıyor.')
     plan.loaded=await api('mesh',{model:plan.next.model})
     if(!plan.loaded.mesh||plan.loaded.model.components.some((r,i)=>r.id!==plan.next.model.components[i]?.id)||plan.loaded.model.components.length!==plan.next.model.components.length)throw Error('Montaj çözülemedi.')
     if(project!==origin)return
     modal('Revizyonu incele','<div class="pane"><h3>'+esc(source.name)+' · '+plan.count+' bileşen</h3><p>İlişkiler yeniden çözüldü. Çakışma sayısı '+mesh.clashes.length+' → '+plan.loaded.mesh.clashes.length+'</p><div style="max-height:38vh;overflow:auto">'+plan.diffs.slice(0,50).map(x=>'<p><b>'+esc(x.name)+'</b><br>'+esc([...difference(x.old,x.model),...(x.moved?['Göreli konum değişti']:[])].join(' · '))+'</p>').join('')+'</div>'+(plan.count>50?'<p>İlk 50 değişiklik gösteriliyor.</p>':'')+'<div class="actions">'+btn('close','close','Vazgeç')+'<button class="primary" id="review42Apply">Tümünü güncelle</button></div></div>')
     $('review42Apply').onclick=async()=>{
      if(waiting||origin!==project)return
      try{
       if(await apply(plan.next,c.id,false,'history',true,plan.loaded)){
        Linked30.record(historyBack,plan);historyNext=[];dirty=true;render()
        $('modal').close();msg(plan.count+' bileşen güncellendi. Ctrl+Z ile geri alabilirsin.');check()
       }
      }catch(e){msg(errorText(e),true)}
     }
    }catch(e){msg(errorText(e),true,7000)}finally{busy(false)}
   }
   modal('Bağlı kaynaklar','<div class="pane"><p>Kaynak kimliği ve varyant eşleşirse değişiklikleri onaydan önce görebilirsin.</p><div id="rev42List"></div><div class="actions">'+btn('close','close','Vazgeç')+'<button id="rev42File">Dosyadan seç</button></div></div>')
   const list=$('rev42List')
   if([...pool.values()].includes(null))list.textContent='Aynı kaynak için farklı sürümler bulundu. Kullanılacak dosyayı seç.'
   else if(!pool.size)list.textContent='Son belgelerde eşleşen kaynak yok. Kaynak .eksen dosyasını seç.'
   for(const [id,item] of pool)if(item){
    const b=document.createElement('button')
    b.className='secondary fullbtn';b.textContent=(changed.includes(id)?'Değişti · ':'')+item.name+(item.model.components?' · Alt montaj':' · '+variant(item))
    b.onclick=()=>{$('modal').close();preview(item)}
    if(item===src)list.prepend(b);else list.append(b)
   }
   $('rev42File').onclick=async()=>{
    try{
     const entry=await api('files9',{op:'pick'})
     if(entry.cancelled)return
     if(!/\.(eksen|json)$/i.test(entry.name))throw Error('Bir Eksen proje dosyası seç.')
     const s=await read(entry)
     if(!ids.includes(key(s))&&!changed.includes(key(s)))throw Error('Seçilen belge bağlı kaynakla eşleşmiyor.')
     $('modal').close()
     await preview(s)
    }catch(e){msg(errorText(e),true)}
   }
  }catch(e){msg(errorText(e),true)}finally{busy(false)}
 }
 return {check,panel,review,difference,planPart,build}
})()
