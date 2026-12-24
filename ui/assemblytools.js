/* Eksen · assembly tools */
window.AssemblyTools=(function(){
 'use strict'
 // Limit allocation per synchronous preview, not the number of components in a project.
 const batchSize=512
 function checkBatch(n,parts){
  if(!Number.isSafeInteger(n)||n<1||n>batchSize)throw Error('Bir kerede en fazla '+batchSize+' bileşen oluşturabilirsin.')
  const bytes=new TextEncoder().encode(JSON.stringify(parts)).length
  if(bytes*n>32*1024*1024)throw Error('Kopyalar proje boyutunu aşıyor. Daha az kopya seç veya parçayı sadeleştir.')
 }
 const pose=id=>mesh.components.find(p=>p.id===id)
 const option=(id,label,pick)=>`<option value="${esc(id)}" ${id===pick?'selected':''}>${esc(label)}</option>`
 const optionsFor=(rows,pick)=>rows.map(c=>option(c.id,c.name,pick)).join('')
 const xyz=(key,data,unit='mm')=>`<div class="axes">${fields(data.map((n,i)=>[key+i,'XYZ'[i],+n.toFixed(6),unit]))}</div>`
 const coords=(v,key)=>[0,1,2].map(i=>v[key+i])
 const filesAccept='.step,.stp,.eksen,.json'
 const actions=(title,extra='')=>`<div class="err" role="alert"></div><div class="actions">${btn('close','close','Vazgeç')}${extra}${confirmBtn(title)}</div>`
 function tools(){
  return btn('asm-components','cube','Bileşenler')+btn('asm-groups','assembly','Alt montaj')+btn('asm-visibility','eye','Görünürlük')+btn('asm-move','move','Taşı ve<br>döndür','','Taşı ve döndür')+btn('asm-relations','link','İlişkiler')+btn('asm-poses','play','Konum ve<br>hareket','','Konum ve hareket')+btn('asm-motion7','play','Hareket<br>etüdü','','Hareket etüdü')+btn('asm-guard','eye','Çarpışma<br>koruması',model().collisionGuard?'active':'','Çarpışma koruması')
 }
 function form(title,body,done){
  modal(title,`<form id="asmForm" class="mate-form">${body}</form>`)
  const f=$('asmForm')
  f.onsubmit=async e=>{
   e.preventDefault()
   if(waiting||f.dataset.running)return
   f.dataset.running='1'
   const submit=q('[type=submit]',f)
   submit.disabled=true
   try{
    const close=await done(values(f),f)
    if(close!==false&&f.isConnected)$('modal').close()
   }catch(e){q('.err',f).textContent=errorText(e)}
   finally{submit.disabled=false;delete f.dataset.running}
  }
  return f
 }
 async function commit(p,id=selected){
  return apply(p,id,true,'edit',true)
 }
 function preview(f,part){
  const canvas=q('canvas',f),cad=new CadView(canvas)
  cad.setGrid(false)
  const close=()=>{if(!f.isConnected||!$('modal').open){cad.destroy();$('modal').removeEventListener('close',close)}}
  $('modal').addEventListener('close',close)
  function show(data){
   cad.setModel(data.model)
   cad.setMesh(data.mesh)
   const [lo,hi]=data.mesh.bounds
   q('.asm-size',f).textContent=hi.map((x,i)=>nice(x-lo[i])).join(' × ')+' mm'
  }
  show(part)
  return show
 }
 const previewBox='<div class="asm-preview"><canvas></canvas><span class="asm-size"></span></div>'
 async function loadFile(file){
  if(!file?.size)throw Error('Dosya boş.')
  const name=cleanName(file.name.replace(/\.[^.]+$/,''))
  let p,data
  if(stepName(file)){
   const res=await Step45.request(file,{status:$('busy').lastChild})
   if(res.headers.get('Content-Type')?.includes('application/octet-stream')){
    await res.body?.cancel()
    throw Error('Tek katılı STEP seç. Büyük montajdan bir katı almak için Parça ekle → Dosyadan ekle yolunu kullan.')
   }
   data=await res.json()
   if(!res.ok)throw Error(data.error||'STEP dosyası okunamadı.')
   p={name,model:data.model}
  }else{
   if(file.size>32*1024**2)throw Error('Proje dosyası 32 MB sınırını aşıyor.')
   try{p=JSON.parse((await file.text()).replace(/^\uFEFF/,''))}
   catch{throw Error('Eksen dosyası okunamadı.')}
   if(!p?.model||![1,2,3,4,5,6,7,8].includes(p.version))throw Error('Geçerli bir .eksen dosyası seçin.')
  }
  if(p.model.components)throw Error('Montaj yerine tek parça seçin.')
  data??=await api('mesh',{model:p.model})
  const link=await Step45.capture(file)
  if(link)p.links9=[link]
  return {name:cleanName(p.name||name),...partCam(p,data.model),...data}
 }
 function chooseFiles(replace){
  const picker=document.createElement('input')
  picker.type='file';picker.accept=filesAccept;picker.multiple=!replace
  picker.onchange=async()=>{
   if(!picker.files.length||waiting||mode!=='assembly')return
   if(!replace&&picker.files.length>batchSize)return msg('Bir kerede en fazla '+batchSize+' dosya seçebilirsin.',true)
   busy(true)
   try{
    const list=[]
    for(const file of picker.files)list.push(await loadFile(file))
    importDialog(list,replace,Array.from(picker.files).some(Step45.large))
   }catch(e){msg(errorText(e),true)}
   finally{busy(false)}
  }
  picker.click()
 }
 function importDialog(list,replace,large=false){
  const source=chosenPart(),part=list[0]
  const [low,high]=mesh.bounds
  const span=Math.max(...list.map(x=>x.mesh.bounds[1][0]-x.mesh.bounds[0][0]))
  const x=high[0]+10-part.mesh.bounds[0][0]
  const header=list.length>1?`<label class="field">Önizleme<select name="inspect">${list.map((p,i)=>option(i,p.name,0)).join('')}</select></label>`:`<strong>${esc(part.name)}</strong>`
  const body=replace?kv('Değişecek parça',esc(source.name)):
   `<div class="fields">${fields([['copies','Set sayısı',1,''],['gap','X aralığı',Math.ceil(span+10)]])}</div><h3>İlk parçanın konumu</h3>${xyz('p',[x,(low[1]+high[1])/2,0])}`
  const notice=large?'<p>Büyük STEP kaynakları ZIP paketine eklenmez. Özgün dosyaları ayrı sakla.</p>':''
  const f=form(replace?'Bileşeni değiştir':'Bileşen yerleştir',header+previewBox+notice+body+actions(replace?'Değiştir':'Yerleştir'),async v=>{
   const p=clone(project),rows=p.model.components
   if(replace){
    const old=rows.find(c=>c.id===source.id)
    const item=makeComponent(part)
    delete old.source30
    delete old.links9
    Object.assign(old,item,{id:source.id,fixed:source.fixed,mate:source.mate,position:source.position,rotation:source.rotation})
    if(!item.density)delete old.density
    return commit(p)
   }
   if(v.copies*list.length>batchSize)throw Error('Tek yerleştirmede en fazla '+batchSize+' bileşen seçin.')
   checkBatch(v.copies,list.map(file=>file.model))
   let first=null
   const origin=coords(v,'p')
   for(let i=0;i<v.copies;i++)for(const file of list){
    const c=makeComponent(file)
    c.position=[origin[0]+(rows.length-components().length)*v.gap,origin[1],origin[2]]
    if(i)c.name=cleanName(c.name+' '+(i+1))
    first??=c.id;rows.push(c)
   }
   return commit(p,first)
  })
  const show=preview(f,part)
  if(f.elements.inspect)f.elements.inspect.onchange=e=>show(list[+e.target.value])
  if(!replace){
   const n=f.elements.copies
   n.min=1;n.max=Math.floor(batchSize/list.length);n.step=1
  }
 }
 async function exportDialog(){
  const c=chosenPart()
  let data
  busy(true)
  try{data=await api('mesh',{model:c.model})}finally{busy(false)}
  const f=form(c.name,previewBox+`<label class="field">Dosya biçimi<select name="fmt">
    <option value="eksen">Eksen · .eksen</option><option value="step">STEP · .step</option>
    <option value="fcstd">FreeCAD · .FCStd</option><option value="stl">STL · .stl</option></select></label>`+actions('Parçayı kaydet'),async v=>{
   const blob=v.fmt==='eksen'?new Blob([JSON.stringify({version:8,name:c.name,model:c.model,...partCam(c,c.model)})],{type:'application/json'}):await api('export',{model:c.model,fmt:v.fmt},true)
   const a=document.createElement('a');a.href=URL.createObjectURL(blob)
   a.download=cleanName(c.name)+'.'+(v.fmt==='fcstd'?'FCStd':v.fmt)
   a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  })
  preview(f,data)
 }
 function create(){
  const f=form('Montajda yeni parça',`<label class="field">Parça adı<input type="text" name="title" required maxlength="64" value="Yeni parça"></label>
   <label class="field">Gövde<select name="kind"><option value="rect">Plaka</option><option value="disc">Disk</option></select></label>
   <div class="fields">${fields([['w','Genişlik / çap',60],['h','Yükseklik',40],['t','Kalınlık',10],['r','Köşe yarıçapı',0]])}</div>
   <h3>Konum</h3>${xyz('p',[mesh.bounds[1][0]+40,0,0])}`+actions('Oluştur'),async v=>{
   const p=clone(project),model={stock:{type:v.kind,w:v.w,h:v.h,t:v.t,r:v.r||0},features:[]}
   const c=makeComponent({name:v.title,model})
   c.position=coords(v,'p');p.model.components.push(c)
   return commit(p,c.id)
  })
  f.elements.kind.onchange=()=>{for(const key of ['h','r']){
   const item=f.elements[key];item.disabled=f.elements.kind.value==='disc';item.closest('label').hidden=item.disabled
  }}
 }
 function copySet(source,list){
  const refs=[...new Set(source.mate.constraints.map(r=>r.target))]
  const names=refs.map(id=>components().find(c=>c.id===id)?.name)
  if(names.some(n=>!n))return showError('Kopyalamadan önce eksik yüz referanslarını onarın.')
  const body=kv('Kaynak',esc(source.name))+kv('Yüz ilişkileri',source.mate.constraints.length)+
   refs.map((id,i)=>'<label class="field">'+esc(names[i])+' için referans<select name="ref'+i+'">'+optionsFor(list,id)+'</select></label>').join('')+
   '<p class="detail">Her referans için eşleşen yüzlere sahip bir parça seçin. Aynı referansları korursanız kopya mevcut parçayla çakışabilir.</p>'
  form('İlişkileriyle kopyala',body+actions('Kopyala'),v=>{
   const ids=new Map(refs.map((id,i)=>[id,v['ref'+i]]))
   const p=clone(project),c=clone(source)
   c.mate=Groups7.remap(c.mate,ids)
   // Use the first reference's relative pose to seed the remaining free axes.
   const a=pose(source.id),b=pose(source.mate.target),t=pose(c.mate.target)
   const delta=compose(matrix(t.rotation),trans(matrix(b.rotation)))
   c.position=add(t.position,mul(delta,sub(a.position,b.position)))
   c.rotation=angles(compose(delta,matrix(a.rotation)))
   c.id=newId();c.fixed=false;c.name=cleanName(source.name+' kopya')
   p.model.components.push(c)
   return commit(p,c.id)
  })
 }
 function copyMated(){
  const source=chosenPart(),mate=source.mate
  if(!mate)return msg('Önce ilişkisi olan bir bileşen seçin.')
  const list=components().filter(c=>c.id!==source.id)
  if(mate.mode==='set')return copySet(source,list)
  form('İlişkisiyle kopyala',kv('Kaynak',esc(source.name))+`<div class="asm-check"><h3>Referans parçalar</h3>${list.map((c,i)=>`<label><input type="checkbox" name="target${i}" ${c.id===mate.target?'checked':''}>${esc(c.name)}</label>`).join('')}</div>
    <div class="fields">${fields([['offset',['gear','cardan','belt'].includes(mate.mode)?'Ek dönüş':mate.mode==='rigid'?'Referansa göre ek Z':'Ek eksenel ofset',0,['gear','cardan','belt'].includes(mate.mode)?'°':'mm','full']])}</div>`+actions('Kopyala'),async v=>{
   const targets=list.filter((_,i)=>v['target'+i])
   if(!targets.length)throw Error('En az bir referans parça seçin.')
   checkBatch(targets.length,source)
   const p=clone(project)
   for(const [i,row] of targets.entries()){
    const c=clone(source);c.id=newId();c.fixed=false;c.name=cleanName(c.name+' '+(i+2))
    c.mate.target=row.id
    if(mate.mode==='rigid')c.mate.position[2]+=v.offset
    else if(mate.mode==='width')c.mate.travel=(mate.travel??0)+v.offset
    else c.mate.offset=(mate.offset??0)+v.offset
    p.model.components.push(c)
   }
   return commit(p,p.model.components.at(-1).id)
  })
 }

 function mirror(){
  const c=chosenPart()
  form('Bileşeni aynala',kv('Kaynak',esc(c.name))+`<label class="field">Montaj düzlemi<select name="plane"><option>YZ</option><option>XZ</option><option>XY</option></select></label>
   <div class="fields">${fields([['offset','Düzlem ofseti',0,'mm','full']])}</div>
   <div class="asm-check"><label><input type="checkbox" name="hand" checked>Ters el kopyası</label></div>
   <p>Seçim kaldırılırsa yalnızca parça başlangıcının konumu aynalanır.</p>`+actions('Kopyala'),v=>{
   const p=clone(project),item=world(clone(c)),k=['YZ','XZ','XY'].indexOf(v.plane)
   item.id=newId();item.name=cleanName(c.name+' ayna');item.fixed=false;delete item.mate
   item.position[k]=2*v.offset-item.position[k]
   if(v.hand){
    // A world reflection and a local YZ reflection leave a proper rotation.
    item.rotation=angles(matrix(item.rotation).map((r,i)=>r.map((x,j)=>x*(i===k?-1:1)*(j===0?-1:1))))
    ;(item.model.finishing??=[]).push({type:'mirror',plane:'YZ',value:0,merge:false})
   }
   p.model.components.push(item)
   return commit(p,item.id)
  })
 }


 function cut(){
  const c=chosenPart(),rows=components(),center=pose(c.id).position,letters='XYZ'
  const f=form('Montajda kes',`<div class="asm-cut">
   ${previewBox}
   <div class="fields">
    <label class="field">Profil<select name="kind"><option value="circle">Delik</option><option value="polygon">Dikdörtgen</option><option value="revolve">Döndürerek kes</option></select></label>
    <label class="field">Kesme ekseni<select name="axis"><option>Z</option><option>X</option><option>Y</option></select></label>
    ${fields([['u','Merkez X',0],['v','Merkez Y',0],['d','Çap',8,'mm','full'],['w','Genişlik',12],['h','Yükseklik',8],
    ['inner','İç yarıçap',0],['outer','Dış yarıçap',5],['start','Başlangıç',center[2]-5],['depth','Uzunluk',10],['angle','Açı',360,'°']])}
   </div>
   <h3>Kesilecek parçalar</h3>
   <div class="asm-check">${rows.map((item,i)=>`<label><input type="checkbox" name="pick${i}" ${c.id===item.id?'checked':''}>${esc(item.name)}</label>`).join('')}</div>
   <p>Kesim, seçilen parçaların işlem geçmişine eklenir.</p>
   </div>`+actions('Kes','<button type="button" class="asm-show">Önizle</button>'),async v=>{
    const {p,data}=await compute(v)
    return apply(p,c.id,true,'edit',true,data)
   })
  const show=preview(f,{model:model(),mesh}),button=q('.asm-show',f),err=q('.err',f)
  const indices=()=>{const k=letters.indexOf(f.elements.axis.value);return [k,(k+1)%3,(k+2)%3]}
  const adjust=()=>{
   const [k,a,b]=indices()
   f.elements.start.closest('label').firstChild.textContent='Başlangıç '+letters[k]
   f.elements.start.value=+(center[k]-5).toFixed(6)
   for(const [key,j] of [['u',a],['v',b]]){
    const el=f.elements[key],label='Merkez '+letters[j]
    el.closest('label').firstChild.textContent=label;el.setAttribute('aria-label',label);el.value=+center[j].toFixed(6)
   }
   for(const [key,j] of [['w',a],['h',b]]){
    const el=f.elements[key],label=letters[j]+' boyu'
    el.closest('label').firstChild.textContent=label;el.setAttribute('aria-label',label)
   }
  }
  f.elements.axis.onchange=adjust;adjust()
  const toggle=()=>{
   for(const [key,kind] of Object.entries({w:'polygon',h:'polygon',d:'circle',inner:'revolve',outer:'revolve',start:'revolve',depth:'revolve',angle:'revolve'})){
    const el=f.elements[key]
    if(key!=='start')el.min=key==='inner'?0:.02
    if(key==='angle')el.max=360
    el.disabled=kind!==f.elements.kind.value
    el.closest('label').hidden=el.disabled
   }
  }
  f.elements.kind.onchange=toggle;toggle()
  async function compute(v){
   const [k,a,b]=indices(),origin=center.slice(),p=clone(project)
   origin[a]=v.u;origin[b]=v.v
   const revolving=v.kind==='revolve'
   if(revolving){
    if(v.outer<=v.inner)throw Error('Dış yarıçap iç yarıçaptan büyük olmalı.')
    origin[k]=v.start
   }
   const w=v.w/2,h=v.h/2
   const profile=revolving?{type:'polygon',points:[[v.inner,0],[v.outer,0],[v.outer,v.depth],[v.inner,v.depth]]}:v.kind==='circle'?{type:'circle',r:v.d/2}:{type:'polygon',points:[[-w,-h],[w,-h],[w,h],[-w,h]]}
   const targets=p.model.components.filter((_,i)=>v['pick'+i])
   if(!targets.length)throw Error('Kesilecek en az bir parça seçin.')
   for(const target of targets){
    const actual=pose(target.id),inv=trans(matrix(actual.rotation))
    const unit=i=>mul(inv,[0,1,2].map(j=>Number(i===j)))
    const plane={id:0,origin:mul(inv,sub(origin,actual.position)),u:unit(a),v:unit(b),normal:unit(k)}
    const op={mode:'cut',kind:'extrude',end:'both',plane,profile,length:1,z:0,finishCount:target.model.finishing?.length||0}
    if(revolving){
     plane.v=unit(k);plane.normal=unit(b).map(x=>-x)
     op.kind='revolve';op.angle=v.angle;op.axis='y';delete op.end
    }
    ;(target.model.operations??=[]).push(op)
   }
   const data=await api('mesh',{model:p.model})
   verifyPoses(data)
   return {p,data}
  }
  let revision=0
  f.addEventListener('input',()=>{revision++;err.textContent='';show({model:model(),mesh})})
  button.onclick=async()=>{
   if(!f.reportValidity()||f.dataset.running)return
   const current=revision
   button.disabled=true;err.textContent=''
   try{
    const {data}=await compute(values(f))
    if(f.isConnected&&current===revision&&$('modal').open)show(data)
   }catch(e){err.textContent=errorText(e)}
   finally{button.disabled=false}
  }
 }

 function verifyPoses(data){
   for(const next of data.mesh.components){
    const old=pose(next.id)
    if(Math.hypot(...sub(next.position,old.position))>1e-5||Math.hypot(...sub(matrix(next.rotation).flat(),matrix(old.rotation).flat()))>1e-5)
     throw Error('İşlem montajın konumunu değiştiriyor. Önce ilgili ilişkiyi bastırın.')
   }
 }
 function edgeFinish(){
  const refs=mesh.edgeRefs||[]
  const names=new Map(components().map(c=>[c.id,c.name]))
  const label=i=>names.get(refs[i][0])+' · #'+refs[i][1]
  const selectedIds=new Set()
  const f=form('Montaj pahı ve radyüsü',
   '<div class="asm-cut">'+previewBox+
   '<div class="fields"><label class="field">İşlem<select name="kind"><option value="chamfer">Eşit pah</option><option value="fillet">Radyüs</option></select></label>'+
   fields([['value','Ölçü',1]])+'</div>'+
   '<label class="field">Kenarlar<select id="asmEdge8"><option value="">Modelden veya listeden seç</option>'+
   refs.map((r,i)=>r?option(i,label(i)):'').join('')+'</select></label><div id="asmPicked8"></div>'+
   '<p class="detail">Seçtiğin kenarlar ait oldukları parçanın işlem geçmişine eklenir.</p></div>'+
   actions('Uygula','<button type="button" class="asm-show">Önizle</button>'),async()=>{
     const {p,data}=await compute()
     return apply(p,selected,true,'edit',true,data)
   })
  const view=new CadView(q('canvas',f)),button=q('.asm-show',f),error=q('.err',f),submit=q('[type=submit]',f)
  f.elements.value.min=.001
  view.setGrid(false)
  view.setModel(model())
  view.setMesh(mesh,true)
  const close=()=>{if(!f.isConnected||!$('modal').open){view.destroy();$('modal').removeEventListener('close',close)}}
  $('modal').addEventListener('close',close)
  let previewing=false,serial=0
  function toggle(n){
   if(!refs[n-1])return
   if(selectedIds.has(n))selectedIds.delete(n)
   else selectedIds.add(n)
   refresh()
  }
  function refresh(){
   serial++
   error.textContent=''
   if(previewing){previewing=false;view.setModel(model());view.setMesh(mesh,false)}
   view.onEdge=toggle;view.setEdges([...selectedIds])
   button.textContent='Önizle'
   submit.disabled=button.disabled=!selectedIds.size
   q('.asm-size',f).textContent=selectedIds.size+' kenar'
   $('asmPicked8').innerHTML=[...selectedIds].map(n=>'<button type="button" data-edge="'+n+'">'+esc(label(n-1))+' ×</button>').join('')
  }
  $('asmPicked8').onclick=e=>toggle(+e.target.dataset.edge)
  $('asmEdge8').onchange=e=>{
   if(e.target.value!=='')toggle(Number(e.target.value)+1)
   e.target.value=''
  }
  f.oninput=refresh
  refresh()
  async function compute(){
   const p=clone(project),v=values(f)
   if(!selectedIds.size)throw Error('En az bir kenar seçin.')
   for(const row of p.model.components){
    const picked=[...selectedIds].map(n=>refs[n-1]).filter(r=>r[0]===row.id)
    if(!picked.length)continue
    const finish={type:v.kind,value:v.value,edges:picked.map(r=>r[1]),keys:picked.map(r=>r[2])}
    ;(row.model.finishing??=[]).push(finish)
   }
   const data=await api('mesh',{model:p.model})
   verifyPoses(data)
   return {p,data}
  }
  button.onclick=async()=>{
   if(previewing)return refresh()
   if(!f.reportValidity())return
   const token=++serial
   button.disabled=true
   try{
    const {data}=await compute()
    if(token!==serial||!f.isConnected||!$('modal').open)return
    previewing=true
    view.onEdge=null;view.setEdges([]);view.setModel(data.model);view.setMesh(data.mesh,false)
    button.textContent='Seçime dön'
    error.textContent=''
   }catch(e){if(token===serial)error.textContent=errorText(e)}
   finally{if(token===serial)button.disabled=false}
  }
 }
 function componentsMenu(){
  const c=chosenPart(),items=[['asm-export','out','Önizle ve kaydet',c.name],['asm-replace','open','Bileşeni değiştir','Konumu ve ilişkileri koru']]
  items.push(['asm-create','new','Yeni parça oluştur','Plaka veya disk'],['asm-insert','plus','Dosyadan yerleştir','Birden çok Eksen veya STEP dosyası'])
  items.push(['asm-path7','pattern','Yol veya noktalar','Kırık yol, delikler, eskiz veya alt montaj'])
  items.push(['asm-mirror','copy','Bileşeni aynala','Ana düzleme göre kopyala'])
  if(c.mate)items.push(['asm-copy','copy','İlişkisiyle kopyala','Bir ya da daha çok referans seç'])
  items.push(['asm-cut','cube','Montajda kes','Delik, dikdörtgen veya döndürerek kesim'])
  items.push(['asm-finish','fillet','Montaj pahı ve radyüsü','Tek işlemle birden fazla parçadan kenar seç'])
  items.push(['asm-holes7','disc','Delik hizalama','İki parçanın delik ve silindir eksenlerini karşılaştır'])
  options('Bileşenler',items)
 }

 const rad=x=>x*Math.PI/180
 function matrix(rot){
  const [a,b,c]=rot.map(rad),x=Math.cos(a),y=Math.cos(b),z=Math.cos(c)
  const u=Math.sin(a),v=Math.sin(b),w=Math.sin(c)
  return [[z*y,z*v*u-w*x,z*v*x+w*u],[w*y,w*v*u+z*x,w*v*x-z*u],[-v,y*u,y*x]]
 }
 const trans=m=>m.map((_,i)=>m.map(r=>r[i]))
 const mul=(m,v)=>m.map(r=>r.reduce((sum,x,i)=>sum+x*v[i],0))
 const compose=(a,b)=>trans(trans(b).map(v=>mul(a,v)))
 const sub=(a,b)=>a.map((x,i)=>x-b[i])
 const add=(a,b)=>a.map((x,i)=>x+b[i])
 function angles(m){
  const h=Math.hypot(m[0][0],m[1][0])
  return [h>1e-9?Math.atan2(m[2][1],m[2][2]):0,Math.atan2(-m[2][0],h),
   h>1e-9?Math.atan2(m[1][0],m[0][0]):Math.atan2(-m[0][1],m[1][1])].map(a=>a*180/Math.PI)
 }
 const free=c=>!c.fixed&&(!c.mate||c.mate.suppressed)
 const row=(p,id)=>p.model.components.find(c=>c.id===id)
 function world(c){
  const actual=pose(c.id)
  c.position=actual.position.slice();c.rotation=actual.rotation.slice()
  return c
 }
 async function toggleMate(){
  const p=clone(project),c=world(row(p,selected))
  if(!c.mate)return
  if(c.mate.suppressed){
   if(c.fixed)return msg('İlişkiyi etkinleştirmeden önce sabitlemeyi kaldırın.')
   delete c.mate.suppressed
   if(['top','bottom','coaxial'].includes(c.mate.mode)&&c.mate.parkedSpin!=null)c.rotation=[0,0,c.mate.parkedSpin]
   delete c.mate.parkedSpin
  }else{
   c.mate.suppressed=true
   if(['top','bottom','coaxial'].includes(c.mate.mode))c.mate.parkedSpin=chosenPart().rotation[2]
  }
  return commit(p)
 }
 // Suppressed mates are parked at the current pose and can be reactivated.
 // Never freeze an active constraint or drop it implicitly to force a fix.
 function fixBlock(c){
  if(!c)return 'Önce bir parça seç.'
  if(Groups7.constrained(c.id))return 'Bu parça rijit alt montaja bağlı. Önce esnek modu seç.'
  if(!c.fixed&&c.mate&&!c.mate.suppressed)return 'Sabitlemek için önce İlişkiler menüsünden etkin ilişkileri bastır veya kaldır.'
  return ''
 }
 async function toggleFixed(){
  const reason=fixBlock(chosenPart())
  if(reason)return showError(reason)
  const p=clone(project),c=world(row(p,selected))
  c.fixed=!c.fixed
  const restore=view.keepFrame26()
  if(!await apply(p,c.id,false,'edit',true))return false
  restore()
  msg(c.fixed?'Parça sabitlendi.':'Sabitleme kaldırıldı.')
  return true
 }
 function lock(){
  const candidates=components().filter(x=>x.id!==selected)
  if(!candidates.length)return msg('En az iki bileşen gerekir.')
  const c=chosenPart()
  if(c.fixed)return showError('Önce parçayı serbest bırakın.')
  const body=kv('Hareketli parça',esc(c.name))+`<label class="field">Referans parça<select name="target">${optionsFor(candidates,c.mate?.target)}</select></label>`
  form('Konumu ve yönü kilitle',body+actions('Kilitle'),v=>{
   const p=clone(project)
   row(p,selected).mate=localMate(selected,v.target)
   return commit(p)
  })
 }
 function relations(){
  const c=chosenPart(),items=[]
  const set=c.mate?.mode==='set'
  if(set&&!c.mate.suppressed)items.push(['mate-list26','link','Yüz ilişkileri ('+c.mate.constraints.length+')','Bileşenin ilişkilerini göster'])
  if(components().length>1)items.push(['mate-new26','plus','Yeni ilişki','İki parçadan birer yüz seçin'])
  items.push(['mate-port','link','Referans yayımla','Manyetik bağlantı için bir yüz seç'])
  if(!set&&components().length>1)items.push(['mate-guide','link','Gelişmiş ilişkiler','Teğet, merkez, genişlik, simetri, yol, kam, yuva ve manyetik bağlantı'])
  if(c.mate)items.push(['asm-suppress','link',set?(c.mate.suppressed?'Tüm ilişkileri etkinleştir':'Tüm ilişkileri bastır'):c.mate.suppressed?'İlişkiyi etkinleştir':'İlişkiyi bastır','Mevcut konumu koru'])
  if(!fixBlock(c))items.push(['asm-fixed','lock',c.fixed?'Sabitlemeyi kaldır':'Sabitle',c.name])
  if(!set&&!c.fixed&&components().length>1)items.push(['asm-lock','lock','Rijit kilitle','Referansa göre konumu ve yönü koru'])
  if(c.mate)items.push(['mate-free','back',set?'Tüm ilişkileri kaldır ('+c.mate.constraints.length+')':'İlişkiyi kaldır',c.name])
  if(!set&&!c.fixed&&components().length>1)items.push(['asm-coupling','sliders','Hareket bağlayıcısı','Dişli, kremayer, doğrusal hareket, kayış ve kardan'])
  items.push(['asm-guard','eye',model().collisionGuard?'Çarpışma korumasını kapat':'Çarpışma korumasını aç','Çakışan konumları reddet'])
  options('Montaj ilişkileri',items)
 }
 async function guard(){
  const p=clone(project);p.model.collisionGuard=!p.model.collisionGuard
  if(await commit(p))msg(model().collisionGuard?'Çarpışma koruması açık.':'Çarpışma koruması kapalı.')
 }
 function axisMatrix(direction,degrees){
  const length=Math.hypot(...direction)
  if(!(length>1e-9))throw Error('Eksen yönü için sıfırdan farklı bir vektör girin.')
  const [x,y,z]=direction.map(n=>n/length),t=rad(degrees),c=Math.cos(t),s=Math.sin(t),d=1-c
  return [[c+x*x*d,x*y*d-z*s,x*z*d+y*s],[y*x*d+z*s,c+y*y*d,y*z*d-x*s],[z*x*d-y*s,z*y*d+x*s,c+z*z*d]]
 }
 // The same world-space rigid transform drives the fast preview and the submitted poses.
 function deltaPose(v,primary){
  const absolute=v.mode==='absolute',custom=v.mode==='axis'
  const pivot=custom?coords(v,'o'):primary.position
  const delta=custom?[0,0,0]:absolute?sub(coords(v,'p'),pivot):coords(v,'p')
  const change=custom?axisMatrix(coords(v,'n'),v.turn):absolute?
   compose(matrix(coords(v,'a')),trans(matrix(primary.rotation))):matrix(coords(v,'a'))
  const offset=sub(add(pivot,delta),mul(change,pivot))
  return {change,offset,map:pt=>add(mul(change,pt),offset)}
 }
 function move(){
  const constrainedPose=c=>c.mate?.mode==='set'&&!c.mate.suppressed
  const movers=components().filter(c=>free(c)||!c.fixed&&constrainedPose(c)),group=Groups7.owner(selected)
  // For a constrained row the stored pose is a solver seed. Motion must begin
  // from what the user can actually see after the constraints were applied.
  const initialRotation=c=>constrainedPose(c)?pose(c.id).rotation:c.rotation
  const c=group?.rigid?movers.find(x=>x.id===group.anchor):movers.find(x=>x.id===selected)||movers[0]
  if(!c)return msg('Taşımak için bileşeni serbest bırakın veya ilişkisini bastırın.')
  const cylinders=(mesh.cylinders||[]).filter(x=>x.closed)
  const body=`<div id="asmMotion10"><div class="asmMotionPreview"><div class="mate-row">
   <button type="button" id="asmDrag10" aria-pressed="true">Taşı</button>
   <button type="button" id="asmSpin10" aria-pressed="false">Döndür</button>
   <button type="button" id="asmReset10">Sıfırla</button>
   <button type="button" id="asmSolve10">İlişkileri çöz</button></div>
   <canvas aria-label="Taşıma ve döndürme önizlemesi"></canvas>
   <small id="asmStatus10"></small><small>Sol tuşla sürükle. Orta tuşla görünümü döndür. Tekerlekle yakınlaş.</small></div>
   <div class="asmMotionFields"><div class="fields"><label class="field">Bileşen<select name="source">${optionsFor(movers,c.id)}</select></label>
   <label class="field">Hareket<select name="mode"><option value="delta">XYZ farkı</option><option value="absolute">Hedef XYZ</option>
   <option value="x">X ekseni</option><option value="y">Y ekseni</option><option value="z">Z ekseni</option><option value="axis">Özel eksen</option></select></label></div>
   <div id="asmCartesian10"><h3>Konum</h3>${xyz('p',[0,0,0])}<h3>Dönüş</h3>${xyz('a',[0,0,0],'°')}</div>
   <div id="asmAxis10"><label class="field">Ekseni al<select name="pickAxis">${option('','Nokta ve yön','')+cylinders.map((x,i)=>option(i,row(project,x.component).name+' · Yüz '+x.face+' · Ø'+nice(2*x.radius))).join('')}</select></label>
    <h3>Eksen üzerindeki nokta</h3>${xyz('o',pose(c.id).position)}
    <h3>Yön vektörü</h3>${xyz('n',[0,0,1],'')}
    ${fields([['turn','Dönüş açısı',0,'°']])}</div>
   <div id="asmGroup" class="asm-check"></div>
   <label class="check"><input type="checkbox" name="guard" ${model().collisionGuard?'checked':''}>Hareket boyunca çarpışma denetimi</label>
   </div></div>`
  function proposal(v){
   const p=clone(project),primary=pose(v.source),absolute=v.mode==='absolute',custom=v.mode==='axis'
   const t=deltaPose(v,primary),start=Object.create(null)
   for(const [i,m] of movers.entries()){
    if(v.source!==m.id&&!v['group'+i])continue
    const x=row(p,m.id),initial=pose(m.id)
    const rotation=initialRotation(m)
    start[m.id]={position:initial.position,rotation}
    if(custom)start[m.id].turn={axis:coords(v,'n'),pivot:coords(v,'o'),angle:v.turn}
    x.position=t.map(initial.position)
    x.rotation=angles(compose(t.change,matrix(initial.rotation)))
    if(!custom&&!absolute&&!v.a0&&!v.a1)x.rotation=[rotation[0],rotation[1],rotation[2]+v.a2]
    if(m.id===v.source&&absolute)x.rotation=coords(v,'a')
   }
   p.model.collisionGuard=v.guard
   return {p,start}
  }
  async function solve(v,preview){
   const {p,start}=proposal(v)
   if(!preview&&!v.guard)return commit(p,v.source)
   let data
   busy(true)
   try{data=await api('mesh',{model:{...p.model,...(v.guard?{motionStart:start}:{})}})}finally{busy(false)}
   delete data.model.motionStart
   if(preview)return data.mesh
   if(f.isConnected&&$('modal').open)return apply(p,v.source,true,'edit',true,data)
   return false
  }
  const f=form('Taşı ve döndür',body+actions('Uygula'),v=>solve(v,false))
  const el=f.elements,canvas=q('canvas',f),cad=new CadView(canvas),status=$('asmStatus10'),err=q('.err',f)
  const base=Groups7.filtered(mesh),points=new Map()
  cad.setMesh(base,true);cad.setGrid(false);cad.axes()
  for(const c of base.components){
   const set=new Set()
   for(let j=c.faceStart;j<c.faceStart+c.faceCount;j++)for(const k of base.faces[j])set.add(k)
   points.set(c.id,set)
  }
  let spin=false,drag=null,raf=0,revision=0,settle
  const sets=components().some(c=>c.mate?.mode==='set'&&!c.mate.suppressed)
  async function settlePreview(v,request){
   const valid=()=>request===revision&&f.isConnected&&$('modal').open&&!f.dataset.running&&!waiting
   if(!valid())return
   try{
    const {p}=proposal(v)
    const result=await api('mesh',{model:p.model})
    if(!valid())return
    cad.setMesh(Groups7.filtered(result.mesh),false)
    cad.highlight(v.source)
    status.textContent='Yüz ilişkileri çözüldü · '+(result.mesh.clashes.length?result.mesh.clashes.length+' çakışma':'Çakışma yok')
   }catch(e){if(valid()){err.textContent=errorText(e);status.textContent='İlişkiler çözülemedi.'}}
  }
  function refresh(){
   raf=0
   if(!f.isConnected||!$('modal').open||!f.checkValidity())return
   try{
    const v=values(f),primary=pose(v.source),t=deltaPose(v,primary)
    const moving=new Set(movers.filter((c,i)=>c.id===v.source||v['group'+i]).map(c=>c.id))
    // Local mates follow a rigid displacement. Drive-based mates need the exact solver.
    for(let pass=0;pass<components().length;pass++){
     let added=false
     for(const c of components()){
      const m=c.mate
      if(!m||m.suppressed||moving.has(c.id)||!moving.has(m.target)||['set','gear','linear','belt','rack','cardan','cam','symmetry'].includes(m.mode))continue
      moving.add(c.id);added=true
     }
     if(!added)break
    }
    const vertices=base.vertices.slice(),edges=base.edges.slice()
    for(const part of base.components)if(moving.has(part.id)){
     for(const j of points.get(part.id))vertices[j]=t.map(base.vertices[j])
     for(let j=part.edgeStart;j<part.edgeStart+part.edgeCount;j++)edges[j]=base.edges[j].map(t.map)
    }
    if(v.mode==='axis'){
     const n=coords(v,'n'),o=coords(v,'o'),d=n.map(x=>x*cad.span/Math.hypot(...n))
     edges.push([sub(o,d),add(o,d)])
    }
    cad.setMesh({vertices,edges,faces:base.faces,components:base.components,bounds:mesh.bounds},false)
    cad.highlight(v.source)
    status.textContent='Önizleme · XYZ '+t.map(primary.position).map(nice).join(' / ')+' mm. Bağlayıcılar ve çakışmalar çözümde hesaplanır.'
    if(sets){
     const request=revision
     status.textContent='Yüz ilişkileri hesaplanıyor…'
     settle=setTimeout(()=>settlePreview(v,request),300)
    }
   }catch(e){err.textContent=errorText(e)}
  }
  function schedule(){revision++;clearTimeout(settle);err.textContent='';if(!raf)raf=requestAnimationFrame(refresh)}
  function tool(turn){
   spin=turn||el.mode.value==='axis'
   $('asmDrag10').disabled=el.mode.value==='axis'
   $('asmDrag10').setAttribute('aria-pressed',String(!spin))
   $('asmSpin10').setAttribute('aria-pressed',String(spin))
  }
  function write(key,array){array.forEach((v,i)=>el[key+i].value=+v.toFixed(10))}
  function update(resetGroup=true){
   const p=pose(el.source.value),m=el.mode.value,axis='xyz'.indexOf(m)
   for(const [id,hidden] of [['asmAxis10',m!=='axis'],['asmCartesian10',m==='axis']]){
    $(id).hidden=hidden
    for(const e of qa('input,select',$(id)))e.disabled=hidden
   }
   for(let i=0;i<3;i++)for(const key of ['p','a']){
    const e=el[key+i];e.readOnly=axis>=0&&axis!==i
    e.value=m==='absolute'?(key==='p'?p.position:initialRotation(row(project,p.id)))[i]:0
   }
   el.pickAxis.value='';write('o',p.position);write('n',[0,0,1]);el.turn.value=0
   if(resetGroup)$('asmGroup').innerHTML=movers.length>1?'<h3>Birlikte taşı</h3>'+movers.map((r,i)=>r.id===p.id?'':`<label><input type="checkbox" name="group${i}">${esc(r.name)}</label>`).join(''):''
   tool(false);schedule()
  }
  el.pickAxis.onchange=()=>{
   const axis=el.pickAxis.value
   if(axis!==''){write('o',cylinders[+axis].center);write('n',cylinders[+axis].axis)}
   schedule()
  }
  f.oninput=e=>{if(/^[on]\d$/.test(e.target.name))el.pickAxis.value='';schedule()}
  el.mode.onchange=()=>update(false);el.source.onchange=()=>update()
  $('asmDrag10').onclick=()=>tool(false);$('asmSpin10').onclick=()=>tool(true)
  $('asmReset10').onclick=()=>{update(false);cad.setMesh(base,true)}
  $('asmSolve10').onclick=async()=>{
   if(waiting||!f.reportValidity())return
   const request=++revision
   cancelAnimationFrame(raf);raf=0;err.textContent=''
   try{
    const result=await solve(values(f),true)
    if(request!==revision||!f.isConnected)return
    cad.setMesh(Groups7.filtered(result),true);cad.highlight(el.source.value)
    status.textContent='Çözüm tamamlandı · '+(result.clashes.length?result.clashes.length+' çakışma':'Çakışma yok')
   }catch(e){if(request===revision)err.textContent=errorText(e)}
  }
  canvas.addEventListener('pointerdown',e=>{
   if(e.button!==0||e.ctrlKey||e.shiftKey||drag||!f.checkValidity())return
   e.preventDefault();e.stopImmediatePropagation()
   canvas.setPointerCapture(e.pointerId)
   drag={id:e.pointerId,x:e.clientX,y:e.clientY,v:values(f)}
  },true)
  canvas.addEventListener('pointermove',e=>{
   if(drag?.id!==e.pointerId)return
   e.stopImmediatePropagation()
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y,v=drag.v,k='xyz'.indexOf(v.mode)
   if(v.mode==='axis')el.turn.value=+(v.turn+(dx-dy)*.5).toFixed(6)
   else if(k>=0){
    const key=(spin?'a':'p')+k,r=cad.right[k],u=cad.up[k],h=r*r+u*u
    const amount=spin?(dx-dy)*.5:(h<.04?-dy:(dx*r-dy*u)/h)/cad.scale
    el[key].value=+(v[key]+amount).toFixed(8)
   }else if(spin){
    const turn=compose(axisMatrix(cad.up,dx*.5),axisMatrix(cad.right,dy*.5))
    write('a',angles(compose(turn,matrix(coords(v,'a')))))
   }else write('p',coords(v,'p').map((n,i)=>n+(dx*cad.right[i]-dy*cad.up[i])/cad.scale))
   schedule()
  },true)
  for(const event of ['pointercancel','pointerup','lostpointercapture'])canvas.addEventListener(event,e=>{if(drag?.id===e.pointerId)drag=null},true)
  $('modal').addEventListener('close',()=>{revision++;clearTimeout(settle);cancelAnimationFrame(raf);cad.destroy()},{once:true})
  update()
 }

 const drives={gear:'Dişli oranı',rack:'Kremayer ve pinyon',linear:'Doğrusal hareket bağlayıcısı',cardan:'Kardan mafsalı',belt:'Kayış ve zincir'}
 function coupling(){
  const c=chosenPart(),refs=components().filter(x=>x.id!==selected)
  if(c.fixed||!refs.length)return showError('İki parça ve hareketli bir bileşen seçin.')
  const m=Object.hasOwn(drives,c.mate?.mode)?c.mate:{mode:'gear',reverse:true}
  const axis=(key,text)=>`<label class="field">${text}<select name="${key}">${[...'XYZ'].map(k=>option(k,k,m[key])).join('')}</select></label>`
  const html=`<label class="field">İlişki<select name="kind">${Object.entries(drives).map(([k,name])=>option(k,name,m.mode)).join('')}</select></label>
   ${kv('Hareketli bileşen',esc(c.name))}
   <label class="field">Süren parça<select name="target">${optionsFor(refs,m.target)}</select></label>
   <div class="fields">${fields([['driverTeeth','Süren diş sayısı',m.driverTeeth??20,''],['teeth','Sürülen diş sayısı',m.teeth??40,''],
    ['driverDiameter','Süren bölüm çapı',m.driverDiameter??25],['diameter','Bölüm çapı',m.diameter??25],
    ['bend','Mil açısı',m.bend??30,'°'],['phase','Faz',m.phase??0,'°'],['ratio','Hareket oranı',m.ratio??1,'×']])}
    ${axis('inputAxis','Giriş ekseni')+axis('axis','Çıkış ekseni')}</div>
    <label class="check"><input type="checkbox" name="reverse" ${m.reverse?'checked':''}>Ters yönde hareket</label>
    <p class="detail" id="asmRelationInfo"></p>`
  const f=form('Hareket bağlayıcısı',html+actions('Bağla'),v=>{
   const p=clone(project),current=pose(selected),target=pose(v.target)
   const mate={mode:v.kind,target:v.target,reverse:v.reverse,position:current.position,rotation:current.rotation,
      reference:v.kind==='linear'?target.position['XYZ'.indexOf(v.inputAxis)]:target.drive}
   for(const name of ['driverTeeth','teeth','axis','inputAxis','diameter','ratio','driverDiameter','bend','phase'])if(name in v)mate[name]=v[name]
   row(p,selected).mate=mate
   return commit(p)
  })
  const el=f.elements
  el.bend.min=0;el.bend.max=85
  for(const key of ['driverTeeth','teeth','diameter','ratio','driverDiameter'])el[key].min=.0001
  for(const key of ['driverTeeth','teeth'])el[key].min=el[key].step=1
  function sync(){
   const kind=el.kind.value
   for(const [key,visible] of Object.entries({teeth:kind==='gear',driverTeeth:kind==='gear',axis:kind==='rack'||kind==='linear',inputAxis:kind==='linear',
    diameter:kind==='rack'||kind==='belt',driverDiameter:kind==='belt',bend:kind==='cardan',phase:kind==='cardan',ratio:kind==='linear'})){
    el[key].disabled=!visible;el[key].closest('label').hidden=!visible
   }
   el.diameter.closest('label').firstChild.textContent=kind==='belt'?'Sürülen bölüm çapı':'Bölüm çapı'
   $('asmRelationInfo').textContent=kind==='cardan'?'Tek kardan mafsalı için giriş ve çıkış dönüşlerini bağlar. Mil açısını gir. Parçaların konumu değişmez.':
    kind==='belt'?'Yerel Z dönüşleri bölüm çaplarına göre bağlanır. Çapraz kayış için ters yönü seç.':
    kind==='gear'?'Giriş açısı, dönüş oranıyla birlikte çıkış parçasının Z eksenine uygulanır.':kind==='rack'?'Pinyonun bir turu kremayeri bölüm çevresi kadar ilerletir.':'Bağlandığı andaki konumlar başlangıç kabul edilir.'
  }
  el.kind.onchange=sync;sync()
 }
 function renderCoupled(c){
  const m=c.mate,target=components().find(x=>x.id===m.target)
  const linear=m.mode==='linear'
  const amount=linear?pose(m.target).position['XYZ'.indexOf(m.inputAxis)]:pose(m.target).drive
  const motion=m.mode==='cardan'?nice(m.bend)+'° · '+nice(m.phase)+'° faz':
    m.mode==='belt'?'Ø'+nice(m.driverDiameter)+' / Ø'+nice(m.diameter):linear?nice(m.ratio)+' × '+m.inputAxis+' → '+m.axis:m.mode==='rack'?'Ø'+nice(m.diameter)+' · '+m.axis:m.driverTeeth+' / '+m.teeth
  const editable=!target.fixed&&!Groups7.constrained(target.id)&&(free(target)||(!linear&&target.mate?.spin!=null&&!target.mate.locked))
  $('right').innerHTML=rightTitle('link',drives[m.mode],c.name)+`<form id="editor" class="pane mate-form">
   ${kv('Süren parça',esc(target.name))+kv('Aktarım',(m.reverse?'− ':'')+motion)}
   ${fields([['drive',linear?'Giriş konumu':'Giriş açısı',+amount.toFixed(6),linear?'mm':'°','full']])}
   ${errorBox}<div class="actions">${btn('asm-coupling','edit','Düzenle','secondary')}${editable?confirmBtn('Hareket et'):''}</div>
   <div class="mate-row">${btn('asm-suppress','link','Bastır')+btn('mate-free','back','Bağı kaldır')}</div></form>`
  const f=$('editor')
  f.elements.drive.disabled=!editable
  f.oninput=()=>{f.dataset.changed='1';$('formerr').textContent=''}
  f.onsubmit=async e=>{
   e.preventDefault();if(!editable)return
   const p=clone(project),driver=row(p,m.target),x=f.elements.drive.valueAsNumber
   if(linear)driver.position['XYZ'.indexOf(m.inputAxis)]=x
   else if(free(target))driver.rotation[2]=x
   else driver.mate.spin=x
   await apply(p,c.id,false)
  }
  return true
 }

 function render(c){
  const m=c.mate
  if(m&&!m.suppressed&&Object.hasOwn(drives,m.mode))return renderCoupled(c)
  if(!m||(!m.suppressed&&m.mode!=='rigid'))return false
  if(m.mode==='set'){
   const references=[...new Set(m.constraints.map(link=>link.target))]
   $('right').innerHTML=rightTitle('link','Bastırılmış yüz ilişkileri',c.name)+
    '<div class="pane">'+kv('İlişki sayısı',m.constraints.length)+references.map(id=>kv('Referans',esc(row(project,id)?.name||'—'))).join('')+
    '<div class="actions">'+(c.fixed?btn('asm-fixed','lock','Sabitlemeyi kaldır'):btn('asm-suppress','link','Tümünü etkinleştir','secondary'))+
    btn('mate-free','back','Tümünü kaldır')+'</div>'+errorBox+'</div>'
   return true
  }
  const target=components().find(x=>x.id===m.target)
  $('right').innerHTML=rightTitle('link',m.suppressed?'Bastırılmış ilişki':'Rijit kilit',c.name)+
   '<div class="pane">'+kv('Referans',esc(target?.name||'—'))+kv('Konum',pose(c.id).position.map(nice).join(' / '))+
   '<div class="actions">'+btn('asm-suppress','link',m.suppressed?'Etkinleştir':'Bastır','secondary')+btn('mate-free','back','Kaldır')+'</div>'+errorBox+'</div>'
  return true
 }


 const book=()=>model().poseBook||[]
 const poseList=chosen=>book().map((entry,i)=>option(i,entry.name,chosen)).join('')
 function positions(){
  const items=[['asm-save-pose','save','Konumu kaydet','Konumlar ve ilişki değerleri']]
  if(book().length)items.push(['asm-manage-pose','sliders','Kayıtlı konumlar','Konuma git veya kaydı sil'])
  if(book().length>1)items.push(['asm-play','play','Konumları oynat','İki kayıt arasında hareket'])
  if(components().length>1)items.push(['asm-explosion','explode','Patlat ve topla','Doğrusal, radyal veya dönerek ayırma'])
  options('Konum ve hareket',items)
 }
 function savePose(){
  let i=1
  while(book().some(x=>x.name==='Konum '+i))i++
  const f=form('Konumu kaydet',`<label class="field">Konum adı<input type="text" required name="poseName" maxlength="64" value="Konum ${i}"></label>`+actions('Kaydet'),v=>{
   const p=clone(project)
   const rows=components().map(({id,position,rotation,fixed,mate})=>({id,position,rotation,fixed,mate}))
   p.model.poseBook=[...book(),{name:v.poseName.trim(),rows}]
   return commit(p)
  })
  f.elements.poseName.select()
 }
 function managePose(){
  form('Kayıtlı konumlar',`<label class="field">Konum<select name="index">${poseList(0)}</select></label>
    <label class="field">İşlem<select name="op"><option value="apply">Konuma git</option><option value="update">Mevcut konumla güncelle</option><option value="delete">Kaydı sil</option></select></label>`+actions('Uygula'),v=>{
   const p=clone(project),entry=p.model.poseBook[v.index]
   if(v.op==='delete')p.model.poseBook.splice(+v.index,1)
   else if(v.op==='update')entry.rows=components().map(({id,position,rotation,fixed,mate})=>({id,position,rotation,fixed,mate}))
   else{
    if(entry.rows.length!==components().length||entry.rows.some(c=>!row(p,c.id)))throw Error('Bileşen listesi değişti. Konumu güncelleyin.')
    for(const r of entry.rows){
     const before=row(p,r.id)
     if(Groups7.constrained(r.id)&&(!same(before.mate,r.mate)||before.fixed!==r.fixed||
       (['top','bottom','coaxial'].includes(r.mate?.mode)&&before.rotation[2]!==r.rotation[2])))
      throw Error('Bu kayıt bir rijit alt montajın ilişkilerini değiştiriyor. Önce esnek modu seçin.')
     Object.assign(before,r)
    }
   }
   return commit(p)
  })
 }
 const transform=(m,p)=>[0,4,8].map(i=>m[i]*p[0]+m[i+1]*p[1]+m[i+2]*p[2]+m[i+3])
 const corners=([a,b])=>Array.from({length:8},(_,i)=>a.map((x,k)=>i&(1<<k)?b[k]:x))
 function explodeFrames(axis,step,angle,parts){
  const start=parts[0].center
  return Array.from({length:61},(_,f)=>parts.map((p,i)=>{
   const t=f/60,vector=sub(p.center,start),delta=[0,0,0],r=[0,0,0]
   const k=axis==='radial'?2:'XYZ'.indexOf(axis)
   const distance=Math.hypot(...vector)
   if(i&&axis==='radial'&&distance>.0001)vector.forEach((x,j)=>delta[j]=x*step*t/distance)
   else delta[k]=i*t*step
   if(i)r[k]=angle*t
   const m=matrix(r),translation=sub(add(p.center,delta),mul(m,p.center))
   return m.flatMap((v,j)=>[...v,translation[j]])
  }))
 }
 // In an exploded view each step acts on the pose left by all previous steps.
 // Keep camera and assembly constraints untouched. Rebuild on every preview.
 function stepFrames(parts,steps){
  return Array.from({length:61},(_,index)=>{
   const state=parts.map(p=>({id:p.id,center:p.center.slice(),rotation:matrix([0,0,0])}))
   for(const [j,s] of steps.entries()){
    const t=Math.min(1,Math.max(0,index*steps.length/60-j))
    if(!t)break
    const anchor=state.find(p=>p.id===s.reference)
    if(!anchor)throw Error('Referans parçayı yeniden seçin.')
    const center=anchor.center.slice()
    const direction=[...'XYZ'].map(x=>+(x===s.axis))
    const turn=axisMatrix(direction,t*s.angle)
    for(const item of state){
     if(!s.members.includes(item.id))continue
     const delta=sub(item.center,center)
     if(s.kind==='rotate'){
      item.center=add(center,mul(turn,delta))
      item.rotation=compose(turn,item.rotation)
     }else{
      let unit=direction
      if(s.kind==='radial'){
       const ray=delta.map((x,k)=>direction[k]?0:x),r=Math.hypot(...ray)
       if(r<1e-7)throw Error('Radyal adımda bileşen merkezi eksen üzerinde. Başka bir referans veya eksen seçin.')
       unit=ray.map(x=>x/r)
      }
      item.center=add(item.center,unit.map(x=>x*t*s.distance))
     }
    }
   }
   return state.map(({center,rotation},i)=>{
    const translation=sub(center,mul(rotation,parts[i].center))
    return rotation.flatMap((row,j)=>[...row,translation[j]])
   })
  })
 }
 function stepPanel(steps){
  return `<details class="asmSteps10" ${steps.length?'open':''}>
   <summary>Patlatma adımları <small id="asmStepsSummary"></small></summary>
   <div class="asmStepTools10">
    <label class="field">Tür<select name="stepKind"><option value="linear">Doğrusal</option><option value="rotate">Döner</option><option value="radial">Radyal</option></select></label>
    <label class="field">Eksen<select name="stepAxis"><option>Z</option><option>X</option><option>Y</option></select></label>
    <label class="field">Merkez<select name="stepRef">${optionsFor(components(),components()[0].id)}</select></label>
    ${fields([['stepAmount','Mesafe',30],['stepAngle','Açı',90,'°']])}
    <button id="asmAddStep10" type="button" class="secondary">Adım ekle</button>
   </div>
   <div class="asmStepParts10">${components().map((c,i)=>`<label><input name="stepPart${i}" type="checkbox" ${c.id===selected?'checked':''}>${esc(c.name)}</label>`).join('')}</div>
   <div id="asmStepList10"></div>
   <div class="asmStepFoot10"><small>Adımlar sırayla uygulanır. Liste boşken otomatik görünüş kullanılır.</small>
   <button class="primary" type="button" id="asmSaveSteps10">Projeye kaydet</button></div>
  </details>`
 }
 function setupSteps(f,steps,refresh,pause,error,parts){
  const el=f.elements,list=$('asmStepList10')
  const titles={linear:'Doğrusal',rotate:'Döner',radial:'Radyal'}
  const sync=()=>{
   const kind=el.stepKind.value
   for(const [name,hidden] of [['stepRef',kind==='linear'],['stepAngle',kind!=='rotate'],['stepAmount',kind==='rotate']]){
    el[name].disabled=hidden;el[name].closest('label').hidden=hidden
   }
  }
  function renderSteps(){
   for(const name of ['axis','turn','step'])el[name].disabled=!!steps.length
   $('asmStepsSummary').textContent=steps.length?' · '+steps.length+' adım':' · Otomatik'
   list.innerHTML=steps.map((s,i)=>`<div><span>${i+1}. ${titles[s.kind]} · ${s.axis} · ${s.kind==='rotate'?nice(s.angle)+'°':nice(s.distance)+' mm'} · ${s.members.map(id=>esc(row(project,id).name)).join(', ')}${s.kind==='linear'?'':' (merkez '+esc(row(project,s.reference).name)+')'}</span>
   <button type="button" data-step="${i}" data-action="edit">Düzenle</button>
   <button type="button" data-step="${i}" data-action="up" title="Yukarı" ${i?'':'disabled'}>↑</button>
   <button type="button" data-step="${i}" data-action="down" title="Aşağı" ${i<steps.length-1?'':'disabled'}>↓</button>
   <button type="button" data-step="${i}" data-action="del">Sil</button></div>`).join('')
  }
  let edit=-1
  const addButton=$('asmAddStep10')
  function changed(){
   edit=-1;addButton.textContent='Adım ekle'
   renderSteps();refresh()
  }
  list.onclick=e=>{
   const b=e.target.closest('button')
   if(!b)return
   const i=+b.dataset.step,s=steps[i],op=b.dataset.action
   if(op==='edit'){
    edit=i;el.stepKind.value=s.kind;el.stepAxis.value=s.axis;el.stepRef.value=s.reference
    el.stepAmount.value=s.distance||30;el.stepAngle.value=s.angle||90
    components().forEach((c,k)=>el['stepPart'+k].checked=s.members.includes(c.id))
    addButton.textContent=(i+1)+'. adımı güncelle';sync();return
   }
   steps.splice(i,1)
   if(op!=='del')steps.splice(i+(op==='up'?-1:1),0,s)
   changed()
  }
  addButton.onclick=()=>{
   if(edit<0&&steps.length>=20){error.textContent='En çok 20 adım eklenebilir.';return}
   const v=values(f),members=components().filter((_,i)=>v['stepPart'+i]).map(c=>c.id)
   if(!members.length){error.textContent='Adım için bileşen seçin.';return}
   const amount=v.stepKind==='rotate'?v.stepAngle:v.stepAmount
   if(!Number.isFinite(amount)||!amount||Math.abs(amount)>100000){error.textContent='Sıfırdan farklı bir adım girin.';return}
   steps[edit<0?steps.length:edit]={kind:v.stepKind,members,axis:v.stepAxis,reference:v.stepRef||members[0],angle:v.stepAngle||0,distance:v.stepAmount||0}
   changed()
  }
  $('asmSaveSteps10').onclick=async()=>{
   if(waiting)return
   pause()
   const p=clone(project)
   f.inert=true
   try{
    if(steps.length){stepFrames(parts,steps);p.model.explosion10=clone(steps)}
    else delete p.model.explosion10
    if(await commit(p)&&f.isConnected)$('modal').close()
   }catch(e){error.textContent=errorText(e)}finally{f.inert=false}
  }
  el.stepKind.onchange=sync;sync();renderSteps()
 }
 function playback(explode){
  if(!explode&&book().length<2)return
  const current=mesh,steps=explode?clone(model().explosion10||[]):[]
  const parts=current.components.map(c=>{
   const points=new Set()
   for(let j=c.faceStart;j<c.faceStart+c.faceCount;j++)for(const i of current.faces[j])points.add(i)
   const lo=[Infinity,Infinity,Infinity],hi=lo.map(x=>-x)
   for(const i of points)current.vertices[i].forEach((v,k)=>{lo[k]=Math.min(lo[k],v);hi[k]=Math.max(hi[k],v)})
   return {...c,points,box:corners([lo,hi]),center:lo.map((x,k)=>(x+hi[k])/2)}
  })
  const distance=Math.max(...sub(current.bounds[1],current.bounds[0]))
  const webm=!!(window.MediaRecorder&&HTMLCanvasElement.prototype.captureStream&&MediaRecorder.isTypeSupported('video/webm'))
  const tpl=explode?`<label class="field">Yön<select name="axis"><option>Z</option><option>X</option><option>Y</option><option value="radial">Radyal</option></select></label>
      ${fields([['step','Aralık',Math.max(10,Math.round(distance/parts.length))],['turn','Dönüş',0,'°']])}`:
   `<label class="field">Başlangıç<select name="from">${poseList(0)}</select></label><label class="field">Bitiş<select name="to">${poseList(book().length-1)}</select></label>`
  modal(explode?'Patlat ve topla':'Konumları oynat',`<form id="asmMovie">
    <div class="asm-params">${tpl}${fields([['duration','Süre',3,'sn']])}</div>
    ${explode?stepPanel(steps):''}
    <div class="asm-viewport"><canvas></canvas></div>
    <div class="asm-transport">
      <button id="asmPlay" type="button" class="primary">${I('play')}Oynat</button>
      <button id="asmReverse" type="button" title="Geri oynat">${I('back')}Geri</button>
      <input name="frame" type="range" min="0" max="60" step="1" value="0" aria-label="Hareket konumu">
      <output>0,00 sn</output><label><input type="checkbox" name="loop">Tekrar</label>
    </div><div class="asm-movie-options">
    ${explode?'<label><input type="checkbox" name="lines" checked>Patlatma çizgileri</label>':''}
    ${webm?'<button type="button" class="secondary" id="asmWebm">'+I('out')+'WebM kaydet</button>':''}
    </div><div class="err" role="alert"></div></form>`)
  const f=$('asmMovie'),el=f.elements,play=$('asmPlay'),back=$('asmReverse'),error=q('.err',f)
  f.onsubmit=e=>e.preventDefault()
  el.duration.min=.25;el.duration.max=120
  const cad=new CadView(q('canvas',f))
  cad.setGrid(false)
  let frames=null,bounds,frame=-1,raf=0,sequence=0,recording=null
  function pauseMovie(){
   cancelAnimationFrame(raf);raf=0
   play.innerHTML=I('play')+'Oynat'
  }
  function show(index,fit=false){
   if(!frames||!$('modal').open||!f.isConnected)return
   el.frame.value=index
   q('output',f).textContent=nice(index*(+el.duration.value||0)/60)+' sn'
   if(index===frame&&!fit)return
   frame=index
   const vertices=current.vertices.slice(),edges=current.edges.slice()
   parts.forEach((c,i)=>{
    const m=frames[index][i]
    for(const j of c.points)vertices[j]=transform(m,current.vertices[j])
    for(let j=c.edgeStart;j<c.edgeStart+c.edgeCount;j++)edges[j]=current.edges[j].map(v=>transform(m,v))
    if(explode&&el.lines.checked){
     let start=c.center,carry=0
     const increment=Math.max(1e-5,10/cad.scale)
     for(let k=1;k<=index;k++){
      const end=transform(frames[k][i],c.center),delta=sub(end,start),length=Math.hypot(...delta)
      if(length>1e-8){
       const at=t=>start.map((x,j)=>x+t*delta[j]/length)
       const stride=Math.max(increment,length/80)
       for(let j=-(carry%stride);j<length;j+=stride){
        const a=Math.max(j,0),b=Math.min(j+stride*.55,length)
        if(b>a)edges.push([at(a),at(b)])
       }
       carry=(length+carry)%stride
      }
      start=end
     }
    }
   })
   vertices.push(...corners(bounds))
   cad.setMesh({vertices,edges,faces:current.faces,components:current.components,bounds},fit)
  }
  async function refresh(){
   pauseMovie()
   const request=++sequence
   el.frame.disabled=play.disabled=back.disabled=true
   if(webm)$('asmWebm').disabled=true
   frames=null;error.textContent=''
   try{
    if(!f.reportValidity())return
    const v=values(f)
    let data
    if(explode)data=steps.length?stepFrames(parts,steps):explodeFrames(v.axis,v.step,v.turn,parts)
    else{
     if(v.from===v.to)throw Error('Farklı iki konum seçin.')
     const res=await api('mesh',{model:{...model(),motionPreview:[+v.from,+v.to]}})
     data=res.mesh.motionFrames
    }
    if(sequence!==request||!f.isConnected||!$('modal').open)return
    frames=data
    const lo=[Infinity,Infinity,Infinity],hi=lo.map(x=>-x)
    for(const frame of frames)parts.forEach((c,i)=>c.box.forEach(pt=>transform(frame[i],pt).forEach((x,k)=>{
      lo[k]=Math.min(lo[k],x);hi[k]=Math.max(hi[k],x)
    })))
    bounds=[lo,hi];el.frame.disabled=play.disabled=back.disabled=false
    if(webm)$('asmWebm').disabled=false
    show(0,true)
   }catch(e){if(sequence===request)error.textContent=errorText(e)}
  }
  function animate(direction){
   if(raf){pauseMovie();return}
   if(!frames||!f.reportValidity())return
   const start=performance.now(),ms=1000*el.duration.valueAsNumber
   const from=(direction>0?frame>=60:frame<=0)?(direction>0?0:60):frame
   play.innerHTML=I('pause')+'Duraklat'
   const tick=now=>{
    if(!f.isConnected||!$('modal').open)return pauseMovie()
    let index=Math.round(from+direction*60*(now-start)/ms)
    if(direction>0?index>=60:index<=0){
     if(!el.loop.checked){show(direction>0?60:0);pauseMovie();return}
     index=(index%60+60)%60
    }
    show(Math.min(60,Math.max(0,index)));raf=requestAnimationFrame(tick)
   }
   raf=requestAnimationFrame(tick)
  }
  play.onclick=()=>animate(1)
  back.onclick=()=>animate(-1)
  if(explode)el.lines.onchange=()=>{const keep=frame;frame=-1;show(keep)}
  if(webm)$('asmWebm').onclick=async()=>{
   if(!frames||!f.reportValidity()||recording)return
   pauseMovie()
   const button=$('asmWebm'),output=document.createElement('canvas')
   output.width=2*Math.ceil(cad.canvas.width/2);output.height=2*Math.ceil(cad.canvas.height/2)
   const ctx=output.getContext('2d'),chunks=[]
   const stream=output.captureStream(30)
   try{
    f.inert=true
    const rec=recording=new MediaRecorder(stream,{mimeType:'video/webm'})
    rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
    const done=new Promise(resolve=>{rec.onstop=resolve})
    const start=performance.now(),duration=el.duration.valueAsNumber*1000
    rec.start()
    while(recording&&f.isConnected&&$('modal').open){
     const t=Math.min(1,(performance.now()-start)/duration)
     const index=Math.round(60*t)
     show(index)
     cad.draw()
     ctx.fillStyle='#fff';ctx.fillRect(0,0,output.width,output.height)
     ctx.drawImage(cad.canvas,0,0)
     button.textContent='%'+Math.round(100*t)
     if(t===1)break
     await new Promise(resolve=>requestAnimationFrame(resolve))
    }
    await new Promise(resolve=>setTimeout(resolve,80))
    if(rec.state!=='inactive')rec.stop()
    await done
    if(!recording||!f.isConnected||!$('modal').open)return
    if(!chunks.length)throw Error('Tarayıcı video kaydını tamamlayamadı.')
    download(new Blob(chunks,{type:'video/webm'}),explode?'_patlatma.webm':'_hareket.webm')
   }catch(e){error.textContent=errorText(e)}
   finally{
    stream.getTracks().forEach(track=>track.stop())
    recording=null;f.inert=false;button.innerHTML=I('out')+'WebM kaydet'
   }
  }
  el.frame.oninput=()=>{pauseMovie();show(+el.frame.value)}
  el.duration.onchange=()=>{pauseMovie();show(frame)}
  for(const input of qa('.asm-params select,.asm-params input:not([name=duration])',f))input.onchange=refresh
  const close=()=>{
   if(!f.isConnected||!$('modal').open){
    sequence++;pauseMovie()
    if(recording?.state==='recording')recording.stop()
    recording=null;cad.destroy();$('modal').removeEventListener('close',close)
   }
  }
  $('modal').addEventListener('close',close)
  if(explode)setupSteps(f,steps,refresh,pauseMovie,error,parts)
  refresh()
 }

 function localMate(id,anchor){
  const a=pose(id),b=pose(anchor),inverse=trans(matrix(b.rotation))
  return {mode:'rigid',target:anchor,position:mul(inverse,sub(a.position,b.position)),rotation:angles(compose(inverse,matrix(a.rotation)))}
 }
 function command(a,b){
  if(mode!=='assembly'||waiting)return
  if($('editor')?.dataset.changed)return showError('Önce değişiklikleri uygulayın veya Esc ile vazgeçin.')
  if(a==='asm-motion7')return window.Motion7.open()
  if(a==='asm-holes7')return Groups7.holes()
  if(a==='asm-path7')return Groups7.pattern({matrix,mul,trans})
  if(a==='asm-groups')return Groups7.edit(b?.dataset.group,localMate)
  if(a==='asm-visibility')return Groups7.inspect()
  if(a==='asm-showall')return Groups7.visibility([])
  if(Groups7.constrained(selected)&&['asm-coupling','asm-suppress','asm-lock','asm-relations'].includes(a))return showError('Bu parça rijit alt montaja bağlı. Önce esnek modu seçin.')
  if(['asm-coupling','asm-lock'].includes(a)&&chosenPart().mate?.mode==='set')return showError('Bu işlem yüz ilişkilerinin yerini alır. Önce bileşenin yüz ilişkilerini kaldırın.')
  const action={'asm-cut':cut,'asm-finish':edgeFinish,'asm-mirror':mirror,'asm-poses':positions,'asm-save-pose':savePose,'asm-manage-pose':managePose,'asm-play':()=>playback(false),'asm-explosion':()=>playback(true),'asm-coupling':coupling,'asm-move':move,'asm-relations':relations,'asm-fixed':toggleFixed,'asm-suppress':toggleMate,'asm-guard':guard,'asm-lock':lock,'asm-components':componentsMenu,'asm-create':create,'asm-export':exportDialog,'asm-insert':()=>chooseFiles(false),'asm-replace':()=>chooseFiles(true),'asm-copy':copyMated}
  return action[a]?.()
 }
 // Pattern parameters live in the anchor's local frame. The editor accepts world
 // coordinates and keeps stable component IDs across edits.
 function pathOffsets(points,count){
  if(points.length<1||points.length>64)throw Error('Yol için 1–64 adet XYZ konumu girin.')
  let start=[0,0,0],s=0
  const legs=points.map(p=>{
   const d=sub(p,start),length=Math.hypot(...d)
   if(!(length>=1e-6))throw Error('Ardışık yol noktaları farklı olmalı.')
   const leg={start,d,s,length};s+=length;start=p
   return leg
  })
  return Array.from({length:count},(_,i)=>{
   const t=s*i/(count-1),leg=legs.find(l=>t<=l.s+l.length)||legs.at(-1)
   return add(leg.start,leg.d.map(x=>x*Math.min(1,(t-leg.s)/leg.length)))
  })
 }
 function arrayPoses(v,origin){
  if(!Number.isInteger(v.count)||v.count<2||v.count>batchSize)throw Error('Tek dizide 2 ile '+batchSize+' arasında parça seçin.')
  const R=matrix(origin.rotation),inv=trans(R),spec={kind:v.kind}
  let axis,center,offsets
  if(v.kind==='path'){
   const points=v.path.trim().split(/\r?\n/).map((line,i)=>{
    const xyz=line.trim().split(/[;\s]+/).map(x=>+x.replace(',','.'))
    if(xyz.length!==3||xyz.some(n=>!Number.isFinite(n)||Math.abs(n)>100000))throw Error((i+1)+'. satıra X Y Z girin.')
    return xyz
   })
   offsets=pathOffsets(points,v.count)
   spec.points=points.map(x=>mul(inv,x))
  }else{
   axis=v.axis==='other'?coords(v,'d'):[...'XYZ'].map(x=>+(v.axis===x))
   const length=Math.hypot(...axis)
   if(!(length>1e-9))throw Error('Dizi ekseni sıfır olamaz.')
   axis=axis.map(x=>x/length);spec.axis=mul(inv,axis)
   spec.step=v.kind==='circle'?v.angle:v.step
   if(v.kind==='circle'){
    center=sub([v.cx,v.cy,v.cz],origin.position)
    spec.center=mul(inv,center);spec.spin=v.spin
   }
  }
  const rows=[],locations=[[0,0,0]]
  for(let i=1;i<v.count;i++){
   const turn=center?axisMatrix(axis,i*v.angle):null
   const d=offsets?offsets[i]:turn?sub(center,mul(turn,center)):axis.map(n=>n*i*v.step)
   if(locations.some(x=>Math.hypot(...sub(d,x))<1e-6))throw Error('Dizi konumları üst üste geliyor. Adımı, merkezi veya yolu değiştirin.')
   locations.push(d)
   const abs=turn&&v.spin?compose(turn,R):R
   rows.push({position:add(origin.position,d),rotation:angles(abs),local:mul(inv,d),relative:angles(compose(inv,abs))})
  }
  return {rows,spec}
 }
 function pattern(group){
  const source=group?.anchor||selected,c=row(project,source),origin=pose(source),saved=group?.pattern
  const limit=batchSize,R=matrix(origin.rotation)
  const size=mesh.bounds[1][0]-mesh.bounds[0][0],kind=saved?.kind||'linear',count=group?.members.length||Math.min(3,limit)
  const axis=saved?.axis?mul(R,saved.axis):[1,0,0]
  const unit=axis.findIndex(x=>Math.abs(x-1)<1e-12&&axis.every(y=>y===x||Math.abs(y)<1e-12))
  const center=saved?.center?add(origin.position,mul(R,saved.center)):[0,0,0]
  const path=saved?.points?.map(x=>mul(R,x).map(n=>+n.toFixed(10)).join(' ')).join('\n')||'50 0 0\n50 50 0'
  const linked=!!group||!Groups7.owner(source),existing=group?.attached||[]
  modal(saved?'Diziyi düzenle':'Parça dizilimi',`<form id="mateArray" class="mate-form">
   <div class="fields"><label class="field">Dizilim<select name="kind">${[['linear','Doğrusal'],['circle','Dairesel'],['path','Kırık yol']].map(([key,title])=>option(key,title,kind)).join('')}</select></label>
    ${fields([['count','Toplam adet',count,'']])}</div>
   <div class="fields"><label class="field">Eksen<select name="axis">${[...'XYZ','other'].map(x=>option(x,x==='other'?'Özel yön':x,'XYZ'[unit]||'other')).join('')}</select></label>
    ${fields([['step','Aralık',kind==='linear'&&saved?saved.step:Math.ceil(size)+5],['angle','Açı adımı',kind==='circle'?saved.step:360/count,'°']])}</div>
   <div id="arrayVector10"><strong>Yön vektörü</strong>${xyz('d',axis,'')}</div>
   <div class="axes">${fields(center.map((x,i)=>['c'+'xyz'[i],'Merkez '+'XYZ'[i],+x.toFixed(10)]))}</div>
   <label class="check"><input type="checkbox" name="spin" ${saved?.spin===false?'':'checked'}>Kopyaları eksen çevresinde döndür</label>
   <label class="field">Başlangıca göre XYZ farkları · mm<textarea name="path" rows="4">${esc(path)}</textarea></label>
   ${saved?'':`<label class="check"><input type="checkbox" name="link" ${linked?'checked':'disabled'}>Konumları kaynağa bağla</label>`}
   <small id="arrayHelp10"></small>
   <div class="arrayList10"><table><thead><tr><th>Adet</th><th>X mm</th><th>Y mm</th><th>Z mm</th></tr></thead><tbody></tbody></table></div>
   <div role="alert" class="err"></div><div class="actions">${saved?btn('asm-groups','assembly','Alt montaj'):btn('asm-path7','pattern','Yol veya noktalar')}${confirmBtn(saved?'Güncelle':'Dizilimi oluştur')}</div></form>`)
  const f=$('mateArray'),el=f.elements,error=q('.err',f),body=q('tbody',f)
  if(saved)q('[data-do="asm-groups"]',f).dataset.group=group.id
  el.count.min=2;el.count.max=limit;el.count.step=1
  function show(){
   const circ=el.kind.value==='circle',path=el.kind.value==='path',custom=!path&&el.axis.value==='other'
   for(const [names,visible] of [[['path'],path],[['cx','cy','cz','spin','angle'],circ],[['step'],!circ&&!path],[['axis'],!path],[['d0','d1','d2'],custom]]){
    for(const name of names){
     const input=el[name]
     input.disabled=!visible
     input.closest('label').hidden=!visible
    }
   }
   $('arrayVector10').hidden=!custom
   error.textContent='';body.innerHTML=''
   const v=values(f)
   $('arrayHelp10').textContent='Bu dizide '+c.name+' dahil en çok '+limit+' parça. '+(c.source30?(saved||v.link?'Konumlar ana parçayı izler. ':'Konumlar bağımsızdır. ')+'Geometri kaynağa bağlıdır. ':saved||v.link?'Konumlar ana parçayı izler. Geometriler ayrı tutulur. ':linked?'Kopyalar bağımsız kalır. ':'Mevcut alt montajda bağımsız kopyalar oluşturulur. ')+(v.count<=existing.length?'Eksilen kopyalar montajda bağımsız kalır. ':'')+(path?'İlk nokta 0 0 0. Her satır başlangıca göre bir noktadır.':'')
   if(!f.checkValidity())return
   try{
    const plan=arrayPoses(v,origin)
    body.innerHTML=[origin,...plan.rows].map((r,i)=>'<tr><td>'+(i+1)+'</td>'+r.position.map(x=>'<td>'+nice(x)+'</td>').join('')+'</tr>').join('')
    return plan
   }catch(e){error.textContent=errorText(e)}
  }
  el.kind.onchange=()=>{if(el.kind.value==='circle')el.axis.value='Z';show()}
  el.count.onchange=()=>{if(el.count.validity.valid&&el.kind.value==='circle'&&!saved)el.angle.value=360/+el.count.value;show()}
  f.oninput=show;show()
  f.onsubmit=async e=>{
   e.preventDefault()
   if(f.inert||waiting)return
   const plan=show()
   if(!plan)return
   const v=values(f),p=clone(project),ids=[]
   f.inert=true
   try{
    if(plan.rows.length>existing.length)checkBatch(plan.rows.length-existing.length,c)
    for(const [i,item] of plan.rows.entries()){
     const id=existing[i]||newId()
     const copy=existing[i]?row(p,id):{...clone(c),id,name:cleanName(c.name+' '+(i+2))}
     const mate=saved||v.link?{mode:'rigid',target:source,position:item.local,rotation:item.relative}:null
     Object.assign(copy,{fixed:false,mate,position:item.position,rotation:item.rotation})
     if(!existing[i])p.model.components.push(copy)
     ids.push(id)
    }
    for(const id of existing.slice(ids.length)){
     const part=world(row(p,id));part.mate=null
    }
    if(saved||v.link){
     let g
     if(saved)g=p.model.groups.find(x=>x.id===group.id)
     else{
      let n=1
      while(p.model.groups?.some(x=>x.name==='Dizi '+n))n++
      g={id:newId(),name:'Dizi '+n}
      ;(p.model.groups??=[]).push(g)
     }
     Object.assign(g,{anchor:source,rigid:true,members:[source,...ids],attached:ids,pattern:plan.spec})
    }
    if(await commit(p,source)&&f.isConnected)$('modal').close()
   }catch(e){error.textContent=errorText(e)}finally{f.inert=false}
  }
 }
 return {batchSize,checkBatch,tools,command,render,pattern,fixBlock,geometry:{mul,trans,compose,arrayPoses,deltaPose,matrix,angles,axisMatrix,stepFrames,transform}}
})()

