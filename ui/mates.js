/* Component face constraints and placement patterns. */
window.Mates=(()=>{
 'use strict'
 const kinds={coincident:'Çakışık · karşılıklı',parallel:'Paralel · aynı yön',angle:'Açılı',center:'Profil merkezleme'}
 const isFace=c=>Object.hasOwn(kinds,c.mate?.mode)
 const localPlanes=id=>(mesh.planes||[]).filter(p=>p.component===id)
 const plane=(id,face)=>localPlanes(id).find(p=>p.face===+face)
 const pose=id=>mesh.components.find(p=>p.id===id)
 const option=(id,text,selected)=>`<option value="${esc(id)}" ${id===selected?'selected':''}>${esc(text)}</option>`
 const tools=()=>btn('mate-new26','link','Montaj<br>ilişkisi','mate26Start','İki yüz seçerek ilişki kur (M)',components().length<2)+
  (window.Ghost26?.tools()||'')+btn('mate-faces','sliders','Yüz ofseti','','İki parçanın düz yüzlerini bağla',components().length<2||components().every(c=>c.fixed))+
  btn('mate-cylinders','disc','Silindir<br>ilişkisi','','Eşmerkezli veya vida',components().length<2)+
  btn('mate-fast','link','Hızlı bağla','','Otomatik yüz ve silindir önerileri',components().length<2)+
  btn('mate-guide','sliders','Gelişmiş<br>ilişkiler','','Teğet, genişlik, simetri, yol, kam ve yuva',components().length<2)+
  btn('mate-pattern','pattern','Dizilim','','Doğrusal, dairesel veya yol boyunca dizilim')
 let editing=false,isolated=false

 function stop(){
  view.onMateFace=null
  if(isolated){isolated=false;view.setMesh(Groups7.filtered(mesh),true)}
  if($('mateHint'))$('mateHint').remove()
  view.hoverPlane(null);view.setFace(null)
 }
 function reset(){
  if(editing||isolated||view?.onMateFace)stop()
  editing=false
 }
 // Isolate only for face picking. The original assembly is left untouched.
 function isolate(id,curved=false){
  const c=pose(id),indices=new Map(),vertices=[]
  const faces=mesh.faces.slice(c.faceStart,c.faceStart+c.faceCount).map(f=>f.map(i=>{
   if(!indices.has(i)){indices.set(i,vertices.length);vertices.push(mesh.vertices[i])}
   return indices.get(i)
  }))
  const edges=mesh.edges.slice(c.edgeStart,c.edgeStart+c.edgeCount)
  const sources=mesh.faceSources?.slice(c.faceStart,c.faceStart+c.faceCount)||[]
  isolated=true
  view.setMesh({vertices,faces,edges,faceSources:sources,planes:curved?[]:localPlanes(id),
   facePlanes:curved?sources.map(n=>cylinders(id).some(x=>x.face===n)?n:0):mesh.facePlanes.slice(c.faceStart,c.faceStart+c.faceCount),
   components:[{...c,faceStart:0,edgeStart:0}]},true)
 }
 function nameOf(p){
  const axis=p.localNormal.findIndex(v=>Math.abs(v)>.99999)
  const normal=axis<0?'Eğik':(p.localNormal[axis]>0?'+':'−')+'XYZ'[axis]
  return 'Yüz '+p.face+' · '+normal+' · '+nice(p.area)+' mm²'
 }
 function options(id,chosen){
  return option('','Yüz seç…',chosen)+localPlanes(id).map(p=>option(p.face,nameOf(p),chosen)).join('')
 }
 function pick(side){
  stop();endSpread()
  const c=chosenPart(),f=$('editor'),el=f.elements
  const key=side==='a'?c.id:el.target.value
  if(side)isolate(key)
  const text=side==='a'?'Hareketli yüzü seç':side==='b'?'Referans yüzü seç':'İki parçadan birer düz yüz seç'
  $('bottom').innerHTML=`<div class="pill" id="mateHint">${I('link')}${text}${btn('mate-stop','close','','','Seçimi bitir')}</div>`
  view.onMateFace=(id,point,owner)=>{
   if(waiting||!f.isConnected||id===null)return
   const p=mesh.planes.find(x=>x.id===id)
   if(!p)return showError('Düz bir yüz seç.')
   if(owner===c.id)el.face.value=p.face
   else{
    el.target.value=owner
    el.targetFace.innerHTML=options(owner,p.face)
   }
   f.dataset.changed='1';$('formerr').textContent=''
   if(side||el.face.value&&el.targetFace.value)stop()
   view.setFace(id)
  }
 }
 function faceRow(name,label,id,num,side){
  return `<label class="field">${label}<select required name="${name}">${options(id,num)}</select></label>
   <div class="mate-row">${btn('mate-pick-'+side,'point','Modelden seç','','Parçayı tek başına göster ve yüz seç')}${btn('mate-normal-'+side,'plane','Dik bak')}</div>`
 }

 const cylinders=id=>(mesh.cylinders||[]).filter(c=>c.component===id)
 function cylinderPanel(c){
  const m=c.mate&&!c.mate.suppressed&&['cylinder','screw'].includes(c.mate.mode)?c.mate:{}
  const refs=components().filter(x=>x.id!==c.id&&cylinders(x.id).length)
  if(!refs.length||!cylinders(c.id).length)return false
  const target=refs.find(x=>x.id===m.target)?.id||refs[0].id
  const choices=(id,value)=>option('','Silindir seç…',value)+cylinders(id).map(x=>option(x.face,'Yüz '+x.face+' · Ø'+nice(2*x.radius)+' · '+x.localCenter.map(nice).join('/'),value)).join('')
  const surface=(name,text,id,face)=>`<label class="field">${text}<select name="${name}" required>${choices(id,face)}</select></label>
    <div class="mate-row"><button type="button" data-cylinder="${name}">${I('point')}Modelden seç</button></div>`
  const limit=(name,title,unit,range)=>`<label class="check"><input name="${name}" type="checkbox" ${m[name]?'checked':''}>${title}</label>
   <div class="fields">${fields([['min'+name,'Alt sınır',m[name]?.[0]??-range,unit],['max'+name,'Üst sınır',m[name]?.[1]??range,unit]])}</div>`
  $('right').innerHTML=rightTitle('link','Silindir ilişkisi',c.name)+`<form class="pane mate-form" id="editor">
   <label class="field">İlişki<select name="kind">${option('cylinder','Eşmerkezli',m.mode)+option('screw','Vida',m.mode)}</select></label>
   ${surface('face','Hareketli yüz',c.id,m.face)}
   <label class="field">Referans parça<select name="target">${refs.map(x=>option(x.id,x.name,target)).join('')}</select></label>
   ${surface('targetFace','Referans yüz',target,m.targetFace)}
   <div class="fields">${fields([['offset','Merkez ofseti',m.offset??0],['spin','Dönüş',m.spin??0,'°'],['pitch','Vida adımı',m.pitch??1.5,'mm/tur','full']])}</div>
   <label class="check"><input name="flip" type="checkbox" ${m.flip?'checked':''}>Yönü ters çevir</label>
   <label class="check"><input name="locked" type="checkbox" ${m.locked?'checked':''}>Dönüşü kilitle</label>
   <label class="check"><input type="checkbox" name="repair" ${m.anchors?'checked':''}>Aynı yüzü otomatik bul</label>
   ${limit('angleLimit','Açı sınırı','°',360)+limit('distanceLimit','Eksenel mesafe sınırı','mm',50)}
   ${errorBox}<div class="actions">${btn('mate-cancel','close','','','Vazgeç')}${confirmBtn()}</div>
   ${m.mode?'<div class="mate-row">'+btn('mate-free','back','İlişkiyi kaldır')+btn('asm-suppress','link','Bastır')+'</div>':''}</form>`
  const f=$('editor'),el=f.elements
  function sync(){
   el.spin.readOnly=el.locked.checked
   el.pitch.disabled=el.kind.value!=='screw';el.pitch.closest('label').hidden=el.pitch.disabled
   for(const name of ['angleLimit','distanceLimit']){
    el['min'+name].closest('.fields').hidden=!el[name].checked
    el['min'+name].disabled=el['max'+name].disabled=!el[name].checked
   }
  }
  sync()
  el.target.onchange=()=>{stop();el.targetFace.innerHTML=choices(el.target.value)}
  f.oninput=()=>{sync();f.dataset.changed='1';$('formerr').textContent=''}
  for(const b of qa('[data-cylinder]',f))b.onclick=()=>{
   const field=b.dataset.cylinder,key=field==='face'?c.id:el.target.value
   stop();endSpread();isolate(key,true)
   $('bottom').innerHTML=`<div class="pill" id="mateHint">${I('link')}Silindirik yüz seç${btn('mate-stop','close','','','Seçimi bitir')}</div>`
   view.onMateFace=(id,point,owner,source)=>{
    if(waiting||!f.isConnected||owner!==key)return
    const hit=cylinders(key).find(x=>x.face===(source||id))
    if(!hit)return showError('Silindirik yüzü seçin.')
    el[field].value=hit.face;f.dataset.changed='1';$('formerr').textContent='';stop()
   }
  }
  f.onsubmit=async e=>{
   e.preventDefault()
   const v=values(f),a=cylinders(c.id).find(x=>x.face===+v.face),b=cylinders(v.target).find(x=>x.face===+v.targetFace)
   if(!a||!b)return showError('Her parçadan bir silindirik yüz seçin.')
   const p=clone(project),part=p.model.components.find(x=>x.id===c.id)
   const mate={target:v.target,mode:v.kind,face:a.face,targetFace:b.face,radius:a.radius,targetRadius:b.radius,
    offset:v.offset,spin:v.spin,flip:v.flip,locked:v.locked}
   if(v.kind==='screw')mate.pitch=v.pitch
   for(const k of ['angleLimit','distanceLimit'])if(v[k])mate[k]=[v['min'+k],v['max'+k]]
   part.fixed=false;part.mate=link(mate,c.id,v.repair)
   await apply(p,c.id,true)
  }
  return true
 }

 // Geometric references are always expressed in component-local coordinates.
 const modes8={quick:'Hızlı bağla',center:'Profil merkezleme',tangent:'Teğet · silindir ve düzlem',
  width:'Genişlik',symmetry:'Simetri',path:'Yol',slot:'Yuva ve pim',cam:'Dairesel kam ve takipçi',
  port:'Referans yayımla',magnet:'Manyetik bağlantı'}
 const point=(p)=>p.map(nice).join(' / ')
 const dist=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]))
 const dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0)
 
 const fresh=(id,face)=>plane(id,face)||cylinders(id).find(r=>r.face===+face)
 const fullCylinder=c=>c.closed&&!c.internal
 const socket=c=>c.half&&c.internal
 const cylinderLabel=c=>'Yüz '+c.face+' · Ø'+nice(c.radius*2)+' · '+point(c.localCenter)
 function anchor(ref){
  return ref.localNormal?{type:'plane',center:ref.localCenter,axis:ref.localNormal}:
    {type:'cylinder',center:ref.localCenter,axis:ref.localAxis,radius:ref.radius,internal:ref.internal}
 }
 function link(m,a,repair){
  if(repair){
   m.anchors={}
   for(const k of ['face','endFace','targetFace','targetEnd']){
    if(!m[k])continue
    const ref=fresh(k.startsWith('target')?m.target:a,m[k])
    if(!ref)throw Error('Yüz listesi değişti. İlişkiyi yeniden seçin.')
    m.anchors[k]=anchor(ref)
   }
  }
  return m
 }
 function portFace(c){
  if(!c.port)return
  const wanted=c.port.anchor
  const opts=[...localPlanes(c.id),...cylinders(c.id)].filter(f=>{
   const a=anchor(f)
   return a.type===wanted.type&&dist(a.center,wanted.center)<1e-5&&dist(a.axis,wanted.axis)<1e-5&&
    (a.type==='plane'||(Math.abs(wanted.radius-a.radius)<1e-5&&a.internal===wanted.internal))
  })
  return opts.length===1?opts[0]:undefined
 }
 function guidePanel(c){
  const m=c.mate
  if(!m||m.suppressed||!Object.hasOwn(modes8,m.mode)||m.mode==='center')return false
  const target=components().find(x=>x.id===m.target)
  const labels={travel:['İlerleme','mm'],offset:[m.mode==='symmetry'?'Düzlem konumu':'Ofset','mm'],spin:['Dönüş','°'],
   u:['Yatay U','mm'],v:['Dikey V','mm'],angle:['Teğet yönü','°'],rail:['Kılavuz konumu','mm']}
  const editable=Object.keys(labels).filter(k=>k in m&&!(m.mode==='width'&&k==='offset'))
  $('right').innerHTML=rightTitle('link',modes8[m.mode],c.name)+'<form id="editor" class="pane mate-form">'+
    kv('Referans',esc(target?.name||''))+'<div class="fields">'+fields(editable.map(k=>[k,labels[k][0],m[k],labels[k][1]]))+'</div>'+
    errorBox+'<div class="actions">'+btn('mate-guide','edit','Düzenle','secondary')+confirmBtn()+'</div>'+
    '<div class="mate-row">'+btn('mate-free','back','İlişkiyi kaldır')+btn('asm-suppress','link','Bastır')+'</div></form>'
  const f=$('editor')
  f.oninput=()=>{f.dataset.changed='1';$('formerr').textContent=''}
  f.onsubmit=async e=>{
   e.preventDefault()
   const p=clone(project)
   Object.assign(p.model.components.find(x=>x.id===c.id).mate,values(f))
   await apply(p,c.id,false)
  }
  return true
 }
 function fastPairs(a,b,magnet=false){
  const pairs=[]
  const add=(s,t)=>{
   if(!s||!t||!!s.localNormal!==!!t.localNormal)return
   const cyl=!s.localNormal
   if(cyl&&(!s.closed||!t.closed||s.internal===t.internal||
      (s.internal?s.radius<t.radius-1e-5:t.radius<s.radius-1e-5)))return
   const d=dist(s.origin||s.center,t.origin||t.center)
   const score=cyl?Math.abs(s.radius-t.radius)*20+d+20*(1-Math.abs(dot(s.axis,t.axis))):
     d+100*(1+dot(s.normal,t.normal))
   const desc=(cyl?'Eşmerkezli · Ø'+nice(2*s.radius)+' / Ø'+nice(2*t.radius):'Merkezle')+
    ' · '+s.face+' → '+t.face+' · '+nice(d)+' mm'
   pairs.push({s,t,cyl,score,d,desc})
  }
  if(magnet)add(portFace(a),portFace(b))
  else{
   // Bound the number of candidate pairs for imported components.
   const rings=cylinders(b.id).filter(c=>c.closed).slice(0,100),flat=localPlanes(b.id).slice(0,100)
   for(const s of cylinders(a.id).filter(c=>c.closed).slice(0,100))for(const t of rings)add(s,t)
   for(const s of localPlanes(a.id).slice(0,100))for(const t of flat)add(s,t)
  }
  return pairs.sort((a,b)=>(b.cyl-a.cyl)||a.score-b.score).slice(0,120)
 }
 function guide(start){
  const rows=components()
  const permitted=rows.filter(r=>!r.fixed&&!Groups7.constrained(r.id)&&r.mate?.mode!=='set')
  const selection=chosenPart()
  const previous=selection.mate
  const kind=start||(!previous?.suppressed&&Object.hasOwn(modes8,previous?.mode)?previous.mode:'quick')
  if(kind!=='port'&&(!permitted.length||rows.length<2))return msg('İki bileşen ve en az bir hareketli parça gerekli.',true)
  reset()
  const names=(rs,chosen)=>rs.map(c=>option(c.id,c.name,chosen)).join('')
  const label=(name,text,inner,cl='')=>'<label class="field '+cl+'">'+text+'<select name="'+name+'" required>'+inner+'</select></label>'
  const check=(name,title,on)=>'<label class="check"><input type="checkbox" name="'+name+'" '+(on?'checked':'')+'>'+title+'</label>'
  modal('Montaj ilişkileri',`<form class="mate-form" id="guide8">
   <div class="g8-selects">${label('kind','İlişki',Object.entries(modes8).map(([k,t])=>option(k,t,kind)).join(''))}
    ${label('moving','Hareketli parça','')}${label('target','Referans parça','')}</div>
   <div class="g8-body"><div class="g8-view"><canvas></canvas><div id="g8Dims"></div></div>
    <div class="g8-params"><div id="g8Controls" class="fields"></div><p class="detail" id="g8Note"></p></div></div>
   <div class="err"></div>
   <div class="actions">${btn('close','close','Vazgeç')}<button id="g8Try" type="button" class="secondary">Önizle</button>${confirmBtn('Uygula')}</div>
  </form>`)
  const f=$('guide8'),el=f.elements,controls=$('g8Controls'),note=$('g8Note'),err=q('.err',f)
  const cad=new CadView(q('canvas',f))
  cad.setGrid(false)
  const closer=()=>{if(!f.isConnected||!$('modal').open){cad.destroy();$('modal').removeEventListener('close',closer)}}
  $('modal').addEventListener('close',closer)
  let serial=0,pairs=[],activeView=false
  function draw(data,fit){
   cad.setModel(data.model);cad.setMesh(data.mesh,fit)
   const clashes=data.mesh.clashes
   $('g8Dims').textContent=(activeView?'Önizleme':'Mevcut montaj')+' · '+
     (clashes.length?clashes.length+' çakışma · '+nice(clashes.reduce((a,r)=>a+r[2],0))+' mm³':'Çakışma yok')
   $('g8Dims').classList.toggle('g8Conflict',!!clashes.length)
  }
  draw({model:model(),mesh},true)
  const get=id=>rows.find(c=>c.id===id)
  function resetPreview(){
   serial++;err.textContent=''
   if(activeView){activeView=false;draw({model:model(),mesh},true)}
   cad.setFace(null)
  }
  function configure(resetSource=false,resetTarget=false){
   resetPreview()
   const k=el.kind.value
   if(resetSource){
    const source=k==='port'?rows:permitted
    const preferred=k==='port'?selection:source.find(r=>r.id===el.moving.value)||source.find(r=>r.id===selection.id)||source[0]
    el.moving.innerHTML=names(source,preferred?.id);resetTarget=true
   }
   const a=get(el.moving.value)
   if(resetTarget){
    const refs=rows.filter(r=>r!==a)
    const match=k==='magnet'?refs.filter(r=>fastPairs(a,r,true).length).sort((x,y)=>fastPairs(a,x,true)[0].d-fastPairs(a,y,true)[0].d)[0]:null
    el.target.innerHTML=names(refs,match?.id||a?.mate?.target)
   }
   const b=get(el.target.value)
   el.target.disabled=k==='port';el.target.closest('label').hidden=el.target.disabled
   el.moving.closest('label').firstChild.textContent=k==='port'?'Parça':'Hareketli parça'
   const submit=q('[type=submit]',f)
   submit.disabled=$('g8Try').disabled=false
   function unavailable(msg){submit.disabled=$('g8Try').disabled=true;controls.innerHTML='';note.textContent=msg}
   if(!a||(!b&&k!=='port'))return unavailable('İki parça ve en az bir hareketli bileşen seçin.')
   const m=a.mate?.mode===k&&a.mate.target===b?.id?a.mate:{}
   const numeric=(name,title,unit='mm',fallback=0)=>fields([[name,title,m[name]??fallback,unit]])
   const refs=(list,pick)=>list.map(x=>option(x.face,x.localNormal?nameOf(x):cylinderLabel(x),pick)).join('')
   const planes=(row,key,title)=>label(key,title,refs(localPlanes(row.id),m[key]),'full')
   const cylinders8=(row,key,title,filter)=>label(key,title,refs(cylinders(row.id).filter(filter),m[key]),'full')
   const offset=numeric('offset','Ofset'),spin=numeric('spin','Dönüş','°')
   const slide=numeric('u','Kaydır U')+numeric('v','Kaydır V')
   const axis=letters=>label('axis',k==='symmetry'?'Düzlem normali':'İlerleme yönü',Array.from(letters,x=>option(x,x,m.axis)).join(''))
   let html='',help=''
   if(k==='port'){
    html=label('face','Bağlantı yüzü',option('0','Referansı kaldır',null)+refs([...localPlanes(a.id),...cylinders(a.id).filter(c=>c.closed)],portFace(a)?.face),'full')
    help='Seçilen yüz bu montajın içinde saklanır. Karşı parçaya da bir bağlantı yüzü ver, sonra Manyetik bağlantı seç.'
   }else if(k==='quick'||k==='magnet'){
    pairs=fastPairs(a,b,k==='magnet')
    if(!pairs.length)return unavailable(k==='magnet'?'İki parçaya uygun düzlem veya pim ve delik referansı yayımla.':'Uygun çapta pim ve delik ya da düz yüz çifti bulunamadı.')
    html=label('pair','Hareketli → referans · merkez uzaklığı',pairs.map((p,i)=>option(i,p.desc,0)).join(''),'full')+offset+spin
    if(k==='magnet')html+=numeric('range','Yakalama mesafesi','mm',10)
    help=k==='magnet'?'En yakın uyumlu bağlantı referansı önerilir. Belirtilen mesafe içindeyse Uygula ile bağlanır.':'Önce çapı uyan pim ve delikler, sonra karşılıklı düz yüzler önerilir. İlk 100 yüz taranır. Çakışmayı önizle.'
   }else if(k==='center'||k==='width'){
    html=planes(a,'face','Hareketli yüz')+(k==='width'?planes(a,'endFace','Karşı yüz'):'')+planes(b,'targetFace','Referans yüz')+(k==='width'?planes(b,'targetEnd','Referans karşı yüz')+numeric('travel','Merkezden fark')+slide:offset)+spin
    help=k==='width'?'Hareketli parçanın dış ve açıklığın iç yüzlerini çift olarak seç. Merkezden fark sıfırsa iki orta düzlem çakışır.':'Yüzlerin yerel dış sınır kutusu merkezleri hizalanır. Normaller karşılıklı yerleşir.'
   }else if(k==='symmetry'){
    html=axis('XYZ')+numeric('offset','Düzlem konumu')
    help='Sınır kutusu merkezi dünya düzleminde yansıtılır. Yön simetrik döner. Parçanın kendi geometrisi değişmez.'
   }else if(k==='path'){
    html='<label class="field full">Yol noktaları · X Y Z (mm)<textarea name="points" rows="4" required>'+esc((m.path||[[0,0,0],[40,0,0],[40,30,0]]).map(p=>p.join(' ')).join('\n'))+'</textarea></label>'+
     numeric('travel','Yol mesafesi')+offset+spin+check('flip','X yönü yolu izle',m.flip)
    help='Referans parçanın yerel koordinatlarında her satıra bir nokta gir. Parça orijini bu kırık çizgiyi izler. Ofset yerel Z yönündedir.'
   }else{
    html=cylinders8(a,'face','Hareketli dış silindir',fullCylinder)
    if(k==='tangent'){
     html+=planes(b,'targetFace','Teğet düzlem')+slide+numeric('angle','Eksen yönü','°')+spin+offset
     help='Silindir ekseni düzlemdeki U yönünden döner. Sıfır ofset silindiri sonsuz referans düzlemine teğet yerleştirir.'
    }else if(k==='slot'){
     html+=cylinders8(b,'targetFace','Yuva başlangıcı',socket)+cylinders8(b,'targetEnd','Yuva sonu',socket)+numeric('travel','İlerleme')+offset+spin+check('flip','Pimi ters çevir',m.flip)
     help='İki yarım daire, ortak iki düz yanak ve kapalı silindirik pim seç. Mesafe ilk yayın merkezinden başlar.'
    }else{
     html+=cylinders8(b,'targetFace','Dairesel kam',fullCylinder)+axis('XY')+numeric('rail','Sabit koordinat')+offset+spin+check('flip','Ters taraf',m.flip)
     help='Kam dünya Z eksenine paralel olmalı. Takipçi X yönündeyken sabit koordinat Y’dir. Eksantrik kamı sürmek için Hareket etüdü’nü aç.'
    }
   }
   if(k!=='port'&&k!=='symmetry'&&k!=='path')html+='<div class="full">'+check('repair','Aynı yüzü otomatik bul',m.anchors||!m.mode)+'</div>'
   controls.innerHTML=html;note.textContent=help
   if(k==='port'&&!a.port&&el.face.options.length>1)el.face.selectedIndex=1
   if(k==='width'||k==='slot'){
    for(const [key,end] of k==='width'?[['face','endFace'],['targetFace','targetEnd']]:[['targetFace','targetEnd']]){
     if(m.mode)continue
     const id=key==='face'?a.id:b.id,ref=fresh(id,el[key].value)
     if(!ref)continue
     const other=Array.from(el[end].options).find(o=>{
      const second=fresh(id,o.value);return second&&o.value!==el[key].value&&
      (k==='slot'?Math.abs(ref.radius-second.radius)<1e-6:dot(ref.normal,second.normal)<-.999999)
     })
     if(other)el[end].value=other.value
    }
   }
   const empty=qa('select',controls).find(node=>!node.value)
   if(empty)return unavailable(k==='slot'?'Bir parçada tam dış silindir, diğerinde iki yarım silindirli yuva seç.':'Parçalardan birinde istenen türde yüz bulunamadı.')
   for(const select of qa('select',controls))select.onchange=()=>{
    if(select.name==='pair')cad.setFace(pairs[+select.value].t.id)
    else cad.setFace(plane(select.name.startsWith('target')?b?.id:a.id,select.value)?.id)
   }
  }
  function result(){
   const v=values(f),p=clone(project),moving=p.model.components.find(r=>r.id===v.moving)
   if(v.kind==='port'){
    if(+v.face)moving.port={face:+v.face,anchor:anchor(fresh(v.moving,+v.face))}
    else delete moving.port
    return p
   }
   const mate={mode:v.kind,target:v.target,offset:v.offset??0}
   for(const k of ['axis','spin','angle','u','v','travel','flip','rail'])if(k in v)mate[k]=v[k]
   for(const k of ['face','targetFace','endFace','targetEnd'])if(k in v)mate[k]=+v[k]
   if(v.kind==='path'){
    mate.path=v.points.trim().split(/\n/).map(line=>{
     const point=line.trim().split(/[\s;]+/).map(n=>Number(n.replace(',','.')))
     if(point.length!==3||!point.every(Number.isFinite))throw Error('Her satırda X Y Z değerlerini boşlukla ayırın.')
     return point
    })
   }
   if(v.kind==='quick'||v.kind==='magnet'){
    const pair=pairs[+v.pair]
    if(v.kind==='magnet'&&pair.d>v.range)throw Error('Referanslar yakalama mesafesinin dışında.')
    Object.assign(mate,{mode:pair.cyl?'cylinder':'center',face:pair.s.face,targetFace:pair.t.face})
    if(pair.cyl)Object.assign(mate,{radius:pair.s.radius,targetRadius:pair.t.radius,flip:dot(pair.s.axis,pair.t.axis)<0})
   }
   if(mate.mode==='center')Object.assign(mate,{normal:plane(v.moving,mate.face).localNormal,targetNormal:plane(v.target,mate.targetFace).localNormal})
   if(v.repair)link(mate,v.moving,true)
   if(moving.mate?.mode==='set')throw Error('Önce bileşenin mevcut yüz ilişkilerini düzenle veya kaldır.')
   moving.mate=mate
   return p
  }
  async function solve(save){
   if(!f.reportValidity()||f.dataset.busy)return
   const id=++serial;f.dataset.busy='1';f.inert=true;err.textContent='Hesaplanıyor…'
   try{
    const p=result(),data=await api('mesh',{model:p.model})
    if(!f.isConnected||!$('modal').open||id!==serial)return
    if(save){
     const key=el.moving.value
     if(await apply(p,key,true,'edit',true,data))$('modal').close()
    }else{activeView=true;draw(data,true);err.textContent=''}
   }catch(e){err.textContent=errorText(e)}
   finally{delete f.dataset.busy;f.inert=false}
  }
  f.oninput=resetPreview
  el.kind.onchange=()=>configure(true)
  el.moving.onchange=()=>configure(false,true)
  el.target.onchange=()=>configure()
  f.onsubmit=e=>{e.preventDefault();solve(true)}
  $('g8Try').onclick=()=>solve(false)
  configure(true)
 }

 function panel(c){
  if(!editing&&guidePanel(c))return true
  if(editing==='cylinder'||(!editing&&!c.mate?.suppressed&&['cylinder','screw'].includes(c.mate?.mode)))return cylinderPanel(c)

  if(!editing&&window.AssemblyTools?.render(c))return true
  if(!editing&&!isFace(c))return false
  const m=isFace(c)?c.mate:{},references=components().filter(x=>x.id!==c.id)
  const target=c.mate?.target||references[0].id
  $('right').innerHTML=rightTitle('link','Yüz ilişkisi',c.name)+
   `<form class="pane mate-form" id="editor">
    ${faceRow('face','Hareketli yüz',c.id,m.face,'a')}
    <label class="field">Referans parça<select name="target">${references.map(x=>option(x.id,x.name,target)).join('')}</select></label>
    ${faceRow('targetFace','Referans yüz',target,m.targetFace,'b')}
    <label class="field">İlişki<select name="kind">${Object.entries(kinds).map(([k,v])=>option(k,v,m.mode)).join('')}</select></label>
    <div class="fields">${fields([['offset','Ofset',m.offset??0],['spin','Dönüş',m.spin??0,'°'],
     ['u','Yatay U',m.u??0],['v','Dikey V',m.v??0],['angle','Eğim',m.angle??45,'°']])}</div>
    <label class="check"><input type="checkbox" name="repair" ${m.anchors?'checked':''}>Aynı yüzü otomatik bul</label>
    ${errorBox}<div class="actions">${btn('mate-cancel','close','','','Vazgeç')}${confirmBtn()}</div>
    ${isFace(c)?'<div class="mate-row">'+btn('asm-suppress','link','İlişkiyi bastır')+btn('mate-free','back','İlişkiyi kaldır')+'</div>':''}
   </form>`
  const f=$('editor'),el=f.elements
  const angle=()=>{el.angle.disabled=el.kind.value!=='angle';el.angle.closest('label').hidden=el.angle.disabled
   for(const field of [el.u,el.v]){field.disabled=el.kind.value==='center';field.closest('label').hidden=field.disabled}
  }
  el.kind.onchange=angle;angle()
  el.target.onchange=()=>{stop();el.targetFace.innerHTML=options(el.target.value)}
  el.face.onchange=()=>{stop();view.setFace(plane(c.id,el.face.value)?.id)}
  el.targetFace.onchange=()=>{stop();view.setFace(plane(el.target.value,el.targetFace.value)?.id)}
  f.oninput=()=>{f.dataset.changed='1';$('formerr').textContent=''}
  f.onsubmit=async e=>{
   e.preventDefault()
   const v=values(f),a=plane(c.id,v.face),b=plane(v.target,v.targetFace)
   if(!a||!b)return showError('Her iki parçadan da birer düz yüz seç.')
   const p=clone(project),part=p.model.components.find(x=>x.id===c.id)
   part.fixed=false
   part.mate={target:v.target,mode:v.kind,face:a.face,targetFace:b.face,normal:a.localNormal,
    targetNormal:b.localNormal,offset:v.offset,u:v.u,v:v.v,spin:v.spin}
   if(v.kind==='angle')part.mate.angle=v.angle
   link(part.mate,c.id,v.repair)
   await apply(p,c.id,true)
  }
  if(editing)pick()
  return true
 }
 async function release(){
  const p=clone(project),c=p.model.components.find(x=>x.id===selected),world=pose(selected)
  c.mate=null;c.position=world.position.slice();c.rotation=world.rotation.slice();c.fixed=false
  return apply(p,selected,true)
 }
 function pattern(){
  select(selected)
  const group=Groups7.owner(selected)
  return AssemblyTools.pattern(group?.pattern?group:null)
 }
 function command(a){
  if(mode!=='assembly')return
  if(a==='mate-stop')return stop()
  if(Groups7.constrained(selected)&&['mate-faces','mate-cylinders','mate-free','mate-fix'].includes(a))
   return showError('Bu parça rijit alt montaja bağlı. Önce esnek modu seçin.')
  if(a==='mate-cancel')return select(selected)
  if(a==='mate-free')return release()
  if(a==='mate-fix'&&!chosenPart().fixed)return AssemblyTools.command('asm-fixed')
  if(a.startsWith('mate-pick-'))return pick(a.at(-1))
  if(a.startsWith('mate-normal-')){
   const el=$('editor').elements
   const p=a.endsWith('-a')?plane(selected,el.face.value):plane(el.target.value,el.targetFace.value)
   if(!p)return showError('Önce bir yüz seç.')
   stop();view.setFace(p.id);view.faceNormal(p)
   $('viewName').innerHTML=I('plane')+'Dik bakış'+I('down')
   return
  }
  if($('editor')?.dataset.changed)return showError('Önce değişiklikleri uygula veya Esc ile vazgeç.')
  if(a==='mate-fast')return guide('quick')
  if(a==='mate-guide')return guide()
  if(a==='mate-port')return guide('port')
  if(a==='mate-pattern')return pattern()
  if(a==='mate-cylinders'){
   const capable=components().filter(x=>cylinders(x.id).length)
   const c=capable.find(x=>x.id===selected&&!x.fixed&&!Groups7.constrained(x.id))||capable.find(x=>!x.fixed&&!Groups7.constrained(x.id))
   if(c?.mate?.mode==='set')return Mate26.open()
   if(capable.length<2||!c)return msg('İki silindirik parça ve en az bir hareketli bileşen gerekli.')
   resetTool();selected=c.id;editing='cylinder';render();$('right').scrollTop=0
   return
  }
  if(a==='mate-faces'){
   const c=chosenPart().fixed?components().find(x=>!x.fixed&&!Groups7.constrained(x.id)):chosenPart()
   if(c?.mate?.mode==='set')return Mate26.open()
   if(!c||components().length<2)return msg('En az iki parça ve bir hareketli parça gerekli.')
   resetTool();selected=c.id;editing=true;render()
  }
 }
 return {tools,render:panel,command,reset}
})()
