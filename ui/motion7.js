/* Eksen • single-coordinate assembly studies. Only user inputs are persisted.
   The viewer and CSV share the same solved poses and sampled measurements. */
window.Motion7=(()=>{
'use strict'
const options={
 X:'Dünya X',Y:'Dünya Y',Z:'Dünya Z',RX:'Dönüş X',RY:'Dönüş Y',RZ:'Dönüş Z',
 travel:'Yol mesafesi',offset:'Eksenel ofset',u:'Yüzey U',v:'Yüzey V',spin:'Eksen dönüşü',angle:'Yüz açısı',view:'Sadece görünüm'
}
const modes={key:'Anahtar kareler',motor:'Sabit hızlı motor',free:'Kütle ve yay'}
const curves={smooth:'Yumuşak',linear:'Doğrusal',cos:'Kosinüs'}
const params={limit:0,mass:1,stiffness:0,damping:0,friction:0,gravity:0,load:0,speed:0}
const base={t:0,x:0,yaw:40,elevation:26,zoom:1,spread:0}
const rotational=a=>['RX','RY','RZ','spin','angle'].includes(a)
const choose=(choices,current)=>Object.entries(choices).map(([key,label])=>
 '<option value="'+esc(key)+'"'+(key===current?' selected':'')+'>'+esc(label)+'</option>').join('')
const fmt=x=>x==null?'—':x.toLocaleString('tr-TR',{maximumFractionDigits:4,useGrouping:false})
const number=(name,value,attr='')=>'<input aria-label="'+esc(name)+'" type="number" step="any" name="'+name+'" value="'+esc(value)+'" required '+attr+'>'
const action=(key,name,cls='secondary',ico='')=>'<button id="m7'+key+'" type="button" class="'+cls+'">'+(ico?I(ico):'')+name+'</button>'
const angularLabel=a=>rotational(a)?'°':'mm'
function axes(row,model){
 const group=(model.groups||[]).find(g=>g.rigid&&g.members.includes(row.id))
 if(row.fixed||group&&row.id!==group.anchor)return []
 const mate=row.mate
 if(!mate||mate.suppressed)return ['X','Y','Z','RX','RY','RZ']
 if(['top','bottom','coaxial'].includes(mate.mode))return ['offset','RZ']
 if(['coincident','parallel','angle'].includes(mate.mode))return ['u','v','spin',...(mate.mode==='angle'?['angle']:[])]
 if(mate.mode==='tangent')return ['u','v','spin','angle']
 if(mate.mode==='center')return ['spin','offset']
 if(['path','slot'].includes(mate.mode))return ['travel','spin','offset']
 if(mate.mode==='width')return ['u','v','travel','spin']
 if(['cylinder','screw'].includes(mate.mode))return [...(mate.mode==='screw'?[]:['offset']),...(mate.locked?[]:['spin'])]
 return []
}
function properties(p,m){
 const s=p?.motion
 if(!s||!Array.isArray(m?.components))return {}
 const row=m.components.find(x=>x.id===s.driver)
 if(!row||typeof s.mode!=='string'||!Object.hasOwn(modes,s.mode)||typeof s.axis!=='string'||!Object.hasOwn(options,s.axis))return {}
 if(!Array.isArray(s.keys)||s.keys.length<2||s.keys.length>24)return {}
 const ids=m.components.map(x=>x.id)
 const safeId=id=>ids.includes(id)?id:''
 const motion={driver:s.driver,axis:s.axis,other:s.other!==s.driver?safeId(s.other):'',mode:s.mode,keys:[]}
 const numbers=(raw,defaults)=>Object.fromEntries(Object.entries(defaults).map(([k,v])=>[k,Number.isFinite(raw[k])?raw[k]:v]))
 motion.event=motion.other&&['overlap','gap'].includes(s.event)?s.event:'none'
 Object.assign(motion,numbers(s,params))
 for(const k of s.keys){
  if(!Number.isFinite(k?.t))return {}
  motion.keys.push({...numbers(k,base),hide:safeId(k.hide),ease:typeof k.ease==='string'&&Object.hasOwn(curves,k.ease)?k.ease:'smooth'})
 }
 return {motion}
}
function defaults(m){
 const free=m.components.filter(c=>axes(c,m).length)
 const driver=free.find(c=>c.id===selected)||free[0]||m.components[0]
 const axis=axes(driver,m)[0]||'view'
 const distance=axis==='view'?0:rotational(axis)?180:30
 const end=axis==='view'?300:138
 const keys=[{...base},{...base,t:1.5,x:distance,yaw:(end+base.yaw)/2},{...base,t:3,yaw:end}].map(k=>({...k,ease:'smooth',hide:''}))
 return {driver:driver.id,other:'',event:'none',axis,mode:'key',keys,...params}
}
const columns={
 x:'Konum farkı',v:'Hız',a:'İvme',effort:'Motor kuvveti',reaction:'Yay, sönüm ve sürtünme',friction:'Sürtünme',
 gap:'En kısa mesafe',overlap:'Çakışma hacmi',yaw:'Kamera açısı',spread:'Patlatma adımı'
}
function units(angle){
 const u=angle?'°':'mm',f=angle?'N·m':'N'
 return {x:u,v:u+'/s',a:u+'/s²',effort:f,reaction:f,friction:f,gap:'mm',overlap:'mm³',yaw:'°',spread:'mm'}
}
function csv(result){
 const u=units(result.angular),keys=Object.keys(columns)
 const header=['Zaman (s)',...keys.map(k=>(k==='effort'&&result.angular?'Motor torku':columns[k])+' ('+u[k]+')'),'X (mm)','Y (mm)','Z (mm)','Kamera yükselişi (°)','Yakınlaştırma','Olay (1)']
 const values=result.frames.map(f=>[f.t,...keys.map(k=>f[k]),...f.origin,f.elevation,f.zoom,f.event?1:null].map(n=>n==null?'':String(+n.toPrecision(12)).replace('.',',')))
 download(new Blob(['\uFEFF',[header,...values].map(r=>r.join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'_hareket.csv')
}

// Keep the tessellation and smooth vertex normals. A frame only transforms the
// original vertices/normals and updates render arrays, never the design mesh.
const transform=(m,p,w=1)=>[0,4,8].map(i=>m[i]*p[0]+m[i+1]*p[1]+m[i+2]*p[2]+m[i+3]*w)
function viewport(canvas,source){
 const cad=new CadView(canvas)
 cad.setGrid(false);cad.shadows=false
 cad.setMesh(source)
 const groups=source.components.map(c=>{
  const tris=cad.original.tris.slice(c.faceStart,c.faceStart+c.faceCount)
  const edges=cad.original.edges.filter(e=>e.id===c.id)
  const first=tris[0].pts[0],lo=first.slice(),hi=first.slice()
  for(const tri of tris)for(const p of tri.pts)for(let k=0;k<3;k++){
   lo[k]=Math.min(lo[k],p[k]);hi[k]=Math.max(hi[k],p[k])
  }
  const corners=Array.from({length:8},(_,i)=>lo.map((v,k)=>i&(1<<k)?hi[k]:v))
  return {id:c.id,tris,edges,corners}
 })
 function matrix(frame,i){
  const m=frame.matrices[i].slice()
  m[11]+=frame.spread*i
  return m
 }
 function fit(frames){
  const lo=[Infinity,Infinity,Infinity],hi=lo.map(x=>-x)
  for(const frame of frames)groups.forEach((group,i)=>{
   const m=matrix(frame,i)
   for(const point of group.corners)transform(m,point).forEach((x,k)=>{
    lo[k]=Math.min(lo[k],x);hi[k]=Math.max(hi[k],x)
   })
  })
  cad.lo=lo;cad.hi=hi;cad.center=lo.map((v,k)=>(v+hi[k])/2)
  cad.span=Math.hypot(...lo.map((v,k)=>hi[k]-v))||1
 }
 const zoom=()=>.91*Math.min(cad.W,cad.H)/cad.span
 function show(frame){
  const tris=[],edges=[]
  groups.forEach((group,i)=>{
   if(frame.hide===group.id)return
   const m=matrix(frame,i)
   const pts=new Map(),normals=new Map()
   const point=v=>{if(!pts.has(v))pts.set(v,transform(m,v));return pts.get(v)}
   const normal=g=>{if(!normals.has(g))normals.set(g,{sum:transform(m,g.sum,0)});return normals.get(g)}
   for(const t of group.tris)tris.push({n:transform(m,t.n,0),groups:t.groups.map(normal),pts:t.pts.map(point),id:t.id})
   for(const e of group.edges)edges.push({id:e.id,poly:e.poly.map(point)})
  })
  cad.tris=tris;cad.edges=edges
  cad.yaw=frame.yaw*Math.PI/180;cad.elevation=frame.elevation*Math.PI/180;cad.roll=0
  cad.offset=[0,0];cad.scale=zoom()*frame.zoom;cad.axes();cad.invalidate()
 }
 function sample(){
  return {yaw:+(cad.yaw*180/Math.PI).toFixed(3),elevation:+(cad.elevation*180/Math.PI).toFixed(3),
          zoom:+Math.min(10,Math.max(.15,cad.scale/zoom())).toFixed(3)}
 }
 return {cad,fit,show,sample}
}

function plot(canvas,frames,k,index){
 const w=canvas.clientWidth,h=canvas.clientHeight,r=Math.min(devicePixelRatio||1,2)
 if(!frames||w<100||h<48)return
 const values=frames.filter(f=>f[k]!=null)
 if(!values.length)return
 canvas.width=w*r;canvas.height=h*r
 const g=canvas.getContext('2d')
 g.scale(r,r);g.font='11px Segoe UI, sans-serif'
 const max=Math.max(...values.map(f=>f[k])),min=Math.min(...values.map(f=>f[k]))
 const range=max>min?max-min:Math.max(1,Math.abs(min)*.2)
 const low=min===max?min-range*.5:min
 const left=72,end=frames.at(-1).t
 const x=t=>left+(w-left-20)*t/end,y=v=>h-22-(h-34)*(v-low)/range
 const line=(x0,y0,x1,y1,color)=>{g.beginPath();g.moveTo(x0,y0);g.lineTo(x1,y1);g.strokeStyle=color;g.stroke()}
 g.fillStyle='#4c647b'
 for(let i=0;i<=2;i++){
  const v=low+i*range/2
  line(left,y(v),w-20,y(v),'#d8e3ed')
  g.textAlign='right';g.fillText(Math.abs(v)>=1e5?v.toExponential(2):fmt(v),left-7,y(v)+4,62)
 }
 for(let i=0;i<=4;i++){
  const t=i*end/4
  line(x(t),12,x(t),h-22,'#e6edf5')
  g.textAlign='center';g.fillText(fmt(t),x(t),h-5)
 }
 g.lineWidth=1.8;g.strokeStyle='#1361a1';g.beginPath()
 values.forEach((f,i)=>g[i?'lineTo':'moveTo'](x(f.t),y(f[k])))
 g.stroke();g.lineWidth=1
 for(const f of frames)if(f.overlap>0||f.event)line(x(f.t),8,x(f.t),h-20,f.event?'#c57314':'#c2474077')
 const marker=frames[index]
 line(x(marker.t),6,x(marker.t),h-17,'#11866a')
 if(marker[k]!=null){
  g.beginPath();g.fillStyle='#11866a';g.arc(x(marker.t),y(marker[k]),4,0,2*Math.PI);g.fill()
 }
}
function open(){
 if(mode!=='assembly')return
 const m=model(),source=mesh,rows=m.components
 const old=properties(project,m).motion
 let draft=old||defaults(m)
 const webm=!!(window.MediaRecorder&&HTMLCanvasElement.prototype.captureStream&&MediaRecorder.isTypeSupported('video/webm'))
 const option=(v,t)=>'<option value="'+esc(v)+'">'+esc(t)+'</option>'
 const members=filter=>rows.filter(filter).map(r=>option(r.id,r.name)).join('')
 modal('Hareket etüdü','<form id="motion7">'+
 '<div class="m7-layout"><div class="m7-left"><div class="m7-screen"><canvas id="m7Scene"></canvas><output id="m7Stamp"></output><span id="m7Flag"></span></div>'+
 '<div class="m7-player">'+action('Play','Oynat','primary','play')+action('Back','Geri','secondary','back')+
 '<div class="m7-strip"><input type="range" aria-label="Zaman" id="m7Seek" min="0" max="1" value="0"><div id="m7Marks"></div></div>'+
 '<label><input id="m7Loop" type="checkbox"> Tekrar</label></div>'+
 '<div class="m7-plotbar"><select id="m7Metric" aria-label="Grafik"></select><output id="m7Value"></output></div>'+
 '<canvas id="m7Plot" title="Zamana git"></canvas><div class="m7-contact"><output id="m7Gap"></output>'+action('Hit','İlk çakışma')+'</div></div>'+
 '<div class="m7-controls"><div class="m7-pair"><label>Sürülen bileşen<select id="m7Driver">'+members(()=>true)+'</select></label>'+
 '<label>Eksen<select id="m7Axis"></select></label><label>Hareket<select id="m7Mode"></select></label>'+
 '<label>Mesafeyi ölç<select id="m7Other"></select></label></div>'+
 '<div id="m7EventSettings" class="m7-pair"></div><div id="m7Speed"></div><div class="m7-top"><b>Anahtar kareler</b>'+action('Insert','Ekle','secondary','plus')+action('Remove','Sil')+'</div>'+
 '<div id="m7Keys"></div><div id="m7Edit"></div>'+
 '<details id="m7Physics"><summary>Tek eksen · yük ve direnç</summary><div id="m7Loads" class="m7-pair"></div>'+
 '<p>Etkin kütle veya atalet elle girilir. Yayın denge noktası montajın ilk konumudur. Kuru sürtünme iki yönde eşit. Çarpışma kuvveti hesaba katılmaz.</p></details>'+
 '<details><summary>Hesap sınırları</summary><p>Tek eksen ve ilişkili bileşenler. 30 kare/sn, en çok 20 sn. Doğrusal geçişlerde ani hız değişimi ve motorun kalkışı hesaba katılmaz. Yükler sabittir. Görünürlük ve Z yönünde patlatma yalnız görüntüyü etkiler. İki parçanın aralığı örneklenir. Durma olayı ileri oynatmada eşiğin ilk aşıldığı örneği gösterir. WebM tam süreyi kaydeder. Ara anlarda çarpışma olabilir.</p></details></div></div>'+
 '<div class="m7-bottom"><div id="m7Status" role="status"></div>'+action('New','Yeni')+action('CSV','CSV','secondary','out')+
 (webm?action('Video','WebM','secondary','out'):'')+action('Run','Hesapla','secondary','play')+action('Save','Projeye uygula','primary','check')+'</div></form>')
 const root=$('motion7'),g=id=>$('m7'+id)
 const player=viewport(g('Scene'),source),field=name=>root.elements.namedItem(name)
 const driver=g('Driver'),axis=g('Axis'),type=g('Mode'),other=g('Other'),metric=g('Metric'),seek=g('Seek')
 const status=(text,err=false)=>{g('Status').textContent=text;g('Status').classList.toggle('bad',err)}
 const alive=()=>root.isConnected&&$('modal').open
 const param=(name,label,value,attrs='')=>'<label>'+label+number(name,value,attrs)+'</label>'
 const float=x=>Number.isFinite(x)?Math.round(x*1e6)/1e6:0
 let key=0,index=0,request=0,raf=0,response=null,recording=null,hit=-1
 let pending=false
 function pauseMovie(){
  cancelAnimationFrame(raf);raf=0
  if(alive())g('Play').innerHTML=I('play')+'Oynat'
 }
 function ready(on){
  for(const id of ['Play','Back','Seek','CSV','Video','Save','Metric'])if(g(id))g(id).disabled=!on
  g('Hit').hidden=!on||hit<0
 }
 function invalidate(){
  pauseMovie();request++;response=null;ready(false)
  g('Stamp').textContent='Önizleme güncel değil';g('Flag').textContent=''
  g('Gap').textContent=g('Value').textContent=g('Marks').textContent=''
  g('Plot').width=g('Plot').width
  status('Ayarlar değişti. Hesapla ile yenile.')
 }
 function keyButtons(){
  g('Keys').innerHTML=draft.keys.map((k,i)=>'<button type="button" data-k="'+i+'" class="'+(key===i?'active':'secondary')+'">'+fmt(k.t)+' sn</button>').join('')
  g('Remove').disabled=key===0||draft.keys.length<=2
  g('Insert').disabled=draft.keys.length>=24
  const active=q('.active',g('Keys'))
  if(active)g('Keys').scrollLeft=active.offsetLeft-g('Keys').offsetLeft-50
 }
 function edit(){
  keyButtons()
  const k=draft.keys[key]
  const x=axis.value!=='view'&&(type.value==='key'||key===0)
  const last=key===draft.keys.length-1
  const label=type.value==='key'?'Konum farkı':'İlk konum farkı'
  g('Edit').innerHTML='<div class="m7-pair">'+param('t','Zaman (sn)',k.t,key?'min=".05" max="20"':'readonly')+
   (x?param('x',label+' ('+angularLabel(axis.value)+')',k.x):'')+
   (!last?'<label>Sonraki kareye<select name="ease">'+choose(curves,k.ease)+'</select></label>':'')+
   '<label>Gizle<select name="hide">'+option('','Tümü görünür')+members(()=>true)+'</select></label>'+
   param('yaw','Kamera yönü (°)',k.yaw,'min="-7200" max="7200"')+
   param('elevation','Yükseliş (°)',k.elevation,'min="-90" max="90"')+
   param('zoom','Yakınlaştırma (×)',k.zoom,'min="0.15" max="10"')+
   param('spread','Patlatma Z (mm)',k.spread,'min="-1000" max="1000"')+'</div>'+
   action('Capture','Ekrandaki açıyı al','secondary','eye')
  field('hide').value=k.hide
  g('Capture').onclick=()=>{Object.assign(k,player.sample());invalidate();edit()}
 }
 function controls(){
  driver.value=draft.driver
  const row=rows.find(r=>r.id===draft.driver),dofs=axes(row,m)
  axis.innerHTML=[...dofs,'view'].map(k=>option(k,options[k])).join('')
  if(!dofs.includes(draft.axis)&&draft.axis!=='view')draft.axis='view'
  axis.value=draft.axis
  const only=axis.value==='view',angle=rotational(axis.value),u=angularLabel(axis.value),f=angle?'N·m':'N'
  if(only)draft.mode='key'
  type.innerHTML=choose(only?{key:modes.key}:modes,draft.mode)
  other.innerHTML=option('','Kapalı')+members(r=>r!==row)
  other.value=draft.other
  if(!draft.other)draft.event='none'
  g('EventSettings').innerHTML=draft.other?
   '<label>İleri oynatmada dur<select id="m7Event">'+choose({none:'Durma',overlap:'Çakışmada',gap:'Mesafe ≤ eşik'},draft.event)+'</select></label>'+
   (draft.event==='gap'?param('limit','Eşik (mm)',draft.limit,'min="0"'):''):''
  if(g('Event'))g('Event').onchange=()=>{
   sync();draft.event=g('Event').value;invalidate();controls()
  }
  g('Speed').innerHTML=type.value==='key'?'':param('speed',(type.value==='motor'?'Motor hızı':'İlk hız')+' ('+u+'/s)',draft.speed)
  g('Physics').hidden=only
  g('Loads').innerHTML=only?'':param('mass',angle?'Atalet (kg·m²)':'Kütle (kg)',draft.mass,'min=".000001"')+
    param('stiffness',angle?'Yay (N·m/rad)':'Yay (N/m)',draft.stiffness,'min="0"')+
    param('damping',angle?'Sönüm (N·m·s/rad)':'Sönüm (N·s/m)',draft.damping,'min="0"')+
    param('load',angle?'Tork (N·m)':'Kuvvet (N)',draft.load)+param('friction','Kuru sürtünme ('+f+')',draft.friction,'min="0"')+
    (angle?'':param('gravity','Yerçekimi eksende (m/s²)',draft.gravity))
  if(type.value==='free')g('Physics').open=true
  edit()
 }
 function sync(){
  for(const e of qa('[name]',root)){
   const target=Object.hasOwn(params,e.name)?draft:draft.keys[key]
   target[e.name]=e.type==='number'?e.valueAsNumber:e.value
  }
 }
 function jump(k){
  if(!root.reportValidity())return
  sync();key=k;edit()
  if(response){
   const n=response.frames.findIndex(f=>f.t===draft.keys[key].t)
   if(n>=0){pauseMovie();show(n)}
  }
 }
 root.oninput=e=>{
  if(e.target.name){
   invalidate();sync()
   if(e.target.name==='t')keyButtons()
  }
 }
 driver.onchange=axis.onchange=type.onchange=other.onchange=e=>{
  sync();invalidate()
  const oldAxis=draft.axis
  draft.driver=driver.value;draft.axis=axis.value;draft.mode=type.value
  draft.other=other.value===driver.value?'':other.value
  if(e.target===driver){
   const dofs=axes(rows.find(r=>r.id===driver.value),m)
   draft.axis=dofs.includes(oldAxis)?oldAxis:(dofs[0]||'view')
  }
  if(rotational(draft.axis)!==rotational(oldAxis)){
   Object.assign(draft,params)
   draft.keys.forEach(k=>k.x=0)
  }
  if(e.target===type&&draft.mode==='motor'&&!draft.speed)draft.speed=rotational(draft.axis)?90:10
  controls()
 }
 g('Keys').onclick=e=>{if(e.target.dataset.k!=null)jump(+e.target.dataset.k)}
 g('Insert').onclick=()=>{
  if(!root.reportValidity())return
  sync()
  const a=draft.keys[key],b=draft.keys[key+1]
  if(b?b.t-a.t<.1:a.t>=19.95)return status('Kareler arasında en az 0,05 sn bırak.',true)
  const k={...a,t:float(a.t+1)}
  if(b)for(const f in base)k[f]=float((a[f]+b[f])/2)
  k.t=Math.min(20,k.t)
  draft.keys.splice(++key,0,k);invalidate();edit();field('t').focus()
 }
 g('Remove').onclick=()=>{
  if(!key||draft.keys.length<3)return
  draft.keys.splice(key,1);key--;invalidate();edit()
 }
 function graph(){
  if(!response)return
  const k=metric.value,f=response.frames[index],u=units(response.angular)[k]
  g('Value').textContent=f[k]==null?'Örnek yok':fmt(f[k])+' '+u
  plot(g('Plot'),response.frames,k,index)
 }
 function show(n){
  if(!alive()||!response)return
  index=n
  const f=response.frames[n]
  player.show(f);seek.value=n
  g('Stamp').textContent=fmt(f.t)+' / '+fmt(response.frames.at(-1).t)+' sn'
  g('Flag').textContent=f.overlap>0?'Çakışma · '+fmt(f.overlap)+' mm³':f.event?'Eşik · '+fmt(f.gap)+' mm':f.spread?'Görsel patlatma':''
  g('Flag').classList.toggle('bad',f.overlap>0)
  graph()
 }
 const closest=t=>response.frames.reduce((best,x,i,a)=>Math.abs(x.t-t)<Math.abs(a[best].t-t)?i:best,0)
 function navigate(t){if(response){pauseMovie();show(closest(t))}}
 function init(){
  const frames=response.frames
  seek.max=frames.length-1
  hit=frames.findIndex(f=>f.overlap>0)
  const pairs=frames.filter(f=>f.gap!=null)
  const worst=pairs.length?Math.min(...pairs.map(f=>f.gap)):0
  g('Gap').textContent=pairs.length?pairs.length+' örnek · En az '+fmt(worst)+' mm'+(hit<0?' · Çakışma görülmedi':' · Çakışma var'):'İki bileşen arasındaki aralık için “Mesafeyi ölç” seç.'
  g('Gap').classList.toggle('bad',hit>=0)
  g('Marks').innerHTML=draft.keys.map((k,i)=>'<button type="button" data-k="'+i+'" aria-label="Kare '+(i+1)+'" title="'+fmt(k.t)+' sn" style="left:'+(100*frames.findIndex(f=>f.t===k.t)/(frames.length-1))+'%"></button>').join('')
  const choices=Object.keys(columns).filter(k=>!['overlap','gap'].includes(k)||pairs.length)
  const old=metric.value
  metric.innerHTML=choices.map(k=>option(k,(response.angular&&k==='effort'?'Motor torku':columns[k])+' ('+units(response.angular)[k]+')')).join('')
  if(choices.includes(old))metric.value=old
  if(response.study.axis==='view')metric.value='yaw'
  player.fit(frames);ready(true)
  show(Math.max(0,frames.findIndex(f=>f.t===draft.keys[key].t)))
  const events=frames.filter(f=>f.event).map(f=>fmt(f.t)+' sn')
  const summary=response.study.event==='none'?(response.study.mode==='free'?'Tek eksen dinamiği':'Kinematik çözüm'):
   events.length?'İlk olay '+events[0]:'Örneklerde olay yok'
  status(frames.length+' kare · '+summary)
 }
 async function run(){
  if(!alive()||pending||!root.reportValidity())return
  sync();invalidate();pending=true
  const id=request
  status('Montaj ilişkileri çözülüyor…');g('Run').disabled=true
  try{
   const result=await api('motion',{model:m,study:draft})
   if(!alive()||request!==id)return
   response=result;init()
  }catch(e){if(alive()&&request===id){response=null;ready(false);status(errorText(e),true)}}
  finally{pending=false;if(alive())g('Run').disabled=false}
 }
 function animate(direction){
  if(raf){pauseMovie();return}
  if(!response)return
  const frames=response.frames,end=frames.at(-1).t
  const from=direction>0&&index===frames.length-1?0:direction<0&&!index?end:frames[index].t
  let event=direction>0?frames.findIndex(f=>f.t>from&&f.event):-1
  const start=performance.now()
  g('Play').innerHTML=I('pause')+'Duraklat'
  function tick(now){
   if(!alive()||!response)return pauseMovie()
   let t=from+direction*(now-start)/1000
   if(event>=0&&t>=frames[event].t){
    pauseMovie();show(event);status('Olay · '+fmt(frames[event].t)+' sn · Oynatma durdu.')
    return
   }
   if(direction>0?t>=end:t<=0){
    if(!g('Loop').checked){show(direction>0?frames.length-1:0);pauseMovie();return}
    t=(t%end+end)%end
    if(direction>0)event=frames.findIndex(f=>f.event)
   }
   const n=closest(t)
   if(n!==index)show(n)
   raf=requestAnimationFrame(tick)
  }
  raf=requestAnimationFrame(tick)
 }
 async function record(){
  if(recording||!response)return
  pauseMovie()
  const canvas=player.cad.canvas,out=document.createElement('canvas')
  out.width=2*Math.ceil(canvas.width/2);out.height=2*Math.ceil(canvas.height/2)
  const ctx=out.getContext('2d'),chunks=[]
  let stream
  try{
   stream=out.captureStream(30)
   const recorder=recording=new MediaRecorder(stream,{mimeType:'video/webm'})
   recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
   const done=new Promise(resolve=>{recorder.onstop=resolve})
   const start=performance.now(),end=response.frames.at(-1).t
   root.inert=true;recorder.start()
   while(recording&&alive()){
    const t=Math.min((performance.now()-start)/1000,end)
    show(closest(t));player.cad.draw()
    ctx.fillStyle='#fff';ctx.fillRect(0,0,out.width,out.height);ctx.drawImage(canvas,0,0)
    status('Video kaydı · %'+Math.round(t/end*100))
    if(t===end)break
    await new Promise(resolve=>requestAnimationFrame(resolve))
   }
   await new Promise(resolve=>setTimeout(resolve,80))
   if(recorder.state!=='inactive')recorder.stop()
   await done
   if(!recording||!alive())return
   if(!chunks.length)throw Error('Video kaydedilemedi.')
   download(new Blob(chunks,{type:'video/webm'}),'_hareket.webm')
   status('WebM kaydedildi.')
  }catch(e){if(alive())status(errorText(e),true)}
  finally{stream?.getTracks().forEach(t=>t.stop());root.inert=false;recording=null}
 }
 g('Marks').onclick=e=>{if(e.target.dataset.k!=null)jump(+e.target.dataset.k)}
 g('Run').onclick=run
 root.onsubmit=e=>{e.preventDefault();run()}
 g('Play').onclick=()=>animate(1)
 g('Back').onclick=()=>animate(-1)
 g('CSV').onclick=()=>{if(response)csv(response)}
 g('Hit').onclick=()=>{if(response&&hit>=0){pauseMovie();show(hit)}}
 g('Plot').onclick=e=>{if(response)navigate((e.offsetX-72)/(g('Plot').clientWidth-92)*response.frames.at(-1).t)}
 g('New').onclick=()=>{
  if(pending||!confirm('Bu penceredeki etüdü sıfırla?'))return
  draft=defaults(m);key=0;controls();run()
 }
 if(webm)g('Video').onclick=record
 g('Save').onclick=()=>{
  if(!response)return
  if(!same(project.motion,response.study)){
   historyBack.push(clone(project));if(historyBack.length>60)historyBack.shift();historyNext=[]
   project.motion=clone(response.study);dirty=true;render()
  }
  $('modal').close();msg('Hareket etüdü projeye eklendi.')
 }
 metric.onchange=graph
 seek.oninput=()=>{pauseMovie();show(Number(seek.value))}
 player.cad.onOrbit=pauseMovie
 const observer=new ResizeObserver(()=>{if(alive()&&response)show(index)})
 observer.observe(g('Scene'))
 const close=()=>{
  if(alive())return
  request++;pauseMovie();observer.disconnect()
  if(recording?.state==='recording')recording.stop()
  recording=null;player.cad.destroy();$('modal').removeEventListener('close',close)
 }
 $('modal').addEventListener('close',close)
 const previous=draft.axis
 controls()
 if(previous!==draft.axis){invalidate();status('Eksen artık sürülemiyor. Yeni bir eksen seç.',true)}
 else run()
}
return {open,properties}
})()
