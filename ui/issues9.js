window.Issues9=(()=>{
 'use strict'
 const log=()=>window.Documents?.issues9?.()||[]
 function label(id){
  if(id==='stock')return 'Ana gövde'
  if(!id)return ''
  if(mode==='assembly')return components().find(c=>c.id===id)?.name||id
  return HistoryTools.at(model(),id)?HistoryTools.name(id):id
 }
 function add(message,level='error',id=selected){
  if(!project||!message||HistoryTools.rolling())return
  const items=log()
  const record={id,title:label(id),level,message:String(message).slice(0,700),time:new Date().toLocaleTimeString('tr-TR')}
  if(items[0]?.message===record.message&&items[0].id===id)items.shift()
  items.unshift(record)
  if(items.length>100)items.pop()
 }
 function present(){
  const result=[]
  function warn(id,message){result.push({id,title:label(id),level:'warning',message,time:'Şimdi'})}
  if(mode==='assembly'){
   for(const [a,b,v] of mesh.clashes||[])warn(a,label(b)+' ile '+nice(v)+' mm³ çakışma.')
   for(const c of components())if(!c.fixed&&!c.mate&&!c.mates?.length)warn(c.id,'Bileşen serbest hareket edebilir.')
  }else{
   for(const id of HistoryTools.order(model())){
    const row=HistoryTools.at(model(),id)
    if(row.node?.off)warn(id,'Unsur bastırılmış. Etkin katıya dahil değil.')
    if(row.edges?.length&&!row.keys?.length)warn(id,'Kenarlar yalnız numaralarıyla kayıtlı. Geometri değişirse seçimi kontrol et.')
   }
  }
  return result
 }
 function open(){
  modal('Uyarı ve hatalar','<section id="issues9"><div class="issueTools9"><select id="issueFilter9" aria-label="Tür"><option value="all">Tümü</option><option value="error">Hata</option><option value="warning">Uyarı</option></select><input type="search" id="issueSearch9" placeholder="Unsur veya mesaj ara"><button class="secondary" id="issueScan9">Modeli tara</button></div><div id="issueState9" role="status"></div><div id="issueList9"></div><div class="actions"><button id="issueClear9">Geçmişi temizle</button><button id="issueCSV9">CSV indir</button></div></section>')
  const box=$('issues9'),list=$('issueList9'),state=$('issueState9'),scan=$('issueScan9')
  let live=present(),filtered=[]
  function draw(){
   const norm=x=>String(x).toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('ı','i')
   const query=norm($('issueSearch9').value.trim()),level=$('issueFilter9').value
   filtered=[...live,...log()].filter(r=>(level==='all'||r.level===level)&&norm([r.title,r.id,r.message].join(' ')).includes(query))
   list.replaceChildren()
   for(const r of filtered){
    const line=document.createElement('article')
    line.dataset.level=r.level
    const can=r.id&&validateSelection(r.id)===r.id&&r.title===label(r.id)
    line.innerHTML='<b>'+(r.level==='error'?'Hata':'Uyarı')+'</b><div><strong>'+esc(r.title||'Model')+'</strong><small>'+esc(r.time)+'</small><p>'+esc(r.message)+'</p></div>'
    if(can){
     const go=document.createElement('button')
     go.dataset.locate9=r.id;go.textContent='Göster'
     go.onclick=()=>{
      if(draft||edgeTool||$('editor')?.dataset.changed){state.textContent='Önce açık düzenlemeyi uygula veya iptal et.';return}
      $('modal').close();select(r.id)
      const item=q('#left .node.active')
      if(item?.hidden){
       let prev=item.previousElementSibling
       while(prev&&!prev.classList.contains('folder9row'))prev=prev.previousElementSibling
       q('.hist-folder.folded',prev||document)?.click()
      }
      item?.scrollIntoView({block:'nearest'})
     }
     line.append(go)
    }
    list.append(line)
   }
   if(!filtered.length)list.textContent='Gösterilecek kayıt yok.'
   $('issueCSV9').disabled=!filtered.length
   $('issueClear9').disabled=!log().length
  }
  $('issueSearch9').oninput=draw
  $('issueFilter9').onchange=draw
  $('issueClear9').onclick=()=>{log().length=0;draw()}
  $('issueCSV9').onclick=()=>{
   const escape=x=>'"'+String(x??'').replace(/^(?=[=+@-])/,"'").replaceAll('"','""')+'"'
   const rows=[['Tür','Saat','Kimlik','Unsur','Mesaj'],...filtered.map(r=>[r.level==='error'?'Hata':'Uyarı',r.time,r.id,r.title,r.message])]
   download(new Blob(['\ufeff'+rows.map(r=>r.map(escape).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'_Tani.csv')
  }
  scan.onclick=async()=>{
   const active=()=>$('modal').open&&box.isConnected
   scan.disabled=true
   delete state.dataset.ready
   state.textContent='Etkin model kontrol ediliyor…'
   live=present()
   const validate=async (m,id)=>{
    try{await api('mesh',{model:m})}
    catch(e){live.unshift({id,title:label(id),time:'Şimdi',level:'error',message:errorText(e)})}
   }
   await validate(model(),null)
   if(!active())return
   if(mode==='design'){
    const suspended=HistoryTools.order(model()).filter(id=>HistoryTools.at(model(),id).node?.off)
    for(const [i,id] of suspended.entries()){
     state.textContent='Bastırılmış işlem deneniyor · '+(i+1)+' / '+suspended.length
     const temp=clone(model())
     delete HistoryTools.at(temp,id).node.off
     await validate(temp,id)
     if(!active())return
    }
   }
   state.dataset.ready='yes'
   state.textContent='Tarama tamamlandı · '+live.filter(x=>x.level==='error').length+' hata, '+live.filter(x=>x.level==='warning').length+' uyarı'
   scan.disabled=false
   draw()
  }
  state.textContent='Güncel uyarılar ve sekmenin son 100 kaydı'
  draw()
 }
 return {add,open}
})()
