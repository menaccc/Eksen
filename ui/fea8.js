/* Single-plane beam FE workbench. Saved projects contain inputs only. */
window.FEA8=(()=>{
'use strict'
const bc={cantilever:'A ankastre · B serbest',simple:'A mafsal · B makara',prop:'A ankastre · B makara',fixed:'İki uç ankastre'}
const kinds={force:['Kuvvet','N'],moment:['Moment','N·m'],line:['Yayılı yük','N/mm'],pressure:['Basınç','MPa'],spring:['Yay','N/mm'],mesh:['Ağ noktası','']}
const name={rect:'Dikdörtgen',rectTube:'Kutu profil',round:'Dolu daire',roundTube:'Boru',U:'U profil'}
const metrics={displacement:['Sehim','mm'],stress:['Eğilme gerilmesi','MPa'],strain:['Birim uzama','µε'],moment:['Moment','N·m'],shear:['Kesme kuvveti','N'],mode1:['1. mod',''],mode2:['2. mod',''],mode3:['3. mod',''],buckling:['Burkulma modu',''],amplitude:['Harmonik genlik','mm'],temp:['Sıcaklık','°C'],twist:['Burulma','°']}
const opt={
 thermal:['Isı iletimi',[['left','A sıcaklığı',80,'°C'],['right','B sıcaklığı',20,'°C'],['T0','Başlangıç',20,'°C'],['power','Toplam ısı',0,'W'],['k','İletkenlik',45,'W/mK'],['cp','Özgül ısı',460,'J/kgK'],['alpha','Genleşme',12,'µ/K'],['seconds','Süre',0,'s'],['steps','Zaman adımı',80,'']],'Yan yüzeyler yalıtımlı, uç sıcaklıkları sabit. Isı kaynağı hacme eşit dağıtılır. Süre 0 ise kararlı çözüm kullanılır.'],
 harmonic:['Harmonik yük',[['force','Kuvvet genliği',100,'N'],['x','Konum',50,'%'],['hz','Frekans',25,'Hz'],['damping','Modal sönüm',2,'%']],'İlk üç eğilme modu ile ayrı bir sinüzoidal nokta yükünün kararlı cevabı.'],
 torsion:['Mil burulması',[['G','Kayma modülü',80000,'MPa'],['torque','B ucu torku',10,'N·m']],'Dairesel milde bağımsız çözüm. A ucunun dönmesi engellenir.']
}
const optMetric={thermal:'temp',harmonic:'amplitude',torsion:'twist'}
const consts=[['E','Elastisite modülü',210000,'MPa'],['rho','Yoğunluk',7850,'kg/m³'],['fy','Akma dayanımı',0,'MPa'],['g','Enine ivme',0,'m/s²'],['n','Ana eleman',24,'']]
const sectionTypes=['rectTube','round','roundTube','rect','U']
function allowed(m){
 const on=k=>m?.[k]?.some(v=>!v.node?.off)
 if(!m||m.components||['features','operations','finishing'].some(on))return false
 if(m.member)return sectionTypes.includes(m.member.type)
 return !!m.stock&&(m.stock.type==='disc'||(m.stock.type==='rect'&&!m.stock.r))
}
function sanitize(s,defaults){
 return Object.fromEntries(defaults.map(([k,,v])=>[k,Number.isFinite(s?.[k])?s[k]:v]))
}
function properties(p,m){
 const s=p?.fea8
 if(!s||!allowed(m)||!Array.isArray(s.loads)||s.loads.length>16||!s.loads.every(l=>typeof l?.kind==='string'&&Object.hasOwn(kinds,l.kind)))return {}
 const out={...sanitize(s,consts),axis:s.axis==='w'?'w':'h',support:typeof s.support==='string'&&Object.hasOwn(bc,s.support)?s.support:'cantilever'}
 out.loads=s.loads.map(l=>({kind:l.kind,...sanitize(l,[['x','',50],...(l.kind==='mesh'?[]:[['value','',0]]),...(['pressure','line'].includes(l.kind)?[['end','',100]]:[])])}))
 for(const [k,[,fields]] of Object.entries(opt))if(s[k]&&typeof s[k]==='object')out[k]=sanitize(s[k],fields)
 if(!['round','roundTube'].includes(m.member?.type)&&m.stock?.type!=='disc')delete out.torsion
 return {fea8:out}
}
const options=(map,k)=>Object.entries(map).map(([v,t])=>'<option value="'+v+'" '+(k===v?'selected':'')+'>'+esc(Array.isArray(t)?t[0]:t)+'</option>').join('')
const n=(v,max=4)=>v==null?'—':Math.abs(v)<1e-11?'0':Math.abs(v)<.0001||Math.abs(v)>=1e8?v.toExponential(3).replace('.',','):Number(v).toLocaleString('tr-TR',{maximumFractionDigits:max})
const pick=(r,k)=>k==='buckling'?r.shapes[3]:k.startsWith('mode')?r.shapes[Number(k.slice(-1))-1]:r[k]
const metricLabel=(r,k)=>metrics[k][0]+(metrics[k][1]?' · '+metrics[k][1]:k==='buckling'?' · '+n(r.buckling,1)+' N':' · '+n(r.hz[+k.slice(-1)-1],2)+' Hz')
const card=(a,v,u)=>'<div><small>'+a+'</small><b>'+n(v)+'</b> <span>'+u+'</span></div>'
const ctl=(id,label,css='secondary')=>'<button id="beam'+id+'" type="button" class="'+css+'">'+label+'</button>'
const numFields=(obj,fieldsList)=>fields(fieldsList.map(([k,l,d,u])=>[k,l,obj?.[k]??d,u]))
const supportName=s=>bc[s.support]
const fieldVal=(root,list)=>Object.fromEntries(list.map(([key])=>[key,q('[name="'+key+'"]',root).valueAsNumber]))
const example={name:'Kutu kiriş',model:{member:{type:'rectTube',start:[0,0,0],end:[900,0,0],angle:0,w:40,h:60,t:3}},fea8:{support:'simple',loads:[{kind:'force',x:50,value:400}],n:24,E:210000,rho:7850}}
const limit='Euler–Bernoulli · Tek düzlemde küçük, doğrusal eğilme. Kesme deformasyonu, temas, yerel gerilme yığılması ve diğer düzlem hesaba katılmaz. Sonuçlar ön inceleme içindir.'
function exampleBox(){
 modal('Kiriş analizi','<div class="f8example"><h3>Sabit kesitli kiriş seç</h3><p>Üretim → Profil ile kutu profil, düz çubuk, boru veya U profil oluştur. Deliksiz, düz kenarlı plaka da kullanabilirsin.</p><p>Örnek 900 mm uzunluğunda 40 × 60 × 3 mm kutu profil. Ortada 400 N yük, uçlarda basit mesnetler.</p><div class="actions">'+btn('close','close','Kapat')+ctl('Example','Örneği yeni sekmede aç','primary')+'</div></div>')
 $('beamExample').onclick=async()=>{
  $('modal').close()
  try{if(await Documents.newPart(clone(example)))open()}catch(e){msg(errorText(e),true)}
 }
}
function open(){
 if(waiting||componentSession)return
 const m=model()
 if(!allowed(m))return exampleBox()
 const initial=properties(project,m).fea8||{support:'cantilever',axis:'h',rho:project.density||7850,loads:[{kind:'force',x:100,value:100}]}
 const round=['round','roundTube'].includes(m.member?.type)||m.stock?.type==='disc'
 const optional=Object.entries(opt).map(([k,[title,items,hint]])=>{
  if(k==='torsion'&&!round)return ''
  return '<div data-optional="'+k+'"><label class="f8toggle"><input type="checkbox" name="'+k+'" '+(initial[k]?'checked':'')+'>'+title+'</label><fieldset '+(initial[k]?'':'disabled hidden')+'><div class="fields">'+numFields(initial[k],items)+'</div><small>'+hint+'</small></fieldset></div>'
 }).join('')
 modal('Kiriş analizi',`<form id="fea8"><div class="f8body">
  <div class="f8controls">
   <h3>Mesnet ve kesit</h3>
   <label class="field">A · başlangıç &nbsp; / &nbsp; B · bitiş<select name="support">${options(bc,initial.support)}</select></label>
   <label class="field">Enine yük yönü<select name="axis">${options({h:'Kesit yüksekliği · −H',w:'Kesit genişliği · −B'},initial.axis)}</select></label>
   <h3>Yükler ve ağ ${ctl('Add','+ Ekle')}</h3><div id="beamLoads"></div>
   <small>Konum A ucundan itibaren boyun yüzdesidir. Pozitif kuvvet aşağı, pozitif moment saat yönündedir.</small>
   <h3>Malzeme ve çözüm</h3>
   <div class="fields" id="beamProps">${numFields(initial,consts)}</div>
   <small>Örnek değerleri malzemeye göre değiştir. Akma değeri 0 ise oran hesaplanmaz. İvme seçilen yük yönündedir.</small>
   <h3>Ek etütler</h3>${optional}
  </div>
  <div class="f8main">
   <div id="beamSection"></div>
   <div id="beamCards"></div>
   <div class="f8bar"><select id="beamMetric" aria-label="Sonuç türü"></select>${ctl('Mesh','Ağ')}${ctl('Play','Oynat')}</div>
   <div class="f8canvas"><canvas id="beamCanvas" aria-label="Yükler, kiriş ve sonuç diyagramı"></canvas></div>
   <div class="f8bar"><input type="range" id="beamProbe" min="0" max="0" step="1" aria-label="Sonuç noktası"><output id="beamValue"></output></div>
   <div id="beamDetail"></div>
   <div class="f8note">${limit}</div>
  </div>
 </div>
 <div id="beamState" role="status"></div>
 <div class="f8bottom">${ctl('Pin','Karşılaştır')}${ctl('Csv','CSV')}${ctl('Report','Rapor · HTML')}<span></span>${btn('close','close','Kapat')}<button type="submit" class="secondary" id="beamRun">Hesapla</button>${ctl('Save','Projeye uygula','primary')}</div>
 </form>`)
 const f=$('fea8'),loads=$('beamLoads'),chart=$('beamCanvas'),metric=$('beamMetric'),probe=$('beamProbe'),state=$('beamState')
 let result=null,previous=null,serial=0,displayMesh=true,currentMetric='displacement',frame=0
 const nodes=()=>Array.from(loads.children)
 const input=(root,k)=>q('[name="'+k+'"]',root)
 function fillLoad(root,row){
  const {kind:k}=row
  const span=k==='line'||k==='pressure'
  root.innerHTML='<div class="f8line"><select aria-label="Yük türü" name="kind">'+options(kinds,k)+'</select><button type="button" aria-label="Yükü sil" title="Yükü sil">'+I('trash')+'</button></div><div class="fields">'+numFields(row,[['x',span?'Baş.':'Konum',span?0:50,'%'],...(span?[['end','Bitiş',100,'%']]:[]),...(k==='mesh'?[]:[['value',k==='spring'?'Katsayı':'Değer',k==='line'?1:k==='pressure'?.05:100,kinds[k][1]]])])+'</div>'
  input(root,'kind').onchange=e=>{fillLoad(root,{kind:e.target.value});invalidate()}
  q('button',root).onclick=()=>{root.remove();invalidate()}
 }
 function append(row){
  const node=document.createElement('div');node.className='f8load';loads.append(node);fillLoad(node,row)
 }
 initial.loads.forEach(append)
 function collect(){
  const v={...fieldVal($('beamProps'),consts),support:input(f,'support').value,axis:input(f,'axis').value,loads:nodes().map(row=>Object.fromEntries(qa('input,select',row).map(el=>[el.name,el.type==='number'?el.valueAsNumber:el.value])))}
  for(const root of qa('[data-optional]',f)){
   const key=root.dataset.optional
   if(input(root,key).checked)v[key]=fieldVal(root,opt[key][1])
  }
  return v
 }
 function clear(text,bad=false){
  state.textContent=text;state.classList.toggle('bad',bad)
  $('beamAdd').disabled=nodes().length>=16
  for(const button of ['Save','Report','Csv','Pin','Play','Mesh'])$('beam'+button).disabled=!result
  metric.disabled=probe.disabled=!result
  q('.f8main',f).classList.toggle('stale',!result)
 }
 function stop(){cancelAnimationFrame(frame);frame=0;$('beamPlay').textContent='Oynat'}
 function invalidate(){
  stop();serial++;result=null
  clear('Ayarlar değişti. Sonuçları güncellemek için Hesapla’ya bas.')
 }
 $('beamAdd').onclick=()=>{append({kind:'force',x:50,value:100});invalidate();loads.lastElementChild.scrollIntoView({block:'nearest'})}
 for(const el of qa('[data-optional]',f)){
  const key=el.dataset.optional
  input(el,key).onchange=e=>{
   const field=q('fieldset',el)
   field.hidden=field.disabled=!e.target.checked
   if(e.target.checked){currentMetric=optMetric[key];field.scrollIntoView({block:'nearest'})}
   invalidate()
  }
 }
 f.oninput=e=>{if(e.target!==metric&&e.target!==probe)invalidate()}
 function details(){
  const r=result,s=r.section,k=metric.value
  $('beamSection').textContent=name[s.kind]+' · '+s.axisName+' · '+n(s.length,2)+' mm · A '+n(s.area,2)+' mm² · I '+n(s.inertia,2)+' mm⁴ · '+n(r.mass,3)+' kg'
  $('beamCards').innerHTML=card('En büyük sehim',r.peak.displacement,'mm')+card('Eğilme gerilmesi',r.peak.stress,'MPa')+card('İlk frekans',r.hz[0],'Hz')+card('Kritik yük',r.buckling/1000,'kN')
  let text=r.reactions.map(row=>row.label+' · '+n(-row.force,2)+' N ↑'+(row.moment?' · '+n(row.moment,2)+' N·m':'')).join(' &nbsp; ')
  if(r.ratio!==null)text+=' &nbsp; Akma / eğilme '+n(r.ratio,2)
  if(k.startsWith('mode'))text='İlk üç frekans · '+r.hz.map(v=>n(v,2)).join(' / ')+' Hz. Şekiller en büyük genliğe göre ölçeklidir.'
  if(k==='buckling')text='Aynı mesnetlerde merkezî basma · İlk elastik burkulma yükü '+n(r.buckling,2)+' N. Yalnız seçilen düzlem.'
  if(k==='amplitude')text='İlk üç mod · '+n(r.study.harmonic.hz)+' Hz uyarım · En yüksek genlik '+n(r.amplitude)+' mm.'
  if(k==='temp')text=(r.study.thermal.seconds?n(r.study.thermal.seconds)+' s':'Kararlı')+' · Serbest uzama '+n(r.thermal.expansion)+' mm · İki ucu eksenel sabit varsayılırsa '+n(r.thermal.stress)+' MPa.'
  if(k==='twist')text='A ucu sabit · En büyük kayma gerilmesi '+n(r.torsion.tau)+' MPa · Uç açısı '+n(r.torsion.twist)+'°.'
  if(previous)text+='<br><b>Referans · </b>'+supportName(previous.study)+' · '+n(previous.peak.displacement)+' mm · '+n(previous.peak.stress)+' MPa · '+n(previous.hz[0],2)+' Hz'
  $('beamDetail').innerHTML=text
 }
 function updateProbe(){
  if(!result)return
  const i=probe.valueAsNumber,r=result.rows[i],k=metric.value,v=pick(r,k),unit=metrics[k][1]
  $('beamValue').textContent='x '+n(r.x,2)+' mm · '+r.element+'. eleman · '+n(v,5)+' '+unit
  if(!frame)paint()
 }
 function paint(phase=1){
  if(!result||!chart.isConnected)return
  draw(chart,result,metric.value,probe.valueAsNumber,displayMesh,phase)
 }
 const observer=new ResizeObserver(()=>paint());observer.observe(chart)
 $('modal').addEventListener('close',()=>{observer.disconnect();cancelAnimationFrame(frame);serial++},{once:true})
 function changeMetric(){
  currentMetric=metric.value
  stop();details()
  const k=metric.value
  probe.value=result.rows.reduce((best,row,i)=>Math.abs(pick(row,k))>Math.abs(pick(result.rows[best],k))?i:best,0)
  $('beamPlay').disabled=['temp','twist'].includes(k)
  updateProbe()
 }
 function probeAt(e){
  if(!result)return
  const box=chart.getBoundingClientRect(),pos=(e.clientX-box.left-64)/(box.width-92)*result.section.length
  const i=result.rows.reduce((best,r,j)=>Math.abs(r.x-pos)<Math.abs(result.rows[best].x-pos)?j:best,0)
  probe.value=i;updateProbe()
 }
 probe.oninput=updateProbe
 chart.onpointerdown=probeAt;chart.onpointermove=e=>{if(e.buttons===1)probeAt(e)}
 metric.onchange=changeMetric
 $('beamMesh').onclick=()=>{displayMesh=!displayMesh;$('beamMesh').setAttribute('aria-pressed',displayMesh);paint()}
 $('beamMesh').setAttribute('aria-pressed','true')
 $('beamPlay').onclick=()=>{
  if(!result)return
  if(frame){stop();paint();return}
  $('beamPlay').textContent='Durdur'
  const start=performance.now(),osc=metric.value.startsWith('mode')||metric.value==='amplitude'
  function step(t){
   if(!$('modal').open||!result)return
   const wave=Math.cos((t-start)*.003)
   paint(osc?wave:(wave+1)/2);frame=requestAnimationFrame(step)
  }
  frame=requestAnimationFrame(step)
 }
 $('beamPin').onclick=()=>{
  previous=previous?null:result
  $('beamPin').textContent=previous?'Referansı sil':'Karşılaştır'
  details()
  if(previous)clear('Referans tutuldu. Ayarları değiştirip yeniden hesapla.')
 }
 async function run(){
  if(!f.reportValidity())return
  stop();result=null;const id=++serial
  clear('Kiriş denklemleri çözülüyor…')
  try{
   const response=await api('fea8',{model:m,study:collect()})
   if(id!==serial||!f.isConnected||!$('modal').open)return
   result=response
   const usable=Object.fromEntries(Object.entries(metrics).filter(([k])=>pick(result.rows[0],k)!==undefined))
   metric.innerHTML=options(usable,currentMetric)
   probe.max=result.rows.length-1
   clear((result.nodes.length-1)+' eleman · '+result.nodes.length+' düğüm. '+result.notes.join(' '),!!result.notes.length)
   changeMetric()
  }catch(e){if(id===serial){result=null;clear(errorText(e),true)}}
 }
 f.onsubmit=e=>{e.preventDefault();run()}
 $('beamSave').onclick=()=>{
  if(!result)return
  if(!same(project.fea8,result.study)){
   historyBack.push(clone(project));if(historyBack.length>60)historyBack.shift()
   historyNext=[];project.fea8=clone(result.study);dirty=true;render()
  }
  $('modal').close();msg('Kiriş etüdü projeye eklendi. Ctrl+S ile kaydedebilirsin.')
 }
 $('beamCsv').onclick=()=>exportCsv(result)
 $('beamReport').onclick=()=>{stop();paint();report(result,previous,metric.value,chart)}
 run()
}
function draw(canvas,r,k,index,showMesh,phase){
 const ctx=canvas.getContext('2d'),w=canvas.clientWidth,h=canvas.clientHeight
 if(w<200||h<160)return
 const dpr=Math.min(2,window.devicePixelRatio||1)
 const px=Math.round(w*dpr),py=Math.round(h*dpr)
 if(canvas.width!==px||canvas.height!==py){canvas.width=px;canvas.height=py}
 ctx.setTransform(dpr,0,0,dpr,0,0)
 ctx.fillStyle='#ffffff';ctx.fillRect(0,0,w,h)
 const x0=64,x1=w-28,y0=Math.round(.27*h),top=Math.round(.57*h),base=h-22
 const ink='#21455f',mid='#758ea2',grey='#d8e3ec',blue='#106fc6',force='#c36825'
 const X=x=>x0+(x1-x0)*x/r.section.length
 function path(points,color,width=1,fill=false){
  ctx.beginPath()
  for(const [x,y] of points)ctx.lineTo(x,y)
  ctx.strokeStyle=color;ctx.lineWidth=width
  if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill()}
  ctx.stroke()
 }
 function text(x,y,s,align='left',color=ink,bold=false){
  ctx.fillStyle=color;ctx.font=(bold?'600 ':'')+'11px "Segoe UI",sans-serif';ctx.textAlign=align;ctx.fillText(s,x,y)
 }
 function arrow(x,y,dir){
  const z=y-dir*4
  path([[x,z-dir*20],[x,z]],force,1.5)
  path([[x-3,z-6*dir],[x,z],[x+3,z-6*dir]],force,1,force)
 }
 function scale(v){return Math.max(...v.map(Math.abs),1e-20)}
 const values=r.rows.map(v=>pick(v,k))
 const mode=k==='buckling'||k.startsWith('mode')
 const shape=(mode||k==='amplitude')?values:r.rows.map(row=>row.displacement)
 const amp=scale(shape),mag=scale(values),low=Math.min(0,...values),hi=Math.max(0,...values)
 const Y=y=>top+(hi-y)*(base-top)/(hi-low||1)
 const deflection=(v,i)=>k==='temp'||k==='twist'?y0:y0+phase*shape[i]/amp*.119*h
 const rows=r.rows
 const deformation=rows.map((v,i)=>[X(v.x),deflection(v,i)])
 if(mode||k==='amplitude'||k==='temp'||k==='twist'){
  text(x0,14,metricLabel(r,k),'left',ink,true)
 }else{
  text(x0,14,'Yükler ve ölçekli sehim','left',ink,true)
  if(r.study.g)text(x1,14,'a = '+n(r.study.g)+' m/s²','right',force)
  for(const item of r.study.loads){
   const x=x0+(x1-x0)*item.x/100,d=item.value>=0?1:-1
   if(item.kind==='force'){
    if(item.value)arrow(x,y0,d)
    text(x,y0-32*d+(d===1?0:7),n(item.value,2)+' N','center',force)
   }else if(item.kind==='moment'){
    text(x,y0-25,(d<0?'↺ ':'↻ ')+n(item.value)+' N·m','center',force,true)
   }else if(item.kind==='spring'){
    path([[x,y0],[x,y0+5],[x-4,y0+8],[x+4,y0+12],[x-4,y0+16],[x,y0+19],[x,y0+22]],ink,1.25)
    path([[x-8,y0+22],[x+8,y0+22]],ink,2)
   }else if(item.end!=null){
    const b=x0+(x1-x0)*item.end/100,m=Math.max(1,Math.round((b-x)/33))
    for(let j=0;j<=m;j++)arrow(x+(b-x)*j/m,y0,d)
    path([[x,y0-d*24],[b,y0-d*24]],force)
    text((x+b)/2,y0-29*d+(d===1?0:7),n(item.value)+' '+kinds[item.kind][1],'center',force)
   }
  }
 }
 const clamp=(x,d)=>{
  path([[x,y0-15],[x,y0+15]],ink,2.2)
  for(let j=-12;j<=14;j+=6)path([[x,y0+j],[x+6*d,y0+j-4]],ink)
 }
 const pin=(x,roller)=>{
  path([[x,y0+3],[x-8,y0+17],[x+8,y0+17]],ink,1.2,'#e6eff6')
  if(roller)path([[x-9,y0+20],[x+9,y0+20]],ink)
 }
 if(k==='twist')clamp(x0,-1)
 else if(k!=='temp'){
  if(r.study.support==='simple')pin(x0,false);else clamp(x0,-1)
  if(r.study.support==='fixed')clamp(x1,1)
  else if(r.study.support!=='cantilever')pin(x1,true)
 }
 text(x0-16,y0+4,'A','right',ink,true)
 text(x1+12,y0+4,'B','left',ink,true)
 path([[x0,y0],[x1,y0]],grey,6)
 const color=v=>'hsl('+(212-205*Math.min(1,k==='temp'?(v-low)/(hi-low||1):Math.abs(v)/mag))+',73%,44%)'
 for(let j=1;j<deformation.length;j++)path([deformation[j-1],deformation[j]],color(values[j]),5.5)
 if(showMesh)for(const x of r.nodes){
  const z=X(x)
  path([[z,y0-4],[z,y0+4]],'#546f875e',.85)
  path([[z,top],[z,base]],'#ecf1f6',.7)
 }
 text(x0,top-12,metricLabel(r,k),'left',ink,true)
 if(w>460)text(x1,top-12,k==='temp'?'Mavi soğuk · Kırmızı sıcak':'Mutlak değer · Mavi düşük · Kırmızı yüksek','right',mid)
 for(let j=0;j<3;j++){
  const y=top+j*(base-top)/2
  path([[x0,y],[x1,y]],grey,.8)
  if(hi!==low||!j)text(x0-7,y+4,n(hi-(hi-low)*j/2,3),'right',mid)
 }
 const pts=rows.map((v,i)=>[X(v.x),Y(values[i])])
 path([[x0,Y(0)],...pts,[x1,Y(0)]],'#ddebfa',1,'#eaf4fe')
 path([[x0,Y(0)],[x1,Y(0)]],mid,1)
 path(pts,blue,1.85)
 for(let j=0;j<=4;j++)text(x0+(x1-x0)*j/4,base+16,n(r.section.length*j/4,2)+(j===4?' mm':''),'center',mid)
 const [x,y]=pts[index]
 ctx.setLineDash([3,3]);path([[x,y0+.145*h],[x,base]],'#0b7892');ctx.setLineDash([])
 for(const yMark of [y,deformation[index][1]]){
  ctx.beginPath();ctx.arc(x,yMark,4,0,Math.PI*2);ctx.fillStyle='#062a58';ctx.fill()
  ctx.strokeStyle='#fff';ctx.lineWidth=1.25;ctx.stroke()
 }
}
function exportCsv(r){
 const keys=Object.keys(metrics).filter(k=>pick(r.rows[0],k)!==undefined)
 const csv=[['Eleman','x (mm)',...keys.map(k=>metricLabel(r,k))]]
 for(const row of r.rows)csv.push([row.element,row.x,...keys.map(k=>pick(row,k))].map(v=>String(+v.toPrecision(11)).replace('.',',')))
 download(new Blob(['\uFEFF'+csv.map(a=>a.join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'_kiris.csv')
}
function report(r,prev,k,canvas){
 const s=r.study,b=r.section
 const tab=rows=>'<table>'+rows.map(row=>'<tr>'+row.map((v,i)=>'<'+(i?'td':'th')+'>'+esc(v)+'</'+(i?'td':'th')+'>').join('')+'</tr>').join('')+'</table>'
 const cases=[['Ölçüm','Etkin etüt',...(prev?['Referans']:[])]]
 for(const [label,get] of [
  ['Mesnetler',r=>supportName(r.study)],['Yük yönü',r=>r.study.axis==='h'?'−H':'−B'],
  ['Elastisite modülü · MPa',r=>n(r.study.E)],['Yoğunluk · kg/m³',r=>n(r.study.rho)],
  ['Enine ivme · m/s²',r=>n(r.study.g)],['Ağdaki eleman sayısı',r=>r.nodes.length-1],
  ['Sehim · mm',r=>n(r.peak.displacement,6)],['Eğilme · MPa',r=>n(r.peak.stress)],
  ['Birim uzama · µε',r=>n(r.peak.strain)],['Akma dayanımı · MPa',r=>n(r.study.fy||null)],['Akma / eğilme',r=>n(r.ratio)],
  ['Kesme kuvveti · N',r=>n(r.peak.shear)],['Eğilme momenti · N·m',r=>n(r.peak.moment)],
  ['İlk üç doğal frekans · Hz',r=>r.hz.map(v=>n(v,3)).join(' / ')],['İlk burkulma yükü · N',r=>n(r.buckling,2)]
 ])cases.push([label,get(r),...(prev?[get(prev)]:[])])
 const image=canvas.toDataURL('image/png')
 const forces=t=>tab([['Yük','Konum · %','Değer'],...t.loads.map(v=>[kinds[v.kind][0],n(v.x)+(v.end!=null?' – '+n(v.end):''),v.kind==='mesh'?'—':n(v.value)+' '+kinds[v.kind][1]])])
 let extras=''
 for(const [key,[label,fields,hint]] of Object.entries(opt)){
  if(!s[key])continue
  const rows=fields.map(([id,caption,,unit])=>[caption,n(s[key][id],6)+' '+unit])
  if(key==='thermal')rows.push(['Uçlar serbestse uzama',n(r.thermal.expansion,6)+' mm'],['Uçlar sabitse eksenel gerilme',n(r.thermal.stress)+' MPa'],['Sıcaklık aralığı',n(r.thermal.minimum)+' – '+n(r.thermal.maximum)+' °C'])
  if(key==='harmonic')rows.push(['En büyük genlik',n(r.amplitude,6)+' mm'])
  if(key==='torsion')rows.push(['En büyük kayma gerilmesi',n(r.torsion.tau)+' MPa'],['B uç açısı',n(r.torsion.twist)+'°'])
  extras+='<h2>'+label+'</h2><p>'+hint+'</p>'+tab(rows)
 }
 const html=`<!doctype html><html lang="tr"><meta charset="utf-8"><title>Kiriş etüdü · ${esc(project.name)}</title>
 <style>body{font:14px/1.4 Arial,sans-serif;color:#203850;max-width:840px;padding:20px;margin:auto}h1{font-size:24px}h2{font-size:16px;margin:1.8em 0 .45em;break-after:avoid}small{color:#146aa5;font-weight:bold;letter-spacing:1px}table{border-collapse:collapse;width:100%}td,th{text-align:left;padding:6px 9px;border-bottom:1px solid #cbd7df}th{background:#f1f5f8}tr,img{break-inside:avoid}img{width:100%;max-height:370px;object-fit:contain}.warn{color:#924718}@media print{body{font-size:11px;padding:0}th,td{padding:4px}}</style>
 <small>EKSEN · KİRİŞ ETÜDÜ</small><h1>${esc(project.name)}</h1>
 <p>${name[b.kind]} · ${b.axisName} · ${n(b.length)} mm · ${n(r.mass)} kg · Alan ${n(b.area)} mm² · Atalet momenti ${n(b.inertia)} mm⁴</p>
 <p>${limit} Gerilme en dış lifin mutlak eğilme gerilmesidir. Burkulma tek düzlemde ideal merkezî basma içindir. Ek etütler bağımsızdır.</p>
 <p class="warn">${r.notes.map(esc).join(' ')}</p><img alt="${esc(metricLabel(r,k))}" src="${image}">
 ${tab(cases)}
 <h2>Yükler ve ek düğümler</h2><p>Kuvvetler seçilen yönde, momentler saat yönünde pozitiftir.</p>${forces(s)}
 ${prev?'<h2>Referans yükler</h2>'+forces(prev.study):''}
 <h2>Tepkiler</h2>${tab([['Mesnet','Konum · mm','Yukarı · N','Saat yönü · N·m'],...r.reactions.map(v=>[v.label,n(v.x),n(-v.force),n(v.moment)])])}
 ${extras}</html>`
 download(new Blob([html],{type:'text/html;charset=utf-8'}),'_kiris.html')
}
return {open,properties}
})()
