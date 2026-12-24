/* Build a native flat sheet in the sketch's frame, keeping DXF dimensions local. */
window.SketchSheet=(()=>{
 'use strict'
 const xy={origin:[0,0,0],u:[1,0,0],v:[0,1,0],normal:[0,0,1]}
 const mm=n=>Math.round(n*1e6)/1e6
 const dot=([x,y],[u,v])=>x*u+y*v
 const requireShape=(ok,message)=>{if(!ok)throw Error(message)}
 const inRange=(v,min=.01)=>Number.isFinite(v)&&v>=min&&v<=2000
 const rectangleMessage='Sac levha için kapalı bir dikdörtgen çiz. Köşelere radyüs verebilirsin.'
 const innerMessage='İç kesim için daire, sac kenarlarına paralel dikdörtgen veya yuva kullan.'
 function corners(p,message){
  const pts=p?.points
  requireShape(p?.type==='polygon'&&Array.isArray(pts)&&pts.length===4&&!p.bulges?.some(Boolean)&&
   pts.every(v=>Array.isArray(v)&&v.length===2&&v.every(Number.isFinite)),message)
  return pts
 }
 function bounds(p,local,message){
  const pts=corners(p,message).map(local)
  const xs=pts.map(v=>v[0]),ys=pts.map(v=>v[1])
  const x=Math.min(...xs),y=Math.min(...ys),w=mm(Math.max(...xs)-x),l=mm(Math.max(...ys)-y)
  requireShape(inRange(w)&&inRange(l),'Sac boyutları 0,01 ile 2000 mm arasında olmalı.')
  const radii=p.radii??pts.map(()=>p.r??0),items={}
  requireShape(radii.length===4&&radii.every(v=>inRange(v,0)),message)
  const seen=new Set()
  pts.forEach(([a,b],i)=>{
   const right=a>x+w/2,rear=b>y+l/2
   const name=(right?'right':'left')+(rear?'Rear':'Front')
   const [c,d]=pts[(i+1)%4]
   requireShape(!seen.has(name)&&Math.abs(a-x-(right?w:0))<2e-6&&Math.abs(b-y-(rear?l:0))<2e-6&&
     (Math.abs(c-a)<2e-6||Math.abs(d-b)<2e-6),message)
   seen.add(name)
   if(radii[i])items[name]={kind:'round',size:radii[i]}
  })
  return {x,y,w,l,radii,items}
 }
 function rectangle(row,thickness){
  const s=row?.spec,p=s?.profile
  requireShape(!s?.open,rectangleMessage)
  const [a,b]=corners(p,rectangleMessage)
  requireShape(inRange(thickness),'Sac kalınlığı 0,01 ile 2000 mm arasında olmalı.')
  // Orient the native width along the edge closest to the original X axis.
  let dx=b[0]-a[0],dy=b[1]-a[1]
  if(Math.abs(dy)>Math.abs(dx))[dx,dy]=[dy,-dx]
  const size=Math.hypot(dx,dy)*(dx<0?-1:1)
  requireShape(Math.abs(size)>1e-8,rectangleMessage)
  const u=[dx/size,dy/size],v=[-u[1],u[0]]
  const local=pt=>[dot(pt,u),dot(pt,v)]
  const outer=bounds(p,local,rectangleMessage)
  const {x,y,w,l,radii,items}=outer
  const base=s.plane||xy,z=s.z??0
  requireShape([base.origin,base.u,base.v,base.normal].every(q=>Array.isArray(q)&&q.length===3&&q.every(Number.isFinite))&&Number.isFinite(z),
   'Eskiz düzlemini kontrol et.')
  const axis=([a,b])=>base.u.map((n,i)=>a*n+b*base.v[i])
  const ex=axis(u),ey=axis(v)
  const origin=base.origin.map((n,i)=>n+(x+w/2)*ex[i]+(y+l/2)*ey[i]+z*base.normal[i])
  const sheet={type:'P',w,length:l,t:mm(thickness),r:mm(thickness),k:.4,h:Math.min(2000,Math.max(20,4*thickness)),
   sketchFrame:{id:0,origin,u:ex,v:ey,normal:[...base.normal]}}
  if(row.id)sheet.sourceDraft=row.id
  if(radii.some(Boolean))sheet.corner=radii.every(r=>r===radii[0])?{kind:'round',size:radii[0]}:{kind:'custom',items}
  const cuts=s.innerProfiles??[]
  requireShape(Array.isArray(cuts)&&cuts.length<=64,'Sac levha en fazla 64 iç kesim destekler.')
  if(cuts.length)sheet.holes=cuts.map(c=>{
   const at=(cx,cy)=>({panel:'web',x:mm(cx-x),y:mm(cy-y)})
   if(c.type==='circle'||c.type==='slot'){
    const [cx,cy]=local([c.x,c.y])
    requireShape(Number.isFinite(cx)&&Number.isFinite(cy),innerMessage)
    if(c.type==='circle'){
     requireShape(inRange(2*c.r,.05),'Delik çapı 0,05 ile 2000 mm arasında olmalı.')
     return {...at(cx,cy),kind:'circle',d:mm(2*c.r),l:mm(2*c.r)}
    }
    const angle=(c.angle??0)*Math.PI/180
    const [sx,sy]=local([Math.cos(angle),Math.sin(angle)])
    requireShape(inRange(c.h,.05)&&inRange(c.w,c.h+.01)&&Math.min(Math.abs(sx),Math.abs(sy))*c.w<2e-6,innerMessage)
    return {...at(cx,cy),kind:Math.abs(sx)>.5?'slotX':'slotY',d:c.h,l:c.w}
   }
   const cut=bounds(c,local,innerMessage)
   requireShape(cut.radii.every(r=>r===cut.radii[0]),'Dikdörtgen iç kesimin tüm köşelerinde aynı radyüsü kullan.')
   return {...at(cut.x+cut.w/2,cut.y+cut.l/2),kind:'rect',d:cut.w,l:cut.l,rv:cut.radii[0]}
  })
  return sheet
 }
 function contourSize(p){
  const a=(p.angle??0)*Math.PI/180,c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a))
  if(p.type==='circle')return [2*p.r,2*p.r]
  if(p.type==='slot'&&p.w>p.h&&p.h>0)return [p.h+(p.w-p.h)*c,p.h+(p.w-p.h)*s]
  if(p.type==='ellipse'&&p.rx>0&&p.ry>0)return [2*Math.hypot(p.rx*c,p.ry*s),2*Math.hypot(p.rx*s,p.ry*c)]
  const points=p.points
  requireShape(['polygon','periodic-spline'].includes(p.type)&&Array.isArray(points)&&points.length>=3&&points.length<=384&&
    points.every(pt=>Array.isArray(pt)&&pt.length===2&&pt.every(Number.isFinite)),'Sac için kapalı bir eskiz seç.')
  // This envelope is provisional for curved shapes. The kernel supplies exact extents.
  return [0,1].map(i=>Math.max(...points.map(pt=>pt[i]))-Math.min(...points.map(pt=>pt[i])))
 }
 function outline(row,t){
  const s=row.spec,p=s.profile,frame=s.plane||xy
  const inner=s.innerProfiles||[],z=s.z??0
  requireShape(Array.isArray(inner)&&inner.length<=24,'Serbest sacda en fazla 24 iç kesim kullan.')
  for(const profile of [p,...inner]){
   requireShape(contourSize(profile).every(x=>Number.isFinite(x)&&x>0),'Sac profilinin ölçülerini kontrol et.')
  }
  requireShape([frame.origin,frame.normal,frame.u,frame.v].every(v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite))&&Number.isFinite(z),'Eskiz düzlemini kontrol et.')
  const [w,length]=contourSize(p).map(mm)
  const origin=frame.origin.map((n,i)=>n+z*frame.normal[i])
  return {type:'P',w,length,t:mm(t),r:mm(t),h:Math.min(2000,Math.max(20,4*t)),k:.4,
   outline:JSON.parse(JSON.stringify({profile:p,...(inner.length?{innerProfiles:inner}:{})})),
   sketchFrame:{id:0,origin,u:[...frame.u],v:[...frame.v],normal:[...frame.normal]},
   ...(row.id?{sourceDraft:row.id}:{})}
 }
 function make(row,thickness,params){
  requireShape(inRange(thickness),'Sac kalınlığı 0,01 ile 2000 mm arasında olmalı.')
  if(row?.spec?.open&&window.FoldSketch)return window.FoldSketch.make(row,thickness,params)
  requireShape(row?.spec?.profile&&!row.spec.open,'Sac için kapalı bir profil veya açık bir büküm çizgisi seç.')
  if(row.spec.profile.type==='polygon'&&row.spec.profile.points?.length===4){
   // Keep the editable native punch and bend representation wherever it fits.
   try{return rectangle(row,thickness)}
   catch(e){
    if(![rectangleMessage,innerMessage,'Dikdörtgen iç kesimin tüm köşelerinde aynı radyüsü kullan.'].includes(e.message))throw e
   }
  }
  return outline(row,thickness)
 }
 function info(row,thickness=1,params){
  const sheet=make(row,thickness,params)
  return {width:sheet.w,length:sheet.length,...(sheet.outline?{freeform:true}:{})}
 }
 return {make,info}
})()
