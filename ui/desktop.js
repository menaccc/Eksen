
'use strict'
let ribbonPage='design'
const desktopIcons={
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
 line:'M3 17h4v4H3zM17 3h4v4h-4zM7 17 17 7',
 rect:'M3 5h18v14H3zM2 4h3v3H2zM19 17h3v3h-3z',
 center:'M3 5h18v14H3zM3 5l6 5m6 4 6 5M3 19l6-5m6-4 6-5M9 12h6M12 9v6',
 circle:'M12 3a9 9 0 1 1-.01 0M10 12h4M12 10v4M12 12l6-6',
 cut:'M2 10 12 5l10 5-10 5zM2 10v6l10 5 10-5v-6M12 15v6M12 1v10m-3-3 3 3 3-3',
 plane:'M6 4h16l-4 16H2zM3 12h18M14 2l-4 20',
 origin:'M6 18V3l-2 3m2-3 2 3M6 18h15l-3-2m3 2-3 2M6 18l8-8m-4 0h4v4',
 leader:'M3 3v14m0-7h12m-4-4 4 4-4 4M9 21h12V9',
 more:'M4 11h2v2H4zM11 11h2v2h-2zM18 11h2v2h-2z'
}
const hasExchange=m=>!!(m.exchange||m.components?.some(c=>c.model?.exchange))
function normalView(){
 return specAt(selected)?.kind==='revolve'?'front':'top'
}
function orientationMenu(){
 const rows=[...Object.entries(views),[normalView(),'Normal bakış']]
 modal('Görünüş yönü',`<div class="orientation">${rows.map(([v,n],i)=>btn('face-'+v,i===6?'cube':i===7?'plane':'box',`<span>${n}</span><kbd>Ctrl+${i+1}</kbd>`,v===viewName&&i!==7?'active':'',n)).join('')}</div>`)
}
function referenceViews(){
 return `<div class="referenceList">${[['front','Ön'],['top','Üst'],['right','Sağ']].map(([n,label])=>btn('plane-'+n,'plane',label+' Düzlem','','Dik bakış · '+label)).join('')}</div>`
}
function updateCorner(){
 const on=mode!=='cam'&&(draft||edgeTool||$('editor')?.dataset.changed)
 $('corner').hidden=!on
}
function syncDesktop(){
 window.Workspace26?.sync()
 const active=Ribbon9.custom(ribbonPage)&&mode!=='cam'?ribbonPage:['inspect','view','doc','production','analysis','relations26','motion26'].includes(ribbonPage)&&mode!=='cam'?'tab-'+ribbonPage:mode==='design'&&ribbonPage!=='design'?'tab-'+ribbonPage:mode
 qa('#modes button').forEach(b=>b.classList.toggle('active',b.dataset.do===active))
 q('#modes [data-do=tab-sketch]').disabled=q('#modes [data-do=tab-more]').disabled=q('#modes [data-do=tab-history]').disabled=mode==='assembly'
 q('.quick [data-do=multiUndo10]').disabled=mode==='cam'||(!historyBack.length&&!historyNext.length)
 q('.quick [data-do=undo]').disabled=mode==='cam'||(!historyBack.length&&!draft)
 q('.quick [data-do=redo]').disabled=mode==='cam'||!historyNext.length
 q('.quick [data-do=open]').disabled=q('.quick [data-do=new]').disabled=!!componentSession
 queueMicrotask(updateCorner)
}
function renderRibbon(){
 if(renderSpecial())return
 if(ribbonPage==='inspect')return inspectRibbon()
 if(ribbonPage==='more')return moreRibbon()
 designRibbon($('tools'),ribbonPage)
}
function designRibbon(panel,page){
 const action=(a,ic,t,hint='')=>btn(a,ic,`<span>${t}</span>`,a===activeTool?'active':'',hint||t.replace('<br>',' '))
 const divider='<b></b>'
 if(model().sketchOnly){panel.innerHTML=SketchFlow.ribbon(page);return}
 const exchange=model().exchange
 const area=action('measure','measure','Ölç','XY düzleminde iki nokta ölç')
 let controls
 if(page==='sketch'){
  controls=action('sketch','sketch',getPlane()?'Yüzde çizim':'Yeni eskiz')+divider+
  action('draw-polygon','line','Çizgi','Çizgi (L)')+action('draw-rect','rect','Köşeden<br>dikdörtgen','Köşeden dikdörtgen (R)')+
  action('draw-center','center','Merkezden<br>dikdörtgen','Merkezden dikdörtgen (Shift+R)')+action('draw-circle','circle','Daire','Daire (C)')+
  divider+Draft13.tool()+action('constraints','sliders','İlişkiler','Eskiz ilişkileri ve ölçüler')+(window.Refs?.tools()||'')+(!getPlane()&&specAt(selected)?action('edit-profile','edit','Çizimi<br>düzenle'):'')+area
 }else{
  controls=action('surface-choose','sketch',getPlane()?'Yüzde çizim':'Yeni eskiz',getPlane()?'Seçili yüzeyde çiz':'Mevcut parçada bir yüz veya düzlem seç')+
  divider+action('extrude','extrude','Ekstrüzyon<br>ile katı','Extrude · Eskizden katı oluştur')+
  action('revolve','revolve','Döndürerek<br>katı','Revolve · Eksen çevresinde döndür')+
  action('sheet','layer','Sac levha')+divider+action('cut-extrude','cut','Ekstrüzyon<br>ile kes','Extruded Cut')+action('cut-revolve','revolve','Döndürerek<br>kes','Revolved Cut')+
  (stock()?action('hole','hole','Delik')+(window.Number42?.holes(model()).length?action('numbers42','hole','Delikleri<br>seç','Numarayla seç ve çapları birlikte düzenle'):'')+action('pocket','pocket','Cep'):exchange?action('step-hole','hole','Delik'):action('surface-hole','hole','Delik'))+divider+
  action('fillet','fillet','Radyüs','Fillet · Kenar yuvarla')+action('chamfer','chamfer','Pah','Chamfer · Pah kır')+
  (stock()?action('pattern','pattern','Dairesel<br>çoğaltma','Dairesel delik dizisi'):'')+divider+area
 }
 panel.innerHTML=startBar()+(page==='design'&&window.Context26?Context26.ribbon(controls):controls)+'<span class="grow"></span>'+
 (componentSession?'':action('samples','samples','Örnekler'))
}
function sketchTab(){
 if(mode==='assembly')return
 if(mode==='cam')goDesign()
 ribbonPage='sketch';syncDesktop();tools()
}
function drawTool(k){
 if(k==='current')return specAt(selected)?studioAction('edit-profile'):requestSketch()
 return requestSketch(k)
}
function commandRows(){
 const rows=[['space-assembly','assembly','Montaj','Montaj çalışma alanı'],['drawing','rect','Teknik resim','Paftalar'],['open','open','Dosya aç','STEP STP IGES BREP DXF STL Eksen Ctrl+O'],['new','new','Yeni parça','Ctrl+N'],['save','save','Kaydet','Ctrl+S'],['export','out','Dışa aktar','STEP IGES BREP OBJ STL 3MF DXF FCStd'],
 ['mass','info','Kütle özellikleri','Hacim, alan, ağırlık merkezi'],['section','cut','Kesit görünümü','Kesit düzlemini kaydır'],['peek-step','eye','STEP önizleme','Dosyayı hızlı görüntüle'],['views','cube','Görünüş yönü','Boşluk'],['fit','fit','Ekrana sığdır','F']]
 const groups=[]
 const group=(name,render)=>{
   const node=document.createElement('div')
   render(node)
   for(const br of qa('br',node))br.replaceWith(' ')
   groups.push([name,qa('button[data-do]:not(:disabled)',node)])
 }
 groups.push(['',qa('#tools button:not(:disabled),#modes button:not(:disabled)')])
 if(mode!=='cam'){
  for(const [name,tools] of [['Dosya',Documents],['Görünüm',Display]])group(name,n=>n.innerHTML=tools.tools())
  group('Değerlendir',inspectRibbon)
  group('Üretim',n=>n.innerHTML=Production.tools())
  group('Analiz',n=>n.innerHTML=Analysis8.tools())
  if(mode==='design'){
   group('Unsurlar',n=>designRibbon(n,'design'))
   group('Çizim',n=>designRibbon(n,'sketch'))
   group('Model',n=>n.innerHTML=HistoryTools.tools())
   group('Gelişmiş',moreRibbon)
   if(model().exchange&&!componentSession)rows.push(['recognize','tree','Unsurları tanı','STEP ile gelen delik ve cepler'])
  }else group('Montaj',n=>n.innerHTML=AssemblyTools.tools()+Mates.tools())
 }
 for(const [section,nodes] of groups)for(const el of nodes){
   const a=el.dataset.do
   if(!a||rows.some(r=>r[0]===a)||el.closest('#modes')&&getComputedStyle(el).display==='none')continue
   const text=(el.isConnected?el.innerText:el.textContent).trim().replace(/\s+/g,' ')
   const hint=el.title.replace(/<br>/ig,' ')
   if(text)rows.push([a,q('i',el)?.dataset.i||'layer',text,[section,hint!==text?hint:''].filter(Boolean).join(' · ')])
 }
 return rows
}
function palette(){
 const rows=commandRows()
 modal('Komut bul','<input id="commandTerm" type="search" placeholder="Komut adı yaz…" autocomplete="off"><div class="options" id="results"></div>')
 const term=$('commandTerm')
 const search=s=>s.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/\p{M}/gu,'').replaceAll('ı','i')
 const update=()=>{
  const value=search(term.value.trim())
  $('results').innerHTML=rows.filter(r=>search(r.join(' ')).includes(value)).map(([a,ic,t,h])=>btn(a,ic,`<div><b>${esc(t)}</b><small>${esc(h)}</small></div>`,'',t)).join('')||'<small>Komut bulunamadı.</small>'
 }
 term.oninput=update;term.onkeydown=e=>{
  if(e.isComposing||!['Enter','ArrowDown'].includes(e.key))return
  e.preventDefault()
  const first=q('#results button')
  if(e.key==='Enter')first?.click()
  else first?.focus()
 }
 term.focus();update()
}
function initDesktop(){
 for(const bar of [$('tools'),$('modes')]){
  bar.addEventListener('wheel',e=>{
   if(e.ctrlKey||e.shiftKey||e.deltaX||!e.deltaY||bar.scrollWidth<=bar.clientWidth||e.target.closest('input,select'))return
   e.preventDefault()
   bar.scrollLeft+=e.deltaY*(e.deltaMode===1?24:e.deltaMode===2?bar.clientWidth:1)
  },{passive:false})
 }
 $('right').addEventListener('input',()=>queueMicrotask(updateCorner))
 $('right').addEventListener('change',()=>queueMicrotask(updateCorner))
 $('left').addEventListener('dblclick',e=>{
  if(!e.target.closest('.node')||waiting||window.InlineTools?.active()||window.DirectDrag?.active()||window.SketchFeature?.active())return
  if(mode==='assembly')editComponent()
  else if(Draft13.get())Draft13.command('draft13-edit')
  else if(specAt(selected))studioAction('edit-profile')
  else if(roundAt(selected))studioAction('edit-finish')
  else q('#editor input[type=number]')?.select()
 })
 $('left').addEventListener('contextmenu',e=>{
  const node=e.target.closest('.node')
  if(!node||waiting||window.InlineTools?.active()||window.DirectDrag?.active()||window.SketchFeature?.active())return
  e.preventDefault();select(node.dataset.id)
  const items=[]
  if(mode==='assembly')items.push(['ghost26-toggle','eye',window.Ghost26?.has(selected)?'Şeffaflığı kaldır':'Şeffaflaştır','Arkadaki bileşenlere eriş'],['component-edit','edit','Parçayı düzenle',''],['component-copy','copy','Kopyala',''])
  else if(Draft13.get())return Draft13.form(Draft13.get())
  else if(specAt(selected))items.push(['edit-profile','sketch','Çizimi düzenle',''])
  else if(roundAt(selected))items.push(['edit-finish','fillet','Kenarları seç',''])
  else if(selected!=='stock')items.push(['duplicate','copy','Kopyala',''])
  if(mode==='design'&&selected!=='stock')items.push(['hist-rename','edit','Ad ve klasör','F2'],['hist-toggle','eye','Bastır / Etkinleştir',''],['hist-timeline','back','İşlem geçmişi',''])
  items.push(['fit','fit','Ekrana sığdır','F'])
  if(mode==='design'?selected!=='stock':components().length>1)items.push(['delete','trash','Sil','Delete'])
  options(node.querySelector('.el').textContent,items)
 })
}

