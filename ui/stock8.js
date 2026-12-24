/* Independent upper-surface height samples. Paths are revalidated in jobs.py. */
window.Stock8=(()=>{
function rounded(x,y,hx,hy,r){
 const a=Math.max(0,Math.abs(x)-hx+r),b=Math.max(0,Math.abs(y)-hy+r)
 return a*a+b*b<=r*r
}
function design(x,y,part){
 const s=part.stock
 if(!rounded(x,y,s.w/2,s.h/2,s.type==='disc'?s.w/2:s.r||0))return NaN
 for(const f of part.features){
  const u=x-f.x,v=y-f.y
  if(f.type==='pocket'){
   if(rounded(u,v,f.w/2,f.h/2,f.r))return -f.depth
   continue
  }
  const r=Math.hypot(u,v)
  if(r<=f.d/2)return -f.depth
  if(f.sink&&r<=f.sink.d/2)return -f.sink.depth*(f.sink.d-2*r)/(f.sink.d-f.d)
  if(f.steps)for(let i=f.steps.length-1;i>=0;--i)if(r<=f.steps[i].d/2)return -f.steps[i].depth
 }
 return 0
}
function compute(part,rows,paths,res,blank44=null){
 const s=part.stock
 if(blank44){
  const {type,w,h,t,x,y,top}=blank44,r=s.type==='disc'?s.w/2:s.r||0
  const hx=s.w/2+Math.abs(x),hy=s.h/2+Math.abs(y)
  if(![w,h,t,x,y,top].every(Number.isFinite)||top<0||t-top<s.t-1e-6||
     w/2<hx-1e-6||h/2<hy-1e-6||!['rect','disc'].includes(type)||
     (type==='disc'&&(w!==h||Math.hypot(hx-r,hy-r)+r>w/2+1e-6)))
   throw Error('Kütük ölçülerini ve konumunu kontrol et. Parçanın tamamı kütüğün içinde kalmalı.')
 }
 const {w,h,x:cx=0,y:cy=0}=blank44||s
 const nx=Math.max(2,Math.round(w/Math.max(w,h)*res)),ny=Math.max(2,Math.round(h/Math.max(w,h)*res))
 const sx=w/nx,sy=h/ny,cell=sx*sy,left=cx-w/2,north=cy+h/2
 const goal=new Float64Array(nx*ny)
 const top=blank44?.top??(rows[0]?.op==='face'?rows[0].skin:0)
 const faced=!!(top>0&&rows.length&&rows[0].op!=='face')
 const initial=faced?0:top,bottom=blank44?top-blank44.t:-s.t
 const layers=[new Float64Array(nx*ny).fill(initial)]
 for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
  const k=j*nx+i,x=left+(i+.5)*sx,y=north-(j+.5)*sy
  const z=design(x,y,part)
  // A column outside the part (including a through hole) should end empty.
  // Never count the corners of a circular blank as raw material.
  if(blank44?.type==='disc'&&(x-cx)**2+(y-cy)**2>(w/2)**2)goal[k]=NaN
  else goal[k]=blank44&&(!Number.isFinite(z)||z<=-s.t)?bottom:z
  if(!Number.isFinite(goal[k]))layers[0][k]=NaN
 }
 let work=0
 for(const [k,row] of rows.entries()){
  const data=layers.at(-1).slice(),path=paths[k],r=row.tool/2
  const conical=row.op==='sink',nose=row.nose/2,slope=conical?1/Math.tan(row.angle*Math.PI/360):0
  for(let m=1;m<path.length;m++){
   const [x,y,z,mode]=path[m]
   if(mode==='rapid')continue
   const [x0,y0]=path[m-1],dx=x-x0,dy=y-y0,dd=dx*dx+dy*dy
   const a=Math.max(0,Math.floor((Math.min(x0,x)-r-left)/sx)),b=Math.min(nx-1,Math.floor((Math.max(x0,x)+r-left)/sx))
   const c=Math.max(0,Math.floor((north-Math.max(y0,y)-r)/sy)),d=Math.min(ny-1,Math.floor((north-Math.min(y0,y)+r)/sy))
   if(c>d||a>b)continue
   work+=(b-a+1)*(d-c+1)
   if(work>54000000)throw Error('Plan çok yoğun. Daha düşük çözünürlük veya tek işlem seç.')
   for(let j=c;j<=d;++j){
    const v=north-(j+.5)*sy-y0
    for(let i=a;i<=b;++i){
     const id=j*nx+i
     if(z>=data[id]||!Number.isFinite(goal[id]))continue
     const u=left+(i+.5)*sx-x0
     const t=dd?Math.max(0,Math.min(1,(u*dx+v*dy)/dd)):0
     const q=(u-t*dx)**2+(v-t*dy)**2
     if(q<=r*r)data[id]=Math.max(bottom,conical?Math.min(data[id],z+Math.max(0,Math.sqrt(q)-nose)*slope):z)
    }
   }
  }
  layers.push(data)
 }
 return {nx,ny,sx,sy,cell,goal,layers,initial,left,north,bottom,base:-s.t,faced}
}
function report(grid,index,tolerance){
 const {goal,layers,initial,cell,base,bottom}=grid
 let excess=0,under=0,removed=0,max=0,min=0,lower=0
 for(let i=0;i<goal.length;i++){
  if(!Number.isFinite(goal[i]))continue
  const z=layers[index][i],hasPart=goal[i]>base
  const v=(hasPart?Math.max(z,base):z)-goal[i]
  const baseLeft=Math.max(0,Math.min(z,base)-bottom)
  if(baseLeft>tolerance+1e-8){
   lower+=baseLeft
   if(hasPart)excess+=baseLeft // Exterior columns already include the base in v.
  }
  removed+=initial-z
  if(v>tolerance+1e-8){excess+=v;max=Math.max(max,v)}
  if(v< -tolerance-1e-8){under-=v;min=Math.min(min,v)}
 }
 return {excess:excess*cell,lower:lower*cell,under:under*cell,removed:removed*cell,max,min}
}
function open(){
 const all=project.jobs,blank=project.blank44
 if(!plan&&!all&&!blank)return msg('Önce kütük tanımla, takım yolu hesapla veya plan kaydet.',true)
 modal('Stok kontrolü · Üst yüzey',`<div id="stock8"><div class="bar8">
 <select id="stkSource" aria-label="Kaynak">${all?'<option value="jobs">Kayıtlı plan</option>':''}${plan?'<option value="active">Etkin işlem</option>':''}${blank?'<option value="blank">İşlenmemiş kütük</option>':''}</select>
 <select id="stkSize" aria-label="Çözünürlük"><option value="128">128 örnek</option><option value="256" selected>256 örnek</option><option value="512">512 örnek</option></select>
 <label>Eşik <input type="number" id="stkTol" min="0" value="0.02" step="any"> mm</label>
 <select id="stkMode" aria-label="Görünüm"><option value="diff">Modele göre fark</option><option value="real">Kalan yüzey</option><option value="target">Hedef yüzey</option></select></div>
 <section><div><div id="stkPaper"><canvas id="stkCanvas"></canvas></div><div id="stkRead"></div></div>
 <aside><div id="stkRows"></div><div id="stkNumbers"></div></aside></section>
 <div class="bar8"><input type="range" aria-label="İşlem sırası" id="stkTime" min="0" max="1" step="1" value="0"><button id="stkPNG">PNG</button><button id="stkCSV">CSV</button></div>
 <p id="stkWarn"></p><p>Mavi hedefe yakın, turuncu kalan malzeme, kırmızı fazla kesim. ${blank?'Harita kütüğün üst yüzeyini gösterir. Alt pay toplam kalan malzemeye dahildir.':'Yalnız parça sınırları içinde örneklenir.'} Matkaplar düz uç kabul edilir. İnce ayrıntılar örnekler arasında kalabilir.</p></div>`)
 const root=$('stock8'),cv=$('stkCanvas'),ctx=cv.getContext('2d'),timeline=$('stkTime'),notice=$('stkWarn')
 const part=clone(camSurface().camModel)
 let grid=null,rows=null,index=0,serial=0
 const val=v=>Number(v.toFixed(4)).toLocaleString('tr-TR',{maximumFractionDigits:4})
 const current=()=>({...report(grid,index,$('stkTol').valueAsNumber)})
 async function run(){
  const id=++serial
  grid=null;notice.textContent='Yollar denetleniyor…'
  $('stkNumbers').innerHTML=$('stkRows').innerHTML=$('stkRead').textContent=''
  $('stkCSV').disabled=$('stkPNG').disabled=timeline.disabled=true
  ctx.clearRect(0,0,cv.width,cv.height)
  try{
   const source=$('stkSource').value
   const jobs=source==='jobs'?all:{geometry:part,rows:source==='blank'?[]:[project.cam]}
   rows=jobs.rows
   let paths
   if(jobs===all)paths=(await api('jobs',{model:model(),jobs,action:'stock',audit:project.audit})).paths
   else paths=source==='blank'?[]:[plan.moves]
   if(!root.isConnected||!$('modal').open||id!==serial)return
   grid=compute(part,rows,paths,+$('stkSize').value,blank)
   cv.width=grid.nx;cv.height=grid.ny
   cv.style.width='min(96%, '+(grid.nx/grid.ny*320)+'px, '+(grid.nx/grid.ny*41)+'vh)'
   timeline.max=rows.length
   index=+timeline.max
   $('stkRows').innerHTML=[grid.faced?'Alın işleme sonrası':blank?'İşlenmemiş kütük':'Başlangıç',...rows.map((r,i)=>(i+1)+'. '+ops[r.op]+' · Ø'+nice(r.tool))].map((v,i)=>`<button data-sidx="${i}">${esc(v)}</button>`).join('')
   timeline.disabled=!rows.length
   draw()
  }catch(e){if(id===serial&&root.isConnected)notice.textContent=errorText(e)}
 }
 function draw(){
  if(!grid)return
  const tol=$('stkTol').valueAsNumber
  if(!Number.isFinite(tol)||tol<0){notice.textContent='Pozitif bir eşik veya sıfır gir.';$('stkCSV').disabled=$('stkPNG').disabled=true;return}
  const {nx,ny,layers,goal,sx,sy}=grid,mode=$('stkMode').value,data=layers[index]
  const bg=ctx.createImageData(nx,ny)
  for(let i=0;i<goal.length;i++){
   if(!Number.isFinite(goal[i]))continue
   const delta=data[i]-goal[i],v=((mode==='target'?goal[i]:data[i])-grid.initial)/(grid.initial-grid.bottom)
   const shade=blank?Math.sqrt(Math.max(0,delta)/(grid.initial-grid.bottom)):0
   const orange=blank?[255-42*shade,222-114*shade,154-134*shade]:[243,158,47]
   const c=mode==='diff'&&delta>tol+1e-8?orange:mode==='diff'&&delta< -tol-1e-8?[205,58,73]:[140+v*112,193+v*132,218+v*132]
   bg.data.set([...c,255],4*i)
  }
  ctx.putImageData(bg,0,0)
  const a=current()
  $('stkNumbers').innerHTML=kv('Kaldırılan',val(a.removed/1000)+' cm³')+kv('Kalan pay',val(a.excess/1000)+' cm³')+kv('Fazla kesim',val(a.under/1000)+' cm³')+(a.lower?kv('Kalanın alt payı',val(a.lower/1000)+' cm³'):'')+kv('En yüksek fark',val(a.max)+' mm')+kv('En düşük fark',val(a.min)+' mm')
  notice.textContent=(grid.faced?'Üst payın önceden alındığı varsayıldı. ':'')+nx+' × '+ny+' nokta · '+val(sx)+' × '+val(sy)+' mm · Yaklaşık değerler'
  $('stkCSV').disabled=$('stkPNG').disabled=false
  timeline.value=index
  qa('[data-sidx]',root).forEach(b=>b.classList.toggle('active',Number(b.dataset.sidx)===index))
 }
 $('stkSource').onchange=$('stkSize').onchange=run
 $('stkMode').onchange=$('stkTol').oninput=draw
 timeline.oninput=()=>{index=Number(timeline.value);draw()}
 $('stkRows').onclick=e=>{const b=e.target.closest('[data-sidx]');if(b){index=+b.dataset.sidx;draw()}}
 cv.onpointermove=e=>{
  if(!grid)return
  const {nx,ny,sx,sy,goal,layers,left,north}=grid,r=cv.getBoundingClientRect()
  const i=Math.floor((e.clientX-r.left)*nx/r.width),j=Math.floor((e.clientY-r.top)*ny/r.height),p=j*nx+i
  $('stkRead').textContent=i>=0&&i<nx&&j>=0&&j<ny&&Number.isFinite(goal[p])?'X '+val(left+(i+.5)*sx)+' · Y '+val(north-(j+.5)*sy)+' · Z '+val(layers[index][p])+' · Hedef '+val(goal[p])+' mm':''
 }
 $('stkPNG').onclick=()=>cv.toBlob(b=>download(b,'_stok_'+index+'.png'))
 $('stkCSV').onclick=()=>{
  const text=['Adım;Eşik (mm);Kaldırılan (mm³);Kalan (mm³);Fazla kesim (mm³);Maks (mm);Min (mm)'+(blank?';Kalan içindeki alt pay (mm³)':'')]
  const t=$('stkTol').valueAsNumber
  for(let i=0;i<=rows.length;i++){
   const r=report(grid,i,t)
   text.push([i,t,r.removed,r.excess,r.under,r.max,r.min,...(blank?[r.lower]:[])].map(v=>Number(v.toFixed(6)).toString().replace('.',',')).join(';'))
  }
  download(new Blob(['\uFEFF'+text.join('\r\n')],{type:'text/csv'}),'_stok.csv')
 }
 run()
}
return {open,compute,report}
})()
