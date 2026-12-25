/* Separate document roles. Assemblies retain snapshots of linked parts. Sheets belong to the source document. */
;window.Workspace26=(()=>{
 'use strict'
 const areas=[
  ['part','cube','Parça','Parça ve eskizlere dön'],
  ['assembly','assembly','Montaj','Montaja geç veya açık parçayla montaj oluştur'],
  ['drawing','drawing35','Teknik Resim','Modelin paftalarını aç'],
  ['slice','layer','Dilimleme','3B baskı için hazırla, dilimle ve katmanları incele']
 ]
 let starter=null,navigating=false
 const role=()=>project?.model.components?'assembly':'part'
 const header=where=>'<div class="workspaceTabs26" role="group" aria-label="Çalışma alanları">'+areas.map(([id,icon,label,hint])=>
  '<button type="button" data-space26="'+id+'" aria-pressed="'+(where===id)+'" title="'+hint+'">'+I(icon)+label+'</button>').join('')+'</div>'
 function sync(){
  const root=$('spaces26')
  if(!root)return
  const space=role()
  if(root.dataset.area===space)return
  if($('hint'))$('hint').textContent=space==='assembly'?'Sol sürükle · Parçayı taşı     Tıkla · Yüz seç     Orta tuş · Döndür':'Orta tuş · Döndür     Ctrl + orta tuş · Kaydır     Boşluk · Görünüş'
  root.dataset.area=space
  root.innerHTML=header(space)
  root.onclick=e=>{
   const id=e.target.closest('[data-space26]')?.dataset.space26
   if(id)go(id)
  }
 }
 function assemblyTools(bar){
  const groups={
   design:[
    ['add-part','mate-new26','ghost26-toggle','ghost26-clear','asm-move'],
    ['asm-components','component-edit','component-copy','component-delete','asm-groups','mate-pattern'],
    ['asm-visibility','light42','explode','bom'],['space-new-assembly','hist-copy','hist-paste']
   ],
   relations26:[
    ['mate-new26','ghost26-toggle','ghost26-clear','asm-relations'],
    ['mate-faces','mate-cylinders','mate-fast','mate-guide','asm-holes7'],
    ['mate-pattern','asm-fixed','asm-guard']
   ],
   motion26:[
    ['asm-move','asm-poses','asm-motion7','asm-guard'],
    ['explode','asm-explosion','asm-visibility','ghost26-toggle','ghost26-clear'],['variants']
   ]
  }
  const rows=groups[ribbonPage]||groups.design
  const c=chosenPart(),block=AssemblyTools.fixBlock(c)
  bar.insertAdjacentHTML('beforeend',btn('space-new-assembly','new','Yeni<br>montaj','','İlk bileşeni seç')+
   btn('asm-holes7','disc','Delik<br>hizalama')+btn('asm-explosion','play','Patlatma<br>animasyonu','', 'Patlatma animasyonu',components().length<2)+
   btn('asm-fixed','lock',c?.fixed?'Sabitlemeyi<br>kaldır':'Sabitle','',block||(c?.fixed?'Sabitlemeyi kaldır':'Parçayı bulunduğu konumda sabitle'),!!block))
  // Keep the original button nodes, including disabled state, shortcuts and handlers.
  const nodes=new Map(Array.from(bar.querySelectorAll('button[data-do]'),b=>[b.dataset.do,b]))
  const sets=rows.map(ids=>ids.map(k=>nodes.get(k)).filter(Boolean))
  if(rows===groups.design){
   const used=new Set(Object.values(groups).flat(2))
   const rest=Array.from(nodes).filter(([id])=>!used.has(id)).map(([,b])=>b)
   if(rest.length)sets.push(rest)
  }
  const out=[]
  for(const set of sets.filter(x=>x.length)){
   if(out.length)out.push(document.createElement('b'))
   out.push(...set)
  }
  bar.replaceChildren(...out)
 }
 function ready(){
  if(waiting||starter||window.DirectDrag?.active()||window.Move26?.active())return false
  if(!project)return true
  if(HistoryTools.rolling()||!$('macroBadge').hidden){
   msg('Önce geçmiş incelemesini veya makro kaydını bitir.',true)
   return false
  }
  if(draft||edgeTool||$('editor')?.dataset.changed||$('mach')?.dataset.changed||window.SketchFeature?.active()||
     window.Mate26?.active()||window.InlineTools?.active()&&q('.inlineTools form')){
   msg('Önce işlemi uygula veya Esc ile iptal et.',true)
   return false
  }
  if(window.InlineTools?.active())InlineTools.handle('close')
  window.Bend26?.clear()
  window.Mate26?.clear()
  return true
 }
 async function go(where){
  if(navigating||!areas.some(([k])=>k===where))return
  if(project&&where===role()&&!(where==='part'&&mode==='cam'))return true
  if(!ready())return false
  navigating=true
  try{
   if(where==='slice')return Slice46.open()
   if(componentSession&&where==='assembly')return await returnAssembly(true)
   if(where==='drawing'){
    if(!project||model().sketchOnly)return start(where)
    Drawing.open()
    return true
   }
   if(where==='part'&&project&&mode==='cam'){goDesign();return true}
   const last=Documents.workspaces26().find(t=>t.kind===where)
   if(last)return await Documents.activate26(last.id)
   if(where==='part')return await Documents.command('doc-new')
   if(!project||model().sketchOnly)return start('assembly')
   return await enterAssembly()
  }catch(e){msg(errorText(e),true,6000);return false}
  finally{navigating=false}
 }
 function choose(kind,fromDrawing=false){
  if(navigating||!['assembly','drawing'].includes(kind)||!ready())return false
  if(componentSession){msg('Önce montaja dön.',true);return false}
  return start(kind,fromDrawing)
 }
 function start(kind,fromDrawing=false){
  const asm=kind==='assembly'
  const tabs=Documents.workspaces26().filter(t=>!t.blank&&(!asm||t.kind==='part'))
  const samples=examples.filter(p=>p.model&&!p.model.sketchOnly&&(!asm||!p.model.components))
  const d=starter=document.createElement('dialog')
  d.className='spaceStart26'
  d.setAttribute('aria-labelledby','startTitle26')
  const rows=(list,source)=>list.map((t,i)=>{
   const assembly=!!t.model?.components||t.kind==='assembly'
   return '<button type="button" data-pick26="'+source+'" data-index="'+i+'">'+I(assembly?'assembly':'cube')+
    '<span>'+esc(t.name)+'<small>'+(assembly?'Montaj':'Parça')+(t.active?' · Etkin belge':'')+'</small></span>'+I('plus')+'</button>'
  }).join('')
  d.innerHTML='<div class="spaceTop26"><div class="brand"><img src="mark35.png" alt=""><strong>eksen</strong></div>'+
   header(kind)+'<button type="button" data-back26>'+I('back')+'Geri dön</button></div>'+
   '<div class="startBody26"><section><div class="workspaceCaption26">'+I(asm?'assembly':'drawing35')+(asm?'Yeni montaj':'Teknik resim')+'</div>'+
   '<h1 id="startTitle26">'+(asm?'İlk parçayı seç':'Modeli seç')+'</h1>'+
   '<p>'+(asm?'İlk parça montaja sabitlenir. Sonraki parçaları ekleyip yüzlerini bağlayabilirsin.':'Paftalar seçtiğin parçanın veya montajın içinde saklanır.')+'</p>'+
   '<input type="file" hidden accept="'+esc(Source26.accept)+'">'+
   '<button class="primary" type="button" data-file26>'+I('open')+'Dosyadan aç</button>'+
   '<span class="formats26">Eksen · STEP · IGES · BREP · STL</span>'+
   '<div class="startState26" role="status"></div>'+
   (tabs.length?'<h2>Açık belgeler</h2><div class="startRows26">'+rows(tabs,'tab')+'</div>':'')+
   (samples.length?'<h2>Örnekler</h2><div class="startRows26">'+rows(samples,'sample')+'</div>':'')+
   '</section></div>'
  const field=q('input',d),status=q('.startState26',d)
  let pending=false
  function leave(back=false){
   if(d!==starter)return
   starter=null;d.close();d.remove()
   if(back&&fromDrawing)Drawing.open()
  }
  async function pick(source,index,file){
   if(pending||starter!==d)return
   pending=true
   d.setAttribute('aria-busy','true')
   status.textContent='Model hazırlanıyor…'
   try{
    let ok
    if(!asm&&source==='tab')ok=await Documents.activate26(tabs[index].id)
    else{
     const data=source==='tab'?Documents.source26(tabs[index].id):source==='sample'?{project:clone(samples[index])}:await Source26.read(file,kind,status)
     if(asm)ok=await enterAssembly(data.project,data.original||null)
     else{
      ok=await Documents.open26(data.project,data.loaded)
      if(ok&&file)Documents.opened(file,null,data.original)
     }
    }
    if(!ok)throw Error('Belge açılamadı. Etkin işlemi kontrol et.')
    leave()
    if(Step45.large(file))msg('STEP açıldı.'+Step45.note(file),false,7500)
    if(!asm)Drawing.open()
   }catch(e){
    if(starter===d)status.textContent=errorText(e)
    else msg(errorText(e),true)
   }finally{pending=false;d.removeAttribute('aria-busy')}
  }
  d.oncancel=e=>{e.preventDefault();if(!pending)leave(true)}
  d.onclick=e=>{
   const b=e.target.closest('button')
   if(!b||pending)return
   if(b.hasAttribute('data-back26'))return leave(true)
   if(b.dataset.space26){
    const id=b.dataset.space26
    if(id===kind)return
    leave();go(id);return
   }
   if(b.hasAttribute('data-file26'))return field.click()
   if(b.dataset.pick26)pick(b.dataset.pick26,+b.dataset.index)
  }
  field.onchange=()=>{
   const f=field.files[0]
   field.value=''
   if(f)pick('file',0,f)
  }
  document.body.append(d);d.showModal()
  q('[data-file26]',d).focus()
  return true
 }
 return {header,sync,assemblyTools,go,choose}
})()
