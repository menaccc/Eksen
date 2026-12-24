
;(()=>{
'use strict'
const sizes=[3,4,5,6,8,10,12]
const presets=sizes.map(d=>({d,outer:d*2,bore:d,angle:90}))
const oneTool=s=>s.kind==='step'&&s.chain==='joined'&&!isPointed(s)
const fmt=v=>Number(v.toFixed(4)), niceMm=v=>Number(v.toFixed(3)).toLocaleString('tr-TR')
const center=(f,x,y)=>f.origin.map((p,i)=>p+x*f.u[i]+y*f.v[i])
const local=(f,pt)=>[f.u,f.v,f.normal].map(axis=>dot3(minus3(pt,f.origin),axis))
function inside([x,y],radius,loops){
 let solid=false
 for(const pts of loops){
  for(let i=1;i<pts.length;i++){
   const [a,b]=pts[i-1],[c,d]=pts[i],dx=c-a,dy=d-b
   if((b>y)!==(d>y)&&x<a+(y-b)*dx/dy)solid=!solid
   const t=Math.min(1,Math.max(0,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)))
   if(Math.hypot(x-a-t*dx,y-b-t*dy)<radius-1e-6)return false
  }
 }
 return solid
}
// Walk the local normal ray back to the first opposing surface of the part.
function materialDepth(f){
 const v=mesh.vertices.map(pt=>local(f,pt))
 const tris=[]
 for(const [i,j,k] of mesh.faces){
  const [x,y,z]=v[i],[a,b,c]=v[j],[d,e,g]=v[k],det=(a-x)*(e-y)-(b-y)*(d-x)
  if(Math.abs(det)<1e-10||Math.min(z,c,g)>-1e-5)continue
  tris.push([x,y,z,(e-y)/det,(x-d)/det,(y-b)/det,(a-x)/det,c-z,g-z])
 }
 return ([x,y])=>{
  let depth=Infinity
  for(const [a,b,z,ux,uy,vx,vy,za,zb] of tris){
   const u=ux*(x-a)+uy*(y-b),v=vx*(x-a)+vy*(y-b)
   if(u< -1e-6||v< -1e-6||u+v>1.000001)continue
   const dz=-(z+u*za+v*zb)
   if(dz>1e-5&&dz<depth)depth=dz
  }
  return depth
 }
}
const isSlot=s=>s.shape==='slot'
const isPointed=s=>s.end==='blind'&&!isSlot(s)&&s.tip==='cone'
const pointH=s=>isPointed(s)?s.d/(2*Math.tan(s.pointAngle*Math.PI/360)):0
function group(f,[x,y],s,h){
 const base={mode:'cut',finishCount:rounds().length,z:0,angle:360,axis:'y'}
 const bore=(d,length,end='blind')=>({...base,kind:'extrude',plane:frameOf(f),length,end,
  profile:isSlot(s)?{type:'slot',x,y,w:d+s.pitch,h:d,angle:s.rotation}:{type:'circle',x,y,r:d/2}})
 const spin=points=>({...base,kind:'revolve',length:1,end:'blind',
  plane:{id:0,origin:center(f,x,y),u:f.u,v:f.normal.map(a=>-a),normal:f.v},
  profile:{type:'polygon',points}})
 const ops=[isPointed(s)?spin([[0,0],[s.d/2,0],[s.d/2,s.depth-pointH(s)],[0,s.depth]]):
  bore(s.d,s.end==='through'?1:s.depth,s.end)]
 if(oneTool(s)){
  ops[0].stages=[{d:s.outer,depth:h},{d:s.middle,depth:s.middleDepth}]
  return ops
 }
 if(s.kind==='step')ops.push(bore(s.middle,s.middleDepth))
 if(['bore','step'].includes(s.kind))ops.push(bore(s.outer,h))
 if(s.kind==='sink'){
  if(isSlot(s))ops.push({...bore(s.outer,h),taper:-s.angle/2})
  else ops.push(spin([[0,0],[s.outer/2,0],[s.d/2,h],[0,h]]))
 }
 return ops
}
// Span of a round-ended slot. Point holes have a zero-length centre segment.
function span(s,[x,y]){
 const r=isSlot(s)?s.pitch/2:0,t=s.rotation*Math.PI/180
 return [[x-r*Math.cos(t),y-r*Math.sin(t)],[x+r*Math.cos(t),y+r*Math.sin(t)]]
}
function separation([a,b],[c,d]){
 const project=(p,u,v)=>{
  const x=v[0]-u[0],y=v[1]-u[1],t=Math.min(1,Math.max(0,((p[0]-u[0])*x+(p[1]-u[1])*y)/(x*x+y*y||1)))
  return Math.hypot(p[0]-u[0]-t*x,p[1]-u[1]-t*y)
 }
 const cross=(p,u,v)=>(p[0]-u[0])*(v[1]-u[1])-(p[1]-u[1])*(v[0]-u[0])
 if(cross(a,c,d)*cross(b,c,d)<0&&cross(c,a,b)*cross(d,a,b)<0)return 0
 return Math.min(project(a,c,d),project(b,c,d),project(c,a,b),project(d,a,b))
}
function show(){
 if(mode!=='design'||waiting)return msg('Önce bir parça aç.')
 if(!sketchReady())return
 const f=getPlane()
 if(!f?.id||!f.loops?.length){resetTool();return surfaceAction('holes')}
 const hit=clickedPoint?local(f,clickedPoint):[0,0],points=[hit.slice(0,2).map(fmt)]
 const thickness=materialDepth(f),t=thickness(points[0])
 let index=0,add=false,problem='',size=3
 const origin=project
 const number=(key,label,value,unit='mm')=>`<label class="field">${label}<div class="num"><input type="number" name="${key}" step="any" required value="${value}" aria-label="${label}"><span>${unit}</span></div></label>`
 const dlg=InlineTools.open('Delik sihirbazı · '+planeName(f),`<form id="hwEditor">
 <div class="hw-type">
 <button type="button" data-kind="plain">Düz delik</button>
 <button type="button" data-kind="bore">Silindirik havşa</button>
 <button type="button" data-kind="sink">Konik havşa</button>
 <button type="button" data-kind="step">Kademeli</button>
 <label>Kesit <select name="shape"><option value="round">Daire</option><option value="slot">Düz yuva</option></select></label>
 </div>
 <div class="hw-left">
 <div class="hw-map"><canvas hidden></canvas><svg class="hw-face" role="img" aria-label="Yüzde delik merkezleri"></svg></div>
 <div class="hw-tip">Yüz üzerinde merkezi seç veya X ve Y gir.</div>
 <details><summary>Kesit görünümü</summary><div class="hw-section"><svg viewBox="0 0 380 116" role="img" aria-label="Delik kesiti"></svg></div></details>
 </div>
 <div class="hw-right">
 <input type="hidden" name="kind" value="plain">
 <div class="hw-group"><h3>Ölçüler</h3>
 <div class="hw-fields">
 <label class="field">Şablon<select name="preset"></select></label>${number('d','Delik çapı',6)}
 ${number('pitch','Uç merkez aralığı',18)}${number('rotation','Yuva açısı',0,'°')}
 ${number('outer','Havşa çapı',12)}
 ${number('bore','Havşa derinliği',6)}
 ${number('middle','Ara çap',9)}${number('middleDepth','Ara derinlik',8)}
 <label class="field">Kademeler<select name="chain"><option value="separate">Ayrı kesimler</option><option value="joined">Tek unsur</option></select></label>
 ${number('angle','Tepe açısı',90,'°')}
 <label class="field">Bitiş<select name="end"><option value="through">Boydan boya</option><option value="blind">Kör delik</option></select></label>
 ${number('depth','Toplam derinlik',Number.isFinite(t)?Math.max(.05,fmt(t/2)):5)}
 <label class="field">Taban<select name="tip"><option value="flat">Düz</option><option value="cone">Matkap ucu</option></select></label>
 ${number('pointAngle','Uç açısı',118,'°')}
 </div>
 <button type="button" data-hw="preset" title="Şablon ölçülerini bu oturum için sakla">Şablonu güncelle</button></div>
 <div class="hw-group"><h3>Konumlar</h3>
 <div class="hw-line"><select name="pos" aria-label="Delik konumu"></select>
 <button type="button" data-hw="add" title="Konum ekle">${I('plus')}</button>
 <button type="button" data-hw="remove" title="Konumu sil">${I('trash')}</button></div>
 <div class="hw-fields">${number('x','Merkez X',points[0][0])}${number('y','Merkez Y',points[0][1])}</div>
 <button type="button" data-hw="center">Yüz merkezine taşı</button></div>
 </div>
 <div class="hw-foot actions"><div role="status"></div><button type="button" data-hw="preview">3B önizle</button><button type="button" data-hw="cancel" data-do="close">Vazgeç</button><button class="primary" type="submit">${I('check')}Uygula</button></div></form>`,{wide:true})
 dlg.classList.add('hole-wiz')
 const current=()=>dlg.open&&origin===project&&mode==='design'
 const find=k=>dlg.querySelector(k),form=find('form'),field=k=>form.elements.namedItem(k),button=k=>find(`[data-hw="${k}"]`)
 const scene=find('.hw-face'),tip=find('.hw-tip'),status=find('[role=status]'),ok=find('[type=submit]')
 const toggle=(id,off)=>{field(id).disabled=off;field(id).closest('label').hidden=off}
 const get=()=>Object.fromEntries([...form.elements].filter(el=>el.name).map(el=>[el.name,el.type==='number'?el.valueAsNumber:el.value]))
 const names=()=>{field('preset').innerHTML=presets.map((p,i)=>`<option value="${i}" ${i===size?'selected':''}>Ø${niceMm(p.d)} mm</option>`).join('')}
 names()
 for(const [n,v] of Object.entries(presets[size]))field(n).value=v
 function select(i){
  add=false;index=i
  field('x').value=points[i][0];field('y').value=points[i][1]
  update()
 }
 function profile(s,h,r){
  const bo=['bore','step'].includes(s.kind),sunk=s.kind==='sink',blind=s.end==='blind'
  const section=find('.hw-section svg')
  if(!Number.isFinite(h)||s.d<=0||r<=0||!Number.isFinite(r)){section.replaceChildren();return}
  const k=Math.min(48/r,16),d=k*s.d/2,D=r*k
  const bottom=blind?84:100,start=18,hr=Math.max(start+5,Math.min(bottom-6,start+h*(bottom-start)/(blind?s.depth:Math.max(1,thickness(points[index])))))
  const drill=isPointed(s)?pointH(s)/s.depth*(bottom-start):0
  const shoulder=s.kind==='step'?s.middleDepth*(bottom-start)/(blind?s.depth:Math.max(.01,thickness(points[index]))):0
  if(!Number.isFinite(hr+drill+shoulder)||!Number.isFinite(s.d)||s.kind==='step'&&!Number.isFinite(s.middle)){section.replaceChildren();return}
  const inset=s.kind==='step'?`V${hr}H${s.middle*k/2}V${start+shoulder}H${d}`:bo?`V${hr}H${d}`:sunk?`L${d} ${hr}`:''
  const side=`M115 18H${D}${inset}V${bottom-drill}${blind?'L0 '+bottom+'V100':''}H115Z`
  const shape=`<path d="${side}" fill="url(#hatch)" stroke="#49647b" stroke-width="1.4"/>`
  const detail=bo||sunk?`Ø${niceMm(s.outer)} · ${niceMm(h)} mm`:''
  section.innerHTML=`<defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="6" height="6" fill="#e8eff6"/><line x1="0" y1="0" x2="0" y2="6" stroke="#9cb4c9" stroke-width="1.25"/></pattern></defs>
  <g transform="translate(132 0)">${shape}<g transform="scale(-1 1)">${shape}</g>
  <path d="M0 3V113" stroke="#2063a2" stroke-dasharray="10 3 2 3"/></g>
  <g font-family="Arial" fill="#1d4163" font-size="12"><text x="263" y="36">Ø${niceMm(s.d)} mm</text>
  <text x="263" y="57">${blind?niceMm(s.depth)+' mm':'Boydan boya'}</text>
  <text x="263" y="78">${detail}</text></g>`
 }
 const loop=f.loops[0]
 const bounds=loop.reduce(([a,b,c,d],[x,y])=>[Math.min(a,x),Math.min(b,y),Math.max(c,x),Math.max(d,y)],[Infinity,Infinity,-Infinity,-Infinity])
 const [x0,y0,x1,y1]=bounds,w=x1-x0,ht=y1-y0,pad=Math.max(w,ht)*.10,mark=pad*.045
 scene.setAttribute('viewBox',[x0-pad,-y1-pad,w+2*pad,ht+2*pad].join(' '))
 const contour=f.loops.filter(l=>l.length).map(l=>'M'+l.map(([x,y])=>x+' '+(-y)).join('L')+'Z').join(' ')
 function paint(s,r){
  const validRadius=Number.isFinite(r)&&r>0&&r<Math.max(w,ht)
  scene.innerHTML=`<path d="${contour}" fill="#dce9f6" fill-rule="evenodd" stroke="#4d7290" vector-effect="non-scaling-stroke" stroke-width="1.5"/>
  <path d="M${x0-pad*.6} 0H${x1+pad*.6} M0 ${-y1-pad*.6}V${-y0+pad*.6}" stroke="#809fb7" vector-effect="non-scaling-stroke" stroke-dasharray="7 3 1 3"/>
  <g font-size="${mark*7}" font-family="Arial" font-weight="bold" fill="#446c92"><text x="${x1+pad*.6}" y="${-mark}">X</text><text x="${mark*2}" y="${-y1-pad*.44}">Y</text></g>`+
  points.map(([x,y],i)=>{
   if(!Number.isFinite(x)||!Number.isFinite(y))return ''
   const color=i===index?'#da6e15':'#126cb9',R=validRadius?r:mark*3
   return `<g data-index="${i}" transform="translate(${x} ${-y})" stroke="${color}">
    ${[R,...(s.kind==='step'&&s.middle>0?[s.middle/2]:[]),...(s.kind!=='plain'&&s.d>0?[s.d/2]:[])].map((radius,j)=>{
     const style=`fill="${j?'white':color}" fill-opacity="${j ? .8 : .12}" stroke-width="1.5" vector-effect="non-scaling-stroke"`
     return isSlot(s)&&s.pitch>0&&Number.isFinite(s.rotation)?`<rect x="${-radius-s.pitch/2}" y="${-radius}" width="${s.pitch+radius*2}" height="${radius*2}" rx="${radius}" transform="rotate(${-s.rotation})" ${style}/>`:`<circle r="${radius}" ${style}/>`
    }).join('')}
    <path d="M${-mark*3} 0H${mark*3}M0 ${-mark*3}V${mark*3}" stroke-width="1.4" vector-effect="non-scaling-stroke"/>
    <text x="${R+mark}" y="${-R}" font-size="${mark*6}" stroke="none" fill="${color}">${i+1}</text></g>`
  }).join('')
 }
 function validate(s,h,r){
  if(2e3<s.d||!(s.d>=.02))return 'Geçerli bir delik çapı gir.'
  if(s.kind!=='plain'){
   if(!(s.outer>=s.d+.02&&s.outer<=2000))return 'Havşa çapı delik çapından büyük olmalı.'
   if(s.kind==='sink'&&!(s.angle>0&&s.angle<180))return 'Tepe açısı 0° ile 180° arasında olmalı.'
   if(!(h>=.01&&h<=2000))return 'Geçerli bir havşa derinliği gir.'
  }
  if(isSlot(s)&&(!(s.pitch>=.01&&s.pitch+2*r<=2000&&Math.abs(s.rotation)<=360)))return 'Uç aralığını, uzunluğu ve açıyı kontrol et.'
  if(isSlot(s)&&s.kind==='sink'&&s.angle>160)return 'Yuva için havşa tepe açısı en fazla 160° olmalı.'
  if(isPointed(s)&&(!(s.pointAngle>=10&&s.pointAngle<180)||!(s.depth-pointH(s)>h+.01)))return 'Uç açısını 10° ile 180° arasında seç. Toplam derinlik havşa ve matkap ucuna yetmeli.'
  if(s.kind==='step'&&!(s.middle>s.d+.019&&s.middle<s.outer-.019&&s.middleDepth>=h+.01&&s.middleDepth<=2000))return 'Ara çap iki çapın arasında olmalı. Ara derinlik havşayı geçmeli.'
  if(s.end==='blind'&&!(s.depth>=.01&&s.depth<=2000&&s.depth>h&&(s.kind!=='step'||s.depth-pointH(s)>s.middleDepth)))return 'Toplam derinlik havşa derinliğini geçmeli.'
  if(points.length*(s.kind==='plain'||oneTool(s)?1:s.kind==='step'?3:2)+steps().length>32)return 'Bu parçada en fazla 32 ek eskiz kullanılabilir.'
  for(let i=0;i<points.length;i++){
   const point=points[i]
   if(!point.every(Number.isFinite)||point.some(a=>Math.abs(a)>2000))return 'Merkez için geçerli X ve Y gir.'
   if(!inside(point,r,f.loops))return `${i+1}. delik yüzün dışına veya mevcut boşluğa taşıyor.`
   const seg=span(s,point)
   if(isSlot(s)&&f.loops.some(loop=>loop.some((pt,k)=>k&&separation(seg,[loop[k-1],pt])<r-1e-6)))return `${i+1}. yuva yüz sınırını geçiyor.`
   if(points.slice(0,i).some(q=>separation(span(s,q),seg)<=2*r))return 'Delik ağızları kesişiyor.'
   const limit=Math.min(thickness(point),...seg.map(thickness))
   if(s.kind==='step'&&s.middleDepth>=limit-1e-4)return `${i+1}. ara kademe parçayı geçiyor.`
   if(h>=limit-1e-4)return `${i+1}. havşa parçayı boydan boya geçiyor.`
   if(s.end==='blind'&&s.depth>=limit-1e-4)return `${i+1}. delik için ${niceMm(limit)} mm’den kısa bir derinlik gir.`
  }
  return ''
 }
 function check(){
  const s=get(),h=['bore','step'].includes(s.kind)?s.bore:s.kind==='sink'?Number(((s.outer-s.d)/2/Math.tan(s.angle*Math.PI/360)).toFixed(6)):0
  const r=(s.kind==='plain'?s.d:s.outer)/2
  return {s,r,h}
 }
 let overlayDims=null
 function update(){
  const {s,r,h}=check()
  overlayDims={s,r}
  for(const b of dlg.querySelectorAll('[data-kind]'))b.classList.toggle('active',b.dataset.kind===s.kind)
  clearPreview()
  toggle('chain',s.kind!=='step'||isPointed(s))
  toggle('pitch',!isSlot(s));toggle('rotation',!isSlot(s))
  toggle('tip',isSlot(s)||s.end!=='blind');toggle('pointAngle',!isPointed(s))
  toggle('middle',s.kind!=='step');toggle('middleDepth',s.kind!=='step')
  toggle('outer',s.kind==='plain');toggle('bore',!['bore','step'].includes(s.kind));toggle('angle',s.kind!=='sink');toggle('depth',s.end!=='blind')
  button('remove').disabled=points.length<2
  button('add').classList.toggle('active',add)
  tip.textContent=add?'Yeni delik için modelde seçili yüze veya haritaya tıkla.':'Merkezi modelde veya haritada taşı. İkinci delik için + düğmesini kullan.'
  field('pos').innerHTML=points.map((p,i)=>`<option value="${i}" ${i===index?'selected':''}>${i+1} · ${niceMm(p[0])} / ${niceMm(p[1])}</option>`).join('')
  problem=validate(s,h,r)
  status.className=problem?'hw-error':''
  status.textContent=problem||(points.length+' delik'+(s.kind==='sink'?' · Havşa derinliği '+niceMm(h)+' mm':''))
  if(!problem&&isPointed(s))status.textContent+=' · Düz derinlik '+niceMm(s.depth-pointH(s))+' mm'
  ok.disabled=button('preview').disabled=!!problem
  paint(s,r);profile(s,h,r);view.invalidate(false)
 }
 const moveCenter=pt=>{
  if(!current()||waiting||busy||!pt.every(Number.isFinite))return
  const xy=pt.map(v=>Math.round(v*10)/10)
  dlg.dataset.changed='1'
  if(add){points.push(xy);select(points.length-1)}
  else{points[index]=xy;select(index)}
 }
 scene.onclick=e=>{
  const before=e.target.closest('[data-index]')
  if(before&&!add&&Number(before.dataset.index)!==index)return select(Number(before.dataset.index))
  const t=new DOMPoint(e.clientX,e.clientY).matrixTransform(scene.getScreenCTM().inverse())
  moveCenter([t.x,-t.y])
 }
 // Keep editing the original face, even if the model is orbited.
 const originalFace=view.onFace,originalOverlay=view.overlay
 const pick=(id,point)=>{
  if(!current()||waiting||busy)return
  if(id!==f.id||!point)return msg('Delik merkezi için seçili düz yüzü kullan.')
  moveCenter(local(f,point).slice(0,2))
 }
 const overlay=(ctx,v)=>{
  originalOverlay?.call(v,ctx,v)
  if(!current()||!overlayDims||dot3(v.eye,f.normal)<=0)return
  const {s,r}=overlayDims
  ctx.save()
  ctx.lineWidth=1.7;ctx.font='bold 12px Arial'
  for(const [i,pt] of points.entries()){
   if(!pt.every(Number.isFinite))continue
   const [x,y]=v.project(center(f,...pt))
   if(!Number.isFinite(x+y))continue
   ctx.fillStyle=ctx.strokeStyle=problem?'#ab3526':i===index?'#bf540e':'#0b62aa'
   ctx.beginPath()
   ctx.moveTo(x-5,y);ctx.lineTo(x+5,y);ctx.moveTo(x,y-5);ctx.lineTo(x,y+5);ctx.stroke()
   ctx.fillText(String(i+1),x+7,y-7)
   if(!(r>0&&r<Math.max(w,ht))||!Number.isFinite(r))continue
   const [a,b]=span(s,pt),rotation=isSlot(s)?s.rotation*Math.PI/180:0
   if(![...a,...b,rotation].every(Number.isFinite))continue
   ctx.beginPath()
   for(const [j,c] of [b,a].entries()){
    for(let n=0;n<=24;n++){
     const angle=rotation+Math.PI*(j-.5+n/24)
     const [u,vv]=v.project(center(f,c[0]+r*Math.cos(angle),c[1]+r*Math.sin(angle)))
     if(!j&&!n)ctx.moveTo(u,vv);else ctx.lineTo(u,vv)
    }
   }
   ctx.closePath();ctx.stroke()
  }
  ctx.restore()
 }
 button('add').onclick=()=>{add=!add;update()}
 button('center').onclick=()=>{points[index]=[0,0];select(index)}
 button('remove').onclick=()=>{points.splice(index,1);select(Math.min(index,points.length-1))}
 for(const b of dlg.querySelectorAll('[data-kind]'))b.onclick=()=>{field('kind').value=b.dataset.kind;update()}
 form.oninput=e=>{
  if(e.target.name==='pos')return select(+e.target.value)
  if(e.target.name==='preset'){
   size=+e.target.value
   for(const [n,v] of Object.entries(presets[size]))field(n).value=v
  }
  points[index]=[field('x').valueAsNumber,field('y').valueAsNumber]
  update()
 }
 button('preset').onclick=()=>{
  const {d,outer,bore,angle,kind}=get()
  const D=kind==='plain'&&!(outer>d)?2*d:outer
  const h=['bore','step'].includes(kind)?bore:presets[size].bore
  const a=kind==='sink'?angle:presets[size].angle
  if(!(d>=.02&&d<=2000&&D>d&&h>=.01&&a>0&&a<180)){
   status.className='hw-error';status.textContent='Çapları, havşa derinliğini ve açıyı kontrol et.';return
  }
  presets[size]={d,outer:D,bore:h,angle:a};names()
  for(const [n,v] of Object.entries(presets[size]))field(n).value=v
  update()
  status.className='';status.textContent='Şablon bu oturum için güncellendi.'
 }
 let viewer=null,busy=false
 const canvas=find('.hw-map canvas')
 function clearPreview(){
  if(viewer)viewer.destroy()
  viewer=null;canvas.hidden=true;scene.style.display='';button('preview').textContent='3B önizle'
 }
 function candidate(){
  const {s,h}=check(),p=clone(project)
  p.model.operations??=[]
  for(const xy of points)p.model.operations.push(...group(f,xy,s,h))
  return p
 }
 button('preview').onclick=async()=>{
  if(!current()||waiting||busy||problem)return
  if(viewer){update();return}
  form.inert=busy=true;status.className='';status.textContent='Kesim hesaplanıyor…'
  try{
   const result=await api('mesh',{model:candidate().model})
   if(!current())return
   canvas.hidden=false;scene.style.display='none'
   viewer=new CadView(canvas);viewer.setModel(result.model);viewer.setMesh(result.mesh,true)
   button('preview').textContent='Yüze dön'
   status.textContent='Kaldırılan hacim '+niceMm(mesh.volume-result.mesh.volume)+' mm³'
   tip.textContent='Önizlemeyi sürükleyerek çevir. Ölçü değişince yüz görünümüne dönülür.'
  }catch(err){clearPreview();status.className='hw-error';status.textContent=errorText(err)}
  finally{form.inert=busy=false}
 }
 dlg.addEventListener('close',()=>{
  clearPreview()
  if(view.onFace===pick)view.onFace=originalFace
  if(view.overlay===overlay)view.overlay=originalOverlay
  view.invalidate(false)
 },{once:true})
 form.onsubmit=async e=>{
  e.preventDefault();if(!current()||waiting||busy||problem||form.inert)return
  const p=candidate()
  form.inert=true;status.className='';status.textContent='Delikler oluşturuluyor…'
  try{
   if(await apply(p,'@s'+(p.model.operations.length-1),false,'edit',true))dlg.close()
  }catch(err){status.className='hw-error';status.textContent=errorText(err)}
  finally{form.inert=false}
 }
 view.onFace=pick;view.overlay=overlay;dlg.allowFacePick=true
 update()
}
window.Holes={open:show}
})()

