/* One level of virtual child assemblies. Group ownership is independent of
   component order. The same mate graph drives CAD, STEP, motion and FCStd. */
window.Groups7=(()=>{
 'use strict'
 const groups=()=>model()?.groups||[]
 const owner=id=>groups().find(g=>g.members.includes(id))
 const pose=id=>mesh.components.find(x=>x.id===id)
 const lookup=(rows,id)=>rows.find(r=>r.id===id)
 const option=(id,text,pick)=>`<option value="${esc(id)}" ${id===pick?'selected':''}>${esc(text)}</option>`
 const constrained=id=>{
  const group=owner(id)
  return group?.rigid&&id!==group.anchor?group:null
 }
 const links=mate=>mate?.mode==='set'?mate.constraints:mate?[mate]:[]
 const external=(mate,ids)=>links(mate).some(r=>!ids.includes(r.target))
 const label=mate=>mate.mode==='set'?mate.constraints.length+' ilişki':'Bağlı'
 // The outer target follows the first surviving relation. Each inner target
 // remains a local part ID, even when paste allocates fresh IDs in another file.
 function remap(mate,ids,partial=false){
  const mapped=[]
  for(const r of links(mate)){
   if(ids.has(r.target))mapped.push({...r,target:ids.get(r.target)})
   else if(!partial)throw Error('Dosyada çözülemeyen dış referans var.')
  }
  if(!mapped.length)return null
  return mate.mode==='set'?{...mate,target:mapped[0].target,constraints:mapped}:mapped[0]
 }
 const title=c=>c.name+(c.fixed?' · Sabit':c.mate?.suppressed?' · Bastırıldı':c.mate?' · '+label(c.mate):'')
 function tree(){
  const parts=components(),hidden=new Set(model().hiddenParts)
  const emitted=new Set(),list=[],byId=new Map(parts.map(c=>[c.id,c])),byGroup=new Map()
  for(const g of groups())for(const id of g.members)byGroup.set(id,g)
  function node(c,g){
   const tag=hidden.has(c.id)?'Gizli':g?.anchor===c.id?'Ana':c.fixed?'Sabit':c.mate?.suppressed?'Pasif':c.mate?label(c.mate):'Serbest'
   return treeNode(c.id,hidden.has(c.id)?'eye':c.fixed?'lock':c.mate?'link':'cube',c.name,tag)
  }
  if(parts.length>500){
   const start=Math.max(0,Math.floor(parts.findIndex(c=>c.id===selected)/150)*150)
   if(hidden.size)list.push(btn('asm-showall','eye','Gizlileri göster · '+hidden.size,'subLink'))
   list.push('<label class="field">Bileşen ara<input id="find42" type="search" placeholder="Ad, grup veya sıra numarası"></label><div id="hits42"></div>')
   const page=from=>'<button type="button" data-do="node" data-id="'+esc(parts[from].id)+'" class="subLink">'+(from<start?'‹ Önceki':'Sonraki ›')+'</button>'
   list.push('<div class="actions">'+(start?page(start-150):'')+'<small>'+(start+1)+'–'+Math.min(start+150,parts.length)+' / '+parts.length+'</small>'+(start+150<parts.length?page(start+150):'')+'</div>')
   const render=rows=>rows.map(c=>node(c,byGroup.get(c.id))).join('')
   queueMicrotask(()=>{
    const el=$('find42');if(!el||components()!==parts)return
    el.oninput=()=>{
     const word=el.value.trim().toLocaleLowerCase('tr-TR')
     const rows=word?parts.filter((c,i)=>String(i+1)===word||[c.name,byGroup.get(c.id)?.name||''].some(x=>x.toLocaleLowerCase('tr-TR').includes(word))):[]
     $('hits42').innerHTML=word?'<small>'+rows.length+' sonuç · İlk 50</small>'+render(rows.slice(0,50)):''
     $('page42').hidden=!!word
    }
   })
   return list.join('')+'<div id="page42">'+render(parts.slice(start,start+150))+'</div>'
  }
  for(const c of parts){
   const g=byGroup.get(c.id)
   if(!g)list.push(node(c))
   else if(!emitted.has(g.id)){
    emitted.add(g.id)
    list.push(`<button class="subHead" data-do="asm-groups" data-group="${esc(g.id)}" title="${esc(g.name)}">${I('assembly')}<span class="el">${esc(g.name)}</span><small>${g.rigid?'Rijit':'Esnek'} · ${g.members.length}</small></button>
     <div class="branch subBranch">${g.members.map(id=>node(byId.get(id),g)).join('')}</div>`)
   }
  }
  if(hidden.size)list.push(btn('asm-showall','eye','Gizlileri göster · '+hidden.size,'subLink'))
  return list.join('')
 }
 // Ignore hidden triangles only for viewport operations and picking. Preserve
 // original plane identifiers, component ordering and full-resolution exports.
 function filtered(data){
  const hidden=new Set(model()?.hiddenParts)
  if(!data?.components?.length||!hidden.size)return data
  const out={...data,vertices:[],edges:[],faces:[],components:[],facePlanes:[],faceSources:[],edgeLengths42:[],edgeRefs:[]}
  delete out.bounds
  const vertices=new Map()
  function point(k){
   if(!vertices.has(k)){vertices.set(k,out.vertices.length);out.vertices.push(data.vertices[k])}
   return vertices.get(k)
  }
  for(const c of data.components){
   const copy={...c,faceStart:out.faces.length,edgeStart:out.edges.length}
   out.components.push(copy)
   if(hidden.has(c.id)){copy.faceCount=0;copy.edgeCount=0;continue}
   for(let j=c.faceStart;j<c.faceStart+c.faceCount;j++){
    out.faces.push(data.faces[j].map(point))
    out.facePlanes.push(data.facePlanes[j]);out.faceSources.push(data.faceSources[j])
   }
   for(let j=c.edgeStart;j<c.edgeStart+c.edgeCount;j++){
    out.edges.push(data.edges[j])
    out.edgeLengths42.push(data.edgeLengths42?.[j]);out.edgeRefs.push(data.edgeRefs?.[j])
   }
  }
  return out
 }
 function panel(c){
  const g=constrained(c.id)
  if(!g)return false
  const base=lookup(components(),g.anchor)
  $('right').innerHTML=rightTitle('lock',c.name,g.name)+'<div class="pane">'+
   kv('Alt montaj','Rijit')+kv('Ana bileşen',esc(base.name))+kv('Konum',pose(c.id).position.map(nice).join(' / '))+
   '<div class="actions">'+btn('asm-groups','assembly','Düzenle')+
   `<button type="button" data-do="node" data-id="${esc(base.id)}" class="primary">${I('cube')}Ana parçayı seç</button></div>`+errorBox+'</div>'
  return true
 }
 function beforeDelete(p,id){
  const g=owner(id)
  if(g){
   showError('Önce Alt montaj ile bu parçayı üst düzeye çıkarın veya grubu dağıtın.')
   return false
  }
  if(p.model.explosion10){
   for(const s of p.model.explosion10){
    if(s.reference===id&&s.kind!=='linear'){
     showError('Bu bileşen bir patlatma adımının merkezi. Önce adımın merkezini değiştirin.')
     return false
    }
    s.members=s.members.filter(x=>x!==id)
    if(s.kind==='linear')s.reference=s.members[0]
   }
   p.model.explosion10=p.model.explosion10.filter(s=>s.members.length)
  }
  // Keep constraints to surviving targets and seed any newly free degrees
  // of freedom from the solved pose, not the pose before the first mate.
  for(const c of p.model.components){
   const m=c.mate
   if(m?.mode!=='set'||!m.constraints.some(r=>r.target===id))continue
   const world=pose(c.id)
   if(!world){showError('Bağlı bileşenin konumu bulunamadı.');return false}
   const remaining=m.constraints.filter(r=>r.target!==id)
   c.mate=remaining.length?{...m,target:remaining[0].target,constraints:remaining}:null
   c.position=world.position.slice();c.rotation=world.rotation.slice()
  }
  if(p.model.hiddenParts){
   const hidden=p.model.hiddenParts.filter(key=>key!==id)
   p.model.hiddenParts=hidden.length<components().length-1?hidden:[]
  }
  return true
 }
 async function visibility(hidden,preferred=selected){
  const p=clone(project),first=components().find(c=>!hidden.includes(c.id))
  if(!first)throw Error('En az bir bileşen görünür kalmalı.')
  p.model.hiddenParts=hidden
  return apply(p,hidden.includes(preferred)?first.id:preferred,true,'edit',true)
 }
 function inspect(){
  const rows=components(),hidden=new Set(model().hiddenParts)
  const focus=owner(selected)
  modal('Bileşen görünürlüğü',`<form id="subVisible" class="subForm">
   <div class="subPair"><label class="field">Ara<input type="search" name="search" placeholder="Parça veya alt montaj"></label>
    <label class="field">Sırala<select name="order"><option value="tree">Montaj sırası</option><option value="name">Parça adı</option><option value="size">Hacim · büyükten küçüğe</option><option value="group">Alt montaj</option><option value="faces">Üçgen sayısı</option></select></label></div>
   <div class="subTools"><button type="button" id="subOnly">Seçimi yalıt</button><button type="button" id="subHide">Seçimi gizle</button>
   ${focus?'<button type="button" id="subUnit">Alt montajı yalıt</button>':''}<button type="button" id="subAll">Tümünü göster</button></div>
   <div class="subTable"><table><thead><tr><th>Görünür</th><th>Bileşen</th><th>cm³</th><th>Üçgen</th></tr></thead><tbody></tbody></table></div>
   <span id="subCount"></span><p>Gizli parçalar çakışma, kütle, hareket, teknik resim ve dışa aktarıma dahildir.</p>
   ${footer('Uygula')}</form>`)
  const form=$('subVisible'),el=form.elements,table=q('tbody',form)
  const data=rows.map((c,i)=>({i,id:c.id,name:c.name,group:owner(c.id)?.name||'',size:mesh.massParts[i].volume/1000,faces:pose(c.id).faceCount}))
  function count(){
   $('subCount').textContent=(rows.length-hidden.size)+' / '+rows.length+' görünür'
   q('[type=submit]',form).disabled=hidden.size===rows.length
  }
  function refresh(){
   const text=el.search.value.toLocaleLowerCase('tr'),key=el.order.value
   const list=data.filter(c=>(c.name+' '+c.group).toLocaleLowerCase('tr').includes(text))
   if(key!=='tree')list.sort((a,b)=>typeof a[key]==='number'?b[key]-a[key]:a[key].localeCompare(b[key],'tr'))
   table.innerHTML=list.map(c=>`<tr class="${c.id===selected?'subOn':''}">
    <td><input type="checkbox" data-n="${c.i}" aria-label="${esc(c.name)}" ${hidden.has(c.id)?'':'checked'}></td>
    <td>${esc(c.name)}<small>${esc(c.group)}</small></td><td>${nice(c.size)}</td><td>${c.faces}</td></tr>`).join('')
   count()
  }
  table.onchange=e=>{
   const id=data[+e.target.dataset.n].id
   if(e.target.checked)hidden.delete(id);else hidden.add(id)
   count()
  }
  function isolate(keys){
   hidden.clear()
   for(const row of rows)if(!keys.includes(row.id))hidden.add(row.id)
   el.search.value='';refresh()
  }
  $('subOnly').onclick=()=>isolate([selected])
  $('subHide').onclick=()=>{hidden.add(selected);refresh()}
  $('subAll').onclick=()=>{hidden.clear();refresh()}
  if(focus)$('subUnit').onclick=()=>isolate(focus.members)
  el.search.oninput=el.order.onchange=refresh;refresh()
  form.onsubmit=e=>processForm(e,()=>visibility(rows.filter(c=>hidden.has(c.id)).map(c=>c.id)))
 }
 function footer(text){
  return '<div role="alert" class="err"></div><div class="actions">'+btn('close','close','Vazgeç')+confirmBtn(text)+'</div>'
 }
 async function processForm(event,action){
  event.preventDefault()
  const f=event.currentTarget.closest('form'),err=q('.err',f)
  if(waiting||f.inert)return
  f.inert=true;err.textContent=''
  try{
   if(await action()!==false&&f.isConnected)$('modal').close()
  }catch(e){err.textContent=errorText(e)}
  finally{f.inert=false}
 }
 // Release only links created for the rigid group, in their solved world poses.
 // The user's mates (even original rigid constraints) are deliberately retained.
 function release(p,g){
  if(!g)return
  for(const id of g.attached||[]){
   const c=lookup(p.model.components,id),world=pose(id)
   if(c.mate?.target!==g.anchor||c.mate.mode!=='rigid')throw Error('Alt montaj kilidi değişti.')
   Object.assign(c,{mate:null,position:world.position.slice(),rotation:world.rotation.slice()})
  }
 }
 function assemble(p,g,anchor,localMate){
  if(!g.members.includes(anchor))throw Error('Ana bileşeni seçin.')
  Object.assign(g,{rigid:true,anchor,attached:[]})
  const rows=p.model.components
  for(const id of g.members){
   const c=lookup(rows,id)
   if(id===anchor)continue
   if(c.mate?.mode==='set')throw Error(c.name+' yüz ilişkilerini kullanıyor. Esnek modu seçin veya bu parçayı ana bileşen yapın.')
   if(c.fixed||c.mate?.suppressed||external(c.mate,g.members))
    throw Error(c.name+' sabit veya başka bir referansa bağlı. Ana bileşeni değiştirin ya da esnek modu seçin.')
   if(!c.mate){
    c.mate=localMate(id,anchor)
    g.attached.push(id)
   }
  }
 }
 function defaultName(){
  let i=1
  while(groups().some(g=>g.name==='Alt montaj '+i))i++
  return 'Alt montaj '+i
 }
 function edit(id,localMate){
  const current=lookup(groups(),id||owner(selected)?.id)
  modal('Alt montaj',`<form class="subForm" id="subEdit">
   <div class="subPair"><label class="field">Alt montaj<select name="group">${option('','Yeni alt montaj',current?.id||'')+groups().map(g=>option(g.id,g.name,current?.id)).join('')}</select></label>
   <label class="field">Ad<input name="label" type="text" required maxlength="64"></label></div>
   <div class="subPair"><label class="field">Çözüm<select name="kind"><option value="rigid">Rijit</option><option value="flex">Esnek</option></select></label>
   <label class="field">Ana bileşen<select name="anchor"></select></label></div>
   <p id="subHelp"></p><button type="button" id="subPatternEdit10" hidden>Diziyi düzenle</button>
   <div class="subTools"><strong>Bileşenler</strong><button type="button" id="subSelectAll">Tümünü seç</button><button type="button" id="subClear">Temizle</button></div>
   <div id="subRows" class="asm-check"></div>
   <p>İşareti kaldırılan bileşenler üst düzeye çıkar. Mevcut ilişkiler korunur.</p>
   <div class="subTools"><button type="button" id="subImport">${I('open')}Dosyadan ekle</button>
    <button type="button" id="subExport">${I('save')}Ayrı kaydet</button>
    <button type="button" id="subDissolve">${I('back')}Dağıt</button></div>
   ${footer('Uygula')}</form>`)
  const form=$('subEdit'),el=form.elements,err=q('.err',form)
  const group=()=>lookup(groups(),el.group.value)
  const members=()=>qa('input:checked',$('subRows')).map(e=>components()[+e.dataset.n].id)
  function update(reset){
   err.textContent=''
   const g=group(),ids=members(),rows=components().filter(c=>ids.includes(c.id))
   const active=el.kind.value==='rigid',preferred=reset?g?.anchor:el.anchor.value
   const defaultKey=rows.find(c=>c.fixed||c.mate?.suppressed||external(c.mate,ids)&&!g?.attached?.includes(c.id))||
    rows.find(c=>c.mate?.mode==='set')||
    rows.find(c=>!c.mate||g?.attached?.includes(c.id))||rows[0]
   const pick=ids.includes(preferred)?preferred:defaultKey?.id
   el.anchor.disabled=!active
   el.anchor.innerHTML=rows.map(c=>option(c.id,c.name,pick)).join('')
   $('subHelp').textContent=active?'Ana parçayı taşıyınca diğerleri izler. Tek sabit veya dış referanslı parça ana bileşen olmalı.':'Parçalar kendi ilişkilerine göre hareket eder. Grubun oluşturduğu kilitler çözülür.'
  }
  function renderRows(){
   const g=group()
   el.label.value=g?.name||defaultName()
   el.kind.value=g&&!g.rigid?'flex':'rigid'
   $('subExport').hidden=$('subDissolve').hidden=!g
   $('subPatternEdit10').hidden=!g?.pattern
   $('subPatternEdit10').onclick=()=>AssemblyTools.pattern(g)
   $('subDissolve').innerHTML=I('back')+(g?.pattern?'Diziyi çöz':'Dağıt')
   $('subSelectAll').disabled=$('subClear').disabled=el.kind.disabled=!!g?.pattern
   $('subRows').innerHTML=components().map((c,i)=>{
    const parent=owner(c.id),available=!parent||parent===g
    const include=g?parent===g:c.id===selected&&!parent
    return `<label><input type="checkbox" data-n="${i}" ${include?'checked':''} ${available?'':'disabled'}>${esc(title(c))}${available?'':' · '+esc(parent.name)}</label>`
   }).join('')
   update(true)
   if(g?.pattern){
    el.anchor.disabled=true
    for(const e of qa('input',$('subRows')))e.disabled=true
    $('subHelp').textContent='Kopya konumları ana parçaya bağlı. Diziyi çöz ile kopyaları geçerli konumlarında serbest bırakın.'
   }
  }
  el.group.onchange=renderRows;renderRows()
  el.kind.onchange=()=>update(false)
  $('subRows').onchange=()=>update(true)
  const check=on=>{for(const input of qa('input:enabled',$('subRows')))input.checked=on;update(true)}
  $('subSelectAll').onclick=()=>check(true)
  $('subClear').onclick=()=>check(false)
  $('subImport').onclick=importGroup
  $('subExport').onclick=e=>processForm(e,async()=>{
   const g=group(),rows=components().filter(c=>g.members.includes(c.id))
   if(rows.some(c=>external(c.mate,g.members)))throw Error('Dış ilişki var. Önce grup dışındaki referansı kaldırın.')
   const data={version:8,name:g.name,model:{components:rows,groups:[g]}}
   download(new Blob([JSON.stringify(data)],{type:'application/json'}),'_'+cleanName(g.name)+'.eksen')
   return false
  })
  $('subDissolve').onclick=e=>processForm(e,async()=>{
    const p=clone(project),g=group()
    release(p,g)
    p.model.groups=p.model.groups.filter(x=>x.id!==g.id)
    return apply(p,selected,false,'edit',true)
  })
  form.onsubmit=e=>processForm(e,async()=>{
   const p=clone(project),old=group(),g={id:old?.id||newId(),name:el.label.value.trim(),members:members(),rigid:false}
   if(old?.pattern){
    lookup(p.model.groups,old.id).name=g.name
    return apply(p,old.anchor,false,'edit',true)
   }
   if(!g.members.length)throw Error('En az bir parça seçin. Tümünü çıkarmak için Dağıt kullanın.')
   release(p,old)
   if(el.kind.value==='rigid')assemble(p,g,el.anchor.value,localMate)
   if(old)p.model.groups=p.model.groups.map(x=>x.id===old.id?g:x)
   else(p.model.groups??=[]).push(g)
   return apply(p,g.anchor||g.members[0],false,'edit',true)
  })
 }
 function importGroup(){
  modal('Dosyadan alt montaj ekle',`<form class="subForm" id="subFile">
   <label class="field">Eksen montajı<input type="file" name="file" accept=".eksen,.json" required></label>
   <label class="field">Alt montaj adı<input type="text" name="label" required maxlength="64"></label>
   <div class="axes">${fields([['x','X farkı',0],['y','Y farkı',0],['z','Z farkı',0]])}</div>
   <p>Parçalar ve ilişkiler gömülü kopya olarak eklenir. Kaynak montajın kayıtlı konumları ve paftaları aktarılmaz. Bir alt seviye desteklenir.</p>
   ${footer('Ekle')}</form>`)
  const form=$('subFile'),el=form.elements
  el.file.onchange=()=>{el.label.value=cleanName(el.file.files[0]?.name.replace(/\.[^.]+$/,'')||defaultName()).slice(0,64)}
  form.onsubmit=e=>processForm(e,async()=>{
   const file=el.file.files[0]
   if(!file?.size||file.size>32*1024**2)throw Error('0–32 MB arası bir montaj seçin.')
   let src
   try{src=JSON.parse((await file.text()).replace(/^\uFEFF/,''))}
   catch{throw Error('Eksen proje dosyası okunamadı.')}
   if(![1,2,3,4,5,6,7,8].includes(src?.version)||!Array.isArray(src?.model?.components))throw Error('Bir Eksen montajı seçin.')
   const data=await api('mesh',{model:src.model})
   const group=data.model.groups?.[0],rows=data.model.components
   if(group&&group.members.length!==rows.length)throw Error('İç içe alt montaj desteklenmiyor. Önce kaynak montajdaki grupları dağıtın.')
   const p=clone(project),delta=[el.x,el.y,el.z].map(x=>x.valueAsNumber)
   const ids=new Map(rows.map(c=>[c.id,newId()]))
   for(const c of rows){
    const m=c.mate=remap(c.mate,ids)
    Object.assign(c,partCam(lookup(src.model.components,c.id),c.model))
    c.id=ids.get(c.id)
    c.position=c.position.map((v,i)=>v+delta[i])
    if(m){
     if(['gear','rack','linear','belt','cardan'].includes(m.mode))m.position=m.position.map((v,i)=>v+delta[i])
     if(m.mode==='linear')m.reference+=delta['XYZ'.indexOf(m.inputAxis)]
    }
    p.model.components.push(c)
   }
   const g={id:newId(),name:el.label.value.trim(),rigid:group?.rigid||false,members:group?group.members.map(id=>ids.get(id)):rows.map(c=>c.id)}
   if(g.rigid)Object.assign(g,{anchor:ids.get(group.anchor),attached:group.attached.map(id=>ids.get(id))})
   if(group?.pattern)g.pattern=clone(group.pattern)
   ;(p.model.groups??=[]).push(g)
   return apply(p,g.anchor||g.members[0],true,'edit',true)
  })
 }
 const bores=c=>mesh.cylinders.filter(s=>s.component===c.id&&s.closed&&s.internal)
 const delta=(a,b)=>a.map((v,i)=>v-b[i])
 const translate=(a,b)=>a.map((v,i)=>v+b[i])
 const times=(a,b)=>a.map(v=>v*b)
 const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0)
 const norm=v=>Math.hypot(...v)
 const fmt=x=>Number(x.toFixed(5)).toLocaleString('tr-TR',{maximumFractionDigits:5})
 const axisLabel=c=>'Yüz '+c.face+' · Ø'+fmt(2*c.radius)+' · '+c.center.map(fmt).join(' / ')
 function compareAxes(a,b){
  // Distance to the reference axis is convex along a straight line. The
  // maximum over the measured cylindrical span occurs at one of its ends.
  const radial=v=>norm(delta(v,times(a.axis,dot(a.axis,v))))
  const center=delta(b.center,a.center),half=times(b.axis,b.length/2)
  const error=Math.max(radial(delta(center,half)),radial(translate(center,half)))
  const angle=Math.acos(Math.min(1,Math.abs(dot(a.axis,b.axis))))*180/Math.PI
  return {a,b,error,angle,offset:radial(center)}
 }
 function holes(){
  const parts=components(),sources=parts.filter(c=>bores(c).length)
  const targets=parts.filter(c=>mesh.cylinders.some(s=>s.component===c.id&&s.closed))
  if(!sources.length||targets.length<2)return msg('Ayrı parçalarda bir tam delik ile ikinci bir delik veya silindir gerekli.',true,4500)
  const selectedId=sources.some(x=>x.id===selected)?selected:sources[0].id
  modal('Delik hizalama',`<form class="subForm" id="subHoles">
   <div class="subPair"><label class="field">Referans parça<select name="a">${sources.map(c=>option(c.id,c.name,selectedId)).join('')}</select></label>
   <label class="field">Karşı parça<select name="b"></select></label></div>
   <label class="field">Referans deliği<select name="hole"></select></label>
   <div class="subPair"><label class="field">Karşı yüz<select name="type"><option value="inside">Delik</option><option value="outside">Dış silindir</option></select></label>
   ${fields([['tol','Radyal sınır',.05]])}</div>
   <div class="subTable"><table><thead><tr><th>Yüz</th><th>Ø</th><th>Açı °</th><th>Merkez</th><th>En büyük</th><th>Eksen</th></tr></thead><tbody></tbody></table></div>
   <p>Merkez ve en büyük sapma, karşı silindirin ekseninden referans doğrusuna mm cinsinden ölçülür. Geçme veya çarpışma değerlendirilmez.</p>
   <div class="actions">${btn('close','close','Kapat')}<button id="subAxesCSV" type="button" class="primary">${I('out')}CSV kaydet</button></div>
   </form>`)
  const f=$('subHoles'),el=f.elements,body=q('tbody',f),csv=$('subAxesCSV')
  let rows=[]
  el.tol.min=0;el.tol.max=100000
  f.onsubmit=e=>e.preventDefault()
  function render(){
   const a=bores(lookup(parts,el.a.value)).find(s=>s.face===+el.hole.value)
   const candidates=mesh.cylinders.filter(s=>s.component===el.b.value&&s.closed&&s.internal===(el.type.value==='inside'))
   rows=candidates.map(s=>compareAxes(a,s)).sort((x,y)=>x.error-y.error)
   csv.disabled=!rows.length||!el.tol.validity.valid
   body.innerHTML=rows.map(({b,error,angle,offset})=>`<tr><td>${b.face}</td><td>${fmt(2*b.radius)}</td><td>${fmt(angle)}</td><td>${fmt(offset)}</td><td>${fmt(error)}</td><td>${csv.disabled?'—':error<=el.tol.valueAsNumber+1e-8?'Uygun':'Aşıldı'}</td></tr>`).join('')||'<tr><td colspan="6">Uygun yüz bulunamadı.</td></tr>'
  }
  function type(){
   el.type.value=bores(lookup(parts,el.b.value)).length?'inside':'outside'
   render()
  }
  function source(){
   el.hole.innerHTML=bores(lookup(parts,el.a.value)).map(s=>option(s.face,axisLabel(s))).join('')
   el.b.innerHTML=targets.filter(c=>c.id!==el.a.value).map(c=>option(c.id,c.name,el.b.value)).join('')
   type()
  }
  csv.onclick=()=>{
   const text=[['Referans yüz','Karşı yüz','Çap mm','Açı derece','Merkez mm','En büyük mm','Sınır mm','Eksen'],
    ...rows.map(({a,b,error,angle,offset})=>[a.face,b.face,fmt(2*b.radius),fmt(angle),fmt(offset),fmt(error),fmt(el.tol.valueAsNumber),error<=el.tol.valueAsNumber+1e-8?'Uygun':'Aşıldı'])]
   download(new Blob(['\ufeff'+text.map(row=>row.join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'_hizalama.csv')
  }
  el.a.onchange=source;el.b.onchange=type;el.hole.onchange=el.type.onchange=el.tol.oninput=render
  source()
 }
 function along(text,total){
  const lines=text.trim().split(/\r?\n/)
  if(lines.length>64)throw Error('Yol en çok 64 satır olabilir.')
  const points=[[0,0,0],...lines.map((s,i)=>{
   const a=s.trim().split(/[;\s]+/).map(x=>x?Number(x.replace(',','.')):NaN)
   if(a.length!==3||a.some(n=>!Number.isFinite(n)||Math.abs(n)>100000))throw Error((i+1)+'. satıra X Y Z girin.')
   return a
  })]
  let length=0
  const legs=points.slice(1).map((x,i)=>{
   const p=points[i],v=delta(x,p),d=norm(v),start=length
   if(d<.00001)throw Error('Ardışık noktalar farklı olmalı.')
   length+=d;return {p,v,d,start}
  })
  return Array.from({length:total},(_,i)=>{
   const t=length*i/(total-1),edge=legs.find(e=>t<=e.start+e.d+1e-10)||legs.at(-1)
   return translate(edge.p,times(edge.v,(t-edge.start)/edge.d))
  })
 }
 function pattern({matrix,mul,trans}){
  const c=chosenPart(),origin=pose(c.id),limit=AssemblyTools.batchSize
  const loops=[]
  for(const ref of components()){
   const hits=bores(ref)
   for(const seed of hits){
    const family=hits.filter(h=>Math.abs(h.radius-seed.radius)<1e-5&&Math.abs(h.length-seed.length)<1e-5&&Math.abs(dot(seed.axis,h.axis))>1-1e-8)
    if(family.length>=2&&family[0]===seed)
     loops.push({name:ref.name+' · Ø'+fmt(seed.radius*2)+' · '+family.length+' delik',coords:family.map(x=>x.center)})
   }
   const frame=pose(ref.id)
   for(const [i,s] of [ref.model.base,...(ref.model.operations||[])].entries()){
    if(!s||s.node?.off||s.kind!=='extrude'||s.start)continue
    const guides=(s.guides||[]).filter(x=>x.kind==='point')
    if(guides.length<2)continue
    const coords=guides.map(g=>{
     const [x,y]=g.points[0],v=s.plane?
      translate(translate(s.plane.origin,times(s.plane.normal,s.z||0)),translate(times(s.plane.u,x),times(s.plane.v,y))):
      [x,y,s.z||0]
     return translate(frame.position,mul(matrix(frame.rotation),v))
    })
    loops.push({name:ref.name+' · Eskiz '+(i+1)+' · '+coords.length+' nokta',coords})
   }
  }
  for(const g of groups())if(g.members.length>=2)
   loops.push({name:g.name+' · '+g.members.length+' bileşen orijini',coords:g.members.map(id=>pose(id).position)})
  modal('Yola veya noktalara göre diz',`<form class="subForm" id="subPattern">
   <label class="field">Dizilim kaynağı<select name="source"><option value="">Kırık yol · XYZ</option>${loops.map((g,i)=>option(i,g.name)).join('')}</select></label>
   <label class="field">Dünya yönlerinde X Y Z farkları · mm<textarea name="path" rows="4">50 0 0
50 50 0</textarea></label>
   <div class="subPair">${fields([['total','Toplam adet',Math.min(3,limit),'']])}<label class="field">Başlangıç noktası<select name="seed"></select></label></div>
   <label class="check"><input type="checkbox" name="bind" checked> Kopyaları kaynak parçaya rijit bağla</label>
   ${owner(c.id)?'':'<label class="check"><input type="checkbox" name="unit" checked> Diziyi alt montaj olarak grupla</label>'}
   <p>${esc(c.name)} yerinde kalır. Yol başlangıcı 0 0 0. Nokta dizisinde ilk noktayı mevcut parçaya denk getirin. Noktalar değişirse diziyi yeniden oluşturun.</p>
   <div class="subTable"><table><thead><tr><th>Kopya</th><th>X mm</th><th>Y mm</th><th>Z mm</th></tr></thead><tbody></tbody></table></div>
   ${footer('Dizilimi oluştur')}</form>`)
  const form=$('subPattern'),el=form.elements,body=q('tbody',form),err=q('.err',form)
  el.total.min=2;el.total.max=limit;el.total.step=1
  function offsets(){
   const g=el.source.value===''?null:loops[+el.source.value]
   if(!g&&(!Number.isInteger(el.total.valueAsNumber)||el.total.valueAsNumber<2||el.total.valueAsNumber>limit))throw Error('Tek dizide 2 ile '+limit+' arasında parça seçin.')
   const coords=g?g.coords:along(el.path.value,el.total.valueAsNumber),seed=g?+el.seed.value:0
   if(coords.length>limit)throw Error('Kaynak dahil en çok '+limit+' konum seçin.')
   if(coords.some((pt,i)=>coords.slice(0,i).some(q=>norm(delta(pt,q))<1e-6)))throw Error('Konumlar üst üste geliyor.')
   return coords.filter((_,i)=>i!==seed).map(pt=>delta(pt,coords[seed]))
  }
  function update(){
   err.textContent='';body.innerHTML=''
   if(!form.checkValidity())return
   try{
    body.innerHTML=offsets().map((v,i)=>'<tr><td>'+(i+1)+'</td>'+translate(origin.position,v).map(x=>'<td>'+fmt(x)+'</td>').join('')+'</tr>').join('')
   }catch(e){err.textContent=errorText(e)}
  }
  function source(){
   const path=el.source.value===''
   for(const key of ['path','total','seed']){
    el[key].disabled=key==='seed'?path:!path
    el[key].closest('label').hidden=el[key].disabled
   }
   if(!path){
    const coords=loops[+el.source.value].coords
    el.seed.innerHTML=coords.map((v,i)=>option(i,(i+1)+' · '+v.map(fmt).join(' / '))).join('')
   }
   update()
  }
  el.source.onchange=source;el.seed.onchange=el.path.oninput=el.total.oninput=update;source()
  form.onsubmit=e=>processForm(e,async()=>{
   const p=clone(project),rotation=trans(matrix(origin.rotation)),ids=[]
   const points=offsets()
   AssemblyTools.checkBatch(points.length,c)
   for(const [i,d] of points.entries()){
    const part=clone(c)
    Object.assign(part,{id:newId(),name:cleanName(c.name+' '+(i+2)),fixed:false,position:translate(origin.position,d),rotation:origin.rotation.slice(),
      mate:el.bind.checked?{mode:'rigid',target:c.id,position:mul(rotation,d),rotation:[0,0,0]}:null})
    ids.push(part.id)
    p.model.components.push(part)
   }
   if(el.unit?.checked){
    let i=1
    while(groups().some(g=>g.name==='Dizi '+i))i++
    const g={id:newId(),name:'Dizi '+i,members:[c.id,...ids],rigid:el.bind.checked}
    if(g.rigid)Object.assign(g,{anchor:c.id,attached:ids})
    ;(p.model.groups??=[]).push(g)
   }
   return apply(p,c.id,true,'edit',true)
  })
 }
 return {pattern,holes,tree,filtered,panel,beforeDelete,edit,constrained,inspect,visibility,owner,remap}
})()
