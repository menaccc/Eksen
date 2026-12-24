/* Face-first assembly. Reference faces belong to their components, even when
   the preview changes the order of visible triangles or hides a component. */
;window.Mate26=(()=>{
 'use strict'
 const labels={coincident:'Çakışık',center:'Ortala',parallel:'Paralel',perpendicular:'Dik',distance:'Mesafe',angle:'Açı',cylinder:'Eş merkezli'}
 const captions={
  coincident:'Yüzler aynı düzleme gelir. Yanal konum serbest kalır.',
  center:'Yüz merkezleri ve düzlemleri çakışır.',
  parallel:'Yüzler paralel kalır. Aralarındaki mesafe serbesttir.',
  perpendicular:'Yüzler birbirine dik kalır.',
  distance:'Paralel düzlemler arasındaki mesafeyi referans yüzün normaline göre ayarla.',
  angle:'İki yüzün dış normalleri arasındaki açıyı belirle.',
  cylinder:'Silindir eksenleri çakışır. Boyuna konum ve eksen etrafındaki dönüş serbest kalır.'
 }
 const paths={
  coincident:'M3 5h18M3 19h18M6 12h12M12 2v8m-3-3 3 3 3-3M12 22v-8m-3 3 3-3 3 3',
  center:'M2 12h20M12 2v20M4 7h16v10H4zM9 10h6v4H9z',
  parallel:'M3 18 10 5M14 18 21 5',perpendicular:'M3 20h18M12 4v16M12 14h6v6',
  distance:'M3 4v16M21 4v16M3 12h18M7 8l-4 4 4 4m10-8 4 4-4 4',
  angle:'M20 4 3 20h19M11 12a10 10 0 0 1 4 8',
  cylinder:'M12 2a10 10 0 1 0 .001 0M12 7a5 5 0 1 0 .001 0'
 }
 const icon=k=>'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[k]+'"/></svg>'
 const planeModes=Object.keys(labels).filter(k=>k!=='cylinder')
 let session=null,pre=null
 const part=id=>components().find(c=>c.id===id)
 const pose=id=>mesh.components.find(c=>c.id===id)
 const fixed=c=>!!c.fixed||!!Groups7.constrained(c.id)
 const fixedHint='İki parça da sabit. Hareket edecek parçanın sabitlemesini kaldır.'
 const entries=c=>c.mate?.mode==='set'?c.mate.constraints:[]
 const byFace=(id,n)=>[...(mesh.planes||[]),...(mesh.cylinders||[])].find(r=>r.component===id&&r.face===n)
 const cylinder=r=>!!r.localAxis
 const nextFace=r=>cylinder(r)?'Diğer parçadan silindirik bir yüz seç.':'Diğer parçadan bir düz yüz seç.'
 const anchor=r=>cylinder(r)?{type:'cylinder',axis:r.localAxis,center:r.localCenter,radius:r.radius,internal:r.internal}:
   {type:'plane',axis:r.localNormal,center:r.localCenter}
 const dot=(a,b)=>a.reduce((x,v,i)=>x+v*b[i],0)
 const opposite=(a,b)=>dot(a.normal||a.axis,b.normal||b.axis)<0
 const valid=(ok,message)=>{if(!ok)throw Error(message)}
 function refs(c){
  if(!c.mate||c.mate.suppressed)return []
  return entries(c).length?entries(c).map(m=>m.target):[c.mate.target]
 }
 function depends(c,id,visited=new Set()){
  if(visited.has(c.id))return false
  visited.add(c.id)
  return refs(c).some(key=>key===id||part(key)&&depends(part(key),id,visited))
 }
 function order(a,b){
  const x=part(a.component),y=part(b.component)
  valid(x&&y&&x!==y,'İkinci yüzü başka bir parçadan seç.')
  valid(!(fixed(x)&&fixed(y)),fixedHint)
  if(fixed(x))return [b,a]
  if(fixed(y))return [a,b]
  if(depends(y,x.id)||(!depends(x,y.id)&&x.mate&&!y.mate))return [b,a]
  return [a,b]
 }
 function setList(c,list){
  const world=pose(c.id)
  c.position=world.position.slice()
  c.rotation=world.rotation.slice()
  c.mate=list.length?{mode:'set',target:list[0].target,constraints:list}:null
 }
 // A shaft end must share an edge with the selected cylinder. Filter by
 // local direction before preview, so already-rotated instances work too.
 function shaftEnds(cyl){
  if(!cyl?.closed||!cyl.endFaces?.length)return []
  const candidates=[]
  for(const plane of mesh.planes||[]){
   if(plane.component!==cyl.component||!cyl.endFaces.includes(plane.face))continue
   const sign=dot(plane.localNormal,cyl.localAxis)
   if(Math.abs(sign)<1-1e-9)continue
   const offset=dot(plane.localCenter.map((x,i)=>x-cyl.localCenter[i]),cyl.localAxis)
   if(Math.abs(Math.abs(offset)-cyl.length/2)>1e-5)continue
   const d=cyl.localAxis.map(Math.abs),axis=d.indexOf(Math.max(...d))
   const side=(offset>0?'+':'−')+'XYZ'[axis]
   candidates.push({plane,sign,offset,label:'Yüz '+plane.face+' ('+side+')'})
  }
  return candidates.sort((x,y)=>y.offset-x.offset)
 }
 function seats(s){
  if(s.index!=null||s.kind!=='cylinder'||!s.a||!s.b)return []
  const ends=shaftEnds(s.b)
  return shaftEnds(s.a).flatMap(a=>ends.map(b=>({
   id:a.plane.face+'-'+b.plane.face,label:a.label+' → '+b.label,
   a:a.plane,b:b.plane,flip:(s.flip?-1:1)*a.sign*b.sign>0
  })))
 }
 function seatFields(s){
  const options=seats(s)
  if(!options.length)return ''
  return '<label class="field seat31">Uç hizalama · Hareketli → referans<select name="seat31">'+
   '<option value="">Eksen boyunca serbest</option>'+
   options.map(x=>'<option value="'+x.id+'"'+(s.seat===x.id?' selected':'')+'>'+x.label+'</option>').join('')+
   '</select></label>'+(s.seat?fields([['seatGap31','Uç mesafesi',s.gap,'mm']]):'')
 }
 function build(s){
  const {a,b,kind,flip,index}=s
  valid(a&&b&&a.component!==b.component,'Farklı parçalardan iki yüz seç.')
  valid(cylinder(a)===cylinder(b)&&cylinder(a)===(kind==='cylinder'),'İki düz yüz veya iki silindirik yüz seç.')
  const c=part(a.component),target=part(b.component)
  valid(c&&target&&!fixed(c),'Hareketli bir bileşen seç.')
  valid(!depends(target,c.id),'Bu ilişki döngü oluşturur. Hareketli ve referans parçayı değiştir.')
  valid(!c.mate||c.mate.mode==='set'&&!c.mate.suppressed||s.replace,'Mevcut ilişkiyi değiştirmek için önce onay kutusunu işaretle.')
  const p=clone(project),m=p.model.components.find(x=>x.id===c.id),list=entries(m)
  const item={mode:kind,target:b.component,face:a.face,targetFace:b.face,anchors:{face:anchor(a),targetFace:anchor(b)}}
  if(kind!=='angle'&&kind!=='perpendicular')item.flip=flip
  if(kind==='angle'||kind==='distance'){
   valid(Number.isFinite(s.value),'Geçerli bir ölçü gir.')
   if(kind==='angle')valid(s.value>=0&&s.value<=180,'Açıyı 0° ile 180° arasında gir.')
   item[kind==='angle'?'angle':'offset']=s.value
  }
  valid(!list.some((m,i)=>i!==index&&m.mode===kind&&m.face===item.face&&m.target===item.target&&m.targetFace===item.targetFace),'Bu ilişki zaten var. Mevcut ilişkiyi düzenle.')
  if(index!=null){
   valid(list[index]&&s.owner===m.id,'Düzenlediğin ilişkiyi yeniden seç.')
   list[index]=item
  }else{
   valid(list.length<12,'Bu parçada en fazla 12 ilişki kullanabilirsin.')
   list.push(item)
  }
  if(s.seat){
   const entry=seats(s).find(x=>x.id===s.seat)
   valid(entry,'Uç yüzleri yeniden seç.')
   valid(list.length<12,'Uç hizalama için iki boş ilişki gerekli.')
   valid(Number.isFinite(s.gap),'Uç mesafesini gir.')
   const {a,b,flip}=entry
   valid(!list.some(r=>r.face===a.face&&r.target===b.component&&r.targetFace===b.face&&['distance','coincident','center'].includes(r.mode)),'Bu uç yüzler zaten bağlı. Uç hizalamayı serbest bırak.')
   list.push({mode:s.gap?'distance':'coincident',target:b.component,face:a.face,targetFace:b.face,flip,
    anchors:{face:anchor(a),targetFace:anchor(b)},...(s.gap?{offset:s.gap}:{})})
  }
  setList(m,list)
  return {p,id:c.id}
 }
 function marks(a,b){
  const map=new Map()
  if(a)map.set(a.component,new Map([[a.face,[26,130,243]]]))
  if(b)map.set(b.component,new Map([[b.face,[245,145,35]]]))
  if(session?.seat&&a&&b){
   const option=seats(session).find(x=>x.id===session.seat)
   if(option){map.get(a.component).set(option.a.face,[41,184,233]);map.get(b.component).set(option.b.face,[245,184,62])}
  }
  view.mateMarks26=map.size?map:null
  view.invalidate()
 }
 const current=s=>session===s&&s.origin===project&&mode==='assembly'&&s.form?.isConnected
 function restore(s){
  if(!s.preview)return
  if(s.preview===view.mesh){
   view.setMesh(s.before,false)
   view.restoreCamera(s.camera)
  }
  s.preview=null
 }
 function cancelPreview(s){
  clearTimeout(s.timer)
  s.seq++
  s.cache=null
  restore(s)
 }
 function clear(){
  window.MatePopup26?.clear()
  if(!(session||pre))return
  const s=session
  if(pre?.hint&&$('notice')?.textContent===pre.hint)msg('')
  pre=session=null
  if(s){
   cancelPreview(s)
   if(view.onMateFace===s.handler)view.onMateFace=null
   window.Ghost26?.session(null)
  }
  marks()
  $('mateHelp26')?.remove()
 }
 function report(s,message,state=''){
  if(!current(s))return
  const out=$('mateStatus26')
  out.textContent=message
  out.dataset.state=state
 }
 function refresh(s){
  cancelPreview(s)
  const token=s.seq
  const commit=$('mateCommit26')
  commit.disabled=true
  if(!s.a||!s.b)return
  let candidate
  try{candidate=build(s)}catch(e){report(s,errorText(e),'error');return}
  report(s,'Önizleme hazırlanıyor…')
  s.timer=setTimeout(async()=>{
   if(!current(s)||token!==s.seq)return
   try{
    const data=await api('mesh',{model:candidate.p.model})
    if(!current(s)||token!==s.seq||waiting)return
    s.camera=view.camera()
    s.preview=Groups7.filtered(data.mesh)
    view.setMesh(s.preview,false,s.b.origin||s.b.center)
    view.highlight(null)
    marks(s.a,s.b)
    const hit=data.mesh.clashes
    report(s,hit?.length?'Önizleme · '+hit.length+' çarpışma, '+nice(hit.reduce((n,r)=>n+r[2],0))+' mm³ kesişim':'Önizleme hazır · Çarpışma yok',hit?.length?'warning':'ok')
    s.cache={...candidate,data}
    commit.disabled=false
   }catch(e){
    if(!current(s)||token!==s.seq)return
    restore(s)
    report(s,errorText(e),'error')
   }
  },110)
 }
 async function commit(s){
  if(waiting||!current(s)||!s.cache||s.submitting)return
  const {p,id,data}=s.cache
  const previewCamera=s.preview===view.mesh?view.camera():null
  s.submitting=true
  try{
   if(await apply(p,id,!previewCamera,'edit',true,data)){
    if(previewCamera)view.restoreCamera(previewCamera)
    msg(s.seat?'Eş merkezli ilişki ve uç hizalama eklendi.':labels[s.kind]+' ilişkisi '+(s.index!=null?'güncellendi.':'eklendi.'))
   }
  }catch(e){report(s,errorText(e),'error')}
  finally{s.submitting=false}
 }
 function setMode(s,kind){
  s.kind=kind
  s.seat='';s.gap=0
  // Keep a previously aligned axis when a second constraint only needs a translation.
  s.flip=false
  if(s.a&&s.b){
   if(kind==='parallel'||kind==='cylinder')s.flip=opposite(s.a,s.b)
   else if(['center','distance','coincident'].includes(kind)&&entries(part(s.a.component)).length&&
     dot(s.a.normal,s.b.normal)>1-1e-7)s.flip=true
  }
  s.value=kind==='distance'?5:45
 }
 function pickFace(s,r){
  if(waiting||!current(s))return
  if(!r)return report(s,'Düz bir yüz veya silindir seç.','error')
  if(s.a&&s.b)return msg('Yüzü değiştirmek için paneldeki yüz adına tıkla.')
  try{
   if(s.index!=null){
    valid(s.a?r.component!==s.owner:r.component===s.owner,'Hareketli parça değiştirilemez. İlgili bileşenin yüzünü seç.')
   }
   if(!s.a&&!s.b){
    s.a=r
   }else{
    const a=s.a||r,b=s.b||r
    valid(cylinder(a)===cylinder(b),nextFace(s.a||s.b))
    valid(a.component!==b.component,'İkinci yüzü başka bir parçadan seç.')
    ;[s.a,s.b]=s.index!=null?[a,b]:order(a,b)
    setMode(s,cylinder(a)?'cylinder':s.kind==='cylinder'?'coincident':s.kind)
   }
   s.replace=false
   draw(s)
  }catch(e){report(s,errorText(e),'error')}
 }
 const local=(cmd,body,title,cls='')=>'<button type="button" data-m26="'+cmd+'" class="'+cls+'" title="'+esc(title)+'" aria-label="'+esc(title)+'">'+body+'</button>'
 function faceRow(r,key,text){
  const label=r?part(r.component).name+' · Yüz '+r.face+(cylinder(r)?' · Ø'+nice(2*r.radius):''):'Modelden seç'
  return local(key,'<span>'+text+'</span><b>'+esc(label)+'</b>'+(r?I('close'):I('point')),r?label+' · Seçimi kaldır':text+' · Yüz seç','m26face '+key+(r?' chosen':''))
 }
 function draw(s){
  cancelPreview(s)
  const {a,b,kind}=s,both=!!(a&&b)
  const owner=a&&part(a.component),old=owner?.mate
  const swapping=both&&!fixed(part(b.component))&&s.index==null
  const curved=cylinder(a||b||{})
  const modes=curved?['cylinder']:planeModes
  const canFlip=both&&!['angle','perpendicular'].includes(kind)
  const opposed=kind==='parallel'||kind==='cylinder'?s.flip:!s.flip
  const replace=both&&old&&(old.mode!=='set'||old.suppressed)
  const existing=owner&&entries(owner).length
  s.form.innerHTML='<div class="m26heading">Yüzler'+(swapping?local('swap','Parçaları değiştir','Hareketli ve referans parçayı değiştir'):'')+'</div>'+
   faceRow(a,'first',both?'Hareketli':'1. yüz')+faceRow(b,'second',both?'Referans':'2. yüz')+
   (window.Ghost26?.control(s)||'')+
   (both&&existing?'<p class="detail">'+existing+' kayıtlı ilişki · '+(s.index!=null?'Seçilen düzenleniyor':'Diğerleri korunur')+'</p>':'')+
   '<div class="m26heading">İlişki türü</div><div class="m26modes">'+modes.map(k=>local('mode-'+k,icon(k)+labels[k],labels[k],(k===kind?'picked':'')+(k==='cylinder'?' full':''))).join('')+'</div>'+
   (both?'<p class="detail">'+(s.seat?'Uçlar hizalanır. Eksen çevresindeki dönüş serbest kalır.':captions[kind])+'</p>':'')+
   seatFields(s)+
   (both&&['angle','distance'].includes(kind)?fields([['quantity',labels[kind],s.value,kind==='angle'?'°':'mm']]):'')+
   (canFlip?local('flip',I('back')+'<span>Yönü ters çevir</span><small>'+(opposed?'Karşılıklı':'Aynı yön')+'</small>','Yönü ters çevir','m26flip'):'')+
   (replace?'<label class="m26warning"><input type="checkbox" name="replace" '+(s.replace?'checked':'')+'> Bu parçanın önceki '+(old.suppressed?'bastırılmış ':'')+'ilişkisinin yerine uygula</label>':'')+
   '<output id="mateStatus26" role="status">'+(both?'':a||b?nextFace(a||b):'İki farklı parçadan birer yüz seç. Sabit parça referans alınır.')+'</output>'+
   '<div class="actions">'+local('cancel','İptal','İptal (Esc)')+'<button type="submit" id="mateCommit26" class="primary" disabled>'+I('check')+'Uygula</button></div>'
  s.form.dataset.changed='1'
  view.highlight(null)
  window.Ghost26?.session(s)
  marks(a,b)
  refresh(s)
  window.MatePopup26?.pair(s)
 }

 function open(first=null,edit=null){
  if(mode!=='assembly'||waiting)return
  if(session)return
  if($('editor')?.dataset.changed)return showError('Önce yapılan değişiklikleri onayla veya iptal et.')
  if(components().length<2)return msg('Önce ikinci parçayı ekle.')
  if(components().every(fixed))return msg('Hareket edecek parçanın sabitlemesini kaldır.')
  const saved=edit==null?null:entries(chosenPart())[edit]
  resetTool()
  ribbonPage='design'
  render()
  const s=session={origin:project,seq:0,index:edit,owner:selected,kind:'coincident',before:view.mesh,a:first,b:null,replace:false}
  if(saved){
   s.a=byFace(selected,saved.face)
   s.b=byFace(saved.target,saved.targetFace)
   setMode(s,saved.mode)
   s.flip=saved.flip??s.flip
   s.value=saved.offset??saved.angle??s.value
  }
  const panel=$('right')
  panel.innerHTML=rightTitle('link','Montaj ilişkisi',saved?'İlişkiyi düzenle':'Modelden iki yüz seç')+'<form id="editor" class="pane mateEditor26"></form>'
  panel.scrollTop=0
  s.form=$('editor')
  s.handler=(id,p,owner,n)=>pickFace(s,byFace(owner,n))
  view.onMateFace=s.handler
  s.form.onsubmit=e=>{e.preventDefault();commit(s)}
  s.form.oninput=e=>{
   const name=e.target.name
   if(name==='ghostPick26'||name==='ghostPreview26'){
    s[name]=e.target.checked
    window.Ghost26?.session(s)
    return
   }
   if(name==='seat31'){s.seat=e.target.value;s.gap=0;draw(s);return}
   if(name==='seatGap31')s.gap=e.target.valueAsNumber
   if(e.target.name==='quantity')s.value=e.target.valueAsNumber
   if(e.target.name==='replace')s.replace=e.target.checked
   refresh(s)
  }
  s.form.onclick=e=>{
   const cmd=e.target.closest('[data-m26]')?.dataset.m26
   if(!cmd||waiting)return
   if(cmd==='cancel')return select(selected)
   if(cmd==='first'||cmd==='second'){
    if(!(cmd==='first'?s.a:s.b))return
    if(cmd==='first')s.a=null
    else s.b=null
    s.replace=false;s.seat='';s.gap=0
    if(!s.a&&!s.b)setMode(s,'coincident')
   }else if(cmd==='swap'){
    ;[s.a,s.b]=[s.b,s.a]
    s.replace=false;s.seat='';s.gap=0
   }else if(cmd==='flip')s.flip=!s.flip
   else if(cmd.startsWith('mode-')){
    const next=cmd.slice(5)
    if(next===s.kind)return
    setMode(s,next)
   }else return
   draw(s)
  }
  draw(s)
  return s
 }
 function panel(c){
  if(session&&current(session))return true
  const items=entries(c)
  if(!items.length||c.mate.suppressed||Groups7.constrained(c.id))return false
  const title=r=>labels[r.mode]+(r.mode==='angle'?' · '+nice(r.angle)+'°':r.mode==='distance'?' · '+nice(r.offset)+' mm':'')
  $('right').innerHTML=rightTitle('link','Montaj ilişkileri',c.name)+
   '<section class="pane mateList26"><div class="m26heading">Bağlı yüzler <span>'+items.length+'</span></div>'+
   items.map((r,i)=>'<div class="m26entry">'+local('edit-'+i,icon(r.mode)+'<span><b>'+esc(title(r))+'</b><small>Yüz '+r.face+' · '+esc(part(r.target)?.name||'—')+' / '+r.targetFace+'</small></span>',title(r)+' · Düzenle','pairEdit')+
    local('remove-'+i,I('trash'),title(r)+' · İlişkiyi kaldır','danger')+'</div>').join('')+
   btn('mate-new26','plus','İlişki ekle','secondary fullbtn')+
   '<div class="actions">'+btn('asm-suppress','link','Tümünü bastır')+btn('mate-free','back','Tümünü kaldır')+'</div>'+errorBox+'</section>'
  const host=q('.mateList26')
  const freedom=window.Freedom26?.analyze(model(),mesh,c.id)
  if(freedom?.basis.length){
   const note=document.createElement('p')
   note.className='dragTip26'
   note.textContent=freedom.basis.length===3?'Parçayı sol tuşla sürükleyebilirsin.':freedom.label+' · Sol tuşla sürükle'
   host.prepend(note)
  }
  host.onclick=async e=>{
   const cmd=e.target.closest('[data-m26]')?.dataset.m26
   if(!cmd||waiting)return
   const index=Number(cmd.split('-')[1])
   if(cmd.startsWith('edit-'))return open(null,index)
   if(cmd.startsWith('remove-')){
    const p=clone(project),item=p.model.components.find(r=>r.id===c.id)
    setList(item,entries(item).filter((r,i)=>i!==index))
    if(await apply(p,c.id,false))msg('İlişki kaldırıldı · Ctrl+Z ile geri alabilirsin.')
   }
  }
  return true
 }
 // Plain surface selection never starts a solver or changes the assembly pose.
 // Keep the last clicked component selected for the property pane and shortcuts.
 const pending=()=>pre?.origin===project&&pre.mesh===mesh?pre:null
 function startPair(first,second,pt){
  const s=open(first)
  if(s){s.pickPt=pt;pickFace(s,second)}
 }
 function pick(v,pt,e){
  if(mode!=='assembly'||waiting||v!==view||v.section||spread||activeTool||window.InlineTools?.active())return false
  if(!session&&(v.onMateFace||$('editor')?.dataset.changed))return false
  const hit=v.faceAt(...pt),r=hit.featureId&&byFace(hit.featureId,hit.source)
  if(session){
   if(!r&&hit.featureId){
    const single=session.a&&session.b?null:session.a||session.b
    msg(single?nextFace(single):'Bu yüz yerine düz bir yüz veya silindir seç.')
    return true
   }
   if(r){session.pickPt=pt;pickFace(session,r)}
   return true
  }
  const previous=pending()
  // Another face on the first part replaces it. After a complete pair, a
  // third click starts over. A miss on the second part must keep the first.
  const last=previous&&!previous.first?previous.r:null
  const first=last&&hit.featureId&&last.component!==hit.featureId?last:null
  if(first){
   const reason=!r||cylinder(first)!==cylinder(r)?nextFace(first):
    fixed(part(first.component))&&fixed(part(r.component))?fixedHint:''
   if(reason){
    previous.hint=reason+' İlk yüz seçili kaldı. Esc ile temizle.'
    const gap=window.Measure34?.assembly42?.(v,r,pt,first)
     msg(gap?gap+' · '+previous.hint:previous.hint)
    return true
   }
  }
  if(e.ctrlKey||e.metaKey){
   if(!previous||!r||r.component===previous.r.component){clear();return false}
   startPair(previous.r,r,pt)
   return true
  }
  if(!r||components().length<2){
   clear()
   if(!hit.featureId||!window.MatePopup26||!part(hit.featureId))return false
   select(hit.featureId)
   window.MatePopup26.pre(r||{component:hit.featureId},pt)
   return true
  }
  select(r.component)
  pre={r,first,pt,origin:project,mesh}
  if(first)marks(...order(first,r))
  else marks(r)
  if(window.MatePopup26)window.MatePopup26.pre(r,pt,!!first,first)
  else $('bottom').innerHTML='<div id="mateHelp26" class="pill">'+btn('mate-new26','link','Montaj ilişkisi')+'<span>'+(first?'2 yüz seçildi':nextFace(r))+'</span>'+btn('mate-clear26','close','','','Seçimi kaldır')+'</div>'
  return true
 }
 function handle(a,b){
  if(mode!=='assembly')return false
  if(a==='ghost26-toggle'||a==='ghost26-clear'){
   if(a==='ghost26-clear')window.Ghost26?.clear()
   else if(session&&(session.a||session.b)){
    const field=session.a&&session.b?'ghostPreview26':'ghostPick26'
    session.form.elements[field]?.click()
   }else window.Ghost26?.toggle(selected)
   return true
  }
  if(session){
   if(['cancel','revert','undo','mate-cancel'].includes(a)){select(selected);return true}
   if(a==='commit'){if(session.cache)commit(session);else msg('Önce iki uyumlu yüzü seç ve önizlemeyi kontrol et.');return true}
   if(a.startsWith('face-')||['fit','plus','minus','grid','wire','dims','views'].includes(a))return false
   if(a==='mate-new26')return true
   msg('İlişkiyi uygula veya Esc ile iptal et.')
   return true
  }
  if(a==='mate-clear26'||(a==='revert'&&pre&&!$('editor')?.dataset.changed)){clear();return true}
  if(a==='mate-list26'){if($('modal').open)$('modal').close();select(selected);return true}
  if(a==='mate-new26'){
   if($('modal').open)$('modal').close()
   const selection=pending()
   if(selection?.first)startPair(selection.first,selection.r,selection.pt)
   else open(selection?.r||null)
   return true
  }
  if(pre&&a!=='fit'&&!a.startsWith('face-')&&!['plus','minus','grid','wire','dims','views'].includes(a))clear()
  return false
 }
 return {clear,open,panel,handle,pick,active:()=>!!session}
})()
