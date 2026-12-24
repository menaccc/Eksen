window.Area9=(()=>{
 'use strict'
 const stage=document.getElementById('stage'),canvas=document.getElementById('view')
 const tools=document.createElement('div'),rubber=document.createElement('div')
 tools.id='pick9Tools';tools.hidden=true
 rubber.id='pick9Rubber';rubber.hidden=true
 const drawing=document.createElementNS('http://www.w3.org/2000/svg','svg')
 drawing.id='lasso9'
 drawing.innerHTML='<polygon fill-rule="evenodd" />'
 drawing.style.display='none'
 stage.append(tools,rubber,drawing)
 let drag=null,filter='face',tool='rect'
 function cancel(){
  const id=drag?.id
  drag=null;tools.hidden=true;if(view)view.invalidate(false);rubber.hidden=true;drawing.style.display='none'
  canvas.classList.remove('pick9Cursor')
  if(id!=null&&canvas.hasPointerCapture(id))canvas.releasePointerCapture(id)
  document.querySelector('#viewTools [data-do=pick9]')?.classList.remove('active')
 }
 function open(){
  if(!tools.hidden||drag)return cancel()
  if(!Select9.safe())return msg('Önce etkin işlemi tamamla.')
  if(mode==='assembly')filter='node'
  else if(filter==='node'&&Select9.kind()!=='node')filter='face'
  tools.innerHTML='<select id="pick9Kind" aria-label="Seçim türü">'+(mode==='assembly'?'<option value="node">Bileşen</option>':'<option value="face">Yüz</option><option value="edge">Kenar</option><option value="node">Delik ve cep</option>')+'</select><button class="active" id="pick9Rect" title="Soldan sağa tam içerme · Sağdan sola kesişim">Pencere</button><button id="pick9Lasso">Kement</button><label id="pick9CrossLabel" hidden><input type="checkbox" id="pick9Cross"> Kesişenler</label><button id="pick9Invert" title="Seçimi tersine çevir">Tersini seç</button>'+(mode==='design'?'<button id="pick9Loop">Döngü</button>':'')+'<button id="pick9Manage">Kümeler</button><button id="pick9Exit" aria-label="İptal">×</button>'
  Pick10.mount(tools,choose,filter)
  $('pick9Kind').onchange=e=>{filter=e.target.value;choose(tool==='rear'&&!['face','node'].includes(filter)?'point':tool);view.invalidate(false)}
  $('pick9Exit').onclick=cancel
  if($('pick9Loop'))$('pick9Loop').onclick=()=>{cancel();Loops9.open()}
  $('pick9Manage').onclick=()=>{cancel();Sets9.open()}
  $('pick9Invert').onclick=()=>{cancel();Select9.invert(filter)}
  function choose(value){
   tool=value
   $('single10').classList.toggle('active',tool==='point')
   $('rear10').disabled=!['face','node'].includes(filter)
   $('rear10').classList.toggle('active',tool==='rear')
   $('pick9Rect').classList.toggle('active',tool==='rect')
   $('pick9Lasso').classList.toggle('active',tool==='lasso')
   $('pick9CrossLabel').hidden=tool!=='lasso'
  }
  $('pick9Rect').onclick=()=>choose('rect')
  $('pick9Lasso').onclick=()=>choose('lasso')
  tools.hidden=false;choose('rect');canvas.classList.add('pick9Cursor')
  q('#viewTools [data-do=pick9]').classList.add('active')
 }
 function geometry(kind){
  const groups=new Map()
  function add(id,vertices){
   if(id==null||id==='stock'||!vertices?.length)return
   if(!groups.has(id))groups.set(id,[])
   groups.get(id).push(vertices)
  }
  if(kind==='vertex'){
   for(const [i,p] of (mesh.corners10||[]).entries())add(i+1,[p])
  }else if(kind==='edge'){
   for(const e of view.edges)if(e.number!=null&&e.number>0&&!e.cap)add(e.number,e.poly)
  }else{
   for(const t of view.tris)if(!t.cap){
    const id=kind==='node'?t.id:t.plane>0?t.plane:t.source>0?-t.source:null
    add(id,t.pts)
   }
  }
  return groups
 }
 function segmentRect(a,b,left,right,top,bottom){
  let low=0,high=1
  for(let j=0;j<2;j++){
   const start=a[j],delta=b[j]-a[j],lo=j===0?left:top,hi=j===0?right:bottom
   if(Math.abs(delta)<1e-9){if(start<lo||start>hi)return false;continue}
   let u=(lo-start)/delta,v=(hi-start)/delta
   if(u>v)[u,v]=[v,u]
   low=Math.max(low,u);high=Math.min(high,v)
   if(low>high)return false
  }
  return true
 }
 function inTriangle(p,triangle){
  const [a,b,c]=triangle
  function side(a,b,p){return (b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])}
  const z=side(a,b,c)
  if(Math.abs(z)<1e-9)return false
  const d=[side(a,b,p),side(b,c,p),side(c,a,p)]
  return z>0?d.every(v=>v>=-1e-8):d.every(v=>v<=1e-8)
 }
 function lasso(d,end){
  const path=d.path.slice()
  if(Math.hypot(end[0]-path.at(-1)[0],end[1]-path.at(-1)[1])>1)path.push(end)
  if(path.length<3)return
  const segments=path.map((p,i)=>[p,path[(i+1)%path.length]])
  const area=segments.reduce((a,[[x,y],[u,v]])=>a+x*v-y*u,0)
  if(Math.abs(area)<6)return
  const cross=(x,y,u,v)=>x*v-y*u,eps=1e-7
  const bounds=[Infinity,Infinity,-Infinity,-Infinity]
  for(const [x,y] of path){
   bounds[0]=Math.min(bounds[0],x);bounds[1]=Math.min(bounds[1],y)
   bounds[2]=Math.max(bounds[2],x);bounds[3]=Math.max(bounds[3],y)
  }
  function inside([x,y]){
   if(x<bounds[0]-eps||y<bounds[1]-eps||x>bounds[2]+eps||y>bounds[3]+eps)return false
   let odd=false
   for(const [[u,v],[a,b]] of segments){
    if(Math.abs(cross(a-u,b-v,x-u,y-v))<=eps&&(x-u)*(x-a)+(y-v)*(y-b)<=eps)return true
    if((b>y)!==(v>y)&&x<(a-u)*(y-v)/(b-v)+u)odd=!odd
   }
   return odd
  }
  function segment(a,b){
   const dx=b[0]-a[0],dy=b[1]-a[1],den=dx*dx+dy*dy
   if(den<eps)return inside(a)
   if(!segmentRect(a,b,bounds[0],bounds[2],bounds[1],bounds[3]))return false
   const breaks=[0,1]
   for(const [[x,y],[u,v]] of segments){
    const h=x-a[0],k=y-a[1],sx=u-x,sy=v-y,det=cross(dx,dy,sx,sy)
    if(Math.abs(det)<eps){
     if(Math.abs(cross(h,k,dx,dy))>eps)continue
     const t=(h*dx+k*dy)/den,s=t+(sx*dx+sy*dy)/den
     if(Math.max(t,s)<0||Math.min(t,s)>1)continue
     if(d.cross)return true
     breaks.push(Math.max(0,Math.min(1,t)),Math.max(0,Math.min(1,s)))
    }else{
     const t=cross(h,k,sx,sy)/det,r=cross(h,k,dx,dy)/det
     if(t>=-eps&&t<=1+eps&&r>=-eps&&r<=1+eps){
      if(d.cross)return true
      breaks.push(t)
     }
    }
   }
   if(d.cross)return false
   breaks.sort((a,b)=>a-b)
   for(let i=1;i<breaks.length;i++){
    const t=(breaks[i]+breaks[i-1])/2
    if(!inside([a[0]+dx*t,a[1]+dy*t]))return false
   }
   return true
  }
  function hit(poly){
   const pts=poly.map(p=>view.project(p)),triangle=d.kind!=='edge'&&d.kind!=='vertex'
   if(d.cross?pts.some(inside):!pts.every(inside))return d.cross
   for(let i=0;i<pts.length-(triangle?0:1);i++){
    if(segment(pts[i],pts[(i+1)%pts.length])===d.cross)return d.cross
   }
   return d.cross?triangle&&inTriangle(path[0],pts):true
  }
  const chosen=[]
  for(const [key,items] of geometry(d.kind)){
   if(d.cross?items.some(hit):items.every(hit))chosen.push(key)
  }
  const prev=d.add&&Select9.kind()===d.kind?Select9.items():[]
  Select9.set(d.kind,prev.concat(chosen))
  if(!chosen.length)msg('Kement içinde seçim yok.')
 }
 function run(d,end){
  if(d.tool==='lasso')return lasso(d,end)
  const [x,y]=end,left=Math.min(x,d.x),right=Math.max(x,d.x),top=Math.min(y,d.y),bottom=Math.max(y,d.y)
  if(right-left<3||bottom-top<3)return
  const inside=([a,b])=>left<=a&&a<=right&&top<=b&&b<=bottom
  const chosen=[],cross=x<d.x
  const crossed=poly=>{
   const pts=poly.map(p=>view.project(p))
   if(pts.some(inside))return true
   const triangle=d.kind!=='edge'&&d.kind!=='vertex'
   for(let j=0;j<pts.length-(triangle?0:1);j++){
    if(segmentRect(pts[j],pts[(j+1)%pts.length],left,right,top,bottom))return true
   }
   return triangle&&inTriangle([left,top],pts)
  }
  for(const [key,all] of geometry(d.kind)){
   if(cross?all.some(crossed):all.every(poly=>poly.every(p=>inside(view.project(p)))))chosen.push(key)
  }
  const prev=d.add&&Select9.kind()===d.kind?Select9.items():[]
  Select9.set(d.kind,prev.concat(chosen))
  if(!chosen.length)msg('Pencere içinde seçim yok.')
 }
 function point(e){
  const b=canvas.getBoundingClientRect()
  return [e.clientX-b.left,e.clientY-b.top]
 }
 canvas.addEventListener('pointerdown',e=>{
  if(tools.hidden||e.button!==0||!Select9.safe())return
  e.stopImmediatePropagation();e.preventDefault()
  const [x,y]=point(e)
  if(tool==='point'||tool==='rear')return Pick10.point(filter,x,y,e.ctrlKey||e.metaKey,tool==='rear')
  drag={x,y,tool,path:[[x,y]],cross:$('pick9Cross').checked,kind:filter,id:e.pointerId,add:e.ctrlKey||e.metaKey}
  canvas.setPointerCapture(e.pointerId)
  tools.hidden=true
 },true)
 for(const event of ['pointermove','pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,e=>{
  if(e.pointerId!==drag?.id)return
  e.stopImmediatePropagation()
  const [x,y]=point(e)
  if(event==='pointermove'){
   if(drag.tool==='lasso'){
    const last=drag.path.at(-1)
    if(Math.hypot(last[0]-x,last[1]-y)>=1.5)drag.path.push([x,y])
    drawing.style.display='block'
    drawing.classList.toggle('cross9',drag.cross)
    drawing.firstElementChild.setAttribute('points',drag.path.map(p=>p.join(',')).join(' '))
    return
   }
   rubber.hidden=false
   rubber.classList.toggle('cross9',x<drag.x)
   Object.assign(rubber.style,{left:Math.min(drag.x,x)+'px',top:Math.min(drag.y,y)+'px',width:Math.abs(x-drag.x)+'px',height:Math.abs(y-drag.y)+'px'})
   return
  }
  const d=drag
  cancel()
  if(event==='pointerup'&&Select9.safe())run(d,[x,y])
 },true)
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&(drag||!tools.hidden)){e.stopImmediatePropagation();e.preventDefault();cancel()}
 },true)
 window.addEventListener('blur',cancel)
 return {open,cancel,geometry}
})()
