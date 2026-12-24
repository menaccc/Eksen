/* A preview owns only its transient mesh. Previous document and camera survive
   invalid input, cancellation and late geometry responses. */
;window.InlineSolid=(()=>{
 'use strict'
 function base(modelData,name){
  if(!componentSession&&!model().sketchOnly)return {name,model:modelData}
  const p=clone(project)
  if(p.model.sketchOnly){
   delete p.model.sketchOnly
   Object.assign(p.model,modelData)
  }else{
   p.model=modelData
   p.cam={...baseCam,op:'profile'};p.setups={}
  }
  return p
 }
 function preview(dlg,form,build,status,error){
  const origin=project,before={mesh:view.mesh,model:view.model,camera:view.camera(),name:viewName,face:view.selectedFace}
  let ticket=0,timer,temporary=null,cache=null
  const current=()=>dlg.open&&form.isConnected&&project===origin&&mode==='design'
  function restore(){
   if(temporary&&view.mesh===temporary){
    view.setModel(before.model);view.setMesh(before.mesh,false);view.restoreCamera(before.camera)
    view.setFace(before.face);view.highlight(selected);labelView(before.name)
   }
   temporary=null
  }
  const stop=()=>{ticket++;clearTimeout(timer);cache=null}
  dlg.addEventListener('close',()=>{stop();restore()},{once:true})
  function refresh(){
   stop()
   if(!current())return
   if(!form.checkValidity()||error.textContent){
    restore();status.textContent='Ölçüleri kontrol et';return
   }
   const my=ticket
   status.textContent='Önizleme hazırlanıyor…'
   timer=setTimeout(async()=>{
    if(!current()||my!==ticket||waiting)return
    try{
     const {p,creating}=build(),result=await api('mesh',{model:p.model})
     if(!current()||my!==ticket||waiting)return
     const first=!temporary
     temporary=result.mesh
     view.setModel(result.model);view.setMesh(result.mesh,first&&creating)
     if(first&&creating&&!temporary.sketchOnly)face('iso')
     cache={input:p.model,result}
     status.textContent=result.mesh.sketchOnly?'Eskiz önizlemesi':'Önizleme · '+nice(result.mesh.volume)+' mm³'
    }catch(e){
     if(!current()||my!==ticket)return
     restore();status.textContent='Önizleme güncellenemedi';error.textContent=errorText(e)
    }
   },230)
  }
  async function submit(event){
   event.preventDefault()
   if(waiting||form.inert||!current()||!form.reportValidity())return
   form.inert=true
   try{
    const {p,chosen,creating}=build()
    const loaded=cache&&same(cache.input,p.model)?cache.result:null
    stop()
    const newTab=creating&&!componentSession&&!model().sketchOnly
    const ok=newTab?await Documents.newPart(p,loaded):await apply(p,chosen,true,'edit',true,loaded)
    if(ok){
     if(creating&&!p.model.sketchOnly)face('iso')
     dlg.close()
    }else if(current())error.textContent='İşlem uygulanamadı. Belgeyi kontrol et.'
   }catch(e){if(current())error.textContent=errorText(e)}
   finally{form.inert=false}
  }
  return {refresh,submit}
 }
 return {base,preview}
})()
/* Native section and path tools. Preview and commit use the same FreeCAD result. */
;(() => {
'use strict'
const names={loft:'Loft',sweep:'Süpürme'}
Object.assign(stepNames,names)
Object.assign(studioIcons,{
 loft:'M6 5a6 2.6 0 1 0 12 0A6 2.6 0 1 0 6 5M6 5 2 17l10 5 10-5-4-12M2 17l10-4 10 4M12 8v5',
 sweep:'M3 6a3 2 0 1 0 6 0 3 2 0 1 0-6 0M3 6v6a8 8 0 0 0 8 8h8M9 6v6a2 2 0 0 0 2 2h8M19 14a2 3 0 1 0 0 6 2 3 0 1 0 0-6'
})
const labels={base:'Yeni parça',add:'Gövdeye ekle',cut:'Gövdeyi kes'}
const isTool=st=>!!st&&Object.hasOwn(names,st.kind)
const sections={circle:'Daire',rect:'Dikdörtgen',ellipse:'Elips',slot:'Yuva'}
const blends={ruled:'Doğrusal',smooth:'Yumuşak',center:'Merkez eğrisi',corners:'Köşe eşleme',rail:'Köşe kılavuzları'}
const curves={polyline:'Kırık çizgi',spline:'Eğri',arc:'Üç noktadan yay',circle:'Üç noktadan çember'}
const sectionText=p=>p.type==='circle'?'Ø'+nice(2*p.r)+' mm':sections[p.type]+' · '+nice(p.w)+' × '+nice(p.h)+' mm' 
function tools(){
 return btn('loft-loft','loft','<span>Loft</span>','','2–10 kesit arasında katı oluştur')+
  btn('loft-sweep','sweep','<span>Süpürme</span>','','Bir kesiti 3B yol boyunca taşı')
}
function form(st,id){
 if(!isTool(st))return false
 const loft=st.kind==='loft'
 const info=kv('Düzlem',st.plane?planeName(st.plane):'XY')+kv('Ofset',nice(st.z)+' mm')+
  kv(loft?'İlk kesit':'Kesit',sectionText(st.profile))+(loft?
  kv('Geçiş',blends[st.blend||'ruled'])+kv('Kesit sayısı',2+(st.middle?.length||0))+kv('Son kesit',sectionText(st.top))+kv('Mesafe',nice(Math.abs(st.length))+' mm'):
  (st.ball?kv('Kesici','Küresel'):'')+kv('Yol',st.pathDraft?.name||curves[st.curve||'polyline'])+kv('Nokta sayısı',st.path.length)+(st.twist?kv('Burulma',nice(st.twist)+'°'):st.guide?kv('Kılavuz',st.guide.length+' nokta'):'')+kv('Toplam uzunluk',nice(st.length)+' mm'))
 $('right').innerHTML=rightTitle(st.kind,names[st.kind],st.mode==='base'?'Ana gövde':labels[st.mode])+
  '<div class="pane">'+info+errorBox+'<div class="actions">'+(id==='stock'?'':btn('delete','trash','','danger','Sil'))+
  btn('loft-edit','edit','Düzenle','secondary fullbtn')+'</div></div>'
 return true
}
function seed(kind){
 const plane=getPlane(),pick={kind:'extrude',mode:'add'}
 if(plane&&!model().sketchOnly)faceDefaults(pick,plane,'circle')
 const {x=0,y=0,r=4}=pick.profile||{}
 const mode=plane&&!model().sketchOnly?'add':'base',loft=kind==='loft'
 const profile=loft&&(!plane||model().sketchOnly)?{type:'rect',x,y,w:52,h:36}:{type:'circle',x,y,r}
 const out={kind,mode,profile,z:0,length:plane?-12:-38,finishCount:rounds().length}
 if(plane)out.plane=frameOf(plane)
 if(loft)out.top={type:'circle',x,y,r:plane&&!model().sketchOnly?+(r*.65).toFixed(4):12}
 else{
  const h=plane?Math.max(r*5,12):36
  out.path=[[x,y,0],[x,y,h],[x+Math.max(15,r*6),y,h]]
  if(!plane)out.path.push([30,22,h])
 }
 return out
}
function choice(key,label,options,selected){
 return '<label class="field">'+label+'<select name="'+key+'">'+Object.entries(options).map(([k,title])=>
  '<option value="'+k+'" '+(selected===k?'selected':'')+'>'+esc(title)+'</option>').join('')+'</select></label>'
}

const fixed=v=>Number(v.toFixed(6))
function section(key,title,p,position,x=0,y=0,at=null){
 const diameter=p.r?2*p.r:Math.min(p.w,p.h)
 const stationary=key==='a'||key==='b'
 const arrows=position?'<span class="lf-actions">'+
  '<button type="button" data-lf="up" title="Kesiti yukarı taşı">↑</button>'+
  '<button type="button" data-lf="down" title="Kesiti aşağı taşı">↓</button>'+
  (stationary?'':'<button type="button" data-lf="remove" title="Ara kesiti sil">'+I('close')+'</button>')+'</span>':''
 return '<fieldset class="lf-section" data-section="'+key+'"><legend><span class="lf-label">'+title+'</span>'+arrows+'</legend>'+
  '<div class="lf-sizes">'+choice(key+'type','Biçim',sections,p.type)+
  '<div class="lf-circle">'+fields([[key+'d','Çap',diameter]])+'</div>'+
  '<div class="lf-rect">'+fields([[key+'w','En',p.w||diameter],[key+'h','Boy',p.h||diameter]])+'</div></div>'+
  '<div class="lf-position'+(position?' lf-three':'')+'">'+
   (position?fields([[key+'x',key==='a'?'Merkez X':'X kaydırma',fixed(p.x-x)],
      [key+'y',key==='a'?'Merkez Y':'Y kaydırma',fixed(p.y-y)] ]):'')+
   fields([[key+'angle','Açı',p.angle||0,'°']])+'</div>'+
   (position?'<div class="lf-map">'+(stationary?'':fields([[key+'at','Konum',at,'%']]))+
    '<div class="lf-corner">'+choice(key+'corner','İlk köşe',{0:'1 · Sol alt',1:'2 · Sağ alt',2:'3 · Sağ üst',3:'4 · Sol üst'},String(p.corner||0))+'</div></div>':'')+'</fieldset>'
}
function pathBox(key,title){
 return '<fieldset class="lf-section" id="'+key+'Box"><legend>'+title+'</legend>'+
  '<div class="lf-row lf-heading"><span></span><span>X</span><span>Y</span><span>Z</span><span></span></div>'+
  '<div id="'+key+'" class="lf-points"></div><button id="'+(key==='lfNodes'?'lfMore':'lfGuideMore')+
  '" type="button" class="secondary">'+I('plus')+'Nokta ekle</button></fieldset>'
}
function edit(st,id=null){
 if(st.pathDraft)return Draft13.editSweep(st,id)
 if(!isTool(st)||waiting||mode!=='design')return
 if(draft||edgeTool||$('editor')?.dataset.changed)return showError('Önce mevcut işlemi onayla veya Esc ile vazgeç.')
 const editing=id!==null,loft=st.kind==='loft'
 const modes=model().sketchOnly||id==='stock'?{base:'Ana gövde'}:editing?{add:labels.add,cut:labels.cut}:
  {...labels,base:componentSession?'Bileşeni yeniden oluştur':'Yeni parça · ayrı sekme'}
 let panel='<div class="fields">'+choice('mode','İşlem',modes,st.mode)+fields([['z','Düzlem ofseti',st.z]])+'</div>'
 if(loft){
  panel+='<div class="fields lf-direction">'+choice('direction','Yön',{'-1':'Dışa (+Z)','1':'İçe (−Z)'},String(Math.sign(st.length)))+
    fields([['distance','Kesit mesafesi',Math.abs(st.length)]])+'</div>'+
    '<div class="fields lf-direction">'+choice('blend','Geçiş',blends,st.blend||'ruled')+
    '<div id="lfTangent">'+choice('tangent','Düzleme dik',{free:'Serbest',start:'Başlangıç',end:'Bitiş',both:'İki uç'},st.tangent||'free')+'</div></div>'+
    '<div id="lfHelp" class="lf-help"></div>'+
    '<div class="lf-toolbar"><button type="button" class="secondary" id="lfAddSection">'+I('plus')+'Ara kesit ekle</button>'+
    '<button type="button" id="lfSpread">Eşit dağıt</button></div>'+
    '<div id="lfStack"></div>'
 }else{
  panel+=section('a','Kesit',st.profile,false)+
   '<div class="fields lf-direction">'+choice('curve','Yol',curves,st.curve||'polyline')+
   choice('orientation','Yönlendirme',{natural:'En az dönme',frenet:'Frenet'},st.orientation||'natural')+'</div>'+
   '<div id="lfBall">'+choice('cutter','Kesme biçimi',{profile:'Düz uçlu kesit',ball:'Küresel kesici'},st.ball?'ball':'profile')+'</div>'+
   '<div id="lfHelp" class="lf-help"></div>'+pathBox('lfNodes','Yol noktaları · mm')+
   '<div id="lfTransition">'+choice('transition','Köşe geçişi',{right:'Keskin',round:'Yuvarlak'},st.transition||'right')+'</div>'+
   '<section id="lfRoll"><div class="fields lf-direction">'+
   choice('roll','Kesit dönmesi',{uniform:'Burulma',guide:'Kılavuz eğri'},st.guide?'guide':'uniform')+
   '<div id="lfTurn">'+fields([['twist','Toplam açı',st.twist||0,'°']])+'</div></div>'+
   pathBox('lfGuide','Kılavuz noktaları · mm')+
   '<div id="lfGuideHint" class="lf-help">Kılavuzun iki ucu yolun uç düzlemlerinde olmalı. X yönü kılavuzu izler, kesit açısı buna eklenir.</div></section>'
 }
 const dlg=InlineTools.open(loft?'Loft · Kesitler arası katı':'Süpürme · 3B yol',
  '<form id="lfEditor"><div class="lf-overview"><span id="lfPlane"></span><span id="lfStatus" aria-live="polite"></span></div>'+
  '<div class="lf-panel">'+panel+'</div><div class="err" role="alert"></div><div class="actions">'+
  btn('close','close','Vazgeç')+confirmBtn()+'</div></form>',{wide:true})
 const editor=$('lfEditor'),elements=editor.elements,status=$('lfStatus'),error=q('.err',editor)
 const scene=InlineSolid.preview(dlg,editor,input,status,error)
 let previousMode=st.mode
 let guideReady=!!st.guide
 const stack=$('lfStack'),fieldsets=()=>qa('[data-section]',editor)
 const field=(key)=>elements.namedItem(key)
 const show=(el,visible)=>{
  el.hidden=!visible
  for(const input of qa('input,select',el))input.disabled=!visible
 }
 function toggle(){
  const mapped=loft&&['corners','rail'].includes(field('blend').value)
  for(const el of fieldsets()){
   const key=el.dataset.section,circle=field(key+'type').value==='circle'
   for(const box of qa('.lf-circle,.lf-rect',el)){
    show(box,box.classList.contains('lf-circle')===circle)
    for(const input of qa('input',box))input.min='.02'
   }
   if(loft)show(q('.lf-corner',el),mapped)
  }
  if(loft){
   elements.distance.min='.01'
   show($('lfTangent'),field('blend').value==='rail')
   $('lfHelp').textContent=mapped?'Dikdörtgenlerin ilk köşeleri eşleşir. Köşeler dönmeden önce numaralanır.':
    field('blend').value==='center'?'Kesitler merkezlerinden geçen eğriye dik yerleşir.':'Konum toplam mesafenin yüzdesidir. Kaydırmalar başlangıç merkezine göredir.'
  }else{
   const curve=field('curve').value,n=nodes().length
   const triplet=['circle','arc'].includes(curve)
   const roll=curve==='polyline'&&n===2&&field('atype').value!=='circle'
   const canBall=curve==='polyline'&&field('atype').value==='circle'&&elements.mode.value==='cut'
   const sphere=canBall&&field('cutter').value==='ball'
   show($('lfBall'),canBall)
   field('orientation').disabled=sphere
   field('aangle').disabled=sphere
   show($('lfTransition'),curve==='polyline'&&n>2&&!sphere)
   show($('lfRoll'),roll)
   const guide=roll&&field('roll').value==='guide'
   if(guide&&!guideReady){
    const [a,b]=nodes()
    const v=b.map((n,i)=>n-a[i])
    if(a.concat(b).every(Number.isFinite)&&Math.hypot(...v)>.001){
     // Choose a reference perpendicular to the new axis, even on a horizontal path.
     const u=Math.abs(v[0])>Math.abs(v[2])||Math.abs(v[1])>Math.abs(v[2])?[-v[1],v[0],0]:[v[2],0,-v[0]]
     const scale=10/Math.hypot(...u)
     $('lfGuide').replaceChildren()
     for(const p of [a,b])row(p.map((n,i)=>n+scale*u[i]),'lfGuide')
     renumber('lfGuide');guideReady=true
    }
   }
   show($('lfTurn'),roll&&!guide)
   show($('lfGuideBox'),guide)
   $('lfGuideHint').hidden=!guide
   $('lfMore').disabled=n>=32||triplet&&n>=3
   $('lfHelp').textContent=sphere?'Kürenin merkezini izleyen 2–8 nokta gir. Çap kesitten alınır.':triplet?'Üç nokta gir. Başlangıç, yay üzerindeki nokta ve son nokta.':
    roll?'İki noktada kesit açısını ve yol boyunca dönmesini ayarlayabilirsin.':
    'Burulma için daire dışında bir kesit ve iki noktalı doğru seç.'
  }
  const base=elements.mode.value==='base'
  $('lfPlane').textContent=st.plane&&(!base||editing||model().sketchOnly)?planeName(st.plane):'XY düzlemi'
 }
 function row(pt,key='lfNodes'){
  const el=document.createElement('div')
  el.className='lf-row'
  el.innerHTML='<span></span>'+pt.map((n,i)=>'<input type="number" step="any" required aria-label="'+'XYZ'[i]+
   ' koordinatı" value="'+esc(fixed(n))+'">').join('')+
   '<button type="button" title="Noktayı sil" aria-label="Noktayı sil">'+I('close')+'</button>'
  q('button',el).onclick=()=>{el.remove();renumber(key);changed()}
  $(key).append(el)
 }
 const nodes=(key='lfNodes')=>qa('.lf-row',$(key)).map(el=>qa('input',el).map(input=>input.valueAsNumber))
 function renumber(key){
  const rows=qa('.lf-row',$(key))
  rows.forEach((el,i)=>{q('span',el).textContent=i+1;q('button',el).disabled=rows.length<=2})
  $(key==='lfNodes'?'lfMore':'lfGuideMore').disabled=rows.length>=32
 }
 function drawSections(list){
  const a=list[0].profile
  stack.innerHTML=list.map(({at,profile},i)=>{
   const first=i===0,last=i===list.length-1
   return section(first?'a':last?'b':'m'+(i-1),first?'Başlangıç kesiti':last?'Bitiş kesiti':i+'. ara kesit',
          profile,true,first?0:a.x,first?0:a.y,at)
  }).join('')
  const boxes=fieldsets()
  q('[data-lf=up]',boxes[0]).disabled=true
  q('[data-lf=down]',boxes.at(-1)).disabled=true
  $('lfSpread').disabled=boxes.length===2
  $('lfAddSection').disabled=boxes.length>=10
 }
 function readSection(x,k,x0=0,y0=0){
  const p={type:x[k+'type'],x:x0+(x[k+'x']||0),y:y0+(x[k+'y']||0)}
  if(x[k+'angle'])p.angle=x[k+'angle']
  if(Number(x[k+'corner']))p.corner=Number(x[k+'corner'])
  return p.type==='circle'?{...p,r:x[k+'d']/2}:{...p,w:x[k+'w'],h:x[k+'h']}
 }
 function readSections(){
  const x=values(editor),a=readSection(x,'a')
  return fieldsets().map(el=>{
   const k=el.dataset.section
   return k==='a'?{at:0,profile:a}:{at:k==='b'?100:x[k+'at'],profile:readSection(x,k,a.x,a.y)}
  })
 }
 if(loft){
  drawSections([{profile:st.profile,at:0},...st.middle||[],{profile:st.top,at:100}])
  $('lfAddSection').onclick=()=>{
   if(!editor.reportValidity())return
   const list=readSections(),a=list.at(-2),b=list.at(-1),profile=clone(a.profile)
   for(const prop of ['x','y','w','h','r','angle'])if(prop in profile&&prop in b.profile)
     profile[prop]=fixed((a.profile[prop]+b.profile[prop])/2)
   list.splice(-1,0,{at:fixed((a.at+100)/2),profile})
   drawSections(list);changed()
   fieldsets().at(-2).scrollIntoView({block:'nearest'})
  }
  $('lfSpread').onclick=()=>{
   const boxes=fieldsets()
   boxes.slice(1,-1).forEach((el,i)=>field(el.dataset.section+'at').value=fixed((i+1)*100/(boxes.length-1)))
   changed()
  }
  stack.onclick=e=>{
   const action=e.target.closest('[data-lf]')?.dataset.lf
   if(!action)return
   const boxes=fieldsets(),i=boxes.indexOf(e.target.closest('[data-section]'))
   if(action==='remove'){
    boxes[i].remove()
    fieldsets().slice(1,-1).forEach((el,j)=>q('.lf-label',el).textContent=(j+1)+'. ara kesit')
    $('lfAddSection').disabled=false
    $('lfSpread').disabled=fieldsets().length===2
    changed();return
   }
   if(!editor.reportValidity())return
   const j=i+(action==='down'?1:-1)
   const list=readSections()
   ;[list[i].profile,list[j].profile]=[list[j].profile,list[i].profile]
   drawSections(list);changed()
   fieldsets()[j].scrollIntoView({block:'center'})
  }
 }else{
  for(const key of ['lfNodes','lfGuide']){
   const main=key==='lfNodes'
   const initial=main?st.path:st.guide||[st.path[0],st.path.at(-1)].map(([x,y,z])=>[x+10,y,z])
   initial.forEach(pt=>row(pt,key))
   renumber(key)
   $(main?'lfMore':'lfGuideMore').onclick=()=>{
    const points=nodes(key)
    if(!editor.reportValidity())return
    const last=points.at(-1),prev=points.at(-2),next=last.slice()
    if(main)next[Math.abs(last[0]-prev[0])>1e-5?1:0]+=20
    else next.forEach((v,i)=>next[i]=(prev[i]+v)/2)
    row(next,key)
    if(!main)$(key).insertBefore($(key).lastChild,$(key).lastChild.previousSibling)
    renumber(key);$(key).scrollTop=$(key).scrollHeight;changed()
   }
  }
 }
 function input(){
  const x=values(editor),base=x.mode==='base'
  const fresh={kind:st.kind,mode:x.mode,z:x.z,profile:readSection(x,'a')}
  if(st.plane&&(!base||editing||model().sketchOnly))fresh.plane=st.plane
  if(!base)fresh.finishCount=st.finishCount||0
  if(st.node)fresh.node=clone(st.node)
  if(loft){
   const list=readSections()
   fresh.length=Number(x.direction)*x.distance
   fresh.top=list.at(-1).profile
   fresh.blend=x.blend
   if(x.tangent)fresh.tangent=x.tangent
   if(list.length>2)fresh.middle=list.slice(1,-1)
  }else{
   Object.assign(fresh,{path:nodes(),curve:x.curve,orientation:x.orientation})
   if(x.cutter==='ball')fresh.ball=true
   if(x.transition)fresh.transition=x.transition
   if(x.roll==='guide')fresh.guide=nodes('lfGuide')
   else if(x.twist)fresh.twist=x.twist
  }
  let p=clone(project)
  let chosen='stock'
  if(editing){
   chosen=id
   if(id==='stock')p.model.base=fresh
   else p.model.operations[Number(id.slice(2))]=fresh
  }else if(base){
   p=InlineSolid.base({base:fresh},names[st.kind]+' parçası')
  }else{
   p.model.operations??=[]
   chosen='@s'+p.model.operations.length
   p.model.operations.push(fresh)
  }
  return {p,chosen,creating:!editing&&base}
 }
 function changed(){
  toggle();error.textContent=''
  if(elements.mode.value!==previousMode){
   const inward=elements.mode.value==='cut'
   if(loft)elements.direction.value=inward?'1':'-1'
   else if((previousMode==='cut')!==inward){
    const z=qa('.lf-row input:nth-of-type(3)',editor)
    for(const input of z)if(Number.isFinite(input.valueAsNumber))input.value=-input.valueAsNumber
   }
   previousMode=elements.mode.value
  }
  scene.refresh()
 }
 editor.oninput=changed
 editor.onchange=e=>{
  if(e.target.tagName!=='SELECT')return
  if(!loft&&e.target.name==='curve'&&['circle','arc'].includes(e.target.value)&&nodes().length===2){
   const [a,b]=nodes()
   if(a.concat(b).every(Number.isFinite)){
    const mid=a.map((v,i)=>(v+b[i])/2)
    mid[Math.abs(a[0]-b[0])>Math.abs(a[1]-b[1])?1:0]+=Math.max(5,Math.hypot(...a.map((v,i)=>v-b[i]))/2)
    row(mid)
    $('lfNodes').insertBefore($('lfNodes').lastChild,$('lfNodes').firstChild.nextSibling)
    renumber('lfNodes')
   }
  }
  changed()
 }
 editor.onsubmit=scene.submit
 changed()
}
function command(action){
 const k=action.slice(5)
 if(k==='edit')return edit(specAt(selected),selected)
 if(Object.hasOwn(names,k))return edit(seed(k))
}
window.Loft={tools,form,edit,command}
})()
