/* Machine choice is separate from the measured work-space limits of this job. */
;window.Library39=(()=>{
 'use strict'
 const posts={fanuc39:'FANUC · Freze',haas39:'Haas NGC',siemens39:'SINUMERIK · 828D / 840D',tnc39:'Heidenhain · Klartext'}
 const suffix={fanuc39:'nc',haas39:'nc',siemens39:'mpf',tnc39:'H'}
 const controls={edingcnc:'EdingCNC',iso:'MASSO Touch',...posts}
 const extension=r=>r.output||suffix[r.post]
 const massoFormat=Object.freeze({extension:'cnc',eol:'CRLF',end:'M30',program:0,sequence:0,tape:false,decimal:false,maxLine:80})
 function preset(r){
  const v={name:(modelName(r)+' · '+r.controller).slice(0,64),post:r.post,catalogId:r.id,gap:0,rpm:r.rpm,feed:r.feed}
  if(r.minRpm!=null)v.minRpm=r.minRpm
  if(r.post==='iso'&&r.output==='cnc')v.format={...massoFormat}
  return v
 }
 const help={
  fanuc39:'FANUC freze · G54 · Tek takım · .nc',
  haas39:'Haas NGC · G54 · Tek takım · .nc',
  siemens39:'SINUMERIK 828D / 840D sl · Siemens modu · G54 · .mpf',
  tnc39:'Heidenhain Klartext · .H · Etkin parça sıfırı Eksen G54 ile eşleşmeli. Program sıfır seçmez.'
 }
 const industrial=k=>typeof k==='string'&&Object.hasOwn(posts,k)
 const fmt=x=>Number(x).toLocaleString('tr-TR',{maximumFractionDigits:6})
 const normalize=s=>String(s).normalize('NFKD').toLowerCase().replace(/ı/g,'i').replace(/[^a-z0-9]/g,'')
 const modelName=r=>r.brand+' '+r.model
 const compare=(row,env)=>{
  if(!env)return []
  const bad=[]
  if(row.travel)env.axes.forEach(([a,b],i)=>{if(b-a>row.travel[i]+1e-8)bad.push('XYZ'[i])})
  if((row.rpm!=null&&env.rpm>row.rpm)||(row.minRpm!=null&&env.rpm<row.minRpm))bad.push('devir')
  if(row.feed!=null&&env.feed>row.feed)bad.push('ilerleme')
  return bad
 }
 function filter(rows,brand,post,query,onlyCnc=false){
  const words=query.trim().split(/\s+/)
  return rows.filter(r=>(!brand||r.brand===brand)&&(!post||r.post===post)&&
   (!onlyCnc||extension(r)==='cnc')&&words.every(w=>{
    if(/^(?:\.?cnc|\.nc|\.mpf|\.h)$/i.test(w))return extension(r).toLowerCase()===w.replace('.','').toLowerCase()
    const aliases=r.post==='edingcnc'?' edinc edincnc edinccnc usbcnc':''
    return normalize(modelName(r)+' '+r.controller+' '+controls[r.post]+aliases).includes(normalize(w))
   }))
 }
 function props(cfg){
  const out={}
  if(Object.hasOwn(cfg,'catalogId'))out.catalogId=typeof cfg.catalogId==='string'&&/^[a-z0-9._-]{1,80}$/.test(cfg.catalogId)?cfg.catalogId:null
  if(Object.hasOwn(cfg,'program39'))out.program39=Number.isInteger(cfg.program39)?cfg.program39:null
  return out
 }
 function bounds(travel,minimum){
  if(minimum.length!==3||minimum.some((x,i)=>!Number.isFinite(x)||x>0||x< -travel[i]))
   throw Error('X, Y ve Z alt sınırlarını iş sıfırına göre gir. Her değer −eksen hareketi ile 0 arasında olmalı.')
  return minimum.map((n,i)=>Number((n+travel[i]).toFixed(6)))
 }
 function title(){
  return '<div id="tabs39"><button type="button" id="library39">'+I('tree')+'Tezgâh kütüphanesi</button>'+
   '<button type="button" id="setup39">'+I('sliders')+'Profil ve bağlama</button></div>'+
   '<div id="browser39" hidden><div class="choose39"><input type="search" id="search39" placeholder="EdingCNC, model veya .cnc ara" aria-label="Tezgâh ara">'+
   '<select id="brand39" aria-label="Marka"><option value="">Tüm markalar</option></select>'+
   '<select id="control39" aria-label="Kontrolcü"><option value="">Tüm kontrolcüler</option></select>'+
   '<button type="button" aria-pressed="false" id="onlyCnc43" title="Kontrolcüsü .cnc dosyalarını listeleyen tezgâhlar">.cnc tezgâhları</button></div>'+
   '<div id="count39" role="status">Tezgâhlar yükleniyor…</div><div id="grid39">'+
   '<div id="models39" aria-label="Tezgâh modelleri"></div><div id="detail39"></div></div>'+
   '<div id="end39"><button type="button" id="custom39">Özel profil oluştur</button><button type="button" id="customCnc43">Özel .cnc profili</button>'+
   '<span class="grow"></span><button type="button" class="primary" id="take39" disabled>Bu tezgâhı seç</button></div></div>'
 }
 function panel(){
  return '<label class="field" id="num39" hidden>İlk program numarası<div class="num"><input id="program39" type="number" step="1" min="1" max="7999" required disabled value="1001"></div></label>'
 }
 function card(){
  return '<section id="active39" hidden><div id="model39"></div><div id="stroke39"></div>'+
   '<button type="button" id="complete39">Üst sınırları hesapla</button><button type="button" id="unlink39">Modeli ayır</button>'+
   '<p id="measure39">İş sıfırına göre üç alt sınırı gir. Tam katalog hareketi kullanılabiliyorsa üst sınırları hesapla. Daha dar bir alan için altı değeri elle gir.</p></section>'
 }
 function mount({env,fill,post,sel,fields38,notice,openLibrary,refresh}){
  const pane=$('browser39'),config=$('config39'),modal=$('modal'),brand=$('brand39'),control=$('control39'),
   query=$('search39'),list=$('models39'),detail=$('detail39'),take=$('take39'),num=$('program39')
  let rows=[],chosen,selected,loaded=false,onlyCnc=false
  const toggle=$('onlyCnc43')
  const active=()=>pane.isConnected&&modal.open
  const field=k=>fields38.find(el=>el.name===k)
  const current=()=>rows.find(r=>r.id===selected)
  function switchTab(library){
   pane.hidden=!library;config.hidden=library
   $('library39').setAttribute('aria-pressed',String(library))
   $('setup39').setAttribute('aria-pressed',String(!library))
   modal.scrollTop=0
   if(library&&loaded){render();query.focus()}
  }
  function update(){
   const row=current(),isPost=industrial(post.value)
   $('num39').hidden=!isPost;num.disabled=!isPost
   post.disabled=!!selected
   $('active39').hidden=!selected
   $('unlink39').textContent=row?.controllerOnly?'Kontrolcüyü ayır':'Modeli ayır'
   $('complete39').hidden=$('complete39').disabled=!row?.travel
   $('model39').textContent=row?modelName(row)+' · '+row.controller:(loaded?'Model bulunamadı. Tekrar seç.':'Katalog denetleniyor…')
   $('stroke39').textContent=row?.travel?'Katalog hareketi · '+row.travel.map(fmt).join(' × ')+' mm':row?'Kontrolcü profili · Sınırlar tezgâha bağlı':''
   if(row?.controllerOnly)$('measure39').textContent='G54 sıfırına göre X, Y ve Z alt ve üst sınırlarını, en yüksek devri ve ilerleme sınırını tezgâhtan al.'
   const rpmMin=field('minRpm')
   if(row?.minRpm!=null)rpmMin.min=row.minRpm
   else rpmMin.removeAttribute('min')
   for(const k of ['rpm','feed']){
    const el=field(k)
    el.removeAttribute('max')
    if(row?.[k]!=null)el.max=row[k]
    el.placeholder=row&&row[k]==null?'Tezgâhtan gir':''
   }
  }
  function restore(v){
   selected=v.catalogId
   num.value=v.program39??1001
   $('measure39').textContent='İş sıfırına göre üç alt sınırı gir. Tam katalog hareketi kullanılabiliyorsa üst sınırları hesapla. Daha dar bir alan için altı değeri elle gir.'
   update()
  }
  function extra(){
   return {...(selected!==undefined?{catalogId:selected}:{}),...(industrial(post.value)?{program39:num.valueAsNumber}:{})}
  }
  function limits(){
   const row=current()
   if(!row?.travel)return
   const dims=Array.from('xyz')
   try{
    const maximum=bounds(row.travel,dims.map(k=>field(k+'min').valueAsNumber))
    if(dims.some(k=>field(k+'max').value!=='')&&!confirm('Üst sınırlar tam katalog hareketine göre yeniden hesaplansın mı?'))return
    dims.forEach((k,i)=>field(k+'max').value=maximum[i])
    $('measure39').textContent='Tam strokla hesaplandı. Gerçek bağlama, takım boyu ve yazılım sınırlarını dikkate alarak değerleri doğrula.'
    refresh()
   }catch(e){$('measure39').textContent=errorText(e)}
  }
  function display(row){
   chosen=row
   take.disabled=!row
   take.textContent=row?.controllerOnly?'Bu kontrolcüyü seç':'Bu tezgâhı seç'
   detail.scrollTop=0
   for(const item of list.children)item.setAttribute('aria-pressed',String(item.dataset.id===row?.id))
   if(!row){
    detail.innerHTML='<p>Bu filtrelere uyan tezgâh bulunamadı.</p><button type="button" class="secondary" id="clear43">Filtreleri temizle</button>'
    $('clear43').onclick=()=>{brand.value=control.value=query.value='';onlyCnc=false;render()}
    return
   }
   const flags=compare(row,env)
   const line=(k,v)=>'<div class="stat39"><span>'+esc(k)+'</span><strong>'+esc(v)+'</strong></div>'
   const value=(n,u)=>n==null?'Tezgâhta doğrula':fmt(n)+' '+u
   detail.innerHTML='<div class="family39">'+esc(row.brand)+' · 3 EKSEN</div><strong class="model39">'+esc(row.model)+'</strong>'+
    '<div class="controller39">'+esc(row.controller)+'<span class="filebadge43" data-ext="'+extension(row)+'">.'+extension(row)+'</span></div>'+
    (row.controllerOnly?
     '<h3>Tezgâh sınırları</h3><p>X, Y ve Z hareket mesafelerini, devir ve ilerleme sınırlarını bir sonraki adımda gir.</p>':
     '<h3>Eksen hareketi</h3>'+row.travel.map((v,i)=>{
     const size=env?env.axes[i][1]-env.axes[i][0]:0
     return '<div class="axis39 '+(size>v+1e-8?'over39':'')+'"><strong>'+'XYZ'[i]+'</strong><div><b style="width:'+Math.min(100,100*size/v)+'%"></b></div>'+
      '<span>'+(env?fmt(size)+' / ':'')+fmt(v)+' mm</span></div>'
    }).join('')+
    '<p>'+(env?'Seçili yol / katalog hareketi':'Katalog hareketi')+' · Bağlama ayrıca denetlenir.</p>')+
    line(row.minRpm?'İş mili aralığı':'En yüksek devir',(row.minRpm?fmt(row.minRpm)+' – ':'')+value(row.rpm,'d/dk'))+
    line('Kesme ilerlemesi',value(row.feed,'mm/dk'))+line('NC taslağı',controls[row.post]+' · .'+extension(row))+
    (row.post==='edingcnc'?'<div class="support43">EdingCNC · G54 · mm · G0/G1 · Tek takım. Taslağı EdingCNC’de açıp hareketleri ve takım boyunu doğrula.</div>':
     row.post==='iso'?'<div class="support43">MASSO, F6 dosya listesinde .cnc uzantısını gösterir. Eksen’in ISO taslağı fiziksel tezgâhta denenmedi.</div>':'')+
    (flags.length?'<div class="bad39">Katalog sınırı aşılıyor · '+esc(flags.join(', '))+'</div>':'')+
    '<p>'+esc(row.note||'')+'</p><a target="_blank" rel="noopener noreferrer" href="'+esc(row.source)+'">Üretici verileri ↗</a>'+
    (row.controlSource?'<a target="_blank" rel="noopener noreferrer" href="'+esc(row.controlSource)+'">Kontrolcü ↗</a>':'')
  }
  function render(){
   if(!loaded)return
   toggle.setAttribute('aria-pressed',String(onlyCnc))
   const results=filter(rows,brand.value,control.value,query.value,onlyCnc)
   const boards=results.filter(r=>r.controllerOnly).length
   const count=new Set(results.filter(r=>!r.controllerOnly).map(modelName)).size
   const cncCount=results.filter(r=>extension(r)==='cnc').length
   $('count39').textContent=[count&&count+' tezgâh modeli',boards&&boards+' kontrolcü profili',results.length+' kayıt',cncCount>0&&cncCount<results.length&&cncCount+' adet .cnc'].filter(Boolean).join(' · ')+(env?'  /  Seçili yol   Ø'+fmt(env.tool)+' mm · '+fmt(env.rpm)+' d/dk · '+fmt(env.feed)+' mm/dk':'')
   list.replaceChildren()
   for(const r of results){
    const b=document.createElement('button')
    b.type='button';b.dataset.id=r.id
    const bad=compare(r,env)
    b.innerHTML='<span><strong>'+esc(modelName(r))+'</strong><small>'+esc(r.controller)+'</small></span>'+
     (bad.length?'<em>'+esc(bad.join(', '))+' sınırı</em>':'<small>'+(r.controllerOnly?'Sınırları gir':r.travel.map(fmt).join(' × '))+'</small>')+
     '<span class="filebadge43" data-ext="'+extension(r)+'">.'+extension(r)+'</span>'
    b.onclick=()=>display(r)
    list.append(b)
   }
   display(results.find(r=>r.id===chosen?.id)||results.find(r=>r.id===selected)||results[0])
   const matching=Array.from(list.children).find(b=>b.dataset.id===chosen?.id)
   if(matching)list.scrollTop=matching.offsetTop-list.offsetTop
  }
  $('library39').onclick=()=>switchTab(true)
  $('setup39').onclick=()=>switchTab(false)
  $('complete39').onclick=limits
  $('unlink39').onclick=()=>{
   selected=undefined;sel.value='new';post.onchange()
   $('name38').value=''
   notice('Özel profil. Seçtiğin sınırları ve NC biçimini tezgâha göre doğrula.')
  }
  $('custom39').onclick=()=>{sel.value='new';fill({post:'generic',gap:0});switchTab(false);$('name38').focus()}
  $('customCnc43').onclick=()=>{
   sel.value='new';fill({name:'Özel .cnc',post:'iso',gap:0,format:{...massoFormat}})
   switchTab(false);notice('Özel ISO · .cnc. Satır sonlarını ve program biçimini kontrolcünün kılavuzuna göre ayarla.');$('name38').select()
  }
  toggle.onclick=()=>{
   onlyCnc=!onlyCnc
   if(onlyCnc&&!['edingcnc','iso'].includes(control.value)){brand.value=control.value=query.value='';chosen=undefined}
   render()
  }
  take.onclick=()=>{
   if(!chosen)return
   if(chosen.id!==selected){
    const r=chosen
    sel.value='new'
    fill(preset(r))
   }
   const bad=compare(chosen,env)
   notice(bad.length?'Seçili yol katalog sınırını aşıyor · '+bad.join(', ')+'. İşlem ayarlarını kontrol et.':
     'Kontrolcü seçildi. İş sıfırını, takım çıkıntısını ve bağlama bölgelerini doğrula.',!!bad.length)
   switchTab(false)
   field('xmin').focus({preventScroll:true})
  }
  brand.onchange=control.onchange=query.oninput=render
  query.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();if(list.children.length===1)take.click()}}
  for(const [k,v] of Object.entries(controls))control.add(new Option(v,k))
  switchTab(openLibrary)
  api('machines38',{action:'catalog'}).then(data=>{
   if(!active())return
   rows=data.rows
   for(const b of [...new Set(rows.map(r=>r.brand))].sort())brand.add(new Option(b,b))
   loaded=true
   update()
   if(!pane.hidden){render();query.focus()}
  }).catch(e=>{if(active())$('count39').textContent=errorText(e)})
  return {restore,update,extra}
 }
 return {posts,help,suffix,industrial,compare,filter,bounds,props,title,card,panel,mount,preset,extension}
})()
