'use strict'
window.HistoryTools=(()=>{
 const group=id=>id.startsWith('@s')?'operations':id.startsWith('@f')?'finishing':'features'
 const at=(m,id)=>group(id)==='features'?m.features?.find(f=>f.id===id):m[group(id)]?.[+id.slice(2)]
 function order(m){
  const list=[]
  for(let i=0;i<=(m.finishing||[]).length;i++){
   for(const [j,o] of (m.operations||[]).entries())if((o.finishCount||0)===i)list.push('@s'+j)
   if(m.finishing?.[i])list.push('@f'+i)
  }
  const seq=[]
  for(let j=0;j<=list.length;j++){
   for(const f of m.features||[])if((f.after9||0)===j)seq.push(f.id)
   if(j<list.length)seq.push(list[j])
  }
  return seq
 }
 function name(id){
  const step=at(model(),id)
  if(!step)return project.name
  return step.node?.label||(step.kind?labelSpec(step):step.id?itemTitle(step):stepNames[step.type]||Extra.names[step.type]||step.type)
 }
 const newIndex=(list,id)=>group(id)==='features'?id:id.slice(0,2)+list.slice(0,list.indexOf(id)).filter(x=>group(x)===group(id)).length
 function reorder(p,ids){
  const features=[],operations=[],finishing=[]
  for(const id of ids){
   const obj=at(p.model,id)
   if(group(id)==='features'){
    const n=operations.length+finishing.length
    if(n)obj.after9=n
    else delete obj.after9
    features.push(obj)
   }
   else if(group(id)==='operations')operations.push({...obj,finishCount:finishing.length})
   else finishing.push(obj)
  }
  Object.assign(p.model,{features,operations,finishing})
 }
 function prefix(m,num){
  const list=order(m),p={model:clone(m)}
  if(p.model.equations)for(const key of list.slice(num))if(group(key)==='features')Equations.removeFeature(p.model,key)
  reorder(p,list.slice(0,num))
  // Keep the live sources used by the prefix; unrelated drafts belong at the end.
  const pathIds=new Set([p.model.base,...p.model.operations].filter(s=>s?.pathDraft).map(s=>s.pathDraft.id))
  for(const step of [p.model.base,p.model.sheet,...p.model.operations])if(step?.sourceDraft)pathIds.add(step.sourceDraft)
  const keep=(p.model.draftSketches||[]).filter(r=>pathIds.has(r.id))
  if(keep.length)p.model.draftSketches=keep
  else delete p.model.draftSketches
  return p.model
 }
 function before(m,id){
  const i=order(m).indexOf(id)
  if(i<0)throw Error('Unsur bulunamadı.')
  return prefix(m,i)
 }
 function orderEditor(ids,id){
  const pos=ids.indexOf(id)
  modal('Unsur sırasını değiştir','<form class="hist-form" id="order9"><b>'+esc(name(id))+'</b><label>Yeni sıra<select id="orderPos9">'+ids.map((key,i)=>'<option value="'+(i+1)+'" '+(i===pos?'selected':'')+'>'+(i+1)+' · '+esc(name(key))+'</option>').join('')+'</select></label><ol id="orderList9"></ol><div id="orderError9" role="alert" class="err"></div><div class="actions">'+confirmBtn()+'</div></form>')
  const el=$('orderPos9'),err=$('orderError9')
  function moved(){
   const out=ids.slice();out.splice(pos,1);out.splice(+el.value-1,0,id);return out
  }
  el.onchange=()=>{
   err.textContent=''
   $('orderList9').innerHTML=moved().map(k=>'<li '+(id===k?'class="moved9"':'')+'>'+esc(name(k))+'</li>').join('')
  }
  el.onchange()
  $('order9').onsubmit=async e=>{
   e.preventDefault()
   if(pos===+el.value-1)return $('modal').close()
   const next=moved(),p=clone(project)
   reorder(p,next)
   const f=$('order9')
   f.inert=true
   try{
    if(await apply(p,newIndex(next,id),false,'edit',true)){
     $('modal').close();switchSpecial('tab-history')
     q('.branch .node.active')?.scrollIntoView({block:'nearest'})
    }
   }catch(e){err.textContent=errorText(e)}
   finally{f.inert=false}
  }
 }
 function tools(){
  const off=at(model(),selected)?.node?.off,none=selected==='stock'
  const b=(a,i,t,disabled=false)=>btn('hist-'+a,i,t,'',t.replace('<br>',' '),disabled)
  return b('filter','search','Ağaçta<br>bul')+b('folder','open','Klasör<br>oluştur')+b('rename','edit','Ad ve<br>klasör',none)+b('up','arrow','Öne al',none)+b('down','arrow','Arkaya al',none)+b('order','tree','Sırayı<br>değiştir',none)+
    '<b></b>'+b('toggle','eye',off?'Etkinleştir':'Bastır',none)+b('tail','layer','Devamını<br>bastır',none)+b('dependents','tree','Bağımlılarla<br>etkinleştir',none)+b('restore','check','Tümünü<br>etkinleştir')+
    '<b></b>'+b('timeline','back','İşlem<br>geçmişi')+b('issues','info','Uyarı ve<br>hatalar')+b('rebuild','reset','Yeniden<br>oluştur')+b('force9','reset','Zorla yeniden<br>oluştur')+
    b('plane','plane','Düzlemi<br>değiştir',!specAt(selected))+b('cut','cut','Kes',none)+b('copy','copy','Kopyala',none)+b('paste','plus','Yapıştır',!Edit10.has())+btn('studies','tree','Tasarım<br>tablosu')+btn('patterns6','pattern','Dizi<br>tablosu')
 }

 const collapse9=new Set()
 const folderKey=name=>JSON.stringify([window.Documents?.tabId(),project.name,project.variant,name])
 function folderList(m){
  return [...new Set([...(m.folders9||[]),...order(m).map(id=>at(m,id)?.node?.folder).filter(Boolean)])]
 }
 function folderEdit(old=null,picks=null){
  if(draft||edgeTool||$('editor')?.dataset.changed)return showError('İşlemi onayla veya Esc ile vazgeç.')
  const ids=order(model()),groups=folderList(model())
  const rows=ids.map((id,i)=>{
   const was=at(model(),id)?.node?.folder
   return '<label><input type="checkbox" value="'+esc(id)+'" '+((old?was===old:picks?picks.includes(id):selected===id)?'checked':'')+'><span>'+(i+1)+' · '+esc(name(id))+'</span><small>'+esc(was||'')+'</small></label>'
  }).join('')
  modal(old?'Klasörü düzenle':'Klasör oluştur','<form id="folder9"><label>Klasör adı<input id="folderName9" type="text" maxlength="64" value="'+esc(old||'')+'"></label><h3>İçindeki unsurlar</h3><div id="folder9Members">'+(rows||'Henüz unsur yok.')+'</div><div class="err" id="folderError9" role="alert"></div><div class="actions">'+(old?'<button type="button" id="folderDelete9" class="danger">Klasörü kaldır</button>':'')+confirmBtn(old?'Uygula':'Oluştur')+'</div></form>')
  $('folderName9').select()
  async function save(remove){
   const name=$('folderName9').value.trim(),err=$('folderError9')
   const key=s=>s.normalize('NFC').toLocaleLowerCase('tr-TR')
   if(!remove&&(!name||groups.some(n=>n!==old&&key(n)===key(name)))){
    err.textContent='Benzersiz bir klasör adı gir.';return
   }
   const take=new Set(qa('#folder9Members input:checked').map(el=>el.value))
   const p=clone(project)
   const list=groups.filter(n=>n!==old)
   if(!remove)list.splice(old?groups.indexOf(old):list.length,0,name)
   if(list.length)p.model.folders9=list
   else delete p.model.folders9
   for(const id of ids){
    const f=at(p.model,id)
    if(!remove&&take.has(id))f.node={...f.node,folder:name}
    else if(old&&f.node?.folder===old)delete f.node.folder
   }
   if(old)collapse9.delete(folderKey(old))
   if(!remove)collapse9.delete(folderKey(name))
   $('folder9').inert=true
   try{
    if(await commit(p,selected))$('modal').close()
    else err.textContent='Klasör kaydedilemedi. Klasör adını kontrol et.'
   }finally{if($('folder9'))$('folder9').inert=false}
  }
  $('folder9').onsubmit=e=>{e.preventDefault();save(false)}
  if(old)$('folderDelete9').onclick=()=>save(true)
 }
 function decorate(){
  if(mode!=='design')return
  rollControls()
  const branch=q('#left .branch')
  const entries=qa('.node',branch),groups=new Map(folderList(model()).map(n=>[n,[]]))
  for(const item of entries){
   const info=at(model(),item.dataset.id)?.node||{}
   if(info.label){q('.el',item).textContent=info.label;item.title=info.label}
   if(info.off){item.classList.add('hist-muted');item.title+=' · Bastırıldı'}
   if(info.folder)groups.get(info.folder)?.push(item)
  }
  const input=document.createElement('input')
  input.id='treeSearch';input.type='search';input.placeholder='Ağaçta bul';input.autocomplete='off'
  input.setAttribute('aria-label','Model ağacında ara')
  const text=s=>s.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('ı','i')
  const rows=new Map()
  for(const [name,items] of groups){
   const row=document.createElement('div'),k=folderKey(name)
   row.className='folder9row'
   row.innerHTML='<button class="hist-folder">'+I('open')+'<span>'+esc(name)+'</span><small>'+items.length+'</small></button><button class="folderEdit9" aria-label="Klasörü düzenle" title="Klasörü düzenle">'+I('edit')+'</button>'
   const fold=q('.hist-folder',row)
   fold.title=name
   if(items.length)items[0].before(row)
   else branch.appendChild(row)
   for(const item of items)item.classList.add('inFolder9')
   row.after(...items)
   rows.set(name,{row,fold,k})
   fold.onclick=()=>{
    if(collapse9.has(k))collapse9.delete(k);else collapse9.add(k)
    input.value='';input.oninput()
   }
   q('.folderEdit9',row).onclick=()=>folderEdit(name)
  }
  input.oninput=()=>{
   const needle=text(input.value.trim())
   for(const item of entries){
    const folder=at(model(),item.dataset.id)?.node?.folder
    item.hidden=needle?!text(item.textContent+' '+(folder||'')).includes(needle):!!folder&&collapse9.has(folderKey(folder))
   }
   for(const [name,{row,fold,k}] of rows){
    row.hidden=!!needle&&!text(name).includes(needle)&&!groups.get(name).some(e=>!e.hidden)
    const closed=!needle&&collapse9.has(k)
    fold.classList.toggle('folded',closed);fold.setAttribute('aria-expanded',String(!closed))
   }
  }
  input.oninput()
  input.onkeydown=e=>{
   if(e.key==='Escape'){e.stopPropagation();input.value='';input.oninput();input.blur()}
   if(e.key==='Enter'){e.preventDefault();entries.find(n=>!n.hidden)?.click()}
  }
  q('#left h2').after(input)
 }
 async function commit(p,id){
  try{
   if(!await apply(p,id,false,'edit',true))return false
   switchSpecial('tab-history')
   q('.branch .node.active')?.scrollIntoView({block:'nearest'})
   return true
  }catch(e){msg(errorText(e),true,5500);return false}
 }
 async function restoreChain(id){
  const p=clone(project)
  modal('Bağımlılarla etkinleştir','<form id="deps9"><p id="depsInfo9">İşlem sırası ve katılar karşılaştırılıyor…</p><div id="deps9List"></div><div class="err" id="deps9Error" role="alert"></div><div class="actions">'+btn('close','close','Vazgeç')+confirmBtn('Etkinleştir')+'</div></form>')
  const f=$('deps9'),info=$('depsInfo9'),err=$('deps9Error'),list=$('deps9List'),submit=q('button[type=submit]',f)
  submit.disabled=true
  f.onsubmit=e=>e.preventDefault()
  try{
   const data=await api('deps9',{model:p.model,id})
   if(!f.isConnected||!$('modal').open)return
   let n=0
   for(const key of data.ids){
    const obj=at(p.model,key)
    if(!obj)throw Error('Unsur bulunamadı.')
    const row=document.createElement('div')
    row.dataset.id=key
    const off=obj.node?.off
    if(off){delete obj.node.off;n++}
    row.innerHTML='<span>'+esc(name(key))+'</span><small>'+(key===id?'Seçilen':'Bağımlı')+' · '+(off?'Açılacak':'Etkin')+'</small>'
    list.append(row)
   }
   info.textContent=n?n+' unsur etkinleştirilecek.':'Tüm bağlı unsurlar zaten etkin.'
   if(data.skipped?.length)err.textContent='Hesaplanamayan işlemler atlandı. '+data.skipped.map(k=>name(k)).join(', ')
   submit.disabled=!n
   f.onsubmit=async e=>{
    e.preventDefault()
    if(waiting||!n)return
    f.inert=true
    try{
     if(await apply(p,id,false,'edit',true)){
      $('modal').close();switchSpecial('tab-history')
     }
    }catch(e){err.textContent=errorText(e)}finally{f.inert=false}
   }
  }catch(e){
   info.textContent='Bağımlılar belirlenemedi.'
   err.textContent=errorText(e)
  }
 }
 function editInfo(id){
  const f=at(model(),id),old=f.node||{}
  const groups=folderList(model())
  modal('Unsur bilgileri','<form id="renameNode" class="hist-form"><label>Ad<input name="label" type="text" maxlength="64" value="'+esc(name(id))+'"></label><label>Klasör<input name="folder" type="text" maxlength="64" value="'+esc(old.folder||'')+'" list="folderNames" placeholder="Klasörsüz"></label><datalist id="folderNames">'+groups.map(g=>'<option value="'+esc(g)+'">').join('')+'</datalist><div class="actions">'+confirmBtn()+'</div></form>')
  const form=$('renameNode');form.elements.namedItem('label').select()
  form.onsubmit=async e=>{
   e.preventDefault();const p=clone(project)
   at(p.model,id).node={...old,...values(form)}
   $('modal').close();await commit(p,id)
  }
 }
 function replane(id){
  const s=specAt(id)
  if(!s)return msg('Bir eskiz unsuru seç.')
  const frame=(u,v,normal)=>({id:0,u,v,normal,origin:[0,0,0]})
  const x=[1,0,0],y=[0,1,0],z=[0,0,1],front=frame(x,z,[0,-1,0]),top=frame(x,y,z)
  const original=clone(s.plane|| (s.kind==='revolve'?front:top))
  if(original.stockFace&&model().stock)original.origin[2]=original.stockFace.side==='top'?0:-model().stock.t
  const options=new Map([
   ['original',['Geçerli düzlem',original]],
   ['top',['Üst · XY',top]],['front',['Ön · XZ',front]],['right',['Sağ · YZ',frame(y,z,x)]]
  ])
  if(getPlane())options.set('selected',['Seçili · '+planeName(getPlane()),frameOf(getPlane())])
  for(const [i,row] of (model().refs||[]).entries())options.set('ref'+i,[row.name,row.plane])
  for(const f of mesh.planes||[])options.set('face'+f.id,['Yüz '+f.id+' · '+nice(f.area)+' mm²',frameOf(f)])
  const offset=s.plane||s.kind!=='revolve'?s.z:0
  if(!s.plane&&s.kind==='revolve')original.origin[2]=s.z
  const d=InlineTools.open('Eskiz düzlemini değiştir','<form id="form-plane"><div class="fields"><label class="field full">Düzlem<select name="which">'+[...options].map(([k,[name]])=>'<option value="'+k+'">'+esc(name)+'</option>').join('')+'</select></label>'+fields([['offset','Ofset',offset,'mm'],['angle','Düzlemde döndür',0,'°']])+'<label class="check full"><input type="checkbox" name="flip">Normali ters çevir</label>'+(s.start?'<label class="check full"><input type="checkbox" name="keepStart" checked>Başlangıç yüzünü koru</label>':'')+'</div><canvas id="planeCanvas9"></canvas><output id="planeResult9" role="status">Yerel eskiz ölçüleri korunur.</output><div class="actions"><button id="planeTry9" class="secondary" type="button">Önizle</button>'+confirmBtn()+'</div></form>')
  const form=$('form-plane'),result=$('planeResult9')
  const viewer=new CadView($('planeCanvas9'))
  let serial=0
  d.addEventListener('close',()=>{++serial;viewer.destroy()},{once:true})
  function show(m,r){viewer.setModel(m);viewer.setMesh(r,true)}
  show(model(),mesh)
  function report(state,title){result.dataset.state=state;result.textContent=title}
  function build(){
   const p=clone(project),target=id==='stock'?p.model.base:at(p.model,id)
   const v=values(form),basis=options.get(v.which)[1],a=Math.PI*v.angle/180
   const c=Math.cos(a),sin=Math.sin(a),sign=v.flip?-1:1
   const axis=(cu,cv)=>basis.u.map((value,i)=>value*cu+basis.v[i]*cv)
   target.plane={...basis,u:axis(c,sin),v:axis(-sin*sign,c*sign),normal:basis.normal.map(b=>sign*b)}
   if(v.flip){delete target.plane.stockFace;delete target.plane.baseFace}
   target.z=v.offset
   if(!v.keepStart)delete target.start
   if(v.which==='original'&&!s.plane&&!v.flip&&!v.angle&&v.offset===offset){
    delete target.plane;target.z=s.z
   }
   window.SketchLinks?.fromFeature(p,s,target)
   return p
  }
  async function run(commit){
   if(!form.reportValidity())return
   const token=++serial
   report('loading','Hesaplanıyor…')
   try{
    const p=build()
    const r=await api('mesh',{model:p.model})
    if(!d.open||token!==serial||!form.isConnected)return
    if(commit){
     if(await apply(p,id,true,'edit',true,r)){d.close();switchSpecial('tab-history')}
     return
    }
    show(r.model,r.mesh)
    report('ok','Önizleme · '+nice(r.mesh.volume)+' mm³')
   }catch(e){if(token===serial){report('error',errorText(e));show(model(),mesh)}}
  }
  form.oninput=()=>{++serial;report('','Önizlemeyi yenile.');show(model(),mesh)}
  $('planeTry9').onclick=()=>run(false)
  form.onsubmit=e=>{e.preventDefault();run(true)}
 }
 let roll=null
 function blocked(action){
  if(!roll)return false
  if(['commit','cancel','revert','node','undo','redo','design','tab-history','tab-view','fit','views','plus','minus','grid','hole','pocket','pattern','delete','duplicate','fillet','chamfer','edit-profile','edit-finish','cut-extrude','cut-revolve','measure','mass','close','rect','disc'].includes(action))return false
  if(/^(face-|unpick-|hist-(rename|filter|up|down|order|toggle|tail|restore|rebuild|force9)$)/.test(action))return false
  msg('Önce geçmiş düzenlemesini bitir veya iptal et.',true)
  return true
 }
 function rollControls(){
  if(!roll)return
  const box=document.createElement('div')
  box.id='rollback9'
  box.innerHTML='<strong>Geçmiş · '+roll.index+' / '+roll.list.length+'</strong><div><button class="primary" id="timeReturn9">Son duruma dön</button><button id="timeCancel9">İptal</button></div><div role="alert" class="err" id="timeError9"></div>'
  $('left').prepend(box)
  $('timeReturn9').onclick=()=>finishRoll(false)
  $('timeCancel9').onclick=()=>finishRoll(true)
 }
 async function startRoll(n,dialog){
  if(waiting||roll)return
  const list=order(model())
  if(n===list.length){dialog.close();return}
  const p=clone(project)
  p.model=prefix(model(),n)
  const original={project,selected,dirty,historyBack,historyNext,mesh,list,index:n}
  const ctl=$('timeEdit9')
  ctl.disabled=true
  try{
   const data=await api('mesh',{model:p.model})
   if(!dialog.open)return
   roll=original
   historyBack=[];historyNext=[]
   if(!await apply(p,list[n-1]||'stock',false,'history',true,data))throw Error('Geçmiş açılamadı.')
   roll.first=clone(model())
   dialog.close()
  }catch(e){
   if(roll){historyBack=original.historyBack;historyNext=original.historyNext;roll=null}
   q('p',dialog).textContent=errorText(e)
  }finally{ctl.disabled=false}
 }
 function withTail(state){
  const p=clone(project),m=p.model
  if(state.project.model.draftSketches)m.draftSketches=clone(state.project.model.draftSketches)
  m.features??=[];m.operations??=[];m.finishing??=[]
  const restored=new Set()
  for(const id of state.list.slice(state.index)){
   const g=group(id),obj=clone(at(state.project.model,id))
   if(g==='features'){
    restored.add(id)
    const slot=m.operations.length+m.finishing.length
    if(slot||obj.after9!==undefined)obj.after9=slot
   }else if(g==='operations'&&(m.finishing.length||obj.finishCount!==undefined))obj.finishCount=m.finishing.length
   m[g].push(obj)
  }
  const eq=state.project.model.equations
  if(eq){
   const links=eq.links.filter(link=>restored.has(link.target.slice(0,link.target.lastIndexOf('.'))))
   if(links.length){
    m.equations??={...clone(eq),links:[]}
    m.equations.links.push(...clone(links))
   }
  }
  return p
 }
 async function finishRoll(cancel){
  if(!roll||waiting)return
  const state=roll,err=$('timeError9')
  if(!cancel&&(draft||edgeTool||$('editor')?.dataset.changed)){
   err.textContent='Önce ölçüleri uygula veya Esc ile vazgeç.';return
  }
  const edit=!cancel&&!same(model(),state.first)
  const p=edit?withTail(state):state.project
  try{
   if(!await apply(p,state.selected,false,'history',true,edit?null:{model:p.model,mesh:state.mesh}))return
   historyBack=state.historyBack;historyNext=state.historyNext;dirty=state.dirty
   if(edit&&!same(state.project.model,model())){
    historyBack.push(state.project);if(historyBack.length>60)historyBack.shift()
    historyNext=[];dirty=true
   }else project=state.project
   roll=null
   render();switchSpecial('tab-history')
  }catch(e){err.textContent=errorText(e)}
 }
 function timeline(){
  const ids=order(model())
  if(!ids.length)return msg('Gövdeye henüz işlem eklenmedi.')
  const d=document.createElement('dialog')
  d.className='time-machine'
  d.innerHTML='<div><b>İşlem geçmişi</b><button aria-label="Kapat">'+I('close')+'</button></div><canvas></canvas><div><button id="timeBack">'+I('back')+'</button><input type="range" min="0" max="'+ids.length+'" step="1" value="'+ids.length+'" aria-label="İşlem sırası"><button id="timeEdit9" class="primary">Burada düzenle</button><button id="timeEnd">Son duruma dön</button></div><p></p>'
  document.body.append(d);d.showModal()
  const input=q('input',d),label=q('p',d),viewer=new CadView(q('canvas',d))
  let seq=0,timer
  const redraw=async()=>{
   const n=+input.value,k=++seq,p={model:prefix(model(),+input.value)}
   $('timeEdit9').disabled=true
   label.textContent='Hesaplanıyor…'
   try{
    const r=n===ids.length?{model:model(),mesh}:await api('mesh',{model:p.model})
    if(!d.isConnected||k!==seq)return
    viewer.setModel(r.model);viewer.setMesh(r.mesh,true)
    $('timeEdit9').disabled=n===ids.length
    label.textContent=n+' / '+ids.length+' · '+(n?name(ids[n-1]):'Ana gövde')+' · '+nice(r.mesh.volume/1000)+' cm³'
   }catch(e){if(seq===k)label.textContent=errorText(e)}
  }
  $('timeEdit9').onclick=()=>startRoll(+input.value,d)
  q('button',d).onclick=()=>d.close()
  input.oninput=()=>{++seq;$('timeEdit9').disabled=true;clearTimeout(timer);timer=setTimeout(redraw,120)}
  $('timeBack').onclick=()=>{input.value=+input.value-1;redraw()}
  $('timeEnd').onclick=()=>{input.value=ids.length;redraw()}
  d.onclose=()=>{clearTimeout(timer);viewer.destroy();d.remove()}
  redraw()
 }
 // Linked dimensions, equations and assembly constraints are evaluated by FreeCAD.
 // Retain the last normalized input, never a second copy of the tessellation.
 let built=null
 function remember(m){
  built=structuredClone(m)
 }
 async function rebuild(force){
  if(waiting||!project||mode==='cam')return
  const form=$('editor')
  if(form&&(form.dataset.changed||draft||edgeTool)){
   if(!form.reportValidity())return
   const submit=q('button[type=submit]',form)
   if(submit?.disabled)return showError('Önce seçimi tamamla.')
   const old=project
   await form.onsubmit({preventDefault(){},currentTarget:form,target:form,submitter:submit})
   if(old!==project)msg('Ölçüler ve bağlı işlemler yeniden hesaplandı.')
   return
  }
  if(!force&&built&&same(built,model())){msg('Model güncel.');return}
  const page=ribbonPage
  const before=project
  try{
   const r=await apiRebuild()
   if(!r||before!==project)return
   const ok=await apply(clone(project),selected,false,'edit',true,r)
   if(!ok)return
   if(page==='history'&&mode==='design')switchSpecial('tab-history')
   msg(force?'Tüm model yeniden oluşturuldu.':'Değişiklikler yeniden hesaplandı.')
  }catch(error){showError(errorText(error))}
 }
 async function apiRebuild(){
  busy(true)
  try{return await api('mesh',{model:model()})}
  finally{busy(false)}
 }
 async function command(a){
  if(a==='hist-issues')return Issues9.open()
  if(a==='hist-rebuild'||a==='hist-force9')return rebuild(a==='hist-force9')
  if(mode!=='design'||waiting)return
  const id=selected,ids=order(model()),idx=ids.indexOf(id)
  if(a==='hist-filter')return $('treeSearch')?.select()
  if(draft||edgeTool||$('editor')?.dataset.changed)return showError('İşlemi onayla veya Esc ile vazgeç.')
  if(a==='hist-folder')return folderEdit(null,Select9.kind()==='node'?Select9.items():null)
  if(a==='hist-timeline')return timeline()
  const p=clone(project)
  if(a==='hist-restore'){
   for(const key of ids){const n=at(p.model,key);if(n.node)delete n.node.off}
   return commit(p,id)
  }
  if(a==='hist-paste')return Edit10.paste()
  if(a==='hist-copy'||a==='hist-cut')return Edit10.capture(a==='hist-cut')
  if(a==='hist-plane')return replane(id)
  if(idx<0)return
  if(a==='hist-dependents')return restoreChain(id)
  if(a==='hist-rename')return editInfo(id)
  if(a==='hist-order')return orderEditor(ids,id)
  if(a==='hist-toggle'||a==='hist-tail'){
   const info=at(p.model,id).node
   for(const key of a==='hist-toggle'?[id]:ids.slice(idx)){
    const n=at(p.model,key);n.node={...n.node,off:a==='hist-tail'||!info?.off}
   }
   return commit(p,id)
  }
  if(a==='hist-up'||a==='hist-down'){
   const next=idx+(a==='hist-up'?-1:1)
   if(next<0||next>=ids.length)return msg(next<0?'Zaten ilk işlem.':'Zaten son işlem.')
   ;[ids[idx],ids[next]]=[ids[next],ids[idx]]
   reorder(p,ids)
   return commit(p,newIndex(ids,id))
  }
 }
 return {decorate,tools,command,at,name,folderEdit,remember,order,before,prefix,reorder,newIndex,blocked,rolling:()=>!!roll}
})()
