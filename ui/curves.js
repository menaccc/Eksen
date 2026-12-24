/* Standalone FreeCAD curves. The preview and exported path share one input. */
window.Curves=(()=>{
 'use strict'
 studioIcons.curvePath='M4 19c5 6 20-3 12-7S-2 13 7 16s20-4 10-8S1 9 8 11s14-3 10-6-10-2-13 1M12 1v22'
 const kinds={helix:'Sabit adımlı helis',variable:'Değişken adımlı helis',cone:'Konik helis',spiral:'Düzlemsel spiral',
  xyz:'XYZ noktalarından eğri',polyline:'Kırık çizgi',project:'Düzleme izdüşürülen XYZ eğrisi',
  axis:'Referans ekseni',two:'İki noktadan eksen',normal:'Yüzeye dik eksen',intersection:'İki düzlemden eksen',point:'Referans noktası'}
 const sources={line:'Kenar',circle:'Daire ekseni',cylinder:'Silindir',cone:'Konik yüz',mass:'Kütle merkezi',arc:'Yay merkezi',vertex:'Köşe'}
 const xyz=(key,initial)=>'<div class="axes">'+fields(initial.map((n,i)=>[key+i,'XYZ'[i],n,key==='dir'?'':'mm']))+'</div>'
 const option=(id,text)=>'<option value="'+esc(id)+'">'+esc(text)+'</option>'
 const actions=(key,label,icon)=>'<button type="button" data-curve="'+key+'">'+(icon?I(icon):'')+label+'</button>'
 function parseRows(text){
  const rows=text.split(/\r?\n/).map(s=>s.trim()).filter(s=>s&&!s.startsWith('#')&&!/^X[;,\s]+Y[;,\s]+Z$/i.test(s))
  if(rows.length<2||rows.length>256)throw Error('2–256 XYZ satırı gir.')
  return rows.map((s,i)=>{
   const cells=s.includes(';')?s.split(';'):s.split(/\s+/).length===3?s.split(/\s+/):s.split(',')
   const out=cells.map(x=>Number(x.trim().replace(',','.')))
   if(out.length!==3||out.some(x=>!Number.isFinite(x))||cells.some(x=>!x.trim()))throw Error((i+1)+'. satırda X, Y, Z değerlerini kontrol et.')
   return out
  })
 }
 function frameOverlay(ctx,v,result){
  ctx.save();ctx.lineWidth=1.1
  function point(p,color,size){
   const [x,y]=v.project(p);ctx.beginPath();ctx.arc(x,y,size,0,Math.PI*2)
   ctx.strokeStyle='#fff';ctx.fillStyle=color;ctx.fill();ctx.stroke()
  }
  if(!result.mesh){
   ctx.beginPath()
   for(const [i,p] of result.path.entries()){
    const [x,y]=v.project(p);if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y)
   }
   ctx.strokeStyle='#0a5fb6';ctx.lineWidth=2;ctx.stroke()
  }
  for(const p of result.nodes)point(p,'#19558e',3.4)
  const frame=result.plane,scale=v.span*.1
  const [x,y]=v.project(frame.origin)
  for(const [i,axis] of [frame.u,frame.v,frame.normal].entries()){
   const [u,w]=v.project(axis.map((n,j)=>frame.origin[j]+n*scale))
   ctx.strokeStyle=['#c24149','#09844f','#1a69b6'][i]
   ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,w);ctx.stroke()
  }
  point(frame.origin,'#eb700b',5)
  ctx.restore()
 }
 function open(){
  if(waiting||draft||edgeTool||$('editor')?.dataset.changed)return msg('Önce mevcut işlemi uygula veya Esc ile vazgeç.')
  const basis=[{name:'XY',origin:[0,0,0],normal:[0,0,1]},{name:'YZ',origin:[0,0,0],normal:[1,0,0]},{name:'XZ',origin:[0,0,0],normal:[0,-1,0]},
   ...(model().refs||[]).map(x=>({...x.plane,name:x.name})),...(mesh.planes||[]).map(p=>({...p,name:'Yüz '+p.id+' · '+nice(p.area)+' mm²'}))]
  const planes=basis.map((p,i)=>option(i,p.name)).join('')
  const canReference=!components().length
  modal('Eğri ve eksen','<form id="curveForm"><div class="curve-editor">'+
   '<label class="field">Geometri<select name="kind">'+Object.entries(kinds).map(([k,t])=>option(k,t)).join('')+'</select></label>'+
   '<div class="fields" data-part="wound">'+fields([['radius','İlk yarıçap',15],['endRadius','Son yarıçap',30],['pitch','İlk adım',8],
    ['endPitch','Son adım',12],['turns','Tur',4,''],['angle','Başlangıç',0,'°']])+'<label class="check full"><input name="left" type="checkbox">Sol sarım</label></div>'+
   '<div data-part="source"><label class="field">Modelden eksen<select name="source">'+option('','Özel yön')+'</select></label></div>'+
   '<div data-part="coordinates"><label class="field">XYZ noktaları (mm)<textarea name="points" rows="5" spellcheck="false">0 0 0\n12 14 8\n24 -7 16\n36 0 24</textarea></label>'+
   '<div class="curve-row"><input type="file" id="curveFile" accept=".csv,.txt,.xyz" hidden>'+actions('read','XYZ / CSV aç','open')+'</div></div>'+
   '<div data-part="reference"><label class="field">Model noktası<select name="nodeSource">'+option('','Nokta seç…')+'</select></label></div>'+
   '<div data-part="planes"><label class="field">Düzlem<select name="plane">'+planes+'</select></label>'+
   '<label class="field">İkinci düzlem<select name="other">'+planes+'</select></label></div>'+
   '<div data-part="xyz"><h3>Başlangıç merkezi</h3>'+xyz('pos',[0,0,0])+'</div>'+
   '<div data-part="axis"><h3>Eksen yönü</h3>'+xyz('dir',[0,0,1])+'</div>'+
   '<div class="fields" data-part="analysis">'+fields([['length','Eksen boyu',100],['nodes','Nokta sayısı',9,''],['station','Konum',50,'%'],['diameter','Tel çapı',0]])+'</div>'+
   '<label class="check" data-part="tube"><input name="tube" type="checkbox">Dairesel kesitle katı süpür</label>'+
   '<button class="primary" type="submit">'+I('eye')+'Önizle</button>'+
   '</div><div class="curve-preview"><div class="curve-stage"><canvas id="curveCanvas"></canvas><div class="curve-directions">'+
   actions('iso','İzometrik')+actions('top','Üst')+actions('fit','Sığdır')+'</div></div>'+
   '<div id="curveStats"></div><div class="err" role="alert"></div>'+
   '<div class="curve-row">'+actions('step','STEP','out')+actions('dxf','Yol DXF')+actions('csv','Noktalar CSV')+'</div>'+
   '<div class="curve-row">'+actions('guide','Görünüme ekle','eye')+'</div>'+
   '<div class="curve-row">'+(canReference?actions('datum','Düzlemi ekle','plane'):'')+
    (!componentSession?actions('insert','Yeni parça olarak aç','cube'):'')+'</div></div></form>')
  const f=$('curveForm'),el=f.elements,error=q('.err',f),stats=$('curveStats'),dialog=$('modal')
  const canvas=$('curveCanvas'),v=new CadView(canvas)
  const button=name=>q('[data-curve="'+name+'"]',f)
  const group=name=>q('[data-part="'+name+'"]',f)
  const vector=name=>[0,1,2].map(i=>el[name+i].valueAsNumber)
  const assign=(name,arr)=>arr.forEach((x,i)=>el[name+i].value=+x.toFixed(7))
  let timer,seq=0,result=null,refs=null,pending=false,again=false,alive=true,lastKind='',shownKind=''
  let initialPoints=true,secondPoint=false
  const enable=on=>{for(const name of ['step','dxf','csv','datum','insert','guide'])if(button(name))button(name).disabled=!on}
  el.other.value=1;el.diameter.value=2;el.nodes.step=1;el.nodes.min=2;el.nodes.max=256
  el.station.min=0;el.station.max=100;el.diameter.min=.05
  dialog.addEventListener('close',()=>{alive=false;clearTimeout(timer);v.destroy()},{once:true})
  async function loadRefs(){
   if(refs||!canReference)return
   refs={axes:[],points:[]}
   try{
    refs=await api('curves',{kind:'references',model:model()})
    if(!alive)return
    for(const [i,a] of refs.axes.entries())el.source.add(new Option(sources[a.kind]+' '+a.index,i))
    for(const [i,p] of refs.points.entries())el.nodeSource.add(new Option(sources[p.kind]+(p.index?' '+p.index:''),i))
   }catch(err){if(alive)error.textContent=errorText(err)}
  }
  const toggle=(name,on)=>{group(name).hidden=!on;for(const e of qa('input,select,textarea',group(name)))e.disabled=!on}
  const show=(name,on)=>{const node=el.namedItem(name);node.disabled=!on;node.closest('label').hidden=!on}
  function sync(){
   const kind=el.kind.value,coil=['helix','cone','spiral','variable'].includes(kind),point=kind==='point'
   const axis=['axis','normal','intersection','two'].includes(kind),coords=['xyz','polyline','project','two'].includes(kind)
   if(lastKind!==kind){
    if(kind==='two'){
     el.points.dataset.profile=el.points.value;el.points.dataset.seed=initialPoints?'1':'0'
     el.points.value='0 0 0\n20 10 0';initialPoints=true;secondPoint=false
    }else if(lastKind==='two'){
     el.points.value=el.points.dataset.profile;initialPoints=el.points.dataset.seed==='1'
    }
    lastKind=kind
   }
   toggle('wound',coil);show('endRadius',kind==='cone'||kind==='spiral');show('endPitch',kind==='variable');show('pitch',coil&&kind!=='spiral')
   toggle('coordinates',coords);toggle('xyz',!coords&&kind!=='intersection')
   toggle('axis',coil||kind==='axis'||point);toggle('source',canReference&&kind==='axis')
   toggle('reference',canReference&&(coords||point||kind==='normal'))
   toggle('planes',['normal','intersection','project','point'].includes(kind))
   show('other',kind==='intersection')
   if(point&&!el.plane.options.namedItem('noPlane')){
    const option=new Option('İzdüşüm yok','');option.id='noPlane';el.plane.add(option,0);el.plane.value=''
   }
   if(!point&&el.plane.options.namedItem('noPlane'))el.plane.options.namedItem('noPlane').remove()
   show('length',axis);show('station',!point);show('nodes',!point)
   toggle('tube',!axis&&!point)
   show('diameter',!axis&&!point&&el.tube.checked)
   q('h3',group('xyz')).textContent=point||kind==='normal'?'Nokta':'Başlangıç merkezi'
   if(button('insert'))button('insert').hidden=el.diameter.disabled
   if(!group('source').hidden||!group('reference').hidden)loadRefs()
  }
  function data(){
   const d=values(f)
   if(!el.pos0.disabled)d.origin=vector('pos')
   if(!el.dir0.disabled)d.axis=vector('dir')
   if(!el.points.disabled)d.points=parseRows(d.points)
   for(const k of ['plane','other'])if(!el[k].disabled){
    const b=basis[el[k].value]
    d[k]=b?{origin:b.origin,normal:b.normal}:null
   }
   if(d.kind==='normal'){d.kind='axis';d.axis=d.plane.normal}
   return d
  }
  function mark(){
   seq++;result=null;stats.textContent='';error.textContent='';enable(false)
   v.setMesh(null);v.overlay=null
   clearTimeout(timer);timer=setTimeout(preview,300)
  }
  async function preview(){
   clearTimeout(timer)
   if(!alive||!f.checkValidity())return
   if(pending){again=true;return}
   const index=seq
   pending=true;stats.textContent='Hesaplanıyor…';error.textContent='';enable(false)
   try{
    const value=await api('curves',data())
    if(index!==seq||!alive)return
    result=value
    const shape=result.mesh||{vertices:result.path,faces:[],edges:[]}
    if(result.path.length===1)shape.bounds=[-1,1].map(t=>result.path[0].map(x=>x+t*5))
    v.setMesh(shape);v.overlay=ctx=>frameOverlay(ctx,v,value)
    if(shownKind!==el.kind.value){shownKind=el.kind.value;v.setView(shownKind==='spiral'?'top':'iso')}
    const p=result.plane.origin,fmt=x=>nice(Math.abs(x)<.005?0:x)
    stats.innerHTML=(result.length?kv('Yol uzunluğu',nice(value.length)+' mm'):'')+
     (value.height?kv('Yükseklik',nice(value.height)+' mm'):'')+
     (value.volume?kv('Hacim',nice(value.volume)+' mm³'):'')+
     kv('XYZ (mm)',p.map(fmt).join(' · '))+
     kv('Normal',value.plane.normal.map(fmt).join(' · '))
    enable(true)
   }catch(e){if(index===seq&&alive){stats.textContent='';error.textContent=errorText(e)}}
   finally{pending=false;if(again&&alive){again=false;preview()}}
  }
  f.oninput=e=>{
   const name=e.target.name
   if(name==='points')initialPoints=false
   if(name==='source'&&el.source.value!==''){
    const a=refs.axes[+el.source.value];assign('pos',a.origin);assign('dir',a.axis)
   }
   if(name==='nodeSource'&&el.nodeSource.value!==''){
    const point=refs.points[+el.nodeSource.value].point
    if(el.kind.value==='two'){
     const rows=el.points.value.split(/\r?\n/).slice(0,2)
     rows[secondPoint?1:0]=point.join(' ');secondPoint=!secondPoint
     el.points.value=rows.join('\n')
    }
    else if(!el.points.disabled){
     el.points.value=(initialPoints?'':el.points.value.trim()+'\n')+point.join(' ')
     initialPoints=false
    }
    else assign('pos',point)
    el.nodeSource.value=''
   }
   if(name==='kind'||name==='tube')sync()
   mark()
  }
  f.onsubmit=e=>{e.preventDefault();preview()}
  $('curveFile').onchange=async e=>{
   const file=e.target.files[0];if(!file)return
   if(file.size>150000)return error.textContent='XYZ dosyası en fazla 150 kB olabilir.'
   el.points.value=await file.text();initialPoints=false;e.target.value='';mark()
  }
  f.onclick=async e=>{
   const key=e.target.closest('[data-curve]')?.dataset.curve
   if(!key||waiting)return
   if(key==='read')return $('curveFile').click()
   if(['iso','top','fit'].includes(key))return v.setView(key)
   if(!f.reportValidity())return
   if(!result)return
   f.inert=true;error.textContent=''
   try{
    if(key==='guide'){
     Display.addGuide(kinds[el.kind.value],result.path)
     dialog.close();msg('Görünüm eğrisi eklendi. Görünüm → Göster ile yönet.')
    }else if(key==='datum'){
     const p=clone(project)
     p.model.refs??=[]
     let n=1
     while(p.model.refs.some(r=>r.name==='Eğri düzlemi '+n))n++
     p.model.refs.push({name:'Eğri düzlemi '+n,plane:result.plane})
     if(await apply(p,selected,false,'edit',true)){dialog.close();msg('Referans düzlemi eklendi.')}
    }else if(key==='insert'){
     if(!canReplace())return
     const out=await api('curves',{...data(),insert:true})
     if(alive&&await apply({name:kinds[el.kind.value],model:out.model},'stock',true,'reset',true)){
      dialog.close();dirty=true;nameBar()
     }
    }else{
     const blob=await api('curves',{...data(),fmt:key},true)
     download(blob,'_'+el.kind.value+'.'+key)
    }
   }catch(err){error.textContent=errorText(err)}
   finally{f.inert=false}
  }
  sync();preview()
 }
 return {open}
})()
