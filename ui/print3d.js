/* Model-space print setup. Transform order matches formats5.for_print. */
window.Print3D=(()=>{
'use strict'
const axes={
 top:{label:'Üst',sign:'+Z',turn:([x,y,z])=>[x,y,z]},
 bottom:{label:'Alt',sign:'−Z',turn:([x,y,z])=>[x,-y,-z]},
 front:{label:'Ön',sign:'−Y',turn:([x,y,z])=>[x,z,-y]},
 back:{label:'Arka',sign:'+Y',turn:([x,y,z])=>[x,-z,y]},
 right:{label:'Sağ',sign:'+X',turn:([x,y,z])=>[-z,y,x]},
 left:{label:'Sol',sign:'−X',turn:([x,y,z])=>[z,y,-x]}
}
const fmt=n=>n.toLocaleString('tr-TR',{maximumFractionDigits:3})
const xyz='XYZ'
const minus=(a,b)=>a.map((x,i)=>x-b[i])
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a]
const choose=(a,b,fn)=>a.map((x,i)=>fn(x,b[i]))
const center=(low,high)=>[(low[0]+high[0])/2,(low[1]+high[1])/2,low[2]]
let lastBed=[220,220,250],lastAngle=45
function limits(data,axis){
 const turn=axes[axis].turn
 const a=turn(data.bounds[0]),b=turn(data.bounds[1]),low=choose(a,b,Math.min),high=choose(a,b,Math.max)
 const size=minus(high,low)
 return {size,turn,origin:center(low,high)}
}
function transform(data,axis,k){
 const {size,turn,origin}=limits(data,axis)
 const map=pt=>minus(turn(pt),origin).map(n=>n*k)
 const vertices=data.vertices.map(map)
 const dims=size.map(n=>n*k)
 const area=new Float64Array(data.faces.length),nz=new Float64Array(area.length)
 const contact=new Uint8Array(area.length)
 // Ignore tiny floating-point residuals on faces coincident with the bed.
 const tol=Math.max(1e-9,1e-8*Math.max(...dims))
 for(let i=0;i<area.length;i++){
  const [a,b,c]=data.faces[i].map(j=>vertices[j])
  const normal=cross(minus(b,a),minus(c,a)),len=Math.hypot(...normal)
  area[i]=len/2
  nz[i]=len?normal[2]/len:0
  contact[i]=Math.max(a[2],b[2],c[2])<=tol&&nz[i]<-.999999
 }
 return {vertices,faces:data.faces,edges:(data.edges||[]).map(line=>line.map(map)),dims,area,nz,contact}
}
function inspect(tris,degrees){
 const limit=-Math.sin(degrees*Math.PI/180)
 let risky=0,touch=0
 for(let i=0;i<tris.area.length;i++){
  const type=tris.contact[i]?2:tris.nz[i]<limit-1e-10?1:0
  if(type===1)risky+=tris.area[i]
  if(type===2)touch+=tris.area[i]
  tris.view.tris[i].plane=type
 }
 return {risky,touch}
}
function corners([w,h,z]){
 return Array.from({length:8},(_,i)=>[(i&1 ? .5 : -.5)*w,(i&2 ? .5 : -.5)*h,i&4?z:0])
}
function bedGrid(ctx,v,bed,fits){
 const [w,h]=bed,points=corners(bed).map(p=>v.project(p))
 const line=(a,b)=>{ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1])}
 ctx.save()
 ctx.beginPath()
 for(const n of [0,1,3,2])ctx.lineTo(points[n][0],points[n][1])
 ctx.closePath()
 ctx.fillStyle=fits?'#ebf3f9':'#fff2e8';ctx.fill()
 ctx.strokeStyle=fits?'#6c93b5':'#bf5625';ctx.lineWidth=1.5;ctx.stroke()
 if(Math.abs(v.eye[2])>.08){
  const step=10**Math.ceil(Math.log10(Math.max(w,h)/35))
  ctx.strokeStyle=fits?'#c2d2e0':'#f0d0ba';ctx.lineWidth=.75;ctx.beginPath()
  for(let x=0;x<w/2;x+=step)for(const n of (x?[x,-x]:[0]))line(v.project([n,-h/2,0]),v.project([n,h/2,0]))
  for(let y=0;y<h/2;y+=step)for(const n of (y?[y,-y]:[0]))line(v.project([-w/2,n,0]),v.project([w/2,n,0]))
  ctx.stroke()
 }
 ctx.strokeStyle=fits?'#7c9ab6':'#bb6020';ctx.lineWidth=1
 ctx.beginPath();ctx.setLineDash([5,5])
 for(let i=0;i<4;i++){line(points[i],points[i+4]);line(points[i+4],points[[1,3,0,2][i]+4])}
 ctx.stroke();ctx.restore()
}
function open(){
 if(waiting||!mesh?.faces?.length||q('.p3-dialog'))return
 const source=mesh
 const d=document.createElement('dialog')
 d.className='p3-dialog'
 const button=(k,name,icon='',cl='')=>'<button type="button" data-p3="'+k+'" class="'+cl+'">'+(icon?I(icon):'')+name+'</button>'
 const number=(id,caption,value,min,max,unit)=>'<label>'+caption+'<span><input type="number" required name="'+id+'" aria-label="'+caption+'" value="'+value+'" min="'+min+'" max="'+max+'" step="any">'+unit+'</span></label>'
 d.innerHTML='<div class="p3-head">'+I('box')+'<strong>3B baskı</strong><span>'+esc(project.name)+'</span>'+button('close','Kapat','close')+'</div>'+
  '<div class="p3-main"><div class="p3-viewport"><canvas aria-label="Baskı hacmi ve model"></canvas>'+
  '<div class="p3-bar">'+button('iso','İzometrik','cube')+button('top','Üst')+button('bottom','Alt')+button('front','Ön')+button('fit','Sığdır','fit')+'</div>'+
  '<div class="p3-key"><span>Destek adayı</span><span>Tabla teması</span></div></div>'+
  '<form><div class="p3-scroll"><h3>Baskı hacmi</h3><div class="p3-xyz">'+lastBed.map((n,i)=>number(xyz[i],xyz[i],n,.1,10000,'mm')).join('')+'</div>'+
  '<label class="p3-check"><input name="envelope" type="checkbox" checked>Tabla ve hacmi göster</label>'+
  '<h3>Yukarı bakan yön</h3><div class="p3-axes">'+Object.entries(axes).map(([id,a])=>button('axis-'+id,a.label+' <small>'+a.sign+'</small>')).join('')+'</div>'+
  '<div class="p3-scale">'+number('percent','Ölçek',100,.1,100000,'%')+button('reset','1∶1')+button('auto','Hacme sığdır','','secondary')+'</div>'+
  '<div class="p3-checkfit" aria-live="polite"></div><h3>Destek kontrolü</h3>'+
  '<div class="p3-threshold">'+number('angle','Düşeyden açı',lastAngle,0,89,'°')+button('inspect','Alttan incele','','secondary')+'</div>'+
  '<label class="p3-check"><input name="highlight" type="checkbox" checked>Alanları renklendir</label>'+
  '<div class="p3-stats"></div><small>Renkler üçgen eğimine göre hesaplanır. Köprüleri ve baskı ayarlarını dilimleyicide kontrol et.</small></div>'+
  '<div class="p3-foot"><div role="alert" class="err"></div><div>'+button('stl','STL indir','out','secondary')+button('3mf','3MF indir','out','primary')+'</div></div></form></div>'
 document.body.append(d);d.showModal()
 const form=d.querySelector('form'),el=id=>form.elements.namedItem(id),error=d.querySelector('.err')
 const view=new CadView(d.querySelector('canvas'))
 view.grid=false;view.shadows=false
 let axis='top',shape=null,key='',lastFrame='',fits=true,frame=0,busy=false,bed=lastBed,settings=null
 const flag=axis=>d.querySelector('[data-p3="axis-'+axis+'"]')
 const color=()=>{
  const on=el('highlight').checked
  view.paints=on?new Map([['face:1',[255,76,43]],['face:2',[53,208,157]]]):new Map()
  d.querySelector('.p3-key').hidden=!on
  view.invalidate()
 }
 view.background=(ctx,v)=>{if(el('envelope').checked)bedGrid(ctx,v,bed,fits)}
 const val=k=>el(k).valueAsNumber
 function update(){
  cancelAnimationFrame(frame)
  if(!d.isConnected||busy)return
  const valid=form.checkValidity()
  for(const fmt of ['stl','3mf'])d.querySelector('[data-p3="'+fmt+'"]').disabled=!valid
  if(!valid){error.textContent='Hacim, ölçek ve açı değerlerini kontrol et.';settings=null;return}
  error.textContent=''
  const k=val('percent')/100,angle=val('angle'),full=el('envelope').checked
  bed=lastBed=[val('X'),val('Y'),val('Z')];lastAngle=angle
  settings={axis,scale:k,center:true}
  for(const id of Object.keys(axes)){
   flag(id).classList.toggle('active',id===axis)
   flag(id).setAttribute('aria-pressed',String(id===axis))
  }
  const fresh=axis+'@'+k
  if(fresh!==key){
   shape=transform(source,axis,k);key=fresh
   const {vertices,faces,edges}=shape
   shape.view=view
   view.setMesh({vertices,faces,edges},false)
  }
  const dims=shape.dims,over=dims.map((n,i)=>n>bed[i]+1e-7?xyz[i]+' +'+fmt(n-bed[i])+' mm':'').filter(Boolean)
  fits=!over.length
  const scope=JSON.stringify([key,full,bed])
  if(lastFrame!==scope){
   const box=full?choose(dims,bed,Math.max):dims
   const extent=corners(box)
   // Frame the print envelope without adding any triangles to the model.
   view.mesh.vertices=shape.vertices.concat(full?corners(bed):[])
   view.lo=extent[0];view.hi=extent[7];view.center=[0,0,box[2]/2];view.span=Math.hypot(...box)
   view.fit();lastFrame=scope
  }
  const {risky,touch}=inspect(shape,angle)
  const result=d.querySelector('.p3-checkfit')
  result.classList.toggle('outside',!fits);result.dataset.fits=String(fits)
  result.innerHTML='<strong>'+I(fits?'check':'close')+(fits?'Hacme sığıyor':'Hacmi aşıyor')+'</strong><div>'+dims.map(fmt).join(' × ')+' mm</div>'+
   (over.length?'<div>'+over.join(' · ')+'</div>':'')
  const stats=d.querySelector('.p3-stats')
  stats.innerHTML=kv('Destek adayı',fmt(risky)+' mm²')+kv('Tabla teması',fmt(touch)+' mm²')
  color()
 }
 function resize(){
  const size=limits(source,axis).size
  const k=Math.min(1000,...size.map((x,i)=>val(xyz[i])/x))
  if(!(k>=.001)){error.textContent='Bu hacim için gerekli ölçek sınırın altında.';return}
  el('percent').value=Math.floor(k*1e6+1e-7)/1e4
  update()
 }
 async function output(fmt){
  update()
  if(!settings||busy)return
  if(!fits&&!confirm('Model belirtilen baskı hacmini aşıyor. Yine de dışa aktarılsın mı?'))return
  busy=true;form.inert=true
  error.textContent='Dosya hazırlanıyor…'
  try{
   const file=await api('export',{fmt,model:model(),print:settings},true)
   download(file,'_baski.'+fmt);error.textContent=''
  }catch(e){error.textContent=errorText(e)}
  finally{busy=false;form.inert=false}
 }
 form.onsubmit=e=>e.preventDefault()
 form.oninput=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(update)}
 d.onclick=e=>{
  const a=e.target.closest('[data-p3]')?.dataset.p3
  if(!a)return
  if(a==='close')return d.close()
  if(a==='3mf'||a==='stl')return output(a)
  if(a==='auto')return resize()
  if(a==='reset'){el('percent').value=100;return update()}
  if(a==='inspect'){el('highlight').checked=true;el('envelope').checked=false;update();view.setView('bottom');return}
  if(a.startsWith('axis-')){axis=a.slice(5);return update()}
  view.setView(a)
 }
 d.onclose=()=>{cancelAnimationFrame(frame);view.destroy();d.remove()}
 update();view.setView('iso')
}
return {open}
})()
