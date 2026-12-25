
'use strict';
const $=id=>document.getElementById(id), q=(s,root=document)=>root.querySelector(s), qa=(s,root=document)=>[...root.querySelectorAll(s)]
const icons={...studioIcons,...desktopIcons,
  edit:'M4 16 16 4l4 4-12 12-5 1zM14 6l4 4',
  open:'M2 18V5h7l2 3h10v4M2 19l3-8h17l-3 8z',
  save:'M4 3h13l4 4v14H3V3z M8 3v6h8V3M7 21v-8h10v8',
  cube:'M12 2 22 7.5v10L12 23 2 17.5v-10zM2 7.5 12 13l10-5.5M12 13v10',
  cam:'M8 2h8v7l-2 2H10L8 9z M10 11v7h4v-7M10 14l4-2m-4 5 4-2M3 17v4h18v-4',
  out:'M5 14v6h14v-6M12 15V3M7 8l5-5 5 5', down:'m6 9 6 6 6-6',
  undo:'M9 5 3 11l6 6M3 11h11q7 0 7 8',redo:'M15 5l6 6-6 6M21 11H10q-7 0-7 8',
  plus:'M12 5v14M5 12h14',minus:'M5 12h14',close:'M6 6l12 12M18 6 6 18',
  fit:'M3 9V3h6M15 3h6v6M3 15v6h6M15 21h6v-6M8 8h8v8H8z',
  grid:'M4 3v18M12 3v18M20 3v18M2 5h20M2 12h20M2 19h20',
  wire:'M12 2 22 7v10l-10 5-10-5V7zM2 7l10 5 10-5M2 17l10-5 10 5M12 2v20',
  measure:'M3 7v10M21 7v10M3 12h18M7 9l-3 3 3 3M17 9l3 3-3 3',
  hole:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  pocket:'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2zM9 8h6q2 0 2 2v4q0 2-2 2H9q-2 0-2-2v-4q0-2 2-2z',
  box:'M2 10 14 4l8 4-12 6zM2 10v6l8 4 12-6V8M10 14v6',
  disc:'M3 7a9 4 0 1 1 18 0 9 4 0 1 1-18 0 M3 7v10a9 4 0 0 0 18 0V7',
  tree:'M3 3h6v5H3zM6 8v11h7M6 13h7M13 10h8v5h-8zM13 17h8v5h-8z',
  sliders:'M3 6h7m4 0h7M3 12h12m4 0h2M3 18h3m4 0h11M10 4h4v4h-4zM15 10h4v4h-4zM6 16h4v4H6z',
  pattern:'M10 4a2 2 0 1 1 4 0 2 2 0 1 1-4 0M10 20a2 2 0 1 1 4 0 2 2 0 1 1-4 0M2 12a2 2 0 1 1 4 0 2 2 0 1 1-4 0M18 12a2 2 0 1 1 4 0 2 2 0 1 1-4 0M5 7 7 5m10 0 2 2M5 17l2 2m10 0 2-2M12 10v4m-2-2h4',
  new:'M5 3h9l5 5v13H5zM14 3v6h5M9 14h6m-3-3v6',
  copy:'M3 15V3h12v4M8 8h13v13H8z',trash:'M3 6h18M9 6V3h6v3m3 0-1 15H7L6 6m4 4v7m4-7v7',
  check:'M4 12l5 5L20 6',play:'M7 4v16l13-8z',pause:'M8 5v14M16 5v14',reset:'M5 5v14M19 5 8 12l11 7z',
  code:'M8 6l-6 6 6 6m8-12 6 6-6 6M14 3l-4 18',
  profile:'M8 7h8v10H8z M3 10V6q0-4 4-4h10q4 0 4 4v12q0 4-4 4H7q-4 0-4-4v-3M3 10 1 8m2 2 2-2',
  samples:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  point:'M12 2v5M2 12h5M12 22v-5M22 12h-5M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M11 12h2',
  move:'M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3',
  layer:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  arrow:'M4 12h16m-6-6 6 6-6 6',
  info:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v6M12 7v.5',
  mark8:'M4 19 10 4h2l6 15M6 14h10M3 22h18M18 2l4 4m-4 0 4-4',
  eye:'M2 12q10-15 20 0-10 15-20 0M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0'
};
window.Icon35?.install(icons)
const svg=(n,action)=>window.Icon35?.render(n,action)||`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${icons[n]||icons.cube}"/></svg>`;
const I=(n,action)=>`<i data-i="${n}">${svg(n,action)}</i>`;
qa('i[data-i]').forEach(e=>e.innerHTML=svg(e.dataset.i))
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const btn=(action,ic,text='',cl='',title='',off=false)=>`<button type="button" class="${cl}" data-do="${action}" title="${esc(title||text||action)}" ${off?'disabled':''}>${ic?I(ic,action):''}${text}</button>`
const kv=(a,b)=>`<div class="kv"><span>${a}</span><strong>${b}</strong></div>`
const cleanName=s=>String(s||'Parça').replace(/[\x00-\x1f\\/:*?"<>|]/g,'').trim().slice(0,64)||'Parça'
const nice=n=>Number(n.toFixed(2)).toLocaleString('tr-TR')
const clone=o=>JSON.parse(JSON.stringify(o))
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const baseCam={op:'pocket',angle:90,nose:0,skin:0.5,tool:6,stepdown:2,stepover:40,safe:5,feed:600,plunge:150,rpm:10000,target:'all',allowance:0}
const ops={pocket:'Cep boşaltma',drill:'Delik delme',profile:'Dış kontur',face:'Alın frezeleme',spot:'Punta delme',millbore:'Delik frezeleme',seat:'Silindirik havşa',sink:'Konik havşa',engrave:'Yazı kazıma'}
const views={front:'Ön',back:'Arka',left:'Sol',right:'Sağ',top:'Üst',bottom:'Alt',iso:'İzometrik'}
let view,project,examples=[],mesh,mode='design',selected='stock',draft=null,viewName='iso',historyBack=[],historyNext=[],dirty=false
let plan=null,camSeq=0,camWork=null,waiting=false,lastNote,playState=null,activeTool='',firstPoint
const model=()=>project.model, features=()=>model().features||[], stock=()=>model().stock
const msg=(s,err=false,ms=System9.value.notice)=>{if(err&&s)Issues9.add(s);clearTimeout(lastNote);$('notice').hidden=!s;$('notice').className=err?'error':'';$('notice').textContent=s;lastNote=setTimeout(()=>$('notice').hidden=true,ms)}
function errorText(e){return e.message==='Failed to fetch'?'Yerel FreeCAD bağlantısı kesildi. Eksen’i yeniden başlatın.':e.message}
async function api(url,data,blob=false){
  data=AutoCam36.request(url,data)
  if(window.Blank44)data=Blank44.request(url,data)
  const r=await fetch(url,data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{});
  if(!r.ok){let info;try{info=await r.json()}catch{}throw Error(info?.error||'İşlem tamamlanamadı.')}
  return blob?r.blob():r.json();
}
function labelView(name){
  if(views[name])viewName=name
  $('viewName').innerHTML=I('cube')+esc(views[viewName])+I('down')
}
function face(name){view.setView(name);labelView(name)}
function nameBar(){$('projectName').textContent=project.name+(project.variant?' · '+project.variant:'')+(dirty?' •':'');document.title=project.name+' · Eksen 0.47.1 Beta';window.Documents?.changed()}
function busy(on){waiting=on;$('busy').hidden=!on;for(const id of ['left','right','tools']) $(id).inert=on}
function resetTool(){
 window.Move26?.cancel()
 window.Bend26?.clear()
 window.Manager9?.resetResult?.()
 window.Mate26?.clear()
 window.DirectDrag?.clear()
 window.InlineTools?.clear()
 window.SketchFeature?.clear()
 Area9.cancel();Select9.clear();Manager9.clear()
 endFinish();endSpread();resetPlane();window.Mates?.reset();window.Display?.cancel()
  view.onPoint=null;activeTool='';$('view').classList.remove('marking');firstPoint=null
  $('bottom').innerHTML='';draft=null;msg('')
}
function normalizedCam(c){
 const v={...baseCam}
 if(c&&typeof c.op==='string'&&Object.hasOwn(ops,c.op)){
   for(const k of Object.keys(v))if(typeof c[k]===typeof v[k])v[k]=c[k]
 }
 return Engrave8.read(v,c)
}
function partCam(p,m){
 const cam=normalizedCam(p.cam)
 if(!p.cam&&!m.features?.some(f=>f.type==='pocket'))cam.op='profile'
 const setups={}
 for(const op of Object.keys(ops)){
  if(p.setups?.[op]?.op===op)setups[op]=normalizedCam(p.setups[op])
 }
 setups[cam.op]=clone(cam)
 return {cam,setups,...window.Blank44?.properties(p),...window.Complex37?.properties(p),...PackLinks9.properties(p),...Sets9.properties(p),...Inspect.settings(p),...window.Costs?.properties(p),...window.Quality?.properties(p),...window.Audit?.properties(p),...window.Machining?.properties(p),...window.Studies?.properties(p),...window.Materials?.properties(p),...window.Jobs?.properties?.(p),...window.Display?.persistent(p),drawings:window.Drawing?.normalize?.(p.drawings),...(Number.isFinite(p.density)&&p.density>0&&p.density<=1e6?{density:p.density}:{})}
}
async function apply(p,sel='stock',fit=false,how='edit',propagate=false,loaded=null,tabResult=null){
 if(waiting)return false
 const showResult=mode==='design'&&how==='edit'&&window.Manager9?.finishing?.()
 busy(true)
 try{
  const m=loaded||await api('mesh',{model:p.model})
  const before30=new Map((how==='edit'&&project?.model.components||[]).map(c=>[c.id,c]))
  const original42=new Map((p.model.components||[]).map(c=>[c.id,c]))
  for(const c of m.model.components||[]){
   const original=original42.get(c.id)
   Object.assign(c,partCam(original,c.model))
   window.Linked30?.restore(c,original,before30.get(c.id),how)
   window.Sub42?.restore(c,original,m.model)
  }
  const variants=variantInfo(p)
  const partData=partCam(p,m.model)
  if(project&&how==='edit'&&(!same(model(),m.model)||!same(variants,variantInfo(project)))){historyBack.push(clone(project));if(historyBack.length>60)historyBack.shift();historyNext=[];dirty=true}
  if(how==='reset'){historyBack=[];historyNext=[];dirty=false}
  project={version:8,name:cleanName(p.name),model:m.model,...window.Linked30?.identity(p,how,project),...window.Sub42?.identity(p,how,project),...partData,...variants,...window.Documents?.properties(p),...window.Motion7?.properties(p,m.model),...window.FEA8?.properties?.(p,m.model),...window.Electrical8?.properties?.(p,m.model),...window.PMI8?.properties?.(p,m.model),...window.Publish8?.properties?.(p,m.model)}
  HistoryTools.remember(project.model)
  if(how==='reset'&&!componentSession)window.Documents?.resetSource()
  window.AutoCam36?.leave(false)
  ribbonPage='design';resetTool();mesh=m.mesh
  mode=model().components?'assembly':'design'
  selected=validateSelection(sel)
  if(showResult)Manager9.finished()
  // Restore before the first render so tab changes never mount a new editor
  // or trigger its initial preview for a previously dismissed feature.
  else if(how==='reset'&&tabResult&&tabResult.id===selected)Manager9.finished(tabResult.saved)
  clearPlan();view.setModel({...model(),features:features().filter(x=>!x.node?.off)},true);view.setMesh(mode==="assembly"&&model().hiddenParts?.length?Groups7.filtered(mesh):mesh,fit)
  if(how==='reset')face(model().sketchOnly?'top':'iso')
  window.Display?.restore(how)
  if(how==='reset'&&model().sketchOnly&&!model().draftSketches?.length){ribbonPage='sketch';face('top')}
  render();return true
 }catch(e){if(propagate)throw e;showError(errorText(e));return false}finally{busy(false)}
}
function showError(s){
 const el=$('formerr')
 if(el){Issues9.add(s);el.textContent=s;el.scrollIntoView({block:'nearest'})}
 else msg(s,true,6000)
}
function fields(items){
 return items.map(([n,label,v,unit='mm',cl=''])=>`<label class="field ${cl}">${label}<div class="num"><input type="number" step="any" required aria-label="${esc(label)}" name="${n}" value="${esc(v)}"/><span>${unit}</span></div></label>`).join('')
}
function values(form){
 let o={}
 for(let e of form.elements)if(e.name&&!e.disabled){
  o[e.name]=e.type==='checkbox'?e.checked:e.type==='number'?e.valueAsNumber:e.value
 }
 return o
}
function newId(){return 'f'+Math.random().toString(36).slice(2,12)}
function itemTitle(f){
 if(!f)return 'Gövde'
 const list=(mode==='cam'?camShape().features:features()).filter(x=>x.type===f.type)
 return (f.type==='hole'?'Delik ':'Cep ')+String(list.indexOf(f)+1).padStart(2,'0')
}
function summary(f){return f.type==='hole'?'Ø'+nice(f.d)+(f.sink?' · Ø'+nice(f.sink.d)+' × '+nice(f.sink.angle)+'°':f.steps?.map(s=>' · Ø'+nice(s.d)+' ↧'+nice(s.depth)).join('')||''):nice(f.w)+' × '+nice(f.h)}
function render(){
 window.Ghost26?.sync()
 window.Bend26?.clear()
 Manager9.clear()
 nameBar();document.body.dataset.mode=mode;queueMicrotask(()=>window.Studies?.monitor?.())
 syncDesktop()
 window.Blank44?.sync()
 view.highlight(mode==='cam'?null:selected)
 q('#modes [data-do=assembly] span').textContent=componentSession?'Montaja dön':mode==='assembly'?'Bileşenler':'Montaj'
 q('#modes [data-do=cam]').classList.toggle('limited', !AutoCam36.available())
 if(mode==='assembly'){renderAssembly();if(ribbonPage==='inspect')inspectRibbon();else renderSpecial();return}
 if(mode==='design'){tools();tree();editForm()}
 else if(window.Complex37?.active())Complex37.renderPanel()
 else if(AutoCam36.preview())AutoCam36.renderPreview()
 else {camTools();camLeft();camForm()}
}
function editForm(){
 if(window.InlineTools?.active())return
 if(window.SketchFeature?.active())return
 if(window.Manager9?.result?.())return
 if(edgeTool)return finishForm()
 if(!draft&&Draft13.get())return Draft13.form(Draft13.get())
 if(model().sketchOnly)return Draft13.blankForm()
 if(!draft&&mode==='design'&&getPlane())return facePanel(getPlane())
 if(!draft&&selected==='stock'&&model().member)return Member.form()
 if(!draft&&selected==='stock'&&model().sheet)return Sheet.form()
 if(!draft&&selected==='stock'&&model().exchange)return exchangePanel()
 if(!draft&&specialForm())return
 const s=stock(), item=features().find(f=>f.id===selected)
 const obj=draft||item||s
 const isStock=['rect','disc'].includes(obj.type),disc=obj.type==='disc',hole=obj.type==='hole',array=obj.type==='pattern'
 const title=isStock?'Ana gövde':array?'Dairesel dizi':draft?(hole?'Yeni delik':'Yeni cep'):itemTitle(obj)
 const body=isStock?`<div class="toggle">${btn('rect','box','Plaka',!disc?'active':'')}${btn('disc','disc','Disk',disc?'active':'')}</div>
 <div class="fields">${fields(disc?[['w','Çap',obj.w],['t','Kalınlık',obj.t]]:[['w','Genişlik',obj.w],['h','Yükseklik',obj.h],['t','Kalınlık',obj.t],['r','Köşe yarıçapı',obj.r]])}</div>`:
 `<div class="fields">${fields([['x','Merkez X',obj.x],['y','Merkez Y',obj.y]])}
 ${array?fields([['count','Adet',obj.count,''],['pitch','Dizi çapı',obj.pitch],['d','Delik çapı',obj.d],['angle','Başlangıç',obj.angle,'°']]):hole?fields([['d','Çap',obj.d,'mm','full']]):fields([['w','Genişlik',obj.w],['h','Yükseklik',obj.h],['r','Köşe yarıçapı',obj.r,'mm','full']])}
 <label class="check full"><input type="checkbox" name="through" ${obj.through?'checked':''}>Boydan boya</label>
 ${fields([['depth','Derinlik',obj.through?Math.max(.1,Math.round(s.t*.5*100)/100):obj.depth,'mm','full']])}</div>`
 $('right').innerHTML=`<h2>${I('sliders')} Özellikler</h2><div class="topcard">${I(isStock?(disc?'disc':'box'):obj.type)}<div><b>${title}</b><small>${isStock?'Katı model':array?'Delik dizisi':'Malzeme kaldırma'}</small></div></div>
 <form class="pane" id="editor"><h3>${isStock?'Geometri':'Konum ve ölçüler'}</h3>${body}
 <div id="formerr" class="err"></div>
 <div class="actions">${!draft&&item?btn('delete','trash','','danger','Sil (Delete)')+btn('duplicate','copy','','','Kopyala'):''}
 <button type="submit" class="primary">${I('check')}${draft&&!isStock?'Ekle':'Uygula'}</button></div></form>
 ${isStock?`<div class="pane"><h3>Referans</h3>${kv('XY sıfırı','Parça merkezi')}${kv('Z sıfırı','Bitmiş üst yüz')}${kv('Alt yüzey','−'+nice(s.t)+' mm')}</div>`:''}`
 const form=$('editor')
 if(!draft||isStock)window.Equations?.decorate(form,isStock?'stock':item?.id)
 form.oninput=()=>{form.dataset.changed='true';$('formerr').textContent=''}
 if(!isStock){
   const tog=()=>{form.elements.depth.disabled=form.elements.through.checked;form.elements.depth.closest('label').hidden=form.elements.through.checked}
   form.elements.through.onchange=tog;tog()
 }
 Manager9.bind(form,()=>{
  const v=values(form),p=clone(project); let id=selected
  const addCut=f=>{
   const last=p.model.features.at(-1)?.after9
   if(last)f.after9=(p.model.operations?.length||0)+(p.model.finishing?.length||0)
   p.model.features.push(f)
  }
  if(isStock){p.model.stock={...v,type:obj.type};id='stock'}
  else if(array){
    if(!Number.isInteger(v.count)||v.count<2||v.count>64||v.pitch<=0)throw Error('Dizi çapı pozitif, adet 2–64 arasında bir tam sayı olmalı.')
    for(let i=0;i<v.count;i++){
      const a=(v.angle+360*i/v.count)*Math.PI/180
      const f={type:'hole',id:newId(),d:v.d,through:v.through,depth:v.depth,x:v.x+v.pitch/2*Math.cos(a),y:v.y+v.pitch/2*Math.sin(a)}
      addCut(f);if(!i)id=f.id
    }
  }else if(draft){id=newId();addCut({...v,type:obj.type,id})}
  else p.model.features[features().indexOf(item)]={...item,...v}
  return [p,id,isStock]
 },{basic:true,initial:!!draft})
}
function select(id){
 if(mode==='cam'||waiting)return
 resetTool();selected=validateSelection(id);render()
}
function startCut(kind,copy=null){
 resetTool()
 const s=stock(),u=Math.min(s.w,s.h),d=Math.max(0.1,Math.min(8,Math.round(u*.08)))
 activeTool=kind
 draft=copy?clone(copy):{type:kind,x:0,y:0,through:kind!=='pocket',depth:Math.max(.1,s.t/2),d,w:Math.round(u*.24),h:Math.round(u*.16),r:Math.min(4,Math.floor(u*.07)),count:6,pitch:Math.round(u*.7),angle:0}
 const rounded=n=>Math.round(n*10)/10
 render()
 $('view').classList.add('marking')
 $('bottom').innerHTML=`<div class="pill"><i class="dot"></i>${kind==='pattern'?'Dizi merkezini seç':'Üst yüze tıkla veya X ve Y gir'} · Enter ile ekle · Esc ile iptal et</div>`
 const focusSize=()=>{
  const field=$('editor').elements[kind==='hole'?'d':kind==='pattern'?'count':'w']
  field.focus();field.select()
 }
 focusSize()
 view.onPoint=(x,y)=>{
  if(waiting||!Number.isFinite(x)||!Number.isFinite(y))return
  const form=$('editor')
  form.elements.x.value=rounded(x);form.elements.y.value=rounded(y)
  // Programmatic field changes must invalidate any preview, even a pending one.
  form.elements.x.dispatchEvent(new Event('input',{bubbles:true}))
  focusSize()
 }
}
function measure(){
 if(activeTool==='measure'){select(selected);return}
 resetTool();activeTool='measure';tools();editForm()
 $('view').classList.add('marking')
 const prompt=s=>$('bottom').innerHTML=`<div class="pill">${I('measure')}${s}${btn('cancel','close','','','Bitir')}</div>`
 prompt('XY düzleminde iki nokta seç')
 view.onPoint=(x,y)=>{
  if(!firstPoint){firstPoint=[x,y];prompt('İkinci noktayı seç');return}
  const dx=x-firstPoint[0],dy=y-firstPoint[1];firstPoint=null
  prompt(`<strong>${nice(Math.hypot(dx,dy))} mm</strong><span>ΔX ${nice(dx)} · ΔY ${nice(dy)}</span>`)
 }
}


const opIcon={pocket:'pocket',drill:'hole',profile:'profile',face:'layer',spot:'point',millbore:'hole',seat:'hole',sink:'hole',engrave:'mark8'}
const holes=()=>camShape().features.filter(f=>f.type==='hole')
const pockets=()=>camShape().features.filter(f=>f.type==='pocket')
function pause(){
 if(!playState)return
 cancelAnimationFrame(playState.frame);playState.frame=0
 if($('play')){$('play').innerHTML=I('play');$('play').title='Oynat'}
}
function clearPlan(){
 pause();camSeq++;playState=plan=null;view.setPath([],6)
 $('bottom').innerHTML=''
}
function goDesign(){
 resetTool();clearPlan();mode='design';AutoCam36.leave(true);render()
}
function chooseDrill(){
 const counts=new Map()
 holes().forEach(f=>counts.set(f.d,(counts.get(f.d)||0)+1))
 return [...counts].sort((a,b)=>b[1]-a[1])[0]?.[0]||6
}
function seatDefault(c,op,list=holes()){
 c.allowance=0
 if(op==='seat')c.tool=Math.min(6,...list.flatMap(f=>(f.steps||[]).map(s=>s.d/2)))
 else if(op==='sink'){
  const sinks=list.filter(f=>f.sink).map(f=>f.sink)
  c.tool=Math.max(1,...sinks.map(s=>s.d));c.angle=sinks[0]?.angle||90;c.nose=0
 }
}
function goCam(op,compute=true){
 if(!canCam())return
 resetTool();clearPlan()
 if(mode!=='cam')camWork=clone(project.cam)
 mode='cam'
 if(op&&project.setups[op])camWork=clone(project.setups[op])
 const c=camWork
 if(op&&c.op!==op){
  if(op==='drill'){c.target='matched';c.tool=chooseDrill();c.allowance=0}
  else {c.target='all';if(c.op==='drill')c.tool=6}
  if(op==='engrave')Engrave8.init(c)
  if(op==='face'){c.tool=12;c.skin=.5;c.allowance=0}
  if(op==='spot'){c.tool=Math.min(3,chooseDrill());c.skin=.5;c.allowance=0}
  if(op==='seat'||op==='sink')seatDefault(c,op)
  if(op==='millbore')c.tool=Math.min(6,chooseDrill()/2)
  c.op=op
 }
 if(c.op==='profile'||c.op==='face'||c.op==='engrave')c.target='all'
 if(c.op==='drill'&&c.target==='all')c.target='matched'
 if(['drill','face','spot','seat','sink','engrave'].includes(c.op))c.allowance=0
 if(c.op==='face'&&project.blank44)c.skin=project.blank44.top
 render();$('right').scrollTop=0;if(compute)calculate()
}
function camTools(){
 $('tools').innerHTML=btn('design','cube','Tasarıma dön')+'<b></b>'+(window.Blank44?.button()||'')+btn('jobs','tree','İşlem planı')+btn('stock8','layer','Stok<br>kontrolü')+btn('machines39','tree','Tezgâh<br>seç','','Tezgâh kütüphanesi')+btn('audit','sliders','Tezgâh ve<br>bağlama','','Tezgâh ve bağlama')+btn('tools7','cam','Takım<br>listesi')+btn('dfm','check','Üretilebilirlik')+btn('calc','cam','Takım yolu hesapla')+btn('reset','reset','Başa sar','','',!plan)+
 '<span class="grow"></span><small>2.5D &nbsp; / &nbsp; G54</small><b></b>'+btn('exp-path','save','FreeCAD + CAM','nomobile','',!plan)+btn('code','code','G-code','secondary','',!plan)+btn('cnc43','out','.cnc aktar','secondary','USB veya ağ klasörüne .cnc aktar',!plan)
}
function camLeft(){
 const c=camWork
 const infos={engrave:'Tek çizgi · üst yüz',pocket:pockets().length+' cep',drill:holes().length+' delik',profile:'Parça çevresi',face:'Üst yüz',spot:holes().length+' merkez',millbore:holes().length+' delik',seat:holes().filter(f=>f.steps).length+' hedef',sink:holes().filter(f=>f.sink).length+' hedef'}
 const time=plan?Math.round(plan.seconds):0
 const rows=Object.keys(ops).filter(op=>!['seat','sink'].includes(op)||op===c.op||cutOptions({op}).list.length).map(op=>btn('op-'+op,opIcon[op],`<span><b>${ops[op]}</b><small>${infos[op]}</small></span>`,c.op===op?'active':'',ops[op])).join('')
 $('left').innerHTML=`<h2>${I('layer')} Operasyonlar</h2>${window.Blank44?.card()||''}<div class="ops">${rows}</div>
 <div class="pane"><h3>İş parçası</h3>${AutoCam36.status()}${project.audit?.name?kv('Tezgâh',esc(project.audit.name)):''}${kv('NC taslağı',(project.audit&&window.Machines38?.profileLabel(project.audit))||Audit.label(project.audit?.post??'generic'))}${kv('Yol denetimi',project.audit?(project.audit.holder?'Tutucu dahil':'Açık'):'Kapalı')}${camSurface().camFromFaces?kv('Kaynak','Katıdan tanındı'):''}${kv('Koordinat','G54 · mm')}${kv('XY sıfırı','Merkez')}${kv('Z sıfırı','Bitmiş üst yüz')}${kv('Parça kalınlığı',nice(camShape().stock.t)+' mm')}</div><span class="grow"></span>
 <div class="footblock"><h3>Takım yolu ${I('cam')}</h3>
 ${kv('Paso sayısı',plan?plan.passes:'—')}${kv('Kesme boyu',plan?nice(plan.length)+' mm':'—')}${kv('Tahmini süre',plan?`${Math.floor(time/60)} dk ${time%60} sn`:'—')}
 <div class="legend"><i></i>Kesme<i></i>Hızlı hareket</div></div>`
}
function cutOptions(c){
 const op=c.op,dr=op==='drill',pk=op==='pocket',bore=op==='millbore',spot=op==='spot',face=op==='face'
 const seat=op==='seat',sink=op==='sink'
 return {dr,pk,bore,spot,face,seat,sink,point:dr||spot||sink,list:pk?pockets():holes().filter(f=>seat?f.steps:sink?f.sink:true)}
}
function cutFields(c){
 const {point,face,spot,pk,bore,seat,sink}=cutOptions(c)
 return [...(c.op==='engrave'?Engrave8.metrics(c):[]),['tool','Takım çapı',c.tool],['safe','Güvenli Z',c.safe],['stepdown','Paso derinliği',c.stepdown],
  ...(face||spot?[['skin',face?'Üst stok payı':'Punta derinliği',c.skin]]:[]),
  ...(sink?[['angle','Tepe açısı',c.angle,'°'],['nose','Düz uç çapı',c.nose]]:[]),
  ...(point||face||seat||c.op==='engrave'?[]:[['allowance','Yan pay',c.allowance]]),...(pk||face||bore||seat?[['stepover','Yanal adım',c.stepover,'%']]:[]),
  ['rpm','Devir',c.rpm,'d/dk'],...(point?[]:[['feed','İlerleme',c.feed,'mm/dk']]),['plunge','Dalma',c.plunge,'mm/dk']]
}
function cutNote(c){
 return {engrave:'Tek çizgili büyük harfler. Merkez, yazının orta noktasıdır. Düz uçlu takım çapı harf boyunun en fazla altıda biri olabilir. Yalnız takım yolu oluşturulur.',face:'Z0 bitmiş üst yüz. Başlangıç stoğu Z+pay seviyesindedir. Takım, X yönünde parça dışına çıkar.',
  spot:'Punta derinliği takım ucuna göredir. Uç konisi hesaplanmaz.',
  seat:'Önce ana deliği işle. Her kademeyi üstten başlayarak merkezden kesen bir frezeyle boşaltır.',
  sink:'Ana delik önce açılmalı. Uç çapı sıfırsa sivri uç kabul edilir. Takımın tepe açısı modele uymalı.',
  millbore:'Daireler merkezden dışa doğru boşaltılır. Merkezden kesen ve delikten küçük bir freze kullan.',
  drill:'Delme derinliği modeldeki delik kadardır. Matkap uç payı eklenmez.',
  pocket:'Dikey dalış için merkezden kesen takım gerekir.',
  profile:'Dış kontur bitmiş parçanın alt yüzüne kadar işlenir. Tutucu köprü eklenmez.'}[c.op]
}
function camForm(){
 const c=camWork,{dr,pk,bore,spot,face,point,list}=cutOptions(c)
 const group=dr?'matched':'all'
 const missing=c.target!==group&&!list.some(f=>f.id===c.target)
 const target=c.op==='engrave'?Engrave8.inputs(c):!face&&c.op!=='profile'?`<label class="field full">İşlenecek geometri<select name="target" required>${missing?'<option selected disabled value="">Hedefi yeniden seç</option>':''}<option value="${group}">${dr?'Takım çapına uyan delikler':pk?'Tüm cepler':'Tüm delikler'}</option>${list.map(f=>`<option value="${esc(f.id)}" ${f.id===c.target?'selected':''}>${itemTitle(f)} · ${summary(f)}</option>`).join('')}</select></label>`:''
 $('right').innerHTML=`<h2>${I('sliders')} İşleme ayarları</h2><div class="topcard">${I(opIcon[c.op])}<div><b>${ops[c.op]}</b><small>${dr?'Matkap':spot?'Punta matkabı':c.op==='sink'?'Havşa takımı':'Düz parmak freze'}</small></div></div>
 <form class="pane" id="mach"><div class="fields">${target}${fields(cutFields(c))}</div>
 <div class="err" id="formerr"></div><div class="actions"><button type="submit" class="primary" id="calc">${I('cam')}Hesapla</button></div>
 <p class="detail">${cutNote(c)}</p><div class="raw44-warning" id="blankWarn44" role="status"></div></form>`
 const form=$('mach')
 window.Blank44?.bindFace(form,c)
 function invalidate(){
  if($('blankWarn44'))$('blankWarn44').textContent=''
  form.dataset.changed='true'
  clearPlan();$('formerr').textContent='';$('calc').disabled=false;$('calc').innerHTML=I('cam')+'Hesapla'
  camTools();camLeft()
 }
 form.oninput=invalidate
 if(c.op==='sink'||c.op==='seat')form.elements.target.onchange=()=>{
  const v=form.elements.target.value,work={};seatDefault(work,c.op,v==='all'?list:list.filter(f=>f.id===v))
  for(const k of ['angle','tool'])if(form.elements[k])form.elements[k].value=work[k]
  invalidate()
 }
 if(dr)form.elements.target.onchange=()=>{
  const f=list.find(f=>f.id===form.elements.target.value)
  if(f)form.elements.tool.value=f.d
  invalidate()
 }
 form.onsubmit=e=>{e.preventDefault();calculate()}
}
async function calculate(){
 if(window.Complex37?.active())return Complex37.run()
 const f=$('mach')
 if(!f||!f.reportValidity())return
 clearPlan()
 const c={...camWork,...values(f)}
 camWork=c
 const seq=camSeq
 $('formerr').textContent='';$('calc').disabled=true;$('calc').textContent='Hesaplanıyor…'
 camTools();camLeft()
 try{
  const result=await api('cam',{cam:c,model:model(),audit:project.audit})
  if(seq!==camSeq)return
  f.dataset.changed=''
  project.setups[c.op]=clone(c)
  if(!same(project.cam,c)){project.cam=clone(c);dirty=true;nameBar()}
  plan=result;view.setPath(plan.moves,c.tool);transport()
  if($('blankWarn44'))$('blankWarn44').textContent=(result.warnings||[]).join(' ')
 }catch(e){if(seq===camSeq)showError(errorText(e))}
 finally{if(seq===camSeq){$('calc').disabled=false;$('calc').innerHTML=I('cam')+'Hesapla';camTools();camLeft()}}
}
function transport(){
 playState={frame:0,f:0,last:0}
 $('bottom').innerHTML=`<div class="transport"><button id="play" title="Oynat" data-do="play">${I('play')}</button><input type="range" aria-label="Takım yolundaki konum" id="seek" min="0" max="1000" step="1" value="0"><span id="pct">0%</span><select id="rate" title="Görselleştirme hızı"><option value=".25">¼×</option><option value=".5">½×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option></select></div>`
 $('seek').oninput=()=>{pause();seek(Number($('seek').value)/1000)}
}
function seek(f){
 if(!plan)return
 playState.f=f;view.progress(f)
 $('seek').value=Math.round(f*1000);$('pct').textContent=Math.round(f*100)+'%'
}
function play(){
 if(!plan)return
 if(playState.frame)return pause()
 if(playState.f>=1)seek(0)
 const s=playState
 s.last=performance.now();$('play').innerHTML=I('pause');$('play').title='Durdur'
 function step(t){
  if(s!==playState)return
  const dt=Math.min(100,Math.max(0,t-s.last));s.last=t
  seek(Math.min(1,s.f+Number($('rate').value)*dt/20000))
  if(s.f>=1)pause()
  else s.frame=requestAnimationFrame(step)
 }
 s.frame=requestAnimationFrame(step)
}


function modal(title,inner){
 pause()
 const el=$('modal')
 el.innerHTML=`<h2>${esc(title)}${btn('close','close','','solo','Kapat')}</h2>${inner}`
 if(!el.open)el.showModal()
}
function options(title,list){
 modal(title,`<div class="options">${list.map(([a,i,t,info])=>btn(a,i,`<div><b>${esc(t)}</b><small>${esc(info)}</small></div>`,'',t)).join('')}</div>`)
}
function download(blob,suffix,exactName=''){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(blob);a.download=exactName||cleanName(project.name)+suffix
 document.body.append(a);a.click();a.remove()
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
const outputSetup=()=>window.Complex37?.active()?camWork:project.cam
const outputTitle=()=>window.Complex37?.active()?Complex37.title():ops[project.cam.op]
function outputMenu(){
 if(model().sketchOnly)return options('Dışa aktar',[['exp-fcstd','cube','FreeCAD · FCStd','Düzenlenebilir eskiz belgesi']])
 const list=[
  ['exp-fcstd','cube','FreeCAD  ·  FCStd','Ölçüleri düzenlenebilir katı model'],
  ['exp-step','box','STEP','CAD ve imalat için katı model'],
  ['exp-stl','wire','STL','3B baskı için üçgen ağ · mm'],
  ['exp-dxf','grid','DXF','Üst görünüş · 2B konturlar']
 ]
 if(!mesh.camModel)list.pop()
 list.push(['space-slice','layer','Dilimleme','Tabla, baskı ayarları ve G-code'],['print-3d','box','3B baskı','Yön, ölçek ve tabla kontrolü'],
 ['exp-3mf','cube','3MF','3B baskı için ağ · mm'],['exp-iges','out','IGES','CAD yüzeyleri'],['exp-brep','layer','BREP','Open CASCADE geometrisi'],['exp-obj','wire','OBJ','Üçgen yüzler · mm'])
 if(model().exchange)list[0][3]='İçe aktarılan katı ve Eksen işlemleri'
 if(mode==='assembly')list[0][3]='Ayrı konumlandırılmış montaj parçaları'
 if(plan)list.unshift(['cnc43','out','.cnc aktar','USB veya ağ klasörüne kaydet'],['code','code','G-code  ·  NC',outputTitle()+' · Önizle ve indir'],['csv38','out','Takım yolu · CSV','G54 hareketleri · Harici yazılımla işlemek için'],['exp-path','cam','FreeCAD + CAM  ·  FCStd','Model ve hesaplanan sabit takım yolu'])
 options('Dışa aktar',list)
}
async function exportModel(fmt){
 if(fmt==='path'&&!plan)return
 busy(true);$('busy').lastChild.textContent='Dosya hazırlanıyor'
 try{
  const b=await api('export',{model:model(),cam:outputSetup(),fmt,audit:project.audit},true)
  download(b,fmt==='path'?'_'+outputSetup().op+'.FCStd':fmt==='fcstd'?'.FCStd':'.'+fmt)
 }catch(e){msg(errorText(e),true,6500)}
 finally{busy(false);$('busy').lastChild.textContent='Model hesaplanıyor'}
}
function extension38(){
 return ['nc','ngc','tap','cnc','txt','mpf','H','h'].includes(plan?.extension)?plan.extension:'nc'
}
function csv38(){
 try{
  const csv=Motion38.csv(plan,outputSetup())
  download(new Blob([csv],{type:'text/csv;charset=utf-8'}),'_'+outputSetup().op+'_G54.csv')
 }catch(e){msg(errorText(e),true,5000)}
}
function draftName39(){
 if(!plan?.check39||!Number.isInteger(plan.check39.program))return ''
 const n=String(plan.check39.program).padStart(4,'0')
 if(plan.post==='tnc39')return 'EKS'+n+'.H'
 if(plan.post==='siemens39')return 'EKSEN'+n+'.mpf'
 return ''
}
function previewCode(){
 if(!plan)return
 const checked=plan.check39?'<div class="verified39">'+I('check')+plan.check39.moves+' konum, ilerleme ve devir karşılaştırıldı. '+(plan.post==='tnc39'?'Etkin parça sıfırı G54 ile eşleşmeli. ':'')+'Tek takım · Kontrolcünün ondalık hassasiyetini doğrula.</div>':''
 modal(outputTitle()+' · NC taslağı · '+(project.audit&&window.Machines38?.profileLabel(project.audit)||Audit.label(plan.post??'generic')),`${checked}<pre>${esc(plan.gcode)}</pre><div class="footblock"><p>${project.audit?.name?esc(project.audit.name)+' · ':''}${Audit.summary(project.audit)} Gerçek tezgâh ve ilk yaklaşma doğrulanmadı. Kontrolcü, takım, bağlama ve sıfırları doğrulamadan CNC’de çalıştırma.</p><div class="actions">${btn('machines39','sliders','Tezgâh seç')}${btn('csv38','out','Yol · CSV','','G54 hareket tablosu') }${btn('cnc43','out','.cnc aktar','secondary','USB veya ağ klasörüne aktar')}${btn('nc','out','Taslağı indir · .'+extension38(),'primary')}</div></div>`)
}
function save(){
 const blob=new Blob([JSON.stringify(project)],{type:'application/json'})
 if(blob.size>32*1024*1024)return msg('32 MB proje sınırı aşıldı. Varyantları ayrı kaydet.',true,5000)
 download(blob,'.eksen')
 dirty=false;nameBar();window.Documents?.saved();msg('Proje dosyası indiriliyor.')
}
function canReplace(){return !(dirty||draft||edgeTool||$('editor')?.dataset.changed||$('mach')?.dataset.changed)||confirm('Kaydedilmemiş değişiklikleri bırakıp devam etmek istiyor musun?')}
async function jump(dir,n=1,propagate=false){
 const from=dir==='undo'?historyBack:historyNext,to=dir==='undo'?historyNext:historyBack
 if(!Number.isInteger(n)||n<1||n>from.length||waiting)return false
 const prev=clone(project),p=clone(from.at(-n))
 if(!!p.model.components===!!prev.model.components)p.name=prev.name
 if(!await apply(p,selected,true,'history',propagate))return false
 const entries=from.splice(-n).reverse()
 entries.pop();to.push(prev,...entries)
 dirty=true;render();return true
}
function rename(){
 modal('Proje adı',`<form id="rename"><input type="text" maxlength="64" value="${esc(project.name)}" aria-label="Proje adı" required><div class="actions"><button type="submit" class="primary">Tamam</button></div></form>`)
 const input=q('#rename input')
 input.select()
 $('rename').onsubmit=e=>{
  e.preventDefault();const n=cleanName(input.value)
  if(n!==project.name){project.name=n;dirty=true;nameBar();if(mode==='design')tree();if(mode==='assembly')renderAssembly()}
  $('modal').close()
 }
}
async function command(a,b){
 if(window.Move26?.active())return
 if(!waiting&&window.Bend26?.handle(a))return
 if(waiting||window.DirectDrag?.active()||window.InlineTools?.handle(a,b)||HistoryTools.blocked(a))return
 if(a==='ghost26-toggle'&&$('modal').open)$('modal').close()
 if(window.Mate26?.handle(a,b))return
 if(a.startsWith('space-')||a==='drawing'||(a==='assembly'&&mode!=='assembly')){
  if($('modal').open)$('modal').close()
  return a.startsWith('space-new-')?Workspace26.choose(a.slice(10)):Workspace26.go(a.replace(/^space-/,''))
 }
 if(a==='catalog')return Catalog.open()
 if(a==='multiUndo10'&&project)return Edit10.history()
 if(!project&&(!$('empty9')||(!['open','samples','catalog','doc-disk','doc-recent','doc-recovery','doc-system','readonly9','close'].includes(a)&&!a.startsWith('sample-')&&!a.startsWith('blank-'))))return
 if($('modal').open)$('modal').close()
 if(window.SketchFeature?.active()){
  if(a==='commit')return $('editor')?.requestSubmit()
  if(['cancel','revert','undo'].includes(a))return select(selected)
  if(!/^(?:face-|vis-)/.test(a)&&!['views','fit','plus','minus','grid','wire','dims','close'].includes(a))return msg('Önce işlemi onayla veya Esc ile iptal et.')
 }
 if(project?.model.sketchOnly&&!Draft13.blankCommand(a)&&a!=='constraints'&&!a.startsWith('context-')){
  return msg('Bu işlem için önce eskizden bir katı oluştur.',true)
 }
 if(mode!=='cam'&&['cam','export','save','assembly','component-edit','design','add-part','variants','member','sheet','equations','drawing','recognize','dxf-import','surfacing','curves','jobs','materials','routing','constraints','framebuilder','studies','costs','quality','bodies','mold','patterns6','orient','dfm','threads8','fea8','electrical8','pmi8','publish8','vault8','engrave8','macro','batch','plan25','chat26'].includes(a)&&(draft||edgeTool||$('editor')?.dataset.changed)){
  showError('Önce ölçüleri onayla veya Esc ile vazgeç.')
  return
 }
 if(a==='numbers42')return window.Number42?.available()?Number42.open():msg('Önce açık düzenlemeyi bitir.',true)
 if(a==='save'&&mode==='cam'&&$('mach')?.dataset.changed){
  await calculate()
  if(!plan)return
 }
 if(['tab-doc','tab-view','tab-history','tab-production','tab-analysis'].includes(a))return switchSpecial(a)
 if(Ribbon9.custom(a))return Ribbon9.select(a)
 if(a.startsWith('vis-'))return Display.command(a,b)
 if(a.startsWith('asm-'))return AssemblyTools.command(a,b)
 if(a.startsWith('end-'))return Ends.command(a,b)
 if(a.startsWith('doc-'))return Documents.command(a,b)
 if(mode==='assembly'&&['hist-paste','hist-copy','hist-cut'].includes(a))return Edit10.assembly(a.slice(5))
 if(mode==='design'&&a==='hist-rename'&&Draft13.get())return Draft13.command('draft13-rename')
 if(a.startsWith('hist-'))return HistoryTools.command(a,b)
 if(a==='section'){if(mode==='cam')goDesign();return sectionTool()}
 if(a==='tab-relations26'||a==='tab-motion26'){
  if(mode==='assembly'){ribbonPage=a.slice(4);syncDesktop();renderAssemblyTools();$('tools').scrollLeft=0}
  return
 }
 if(a==='tab-inspect'||a==='tab-more')return toolPage(a)
 if(a.startsWith('ref-'))return Refs.command(a)
 if(a.startsWith('draft13-'))return Draft13.command(a)
 if(mode==='design'&&a.startsWith('context-'))return Context26.command(a)
 if(mode==='design'&&a.startsWith('flow-'))return SketchFlow.command(a)
 if(mode==='design'&&['extrude','revolve','cut-extrude','cut-revolve','sheet'].includes(a))return SketchFlow.feature(a)
 if(project?.model.sketchOnly&&a==='sketch')return Draft13.command('draft13-new')
 if(mode==='design'&&Draft13.get()){
  if(a==='delete')return Draft13.command('draft13-delete')
 }

 if(a==='equations')return Equations.open()
 if(a==='variants')return variantsDialog()
 if(a==='member'||a==='member-edit')return Member.open(a==='member-edit')
 if(a==='sheet-edit')return Sheet.open(true)
 if(a==='holes')return surfaceAction(a)
 if(a.startsWith('loft-'))return Loft.command(a)
 if(a.startsWith('test-'))return Inspect.open(a)
 if(a==='chat26')return Chat26.open()
 if(a==='plan25')return Plan25.open()
 if(a==='macro')return Automation.edit()
 if(a==='batch')return Automation.batch()
 if(a==='threads8')return Threads8.open()
 if(a==='fea8')return FEA8.open()
 if(a==='electrical8')return Electrical8.open()
 if(a==='pmi8')return PMI8.open()
 if(a==='publish8')return Publish8.open()
 if(a==='vault8')return Vault8.open()
 if(a==='engrave8')return Engrave8.open()
 if(mode==='cam'&&window.Complex37?.active()){
  if(a==='links37')return Complex37.toggle()
  if(a.startsWith('mill-'))return Complex37.start(a.slice(5))
  if(a.startsWith('op-')||['jobs','stock8','dfm','tools7','engrave8'].includes(a))return msg('Sol panelden bir katı işleme yöntemi seç.')
 }
 if(mode==='cam'&&AutoCam36.preview()&&(/^(op-|exp-path$)/.test(a)||['calc','code','cnc43','nc','play','reset','jobs','dfm','audit','machines39','machinesCnc43','engrave8','tools7','stock8'].includes(a)))return msg('Yalnızca yerleşim önizlemesi açık.')
 if((a==='jobs'||a==='dfm')&&!canCam()&&mode==='design'&&AutoCam36.available())return AutoCam36.open(a)
 if(a==='blank44')return Blank44.open()
 if(a==='showBlank44')return Blank44.toggle()
 if(a==='stock8')return Stock8.open()
 if(a==='tools7')return Machining.library()
 if(a==='orient')return Machining.orient()
 if(a==='dfm')return Machining.examine()
 if(a==='jobs')return Jobs.open()
 if(a==='print-3d')return Print3D.open()
 if(a==='materials')return Materials.open()
 if(a==='dxf-import')return DxfProfile.open()
 if(a==='recognize')return recognizeImport()
 if(a==='constraints')return Constraints.open()
 if(a==='framebuilder')return FrameBuilder.open()
 if(a==='studies')return Studies.open()
 if(a==='routing')return Routing.open()
 if(a==='quality')return Quality.open()
 if(a==='costs')return Costs.open()
 if(a==='bodies')return Bodies.open()
 if(a==='machines39')return Audit.open(true)
 if(a==='machinesCnc43')return Audit.openCnc()
 if(a==='audit')return Audit.open()
 if(a==='patterns6')return Patterns6.open()
 if(a==='mold')return Mold.open()
 if(a==='curves')return Curves.open()
 if(a==='surfacing')return Surfacing.open()
 if(a==='mass')return massInfo()
 if(a.startsWith('mate-'))return Mates.command(a)
 if(a==='bom')return bomTable()
 if(a==='measure3')return measure3()
 if(a.startsWith('array-'))return patternAction(a)
 if(a.startsWith('extra-'))return Extra.command(a)
 if(a.startsWith('surface-'))return surfaceAction(a)
 if(a==='hole'&&getPlane())return surfaceAction('surface-hole')
 if(a==='pocket'&&getPlane())return surfaceAction('surface-cut')
 if(a==='pick9')return Area9.open()
 if(a==='customize')return InputTools.edit()
 if(a==='palette')return palette()
 if(a==='peek-step')return $('quickStep').click()
 if(a==='commit')return $('editor')?.requestSubmit()
 if((a==='cancel'||a==='revert')&&window.Manager9?.cancel?.())return
 if(a==='revert'){if(sectionAxis&&mode==='cam'){resetPlane();return}return select(selected)}
 if(a==='tab-sketch')return sketchTab()
 if(a.startsWith('draw-'))return drawTool(a.slice(5))
 if(a.startsWith('step-'))return importedOp(a)
 if(a==='cut-extrude'||a==='cut-revolve')return requestSketch('',a.slice(4),'cut')
 if(a==='assembly'){ribbonPage='design';syncDesktop();renderAssemblyTools();$('tools').scrollLeft=0;return}
 if(a==='design'){ribbonPage='design';if(mode==='assembly')return editComponent();if(mode!=='design')goDesign();else render();return}
 if(a==='cam'&&!canCam()){
  if(mode==='assembly')return msg('CAM için önce montajdan bir parça aç.')
  return AutoCam36.open()
 }
 if(componentSession&&['open','new','samples'].includes(a))return msg('Önce Montaja dön ile parçayı kaydet.')
 if(mode!=='cam'&&(a==='undo'||a==='redo')){
  // A pending cut is not a history entry. Undo only that local edit first.
  if(mode==='design'&&(draft||$('editor')?.dataset.changed&&$('pmStatus9'))){
   if(a==='redo')return msg('Önce değişiklikleri uygula veya Esc ile iptal et.')
   select(selected);return msg('Düzenleme iptal edildi. Model aynı kaldı.')
  }
  return jump(a)
 }
 if(a==='node')return select(b.dataset.id)
 if(a==='cam'){if(mode!=='cam')goCam();return}
 if(a.startsWith('op-'))return goCam(a.slice(3))
 if(a==='calc')return calculate()
 if(a==='code')return previewCode()
 if(a==='cnc43'&&plan)return Cnc43.single()
 if(a==='csv38'&&plan)return csv38()
 if(a==='nc'&&plan?.filename)return exactNc40(plan)
 if(a==='nc'&&plan)return download(new Blob([plan.gcode],{type:'text/plain'}),'_'+outputSetup().op+'_'+(plan.post||'generic')+'_taslak.'+extension38(),draftName39())
 if(a==='play')return play()
 if(a==='reset'){pause();seek(0);return}
 if(a==='readonly9')return $('readonlyFile9').click()
 if(a==='open')return $('file').click()
 if(a==='save')return save()
 if(a==='export')return outputMenu()
 if(a.startsWith('exp-'))return exportModel(a.slice(4))
 if(a==='views')return orientationMenu()
 if(a.startsWith('face-'))return face(a.slice(5))
 if(a.startsWith('plane-'))return useReference(a.slice(6))
 if(a==='fit')return view.setView('fit')
 if(a==='plus'||a==='minus')return view.zoom(a==='plus'?1.22:1/1.22)
 if(['grid','wire','dims'].includes(a))return view[{grid:'setGrid',wire:'setWire',dims:'setDimensions'}[a]](b.classList.toggle('active'))
 if(a.startsWith('sample-')){
  if(canReplace())await apply(clone(examples[Number(a.slice(7))]),'stock',true,'reset')
  return
 }
 if(a==='samples')return sampleDialog(false)
 if(['new','new-sketch','blank-sketch'].includes(a))return Documents.command('doc-new')
 if(a.startsWith('blank-')){
  if(!canReplace())return
  const rect=a==='blank-rect'
  return apply(System9.blank(!rect),'stock',true,'reset')
 }
 if(mode==='assembly')return assemblyAction(a,b)
 if(mode!=='design')return
 if(isStudioAction(a))return studioAction(a,b)
 if(a==='cancel')return select(selected)
 if(a==='stock')return select('stock')
 if(a==='measure')return measure()
 if(a==='rect'||a==='disc'){
  if((draft||stock()).type===a)return
  const saved=values($('editor'))
  resetTool();draft={...stock(),...saved,type:a,r:a==='rect'?Math.min(6,Math.min(stock().w,stock().h)/5):0}
  render();return
 }
 if(['hole','pocket','pattern'].includes(a))return startCut(a)
 const item=features().find(f=>f.id===selected)
 if(!item||draft)return
 if(a==='duplicate')return startCut(item.type,item)
 if(a==='delete'){
  const p=clone(project);p.model.features=p.model.features.filter(f=>f.id!==selected);window.Equations?.removeFeature(p.model,selected)
  await apply(p)
 }
}
$('project').onclick=()=>{if(project&&!waiting&&!window.InlineTools?.active()&&!window.DirectDrag?.active()&&!window.Move26?.active()&&!window.Mate26?.active())rename()}
document.addEventListener('click',e=>{
 const b=e.target.closest('button[data-do]')
 if(b&&!b.disabled)command(b.dataset.do,b).catch(err=>msg(errorText(err),true))
})
document.addEventListener('keydown',e=>{
 if(e.key==='F8'&&!window.InlineTools?.active()&&!q('dialog[open].catalog,dialog[open].cat-editor')){e.preventDefault();Catalog.open();return}
 if(q('dialog[open]')||waiting)return
 if(!project){
  if($('empty9')&&(e.ctrlKey||e.metaKey)&&['o','n'].includes(e.key.toLowerCase())){e.preventDefault();command(e.key.toLowerCase()==='o'?'open':'blank-sketch')}
  return
 }
 const key=e.key.toLowerCase(),typing=e.target.matches('input,select,textarea')||e.target.isContentEditable
 if(!typing&&InputTools.onKey(e)){e.preventDefault();return}
 let a
 if(e.ctrlKey||e.metaKey){
  if(!typing&&/^Digit[1-8]$/.test(e.code))a='face-'+(Object.keys(views)[Number(e.code.slice(-1))-1]||normalView())
  if(e.code==='Digit8'&&getPlane()&&!typing)a='surface-normal'
  if(!typing&&(mode==='design'||mode==='assembly')){
   if(key==='m'&&e.shiftKey&&mode==='design')a='macro'
   if(key==='x'&&!window.getSelection().toString())a='hist-cut'
   if(key==='c'&&!window.getSelection().toString())a='hist-copy'
   if(key==='v')a='hist-paste'
  }
  if(!e.altKey&&!e.shiftKey&&mode!=='cam'&&['b','q'].includes(key))a=key==='q'?'hist-force9':'hist-rebuild'
  if(key==='n')a='new'
  if(key==='s')a='save'
  if(key==='o')a='open'
  if(!typing&&mode!=='cam'&&key==='z')a=e.shiftKey?'redo':'undo'
  if(!typing&&mode!=='cam'&&key==='y')a='redo'
 }else if(key==='escape'&&mode!=='cam')a='revert'
 else if(!typing){
  if(mode==='design'&&!e.altKey&&!e.isComposing&&!e.repeat&&!e.defaultPrevented){
   if(key==='n'&&!e.shiftKey&&getPlane())a='surface-normal'
   const tool=key==='r'?(e.shiftKey?'center':'rect'):!e.shiftKey&&(key==='c'?'circle':key==='l'?'polygon':'')
   if(tool&&q('#tools button[data-do="draw-'+tool+'"]:not(:disabled),#right button[data-do="draw-'+tool+'"]:not(:disabled)'))a='draw-'+tool
  }
  if(key==='f')a='fit'
  if(key==='delete'&&mode!=='cam')a=getPlane()?'revert':'delete'
  if(key===' ')a='views'
  if(key==='s')a='palette'
  if(key==='f1')a='catalog'
  if(key==='f2'&&mode==='design')a='hist-rename'
  if(key==='d'&&mode==='design')a='dims'
  if(key==='m'&&mode==='assembly')a='mate-new26'
 }
 if(a){e.preventDefault();command(a,q('button[data-do='+a+']')).catch(err=>msg(errorText(err),true))}
})
window.addEventListener('beforeunload',e=>{if(window.InlineTools?.changed()||HistoryTools.rolling()||dirty||componentSession||draft||edgeTool||$('editor')?.dataset.changed){e.preventDefault();e.returnValue=''}})
async function init(){
 try{
  readFileActions();initDesktop()
  view=new CadView($('view'));view.onPick=select;view.onFace=onModelFace
  window.DirectDrag?.bind(view)
  window.Gesture33?.bind(view)
  window.Move26?.bind(view)
  view.onHover=(x,y)=>{$('px').textContent=x.toFixed(System9.value.precision);$('py').textContent=y.toFixed(System9.value.precision)}
  view.onOrbit=()=>{$('viewName').innerHTML=I('cube')+'Serbest'+I('down')}
  const configured=await System9.load()
  await Ribbon9.load()
  await InputTools.load()
  const data=await api('init')
  examples=data.samples;$('engine').textContent='FreeCAD '+data.version
  const showSlice=location.hash==='#dilimle'
  const showBlank=location.hash==='#kutuk'
  const showEding=location.hash==='#edingcnc'
  const showCnc=showEding||location.hash==='#cnc-catalog'
  const start=showBlank||showSlice?'sample':showCnc?'plate':System9.value.start
  await apply(start==='sketch'?{name:'Parça 1',model:{sketchOnly:true}}:start==='sample'?clone(examples[showBlank?examples.length-1:showSlice?1:0]):System9.blank(start==='disc'),'stock',true,'reset')
  window.Documents?.init()
  if(start==='empty'&&project)Documents.home9()
  if(showSlice)await Workspace26.go('slice')
  if(showBlank&&canCam()){goCam(null,false);Blank44.open()}
  if(showCnc&&canCam()){
   goCam(null,false);Audit.openCnc(showEding?'edingcnc':'')
   document.title=(showEding?'EdingCNC':'Tezgâh kütüphanesi')+' · .cnc · Eksen 0.47.1 Beta'
   $('modal').addEventListener('close',nameBar,{once:true})
  }
  if(!configured)msg('Ayarlar okunamadı. Varsayılanlar kullanılıyor.',true)
  setInterval(async()=>{
   try{await api('ping');$('light').style.background='';$('engine').textContent='FreeCAD '+data.version}
   catch{$('light').style.background='var(--red)';$('engine').textContent='Bağlantı kesildi'}
  },40000)
 }catch(e){busy(false);msg(errorText(e),true,60000)}
}
init()


function exactNc40(p){
 if(!/^EKSEN[0-9]{4}\.h$/.test(p.filename))return
 const link=document.createElement('a'),url=URL.createObjectURL(new Blob([p.gcode],{type:'text/plain'}))
 link.href=url;link.download=p.filename;link.click();setTimeout(()=>URL.revokeObjectURL(url),10000)
}
