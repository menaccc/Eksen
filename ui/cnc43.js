/* Only a session ticket and file names travel back to the server.
   The server owns the checked bytes and the native chooser's directory. */
;window.Cnc43=(()=>{
 'use strict'
 function reason(post){
  if(!post||post==='generic')return 'Önce Tezgâh ve bağlama bölümünde kontrolcüyü, sınırları ve tutucuyu tanımla. Kaydet ve denetle ile takım yolunu hesapla.'
  if(['tnc39','heidenhain_tnc640'].includes(post))return 'Klartext programı için G-code ekranından özgün .H veya .h dosyasını indir.'
  if(['siemens39','sinumerik_iso'].includes(post))return 'Bu SINUMERIK profili .mpf kullanıyor. G-code ekranından özgün dosyayı indir.'
  return ''
 }
 function stem(value){
  return String(value).replace(/ı/g,'i').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
   .replace(/[^A-Za-z0-9_-]+/g,'_').replace(/^_+|_+$/g,'').toUpperCase()
 }
 function program(gcode){
  return /^(?:%\r?\n)?(O[0-9]{4,5})\r?\n/.exec(gcode)?.[1]||''
 }
 function suggested(row,projectName,title){
  // Read the final program header, not the first program number of a multi-row job.
  return program(row.gcode)||row.file?.replace(/\.cnc$/i,'')||
   (stem(projectName).slice(0,26)||'EKSEN')+'_'+stem(title).slice(0,14)+'_TASLAK'
 }
 function valid(name){
  return /^[a-zA-Z0-9_-]{1,48}$/.test(name)&&!/^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])$/i.test(name)
 }
 function single(){
  if(mode!=='cam'||!plan||AutoCam36.preview()||$('mach')?.dataset.changed)return msg('Önce takım yolunu hesapla.',true)
  const owner=project,path=plan,seq=camSeq,setup=clone(outputSetup()),audit=clone(project.audit||null)
  const unavailable=reason(path.post)||reason(audit?.post)
  if(unavailable){
   modal('.cnc aktarımı','<section class="cnc-help43"><p>'+esc(unavailable)+'</p><div class="actions">'+
     btn('code','code','G-code')+btn('audit','sliders','Tezgâh ve bağlama')+
     btn('machinesCnc43','tree','.cnc tezgâhları','primary')+'</div></section>')
   return
  }
  const active=()=>mode==='cam'&&owner===project&&path===plan&&seq===camSeq&&same(audit,project.audit)&&
   (!window.Blank44||same(Blank44.properties(path),Blank44.properties(project)))&&
   same(setup,outputSetup())&&!$('mach')?.dataset.changed&&!AutoCam36.preview()
  present(path,[path],[outputTitle()],active)
 }
 function batch(report,rows,active){
  if(!report.rows?.length||report.rows.length!==rows.length)throw Error('İşlem planını yeniden hesapla.')
  present(report,report.rows,rows.map(row=>ops[row.op]),active)
 }
 function present(result,rows,titles,active){
  const ticket=result.cncTicket
  if(!active()||!ticket||result.post!==project.audit?.post||!project.audit?.holder||rows.some(r=>!r.gcode))
   throw Error('Tezgâh profili veya takım yolu değişti. Önce yeniden hesapla.')
  if($('cnc43'))return
  pause()
  const d=document.createElement('dialog')
  d.id='cnc43'
  d.setAttribute('aria-labelledby','cncHeading43')
  const one=rows.length===1
  const label=[project.audit.name,Machines38.profileLabel(project.audit),project.blank44&&window.Blank44?.display(project.blank44),project.blank44?.material?.name].filter(Boolean).join(' · ')
  const count=rows.length.toLocaleString('tr-TR')
  const files=rows.map((r,i)=>{
   const code=r.gcode
   const details=[titles[i],program(code),code.includes('\r\n')?'CRLF':'LF',code.length.toLocaleString('tr-TR')+' bayt']
   return '<section class="cnc-file43"><div><b>'+esc(details[0])+'</b><small>'+esc(details.slice(1).filter(Boolean).join(' · '))+'</small></div>'+
    '<label><input type="text" required maxlength="48" spellcheck="false" autocomplete="off" aria-label="'+(i+1)+'. dosya adı" value="'+esc(suggested(r,project.name,titles[i]))+'"><span>.cnc</span></label></section>'
  }).join('')
  d.innerHTML='<h2 id="cncHeading43">.cnc aktarımı<button class="solo" aria-label="Kapat" id="xCnc43">'+I('close')+'</button></h2>'+
   '<div class="cnc-body43"><div class="cnc-top43"><div><strong>'+esc(project.name)+'</strong><small>'+esc(label)+'</small></div><span>'+count+' program</span></div>'+
   '<div class="cnc-list43">'+files+'</div>'+
   '<div class="cnc-dest43"><div><b>Hedef klasör</b><output id="path43">USB sürücüsü veya ağ paylaşımı</output></div>'+
   '<button class="secondary" id="pick43">'+I('open')+'Klasör seç</button></div>'+
   '<div class="cnc-tip43">'+esc([...(result.warnings||[]),'Mevcut dosyalar korunur. .cnc uzantısı kontrolcü dilini değiştirmez. Taslağı çalıştırmadan önce tezgâh ayarlarını ve programı simülatörde doğrula.'].join(' '))+'</div>'+
   '<div role="status" aria-live="polite" id="status43"></div></div>'+
   '<div class="cnc-actions43">'+(one?'<button type="button" class="secondary" id="download43">'+I('out')+'İndir</button>':'')+
   '<span class="grow"></span><button id="exit43">Kapat</button><button class="primary" id="send43" disabled>'+I('save')+count+' dosya aktar</button></div>'
  document.body.append(d)
  const pick=$('pick43'),send=$('send43'),exit=$('exit43'),x=$('xCnc43'),status=$('status43'),path=$('path43')
  const inputs=qa('input',d),getNames=()=>inputs.map(e=>e.value+'.cnc')
  const info=(text,state='')=>{status.textContent=text;status.className=state}
  let target=null,busy=false,finished=false
  function refresh(){
   const names=getNames().map(n=>n.toUpperCase())
   let problem=''
   for(const [i,el] of inputs.entries()){
    const bad=!valid(el.value)?'1–48 harf (A–Z), rakam, alt çizgi veya tire kullan. Windows aygıt adlarını kullanma.':
     names.indexOf(names[i])!==i?'Her program için farklı bir dosya adı gir.':''
    el.disabled=busy||finished
    el.setAttribute('aria-invalid',String(!!bad))
    if(bad&&!problem)problem=bad
   }
   pick.disabled=busy||finished
   send.disabled=busy||finished||!target||!!problem
   exit.disabled=x.disabled=busy
   if(one)$('download43').disabled=busy||!!problem
   if(problem)info(problem,'bad')
   return !problem
  }
  function guard(){
   if(!d.open||!active())throw Error('Takım yolu veya tezgâh değişti. Pencereyi kapatıp yeniden hesapla.')
  }
  async function run(fn){
   if(busy||finished)return
   busy=true;refresh()
   try{guard();await fn()}
   catch(e){info(errorText(e),'bad')}
   finally{busy=false;refresh()}
  }
  d.oninput=()=>{info('');refresh()}
  d.oncancel=e=>{if(busy)e.preventDefault()}
  d.onclose=()=>d.remove()
  exit.onclick=x.onclick=()=>{if(!busy)d.close()}
  if(one)$('download43').onclick=()=>{
   if(!refresh()||busy)return
   try{
    guard()
    download(new Blob([rows[0].gcode],{type:'application/octet-stream'}),'',getNames()[0])
    info('Tarayıcıya indirme isteği gönderildi. Dosyayı indirmelerden kontrol et.')
   }catch(e){info(errorText(e),'bad')}
  }
  pick.onclick=()=>run(async()=>{
   target=null;path.textContent='USB sürücüsü veya ağ paylaşımı'
   info('Klasör seçme penceresi açık…')
   const response=await api('cnc43',{action:'pick',ticket})
   guard()
   if(response.cancelled){info('Klasör seçimi iptal edildi.');return}
   target=response.target;path.textContent=response.folder
   info('Hedefi ve dosya adlarını kontrol edip aktarımı başlat.')
  })
  send.onclick=()=>{
   if(!refresh()||send.disabled)return
   run(async()=>{
    const names=getNames()
    const destination=target
    target=null
    info('Dosyalar yazılıyor ve içerikleri karşılaştırılıyor…')
    let reply
    try{reply=await api('cnc43',{action:'write',ticket,target:destination,names})}
    catch(e){
     info(errorText(e)+' Aktarım sonucu doğrulanamadı. Yeniden denemeden önce hedefi kontrol et.','bad')
     return
    }
    const verified=reply.written
    if(reply.error||!same(verified,names)){
     finished=!!verified.length
     info((verified.length?'Doğrulanan dosyalar · '+verified.join(', ')+'. ':'')+(reply.error||'Dosya listesi doğrulanamadı.')+
      (finished?' Hedefi kontrol et.':' Klasörü yeniden seç.'),'bad')
     return
    }
    finished=true
    info(count+' dosya yazıldı. İçerik CAM çıktısıyla birebir eşleşti.','ok')
    send.textContent='Aktarıldı'
   })
  }
  refresh();d.showModal();pick.focus()
 }
 return {single,batch,reason,program,suggested,valid}
})()
