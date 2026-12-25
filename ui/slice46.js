/* Local single-filament preparation and Eksen output. */
;window.Slice46=(()=>{
 'use strict'
 const presets={printer:'cc',nozzle:.6,material:'PLA',layer:.30,walls:3,infill:15,pattern:'gyroid',support:'none',brim:0,speedMode:'balanced',maxFlow:0}
 const speedModes={balanced:'Dengeli · Orca',efficient:'Verimli · Kısa yollar',orca:'Orca · Standart',classic:'Eksen 0.47 · Yavaş'}
 const axes={top:'Üst (+Z)',bottom:'Alt (−Z)',front:'Ön (−Y)',back:'Arka (+Y)',right:'Sağ (+X)',left:'Sol (−X)'}
 const origin={axis:'top',angle:0,scale:100,x:128,y:128,copies:1,gap:6}
 const heights={4:[.12,.16,.20,.24,.28],6:[.18,.20,.24,.30,.36,.42]}
 const mm=n=>Number(n).toLocaleString('tr-TR',{maximumFractionDigits:2})
 const layerMM=n=>Number(n).toLocaleString('tr-TR',{minimumFractionDigits:2,maximumFractionDigits:3})+' mm'
 const smoothLabel='Daha düzgün alt yüzey · 0,20 mm'
 const dims=values=>values.map(mm).join(' × ')+' mm'
 const btn46=(id,label,icon='',css='',title=label)=>`<button type="button" data-s46="${id}" class="${css}" title="${esc(title)}" aria-label="${esc(title)}">${icon?I(icon):''}${label}</button>`
 const options=items=>items.map(([k,v])=>`<option value="${k}">${v}</option>`).join('')
 const select=(k,label,items)=>`<label>${label}<select name="${k}" required>${options(items)}</select></label>`
 const number=(k,label,unit,min,max,step=1)=>`<label>${label}<span class="s46-field"><input type="number" required name="${k}" min="${min}" max="${max}" step="${step}"><span>${unit}</span></span></label>`
 const group=(label,icon,body)=>`<div class="s46-group"><div class="s46-title">${I(icon)}${label}</div>${body}</div>`
 const pair=(...fields)=>`<div class="s46-pair">${fields.join('')}</div>`
 const command=(name,icon,title)=>btn46(name,'',icon,'',title)
 // A rounded-up flow value would imply permission to exceed the material limit.
 const flowLabel=n=>Number(n).toLocaleString('tr-TR',{maximumFractionDigits:20})+' mm³/sn'
 function speedPreview(profiles,p){
  const key=[p.printer,p.nozzle.toFixed(1),p.layer.toFixed(2),p.material].join(':')
  const m=profiles?.[key]?.[p.speedMode]
  if(!m||![m.outer,m.inner,m.infill,m.travel,m.flow].every(v=>Number.isFinite(v)&&v>0)){
   return {targets:'',limit:'Debi sınırı',source:profiles?'Bu seçim için hız bilgisi bulunamadı.':''}
  }
  const manual=p.maxFlow>0&&p.maxFlow<=40,cap=manual?Math.min(m.flow,p.maxFlow):m.flow
  const targets=[['Dış',m.outer],['İç',m.inner],['Dolgu',m.infill],['Boş',m.travel]]
  const notes=[p.speedMode==='classic'?'Eksen 0.47': 'OrcaSlicer 2.4.2',m.process,m.filament]
  if(p.speedMode!=='classic'&&m.sourceLayer>0&&Math.abs(p.layer-m.sourceLayer)>1e-6){
   notes.push('Hızlar '+layerMM(m.sourceLayer)+' profilinden alınır. Katman yüksekliği '+layerMM(p.layer)+' kalır.')
  }
  const cooling=m.minLayer>0?'Soğutma için '+mm(m.minLayer)+' sn altındaki katmanlarda hız düşebilir.':''
  const flow=manual&&p.maxFlow>m.flow?'Girdiğin değerden daha düşük olan profil sınırı geçerli.':''
  return {
   targets:'<div>Hedef hızlar · mm/sn</div><dl>'+targets.map(([k,v])=>`<div><dt>${k}</dt><dd>${mm(v)}</dd></div>`).join('')+'</dl>',
   limit:'Debi sınırı · '+flowLabel(cap),
   source:[flow,'Gerçek hızları debi ve ivme sınırlar.',m.accel>0?'İvme '+mm(m.accel)+' mm/sn².':'',cooling,...notes].filter(Boolean).map(t=>'<span>'+esc(t)+'</span>').join('')
  }
 }
 function layout(){
  return `<div class="s46-top">
   <div class="brand"><img src="mark35.png" alt=""><strong>eksen</strong></div>
   ${Workspace26.header('slice')}
   <div class="s46-name"></div>
   ${btn46('cad','Etkin model','cube')}${btn46('import','STL aç','open')}${btn46('exit','Geri dön','back')}
   <input type="file" accept=".stl" hidden>
  </div>
  <form class="s46-work">
   <div class="s46-config">
    ${group('Yazıcı ve filament','box',
      select('printer','Yazıcı',[['cc','ELEGOO Centauri Carbon'],['p1s','Bambu Lab P1S']])+
      pair(select('nozzle','Nozul',[[.4,'0,4 mm'],[.6,'0,6 mm']]),select('material','Filament',[['PLA','PLA'],['PETG','PETG'],['ABS','ABS']]))+
      '<div class="s46-bed"></div>')}
    ${group('Baskı ayarları','sliders',
      pair(select('layer','Katman',[]),number('walls','Duvar','hat',1,10))+
      pair(number('infill','Dolgu','%',0,100),select('pattern','Desen',[['gyroid','Gyroid'],['grid','Izgara'],['cubic','Kübik'],['rectilinear','Doğrusal']]))+
      select('support','Destek',[['none','Kapalı'],['normal','Normal · Otomatik'],['tree','Ağaç · Otomatik']])+
      btn46('smooth',smoothLabel,'','s46-smooth')+
      number('brim','Dış kenar genişliği','mm',0,20,1))}
    <div class="s46-group s46-speed">
     ${select('speedMode','Hız profili',Object.entries(speedModes))}
     <div class="s46-targets"></div>
     <details class="s46-advanced">
      <summary class="s46-flow" aria-live="polite">Debi sınırı</summary>
      ${number('maxFlow','Üst sınır · 0 otomatik','mm³/sn',0,40,.1)}
      <div class="s46-source"></div>
     </details>
    </div>
    <div class="s46-tools">${btn46('defaults','Varsayılan ayarlar','undo')}</div>
    <div class="s46-engine" role="status">Dilimleme modülü yükleniyor…</div>
   </div>
   <div class="s46-center">
    <div class="s46-switch"><div>${btn46('prep','Hazırla','cube')}${btn46('preview','Önizle','layer')}</div>
      <div class="s46-viewbtn">${command('iso','cube','İzometrik')}${btn46('top','Üst')}${btn46('bottom','Alt')}${command('fit','fit','Sığdır')}</div>
      <div class="s46-zoombtn" hidden>${command('less','minus','Uzaklaştır')}${command('more','plus','Yaklaştır')}${command('reset','fit','Sığdır')}</div>
    </div>
    <div class="s46-stage">
     <canvas class="s46-model" aria-label="Tabla ve model"></canvas>
     <canvas class="s46-path" aria-label="Katman yolları" hidden></canvas>
     <div class="s46-empty" hidden><strong>Tablaya model ekle</strong><span>Bir STL dosyası bırak veya örnek parçayla başla.</span><div>${btn46('import','STL aç','open','primary')}${btn46('sample','Örnek flanş','disc')}</div></div>
     <div class="s46-busy" hidden><span></span><b role="status"></b>${btn46('cancel-axes','Karşılaştırmayı durdur')}</div>
    </div>
    <div class="s46-hint">Shift + tık · Yerleştir &nbsp; / &nbsp; Sürükle · Döndür &nbsp; / &nbsp; Tekerlek · Yakınlaştır</div>
    <div class="s46-layers" hidden>
     <div class="s46-legend">${Paths46.legend.map(({label,color})=>`<span style="--swatch:${color}">${label}</span>`).join('')}${btn46('support-only','Yalnız destek')}</div>
     <div class="s46-slider">${command('prev','minus','Önceki katman')}<input type="range" aria-label="Katman numarası" min="1" max="1" value="1">${command('next','plus','Sonraki katman')}<output></output></div>
    </div>
   </div>
   <div class="s46-inspector">
    <div class="s46-details">
     <div class="s46-prepare">
      ${group('Yerleşim','move',
        select('axis','Yukarı bakan yön',Object.entries(axes))+
        pair(number('angle','Z dönüşü','°',-360,360,'any'),number('scale','Ölçek','%',.1,10000,'any'))+
        pair(number('x','Merkez X','mm',0,256,'any'),number('y','Merkez Y','mm',0,256,'any'))+
        pair(number('copies','Adet','',1,16),number('gap','Aralık','mm',1,100,'any'))+
        `<div class="s46-locate">${btn46('center','Ortala','point')}${btn46('origin','Sıfırla','undo')}</div>
         <div class="s46-axes">
          ${btn46('axes','En hızlı yönü bul','cube','','Altı yönü aynı ayarlarla dilimle ve karşılaştır')}
          <div class="s46-comparison" role="status"></div>
          ${btn46('apply-axis','Yönü uygula','check','primary')}
         </div>`)}
      ${group('Tabla kontrolü','measure','<div class="s46-size"></div><label class="s46-check"><input type="checkbox" name="risks">Çıkıntıları göster · 45°</label><div class="s46-risk"></div>')}
     </div>
     <div class="s46-results" hidden></div>
    </div>
    <div class="s46-actions">
     <div role="alert" class="s46-error"></div>
     <div class="s46-preact">${btn46('slice','Tablayı dilimle','layer','primary')}${btn46('stl','Yerleşimi STL kaydet','out')}</div>
     <div class="s46-postact" hidden>${btn46('project','G-code 3MF kaydet','save','primary')}${btn46('gcode','G-code kaydet','out')}</div>
    </div>
   </div>
  </form>`
 }
 // Draw the actual bed in the same coordinate system as the STL.
 function bed(ctx,v,printer,fits){
  ctx.save()
  const pt=(x,y,z=0)=>v.project([x,y,z]).slice(0,2)
  const path=ps=>{ctx.beginPath();ps.forEach(p=>ctx.lineTo(...pt(...p)));ctx.closePath()}
  const rect=(x,y,w,h,z=0)=>path([[x,y,z],[x+w,y,z],[x+w,y+h,z],[x,y+h,z]])
  const edge=[[0,0],[256,0],[256,256],[0,256]]
  for(let i=0;i<4;i++){
   const a=edge[i],b=edge[(i+1)%4]
   path([a,b,[...b,-3],[...a,-3]])
   ctx.fillStyle=i%2?'#13263a':'#192f46';ctx.fill()
  }
  rect(0,0,256,256)
  const g=ctx.createLinearGradient(0,0,v.W,v.H)
  g.addColorStop(0,'#405c75');g.addColorStop(1,'#23384c')
  ctx.fillStyle=g;ctx.fill();ctx.strokeStyle=fits?'#42607c':'#c53f23';ctx.lineWidth=fits?1:3;ctx.stroke()
  if(Math.abs(v.eye[2])>.04){
   for(let i=8;i<256;i+=8){
    ctx.strokeStyle=i%32?'#d9ebf424':'#d5eaf658';ctx.lineWidth=i%32?.7:1
    ctx.beginPath();ctx.moveTo(...pt(i,0));ctx.lineTo(...pt(i,256));ctx.moveTo(...pt(0,i));ctx.lineTo(...pt(256,i));ctx.stroke()
   }
   const [x,y,w,h]=printer==='cc'?[246,0,10,20]:[0,0,18,28]
   rect(x,y,w,h);ctx.fillStyle='#a05c4b';ctx.fill()
   ctx.save();ctx.clip();ctx.strokeStyle='#f9ac8e';ctx.lineWidth=1
   for(let i=-h;i<w;i+=4){ctx.beginPath();ctx.moveTo(...pt(x+i,y));ctx.lineTo(...pt(x+i+h,y+h));ctx.stroke()}
   ctx.restore()
   if(v.eye[2]>.15){
    const [a,b]=pt(0,0),[c,d]=pt(1,0),[e,f]=pt(0,-1)
    ctx.transform(c-a,d-b,e-a,f-b,a,b)
    ctx.fillStyle='#e5f4ff';ctx.font='700 7px "Segoe UI",sans-serif';ctx.textAlign='center'
    ctx.fillText('E K S E N',128,-6)
    ctx.font='500 4.5px "Segoe UI",sans-serif';ctx.fillStyle='#c5d6e4'
    for(let i=32;i<=224;i+=32)if(i!==128)ctx.fillText(String(i),i,-5)
   }
  }
  ctx.restore()
 }
 async function run(stl,settings,summaryOnly=false,signal){
  const bytes=new TextEncoder().encode(JSON.stringify(settings)), length=new DataView(new ArrayBuffer(4))
  length.setUint32(0,bytes.length,true)
  const headers={'Content-Type':'application/octet-stream'}
  if(summaryOnly)headers['X-Eksen-Summary']='1'
  const r=await fetch('slice46',{method:'POST',headers,body:new Blob([length,bytes,stl]),signal})
  if(!r.ok){
   let detail
   try{detail=await r.json()}catch{}
   throw Error(detail?.error||'Tabla dilimlenemedi.')
  }
  if(summaryOnly&&r.headers?.get('content-type')?.includes('application/json'))return r.json()
  if(summaryOnly&&r.body?.getReader)return readSummary(r.body.getReader())
  const buffer=await r.arrayBuffer(),dv=new DataView(buffer)
  const a=8+dv.getUint32(0,true),b=a+dv.getUint32(4,true)
  if(b>buffer.byteLength||b<=a)throw Error('Dilimleme çıktısı eksik.')
  const stats=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,8,a-8)))
  if(summaryOnly)return stats
  const gcode=new Uint8Array(buffer,a,b-a),archive=new Uint8Array(buffer,b)
  const layers=Paths46.parse(gcode)
  if(!layers.length||layers.length!==stats.layers)throw Error('G-code ile önizleme katmanları uyuşmuyor. Profili ve modeli kontrol et.')
  return {stats,layers,gcode,archive}
 }
 const names={cc:'Centauri Carbon',p1s:'P1S'}
 function duration(seconds){
  const n=Math.round(seconds)
  return [Math.floor(n/3600)+' sa',Math.floor(n/60)%60+' dk',n%60+' sn'].filter(t=>!t.startsWith('0 ')).join(' ')||'0 sn'
 }
 // Drain the response so the server releases its slicer slot. Store only
 // the summary, never the candidate G-code, preview paths or 3MF archive.
 async function readSummary(reader){
  const header=new Uint8Array(65536),dv=new DataView(header.buffer)
  let size=0
  while(true){
   const {done,value}=await reader.read()
   if(done)break
   if(size<header.length)header.set(value.subarray(0,header.length-size),size)
   size+=value.length
  }
  const end=8+dv.getUint32(0,true),code=dv.getUint32(4,true)
  if(end>header.length||!code||size<end+code)throw Error('Dilimleme özeti eksik.')
  return JSON.parse(new TextDecoder().decode(header.subarray(8,end)))
 }
 // Equal bounding boxes do not imply equal toolpaths. For modest meshes,
 // reuse a result only when all placed triangles match at STL precision.
 async function plateKey(p){
  if(p.faces.length>5000||!globalThis.crypto?.subtle)return null
  const pts=p.vertices.map(v=>v.map(Math.fround).join(','))
  const signature=p.faces.map(f=>f.map(i=>pts[i]).sort().join(';')).sort().join('|')
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(signature))
  return new Uint8Array(hash).join(',')
 }
 async function compareAxes(src,pose,settings,job,progress,cached){
  const order=[pose.axis,...Object.keys(axes).filter(a=>a!==pose.axis)]
  const rows=[],seen=new Map(),start=performance.now()
  for(const axis of order){
   if(job.stop||job.signal.aborted)break
   progress(axis,rows.length+1)
   const row={axis}
   rows.push(row)
   try{
    const p=Plate46.place(src,{...pose,axis,scale:pose.scale/100,printer:settings.printer,brim:settings.brim})
    if(!p.fits){row.reason='Tablaya sığmıyor';continue}
    row.touch=p.touch
    if(p.touch<settings.nozzle**2*p.copies){row.reason='Tabla teması yetersiz';continue}
    const id=await plateKey(p)
    if(job.stop||job.signal.aborted){rows.pop();break}
    const s=(axis===pose.axis&&cached)||seen.get(id)||await run(Plate46.stl(p),settings,true,job.signal)
    if(!Number.isFinite(s.seconds)||!Number.isFinite(s.grams)||s.seconds<=0||s.grams<=0)throw Error('Geçersiz süre veya gramaj.')
    if(id)seen.set(id,s)
    row.seconds=s.seconds;row.grams=s.grams;row.warnings=s.warnings||[]
    if(settings.support==='none'&&row.warnings.some(w=>w.includes('Destek kapalı.')))row.reason='Desteksiz çıkıntı'
   }catch(e){
    if(job.signal.aborted){rows.pop();break}
    row.reason='Dilimlenemedi'
    row.error=String(e.message||'').slice(0,160)
   }
  }
  // Prefer the existing placement on equal times. Do not apply any choice here.
  const best=rows.filter(r=>!r.reason).sort((a,b)=>a.seconds-b.seconds)[0]
  return {rows,best,elapsed:(performance.now()-start)/1000,stopped:job.stop,timeout:job.signal.aborted}
 }
 function comparisonReport({rows,best,elapsed,stopped,timeout},applied=false){
  const current=rows[0],alternative=best&&best!==current
  const line=(r,tag)=>`<div class="s46-direction"><b>${tag} · ${axes[r.axis]}</b>`+
   (r.seconds?`<span>${duration(r.seconds)} · ${mm(r.grams)} g</span>`:'')+
   (r.reason?'<span class="s46-caution">'+esc(r.reason)+'</span>':'')+'</div>'
  const title=timeout?'Süre sınırına ulaşıldı':stopped?'Karşılaştırma durduruldu':'Tahmini baskı süreleri'
  let html=`<span>${title} · ${rows.length}/6 · ${mm(elapsed)} sn</span>`
  if(current)html+=line(current,applied?'Önceki':'Seçili')
  if(alternative)html+=line(best,applied?'Uygulandı':'En kısa')
  if(!best)return html+'<span>Uygun yön bulunamadı. Tabla temasını, yerleşimi ve desteği kontrol et.</span>'+
   (current?.error?'<span>'+esc(current.error)+'</span>':'')
  if(!alternative)html+='<strong>Uygun yönlerde daha kısa süre bulunamadı.</strong>'
  else if(!current.reason)html+='<strong>'+duration(current.seconds-best.seconds)+' daha kısa</strong>'
  if(alternative)html+='<span>Tabla teması '+mm(best.touch)+' mm². Dayanımı ve çıkıntıları kontrol et.</span>'
  if(best.warnings.length)html+='<details class="s46-advanced"><summary>Yön uyarıları ('+best.warnings.length+')</summary>'+best.warnings.map(w=>'<div>'+esc(w)+'</div>').join('')+'</details>'
  const rejected=rows.filter(r=>r.reason)
  if(rejected.length)html+='<details class="s46-advanced"><summary>Elenen yönler ('+rejected.length+')</summary>'+rejected.map(r=>'<div>'+axes[r.axis]+' · '+esc(r.error||r.reason)+'</div>').join('')+'</details>'
  return html
 }
 function motionReport(m){
  if(!m)return ''
  const times=[['Hazırlık',m.setupSeconds],['Baskı',m.printSeconds],['Boş hareket',m.travelSeconds]]
  const rows=times.filter(([,s])=>Number.isFinite(s)).map(([k,s])=>kv(k,duration(s)))
  if(m.coolingSeconds>0)rows.push('<span>Soğutma için eklenen '+duration(m.coolingSeconds)+' baskı süresine dahildir.</span>')
  if(Number.isFinite(m.travelMm))rows.push(kv('Boş yol',mm(m.travelMm/1000)+' m'))
  if(Number.isFinite(m.retracts))rows.push(kv('Geri çekme',mm(m.retracts)))
  if(!rows.length)return ''
  return '<details class="s46-advanced"><summary>Süre ve hareketler</summary><div class="s46-times">'+rows.join('')+'</div></details>'
 }
 function report(s,settings){
  const rows=[['Tahmini süre',s.time],['Filament',mm(s.grams)+' g · '+mm(s.meters)+' m'],['Katman',s.layers],['İlk katman nozulu',s.nozzleTemp+' °C'],['İlk katman tablası',s.bedTemp+' °C']]
  if(s.supportInterface){
   const {gap,layers,density}=s.supportInterface
   rows.push(['Destek Z boşluğu',layerMM(gap)],['Destek çatısı',mm(layers)+' katman · %'+mm(density)])
  }
  const m=s.motion,mode=speedModes[m?.mode]||speedModes[settings.speedMode]
  if(m?.flow>0)rows.push(['Debi sınırı',flowLabel(m.flow)])
  return group('Baskı özeti','layer',`<div class="s46-summary">${rows.map(([k,v])=>kv(k,esc(v))).join('')}</div>`+motionReport(m))+
   group('Kullanılan profiller','sliders',`<div class="s46-profiles"><b>${names[settings.printer]} · ${mm(settings.nozzle)} mm</b><span>${esc(m?.filament||s.filament)}</span><span>${esc(s.process)}</span>${mode?'<span>'+esc(mode)+'</span>':''}<span>Dokulu PEI · Eksen ${esc(s.version)}</span></div>`)+
   (s.warnings||[]).map(w=>`<div class="s46-warn">${esc(w)}</div>`).join('')+
   '<div class="s46-note">Dosyayı yazıcıda çalıştırmadan önce nozul, filament ve tabla seçimini kontrol et.</div>'
 }
 let prefs={...presets},last=null
 function open(file=null){
  if(q('.slice46'))return false
  const active=project?.model&&!project.model.sketchOnly?project:null
  const d=document.createElement('dialog')
  d.className='slice46'
  d.setAttribute('aria-label','Dilimleme')
  d.innerHTML=layout()
  document.body.append(d);d.showModal()
  const find=s=>d.querySelector(s),button=k=>find('[data-s46="'+k+'"]')
  const form=find('form'),el=k=>form.elements.namedItem(k),range=find('[type=range]'),input=find('[type=file]')
  const canvas=find('.s46-model'),path=find('.s46-path'),viewer=new CadView(canvas)
  let src=null,placed=null,result=null,showing=false,pending=false,available=false,label='',assembled=false
  let zoom=1,panX=0,panY=0,drag=null,frame=0,key='',timer=0
  let supportOnly=false,profiles=null,scan=null,comparison=null
  const show=(s,on)=>{find('.s46-'+s).hidden=!on}
  const text=(s,t)=>{find('.s46-'+s).textContent=t}
  const read=template=>Object.fromEntries(Object.keys(template).map(k=>[k,typeof template[k]==='number'?Number(el(k).value):el(k).value]))
  const write=obj=>{for(const k in obj)el(k).value=obj[k]}
  function layers(nozzle,layer=nozzle/2){
   const choices=heights[nozzle*10]
   el('layer').innerHTML=options(choices.map(n=>[n,layerMM(n)]))
   el('layer').value=choices.includes(layer)?layer:nozzle/2
  }
  function configure(p){
   layers(p.nozzle,p.layer);write(p)
   el('pattern').disabled=p.infill===100||p.infill===0
  }
  function updateSpeed(settings){
   const {targets,limit,source}=speedPreview(profiles,settings)
   find('.s46-targets').innerHTML=targets
   if(find('.s46-flow').textContent!==limit)text('flow',limit)
   find('.s46-source').innerHTML=source
  }
  viewer.grid=false;viewer.shadows=false
  viewer.background=(ctx,v)=>bed(ctx,v,el('printer').value,placed?.fits??true)
  viewer.setMesh({vertices:[[0,0,0],[256,256,0]],faces:[],sketchOnly:true})
  viewer.setView('trimetric')
  function controls(){
   const usable=!!placed?.fits&&form.checkValidity()&&!timer
   const smooth=button('smooth'),selected=+el('layer').value===.20
   smooth.hidden=el('material').value!=='PLA'||el('support').value==='none'
   smooth.disabled=smooth.hidden||pending||selected
   smooth.setAttribute('aria-pressed',String(selected))
   smooth.title=smooth.textContent=selected?'Alt yüzey için 0,20 mm seçili':smoothLabel
   smooth.setAttribute('aria-label',smooth.title)
   button('slice').disabled=!available||pending||!usable
   button('axes').disabled=!available||pending||!src||!!timer||!form.checkValidity()
   button('apply-axis').hidden=!comparison?.best||comparison.best.axis===el('axis').value
   button('cancel-axes').hidden=!scan
   button('stl').disabled=pending||!usable
   button('preview').disabled=!result||pending
   button('cad').disabled=!active||pending
   for(const b of d.querySelectorAll('[data-s46="import"],[data-s46="sample"]'))b.disabled=pending
   button('project').disabled=!result?.archive.length
   button('gcode').disabled=!result
  }
  function busy46(message=''){
   pending=!!message
   find('.s46-config').inert=pending
   find('.s46-details').inert=pending
   show('busy',pending)
   find('.s46-busy b').textContent=message
   controls()
  }
  function colors(){
   const paints=new Map([['body',placed?.fits?[247,160,49]:[221,77,50]]])
   if(el('risks').checked){paints.set('face:1',[245,65,74]);paints.set('face:2',[54,210,152])}
   viewer.paints=paints;viewer.invalidate()
  }
  function position(){
   clearTimeout(timer);timer=0
   const settings=read(presets),pose=read(origin)
   updateSpeed(settings)
   text('bed',`256 × 256 × ${settings.printer==='cc'?256:250} mm · Dokulu PEI`)
   text('error','')
   el('gap').disabled=pose.copies===1
   el('pattern').disabled=settings.infill===0||settings.infill===100
   show('empty',!src)
   text('name',label||'Yeni tabla')
   find('.s46-name').title=label
   if(!form.checkValidity()){
    text('error','İşaretli değeri izin verilen aralığa getir.')
    controls();return
   }
   prefs=read(presets)
   if(!src){
    text('size','Model bekleniyor.');text('risk','')
    viewer.invalidate();controls();return
   }
   const next=JSON.stringify([pose,settings.printer,settings.brim])
   if(key!==next){
    try{
     const p=Plate46.place(src,{...pose,scale:pose.scale/100,printer:settings.printer,brim:settings.brim})
     const bounds=[p.bounds[0].map(v=>Math.min(v,0)),p.bounds[1].map((v,i)=>i===2?v:Math.max(256,v))]
     const corners=[[0,0,0],[256,256,0],[0,256,0],[256,0,0]]
     const fit=!key||placed?.fits!==p.fits||placed?.dims[2]!==p.dims[2]||!p.fits
     placed=p
     viewer.setMesh({vertices:p.vertices.concat(corners),faces:p.faces,facePlanes:p.facePlanes,bounds},fit)
     colors()
     find('.s46-size').innerHTML=`<b class="${p.fits?'ok':'bad'}">${I(p.fits?'check':'close')}${esc(p.message)}</b>
       <div>${dims(p.dims)}</div>${p.copies>1?`<div>${p.cols} × ${p.rows} düzen · ${mm(p.gap)} mm aralık</div>`:''}`+
       (assembled?'<div class="s46-warn">Montaj tek model olarak aktarılır. Birleşen veya havada kalan parçaları kontrol et.</div>':'')
     find('.s46-risk').innerHTML=`<span>Çıkıntı &nbsp; ${mm(p.risky)} mm²</span><span>Tabla teması &nbsp; ${mm(p.touch)} mm²</span>`
     key=next
    }catch(e){
     text('error',errorText(e));text('size','Yerleşim hesaplanamadı.');text('risk','')
     key='';placed=null
     viewer.setMesh({vertices:[[0,0,0],[256,256,0]],faces:[],sketchOnly:true})
    }
   }
   controls()
  }
  function redraw(){
   if(!showing||!result)return
   const index=range.valueAsNumber-1
   button('prev').disabled=index<=0;button('next').disabled=index>=result.layers.length-1
   find('output').textContent=`${index+1} / ${result.layers.length}  ·  Z ${mm(result.layers[index].z)} mm`
   cancelAnimationFrame(frame)
   frame=requestAnimationFrame(()=>{if(showing&&result)Paths46.draw(path,result.layers,index,{zoom,panX,panY,supportOnly})})
  }
  const observer=new ResizeObserver(redraw)
  observer.observe(path)
  function preview(on){
   showing=on&&!!result
   for(const k of ['model','hint','viewbtn','prepare','preact'])show(k,!showing)
   for(const k of ['path','layers','zoombtn','results','postact'])show(k,showing)
   button('prep').setAttribute('aria-pressed',String(!showing))
   button('preview').setAttribute('aria-pressed',String(showing))
   if(showing){
    button('support-only').hidden=!result.layers.some(l=>l.support)
    button('support-only').setAttribute('aria-pressed',String(supportOnly))
    redraw()
   }
   else {viewer.resize();viewer.invalidate()}
   controls()
  }
  function changed(delay=0){
   result=null;last=null;supportOnly=false
   comparison=null;text('comparison','')
   if(showing)preview(false)
   clearTimeout(timer)
   if(delay){timer=setTimeout(position,delay);controls()}
   else position()
  }
  async function findOrientation(){
   if(!available||pending||!src||timer||!form.reportValidity())return
   const pose=read(origin),settings=read(presets)
   if(src.faces.length*pose.copies>Plate46.MAX_FACES){
    text('comparison','Tabla üçgen sınırını aşıyor. Kopya sayısını azalt veya ağı sadeleştir.')
    return
   }
   comparison=null;text('comparison','')
   const job=scan=new AbortController()
   const stop=button('cancel-axes')
   stop.disabled=false
   busy46('Yönler karşılaştırılıyor…')
   const deadline=setTimeout(()=>job.abort(),90000)
   try{
    const summary=await compareAxes(src,pose,settings,job,(axis,index)=>{
     find('.s46-busy b').textContent=`Yön ${index} / 6 · ${axes[axis]} dilimleniyor…`
    },result?.stats)
    if(!d.open||scan!==job)return
    comparison=summary
    find('.s46-comparison').innerHTML=comparisonReport(summary)
   }catch(e){if(d.open)text('comparison',errorText(e))}
   finally{
    clearTimeout(deadline)
    if(d.open&&scan===job){
     scan=null;busy46()
     find('.s46-axes').scrollIntoView({block:'nearest'})
    }
   }
  }
  function useOrientation(){
   if(!comparison?.best||pending)return
   const summary=comparison
   write({axis:summary.best.axis})
   changed()
   find('.s46-comparison').innerHTML=comparisonReport(summary,true)
  }
  async function load46(item){
   if(pending)return
   busy46('Model hazırlanıyor…')
   try{
    const local=item instanceof File
    if(local&&(!/\.stl$/i.test(item.name)||item.size>Plate46.MAX_BYTES))throw Error('64 MiB veya daha küçük bir STL seç.')
    const blob=local?item:await api('export',{fmt:'stl',model:item.model,print:{axis:'top',scale:1,center:true}},true)
    if(!d.open)return
    const data=Plate46.read(await blob.arrayBuffer())
    if(!d.open)return
    src=data;assembled=!!item.model?.components
    label=local?cleanName(item.name.replace(/\.stl$/i,'')):item.name
    key='';write(origin);changed()
    viewer.setView('trimetric')
   }catch(e){if(d.open)text('error',errorText(e))}
   finally{if(d.open)busy46()}
  }
  async function slice(){
   if(pending||!available||!placed?.fits||timer||!form.reportValidity())return
   text('error','')
   if(result){preview(true);return}
   const settings=read(presets)
   busy46('Eksen katmanları hazırlıyor…')
   try{
    const output=await run(Plate46.stl(placed),settings)
    if(!d.open)return
    result=output;range.max=result.layers.length;range.value=Math.ceil(result.layers.length/2)
    find('.s46-results').innerHTML=report(result.stats,settings)
    zoom=1;panX=panY=0;preview(true)
   }catch(e){if(d.open)text('error',errorText(e))}
   finally{if(d.open)busy46()}
  }
  function save(kind){
   if(!placed?.fits||timer||!form.checkValidity()||pending)return
   const name=cleanName(label)+'_'+names[el('printer').value].replaceAll(' ','_')+'_'+el('nozzle').value+'mm_'+el('material').value
   if(kind==='stl')return download(new Blob([Plate46.stl(placed)],{type:'model/stl'}),'',name+'.stl')
   if(!result)return
   const projectFile=kind==='project'
   download(new Blob([projectFile?result.archive:result.gcode],{type:'application/octet-stream'}),'',name+(projectFile?'.gcode.3mf':'.gcode'))
  }
  function magnify(k,mx=0,my=0){
   const next=Math.max(.25,Math.min(24,zoom*k))
   panX=mx+(panX-mx)*next/zoom;panY=my+(panY-my)*next/zoom;zoom=next;redraw()
  }
  function leave(to){
   if(!d.open)return
   scan?.abort();scan=null
   if(timer)position()
   if(src&&form.checkValidity()){
    // Retain a single plate only while its CAD mesh stays unchanged.
    last={mesh,src,pose:read(origin),result,label,assembled,layer:range.value}
   }
   d.close();viewer.destroy();observer.disconnect();cancelAnimationFrame(frame);clearTimeout(timer);d.remove()
   if(to)Workspace26.go(to)
  }
  path.onwheel=e=>{
   e.preventDefault()
   magnify(e.deltaY<0?1.18:1/1.18,e.offsetX-path.clientWidth/2,e.offsetY-path.clientHeight/2)
  }
  path.onpointerdown=e=>{
   path.setPointerCapture(e.pointerId);drag=[e.clientX-panX,e.clientY-panY]
  }
  path.onpointermove=e=>{if(drag){panX=e.clientX-drag[0];panY=e.clientY-drag[1];redraw()}}
  path.onlostpointercapture=()=>{drag=null}
  function reset(){panX=panY=0;zoom=1;redraw()}
  path.ondblclick=reset
  canvas.addEventListener('pointerdown',e=>{
   if(!e.shiftKey||e.button!==0||pending||!src)return
   e.preventDefault();e.stopImmediatePropagation()
   const p=viewer.topPoint(e.offsetX,e.offsetY)
   if(!p||p.some(n=>n<0||n>256))return
   write({x:p[0].toFixed(2),y:p[1].toFixed(2)});changed()
  },true)
  form.onsubmit=e=>e.preventDefault()
  form.oninput=e=>{
   const k=e.target.name
   if(e.target===range)return redraw()
   if(k==='risks')return colors()
   if(k==='nozzle')layers(+el(k).value,+el('layer').value)
   changed(e.target.type==='number'?130:0)
  }
  form.onchange=e=>{if(timer&&e.target.type==='number')position()}
  input.onchange=()=>{const item=input.files[0];input.value='';if(item)load46(item)}
  d.ondragover=d.ondrop=e=>{
   e.preventDefault();e.stopPropagation()
   if(e.type==='drop'&&e.dataTransfer.files.length)load46(e.dataTransfer.files[0])
  }
  d.oncancel=e=>{e.preventDefault();leave()}
  d.onkeydown=e=>{if(e.key==='F8')e.stopPropagation()}
  d.onclick=e=>{
   const b=e.target.closest('button')
   if(!b||b.disabled)return
   e.stopPropagation()
   const target=b.dataset.space26,k=b.dataset.s46
   if(target){if(target!=='slice')leave(target);return}
   if(k==='exit')return leave()
   if(k==='cancel-axes'&&scan){
    scan.stop=true;b.disabled=true
    find('.s46-busy b').textContent='Bu yön tamamlanınca duracak…'
    return
   }
   if(pending)return
   if(k==='cad'&&active)return load46(active)
   if(k==='sample')return load46(examples[1])
   if(k==='import')return input.click()
   if(k==='prep'||k==='preview')return preview(k==='preview')
   if(k==='slice')return slice()
   if(k==='axes')return findOrientation()
   if(k==='apply-axis')return useOrientation()
   if(k==='smooth'){write({layer:.20});return changed()}
   if(k==='support-only'&&showing&&result){
    supportOnly=!supportOnly
    button(k).setAttribute('aria-pressed',String(supportOnly))
    if(supportOnly&&!result.layers[range.valueAsNumber-1].support){
     const first=result.layers.findIndex(l=>l.support)
     if(first>=0)range.valueAsNumber=first+1
    }
    return redraw()
   }
   if(['stl','gcode','project'].includes(k))return save(k)
   if(k==='defaults'){configure(presets);return changed()}
   if(k==='origin'||k==='center'){write(k==='origin'?origin:{x:128,y:128});return changed()}
   if(k==='prev'||k==='next'){range.valueAsNumber+=k==='next'?1:-1;return redraw()}
   if(k==='more'||k==='less')return magnify(k==='more'?1.3:1/1.3)
   if(k==='reset')return reset()
   if(['iso','top','bottom','fit'].includes(k))viewer.setView(k==='iso'?'trimetric':k)
  }
  configure(prefs);write(origin)
  const cached=last&&last.mesh===mesh&&!file?last:null
  last=null
  if(cached){
   src=cached.src;label=cached.label;assembled=cached.assembled
   write(cached.pose)
   if(cached.result){
    result=cached.result;range.max=result.layers.length;range.value=cached.layer
    find('.s46-results').innerHTML=report(result.stats,prefs)
   }
  }
  position();preview(false)
  api('slicer46').then(info=>{
   available=info.available
   profiles=info.profiles||{}
   updateSpeed(read(presets))
   find('.s46-engine').classList.toggle('ready',available)
   text('engine',info.message);controls()
  }).catch(e=>text('engine',errorText(e)))
  if(!cached&&(file||active))load46(file||active)
  return true
 }
 return {open}
})()
