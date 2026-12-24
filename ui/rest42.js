/* Top-down estimates only. Never use the grid for toolpath generation or release. */
;(()=>{
 'use strict'
 function simulate({mesh,stages,blank44:blank},resolution=256){
  const {bounds:[lo,hi],vertices,faces}=mesh
  const [pw,ph,d]=hi.map((x,k)=>x-lo[k])
  const fail=()=>{throw Error('G54 yerleşimi veya takım yolu simülasyonla uyuşmuyor.')}
  if(![pw,ph,d].every(n=>Number.isFinite(n)&&n>0)||Math.abs(hi[2])>1e-4||
     Math.abs(lo[0]+hi[0])>1e-4||Math.abs(lo[1]+hi[1])>1e-4||!faces.length||
     !stages?.length||stages.length>2)fail()
  const {w,h,x:cx,y:cy,top}=blank||{w:pw,h:ph,x:0,y:0,top:0}
  const bottom=blank?top-blank.t:lo[2]
  if(blank){
   const hx=pw/2+Math.abs(cx),hy=ph/2+Math.abs(cy)
   if(![w,h,cx,cy,top,blank.t].every(Number.isFinite)||top<0||bottom>lo[2]+1e-4||
      !['rect','disc'].includes(blank.type)||w/2<hx-1e-4||h/2<hy-1e-4||
      (blank.type==='disc'&&(w!==h||Math.hypot(hx,hy)>w/2+1e-4)))fail()
  }
  const clamp=(x,a,b)=>Math.max(a,Math.min(x,b))
  const nx=Math.max(2,Math.round(resolution*w/Math.max(w,h))),ny=Math.max(2,Math.round(resolution*h/Math.max(w,h)))
  const dx=w/nx,dy=h/ny,x0=(blank?cx-w/2:lo[0])+dx/2,y0=(blank?cy-h/2:lo[1])+dy/2
  const target=new Float64Array(nx*ny).fill(bottom),stock=new Float64Array(nx*ny).fill(top)
  if(blank?.type==='disc'){
   for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    if((x0+i*dx-cx)**2+(y0+j*dy-cy)**2>(w/2)**2)stock[i+j*nx]=target[i+j*nx]=NaN
   }
  }
  const xmin=x=>Math.max(0,Math.ceil((x-x0)/dx-1e-8)),xmax=x=>Math.min(nx-1,Math.floor((x-x0)/dx+1e-8))
  const ymin=y=>Math.max(0,Math.ceil((y-y0)/dy-1e-8)),ymax=y=>Math.min(ny-1,Math.floor((y-y0)/dy+1e-8))
  let work=0
  function budget(a,b,c,e){
   work+=Math.max(0,b-a+1)*Math.max(0,e-c+1)
   if(work>80000000)throw Error('Bu yol harita için çok yoğun. Takım çapını ve yanal adımı kontrol et.')
  }
  // Intersect vertical rays with projected triangles and retain their highest hits.
  for(const ids of faces){
   const a=vertices[ids[0]],b=vertices[ids[1]],c=vertices[ids[2]]
   if(!a||!b||!c)fail()
   const ux=b[0]-a[0],uy=b[1]-a[1],vx=c[0]-a[0],vy=c[1]-a[1]
   const det=ux*vy-vx*uy
   if(Math.abs(det)<1e-14)continue
   const i0=xmin(Math.min(a[0],b[0],c[0])),i1=xmax(Math.max(a[0],b[0],c[0]))
   const j0=ymin(Math.min(a[1],b[1],c[1])),j1=ymax(Math.max(a[1],b[1],c[1]))
   budget(i0,i1,j0,j1)
   for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
    const x=x0+i*dx-a[0],y=y0+j*dy-a[1]
    const u=(vy*x-vx*y)/det,v=(ux*y-uy*x)/det
    if(u< -1e-8||v< -1e-8||u+v>1+1e-8)continue
    const z=a[2]+u*(b[2]-a[2])+v*(c[2]-a[2])
    const id=i+j*nx
    target[id]=clamp(z,target[id],0)
   }
  }
  if(!target.some(z=>z>lo[2]+1e-7))throw Error('Üst yüz örneklenemedi. İşleme yönünü değiştir.')
  const results=[]
  function totals(cam,before){
   let removed=0,left=0,over=0,peak=0,gouge=0,lower=0
   for(let k=0;k<stock.length;k++){
    if(!Number.isFinite(target[k]))continue
    const z=stock[k],hasPart=target[k]>lo[2]
    const diff=(hasPart?Math.max(z,lo[2]):z)-target[k]
    // The target solid extends down to the part base in a height map.
    // Outside its footprint, the entire column (including its base) is waste.
    const base=Math.max(0,Math.min(z,lo[2])-bottom)
    lower+=base
    removed+=top-z
    left+=Math.max(0,diff)+(hasPart?base:0)
    over+=Math.max(0,-diff)
    peak=Math.max(peak,diff)
    gouge=Math.max(gouge,-diff)
   }
   removed*=dx*dy
   return {cam,stock:stock.slice(),removed,delta:removed-before,left:left*dx*dy,lower:lower*dx*dy,over:over*dx*dy,peak,gouge}
  }
  const initial=blank?totals(stages[0].cam,0):null
  for(const [index,{cam,moves}] of stages.entries()){
   const ball=index===1,r=cam.tool/2
   if(cam.op!==(ball?'surface37':'rough37')||!Number.isFinite(r)||r<=0||moves.length<2||
      !moves.every(m=>m.slice(0,3).every(Number.isFinite)&&m[2]>=lo[2]-.0001&&['rapid','plunge','cut'].includes(m[3])))fail()
   if(Math.max(dx,dy)>cam.tool)throw Error('Harita çözünürlüğü bu takım çapı için yetersiz.')
   const before=results.at(-1)?.removed||0
   for(let k=1;k<moves.length;k++){
    const a=moves[k-1],b=moves[k]
    if(b[3]==='rapid'||Math.min(a[2],b[2])>=top)continue
    const i0=xmin(Math.min(a[0],b[0])-r),i1=xmax(Math.max(a[0],b[0])+r)
    const j0=ymin(Math.min(a[1],b[1])-r),j1=ymax(Math.max(a[1],b[1])+r)
    budget(i0,i1,j0,j1)
    const ux=b[0]-a[0],uy=b[1]-a[1],dz=b[2]-a[2]
    const len=Math.hypot(ux,uy),slope=len?dz/len:0,ratio=len?dz/Math.hypot(len,dz):0
    // Minimise tip Z plus the spherical cap along the covered interval.
    // A flat cutter instead has its minimum at the lower interval endpoint.
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
     const x=x0+i*dx-a[0],y=y0+j*dy-a[1]
     const along=len?(x*ux+y*uy)/len:0,cross=len?(x*uy-y*ux)/len:0
     const q2=r*r-(len?cross*cross:x*x+y*y)
     if(q2< -1e-10)continue
     const q=Math.sqrt(Math.max(0,q2)),start=Math.max(0,along-q),end=Math.min(len,along+q)
     if(start>end+1e-10)continue
     const s=ball?clamp(along-q*ratio,start,end):dz<0?end:start
     let z=len?a[2]+s*slope:Math.min(a[2],b[2])
     if(ball)z+=r-Math.sqrt(Math.max(0,q2-(s-along)**2))
     const id=i+j*nx
     stock[id]=clamp(z,bottom,stock[id])
    }
   }
   results.push(totals(cam,before))
  }
  return {nx,ny,dx,dy,x0,y0,target,results,initial}
 }
 if(typeof window==='undefined'){
  self.onmessage=({data})=>{
   try{self.postMessage(simulate(data))}
   catch(error){self.postMessage({error:error.message})}
  }
  return
 }
 const fmt=v=>v.toLocaleString('tr-TR',{maximumFractionDigits:3})
 const distance=v=>fmt(v)+' mm'
 const volume=v=>v>0&&v<.0005?'&lt;0,001 mm³':fmt(v)+' mm³'
 function present(panel,grid,audit,warning){
  const {nx,ny,dx,dy,x0,y0,target,results,initial}=grid
  panel.innerHTML='<div class="restSwitch42" role="group" aria-label="İşleme adımı">'+
   (initial?'<button id="blankRest44">Kütük</button>':'')+'<button id="rough42">1 · Kaba işleme</button>'+
   '<button id="finish42">2 · Finiş sonrası</button></div>'+
   '<div class="restBody42"><div><div class="restFrame42"><canvas id="grid42" tabindex="0" aria-label="Üstten görünüş. Bir noktaya gitmek için ok tuşlarını kullan."></canvas></div>'+
   '<div class="restLegend42"><span>Hedef altı</span><span>± tolerans</span><span>Kalan stok</span></div>'+
   '<div id="probe42" role="status"></div></div>'+
   '<section><h3 id="stage42"></h3><div id="totals42"></div><h3>Bağlama ve erişim</h3><div id="checks42"></div></section></div>'+
   '<div class="err" id="warning42"></div><p id="sample42"></p>'+
   '<p>'+(initial?'Harita, tanımlı kütükten başlar. Alt pay kalan malzemeye dahildir. ':'Harita, parça sınır kutusundan başlar. ')+
   'Her noktada yalnızca en üst yüzeyi örnekler. Alt kesitler, kapalı boşluklar ve takım esnemesi hesaba katılmaz. Fazla kesim işaretleri ağ hatası içerebilir. Tezgâhta çalıştırma onayı vermez.</p>'
  $('warning42').textContent=warning
  $('checks42').innerHTML=kv('Takım çıkıntısı',audit?.holder?distance(audit.holder.stickout)+' · doğrula':'Girilmedi')+
   kv('Silindirik tutucu',audit?.holder?'Yol denetlendi':'Denetlenmedi')+
   kv('Bağlama bölgeleri',audit?.bars?.length?audit.bars.length+' bölge denetlendi':'Tanımlanmadı')+
   kv('G54 · parça üst merkezi','Tezgâhta doğrula')+kv('İlk yaklaşma','Denetlenmedi')
  $('sample42').textContent='Üstten görünüş · +X sağa, +Y yukarı. '+nx+' × '+ny+' hücre · '+fmt(dx)+' × '+distance(dy)+'. Haritada bir noktaya gel veya ok tuşlarını kullan.'
  const canvas=$('grid42'),ctx=canvas.getContext('2d')
  canvas.width=nx;canvas.height=ny
  canvas.style.aspectRatio=nx+'/'+ny
  canvas.style.width='min(100%, '+(100*nx/ny)+'cqh)'
  const image=ctx.createImageData(nx,ny)
  let i=Math.floor(nx/2),j=Math.floor(ny/2),stage
  function inspect(x,y){
   i=Math.max(0,Math.min(nx-1,x))
   j=Math.max(0,Math.min(ny-1,y))
   const id=i+j*nx,z=stage.stock[id]
   $('probe42').textContent='X '+fmt(x0+i*dx)+'   Y '+fmt(y0+j*dy)+
    (Number.isFinite(z)?'   Z '+fmt(z)+'   ·   Hedef '+fmt(target[id])+'   ·   Fark '+distance(z-target[id]):'   ·   Kütük dışında')
   ctx.putImageData(image,0,0)
   ctx.strokeStyle='white';ctx.strokeRect(i-3,ny-j-4,7,7)
   ctx.strokeStyle='#14293d';ctx.strokeRect(i-2,ny-j-3,5,5)
  }
  canvas.onpointermove=e=>{
   const box=canvas.getBoundingClientRect()
   inspect(Math.floor(nx*(e.clientX-box.left)/box.width),ny-1-Math.floor(ny*(e.clientY-box.top)/box.height))
  }
  canvas.onkeydown=e=>{
   const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[e.key]
   if(delta){e.preventDefault();inspect(i+delta[0],j+delta[1])}
  }
  const maxLeft=Math.max(initial?.peak||0,...results.map(v=>v.peak),.001)
  function draw(index){
   stage=index<0?initial:results[index]
   const {cam,stock,delta,left,over,peak,gouge,lower}=stage
   if(initial)$('blankRest44').setAttribute('aria-pressed',String(index<0))
   $('rough42').setAttribute('aria-pressed',String(index===0))
   $('finish42').setAttribute('aria-pressed',String(index===1))
   $('stage42').textContent=index<0?'İşlenmemiş kütük':(index?'Küre uç':'Düz freze')+' · Ø'+distance(cam.tool)
   $('totals42').innerHTML=kv('Bu adımda kaldırılan',volume(delta))+kv('Kalan pay',volume(left))+
    (lower>1e-7?kv('Kalanın alt payı',volume(lower)):'')+
    kv('En yüksek fark',distance(peak))+kv('Olası fazla kesim',volume(over))+kv('En derin fark',distance(gouge))+
    (index<0?'':kv('Pay / tolerans',fmt(cam.allowance)+' / '+distance(cam.tolerance)))
   for(let k=0;k<stock.length;k++){
    if(!Number.isFinite(stock[k]))continue
    const diff=stock[k]-target[k],t=Math.sqrt(Math.max(0,diff)/maxLeft)
    const rgb=diff< -cam.tolerance?[197,52,57]:diff>cam.tolerance?[255-47*t,225-111*t,148-127*t]:[46,143,141]
    const off=(k%nx+(ny-1-Math.floor(k/nx))*nx)*4
    image.data[off]=rgb[0];image.data[off+1]=rgb[1];image.data[off+2]=rgb[2];image.data[off+3]=255
   }
   inspect(i,j)
  }
  if(initial)$('blankRest44').onclick=()=>draw(-1)
  $('rough42').onclick=()=>draw(0)
  $('finish42').disabled=results.length===1
  $('finish42').onclick=()=>draw(1)
  draw(results.length-1)
 }
 async function open(setups){
  const current=project,mesh=AutoCam36.surface(),origin=model(),audit=current.audit,sequence=camSeq,blank44=current.blank44
  if(!mesh?.camPlacement?.complexOps||!plan)return
  modal('Kalan stok · Yaklaşık simülasyon','<section id="rest42" role="region"><div id="progress42" role="status">Kaba işleme yolu denetleniyor…</div></section>')
  const dialog=$('modal'),panel=$('rest42')
  const active=()=>panel.isConnected&&dialog.open&&mode==='cam'&&current===project&&mesh===AutoCam36.surface()&&origin===model()&&audit===project.audit&&sequence===camSeq&&blank44===project.blank44
  const stages=[]
  let warning='',worker
  const stop=()=>worker?.terminate()
  dialog.addEventListener('close',stop,{once:true})
  try{
   for(const cam of setups){
    try{
     const p=await api('cam',{model:origin,cam,audit})
     if(!active())return
     if(!p.moves?.length||!p.gcode||p.geometryCheck?.segments!==p.moves.length-1)throw Error('Takım yolu doğrulanamadı.')
     stages.push({cam,moves:p.moves})
     $('progress42').textContent='Finiş yolu aynı yerleşimde denetleniyor…'
    }catch(e){
     if(!active())return
     if(!stages.length)throw e
     warning='Yalnızca kaba işleme gösteriliyor. Finiş yolu hesaplanamadı. '+errorText(e)
    }
   }
   $('progress42').textContent='Takımın taradığı hacim hesaplanıyor…'
   const {vertices,faces,bounds}=mesh
   worker=new Worker('rest42.js')
   worker.onmessage=({data})=>{
    stop()
    if(!active())return
    if(data.error){panel.textContent=data.error;return}
    present(panel,data,audit,warning)
   }
   worker.onerror=()=>{stop();if(active())panel.textContent='Stok haritası hesaplanamadı. Pencereyi kapatıp tekrar dene.'}
   worker.postMessage({mesh:{vertices,faces,bounds},stages,blank44})
  }catch(error){
   stop()
   if(active())panel.textContent=errorText(error)
  }
 }
 window.Rest42={simulate,open}
})()
