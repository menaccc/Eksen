'use strict'
let currentPlane=null, clickedPoint=null, pendingFace='', pendingSketch=null, sectionAxis=null
const getPlane=()=>currentPlane
const frameOf=({id,origin,normal,u,v})=>({id,origin,normal,u,v})
const dot3=(a,b)=>a.reduce((t,n,i)=>t+n*b[i],0)
const minus3=(a,b)=>a.map((x,i)=>x-b[i])
const planeName=p=>p.id?'Yüz '+p.id:p.source?'Teğet düzlem':'Referans düzlemi'
const profileInfo=p=>{
 if(p.type==='circle')return 'Ø'+nice(2*p.r)+' mm'
 if(p.type==='ellipse')return 'Elips · '+nice(2*p.rx)+' × '+nice(2*p.ry)
 if(p.type==='slot')return 'Yuva · '+nice(p.w)+' × '+nice(p.h)
 if(p.type==='periodic-spline')return 'Kapalı spline · '+p.points.length+' nokta'
 return p.points.length+' kenar'
}
function resetPlane(){
 window.Measure34?.clear()
 currentPlane=clickedPoint=pendingSketch=null;pendingFace=''
 view.setFace(null)
 if(sectionAxis){view.setSection(null);sectionAxis=null}
}
function planeMessage(){
 const p=getPlane()
 if(!p)return
 $('bottom').innerHTML='<div class="pill face-actions"><span>'+planeName(p)+'</span>'+
  btn('surface-sketch','sketch',p.id?'Yüzde eskiz':'Eskiz başlat','primary','Seçili düzlemde eskiz çiz')+
  (model().sketchOnly?'':btn('surface-cut','cut','Kes')+btn('surface-hole','hole','Delik'))+
  btn('surface-normal','plane','Dik bak','','N')+btn('cancel','close','','','Seçimi kaldır')+'</div>'
}
function facePanel(p){
 const label=!p.id?planeName(p):'Yüz '+p.id
 const desc=p.id?'Düz yüz':p.source?'Eğri yüzeye teğet':'Çizim düzlemi'
 const size=window.DirectDrag?.info(p,clickedPoint)
 const area=Number.isFinite(p.area)?kv('Alan',nice(p.area)+' mm²'):''
 const axes=['X','Y','Z'],i=p.normal.findIndex(v=>Math.abs(v)>.999999)
 const axis=i<0?'Eğik':(p.normal[i]>0?'+':'−')+axes[i]
 const tool=(k,ic,t,hint)=>btn('draw-'+k,ic,t,'',hint)
 $('right').innerHTML='<h2>'+I('plane')+'Seçili yüz ve düzlem'+btn('cancel','close','','','Seçimi kaldır (Esc)')+'</h2>'+
  '<div class="topcard">'+I('plane')+'<div><b>'+esc(label)+'</b><small>'+desc+' · '+axis+'</small></div></div>'+
  (window.Measure34?.facePanel()||'')+
  (size?'<div class="moveHint">'+btn('context-resize','sliders',esc(size.label)+' · '+nice(size.value)+' mm','','Ölçüyü düzenle')+'Ölçüyü değiştirmek için mavi oku sürükle.</div>':'')+
  '<section class="pane facePanel"><h3>Bu yüzeyde çiz</h3><div class="faceShapes">'+
  tool('circle','circle','Daire','Merkez ve yarıçap')+tool('rect','rect','Dikdörtgen','İki köşeden dikdörtgen')+
  tool('polygon','line','Çizgi','Çizgilerle profil oluştur')+tool('center','center','Merkezden','Merkezden dikdörtgen')+
  '</div></section><section class="pane facePanel"><h3>İşlemler</h3>'+
  btn('draft13-new','sketch','Eskiz başlat','','Katı oluşturmadan bu yüzde çizimi sakla')+
  btn('surface-add','extrude','Malzeme ekle','','Kapalı bir profil çizip gövdeyi uzat')+
  btn('surface-cut','cut','Malzeme kes','','Yüzde bir profil çizip kes')+
  btn('surface-hole','hole','Delik aç','','Tıkladığın noktada boydan boya delik')+
  '</section><section class="pane facePanel">'+btn('surface-normal','plane','Dik bak <kbd>N</kbd>','','Bu düzleme dik bak')+area+'</section>'
 $('right').scrollTop=0
}
function sketchReady(){
 if(waiting||window.InlineTools?.active()||window.DirectDrag?.active())return false
 if(draft||edgeTool||$('editor')?.dataset.changed||$('mach')?.dataset.changed){
  msg('Önce düzenlemeyi uygula veya Esc ile iptal et.')
  return false
 }
 return true
}
function requestSketch(tool='',kind='extrude',action=null){
 if(mode!=='design'||!sketchReady())return
 const labels={'':'Çizim',circle:'Daire',rect:'Dikdörtgen',center:'Merkezden dikdörtgen',polygon:'Çizgi'}
 if(!Object.hasOwn(labels,tool))return
 if(model().sketchOnly||getPlane())return Draft13.edit(null,tool,action?{kind,action}:null)
 resetTool()
 pendingSketch={tool,kind,action}
 activeTool=tool?'draw-'+tool:action==='cut'?'cut-'+kind:action==='add'?kind:'surface-choose'
 render()
 $('bottom').innerHTML='<div class="pill sketch-route" role="group" aria-label="Çizim düzlemi">'+
  '<span role="status">'+(action==='cut'?'Kesim':action==='add'?'Ekle':labels[tool])+' · Yüz veya düzlem seç</span>'+
  btn('plane-top','plane','Üst','','Üst düzlem · XY')+btn('plane-front','plane','Ön','','Ön düzlem · XZ')+
  btn('plane-right','plane','Sağ','','Sağ düzlem · YZ')+btn('cancel','close','İptal','','İptal (Esc)')+'</div>'
}
function setWorkingPlane(p,point=null,measureSource=null){
 if(!sketchReady())return
 const tool=pendingSketch
 resetTool()
 if(window.Draft13?.get())selected='stock'
 currentPlane=p;clickedPoint=point
 if(measureSource!=null)window.Measure34?.selectFace(view,measureSource,point)
 view.setFace(p.id)
 render();planeMessage()
 // Reference commands orient the view immediately after setting the plane.
 // Let them finish before capturing the camera and opening the sketch.
 if(tool!==null)queueMicrotask(()=>{if(getPlane()===p)requestSketch(tool.tool,tool.kind,tool.action)})
}
async function onModelFace(id,point,feature,source){
 if(mode!=='design'||waiting||edgeTool||draft||sectionAxis)return
 if(activeTool==='measure3')return measurePoint(point,id)
 if($('editor')?.dataset.changed)return msg('Önce değişiklikleri uygula veya Esc ile iptal et.')
 if(id===null){
  if(!pendingFace&&pendingSketch===null){
   if(!window.Manager9?.showing?.())select(selected)
   else window.Select9?.clear()
  }
  return
 }
 const measureSource=!pendingFace&&pendingSketch===null&&!activeTool?source:null
 let p=mesh.planes?.find(a=>a.id===id)
 if(!p){
  if(!point)return
  if(pendingSketch!==null&&!pendingSketch.action&&!pendingSketch.tool)return msg('Bu yüz eğrisel. Eskiz için düz bir yüz seç.',true)
  // Show a cylinder's exact diameter immediately, even while its tangent is computed.
  if(measureSource!=null&&mesh.measure34?.faces?.[measureSource]){
   if(getPlane()||window.Select9?.kind())select('stock')
   window.Measure34?.selectFace(view,measureSource,point)
  }
  try{
   busy(true)
   p=await api('tangent',{model:model(),point,source})
   point=p.origin
  }catch(e){msg(errorText(e),true);return}
  finally{busy(false)}
 }
 const action=pendingFace
 selected=validateSelection(feature||'stock')
 setWorkingPlane(p,point,measureSource)
 if(action)surfaceAction(action)
}
function useReference(which){
 const refs={
  front:[[1,0,0],[0,0,1],[0,-1,0]],
  right:[[0,1,0],[0,0,1],[1,0,0]],
  top:[[1,0,0],[0,1,0],[0,0,1]]
 }
 const [u,v,normal]=refs[which]
 if(mode!=='design')return face(which)
 if(!sketchReady())return
 setWorkingPlane({id:0,origin:[0,0,0],normal,u,v});face(which)
}
function surfaceAction(a){
 if(a==='surface-normal'&&currentPlane){
  view.faceNormal(currentPlane)
  $('viewName').innerHTML=I('plane')+'Dik bakış'+I('down')
  return
 }
 if(a==='surface-choose'||a==='surface-sketch')return requestSketch()
 if(!currentPlane){
  resetTool();pendingFace=a
  render()
  $('bottom').innerHTML='<div class="pill">'+I('plane')+'Modelden düz bir yüz seç'+btn('cancel','close','','','Vazgeç')+'</div>'
  return
 }
 if(a==='holes'&&currentPlane.source)return surfaceAction('surface-hole')
 if(a==='holes')return window.Holes.open()
 if(a==='surface-hole')return openSketch('extrude','cut',null,'circle')
 if(a==='surface-cut')return requestSketch('','extrude','cut')
 if(a==='surface-add')return requestSketch('','extrude','add')
}
function faceDefaults(spec,plane,shape){
 spec.plane=frameOf(plane);spec.z=0
 if(plane.stockSide&&clickedPoint)spec.plane.stockFace={side:plane.stockSide,at:clickedPoint.slice(0,2)}
 if(spec.kind!=='extrude')return
 const xyz=clickedPoint?minus3(clickedPoint,plane.origin):[0,0,0]
 const round=x=>+x.toFixed(4)
 const ext=mesh.bounds[1].map((x,i)=>x-mesh.bounds[0][i])
 const span=b=>ext.reduce((s,x,i)=>s+Math.abs(b[i])*x,0)
 const radius=Math.max(.05,round(Math.min(span(plane.u),span(plane.v))*.08))
 spec.length=spec.mode==='add'?-10:Math.max(.1,round(span(plane.normal)*.5))
 if(shape==='circle'){
  spec.end='through'
  spec.profile={type:'circle',x:round(dot3(xyz,plane.u)),y:round(dot3(xyz,plane.v)),r:radius}
 }
}
function measure3(){
 if(activeTool==='measure3'){select(selected);return}
 resetTool();activeTool='measure3';render()
 $('bottom').innerHTML='<div class="pill">'+I('measure')+'Modelden iki nokta seç'+btn('cancel','close','','','Bitir')+'</div>'
}
function measurePoint(point,id){
 if(!point)return
 const p=mesh.planes?.find(p=>p.id===id)
 let info=''
 if(!firstPoint){
  firstPoint={point,p}
  info=(p?'Alan '+nice(p.area)+' mm² · ':'')+'İkinci noktayı seç'
 }else{
  const d=minus3(point,firstPoint.point)
  info='<strong>'+nice(Math.hypot(...d))+' mm</strong> ΔX '+nice(d[0])+' · ΔY '+nice(d[1])+' · ΔZ '+nice(d[2])
  if(p&&firstPoint.p){
   const cos=Math.abs(dot3(p.normal,firstPoint.p.normal))
   info+=cos>.999999?' · Düzlemler '+nice(Math.abs(dot3(d,p.normal)))+' mm':' · Açı '+nice(Math.acos(cos)*180/Math.PI)+'°'
  }
  firstPoint=null
 }
 $('bottom').innerHTML='<div class="pill">'+info+btn('cancel','close','','','Bitir')+'</div>'
}
function sectionTool(){
 if(sectionAxis){select(selected);return}
 const selectedPlane=getPlane()
 resetTool();render()
 if(!view.mesh)return msg('Kesit için görünür bir katı seç.')
 const frames=['X','Y','Z'].map((name,i)=>({name,axis:i,origin:[0,0,0],normal:[0,1,2].map(j=>+(j===i))}))
 if(selectedPlane)frames.push({...selectedPlane,name:'Seçili yüz'})
 for(const item of model().refs||[])frames.push({...item.plane,name:item.name})
 frames.push({name:'Açılı',custom:true,origin:view.center})
 const rows=[{index:selectedPlane?3:2,reverse:false,yaw:45,pitch:0}]
 const set=()=>{
  sectionAxis='xyz'[rows[0].index]||'plane'
  view.setSections(rows.map(row=>row.cut))
 }
 const draw=()=>{
  $('bottom').innerHTML='<div class="pill sectionbar" style="display:grid;max-width:100%;gap:6px"><div style="display:flex;align-items:center;gap:6px">'+I('cut')+'Kesit · '+rows.length+'/3<button type="button" id="secAdd" '+(rows.length===3?'disabled':'')+'>+ Düzlem</button><div style="flex:1"></div>'+btn('section','close','','','Kesiti kapat')+'</div><div id="secRows"></div></div>'
  $('secAdd').onclick=()=>{rows.push({index:rows.length-1,reverse:false,yaw:45,pitch:0});draw()}
  for(const [idx,row] of rows.entries()){
   const bar=document.createElement('div'),suffix=idx||''
   bar.style.cssText='display:flex;flex-wrap:wrap;gap:5px;align-items:center;margin:3px 0'
   bar.innerHTML='<select style="width:100px" aria-label="Kesit ekseni" id="secAxis'+suffix+'">'+frames.map((p,i)=>'<option value="'+i+'" '+(i===row.index?'selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select>'+
    '<label>Yatay ° <input type="number" aria-label="Yatay açı" style="width:60px" min="-360" max="360" step="any" required value="'+row.yaw+'"></label>'+
    '<label>Düşey ° <input type="number" aria-label="Düşey açı" style="width:60px" min="-90" max="90" step="any" required value="'+row.pitch+'"></label>'+
    '<input type="range" min="0" max="1000" style="width:96px" id="secSlide'+suffix+'" aria-label="Kesit konumu">'+
    '<input type="number" required step="any" style="width:82px" id="secLabel'+suffix+'" aria-label="Kesit ötelemesi" title="Düzlemden uzaklık (mm)"> mm'+
    '<button type="button" aria-pressed="'+row.reverse+'" title="Yönü ters çevir">'+I('back')+'</button>'+(rows.length>1?'<button type="button" title="Düzlemi kaldır">'+I('trash')+'</button>':'')
   $('secRows').append(bar)
   const [yaw,pitch,slider,offset]=qa('input',bar),[reverse,remove]=qa('button',bar)
   const refresh=source=>{
    const frame=frames[row.index]
    for(const el of qa('label',bar))el.hidden=!frame.custom
    if(frame.custom&&(!yaw.checkValidity()||!pitch.checkValidity()))return
    row.yaw=yaw.valueAsNumber;row.pitch=pitch.valueAsNumber
    const a=row.yaw*Math.PI/180,b=row.pitch*Math.PI/180
    const n=frame.custom?[Math.cos(b)*Math.cos(a),Math.cos(b)*Math.sin(a),Math.sin(b)]:frame.normal
    const center=dot3(n,frame.origin)
    const bounds=[-1,1].map(sign=>n.reduce((s,x,j)=>s+x*(x*sign>=0?view.hi[j]:view.lo[j]),-center))
    const [low,high]=bounds
    if(source===slider)row.value=low+(high-low)*slider.valueAsNumber/1000
    if(source===offset){if(!offset.checkValidity())return;row.value=offset.valueAsNumber}
    row.value??=row.index<3?(low+high)*.5:0
    if(source!==offset)offset.value=+row.value.toFixed(6)
    slider.value=(row.value-low)*1000/(high-low||1)
    row.cut={axis:frame.axis??n,offset:center+row.value,reverse:row.reverse}
    if(source)set()
   }
   q('select',bar).onchange=e=>{row.index=e.target.selectedIndex;row.value=null;refresh(e.target)}
   for(const el of [yaw,pitch,slider,offset])el.oninput=()=>refresh(el)
   reverse.onclick=()=>{row.reverse=!row.reverse;reverse.setAttribute('aria-pressed',row.reverse);reverse.style.transform=row.reverse?'scaleX(-1)':'';refresh(reverse)}
   if(remove)remove.onclick=()=>{rows.splice(idx,1);draw()}
   refresh()
  }
  set()
 }
 draw()
}
function toolPage(id){
 if(mode==='cam')goDesign()
 if(mode==='assembly'&&id==='tab-more')return
 ribbonPage=id==='tab-more'?'more':'inspect'
 syncDesktop()
 if(ribbonPage==='inspect')inspectRibbon()
 else moreRibbon()
}
function moreRibbon(panel=$('tools')){
 panel.innerHTML=startBar()+btn('holes','hole','Delik<br>sihirbazı')+btn('threads8','thread8','Vida dişi')+(window.Ends?.tools()||'')+(window.Loft?.tools()||'')+btn('sheet','layer','Sac levha')+btn('member','box','Profil')+btn('curves','curvePath','Eğri / eksen')+(window.Refs?.tools()||'')+'<b></b>'+btn('array-linear','line','Doğrusal<br>dizi')+btn('array-circular','pattern','Dairesel<br>dizi')+
 btn('array-mirror','center','Aynala')+'<b></b>'+Extra.tools()+'<b></b>'+(window.Equations?.tools()||'')+btn('variants','copy','Varyantlar')+
 '<span class="grow"></span>'+btn('samples','samples','Örnekler')
}
function inspectRibbon(panel=$('tools')){
 panel.innerHTML=startBar()+btn('hist-issues','info','Uyarı ve<br>hatalar')+btn('materials','layer','Malzeme')+btn('mass','info','Kütle<br>özellikleri')+
 (mode==='assembly'?btn('bom','tree','Parça<br>listesi'):btn('measure3','measure','3B ölç')+btn('measure','measure','XY ölç'))+
 '<b></b>'+Inspect.tools()+btn('print-3d','box','3B baskı')+btn('section','cut','Kesit<br>görünümü')+btn('drawing','rect','Teknik resim')+btn('variants','copy','Varyantlar')+
 '<span class="grow"></span>'+btn('fit','fit','Sığdır')
}
function patternAction(a){
 const type=a.slice(6)
 const idx=selected.startsWith('@s')?Number(selected.slice(2)):steps().length-1
 if(idx<0)return msg('Önce Yüzeyde çizim ile bir çıkıntı, kesim veya delik oluştur.',false,5000)
 const names={linear:'Doğrusal dizi',circular:'Dairesel dizi',mirror:'Aynala'}
 const data=steps()[idx].pattern
 if(type==='remove'){
  const p=clone(project)
  delete p.model.operations[idx].pattern
  return apply(p,'@s'+idx,true)
 }
 const op=steps()[idx],old=data?.type===type?data:{}
 if(!['extrude','revolve'].includes(op.kind))return msg('Bir ekstrüzyon veya döndürme işlemi seç.')
 const formFields=type==='linear'?[['count','X adedi',old.count??2,''],['dx','X aralığı',old.dx??20],['rows','Y adedi',old.rows??1,''],['dy','Y aralığı',old.dy??20]]:
 type==='circular'?[['count','Adet',old.count??4,''],['angle','Toplam açı',old.angle??360,'°'],['x','Merkez X',old.x??0],['y','Merkez Y',old.y??0]]:[['offset','Eksen ofseti',old.offset??0]]
 const axis=type==='mirror'?'<label class="field">Ayna ekseni<select name="axis"><option value="y">Yerel Y</option><option value="x" '+(old.axis==='x'?'selected':'')+'>Yerel X</option></select></label>':''
 const pane=InlineTools.open(names[type],'<form id="arr" class="pane">'+kv('Kaynak',labelSpec(op)+' · '+profileInfo(op.profile))+kv('Düzlem',op.plane?planeName(op.plane):op.kind==='revolve'?'XZ':'XY')+
 '<div class="fields">'+axis+fields(formFields)+'</div><div class="detail" role="status"></div><div class="err" role="alert"></div><div class="actions">'+
 (data?'<button type="button" id="arrRemove" class="btn secondary">Diziyi kaldır</button>':'')+btn('close','close','Vazgeç')+confirmBtn()+'</div></form>')
 const form=$('arr'),error=q('.err',form)
 let removing=false
 const preview=InlineSolid.preview(pane,form,()=>{
  const p=clone(project)
  if(removing)delete p.model.operations[idx].pattern
  else p.model.operations[idx].pattern={type,...values(form)}
  return {p,chosen:'@s'+idx,creating:false}
 },q('[role=status]',form),error)
 form.onsubmit=preview.submit
 form.oninput=()=>{error.textContent='';preview.refresh()}
 if(data)$('arrRemove').onclick=async e=>{
  if(waiting||form.inert)return
  removing=true
  form.reset()
  try{await preview.submit(e)}finally{removing=false}
 }
 preview.refresh()
}
const media=[['Çelik',7850],['Alüminyum',2700],['Paslanmaz çelik',8000],['Pirinç',8500],['ABS',1050],['PLA',1240]]
async function massInfo(){
 let out
 try{busy(true);out=await api('properties',{model:model()})}
 catch(e){msg(errorText(e),true);return}
 finally{busy(false)}
 const unit=(v,d=3)=>v.toLocaleString('tr-TR',{maximumFractionDigits:d})
 const rho=project.density||7850
 const parts=model().components
 const values=media.map(([n,v])=>'<option value="'+v+'" '+(v===rho?'selected':'')+'>'+n+'</option>').join('')
 modal('Kütle özellikleri','<form id="massProps">'+
  (parts?'<label class="field">Hesaplama<select name="massMode"><option value="uniform">Montajda tek yoğunluk</option><option value="components" '+(Materials.mixed()?'selected':'')+'>Bileşen yoğunlukları</option></select></label>':'')+
  '<div class="fields"><label class="field">Malzeme<select id="material">'+values+'<option value="0" '+(media.some(a=>a[1]===rho)?'':'selected')+'>Özel</option></select></label>'+fields([['density','Yoğunluk',rho,'kg/m³']])+'</div>'+
  '<div class="detail">'+(parts?'Bileşen hesabında bu yoğunluk yalnız malzeme atanmamış parçalar için kullanılır. Çakışan hacimler ayrı sayılır.':'Malzeme yoğunlukları yaklaşık değerlerdir.')+'</div>'+
  '<div id="propResults"></div><div class="actions">'+btn('close','close','Kapat')+confirmBtn('Yoğunluğu kaydet')+'</div></form>')
 const f=$('massProps'),input=f.elements.density
 input.min=.001;input.max=1e6
 const update=()=>{
  const d=input.valueAsNumber
  if(!input.checkValidity()){$('propResults').textContent='Geçerli bir yoğunluk girin.';return}
  const result=Materials.weighted(out,f.elements.massMode?.value==='components',d)
  const detail=parts?'<table class="ek-table"><thead><tr><th>Bileşen</th><th>kg/m³</th><th>kg</th></tr></thead><tbody>'+
   result.rows.map((s,i)=>'<tr><td>'+esc(parts[i].name)+'</td><td>'+unit(s.rho)+'</td><td>'+unit(s.mass,6)+'</td></tr>').join('')+'</tbody></table>':''
  $('propResults').innerHTML=kv('Kütle',unit(result.mass,6)+' kg')+kv('Hacim',unit(out.volume/1000)+' cm³')+
   kv('Yüzey alanı',unit(out.area/100)+' cm²')+kv('Katı sayısı',out.count)+
   '<h3>Kütle merkezi · mm</h3>'+['X','Y','Z'].map((s,i)=>kv(s,unit(result.center[i]))).join('')+
   '<h3>Merkezde atalet tensörü · kg·mm²</h3><table class="ek-table"><tbody>'+
    result.inertia.map(row=>'<tr>'+row.map(x=>'<td>'+unit(x,4)+'</td>').join('')+'</tr>').join('')+'</tbody></table>'+detail
 }
 if(parts)f.elements.massMode.onchange=update
 input.oninput=()=>{$('material').value='0';update()}
 $('material').onchange=e=>{if(+e.target.value)input.value=e.target.value;else input.select();update()}
 f.onsubmit=e=>{e.preventDefault();project.density=input.valueAsNumber;if(parts)project.massMode=f.elements.massMode.value;dirty=true;nameBar();$('modal').close()}
 update()
 window.Materials?.connect(f)
}
async function bomTable(){
 if(mode!=='assembly')return
 let props
 try{busy(true);props=Materials.weighted(await api('properties',{model:model()}))}
 catch(e){msg(errorText(e),true);return}
 finally{busy(false)}
 const groups=new Map()
 for(const [i,c] of components().entries()){
  const material=Materials.assigned(Materials.mixed()?c:project)
  const key=JSON.stringify([c.model,material.name,material.density])
  if(!groups.has(key))groups.set(key,{name:c.name,n:0,material:material.name,mass:0})
  const group=groups.get(key)
  group.n++;group.mass+=props.rows[i].mass
 }
 const kg=value=>value.toLocaleString('tr-TR',{useGrouping:false,maximumFractionDigits:6})
 const rows=[['Sıra','Parça','Adet','Malzeme','Kütle (kg)'],...[...groups.values()].map(({name,n,material,mass},i)=>[i+1,name,n,material,kg(mass)])]
 modal('Parça listesi · '+components().length+' bileşen','<div class="pane"><table class="ek-table">'+
  rows.map((row,i)=>'<tr>'+row.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+
  '</table>'+kv('Toplam kütle',kg(props.mass)+' kg')+'<div class="detail">Aynı model ve hesap malzemesini taşıyan kopyalar ilk parça adıyla gruplanır.</div><div class="actions"><button class="primary" id="bomCSV">'+I('out')+'CSV indir</button></div></div>')
 $('bomCSV').onclick=()=>{
  const cell=x=>'"'+String(x).replace(/^([\s]*[=+@-])/,"'$1").replaceAll('"','""')+'"'
  download(new Blob(['\uFEFF'+rows.map(row=>row.map(cell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'_parca_listesi.csv')
 }
}
function variantInfo(p){
 if(!Array.isArray(p.variants)||!p.variants.length)return {}
 if(p.variants.length>19)throw Error('En fazla 20 varyant kullanılabilir.')
 const variant=cleanName(p.variant||'Ana'), seen=new Set([variant])
 const variants=p.variants.map(v=>{
  const name=cleanName(v.name)
  if(!v.model||typeof v.model!=='object'||seen.has(name)||!!v.model.components!==!!p.model.components)throw Error('Geçersiz varyant veya yinelenen varyant adı.')
  seen.add(name)
  return {name,model:v.model,...partCam(v,v.model)}
 })
 return {variant,variants}
}
function variantsDialog(){
 if(componentSession)return msg('Varyantlar için önce montaja dön.')
 const variants=project.variants||[],name=project.variant||'Ana'
 const lines=variants.map((v,i)=>'<div class="variant"><span>'+esc(v.name)+'</span><button type="button" class="secondary" data-activate="'+i+'">Etkinleştir</button><button type="button" class="danger" aria-label="Varyantı sil" data-forget="'+i+'">'+I('trash')+'</button></div>').join('')
 modal('Varyantlar','<form id="variantEditor">'+kv('Etkin',esc(name))+lines+
  '<h3>Etkin modeli kopyala</h3><input id="variantName" type="text" placeholder="Yeni varyant adı" maxlength="64" required autocomplete="off"><div class="detail">Her varyantın ölçüleri ve işleme ayarları bağımsızdır.</div><div class="err"></div><div class="actions">'+btn('close','close','Kapat')+confirmBtn('Oluştur ve aç')+'</div></form>')
 const el=$('variantEditor')
 async function change(i,action){
  if(waiting)return
  const p=clone(project),others=clone(variants)
  try{
   if(action==='delete'){
    if(!confirm(variants[i].name+' varyantı kaldırılsın mı?'))return
    Documents.variantChange9(p,action,others[i].name)
    others.splice(i,1)
   }else{
    const newName=cleanName($('variantName').value)
    if(action==='copy'&&(variants.some(v=>v.name===newName)||newName===name))throw Error('Başka bir varyant adı gir.')
    const old={name,model:p.model,...partCam(p,p.model)}
    if(action==='copy'){
     Documents.variantChange9(p,action,name,newName)
     p.variant=newName
    }else{
     const v=others.splice(i,1)[0]
     delete p.links9;delete p.density;delete p.material;delete p.materials;delete p.quality;delete p.costs;delete p.audit;delete p.study;delete p.jobs;delete p.checks
     Object.assign(p,{variant:v.name,model:v.model},partCam(v,v.model))
    }
    others.push(old)
   }
   if(!others.length&&action==='delete'&&p.metadata?.custom){
    for(const c of p.metadata.custom)if(c.variant===name)c.variant='Ana'
   }
   p.variants=others
   if(new Blob([JSON.stringify(p)]).size>32*1024*1024)throw Error('Proje 32 MB sınırını aşıyor.')
   if(await apply(p,'stock',true,'edit',true)){$('modal').close();msg('Etkin varyant · '+(project.variant||'Ana'))}
  }catch(e){q('.err',el).textContent=errorText(e)}
 }
 el.onsubmit=e=>{e.preventDefault();change(0,'copy')}
 for(const b of qa('[data-activate]',el))b.onclick=()=>change(+b.dataset.activate,'switch')
 for(const b of qa('[data-forget]',el))b.onclick=()=>change(+b.dataset.forget,'delete')
 $('variantName').focus()
}
