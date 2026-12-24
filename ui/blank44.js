/* Independent raw stock. All positions are in the finished part's existing G54 frame. */
;window.Blank44=(()=>{
 'use strict'
 const dims=['w','h','t','x','y','top'], eps=1e-6
 const format=(n,d=4)=>Number.isFinite(n)?Number(n.toFixed(d)).toLocaleString('tr-TR',{maximumFractionDigits:d}):'—'
 const clean=n=>Number(n.toFixed(9))
 const up=n=>Math.ceil((n-1e-10)*1e6)/1e6
 const gapValue=n=>n<0&&n>=-eps?0:clean(n)
 const display=b=>b?(b.type==='disc'?'Ø'+format(b.w):format(b.w)+' × '+format(b.h))+' × '+format(b.t)+' mm':''
 const volume=b=>(b.type==='disc'?Math.PI*b.w*b.w/4:b.w*b.h)*b.t
 const mass=b=>b.material?.density?volume(b)*b.material.density/1e9:null
 const validDensity=n=>Number.isFinite(n)&&n>=.001&&n<=1e6
 function properties(p){
  const b=p?.blank44
  if(b==null)return {}
  if(!['disc','rect'].includes(b.type)||!dims.every(k=>Number.isFinite(b[k])&&Math.abs(b[k])<=1e5)||
     Math.min(b.w,b.h,b.t)<.001||b.type==='disc'&&b.w!==b.h||b.top<0||b.top>=1000||b.top>0&&b.top<.001)
   throw Error('Kütük ölçüleri geçersiz. Projedeki kütük tanımını kontrol et.')
  const raw={type:b.type,...Object.fromEntries(dims.map(k=>[k,b[k]]))}
  if(b.material!==undefined){
   const m=b.material
   if(typeof m?.name!=='string'||!m.name.trim()||m.name.length>64||/[<>\p{C}]|[^\S ]/u.test(m.name)||
      m.density!==undefined&&!validDensity(m.density))throw Error('Kütük malzemesini ve yoğunluğunu kontrol et.')
   raw.material={name:m.name.trim().normalize("NFC"),...(m.density!==undefined?{density:m.density}:{})}
  }
  return {blank44:raw}
 }
 function request(url,data){
  if(!data||!['cam','audit','jobs','export'].includes(url)||url==='export'&&data.fmt!=='path'||
     !project?.blank44||data.model!==project.model)return data
  return {...data,...properties(project)}
 }
 function part(s){
  const b=s.camModel?.stock
  if(b)return {...b,h:b.type==='disc'?b.w:b.h}
  const [lo,hi]=s.bounds
  return {type:'rect',w:hi[0]-lo[0],h:hi[1]-lo[1],t:hi[2]-lo[2],r:0}
 }
 const diameter=(s,x=0,y=0)=>{
  const r=s.type==='disc'?s.w/2:s.r||0
  return 2*(Math.hypot(s.w/2-r+Math.abs(x),s.h/2-r+Math.abs(y))+r)
 }
 function minimum(s,type=s.type,top=0){
  const d=up(diameter(s))
  return {type,w:type==='disc'?d:up(s.w),h:type==='disc'?d:up(s.h),t:up(s.t+top),x:0,y:0,top}
 }
 function gaps(s,b){
  const u=(b.w-s.w)/2,v=(b.h-s.h)/2
  return {xm:gapValue(u-b.x),xp:gapValue(u+b.x),ym:gapValue(v-b.y),yp:gapValue(v+b.y),
   top:b.top,bottom:gapValue(b.t-s.t-b.top),radial:gapValue((b.w-diameter(s,b.x,b.y))/2)}
 }
 function byGaps(s,type,g){
  const d=type==='disc'?clean(diameter(s,g.x,g.y)+g.radial*2):0
  return {type,...(type==='disc'?{w:d,h:d,x:g.x,y:g.y}:
   {w:clean(s.w+g.xm+g.xp),h:clean(s.h+g.ym+g.yp),x:clean((g.xp-g.xm)/2),y:clean((g.yp-g.ym)/2)}),
   top:g.top,t:clean(s.t+g.top+g.bottom)}
 }
 function issue(s,b){
  try{properties({blank44:b})}catch(e){return e.message}
  const needs=[]
  const check=(label,actual,n)=>{if(actual+eps<n)needs.push(label+' en az '+format(up(n),6)+' mm olmalı')}
  if(b.type==='disc')check('Çap',b.w,diameter(s,b.x,b.y))
  else {check('X',b.w,s.w+2*Math.abs(b.x));check('Y',b.h,s.h+2*Math.abs(b.y))}
  check('Z',b.t,s.t+b.top)
  return needs.length?'Parça sığmıyor. '+needs.join('. ')+'.':''
 }
 // The overlay uses the same projection as the toolpath and the actual CAD mesh.
 function outline(b){
  const disc=b.type==='disc',n=disc?96:4
  const bottom=[],top=[]
  for(let i=0;i<n;i++){
   const a=2*Math.PI*i/n
   const x=b.x+b.w/2*(disc?Math.cos(a):[1,-1,-1,1][i])
   const y=b.y+b.h/2*(disc?Math.sin(a):[1,1,-1,-1][i])
   top.push([x,y,b.top]);bottom.push([x,y,b.top-b.t])
  }
  return {top,bottom,points:top.concat(bottom)}
 }
 function attach(v,b,bad=false){
  const prev=v.blank44
  if(!b&&!prev)return
  if(prev&&b&&same(b,prev.b)&&bad===prev.bad)return
  v.blank44=b?{b:clone(b),bad,...outline(b)}:null
  if(b&&v.mesh){
   const extent=Math.hypot(b.w+2*Math.abs(b.x),b.h+2*Math.abs(b.y),b.t+2*Math.abs(b.top))
   v.blank44.span=Math.max(v.span,extent)
  }
  v.fit();v.invalidate()
 }
 function draw(ctx,v){
  if(!v.blank44||!v.mesh)return
  const {b,top,bottom,bad}=v.blank44
  const n=top.length,disk=b.type==='disc'
  const projectRing=arr=>arr.map(p=>v.project(p))
  const hi=projectRing(top),lo=projectRing(bottom)
  const stroke=bad?'#b52f39':'#ad620d',fill=bad?'202,50,59':'232,146,30'
  const front=top.map((p,i)=>{
   const q=top[(i+1)%n],e=v.direction([(p[0]+q[0])/2,(p[1]+q[1])/2,b.top-b.t/2])
   return (q[1]-p[1])*e[0]-(q[0]-p[0])*e[1]>1e-10
  })
  function path(points,closed=false){
   ctx.beginPath();ctx.moveTo(points[0][0],points[0][1])
   for(let i=1;i<points.length;i++)ctx.lineTo(points[i][0],points[i][1])
   if(closed)ctx.closePath()
  }
  ctx.save();ctx.lineJoin='round';ctx.lineCap='round'
  const onTop=v.direction([b.x,b.y,b.top])[2]>0
  const onBottom=v.direction([b.x,b.y,b.top-b.t])[2]<0
  if(onTop||onBottom){
   path(onTop?hi:lo,true);ctx.fillStyle='rgba('+fill+','+(bad?.18:.105)+')';ctx.fill()
  }
  for(let i=0;i<n;i++)if(front[i]){
   const j=(i+1)%n
   path([hi[i],hi[j],lo[j],lo[i]],true)
   ctx.fillStyle='rgba('+fill+','+(disk?.18+.12*Math.abs(Math.cos(i*2*Math.PI/n)):(i%2?.28:.19))+')';ctx.fill()
  }
  for(const visible of [false,true]){
   ctx.setLineDash(visible?[]:[4,4]);ctx.globalAlpha=visible?.97:.57
   ctx.lineWidth=visible?1.6:1.1;ctx.strokeStyle=stroke;ctx.beginPath()
   const line=(a,c,vis)=>{if(vis===visible){ctx.moveTo(a[0],a[1]);ctx.lineTo(c[0],c[1])}}
   for(let i=0;i<n;i++){
    const j=(i+1)%n,prev=front[(i+n-1)%n]
    line(hi[i],hi[j],onTop||front[i]);line(lo[i],lo[j],onBottom||front[i])
    if(!disk||front[i]!==prev)line(hi[i],lo[i],front[i]||prev)
   }
   ctx.stroke()
  }
  ctx.restore()
 }
 const hidden=new WeakSet()
 function sync(){
  const show=mode==='cam'&&view.mesh===camSurface()&&!hidden.has(project)
  const b=show&&project.blank44
  attach(view,b,b?!!issue(part(camSurface()),b):false)
 }
 function button(){
  return btn('blank44','box',project.blank44?'Kütüğü<br>düzenle':'Kütük<br>ekle','','Ham kütük ölçüleri ve malzeme')
 }
 function card(){
  const b=project.blank44
  const text=b?display(b):'Ölçü ve malzeme gir'
  const hiddenNow=hidden.has(project)
  const label=b?(b.type==='disc'?'Silindir':'Blok')+(b.material?' · '+b.material.name:''):'Kütük ekle'
  return '<div class="raw44-card">'+btn('blank44',b?.type==='disc'?'disc':'box','<span><b>'+esc(label)+'</b><small>'+esc(text)+'</small></span>','',label+' · '+text)+
   (b?btn('showBlank44','eye','',hiddenNow?'off':'',hiddenNow?'Kütüğü göster':'Kütüğü gizle'):'')+'</div>'
 }
 function toggle(){
  if(!project.blank44)return
  if(hidden.has(project))hidden.delete(project);else hidden.add(project)
  sync()
  for(const b of qa('[data-do="showBlank44"]')){
   b.classList.toggle('off',hidden.has(project));b.title=hidden.has(project)?'Kütüğü göster':'Kütüğü gizle'
  }
 }
 function bindFace(form,c){
  const b=project.blank44
  if(!b||c.op!=='face'||!form.elements.skin)return
  const e=form.elements.skin
  e.value=b.top;e.readOnly=true;e.title='Üst payı Kütüğü düzenle ekranından değiştir.'
 }
 function apply(b){
  const old=project.blank44
  if(same(old,b)){
   if(hidden.has(project))toggle()
   if(!plan&&!AutoCam36.preview())calculate()
   return
  }
  const f=$('mach')
  if(f&&camWork)camWork={...camWork,...values(f)}
  historyBack.push(clone(project));if(historyBack.length>60)historyBack.shift()
  historyNext=[];clearPlan();hidden.delete(project)
  if(b)project.blank44=b
  else delete project.blank44
  dirty=true
  if(camWork?.op==='face')camWork.skin=b?.top??(old?.top||.5)
  render()
  if(!AutoCam36.preview())calculate()
  if(project.jobs)msg('Kütük değişti. İşlem planında “Güncel modeli ve kütüğü kullan” ile yeniden denetle.',false,6500)
 }

 function materials(p){
  const rows=[]
  function add(m){if(m?.name&&!rows.some(r=>r.name===m.name&&r.density===m.density))rows.push(m)}
  if(p.material?.name)add({name:p.material.name,density:p.material.density})
  for(const m of p.materials||[])add({name:m.name,density:m.density})
  for(const [name,density] of media)add({name,density})
  for(const name of ['Alüminyum 6061','Alüminyum 7075','Paslanmaz 304','Paslanmaz 316','Bakır','Bronz','Dökme demir','POM','PA6','PE','PVC','Pleksi','Ahşap','MDF'])add({name})
  return rows
 }
 function open(){
  if(mode!=='cam'||!camSurface()?.vertices?.length)return
  const surface=camSurface(),s=part(surface),original=project.blank44,owner=project
  const prior=camWork?.op==='face'&&camWork.skin>0?camWork.skin:0
  let b=original?clone(original):minimum(s,s.type,prior)
  let type=b.type,entry='size',live
  const sizes={}
  const items=materials(project),match=items.findIndex(m=>m.name===b.material?.name)
  const options=items.map((m,i)=>'<option value="'+i+'">'+esc(m.name)+'</option>').join('')
  const pick=(kind,id,label,ic)=>'<button type="button" data-'+kind+'="'+id+'">'+(ic?I(ic):'')+label+'</button>'
  modal('Ham kütük', '<form id="blank44" autocomplete="off">'+
   '<div class="raw44-body"><section class="raw44-inputs">'+
   '<div class="raw44-heading"><h3>Kütük türü</h3><span>mm</span></div>'+
   '<div class="raw44-seg">'+pick('shape','rect','Dikdörtgen blok','box')+pick('shape','disc','Silindir','disc')+'</div>'+
   '<div class="raw44-heading"><h3>Ölçüler</h3><div class="raw44-tabs">'+pick('entry','size','Ölçü gir')+pick('entry','gap','Pay ver')+'</div></div>'+
   '<div id="raw44Dims"></div>'+
   '<div class="raw44-heading"><h3>Malzeme</h3><span>İsteğe bağlı</span></div>'+
   '<div class="raw44-material"><label class="field">Tür veya alaşım<select id="raw44Material" aria-label="Kütük malzemesi"><option value="">Seçim yap</option>'+options+'<option value="custom">Diğer / özel malzeme</option></select></label>'+
   '<label class="field">Yoğunluk<div class="num"><input type="number" min="0.001" max="1000000" step="any" id="raw44Rho" aria-label="Yoğunluk" placeholder="Yoğunluk"><span>kg/m³</span></div></label></div>'+
   '<input id="raw44Name" aria-label="Özel malzeme adı" type="text" maxlength="64" placeholder="Malzeme veya alaşım adı" hidden>'+
   '<p class="raw44-note">Yoğunluk kütle tahmini içindir. Devir ve ilerleme ayarları değişmez.</p></section>'+
   '<section class="raw44-inspect"><div class="raw44-toolbar"><b>3B yerleşim</b><div class="raw44-tabs">'+pick('look','iso','İzometrik')+pick('look','top','Üst')+pick('look','front','Ön')+'</div></div>'+
   '<div class="raw44-frame"><canvas id="raw44View" aria-label="Ham kütük ve bitmiş parçanın üç boyutlu önizlemesi"></canvas>'+
   '<div class="raw44-key"><span>Kütük</span><span>Bitmiş parça</span></div><span class="raw44-hint">Sürükleyerek döndür</span></div>'+
   '<div class="raw44-result"><div><small>Bitmiş parça</small><b>'+esc(display(s))+'</b></div><div><small>Ham kütük</small><b id="raw44Size"></b></div>'+
   '<div><small>Üst pay / alt pay</small><b id="raw44Allow"></b></div><div><small id="raw44MassTitle">Kütük hacmi</small><b id="raw44Volume"></b></div></div>'+
   '<div class="raw44-info">G54 sıfırı bitmiş parçanın üst merkezinde kalır. X ve Y değerleri kütük merkezinin bu noktaya göre konumudur.</div>'+
   '<div id="raw44Status" role="status" aria-live="polite"></div></section></div>'+
   '<div class="actions">'+(original?'<button id="raw44Remove" type="button">'+I('trash')+'Kütüğü kaldır</button>':'')+
   '<span class="grow"></span>'+btn('close','close','Vazgeç')+'<button id="raw44Apply" class="primary" type="submit">'+I('check')+(original?'Güncelle':'Kütüğü ekle')+'</button></div></form>')
  const f=$('blank44'),dimsEl=$('raw44Dims'),status=$('raw44Status'),submit=$('raw44Apply')
  const mat=$('raw44Material'),rho=$('raw44Rho'),custom=$('raw44Name')
  const v=new CadView($('raw44View'))
  v.grid=false;v.setModel(surface.camModel||{features:[]});v.setMesh(surface,true);v.setView('iso')
  const dispose=()=>{v.destroy();v.gpu&&v.surface?.getContext?.('webgl')?.getExtension?.('WEBGL_lose_context')?.loseContext()}
  $('modal').addEventListener('close',dispose,{once:true})
  function selectMaterial(first){
   const spec=mat.value!==''&&mat.value!=='custom'?items[Number(mat.value)]:null
   custom.hidden=custom.disabled=mat.value!=='custom';custom.required=!custom.disabled
   rho.disabled=mat.value===''
   rho.value=first?(b.material?.density??''):(spec?.density??'')
   if(!first&&mat.value==='custom')custom.focus()
  }
  mat.value=original?.material?(match<0?'custom':String(match)):''
  custom.value=original?.material?.name||''
  selectMaterial(true)
  function editor(){
   const disc=type==='disc',g=gaps(s,b),size=entry==='size'
   const xy=[['x','Merkez X',b.x],['y','Merkez Y',b.y]]
   const z=[['top','Üst pay',b.top],['bottom','Alt pay',g.bottom]]
   const shape=disc?[['w','Çap · Ø',b.w],['t','Uzunluk · Z',b.t]]:[['w','Boy · X',b.w],['h','En · Y',b.h],['t','Kalınlık · Z',b.t],z[0]]
   const planar=disc?[['radial','Radyal pay',g.radial],z[0],...xy,z[1]]:[['xm','Sol · −X',g.xm],['xp','Sağ · +X',g.xp],['ym','Ön · −Y',g.ym],['yp','Arka · +Y',g.yp],...z]
   const fieldset=rows=>'<div class="fields">'+fields(rows)+'</div>'
   dimsEl.innerHTML=size?fieldset(shape)+
    '<div class="raw44-heading"><h3>Konum</h3><div class="raw44-tabs"><button type="button" id="raw44Center">XY ortala</button><button type="button" id="raw44Top" title="Kütüğün alt yüzünü parçanın altına hizala">Fazlayı üste al</button></div></div>'+
    fieldset(disc?[...xy,z[0]]:xy):fieldset(planar)
   for(const e of qa('input',dimsEl)){
    e.max=e.name==='top'?'999.999999':'100000'
    e.min=['x','y'].includes(e.name)?'-100000':['w','h','t'].includes(e.name)?'.001':'0'
   }
   for(const el of qa('[data-shape],[data-entry]',f))el.setAttribute('aria-pressed',String(el.dataset.shape===type||el.dataset.entry===entry))
  }
  function read(){
   const data=Object.fromEntries(qa('input',dimsEl).map(e=>[e.name,e.valueAsNumber]))
   if(Object.values(data).some(z=>!Number.isFinite(z)))throw Error('Kütük ölçülerini ve konumunu tamamla.')
   const raw=entry==='size'?{type,...data,h:type==='disc'?data.w:data.h}:byGaps(s,type,data)
   if(mat.value){
    const name=mat.value==='custom'?custom.value.trim().normalize('NFC'):items[Number(mat.value)].name
    raw.material={name,...(rho.value!==''?{density:rho.valueAsNumber}:{})}
   }
   return raw
  }
  function refresh(){
   live=null
   let error='',warn=''
   try{
    const temp=read()
    b=temp;error=issue(s,b)
    if(!error&&entry==='gap'&&qa('input',dimsEl).some(el=>el.valueAsNumber<Number(el.min)))error='İşleme payı negatif olamaz.'
    if(!error){
     live=properties({blank44:b}).blank44
     const safe=$('mach')?.elements?.safe?.valueAsNumber??camWork?.safe
     const gap=project.audit?.gap||0
     if(safe<=b.top+gap)warn='Güvenli Z, '+format(b.top+gap)+' mm’den büyük olmalı. Takım yolunu hesaplamadan önce ayarla.'
     else if(b.top===0&&camWork?.op==='face')warn='Üst pay sıfır. Alın frezelemek için üst pay gir veya başka işlem seç.'
     else if(b.top>0)warn=Complex37.active()?'Kaba işlemede üst pay da kaldırılır. Finişten önce kaba işlemeyi tamamla.':'İlk işlem alın frezeleme olmalı. Üst payı kütük ölçüsünden alır.'
     else if(gaps(s,b).bottom>1e-6)warn='Alt pay bu bağlamada kalır. Alt yüzey için ayrı bir işlem gerekir.'
    }
   }catch(e){error=e.message}
   const drawable=[b.w,b.h,b.t].every(n=>n>0&&n<=1e5)&&[b.x,b.y,b.top].every(n=>Number.isFinite(n)&&Math.abs(n)<=1e5)
   attach(v,drawable?b:null,!!error)
   const g=gaps(s,b)
   $('raw44Size').textContent=drawable?display(b):'—'
   $('raw44Allow').textContent=drawable?format(g.top)+' / '+format(g.bottom)+' mm':'—'
   const kg=mass(b)
   $('raw44MassTitle').textContent=kg==null?'Kütük hacmi':'Tahmini kütle'
   $('raw44Volume').textContent=!drawable?'—':kg==null?format(volume(b)/1000,3)+' cm³':kg<1?format(kg*1000,2)+' g':format(kg,3)+' kg'
   status.className=error?'bad':warn?'note':'ok'
   status.textContent=error||warn||'Parça kütüğe sığıyor.'
   submit.disabled=!live
  }
  f.oninput=e=>{if(e.target===mat)selectMaterial(false);refresh()}
  f.onclick=e=>{
   const el=e.target.closest('button')
   if(!el)return
   const {shape,look,entry:method}=el.dataset
   if(look){v.setView(look);return}
   if(el.id==='raw44Remove'){
    if(project===owner){$('modal').close();apply(undefined)}
    return
   }
   if(el.id==='raw44Top'){
    const extra=f.elements.t.valueAsNumber-s.t
    if(!Number.isFinite(extra)||extra< -eps){status.textContent='Önce kütüğün Z ölçüsünü kontrol et.';return}
    f.elements.top.value=extra<eps?0:clean(extra);refresh();return
   }
   if(el.id==='raw44Center'){
    f.elements.x.value=0;f.elements.y.value=0;refresh();return
   }
   if(shape&&shape!==type){
    if([b.w,b.h,b.x,b.y].every(Number.isFinite))sizes[type]={w:b.w,h:b.h,x:b.x,y:b.y}
    type=shape
    const m=minimum(s,type)
    b={...b,type,...(sizes[type]||{w:m.w,h:m.h,x:0,y:0})}
    if(!Number.isFinite(b.t)||b.t<=0)b.t=m.t
   }else if(method&&method!==entry){
    if(!live&&method==='gap'){status.textContent='Önce kütük ölçülerini parçaya uygun hale getir.';return}
    entry=method
   }else return
   editor();refresh()
  }
  f.onsubmit=e=>{
   e.preventDefault();refresh()
   if(!live||project!==owner||camSurface()!==surface||mode!=='cam')return
   $('modal').close();apply(live)
  }
  editor();refresh()
 }
 return {properties,request,part,diameter,gaps,byGaps,minimum,issue,display,volume,mass,open,button,card,bindFace,sync,toggle,draw,outline}
})()

