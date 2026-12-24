/* Separate work coordinates for the active CAM view. The design mesh and the
   document always stay in CAD coordinates, including during export or tab changes. */
;window.AutoCam36=(()=>{
 'use strict'
 let stage=null
 const current=()=>stage&&stage.owner===project&&stage.source===mesh?stage:null
 const surface=()=>current()?.aligned
 const preview=()=>!!surface()?.camPlacement.previewOnly
 const available=()=>!!(project&&mesh&&!model().sketchOnly&&!model().components)
 const snapshot=()=>current()?.saved
 const vector=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite)
 const triple=v=>v.map(nice).join(' / ')
 function request(url,data){
  if(!surface()||!data||data.model!==model())return data
  if(!['cam','audit','jobs','dfm'].includes(url)&&!(url==='export'&&data.fmt==='path'))return data
  if(preview())throw Error('Bu yerleşim yalnızca önizleme için. Takım yolu doğrulanamadı.')
  return {...data,autoCam:true,...(surface().camPlacement.complexOps?{direction37:surface().camPlacement.direction}:{})}
 }
 function leave(restore){
  const old=stage
  stage=null
  if(!old)return
  view.standard=old.standard
  if(!restore)return
  const s=old.saved
  view.setMesh(null);view.setModel(old.cad);view.setMesh(old.source,true)
  view.restoreCamera(s.camera26);view.history=s.views26
  labelView(s.view26)
  if(s.orbit26)view.onOrbit?.()
  if(s.panelResult?.id===selected)window.Manager9?.finished(s.panelResult.saved)
 }
 function validate(a){
  const p=a?.camPlacement
  if(!p||!vector(p.zero)||!Array.isArray(p.axes)||p.axes.length!==3||!p.axes.every(vector)||
     !Number.isInteger(p.face)||p.face<0||!a.vertices?.length||!a.faces?.length||
     !vector(a.bounds?.[0])||!vector(a.bounds?.[1])||
     (p.complexOps?!!a.camModel||!!p.previewOnly||!Complex37.valid(p):p.previewOnly?!!a.camModel:!a.camModel?.stock||!Array.isArray(a.camModel.features)))
   throw Error('CAM yerleşimi tamamlanamadı. Tasarım korunuyor.')
 }
 async function open(next='cam'){
  if(waiting||mode!=='design'||!available())return
  const owner=project,source=mesh,origin=model(),label=$('busy').lastChild
  const before=label.textContent
  busy(true);label.textContent='İşleme yüzü ve parça sıfırı belirleniyor…'
  let aligned
  try{
   const result=await api('autocam',{model:origin,previewOnlyFallback:true,complexCam:true,direction37:owner.complex37?.direction||'auto'})
   if(owner!==project||source!==mesh||origin!==model()||mode!=='design')return
   aligned=result.mesh;validate(aligned)
  }catch(e){
   if(project===owner&&source===mesh)msg(errorText(e),true,6000)
   return
  }finally{label.textContent=before;busy(false)}
  const saved={camera26:view.camera(),views26:view.history.slice(),view26:viewName,
   orbit26:$('viewName').textContent.includes('Serbest'),panelResult:window.Manager9?.snapshotResult?.()}
  resetTool();clearPlan()
  stage={owner,source,aligned,saved,cad:view.model,standard:view.standard}
  try{
   view.standard=null;view.history=[]
   view.setMesh(null);view.setModel(aligned.camModel||{features:[]});view.setMesh(aligned,true)
   face('iso');view.history=[]
   if(aligned.camPlacement.complexOps){
    if(next!=='cam')msg('Bu parça için katı üzerinden çalışan CAM işlemleri açıldı.')
    return Complex37.start(null,true)
   }else if(preview()){
    mode='cam';camWork=null;render()
   }else{
    goCam(null,next==='cam')
    if(next==='jobs')Jobs.open()
    if(next==='dfm')Machining.examine()
   }
  }catch(e){
   goDesign();msg(errorText(e),true,6000)
  }
 }
 async function orient37(direction){
  const cur=current()
  if(!cur||!cur.aligned.camPlacement.complexOps||waiting)return
  const label=$('busy').lastChild,before=label.textContent
  busy(true);label.textContent='İşleme yönü değiştiriliyor…'
  let aligned
  try{
   const answer=await api('autocam',{model:model(),complexCam:true,direction37:direction})
   if(current()!==cur||mode!=='cam')return
   aligned=answer.mesh;validate(aligned)
   if(!aligned.camPlacement.complexOps)throw Error('Yeni yön doğrulanamadı.')
  }catch(e){
   if(current()===cur){$('side37').value=cur.aligned.camPlacement.direction;msg(errorText(e),true,6000)}
   return
  }finally{busy(false);label.textContent=before}
  const op=camWork.op
  clearPlan()
  cur.aligned=aligned
  view.setMesh(aligned,true);face('iso');view.history=[]
  return Complex37.start(aligned.camPlacement.complexOps.includes(op)?op:null)
 }
 function status(){
  const a=surface()
  if(!a)return ''
  const p=a.camPlacement
  return '<div class="placement36">'+I('plane')+'Otomatik yerleşim</div>'+
   kv('Üst düzlem',p.face?'Yüz '+p.face:'Parça üstü')+
   '<details class="coords36"><summary>Modeldeki konum</summary>'+
   '<div>G54 · X / Y / Z (mm)</div><strong>'+triple(p.zero)+'</strong>'+
   p.axes.map((v,i)=>'<div>'+'XYZ'[i]+' yönü · '+triple(v)+'</div>').join('')+'</details>'
 }
 function renderPreview(){
  const a=surface(),[lo,hi]=a.bounds
  $('tools').innerHTML=btn('design','cube','Tasarıma dön')+'<b></b>'+(window.Blank44?.button()||'')+btn('face-top','plane','Üstten bak')+
   btn('face-iso','cube','İzometrik')+btn('fit','fit','Ekrana sığdır')
  $('left').innerHTML='<h2>'+I('cam')+' CAM</h2>'+(window.Blank44?.card()||'')+'<section class="pane">'+status()+
   kv('XY sıfırı','Merkez')+kv('Z sıfırı','Parça üstü')+'<h3>Parça boyutları</h3>'+
   hi.map((n,i)=>kv('XYZ'[i],nice(n-lo[i])+' mm')).join('')+'</section>'
  $('right').innerHTML='<h2>'+I('eye')+' Yerleşim önizlemesi</h2><section class="pane" role="status">'+
   '<b>Parça yerleştirildi</b><p class="detail">Tüm kesimler tek yönden doğrulanamadığı için takım yolu ve NC çıktısı kapalı.</p>'+
   '<p class="detail">Otomatik işleme, tek yüzden erişilen delik, havşa ve dikdörtgen cepleri olan plaka ve diskleri destekliyor.</p>'+
   btn('design','back','Tasarıma dön','secondary fullbtn')+'</section>'
 }
 // Keep the zero visible when orbiting, clear of the animated cutter during playback.
 function mark(ctx,v){
  if(v.mesh!==surface()||!v.mesh||v.frac!=null||v.eye[2]<=0)return
  const [x,y]=v.project([0,0,0])
  if(!Number.isFinite(x+y)||x<0||y<0||x>v.W||y>v.H)return
  ctx.save();ctx.translate(x,y);ctx.setLineDash([]);ctx.beginPath()
  ctx.arc(0,0,5,0,2*Math.PI)
  ctx.moveTo(-9,0);ctx.lineTo(9,0);ctx.moveTo(0,-9);ctx.lineTo(0,9)
  ctx.lineWidth=3.5;ctx.strokeStyle='#ffffffea';ctx.stroke()
  ctx.lineWidth=1.5;ctx.strokeStyle='#006960';ctx.stroke()
  // Move the label away from the first traverse, which usually starts above G54.
  const first=v.moves?.find(m=>Math.abs(m[0])+Math.abs(m[1])>1e-6)
  const left=x>v.W-51||(x>51&&(!first||v.project(first)[0]>=x))
  const dx=left?-46:10,dy=y<25?8:-22
  ctx.fillStyle='#005d55';ctx.fillRect(dx,dy,34,17)
  ctx.font='600 11px "Segoe UI",sans-serif';ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.fillStyle='#fff';ctx.fillText('G54',dx+17,dy+8.5)
  ctx.restore()
 }
 return {available,surface,preview,open,orient37,request,snapshot,leave,status,renderPreview,mark}
})()
