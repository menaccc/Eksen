
'use strict'
const studioIcons={
 sketch:'M4 3h10M3 4v16h16v-8M7 17l1-4L18 3l3 3-10 10zM16 5l3 3M8 13l3 3',
 extrude:'M3 12l9-4 9 4-9 4zM3 12v5l9 4 9-4v-5m-9 4v5M12 11V2M9 5l3-3 3 3',
 revolve:'M12 2v20M8 5C-1 6 1 16 8 17M5 13l3 4-5 1M16 3v6l5 3v7h-5z',
 fillet:'M4 4v16h16M4 13A9 9 0 0 1 13 4h7M9 12a4 4 0 0 1 4-4',
 chamfer:'M4 4v16h16M4 13l9-9h7M9 14l5-5',
 assembly:'M4 6l6-3 6 3-6 3zM4 6v6l6 3 6-3V6M10 9v6M13 14l4 2 5-3-5-2-1 1M22 13v6l-5 3-5-3v-5M17 16v6',
 link:'M10 13a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-3 3M14 11a4 4 0 0 0-6 0l-4 4a4 4 0 1 0 6 6l3-3',
 lock:'M5 10h14v11H5zM8 10V6a4 4 0 0 1 8 0v4M12 14v3',
 back:'M4 11h12a5 5 0 0 1 0 10h-4M9 5l-6 6 6 6',
 explode:'M3 8V3h5M3 3l7 7M21 16v5h-5M14 14l7 7M3 16v5h5M10 14l-7 7M16 3h5v5M14 10l7-7'
}
const stepNames={extrude:'Ekstrüzyon',revolve:'Döndürme',chamfer:'Chamfer',fillet:'Fillet'}
const sampleInfo=[['box','Delik ve cepler · 144 × 96 mm'],['disc','Disk · Ø112 mm'],['revolve','Revolve · Fillet'],['extrude','Extrude · Fillet · Chamfer'],['assembly','Montaj · Eş eksenli iki parça'],['cam','2 pafta · 4 CAM işlemi · 110 × 70 mm'],['disc','Tam tanımlı eskiz · 5 CAM işlemi'],['layer','Asimetrik sac · 2 büküm · 3 kesim'],['hole','Konik havşa ve iki silindirik kademe'],['play','Hareket etüdü · 4 sn'],['loft','Eksenleri farklı dört kesit'],['thread8','Ø18 mm · 1,5 mm adım · sağ diş'],['beam8','1 m çubuk · 100 N uç yükü'],['mark8','4 CAM işlemi · yazı kazıma'],['assembly','Pim dizisi · 9 bileşen · 3 patlatma adımı'],['layer','Z sac · kademe, çentik ve köşe kesimleri'],['shade','3B CAM · Kaba işleme ve finiş'],['pocket','CAM · Serbest cep ve dış kontur'],['box','CAM · Ham kütük ve işleme payları']]
let edgeTool=null,componentSession=null,spread=0
const steps=()=>model().operations||[],rounds=()=>model().finishing||[],components=()=>model().components||[]
const camSurface=()=>window.AutoCam36?.surface()||mesh
const camShape=()=>camSurface().camModel||model()
const canCam=()=>!!camSurface()?.camModel
const chosenPart=()=>components().find(c=>c.id===selected)
const specAt=id=>id==='stock'?model().base:id.startsWith('@s')?steps()[Number(id.slice(2))]:null
const roundAt=id=>id.startsWith('@f')?rounds()[Number(id.slice(2))]:null
const labelSpec=s=>(s.plane&&s.kind==='extrude'?(s.mode==='cut'?'Kesim':'Çıkıntı'):stepNames[s.kind])+(s.plane&&s.kind==='extrude'?'':s.mode==='add'?' +':s.mode==='cut'?' −':'')
const specSize=s=>s.end==='through'?'Tümü':s.kind==='revolve'?nice(s.angle)+'°':nice(s.plane?Math.abs(s.length):s.length)+' mm'
const rightTitle=(ic,t,sub)=>`<h2>${I('sliders')} Özellikler</h2><div class="topcard">${I(ic)}<div><b>${esc(t)}</b><small>${esc(sub)}</small></div></div>`
const errorBox='<div id="formerr" class="err"></div>'
const confirmBtn=(label='Uygula')=>`<button type="submit" class="primary">${I('check')}${label}</button>`
function validateSelection(id){
 if(components().length)return components().some(c=>c.id===id)?id:components()[0].id
 if(!id)return 'stock'
 return Draft13.get(id)||specAt(id)||roundAt(id)||features().some(f=>f.id===id)?id:'stock'
}
function sampleDialog(adding){
 const list=examples.map((p,i)=>[(adding?'insert-':'sample-')+i,sampleInfo[i][0],p.name,sampleInfo[i][1]]).filter((_,i)=>!adding||!examples[i].model.components)
 if(adding){list.unshift(['import-part','open','Dosyadan ekle','STEP, STP veya Eksen parçası'])}
 options(adding?'Montaja parça ekle':'Örnekler',list)
}
function startBar(){
 return componentSession?btn('assembly','back','Montaja dön','secondary')+btn('discard-part','close','Vazgeç')+'<b></b>':''
}
function tools(){renderRibbon()}
function treeNode(id,ic,label,sub){
 return `<button class="node ${selected===id&&!draft?'active':''}" data-do="node" data-id="${esc(id)}" title="${esc(label)}">${I(ic)}<span class="el">${esc(label)}</span><small>${esc(sub)}</small></button>`
}
function tree(){
 const s=stock(),base=model().base
 const rows=model().sketchOnly?[]:[model().member?treeNode('stock','box',Member.label(model().member),nice(Member.length(model().member))+' mm'):model().sheet?treeNode('stock','layer','Sac levha',''):model().exchange?.route?treeNode('stock','routeIcon','Güzergâh','3B'):model().exchange?treeNode('stock','cube','İçe aktarılan',(model().exchange.source||'step').toUpperCase()):base?treeNode('stock',base.kind,labelSpec(base),specSize(base)):treeNode('stock',s.type==='disc'?'disc':'box',s.type==='disc'?'Disk':'Plaka',nice(s.t)+' mm')]
 const byId=new Map(features().map(f=>[f.id,treeNode(f.id,f.type,itemTitle(f),summary(f))]))
 steps().forEach((st,i)=>byId.set('@s'+i,treeNode('@s'+i,st.kind,labelSpec(st)+(st.pattern?' · Dizi':''),specSize(st))))
 rounds().forEach((r,i)=>byId.set('@f'+i,treeNode('@f'+i,r.type,stepNames[r.type]||Extra.names[r.type],stepNames[r.type]?nice(r.value)+' mm':Extra.summary(r))))
 for(const key of HistoryTools.order(model()))rows.push(byId.get(key))
 for(const row of Draft13.rows())rows.push(treeNode(row.id,'sketch',row.name,row.spec.open?'Açık yol':'Kapalı'))
 const pos=q('.tree')?.scrollTop||0
 const size=view.hi.map((v,i)=>nice(v-view.lo[i])).join(' × ')
 $('left').innerHTML=`<h2>${I('tree')} Model ağacı <span class="ct">${rows.length}</span></h2>
 <div class="tree"><div class="part">${I('down')}${I('cube')}<span class="el">${esc(project.name)}</span></div>
 ${referenceViews()}${window.Refs?.tree()||''}<div class="branch">${rows.join('')}</div></div>
 <div class="footblock"><h3>${model().sketchOnly?'Belge bilgisi':'Parça bilgisi'} ${I('info')}</h3>${model().sketchOnly?kv('Eskiz',Draft13.rows().length+' bağımsız'):kv('mm',size)+kv('Hacim',nice(mesh.volume/1000)+' cm³')+kv('Yüzey',nice(mesh.area/100)+' cm²')}</div>`
 HistoryTools.decorate()
 q('.tree').scrollTop=pos
}
function specialForm(){
 const spec=specAt(selected),finish=roundAt(selected)
 if(!spec&&!finish)return false
 if(['loft','sweep'].includes(spec?.kind))return Loft.form(spec,selected)
 if(finish&&!stepNames[finish.type])return Extra.form(finish,Number(selected.slice(2)))
 const rev=spec?.kind==='revolve',kind=spec?.kind||finish.type
 const sub=finish?finish.edges.length+' kenar':spec.mode==='cut'?'Kesme':spec.mode==='add'?'Birleştirme':'Ana gövde'
 const profile=spec?.profile,linked=window.SketchLinks?.source(spec)
 let body=''
 if(spec){
  body=`<h3>Eskiz ${I('sketch')}</h3>`+kv('Düzlem',spec.plane?planeName(spec.plane):rev?'XZ':'XY')+kv('Profil',profileInfo(profile))+(spec.end==='through'?kv('Bitiş','Boydan boya'):spec.end==='mid'?kv('Bitiş','Orta düzlem'):'')+
   (rev?kv('Dönüş ekseni',spec.axis==='line'?spec.axisPoints.map(p=>p.map(n=>nice(n)).join(' / ')).join(' → '):spec.plane?spec.axis.toUpperCase():spec.axis==='y'?'Z':'X'):'')+
   '<div class="actions">'+btn('edit-profile',linked?'link':'sketch',linked?esc(linked.name)+' · Düzenle':'Unsur profilini düzenle','secondary fullbtn')+'</div>'
 }else body=`<h3>Kenar seçimi ${I(kind)}</h3>`+kv('Kenarlar',finish.edges.length+' adet')+
   '<div class="actions">'+btn('edit-finish',kind,'Seçimi düzenle','secondary fullbtn')+'</div>'
 const items=spec?[rev?['angle','Açı',spec.angle,'°']:['length',spec.end==='through'?'Yön':'Mesafe',spec.length],['z',spec.plane?'Ofset':'Başlangıç Z',spec.z]]:[['value',kind==='fillet'?'Yarıçap':'Pah mesafesi',finish.value,'mm','full']]
 $('right').innerHTML=rightTitle(kind,spec?.plane?labelSpec(spec):stepNames[kind],sub)+`<div class="pane">${body}</div>
 <form class="pane" id="editor"><h3>Ölçüler</h3><div class="fields">${fields(items)}</div>${errorBox}
 <div class="actions">${selected==='stock'?'':btn('delete','trash','','danger','Sil')}${confirmBtn()}</div></form>`
 const form=$('editor')
 if(linked){const z=form.elements.namedItem('z');z.disabled=true;z.closest('label').hidden=true}
 const assign=spec?Manager9.specFields(form,spec):target=>Object.assign(target,values(form))
 form.oninput=()=>{form.dataset.changed='1';$('formerr').textContent=''}
 Manager9.bind(form,()=>{
  const p=clone(project),ix=Number(selected.slice(2))
  const target=selected==='stock'?p.model.base:finish?p.model.finishing[ix]:p.model.operations[ix]
  assign(target)
  return [p,selected,true]
 })
 return true
}
async function openSketch(kind,action,index=null,shape=null,tool=''){
 if(!sketchReady()||q('dialog.eskiz[open]'))return
 const origin=project,savedPlane=getPlane(),savedPoint=clickedPoint
 const editing=index!==null,allowBoolean=action!=='base'
 const spec=editing?clone(specAt(index)):{kind,profile:null,mode:action,length:action==='add'?-10:20,angle:360,z:0,axis:'y'}
 const isNew=!editing&&!allowBoolean
 if(!editing&&allowBoolean){
  spec.finishCount=rounds().length
  if(getPlane())faceDefaults(spec,getPlane(),shape)
 }
 if(!spec.plane&&allowBoolean&&!editing&&kind==='extrude'&&model().exchange){
  const [lo,hi]=mesh.bounds
  spec.z=hi[2]
  if(action==='cut')spec.length=+(hi[2]-lo[2]).toFixed(6)
  if(shape==='circle'){
   const center=i=>+((lo[i]+hi[i])/2).toFixed(6)
   spec.profile={type:'circle',x:center(0),y:center(1),r:Math.max(.1,+((Math.min(hi[0]-lo[0],hi[1]-lo[1]))*.08).toFixed(3))}
  }
 }
 let solidModel=allowBoolean?model():null,solidMesh=allowBoolean?mesh:null
 if(editing&&allowBoolean&&spec.plane&&index!=='stock'){
  // Resolve the supporting face on the solid just before this operation.
  // Later cuts can renumber faces or remove the original face altogether.
  busy(true)
  try{
   const previous=HistoryTools.before(model(),index)
   const built=await api('mesh',{model:previous})
   solidModel=built.model||previous
   solidMesh=built.mesh
  }catch(e){showError(errorText(e));return}
  finally{busy(false)}
  if(origin!==project)return
 }
 // Keep edits aligned with the current stock, not the saved Z snapshot.
 const link=spec.plane?.stockFace
 if(editing&&link&&model().stock){
  const z=link.side==='top'?0:-model().stock.t
  const face=solidMesh?.planes?.filter(p=>p.stockSide===link.side)||[]
  spec.plane={...spec.plane,id:face.length===1?face[0].id:spec.plane.id,
   origin:[...spec.plane.origin.slice(0,2),z]}
 }
 resetTool();if(mode==='design')render()
 if(editing&&spec.profile?.type==='periodic-spline')return Draft13.editClosedSolid(spec,index)
 window.SketchPad.open({viewer:view,spec,allowBoolean,mesh:solidMesh,solidModel,camera:view.camera(),onCancel:()=>{
  if(origin===project&&savedPlane)setWorkingPlane(savedPlane,savedPoint)
 },onApply:async fresh=>{
  if(project!==origin)throw Error('Etkin belge değişti. Çizimi yeniden aç.')
  if(isNew&&!componentSession){
   return Documents.newPart({name:stepNames[fresh.kind]+' parçası',model:{base:fresh},cam:{...baseCam,op:'profile'},setups:{}})
  }
  const p=clone(project)
  let id='stock'
  if(isNew){
   p.model={base:fresh}
   p.cam={...baseCam,op:'profile'};p.setups={}
  }else if(editing){
   id=index
   window.SketchLinks?.fromFeature(p,specAt(index),fresh)
   if(index==='stock')p.model.base=fresh
   else p.model.operations[Number(index.slice(2))]=fresh
  }else{
   p.model.operations??=[]
   id='@s'+p.model.operations.length
   p.model.operations.push(fresh)
  }
  const ok=await apply(p,id,true,'edit',true)
  if(ok)q('#left .node.active')?.scrollIntoView({block:'nearest'})
  return ok
 }})
 if(tool)q(`dialog.eskiz[open] [data-sk="${tool}"]`)?.click()
}
function endFinish(){
 if(!edgeTool)return
 edgeTool=null;view.onEdge=null;view.setEdges([])
 if(mesh)view.setMesh(mesh,false)
}
async function startFinish(type,index=-1){
 const preselect=index<0&&Select9.kind()==='edge'?Select9.items().filter(k=>mesh.edgeIds.includes(k)):[]
 resetTool()
 const existing=index<0?null:rounds()[index]
 let surface=mesh
 if(existing){
  busy(true)
  try{
   const m=HistoryTools.before(model(),'@f'+index)
   surface=(await api('mesh',{model:m})).mesh
  }catch(e){showError(errorText(e));return}
  finally{busy(false)}
 }
 const ids=existing?.keys?existing.keys.map(k=>surface.edgeIds[surface.edgeKeys.indexOf(k)]).filter(Boolean):existing?.edges||preselect
 edgeTool={type,index,surface,ids:[...ids],value:existing?.value??(type==='fillet'?2:1),preview:false}
 activeTool=type;view.setMesh(surface,false)
 view.onEdge=toggleEdge
 render()
 $('right').scrollTop=0
 $('bottom').innerHTML=`<div class="pill">${I(type)}<span id="edgeHint"></span>${btn('cancel','close','','','Vazgeç')}</div>`
 refreshEdges()
}
function toggleEdge(id){
 const t=edgeTool
 if(waiting||!t||t.preview)return
 if(t.ids.includes(id))t.ids=t.ids.filter(k=>k!==id)
 else t.ids.push(id)
 refreshEdges()
}
function refreshEdges(){
 const t=edgeTool
 view.setEdges(t.preview?[]:t.ids)
 $('formerr').textContent=''
 $('edgeHint').textContent=t.preview?'Önizleme':t.ids.length?t.ids.length+' kenar seçili':'Modelden kenar seç'
 $('edges').innerHTML=t.ids.map(id=>btn('unpick-'+id,'close','#'+id,'','Seçimi kaldır',t.preview)).join('')
 $('edgePicker').disabled=t.preview
 $('edgePicker').value=''
 $('edgeTry').innerHTML=t.preview?I('back')+'Seçime dön':I('eye')+'Önizle'
 $('edgeTry').disabled=!t.ids.length
 $('edgeApply').disabled=!t.ids.length
 $('editor').elements.value.disabled=t.preview
}
function finishForm(){
 const t=edgeTool,fillet=t.type==='fillet'
 $('right').innerHTML=rightTitle(t.type,stepNames[t.type],fillet?'Kenar yuvarlama':'Eşit mesafeli pah')+`<form id="editor" class="pane">
 <div class="fields">${fields([['value',fillet?'Yarıçap':'Pah mesafesi',t.value,'mm','full']])}
 <label class="field full">Kenarlar<select id="edgePicker"><option value="">Modelden veya listeden seç</option>${t.surface.edgeIds.map(id=>`<option value="${id}">Kenar ${id}</option>`).join('')}</select></label></div>
 <div id="edges"></div>${errorBox}
 <button type="button" class="secondary fullbtn" id="edgeTry"></button>
 <div class="actions">${btn('cancel','close','','','Vazgeç')}<button id="edgeApply" type="submit" class="primary">${I('check')}Uygula</button></div></form>`
 const f=$('editor')
 $('edgePicker').onchange=e=>{if(e.target.value)toggleEdge(Number(e.target.value))}
 f.elements.value.oninput=()=>{t.value=f.elements.value.valueAsNumber;$('formerr').textContent=''}
 const result=()=>{
  const p=clone(project),st={type:t.type,value:t.value,edges:t.ids,keys:t.ids.map(id=>t.surface.edgeKeys[t.surface.edgeIds.indexOf(id)])}
  p.model.finishing??=[]
  const i=t.index<0?p.model.finishing.length:t.index
  if(p.model.finishing[i]?.node)st.node=p.model.finishing[i].node
  p.model.finishing[i]=st
  return [p,'@f'+i]
 }
 $('edgeTry').onclick=async()=>{
  if(waiting||!f.reportValidity())return
  if(t.preview){
   view.setMesh(t.surface,false);t.preview=false;view.onEdge=toggleEdge;refreshEdges();return
  }
  busy(true)
  try{
   const m=await api('mesh',{model:result()[0].model})
   view.setMesh(m.mesh,false);view.onEdge=()=>{};t.preview=true;refreshEdges()
  }catch(e){showError(errorText(e))}
  finally{busy(false)}
 }
 f.onsubmit=async e=>{
  e.preventDefault()
  if(t.ids.length)await apply(...result())
 }
}
function isStudioAction(a){
 return ['sketch','extrude','revolve','fillet','chamfer','edit-profile','edit-finish','discard-part'].includes(a)||a.startsWith('sk-')||a.startsWith('unpick-')||
 (a==='delete'&&(edgeTool||selected.startsWith('@'))&&!draft)
}
async function studioAction(a){
 if(a==='discard-part')return returnAssembly(false)
 if(a==='sketch')return requestSketch()
 if(a==='extrude'||a==='revolve')return SketchFlow.feature(a)
 if(a.startsWith('sk-')){
  const [,kind,action]=a.split('-')
  if(action==='base')return Documents.command('doc-new')
  return requestSketch('',kind,action)
 }
 if(a==='edit-profile'){const spec=specAt(selected);if(!spec)return;const source=window.SketchLinks?.source(spec);if(source)return Draft13.edit(source);if(['loft','sweep'].includes(spec.kind))return Loft.edit(spec,selected);return openSketch(spec.kind,spec.mode,selected)}
 if(a==='fillet'||a==='chamfer')return startFinish(a)
 if(a==='edit-finish'&&!stepNames[roundAt(selected).type])return Extra.edit(roundAt(selected),Number(selected.slice(2)))
 if(a==='edit-finish')return startFinish(roundAt(selected).type,Number(selected.slice(2)))
 if(a.startsWith('unpick-'))return toggleEdge(Number(a.slice(7)))
 if(a==='delete'){
  if(edgeTool)return
  const p=clone(project)
  HistoryTools.reorder(p,HistoryTools.order(p.model).filter(k=>k!==selected))
  await apply(p,'stock',true)
 }
}
function makeComponent(p,anchor=false){
 return {id:newId(),name:cleanName(p.name),model:clone(p.model),...partCam(p,p.model),...window.Linked30?.bind(p),fixed:anchor,position:[0,0,0],rotation:[0,0,0],mate:null}
}
async function enterAssembly(source=project,ref9=Documents.original9()){
 if(!source?.model||source.model.components||source.model.sketchOnly)throw Error('İlk bileşen için bir katı parça seç.')
 const part=makeComponent(source,true)
 if(ref9&&!part.links9?.some(x=>x.sha256===ref9.sha256))part.links9=[ref9,...(part.links9||[])]
 const p={version:2,name:cleanName(source.name.slice(0,55)+' montajı'),model:{components:[part]}}
 return Documents.newPart(p)
}
async function editComponent(){
 const c=chosenPart()
 if(!c)return
 if(window.Linked30?.read(c))return Linked30.command('source30-open',c)
 const save={id:c.id,project:clone(project),dirty,back:historyBack,next:historyNext}
 componentSession=save
 if(!await apply({version:2,name:c.name,model:clone(c.model),...partCam(c,c.model)},'stock',true,'reset'))componentSession=null
}
async function returnAssembly(keep){
 const ctx=componentSession
 if(!ctx)return
 const p=clone(ctx.project),c=p.model.components.find(x=>x.id===ctx.id)
 const changed=keep&&(!same(c.selectionSets9,project.selectionSets9)||c.name!==project.name||!same(c.model,model())||!same(c.cam,project.cam)||!same(c.setups,project.setups)||!same(c.material,project.material)||!same(c.materials,project.materials)||!same(c.costs,project.costs)||!same(c.quality,project.quality)||!same(c.audit,project.audit)||!same(c.study,project.study)||!same(c.jobs,project.jobs)||!same(c.checks,project.checks)||c.density!==project.density||!same(c.display,project.display)||!same(c.drawings,project.drawings))
 if(changed){c.model=clone(model());c.name=project.name;delete c.material;delete c.materials;delete c.density;delete c.selectionSets9;Object.assign(c,partCam(project,c.model))}
 componentSession=null
 if(await apply(p,c.id,true,'history')){
  historyBack=ctx.back;historyNext=ctx.next
  if(changed){historyBack.push(ctx.project);historyNext=[]}
  dirty=ctx.dirty||changed;render()
 }else componentSession=ctx
}
async function insertComponent(p,loaded=null){
 return Insert26.add(p,loaded)
}
const mates={free:'Serbest',coaxial:'Eş eksenli',top:'Üste oturt',bottom:'Alta oturt'}
function renderAssemblyTools(){
 const parts=components()
 $('tools').innerHTML=startBar()+btn('add-part','plus','Parça ekle','secondary')+
 (parts.length>=250||mesh.faces?.length>=24000?btn('light42','eye',view.full42?'Tam ayrıntı':'Otomatik ayrıntı',view.full42?'active':'','Harekette sadeleştirmeyi aç veya kapat'):'')+
 (window.Mates?.tools()||'')+(window.AssemblyTools?.tools()||'')+btn('bom','tree','Parça listesi')+btn('variants','copy','Varyantlar')+btn('component-edit','edit',window.Linked30?.read(chosenPart())?'Kaynağı düzenle':'Parçayı düzenle')+btn('component-copy','copy','Kopyala','nomobile')+
 btn('hist-copy','copy','Panoya al','nomobile','Seçili bileşenleri kopyala (Ctrl+C)')+btn('hist-paste','plus','Yapıştır','nomobile','Bileşenleri öteleyerek ekle (Ctrl+V)')+
 btn('component-delete','trash','Kaldır','', '',parts.length<2)+
 '<span class="grow"></span>'+btn('explode','explode','Patlatılmış görünüm',spread?'active':'','',parts.length<2)
 window.Workspace26?.assemblyTools($('tools'))
}
function renderAssembly(){
 const parts=components(),c=chosenPart(),clashes=mesh.clashes
 const names42=new Map(parts.map(x=>[x.id,x.name])),getName=id=>esc(names42.get(id)||'')
 const active=mesh.components.find(m=>m.id===selected)
 renderAssemblyTools()
 const rows=Groups7.tree()
 if(view.mesh===mesh&&model().hiddenParts?.length)view.setMesh(Groups7.filtered(mesh),true)
 $('left').innerHTML=`<h2>${I('assembly')} Montaj <span class="ct">${parts.length}</span></h2>
 <div class="tree"><div class="part">${I('down')}${I('assembly')}<span class="el">${esc(project.name)}</span></div><div class="branch">${rows}</div></div>
 ${window.Linked30?.panel(c)||''}${window.Sources42?.panel(c)||''}
 <div class="footblock"><h3>Çakışma kontrolü ${I('eye')}</h3>
 ${clashes.length?`<div class="conflicts">${clashes.map(([a,b,v])=>`<div>${getName(a)} · ${getName(b)}<strong>${nice(v)} mm³</strong></div>`).join('')}</div>`:`<div class="clearance">${I('check')} ${parts.length<2?'Tek parça':'Çakışma yok'}</div>`}</div>`
 if(window.Mate26?.panel(c)||Groups7.panel(c)||window.Mates?.render(c))return
 const target=parts.filter(p=>p.id!==selected)
 const fm=c.mate?.mode||'free'
 const choices=Object.entries(mates).map(([id,t])=>`<option value="${id}" ${fm===id?'selected':''} ${!target.length&&id!=='free'?'disabled':''}>${t}</option>`).join('')
 const labels=['X','Y','Z'],pos=active.position,rot=active.rotation
 const triplet=(prefix,v,unit)=>`<div class="axes">${fields(labels.map((l,i)=>[prefix+i,l,+v[i].toFixed(6),unit]))}</div>`
 const freedom=window.Freedom26?.analyze(model(),mesh,c.id)
 const note=freedom?.basis.length?' · Sürükleyerek taşı':c.fixed?' · Sabit':''
 const faces=target.length?btn('mate-new26','link','Montaj ilişkisi (M)','secondary fullbtn','Çakışık, paralel, eş merkezli ve diğer yüz ilişkileri')+
  '<p class="detail">Çakışık, paralel veya eş merkezli bağlamak için iki parçadan birer yüz seç.</p>':''
 $('right').innerHTML=rightTitle(c.fixed?'lock':'assembly',c.name,'Bileşen '+(parts.indexOf(c)+1)+note)+
 `<form class="pane" id="editor">${faces}<label class="check"><input type="checkbox" name="fixed" ${c.fixed?'checked':''}>Konumu sabitle</label>
 <fieldset id="place"><label class="field">Basit yerleşim<select name="mate">${choices}</select></label>
 <div id="relation"><label class="field">Referans parça<select name="target">${target.map(p=>`<option value="${esc(p.id)}" ${c.mate?.target===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label>
 <div class="fields">${fields([['offset','Ofset',c.mate?.offset??0],['spin','Z dönüşü',c.rotation[2],'°']])}</div>
 <p class="detail" id="mateInfo"></p></div>
 <div id="free"><h3>Konum</h3>${triplet('p',pos,'mm')}<h3>Dönüş</h3>${triplet('r',rot,'°')}</div></fieldset>
 ${errorBox}<div class="actions">${confirmBtn()}</div></form>
 <div class="pane"><h3>Montaj koordinatları</h3>${labels.map((l,i)=>kv(l,nice(pos[i])+' mm')).join('')}</div>`
 const f=$('editor'),el=f.elements
 function sync(){
  const free=el.mate.value==='free'
  el.fixed.disabled=!free&&!el.fixed.checked
  el.fixed.title=el.fixed.disabled?'Sabitlemek için önce Basit yerleşim alanında Serbest seç.':''
  $('place').disabled=el.fixed.checked
  $('relation').hidden=free;$('free').hidden=!free
  qa('#relation input,#relation select').forEach(n=>n.disabled=free)
  qa('#free input').forEach(n=>n.disabled=!free)
  $('mateInfo').textContent=el.mate.value==='coaxial'?'Yerel Z eksenleri çakışır. Ofset, referansın Z yönündedir.':'Parçaların Z sınırları ve merkez eksenleri hizalanır.'
 }
 el.mate.onchange=el.fixed.onchange=sync
 sync()
 f.oninput=()=>{f.dataset.changed='1';$('formerr').textContent=''}
 Manager9.bind(f,()=>{
  const p=clone(project),x=p.model.components.find(c=>c.id===selected)
  x.fixed=el.fixed.checked
  if(x.fixed&&el.mate.value!=='free')throw Error('Sabitlemek için önce Basit yerleşim alanında Serbest seç.')
  if(x.fixed||el.mate.value==='free'){
   x.mate=null
   x.position=x.fixed?pos:labels.map((_,i)=>el['p'+i].valueAsNumber)
   x.rotation=x.fixed?rot:labels.map((_,i)=>el['r'+i].valueAsNumber)
  }else{
   x.mate={target:el.target.value,mode:el.mate.value,offset:el.offset.valueAsNumber}
   x.rotation=[0,0,el.spin.valueAsNumber]
  }
  return [p,c.id,true]
 })
}


function endSpread(){
 if(!spread)return
 spread=0
 if(mesh)view.setMesh(Groups7.filtered(mesh),true)
}
function exploded(distance){
 spread=distance
 // Only a display transform. The model, collision checks and exports remain assembled.
 const data={...mesh,vertices:mesh.vertices.slice(),edges:mesh.edges.slice()}
 delete data.bounds
 const seen=new Set()
 for(const [i,part] of mesh.components.entries()){
  const delta=i*distance
  const shift=v=>[v[0],v[1],v[2]+delta]
  for(let j=part.faceStart;j<part.faceStart+part.faceCount;j++){
   for(const ix of mesh.faces[j])if(!seen.has(ix)){seen.add(ix);data.vertices[ix]=shift(mesh.vertices[ix])}
  }
  for(let j=part.edgeStart;j<part.edgeStart+part.edgeCount;j++)data.edges[j]=mesh.edges[j].map(shift)
 }
 view.setMesh(Groups7.filtered(data),true)
 $('distanceLabel').textContent=nice(distance)+' mm'
}
function toggleExplode(){
 if($('distance')){
  endSpread();$('bottom').innerHTML='';render();return
 }
 const size=mesh.bounds[1][2]-mesh.bounds[0][2]
 const max=Math.max(20,Math.ceil(size*1.7))
 $('bottom').innerHTML=`<div class="pill">${I('explode')}<input aria-label="Görsel ayırma" id="distance" type="range" min="0" max="${max}" value="${Math.round(max/2)}"><span id="distanceLabel"></span>${btn('explode','close','','','Birleştir')}</div>`
 $('distance').oninput=e=>exploded(+e.target.value)
 exploded(+$('distance').value);q('button[data-do="explode"]').classList.add('active')
}
async function assemblyAction(a,b){
 if(a==='light42'){view.full42=!view.full42;view.endNav41();view.invalidate();renderAssemblyTools();msg(view.full42?'Hareket sırasında tam ayrıntı açık.':'Büyük montajlarda otomatik sadeleştirme açık.');return}
 if(a==='explode')return toggleExplode()
 if(a==='sources42')return Sources42.review(chosenPart())
 if(a.startsWith('source30-'))return Linked30.command(a,chosenPart())
 if(a==='component-edit')return editComponent()
 if(a==='add-part')return Insert26.open()
 if(a==='import-part')return $('componentFile').click()
 if(a.startsWith('insert-'))return insertComponent(examples[Number(a.slice(7))])
 if(a==='component-copy'){
  const part=clone(chosenPart());part.name=cleanName(part.name+' kopya')
  return insertComponent(part)
 }
 if((a==='component-delete'||a==='delete')&&components().length>1){
  const p=clone(project)
  if(!Groups7.beforeDelete(p,selected))return
  p.model.components=p.model.components.filter(x=>x.id!==selected)
  for(const x of p.model.components)if(x.mate?.target===selected){
   const info=mesh.components.find(y=>x.id===y.id)
   x.position=info.position;x.rotation=info.rotation;x.mate=null
  }
  return apply(p,p.model.components[0].id,true)
 }
}
