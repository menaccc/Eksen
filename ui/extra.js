/* Additional operations run on the solid produced by the preceding step. */
(() => {
'use strict'
Object.assign(studioIcons,{
 shell:'M3 5h4v11h10V5h4v15H3zM7 5h10M3 5l4-3h14v3',
 draft:'M3 20h18L16 4H8zM3 3v2m0 3v2m0 3v2M3 8l4 1',
 scale:'M3 3h18v18H3zM3 13h8v8M12 12l6-6M14 6h4v4',
 mirror:'M9 5 2 18h7zM15 5l7 13h-7zM12 2v4m0 3v6m0 3v4',
 moveface:'M2 14l10-4 10 4-10 4zM2 14v3l10 4 10-4v-3M12 2v12M8 6l4-4 4 4',
 offset:'M3 20V8a5 5 0 0 1 5-5h12M8 21V10a2 2 0 0 1 2-2h11M12 16l7-7m-4 0h4v4'
})
const names={shell:'Kabuk',draft:'Kalıp açısı',scale:'Ölçek',mirror:'Gövde aynala',moveface:'Yüz it/çek',offset:'Gövde ofseti'}
const labels={shell:'Et kalınlığı',draft:'Açı',scale:'Ölçek katsayısı',mirror:'Düzlem konumu',moveface:'Mesafe',offset:'Tüm yüzeylere ofset'}
const defaults={shell:1.5,draft:3,scale:1.1,mirror:0,moveface:2,offset:1}
const units={shell:'mm',draft:'°',scale:'×',mirror:'mm',moveface:'mm',offset:'mm'}
const faceLabels={shell:'Açılacak yüz',draft:'Eğilecek yüz',moveface:'Taşınacak yüz'}
const unitValue=st=>Number(st.value).toLocaleString('tr-TR',{maximumFractionDigits:6})+' '+units[st.type]
const summary=st=>st.type==='mirror'?(st.plane==='face'?'Yüz '+st.face:st.plane):unitValue(st)
function tools(){
 return Object.keys(names).map(k=>btn('extra-'+k,k,'<span>'+names[k].replace(' ','<br>')+'</span>','',names[k])).join('')
}
function faceLabel(f){
 const k=f.normal.findIndex(v=>Math.abs(v)>.99999)
 const axis=k<0?'Eğik':(f.normal[k]<0?'−':'+')+'XYZ'[k]
 return 'Yüz '+f.id+' · '+axis+' · '+nice(f.area)+' mm²'
}
function form(st,index){
 let body=''
 if(faceLabels[st.type])body+=kv(faceLabels[st.type],'Yüz '+st.face)
 if(st.type==='draft')body+=kv('Sabit düzlem','Yüz '+st.neutral)
 if(st.type==='scale')body+=kv('Merkez','Orijin')
 if(st.type==='mirror')body+=kv('Birleştir',st.merge?'Evet':'Hayır')
 if(st.plane!=='face')body+=kv(labels[st.type],unitValue(st))
 $('right').innerHTML=rightTitle(st.type,names[st.type],summary(st))+
  '<div class="pane extra-panel">'+body+errorBox+'<div class="actions">'+
  btn('delete','trash','','danger','Sil')+btn('extra-edit-'+index,'edit','Düzenle','secondary')+'</div></div>'
 return true
}
async function edit(st,index=-1){
 if(!st||!Object.hasOwn(names,st.type)||waiting)return
 if(draft||edgeTool||$('editor')?.dataset.changed)return showError('Önce mevcut işlemi onayla veya Esc ile vazgeç.')
 const type=st.type,editing=index>=0
 let planes=mesh.planes||[]
 if((faceLabels[type]||type==='mirror')&&editing){
  const m=HistoryTools.before(model(),'@f'+index)
  busy(true)
  try{planes=(await api('mesh',{model:m})).mesh.planes||[]}
  catch(e){return showError(errorText(e))}
  finally{busy(false)}
 }
 let html=''
 if(type==='mirror'){
  const active=editing?st.face:getPlane()?.id
  const plane=active?'face':st.plane||'XY'
  const list=['XY','XZ','YZ']
  if(planes.length)list.push('face')
  html+='<label class="field full">Aynalama düzlemi<select name="plane">'+list.map(k=>'<option value="'+k+'" '+(k===plane?'selected':'')+'>'+(k==='face'?'Düz yüz':k)+'</option>').join('')+'</select></label>'
  html+='<label class="field full">Yüz<select name="face">'+planes.map(f=>'<option value="'+f.id+'" '+(f.id===active?'selected':'')+'>'+esc(faceLabel(f))+'</option>').join('')+'</select></label>'
 }
 if(type==='scale')html+='<div class="full">'+kv('Merkez','Orijin')+'</div>'
 if(faceLabels[type]){
  if(!planes.length)return showError('Bu işlem için düz bir yüz gerekiyor.')
  const current=editing?st.face:getPlane()?.id
  html+='<label class="field full">'+faceLabels[type]+'<select name="face" required>'+
    '<option value="">Yüz seç</option>'+planes.map(f=>'<option value="'+f.id+'" '+(f.id===current?'selected':'')+'>'+esc(faceLabel(f))+'</option>').join('')+'</select></label>'
 }
 if(type==='draft')html+='<label class="field full">Sabit düzlem<select name="neutral" required></select></label>'
 const distance=st.value??defaults[type],direction=type==='moveface'||type==='offset'
 if(direction)html+='<label class="field full">Yön<select name="direction"><option value="1">Dışarı</option><option value="-1" '+(distance<0?'selected':'')+'>İçeri</option></select></label>'
 html+=fields([['value',labels[type],direction?Math.abs(distance):distance,units[type],'full']])
 if(type==='mirror')html+='<label class="full extra-check"><input type="checkbox" name="merge" '+(st.merge?'checked':'')+'>Orijinal gövdeyle birleştir</label>'
 modal(names[type],'<form id="extra-form"><div class="fields">'+html+'</div><div class="err" role="alert"></div>'+
  '<div class="actions">'+btn('close','close','Vazgeç')+confirmBtn()+'</div></form>')
 const editor=$('extra-form'),value=editor.elements.value
 value.min=.01;value.max=2000
 if(type==='scale'){value.min=.001;value.max=1000}
 if(type==='mirror'){
  value.min=-100000;value.max=100000
  const {plane,face}=editor.elements
  function sync(){
   const flat=plane.value==='face'
   value.disabled=flat;value.closest('label').hidden=flat
   face.disabled=!flat;face.closest('label').hidden=!flat
  }
  plane.onchange=sync;sync()
 }
 if(type==='draft'){
  value.min=-89.99;value.max=89.99
  const source=editor.elements.face,neutral=editor.elements.neutral
  function choices(index){
   const face=planes.find(f=>f.id===Number(source.value))
   const others=face?planes.filter(f=>Math.abs(f.normal.reduce((v,x,k)=>v+x*face.normal[k],0))<.99999999):[]
   neutral.innerHTML=others.length?others.map(f=>'<option value="'+f.id+'">'+esc(faceLabel(f))+'</option>').join(''):'<option value="">Uygun yüz yok</option>'
   if(index)neutral.value=String(index)
  }
  choices(st.neutral);source.onchange=()=>choices()
 }
 if(!value.disabled)value.select()
 editor.onsubmit=async e=>{
  e.preventDefault()
  if(waiting)return
  const p=clone(project),step={type,value:value.valueAsNumber}
  if(direction)step.value*=Number(editor.elements.direction.value)
  if(type==='mirror'){
   step.plane=editor.elements.plane.value
   step.merge=editor.elements.merge.checked
   if(step.plane==='face')step.value=0
  }
  if(faceLabels[type]||step.plane==='face'){
   const face=planes.find(f=>f.id===Number(editor.elements.face.value))
   if(!face)return
   step.face=face.id;step.normal=face.normal
  }
  if(type==='draft'){
   const neutral=planes.find(f=>f.id===Number(editor.elements.neutral.value))
   if(!neutral)return
   step.neutral=neutral.id;step.neutralNormal=neutral.normal
  }
  const history=p.model.finishing??=[]
  const at=editing?index:history.length
  history[at]=step
  const submit=q('button[type=submit]',editor)
  submit.disabled=true
  try{
   if(await apply(p,'@f'+at,true,'edit',true))$('modal').close()
  }catch(error){q('.err',editor).textContent=errorText(error)}
  finally{submit.disabled=false}
 }
}
function command(action){
 const type=action.slice(6)
 if(type.startsWith('edit-')){
  const index=Number(type.slice(5))
  return edit(rounds()[index],index)
 }
 return edit({type})
}
window.Extra={tools,command,names,summary,edit,form}
})()
