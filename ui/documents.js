/* Eksen documents. Tabs live in memory. Local snapshots are opt-in. */
window.Documents=(()=>{
'use strict'
const MAX_TABS=8, MB=1024*1024
const title={recent:'Son belgeler',template:'Şablonlar',recovery:'Kurtarma kopyaları'}
let prefs={remember:false,backups:0,items:[]},queue=Promise.resolve(),timer=0,dialog=null
let order26=0
let started=false,switching=false,tabs=[],active=null,bar,failed=false,wasComponent=false
const key=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('')
const tab=()=>({id:key(),base:null,text:null,hash:null,dirty:false,back:[],next:[]})
const labelSize=n=>n<MB?Math.max(1,Math.round(n/1024))+' KB':nice(n/MB)+' MB'
const rows=kind=>prefs.items.filter(x=>x.kind===kind)
const type=p=>p.model.components?'Montaj':'Parça'
const warn=e=>msg(errorText(e),true,6000)
const notReady=()=>draft||edgeTool||$('editor')?.dataset.changed||$('mach')?.dataset.changed
const checkSize=text=>{if(new Blob([text]).size>32*MB)throw Error('Proje 32 MB sınırını aşıyor.')}
function properties(p){
 const m=p?.metadata
 if(!m||typeof m!=='object')return {}
 const value=(s,n)=>typeof s==='string'?s.trim().slice(0,n):''
 const custom=Array.isArray(m.custom)?m.custom.slice(0,2048).map(c=>({
  kind9:kindOf9(c),name:value(c?.name,64),value:value(c?.value,256),variant:value(c?.variant,64)
 })).filter(c=>c.name):[]
 return {metadata:{number:value(m.number,64),author:value(m.author,96),revision:value(m.revision,32),
  description:value(m.description,1000),custom}}
}
function request(data){
 const pending=queue.then(async()=>{
  const response=await api('documents',data)
  if(response.items)prefs=response
  return response
 })
 queue=pending.catch(()=>{})
 return pending
}
function remember(p){
 if(prefs.remember)request({op:'write',kind:'recent',name:p.name,project:clone(p)}).catch(warn)
}
function retire(t){
 if(!t.hash)return
 request({op:'saved',token:t.id}).catch(warn)
 t.hash=null
}
function snapshot(){
 if(HistoryTools.rolling())return
 clearTimeout(timer)
 if(!started||!active||!dirty||!prefs.backups||componentSession||switching)return
 const text=JSON.stringify(project),t=active
 if(t.hash===text)return
 t.hash=text
 request({op:'write',kind:'recovery',token:t.id,name:project.name,project:JSON.parse(text)})
  .then(()=>{failed=false}).catch(e=>{
   if(t.hash===text)t.hash=null
   if(!failed)msg('Kurtarma kopyası yazılamadı. '+errorText(e),true,8000)
   failed=true
  })
}
function changed(){
 if(HistoryTools.rolling())return
 if(!started||switching||!project)return
 if(!active){active=tab();tabs=[active]}
 leaveHome()
 drawTabs()
 if(componentSession){wasComponent=true;return}
 // Undo and returning from a component briefly render a clean part before
 // the caller restores its actual dirty flag and history. Keep the old baseline.
 if(!dirty&&!wasComponent&&active.last!==project&&!historyBack.length&&!historyNext.length){
  retire(active)
  active.last=project
  active.base=JSON.stringify(project)
 }
 wasComponent=false
 clearTimeout(timer)
 if(dirty&&prefs.backups)timer=setTimeout(snapshot,700)
}
function resetSource(){
 if(!started||switching||componentSession||!active)return
 active.origin9=active.disk9=active.browser9=active.dxf9=null
}
function opened(file,settings,record){
 if(!started||componentSession||switching)return
 if(file){active.origin9=record;active.browser9=file.name;active.dxf9=settings||null}
 active.base=JSON.stringify(project)
 active.last=project
 retire(active)
 remember(project)
}
function init(){
 if(started||!project)return
 started=true
 active=tab();tabs=[active]
 bar=document.createElement('div');bar.id='docTabs'
 $('stage').append(bar)
 changed()
 window.addEventListener('beforeunload',e=>{
  if(tabs.some(t=>t!==active&&t.dirty)){e.preventDefault();e.returnValue=''}
 })
 document.addEventListener('visibilitychange',()=>{if(document.hidden)snapshot()})
 request({op:'list'}).then(()=>{
  const pending=rows('recovery').filter(x=>x.pending)
  if(!pending.length)return
  const alert=document.createElement('div')
  alert.id='docRecover'
  alert.innerHTML=btn('doc-recovery','reset','Kurtarma kopyaları · '+pending.length,'secondary')+
   '<button title="Şimdilik kapat">'+I('close')+'</button>'
  alert.onclick=()=>alert.remove()
  $('stage').append(alert)
 }).catch(warn)
}
function tools(){
 const b=(id,icon,label,hint)=>btn('doc-'+id,icon,label,'',hint||label.replace('<br>',' '),!!componentSession)
 return b('new','new','Yeni<br>parça')+btn('space-new-assembly','assembly','Yeni<br>montaj','','İlk bileşeni seç',!!componentSession)+btn('space-new-drawing','rect','Teknik<br>resim','','Teknik resim için model seç',!!componentSession)+b('presets','box','Hazır<br>parça')+b('system','sliders','Sistem<br>seçenekleri')+btn('open','open','Aç','','Dosya aç',!!componentSession)+
  b('disk','open','Diskten<br>aç','Bilgisayardan aç ve dosya yolunu izle')+btn('readonly9','lock','Salt okunur<br>aç','','Salt okunur aç',!!componentSession)+btn('dxf-import','sketch','DXF<br>profili','','DXF profili',!!componentSession)+b('recent','reset','Son<br>belgeler')+b('reload','undo','Yeniden<br>yükle',active?.disk9?'Diskten tekrar oku · '+active.disk9.path:active?.browser9?'Dosyayı yeniden seç · '+active.browser9:'Son açılan veya kaydedilen kopyaya dön')+
  btn('vault8','vault8','Proje<br>kasası','','Yerel proje kasası',!!componentSession)+b('tabs','layer','Sekmeler')+b('close','close','Kapat','Etkin belgeyi kapat')+b('closeall','close','Tümünü<br>kapat','Tüm belgeleri kapat')+'<b></b>'+btn('save','save','Kaydet','','Ctrl+S')+
  b('saveas','edit','Farklı<br>kaydet')+b('copy','copy','Kopyayı<br>kaydet')+b('saveall','out','Tümünü<br>kaydet','Açık projeleri ZIP olarak kaydet')+
  b('zip','box','Paketle','Projeyi bağımlılıklarıyla ZIP olarak indir')+b('sources','link','Paket<br>kaynakları')+b('where','search','Kullanım<br>yerleri')+'<b></b>'+
  btn('chat26','sketch','Sohbetle<br>çiz','','Tariften düzenlenebilir CAD modeli',!!componentSession)+btn('plan25','sketch','Komut<br>köprüsü','','Yapısal plandan parça üret',!!componentSession)+btn('macro','play','Makro','','Parça makrosu · Ctrl+Shift+M',mode!=='design'||!!componentSession)+btn('batch','layer','Toplu<br>işlem','','Toplu dönüştür ve paketle',!!componentSession)+
  b('template','samples','Şablonlar')+b('info','info','Belge<br>özellikleri')+b('recovery','reset','Kurtarma')+b('settings','sliders','Kayıt<br>ayarları')
}
function drawTabs(){
 if(!bar)return
 bar.hidden=tabs.length<2||!!componentSession
 if(bar.hidden)return
 const html=tabs.map((t,i)=>{
  const name=t===active?project.name:t.name,mark=(t===active?dirty:t.dirty)?' •':''
  return btn('doc-tab-'+i,'',esc(name)+mark,t===active?'active':'',name)
 }).join('')+btn('doc-new','plus','','','Yeni sekme',tabs.length>=MAX_TABS)+btn('doc-tabs','layer','','','Sekmeleri yönet')
 if(bar.dataset.last!==html){
  bar.dataset.last=html;bar.innerHTML=html
  const el=bar.querySelector('.active')
  if(el)bar.scrollLeft=Math.max(0,el.offsetLeft+el.offsetWidth-bar.clientWidth+55)
 }
}
function dismiss(){
 if(dialog){dialog.close();dialog.remove();dialog=null}
}
function popup(heading,body,action,submit){
 dismiss()
 const d=dialog=document.createElement('dialog')
 d.className='docDialog'
 const h=document.createElement('h2')
 h.innerHTML=esc(heading)+'<button type="button" data-doc="cancel" title="Kapat">'+I('close')+'</button>'
 d.append(h)
 const form=document.createElement('form')
 form.autocomplete='off'
 form.innerHTML=body+'<div class="err" role="alert"></div>'
 d.append(form)
 const run=async(fn,k,b)=>{
  if(!fn||d.inert)return
  d.inert=true
  try{await fn(k,form,b)}
  catch(e){const err=q('.err',form);err.textContent=errorText(e);err.scrollIntoView({block:'nearest'})}
  finally{d.inert=false}
 }
 d.onclick=e=>{
  const b=e.target.closest('[data-doc]')
  if(!b)return
  if(b.dataset.doc==='cancel')dismiss()
  else run(action,b.dataset.doc,b)
 }
 form.onsubmit=e=>{e.preventDefault();run(submit,'submit')}
 d.onclose=()=>{if(dialog===d)dialog=null;d.remove()}
 document.body.append(d);d.showModal()
 return form
}
const ctl=(id,label,cl='',icon='')=>'<button type="button" class="'+cl+'" data-doc="'+id+'">'+(icon?I(icon):'')+esc(label)+'</button>'
const actions=(label,extra='')=>'<div class="docActions">'+extra+ctl('cancel','Vazgeç')+'<button type="submit" class="primary">'+label+'</button></div>'
const field=(id,label,value='',limit=64)=>'<label>'+label+'<input type="text" name="'+id+'" maxlength="'+limit+'" value="'+esc(value)+'"></label>'
const blank=disc=>System9.blank(disc)
function hold(){
 const original=window.AutoCam36?.snapshot()
 return {name:project.name,text:JSON.stringify(project),back:historyBack,next:historyNext,dirty,selected,
  doc30:project.documentId30,variant30:cleanName(project.variant||'Ana'),
  panelResult:original?.panelResult??window.Manager9?.snapshotResult?.(),
  kind26:project.model.components?'assembly':'part',blank26:!!project.model.sketchOnly,
  camera26:original?.camera26??view.camera(),views26:original?.views26??view.history.slice(),
  view26:original?.view26??viewName,orbit26:original?.orbit26??$('viewName').textContent.includes('Serbest'),ribbon26:mode==='cam'?'design':ribbonPage,order26:++order26}
}
// Rebuild through the same validator as a file open. A failed build never
// discards the current tab, its dirty flag or its undo stack.
async function switchTo(t,source=null,modified=false,close=false,loaded=null){
 if(HistoryTools.rolling())return false
 if(switching||waiting)return false
 const fresh=!tabs.includes(t)
 if(fresh&&!close&&tabs.length>=MAX_TABS)throw Error('En fazla 8 sekme açılabilir.')
 const p=source||JSON.parse(t.text)
 const old=active,prev=old?hold():null
 if(t!==active&&!close)snapshot()
 switching=true;clearTimeout(timer);pause()
 try{
  let plan={}
  if(window.Linked30&&p?.model?.components){
   busy(true)
   try{plan=await Linked30.prepare(p,sources30().filter(x=>x.id!==t.id&&(!close||x.id!==old?.id)))}
   catch(e){plan={error:errorText(e)}}
   finally{busy(false)}
  }
  if(!await apply(plan.next||p,t.selected||'stock',true,'reset',true,plan.loaded||loaded,source?null:t.panelResult))return false
  if(close){retire(old);tabs=tabs.filter(x=>x!==old)}
  else if(old&&t!==old){Object.assign(old,prev);old.last=null}
  if(fresh)tabs.push(t)
  active=t
  leaveHome()
  if(!source){historyBack=t.back;historyNext=t.next;dirty=t.dirty}
  else{dirty=modified;t.base=JSON.stringify(project)}
  if(plan.next){
   Linked30.record(historyBack,plan)
   historyNext=[];dirty=true
   if(source)t.base=JSON.stringify(p)
  }
  t.text=null;t.last=project
  if(!source&&t.ribbon26)ribbonPage=t.ribbon26
  render();dismiss()
  view.history=!source&&t.views26?t.views26.slice():[]
  if(!source&&t.camera26){view.restoreCamera(t.camera26);labelView(t.view26);if(t.orbit26)view.onOrbit?.()}
  window.Linked30?.notify(plan)
  if(project.model.components)window.Sources42?.check()
  return true
 }finally{switching=false;changed()}
}
function leaveHome(){
 if(!$('empty9'))return
 $('empty9').remove();delete document.body.dataset.empty
 document.querySelector('header').inert=false
 $('hint').textContent='Orta tuş · Döndür     Ctrl + orta tuş · Kaydır     Boşluk · Görünüş'
 view.resize()
}
function home9(){
 window.AutoCam36?.leave(false)
 window.Ghost26?.clear()
 clearTimeout(timer);dismiss();clearPlan();resetTool()
 for(const x of tabs)retire(x)
 active=null;tabs=[];bar.innerHTML='';bar.dataset.last='';bar.hidden=true
 dirty=false;historyBack=[];historyNext=[];selected='stock';project=null;mesh=null
 view.setMesh(null);view.setModel(null);view.tris=[];view.edges=[];view.components?.clear()
 view.history=[];view.paints.clear();view.section=null;view.stock=null
 for(const id of ['left','right','tools','projectName'])$(id).replaceChildren()
 document.title='Eksen 0.48.1 Beta';document.body.dataset.empty='yes';document.querySelector('header').inert=true
 $('hint').textContent='Ctrl + O · Aç'
 const home=document.createElement('section');home.id='empty9'
 home.innerHTML='<div class="welcome9"><div class="hero9"><img src="mark35.png" alt=""><strong>eksen</strong><small>CAD / CAM</small></div>'+
  '<h2>Yeni parça</h2><div class="homeRows9">'+btn('blank-sketch','sketch','Eskizden başla')+btn('blank-rect','box','Plaka')+btn('blank-disc','disc','Disk')+btn('samples','samples','Örnekler')+'</div>'+
  '<h2>Çalışma alanları</h2><div class="homeRows9">'+btn('space-assembly','assembly','Yeni montaj')+btn('space-drawing','rect','Teknik resim')+btn('space-slice','layer','Dilimleme')+'</div>'+
  '<h2>Belge aç</h2><div class="homeRows9">'+btn('doc-disk','open','Diskten aç','primary')+btn('open','open','Dosya seç')+btn('doc-recent','reset','Son belgeler')+btn('readonly9','lock','Salt okunur aç')+btn('doc-recovery','layer','Kurtarma')+btn('catalog','info','İşlev listesi')+btn('doc-system','sliders','Sistem seçenekleri')+'</div></div>'
 $('stage').append(home)
 q('button',home).focus()
}
async function closeTabs(index){
 const all=index==='all',t=all?active:tabs[index]
 if(!t)return
 if((all||t===active)&&!$('macroBadge').hidden)throw Error('Önce makro kaydını bitir.')
 const edits=x=>x===active?dirty:x.dirty
 const unsaved=(all?tabs:[t]).filter(edits)
 if(unsaved.length){
  const names=unsaved.map(x=>'• '+(x===active?project.name:x.name)).join('\n')
  if(!confirm('Kaydedilmemiş değişiklikler bırakılacak.\n'+names+'\n\n'+(all?'Tüm belgeler kapatılsın mı?':'Belge kapatılsın mı?')))return
 }
 if(all||tabs.length===1)return home9()
 if(t===active){
  await switchTo(tabs[index?index-1:1],null,false,true)
 }else{
  retire(t);tabs.splice(index,1);drawTabs();manage()
 }
}
function manage(){
 const entries=tabs.map((t,i)=>{
  const on=t===active
  const name=on?project.name:t.name
  return '<div class="docRow"><span>'+esc(name)+((on?dirty:t.dirty)?' •':'')+'</span>'+
   (on?'<small>Etkin</small>':ctl('show-'+i,'Geç','secondary'))+ctl('close-'+i,'Kapat')+'</div>'
 }).join('')
 popup('Sekmeler · '+tabs.length+' / '+MAX_TABS,entries+
  '<div class="docActions">'+ctl('all','Tümünü kapat')+ctl('saveall','Tümünü kaydet','secondary')+ctl('new','Yeni sekme','primary','plus')+'</div>',
  async id=>{
   if(id==='all')return closeTabs('all')
   if(id==='saveall')return saveAll()
   if(id==='new')return newSketchTab()
   const i=Number(id.split('-')[1])
   if(id.startsWith('show-'))return switchTo(tabs[i])
   if(id.startsWith('close-'))return closeTabs(i)
  })
}
function newSketchTab(){
 return switchTo(tab(),{name:'Parça '+(tabs.length+1),model:{sketchOnly:true}})
}
function newTab(){
 if(tabs.length>=MAX_TABS)throw Error('En fazla 8 sekme açılabilir.')
 popup('Hazır parça','<div class="docChoices">'+ctl('plate','Plaka','secondary','box')+ctl('disc','Disk','secondary','disc')+ctl('bent','Bükümlü sac','secondary','layer')+
  ctl('copy','Etkin belgenin kopyası','secondary','copy')+ctl('template','Şablonlar','secondary','samples')+'</div>',
  async id=>{
   if(id==='bent')return switchTo(tab(),{name:'Bükümlü sac',model:{sheet:{type:'U',w:100,h:40,t:2,r:3,k:.4,length:150}}})
   if(id==='template')return library('template')
   if(id==='copy')return switchTo(tab(),{...Linked30.copy(project),name:project.name.slice(0,56)+' kopya'},true)
   return switchTo(tab(),blank(id==='disc'))
  })
}
const types9={text:'Metin',number:'Sayı',date:'Tarih',bool:'Evet / Hayır',link:'Modele bağla'}
const fields9={volume:'Hacim · mm³',area:'Alan · mm²',x:'Boy X · mm',y:'Boy Y · mm',z:'Boy Z · mm',mass:'Kütle · kg',material:'Malzeme',variant:'Varyant adı',name:'Belge adı',count:'Parça adedi'}
const norm9=s=>s.normalize('NFC').trim().toLocaleLowerCase('tr-TR')
const kindOf9=c=>Object.hasOwn(types9,c?.kind9)?c.kind9:'text'
const options9=(map,id)=>Object.entries(map).map(([k,t])=>'<option value="'+esc(k)+'" '+(k===id?'selected':'')+'>'+esc(t)+'</option>').join('')
function evaluate9(meta,part,data,variant,name){
 const d=data.bounds[1].map((x,i)=>x-data.bounds[0][i])
 const parts=part.model.components
 const mixed=parts&&(part.massMode==='components'||part.massMode!=='uniform'&&parts.some(c=>c.density))
 const kg=mixed&&data.massParts?.length===parts.length?data.massParts.reduce((m,v,i)=>m+v.volume*(parts[i].density||part.density||7850),0)*1e-9:data.volume*(part.density||7850)*1e-9
 const fields={variant,name,count:parts?.length||1,volume:data.volume,area:data.area,x:d[0],y:d[1],z:d[2],mass:kg,material:part.material?.name||''}
 const map=new Map()
 for(const scope of ['',variant])for(const x of meta?.custom||[]){
  if(x.variant!==scope)continue
  const k=kindOf9(x)
  let v=x.value
  if(k==='link')v=Object.hasOwn(fields,v)?fields[v]:''
  if(k==='bool')v=x.value==='1'?'Evet':'Hayır'
  if(typeof v==='number')v=String(+v.toFixed(9))
  map.set(norm9(x.name),{label:x.name,value:v,scope:scope||'Belge',kind:k,ref:x.value})
 }
 return [...map.values()]
}
function effective(){
 return Object.fromEntries(evaluate9(project.metadata,project,mesh,project.variant||'Ana',project.name).map(r=>[r.label,r.value]))
}
function variantChange9(p,action,name,other){
 const m=p.metadata
 if(!m?.custom)return
 if(action==='delete')m.custom=m.custom.filter(x=>x.variant!==name)
 if(action==='copy'){
  const rows=m.custom.filter(x=>x.variant===name).map(x=>({...x,variant:other}))
  if(m.custom.length+rows.length>2048)throw Error('Özellik sınırı aşılır.')
  m.custom.push(...rows)
 }
}
function info(){
 const m=properties(project).metadata||{custom:[]}
 const size=labelSize(new Blob([JSON.stringify(project)]).size)
 const header='<div class="docSub"><strong>'+type(project)+' · '+size+'</strong><span>Etkin varyant · '+esc(project.variant||'Ana')+'</span></div>'
 const input='<div class="docFields">'+field('name','Belge adı',project.name)+field('number','Parça / resim no',m.number)+
   field('author','Hazırlayan',m.author,96)+field('revision','Revizyon',m.revision,32)+'</div>'+
  '<label>Açıklama<textarea name="description" rows="2" maxlength="1000">'+esc(m.description||'')+'</textarea></label>'
 const variants=[project.variant||'Ana',...(project.variants||[]).map(v=>v.name)]
 const list=vs=>Object.fromEntries(vs.map(v=>[v,v]))
 function editor(kind,v=''){
  if(kind==='bool'||kind==='link')return '<select name="value">'+options9(kind==='bool'?{'0':'Hayır','1':'Evet'}:fields9,v)+'</select>'
  return '<input name="value" type="'+(kind==='date'?'date':'text')+'" maxlength="256" '+(kind==='number'?'inputmode="decimal" ':'')+'value="'+esc(v)+'">'
 }
 const row=(c={})=>'<div class="docCustom">'+field('prop','Özellik',c.name)+
  '<label>Tür<select name="kind9">'+options9(types9,kindOf9(c))+'</select></label>'+
  '<label>Değer<span class="propInput9">'+editor(kindOf9(c),c.value)+'</span></label>'+
  '<label>Kapsam<select name="scope">'+options9({'':'Belge',...list([...variants,...(c.variant?[c.variant]:[])])},c.variant||'')+'</select></label>'+ctl('remove','Sil')+'</div>'
 const form=popup('Belge özellikleri',header+input+'<div class="docSub"><strong>Özel özellikler</strong>'+ctl('add','Ekle','secondary','plus')+
  '</div><div class="docExtras">'+m.custom.map(row).join('')+'</div>'+
  '<div class="docSub"><label>Uygulanan değerler<select id="propVariant9">'+options9(list(variants),variants[0])+'</select></label>'+ctl('csv','CSV','secondary')+'</div><div id="propResult9"></div>'+actions('Uygula'),
  async(id,f,b)=>{
   if(id==='csv'){
    const meta=read(),rows=[['Varyant','Özellik','Tür','Değer','Kapsam','Bağlantı']]
    for(const v of variants)for(const x of await calculated(meta,v))rows.push([v,x.label,types9[x.kind],x.value,x.scope,x.kind==='link'?fields9[x.ref]:''])
    const cell=x=>'"'+String(x).replace(/^(\s*[=+@-])/,"'$1").replaceAll('"','""')+'"'
    download(new Blob(['\uFEFF'+rows.map(r=>r.map(cell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'_ozellikler.csv');return
   }
   if(id==='remove'){b.closest('.docCustom').remove();preview();return}
   if(qa('.docCustom',f).length>=2048)throw Error('En fazla 2048 özellik eklenebilir.')
   q('.docExtras',f).insertAdjacentHTML('beforeend',row());q('.docCustom:last-child input',f).focus()
  },()=>{
   const name=cleanName(get('name')),metadata=read()
   if(!get('name'))throw Error('Belge adını gir.')
   checkSize(JSON.stringify({...project,metadata,name}))
   if(!same(project.metadata,metadata)||name!==project.name){
    historyBack.push(clone(project));if(historyBack.length>60)historyBack.shift();historyNext=[]
    project.name=name;project.metadata=metadata;dirty=true;render()
   }
   dismiss()
  })
 const get=id=>form.elements.namedItem(id).value.trim()
 function read(){
  const used=new Set()
  const custom=qa('.docCustom',form).map(el=>{
   const name=q('[name=prop]',el).value.trim(),variant=q('[name=scope]',el).value,kind9=q('[name=kind9]',el).value
   let value=q('[name=value]',el).value.trim()
   const id=JSON.stringify([norm9(name),variant])
   if(!name||used.has(id))throw Error('Aynı kapsamda benzersiz bir özellik adı gir.')
   used.add(id)
   if(kind9==='number'){
    const n=value.replace(',','.')
    if(!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(n)||!Number.isFinite(Number(n)))throw Error(name+' için geçerli bir sayı gir.')
    value=String(Number(n))
   }
   if(kind9==='date'&&!value)throw Error(name+' için geçerli bir tarih seç.')
   return {name,value,variant,kind9}
  })
  return {number:get('number'),revision:get('revision'),author:get('author'),description:get('description'),custom}
 }
 const data=new Map([[variants[0],{p:project,m:mesh}]])
 async function calculated(meta,v){
  if(!data.has(v)){
   const p=project.variants.find(x=>x.name===v)
   data.set(v,api('mesh',{model:p.model}).then(r=>({p,m:r.mesh})).catch(e=>{data.delete(v);throw e}))
  }
  const {p,m}=await data.get(v)
  return evaluate9(meta,p,m,v,cleanName(get('name')))
 }
 let index=0
 async function preview(){
  const i=++index,target=q('#propResult9',form)
  try{
   const values=await calculated(read(),q('#propVariant9',form).value)
   if(i!==index||!form.isConnected)return
   target.innerHTML=values.map(r=>'<div><span>'+esc(r.label)+'</span><b>'+esc(r.value)+'</b><small>'+esc(r.scope)+'</small></div>').join('')||'<small>Tanımlı özellik yok.</small>'
  }catch(e){if(i===index)target.textContent=errorText(e)}
 }
 form.oninput=e=>{
  q('.err',form).textContent=''
  if(!e.target.matches('[name=kind9]'))preview()
 }
 form.onchange=e=>{
  if(e.target.matches('[name=kind9]'))q('.propInput9',e.target.closest('.docCustom')).innerHTML=editor(e.target.value)
  preview()
 }
 form.elements.namedItem('name').required=true;preview()
}
function saveName(copy){
 const prompt=copy?'Kopyayı kaydet':'Farklı kaydet'
 const choice=copy?'<label>Kayıttan sonra<select name="after"><option value="continue">Etkin belgeyle devam et</option><option value="open">Kopyayı yeni sekmede aç</option></select></label>':''
 const form=popup(prompt,field('filename','Dosya adı · .eksen',copy?project.name.slice(0,57)+' kopya':project.name)+choice+
  actions('Kaydet'),null,async(_,f)=>{
  const name=cleanName(f.elements.filename.value.replace(/\.eksen$/i,''))
  if(name===project.name&&copy)throw Error('Kopya için farklı bir ad gir.')
  const p={...(copy?Linked30.copy(project):project),name},text=JSON.stringify(p)
  checkSize(text)
  if(!copy){project.name=name;render();dismiss();save();return}
  const open=f.elements.after.value==='open'
  if(open&&tabs.length>=MAX_TABS)throw Error('Önce bir sekmeyi kapat.')
  saveBlob(new Blob([text],{type:'application/json'}),name+'.eksen')
  if(open)await switchTo(tab(),p)
  remember(p);dismiss()
 })
 form.elements.filename.required=true;form.elements.filename.select()
}
function saveBlob(blob,name){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(blob);a.download=name
 document.body.append(a);a.click();a.remove()
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
async function diskFile9(entry){
 if(Step45.large(entry))return Step45.fromDisk(entry)
 const blob=await api('files9',{op:'bytes',id:entry.id},true)
 return new File([blob],entry.name,{lastModified:entry.modified})
}
async function linkDisk9(entry,settings){
 active.disk9=entry;active.dxf9=settings||null
 if(prefs.remember)await api('files9',{op:'remember',id:entry.id}).catch(warn)
}
async function diskOpen9(entry){
 if(!entry){
  busy(true)
  try{entry=await api('files9',{op:'pick'})}finally{busy(false)}
  if(entry.cancelled)return
 }
 let decoded,file
 busy(true)
 try{
  file=await diskFile9(entry)
  decoded=await Files9.decode(file,null,$('busy').lastChild)
 }finally{busy(false)}
 if(decoded.large){dismiss();StepReader.open(decoded.large);if(prefs.remember)await api('files9',{op:'remember',id:entry.id});return}
 else if(decoded.profile){
  dismiss()
  return DxfProfile.open(file,true,settings=>linkDisk9(entry,settings))
 }else{
  const record=await Step45.capture(file)
  if(record&&Files9.kind(file)!=='eksen')decoded.p.links9=[record]
  if(!await switchTo(tab(),decoded.p))return
  active.origin9=record
  if(Step45.large(file))msg('STEP açıldı.'+Step45.note(file),false,7500)
 }
 await linkDisk9(entry)
}
async function reload9(){
 if(!active.base||!canReplace())return
 const t=active
 if(!t.disk9&&!t.browser9){
  if(await switchTo(t,JSON.parse(t.base)))retire(t)
  return
 }
 let p,record,file,entry=t.disk9
 busy(true)
 try{
  if(entry){
   if(stepName(entry))entry=await api('files9',{op:'info',id:entry.id})
   file=await diskFile9(entry)
  }
  else{
   const input=document.createElement('input')
   input.type='file';input.accept='.'+t.browser9.split('.').pop()
   file=await new Promise(resolve=>{input.onchange=()=>resolve(input.files[0]);input.oncancel=()=>resolve(null);input.click()})
   if(!file)return
   if(file.name!==t.browser9)throw Error('Aynı dosyayı seç · '+t.browser9)
  }
  const result=await Files9.decode(file,t.dxf9,$('busy').lastChild)
  if(result.large)throw Error('Yeni sürüm ağ görüntüleyicisinde açılabilir. Dosya aç komutunu kullan. Bu belge korunuyor.')
  if(result.profile){
   const {model}=result.profile
   model.base.length=t.dxf9.depth*(t.dxf9.reverse?-1:1)
   p={name:cleanName(file.name.slice(0,-4)),model,cam:{...baseCam,op:'profile'}}
  }else p=result.p
  record=await Step45.capture(file)
  if(record&&Files9.kind(file)!=='eksen')p.links9=[record]
 }finally{busy(false)}
 if(t!==active)return
 if(await switchTo(t,p)){
  t.origin9=record
  t.disk9=entry
  retire(t)
  if(t.disk9&&prefs.remember)await api('files9',{op:'remember',id:t.disk9.id}).catch(warn)
  if(t.browser9)remember(project)
  msg('Dosya yeniden yüklendi.'+Step45.note(file),false,Step45.large(file)?7500:undefined)
 }
}
const shortDate9=ms=>new Date(ms).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'})
async function library(kind){
 await request({op:'list'})
 const list=rows(kind)
 const disk=kind==='recent'?(await api('files9',{op:'list'})).items:[]
 const head=kind==='recent'?'<div class="docActions">'+ctl('disk','Diskten aç','secondary')+'<input id="recent9Find" type="search" aria-label="Belge ara" placeholder="Dosya veya klasör ara"></div>'+
  '<div id="recent9List">'+disk.map(x=>'<div class="docRow"><span><strong>'+esc(x.name)+'</strong><small>'+esc(x.path)+'</small><small>'+shortDate9(x.timestamp)+' · '+(x.unavailable?'Dosya bulunamadı':labelSize(x.size))+'</small></span>'+
   ctl('disk9-'+x.id,'Aç','secondary')+ctl('forget9-'+x.id,'Kaldır')+'</div>').join('')+'</div>'+
  (list.length?'<div class="docSub">Yerel kopyalar</div>':''):''
 const controls=kind==='template'?field('label','Etkin projeden yeni şablon',project.name)+
  '<div class="docActions"><button type="submit" class="primary">Şablon kaydet</button></div>':''
 const disabled=kind==='recent'&&!prefs.remember||kind==='recovery'&&!prefs.backups
 const entries=list.map(x=>{
  const when=new Date(x.time).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'medium'})
  return '<div class="docRow"><span>'+esc(x.name)+'<small>'+when+' · '+labelSize(x.size)+(x.pending?' · Kaydedilmemiş':'')+'</small></span>'+
   ctl('load-'+x.id,kind==='template'?'Oluştur':kind==='recovery'?'Geri yükle':'Aç','secondary')+ctl('remove-'+x.id,'Sil')+'</div>'
 }).join('')
 const note=disabled?'Otomatik kayıt kapalı.':kind==='recent'?'Diskten aç ile seçilen dosyalar güncel hâliyle açılır.':kind==='template'?'Yeni belge seçilen şablonun bağımsız kopyasıdır.':'Kopyalar yeni sekmede açılır.'
 const body=controls+head+'<div class="docSub"><small>'+note+'</small>'+(kind!=='template'?ctl('options','Kayıt ayarları'):'')+'</div>'+
  (entries||(disk.length?'':'<div class="docEmpty">Henüz kayıt yok.</div>'))+
  '<div class="docActions">'+(list.length||disk.length?ctl('clear','Listeyi temizle'):'')+ctl('cancel','Kapat','secondary')+'</div>'
 const pane=popup(title[kind],body,async id=>{
  if(id==='options')return settings()
  if(id==='disk')return diskOpen9()
  if(id.startsWith('disk9-')||id.startsWith('forget9-')){
   const item=disk.find(x=>x.id===id.split('-')[1])
   if(!item)return
   if(id.startsWith('disk9-'))return diskOpen9(item)
   await api('files9',{op:'forget',id:item.id})
   return library(kind)
  }
  const num=+id.split('-')[1],entry=list.find(x=>x.id===num)
  if(id==='clear'||id.startsWith('remove-')){
   if(!confirm(kind==='recent'&&!entry?'Son dosya yolları ve yerel kopyalar temizlensin mi? Diskteki asıl dosyalar korunur.':(entry?'“'+entry.name+'”':title[kind]+' · '+list.length+' kayıt')+' kalıcı olarak silinsin mi?'))return
   if(!entry&&kind==='recent')await api('files9',{op:'clear'})
   if(kind==='recovery'){clearTimeout(timer);active.hash=null;$('docRecover')?.remove()}
   await request(entry?{op:'delete',kind,id:num}:{op:'clear',kind})
   return library(kind)
  }
  if(!entry)return
  const p=(await request({op:'read',kind,id:num})).project
  if(kind==='template'){delete p.documentId30;p.name=entry.name.slice(0,56)+' kopya'}
  if(await switchTo(tab(),p,kind!=='recent')){
   if(kind==='recovery'){
    $('docRecover')?.remove()
    request({op:'dismiss',id:num}).catch(warn)
   }
   if(kind==='recent')remember(project)
  }
 },async(_,f)=>{
  const name=f.elements.label.value.trim()
  await request({op:'write',kind,name,project:clone(project)})
  return library(kind)
 })
 if(kind==='recent'){
  const input=q('#recent9Find',pane)
  input.oninput=()=>{const key=input.value.trim().toLocaleLowerCase('tr-TR');for(const row of qa('.docRow',pane))row.hidden=!row.textContent.toLocaleLowerCase('tr-TR').includes(key)}
 }
}
async function settings(){
 await request({op:'list'})
 const list=Object.keys(title).map(k=>{
  const items=rows(k),total=items.reduce((sum,x)=>sum+x.size,0)
  return '<div class="docRow"><span>'+title[k]+'<small>'+items.length+' kayıt'+(total?' · '+labelSize(total):'')+'</small></span>'+ctl(k,'Yönet','secondary')+'</div>'
 }).join('')
 popup('Kayıt ayarları','<label class="docToggle"><input type="checkbox" name="remember" '+(prefs.remember?'checked':'')+'>Son 32 disk yolunu ve 8 yerel kopyayı hatırla</label>'+
  '<label>Otomatik kurtarma · toplam yedek sayısı<select name="backups">'+Array.from({length:11},(_,n)=>'<option value="'+n+'" '+(n===prefs.backups?'selected':'')+'>'+(n||'Kapalı')+'</option>').join('')+'</select></label>'+
  '<small>Onaylanan değişiklikler bu bilgisayardaki .eksen klasöründe tutulur. Her grup en fazla 64 MB. Kapatmak eski kayıtları silmez.</small>'+
  '<div class="docSub"><strong>Yerel kayıtlar</strong></div>'+list+actions('Uygula'),library,async(_,f)=>{
   const n=+f.elements.backups.value
   if(n&&n<rows('recovery').length&&!confirm('Yalnızca en yeni '+n+' yedek kalacak. Devam edilsin mi?'))return
   await request({op:'settings',remember:f.elements.remember.checked,backups:n})
   dismiss();changed();msg('Kayıt ayarları güncellendi.')
  })
}
// ZIP store format, Unicode filenames. Project and BREP bytes never leave the browser.
const crcTable=Uint32Array.from({length:256},(_,x)=>{
 for(let i=0;i<8;i++)x=x&1?0xedb88320^(x>>>1):x>>>1
 return x>>>0
})
function zip(files){
 const encoder=new TextEncoder(),chunks=[],dir=[]
 let offset=0,length=0
 const now=new Date(),time=now.getHours()*2048+now.getMinutes()*32+(now.getSeconds()>>1)
 const day=(now.getFullYear()-1980)*512+(now.getMonth()+1)*32+now.getDate()
 for(const [path,raw] of files){
  const name=encoder.encode(path),bytes=raw instanceof Uint8Array?raw:encoder.encode(raw)
  if(offset+bytes.length>128*MB)throw Error('Paket 128 MB sınırını aşıyor. Belgeleri ayrı kaydet.')
  let crc=0xffffffff
  for(let i=0;i<bytes.length;i++)crc=(crc>>>8)^crcTable[(crc^bytes[i])&255]
  const head=new DataView(new ArrayBuffer(30)),central=new DataView(new ArrayBuffer(46))
  for(const d of [head,central]){
   const k=d===head?0:2
   d.setUint32(0,k?0x02014b50:0x04034b50,true)
   d.setUint16(4,20,true);d.setUint16(4+k,20,true);d.setUint16(6+k,2048,true)
   d.setUint16(10+k,time,true);d.setUint16(12+k,day,true);d.setUint32(14+k,crc^0xffffffff,true)
   d.setUint32(18+k,bytes.length,true);d.setUint32(22+k,bytes.length,true);d.setUint16(26+k,name.length,true)
  }
  central.setUint32(42,offset,true);chunks.push(head,name,bytes);dir.push(central,name)
  offset+=30+name.length+bytes.length;length+=46+name.length
 }
 const end=new DataView(new ArrayBuffer(22));end.setUint32(0,0x06054b50,true)
 end.setUint16(8,files.length,true);end.setUint16(10,files.length,true)
 end.setUint32(12,length,true);end.setUint32(16,offset,true)
 return new Blob([...chunks,...dir,end],{type:'application/zip'})
}
const filename=(i,n)=>String(i+1).padStart(2,'0')+'_'+cleanName(n).replace(/^[. ]+|[. ]+$/g,'')
async function sourceDialog9(){
 const start=project
 const more=PackLinks9.properties(start).links9||[]
 const markup='<div class="docSub"><strong>Bağlı dosyalar</strong>'+ctl('attach','Dosya ekle','secondary','plus')+'</div>'+
  '<input id="packAttach9" hidden type="file" multiple accept=".eksen,.json,.stp,.step,.igs,.iges,.stl,.brp,.brep,.dxf,.pdf,.png,.csv"><div id="packLinked9"></div>'+
  '<small>Çizimler ve ek dosyalar içeriklerine göre eşleştirilir. Bileşenlerin kendi kaynakları paketleme sırasında ayrıca toplanır.</small>'+actions('Uygula')
 const f=popup('Paket kaynakları',markup,(id,form,b)=>{
  if(id==='attach')return input.click()
  if(id.startsWith('unlink-')){more.splice(+id.split('-')[1],1);show()}
 },()=>{
  if(start!==project)throw Error('Belge değişti. Tekrar aç.')
  const clean=PackLinks9.properties({links9:more})
  if(!same(more,start.links9||[])){
   checkSize(JSON.stringify({...project,...clean}))
   historyBack.push(clone(project));if(historyBack.length>60)historyBack.shift()
   historyNext=[];dirty=true
   delete project.links9;Object.assign(project,clean);render()
  }
  dismiss()
 })
 const input=q('#packAttach9',f)
 function show(){
  q('#packLinked9',f).innerHTML=more.map((x,i)=>'<div class="docRow"><span>'+esc(x.name)+'<small>'+labelSize(x.size)+' · '+x.sha256.slice(0,12)+'</small></span>'+ctl('unlink-'+i,'Kaldır')+'</div>').join('')||'<div class="docEmpty">Belge eki yok.</div>'
 }
 input.onchange=async()=>{
  const error=q('.err',f)
  error.textContent='';f.inert=true
  try{
   for(const file of Array.from(input.files)){
    const item=await PackLinks9.capture(file)
    if(!more.some(x=>x.sha256===item.sha256&&x.name===item.name))more.push(item)
   }
  }catch(e){error.textContent=errorText(e)}
  finally{input.value='';show();f.inert=false}
 }
 show()
}
async function pack(){
 const start=project
 if(!PackLinks9.collect(project).length)return archive9({records:[],files:[]})
 const form=popup('Paketle · Bağımlılıklar','<div id="packState9" role="status"></div><div id="packRefs9"></div>'+
  '<input id="packFiles9" type="file" multiple hidden><input id="packFolder9" type="file" multiple webkitdirectory hidden>'+
  '<div class="docActions">'+ctl('files','Dosya seç','secondary')+ctl('folder','Klasörde ara','secondary')+'</div>'+
  '<small>Her kaynağın içeriği SHA-256 ile doğrulanır. Farklı sürümdeki dosyalar eksik sayılır. Paket, etkin parçayı ve varyantları da içerir.</small>'+actions('ZIP oluştur'),
  id=>q(id==='folder'?'#packFolder9':'#packFiles9',form).click(),()=>{
   if(!state||state.missing.length||start!==project)throw Error('Paket içeriğini tekrar denetle.')
   archive9(state);dismiss()
  })
 const submit=q('button[type=submit]',form),err=q('.err',form)
 let state=null
 async function check(files){
  state=null;form.inert=true;submit.disabled=true;err.textContent=''
  const summary=q('#packState9',form)
  summary.textContent='Kaynaklar aranıyor…'
  try{
   state=await PackLinks9.resolve(start,files)
   if(!form.isConnected)return
   const n=state.missing.length
   summary.textContent=state.records.length+' kaynak · '+(n?n+' eksik':'Tümü doğrulandı')
   q('#packRefs9',form).innerHTML=state.records.map(r=>'<div class="docRow"><span>'+esc(r.name)+'<small>'+esc(r.owners.join(' / '))+' · '+labelSize(r.size)+' · '+r.sha256.slice(0,12)+'</small></span><strong class="'+(r.path?'ok9':'miss9')+'">'+(r.path?'Hazır':'Eksik')+'</strong></div>').join('')
   submit.disabled=!!n
  }catch(e){err.textContent=errorText(e);summary.textContent='Paket oluşturulamadı.'}
  finally{form.inert=false}
 }
 for(const input of qa('input[type=file]',form))input.onchange=()=>{const files=Array.from(input.files);input.value='';check(files)}
 await check([])
}
function archive9(linked){
 const text=JSON.stringify(project)
 checkSize(text)
 const files=[[filename(0,project.name)+'.eksen',text]]
 const info={project:project.name,metadata:project.metadata,items:[]}
 const add=(p,folder)=>{
  const members=p.model.components||[p]
  members.forEach((c,i)=>{
   const path=folder+'/'+filename(i,c.name)
   const item={name:c.name,variant:p.variant||p.name,position:c.position,rotation:c.rotation,mate:c.mate}
   if(p.model.components){
    item.file=path+'.eksen'
    files.push([item.file,JSON.stringify({version:project.version,name:c.name,model:c.model,...partCam(c,c.model)})])
   }
   if(typeof c.model?.exchange?.brep==='string'){
    item.brep=path+'.brep'
    files.push([item.brep,c.model.exchange.brep])
   }
   info.items.push(item)
  })
 }
 add(project,'Etkin')
 ;(project.variants||[]).forEach((p,i)=>add(p,'Varyantlar/'+filename(i,p.name)))
 info.sources=linked.records
 files.push(...linked.files)
 files.push(['icerik.json',JSON.stringify(info,null,2)])
 download(zip(files),'_paket.zip')
}
async function saveAll(){
 if(waiting||switching)return
 const copies=[],changes=[]
 const sources=sources30()
 busy(true)
 try{
  for(const t of tabs){
   let text=t===active?JSON.stringify(project):t.text
   if(t!==active&&t.kind26==='assembly'&&window.Linked30){
    const plan=await Linked30.prepare(JSON.parse(text),sources)
    if(plan.next){text=JSON.stringify(plan.next);changes.push({t,plan,text})}
   }
   checkSize(text);copies.push(text)
  }
 }catch(e){throw Error('Tümünü kaydet tamamlanamadı. Bağlı montajı kontrol et. '+errorText(e))}
 finally{busy(false)}
 const files=copies.map((text,i)=>[filename(i,tabs[i]===active?project.name:tabs[i].name)+'.eksen',text])
 download(zip(files),'_belgeler.zip')
 for(const {t,plan,text} of changes){Linked30.record(t.back,plan);t.next=[];t.text=text}
 tabs.forEach((t,i)=>{t.dirty=false;t.base=copies[i];retire(t)})
 dirty=false;nameBar();remember(project);dismiss()
 msg(tabs.length+' sekme ZIP olarak indiriliyor.')
}
async function command(a){
 if(waiting||switching||!started)return
 if(componentSession)return msg('Önce montaja dön.')
 if(notReady())return msg('Önce mevcut işlemi onayla veya Esc ile vazgeç.')
 const id=a.slice(4)
 if(id.startsWith('tab-')){
  const t=tabs[+id.slice(4)]
  if(t&&t!==active)return switchTo(t)
  return
 }
 if(Object.hasOwn(title,id))return library(id)
 if(id==='reload')return reload9()
 if(id==='close')return closeTabs(tabs.indexOf(active))
 if(id==='closeall')return closeTabs('all')
 if(id==='disk')return diskOpen9()
 if(id==='info')return info()
 if(id==='new')return newSketchTab()
 if(id==='presets')return newTab()
 if(id==='tabs')return manage()
 if(id==='settings')return settings()
 if(id==='system')return System9.edit()
 if(id==='copy'||id==='saveas')return saveName(id==='copy')
 if(id==='saveall')return saveAll()
 if(id==='sources')return sourceDialog9()
 if(id==='where')return Where9.open(tabs.filter(x=>x!==active),active.origin9)
 if(id==='zip')return pack()
}
// Inspect metadata without repeatedly parsing large snapshots during viewport events.
function sources30(){
 return tabs.flatMap(t=>{
  const live=t===active
  const key=live?project?.documentId30:t.doc30
  if(!key||live&&componentSession)return []
  return [{id:t.id,key,name:live?project.name:t.name,variant:live?cleanName(project.variant||'Ana'):t.variant30,
    blank:live?!!project.model.sketchOnly:t.blank26,project:()=>live?project:JSON.parse(t.text)}]
 })
}
function partTabs(includeAssembly=false){
 return tabs.filter(t=>t!==active&&t.text).map(t=>JSON.parse(t.text)).filter(p=>p.model&&(includeAssembly||!p.model.components)&&!p.model.sketchOnly)
}
function workspaces26(){
 return tabs.map(t=>t===active?
  {id:t.id,name:project.name,kind:project.model.components?'assembly':'part',blank:!!project.model.sketchOnly,active:true,order:order26+1}:
  {id:t.id,name:t.name,kind:t.kind26,blank:t.blank26,active:false,order:t.order26}
 ).sort((a,b)=>b.order-a.order)
}
function source26(id){
 const t=tabs.find(x=>x.id===id)
 if(!t)throw Error('Belge kapatıldı.')
 return {project:t===active?project:JSON.parse(t.text),original:t.origin9}
}
function activate26(id){
 const t=tabs.find(x=>x.id===id)
 if(!t)throw Error('Belge kapatıldı.')
 return t===active||switchTo(t)
}
return {sources30,workspaces26,source26,activate26,open26:(p,loaded)=>switchTo(tab(),p,false,false,loaded),partTabs,issues9:()=>active?(active.issues9??=[]):[],tools,zip,home9,effective,variantChange9,original9:()=>active?.origin9,command,properties,init,opened,saved:()=>opened(),resetSource,changed,tabId:()=>active?.id,newPart:(p,loaded=null)=>switchTo(tab(),p,true,false,loaded)}
})()
