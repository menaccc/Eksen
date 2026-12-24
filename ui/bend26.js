/* Temporary viewport for a real sheet. Only the flat blank is requested
   from FreeCAD. Timing, scrubbing and bend evaluation are local. */
;window.Bend26=(()=>{
 'use strict'
 let session=null
 const active=()=>!!session
 const valid=s=>s===session&&s.origin===project&&s.panel.isConnected&&mode==='design'
 const mean=amount=>amount.reduce((a,b)=>a+b,0)/amount.length
 const progress=s=>s.amount.length===1?s.amount[0]:s.amount
 const clamp=t=>Math.max(0,Math.min(1,t))
 const angles=new Intl.NumberFormat('tr-TR',{maximumFractionDigits:1})
 function controls(){
  return '<section id="bend26" class="pane" aria-label="Büküm animasyonu">'+
   '<div class="b26Title"><h3>Büküm hareketi</h3><span id="bend26State"></span></div>'+
   '<div id="bend26Angles"></div>'+
   '<input id="bend26Range" type="range" min="0" max="1000" step="1" aria-label="Katlanma oranı">'+
   '<div class="b26Controls"><button type="button" id="bend26Open">'+I('minus')+'Aç</button>'+
   '<button type="button" id="bend26Play"></button>'+
   '<button type="button" id="bend26Fold">'+I('plus')+'Katla</button></div>'+
   '<div id="bend26Actions" hidden><span>Önizleme</span>'+
   '<button type="button" id="bend26Back" title="Önizlemeden çık (Esc)">'+I('back')+'Modele dön</button></div>'+
   '<div class="err" id="bend26Error" role="alert"></div></section>'
 }
 function refresh(s){
  const n=mean(s.amount),ui=s.ui
  const caption=s.amount.map((f,i)=>angles.format(f*s.bends[i].angle*s.bends[i].direction||0)+'°')
  const state=s.loading?'Hazırlanıyor…':s.playing?(s.end?'Katlanıyor':'Açılıyor'):
   n===0?'Açık':n===1?'Katlı':s===session?'Duraklatıldı':'Kısmen açık'
  ui.State.textContent=state
  ui.Angles.textContent=caption.length===1?caption[0]:'Sol '+caption[0]+'  ·  Sağ '+caption[1]
  ui.Range.value=Math.round(n*1000)
  ui.Range.setAttribute('aria-valuetext',Math.round(n*100)+'% · '+ui.Angles.textContent)
  ui.Open.disabled=n===0&&!s.playing||s.playing&&s.end===0
  ui.Fold.disabled=n===1&&!s.playing||s.playing&&s.end===1
  if(ui.Play.dataset.action!==(s.playing?'pause':'play')){
   const label=s.playing?'Duraklat':'Oynat'
   ui.Play.dataset.action=s.playing?'pause':'play'
   ui.Play.innerHTML=I(ui.Play.dataset.action)
   ui.Play.title=label
   ui.Play.setAttribute('aria-label',label)
  }
  ui.Actions.hidden=s!==session
 }
 function stop(s){
  if(s.raf!=null)cancelAnimationFrame(s.raf)
  s.raf=null;s.playing=false
 }
 function clear(){
  const s=session
  if(!s)return
  session=null;stop(s)
  const old=s.before
  if(old){
   const v=old.view
   if(v.annotations===s.axes)v.annotations=old.annotations
   v.dim=old.dim
   if(v.mesh===s.frame){
    v.setMesh(old.mesh,false)
    v.restoreCamera(old.camera)
    v.history=old.history
    v.setFace(old.face)
    viewName=old.name
    $('viewName').innerHTML=old.label
   }
  }
  if(s.panel.isConnected)refresh(s.base)
 }
 function handle(a){
  if(!active()||a.startsWith('face-')||['views','fit','plus','minus','grid','wire','close'].includes(a))return false
  clear()
  return ['revert','cancel'].includes(a)
 }
 function fail(s,error){
  if(!valid(s))return
  clear()
  s.ui.Error.textContent=errorText(error)
 }
 // Only the temporary mesh deforms. Its topology and smoothing groups stay
 // constant while bending. Reusing them avoids re-hashing every triangle
 // and edge at display rate. A structural change uses the standard renderer.
 function deform(s,data){
  const f=s.frame,v=view
  if(!f||v.mesh!==f||v.section||v.tris!==v.original?.tris||v.tris?.length!==data.faces.length||
   data.faces!==f.faces||f.vertices.length!==data.vertices.length||f.edges.length!==data.edges.length)return false
  if(!s.sums){
   const groups=new Set()
   for(const t of v.tris)for(const g of t.groups)groups.add(g.sum)
   s.sums=[...groups]
  }
  for(let i=0;i<f.vertices.length;i++){
   const p=f.vertices[i],q=data.vertices[i]
   p[0]=q[0];p[1]=q[1];p[2]=q[2]
  }
  for(let i=0;i<f.edges.length;i++){
   const poly=f.edges[i],next=data.edges[i]
   if(poly.length!==next.length)return false
   for(let j=0;j<poly.length;j++)poly[j]=next[j]
  }
  for(const p of s.sums)p[0]=p[1]=p[2]=0
  for(const t of v.tris){
   const a=t.pts[0],b=t.pts[1],c=t.pts[2]
   const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2]
   const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx,r=Math.sqrt(x*x+y*y+z*z)||1
   t.n[0]=x/r;t.n[1]=y/r;t.n[2]=z/r
   for(const g of t.groups){g.sum[0]+=t.n[0];g.sum[1]+=t.n[1];g.sum[2]+=t.n[2]}
  }
  for(const p of s.sums){
   const r=Math.sqrt(p[0]*p[0]+p[1]*p[1]+p[2]*p[2])||1
   p[0]/=r;p[1]/=r;p[2]/=r
  }
  v.invalidate()
  return true
 }
 function renderFrame(s){
  if(!valid(s))return
  const data=s.geometry.frame(progress(s))
  // The regular camera fits actual vertices. Add unused outer corners so a
  // fit at any moment accommodates the full sweep without per-frame zoom.
  data.vertices.push(...s.corners)
  const first=!s.before
  if(first){
   s.before={view,mesh:view.mesh,camera:view.camera(),history:view.history.slice(),
    name:viewName,label:$('viewName').innerHTML,dim:view.dim,face:view.selectedFace,annotations:view.annotations}
   view.dim=false
   view.annotations=s.axes=(ctx,v)=>{
    ctx.save();ctx.setLineDash([7,4]);ctx.strokeStyle='#b95c13';ctx.lineWidth=1.5
    for(const [a,b] of s.geometry.lines(progress(s))){
     const [x,y]=v.project(a),[u,w]=v.project(b)
     ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,w);ctx.stroke()
    }
    ctx.restore()
   }
  }
  if(!deform(s,data)){s.sums=null;s.frame=data;view.setMesh(data,first)}
  refresh(s)
 }
 function animate(s){
  const start=s.amount.slice(),end=s.end
  const duration=Math.max(250,1850*Math.max(...start.map(v=>Math.abs(end-v))))
  let previous,elapsed=0
  function step(now){
   if(!valid(s)||!s.playing)return
   try{
    // Returning to a background tab must not jump across the animation.
    if(previous!=null)elapsed+=Math.min(now-previous,100)
    previous=now
    const t=clamp(elapsed/duration),k=t*t*(3-2*t)
    s.amount=start.map(f=>t>=1?end:f+(end-f)*k)
    if(t>=1){stop(s);s.end=1-end}
    renderFrame(s)
    if(s.playing)s.raf=requestAnimationFrame(step)
   }catch(e){fail(s,e)}
  }
  s.raf=requestAnimationFrame(step)
 }
 async function prepare(s){
  try{
   let payload
   const m=s.origin.model
   const centered=!!(m.operations?.length||m.finishing?.length||s.sheet.vmark)
   if(centered){
    // Use the verified blank whenever features were applied after bending.
    const blank=await api('sheet-flat',{action:'blank',model:m})
    if(!valid(s))return
    payload=blank.model
   }else{
    const sheet={...s.sheet,open:true}
    if(sheet.type!=='L')sheet.open2=true
    delete sheet.linkedDraft;delete sheet.sourceDraft
    payload={sheet}
   }
   const flat=await api('mesh',{model:payload})
   if(!valid(s))return
   s.geometry=BendGeometry26.prepare(s.sheet,flat.mesh,{centered})
   const [lo,hi]=s.geometry.bounds
   s.corners=Array.from({length:8},(_,i)=>lo.map((x,j)=>i&(1<<j)?hi[j]:x))
   s.loading=false
   renderFrame(s)
   if(s.playing)animate(s)
  }catch(e){fail(s,e)}
 }
 function bind(sheet,d){
  const panel=$('bend26')
  if(!panel||!d.bends.length)return
  const ui={}
  for(const k of ['State','Angles','Range','Open','Play','Fold','Actions','Back','Error'])ui[k]=$('bend26'+k)
  const base={origin:project,panel,sheet,ui,bends:d.bends,amount:d.bends.map(b=>b.open?0:1)}
  function change(to,scrub=false){
   if(waiting||!panel.isConnected||mode!=='design'||project!==base.origin)return
   if(!session&&(view.section||view.mesh!==mesh||window.HistoryTools?.rolling()||window.InlineTools?.active()||window.Select9?.items?.().length)){
    refresh(base);ui.Error.textContent='Önce açık işlemi veya seçimi bitir.'
    return
   }
   ui.Error.textContent=''
   const fresh=!session
   const s=session??={...base,base,loading:true,end:mean(base.amount)>0?0:1}
   if(s.panel!==panel)return
   stop(s)
   if(scrub){s.amount=s.amount.map(()=>to);if(to===0||to===1)s.end=1-to}
   else if(to!==null){s.playing=true;s.end=to??s.end}
   refresh(s)
   if(fresh){prepare(s);return}
   if(s.loading)return
   if(s.playing)animate(s)
   else if(scrub){try{renderFrame(s)}catch(e){fail(s,e)}}
  }
  ui.Open.onclick=()=>change(0)
  ui.Fold.onclick=()=>change(1)
  ui.Play.onclick=()=>change(session?.playing?null:undefined)
  ui.Range.oninput=()=>change(clamp(ui.Range.valueAsNumber/1000),true)
  ui.Back.onclick=clear
  refresh(base)
 }
 return {bind,controls,active,clear,handle}
})()
