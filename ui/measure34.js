/* A selection readout, independent of the feature editor and document history.
   Measurements are exact model-space values. Only the leader uses the mesh. */
;window.Measure34=(()=>{
 'use strict'
 let current=null,badge,leader
 const formats=[3,6].map(maximumFractionDigits=>new Intl.NumberFormat('tr-TR',{useGrouping:false,maximumFractionDigits}))
 const mm=n=>formats[n<.001?1:0].format(n)+' mm'
 const positive=n=>Number.isFinite(n)&&n>0
 const point3=p=>p?.length===3&&p.every(Number.isFinite)
 const lookup=new WeakMap()
 function edge(m,id){
  const data=m?.measure34?.edges
  if(!data||!Number.isInteger(id)||id<=0)return null
  let index=id-1
  if(m.edgeIds?.length){
   if(!lookup.has(m))lookup.set(m,new Map(m.edgeIds.map((n,i)=>[n,i])))
   index=lookup.get(m).get(id)
  }
  const e=data[index]
  return positive(e?.length)?e:null
 }
 function describe(e){
  if(!e)return null
  if(positive(e.radius)){
   const d='Ø'+mm(e.radius*2),r='R'+mm(e.radius)
   if(e.kind==='arc')return {label:'Yarıçap',value:r,extra:'Yay '+mm(e.length)}
   if(e.kind==='circle')return {label:'Çap',value:d,extra:'Çevre '+mm(e.length)}
   if(e.kind==='disk')return {label:'Dış çap',value:d,extra:r}
   if(e.kind==='cylinder')return e.partial?{label:'Yarıçap',value:r,extra:d}:{label:'Çap',value:d,extra:r}
  }
  return positive(e.length)?{label:'Uzunluk',value:mm(e.length)}:null
 }
 function edgeLabel(m,id){
  const row=describe(edge(m,id))
  return row?[row.value,row.extra].filter(Boolean).join(' · '):''
 }
 function total(m,ids){
  if(!ids?.length)return ''
  let sum=0
  for(const id of ids){
   const e=edge(m,id)
   if(!e)return '' // Never report a partial total when a seam is selected.
   sum+=e.length
  }
  return positive(sum)?'Toplam uzunluk · '+mm(sum):''
 }
 function hide(){
  if(badge)badge.hidden=leader.hidden=true
 }
 function clear(){
  if(current?.curved){
   current.owner.curved34=null
   current.owner.changed=true
  }
  current=null;hide()
 }
 function set(v,point,row,face,curved=null){
  clear()
  if(!row||!point3(point)||!v.mesh||v.components?.size||v.section)return
  current={owner:v,mesh:v.mesh,point:point.slice(),row,face,curved}
  if(curved){v.curved34=curved;v.changed=true}
  v.invalidate(false)
 }
 function selectFace(v,source,point){
  const item=v.mesh?.measure34?.faces?.[source]
  set(v,point,describe(item),true,item?.kind==='cylinder'?source:null)
 }
 function selectEdges(v,ids,point){
  // Only a pointer pick has a precise anchor. Filtered selections can be
  // offscreen or hidden, so their dimensions live in the selection panel.
  const id=ids[ids.length-1]
  set(v,point,describe(edge(v.mesh,id)),false)
 }
 function facePanel(){
  if(!current?.face)return ''
  const {label,value,extra}=current.row
  return '<div class="readout34">'+label+'<strong>'+value+'</strong><span>'+extra+'</span></div>'
 }
 const clamp=(v,a,b)=>Math.max(a,Math.min(v,b))
 function position(x,y,w,h,W,H,avoid,bottom){
  const low=Math.max(5,H-bottom-h),high=Math.min(53,low)
  let best=Infinity,result
  // Prefer an open quadrant. Put the diameter clear of the extrusion handle.
  for(const sy of [-1,1])for(const sx of [1,-1]){
   const left=clamp(x+(sx===1?25:-25-w),6,W-w-6)
   const top=clamp(y+(sy===1?29:-29-h),high,low)
   const X=clamp(x,left,left+w),Y=clamp(y,top,top+h)
   let score=Math.abs(Math.hypot(X-x,Y-y)-38)
   for(const box of avoid){
    if(left<box.offsetLeft+box.offsetWidth+9&&left+w>box.offsetLeft-9&&
       top<box.offsetTop+box.offsetHeight+9&&top+h>box.offsetTop-9)score+=1000
   }
   if(score<best){best=score;result={left,top,X,Y}}
  }
  return result
 }
 function draw(v){
  if(!current||current.owner!==v)return
  if(current.mesh!==v.mesh||mode!=='design')return clear()
  if(v.section||v.onEdge||v.onPoint||activeTool||draft||edgeTool||window.DirectDrag?.active()||
     window.InlineTools?.active()||window.SketchFeature?.active()||window.Bend26?.active())return hide()
  const [x,y,z]=v.project(current.point)
  if(!Number.isFinite(x+y+z)||x<0||x>v.W||y<0||y>v.H||v.H<145)return hide()
  if(!badge){
   badge=document.createElement('output');badge.id='measure34'
   badge.setAttribute('aria-live','polite')
   leader=document.createElement('i');leader.id='leader34';leader.setAttribute('aria-hidden','true')
   v.canvas.parentElement.append(leader,badge)
  }
  const {label,value,extra}=current.row
  const text=label+'  '+value+(extra&&!current.face?'  ·  '+extra:'')
  if(badge.textContent!==text)badge.textContent=text
  badge.hidden=leader.hidden=false
  const w=badge.offsetWidth,h=badge.offsetHeight
  if(v.W<w+12)return hide()
  const avoid=[$('dragValue'),$('directDrag')].filter(el=>el&&!el.hidden)
  const panel=$('selection9')
  const bottom=panel&&!panel.hidden?Math.max(80,v.H-panel.offsetTop+8):90
  const {left,top,X,Y}=position(x,y,w,h,v.W,v.H,avoid,bottom)
  badge.style.left=left+'px';badge.style.top=top+'px'
  leader.style.left=x+'px';leader.style.top=y+'px'
  leader.style.width=Math.hypot(X-x,Y-y)+'px'
  leader.style.transform='rotate('+Math.atan2(Y-y,X-x)+'rad)'
 }
 function assembly42(v,r,pt,first=null){
  if(!r||v.section)return ''
  const out=[],dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0)
  if(point3(first?.normal)&&point3(r.normal)&&point3(first.origin)&&point3(r.origin)&&
    Math.abs(Math.abs(dot(first.normal,r.normal))-1)<1e-7){
   out.push('Aralık '+mm(Math.abs(dot(first.normal,r.origin.map((x,i)=>x-first.origin[i])))))
  }
  if(positive(r.radius))out.push('Ø'+mm(2*r.radius))
  if(!v.mesh?.edgeLengths42||!pt)return out.join(' · ')
  let best=36,length=null,depth=-Infinity
  for(const edge of v.edges||[]){
   if(edge.id!==r.component||edge.cap||edge.seam)continue
   const size=v.mesh.edgeLengths42[edge.number-1]
   if(!positive(size))continue
   let a=v.project(edge.poly[0])
   for(let i=1;i<edge.poly.length;i++){
    const b=v.project(edge.poly[i]),dx=b[0]-a[0],dy=b[1]-a[1],sq=dx*dx+dy*dy
    if(sq>1e-8){
     const t=Math.max(0,Math.min(1,((pt[0]-a[0])*dx+(pt[1]-a[1])*dy)/sq))
     const p=a.map((x,j)=>x+t*(b[j]-x)),d=(pt[0]-p[0])**2+(pt[1]-p[1])**2
     if((d<best||d===best&&p[2]>depth)&&v.edgeVisible(p)){best=d;length=size;depth=p[2]}
    }
    a=b
   }
  }
  if(length)out.push('Kenar '+mm(length))
  return out.join(' · ')
 }
 return {assembly42,edge,edgeLabel,total,describe,selectEdges,selectFace,facePanel,clear,draw,position}
})()
