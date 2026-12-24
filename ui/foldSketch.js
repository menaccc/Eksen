/* Open profiles describe the theoretical intersections of the mid-thickness
   lines of a press-brake section. The native sheet model takes outside sizes. */
;window.FoldSketch=(()=>{
 'use strict'
 const xy={origin:[0,0,0],u:[1,0,0],v:[0,1,0],normal:[0,0,1]}
 const mm=x=>Math.round(x*1e6)/1e6
 const delta=(a,b)=>a.map((x,i)=>x-b[i])
 const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0)
 const cross=(a,b)=>a[0]*b[1]-a[1]*b[0]
 const valid=(ok,msg)=>{if(!ok)throw Error(msg)}
 const point=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(Number.isFinite)
 function size(value,label){
  valid(Number.isFinite(value)&&value>=.01&&value<=2000,label+' 0,01 ile 2000 mm arasında olmalı.')
  return mm(value)
 }
 function make(row,thickness,params={}){
  const s=row?.spec,p=s?.profile,pts=p?.points
  valid(s?.open===true&&p?.type==='polygon'&&Array.isArray(pts)&&
   pts.length>=2&&pts.length<=4&&pts.every(pt=>point(pt,2))&&!s.innerProfiles?.length,
   'Sac kesiti için tek çizgi veya L, U, Z biçiminde iki ya da üç bağlı çizgi kullan.')
  valid(!p.bulges?.some(Boolean)&&!p.radii?.some(Boolean)&&!p.r,
   'Büküm kesitini düz çizgilerle çiz. İç yarıçapı sac seçeneklerinden belirle.')
  const base=s.plane||xy,offset=s.z??0
  valid([base.origin,base.u,base.v,base.normal].every(v=>point(v,3))&&Number.isFinite(offset),
   'Sac kesiti için geçerli bir eskiz düzlemi seç.')
  const t=size(thickness,'Kalınlık'),length=size(params.length??100,'Sac boyu')
  const r=size(params.r??t,'İç yarıçap'),k=params.k??.4
  valid(Number.isFinite(k)&&k>=0&&k<=1,'K katsayısı 0 ile 1 arasında olmalı.')
  // In B--C, AB is the first flange, CD the optional second one.
  const [a,b,c,d]=pts.length===2?[null,...pts]:pts
  const web=delta(c,b),span=Math.hypot(...web)
  size(span,'Taban uzunluğu')
  const x=web.map(v=>v/span),sign=a?Math.sign(cross(x,delta(a,b))):1
  function wing(tip,root,side){
   if(!tip)return {shift:0}
   const v=delta(tip,root),distance=Math.hypot(...v)
   size(distance,'Kanat uzunluğu')
   const angle=mm(Math.atan2(Math.abs(cross(x,v)),side*dot(x,v))*180/Math.PI)
   valid(angle>=5&&angle<=150,'Büküm açısı 5° ile 150° arasında olmalı. Düz devam eden çizgileri birleştir.')
   const shift=t*.5*Math.tan(angle*Math.PI/360)
   return {angle,shift,h:size(distance+shift,'Dış kanat boyu'),side:Math.sign(cross(x,v))}
  }
  const left=wing(a,b,-1),right=wing(d,c,1)
  const type=!a?'P':!d?'L':right.side===sign?'U':'Z'
  const w=size(span+left.shift+right.shift,'Dış taban genişliği')
  const sheet={type,w,length,t,r,k:mm(k),h:left.h??t}
  if(a)sheet.angle=left.angle
  if(d){sheet.angle2=right.angle;sheet.h2=right.h}
  // develop() and the kernel both position the highest edge at local Z=0.
  // Anchor the left theoretical intersection at B and centre the sweep about
  // the drawing plane. Local Y is the bend axis, local Z the first flange side.
  const {top}=window.Sheet.develop(sheet)
  const along=base.u.map((v,i)=>v*x[0]+base.v[i]*x[1])
  const up=base.u.map((v,i)=>sign*(base.v[i]*x[0]-v*x[1]))
  const depth=base.normal.map(v=>-sign*v)
  const origin=base.origin.map((n,i)=>n+b[0]*base.u[i]+b[1]*base.v[i]+offset*base.normal[i]+
   (w/2-left.shift)*along[i]+(top-t/2)*up[i])
  sheet.sketchFrame={id:0,origin,u:along,v:depth,normal:up}
  if(row.id)sheet.sourceDraft=row.id
  return sheet
 }
 return {make}
})()
