'use strict'
function renderSpecial(){
 if(Ribbon9.custom(ribbonPage))return Ribbon9.show()
 const group={doc:window.Documents,view:window.Display,history:window.HistoryTools,production:Production,analysis:Analysis8}[ribbonPage]
 if(!group)return false
 $('tools').innerHTML=startBar()+group.tools()
 return true
}
function switchSpecial(tab){
 if(mode==='assembly'&&tab==='tab-history')return
 if(mode==='cam')goDesign()
 ribbonPage=tab.slice(4)
 syncDesktop()
 renderSpecial()
 $('tools').scrollLeft=0
}
for(const key of ['tools','modes']){
 const bar=document.getElementById(key)
 bar.addEventListener('wheel',e=>{
  if(e.ctrlKey||e.shiftKey||Math.abs(e.deltaX)>Math.abs(e.deltaY)||bar.scrollWidth<=bar.clientWidth)return
  e.preventDefault()
  bar.scrollLeft+=Math.sign(e.deltaY)*Math.max(Math.abs(e.deltaY),80)
 },{passive:false})
}
const InputTools=(()=>{
 const keys=['1','2','3','4','5','6','↑','→','↓','←','↗','↘','↙','↖']
 const chosen={}
 const fixed=keys.slice(0,6)
 const isKey=k=>/^(?:Ctrl\+)?(?:Alt\+)?(?:Shift\+)?(?:[A-Z0-9ÇĞİÖŞÜ]|F(?:[1-9]|1[0-2]))$/.test(k)
 const clash=k=>['S','D','F','F1','F2','F5','F6','F11','F12','Alt+F4','Alt+D','Ctrl+Shift+M','Ctrl+Shift+I','Ctrl+Shift+J','Ctrl+Shift+C','Ctrl+Shift+T','Ctrl+Shift+N','Ctrl+Shift+W','Ctrl+Shift+Delete'].includes(k)||/^Ctrl\+(?:Alt\+)?(?:Shift\+)?(?:[0-9BCNOSVYZ]|F[45])$/.test(k)||/^Ctrl\+[ADFHJLPQRTUWX]$/.test(k)
 function chord(e){
  if(e.isComposing||e.metaKey||e.getModifierState?.('AltGraph'))return ''
  let k=e.key.toUpperCase()
  if(/^Digit[0-9]$/.test(e.code))k=e.code[5]
  if(k==='İ'&&e.code==='KeyI')k='I'
  return (e.ctrlKey?'Ctrl+':'')+(e.altKey?'Alt+':'')+(e.shiftKey?'Shift+':'')+k
 }
 let shortcuts=Object.create(null)
 function setKeys(values){
  shortcuts=Object.assign(Object.create(null),values)
  for(const k of fixed)chosen[k]=shortcuts[k]?[shortcuts[k],'',shortcuts[k]]:null
 }
 async function load(){
  try{setMouse((await api('prefs9',{op:'get',group:'mouse'})).value)}
  catch{msg('Fare hareketleri okunamadı.',true)}
  try{setKeys((await api('prefs9',{op:'get',group:'keys'})).value)}
  catch{msg('Kısayollar okunamadı.',true)}
 }
 function onKey(e){
  const k=chord(e)
  if(!k||!Object.hasOwn(shortcuts,k))return false
  if(!e.repeat)invoke(shortcuts[k])
  return true
 }
 function editKeys(form,choices){
  const extra=new Map(Object.entries(shortcuts).filter(([k])=>!fixed.includes(k)))
  const titles=new Map(choices.map(([id,,label])=>[id,label]))
  const area=document.createElement('section')
  area.id='keys9'
  area.innerHTML='<div class="keyLine9"><input autocomplete="off" id="combo9" type="text" aria-label="Kısayol tuşları" readonly placeholder="Buraya tıkla ve tuşlara bas"><select id="comboCmd9" aria-label="Kısayol komutu">'+choices.map(([id,,title])=>'<option value="'+esc(id)+'">'+esc(title)+'</option>').join('')+'</select><button type="button" id="addCombo9">Ata</button></div><div id="comboError9" role="alert"></div><div id="comboList9"></div>'
  q('.fields',form).after(area)
  const field=$('combo9'),err=$('comboError9')
  const line=()=>{ $('comboList9').innerHTML=[...extra].map(([k,v])=>'<div><kbd>'+esc(k)+'</kbd> '+esc(titles.get(v)||v+' (pasif)')+'<button type="button" data-drop9="'+esc(k)+'" aria-label="'+esc(k)+' kaldır">Kaldır</button></div>').join('') }
  field.onkeydown=e=>{
   if(['Tab','Escape'].includes(e.key))return
   e.preventDefault();e.stopPropagation()
   if(['Control','Alt','Shift','Meta'].includes(e.key))return
   const k=chord(e)
   field.value=k
   err.textContent=problem(k)
  }
  function problem(k){
   if(!isKey(k))return 'Bir harf, rakam veya işlev tuşu seç. Ctrl, Alt ve Shift kullanabilirsin.'
   if(clash(k))return 'Bu tuş birleşimi ayrılmış. Başka bir kısayol seç.'
   if(fixed.includes(k))return 'Bu tuşu yukarıdaki listeden düzenle.'
   if(extra.has(k))return 'Bu kısayol zaten atanmış. Önce listeden kaldır.'
   return ''
  }
  $('addCombo9').onclick=()=>{
   const k=field.value
   err.textContent=problem(k)
   if(err.textContent)return
   extra.set(k,$('comboCmd9').value);field.value='';line()
  }
  $('comboList9').onclick=e=>{
   const b=e.target.closest('[data-drop9]')
   if(!b)return
   extra.delete(b.dataset.drop9);err.textContent='';line()
  }
  line()
  return {
   read(){const values=Object.fromEntries(extra);fixed.forEach((k,i)=>{const id=$('keyBind'+i).value;if(id)values[k]=id});return values},
   reset(){extra.clear();field.value='';err.textContent='';line()}
  }
 }
 const excluded=['save','open','new','discard-part','component-copy','component-delete','reset','undo','redo','play','nc','vis-png','add-part','assembly','design','cam','component-edit','samples','explode','delete']
 const menu=()=>commandRows().filter(([id])=>!excluded.includes(id)&&!/^(doc-|hist-(up|down|toggle|tail|restore)|exp-|tab-)/.test(id))
 const button=id=>q('#modes [data-do="'+id+'"]')
 function edit(){
  const choices=menu().sort((a,b)=>a[2].localeCompare(b[2],'tr'))
  const names=keys.map((k,i)=>{
   const old=chosen[k]
   const other=old&&!choices.some(x=>x[0]===old[0])?'<option value="'+esc(old[0])+'" selected>'+esc(old[2])+' (pasif)</option>':''
   return '<label class="bind"><kbd>'+k+'</kbd><select id="keyBind'+i+'"><option value="">Atanmamış</option>'+other+
    choices.map(([a,ic,name])=>'<option value="'+esc(a)+'" '+(a===old?.[0]?'selected':'')+'>'+esc(name)+'</option>').join('')+'</select></label>'
  })
  modal('Sekmeler ve kısayollar','<form id="bindings"><h3>Görünür sekmeler</h3><div class="tabChoices">'+
    '</div>'+
    '<h3>Klavye</h3><div class="fields">'+names.slice(0,6).join('')+'</div>'+
    '<h3>Fare hareketleri</h3><div class="gestureCfg9"><label>Sürükle<select id="gestureMode9"><option value="shift">Shift + sağ tuş</option><option value="alt">Alt + sağ tuş</option><option value="off">Kapalı</option></select></label><label>Yön sayısı<select id="gestureCount9"><option value="4">4</option><option value="8">8</option></select></label><label>En az mesafe (px)<input id="gestureMin9" type="number" min="16" max="120" required></label></div><div class="fields">'+names.slice(6).join('')+'</div>'+
    '<p>Arayüz ve kısayol ayarları bilgisayarda saklanır.</p><div class="actions"><button type="button" id="resetBinds">Sıfırla</button><button class="primary">Uygula</button></div></form>')
  const f=$('bindings')
  const tabs9=Ribbon9.editor(f),keyEditor=editKeys(f,choices),mouseEdit=mouseEditor()
  $('resetBinds').onclick=()=>{tabs9.reset();keyEditor.reset();mouseEdit.reset();qa('.bind select',f).forEach(x=>x.value='')}
  f.onsubmit=async e=>{
   e.preventDefault()
   const assigned=keyEditor.read(),gestures=mouseEdit.read()
   try{f.inert=true;await tabs9.save({keys:assigned,mouse:gestures});setKeys(assigned);setMouse(gestures)}catch(e){$('tabError9').textContent=errorText(e);$('tabError9').scrollIntoView({block:'center'});return}finally{f.inert=false}
   keys.forEach((k,i)=>{
    const value=$('keyBind'+i).value
    chosen[k]=choices.find(row=>row[0]===value)||(value?chosen[k]:undefined)
   })
   $('modal').close()
   if(q('#modes .active[hidden]')&&!button('tab-doc').hidden)switchSpecial('tab-doc')
  }
 }
 function key(k){
  const row=chosen[k]
  if(!row)return false
  return invoke(row[0])
 }
 function invoke(id){
  const row=menu().find(x=>x[0]===id)
  if(!row){msg('Komut bu seçim için kullanılamıyor.');return true}
  const el=q('[data-do="'+row[0]+'"]')||document.createElement('button')
  command(row[0],el).catch(e=>msg(errorText(e),true))
  return true
 }
 const arrows=keys.slice(6)
 const initMouse=()=>({mode:'shift',count:4,min:32,map:{}})
 let mouse=initMouse()
 function setMouse(values){
  mouse=values
  for(const k of arrows)chosen[k]=values.map[k]?[values.map[k],'',values.map[k]]:null
 }
 function mouseEditor(){
  const count=$('gestureCount9'),min=$('gestureMin9'),mode=$('gestureMode9')
  function show(){
   for(let i=10;i<=13;i++)$('keyBind'+i).closest('label').hidden=count.value==='4'
  }
  function fill(x){count.value=x.count;mode.value=x.mode;min.value=x.min;show()}
  count.onchange=show
  fill(mouse)
  return {reset(){fill(initMouse())},read(){
   const map={}
   arrows.forEach((k,i)=>{const v=$('keyBind'+(6+i)).value;if(v)map[k]=v})
   return {mode:mode.value,count:Number(count.value),min:Number(min.value),map}
  }}
 }
 const target=document.getElementById('view')
 let gesture=null
 const preview=document.createElement('div')
 preview.id='gesturePreview9';preview.hidden=true
 document.body.appendChild(preview)
 const direction=e=>{
  const x=e.clientX-gesture.x,y=e.clientY-gesture.y
  const ring=gesture.ring
  return Math.hypot(x,y)<mouse.min?'':ring[(Math.round(Math.atan2(y,x)*ring.length/(2*Math.PI))+ring.length)%ring.length]
 }
 function highlight(k){
  for(const n of preview.querySelectorAll('span'))n.classList.toggle('sel',n.dataset.key===k)
  preview.querySelector('strong').textContent=k?(gesture.labels.get(mouse.map[k])||(mouse.map[k]?'Pasif':'Atanmamış')):'Esc · İptal'
  gesture.last=k
 }
 function stopMouse(){
  if(!gesture)return
  const id=gesture.pid
  gesture=null;preview.hidden=true
  if(target.hasPointerCapture(id))target.releasePointerCapture(id)
 }
 document.addEventListener('keydown',e=>{
  if(!gesture)return
  if(e.key==='Escape'){e.preventDefault();stopMouse()}
  e.stopImmediatePropagation()
 },true)
 window.addEventListener('blur',stopMouse)
 target.addEventListener('pointerdown',e=>{
  if(e.button!==2||mouse.mode==='off'||e.ctrlKey||e.metaKey||waiting||!project||gesture||q('dialog[open]'))return
  if(mouse.mode==='shift'?(!e.shiftKey||e.altKey):(!e.altKey||e.shiftKey))return
  const ring=mouse.count===4?'→↓←↑':'→↘↓↙←↖↑↗'
  if(!Array.from(ring).some(k=>mouse.map[k]))return
  e.stopImmediatePropagation();e.preventDefault()
  target.setPointerCapture(e.pointerId)
  const labels=new Map(menu().map(([id,,name])=>[id,name]))
  gesture={x:e.clientX,y:e.clientY,pid:e.pointerId,ring,labels}
  preview.replaceChildren(document.createElement('strong'))
  Array.from(ring).forEach((k,i)=>{
   const b=document.createElement('span'),a=i*2*Math.PI/ring.length
   b.dataset.key=k;b.textContent=k;b.classList.toggle('set',labels.has(mouse.map[k]))
   b.style.left=50+39*Math.cos(a)+'%';b.style.top=50+39*Math.sin(a)+'%'
   preview.appendChild(b)
  })
  preview.style.left=Math.max(90,Math.min(innerWidth-90,gesture.x))+'px'
  preview.style.top=Math.max(90,Math.min(innerHeight-90,gesture.y))+'px'
  highlight('');preview.hidden=false
 },true)
 for(const evt of ['pointermove','pointerup','pointercancel','lostpointercapture'])target.addEventListener(evt,e=>{
  if(gesture?.pid!==e.pointerId)return
  e.stopImmediatePropagation()
  const k=direction(e)
  if(evt==='pointermove'){
   if(gesture.last!==k)highlight(k)
   return
  }
  stopMouse()
  if(k&&evt==='pointerup'&&e.button===2&&!waiting&&project&&!q('dialog[open]'))key(k)
 },true)
 return {edit,key,load,onKey}
})()
const Production={
 tools(){
  const locked=mode==='assembly'
  const tool=(id,icon,name,disable=false)=>btn(id,icon,name,'',name.replace('<br>',' '),disable)
  if(model().sketchOnly)return tool('sheet','layer','Sac levha')+tool('member','box','Profil')+'<b></b>'+Loft.tools()+tool('sketch','sketch','Yeni eskiz')
  return tool('sheet','layer','Sac levha',locked)+tool(model().member?'member-edit':'member','box','Profil',locked)+
    tool('framebuilder','assembly','Profil şase',!!componentSession)+tool('routing','routeIcon','Güzergâh')+
    '<b></b>'+tool('dxf-import','sketch','DXF profili',!!componentSession)+tool('print-3d','box','3B baskı')+
    tool('mold','box','Kalıp',locked||!!componentSession)+tool('bodies','cube','Gövde<br>işlemleri',!!componentSession)+'<b></b>'+
    tool('orient','plane','Bağlama<br>yönü',locked||!!componentSession)+tool('dfm','check','Üretilebilirlik',!AutoCam36.available())+tool('quality','check','Kalite<br>kontrol',locked)+tool('costs','tree','Maliyet')+
    tool('materials','palette','Malzeme')+tool('jobs','tree','İşlem planı',!AutoCam36.available())
 }
}

Object.assign(studioIcons,{
 thread8:'M6 5l2-2h8l2 2v13l-3 3H9l-3-3V5M4 8l16-3M4 12l16-3M4 16l16-3M5 20l14-3',
 beam8:'M2 9h20M12 2v5l-2-2m2 2 2-2M2 10q10 8 20 0M2 19l3-5 3 5zM16 19l3-5 3 5z',
 electrical8:'M2 6h4m12 0h4V18h-4M6 18H2V6m4-3h12v6H6zM6 15h12v6H6zM10 6h4m-2-2v4',
 pmi8:'M3 5v14m18-14v14M3 9h18M6 6 3 9l3 3m12-6 3 3-3 3M9 16h6v5H9z',
 publish8:'M2 4h20v13H2zM10 8l5 3-5 3zM12 17v4M8 21h8',
 vault8:'M4 5h16v15H4zM7 5V2h10v3M7 9h10M7 13h6M7 17h4m5-2 2 2 3-4'
})
const Analysis8={
 tools(){
  return btn('fea8','beam8','Kiriş analizi','','Kiriş analizi',!!componentSession)+btn('pmi8','pmi8','Tolerans<br>ve PMI','','Tolerans ve PMI',!!componentSession)+
    btn('electrical8','electrical8','Elektrik','','Elektrik',!!componentSession)+'<b></b>'+btn('publish8','publish8','Sunum','','Sunum',!!componentSession)+btn('vault8','vault8','Proje<br>kasası','','Proje kasası',!!componentSession)+'<b></b>'+
    btn('dfm','check','Üretilebilirlik','','',!AutoCam36.available())+btn('mass','info','Kütle<br>özellikleri')+btn('quality','measure','Kalite kontrol','','',mode==='assembly')+
    (mode==='assembly'?btn('asm-motion7','play','Hareket etüdü'):btn('section','cut','Kesit'))
 }
}
