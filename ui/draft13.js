;(()=>{
'use strict'
const LIMIT=24,keys=['profile','innerProfiles','plane','z','guides','blocks','relations','open']
const rows=(m=model())=>m.draftSketches||[]
const get=(id=selected)=>rows().find(x=>x.id===id)
const geometry=s=>Object.fromEntries(keys.filter(k=>Object.hasOwn(s,k)).map(k=>[k,clone(s[k])]))
const blankCommand=a=>/^(?:draft13-|draw-|flow-|doc-|ref-|plane-|face-|vis-|blank-|sample-)/.test(a)||
 new Set(['member','loft-loft','loft-sweep','revolve','tab-production','sheet','surface-choose','surface-sketch','plan25','chat26','open','new','new-sketch','samples','catalog','readonly9','save','close','export','exp-fcstd','node','stock','sketch','extrude','undo','redo','multiUndo10','hist-rename','hist-rebuild','hist-force9','tab-doc','tab-view','tab-sketch','design','palette','customize','views','fit','plus','minus','grid','wire','dims','delete','cancel','revert','surface-normal']).has(a)
const tool=()=>btn('draft13-spline','sketch','Noktalardan<br>spline','','Düzlemde noktalardan gerçek spline oluştur')+polesTool('Kontrol noktalı<br>spline')+btn('draft13-periodic','sketch','Kapalı<br>spline','','Noktalardan kapalı periyodik spline oluştur')
const controlled=row=>row?.spec.profile.type==='control-spline'
const closedSpline=row=>row?.spec.profile.type==='periodic-spline'
const isSpline=row=>closedSpline(row)||controlled(row)||row?.spec.profile.type==='spline'
const polesTool=(label,style='')=>btn('draft13-control-spline','sketch',label,style,'Kübik eğriyi kontrol köşeleriyle şekillendir')
function name(){
 let i=1
 while(rows().some(s=>s.name==='Eskiz '+i))i++
 return 'Eskiz '+i
}
function seed(row){
 const spec={kind:'extrude',mode:'add',length:-10,angle:360,z:0,axis:'y',...(row?clone(row.spec):{})}
 if(!row&&getPlane())faceDefaults(spec,getPlane())
 else if(!row&&model().exchange)spec.z=mesh.bounds[1][2]
 if(row&&spec.plane?.stockFace&&model().stock){
  const side=spec.plane.stockFace.side
  const projs=mesh.planes?.filter(f=>f.stockSide===side)||[]
  spec.plane.origin[2]=side==='top'?0:-model().stock.t
  if(projs.length===1)spec.plane.id=projs[0].id
 }
 return spec
}
async function change(row,modify,target){
 const p=clone(project)
 const i=rows(p.model).findIndex(v=>v.id===row.id)
 if(i<0)return false
 modify(p,rows(p.model),i)
 if(!rows(p.model).length)delete p.model.draftSketches
 return apply(p,target,false,'edit',true)
}
function draftCandidate(row,spec){
 const p=clone(project),saved={...row,spec:geometry(spec)}
 p.model.draftSketches??=[]
 const i=rows(p.model).findIndex(v=>v.id===saved.id)
 if(i<0)p.model.draftSketches.push(saved)
 else{
  const oldRow=p.model.draftSketches[i]
  if(oldRow.spec.plane?.baseFace&&saved.spec.plane&&!saved.spec.plane.baseFace&&!saved.spec.plane.stockFace){
   saved.spec.plane.baseFace=clone(oldRow.spec.plane.baseFace)
  }
  window.SketchLinks?.update(p,oldRow,saved)
  p.model.draftSketches[i]=saved
 }
 return {p,chosen:saved.id,creating:false}
}
async function saveSketch(row,spec,after=null){
 const {p,chosen}=draftCandidate(row,spec)
 const fit=!!model().sketchOnly||!!window.SketchLinks?.related?.(p.model,row)?.some(step=>step.linkedDraft||step.pathDraft)
 const ok=await apply(p,chosen,fit,'edit',true)
 if(ok){
  q('#left .node.active')?.scrollIntoView({block:'nearest'})
  if(after){
   const current=project
   setTimeout(()=>{if(current===project&&get()?.id===chosen)SketchFeature.open(get(),after.kind,after.action)},0)
  }
 }
 return ok
}
function splineForm(row=null,byPoles=controlled(row),closed=closedSpline(row),solid=null){
 if(!row&&!solid&&rows().length>=LIMIT)return msg('En fazla '+LIMIT+' eskiz saklayabilirsin.',true)
 const next=row||{id:'@d'+newId(),name:name()},spec=seed(row)
 const restoreView=spec.plane&&mesh?.faces?.length?window.FaceSketch?.bookmark(view):null
 const originalTitle=restoreView?$('viewName').innerHTML:null,originalName=restoreView?viewName:null
 const minimum=byPoles?4:3,knots=row?.spec.profile.knots,tangents=row?.spec.profile.tangents
 const pts=row?clone(row.spec.profile.points):closed?[[0,0],[30,0],[30,20],[0,20]]:byPoles?[[0,0],[12,0],[28,7],[40,20]]:[[0,0],[20,5],[40,20]]
 resetTool();render()
 const dlg=InlineTools.open(solid?'Kapalı spline · ekstrüzyon':closed?'Kapalı spline':byPoles?'Kontrol noktalı spline':'Noktalardan spline','<form id="draft18Spline" class="pane">'+
  '<p class="detail">'+(byPoles?'Uçlar eğrinin üzerindedir. İç köşeler eğriyi şekillendirir.':closed?'Eğri kendiliğinden kapanır. İlk noktayı sona tekrar ekleme.':'Açık eğri sırayla bu noktalardan geçer.')+' X ve Y ölçüleri seçili düzlemde mm cinsindendir.</p>'+
  (knots?'<p class="detail">Düğüm dizisi korunur. Yeni köşe için Şekli koruyarak düğüm ekle komutunu kullan.</p>':'')+
  '<div id="draft18Points"></div><div class="actions"><button type="button" id="draft18Add" class="btn secondary">Nokta ekle</button></div>'+
  (solid?'<div class="fields">'+fields([['depth','Mesafe',Math.abs(spec.length),'mm']])+'<label class="field"><span>Yön</span><select name="direction"><option value="-1"'+(spec.length<0?' selected':'')+'>Düzlem normali</option><option value="1"'+(spec.length>0?' selected':'')+'>Ters yön</option></select></label></div>':'')+
  (byPoles||closed?'':'<label class="field"><span><input name="useTangents" type="checkbox"'+(tangents?' checked':'')+'> Uç teğetlerini ayarla</span></label>'+
   '<fieldset id="draft22Tangents"><p class="detail">Yerel +X yönü 0°, saat yönünün tersi pozitif. İki açı da eğrinin başlangıçtan bitişe doğru yönünü belirtir.</p><div class="fields">'+
   fields([['startAngle','Başlangıç teğeti',tangents?.[0]??0,'°'],['endAngle','Bitiş teğeti',tangents?.[1]??45,'°']])+'</div></fieldset>')+
  '<output id="draft18Status" aria-live="polite"></output><div role="alert" class="err" id="draft18Error"></div><div class="actions">'+btn('close','close','Vazgeç')+confirmBtn(solid?'Ekstrüzyonu uygula':'Spline kaydet')+'</div></form>')
 const f=$('draft18Spline'),list=$('draft18Points'),add=$('draft18Add')
 if(solid){f.elements.depth.min="0.01";f.elements.depth.max="2000"}
 if(!byPoles&&!closed){
  const field=$('draft22Tangents'),box=f.elements.useTangents
  const show=()=>{field.hidden=field.disabled=!box.checked}
  for(const el of [f.elements.startAngle,f.elements.endAngle]){el.min='-180';el.max='180'}
  box.onchange=show;show()
 }
 const read=()=>pts.map((_,i)=>['x','y'].map(k=>f.elements[k+i].value))
 const profile=()=>({
  type:closed?'periodic-spline':byPoles?'control-spline':'spline',points:read().map(p=>p.map(Number)),
  ...(knots?{knots}:{}),
  ...(!closed&&!byPoles&&f.elements.useTangents.checked?{tangents:[f.elements.startAngle.valueAsNumber,f.elements.endAngle.valueAsNumber]}:{})
 })
 const error=$('draft18Error')
 if(restoreView){
  view.perspective=false;view.target=null
  view.orient(spec.plane.normal,spec.plane.u);view.fit();view.invalidate()
  $('viewName').innerHTML=I('plane')+'Dik bakış'+I('down')
 }
 const preview=solid?null:InlineSolid.preview(dlg,f,()=>draftCandidate(next,{...spec,open:!closed,profile:profile()}),$('draft18Status'),error)
 if(restoreView)dlg.addEventListener('close',()=>{
  // A commit closes this panel before it swaps the mesh in apply().
  const current=project
  queueMicrotask(()=>{
   if(project!==current||mode!=='design'||InlineTools.active())return
   restoreView();viewName=originalName;$('viewName').innerHTML=originalTitle
  })
 },{once:true})
 const refresh=()=>{error.textContent='';preview?.refresh()}
 const draw=()=>{
  list.innerHTML=pts.map(([x,y],i)=>'<div class="fields">'+fields([['x'+i,(i+1)+'. X',x],['y'+i,(i+1)+'. Y',y]])+
   '<button type="button" class="btn" data-insert="'+i+'" aria-label="'+(i+1)+'. noktadan sonra ekle"'+(knots||pts.length>=20?' disabled':'')+'>+</button>'+
   '<button type="button" class="btn" data-remove="'+i+'" aria-label="'+(i+1)+'. noktayı sil"'+(knots||pts.length<=minimum?' disabled':'')+'>−</button></div>').join('')
  add.disabled=!!knots||pts.length>=20
  refresh()
 }
 add.onclick=()=>{
  if(knots||pts.length>=20)return
  pts.splice(0,pts.length,...read(),['','']);draw();f.elements['x'+(pts.length-1)].focus()
 }
 list.onclick=e=>{
  const insert=e.target.closest('button[data-insert]')
  if(insert&&!knots&&pts.length<20){
   const i=Number(insert.dataset.insert)+1,nextPts=read();nextPts.splice(i,0,['',''])
   pts.splice(0,pts.length,...nextPts);draw();f.elements['x'+i].focus();return
  }
  const btn=e.target.closest('button[data-remove]')
  if(!btn||knots||pts.length<=minimum)return
  const nextPts=read();nextPts.splice(Number(btn.dataset.remove),1)
  pts.splice(0,pts.length,...nextPts);draw()
 }
 f.oninput=refresh
 f.onchange=refresh
 f.onsubmit=preview?preview.submit:async e=>{
  e.preventDefault()
  if(waiting||!f.reportValidity())return
  error.textContent=''
  f.inert=true
  try{
   const ok=await solid({...spec,profile:profile(),length:f.elements.depth.valueAsNumber*Number(f.elements.direction.value)})
   if(ok)dlg.close()
  }catch(err){error.textContent=errorText(err)}
  finally{f.inert=false}
 }
 draw()
}
function knotForm(row){
 if(!controlled(row)||row.spec.profile.points.length>=20)return
 const positions=row.spec.profile.knots||Array.from({length:row.spec.profile.points.length-2},(_,i)=>i/(row.spec.profile.points.length-3))
 const [first,last]=positions.slice(1).map((v,i)=>[positions[i],v]).reduce((best,span)=>span[1]-span[0]>best[1]-best[0]?span:best)
 resetTool();render()
 const dlg=InlineTools.open('Şekli koruyarak düğüm ekle','<form id="draft21Knot" class="pane"><p class="detail">Eğri parametresini yüzde olarak gir. Eğrinin şekli değişmeden bir kontrol köşesi eklenir.</p>'+
 fields([['percent','Eğri parametresi',50*(first+last),'%']])+errorBox+'<div class="actions">'+btn('close','close','Vazgeç')+confirmBtn('Düğüm ekle')+'</div></form>')
 const f=$('draft21Knot');f.elements.percent.min='0';f.elements.percent.max='100'
 f.onsubmit=async e=>{
  e.preventDefault()
  if(waiting||f.inert||!f.reportValidity())return
  const fraction=f.elements.percent.valueAsNumber/100
  f.inert=true
  try{
   const r=await api('spline-knot',{spec:row.spec,fraction})
   if(dlg.open&&await saveSketch(row,{...row.spec,profile:r.profile}))dlg.close()
  }catch(err){q('#formerr',f).textContent=errorText(err)}
  finally{f.inert=false}
 }
}
async function curvatureForm(row){
 if(!isSpline(row))return
 resetTool();render()
 InlineTools.open('Spline eğrilik taraması','<div class="pane"><div id="draft23Curvature" aria-live="polite">Eğri ölçülüyor…</div><div class="actions">'+btn('close','close','Kapat')+'</div></div>',{wide:true})
 const host=$('draft23Curvature')
 try{
  const result=await api('spline-check',{spec:row.spec})
  if(!host.isConnected)return
  const {samples,peak}=result
  const x=samples.map(p=>p.x),y=samples.map(p=>p.y)
  const extent=Math.max(Math.max(...x)-Math.min(...x),Math.max(...y)-Math.min(...y),1e-3)
  const dx=peak?.k>0?extent*.18/peak.k:0
  const teeth=samples.map(p=>({...p,ex:p.x+dx*(p.k??0)*p.nx,ey:p.y+dx*(p.k??0)*p.ny}))
  const xs=x.concat(teeth.map(p=>p.ex)),ys=y.concat(teeth.map(p=>p.ey))
  const midx=(Math.min(...xs)+Math.max(...xs))/2,midy=(Math.min(...ys)+Math.max(...ys))/2
  const zoom=Math.min(500/Math.max(Math.max(...xs)-Math.min(...xs),1e-4),204/Math.max(Math.max(...ys)-Math.min(...ys),1e-4))
  const plot=(a,b)=>[(270+(a-midx)*zoom).toFixed(3),(122-(b-midy)*zoom).toFixed(3)]
  const line=(a,b,color,w)=>'<line x1="'+a[0]+'" y1="'+a[1]+'" x2="'+b[0]+'" y2="'+b[1]+'" stroke="'+color+'" stroke-width="'+w+'"/>'
  const svg='<svg id="draft23Comb" viewBox="0 0 540 244" width="100%" role="img" aria-label="Yerel düzlemde spline ve eğrilik tarağı">'+
   '<rect width="540" height="244" rx="10" fill="#f1f6fb"/>'+
   teeth.filter(p=>p.k>0).map(p=>line(plot(p.x,p.y),plot(p.ex,p.ey),p.t===peak.t?'#b7581e':'#71a9bb',p.t===peak.t?2.2:1)).join('')+
   '<polyline fill="none" stroke="#123c5d" stroke-width="2.4" points="'+samples.map(p=>plot(p.x,p.y).join(',')).join(' ')+'"/></svg>'
  const fmt=n=>new Intl.NumberFormat('tr-TR',{maximumSignificantDigits:5}).format(n)
  const valid=samples.filter(p=>p.k!==null).length
  const summary=peak&&peak.k>0?kv('Örneklenen en büyük eğrilik',fmt(peak.k)+' 1/mm')+kv('Karşılık gelen yarıçap',fmt(1/peak.k)+' mm')+kv('Eğri parametresi','%'+fmt(peak.t*100)):
   kv('Sonuç',peak?'Örneklerde ölçülebilir eğrilik yok.':'Eğrilik bu örneklerde tanımsız.')
  host.innerHTML=svg+summary+kv('Ölçülen örnek',valid+' / '+samples.length)+
   '<p class="detail">Çizgilerin uzunluğu eğrilikle orantılıdır. Gerçek tepe iki örnek arasında kalabilir. Yüzde, eğri parametresini gösterir.</p>'
 }catch(e){if(host.isConnected)host.textContent=errorText(e)}
}
function edit(row=null,tool='',after=null){
 if(!sketchReady())return
 if(isSpline(row))return splineForm(row)
 if(!row&&rows().length>=LIMIT)return msg('En fazla '+LIMIT+' eskiz saklayabilirsin.',true)
 const next=row||{id:'@d'+newId(),name:name()}
 const spec=seed(row),origin=project,plane=getPlane(),point=clickedPoint,camera=view.camera()
 resetTool();render()
 const linkedCount=row&&window.SketchLinks?.related?SketchLinks.related(model(),row).filter(s=>s.pathDraft||SketchLinks.compatible(row,s)).length:0
 SketchPad.open({spec,mesh,solidModel:model(),camera,viewer:view,allowBoolean:true,standalone:true,linkedCount,
  onCancel:()=>{if(plane&&origin===project)setWorkingPlane(plane,point)},
  onApply:fresh=>origin===project&&saveSketch(next,fresh,after)})
 if(tool)q('dialog.eskiz[open] [data-sk="'+tool+'"]')?.click()
}
function editClosedSolid(spec,id,row=null){
 const editing=!row
 const wrapper={spec}
 return splineForm(wrapper,false,true,async fresh=>{
  const p=clone(project)
  if(row){
   const i=rows(p.model).findIndex(x=>x.id===row.id)
   if(i<0)return false
   fresh.sourceDraft=row.id
   if(fresh.mode==='base'){delete p.model.sketchOnly;p.model.base=fresh}
   else{
    p.model.operations??=[]
    p.model.operations.push({...fresh,node:{label:row.name}})
   }
  }else if(id==='stock')p.model.base=fresh
  else p.model.operations[Number(id.slice(2))]=fresh
  const ok=await apply(p,id,true,'edit',true)
  if(ok&&!editing&&fresh.mode==='base')face('iso')
  return ok
 })
}
function blankForm(){SketchFlow.blank()}
function sweep(row,old=null,id=null){
 if(!row?.spec.open||row.spec.plane?.stockFace)return msg('Sabit düzlemde bir açık eskiz seç.',true)
 const isBase=id==='stock'||model().sketchOnly
 const d=2*(old?.profile.r||2.5)
 const modes=isBase?[['base','İlk katıyı oluştur']]:[['add','Gövdeye ekle'],['cut','Gövdeyi kes']]
 const option=(v,t,current)=>'<option value="'+v+'"'+(current===v?' selected':'')+'>'+t+'</option>'
 const dlg=InlineTools.open('Açık eskizle süpür','<form id="draft17Sweep" class="pane"><p class="detail">'+esc(row.name)+
  ' boyunca sabit çaplı bir daire taşınır. Eskizi düzenlediğinde süpürme de güncellenir.</p><div class="fields">'+
  '<label class="field">İşlem<select name="mode">'+modes.map(([v,t])=>option(v,t,old?.mode)).join('')+'</select></label>'+
  fields([['d','Kesit çapı',d,'mm']])+
  '<label class="field">Köşe geçişi<select name="transition">'+[['right','Keskin'],['round','Yuvarlak']].map(([v,t])=>option(v,t,old?.transition)).join('')+'</select></label>'+
  '</div><output id="draft17Status" aria-live="polite"></output><div role="alert" class="err" id="draft17Error"></div><div class="actions">'+btn('close','close','Vazgeç')+confirmBtn('Süpür')+'</div></form>')
 const f=$('draft17Sweep');f.elements.d.min='.02';f.elements.d.max='4000'
 const build=()=>{
  const diameter=f.elements.d.valueAsNumber
  const op={kind:'sweep',mode:f.elements.mode.value,profile:{type:'circle',r:diameter/2},pathDraft:row.id,
   transition:f.elements.transition.value,finishCount:old?.finishCount??rounds().length}
  if(old?.node)op.node=clone(old.node)
  const p=clone(project);let target=id||'stock'
  if(isBase){delete p.model.sketchOnly;p.model.base=op}
  else{
   p.model.operations??=[]
   const n=id?Number(id.slice(2)):p.model.operations.length
   p.model.operations[n]=op;target='@s'+n
  }
  return {p,chosen:target,creating:!!model().sketchOnly}
 }
 const error=$('draft17Error'),preview=InlineSolid.preview(dlg,f,build,$('draft17Status'),error)
 f.oninput=f.onchange=()=>{error.textContent='';preview.refresh()}
 f.onsubmit=preview.submit
 preview.refresh()
}
function editSweep(st,id){
 return sweep(get(st.pathDraft.id),st,id)
}
function toPlane(row){
 const spec=seed(row)
 const p=spec.plane||{id:0,origin:[0,0,0],u:[1,0,0],v:[0,1,0],normal:[0,0,1]}
 return {...p,origin:p.origin.map((x,i)=>x+p.normal[i]*spec.z)}
}
function rename(row){
 const dlg=InlineTools.open('Eskiz adı','<form id="draft13Rename" class="pane"><label class="field">Ad<input type="text" name="name" required maxlength="48" value="'+esc(row.name)+'"></label>'+errorBox+'<div class="actions">'+btn('close','close','Vazgeç')+confirmBtn('Kaydet')+'</div></form>')
 const f=$('draft13Rename');f.elements.name.select()
 f.onsubmit=async e=>{
  e.preventDefault()
  const n=f.elements.name.value.trim()
  if(!n){q('#formerr',f).textContent='Bir ad yaz.';return}
  try{if(await change(row,(p,list,i)=>{list[i].name=n},row.id))dlg.close()}
  catch(err){q('#formerr',f).textContent=errorText(err)}
 }
}
function form(row){
 const n=1+(row.spec.innerProfiles?.length||0)
 $('right').innerHTML=rightTitle('sketch',row.name,row.spec.open?'Açık eskiz':'Kapalı eskiz')+
  '<div class="pane">'+kv('Kontur',isSpline(row)?(closedSpline(row)?'Kapalı B-spline · ':controlled(row)?'Kübik spline · ':'Açık B-spline · ')+row.spec.profile.points.length+(controlled(row)?' kontrol köşesi':' nokta'):row.spec.open?'Açık çizgi/yay zinciri':n+' kapalı profil')+kv('Düzlem',row.spec.plane?.stockFace?'Bağlı '+(row.spec.plane.stockFace.side==='top'?'üst':'alt')+' yüz':row.spec.plane?.id?'Seçili düz yüz':'Referans düzlemi')+
  '<div class="actions">'+btn('draft13-edit','edit','Eskizi düzenle','primary fullbtn')+'</div>'+
  SketchFlow.actions(row)+
  (isSpline(row)?'<div class="actions">'+btn('draft13-curvature','view','Eğrilik tarağı','secondary fullbtn')+'</div>':'')+
  (controlled(row)&&row.spec.profile.points.length<20?'<div class="actions">'+btn('draft13-knot','edit','Şekli koruyarak düğüm ekle','secondary fullbtn')+'</div>':'')+
  (row.spec.open&&!row.spec.plane?.stockFace?'<div class="actions">'+btn('draft13-sweep','sweep','Yol boyunca süpür','secondary fullbtn')+'</div>':'')+
  (row.spec.open?'<div class="actions">'+btn('draft13-dxf','out',isSpline(row)?'Spline DXF indir':'Açık yolu DXF indir','secondary fullbtn')+'</div>':'')+
  '<div class="actions">'+btn('draft13-normal','plane','Dik bakış')+btn('draft13-rename','edit','Ad')+btn('draft13-delete','trash','Sil','danger')+'</div></div>'
}
function draw(ctx,v){
 const paths=v.mesh?.draftSketchPaths
 if(!paths||mode!=='design'||v.section||v.components.size||window.SketchFeature?.active())return
 ctx.save()
 for(const [id,lines] of Object.entries(paths)){
  const picked=id===v.selected
  if(!picked&&SketchFlow.consumed(id))continue
  ctx.strokeStyle=picked?'#117dc6':'#587688'
  ctx.lineWidth=picked?2.15:1.4;ctx.setLineDash([])
  const row=picked?get(id):null
  if(controlled(row)){
   const p=toPlane(row),screen=row.spec.profile.points.map(([x,y])=>v.project(p.origin.map((a,i)=>a+x*p.u[i]+y*p.v[i])))
   if(screen.every(q=>q.slice(0,2).every(Number.isFinite))){
    ctx.save();ctx.strokeStyle='#a96226';ctx.fillStyle='#a96226';ctx.lineWidth=1
    ctx.setLineDash([3,4]);ctx.beginPath()
    screen.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke()
    for(const [x,y] of screen)ctx.fillRect(x-3,y-3,6,6)
    ctx.restore()
   }
  }
  const angles=row?.spec.profile.tangents
  if(angles){
   const p=toPlane(row),pts=row.spec.profile.points
   const screen=(x,y)=>v.project(p.origin.map((a,i)=>a+x*p.u[i]+y*p.v[i]))
   ctx.save();ctx.strokeStyle='#a96226';ctx.lineWidth=1.5;ctx.setLineDash([])
   for(const [i,[x,y]] of [pts[0],pts.at(-1)].entries()){
    const t=angles[i]*Math.PI/180,[sx,sy]=screen(x,y),[qx,qy]=screen(x+Math.cos(t),y+Math.sin(t))
    const l=Math.hypot(qx-sx,qy-sy);if(!(l>1e-5))continue
    const a=(qx-sx)/l,b=(qy-sy)/l,ex=sx+23*a,ey=sy+23*b
    ctx.beginPath();ctx.moveTo(sx,sy);ctx.lineTo(ex,ey)
    ctx.moveTo(ex-6*a+3*b,ey-6*b-3*a);ctx.lineTo(ex,ey);ctx.lineTo(ex-6*a-3*b,ey-6*b+3*a);ctx.stroke()
   }
   ctx.restore()
  }
  for(const line of lines){
   ctx.beginPath()
   line.forEach((p,i)=>{const [x,y]=v.project(p);if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y)})
   ctx.stroke()
  }
 }
 ctx.restore()
}
async function command(a){
 if(mode!=='design'||waiting)return
 if(draft||edgeTool||$('editor')?.dataset.changed)return msg('Önce değişiklikleri uygula veya Esc ile iptal et.',true)
 if(a==='draft13-new')return requestSketch()
 if(a==='draft13-spline')return splineForm()
 if(a==='draft13-periodic')return splineForm(null,false,true)
 if(a==='draft13-control-spline')return splineForm(null,true)
 const row=get()
 if(!row)return
 if(a==='draft13-edit')return edit(row)
 if(a==='draft13-knot')return knotForm(row)
 if(a==='draft13-curvature')return curvatureForm(row)
 if(a==='draft13-sweep')return sweep(row)
 if(isSpline(row)&&!closedSpline(row)&&['draft13-base','draft13-add','draft13-cut'].includes(a))return msg('Spline için doğrudan ekstrüzyon henüz desteklenmiyor.',true)
 if(a==='draft13-base'&&model().sketchOnly)return SketchFeature.open(row,'extrude','base')
 if(model().sketchOnly&&['draft13-add','draft13-cut'].includes(a))return
 if(a==='draft13-add'||a==='draft13-cut')return SketchFeature.open(row,'extrude',a.endsWith('-add')?'add':'cut')
 if(a==='draft13-normal'){view.faceNormal(toPlane(row));return}
 if(a==='draft13-rename')return rename(row)
 if(a==='draft13-dxf'&&row.spec.open){
  busy(true)
  try{
   const b=await api('export',{model:model(),fmt:'draft-dxf',sketch:row.id},true)
   download(b,'_'+cleanName(row.name)+'.dxf')
  }finally{busy(false)}
 }
 if(a==='draft13-delete'){
  if(window.SketchLinks?.inUse(row.id))return msg('Bu eskizi bir unsur kullanıyor. Önce “Bağlantıyı ayır” seçeneğini kullan.',true)
  if([model().base,...steps()].some(s=>s?.pathDraft?.id===row.id))return msg('Eskiz süpürmeye bağlı. Önce süpürme işlemini kaldır.',true)
  return change(row,(_,list,i)=>list.splice(i,1),'stock')
 }
}
window.Draft13={get,seed,edit,isSpline,closedSpline,editClosedSolid,rows,tool,form,draw,command,blankCommand,blankForm,editSweep}
})()
