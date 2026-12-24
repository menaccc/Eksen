/* Saved camera positions and viewing states belong to the .eksen project. */
window.Display=(()=>{
'use strict'
Object.assign(studioIcons,{
 camera:'M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
 region:'M3 8V3h5M16 3h5v5M3 16v5h5M12 8v8M8 12h8M15 15l6 6',
 roll:'M21 8a10 10 0 1 0 0 8M21 3v6h-6M9 12h6m-3-3v6',
 palette:'M12 3a9 9 0 1 0 0 18c3 0-1-6 4-6 8 1 7-12-4-12M7 11h1M10 7h1M15 8h1M17 11h1',
 light:'M16 15a6.5 6.5 0 1 0-8 0l1 3h6zM10 21h4M3 4l1 1m17-1-1 1M2 11h1m18 0h1',
 perspective:'M2 5h20M12 5 3 21h18L12 5M12 7v14M6 16h12',
 viewList:'M3 4h13v13H3zM8 21h13V8M6 10h7M9.5 7v6',
 aim:'M12 2v5m0 10v5M2 12h5m10 0h5M19 12a7 7 0 1 0-14 0 7 7 0 1 0 14 0M12 11v2',
 shade:'M3 7l9-5 9 5-9 5zM3 7v10l9 5 9-5V7M12 12v10m3-11v9m3-11v9'
})
const styles={edges:'Kenarlı gölgeleme',shade:'Kenarsız gölgeleme',clean:'Gizli çizgileri kaldır',hidden:'Gizli çizgileri göster',wire:'Tel kafes',toon:'Karikatür'}
const scenes={white:'Beyaz',slate:'Buz mavisi',sand:'Sıcak gri',studio:'Stüdyo',graphite:'Grafit',horizon:'Ufuk',custom:'Düz renk'}
const presets={
 white:[-112,34,100,0,false,false],slate:[-110,38,105,5,true,false],
 sand:[-53,42,94,11,true,true],studio:[-135,60,115,-6,true,true],
 graphite:[-64,55,128,4,false,true],horizon:[-35,22,102,12,true,false]
}
const detailLabels={grid:'Izgara',axes:'Eksenler',origin:'Orijinler',frames:'Koordinat sistemleri',planes:'Düzlemler',temp:'Geçici eksenler',sketch:'Eskiz profilleri',relations:'Eskiz ilişkileri',curves:'Eğriler',points:'Köşe noktaları',centroid:'Kütle merkezi',box:'Sınır kutusu',bends:'Büküm çizgileri',dim:'Dış ölçüler',featureDims:'Unsur ölçüleri',names:'Ölçü adları'}
const D=Math.PI/180,axes=[[1,0,0],[0,1,0],[0,0,1]],origin=[0,0,0]
const add=(a,b,k=1)=>a.map((x,i)=>x+k*b[i])
const finite=(n,l,h,defaultValue=0)=>Number.isFinite(n)?Math.min(h,Math.max(l,n)):defaultValue
const vector=(a,n=3)=>Array.isArray(a)&&a.length===n&&a.every(Number.isFinite)
const validColor=s=>typeof s==='string'&&/^#[a-f\d]{6}$/i.test(s)
const rgb=s=>s.slice(1).match(/../g).map(x=>parseInt(x,16))
const label=t=>{$('viewName').innerHTML=I('cube')+esc(t)+I('down')}
const optionsFor=(obj,id)=>Object.entries(obj).map(([k,v])=>'<option value="'+esc(k)+'" '+(k===id?'selected':'')+'>'+esc(v)+'</option>').join('')
const check=(k,t,v)=>'<label class="check"><input name="'+k+'" type="checkbox" '+(v?'checked':'')+'>'+t+'</label>'
const selectField=(name,t,opts,val)=>'<label class="field">'+t+'<select name="'+name+'">'+optionsFor(opts,val)+'</select></label>'
const num=(k,t,v,min,max,suffix='')=>'<label class="field">'+t+suffix+'<input type="number" name="'+k+'" min="'+min+'" max="'+max+'" step="any" value="'+Number(v.toFixed(6))+'" required></label>'
const colorField=(k,t,v)=>'<label class="field">'+t+'<input type="color" name="'+k+'" value="'+v+'"></label>'
const defaults=()=>({style:System9.value.style,shadows:System9.value.shadow,ambientShade:false,studio35:true,opacity:1,scene:System9.value.scene,back:'#ffffff',
 azimuth:-112,altitude:34,intensity:100,ambient:0,paints:[],alphas:[],details:{grid:System9.value.grid}})
let active=defaults(),clip=null,gesture=null

function normalizeLook(raw){
 const out=defaults()
 if(!raw||typeof raw!=='object')return out
 if(Object.hasOwn(styles,raw.style))out.style=raw.style
 if(Object.hasOwn(scenes,raw.scene))out.scene=raw.scene
 if(validColor(raw.back))out.back=raw.back
 for(const key of ['shadows','ambientShade','studio35'])if(typeof raw[key]==='boolean')out[key]=raw[key]
 for(const [k,min,max] of [['opacity',.1,1],['azimuth',-360,360],['altitude',-90,90],['intensity',20,180],['ambient',-80,80]])
  out[k]=finite(raw[k],min,max,out[k])
 for(const k in detailLabels)if(typeof raw.details?.[k]==='boolean')out.details[k]=raw.details[k]
 for(const key of ['paints','alphas'])if(Array.isArray(raw[key]))out[key]=raw[key].slice(0,2048)
  .filter(x=>Array.isArray(x)&&typeof x[0]==='string'&&x[0].length<=160&&
    (key==='paints'?validColor(x[1]):Number.isFinite(x[1])&&x[1]>=.1&&x[1]<=1))
  .map(x=>[x[0],x[1]])
 return out
}
function normalizeCamera(raw){
 const c=raw||{}
 const t=vector(c.target)?c.target:null
 return {yaw:finite(c.yaw,-1e5,1e5),elevation:finite(c.elevation,-Math.PI/2,Math.PI/2),roll:finite(c.roll,-1e5,1e5),
  zoom:finite(c.zoom,.001,1e5,1),perspective:c.perspective===true,distance:finite(c.distance,1.8,12,2.5),
  pan:vector(c.pan,2)?c.pan.map(x=>finite(x,-200,200)):[0,0],target:t&&Math.hypot(...t)<=.501?t:null}
}
function persistent(p){
 if(!p?.display)return {}
 const raw=p.display
 const list=(key,convert)=>Array.isArray(raw[key])?raw[key].slice(0,24).filter(r=>typeof r?.name==='string'&&r.name.trim())
    .map(r=>({name:r.name.slice(0,60),value:convert(r.value)})):[]
 const result={look:normalizeLook(raw.look),views:list('views',normalizeCamera),states:list('states',normalizeLook)}
 if(Array.isArray(raw.guides))result.guides=raw.guides.slice(0,24).filter(g=>typeof g?.name==='string'&&
  Array.isArray(g.path)&&g.path.length&&g.path.length<=12000&&g.path.every(p=>vector(p)&&p.every(n=>Math.abs(n)<=1e9)))
  .map(g=>({name:g.name.slice(0,64),path:g.path,hidden:g.hidden===true}))
 if(raw.standard)result.standard=normalizeCamera(raw.standard)
 return {display:result}
}
function settings(){
 return persistent(project).display||{look:current(),views:[],states:[]}
}
function current(){
 const next=clone(active)
 next.details.grid=view.grid;next.details.dim=view.dim
 next.style=view.wire?'wire':view.style
 return next
}
function background(ctx,v){
 const l=v.look
 const colors={white:['#ffffff','#ffffff'],studio:['#bac8d9','#fdfdfd'],slate:['#daeafa','#f5faff'],sand:['#fffaf0','#e4ded5'],graphite:['#182739','#566578'],horizon:['#90b5d0','#bbc8cd'],custom:[l.back,l.back]}[l.scene]
 const bg=ctx.createLinearGradient(0,0,0,v.H)
 bg.addColorStop(0,colors[0]);bg.addColorStop(1,colors[1])
 if(l.scene==='horizon'){bg.addColorStop(.53,'#f3f8fa');bg.addColorStop(.61,'#e0e7ea')}
 ctx.fillStyle=bg;ctx.fillRect(0,0,v.W,v.H)
}
function paint(v,look){
 v.look=look;v.background=background;v.annotations=drawGuides
 const a=D*look.azimuth,b=D*look.altitude
 v.light={direction:[Math.cos(a)*Math.cos(b),Math.sin(a)*Math.cos(b),Math.sin(b)],intensity:look.intensity/100,ambient:look.ambient}
 v.style=look.style==='wire'?'edges':look.style;v.wire=look.style==='wire'
 v.shadows=look.shadows;v.opacity=look.opacity;v.ambientShade=look.ambientShade;v.studio35=look.studio35!==false
 v.paints=new Map(look.paints.map(([key,value])=>[key,rgb(value)]))
 v.alphas=new Map(look.alphas||[])
 v.grid=look.details.grid;v.dimensionNames=look.details.names;v.setDimensions(!!look.details.dim)
 if(v===view)for(const [id,on] of [['wire',v.wire],['grid',v.grid],['dims',v.dim]])q('#viewTools [data-do="'+id+'"]')?.classList.toggle('active',on)
 v.invalidate()
}
function restore(how){
 const cfg=persistent(project).display
 view.standard=null
 if(cfg?.standard){
  const {yaw,elevation,roll}=cfg.standard,old=[view.yaw,view.elevation,view.roll]
  Object.assign(view,{yaw,elevation,roll});view.axes()
  view.standard={right:view.right,up:view.up,eye:view.eye}
  ;[view.yaw,view.elevation,view.roll]=old;view.axes()
 }
 if(how==='reset'){
  view.history.length=0;view.perspective=false;view.distance=2.5
  view.setView(System9.value.view);labelView(System9.value.view);view.history.length=0
 }
 if(how==='reset'||how==='history'||cfg||active!==view.look){
  active=cfg?.look||defaults();paint(view,active)
 }
}
function saveSettings(cfg){
 const clean=persistent({display:cfg}).display
 if(JSON.stringify(project.display)===JSON.stringify(clean))return
 historyBack.push(clone(project));if(historyBack.length>60)historyBack.shift()
 historyNext=[];dirty=true;project.display=clean
 nameBar();syncDesktop()
}
function acceptLook(look){
 const cfg=settings()
 cfg.look=active=normalizeLook(look);paint(view,active);saveSettings(cfg)
}
function addGuide(name,path){
 const cfg=settings()
 cfg.guides??=[]
 if(cfg.guides.length>=24)throw Error('En fazla 24 görünüm eğrisi saklanabilir.')
 if(!path?.length||path.length>12000||!path.every(p=>vector(p)&&p.every(n=>Math.abs(n)<=1e9)))throw Error('Görünüm eğrisinin noktalarını kontrol et. En fazla 12.000 nokta seç.')
 cfg.guides.push({name,path})
 cfg.look=current()
 cfg.look.details.curves=true
 saveSettings(cfg);active=cfg.look;paint(view,active)
}
function tools(){
 const t=(key,ic,text,title)=>btn('vis-'+key,ic,text,key==='perspective'&&view.perspective?'active':'',title||text.replace('<br>',' '))
 return t('views','cube','Yönler')+t('saved','viewList','Kayıtlar')+t('previous','back','Önceki')+t('multi','grid','Dört<br>görünüş')+
 '<b></b>'+t('selection','aim','Seçime<br>yaklaş')+t('region','region','Bölgeye<br>yaklaş')+t('target','point','Hedef')+t('camera','roll','Kamera')+t('perspective','perspective','Perspektif')+
 '<b></b>'+t('style','shade','Çizim stili')+t('details','eye','Göster')+t('color','palette','Renk')+t('light','light','Sahne / ışık')+'<span class="grow"></span>'+t('png','camera','PNG')
}
function form(title,body,submit,preview,cancelPreview){
 modal(title,'<form class="vis-panel" id="visForm">'+body+'<div class="err" role="alert"></div><div class="actions">'+btn('close','close','Vazgeç')+confirmBtn()+'</div></form>')
 const el=$('visForm')
 let accepted=false
 $('modal').addEventListener('close',()=>{if(!accepted)cancelPreview?.()},{once:true})
 el.oninput=()=>{q('.err',el).textContent='';if(el.checkValidity())preview?.(values(el),el)}
 el.onsubmit=e=>{
  e.preventDefault()
  try{
   submit(values(el),el);accepted=true;$('modal').close()
  }catch(e){q('.err',el).textContent=e.message}
 }
 return el
}
function visualPanel(title,body,update){
 const original=current()
 const build=fields=>{const look=clone(original);update(look,fields);return normalizeLook(look)}
 return form(title,body,v=>acceptLook(build(v)),v=>paint(view,build(v)),()=>paint(view,original))
}
function style(){
 const l=current()
 return visualPanel('Çizim stili','<div class="vis-fields">'+selectField('style','Stil',styles,l.style)+
 num('opacity','Genel opaklık',100*(new Map(l.alphas).get('body')??l.opacity),10,100,' (%)')+check('shadows','Gölge',l.shadows)+check('ambientShade','Ortam gölgelemesi',l.ambientShade)+check('studio35','Stüdyo yansımaları',l.studio35)+'</div>'+
 '<p style="font-size:12px">Yüz ve bileşen atamaları önceliklidir. Ayrı opaklıklar için Renk panelini kullan.</p>',
 (o,v)=>Object.assign(o,v,{opacity:v.opacity/100,alphas:o.alphas.filter(([key])=>key!=='body')}))
}
function light(){
 const l=current()
 const panel=visualPanel('Sahne ve ışık','<div class="vis-fields">'+selectField('scene','Sahne',scenes,l.scene)+colorField('back','Özel renk',l.back)+
  num('azimuth','Işık yönü',l.azimuth,-360,360,' (°)')+num('altitude','Yükseklik',l.altitude,-90,90,' (°)')+
  num('intensity','Şiddet',l.intensity,20,180,' (%)')+num('ambient','Ortam katkısı',l.ambient,-80,80)+
  check('shadows','Gölge',l.shadows)+check('ambientShade','Ortam gölgelemesi',l.ambientShade)+check('studio35','Stüdyo yansımaları',l.studio35)+'</div>'+
  '<div class="vis-buttons"><button type="button" id="visResetLight">Sahnenin ışıklarını yükle</button></div>',
 (o,v)=>Object.assign(o,v))
 panel.elements.back.oninput=()=>{panel.elements.scene.value='custom'}
 const reset=()=>{
  const controls=panel.elements,p=presets[controls.scene.value]
  if(!p)return
  ;[controls.azimuth.value,controls.altitude.value,controls.intensity.value,controls.ambient.value,controls.shadows.checked,controls.ambientShade.checked]=p
  panel.oninput()
 }
 panel.elements.scene.oninput=reset
 $('visResetLight').onclick=reset
}
function details(){
 const l=current(),cfg=settings()
 const guides=cfg.guides||[]
 const body=Object.entries(detailLabels).map(([key,title])=>check(key,title,l.details[key])).join('')
 const rows=guides.map((g,i)=>'<div class="vis-buttons"><label class="check" style="flex:3"><input type="checkbox" data-guide="'+i+'" '+(g.hidden?'':'checked')+'>'+esc(g.name)+' · '+(i+1)+'</label><button type="button" data-remove="'+i+'">Kaldır</button></div>').join('')
 const build=(fields,el)=>{
  if(fields.names&&!fields.featureDims)fields.dim=true
  const next=normalizeLook({...l,details:fields})
  if(guides.length)cfg.guides=qa('[data-guide]',el).map(c=>({...guides[c.dataset.guide],hidden:!c.checked}))
  return next
 }
 const f=form('Görünürlük','<div class="vis-fields">'+body+'</div><div class="vis-buttons"><button type="button" id="visAllOn">Tümünü göster</button><button type="button" class="vis-all" style="margin:0">Tümünü gizle</button></div>'+
  '<p style="font-size:12px">Ölçü ve ilişkileri tek unsurda görmek için ağaçtan unsuru seç.</p>'+
  (rows?'<h3>Görünüm eğrileri</h3>'+rows:''),
  (fields,el)=>{cfg.look=active=build(fields,el);delete view.guidePreview;saveSettings(cfg);paint(view,active)},
  (fields,el)=>{const next=build(fields,el);view.guidePreview=cfg.guides;paint(view,next)},
  ()=>{delete view.guidePreview;paint(view,l)})
 for(const el of qa('[data-remove]',f))el.onclick=()=>{el.parentElement.remove();f.oninput()}
 for(const el of qa('[data-guide]',f))el.oninput=()=>{if(el.checked)f.elements.curves.checked=true}
 f.elements.names.oninput=()=>{if(f.elements.names.checked&&!f.elements.featureDims.checked)f.elements.dim.checked=true}
 f.elements.dim.oninput=f.elements.featureDims.oninput=()=>{if(!f.elements.dim.checked&&!f.elements.featureDims.checked)f.elements.names.checked=false}
 $('visAllOn').onclick=()=>{for(const c of qa('input',f))c.checked=true;f.oninput()}
 q('.vis-all',f).onclick=()=>{for(const c of qa('input',f))c.checked=false;f.oninput()}
}
function color(picked,draftLook){
 const l=current(),working=draftLook||l
 const targets=new Map([['body',components().length?'Montaj geneli':'Gövde']])
 const paints=new Map(working.paints),alphas=new Map(working.alphas),multi=[]
 let preferred='body'
 const addFace=(id,source)=>{
  if(!source)return
  const c=components().find(x=>x.id===id),key=c?'partface:'+id+':'+source:'face:'+source
  targets.set(key,(c?c.name+' · ':'')+'Yüz '+source)
  return key
 }
 if(components().length){
  for(const c of components())targets.set('component:'+c.id,c.name)
  if(chosenPart())preferred='component:'+selected
 }else{
  for(const f of features())if(!f.node?.off)targets.set('feature:'+f.id,itemTitle(f))
  if(targets.has('feature:'+selected))preferred='feature:'+selected
  const face=view.selectedFace||getPlane()?.source
  if(face)preferred=addFace(null,face)
  for(const face of view.multiFaces9||[])multi.push(addFace(null,Math.abs(face)))
 }
 for(const id of view.multiNodes9||[]){
  const key=(components().length?'component:':'feature:')+id
  if(targets.has(key))multi.push(key)
 }
 if(multi.length){
  targets.set('multi','Seçili öğeler · '+multi.length)
  preferred=multi.length===1?multi[0]:'multi'
 }
 if(picked)preferred=addFace(picked.featureId,picked.source)
 for(const key of [...paints.keys(),...alphas.keys()])if(!targets.has(key)){
  const component=components().find(c=>key.startsWith('partface:'+c.id+':'))
  targets.set(key,component?component.name+' · Yüz '+key.split(':').at(-1):key.startsWith('face:')?'Yüz '+key.slice(5):'Eski atama · '+key)
 }
 const body='<div class="vis-fields">'+selectField('scope','Uygulama alanı',Object.fromEntries(targets),preferred)+
  '<div class="vis-buttons"><button id="visFacePick" type="button">Modelden yüz seç</button></div>'+
  colorField('color','Renk','#3d87cb')+num('alpha','Opaklık',100,10,100,' (%)')+'</div>'+
  '<div class="vis-buttons"><button type="button" id="visCopy">Kopyala</button><button type="button" id="visPaste">Yapıştır</button><button type="button" id="visClear">Atamayı kaldır</button></div>'+
  '<p style="font-size:12px">Yüz atamaları yüz numarasına bağlıdır. Geometriyi değiştirdiğinde kontrol et.</p>'
 const look=()=>({...working,paints:[...paints],alphas:[...alphas]})
 const preview=()=>paint(view,look())
 const f=form('Renk ve şeffaflık',body,()=>acceptLook(look()),null,()=>paint(view,l))
 const el=f.elements
 const scopes=()=>el.scope.value==='multi'?multi:[el.scope.value]
 const inherited=(map,k,fallback)=>{
  const part=components().find(c=>k.startsWith('partface:'+c.id+':'))
  const feature=k.startsWith('face:')?view.original?.tris.find(t=>t.source===Number(k.slice(5)))?.id:null
  return map.get(k)??map.get(part?'component:'+part.id:'feature:'+feature)??map.get('body')??fallback
 }
 const buttons=()=>{
  $('visPaste').disabled=!clip
  $('visClear').disabled=!scopes().some(k=>paints.has(k)||alphas.has(k))
 }
 const update=()=>{
  const k=scopes()[0]
  el.color.value=inherited(paints,k,'#afc3d4')
  el.alpha.value=+(100*inherited(alphas,k,l.opacity)).toFixed(5)
  buttons()
 }
 const assign=(color,alpha)=>{
  const keys=scopes()
  if([paints,alphas].some(map=>map.size+keys.filter(k=>!map.has(k)).length>2048)){
   msg('En fazla 2048 atama yapılabilir. Seçimi küçült.',true);return
  }
  for(const k of keys){
   if(color)paints.set(k,color)
   if(alpha!=null)alphas.set(k,alpha)
  }
  preview();buttons()
 }
 el.scope.onchange=update
 el.color.oninput=()=>assign(el.color.value)
 el.alpha.oninput=()=>{if(el.alpha.checkValidity())assign(null,el.alpha.valueAsNumber/100)}
 $('visCopy').onclick=()=>{if(!el.alpha.checkValidity())return;clip={color:el.color.value,alpha:el.alpha.valueAsNumber/100};update();$('visCopy').textContent='Kopyalandı'}
 $('visPaste').onclick=()=>{if(clip){assign(clip.color,clip.alpha);update()}}
 $('visClear').onclick=()=>{for(const k of scopes()){paints.delete(k);alphas.delete(k)}preview();update()}
 $('visFacePick').onclick=()=>{
  const snapshot=look()
  $('modal').close()
  pick('paint',hit=>color(hit,snapshot))
 }
 update();if(draftLook)preview()
}
function viewMenu(){
 modal('Görünüş yönleri','<div class="orientation">'+Object.entries({...views,dimetric:'Dimetrik',trimetric:'Trimetrik'}).map(([key,title])=>
  btn(views[key]?'face-'+key:'vis-'+key,key==='iso'?'cube':'box',title)).join('')+'</div>'+
 '<div class="vis-buttons vis-standards">'+btn('vis-standard','aim','Bu yönü ön kabul et')+btn('vis-default','reset','Standartları sıfırla')+'</div>')
}
function saved(){
 const cfg=settings()
 const section=(name,key)=>'<section><h3>'+name+'</h3><div class="vis-buttons"><input maxlength="60" type="text" aria-label="'+name+' adı" placeholder="Ad"><button type="button" data-save="'+key+'">Kaydet</button></div>'+
 cfg[key].map(({name},i)=>'<div class="vis-buttons"><button type="button" class="vis-entry" data-restore="'+key+'" data-index="'+i+'">'+I('eye')+esc(name)+'</button><button type="button" data-remove="'+key+'" data-index="'+i+'" title="Sil">'+I('trash')+'</button></div>').join('')+'</section>'
 modal('Kayıtlı görünümler','<div id="visSaved">'+section('Kameralar','views')+section('Görüntü durumları','states')+'<div class="err"></div></div>')
 $('visSaved').onclick=e=>{
  const button=e.target.closest('button');if(!button)return
  const {save,restore:load,remove,index}=button.dataset
  const list=cfg[save||load||remove]
  if(save){
   const name=button.previousElementSibling.value.trim()
   const err=q('#visSaved .err')
   if(!name)return err.textContent='Kayıt için bir ad gir.'
   if(list.length>=24)return err.textContent='En fazla 24 kayıt eklenebilir.'
   if(list.some(r=>r.name===name))return err.textContent='Bu ad kullanılıyor.'
   list.push({name,value:save==='views'?view.camera():current()})
  }else if(remove)list.splice(+index,1)
  else if(load){
   const {value,name}=list[+index]
   if(load==='views'){view.remember();view.restoreCamera(value);label(name);refresh()}
   else acceptLook(value)
   $('modal').close();return
  }
  saveSettings(cfg);saved()
 }
}
function multiple(){
 modal('Dört görünüş','<div class="vis-four">'+['front','top','right','iso'].map(n=>'<div><canvas></canvas><span>'+views[n]+'</span></div>').join('')+'</div>')
 const list=qa('.vis-four canvas').map((c,i)=>{
  const child=new CadView(c)
  child.setModel(view.model);child.setMesh(view.mesh);child.standard=view.standard;child.setView(['front','top','right','iso'][i]);paint(child,current())
  return child
 })
 $('modal').addEventListener('close',()=>list.forEach(c=>c.destroy()),{once:true})
}
function camera(){
 const original=view.camera()
 const body='<div class="vis-fields">'+num('yaw','Yatay açı',original.yaw/D,-36000,36000,' (°)')+
  num('elevation','Düşey açı',original.elevation/D,-90,90,' (°)')+num('roll','Bakış ekseninde çevir',original.roll/D,-36000,36000,' (°)')+
  num('distance','Uzaklık / model boyu',original.distance,1.8,12)+check('perspective','Perspektif',original.perspective)+'</div>'+
  '<div class="vis-buttons"><button type="button" id="visCenter">Hedefi merkeze al</button></div>'
 let pivot=original.target,pan=original.pan
 const show=v=>view.restoreCamera({...original,yaw:v.yaw*D,elevation:v.elevation*D,roll:v.roll*D,distance:v.distance,perspective:v.perspective,target:pivot,pan})
 const f=form('Kamera',body,v=>{view.restoreCamera(original);view.remember();show(v);label('Kamera');refresh()},show,()=>view.restoreCamera(original))
 $('visCenter').onclick=()=>{pivot=null;pan=[0,0];f.oninput()}
}
function refresh(){
 if(ribbonPage==='view')renderSpecial()
}
function selection(){
 let points=[]
 if(view.selectedFace||(!components().length&&getPlane()?.source)){
  for(const tri of view.tris)if(view.selectedFace?tri.plane===view.selectedFace:tri.source===getPlane()?.source)points.push(...tri.pts)
 }else if(components().length||selected!=='stock'){
  for(const tri of view.tris)if(tri.id===selected)points.push(...tri.pts)
  for(const edge of view.edges)if(edge.id===selected)points.push(...edge.poly)
 }else return view.setView('fit')
 if(!points.length)return msg('Bir düz yüz, delik, cep veya bileşen seç.')
 let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity
 for(const p of points){
  const [x,y]=view.project(p);l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)
 }
 view.frame((l+r)/2,(t+b)/2,Math.max(1,r-l),Math.max(1,b-t))
}
function cancel(){
 if(!gesture)return
 gesture.abort();gesture=null;view.overlay=null;view.canvas.classList.remove('vis-picking');view.invalidate(false)
}
function pick(kind,onFace){
 cancel()
 const c=view.canvas,box=c.getBoundingClientRect()
 gesture=new AbortController()
 const opt={capture:true,signal:gesture.signal}
 let start=null,end=null
 c.classList.add('vis-picking')
 const pos=e=>[e.clientX-box.left,e.clientY-box.top]
 c.addEventListener('pointerdown',e=>{
  if(e.button!==0)return
  e.stopImmediatePropagation();e.preventDefault()
  c.setPointerCapture(e.pointerId);start=end=pos(e)
 },opt)
 c.addEventListener('pointermove',e=>{
  if(!start)return
  e.stopImmediatePropagation();end=pos(e);view.invalidate(false)
 },opt)
 c.addEventListener('pointerup',e=>{
  if(e.button!==0||!start)return
  e.stopImmediatePropagation();end=pos(e);cancel();msg('')
  const [x,y]=start,[X,Y]=end
  if(kind==='paint'){
   const hit=view.faceAt(X,Y)
   if(!hit.source)msg('Bir katı yüzü seç.',true)
   onFace(hit.source?hit:null)
  }else if(kind==='target'){
   const p=view.faceAt(X,Y).point
   if(!p)return msg('Katı üzerinde bir nokta seç.')
   view.remember();view.target=p;view.offset=[0,0];view.invalidate()
  }else if(Math.abs(x-X)>5&&Math.abs(y-Y)>5)view.frame((x+X)/2,(y+Y)/2,Math.abs(X-x),Math.abs(Y-y))
 },opt)
 c.addEventListener('pointercancel',cancel,opt)
 document.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopImmediatePropagation();cancel();msg('')}},opt)
 document.addEventListener('pointerdown',e=>{if(e.target!==c)cancel()},opt)
 if(kind==='region')view.overlay=ctx=>{
  if(!start)return
  ctx.save();ctx.fillStyle='#2386d629';ctx.strokeStyle='#116cc1';ctx.setLineDash([5,3])
  const args=[start[0],start[1],end[0]-start[0],end[1]-start[1]]
  ctx.fillRect(...args);ctx.strokeRect(...args);ctx.restore()
 }
 msg(kind==='paint'?'Renk ve opaklık için bir yüz seç. Esc ile vazgeç.':kind==='target'?'Kamera hedefi için modelde bir noktaya tıkla.':'Yaklaşmak istediğin alanı sürükleyerek seç.')
}
function command(action){
 cancel()
 const key=action.slice(4)
 if(key==='views')return viewMenu()
 if(key==='dimetric'||key==='trimetric'){view.setView(key);label(key==='dimetric'?'Dimetrik':'Trimetrik');return}
 if(key==='previous'){if(view.previous()){label('Önceki');refresh()}else msg('Önceki görünüm yok.');return}
 if(key==='standard'||key==='default'){
  const cfg=settings()
  if(key==='standard')cfg.standard=view.camera();else delete cfg.standard
  saveSettings(cfg);restore('edit');face('front');return
 }
 if(key==='saved')return saved()
 if(key==='multi')return multiple()
 if(key==='camera')return camera()
 if(key==='selection')return selection()
 if(key==='target'||key==='region')return pick(key)
 if(key==='perspective'){view.remember();view.perspective=!view.perspective;view.invalidate();refresh();return}
 if(key==='style')return style()
 if(key==='details')return details()
 if(key==='color')return color()
 if(key==='light')return light()
 if(key==='png'){
  view.draw();view.canvas.toBlob(blob=>blob?download(blob,'.png'):msg('PNG oluşturulamadı.',true),'image/png')
 }
}
function frameAxes(rotation){
 const [a,b,c]=rotation.map(x=>x*D)
 const A=Math.cos(a),B=Math.cos(b),C=Math.cos(c),s=Math.sin(a),t=Math.sin(b),u=Math.sin(c)
 return [[C*B,u*B,-t],[C*t*s-u*A,u*t*s+C*A,B*s],[C*t*A+u*s,u*t*A-C*s,B*A]]
}
function profilePoints(p){
 if(p.bulges&&SketchPad.sample)return SketchPad.sample(p)
 if(p.type==='polygon')return p.points
 const t=(p.angle||0)*D,c=Math.cos(t),s=Math.sin(t),points=[]
 const radius=p.r??(p.h/2),shift=p.type==='slot'?(p.w-p.h)/2:0
 for(let i=0;i<=80;i++){
  const a=i*Math.PI/40
  const x=(p.rx??radius)*Math.cos(a)+(i>20&&i<61?-shift:shift),y=(p.ry??radius)*Math.sin(a)
  points.push([p.x+x*c-y*s,p.y+x*s+y*c])
 }
 return points
}
function callouts(ctx,v,labels){
 if(!labels.length)return
 ctx.save()
 ctx.font='600 11px system-ui';ctx.textBaseline='middle';ctx.setLineDash([])
 const limit=Math.floor((v.H-92)/21),width=Math.min(v.W*.42,265)
 if(limit<1||width<50){ctx.restore();return}
 let missed=0
 for(const side of [false,true]){
  const rows=labels.filter(row=>(row.x>=v.W/2)===side)
    .sort((a,b)=>a.y-b.y)
  missed+=Math.max(0,rows.length-limit)
  let top=45
  for(const [i,item] of rows.slice(0,limit).entries()){
   const w=Math.min(width,ctx.measureText(item.label).width+15)
   const edge=side?v.W-9:9
   const x=side?edge-w:edge,y=Math.max(top,Math.min(item.y,v.H-47-(Math.min(rows.length,limit)-i-1)*21))
   top=y+21
   ctx.strokeStyle='#477da3';ctx.lineWidth=1
   ctx.beginPath();ctx.moveTo(item.x,item.y);ctx.lineTo(side?x:x+w,y);ctx.stroke()
   ctx.beginPath();ctx.arc(item.x,item.y,2,0,Math.PI*2);ctx.fillStyle='#136394';ctx.fill()
   ctx.fillStyle='#f8fdfff5';ctx.fillRect(x,y-9,w,18);ctx.strokeRect(x,y-9,w,18)
   ctx.fillStyle='#133c60';ctx.fillText(item.label,x+6,y,w-12)
  }
 }
 if(missed){ctx.fillStyle='#24516b';ctx.fillText('+'+missed+' etiket · ağaçtan unsur seç',12,26)}
 ctx.restore()
}
const relationNames={Horizontal:'Yatay',Vertical:'Düşey',Parallel:'Paralel',Perpendicular:'Dik',
 Equal:'Eşit',Collinear:'Eşdoğrusal',Concentric:'Eşmerkezli',EqualRadius:'Eşit R',AlignX:'Yatay hiza',
 AlignY:'Düşey hiza',SymX:'X simetri',SymY:'Y simetri',SymOrigin:'O simetri',PointOnLine:'Üzerinde',
 Midpoint:'Orta nokta',Tangent:'Teğet',SymLine:'Simetri',Intersection:'Kesişim',Distance:'Boy',
 Diameter:'Ø',Radius:'R',Angle:'Açı',Angle2:'Açı',Length:'Mesafe'}
function drawGuides(ctx,v){
 if(!v.mesh||!v.look)return
 const d=v.look.details,r=v.span*.31,m=v.model
 const colors=['#bd3445','#14764b','#155cb9']
 const map=(p,u,w)=>p.origin.map((x,i)=>x+u*p.u[i]+w*p.v[i])
 const path=(points,color,dash=[],closed=false,fill=false)=>{
  if(points.length<2)return
  ctx.setLineDash(dash);ctx.beginPath()
  points.forEach((p,i)=>{const [x,y]=v.project(p);if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y)})
  if(closed)ctx.closePath()
  if(fill){ctx.fillStyle=color+'12';ctx.fill()}
  ctx.strokeStyle=color;ctx.stroke()
 }
 const dot=(p,color,size=3)=>{
  const [x,y]=v.project(p)
  ctx.setLineDash([]);ctx.beginPath();ctx.arc(x,y,size,0,2*Math.PI)
  ctx.fillStyle=color;ctx.fill();ctx.strokeStyle='white';ctx.stroke()
 }
 const text=(p,s,color)=>{
  const [x,y]=v.project(p);ctx.lineWidth=3;ctx.strokeStyle='#fffffff2';ctx.fillStyle=color
  ctx.strokeText(s,x+5,y-5);ctx.fillText(s,x+5,y-5);ctx.lineWidth=1.3
 }
 ctx.save();ctx.lineWidth=1.3;ctx.font='600 11px system-ui';ctx.lineJoin='round'
 if(d.planes){
  const ref=['XY','YZ','ZX'].map((name,i)=>({name,plane:{origin,u:axes[i],v:axes[(i+1)%3]}}))
  for(const {name,plane:p} of ref.concat(m?.refs||[])){
   const poly=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>map(p,x*r,y*r))
   path(poly,'#327bb6',[5,3],true,true);text(poly[2],name,'#185889')
  }
 }
 if(d.axes)for(const [i,a] of axes.entries())path([add(origin,a,-2*r),add(origin,a,2*r)],colors[i],[8,4,2,4])
 const visible=(v.mesh.components||[]).filter(c=>c.faceCount)
 if(d.frames||d.origin){
  for(const {position,rotation} of [{position:origin,rotation:origin},...visible]){
   if(d.frames)frameAxes(rotation).forEach((a,i)=>{
    const end=add(position,a,r*.38);path([position,end],colors[i]);text(end,'XYZ'[i],colors[i])
   })
   if(d.origin){dot(position,'#c2411b',4);text(position,'O','#b34017')}
  }
 }
 if(d.box){
  const corners=Array.from({length:8},(_,i)=>v.lo.map((x,k)=>i&(1<<k)?v.hi[k]:x))
  for(const [i,p] of corners.entries())for(const j of [1,2,4])if(!(i&j))path([p,corners[i+j]],'#286590',[5,3])
 }
 if(d.curves||d.points||d.temp){
  const seen=new Set()
  if(d.temp)for(const {component,axis,center} of v.mesh.rotationAxes||[]){
   if(component&&!visible.some(c=>c.id===component))continue
   const key=[...center,...axis].map(x=>x.toFixed(6)).join('/')
   if(seen.has(key))continue
   seen.add(key)
   path([add(center,axis,-r),add(center,axis,r)],'#b9580a',[8,3,2,3])
  }
  if(d.curves){
   for(const poly of v.mesh.threadLines||[])path(poly,'#8634b5')
   for(const g of v.mesh.camPlacement?[]:v.guidePreview||project?.display?.guides||[])if(!g.hidden){
    if(g.path.length>1)path(g.path,'#8634b5')
    else dot(g.path[0],'#8634b5')
    text(g.path[0],g.name,'#6c328e')
   }
  }
  for(const poly of v.mesh.edges||[]){
   if(!poly.length)continue
   if(d.curves&&poly.length>2)path(poly,'#8634b5')
   if(d.points)for(const p of [poly[0],poly.at(-1)]){
    const key=p.join(',');if(!seen.has(key)){seen.add(key);dot(p,'#152d72')}
   }
   if(!d.temp||v.mesh.rotationAxes||poly.length<12||Math.hypot(...add(poly[0],poly.at(-1),-1))>1e-4)continue
   const a=poly[0],b=poly[Math.floor(poly.length/3)],c=poly[Math.floor(poly.length*2/3)]
   const sub=(x,y)=>add(x,y,-1),scalar=(x,y)=>x.reduce((s,z,i)=>s+z*y[i],0)
   const cross=(a,b)=>a.map((_,i)=>a[(i+1)%3]*b[(i+2)%3]-a[(i+2)%3]*b[(i+1)%3])
   const u=sub(b,a),w=sub(c,a),n=cross(u,w),l=scalar(n,n)
   if(l<1e-14)continue
   const center=add(add(a,cross(w,n),scalar(u,u)/(2*l)),cross(n,u),scalar(w,w)/(2*l))
   const radius=Math.hypot(...sub(a,center))
   if(poly.some(p=>Math.abs(Math.hypot(...sub(p,center))-radius)>1e-4))continue
   path([add(center,n,-r/Math.sqrt(l)),add(center,n,r/Math.sqrt(l))],'#b9580a',[8,3,2,3])
  }
 }
 const labels=[]
 if(d.sketch||d.curves||d.featureDims||d.relations||d.bends)for(const part of v.mesh.components?visible:[v.mesh]){
  const comp=part.id?m.components.find(c=>c.id===part.id):null,spec=comp?.model||m
  const basis=comp?frameAxes(part.rotation):axes
  const world=p=>comp?p.reduce((sum,x,i)=>add(sum,basis[i],x),part.position):p
  const active=v.selected&&v.selected!=='stock'?v.selected:null
  const show=id=>!active||active===(comp?.id||id)
  const fmt=x=>Number(x.toFixed(3)).toLocaleString('tr-TR',{maximumFractionDigits:3})
  const mm=x=>fmt(x)+' mm'
  const annotate=(p,s,name)=>{
   const [x,y]=v.project(world(p))
   if(x<0||y<0||x>v.W||y>v.H)return
   labels.push({x,y,label:(d.names?[comp?.name,name].filter(Boolean).join(' · ')+' · ':'')+s})
  }
  if(d.sketch)for(const poly of part.sketchPaths||[])path(poly.map(world),'#0d50ce',[5,2])
  if(d.curves)for(const poly of part.guideCurves||[])path(poly.map(world),'#8634b5')
  if(d.bends&&spec?.sheet&&Sheet.bendLines){
   for(const [a,b] of Sheet.bendLines(spec.sheet))path([world(a),world(b)],'#ae4d09',[8,4,2,4])
  }
  if(d.featureDims){
   for(const [i,f] of (spec.features||[]).entries()){
    if(f.node?.off||!show(f.id))continue
    const size=f.type==='hole'?'Ø'+mm(f.d):fmt(f.w)+' × '+mm(f.h)+(f.r?' R'+fmt(f.r):'')
    annotate([f.x,f.y,0],size+(f.through?' ↧ Tümü':' ↧ '+mm(f.depth)),f.node?.label||((f.type==='hole'?'Delik ':'Cep ')+(i+1)))
   }
   if(spec.sheet&&show('stock'))annotate(origin,'t '+mm(spec.sheet.t)+' · R'+mm(spec.sheet.r),'Sac')
   if(spec.stock?.r&&show('stock'))annotate([spec.stock.w/2-spec.stock.r,spec.stock.h/2,0],'R'+mm(spec.stock.r),'Plaka')
  }
  for(const [index,step] of [spec?.base,...spec?.operations||[]].entries()){
   if(!step?.profile||step.node?.off)continue
   const p=step.plane||{origin:[0,0,step.z||0],u:axes[0],v:axes[step.kind==='revolve'?2:1]}
   const frame=step.plane?{...p,origin:add(p.origin,p.normal,step.z||0)}:p
   const locate=([x,y])=>map(frame,x,y)
   const contours=[step.profile,...step.innerProfiles||[]]
   if(d.sketch){
    if(!part.sketchPaths?.length)for(const profile of contours){
     if(['polygon','circle','ellipse','slot'].includes(profile.type))
      path(profilePoints(profile).map(locate).map(world),'#0d50ce',[5,2],!step.open)
    }
    for(const g of step.guides||[]){
     const points=g.points.map(locate).map(world)
     if(points.length===1)dot(points[0],'#2b7697')
     else path(points,'#2b7697',g.kind==='center'?[10,3,2,3]:[3,3])
    }
   }
   if(!show(index?'@s'+(index-1):'stock')||(!d.featureDims&&!d.relations))continue
   const title=step.node?.label||('Eskiz '+(index||'ana'))
   const markers=[]
   for(const [j,profile] of contours.entries()){
    const pts=profile.points||[[profile.x||0,profile.y||0]]
    markers.push(...pts)
    if(!d.featureDims)continue
    const size=profile.type==='circle'?'Ø'+mm(profile.r*2):profile.type==='ellipse'&&profile.rx!=null?fmt(profile.rx*2)+' × '+mm(profile.ry*2):
     ['slot','rect','ellipse'].includes(profile.type)?fmt(profile.w)+' × '+mm(profile.h):''
    const depth=j?'':step.kind==='revolve'?fmt(step.angle)+'°':step.kind==='extrude'?
     (step.end==='through'?'↧ Tümü':!step.end||step.end==='blind'?'↧ '+mm(Math.abs(step.length)):''):''
    if(size||depth)annotate(locate(pts[0]),[size,depth].filter(Boolean).join(' '),title)
   }
   for(const [i,row] of (step.relations||[]).entries()){
    const isDim=Number.isFinite(row.v)
    if(!markers[row.a]||!(isDim?d.featureDims:d.relations))continue
    const name=relationNames[row.t]||row.t
    const ids=[row.a,row.b,row.c].filter(Number.isInteger).map(k=>k+1).join('–')
    const label=isDim?name+' '+(row.t.startsWith('Angle')?fmt(row.v)+'°':mm(row.v)):name+' '+ids
    annotate(locate(markers[row.a]),row.ref?'('+label+')':label,title+' / '+(i+1))
   }
  }
 }
 callouts(ctx,v,labels)
 if(d.centroid&&vector(v.mesh.centroid)){
  const p=Materials.centroid(v.mesh)
  dot(p,'#ab3906',7);dot(p,'#ffbc25',3);text(p,'Kütle merkezi','#a83b0c')
 }
 ctx.restore()
}
return {tools,command,cancel,persistent,restore,addGuide}
})()
