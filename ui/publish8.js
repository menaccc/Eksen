/* The exported viewer receives only the visible triangle/edge buffers, captions
   and presentation settings. It requires neither the CAD server nor file access. */
window.Publish8=(()=>{
'use strict'
const limit=(v,l,h,d)=>Number.isFinite(v)?Math.max(l,Math.min(h,v)):d
const validHex=v=>typeof v==='string'&&/^#[a-f\d]{6}$/i.test(v)
const text=(v,n=80)=>typeof v==='string'?v.slice(0,n):''
const group=(a,n)=>Array.isArray(a)?a.slice(0,n).filter(v=>v&&typeof v==='object'):[]
const finite3=p=>Array.isArray(p)&&p.length===3&&p.every(n=>Number.isFinite(n)&&Math.abs(n)<1e7)
const vec=(p,n,cap)=>Array.isArray(p)&&p.length===n?p.map(v=>limit(v,-cap,cap,0)):Array(n).fill(0)
const choice=(s,values)=>values.includes(s)?s:values[0]
function frame(s,ids){
 const cam=s?.cam||{}
 return {title:text(s?.title),caption:text(s?.caption,420),
  cam:{yaw:limit(cam.yaw,-1e5,1e5,.78),elevation:limit(cam.elevation,-Math.PI/2,Math.PI/2,.62),
   roll:limit(cam.roll,-1e5,1e5,0),zoom:limit(cam.zoom,.01,80,1),pan:vec(cam.pan,2,100),
   perspective:!!cam.perspective,distance:limit(cam.distance,1.8,10,2.5)},
  positions:group(s?.positions,20).filter(p=>ids.has(p.id)).map(p=>({id:p.id,xyz:vec(p.xyz,3,3)})),
  section:choice(s?.section,['','x','y','z']),cut:limit(s?.cut,0,100,50),flip:!!s?.flip}
}
function properties(p,m){
 const s=p?.showcase
 if(!s||typeof s!=='object')return {}
 const ids=new Set(m?.components?.map(c=>c.id)||['body'])
 return {showcase:{hash:text(s.hash,32),look:choice(s.look,['edges','shade','clean','hidden','toon','wire']),
  scene:choice(s.scene,['white','cloud','studio','ice','night']),exposure:limit(s.exposure,40,155,100),
  azimuth:limit(s.azimuth,-180,180,-112),height:limit(s.height,-30,90,38),labels:!!s.labels,
  duration:limit(s.duration,1,10,3),shadow:s.shadow!==false,
  parts:group(s.parts,20).filter(c=>ids.has(c.id)).map(c=>({id:c.id,
    label:text(c.label,56),color:validHex(c.color)?c.color:'#b4c6d7',finish:choice(c.finish,['satin','matte','polish'])})),
  pose:frame(s.pose,ids),steps:group(s.steps,24).map(step=>frame(step,ids)),
  notes:group(s.notes,48).filter(r=>ids.has(r.id)&&finite3(r.p)&&text(r.body,160).trim())
   .map(r=>({id:r.id,body:text(r.body,160),p:r.p.slice()}))}}
}
// Copy only visible triangles. Unreferenced vertices can contain hidden solid
// geometry, so remap all vertex indices rather than copying the original mesh.
function packet(p,source){
 const mesh={vertices:[],faces:[],edges:[],components:[]}
 const m=p.model,hidden=new Set(m.hiddenParts||[])
 const groups=source.components?.length?source.components:[{id:'body',faceStart:0,faceCount:source.faces.length,edgeStart:0,edgeCount:source.edges.length}]
 const names=[]
 for(const g of groups){
  if(hidden.has(g.id)||!g.faceCount)continue
  const start=mesh.vertices.length
  const c={id:g.id,faceStart:mesh.faces.length,edgeStart:mesh.edges.length,faceCount:g.faceCount,edgeCount:g.edgeCount,from:start}
  const indices=new Map()
  const index=i=>{
   if(!indices.has(i)){indices.set(i,mesh.vertices.length);mesh.vertices.push(source.vertices[i].slice())}
   return indices.get(i)
  }
  for(let i=0;i<g.faceCount;i++)mesh.faces.push(source.faces[g.faceStart+i].map(index))
  for(let i=0;i<g.edgeCount;i++)mesh.edges.push(source.edges[g.edgeStart+i].map(pt=>pt.slice()))
  c.to=mesh.vertices.length;mesh.components.push(c)
  names.push(text(m.components?.find(a=>a.id===c.id)?.name||p.name,56))
 }
 if(!mesh.vertices.length)throw Error('Görünür bir katı seç.')
 if(mesh.faces.length>350000)throw Error('Sunum sınırı 350.000 üçgen. Daha az bileşen göster.')
 // A geometry change invalidates hand-picked coordinates. This local change
 // detector is an identity hint, not an authentication mechanism.
 let hash=2166136261
 for(const c of JSON.stringify([mesh.components.map(c=>c.id),mesh.vertices,mesh.faces]))hash=Math.imul(hash^c.charCodeAt(0),16777619)
 const id=(hash>>>0).toString(16)+'-'+mesh.faces.length
 const saved=properties(p,m).showcase
 const opts=saved||properties({showcase:{labels:groups.length>1}},m).showcase
 const changed=!!saved&&saved.hash!==id
 if(changed)opts.notes=[]
 if(!saved)opts.pose=null
 opts.hash=id
 const ids=new Set(mesh.components.map(c=>c.id))
 opts.notes=opts.notes.filter(n=>ids.has(n.id))
 for(const shot of [opts.pose,...opts.steps])if(shot)shot.positions=shot.positions.filter(c=>ids.has(c.id))
 const palette=['#b2c5d6','#e6af68','#81afcf','#81bda9','#bcaed1','#cf8a71']
 opts.parts=mesh.components.map((c,i)=>{
  const old=opts.parts.find(a=>a.id===c.id)
  return {id:c.id,label:old?.label||names[i],color:old?.color||palette[i%palette.length],finish:old?.finish||'satin'}
 })
 return {mesh,opts,name:text(p.name),changed}
}
// This function is also the complete runtime of the standalone review file.
// Keep dependencies to DOM APIs and the bundled CadView.
function viewer(data,host){
 'use strict'
 host=host||{}
 const {mesh,opts:s}=data
 const root=document.getElementById('pub8')
 const g=id=>root.querySelector('#p8'+id),all=q=>[...root.querySelectorAll(q)]
 const multi=mesh.components.length>1,editor=!!host.save
 const num=n=>Number(n.toFixed(2)).toLocaleString('tr-TR')
 const btn=(id,name,cls='')=>'<button type="button" id="p8'+id+'" class="'+cls+'">'+name+'</button>'
 const range=(id,a,b,step=1)=>'<input id="p8'+id+'" type="range" min="'+a+'" max="'+b+'" step="'+step+'">'
 const sel=(id,items)=>'<select id="p8'+id+'">'+items.map(([k,t])=>'<option value="'+k+'">'+t+'</option>').join('')+'</select>'
 const viewNames=[['','Serbest'],['iso','İzometrik'],['front','Ön'],['top','Üst'],['right','Sağ'],['left','Sol'],['bottom','Alt'],['back','Arka']]
 const video=typeof MediaRecorder==='function'&&HTMLCanvasElement.prototype.captureStream&&MediaRecorder.isTypeSupported('video/webm')
 const label=(t,v)=>'<label>'+t+v+'</label>'
 root.innerHTML='<div class="pubMain"><div class="pubScreen"><canvas id="p8Canvas" aria-label="3B inceleme alanı"></canvas>'+
 '<div class="pubView">'+sel('View',viewNames)+btn('Fit','Sığdır')+btn('Ruler','Ölç')+btn('Mark','Not ekle')+'</div>'+
 '<div id="p8Caption" hidden></div></div><div class="pubTimeline"><div class="pubButtons">'+
 btn('Prev','‹')+btn('Play','Oynat','pubPrimary')+btn('Next','›')+btn('Turn','Döndür')+
 (video?btn('Film','WebM'):'')+'</div><output id="p8Count"></output>'+range('Time',0,1000)+'</div>'+
 '<div id="p8Message" role="status"></div></div>'+
 '<div class="pubSide"><div class="pubTabs"><button type="button" data-p8="Look">Sahne</button><button type="button" data-p8="Story">Adımlar</button><button type="button" data-p8="Review">İnceleme</button></div>'+
 '<div id="p8Look" class="pubPanel"><div class="pubGrid">'+
 label('Görünüm',sel('Style',[['edges','Kenarlı'],['shade','Pürüzsüz'],['clean','Teknik çizgi'],['hidden','Gizli çizgi'],['toon','İllüstrasyon'],['wire','Tel kafes']]))+
 label('Arka plan',sel('Scene',[['white','Beyaz'],['cloud','Buz grisi'],['studio','Stüdyo'],['ice','Mavi'],['night','Gece']]))+
 '</div><div class="pubChecks">'+label('Perspektif','<input type="checkbox" id="p8Perspective">')+label('Gölge','<input type="checkbox" id="p8Shadow">')+
 '</div><div class="pubGrid">'+label('Işık yönü',range('Azimuth',-180,180))+label('Yükseklik',range('Height',-30,90))+
 label('Parlaklık',range('Exposure',40,155))+label('Kamera uzaklığı',range('Distance',1.8,10,.1))+'</div>'+
 '<h4>Parça görünümü</h4><select id="p8Part" aria-label="Görünür parça"></select><input id="p8Label" aria-label="Parça etiketi" maxlength="56">'+
 '<div class="pubGrid">'+label('Renk','<input type="color" id="p8Color">')+label('Yüzey',sel('Finish',[['satin','Saten'],['matte','Mat'],['polish','Parlak']]))+'</div>'+
 '<div class="pubChecks">'+label('Etiketleri göster','<input type="checkbox" id="p8Labels">')+'</div>'+
 (multi?'<h4>Patlatılmış görünüş</h4><div class="pubShift">'+[0,1,2].map(i=>label('XYZ'[i]+' · mm','<input type="number" step="any" id="p8D'+i+'">')).join('')+'</div>'+
 '<div class="pubButtons">'+btn('Explode','Ayır')+btn('Reset','Birleştir')+'</div>':'')+'</div>'+
 '<div id="p8Story" class="pubPanel" hidden><div id="p8List"></div>'+
 (editor?'<input id="p8Title" placeholder="Adım adı" maxlength="80"><textarea id="p8Hint" placeholder="Montaj talimatı" maxlength="420"></textarea>'+
 '<div class="pubButtons">'+btn('Add','Adım ekle','pubPrimary')+btn('Update','Güncelle')+'</div>'+
 '<div class="pubButtons">'+btn('Up','Yukarı')+btn('Down','Aşağı')+btn('Remove','Sil')+'</div>'+
 (multi?'<div class="pubButtons">'+btn('Sequence','Söküm sırası')+btn('Reverse','Ters çevir')+'</div>':''):'')+
 label('Geçiş süresi · sn',range('Duration',1,10,.5))+
 '<small>Adımlar kamera, kesit ve bileşen konumlarını saklar. Renkler ve etiketler tüm sunumda ortaktır.</small></div>'+
 '<div id="p8Review" class="pubPanel" hidden><h4>Kesit</h4><div class="pubGrid">'+
 label('Düzlem',sel('Section',[['','Kapalı'],['x','YZ'],['y','XZ'],['z','XY']]))+
 label('Konum',range('Clip',0,100))+'</div><div class="pubChecks">'+label('Ters yön','<input type="checkbox" id="p8Flip">')+'</div>'+
 '<h4>İşaretleme</h4><textarea id="p8Note" maxlength="160" placeholder="Not yaz, ardından yüzeye tıkla"></textarea>'+
 '<div class="pubButtons">'+btn('Pin','Konum seç')+btn('Clear','Ölçüyü sil')+'</div><div id="p8Notes"></div>'+
 '<div class="pubButtons">'+btn('In','Not al · JSON')+btn('Out','Not ver · JSON')+'</div>'+
 '<input id="p8File" hidden type="file" accept=".json"><small>Ölçüler görünür üçgen ağ üzerinden hesaplanır. Kesit ve ölçüler inceleme amaçlıdır.</small></div></div>'+
 '<div class="pubFooter"><span id="p8Name"></span><div class="pubButtons">'+btn('PNG','PNG')+
 (editor?btn('Batch','Adımları ZIP yap')+btn('HTML','3B HTML')+btn('Save','Projeye uygula','pubSave'):btn('Print','Yazdır'))+'</div></div>'
 const clone=o=>JSON.parse(JSON.stringify(o))
 const status=(msg,bad=false)=>{g('Message').textContent=msg;g('Message').classList.toggle('pubWarn',bad)}
 const canv=g('Canvas'),cad=new CadView(canv)
 const zero=()=>[0,0,0],clamp=(v,min,max)=>Math.max(min,Math.min(max,v))
 const sub=(p,q)=>p.map((x,i)=>x-q[i]),add=(p,q)=>p.map((x,i)=>x+q[i]),mix=(a,b,t)=>a+(b-a)*t
 const deg=Math.PI/180
 cad.grid=false;cad.triad=()=>{}
 cad.setMesh(mesh)
 const span=cad.span
 const origins=mesh.vertices.map(x=>x.slice()),wire=mesh.edges.map(e=>e.map(p=>p.slice()))
 const groups=mesh.components.map((c,i)=>{
  const lo=origins[c.from].slice(),hi=lo.slice()
  for(let j=c.from;j<c.to;j++)for(let k=0;k<3;k++){
   lo[k]=Math.min(lo[k],origins[j][k]);hi[k]=Math.max(hi[k],origins[j][k])
  }
  return {c,lo,hi,center:lo.map((x,i)=>(x+hi[i])/2),pos:zero(),part:s.parts[i]}
 })
 const byId=id=>groups.find(e=>e.c.id===id)
 const selected=()=>groups[Number(g('Part').value)||0]
 const idle='Sürükle ve döndür · Shift ile kaydır · Tekerlekle yakınlaştır'
 g('Name').textContent=data.name
 const colors={white:['#ffffff','#ffffff'],cloud:['#e4edf6','#fefefe'],studio:['#c3cdd8','#f4f7fa'],ice:['#accde5','#f4fbff'],night:['#122238','#344f68']}
 cad.background=(ctx,v)=>{
  const bg=ctx.createLinearGradient(0,0,0,v.H),pair=colors[s.scene]
  bg.addColorStop(0,pair[0]);bg.addColorStop(1,pair[1]);ctx.fillStyle=bg;ctx.fillRect(0,0,v.W,v.H)
 }
 g('View').value='iso';g('View').options[0].disabled=true
 cad.onOrbit=()=>{g('View').value=''}
 const initialColor=cad.color.bind(cad)
 cad.color=(p,n,id,plane)=>{
  const color=initialColor(p,n,id,plane),which=byId(id)?.part.finish
  if(which==='satin')return color
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
  const intensity=s.exposure/100,diffuse=.46+.53*Math.max(0,dot(n,cad.light.direction))
  const glint=Math.pow(Math.max(0,dot(n,cad.light.direction)*2*dot(n,cad.eye)-dot(cad.light.direction,cad.eye)),28)
  return cad.paints.get('component:'+id).map(v=>clamp((diffuse*v+(which==='polish'?142*glint:0))*intensity,0,255))
 }
 function paint(){
  cad.style=s.look==='wire'?'edges':s.look
  cad.wire=s.look==='wire';cad.shadows=s.shadow
  const a=s.azimuth*deg,h=s.height*deg
  cad.light={direction:[Math.cos(a)*Math.cos(h),Math.sin(a)*Math.cos(h),Math.sin(h)],intensity:s.exposure/100,ambient:0}
  cad.paints=new Map(s.parts.map(p=>['component:'+p.id,p.color.slice(1).match(/../g).map(x=>parseInt(x,16))]))
  cad.invalidate()
 }
 const currentSlice=()=>({section:g('Section').value,cut:Number(g('Clip').value),flip:g('Flip').checked})
 function slice(){
  const {section,cut,flip}=currentSlice(),axis='xyz'.indexOf(section)
  const on=!!section
  g('Clip').disabled=g('Flip').disabled=!on
  if(!on){if(cad.section)cad.setSection(null);else cad.invalidate();return}
  cad.setSection(axis,mix(cad.lo[axis],cad.hi[axis],cut/100),flip)
 }
 function move(offsets){
  let changed=false
  const lo=[Infinity,Infinity,Infinity],hi=lo.map(v=>-v)
  for(const {c,lo:min,hi:max,pos} of groups){
   const xyz=offsets.find(p=>p.id===c.id)?.xyz||zero()
   for(let k=0;k<3;k++){
    const value=xyz[k]*span
    lo[k]=Math.min(lo[k],min[k]+value);hi[k]=Math.max(hi[k],max[k]+value)
    if(value===pos[k])continue
    changed=true;pos[k]=value
    for(let j=c.from;j<c.to;j++)mesh.vertices[j][k]=origins[j][k]+value
    for(let j=c.edgeStart;j<c.edgeStart+c.edgeCount;j++){
     const e=mesh.edges[j]
     for(let l=0;l<e.length;l++)e[l][k]=wire[j][l][k]+value
    }
   }
  }
  if(changed){
   cad.lo=lo;cad.hi=hi;cad.center=lo.map((x,i)=>(x+hi[i])/2);cad.span=Math.hypot(...sub(hi,lo))||1
   slice()
  }
 }
 const offsets=()=>groups.map(({c,pos})=>({id:c.id,xyz:pos.map(v=>v/span)}))
 const snap=(title='',caption='')=>({title,caption,cam:cad.camera(),positions:offsets(),...currentSlice()})
 const snapExport=()=>({...clone(s),pose:snap()})
 // Stable assembly-local picked coordinates permit pose changes without
 // modifying the underlying CAD document or losing review mark positions.
 let tool='',measure=[],step=-1,clock=0,animation=0,recording=null,destroyed=false
 const anchor=p=>add(p.p,byId(p.id).pos)
 const length=()=>Math.hypot(...sub(anchor(measure[0]),anchor(measure[1])))
 cad.annotations=(ctx,view)=>{
  ctx.save()
  const W=view.W,H=view.H
  ctx.lineWidth=1.3;ctx.lineJoin='round';ctx.textBaseline='middle';ctx.font='600 12px "Segoe UI", sans-serif'
  const box=(x,y,str,bg,fg,max=175)=>{
   const w=Math.min(max,ctx.measureText(str).width+18)
   x=clamp(x-w/2,5,W-w-5);y=clamp(y,12,H-14)
   ctx.fillStyle=bg;ctx.beginPath();ctx.roundRect(x,y-10,w,21,5);ctx.fill()
   ctx.fillStyle=fg;ctx.fillText(str,x+9,y+.5,w-18)
   return [x+w/2,y]
  }
  function marker(x,y,color){
   ctx.beginPath();ctx.arc(x,y,4.2,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();ctx.strokeStyle='#ffffff';ctx.stroke()
  }
  if(s.labels){
   const items=groups.map(({part,center,pos},i)=>({t:(i+1)+' · '+part.label,p:view.project(add(center,pos))}))
   for(const side of [-1,1]){
    const rows=items.filter(a=>(a.p[0]<W/2?-1:1)===side).sort((a,b)=>a.p[1]-b.p[1])
    rows.forEach(({p,t},i)=>{
     const x=side<0?Math.min(100,W*.18):W-Math.min(100,W*.18)
     const y=H*.5+(i-(rows.length-1)/2)*Math.min(36,(H-105)/rows.length)
     ctx.beginPath();ctx.moveTo(...p.slice(0,2));ctx.lineTo(x,y)
     ctx.strokeStyle=s.scene==='night'?'#cedbed':'#4c728e';ctx.stroke()
     marker(p[0],p[1],'#315e84')
     box(x,y,t,'#173f63','#ffffff',Math.min(180,W*.32))
    })
   }
  }
  s.notes.forEach((n,i)=>{
   const [x,y]=view.project(anchor(n));marker(x,y,'#bc5410')
   box(x+10,y-13,String(i+1),'#98400b','#fff')
  })
  if(measure.length===2){
   const [a,b]=measure.map(p=>view.project(anchor(p)))
   ctx.strokeStyle='#198152';ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke()
   box((a[0]+b[0])/2,(a[1]+b[1])/2-19,'≈ '+num(length())+' mm','#126b4c','#fff')
  }
  measure.forEach(p=>{const [x,y]=view.project(anchor(p));marker(x,y,'#198152')})
  ctx.restore()
 }
 function tab(name){
  for(const b of all('[data-p8]')){
   const now=b.dataset.p8===name
   b.setAttribute('aria-pressed',String(now));g(b.dataset.p8).hidden=!now
  }
 }
 all('[data-p8]').forEach(b=>b.onclick=()=>tab(b.dataset.p8))
 const button=(name,action)=>{
  const b=document.createElement('button');b.type='button';b.textContent=name;b.onclick=action;return b
 }
 const download=(blob,suffix)=>{
  const link=document.createElement('a'),url=URL.createObjectURL(blob)
  link.href=url;link.download=(data.name.replace(/[^\p{L}\p{N}_ -]/gu,'_')||'Eksen')+suffix
  document.body.appendChild(link);link.click();link.remove()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
 }
 function notes(){
  const list=g('Notes');list.replaceChildren()
  s.notes.forEach((r,i)=>{
   const d=document.createElement('div'),name=document.createElement('div')
   name.textContent=(i+1)+' · '+byId(r.id).part.label+' · '+r.body
   d.append(name,button('Sil',()=>{s.notes.splice(i,1);notes();cad.invalidate()}));list.append(d)
  })
  g('Out').disabled=!s.notes.length
 }
 g('Out').onclick=()=>download(new Blob([JSON.stringify({type:'EksenReview1',hash:s.hash,notes:s.notes},null,2)],{type:'application/json'}),'_notlar.json')
 g('In').onclick=()=>g('File').click()
 g('File').onchange=async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return
  try{
   if(f.size>131072)throw Error()
   const record=JSON.parse(await f.text())
   if(record.type!=='EksenReview1'||record.hash!==s.hash)throw Error('Notlar bu model sürümüne ait değil.')
   if(!Array.isArray(record.notes)||record.notes.length>48)throw Error()
   const merged=s.notes.slice()
   for(const n of record.notes){
    const part=byId(n?.id)
    if(!part||typeof n.body!=='string'||!n.body.trim()||n.body.length>160||!Array.isArray(n.p)||n.p.length!==3||
     !n.p.every((v,i)=>Number.isFinite(v)&&v>=part.lo[i]-.001&&v<=part.hi[i]+.001))throw Error()
    if(!merged.some(m=>m.id===n.id&&m.body===n.body&&m.p.every((v,k)=>v===n.p[k])))merged.push({id:n.id,p:n.p,body:n.body})
   }
   if(merged.length>48)throw Error('En fazla 48 not tutulur.')
   s.notes=merged;notes();cad.invalidate();status('Notlar birleştirildi.')
  }catch(err){status(err instanceof SyntaxError?'Geçersiz JSON dosyası.':err.message||'Geçerli bir not listesi seç.',true)}
 }
 function pick(name){
  stop();tool=name
  canv.classList.toggle('pubPick',!!tool)
  g('Ruler').setAttribute('aria-pressed',String(tool==='measure'))
  g('Mark').setAttribute('aria-pressed',String(tool==='note'))
  if(name==='measure'){measure=[];status('Ölçmek için iki yüzey noktası seç.');cad.invalidate()}
  else if(name==='note'){tab('Review');status('Not metnini yaz ve görünür bir yüzeye tıkla.');g('Note').focus()}
  else status(idle)
 }
 g('Clear').onclick=()=>{measure=[];pick('');cad.invalidate()}
 g('Mark').onclick=()=>pick(tool==='note'?'':'note')
 g('Pin').onclick=()=>pick('note')
 g('Ruler').onclick=()=>pick(tool==='measure'?'':'measure')
 canv.addEventListener('pointerdown',()=>stop(),{capture:true})
 canv.addEventListener('wheel',()=>stop(),{capture:true,passive:true})
 canv.addEventListener('pointerup',e=>{
  if(cad.dragged||e.button!==0)return
  const r=canv.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top
  const hit=cad.faceAt(x,y)
  if(!hit.point){if(tool)status('Yüzey üzerinde bir nokta seç.',true);return}
  const group=byId(hit.featureId)
  if(!group)return
  const n={id:group.c.id,p:sub(hit.point,group.pos)}
  if(tool==='measure'){
   measure.push(n)
   if(measure.length===2){pick('');status('Görüntüdeki uzaklık ≈ '+num(length())+' mm · Üçgen ağ')}
   else status('İkinci noktayı seç.')
  }else if(tool==='note'){
   if(!g('Note').value.trim()){status('Önce not metnini gir.',true);g('Note').focus();return}
   if(s.notes.length>=48){status('En fazla 48 not eklenebilir.',true);return}
   s.notes.push({...n,body:g('Note').value.trim()});notes();g('Note').value='';pick('');status('Not eklendi.')
  }else{
   g('Part').value=String(groups.indexOf(group));loadPart()
   status(group.part.label+' · '+n.p.map(num).join(' / ')+' mm')
  }
  cad.invalidate()
 })
 function loadPart(){
  const a=selected()
  g('Color').value=a.part.color;g('Finish').value=a.part.finish;g('Label').value=a.part.label
  if(multi)for(let i=0;i<3;i++)g('D'+i).value=+a.pos[i].toFixed(3)
 }
 for(const [i,p] of s.parts.entries())g('Part').add(new Option(p.label,String(i)))
 g('Part').onchange=loadPart
 g('Color').oninput=e=>{selected().part.color=e.target.value;paint()}
 g('Finish').onchange=e=>{selected().part.finish=e.target.value;paint()}
 g('Label').oninput=e=>{
  const label=e.target.value||'Parça '+(1+g('Part').selectedIndex)
  g('Part').selectedOptions[0].textContent=label;selected().part.label=label;notes();cad.invalidate()
 }
 for(const [id,key] of [['Style','look'],['Scene','scene'],['Azimuth','azimuth'],['Height','height'],['Exposure','exposure'],['Labels','labels'],['Shadow','shadow'],['Duration','duration']]){
  const el=g(id),kind=el.type
  if(kind==='checkbox')el.checked=s[key];else el.value=s[key]
  el.oninput=()=>{s[key]=kind==='checkbox'?el.checked:kind==='range'?Number(el.value):el.value;paint()}
 }
 const sync=()=>{
  g('Perspective').checked=cad.perspective;g('Distance').value=cad.distance;g('Distance').disabled=!cad.perspective;loadPart()
 }
 g('Perspective').onchange=e=>{stop();cad.perspective=e.target.checked;sync();cad.fit();cad.invalidate()}
 g('Distance').oninput=e=>{stop();cad.distance=Number(e.target.value);cad.invalidate()}
 for(const id of ['Section','Clip','Flip'])g(id).oninput=()=>{stop();slice()}
 g('View').onchange=e=>{stop();cad.setView(e.target.value)}
 g('Fit').onclick=()=>{stop();cad.setView('fit')}
 function separate(upto=groups.length-1){
  const list=groups.map(({c},i)=>({id:c.id,xyz:[0,0,0]}))
  const active=groups.length-1
  for(let i=0;i<upto;i++){
   const ix=active-i,part=groups[ix],base=groups[0]
   // For coincident coaxial parts use the local Z direction. Stagger steps
   // when several bodies would otherwise receive the same displacement.
   const d=sub(part.center,base.center),mag=Math.hypot(...d)
   const axis=mag<span*.01?[0,0,1]:d.map(v=>v/mag)
   list[ix].xyz=axis.map(v=>v*(.32+(ix/active)*.32))
  }
  return list
 }
 if(multi){
  for(let i=0;i<3;i++)g('D'+i).onchange=e=>{
   stop();const v=e.target.valueAsNumber
   if(!Number.isFinite(v)||Math.abs(v)>3*span){loadPart();return status('Öteleme sınırı ±'+num(3*span)+' mm.',true)}
   const positions=offsets();positions[+g('Part').value].xyz[i]=v/span;move(positions);cad.fit();cad.invalidate()
  }
  g('Explode').onclick=()=>{stop();move(separate());loadPart();cad.fit();cad.invalidate()}
  g('Reset').onclick=()=>{stop();move([]);loadPart();cad.fit();cad.invalidate()}
 }
 function load(shot,controls=true){
  if(!shot)return
  move(shot.positions)
  g('Section').value=shot.section;g('Clip').value=shot.cut;g('Flip').checked=shot.flip
  slice();cad.restoreCamera(shot.cam);g('View').value=''
  if(controls)sync()
 }
 function caption(i){
  const c=g('Caption'),a=s.steps[i]
  c.hidden=!a
  if(a)c.textContent=(i+1)+' · '+a.title+(a.caption?'   —   '+a.caption:'')
 }
 function ticker(){
  const n=s.steps.length
  g('Count').textContent=(step<0?'—':step+1)+' / '+n
  g('Time').disabled=n<2;g('Time').value=1000*clock/Math.max(1,n-1)
  g('Play').disabled=n<2;g('Next').disabled=step>=n-1;g('Prev').disabled=step<=0
  g('Play').textContent=animation==='steps'?'Duraklat':'Oynat'
  g('Turn').textContent=animation==='spin'?'Durdur':'Döndür'
  if(editor){
   g('Batch').disabled=!n
   g('Add').disabled=n>=24
   g('Up').disabled=step<=0;g('Down').disabled=step<0||step>=n-1
   g('Remove').disabled=g('Update').disabled=step<0
  }
  if(video)g('Film').textContent=recording?'Bitir':'WebM'
 }
 function select(i,restore=true){
  step=clamp(i,-1,s.steps.length-1);clock=Math.max(0,step)
  const a=s.steps[step]
  if(restore&&a)load(a)
  if(editor){
   g('Title').value=a?.title||'';g('Hint').value=a?.caption||''
  }
  const list=g('List');list.replaceChildren()
  if(!s.steps.length)list.textContent=editor?'Görünümü ayarla ve ilk adımı ekle.':'Kayıtlı adım yok.'
  s.steps.forEach((v,k)=>{
   const b=button((k+1)+' · '+v.title,()=>{stop();select(k)})
   b.setAttribute('aria-pressed',String(step===k));list.append(b)
  })
  caption(step);ticker()
 }
 if(editor){
  const collect=i=>snap(g('Title').value.trim()||'Adım '+(i+1),g('Hint').value.trim())
  g('Add').onclick=()=>{stop();if(s.steps.length<24){s.steps.push(collect(s.steps.length));select(s.steps.length-1,false)}}
  g('Update').onclick=()=>{stop();if(step>=0){s.steps[step]=collect(step);select(step,false)}}
  g('Remove').onclick=()=>{stop();s.steps.splice(step,1);select(step)}
  for(const id of ['Up','Down'])g(id).onclick=()=>{
   stop();const i=step+(id==='Up'?-1:1)
   if(i>=0&&i<s.steps.length){[s.steps[i],s.steps[step]]=[s.steps[step],s.steps[i]];select(i)}
  }
  if(multi){
   g('Sequence').onclick=()=>{
    stop()
    if(s.steps.length&&!confirm('Kayıtlı adımlar otomatik söküm sırasıyla değiştirilsin mi?'))return
    s.steps=[]
    for(let i=0;i<groups.length;i++){
     move(separate(i));cad.fit()
     s.steps.push(snap(i?groups[groups.length-i].part.label:'Montaj'))
    }
    select(0);status('Bileşen sırası kullanıldı. Yönleri ve adımları kontrol et.')
   }
   g('Reverse').onclick=()=>{stop();s.steps.reverse();select(0)}
  }
 }
 g('Prev').onclick=()=>{stop();select(step-1)}
 g('Next').onclick=()=>{stop();select(step+1)}
 function interpolate(a,b,t){
  const cam={...a.cam},f=(x,y)=>mix(x,y,t)
  for(const k of ['elevation','distance','zoom'])cam[k]=f(a.cam[k],b.cam[k])
  for(const k of ['yaw','roll']){
   const d=b.cam[k]-a.cam[k]
   cam[k]+=Math.atan2(Math.sin(d),Math.cos(d))*t
  }
  cam.pan=cam.pan.map((x,j)=>f(x,b.cam.pan[j]))
  const positions=groups.map(({c})=>{
   const vector=shot=>shot.positions.find(p=>p.id===c.id)?.xyz||zero()
   const A=vector(a),B=vector(b)
   return {id:c.id,xyz:A.map((x,j)=>f(x,B[j]))}
  })
  return {...a,cam,positions,cut:f(a.cut,b.cut)}
 }
 function seek(value){
  if(!s.steps.length)return
  clock=clamp(value,0,s.steps.length-1)
  step=Math.floor(clock)
  const t=clock-step
  load(t?interpolate(s.steps[step],s.steps[step+1],t*t*(3-2*t)):s.steps[step],false)
  caption(step);ticker()
 }
 g('Time').oninput=e=>{stop();seek(+e.target.value*(s.steps.length-1)/1000)}
 g('Time').onchange=()=>{const at=clock;select(step,false);clock=at;ticker();sync()}
 let raf=0
 function stop(){
  if(!animation)return
  const active=animation
  animation=0;cancelAnimationFrame(raf)
  if(recording?.state==='recording')recording.stop()
  if(active==='steps'){const at=clock;select(step,false);clock=at}
  sync();ticker()
 }
 function play(type,once=false){
  if(animation){stop();return}
  if(type==='steps'&&s.steps.length<2)return
  if(tool)pick('')
  g('View').value=''
  const yaw=cad.yaw,start=performance.now(),at=clock>=s.steps.length-1?0:clock
  animation=type;ticker()
  function frame(now){
   if(destroyed||!animation)return
   const t=Math.max(0,now-start)/1000
   if(type==='steps'){
    seek(at+t/s.duration)
    if(clock>=s.steps.length-1){cad.draw();stop();return}
   }else{
    cad.yaw=yaw+(once?Math.min(1,t/6):(t/6)%1)*Math.PI*2
    cad.invalidate()
    if(once&&t>=6){cad.draw();stop();return}
   }
   raf=requestAnimationFrame(frame)
  }
  raf=requestAnimationFrame(frame)
 }
 g('Turn').onclick=()=>play('spin')
 g('Play').onclick=()=>play('steps')
 if(video)g('Film').onclick=()=>{
  if(recording){stop();return}
  stop()
  let stream
  try{
   stream=canv.captureStream(24)
   const rec=new MediaRecorder(stream,{mimeType:'video/webm'}),chunks=[]
   rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
   rec.onstop=()=>{
    stream.getTracks().forEach(t=>t.stop());recording=null
    if(!destroyed){ticker();if(chunks.length){download(new Blob(chunks,{type:'video/webm'}),'.webm');status('WebM kaydı hazır.')}else status('Kayıt alınamadı.',true)}
   }
   rec.start();recording=rec
   if(s.steps.length>=2)select(0)
   play(s.steps.length>=2?'steps':'spin',true)
   status(s.steps.length>=2?'Adımlar kaydediliyor.':'Bir tam tur kaydediliyor.')
  }catch(e){stream?.getTracks().forEach(t=>t.stop());recording=null;status('Bu tarayıcı WebM kaydı yapamadı.',true)}
 }
 function png(){
  cad.draw()
  const c=document.createElement('canvas'),ctx=c.getContext('2d'),w=c.width=canv.width
  c.height=canv.height
  ctx.drawImage(canv,0,0)
  return new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('PNG üretilemedi.')),'image/png'))
 }
 g('PNG').onclick=async()=>{stop();try{download(await png(),'.png')}catch(e){status(e.message,true)}}
 if(!editor)g('Print').onclick=()=>{stop();window.print()}
 if(editor){
  g('Batch').onclick=async()=>{
   stop()
   const prev=snap(),items=[]
   root.inert=true
   try{
    for(let i=0;i<s.steps.length;i++){
     if(destroyed)return
     const a=s.steps[i]
     status((i+1)+' / '+s.steps.length+' görüntü hazırlanıyor…')
     load(a,false)
     const b=await png()
     items.push([String(i+1).padStart(2,'0')+'.png',new Uint8Array(await b.arrayBuffer())])
    }
    if(destroyed)return
    items.push(['Adimlar.txt',s.steps.map((v,i)=>(i+1)+'. '+v.title+'\r\n'+v.caption).join('\r\n\r\n')])
    const esc=v=>v.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
    const doc='<!doctype html><html lang="tr"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
     '<title>'+esc(data.name)+'</title><style>body{margin:2em auto;max-width:53em;padding:0 1em;color:#173857;font:16px/1.5 system-ui,sans-serif;overflow-wrap:anywhere}'+
     'section{break-inside:avoid;margin-bottom:2.5em}h1{font-size:1.55em}h2{font-size:1.15em;border-top:2px solid #2465ae;padding-top:.7em}img{max-width:100%;max-height:56vh;display:block;margin:auto}p{white-space:pre-wrap}'+
     '@media print{section+section{break-before:page}}</style><h1>'+esc(data.name)+'</h1>'+
     s.steps.map((v,i)=>'<section><h2>'+(i+1)+' · '+esc(v.title)+'</h2><img alt="" src="'+String(i+1).padStart(2,'0')+'.png"><p>'+esc(v.caption)+'</p></section>').join('')+'</html>'
    items.push(['Adimlar.html',doc])
    download(host.zip(items),'_adimlar.zip');status('Görseller ve talimatlar hazır.')
   }catch(e){status(e.message,true)}finally{root.inert=false;if(!destroyed)load(prev)}
  }
  g('HTML').onclick=async()=>{
   stop()
   try{
    // The interactive mesh may be exploded. Export original coordinates
    // and a separately saved pose to avoid applying offsets twice.
    const html=await host.export({name:data.name,opts:snapExport(),mesh:{...mesh,vertices:origins,edges:wire}})
    if(!destroyed){download(html,'_inceleme.html');status('Çevrimdışı 3B dosya hazır.')}
   }catch(e){status(e.message,true)}
  }
  g('Save').onclick=()=>{stop();host.save(snapExport())}
 }
 paint();g('Clip').value=50;slice();notes()
 if(s.pose)load(s.pose)
 else {cad.setView('iso');sync()}
 select(s.steps.length?0:-1,false)
 if(s.steps.length){
  if(editor)caption(-1)
  else select(0)
  tab('Story')
 }else tab('Look')
 if(data.changed)status('Geometri değişti. Eski nokta notları aktarılmadı. Adımları kontrol et.',true)
 else status(idle)
 return ()=>{destroyed=true;stop();cad.destroy()}
}
async function standalone(info){
 const read=async file=>{
  const response=await fetch(file)
  if(!response.ok)throw Error('Görüntüleyici dosyası okunamadı.')
  return response.text()
 }
 const [view,css]=await Promise.all([read('view.js'),read('publish8.css')])
 const json=JSON.stringify(info).replace(/[<>&\u2028\u2029]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'))
 const nonce=Array.from(crypto.getRandomValues(new Uint8Array(18)),x=>x.toString(16).padStart(2,'0')).join('')
 const policy="default-src 'none'; script-src 'nonce-"+nonce+"'; img-src data: blob:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; connect-src 'none'"
 const doc='<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+policy+'">'+
 '<meta name="viewport" content="width=device-width, initial-scale=1"><title>Eksen · 3B inceleme</title><style>'+css+'</style></head>'+
 '<body class="pubOffline"><main id="pub8"></main><script nonce="'+nonce+'">'+view+'\n;('+viewer.toString()+')('+json+');<\/script></body></html>'
 return new Blob([doc],{type:'text/html;charset=utf-8'})
}
function open(){
 if(!mesh?.vertices?.length||componentSession)return msg('Bir parça veya montaj aç.',true)
 let data
 try{data=packet(project,mesh)}catch(e){msg(errorText(e),true);return}
 modal('Sunum ve 3B inceleme','<div id="pub8"></div>')
 const root=$('pub8'),dialog=$('modal')
 const dispose=viewer(data,{export:standalone,zip:Documents.zip,save:state=>{
  const next=properties({showcase:state},model()).showcase
  if(!same(project.showcase,next)){
   historyBack.push(clone(project));if(historyBack.length>60)historyBack.shift();historyNext=[]
   project.showcase=next;dirty=true;render()
  }
  dialog.close();msg('Sunum projeye eklendi.')
 }})
 const close=()=>{
  if(root.isConnected&&dialog.open)return
  dispose();dialog.removeEventListener('close',close)
 }
 dialog.addEventListener('close',close)
}
return {open,properties}
})()
