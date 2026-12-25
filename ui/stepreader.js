
/* Large files have their own viewer. Only explicit conversion can commit a solid. */
(() => {
'use strict'
const glyphs={
 off:'M3 3l18 18M9 5Q16 3 22 12l-3 4M14 19Q7 21 2 12l3-4M9 9a4 4 0 0 0 6 6',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
 spread:'M3 9l9 4 9-4M3 14l9 4 9-4M3 5l9-4 9 4-9 4L3 5zM3 19l9 4 9-4',
 only:'M3 8V3h5m8 0h5v5m0 8v5h-5M8 21H3v-5M7 7h10v10H7z'
}
const icon=n=>glyphs[n]?`<i data-i="sr-${n}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${glyphs[n]}"/></svg></i>`:I(n)
const btn=(id,ic,text='',title=text,cl='')=>`<button type="button" data-step="${id}" class="${cl}" title="${title}" aria-label="${title}">${ic?icon(ic):''}${text}</button>`
const number=n=>Number(n).toLocaleString('tr-TR',{maximumFractionDigits:3})
const vol=n=>n>=1000?number(n/1000)+' cm³':n<.001&&n>0?'&lt;0,001 mm³':number(n)+' mm³'
const dimensions=b=>b[1].map((v,i)=>number(Math.abs(v-b[0][i])))
const metric=(k,v)=>`<div class="kv"><span>${k}</span><strong>${v}</strong></div>`
const lower=s=>String(s).toLowerCase().replaceAll('ı','i').replaceAll('i\u0307','i')
const title=p=>String(p.name||'').trim()||'Parça '+(p.id+1)
const color=p=>{
 const c=p.color
 if(!c||c.length<3)return '#a7becf'
 return 'rgb('+Array.from(c).slice(0,3).map(v=>Math.min(255,Math.max(0,Math.round(v)||0))).join(',')+')'
}
function decode(file,bytes){
 const bad=()=>Error('Geçersiz 3B önizleme verisi.')
 if(bytes.byteLength<8||new TextDecoder().decode(new Uint8Array(bytes,0,4))!=='ES03')throw bad()
 const size=new DataView(bytes).getUint32(4,true)
 if(size%4||size+8>=bytes.byteLength||(bytes.byteLength-size-8)%36)throw bad()
 let meta
 try{meta=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,8,size)))}catch{throw bad()}
 const vertices=new Float32Array(bytes,8+size)
 if(!meta?.parts?.length||meta.triangles!==vertices.length/9)throw bad()
 const source=/\.(?:stl|stp|step)$/i.test(file.name)
 return {name:file.name,meta,vertices,...(source?{file}:{})}
}
function meshPanel(meta,file,add){
 const convert=add?'Katı yap ve montaja ekle':'Katıya dönüştür'
 return '<section class="sr-card sr-mesh">'+
  '<h3>Referans ağı</h3><p>Üçgenler özgün çözünürlükte gösteriliyor. Ölçüler mm kabul edildi.</p>'+
  btn('measure','measure','İki nokta ölç','Yüzey üzerinde iki nokta seç','secondary')+
  '<div class="sr-result" role="status" hidden></div>'+
  (file&&meta.canConvert?btn('solid','cube',convert,convert,'primary')+
   '<p>'+(add?'Uygun kapalı ağları montaja tek parça olarak ekle.':'Uygun kapalı ağları yeni bir sekmede düzenlenebilir katı olarak aç.')+'</p>':
   (meta.triangles>500000?'<p>Katıya dönüştürmek için ağı 500.000 üçgene kadar sadeleştir veya STEP kullan.</p>':
    '<p>Katı düzenleme ve montaj için kapalı bir katı model gerekir.</p>'))+
  '<div class="sr-progress" role="status"></div><div class="sr-message" role="alert"></div>'+
  (!add&&file&&meta.triangles<=window.Plate46?.MAX_FACES&&file.size<=Plate46.MAX_BYTES?
    btn('slice46','layer','Dilimlemeye geç','STL dosyasını baskı tablasında aç','secondary'):'')+
  (file?btn('original','out','Özgün STL’yi indir','Özgün STL dosyasının kopyasını kaydet'):'')+
  '</section>'
}
async function importSolid(file,signal){
 const response=await fetch('stl-solid',{method:'POST',signal,headers:{'Content-Type':'application/octet-stream'},body:file})
 let result
 try{result=await response.json()}catch{}
 if(!response.ok||!result?.model?.exchange||!result?.mesh)throw Error(result?.error||'Ağ tek bir katıya dönüştürülemedi.')
 const name=cleanName(file.name.replace(/\.stl$/i,''))
 result.model.exchange.label=name
 const p={version:8,name,model:result.model,links9:[await PackLinks9.capture(file)]}
 return {p,result}
}
async function importPart42(file,part,signal,status){
 // The source file and the occurrence index identify the exact placed B-rep.
 // Never feed tessellated display coordinates back into the solid modeller.
 const response=await Step45.request(file,{selected:part.id,signal,status})
 let result
 try{result=await response.json()}catch{}
 if(!response.ok||!result?.model?.exchange||!result?.mesh)throw Error(result?.error||'Seçilen katı açılamadı.')
 const name=cleanName(result.model.exchange.label||title(part))
 const p={version:8,name,model:result.model}
 const link=await Step45.capture(file)
 if(link)p.links9=[link]
 return {p,result}
}
function measureTool(view,q,action,canvas){
 let hits=[]
 const overlay=q('.sr-points'),result=q('.sr-result'),button=action('measure')
 function paint(){
  if(!view.onMeasure||!hits.length){overlay.innerHTML='';return}
  const xy=hits.map(h=>view.projectPoint(h.point))
  const p=xy[0],r=xy[1]
  overlay.innerHTML=(r?'<line x1="'+p[0]+'" y1="'+p[1]+'" x2="'+r[0]+'" y2="'+r[1]+'"/>':'')+
   xy.map(([x,y],i)=>'<g transform="translate('+x+' '+y+')"><circle r="4"/><text x="7" y="-7">'+(i?'B':'A')+'</text></g>').join('')
 }
 function inspect(hit){
  if(!hit){result.textContent='Ağın üzerinde bir nokta seç.';return}
  if(hits.length===2)hits=[]
  hits.push(hit)
  const point=h=>h.vertex?'Köşe':'Yüzey'
  if(hits.length===1)result.textContent='A · '+point(hit)+' seçildi. İkinci noktayı seç.'
  else{
   const [a,b]=hits,delta=b.point.map((v,i)=>v-a.point[i])
   result.innerHTML='<strong>'+number(Math.hypot(...delta))+' mm</strong><br>A · '+point(a)+' &nbsp; B · '+point(b)+'<br>'+
    delta.map((v,i)=>'Δ'+'XYZ'[i]+' '+number(v)).join(' · ')+' mm<br>Yeni ölçüm için tekrar tıkla.'
  }
  paint()
 }
 view.onRender=paint
 const toggle=()=>{
  hits=[]
  const active=!view.onMeasure
  view.onMeasure=active?inspect:null
  canvas.classList.toggle('sr-measuring',active)
  button.classList.toggle('active',active)
  button.setAttribute('aria-pressed',String(active))
  result.hidden=!active
  result.textContent=active?'İlk noktayı seç. Köşelere yakalamayı geçici olarak kapatmak için Alt tuşunu basılı tut.':''
  paint()
 }
 return toggle
}
let cleanup=null
function open({name,meta,vertices,file=null,add=false}){
 const stl=meta?.source==='stl'||meta?.format==='stl'||/\.stl$/i.test(name)
 const format=stl?'STL':'STEP'
 if(!meta?.parts?.length||!meta.bounds||!vertices?.length)throw Error(format+' dosyasında görüntülenecek geometri yok.')
 if(!window.StepView)throw Error(format+' görüntüleyici yüklenemedi.')
 cleanup?.()
 const parts=meta.parts,multi=parts.length>1
 const editable=!stl&&file&&/\.(step|stp)$/i.test(file.name)
 const stepActions=part=>{
  if(!editable)return ''
  if(!part.solid)return '<p class="detail">Bu yüzey kapalı bir katı olmadığı için yalnızca görüntülenebilir.</p>'
  const label=add?'Seçili katıyı montaja ekle':'Katıyı yeni sekmede aç'
  return '<div class="sr-buttons">'+btn('part42','cube',label,label,'primary')+'</div>'+
   '<div class="sr-progress" role="status"></div><div class="sr-message" role="alert"></div>'
 }
 const [x,y,z]=dimensions(meta.bounds)
 const dialog=document.createElement('dialog')
 dialog.className='step-reader'+(stl?' sr-stl':'')
 dialog.setAttribute('aria-label',format+' görüntüleyici')
 const cameras={iso:'İzometrik',top:'Üst',front:'Ön',right:'Sağ'}
 dialog.innerHTML=`<div class="sr-head">
   <div class="brand"><img src="mark35.png" alt=""><strong>eksen</strong></div>
   <b class="sr-name"></b><span class="sr-chip"></span><small class="sr-short">${stl?'Referans ağı':editable?'Önizleme':'Salt okunur'}</small>
   ${btn('close','close','Kapat','Kapat (Esc)','secondary')}
  </div>
  <aside class="sr-side ${multi?'':'sr-single'}">
   <h2 class="sr-parts-header">${icon('tree')} Parçalar <span class="ct">${number(parts.length)}</span></h2>
   ${multi?`<div class="sr-find">
    <label class="sr-search">${icon('search')}<input type="search" placeholder="Parça veya grup ara" autocomplete="off" aria-label="Parça veya grup ara"></label>
    <div class="sr-group"><small class="sr-match"></small>${btn('all','eye','Tümünü göster')}</div>
   </div>`:''}
   <div class="sr-list" tabindex="0" aria-label="Parça listesi"><div class="sr-rows"></div></div>
   <div class="sr-card sr-detail" hidden></div>
   ${stl?meshPanel(meta,file,add):""}
   <div class="sr-card sr-total">
    ${editable&&multi?'<p class="detail">Düzenlemek için listeden veya modelden bir katı seç.</p>':''}
    <h3>Model ölçüleri ${icon('measure')}</h3>
    ${metric('<b class="sr-x">X</b>',x+' mm')}${metric('<b class="sr-y">Y</b>',y+' mm')}${metric('<b class="sr-z">Z</b>',z+' mm')}
    ${!multi&&parts[0].volume>0?metric('Hacim',vol(parts[0].volume)):''}
    ${metric('Üçgen',number(meta.triangles??vertices.length/9))}
    ${multi?'':stepActions(parts[0])}
   </div>
  </aside>
  <section class="sr-canvas">
   <canvas id="stepCanvas" tabindex="0" aria-label="${format} modeli"></canvas>
   ${stl?'<svg class="sr-points" aria-hidden="true"></svg>':''}
   <div class="sr-camera">${Object.entries(cameras).map(([id,s])=>btn(id,id==='iso'?'cube':null,s,s,id==='iso'?'active':'')).join('')}</div>
   <div class="sr-orientation">
    ${btn('fit','fit','','Görünüme sığdır (F)')}${btn('in','plus','','Yakınlaştır')}${btn('out','minus','','Uzaklaştır')}
    <b></b>${btn('grid','grid','','Izgara','active')}<b></b><small>Yukarı</small>
    ${btn('z',null,'Z','Dikey eksen Z',meta.up==='Y'?'':'active')}${btn('y',null,'Y','Dikey eksen Y',meta.up==='Y'?'active':'')}
   </div>
   ${multi?`<div class="sr-spread">
    <label for="srAmount">${icon('spread')}Patlatma</label>
    <input id="srAmount" type="range" min="0" max="100" value="0" step="1">
    <output for="srAmount">%0</output>${btn('reset','reset','','Birleştir')}
   </div>`:''}
   <div class="sr-error" role="alert"></div>
  </section>
  <div class="sr-foot">
    <span class="sr-loaded"></span><span class="sr-short">Sürükle · Döndür &nbsp; &nbsp; Sağ tuş · Kaydır &nbsp; &nbsp; Çift tık · Odaklan</span>
    <span class="sr-info">mm</span>
  </div>`
 const q=s=>dialog.querySelector(s),action=id=>q(`[data-step="${id}"]`)
 const canvas=q('#stepCanvas'),list=q('.sr-list'),rows=q('.sr-rows'),search=q('input[type=search]'),detail=q('.sr-detail')
 q('.sr-name').textContent=name||format+' modeli';q('.sr-name').title=q('.sr-name').textContent
 let current=null,hidden=new Set(),filtered=parts,frame=0,observer,view,closed=false
 let conversion=null,committing=false
 const exit=()=>{
  if(closed||committing)return
  conversion?.abort()
  closed=true;cleanup=null
  observer?.disconnect();cancelAnimationFrame(frame)
  try{view?.destroy()}finally{dialog.close();dialog.remove()}
 }
 cleanup=exit
 document.body.append(dialog);dialog.querySelector('.sr-chip').textContent=String(name).split('.').pop().slice(0,6).toUpperCase()
 dialog.showModal()
 try{
  view=new window.StepView(canvas,meta,vertices)
 }catch(e){exit();throw e}
 const toggleMeasure=stl?measureTool(view,q,action,canvas):null
 async function convert(){
  const part=stl?null:parts[multi?current:0]
  if(!file||conversion||committing||(stl?!meta.canConvert:!editable||!part?.solid))return
  const start=project,notice=q('.sr-message'),progress=q('.sr-progress'),button=action(stl?'solid':'part42')
  const controller=new AbortController()
  conversion=controller
  button.disabled=true
  notice.textContent='';progress.textContent=stl?'Kapalı yüzeyler kontrol ediliyor…':'STEP katısı okunuyor…'
  try{
   if(waiting||componentSession||draft||edgeTool||window.InlineTools?.active()||window.SketchFeature?.active()||
      $('editor')?.dataset.changed||$('mach')?.dataset.changed||HistoryTools.rolling())
    throw Error('Önce açık projedeki işlemi onayla veya iptal et.')
   const {p,result}=await (stl?importSolid(file,controller.signal):importPart42(file,part,controller.signal,progress))
   if(closed||controller.signal.aborted)return
   if(start!==project||waiting||componentSession||(add&&mode!=='assembly'))throw Error('Etkin belge değişti. Dosyayı tekrar aç.')
   committing=true
   action('close').disabled=true
   progress.textContent=add?'Katı yerleştirmeye hazırlanıyor…':'Yeni sekme açılıyor…'
   const ok=add?await insertComponent(p,result):await Documents.newPart(p,result)
   if(!ok)throw Error(add?'Katı montaja eklenemedi.':'Katı için yeni sekme açılamadı.')
   committing=false
   exit()
   const loaded=add?'Yerleştirmek için tıkla. Esc ile vazgeç.':format+' katısı yeni sekmede açıldı.'
   msg(loaded+Step45.note(file),false,Step45.large(file)?7500:undefined)
  }catch(e){
   if(!closed)notice.textContent=errorText(e)
  }finally{
   committing=false;conversion=null
   if(!closed){button.disabled=false;action('close').disabled=false;progress.textContent=''}
  }
 }
 function camera(id){
  for(const key in cameras)action(key).classList.toggle('active',key===id)
 }
 function updateVisibility(){
  q('.sr-loaded').textContent=multi?`${number(parts.length-hidden.size)} / ${number(parts.length)} parça görünür`:stl?'Özgün üçgen ağı':'1 parça'
  if(search){
   q('.sr-match').textContent=search.value?`${number(filtered.length)} sonuç`:hidden.size?`${number(hidden.size)} gizli`:'Tüm parçalar'
   action('all').disabled=!hidden.size
  }
 }
 // A fixed-height viewport keeps assembly trees responsive for thousands of items.
 const rowHeight=46
 function paintRows(){
  frame=0
  rows.style.height=(filtered.length*rowHeight)+'px'
  if(!filtered.length){rows.innerHTML='<div class="sr-empty">Parça bulunamadı</div>';return}
  const from=Math.max(0,Math.floor(list.scrollTop/rowHeight)-5)
  const end=Math.min(filtered.length,from+Math.ceil(list.clientHeight/rowHeight)+12)
  let html=''
  for(let k=from;k<end;k++){
   const p=filtered[k],label=esc(title(p)),muted=hidden.has(p.id),group=p.group?esc(String(p.group)):''
   html+=`<div class="sr-item ${p.id===current?'chosen':''} ${muted?'muted':''}" data-item="${p.id}" style="top:${k*rowHeight}px">
    <button type="button" class="sr-pick" data-step="pick" title="${group?group+' / ':''}${label}" aria-pressed="${p.id===current}">
     <i data-i="sr-part" style="color:${color(p)}">${svg('cube')}</i>
     <span><span class="el">${label}</span><small>${group||'#'+String(p.id+1).padStart(2,'0')}</small></span>
    </button>
    ${multi?btn('eye',muted?'off':'eye','',muted?'Göster':'Gizle','sr-eye'):''}
   </div>`
  }
  rows.innerHTML=html
 }
 function repaint(){if(!frame)frame=requestAnimationFrame(paintRows)}
 function renderDetails(){
  detail.hidden=current==null||!multi
  if(detail.hidden)return
  const p=parts[current],muted=hidden.has(current),isolated=hidden.size===parts.length-1&&!muted
  const [a,b,c]=dimensions(p.bounds||meta.bounds)
  detail.innerHTML=`<div class="sr-caption"><b class="el" title="${esc(title(p))}">${esc(title(p))}</b>${btn('none','close','','Seçimi kaldır')}</div>
   ${metric('X × Y × Z',`${a} × ${b} × ${c}`)}
   ${p.volume>0?metric('Hacim',vol(p.volume)):''}
   <div class="sr-buttons">
   ${btn(muted?'show':'focus',muted?'eye':'point',muted?'Göster':'Odaklan',muted?'Göster':'Parçaya odaklan','secondary')}
   ${btn(isolated?'all':'isolate',isolated?'eye':'only',isolated?'Tümü':'Yalnız göster',isolated?'Tümünü göster':'Yalnız seçili parçayı göster','secondary')}
   </div>${stepActions(p)}`
 }
 function select(id,follow=false){
  if(conversion||committing)return
  current=Number.isInteger(id)&&id>=0&&id<parts.length?id:null
  view.highlight(current!==null&&!hidden.has(current)?current:null)
  renderDetails()
  if(follow&&current!==null){
   let i=filtered.indexOf(parts[current])
   if(i<0&&search){search.value='';filtered=parts;i=current;updateVisibility();paintRows()}
   const offset=i*rowHeight+6
   if(offset<list.scrollTop||offset+rowHeight>list.scrollTop+list.clientHeight)list.scrollTop=Math.max(0,offset-list.clientHeight/2)
  }
  paintRows()
 }
 function filter(){
  const value=lower(search.value.trim())
  filtered=!value?parts:parts.filter(p=>lower(`${title(p)} ${p.group||''} ${p.id+1}`).includes(value))
  list.scrollTop=0;updateVisibility();paintRows()
 }
 function visibility(){
  view.setHidden(new Set(hidden));updateVisibility();select(current)
 }
 function explode(value){
  q('output').textContent='%'+value
  view.explode(+value/100)
 }
 function execute(cmd,id){
  if(cmd==='close')return exit()
  if(cmd==='measure'&&stl)return toggleMeasure()
  if((cmd==='solid'&&stl)||(cmd==='part42'&&editable))return convert()
  if(conversion&&editable)return
  if(cmd==='slice46'&&stl&&file&&!committing&&!conversion){
   exit();return Slice46.open(file)
  }
  if(cmd==='original'&&file){
   const a=document.createElement('a'),url=URL.createObjectURL(file)
   a.href=url;a.download=file.name
   dialog.append(a);a.click();a.remove()
   setTimeout(()=>URL.revokeObjectURL(url),30000)
   return
  }
  if(Object.hasOwn(cameras,cmd)){view.setView(cmd);camera(cmd);return}
  if(cmd==='grid')view.setGrid(action('grid').classList.toggle('active'))
  if(cmd==='fit')view.setView('fit')
  if(cmd==='in'||cmd==='out')view.zoom(cmd==='in'?1.2:1/1.2)
  if(cmd==='z'||cmd==='y'){
   action('z').classList.toggle('active',cmd==='z');action('y').classList.toggle('active',cmd==='y')
   view.setUp(cmd.toUpperCase())
  }
  if(cmd==='pick')select(current===id?null:id)
  if(cmd==='none')select(null)
  if(cmd==='focus'&&current!==null)view.focus(current)
  if(cmd==='eye'||cmd==='show'){
   const target=cmd==='eye'?id:current
   if(hidden.has(target))hidden.delete(target)
   else hidden.add(target)
   visibility()
  }
  if(cmd==='all'){hidden.clear();visibility();view.setView('fit')}
  if(cmd==='isolate'&&current!==null){
   hidden=new Set(parts.map(p=>p.id));hidden.delete(current)
   visibility();view.focus(current)
  }
  if(cmd==='reset'){q('#srAmount').value=0;explode(0);view.setView('fit')}
 }
 view.onPick=id=>select(!multi&&current===id?null:id,true)
 view.onOrbit=()=>camera(null)
 view.onError=s=>{q('.sr-error').textContent=String(s)}
 if(search){
  search.oninput=filter
  q('#srAmount').oninput=e=>explode(e.target.value)
 }
 dialog.addEventListener('click',e=>{
  e.stopPropagation()
  const b=e.target.closest('[data-step]')
  if(b&&!b.disabled)execute(b.dataset.step,Number(b.closest('[data-item]')?.dataset.item))
 })
 dialog.addEventListener('keydown',e=>{
  e.stopPropagation()
  if(e.key==='Escape'){e.preventDefault();if(view.onMeasure)toggleMeasure();else exit();return}
  if(e.target.matches('input,select'))return
  if(!e.ctrlKey&&!e.metaKey&&e.key.toLowerCase()==='f'){e.preventDefault();view.setView('fit')}
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='f'&&search){e.preventDefault();search.focus();search.select()}
 })
 dialog.addEventListener('cancel',e=>{e.preventDefault();exit()})
 dialog.addEventListener('close',exit)
 list.addEventListener('scroll',repaint,{passive:true})
 observer=new ResizeObserver(repaint);observer.observe(list)
 canvas.focus();paintRows();updateVisibility()
 view.setView('iso')
}
window.StepReader={open,decode,close:()=>cleanup?.()}
})()

