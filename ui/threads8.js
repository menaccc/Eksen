/* Parametric threads on real cylindrical walls; all work runs on the local FreeCAD server. */
window.Threads8=(()=>{
'use strict'
studioIcons.thread8=studioIcons.thread='M7 3h10v18H7zM4 9l16-5M4 13l16-5M4 17l16-5M4 21l16-5'
const modes={cut:'Keserek aç',add:'Malzeme ekle',cosmetic:'Kozmetik gösterim'}
const hands={right:'Sağ',left:'Sol'}
const side=w=>w.inside?'İç':'Dış'
const label=s=>side(s.wall)+' diş · P'+nice(s.pitch)+' · '+hands[s.hand]
const coord=v=>v.map(nice).join(' / ')
const description=w=>'Yüz '+w.face+' · '+side(w)+' Ø'+nice(w.radius*2)+' × '+nice(w.length)+' mm'
const menu=(n,text,list,value,c='')=>`<label class="field ${c}">${text}<select name="${n}">${Object.entries(list).map(([k,l])=>`<option value="${esc(k)}" ${k===String(value)?'selected':''}>${esc(l)}</option>`).join('')}</select></label>`
const sameWall=(a,b)=>a&&b&&a.inside===b.inside&&Math.abs(a.radius-b.radius)<1e-5&&Math.abs(a.length-b.length)<1e-5&&Math.hypot(...minus3(a.origin,b.origin))<1e-5&&Math.hypot(...minus3(a.axis,b.axis))<1e-5
function form(st,index){
 $('right').innerHTML=rightTitle('thread','Vida dişi',label(st))+
  '<div class="pane">'+kv('Silindir','Ø'+nice(st.wall.radius*2)+' mm')+kv('Yöntem',modes[st.mode])+kv('Diş boyu',nice(st.length)+' mm')+
  kv('Radyal ölçü',nice(st.value)+' mm')+kv('Hatve',nice(st.pitch)+' mm')+kv('Ağız sayısı',st.starts)+
  kv('İlerleme',nice(st.pitch*st.starts)+' mm/tur')+kv('Profil açısı',nice(st.flank)+'°')+
  errorBox+'<div class="actions">'+btn('delete','trash','','danger','Sil')+btn('edit-finish','edit','Düzenle','secondary')+'</div></div>'
 return true
}
const original={...Extra}
Object.defineProperty(Extra.names,'thread',{value:'Vida dişi',enumerable:false})
Extra.summary=s=>s.type==='thread'?label(s):original.summary(s)
Extra.form=(s,index)=>s.type==='thread'?form(s,index):original.form(s,index)
Extra.edit=(s,index)=>s.type==='thread'?open(index):original.edit(s,index)
function suggest(w){
 const p=Number(Math.min(2,Math.max(.1,Math.min(w.length,Math.round(w.radius/3*4)/4))).toFixed(3))
 return {length:Math.min(w.length,12*p),pitch:p,value:p*.54,offset:0,flank:60,flat:p*.125,hand:'right',mode:'cut',starts:1,end:'max',angle:0}
}
function fieldName(w,end){
 const c=w.axis.findIndex(x=>Math.abs(x)>.99999)
 return (c<0?(end==='max'?'Üst':'Alt'):(end==='max'?'+':'−')+'XYZ'[c])+' · '+coord(w.origin.map((v,i)=>v+(end==='max'?w.axis[i]*w.length:0)))
}
async function open(index=-1,template=null){
 if(waiting||mode!=='design'||edgeTool||draft||$('editor')?.dataset.changed)return msg('Önce etkin işlemi bitirip bir parça aç.',true)
 const editing=index>=0,old=editing?rounds()[index]:template
 const origin=project,plane=getPlane()
 const base=editing?HistoryTools.before(model(),'@f'+index):clone(model())
 let source=mesh
 let walls
 busy(true)
 try{
  if(editing)source=(await api('mesh',{model:base})).mesh
  walls=(await api('threads8',{model:base})).walls
 }catch(e){return msg(errorText(e),true)}finally{busy(false)}
 if(origin!==project||mode!=='design'||InlineTools.active())return
 if(!editing&&!template&&(!walls.length||plane?.id>0&&walls.every(w=>w.face!==plane.id))){
  if(!source.planes?.length)return msg('Kesintisiz silindir veya düz bir başlangıç yüzü gerekli.',true)
  return seed(base,source,walls,plane)
 }
 if(!walls.length)return msg('Diş için uygun silindir kalmadı.',true)
 const w=editing?walls.find(w=>sameWall(w,old.wall)):walls.find(w=>w.face===plane?.source)
 editor(base,source,walls,w||walls[0],old,index,editing&&!w,false,!!template)
}
function seed(base,source,walls,plane){
 const candidates=source.planes.filter(p=>p.id>0).sort((a,b)=>b.area-a.area)
 if(!candidates.length)return msg('Önce düz yüz seçin.',true)
 const face=candidates.find(p=>p.id===plane?.id)||candidates.find(p=>p.normal[2]>.999)||candidates[0]
 const xy=plane===face&&clickedPoint?minus3(clickedPoint,face.origin):[0,0,0]
 const x=+dot3(xy,face.u).toFixed(3),y=+dot3(xy,face.v).toFixed(3)
 const origin=project,dlg=InlineTools.open('Vida dişi · Başlangıç',`<form id="threadSeed"><div class="fields">
  ${menu('kind','Gövde',{'hole':'Kılavuz deliği','stud':'Saplama'},'hole')}
  ${menu('face','Düz yüz',Object.fromEntries(candidates.map(f=>[f.id,'Yüz '+f.id+' · '+nice(f.area)+' mm²'])),face.id)}
  ${fields([['x','Merkez U',x],['y','Merkez V',y],['d','Silindir çapı',6],['length','Boy',8]])}
  <label class="full"><input name="through" type="checkbox" checked>Boydan boya</label>
 </div><p class="detail">Çap, işlem öncesi silindire aittir. Merkez, yüzün yerel koordinatlarındadır.</p>
 <div class="err" role="alert"></div><div class="actions">${walls.length?'<button type="button" id="threadExisting">Var olan silindir</button>':''}${btn('close','close','Vazgeç')}${confirmBtn('Diş ölçülerine geç')}</div></form>`,{wide:true})
 const f=$('threadSeed'),el=f.elements
 function toggle(){
  const stud=el.kind.value==='stud'
  el.through.closest('label').hidden=stud
  el.namedItem('length').disabled=!stud&&el.through.checked
 }
 f.onchange=toggle;toggle()
 if($('threadExisting'))$('threadExisting').onclick=()=>{
  if(!dlg.open||f.inert||waiting)return
  dlg.close();editor(base,source,walls,walls[0],null,-1,false)
 }
 f.onsubmit=async e=>{
  e.preventDefault()
  if(!dlg.open||f.inert||waiting||origin!==project)return
  const v=values(f),inside=v.kind==='hole',plane=candidates.find(p=>p.id===+v.face)
  const center=plane.origin.map((n,i)=>n+v.x*plane.u[i]+v.y*plane.v[i])
  const op={kind:'extrude',mode:inside?'cut':'add',plane:frameOf(plane),finishCount:rounds().length,end:inside&&v.through?'through':'blind',
   length:inside?(v.through?1:v.length):-v.length,profile:{type:'circle',x:v.x,y:v.y,r:v.d/2}}
  const target=clone(base);(target.operations??=[]).push(op)
  f.inert=true
  try{
   if(!(v.d>0)||op.length===0||v.length<0)throw Error('Pozitif boy ve çap girin.')
   const r=await api('mesh',{model:target})
   if(!dlg.open||origin!==project)return
   const all=(await api('threads8',{model:r.model})).walls
   const wall=all.find(w=>{
    const upper=w.origin.map((n,i)=>n+w.axis[i]*w.length)
    return w.inside===inside&&Math.abs(w.radius-v.d/2)<1e-5&&
        Math.min(Math.hypot(...minus3(center,w.origin)),Math.hypot(...minus3(center,upper)))<1e-5&&
        !walls.some(o=>sameWall(o,w))
   })
   if(!wall)throw Error('Kesintisiz bir silindir oluşmadı. Çapı ve konumu değiştirin.')
   if(!dlg.open||origin!==project)return
   const upper=wall.origin.map((n,i)=>n+wall.axis[i]*wall.length)
   const onTop=Math.hypot(...minus3(upper,center))<1e-5
   const defaults={...suggest(wall),end:inside===onTop?'max':'min'}
   dlg.close()
   editor(r.model,r.mesh,[wall],wall,defaults,-1,false,true)
  }catch(ex){q('.err',f).textContent=errorText(ex)}finally{f.inert=false}
 }
}
function editor(base,source,walls,current,old,index,stale,generated=false,pasted=false){
 const init=old||suggest(current)
 const origin=project,dlg=InlineTools.open('Vida dişi',`<form id="threadEdit"><div class="th-body">
  <div class="th-stage"><canvas id="thView"></canvas><span id="thMode"></span><output id="thStatus"></output></div>
  <div class="th-parameters"><div class="fields">
  ${menu('face','Silindirik yüz',Object.fromEntries(walls.map(w=>[w.face,description(w)])),current.face,'full')}
  ${menu('mode','İşlem',modes,init.mode)}${menu('hand','Yön',hands,init.hand)}
  ${fields([['pitch','Hatve',init.pitch],['length','Diş boyu',init.length],['value','Radyal yükseklik',init.value],['flat','Uç düzlüğü',init.flat],['flank','Profil açısı',init.flank,'°'],['starts','Ağız sayısı',init.starts,''],['angle','Başlangıç açısı',init.angle,'°'],['offset','Uçtan mesafe',init.offset]])}
  ${menu('end','Başlangıç ucu · X / Y / Z',{max:fieldName(current,'max'),min:fieldName(current,'min')},init.end,'full')}
  </div>
  <div id="thNote"></div>
  ${stale?'<label class="th-confirm"><input type="checkbox" id="thRebind" required>Önceki silindir değişti. Seçtiğim yeni silindire bağla.</label>':''}<p class="detail">Simetrik, düz uçlu V profil. Giriş pahı ve tolerans payı eklenmez. FCStd sabit geometri içerir.</p></div>
 </div><div class="err" role="alert"></div><div class="actions">
 ${index<0&&!generated&&source.planes?.length?'<button id="thCreate" type="button">Delik veya saplama</button>':''}
 <span class="grow"></span>${btn('close','close','Vazgeç')}<button id="thPreview" type="button" class="secondary">Önizle</button>${confirmBtn()}</div></form>`,{wide:true})
 const f=$('threadEdit'),el=f.elements,note=$('thNote'),status=$('thStatus'),stage=new CadView($('thView')),error=q('.err',f)
 const selectable={...source,facePlanes:source.faceSources}
 stage.setGrid(false)
 let response=null,previewInput=null,position=-1,locked=false,stopped=false
 const cleanup=()=>{stopped=true;stage.destroy()}
 dlg.addEventListener('close',cleanup,{once:true})
 if(generated)dlg.dataset.changed='1'
 if($('thCreate'))$('thCreate').onclick=()=>{
  if(!dlg.open||locked||waiting)return
  dlg.close()
  seed(base,source,walls,getPlane())
 }
 const get=()=>walls.find(w=>w.face===Number(el.face.value))
 function sync(){
  const w=get(),v=values(f)
  const diameter=2*(w.radius+((w.inside=== (v.mode==='cut'))?1:-1)*v.value)
  $('thMode').textContent=description(w)
  note.innerHTML=kv('İlerleme',nice(v.pitch*v.starts)+' mm/tur')+kv('Sarım',nice(v.length/(v.pitch*v.starts))+' tur')+(v.mode==='cosmetic'?kv('Geometri','Yalnız gösterim'):kv('Profil uç çapı','Ø'+nice(diameter)+' mm'))
  if(v.mode==='cosmetic')note.innerHTML+='<small>Kozmetik çizgi tek parça görünümünde, son diş grubunda gösterilir.</small>'
  response=previewInput=null;error.textContent=''
  status.textContent='Kaynak model'
  if(stage.mesh!==selectable){stage.setModel(base);stage.setMesh(selectable,false)}
  stage.setFace(w.face)
  stage.onFace=(id,pt,part,src)=>{
   if(stopped||locked||response||!walls.some(v=>v.face===src))return
   el.face.value=src;choose()
  }
 }
 function choose(){
  if(stale)$('thRebind').checked=false
  const w=get(),v=suggest(w)
  if(!pasted)for(const k of ['length','pitch','value','flat','offset'])el.namedItem(k).value=v[k]
  for(const option of el.end.options)option.textContent=fieldName(w,option.value)
  sync()
 }
 f.oninput=e=>{
  if(e.target.name==='face'){choose();return}
  if(e.target.name==='pitch'){
   const p=e.target.valueAsNumber
   if(Number.isFinite(p)){el.namedItem('value').value=+(p*.54).toFixed(6);el.flat.value=+(p*.125).toFixed(6)}
  }
  sync()
 }
 function build(){
  const p=clone(project);p.model=clone(index<0?base:model())
  const rows=(p.model.finishing??=[])
  position=index<0?rows.length:index
  const v=values(f)
  delete v.face
  rows[position]={type:'thread',wall:get(),...v}
  if(old?.node)rows[position].node=old.node
  return p
 }
 async function run(commit){
  if(locked||stopped||waiting||!dlg.open||origin!==project||!f.reportValidity())return
  const p=build()
  if(stale&&!$('thRebind').checked)return
  error.textContent='';f.inert=locked=true
  try{
   status.textContent='Diş hesaplanıyor…'
   if(!response||!same(previewInput,p.model)){
    response=await api('mesh',{model:p.model})
    previewInput=p.model
   }
   if(stopped||!dlg.open||origin!==project||!f.isConnected)return
   if(commit){
    if(await apply(p,'@f'+position,true,'edit',true,response))dlg.close()
   }else{
    stage.setModel(response.model);stage.setMesh(response.mesh,false);stage.setFace(null)
    status.textContent='Önizleme · '+nice(response.mesh.volume)+' mm³'
   }
  }catch(ex){error.textContent=errorText(ex);status.textContent='İşlem uygulanmadı'}
  finally{f.inert=locked=false}
 }
 f.onsubmit=e=>{e.preventDefault();run(true)}
 $('thPreview').onclick=()=>run(false)
 sync()
 if(stale)error.textContent='Eski yüz değişti. Yeni silindiri seç.'
}
return {open,properties:()=>({})}
})()

