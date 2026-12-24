/* An isolated surface document. Only a checked solid can enter the part tree. */
;(()=>{
'use strict'
const names={face:'Yüzden',mid:'Orta yüzey',plane:'Düzlem',extrude:'Ekstrüzyon',revolve:'Dönel',
             sweep:'Süpürme',loft:'Loft',ruled:'Kurallı',fill:'Dolgu'}
const presets={circle:'Daire',rect:'Dikdörtgen',ellipse:'Elips',line:'Çizgi'}
const solidNames={surface:'Yüzey',thicken:'Kalınlaştır',solid:'Uçları kapat'}
const vector=p=>p.map(x=>nice(x)).join(' / ')
const round=x=>+x.toFixed(5)
const section=(type='circle',size=12,x=0,y=0,angle=0)=>({type,r:size,rx:size,ry:round(size*.65),w:size*2,h:size*1.4,x,y,angle})
const readsFace=k=>k==='face'||k==='mid'
function open(){
 if(waiting)return
 if(draft||edgeTool||$('editor')?.dataset.changed)return showError('Önce mevcut işlemi onayla veya Esc ile vazgeç.')
 const plane=getPlane(),surfaces=mesh.planes||[],current=plane?.source||plane?.id
 const ids=[...new Set(mesh.faceSources||surfaces.map(s=>s.id))].sort((a,b)=>a-b)
 const first=surfaces.find(p=>p.id===current)||[...surfaces].sort((a,b)=>b.area-a.area)[0]
 const parallel=p=>surfaces.filter(other=>p&&other.id!==p.id&&Math.abs(dot3(other.normal,p.normal))>.999999999&&
  Math.abs(dot3(minus3(other.origin,p.origin),p.normal))>1e-6)
 const canMid=surfaces.some(p=>parallel(p).length)
 const midFace=parallel(first).length?first:surfaces.find(p=>parallel(p).length)
 const source=ids.includes(current)?current:first?.id||ids[0]
 const specs={
  face:{face:source,removeHoles:false},
  mid:{face:midFace?.id,otherFace:parallel(midFace)[0]?.id,removeHoles:false},
  plane:{profile:section('rect',28)},
  extrude:{profile:section('circle',16),length:37},
  revolve:{profile:section('line',23,22,0,73),angle:275},
  sweep:{profile:section('circle',5),path:[[0,0,0],[0,0,32],[30,0,48],[30,28,48]]},
  loft:{profile:section('circle',23),middle:section('circle',15,7,0),top:section('circle',19,3,5),length:56,third:true},
  ruled:{profile:section('line',30),top:section('line',27,4,0,70),length:42},
  fill:{path:[[-25,-18,0],[25,-18,19],[25,18,0],[-25,18,19]]}
 }
 for(const [kind,s] of Object.entries(specs))Object.assign(s,{kind,result:'surface',thickness:1.5,offset:0,z:0,local:!!plane})
 let data=specs[current&&ids.includes(current)?'face':'loft']
 let response=null,token=0,timer=null,closed=false,inFlight=false,queued=false,bounds
 const validNames=Object.entries(names).filter(([k])=>k==='face'?ids.length:k==='mid'?canMid:true)
 modal('Yüzey modelleme','<div id="sfStudio"><div id="sfTabs">'+validNames.map(([k,name])=>
  '<button type="button" data-kind="'+k+'">'+name+'</button>').join('')+'</div>'+
  '<div class="sf-main"><div class="sf-preview"><canvas id="sfCanvas"></canvas>'+
  '<div class="sf-viewtools"><button type="button" title="İzometrik" id="sfIso">'+I('cube')+'</button>'+
  '<button type="button" title="Ekrana sığdır" id="sfFit">'+I('fit')+'</button>'+
  '<button type="button" title="Tel kafes" id="sfWire">'+I('wire')+'</button></div>'+
  '<span id="sfLabel" aria-live="polite"></span><div id="sfMeta"></div></div>'+
  '<form id="sfInputs" autocomplete="off"></form></div>'+
  '<div class="err" id="sfError" role="alert"></div><div class="sf-output">'+
  '<select id="sfFormat" aria-label="Dosya biçimi"><option value="step">STEP</option><option value="iges">IGES</option><option value="brep">BREP</option></select>'+
  '<button type="button" id="sfSave" class="secondary" disabled>'+I('out')+'Dışa aktar</button>'+
  '<span class="grow"></span>'+btn('close','close','Kapat')+
  '<button type="button" id="sfSolid" class="primary" disabled>'+I('cube')+'Parça olarak aç</button></div></div>')
 const dlg=$('modal'),form=$('sfInputs'),error=$('sfError'),label=$('sfLabel'),preview=new CadView($('sfCanvas'))
 preview.setGrid(false)
 $('sfIso').onclick=()=>preview.setView('iso')
 $('sfFit').onclick=()=>preview.setView('fit')
 $('sfWire').onclick=()=>{
  preview.setWire(!preview.wire)
  $('sfWire').classList.toggle('sf-selected',preview.wire)
 }
 dlg.addEventListener('close',()=>{closed=true;clearTimeout(timer);preview.destroy()},{once:true})
 const get=path=>path.split('.').reduce((obj,key)=>obj[key],data)
 function set(path,value){
  const keys=path.split('.'),last=keys.pop()
  keys.reduce((obj,key)=>obj[key],data)[last]=value
 }
 function num(key,text,unit='mm',full=false){
  return fields([[key,text,get(key),unit,full?'full':'']])
 }
 function menu(key,text,options,full=false){
  return '<label class="field'+(full?' full':'')+'">'+text+'<select name="'+key+'">'+
   Object.entries(options).map(([k,name])=>'<option value="'+esc(k)+'" '+(String(get(key))===k?'selected':'')+'>'+esc(name)+'</option>').join('')+'</select></label>'
 }
 const check=(key,text,on=get(key))=>'<label class="sf-check full"><input type="checkbox" name="'+key+'" '+(on?'checked':'')+'>'+esc(text)+'</label>'
 const group=(title,items)=>'<fieldset><legend>'+esc(title)+'</legend><div class="fields">'+items+'</div></fieldset>'
 function profile(key,title){
  const p=get(key),type=p.type,prefix=key+'.'
  const options={...presets}
  if(data.kind==='plane')delete options.line
  let h=menu(prefix+'type','Kesit',options,true)
  if(type==='circle')h+=num(prefix+'r','Yarıçap','mm',true)
  if(type==='rect')h+=num(prefix+'w','En')+num(prefix+'h','Boy')
  if(type==='ellipse')h+=num(prefix+'rx','X yarıçapı')+num(prefix+'ry','Y yarıçapı')
  if(type==='line')h+=num(prefix+'w','Uzunluk')
  if(type!=='circle')h+=num(prefix+'angle','Açı','°',type!=='line')
  h+=num(prefix+'x','Merkez X')+num(prefix+'y',data.kind==='revolve'?'Merkez Z':'Merkez Y')
  return group(title,h)
 }
 function nodes(){
  const min=data.kind==='fill'?3:2,max=data.kind==='fill'?16:32
  const rows=data.path.map((p,i)=>'<div class="sf-xyz"><span>'+(i+1)+'</span>'+p.map((x,k)=>
   '<input type="number" required step="any" name="path.'+i+'.'+k+'" value="'+esc(x)+'" aria-label="'+(i+1)+'. nokta '+'XYZ'[k]+'">').join('')+
   '<button type="button" data-del="'+i+'" title="Noktayı sil" '+(data.path.length<=min?'disabled':'')+'>'+I('close')+'</button></div>').join('')
  return group((data.kind==='fill'?'Dolgu sınırı':'Süpürme yolu')+' · mm',
   '<div class="full"><div class="sf-xyz"><span></span><span>X</span><span>Y</span><span>Z</span></div>'+rows+
   '<button type="button" class="secondary" id="sfAdd" '+(data.path.length>=max?'disabled':'')+'>'+I('plus')+'Nokta ekle</button></div>')
 }
 function draw(){
  const kind=data.kind
  for(const b of qa('[data-kind]',$('sfTabs')))b.classList.toggle('sf-selected',b.dataset.kind===kind)
  const final={...solidNames}
  if(!['extrude','loft','sweep','revolve'].includes(kind)||data.profile.type==='line')delete final.solid
  if(!final[data.result])data.result='surface'
  let body=menu('result','Sonuç',final,data.result!=='thicken')
  if(data.result==='thicken')body+=num('thickness','Kalınlık')
  if(data.result!=='solid')body+=num('offset','Yüzey ofseti','mm',readsFace(kind))
  if(!readsFace(kind)){
   body+=num('z','Başlangıç Z','mm',data.result==='solid')
   if(plane)body+=check('local','Seçili düzlem · '+planeName(plane))
  }
  let html=group('İşlem',body)
  if(readsFace(kind)){
   const display=id=>{
    const p=surfaces.find(f=>f.id===id)
    return 'Yüz '+id+(p?' · '+nice(p.area)+' mm²':' · Eğri')
   }
   const choices=kind==='mid'?surfaces.filter(f=>parallel(f).length).map(f=>f.id):ids
   const source=surfaces.find(p=>p.id===data.face)
   let content=menu('face','Kaynak yüz',Object.fromEntries(choices.map(id=>[id,display(id)])),true)
   if(kind==='mid'){
    const allowed=parallel(source).map(f=>f.id)
    if(!allowed.includes(data.otherFace))data.otherFace=allowed[0]
    content+=menu('otherFace','Karşı yüz',Object.fromEntries(allowed.map(id=>[id,display(id)])),true)
   }
   if(source?.loops.length>1)content+=check('removeHoles','İç konturları kapat')
   else data.removeHoles=false
   html+=group('Parçadan al',content)
  }else{
   let controls=''
   if('length' in data)controls+=num('length','Yükseklik','mm',true)
   if(kind==='revolve')controls+=num('angle','Z ekseninde dönüş','°',true)
   if(kind==='loft')controls+=check('third','Ara kesit kullan')
   if(controls)html+=group('Ölçüler',controls)
   if(data.profile)html+=profile('profile',data.top?'Başlangıç kesiti':'Profil')
   if(data.third)html+=profile('middle','Ara kesit')
   if(data.top)html+=profile('top','Bitiş kesiti')
   if(data.path)html+=nodes()
  }
  if(data.result!=='solid'){
   let limit=check('cut','Kırpma düzlemi kullan',!!data.trim)
   if(data.trim)limit+=menu('trim.axis','Genel eksen',{x:'X',y:'Y',z:'Z'})+num('trim.value','Konum')+
    menu('trim.keep','Kalacak taraf',{positive:'Pozitif yön',negative:'Negatif yön'},true)
   html+=group('Kırp',limit)
  }
  form.innerHTML=html
 }
 function payload(){
  const spec=clone(data)
  if(spec.local&&plane)spec.plane=frameOf(plane)
  if(!spec.third)delete spec.middle
  delete spec.third;delete spec.local
  if(spec.result==='solid'){delete spec.trim;spec.offset=0}
  return {spec,...(readsFace(spec.kind)?{model:model()}:{})}
 }
 function lock(active){
  $('sfSolid').disabled=active||!response?.model
  $('sfSolid').title=response?.model?'Katıyı tasarım alanına taşı':'Önce kalınlaştır veya uçları kapat'
  $('sfSave').disabled=active||!response
 }
 async function refresh(){
  if(closed)return
  if(inFlight){queued=true;return}
  inFlight=true
  const rev=token
  try{
   const result=await api('surfacing',payload())
   if(closed||token!==rev)return
   response=result;bounds=result.mesh.bounds
   // The regular solid renderer removes back-facing triangles. A sheet has
   // two visible sides; keep reversed display triangles out of the CAD data.
   const surface=result.mesh
   preview.setMesh(result.solid?surface:{...surface,faces:surface.faces.concat(
    surface.faces.map(([a,b,c])=>[a,c,b]))})
   label.textContent=result.solid?'Katı':'Yüzey'
   $('sfMeta').textContent=result.faces+' yüz · '+nice(result.area)+' mm²'+(result.solid?' · '+nice(result.volume)+' mm³':'')
   lock(false)
  }catch(e){
   if(closed||token!==rev)return
   error.textContent=errorText(e);label.textContent='Önizleme geçersiz'
   preview.setMesh(null);$('sfMeta').textContent=''
  }finally{
   inFlight=false
   if(queued&&!closed){queued=false;clearTimeout(timer);timer=setTimeout(refresh,100)}
  }
 }
 function schedule(reset=false){
  token++;clearTimeout(timer);response=null;lock(true)
  if(reset)draw()
  error.textContent=''
  if(!form.checkValidity()){label.textContent='Ölçüleri kontrol et';return}
  label.textContent='Hesaplanıyor…'
  timer=setTimeout(refresh,reset?75:350)
 }
 $('sfTabs').onclick=e=>{
  const k=e.target.closest('button')?.dataset.kind
  if(!k||k===data.kind)return
  data=specs[k];bounds=null;form.scrollTop=0;preview.setMesh(null);preview.setView('iso')
  $('sfMeta').textContent='';schedule(true)
 }
 function trimDefault(axis){
  const k='xyz'.indexOf(axis)
  return bounds?round((bounds[0][k]+bounds[1][k])/2):0
 }
 form.onsubmit=e=>e.preventDefault()
 form.oninput=e=>{
  const input=e.target,key=input.name
  if(!key)return
  let value=input.type==='number'?input.valueAsNumber:input.type==='checkbox'?input.checked:input.value
  if(key==='face'||key==='otherFace')value=Number(value)
  if(key==='cut'){
   if(value){
    const ext=bounds?bounds[1].map((v,i)=>v-bounds[0][i]):[1,1,1]
    const axis='xyz'[ext.indexOf(Math.max(...ext))]
    data.trim={axis,value:trimDefault(axis),keep:'positive'}
   }else delete data.trim
  }else{
   set(key,value)
   if(key==='trim.axis')data.trim.value=trimDefault(value)
  }
  schedule(input.type!=='number')
 }
 form.onclick=e=>{
  const b=e.target.closest('button')
  if(!b)return
  if(b.id==='sfAdd'){
   const p=data.path.at(-1),prev=data.path.at(-2)
   data.path.push(Math.abs(p[0]-prev[0])>1e-6?[p[0],p[1]+20,p[2]]:[p[0]+20,p[1],p[2]])
  }else if('del' in b.dataset)data.path.splice(Number(b.dataset.del),1)
  else return
  schedule(true)
 }
 $('sfSave').onclick=async()=>{
  if(!response)return
  const fmt=$('sfFormat').value
  lock(true)
  try{const blob=await api('surfacing',{...payload(),fmt},true);download(blob,'-Yuzey.'+fmt)}
  catch(e){if(!closed)error.textContent=errorText(e)}
  finally{if(!closed)lock(false)}
 }
 $('sfSolid').onclick=async()=>{
  if(!response?.model)return
  lock(true)
  try{
   const p={name:componentSession?project.name:'Yüzeyden katı',model:response.model,cam:{...baseCam,op:'profile'}}
   if(await apply(p,'stock',true,'edit',true))dlg.close()
  }catch(e){error.textContent=errorText(e);lock(false)}
 }
 schedule(true)
}
window.Surfacing={open}
})()
