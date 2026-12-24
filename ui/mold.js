/* Static mold tooling. The original part is retained by the undo stack. */
window.Mold=(()=>{
'use strict'
const colors=[[54,184,147],[58,136,216],[247,186,44],[224,71,73]]
const methods={draft:'Kalıp açısı',parting:'Ayırma çizgisi',scaled:'Çekme payı',block:'Boşluk',split:'Blokları ayır'}
const legend=['Çıkış yönü','Karşı yön','Düşük açı','Ters açı adayı']
const fmt=x=>x.toLocaleString('tr-TR',{maximumFractionDigits:4})
function parting(r){
 let x=Infinity,y=Infinity,w=-Infinity,h=-Infinity
 for(const path of r.loops)for(const [u,v] of path){
  x=Math.min(x,u);w=Math.max(w,u);y=Math.min(y,v);h=Math.max(h,v)
 }
 const pad=Math.max(w-x,h-y)/14
 const d=r.loops.map(path=>'M'+path.map(p=>p.join(' ')).join('L')+'Z').join('')
 return `<svg viewBox="${x-pad} ${-h-pad} ${w-x+pad*2} ${h-y+pad*2}" role="img" aria-label="Ayırma çizgisi"><path transform="scale(1,-1)" fill="#d9ecff" fill-rule="evenodd" stroke="#076abd" stroke-width="1.5" vector-effect="non-scaling-stroke" d="${d}"/></svg>`
}
function contourDxf(r){
 const d=[0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1015',9,'$INSUNITS',70,4,0,'ENDSEC',0,'SECTION',2,'ENTITIES']
 for(const path of r.loops){
  const pts=path.slice()
  if(Math.hypot(...pts[0].map((a,i)=>a-pts.at(-1)[i]))<1e-7)pts.pop()
  d.push(0,'LWPOLYLINE',100,'AcDbEntity',8,'0',100,'AcDbPolyline',90,pts.length,70,1)
  for(const p of pts)d.push(10,p[0].toFixed(8),20,p[1].toFixed(8))
 }
 d.push(0,'ENDSEC',0,'EOF')
 download(new Blob([d.join('\r\n')+'\r\n'],{type:'application/dxf'}),'_ayirma.dxf')
}
function exploded(r,v){
 const axis='XYZ'.indexOf(v.axis),shift=r.size[axis]*.36*(v.reverse?-1:1)
 const data={faces:[],vertices:[],edges:[],facePlanes:[]}
 for(const [i,row] of r.rows.entries()){
  const mesh=row.mesh,index=data.vertices.length
  const move=p=>p.map((n,k)=>n+(k===axis?(i>1?0:i?shift:-shift):0))
  for(const p of mesh.vertices)data.vertices.push(move(p))
  for(const e of mesh.edges)data.edges.push(e.map(move))
  for(const face of mesh.faces){
   data.faces.push(face.map(k=>k+index))
   data.facePlanes.push(Math.min(3,i+1))
  }
 }
 return data
}
function open(){
 if(!project||waiting||mode==='assembly'||componentSession)return msg('Önce tek bir parçayı ayrı bir belgede aç.')
 if(mode==='cam')goDesign()
 modal('Kalıp tasarımı',`<form id="moldForm">
 <div class="ml-commands">${Object.entries(methods).map(([id,name])=>'<button type="button" data-ml="'+id+'">'+name+'</button>').join('')}</div>
 <section class="ml-main">
  <div class="ml-stage"><canvas id="mlView"></canvas><div id="mlLine"></div><strong id="mlState"></strong></div>
  <section class="ml-props">
    <h3>Çıkış yönü</h3>
    <div class="fields"><label class="field">Eksen<select name="axis"><option>X</option><option>Y</option><option selected>Z</option></select></label>
    <label class="ml-reverse"><input type="checkbox" name="reverse">Ters yön</label></div>
    <div class="fields ml-sizes">${fields([['ratio','Ayırma konumu',50,'%'],['angle','En az açı',1,'°'],['shrink','Doğrusal çekme',0,'%'],['allowance','Boşluk ofseti',0],['wall','Yan duvar',15],['cover','Uç duvar',12]])}</div>
    <div class="ml-note" id="mlNote"></div>
    <label class="field" id="mlHalf">Sonuç<select name="half"><option value="both">İki blok · montaj</option><option value="0">Sabit blok</option><option value="1">Hareketli blok</option></select></label>
    <div id="mlResults"></div>
   </section>
 </section>
 <div class="err" role="alert"></div>
 <div class="ml-actions"><span id="mlInfo"></span><button type="button" class="secondary" id="mlOut">${I('out')} STEP</button>${btn('close','close','Vazgeç')}<button type="submit" class="primary" id="mlAdopt">Tasarımda aç</button></div>
 </form>`)
 const f=$('moldForm'),dlg=$('modal'),warn=q('.err',f),out=$('mlOut'),adopt=$('mlAdopt'),canvas=$('mlView'),viewer=new CadView(canvas)
 const info=$('mlInfo'),state=$('mlState'),results=$('mlResults'),line=$('mlLine')
 viewer.setGrid(false)
 let action='draft',result=null,version=0,timer,loading=false,queued=false
 const live=()=>f.isConnected&&dlg.open
 dlg.addEventListener('close',()=>{clearTimeout(timer);viewer.destroy()},{once:true})
 function configure(){
  for(const el of qa('[data-ml]',f))el.classList.toggle('active',el.dataset.ml===action)
  const available={ratio:['draft','parting','split'],angle:['draft'],shrink:['parting','block','scaled','split'],allowance:['parting','block','scaled','split'],wall:['block','split'],cover:['block','split']}
  for(const [key,list] of Object.entries(available)){
   const el=f.elements.namedItem(key)
   el.disabled=!list.includes(action)
   el.closest('label').hidden=el.disabled
  }
  const hideAxis=action==='scaled'
  f.elements.namedItem('axis').closest('label').hidden=hideAxis
  q('h3',f).hidden=hideAxis
  q('.ml-reverse',f).hidden=!['draft','split'].includes(action)
  $('mlHalf').hidden=action!=='split'
  adopt.hidden=['draft','parting'].includes(action)
  out.textContent={draft:'Rapor CSV',parting:'Kontur DXF'}[action]||'STEP indir'
  const notes={
   draft:'Üçgen normallerine göre renklenir. Ters açı adayları ayırma düzlemine göredir. Çıkış çarpışmaları denetlenmez.',
   parting:'Eksen boyunca en küçük değerden itibaren düz kesit. DXF eğrileri yaklaşık 0,025 mm sapmayla çokgenleştirir.',
   scaled:'Ölçek çarpanı 1 / (1 − çekme oranı). Merkez, sınır kutusunun merkezidir. Ofset ölçekten sonra uygulanır.',
   block:'Modeli çevreleyen tam bloktan boşluk çıkarılır. İki yarı için Blokları ayır seç.',
   split:'Konum, modelin eksen boyunca en küçük değerinden itibaren ölçülür. Önizleme ayrık, çıktı kapalıdır. Sürgüler hesaplanmaz.'
  }
  $('mlNote').textContent=notes[action]
  info.textContent=adopt.hidden?'':'Bağımsız katı oluşturur. Ctrl+Z ile kaynağa dön.'
 }
 function show(){
  if(!result)return
  const r=result,v=values(f)
  viewer.paints.clear()
  line.hidden=action!=='parting';canvas.hidden=!line.hidden
  let html=action==='scaled'?'':kv('Ayırma · '+v.axis,fmt(r.coordinate)+' mm')
  if(action==='draft'){
   colors.forEach((c,i)=>viewer.paints.set('face:'+(i+1),c))
   viewer.setMesh(r.mesh)
   const all=r.areas.reduce((a,b)=>a+b,0)
   html+=r.areas.map((a,i)=>`<div class="ml-legend"><i style="background:rgb(${colors[i].join(',')})"></i><span>${legend[i]}</span><b>%${fmt(100*a/all)}</b></div>`).join('')
   state.textContent=(v.reverse?'−':'+')+v.axis+' · '+fmt(v.angle)+'°'
  }else if(action==='parting'){
   line.innerHTML=parting(r)
   html+=kv('Kesit alanı',fmt(r.area)+' mm²')+kv('Çevre',fmt(r.perimeter)+' mm')+kv('Kontur sayısı',r.loops.length)
   const a='XYZ'.indexOf(v.axis)
   state.textContent='Düzlem · '+'XYZ'[(a+1)%3]+'XYZ'[(a+2)%3]
  }else{
   const pair=action==='split'&&v.half==='both'
   const row=r.rows[action==='split'&&!pair?Number(v.half):0]
   if(pair){viewer.paints.set('face:1',[140,169,198]);viewer.paints.set('face:2',[203,169,113]);viewer.paints.set('face:3',[59,177,150])}
   viewer.setMesh(pair?exploded(r,v):row.mesh)
   state.textContent=pair?'Ayrık görünüş':row.label
   html+=kv('Çekme çarpanı',fmt(r.scale))+kv('Model hacmi',fmt(r.volume/1000)+' cm³')
   if(r.size){
    html+=kv('Blok',r.size.map(fmt).join(' × ')+' mm')
    for(const b of r.rows)html+=kv(b.label,fmt(b.mesh.volume/1000)+' cm³')
   }
  }
  results.innerHTML=html
  out.disabled=adopt.disabled=false
 }
 async function update(){
  if(!live())return
  if(loading){queued=true;return}
  loading=true
  const ticket=version
  try{
   const data=await api('mold',{model:model(),...values(f),action})
   if(!live()||version!==ticket)return
   if(action==='split'){
    const select=f.elements.namedItem('half'),previous=select.value
    select.innerHTML='<option value="both">Montaj · '+data.rows.length+' katı</option>'+data.rows.map((r,i)=>'<option value="'+i+'">'+esc(r.label)+'</option>').join('')
    if(previous!=='both'&&Number(previous)<data.rows.length)select.value=previous
   }
   result=data
   show()
  }catch(e){
   if(!live()||version!==ticket)return
   warn.textContent=errorText(e);state.textContent='Hesaplanamadı'
   result=null;viewer.setMesh(null);line.innerHTML=''
  }finally{
   loading=false
   if(queued&&live()){queued=false;clearTimeout(timer);timer=setTimeout(update,50)}
  }
 }
 function schedule(fast=false){
  clearTimeout(timer);version++;result=null;results.innerHTML='';warn.textContent=''
  out.disabled=adopt.disabled=true
  if(!f.checkValidity()){state.textContent='Ölçüleri gir';return}
  state.textContent='Hesaplanıyor…'
  timer=setTimeout(update,fast?10:330)
 }
 f.oninput=e=>{if(e.target.name==='half')show();else schedule(e.target.type!=='number')}
 for(const button of qa('[data-ml]',f))button.onclick=()=>{
  action=button.dataset.ml
  configure();schedule(true)
 }
 function output(){
  const selected=f.elements.namedItem('half').value
  if(action==='split'&&selected==='both'){
   const components=result.rows.map((r,i)=>({id:'block'+i,model:r.model,name:r.label,fixed:!i}))
   return {name:project.name+' · Kalıp',model:{components}}
  }
  const row=result.rows[action==='split'?Number(selected):0]
  return {name:project.name+' · '+row.label,model:row.model}
 }
 out.onclick=async()=>{
  if(!result)return
  if(action==='parting')return contourDxf(result)
  if(action==='draft'){
   const v=values(f)
   const rows=['Yön;Ayırma (mm);Açı (°);Sınıf;Alan (mm²)',...result.areas.map((a,i)=>[(v.reverse?'−':'+')+v.axis,fmt(result.coordinate),fmt(v.angle),legend[i],fmt(a)].join(';'))]
   return download(new Blob(['\uFEFF'+rows.join('\r\n')],{type:'text/csv;charset=utf-8'}),'_kalip_acisi.csv')
  }
  const data=output()
  try{
   f.inert=true
   const blob=await api('export',{model:data.model,fmt:'step'},true)
   if(live())download(blob,'_kalip.step')
  }catch(e){warn.textContent=errorText(e)}finally{f.inert=false}
 }
 f.onsubmit=async e=>{
  e.preventDefault()
  if(!result||adopt.hidden||waiting)return
  try{
   f.inert=true
   if(await apply(output(),'stock',true,'edit',true))dlg.close()
  }catch(e){warn.textContent=errorText(e)}finally{f.inert=false}
 }
 configure();schedule(true)
}
return {open}
})()
