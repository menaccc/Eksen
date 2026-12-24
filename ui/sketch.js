
/* Eksen sketch editor. The first loop bounds the material, subsequent loops are holes. */
(() => {
'use strict'
const round=n=>Math.round(n*1e6)/1e6
const pretty=n=>Number(n.toFixed(3)).toLocaleString('tr-TR',{maximumFractionDigits:3})
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const cp=o=>JSON.parse(JSON.stringify(o))
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n))
const rad=Math.PI/180
const degrees=n=>round((n%360+360)%360)%360
const rotate=([x,y],angle,[cx,cy]=[0,0])=>{
 const c=Math.cos(angle*rad),s=Math.sin(angle*rad)
 return [cx+(x-cx)*c-(y-cy)*s,cy+(x-cx)*s+(y-cy)*c]
}
const curved=tool=>tool==='ellipse'||tool==='slot'
const curveSize=p=>p.type==='ellipse'?[2*p.rx,2*p.ry]:[p.w,p.h]
// Signed b = tan(sweep/4). Shift the chord midpoint toward the circle centre.
function arcInfo(a,b,k){
 if(!k||dist(a,b)<1e-9)return null
 const x=b[0]-a[0],y=b[1]-a[1],m=[(a[0]+b[0])/2,(a[1]+b[1])/2],f=(1-k*k)/(4*k)
 const center=[m[0]-y*f,m[1]+x*f],r=dist(center,a)
 const start=Math.atan2(a[1]-center[1],a[0]-center[0]),sweep=4*Math.atan(k)
 const at=t=>[center[0]+r*Math.cos(start+t*sweep),center[1]+r*Math.sin(start+t*sweep)]
 return {r,center,start,sweep,at}
}
function sample(p){
 if(!p.bulges)return p.points
 return p.points.flatMap((a,i)=>{
  const arc=arcInfo(a,p.points[(i+1)%p.points.length],p.bulges[i])
  if(!arc)return [a]
  const count=Math.ceil(Math.abs(arc.sweep)*18)
  return Array.from({length:count},(_,j)=>arc.at(j/count))
 })
}
// Oriented circular arc for a continuous line/arc outline. Arc data remains
// analytic; the display preview and native FreeCAD build use the same bulge.
const turnPositive=x=>((x%(2*Math.PI))+2*Math.PI)%(2*Math.PI)
function chainGeometry(kind,a,pick,target,previous,priorBulge=0){
 const epsilon=1e-7
 let b=target,o,dir
 if(kind==='throughArc'){
  b=pick
  const [x,y]=b.map((n,i)=>n-a[i]),[u,v]=target.map((n,i)=>n-a[i])
  const cross=x*v-y*u,l=Math.hypot(x,y)
  if(l<.01||Math.abs(cross)/l<epsilon)return null
  const p=x*x+y*y,q=u*u+v*v
  o=[a[0]+(p*v-q*y)/(2*cross),a[1]+(q*x-p*u)/(2*cross)]
 }else if(kind==='centerArc'||kind==='majorArc'){
  o=pick
  const r=dist(a,o),l=dist(target,o)
  if(r<.01||r>2000||l<epsilon)return null
  b=target.map((n,i)=>round(o[i]+(n-o[i])*r/l))
 }else if(kind==='tangentArc'){
  if(!previous||dist(a,previous)<epsilon)return null
  const prior=arcInfo(previous,a,priorBulge)
  const angle=prior?prior.start+prior.sweep+Math.sign(prior.sweep)*Math.PI/2:Math.atan2(a[1]-previous[1],a[0]-previous[0])
  const n=[-Math.sin(angle),Math.cos(angle)],d=b.map((x,i)=>x-a[i])
  const f=2*(d[0]*n[0]+d[1]*n[1])
  if(Math.abs(f)<epsilon)return null
  const t=dist(a,b)**2/f
  if(Math.abs(t)>2000)return null
  o=a.map((x,i)=>x+n[i]*t)
  dir=Math.sign(t)
 }else return null
 const angle=p=>Math.atan2(p[1]-o[1],p[0]-o[0])
 if(dist(a,b)<.01)return null
 const start=angle(a),turn=turnPositive(angle(b)-start)
 let sweep=turn>Math.PI+1e-8?turn-2*Math.PI:turn
 if(kind==='throughArc')sweep=turnPositive(angle(target)-start)<turn?turn:turn-2*Math.PI
 if(kind==='majorArc')sweep-=Math.sign(sweep)*2*Math.PI
 if(dir)sweep=dir>0?turn:turn-2*Math.PI
 const k=Math.tan(sweep/4),arc=arcInfo(a,b,k)
 if(!arc||Math.abs(k)>100||arc.r<.01-1e-8||arc.r>2000||dist(a,b)*Math.abs(k)<.00002)return null
 return {b,k,arc}
}
const chainLabels={throughArc:'Üç nokta yayı',centerArc:'Merkez yayı',majorArc:'Uzun merkez yayı',tangentArc:'Teğet yay'}
// Follow both endpoints of the selected helper segment. A branch or a
// closed loop is not an open chain; never pick a branch by array order.
function openGuidePath(guides,index){
 const seed=guides[index]
 if(seed?.points.length!==2)throw Error('İki uçlu bir yardımcı çizgi seç.')
 const p=cp(seed.points),used=new Set([index])
 const connected=v=>guides.flatMap((g,i)=>g.points.length!==2?[]:
  g.points.flatMap((u,j)=>dist(u,v)<1.e-6?[[i,g.points[1-j]]]:[]))
 for(const side of [1,0]){
  for(;;){
   const at=p[side?p.length-1:0],all=connected(at)
   if(all.length>2)throw Error('Yardımcı çizgiler çatallanıyor.')
   const next=all.filter(([i])=>!used.has(i))
   if(!next.length)break
   if(next.length!==1)throw Error('Geçerli bir açık zincir bulunamadı.')
   const [i,point]=next[0]
   if(p.some(v=>dist(v,point)<1.e-6))throw Error('Bu yol kapalı. Kapalı profil dönüşümünü kullan.')
   used.add(i)
   if(side)p.push([...point]);else p.unshift([...point])
  }
 }
 return p
}
function arcSlot(tool,a,b,c,d){
 if(!d)return null
 const cc=tool==='centerSlot'||tool==='majorSlot',circle=cc?{x:a[0],y:a[1],r:dist(a,b)}:construct('circle3',[a,b,c])
 if(!circle)return null
 const {x,y,r}=circle,t=pt=>Math.atan2(pt[1]-y,pt[0]-x),start=t(cc?b:a)
 const h=Math.abs(dist([x,y],d)-r),turn=t(cc?c:b)-start
 let sweep=Math.atan2(Math.sin(turn),Math.cos(turn))
 if(cc&&(dist(a,c)<.01||Math.abs(sweep)<1e-8))return null
 if(tool==='majorSlot')sweep-=Math.sign(sweep)*2*Math.PI
 if(!cc){
  const delta=(t(c)-start+2*Math.PI)%(2*Math.PI)
  sweep=(turn+2*Math.PI)%(2*Math.PI)
  if(delta>sweep)sweep-=2*Math.PI
 }
 if(!sweep||h<.01||r-h<.01||r+h>2000||Math.abs(sweep)>Math.PI&&r*Math.abs(Math.sin(sweep/2))<=h)return null
 const n=Math.ceil(Math.abs(sweep)/(Math.PI/2+.000001)),bulges=[],points=[]
 for(const side of [1,-1]){
  for(let j=0;j<=n;j++){
   const angle=start+sweep*(side>0?j/n:1-j/n)
   points.push([round(x+(r+side*h)*Math.cos(angle)),round(y+(r+side*h)*Math.sin(angle))])
   bulges.push(j===n?Math.sign(sweep):side*Math.tan(sweep/(4*n)))
  }
 }
 return {type:'polygon',points,bulges}
}
function regularPolygon([x,y],radius,sides,angle){
 return Array.from({length:sides},(_,i)=>rotate([x+radius,y],angle+360*i/sides,[x,y]).map(round))
}
const buildTools={
 oriented:['Köşeden açılı dikdörtgen','İlk köşeyi seç','İlk kenarın sonunu seç','Dik yüksekliği belirle'],
 orientedCenter:['Merkezden açılı dikdörtgen','Merkezi seç','Kenarın orta noktasını seç','Köşeyi belirle'],
 parallelogram:['Paralelkenar','İlk köşeyi seç','İkinci köşeyi seç','Üçüncü köşeyi seç'],
 circle3:['Üç noktadan daire','Çemberin ilk noktasını seç','İkinci noktayı seç','Üçüncü noktayı seç'],
 midSlot:['Merkezden düz kanal','Kanal merkezini seç','Uç merkezini seç','Kanalın enini belirle'],
 endSlot:['İki merkezden kanal','İlk uç merkezini seç','İkinci uç merkezini seç','Kanalın enini belirle'],
 centerSlot:['Merkezden yay kanalı','Yay merkezini seç','İlk uç merkezini seç','Kısa yayın son yönünü seç','Kenarın yarıçapını belirle'],
 majorSlot:['Merkezden uzun yay kanalı','Yay merkezini seç','İlk uç merkezini seç','Uzun yayın son yönünü seç','Kenarın yarıçapını belirle'],
 slot3:['Üç noktadan yay kanalı','İlk uç merkezini seç','İkinci uç merkezini seç','Yay üzerinde bir nokta seç','Kenarın yarıçapını belirle'],
 midline:['Orta noktadan çizgi','Orta noktayı seç','Çizginin uç noktasını seç']
}
const twiceArea=points=>points.reduce((s,a,i)=>{
 const b=points[(i+1)%points.length]
 return s+a[0]*b[1]-a[1]*b[0]
},0)
function construct(tool,[a,b,c,d]){
 if(tool==='midSlot')return construct('endSlot',[[2*a[0]-b[0],2*a[1]-b[1]],b,c])
 if(tool==='centerSlot'||tool==='majorSlot'||tool==='slot3')return arcSlot(tool,a,b,c,d)
 const x=b[0]-a[0],y=b[1]-a[1],length=Math.hypot(x,y)
 if(length<.01)return null
 const poly=points=>({type:'polygon',points:points.map(p=>p.map(round))})
 if(tool==='midline')return poly([[a[0]-x,a[1]-y],b])
 if(!c)return null
 const u=c[0]-a[0],v=c[1]-a[1],cross=x*v-y*u
 if(tool==='endSlot'){
  const t=clamp((u*x+v*y)/(length*length),0,1),h=2*Math.hypot(u-t*x,v-t*y)
  if(h<.02||length+h>2000)return null
  return {type:'slot',x:round(a[0]+x/2),y:round(a[1]+y/2),angle:degrees(Math.atan2(y,x)/rad),w:round(length+h),h:round(h)}
 }
 if(Math.abs(cross)/length<1e-7)return null
 if(tool==='circle3'){
  const p=x*x+y*y,q=u*u+v*v
  const cx=(p*v-q*y)/(2*cross),cy=(q*x-p*u)/(2*cross),r=Math.hypot(cx,cy)
  return r>=.01&&r<=2000?{type:'circle',x:round(a[0]+cx),y:round(a[1]+cy),r:round(r)}:null
 }
 if(tool==='parallelogram')return poly([a,b,c,[c[0]-x,c[1]-y]])
 const dx=-y*cross/(length*length),dy=x*cross/(length*length)
 if(Math.hypot(dx,dy)<.01)return null
 if(tool==='oriented')return poly([a,b,[b[0]+dx,b[1]+dy],[a[0]+dx,a[1]+dy]])
 return poly([[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>[a[0]+i*x+j*dx,a[1]+i*y+j*dy]))
}
function turns(points){
 const n=points.length
 return points.map(([x,y],i)=>{
  const a=points[(i+n-1)%n],b=points[(i+1)%n]
  const u=x-a[0],v=y-a[1],s=b[0]-x,t=b[1]-y
  return Math.atan2(u*t-v*s,u*s+v*t)
 })
}
function smoothInfo(p){
 const angles=turns(p.points),radii=p.radii||angles.map(()=>p.r||0)
 const cuts=radii.map((r,i)=>r*Math.tan(Math.abs(angles[i])/2))
 for(let i=0;i<angles.length;i++){
  const j=(i+1)%angles.length
  if(radii[i]>0&&Math.abs(angles[i])<1e-8||cuts[i]+cuts[j]>dist(p.points[i],p.points[j])-.01+1e-8)return null
 }
 return {angles,radii,cuts}
}
function profileCenter(p){
 if(!p.points)return [p.x,p.y]
 return [0,1].map(k=>{
  const v=p.points.map(q=>q[k])
  return (Math.min(...v)+Math.max(...v))/2
 })
}
function moveProfile(p,{pivot=[0,0],angle=0,dx=0,dy=0,factor=1,mirror=''}={}){
 const out=cp(p)
 function move(v){
  const [x,y]=rotate(v.map((x,i)=>pivot[i]+factor*(x-pivot[i])),angle,pivot)
  return [round(dx+(mirror==='mirrorY'?-x:x)),round(dy+(mirror==='mirrorX'?-y:y))]
 }
 if(p.points)out.points=p.points.map(move)
 else{
  ;[out.x,out.y]=move([p.x,p.y])
  if(curved(p.type))out.angle=degrees((mirror?-1:1)*((p.angle||0)+angle))
 }
 for(const key of ['r','rx','ry','w','h'])if(key in p)out[key]=round(p[key]*factor)
 if(p.bulges&&mirror)out.bulges=p.bulges.map(n=>-n)
 if(p.radii)out.radii=p.radii.map(r=>round(r*factor))
 return out
}
function shifted(p,d){
 if(p.type==='circle')return {...p,r:round(p.r+d)}
 if(p.type==='slot')return {...p,w:round(p.w+2*d),h:round(p.h+2*d)}
 if(!p.points||p.bulges)return null
 const a=p.points,n=a.length,dir=Math.sign(twiceArea(a))
 const normals=a.map((v,i)=>{
  const b=a[(i+1)%n],s=dir/dist(b,v)
  return [(b[1]-v[1])*s,(v[0]-b[0])*s]
 })
 const points=a.map((v,i)=>{
  const [x,y]=normals[(i+n-1)%n],[u,w]=normals[i],k=d/(1+x*u+y*w)
  return [round(v[0]+k*(x+u)),round(v[1]+k*(y+w))]
 })
 // Mitered parallel offsets cannot cross a collapsed edge.
 for(let i=0;i<n;i++){
  const j=(i+1)%n
  if((points[j][0]-points[i][0])*(a[j][0]-a[i][0])+(points[j][1]-points[i][1])*(a[j][1]-a[i][1])<=0)return null
 }
 const out={type:'polygon',points}
 const radii=p.radii||p.points.map(()=>p.r||0)
 if(radii.some(Boolean)){
  const angles=turns(a)
  out.radii=radii.map((r,i)=>r?round(r+dir*Math.sign(angles[i])*d):0)
  if(out.radii.some(r=>r<0||r>2000))return null
 }
 // Reject offsets that cross a different arm of a narrow polygon.
 for(let i=0;i<n;i++)for(let j=i+2;j<n;j++){
  if(i===0&&j===n-1)continue
  const ab=intersect(points[i],points[(i+1)%n],points[j],points[(j+1)%n])
  if(ab&&within(ab.t)&&within(ab.u))return null
 }
 return out
}
const within=t=>t>=-1e-8&&t<=1+1e-8
const lerp=(a,b,t)=>a.map((x,k)=>round(x+t*(b[k]-x)))
function intersect([x,y],[u,v],[a,b],[c,d]){
 const dx=u-x,dy=v-y,ex=c-a,ey=d-b,det=dx*ey-dy*ex
 if(Math.abs(det)<1e-10)return null
 return {t:((a-x)*ey-(b-y)*ex)/det,u:((a-x)*dy-(b-y)*dx)/det}
}
// Analytical sketch edges shared by picking, path measurements, conversion and trimming.
const tau=Math.PI*2
const modTurn=a=>(a%tau+tau)%tau
function edgeList(p,open=false){
 if(!p)return []
 const line=(a,b,k=0,index=-1)=>{
  const arc=arcInfo(a,b,k)
  return {a,b,k,index,arc,length:arc?Math.abs(arc.sweep)*arc.r:dist(a,b),
   at:arc?arc.at:t=>a.map((x,i)=>x+t*(b[i]-x))}
 }
 const {x,y,r,angle=0}=p
 const pt=(u,v)=>rotate([x+u,y+v],angle,[x,y])
 if(p.type==='circle'||p.type==='ellipse'){
  const a=p.rx||r,b=p.ry||r,at=t=>pt(a*Math.cos(t*tau),b*Math.sin(t*tau))
  const arc=a===b?{center:[x,y],r:a,start:angle*rad,sweep:tau,at}:null
  const speed=t=>Math.hypot(a*Math.sin(t),b*Math.cos(t))
  let length=tau*a
  if(!arc){
   const step=Math.PI/1024
   let sum=a+b
   for(let i=1;i<512;i++)sum+=(i%2?4:2)*speed(i*step)
   length=4*step*sum/3
  }
  return [{a:at(0),b:at(0),arc,at,length,index:0,ellipse:!arc?p:null,loop:true}]
 }
 if(p.type==='slot'){
  const h=p.h/2,d=p.w/2-h
  const v=[pt(-d,-h),pt(d,-h),pt(d,h),pt(-d,h)]
  return v.map((a,i)=>line(a,v[(i+1)%4],i%2))
 }
 const points=p.points,n=points.length
 if(n<2)return []
 const fillet=!open&&!!(p.radii||p.r),info=fillet?smoothInfo(p):null
 if(fillet&&!info)throw Error('Köşe radyüslerini kontrol et.')
 const end=(i,s)=>{
  const a=points[i],b=points[(i+s+n)%n]
  return info?.cuts[i]?a.map((x,j)=>x+(b[j]-x)*info.cuts[i]/dist(a,b)):a
 }
 const edges=[]
 for(let i=0;i<n-(open?1:0);i++){
  const j=(i+1)%n
  if(info?.cuts[i])edges.push(line(end(i,-1),end(i,1),Math.tan(info.angles[i]/4)))
  edges.push(line(end(i,1),end(j,-1),p.bulges?.[i]||0,i))
 }
 return edges
}
function expandEdges(p,n=4){
 if(p.type==='circle'){
  if(!Number.isInteger(n)||n<3||n>128)throw Error('Daire için 3 ile 128 arasında parça sayısı gir.')
  return {type:'polygon',points:regularPolygon([p.x,p.y],p.r,n,0),bulges:Array(n).fill(Math.tan(Math.PI/(2*n)))}
 }
 const list=edgeList(p)
 if(list.length>128||list.some(e=>e.ellipse||e.loop||e.k&&(!e.arc||e.arc.r>2000||Math.abs(e.k)*dist(e.a,e.b)<.00002)))throw Error('Bu profil geçerli yaylara ayrılamıyor.')
 return {type:'polygon',points:list.map(e=>e.a.map(round)),bulges:list.map(e=>e.k)}
}
function lineCuts(a,b,e){
 if(!e.arc&&!e.ellipse){
  const x=intersect(a,b,e.a,e.b)
  return x&&within(x.u)?[x.t]:[]
 }
 const {x,y,angle=0,rx,ry}=e.ellipse||{},c=e.arc?.center||[x,y]
 const uv=p=>rotate(p,-angle,c).map((v,k)=>(v-c[k])/(e.arc?.r||(k?ry:rx)))
 const [u,v]=uv(a),[s,t]=uv(b),dx=s-u,dy=t-v,l=dx*dx+dy*dy
 if(!l)return []
 const m=-(u*dx+v*dy)/l,f=1-(u+m*dx)**2-(v+m*dy)**2
 if(f< -1e-10)return []
 const h=Math.sqrt(Math.max(0,f)/l)
 return [m-h,m+h].filter(q=>e.loop||modTurn((Math.atan2(v+q*dy,u+q*dx)-e.arc.start)*Math.sign(e.arc.sweep)+1e-9)<=Math.abs(e.arc.sweep)+2e-9)
}
function overlap(a,b){
 const near=(x,y)=>Math.abs(x-y)<1e-6
 if(a.ellipse||b.ellipse){
  const p=a.ellipse,q=b.ellipse
  if(!p||!q||dist([p.x,p.y],[q.x,q.y])>1e-6)return false
  const angle=((p.angle||0)-(q.angle||0))*rad
  return near(p.rx,q.rx)&&near(p.ry,q.ry)&&near(Math.sin(angle),0)||near(p.rx,q.ry)&&near(p.ry,q.rx)&&near(Math.cos(angle),0)
 }
 if(a.arc||b.arc){
  const p=a.arc,q=b.arc
  if(!p||!q||!near(p.r,q.r)||dist(p.center,q.center)>1e-6)return false
  const start=s=>modTurn(s.start+Math.min(s.sweep,0))
  const x=start(p),y=start(q)
  return [-tau,0,tau].some(d=>(Math.min(x+Math.abs(p.sweep),y+d+Math.abs(q.sweep))-Math.max(x,y+d))*p.r>1e-6)
 }
 if(!a.length||!b.length)return false
 const [x,y]=a.a,u=(a.b[0]-x)/a.length,v=(a.b[1]-y)/a.length
 if([b.a,b.b].some(([s,t])=>Math.abs((s-x)*v-(t-y)*u)>1e-6))return false
 const ts=[b.a,b.b].map(([s,t])=>(s-x)*u+(t-y)*v)
 return Math.min(a.length,Math.max(...ts))-Math.max(0,Math.min(...ts))>1e-6
}
function stations(edges,count,offset,closed){
 if(!Number.isInteger(count)||count<2||count>64)throw Error('Parça sayısı 2 ile 64 arasında tam sayı olmalı.')
 const length=edges.reduce((s,e)=>s+e.length,0)
 if(!length||!Number.isFinite(offset)||offset<0||offset>=length)throw Error('Başlangıç uzaklığı yol uzunluğundan küçük olmalı.')
 // Curved slots and fillets are parameterized by length. Ellipses use arc-length inversion.
 let lookup=null
 if(edges[0].ellipse){
  const n=8192,f=edges[0].at
  lookup=[0]
  for(let i=1;i<=n;i++)lookup.push(lookup[i-1]+dist(f((i-1)/n),f(i/n)))
 }
 return Array.from({length:closed?count:count-1},(_,i)=>{
  let d=closed?(offset+i*length/count)%length:(i+1)*length/count
  for(const e of edges){
   if(d>e.length&&e!==edges.at(-1)){d-=e.length;continue}
   let t=clamp(d/e.length,0,1)
   if(lookup){
    let lo=0,hi=lookup.length-1
    const target=t*lookup[hi]
    while(hi-lo>1){
     const m=(hi+lo)>>1
     if(lookup[m]<target)lo=m;else hi=m
    }
    t=(lo+(target-lookup[lo])/(lookup[hi]-lookup[lo]))/(lookup.length-1)
   }
   return e.at(t).map(round)
  }
 })
}
function guideGaps(guides,tolerance){
 const tips=guides.flatMap((g,i)=>g.points.length===2?g.points.map((p,k)=>({p,i,k})):[])
 const loose=tips.filter(t=>!tips.some(u=>u.i!==t.i&&dist(t.p,u.p)<=1e-6))
 const gaps=[]
 loose.forEach((a,i)=>loose.slice(i+1).forEach(b=>{
  const d=dist(a.p,b.p)
  if(a.i!==b.i&&d<=tolerance)gaps.push({a,b,d})
 }))
 return gaps.sort((a,b)=>a.d-b.d)
}
const glyphs={
 pickLoops:'M10 18H4v-3M4 11V7m0-3h4m4 0h4m4 0v4m-8 1 9 6-4 1 2 5-3 1-2-5-3 3z',
 axis:'M1 12h6m3 0h4m3 0h6M4 7v10M20 7v10',
 guide:'M3 21l3-3m3-3 4-4m3-3 4-4',
 arc:'M2 18C2 2 22 2 22 18M12 6V3M9 4h6',
 polygon:'M5 4h4v4H5zM17 8h4v4h-4zM4 17h4v4H4zM9 6l8 4M18 12 8 18M6 8v9',
 rect:'M3 5h18v14H3zM3 2v6M21 16v6',
 center:'M3 5h18v14H3zM3 5l6 5m6 4 6 5M3 19l6-5m6-4 6-5M9 12h6M12 9v6',
 ellipse:'M2 12a10 6 0 1 1 20 0 10 6 0 1 1-20 0M12 9v6M9 12h6',
 slot:'M7 7h10a5 5 0 0 1 0 10H7A5 5 0 1 1 7 7zM6 12h2m3 0h2m3 0h2',
 regular:'M12 2l9 5v10l-9 5-9-5V7zM12 9v6M9 12h6',
 transform:'M12 2v20M9 5l3-3 3 3M9 19l3 3 3-3M2 12h20M5 9l-3 3 3 3M19 9l3 3-3 3',
 mirror:'M12 2v20M3 18V6l6 12zm18 0V6l-6 12z',
 trim:'M8 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0M8 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0M8 9l13 10M8 15 21 5',
 circle:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 12l6-6M10 12h4M12 10v4',
 revolve:'M12 2v20M8 5 4 8v8l4 3M16 5l4 3v8l-4 3M2 12c0 5 20 5 20 0m-4 0 4-1 1 4',
 extrude:'M3 11l9-5 9 5-9 5-9-5zM3 11v6l9 5 9-5v-6M12 16v6M12 12V2M9 5l3-3 3 3',
 closeLoop:'M5 5h14v14H5v-6M2 8l3-3 3 3'
}
function icon(name){
 if(!glyphs[name]||window.Icon35?.has(name))return I(name)
 return `<i data-i="sk-${name}"><svg viewBox="0 0 24 24" fill="none" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" stroke="currentColor" aria-hidden="true"><path d="${glyphs[name]}"/></svg></i>`
}
const button=(id,ic,txt='',title=txt,cl='')=>`<button type="button" data-sk="${id}" class="${cl}" aria-label="${title}" title="${title}">${ic?icon(ic):''}${txt}</button>`
const field=(n,label,v,unit='mm')=>`<label class="field">${label}<div class="num"><input type="number" step="any" required data-prop="${n}" aria-label="${label}" value="${Number(v)}"><span>${unit}</span></div></label>`
function open({linkedCount=0,spec={},allowBoolean=false,standalone=false,onApply,onCancel,mesh=null,camera=null,viewer=null,solidModel=null}={}){
 if(document.querySelector('dialog.eskiz[open]'))return
 if(mesh?.sketchOnly)mesh=null
 const cfg={kind:'extrude',profile:null,length:20,angle:360,axis:'y',z:0,...cp(spec||{})}
 cfg.mode=allowBoolean?(cfg.mode==='cut'?'cut':'add'):'base'
 if(spec?.length==null&&cfg.mode==='add')cfg.length=-20
 const plane=cfg.plane,faceProfiles=!!(plane?.id&&mesh)
 const dot=(p,q)=>p[0]*q[0]+p[1]*q[1]+p[2]*q[2]
 const delta=p=>p.map((x,i)=>x-plane.origin[i])
 const project=p=>{
  if(!plane)return [p[0],cfg.kind==='extrude'?p[1]:p[2]-cfg.z]
  const v=delta(p)
  return [dot(v,plane.u),dot(v,plane.v)]
 }
 // An edited feature may refer to the original face before later boolean operations.
 // Discard reused face numbers on another plane, and keep the saved frame on edits.
 const coplanar=plane?(mesh?.planes||[]).filter(f=>dot(f.normal,plane.normal)>1-1e-7&&Math.abs(dot(delta(f.origin),plane.normal))<1e-5):[]
 const face=coplanar.find(f=>f.id===plane.id)||(coplanar.length===1?coplanar[0]:null)
 const loops=(face?.loops||[]).filter(path=>path.length>2).map(path=>path.map(([x,y])=>
  project(face.origin.map((a,i)=>a+x*face.u[i]+y*face.v[i])).map(round)))
 const edges=plane?(mesh?.edges||[]).map(path=>path.map(project)):[]
 const vertices=new Map()
 function addVertex(p){
  const v=p.map(round)
  vertices.set(v.join(','),v)
 }
 if(plane){
  for(const path of mesh?.edges||[]){
   if(!path.length)continue
   for(const p of [path[0],path.at(-1)]){
    if(Math.abs(dot(delta(p),plane.normal))<1e-5)addVertex(project(p))
   }
  }
  if(!vertices.size)for(const loop of loops)loop.forEach(addVertex)
 }
 const dialog=document.createElement('dialog')
 dialog.className='eskiz'
 dialog.setAttribute('aria-label','Eskiz düzenle')
 document.body.append(dialog)
 const q=s=>dialog.querySelector(s),qa=s=>Array.from(dialog.querySelectorAll(s)),act=id=>q(`[data-sk="${id}"]`)
 const sep='<span class="sk-sep"></span>'
 dialog.innerHTML=`<div class="sk-head">
  <div class="brand"><img src="mark35.png" alt=""><strong>eksen</strong></div>
  <b>${standalone&&plane?.id?'Yüzde eskiz':'Eskiz'}</b><span class="sk-plane"></span>
  <div class="sk-camera" role="group" aria-label="Eskiz görünüşü" hidden>
   ${button('bodySketch','cube','3B görünüm','Katıyı eğik açıdan göster')}
   ${button('frontSketch','plane','Dik bak','Yüze dik bak (N)')}
  </div>
  <div class="sk-actions" role="group" aria-label="Eskiz işlemleri">
   ${button('apply','check',standalone?'Eskizi bitir':'Uygula',standalone?'Eskizi bitir (Ctrl+Enter)':'Eskizi uygula (Ctrl+Enter)','primary')}
   ${button('cancel','close','Vazgeç','Vazgeç (Esc)')}
  </div></div>
  <div class="sk-bar">
   ${button('polygon','polygon','Çizgi<kbd>L</kbd>',standalone?'Çizgi veya çizgi zinciri (L)':'Kapalı çizgi profili (L)')}
   ${button('rect','rect','Dikdörtgen<kbd>R</kbd>','Köşeden dikdörtgen (R)')}
   ${button('center','center','Merkezden','Merkezden dikdörtgen (Shift+R)')}
   ${button('circle','circle','Daire<kbd>C</kbd>','Daire (C)')}
   ${button('ellipse','ellipse','','Elips','sk-icon')}
   ${button('slot','slot','','Düz kanal','sk-icon')}
   ${button('regular','regular','','Düzgün çokgen','sk-icon')}
   ${button('more','down','Diğer','Üç noktalı araçlar ve orta çizgi (G)')}
   ${button('pick','pickLoops','','Profil seçimi (V)','sk-icon')}
   ${button('powerTrim','trim','','Kırp, uzat, köşe oluştur veya birleştir (T)','sk-icon')}
   ${button('modify','transform','Düzenle','Taşı, döndür, aynala veya yüz çevrimini aktar')}
   ${sep}${button('dimension','measure','Ölçü<kbd>D</kbd>','Akıllı ölçü · Bir veya iki öğe seç ve ölçüyü yerleştir (D)')}
   ${sep}${button('undo','undo','','Geri al (Ctrl+Z)','sk-icon')}${button('redo','redo','','Yinele (Ctrl+Y)','sk-icon')}
   ${button('clear','trash','','Profili temizle','sk-icon')}
   <span class="sk-grow"></span>${button('example','samples','Örnek profil','Örnek profil çiz')}${sep}${button('fit','fit','','Sığdır (F)','sk-icon')}
  </div>
  <div class="sk-stage">
   <canvas tabindex="0" aria-label="Eskiz düzlemi"></canvas>
   <div class="sk-more" hidden>
    ${Object.entries(buildTools).map(([name,[title]])=>button(name,({oriented:'rect',orientedCenter:'center',circle3:'circle',midSlot:'slot',endSlot:'slot',midline:'line',centerSlot:'arc',slot3:'arc'})[name]||'polygon',title)).join('')}
    <div class="sk-subtitle">Profil yayları</div>
    ${Object.entries(chainLabels).map(([id,label])=>button(id,'arc',label)).join('')}
    <div class="sk-subtitle">Yardımcı geometri</div>
    ${button('guide-point','point','Nokta')}${button('guide-line','guide','Yardımcı çizgi')}${button('guide-center','axis','Merkez çizgisi')}
    ${button('guide-clear','trash','Yardımcıları temizle')}
   </div>
   <div class="sk-grid">${button('snap','grid','Yakalama','Izgaraya yakala','active')}
    <select aria-label="Yakalama aralığı">${[.1,.5,1,2,5,10].map(n=>`<option value="${n}"${n===1?' selected':''}>${pretty(n)} mm</option>`).join('')}</select>
    ${button('smart29','sliders','Akıllı','Yön, hizalama ve eş çap yakala · Ctrl ile geçici olarak bırak','active')}
    ${button('geo','point','Geometri','Orijin, merkez, kenar ortası ve yardımcı noktalara yakala')}
    ${mesh?button('ref','eye','','Parça kenarları','active'):''}
    ${vertices.size?button('vertices','point','Köşe','Yüz köşelerine yakala','active'):''}
   </div>
   <div class="sk-pickbar" hidden>
    <select aria-label="Seçim biçimi" data-prop="pickForm"><option value="box">Pencere</option><option value="lasso">Kement</option></select>
    <select aria-label="Profil filtresi" data-prop="pickFilter"><optgroup label="Profiller"><option value="all">Tümü</option><option value="holes">İç profiller</option><option value="circle">Daire</option><option value="polygon">Çokgen</option><option value="ellipse">Elips</option><option value="slot">Kanal</option></optgroup>
    <optgroup label="Tekil öğeler"><option value="edges">Kenarlar</option><option value="line">Doğrular</option><option value="arc">Yaylar</option><option value="node">Köşe ve merkezler</option><option value="guide">Yardımcılar</option></optgroup></select>
    <span class="sk-npicked"></span>
    ${button('pickInvert','undo','Tersini seç')}${button('pickBlock','cube','Blok')}${button('pickTransform','transform','Dönüştür')}${button('pickDone','close','','Seçimden çık')}
   </div>
   <div class="sk-cut" hidden>
    <select aria-label="Kırpma yöntemi" data-prop="trimMode">
     <option value="nearest">Sürükleyerek kırp</option><option value="inner">İç kısmı kırp</option><option value="outer">Dış kısmı kırp</option>
     <option value="extend">Kesişime uzat</option><option value="corner">Köşe oluştur</option>
     <option value="adjust">Profil ucunu hizala</option><option value="chain">Çizgileri kapalı profile dönüştür</option>${standalone?'<option value="chainOpen">Çizgileri açık profile dönüştür</option>':''}
    </select>${button('cutDone','check','Bitir')}
   </div>
   <div class="sk-dimension" role="group" aria-label="Ölçü düzenle" hidden>
    <label for="sk-size"></label>
    <div><div class="num"><input type="number" id="sk-size" min="0.000001" step="any"><span>mm</span></div>
     ${button('setdim','check','','Ölçüyü uygula (Enter)')}
     ${button('canceldim','close','','Ölçüyü iptal et (Esc)')}
    </div>
    ${button('trim','trim','Bu kenarı kırp','Bu kenarı kaldır ve profili aç')}
    <div class="sk-split"><input type="number" value="2" min="2" max="128" step="1" aria-label="Eşit parça sayısı" data-prop="splitCount">
     ${button('split','line','Eşit böl','Kenarı eşit uzunluklara böl')}
    </div>
    <div class="sk-edge" hidden>
     <div class="sk-divide"><input type="number" aria-label="Başlangıçtan mesafe" data-prop="breakAt" step="any">${button('breakAt','line','mm’de böl')}</div>
     <label>Kenarı düzenle</label>
     <select data-prop="edgeOp"><option value="sag">Yay yüksekliği (± mm)</option><option value="arcRadius">Yay yarıçapı (± mm)</option><option value="arcLength">Yay uzunluğu (± mm)</option><option value="center">Merkez yayı · ofset (± mm)</option><option value="third">Üç nokta yayı</option><option value="tangent">Önceki kenara teğet yay</option><option value="straight">Düz çizgiye dönüştür</option><option value="extend">Uzunluğu değiştir (± mm)</option></select>
     <div class="sk-values"><input type="number" step="any" data-prop="arcA" aria-label="Yükseklik veya X"><input type="number" step="any" data-prop="arcB" aria-label="Y" hidden></div>
     <p class="sk-explain"></p>
     ${button('edgeApply','arc','Kenar değişikliğini uygula','Profili güncelle','secondary')}
    </div>
   </div>
   <div class="sk-modify" hidden>
    <h3>Profili düzenle ${button('closemodify','close','','Düzenlemeyi kapat')}</h3>
    <div class="sk-row">${button('mirrorX','mirror','X’e aynala','X eksenine göre aynala','secondary')}${button('mirrorY','mirror','Y’ye aynala','İkinci eksene göre aynala','secondary')}</div>
    <div class="fields">${field('dx','X öteleme',0)}${field('dy','Y öteleme',0)}
     ${field('turn','Döndür',0,'°')}
     <label class="field">Dönme merkezi<select data-prop="pivot"><option value="center">Profil</option><option value="origin">Orijin</option><option value="custom">Özel</option></select></label>
    </div>
    <div class="fields" data-custom hidden>${field('pivotX','Merkez X',0)}${field('pivotY','Merkez Y',0)}</div>
    <div class="fields">
     ${field('scale','Ölçek',1,'×')}
     <label class="field">Kapsam<select data-prop="scope"><option value="active">Etkin</option><option value="selected" disabled>Seçim</option><option value="all">Tümü</option><option value="copy">İç kopya</option></select></label>
    </div>
    ${button('transform','transform','Dönüşümü uygula','Ölçekle, döndür ve taşı','secondary')}
    <details class="sk-check10"><summary>Boşluk ve çakışma denetimi</summary>
     <p>Yardımcı çizgilerin serbest uçlarını ve üst üste binen kenarları bul. Birleştirme iki ucu orta noktaya taşır.</p>
     ${field('checkTol','Boşluk eşiği',.1)}
     ${button('check10','measure','Tara','Yardımcıları ve profil kenarlarını tara','secondary')}
     <div class="sk-findings" aria-live="polite"></div>
    </details>
    <details class="sk-explode"><summary>Yaylara ve doğrulara ayır</summary>
     <p>Etkin şekli kapalı profilde tek tek düzenlenebilir gerçek yaylara ve doğrulara dönüştür.</p>
     ${field('partCount','Dairede eşit parça',4,'')}
     ${button('explode10','arc','Öğeleri ayır','Daire, kanal veya yuvarlatılmış köşeleri dönüştür','secondary')}
    </details>
    <details class="sk-stations"><summary>Eşit aralıklı noktalar</summary>
     <p>Etkin yol boyunca yakalanabilir yardımcı noktalar ekle. Noktalar profilden bağımsızdır. Elips üzerinde aralıklar yaklaşık hesaplanır.</p>
     <div class="fields">${field('stationsCount','Bölüm sayısı',6,'')}${field('stationsStart','Başlangıç',0)}</div>
     ${button('stations10','point','Noktaları yerleştir','Toplam yol uzunluğunu eşit böl','secondary')}
    </details>
    <details class="sk-mirror"><summary>Özel eksene aynala</summary>
     <label class="field">Eksen<select data-prop="mirrorAxis"></select></label>
     <div class="fields" data-axis>${field('axisX','Eksen X',0)}${field('axisY','Eksen Y',0)}${field('axisAngle','X ile açı',45,'°')}</div>
     ${button('mirrorLine','mirror','Aynala','Yukarıdaki kapsamı kullan','secondary')}
    </details>
    <details class="sk-stretch"><summary>Esnet</summary>
     <div class="fields"><label class="field">Hareketli taraf<select data-prop="stretchDir"><option value="0+">Sağ</option><option value="0-">Sol</option><option value="1+">Üst</option><option value="1-">Alt</option></select></label>
     ${field('stretchAt','Sınır',0)}${field('stretchX','X öteleme',5)}${field('stretchY','Y öteleme',0)}</div>
     <label class="check"><input type="checkbox" data-prop="stretchAll" checked> Tüm profiller</label>
     ${button('stretch','transform','Köşeleri esnet','Sınırı geçen köşeler ve şekil merkezleri taşınır','secondary')}
    </details>
    <details class="sk-offset"><summary>Ofset</summary>
     ${field('offset','Dışa + / içe −',-2)}
     <label class="check"><input type="checkbox" data-prop="offsetCopy"> İç profil olarak ekle</label>
     ${button('offset','rect','Ofset uygula','Daire, kanal ve köşe radyüslü veya düz çokgen','secondary')}
    </details>
    <details class="sk-corner"><summary>Köşe radyüsü ve pah</summary>
     <div class="fields"><label class="field">Köşe<select data-prop="vertex"></select></label>${field('cornerSize','Ölçü',2)}</div>
     <label class="check"><input type="checkbox" data-prop="dual"> İkinci pah mesafesi</label>
     <div data-dual hidden>${field('otherSize','Sonraki kenar',3)}</div>
     <div class="sk-row">${button('fillet','fillet','Radyüs','Sıfır ile kaldır','secondary')}${button('chamfer','chamfer','Pah','İki kenarda eşit mesafe','secondary')}</div>
    </details>
    <details class="sk-array"><summary>İç profil dizisi</summary>
     <div class="fields">
      ${field('copies','Toplam adet',3,'')}
      ${field('arrayAngle','Açı adımı',90,'°')}
      ${field('arrayDX','X adımı',15)}${field('arrayDY','Y adımı',0)}
     </div>
     <label class="check"><input type="checkbox" data-prop="grid2"> İkinci doğrultu</label>
     <div class="fields" data-grid hidden>${field('rows','Satır sayısı',2,'')}${field('rowX','Satır ΔX',0)}${field('rowY','Satır ΔY',15)}</div>
     <label class="check"><input type="checkbox" data-prop="polar"> Dairesel dizi ayarları</label>
     <div data-polar hidden><div class="fields">${field('arrayX','Merkez X',0)}${field('arrayY','Merkez Y',0)}</div>
      <label class="check"><input type="checkbox" data-prop="equal"> Tam tur eşit aralık</label>
      <label class="check"><input type="checkbox" data-prop="fixed"> Profil yönünü koru</label>
     </div>
     <label class="field">Atlanacak sıra numaraları<input data-prop="skip" placeholder="3, 5" autocomplete="off"></label>
     <div class="sk-row">${button('linear','copy','Doğrusal','X ve Y adımlarıyla çoğalt','secondary')}${button('circular','pattern','Dairesel','Orijin etrafında çoğalt','secondary')}</div>
    </details>
    <details class="sk-block"><summary>Eskiz blokları</summary>
     <label class="field">Blok<select data-prop="blockId"></select></label>
     <div data-blockedit>
      <label class="field">Ad<input type="text" maxlength="48" autocomplete="off" data-prop="blockName"></label>
      <div class="sk-members"></div>
      <div class="fields">${field('blockX','Referans X',0)}${field('blockY','Referans Y',0)}</div>
      <div class="sk-row">${button('blockSet','check','Kaydet','Ad, referans ve üye profilleri güncelle','secondary')}${button('blockBreak','close','Çöz','Profilleri bağımsız yap','secondary')}</div>
      ${button('blockSave','save','Blok dosyası indir','Seçili profilleri .ekblok dosyasına aktar','secondary')}
     </div>
     <h4>Yerleştirme</h4>
     <div class="fields">${field('placeX','Hedef X',0)}${field('placeY','Hedef Y',0)}
      ${field('placeAngle','Ek açı',0,'°')}${field('placeScale','Ölçek',1,'×')}</div>
     <div class="sk-row" data-placement>${button('blockMove','transform','Taşı','Bloku dönüştür','secondary')}${button('blockCopy','copy','Kopyala','Bağımsız kopya ekle','secondary')}</div>
     ${button('blockFile','open','Dosyadan ekle','Bloku verilen hedefe yerleştir','secondary')}
     <input type="file" data-prop="blockFile" aria-label="Blok dosyası" accept=".ekblok" hidden>
     <p>Kapalı profiller gruplanır. Blok dosyasına ilişkiler ve yardımcı çizgiler kaydedilmez.</p>
    </details>
    <details class="sk-image"><summary>Eskiz resmi</summary>
     <input type="file" data-prop="picture" aria-label="Eskiz resmi" accept="image/png,image/jpeg,image/webp">
     <div class="fields">${field('pictureX','Merkez X',0)}${field('pictureY','Merkez Y',0)}
      ${field('pictureSize','Genişlik',120)}${field('pictureTurn','Açı',0,'°')}</div>
     <label class="field">Görünürlük<input type="range" data-prop="pictureAlpha" min="0" max="100" value="45"></label>
     <p>Resim sadece bu eskiz penceresinde görünür.</p>
     ${button('pictureRemove','trash','Resmi kaldır','Resmi kaldır','secondary')}
    </details>
    <details class="sk-guides"><summary>Yardımcı öğeleri düzenle</summary>
     <label class="field">Öğe<select data-prop="guideId"></select></label>
     <div class="fields">${field('guideX','Başlangıç X',0)}${field('guideY','Başlangıç Y',0)}
      ${field('guideX2','Bitiş X',0)}${field('guideY2','Bitiş Y',0)}</div>
     <div class="sk-row">${button('guideEdit','check','Güncelle','Seçili yardımcı öğeyi taşı','secondary')}${button('guideRemove','trash','Sil','Öğeyi sil','secondary')}</div>
     <div class="fields" data-guide-split>${field('guideCount','Bölüm sayısı',2,'')}${field('guideBreak','Mesafe',5)}</div>
     <div class="sk-row" data-guide-split>${button('divideGuide','line','Eşit böl')}${button('breakGuide','line','mm’de böl')}</div>
    </details>
    ${loops.length?`<label class="field">Yüzden profil al<select data-prop="loop">${loops.map((loop,i)=>`<option value="${i}">Çevrim ${i+1}</option>`).join('')}</select></label>
    ${button('convert','copy','Çevrimi aktar','Seçilen çevrimi profil olarak al','secondary')}
    ${loops.length>1?button('convertAll','copy','Yüzün tamamını aktar','Delikler dahil bütün profilleri değiştir','secondary'):''}`:''}
   </div>
   <div class="sk-live29" hidden><label for="live29"></label><input id="live29" type="text" autocomplete="off" maxlength="32" spellcheck="false"><span>mm · Enter</span></div>
   <div role="alert" class="sk-alert"></div><div class="sk-hint">${icon('point')}<span></span></div>
  </div>
  <aside class="sk-side">
   <h2>${icon(standalone?'sketch':'sliders')} ${standalone?'Eskiz özellikleri':'İşlem'}</h2>
   <section class="pane sk-op"></section>
   <section class="sk-profiles">
    <select aria-label="Etkin profil" data-prop="contour"></select>
    ${button('newloop','plus',faceProfiles?'Profil ekle':'İç profil',faceProfiles?'Bu yüze profil ekle (H)':'İç profil ekle (H)','secondary')}
    ${button('deleteloop','trash','','Etkin profili sil')}
   </section>
   <section class="pane sk-geom"></section>
   <label class="sk-lock29" hidden><input type="checkbox" id="lock29"><span></span></label>
   <section class="footblock sk-meta"></section>
  </aside>
  <div class="sk-footer"><span class="sk-status"></span><span class="sk-footnote">Orta / sağ tuş · Kaydır &nbsp; &nbsp; Tekerlek · Yakınlaştır &nbsp; &nbsp; Shift · Yatay / dikey &nbsp; &nbsp; Esc · Aracı bırak</span><span class="sk-pos"></span></div>`
 const canvas=q('canvas'),ctx=canvas.getContext('2d')
 if(standalone)act('apply').setAttribute('aria-label','Eskizi bitir')
 const inPlace=allowBoolean&&plane&&mesh?.faces?.length&&window.FaceSketch
 const solid=inPlace?window.FaceSketch.mount({dialog,canvas,mesh,model:solidModel,plane,face,camera,viewer}):null
 const restoreView=solid?window.FaceSketch.bookmark(viewer,camera??undefined):null
 let overview=null,overviewButton=null
 if(solid){
  if(!standalone)q('.sk-head b').textContent='Yüzde eskiz'
  q('.sk-footnote').textContent='Orta tuş · Döndür      Sağ tuş · Kaydır      Tekerlek · Yakınlaştır      N · Dik bak'
  const ref=act('ref')
  ref.title='Yüz vurgusu ve köşe yakalama';ref.setAttribute('aria-label',ref.title)
 }
 // Keep the existing features visible while a face sketch is active.
 // This is a read-only list. Actions stay in the live model tree behind the dialog.
 if(solid){
  const left=document.createElement('aside')
  left.className='sk-history'
  left.innerHTML='<h2>'+icon('tree')+'Model ağacı</h2><strong></strong><div class="sk-historyItems"></div><div class="sk-active">'+icon('sketch')+'<span></span></div>'
  left.querySelector('strong').textContent=document.getElementById('projectName')?.textContent||'Parça'
  const rows=left.querySelector('.sk-historyItems')
  for(const node of document.querySelectorAll('#left .node[data-id]')){
   const row=document.createElement('div')
   row.append(iconElement(node.querySelector('i[data-i]')?.dataset.i||'box'))
   for(const tag of ['span','small']){
    const el=document.createElement(tag)
    el.textContent=node.querySelector(tag==='span'?'.el':tag)?.textContent||''
    row.append(el)
   }
   rows.append(row)
  }
  function iconElement(name){
   const el=document.createElement('span');el.innerHTML=icon(name);return el.firstElementChild
  }
  q('.sk-stage').before(left)
  // Put the second view in the side rail, outside the drawing canvas.
  overviewButton=document.createElement('button')
  overviewButton.type='button'
  overviewButton.className='sk-overview'
  overviewButton.innerHTML='<span>'+icon('cube')+'<b></b>'+icon('fit')+'</span><canvas aria-hidden="true"></canvas>'
  q('.sk-footer').before(overviewButton)
  overview=solid.overview(overviewButton.querySelector('canvas'))
  overviewButton.onclick=()=>act(solid.front?'bodySketch':'frontSketch').click()
  left.querySelector('.sk-active span').textContent=plane.id?'Eskiz  ·  Yüz '+plane.id:'Eskiz  ·  Düzlem'
  act('cancel').lastChild.textContent='İptal'
  q('.sk-grid').classList.add('sk-snapbar')
 }
 const toDisplay=p=>solid?.map?.project(p)||p
 const fromDisplay=p=>solid?.map?.inverse(p)||p
 const undo=[],redo=[]
 let mode='polygon',pts=[],closed=false,idx=-1,snap=true,reference=!!mesh,mouse=null,drag=null
 let centered=false,paused=false,measuring=false,hover=-1,editing=-1
 let vertexSnap=true,snapped=null,snapName='Köşe'
 let guides=cp(cfg.guides||[]),guideTool='',guideBase=null,geoSnap=!!solid||!!guides.length
 const original=cp(cfg)
 act('geo').classList.toggle('active',geoSnap)
 let tilt=0,sides=6,bulges=[],chainTool="",chainPick=null
 let blocks=cp(cfg.blocks||[])
 let contours=[cfg.profile,...(cfg.innerProfiles||[])],current=0,radii=[]
 // A tool without a first pick is only a proposal. Never infer a new shape
 // from the initial numbers displayed by the properties panel.
 let pendingFrom=-1,numericEdited=false
 const modify=q('.sk-modify'),more=q('.sk-more'),picker=q('[data-prop="contour"]')
 for(const el of modify.querySelectorAll('input'))el.required=false
 const smart29=window.Smart29,liveBox=q('.sk-live29'),liveInput=q('#live29'),lock29=q('#lock29')
 let smartOn=!!smart29,guide29=null,aim29=null
 const canType29=()=>smart29&&!closed&&!paused&&!measuring&&!chainTool&&!guideTool&&!cutting&&!selecting&&editing<0&&pts.length&&['rect','circle','polygon'].includes(mode)
 function dismiss29(){
  liveBox.hidden=true;aim29=null;alert();canvas.focus()
 }
 function start29(k){
  const a=pts.at(-1)
  aim29=mouse?.slice()||a.slice()
  const [x,y]=toDisplay(screen(aim29))
  q('.sk-live29 label').textContent=mode==='rect'?'En × boy':mode==='circle'?'Çap':'Uzunluk'
  liveInput.value=k;liveBox.hidden=false
  liveBox.style.left=clamp(x+16,6,Math.max(6,W-liveBox.offsetWidth-8))+'px'
  liveBox.style.top=clamp(y+22,60,Math.max(60,H-liveBox.offsetHeight-8))+'px'
  liveInput.focus()
 }
 function enter29(){
  const p=smart29.size(mode,pts.at(-1),aim29,centered,liveInput.value)
  if(!p||!valid(p)){alert(mode==='rect'?'En ve boyu 80x40 biçiminde gir.':'Geçerli bir uzunluk gir.');liveInput.select();return false}
  dismiss29();mouse=null;snapped=guide29=null;addPoint(p)
  if(pts.some(t=>{const [x,y]=toDisplay(screen(t));return x<8||y<36||x>W-12||y>H-8}))fit()
  return true
 }
 function detected29(){
  if(!smartOn||!standalone||!closed||cfg.relations?.length||contours.length>1||cfg.open||cfg.regions||cfg.thin)return []
  return smart29.axes(profile())
 }
 const dim=q('.sk-dimension'),size=q('#sk-size'),labels=[]
 const dims34=window.SketchDim34,chosen34=[],placed34=[]
 let boxes34=[],radiusEdit34=null,pairedEdit42=null
 let saved42=cfg.relations?.length?{rows:cp(cfg.relations),profiles:cp(contours)}:null
 // Never reattach constraints to a reordered set of contours. Explicitly
 // appended contours leave the existing native geometry indices unchanged.
 const comparable42=p=>p?.type==='circle'?{type:'circle',x:p.x,y:p.y,r:p.r}:
  p?.points?{type:p.type,points:p.points,bulges:p.bulges||[],radii:p.radii||[],r:p.r||0}:p
 function compatible42(all){
  return !saved42||saved42.profiles.every((p,i)=>JSON.stringify(comparable42(p))===JSON.stringify(comparable42(all[i])))
 }
 function pair42(box){
  if(!closed||cfg.open||cfg.regions||cfg.taper||blocks.length)return
  return dims34?.paired42?.(profiles(),box.first,box.second,box.kind)
 }
 function editPair42(box,pos){
  const d=pair42(box)
  if(!d)return alert('Referans ölçüsü · Kapalı düz profilde iki köşe, daire merkezi veya eksene paralel kenar seç.')
  if(!compatible42(profiles()))return alert('Mevcut ilişkilere bağlı geometri değişti. Önce değişiklikleri kaydet veya geri al.')
  pairedEdit42=d;editing=0;hover=-1;mouse=null;alert()
  dim.querySelector('label').textContent=({DX:'X mesafesi',DY:'Y mesafesi',Length:'Mesafe'})[d.t]+' · İlk referans sabit'
  act('trim').hidden=q('.sk-split').hidden=q('.sk-edge').hidden=true
  size.value=round(Math.abs(d.v))
  showDim42(pos)
 }
 function showDim42(pos){
  dim.hidden=false
  pos=toDisplay(pos)
  dim.style.left=clamp(pos[0]-dim.offsetWidth/2,8,W-dim.offsetWidth-8)+'px'
  dim.style.top=clamp(pos[1]+18+dim.offsetHeight>H?pos[1]-dim.offsetHeight-18:pos[1]+18,8,H-dim.offsetHeight-8)+'px'
  size.focus();size.select();meta()
 }
 const faceItems34=plane&&dims34?dims34.references(mesh?.edges||[],mesh?.measure34?.edges,project,p=>dot(delta(p),plane.normal)):[]
 const project34=p=>toDisplay(screen(p))
 const label34=([x,y])=>boxes34.findLast(b=>Math.abs(x-b.x)<=b.w/2&&Math.abs(y-b.y)<=11)
 function items34(){
  const all=profiles()
  if(!closed&&mode==='polygon'&&pts.length)all[current]={...profile(),open:true}
  const items=dims34.entities(all,arcInfo,guides,smoothInfo)
  return reference?items.concat(faceItems34):items
 }
 function hint34(){
  if(!dims34)return 'Ölçüyü değiştirmek için bir kenar veya daire seç'
  if(chosen34.length===2)return 'Ölçüyü yerleştir · Esc ile son seçimi kaldır'
  if(chosen34.length===1){
   if(items34().find(e=>e.id===chosen34[0])?.kind==='point')return 'İkinci noktayı, merkezi veya doğruyu seç'
   return 'İkinci öğeyi seç veya boşluğa tıklayıp ölçüyü yerleştir'
  }
  return placed34.length?'Mesafeyi değiştirmek için etikete tıkla · Del son etiketi gizler · Esc ile çık':
   'Akıllı ölçü · Kenar, daire, yay, merkez veya köşe seç'
 }
 function select34(pos){
  alert()
  const cursor=coords(...pos),pixel=toDisplay(pos),items=items34()
  const hit=dims34.pick(items,cursor,project34)
  const box=label34(pixel)
  if(!chosen34.length&&box){
   const {first,second}=box
   if(second)return editPair42(box,pos)
   if(first.reference)return alert('Referans ölçüsü · Değeri değiştirmek için profili düzenle.')
   if(first.loop!==current){
    if(!closed)return alert('Diğer profili düzenlemek için etkin profili tamamla.')
    contours[current]=profile();current=first.loop;setProfile(contours[current]);measuring=true;update()
   }
   return editDimension(first.index,pos,first.kind==='arc'?first:null)
  }
  if(chosen34.length<2&&hit&&!chosen34.includes(hit.id)){
   chosen34.push(hit.id)
  }else if(chosen34.length){
   const [first,second]=chosen34.map(id=>items.find(e=>e.id===id))
   const result=dims34.measure(first,second,cursor)
   if(!result)return alert('Bir nokta daha veya bir doğru seç.')
   const prior=placed34.find(item=>item.ids.join()===chosen34.join()&&item.kind===result.kind)
   if(prior)prior.anchor=cursor
   else placed34.push({ids:chosen34.slice(),anchor:cursor,kind:result.kind})
   chosen34.length=0
  }else{
   if(curved(mode)){
    const index=pickDimension(pos)
    if(index>=0)return editDimension(index,pos)
   }
   return alert('Bir kenara, noktaya veya daireye tıkla.')
  }
  mouse=chosen34.length?cursor:null;meta()
 }
 let scale=5,cx=0,cy=0,W=0,H=0,D=1,busy=false,rid=0,manualFrame=false
 let queuePoint=[0,0],picture=null,imageRequest=0
 async function readPicture(input){
  const file=input.files[0],stamp=++imageRequest
  if(!file)return
  if(file.size>10*1024*1024||!['image/png','image/jpeg','image/webp'].includes(file.type)){
   input.value='';alert('En fazla 10 MB PNG, JPEG veya WebP dosyası seç.');return
  }
  try{
   const bitmap=await createImageBitmap(file)
   if(stamp!==imageRequest||!dialog.isConnected){bitmap.close();return}
   if(bitmap.width*bitmap.height>32e6){bitmap.close();throw Error()}
   picture?.close();picture=bitmap;redraw()
  }catch(e){alert('Resim okunamadı. En fazla 32 megapiksel kullan.');input.value=''}
 }
 function guideForm(){
  const item=guides[Number(modifyField('guideId').value)]
  if(!item)return
  const [a,b]=item.points
  qa('[data-guide-split]').forEach(el=>el.hidden=!b)
  if(b)modifyField('guideBreak').value=round(dist(a,b)/2)
  ;['guideX','guideY','guideX2','guideY2'].forEach((k,i)=>{
   const field=modifyField(k)
   field.value=(i<2?a:b||[0,0])[i%2]
   field.closest('label').hidden=i>1&&!b
  })
 }
 function splitGuide(equal){
  const i=+modifyField('guideId').value,g=guides[i]
  if(!g||g.points.length!==2)return
  const [a,b]=g.points,d=dist(a,b)
  const n=equal?modifyField('guideCount').valueAsNumber:2
  const t=equal?1/n:modifyField('guideBreak').valueAsNumber/d
  if(!Number.isInteger(n)||n<2||guides.length+n-1>64||!(t>0&&t<1))return alert('Ölçüyü ve adedi kontrol et. En fazla 64 yardımcı öğe olabilir.')
  const nodes=[a,...Array.from({length:n-1},(_,k)=>lerp(a,b,(k+1)*t)),b]
  const segments=nodes.slice(1).map((v,k)=>({kind:g.kind,points:[[...nodes[k]],[...v]]}))
  if(segments.some(s=>dist(...s.points)<.01))return alert('Her parça en az 0,01 mm olmalı.')
  remember();guides.splice(i,1,...segments);toggleModify(false);meta()
 }
 function editGuide(remove){
  const i=Number(modifyField('guideId').value),guide=guides[i]
  if(!guide)return
  const at=s=>['guideX','guideY'].map(k=>round(modifyField(k+s).valueAsNumber))
  const points=guide.kind==='point'?[at('')]:[at(''),at('2')]
  if(!remove&&(!points.every(valid)||points.length>1&&dist(...points)<.01))return alert('İki ayrı uç seç. Koordinatlar ±2000 mm arasında olmalı.')
  remember()
  if(remove)guides.splice(i,1);else guide.points=points
  toggleModify(false);meta()
 }
 const second=()=>plane||cfg.kind==='extrude'?'Y':'Z'
 const alert=s=>{q('.sk-alert').textContent=s||''}
 const cursor=p=>{q('.sk-pos').textContent=`X  ${pretty(p[0])}    ${second()}  ${pretty(p[1])}  mm`}
 const coords=(x,y)=>[(x-W/2)/scale+cx,(H/2-y)/scale+cy]
 const screen=([x,y])=>[(x-cx)*scale+W/2,H/2-(y-cy)*scale]
 const handles=()=>curved(mode)&&closed?[pts[0],rotate(pts[1],tilt,pts[0])]:pts
 function profile(){
  if(curved(mode)&&pts.length===2){
   const [[x,y],[a,b]]=pts,rx=round(Math.abs(a-x)),ry=round(Math.abs(b-y))
   const base={type:mode,x,y,angle:tilt}
   return mode==='ellipse'?{...base,rx,ry}:{...base,w:round(rx*2),h:round(ry*2)}
  }
  if(mode==='circle'&&pts.length>=2)return {type:'circle',x:pts[0][0],y:pts[0][1],r:round(dist(...pts))}
  if(mode==='rect'&&pts.length>=2){
   const [[x,y],[a,b]]=pts
   return {type:'polygon',points:[[x,y],[a,y],[a,b],[x,b]],...(centered?{rectAnchor:'center'}:{})}
  }
  return {type:'polygon',points:cp(pts),...(bulges.some(Boolean)?{bulges:[...bulges]}:{}),...(radii.some(Boolean)?{radii:[...radii]}:{})}
 }
 function setProfile(p){
  centered=false;paused=false;measuring=false;hover=-1;chainTool="";chainPick=null
  bulges=p?.bulges?.slice()||[]
  radii=p?.radii?.slice()||(p?.points&&p.r?p.points.map(()=>p.r):[])
  mode=p?.type==='circle'||curved(p?.type)?p.type:'polygon'
  tilt=curved(mode)?degrees(p.angle||0):0
  if(curved(mode)){
   const [w,h]=curveSize(p)
   pts=[[p.x,p.y],[p.x+w/2,p.y+h/2]]
  }else if(mode==='circle')pts=[[p.x,p.y],[round(p.x+p.r),p.y]]
  else pts=cp(p?.points||[])
  if(!bulges.some(Boolean)&&!radii.some(Boolean)&&pts.length===4&&pts[0][1]===pts[1][1]&&pts[1][0]===pts[2][0]&&pts[2][1]===pts[3][1]&&pts[3][0]===pts[0][0]){
   mode='rect';pts=[pts[0],pts[2]];centered=p.rectAnchor==='center'
  }
  closed=pts.length>0;idx=-1;mouse=null
 }
 function snapShot(){return {saved42:cp(saved42),blocks:cp(blocks),bulges:[...bulges],guides:cp(guides),mode,pts:cp(pts),closed,idx,centered,tilt,sides,current,pendingFrom,contours:cp(contours),radii:[...radii],open:cfg.open,thin:cfg.thin}}
 function remember(before=snapShot()){
  chosenLoops.clear();undo.push(before)
  if(undo.length>80)undo.shift()
  redo.length=0;alert()
 }
 function jump(src,dst){
  if(!src.length)return
  if(!modify.hidden)toggleModify(false)
  if(selecting)selectionMode(false)
  chosenLoops.clear();dst.push(snapShot());cornerPick=probe=null;guideBase=null;guideTool="";chainTool="";chainPick=null
  ;({saved42,blocks,bulges,guides,mode,pts,closed,idx,centered,tilt,sides,current,pendingFrom,contours,radii,open:cfg.open,thin:cfg.thin}=src.pop())
  measuring=false;paused=false
  mouse=null;alert();update()
 }
 function redraw(){if(!rid)rid=requestAnimationFrame(draw)}
 function profiles(){return contours.map((p,i)=>i===current?closed?profile():null:p)}
 function ready(){
  if(cfg.open||buildTools[mode])return false
  for(const el of qa('.sk-geom input[required]')){
   if(!el.closest('[data-index="-1"]')&&!el.reportValidity())return false
  }
  if(mode==='polygon'&&pts.length>=3&&!closed)seal()
  if(mode!=='polygon'&&(numericEdited||closed)&&!numericShape(true))return false
  if(!closed){alert('Etkin profili tamamla veya sil.');return false}
  return true
 }
 function pendingLoop(){
  return pendingFrom>=0&&current===contours.length-1&&current>0&&!closed&&contours[current]==null
 }
 function discardPending(target=pendingFrom){
  // Retain guides and earlier contours even if the unfinished tool was changed.
  const sameGuides=state=>JSON.stringify(state.guides)===JSON.stringify(guides)
  while(undo.at(-1)?.pendingFrom===pendingFrom&&undo.at(-1).current===current&&sameGuides(undo.at(-1)))undo.pop()
  const before=undo.at(-1)
  if(before?.contours.length===current&&before.current===pendingFrom&&sameGuides(before))undo.pop()
  contours.pop();current=target;pendingFrom=-1
  setProfile(contours[current]);queuePoint=[0,0];alert();update();canvas.focus()
 }
 function switchLoop(i){
  if(i===current)return
  if(pendingLoop()&&!pts.length&&!numericEdited&&!chainTool)return discardPending(i)
  if(chainTool||!ready()){picker.value=current;return}
  contours[current]=profile()
  current=i;setProfile(contours[i]);alert();update();canvas.focus()
 }
 function newLoop(tool='circle',center=false){
  if(chainTool)return alert('Önce yayı tamamla veya Esc ile yayı bırak.')
  if(contours.length>=25)return alert('Bir eskizde en fazla 25 profil olabilir.')
  if(!ready())return
  remember();contours[current]=profile()
  pendingFrom=current;current=contours.length;contours.push(null)
  setProfile(null);mode=tool;centered=center
  queuePoint=[0,0];update();canvas.focus()
 }
 function selectShape(tool,center=false){
  if(closed)return newLoop(tool,center)
  if(tool===mode&&center===centered){
   paused=false;measuring=false;alert();meta();canvas.focus();return
  }
  if(pts.length||numericEdited){
   alert('Önce açık profili tamamla veya Profili temizle ile kaldır.')
   return
  }
  reset(tool,center);canvas.focus()
 }
 function deleteLoop(){
  if(!current)return
  if(pendingLoop())return discardPending()
  remember()
  blocks=blocks.map(b=>({...b,members:b.members.filter(i=>i!==current).map(i=>i>current?i-1:i)})).filter(b=>b.members.length)
  contours.splice(current,1);current=0;setProfile(contours[0]);update();canvas.focus()
 }
 function contourPanel(){
  const list=profiles(),names={polygon:'Çokgen',ellipse:'Elips',slot:'Kanal',circle:'Daire'}
  picker.innerHTML=list.map((p,i)=>`<option value="${i}">${faceProfiles?'Profil '+(i+1):i?'İç '+i:'Dış'} · ${p?names[p.type]:'Çizim'}</option>`).join('')
  picker.value=current;picker.disabled=contours.length===1
  act('deleteloop').disabled=current===0
  act('newloop').disabled=!!cfg.open||contours.length>=25||!closed&&!(mode==='polygon'&&pts.length>=3)&&!numericEdited
 }
 function fit(){
  manualFrame=false
  const arr=plane?[...handles()]:[...handles(),[0,0]]
  guides.forEach(g=>arr.push(...g.points))
  for(const p of profiles())p?.bulges?.forEach((v,i)=>{
   const a=arcInfo(p.points[i],p.points[(i+1)%p.points.length],v)
   if(a)for(let j=0;j<=24;j++)arr.push(a.at(j/24))
  })
  contours.forEach((p,i)=>{
   if(!p||i===current)return
   if(p.points)arr.push(...p.points)
   else{
    const [w,h]=p.type==='circle'?[2*p.r,2*p.r]:curveSize(p)
    for(const dx of [-w/2,w/2])for(const dy of [-h/2,h/2])arr.push(rotate([p.x+dx,p.y+dy],p.angle||0,[p.x,p.y]))
   }
  })
  if(mode==='circle'&&closed){
   const {x,y,r}=profile()
   arr.push([x-r,y-r],[x+r,y+r])
  }
  if(curved(mode)&&closed){
   const [w,h]=curveSize(profile()),[x,y]=pts[0]
   for(const i of [-1,1])for(const j of [-1,1])arr.push(rotate([x+i*w/2,y+j*h/2],tilt,[x,y]))
  }
  if(solid){
   const fitted=solid.fit(arr,cfg.z)
   if(fitted){({cx,cy,scale}=fitted);redraw();return}
  }
  if(reference){
   if(plane){for(const path of loops.length?loops:edges)for(const p of path)arr.push(p)}
   else for(const path of mesh.edges||[])for(const p of path)arr.push(project(p))
  }
  let [a,c]=arr[0]||[0,0],b=a,d=c
  for(const [x,y] of arr){a=Math.min(a,x);b=Math.max(b,x);c=Math.min(c,y);d=Math.max(d,y)}
  cx=(a+b)/2;cy=(c+d)/2
  scale=arr.length>1?clamp(Math.min(.72*W/Math.max(1,b-a),.68*H/Math.max(1,d-c)),.01,350):Math.min(W/180,H/128)
  redraw()
 }
 function resize(){
  const width=canvas.clientWidth,height=canvas.clientHeight
  const refit=solid&&W&&H&&!manualFrame&&!drag&&(W!==width||H!==height)
  W=width;H=height;D=Math.min(2,window.devicePixelRatio||1)
  canvas.width=Math.round(W*D);canvas.height=Math.round(H*D)
  if(refit&&W&&H)fit();else redraw()
 }
 function axisList(){
  const picker=q('[data-prop="axis"]')
  if(!picker)return
  const choices=guides.map((g,i)=>g.points.length===2?`<option value="guide${i}">${g.kind==='center'?'Merkez çizgisi':'Yardımcı çizgi'} ${i+1} · Uçları al</option>`:'').join('')
  if(picker.dataset.choices===choices)return
  picker.dataset.choices=choices
  picker.querySelectorAll('[value^="guide"]').forEach(e=>e.remove())
  picker.insertAdjacentHTML('beforeend',choices)
 }
 function refreshApply(){
  if(standalone){act('apply').innerHTML=icon('check')+'Eskizi bitir';return}
  if(!solid){act('apply').innerHTML=icon('check')+'Uygula';return}
  const text=cfg.mode==='add'?'Gövdeye ekle':'Gövdeyi kes'
  act('apply').innerHTML=icon('check')+text
  act('apply').setAttribute('aria-label',text)
  act('apply').title=text+' (Ctrl+Enter)'
  dialog.dataset.operation=cfg.mode
 }
 function settings(){
  const rot=cfg.kind==='revolve'
  const through=!rot&&cfg.mode==='cut'&&cfg.end==='through',mid=!rot&&cfg.end==='mid'
  const extraEnd=({face:'Yüze kadar',offset:'Yüzden ofset',next:'Sonraki yüz',both:'İki yönde tümü',two:'İki mesafe'})[cfg.end]
  q('.sk-plane').textContent=plane?(plane.stockFace?`Bağlı ${plane.stockFace.side==='top'?'üst':'alt'} yüz · Yerel XY`:plane.id?`Yüz ${plane.id} · Yerel XY`:'Yerel XY'):rot?'XZ':'XY'
  if(standalone&&plane&&!plane.id&&!plane.stockFace){
   const label={'0,0,1':'XY','0,-1,0':'XZ · Yerel XY','1,0,0':'YZ · Yerel XY'}[plane.normal.join(',')]
   if(label)q('.sk-plane').textContent=label
  }
  act('mirrorY').querySelector('i').nextSibling.textContent=second()+'’ye aynala'
  q('[data-prop="dy"]').closest('label').firstChild.textContent=second()+' öteleme'
  if(plane)q('.sk-plane').title=`Başlangıç [${plane.origin.map(pretty).join(' · ')}] mm   Normal [${plane.normal.map(pretty).join(' · ')}]`
  if(standalone){
   q('.sk-op').innerHTML='<div class="fields">'+field('z',plane?.id?'Yüz ofseti':'Düzlem ofseti',cfg.z)+'</div><p class="detail">'+(linkedCount?'Bağlı unsur sayısı · '+linkedCount+'. Eskizi bitirdiğinde model güncellenir.':'Eskiz model ağacında kalır. İstersen Unsurlar’dan işlem seç.')+'</p>'
   return
  }
  q('.sk-op').innerHTML=`<div class="toggle">${button('extrude','extrude','Extrude','Extrude',rot?'':'active')}${cfg.open&&bulges.some(Boolean)&&!rot?'':button('revolve','revolve','Revolve','Revolve',rot?'active':'')}</div>
  ${allowBoolean?`<div class="toggle">${button('add','plus','Ekle','Malzeme ekle',cfg.mode==='add'?'active':'')}${button('cut','minus','Kes','Malzeme çıkar',cfg.mode==='cut'?'active':'')}</div>`:''}
  <div class="fields">
  ${rot?'':`<label class="field full">Bitiş koşulu<select data-prop="end">
   <option value="blind">Belirli mesafe</option><option value="mid" ${mid?'selected':''}>Orta düzlem</option>
   ${cfg.mode==='cut'?`<option value="through" ${through?'selected':''}>Tümünü kes</option>`:''}
    ${extraEnd?`<option value="${cfg.end}" selected>${extraEnd}</option>`:''}
  </select></label>`}
  ${rot?field('angle','Açı',cfg.angle,'°'):through?`<label class="field">Kesim yönü<select data-prop="direction">
   <option value="1">İçeri (−Z)</option><option value="-1" ${cfg.length<0?'selected':''}>Dışarı (+Z)</option></select></label>`:
    field('length',mid?'Toplam boy':'Uzunluk',mid?Math.abs(cfg.length):cfg.length)}
  ${field('z',plane?'Yüz ofseti':rot?'Z ofseti':'Başlangıç Z',cfg.z)}
  ${rot?`<label class="field full">Dönüş ekseni<select data-prop="axis"><option value="y" ${cfg.axis==='y'?'selected':''}>${second()} · Dikey</option><option value="x" ${cfg.axis==='x'?'selected':''}>X · Yatay</option><option value="line" ${cfg.axis==='line'?'selected':''}>İki noktadan</option></select></label>`:''}
  ${rot&&cfg.axis==='line'?cfg.axisPoints.flat().map((v,i)=>field('turnPt'+i,'Eksen '+(i<2?'A':'B')+' · '+(i%2?second():'X'),v)).join(''):''}
  </div>
  <p class="detail">${rot?'Profili turuncu eksenin tek tarafında çiz.':through?'Seçilen yönde gövde boyunca keser.':mid?'Toplam boy iki yöne eşit bölünür.':plane?'Pozitif uzunluk içeri, negatif uzunluk dışarı ilerler.':'Pozitif uzunluk −Z, negatif uzunluk +Z yönünde katı oluşturur.'}</p>`
  if(solid){
   refreshApply()
   const op=q('.sk-op')
   act('extrude').lastChild.textContent='Uzat'
   if(act('revolve'))act('revolve').lastChild.textContent='Döndür'
   const len=op.querySelector('[data-prop="length"]')
   if(!rot&&len&&!mid){
    const dir=document.createElement('label')
    dir.className='field full sk-direction'
    dir.innerHTML='Yön<select data-prop="direction"><option value="-1">Yüzden dışarı</option><option value="1">Yüzün içine</option></select>'
    dir.querySelector('select').value=cfg.length<0?'-1':'1'
    len.closest('label').before(dir)
    len.closest('label').firstChild.textContent=cfg.mode==='add'?'Yükseklik':'Derinlik'
    len.value=Math.abs(cfg.length)
    len.min='0.01';len.max='2000';len.dataset.unsigned='1'
    len.setAttribute('aria-label',cfg.mode==='add'?'Yükseklik':'Derinlik')
    op.querySelector('.detail').remove()
   }
   if(through){
    const dir=op.querySelector('[data-prop="direction"]')
    dir.options[0].text='İçeri';dir.options[1].text='Dışarı'
   }
  }
  axisList()
  cursor(mouse||[0,0])
 }
 

 function node(p,i){
  const adding=i===-1
  return `<div class="sk-node" data-index="${i}"><span>${adding?'+':i+1}</span>${p.map((v,k)=>`<div class="num"><input type="number" required step="any" data-axis="${k}" aria-label="${adding?'Yeni nokta':i+1+'. nokta'} ${k?second():'X'}" value="${Number(v)}"></div>`).join('')}${adding?button('addpoint','plus','','Nokta ekle','active'):button('remove','minus','','Noktayı sil')}</div>`
 }
 function geom(){
  numericEdited=false
  let html=''
  if(buildTools[mode]){
   html=`<h3>${buildTools[mode][0]}</h3><div class="sk-node"><span>#</span><span>X · mm</span><span>${second()} · mm</span></div>${pts.map(node).join('')}${node(queuePoint,-1)}`
  }else if(mode==='polygon'){
   html=`<h3>Noktalar <span class="sk-tag">${pts.length} / 128</span></h3>
    <div class="sk-node"><span>#</span><span>X · mm</span><span>${second()} · mm</span></div>
    ${pts.length?`<div class="sk-coords">${pts.map(node).join('')}</div>`:''}
    ${closed?'':node(queuePoint,-1)}
    ${!closed&&contours.length===1&&!radii.some(Boolean)&&!chainTool?`<label class="check sk-thin"><input type="checkbox" data-prop="open" ${cfg.open?'checked':''}> ${standalone?'Zinciri açık tut':'Açık çizgi · ince duvar'}</label>`:''}
    ${cfg.open?(standalone?'':field('thin','Duvar kalınlığı',cfg.thin||2)):`<div class="sk-row">${closed?button('reopen','edit','Profili aç','Çizime devam et','secondary'):button('seal','closeLoop','Profili kapat','Profili kapat (Enter)','secondary')}</div>`}`
  }else if(curved(mode)||mode==='regular'){
   const regular=mode==='regular',ellipse=mode==='ellipse'
   const [x,y]=pts[0]||[0,0]
   const [w,h]=closed?curveSize(profile()):[40,ellipse?24:12]
   html=`<h3>${regular?'Düzgün çokgen':ellipse?'Elips':'Düz kanal'}</h3><div class="fields">
    ${field('x','Merkez X',x)}${field('y','Merkez '+second(),y)}
    ${regular?field('sides','Kenar sayısı',sides,'')+field('radius','Dış yarıçap',20):
     field('w',ellipse?'X çapı':'Toplam boy',w)+field('h',ellipse?'Y çapı':'Kanal eni',h)}
    ${field('tilt','Yön açısı',tilt,'°')}
    </div>${!closed?`<div class="sk-row" style="margin-top:12px">${button('drawshape','check','Ölçülerden çiz','Ölçülerden çiz','secondary')}</div>`:''}`
  }else{
   const circle=mode==='circle'
   const [a,b]=pts
   const x=a?(circle||!b?a[0]:round((a[0]+b[0])/2)):0
   const y=a?(circle||!b?a[1]:round((a[1]+b[1])/2)):0
   const anchor=!circle&&!centered&&a&&!b?'İlk köşe ':'Merkez '
   html=`<h3>${circle?'Daire':'Dikdörtgen'}</h3><div class="fields">
    ${field('x',anchor+'X',x)}${field('y',anchor+second(),y)}
    ${circle?field('d','Çap',b?round(2*dist(a,b)):20):field('w','Genişlik',b?round(Math.abs(b[0]-a[0])):40)+field('h','Yükseklik',b?round(Math.abs(b[1]-a[1])):30)}
    </div>${!closed?`<div class="sk-row" style="margin-top:12px">${button('drawshape','check','Ölçülerden çiz','Ölçülerden çiz','secondary')}</div>`:''}`
  }
  const before=q('.sk-coords')?.scrollTop||0
  if(mode==='rect'&&closed){
   html+='<p class="detail">'+(centered?'Ölçüler değişirken merkez sabit kalır.':'Ölçüler değişirken ilk köşe sabit kalır.')+'</p>'+
    '<div class="sk-row sk-corners">'+button('editCorners','edit','Köşeleri düzenle','Dört köşeyi ayrı ayrı düzenle','secondary')+'</div>'
  }
  q('.sk-geom').innerHTML=html
  if(q('.sk-coords'))q('.sk-coords').scrollTop=before
  if(act('seal'))act('seal').disabled=pts.length<3
  if(idx>=0)markNode(idx,true)
 }
 function markNode(i,scroll=false){
  qa('.sk-node.sk-focus').forEach(e=>e.classList.remove('sk-focus'))
  const node=i<0?null:q(`.sk-node[data-index="${i}"]`)
  if(node){
   node.classList.add('sk-focus')
   if(scroll&&q('.sk-coords')){
    const box=q('.sk-coords'),r=box.getBoundingClientRect(),s=node.getBoundingClientRect()
    if(s.bottom>r.bottom)box.scrollTop+=s.bottom-r.bottom
    if(s.top<r.top)box.scrollTop+=s.top-r.top
   }
  }
 }
 function meta(){
  if(!measuring){chosen34.length=0;placed34.length=0;boxes34=[]}
  if(closed)pendingFrom=-1
  if(cfg.kind==='revolve')axisList()
  let area=0,length=0
  const p=profile()
  if(p.type==='circle'){area=Math.PI*p.r**2;length=2*Math.PI*p.r}
  else if(p.type==='ellipse'){
   const {rx:a,ry:b}=p,h=((a-b)/(a+b))**2
   area=Math.PI*a*b
   length=Math.PI*(a+b)*(1+3*h/(10+Math.sqrt(4-3*h)))
  }else if(p.type==='slot'){
   area=(p.w-p.h)*p.h+Math.PI*(p.h/2)**2
   length=2*(p.w-p.h)+Math.PI*p.h
  }
  else if(p.points.length>1){
   const arr=p.points
   for(let i=0;i<arr.length-(closed?0:1);i++){
    const a=arr[i],b=arr[(i+1)%arr.length]
    const arc=arcInfo(a,b,p.bulges?.[i])
    length+=arc?arc.r*Math.abs(arc.sweep):dist(a,b)
    area+=a[0]*b[1]-a[1]*b[0]+(arc?arc.r**2*(arc.sweep-Math.sin(arc.sweep)):0)
   }
   area=Math.abs(area)/2
   if(closed&&p.radii){
    const info=smoothInfo(p),sign=Math.sign(twiceArea(arr))
    if(info)info.angles.forEach((a,i)=>{
     const r=info.radii[i],d=info.cuts[i]
     length+=r*Math.abs(a)-2*d
     area-=sign*Math.sign(a)*(d*r-Math.abs(a)*r*r/2)
    })
   }
  }
  q('.sk-meta').innerHTML=`<div class="kv"><span>${closed?'Çevre':'Uzunluk'}</span><strong>${p.type==='ellipse'?'≈ ':''}${pretty(length)} mm</strong></div><div class="kv"><span>Alan</span><strong>${closed?pretty(area)+' mm²':'—'}</strong></div>`
  q('.sk-status').textContent=closed?'Kapalı profil':pts.length?'Açık profil':'Çizim bekleniyor'
  if(contours.length>1)q('.sk-status').textContent=(faceProfiles?'Profil '+(current+1):current?'İç profil '+current:'Dış profil')+' · '+q('.sk-status').textContent
  const ownBlock=blocks.find(b=>b.members.includes(current))
  if(ownBlock)q('.sk-status').textContent+=' · '+ownBlock.name
  q('.sk-status').classList.toggle('open',!!pts.length&&!closed)
  q('.sk-hint span').textContent=
   selecting?'Tıkla veya sürükle · Sağa tam kapsa, sola kesişenleri seç · Shift ile ekle':
   cutting?cutHint():
   chainTool?chainHint():
   guideTool?(guideTool==='point'?'Yardımcı nokta konumunu seç':guideBase?'Bitiş noktasını seç · Shift ile yatay veya dikey':'Yardımcı çizginin başlangıcını seç'):
   editing>=0?'Enter ile uygula · Esc ile iptal et':
   measuring?hint34():
   paused?standalone&&pts.length>=2?'Ctrl+Enter ile eskizi bitir · Esc ile iptal et':'Devam etmek için araç seç · Esc ile eskizden çık':
   standalone&&closed&&contours.length===1?'Ölçüye tıkla · C ile '+(faceProfiles?'daire':'iç daire')+' ekle · Ctrl+Enter ile bitir':
   closed?contours.length>1?'Profili seç · Alt ile başka bir çevrime geç · Ölçü için kenara tıkla':'Ölçüyü değiştirmek için kenara tıkla veya noktaları sürükle':
   buildTools[mode]?buildTools[mode][pts.length+1]:
   standalone&&mode==='polygon'&&pts.length>=2&&contours.length===1?
     (pts.length>=3&&!cfg.open?'Enter ile profili kapat · Ctrl+Enter ile açık bırak':'Çizgiye devam et veya Ctrl+Enter ile eskizi bitir'):
   cfg.open&&!standalone?'Açık profili bitirmek için Uygula’yı seç':
   mode==='regular'?(pts.length?'Bir köşe seç':'Çokgenin merkezini seç'):
   curved(mode)?(pts.length?'Sınır kutusunun köşesini seç':'Merkezi seç veya ölçü gir'):
   mode==='circle'?(pts.length?'Yarıçapı belirle':'Dairenin merkezini seç'):
   mode==='rect'?(centered?(pts.length?'Bir köşe seç':'Dikdörtgenin merkezini seç'):(pts.length?'Karşı köşeyi seç':'İlk köşeyi seç')):
   pts.length>=3?'İlk noktaya tıkla veya Enter ile profili kapat':pts.length?'Sonraki noktayı seç':'İlk noktayı seç veya koordinat gir'
  if(!standalone&&solid&&closed&&!selecting&&!cutting&&!guideTool&&!measuring&&!paused&&editing<0){
   q('.sk-hint span').textContent='Ölçüyü değiştirmek için değere tıkla. İşlemi bitirmek için Ctrl+Enter’a bas.'
  }
  if(pendingLoop()&&!guideTool&&!chainTool&&!paused&&pts.length<2){
   q('.sk-hint span').textContent+=(!faceProfiles&&!pts.length?' · Dış profilin içinde çiz':'')+' · Esc ile geri dön'
  }
  if(canType29())q('.sk-hint span').textContent=mode==='rect'?'Karşı köşeyi seç veya 80x40 yazıp Enter’a bas':mode==='circle'?'Yarıçapı seç veya çapı yazıp Enter’a bas':'Yönü göster, uzunluğu yaz · Ctrl ile serbest çiz'+(pts.length>=3?' · Enter ile kapat':'')
  const locks=detected29()
  q('.sk-lock29').hidden=!locks.length
  if(locks.length)q('.sk-lock29 span').textContent='Yatay ve dikey ilişkileri kaydet ('+locks.length+')'
  act('undo').disabled=!undo.length;act('redo').disabled=!redo.length;act('clear').disabled=!pts.length&&!numericEdited
  const active=guideTool||chainTool?'':measuring?'dimension':paused?'':centered?'center':mode
  for(const tool of ['polygon','circle','rect','center','dimension','regular','ellipse','slot']){
   act(tool).classList.toggle('active',active===tool)
   act(tool).setAttribute('aria-pressed',String(active===tool))
  }
  const hasReference34=dims34&&(guides.length||reference&&faceItems34.length||contours.some((p,i)=>i!==current&&p))
  act('dimension').disabled=!measuring&&(pts.length<2&&!hasReference34||!!buildTools[mode])
  act('more').classList.toggle('active',!!guideTool||!!chainTool||!!buildTools[mode]||!more.hidden)
  contourPanel()
  redraw()
 }
 function update(){hover=-1;labels.length=0;geom();meta()}
 // Segment indices follow the winding of the actual profile, including its closing edge.
 function pickDimension(pos){
  if(buildTools[mode]||pts.length<2||!(closed||paused||measuring))return -1
  const pixel=toDisplay(pos)
  for(const [i,x,y,w] of labels)if(Math.abs(pixel[0]-x)<w/2&&Math.abs(pixel[1]-y)<11)return i
  if(mode==='circle')return Math.abs(dist(screen(pts[0]),pos)-scale*dist(...pts))<=8?0:-1
  if(curved(mode)){
   const [w,h]=curveSize(profile()),a=w/2,b=h/2
   const p=rotate(coords(...pos),-tilt,pts[0]),x=Math.abs(p[0]-pts[0][0]),y=Math.abs(p[1]-pts[0][1])
   const offset=mode==='slot'?Math.hypot(Math.max(0,x-a+b),y)-b:
    Math.hypot(x,y)*(1-1/Math.hypot(x/a,y/b))
   return Math.abs(offset)*scale<=9?(x/a>y/b?0:1):-1
  }
  const points=profile().points.map(screen)
  let best=-1,min=9
  for(let i=0;i<points.length-(closed?0:1);i++){
   const a=points[i],b=points[(i+1)%points.length],x=b[0]-a[0],y=b[1]-a[1]
   const t=clamp(((pos[0]-a[0])*x+(pos[1]-a[1])*y)/(x*x+y*y||1),0,1)
   const arc=arcInfo(pts[i],pts[(i+1)%pts.length],bulges[i])
   let d=dist(pos,[a[0]+t*x,a[1]+t*y])
   if(arc){
    const v=coords(...pos)
    const delta=(Math.atan2(v[1]-arc.center[1],v[0]-arc.center[0])-arc.start)*Math.sign(arc.sweep)
    d=(delta+2*Math.PI)%(2*Math.PI)<=Math.abs(arc.sweep)?Math.abs(dist(v,arc.center)-arc.r)*scale:Infinity
   }
   if(d<min){min=d;best=i}
  }
  return best
 }
 function editDimension(i,pos,radius=null){
  const circle=mode==='circle',rect=mode==='rect'
  const points=profile().points,j=(i+1)%(points?.length||1)
  const length=curved(mode)?curveSize(profile())[i]:circle?2*dist(...pts):dist(points[i],points[j])
  if(length<1e-6)return alert('Önce çakışan noktaları ayır.')
  editing=i;hover=-1;mouse=null;alert()
  dim.querySelector('label').textContent=circle?'Çap':mode==='ellipse'?(i?'Y çapı':'X çapı'):mode==='slot'?(i?'Kanal eni':'Toplam boy'):rect?(i%2?'Yükseklik':'Genişlik'):`Uzunluk · ${i+1} → ${j+1}`
  act('trim').hidden=!(rect||mode==='polygon'&&(closed||i===0||i===pts.length-2))
  q('.sk-split').hidden=!(rect||mode==='polygon')
  const arc=arcInfo(points?.[i],points?.[j],bulges[i])
  if(arc)dim.querySelector('label').textContent='Kiriş uzunluğu · '+pretty(arc.r*Math.abs(arc.sweep))+' mm yay'
  q('.sk-edge').hidden=!(rect||mode==='polygon')||radii.some(Boolean)
  act('trim').hidden||=bulges.some(Boolean)
  q('.sk-divide').hidden=false
  const choice=q('[data-prop=edgeOp]')
  choice.value=closed?'sag':'extend'
  choice.disabled=!closed
  q('[data-prop=breakAt]').value=round((arc?arc.r*Math.abs(arc.sweep):length)/2)
  resetEdge()
  radiusEdit34=radius
  if(radius){
   dim.querySelector('label').textContent='Yarıçap · Yay uçları sabit'
   act('trim').hidden=q('.sk-split').hidden=q('.sk-edge').hidden=true
  }
  size.value=round(radius?radius.r:length)
  showDim42(pos)
 }
 function closeDimension(){
  editing=-1;radiusEdit34=null;pairedEdit42=null;dim.hidden=true;hover=-1;alert();canvas.focus();meta()
 }
 function commitDimension(){
  const value=round(size.valueAsNumber)
  const fail=text=>{alert(text);size.focus();size.select();return false}
  if(!Number.isFinite(value)||value<=0)return fail('Sıfırdan büyük bir ölçü gir.')
  if(pairedEdit42){
   let change
   try{change=dims34.drive42(profiles(),saved42?.rows||[],pairedEdit42,value)}
   catch(e){return fail(e.message)}
   remember();contours=change.profiles
   saved42={rows:change.relations,profiles:cp(contours)}
   setProfile(contours[current]);measuring=true;numericEdited=false
   closeDimension();update();return true
  }
  const next=cp(pts),i=editing
  if(radiusEdit34){
   const k=dims34.radiusBulge(radiusEdit34,value)
   if(k==null)return fail('Yarıçap kiriş uzunluğunun yarısından küçük olamaz.')
   if(!Number.isFinite(k)||Math.abs(k)>100||Math.abs(k)*dist(radiusEdit34.a,radiusEdit34.b)<.00002||value>2000||value<.01)
    return fail('Yarıçap 0,01–2000 mm arasında olmalı ve yay düzleşmemeli.')
   remember();bulges[i]=k;idx=-1;closeDimension();update()
   return true
  }
  if(curved(mode)){
   const dims=curveSize(profile())
   dims[i]=value
   if(!validCurve(...dims))return fail(curveError())
   next[1][i]=next[0][i]+value/2
  }else if(mode==='rect'){
   next.splice(0,2,...window.RectAnchor27.resize(pts,centered,i%2?{h:value}:{w:value}))
  }else if(mode==='circle'){
   if(value>4000)return fail('Çap 4000 mm değerini aşamaz.')
   next[1]=[round(next[0][0]+value/2),next[0][1]]
  }else{
   const j=(i+1)%pts.length,a=pts[i],b=pts[j],ratio=value/dist(a,b)
   next[j]=a.map((n,k)=>round(n+(b[k]-n)*ratio))
   if(next.some((p,k)=>k!==j&&dist(p,next[j])<1e-6))return fail('Bu ölçü iki noktayı çakıştırıyor.')
  }
  if(!curved(mode)&&mode!=='circle'&&!next.every(valid))return fail('Koordinatlar ±2000 mm içinde olmalı.')
  remember();pts=next;idx=-1
  closeDimension();update()
  return true
 }
 // Draw arcs as arcs, using the saved profile coordinates and local camera.
 function trace(c,p){
  if(p.points){
   const arr=p.points.map(screen)
   if(arr.length<2)return
   if(p.bulges){
    c.moveTo(...arr[0])
    p.points.forEach((a,i)=>{
     const b=p.points[(i+1)%p.points.length],arc=arcInfo(a,b,p.bulges[i])
     if(arc)c.arc(...screen(arc.center),arc.r*scale,-arc.start,-arc.start-arc.sweep,arc.sweep>0)
     else c.lineTo(...screen(b))
    })
    c.closePath();return
   }
   const last=arr.at(-1),first=arr[0]
   c.moveTo((last[0]+first[0])/2,(last[1]+first[1])/2)
   arr.forEach((v,i)=>{
    const r=p.radii?.[i]??p.r??0
    if(r>0)c.arcTo(...v,...arr[(i+1)%arr.length],r*scale)
    else c.lineTo(...v)
   })
  }else{
   const [w,h]=p.type==='circle'?[2*p.r,2*p.r]:curveSize(p)
   const a=w*scale/2,b=h*scale/2
   c.save();c.translate(...screen([p.x,p.y]));c.rotate(-(p.angle||0)*rad)
   if(p.type==='slot'){
    c.moveTo(a-b,-b)
    c.arc(a-b,0,b,-Math.PI/2,Math.PI/2);c.arc(b-a,0,b,Math.PI/2,Math.PI*1.5)
   }else{
    c.moveTo(a,0);c.ellipse(0,0,a,b,0,0,Math.PI*2)
   }
   c.restore()
  }
  c.closePath()
 }
 function drawOverview(){
  const title=solid.front?'Katı gövde · 3B':'Yüze dik bakış'
  const heading=overviewButton.querySelector('b')
  if(heading.textContent!==title){
   heading.textContent=title
   overviewButton.title=solid.front?'3B görünümde çiz':'Yüze dik bak (N)'
   overviewButton.setAttribute('aria-label',overviewButton.title)
  }
  overview(cx,cy,scale,cfg.z,c=>{
   for(const p of profiles())if(p)trace(c,p)
   if(closed||!pts.length)return
   const a=screen(pts[0])
   if(mode==='polygon'){
    c.moveTo(...a)
    for(let i=1;i<pts.length;i++){
     const arc=arcInfo(pts[i-1],pts[i],bulges[i-1])
     if(arc)c.arc(...screen(arc.center),arc.r*scale,-arc.start,-arc.start-arc.sweep,arc.sweep>0)
     else c.lineTo(...screen(pts[i]))
    }
    if(mouse&&!paused&&!guideTool&&!measuring&&!chainTool)c.lineTo(...screen(mouse))
   }else if(mouse&&!paused&&!guideTool&&!measuring){
    const end=screen(mouse)
    if(mode==='circle'){const r=dist(a,end);c.moveTo(a[0]+r,a[1]);c.arc(...a,r,0,2*Math.PI)}
    else if(mode==='rect'){
     const start=centered?a.map((x,i)=>2*x-end[i]):a
     c.rect(...start,end[0]-start[0],end[1]-start[1])
    }
   }
  })
 }
 function draw(){
  rid=0
  if(!W||!H||scale<=0)return
  const c=ctx,T=Math.PI*2
  labels.length=0
  c.setTransform(D,0,0,D,0,0);c.clearRect(0,0,W,H)
  if(solid){
   solid.sync(cx,cy,scale,cfg.z,reference)
   if(overview)drawOverview()
   c.transform(...solid.map.matrix)
  }
  c.font='11px DM,monospace';c.lineCap='round';c.lineJoin='round';c.textBaseline='middle'
  function line(a,b,color,width=1){
   c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(...a);c.lineTo(...b);c.stroke()
  }
  function label(a,text,color='#334960',plate=false,edge=-1){
   if(measuring&&dims34&&edge>=0&&!curved(mode))return
   if(solid){
    a=toDisplay(a)
    c.save();c.setTransform(D,0,0,D,0,0)
   }
   c.textAlign='center'
   if(plate){
    const len=c.measureText(text).width+13
    c.fillStyle='#ffffffef'
    if(edge>=0){
     labels.push([edge,...a,len])
     const hot=mode==='rect'?selected>=0&&edge%2===selected%2:edge===selected
     color=hot?'#8f3700':'#173552'
     c.fillStyle=hot?'#ffedd4':'#f6faff'
     c.strokeStyle=hot?'#d68130':'#b8cce0';c.lineWidth=1
     c.strokeRect(a[0]-len/2-1,a[1]-11,len+2,22)
    }
    c.fillRect(a[0]-len/2,a[1]-10,len,20)
   }
   c.fillStyle=color;c.fillText(text,...a)
   if(solid)c.restore()
  }
  const selected=editing>=0?editing:hover
  if(picture){
   const [x,y,size,angle,alpha]=['X','Y','Size','Turn','Alpha'].map(key=>modifyField('picture'+key).valueAsNumber)
   if(valid([x,y])&&size>0&&size<=4000&&Number.isFinite(angle)){
    const w=size*scale,h=w*picture.height/picture.width
    c.save();c.translate(...screen([x,y]));c.rotate(-angle*rad);c.globalAlpha=alpha/100
    c.drawImage(picture,-w/2,-h/2,w,h);c.restore()
   }
  }
  const [ox,oy]=screen([0,0])
  const step=Number(q('.sk-grid select').value)
  const minStep=15/scale,base=10**Math.floor(Math.log10(minStep))
  const g=snap&&step*scale>=10&&step*scale<=100?step:[1,2,5,10].find(a=>a*base>=minStep)*base
  // In the oblique view the depth-tested body replaces projected wires.
  // A light grid on the face is useful for a perpendicular view only.
  if(!solid||solid.front)for(let k=0;k<2;k++){
   const span=k?H:W,delta=g*scale,ori=k?oy:ox,start=Math.floor(-ori/delta),count=Math.ceil(span/delta)+2
   for(let n=0;n<count;n++){
    const i=start+n;if(!i)continue
    const p=ori+i*delta,major=i%5===0
    line(k?[0,p]:[p,0],k?[W,p]:[p,H],solid?(major?'#41567338':'#41567317'):major?'#cbd3dc':'#e6eaf0',.85)
    if(major)label(k?[27,p]:[p,H-14],pretty((k?-i:i)*g),'#687987')
   }
  }
  if(solid&&reference&&loops.length&&(!modify.hidden||cfg.z!==0)){
   const activeLoop=loops[Number(q('[data-prop="loop"]').value)]||loops[0]
   c.save();c.beginPath()
   activeLoop.forEach((p,i)=>i?c.lineTo(...screen(p)):c.moveTo(...screen(p)))
   c.closePath();c.setLineDash([6,4]);c.lineWidth=2;c.strokeStyle='#bb6206';c.stroke();c.restore()
  }
  if(reference&&!solid){
   if(loops.length){
    c.beginPath()
    for(const loop of loops){
     loop.forEach((p,i)=>i?c.lineTo(...screen(p)):c.moveTo(...screen(p)))
     c.closePath()
    }
    c.fillStyle='#2d99df25';c.fill('evenodd')
    c.lineWidth=1.8;c.strokeStyle='#347cae';c.stroke()
    if(!modify.hidden){
     const activeLoop=loops[Number(q('[data-prop="loop"]').value)]
     c.beginPath()
     activeLoop.forEach((p,i)=>i?c.lineTo(...screen(p)):c.moveTo(...screen(p)))
     c.closePath();c.lineWidth=2.8;c.strokeStyle='#d0650c';c.stroke()
    }
   }
   c.strokeStyle='#5b708b91';c.lineWidth=1.35;c.beginPath()
   for(const path of plane?edges:mesh.edges||[])path.forEach((p,i)=>{
    const pos=screen(plane?p:project(p))
    if(i===0)c.moveTo(...pos);else c.lineTo(...pos)
   })
   c.stroke()
  }
  const rot=cfg.kind==='revolve',hor=rot&&cfg.axis==='x',vert=rot&&cfg.axis==='y'
  const orange='#ca5e06',colX=hor?orange:'#bd3940',colY=vert?orange:'#208366'
  if(hor)c.setLineDash([12,4,2,4])
  const axisSize=solid&&!solid.front?Math.max(32,Math.min(W,H)*.085):null
  if(axisSize&&!rot)c.setLineDash([5,3])
  line([axisSize&&!hor?ox-axisSize:0,oy],[axisSize&&!hor?ox+axisSize:W,oy],colX+'cc',hor?2:1.4)
  c.setLineDash(vert?[12,4,2,4]:[])
  if(axisSize&&!rot)c.setLineDash([5,3])
  line([ox,axisSize&&!vert?oy-axisSize:0],[ox,axisSize&&!vert?oy+axisSize:H],colY+'cc',vert?2:1.4)
  if(rot&&cfg.axis==='line'){
   const [a,b]=cfg.axisPoints.map(screen),dx=b[0]-a[0],dy=b[1]-a[1]
   const span=(Math.hypot(...a)+Math.hypot(W,H))/(Math.hypot(dx,dy)||1)
   c.setLineDash([12,4,2,4])
   line([a[0]-dx*span,a[1]-dy*span],[a[0]+dx*span,a[1]+dy*span],orange,2.4)
   c.setLineDash([])
   label([a[0]+7,a[1]-10],'A',orange);label([b[0]+7,b[1]-10],'B',orange)
  }
  c.setLineDash([])
  label([axisSize?ox+axisSize+8:W-16,oy-9],'X',colX,!!solid);label([ox+9,axisSize?oy-axisSize-8:16],second(),colY,!!solid)
  c.strokeStyle='#647990';c.beginPath();c.arc(ox,oy,4,0,T);c.stroke()
  c.save()
  for(const g of [...guides,...(guideBase&&mouse?[{kind:guideTool,points:[guideBase,mouse]}]:[])]){
   const data=g.points.map(screen)
   c.setLineDash(g.kind==='center'?[12,4,2,4]:[5,4])
   if(data.length===2)line(...data,'#197572',1.55)
   c.setLineDash([])
   for(const [x,y] of data){
    line([x-4,y-4],[x+4,y+4],'#197572',1.5)
    line([x-4,y+4],[x+4,y-4],'#197572',1.5)
   }
  }
  c.restore()
  const preview=!guideTool&&!pts.length&&mode!=='polygon'&&!paused&&drag?.moved&&!drag.pan
  const [a,b]=preview?[screen(point(...drag.pos,false))]:pts.map(screen)
  const end=b||(!guideTool&&!paused&&!measuring&&mouse&&screen(mouse))
  const color=solid?(cfg.mode==='cut'?'#a33010':'#003c94'):closed?'#0b438c':'#1159a7'
  if(contours.length>1){
   c.beginPath()
   profiles().forEach(p=>{if(p)trace(c,p)})
   c.fillStyle='#2976c019';c.fill('evenodd')
   contours.forEach((p,i)=>{
    if(i===current||!p)return
    c.beginPath();trace(c,p);c.strokeStyle='#557e9b';c.lineWidth=1.8;c.stroke()
    if(i>0){
     const [x,y]=screen(profileCenter(p))
     label([x,y],String(i),'#4f6a82')
    }
   })
  }
  if(buildTools[mode]){
   const inputs=[...pts]
   if(preview)inputs.push(coords(...a))
   if(mouse&&!paused)inputs.push(mouse)
   if(inputs.length>=2){
    const result=construct(mode,inputs)
    if(result&&good(result)){
     c.beginPath();trace(c,result);c.strokeStyle=color;c.lineWidth=2;c.stroke()
    }
    c.setLineDash([4,4])
    for(let i=1;i<inputs.length;i++)line(screen(inputs[i-1]),screen(inputs[i]),'#507598',1.4)
    c.setLineDash([])
   }
  }else if(a&&end&&mode==='regular'){
   const start=coords(...a),finish=coords(...end)
   const angle=Math.atan2(finish[1]-start[1],finish[0]-start[0])/rad
   const corners=regularPolygon(start,dist(start,finish),sides,angle)
   c.beginPath();c.strokeStyle=color;c.fillStyle='#2976c015';c.lineWidth=2
   corners.forEach((p,i)=>i?c.lineTo(...screen(p)):c.moveTo(...screen(p)))
   c.closePath();c.fill();c.stroke();line(a,end,color)
  }else if(a&&end&&curved(mode)){
   const local=b?end:rotate(end,tilt,a)
   let rx=Math.abs(local[0]-a[0]),ry=Math.abs(local[1]-a[1]),angle=tilt
   if(mode==='slot'&&ry>rx){[rx,ry]=[ry,rx];angle+=90}
   c.save();c.translate(...a);c.rotate(-angle*rad)
   c.strokeStyle=selected>=0?orange:color;c.fillStyle='#2976c015';c.lineWidth=2.2;c.beginPath()
   if(mode==='ellipse')c.ellipse(0,0,rx,ry,0,0,T)
   else{
    c.arc(rx-ry,0,ry,-T/4,T/4)
    c.arc(ry-rx,0,ry,T/4,3*T/4)
   }
   c.closePath();if(!closed||contours.length===1)c.fill();c.stroke()
   c.setLineDash([6,4]);c.lineWidth=1;c.strokeStyle='#668ab1'
   c.strokeRect(-rx,-ry,2*rx,2*ry)
   c.restore()
   const labelPos=(x,y)=>rotate([a[0]+x,a[1]+y],-angle,a)
   label(labelPos(0,-ry-19),pretty(2*rx/scale)+' mm',color,true,closed?0:-1)
   label(labelPos(rx+29,0),pretty(2*ry/scale),color,true,closed?1:-1)
  }else if(a&&end&&mode!=='polygon'){
   const start=centered&&!b?a.map((v,i)=>2*v-end[i]):a
   const x=end[0]-start[0],y=end[1]-start[1]
   c.strokeStyle=mode==='circle'&&selected===0?orange:color;c.fillStyle='#2976c015';c.lineWidth=2.2;c.beginPath()
   if(mode==='circle')c.arc(...a,Math.hypot(x,y),0,T)
   else c.rect(...start,x,y)
   if(!closed||contours.length===1)c.fill()
   c.stroke()
   if(mode==='circle'){
    line(a,end,color,1)
    label([a[0],a[1]-Math.hypot(x,y)-18],`Ø${pretty(2*Math.hypot(x,y)/scale)} mm`,color,true,closed?0:-1)
   }else{
    const mx=start[0]+x/2,my=start[1]+y/2
    if(centered){
     c.setLineDash([4,5])
     line(start,end,'#6e94b9');line([start[0],end[1]],[end[0],start[1]],'#6e94b9')
     c.setLineDash([])
     line([mx-5,my],[mx+5,my],color,1.5);line([mx,my-5],[mx,my+5],color,1.5)
    }
    if(selected>=0){
     const corners=profile().points.map(screen)
     line(corners[selected],corners[(selected+1)%4],orange,3)
    }
    label([mx,Math.min(start[1],end[1])-18],`${pretty(Math.abs(x/scale))} mm`,color,true,closed?(y<0?2:0):-1)
    const hText=pretty(Math.abs(y/scale))
    label([Math.max(start[0],end[0])+16+c.measureText(hText).width/2,my],hText,color,true,closed?(x<0?3:1):-1)
   }
  }
  if(mode==='polygon'&&pts.length){
   const points=pts.map(screen)
   c.lineWidth=2.2;c.strokeStyle=color;c.fillStyle='#2976c015';c.beginPath()
   if(closed&&(bulges.some(Boolean)||radii.some(Boolean)))trace(c,profile())
   else {
    c.moveTo(...a)
    for(let i=1;i<pts.length;i++){
     const arc=arcInfo(pts[i-1],pts[i],bulges[i-1])
     if(arc)c.arc(...screen(arc.center),arc.r*scale,-arc.start,-arc.start-arc.sweep,arc.sweep>0)
     else c.lineTo(...points[i])
    }
   }
   if(closed){c.closePath();if(contours.length===1)c.fill()}
   if(cfg.open&&cfg.thin>0){c.save();c.lineWidth=scale*cfg.thin;c.strokeStyle='#2976c035';c.stroke();c.restore()}
   c.stroke()
   if(selected>=0&&points[selected]&&!bulges[selected])line(points[selected],points[(selected+1)%points.length],orange,3)
   if(chainTool&&mouse&&!drag){
    const result=chainPreview(mouse)
    c.setLineDash([6,4])
    if(result){
     const arc=result.arc
     c.beginPath();c.arc(...screen(arc.center),arc.r*scale,-arc.start,-arc.start-arc.sweep,arc.sweep>0)
     c.strokeStyle='#2169ae';c.lineWidth=1.7;c.stroke()
    }else if(!chainPick)line(points.at(-1),screen(mouse),'#2169ae',1.7)
    if(chainPick){
     const [x,y]=screen(chainPick);line([x-5,y],[x+5,y],orange);line([x,y-5],[x,y+5],orange)
    }
    c.setLineDash([])
   }
   if(!chainTool&&!closed&&!paused&&!measuring&&mouse&&!drag){
    const v=screen(mouse),u=points.at(-1)
    c.setLineDash([6,4]);line(u,v,'#2169ae',1.7)
    if(pts.length>=2&&!cfg.open&&!standalone)line(v,a,'#467bae80')
    c.setLineDash([])
    if(dist(u,v)>25)label([(u[0]+v[0])/2,(u[1]+v[1])/2-14],pretty(dist(mouse,pts.at(-1)))+' mm',color,true)
   }
   if(closed||measuring||paused)points.forEach((p,i)=>{
    if(!closed&&i===points.length-1)return
    const r=points[(i+1)%points.length]
    const arc=arcInfo(pts[i],pts[(i+1)%pts.length],bulges[i])
    if(arc){
     if(selected===i){
      c.beginPath();c.arc(...screen(arc.center),arc.r*scale,-arc.start,-arc.start-arc.sweep,arc.sweep>0);c.strokeStyle=orange;c.lineWidth=3;c.stroke()
     }
     label(screen(arc.at(.5)),'R '+pretty(arc.r),color,true,i);return
    }
    if((points.length<24&&dist(p,r)>75)||selected===i)label([(p[0]+r[0])/2,(p[1]+r[1])/2],pretty(dist(p,r)/scale),color,true,i)
   })
  }
  handles().forEach((p,i)=>{
   const s=screen(p),first=!closed&&!cfg.open&&!i&&pts.length>2,sel=i===idx
   c.lineWidth=2;c.strokeStyle=sel?orange:first?'#13825c':color
   c.fillStyle=sel?'#ffbe66':'#fff';c.beginPath();c.arc(...s,first?6:4.3,0,T);c.fill();c.stroke()
   if(mode==='polygon'&&(sel||pts.length<=16))label([s[0]+11,s[1]-11],String(i+1),sel?orange:'#466789')
  })
  if(mouse&&!closed&&!paused&&!measuring){
   const [x,y]=screen(mouse)
   line([x-10,y],[x+10,y],orange);line([x,y-10],[x,y+10],orange)
  }
  if(selecting)displaySelection(line)
  if(cutting)showCuts(line)
  if(mouse&&snapped&&guide29&&!closed&&!measuring){
   c.setLineDash([5,4]);line(screen(guide29),screen(snapped),'#078468',1.3);c.setLineDash([])
  }
  if(mouse&&snapped&&!measuring&&(!closed||!!guideTool||drag?.i>=0)){
   const [x,y]=screen(snapped)
   c.fillStyle='#fff4d3';c.strokeStyle='#b35500';c.lineWidth=1.8
   c.fillRect(x-4,y-4,8,8);c.strokeRect(x-4,y-4,8,8)
   label([x+30,y-16],snapName,'#824206',true)
  }
  if(measuring&&dims34){
   c.save();c.setTransform(D,0,0,D,0,0)
   boxes34=dims34.paint(c,project34,items34(),placed34,chosen34,mouse,pretty)
   c.restore()
  }
 }


 const valid=p=>p.every(n=>Number.isFinite(n)&&Math.abs(n)<=2000)
 function good(p){
  if(!p)return false
  if(p.points)return p.points.length<=128&&p.points.every((q,i)=>valid(q)&&dist(q,p.points[(i+1)%p.points.length])>=.01-1e-8)&&
    (p.points.length===2||Math.abs(twiceArea(p.points))>1e-9&&!!smoothInfo(p))
  if(!valid([p.x,p.y]))return false
  if(p.type==='circle')return p.r>=.01&&p.r<=2000
  if(p.type==='slot')return p.h>=.02&&p.w<=2000&&p.w-p.h>=.01-1e-8
  return p.rx>=.01&&p.ry>=.01&&p.rx<=2000&&p.ry<=2000
 }
 const validCurve=(w,h)=>w>=.02&&h>=.02&&w<=4000&&h<=4000&&(mode!=='slot'||w<=2000&&w-h>=.01-1e-9)
 const curveError=()=>mode==='slot'?'Kanal boyu eninden en az 0,01 mm büyük ve en fazla 2000 mm olmalı.':'Elips çapları 0,02 ile 4000 mm arasında olmalı.'
 function makeRegular(center,radius,n,angle){
  if(!Number.isInteger(n)||n<3||n>128||!(radius>0)||!Number.isFinite(angle)){
   alert('3–128 arasında tam kenar sayısı, pozitif yarıçap ve geçerli bir açı gir.')
   return false
  }
  const points=regularPolygon(center,radius,n,angle)
  if(!points.every(valid)||dist(points[0],points[1])<.01){
   alert('Köşeler ±2000 mm içinde, kenarlar en az 0,01 mm olmalı.')
   return false
  }
  remember();setProfile({type:'polygon',points});update();return true
 }
 const quant=v=>{const g=Number(q('.sk-grid select').value);return round(snap?Math.round(v/g)*g:v)}
 function point(x,y,axisLock,free=false){
  const raw=coords(x,y)
  snapped=guide29=null
  if(free)return raw.map(round)
  let radius=9/scale
  const offer=(v,name)=>{
   const d=dist(v,raw)
   if(d<radius){snapped=v.map(round);radius=d;snapName=name}
  }
  if(geoSnap){
   offer([0,0],'Orijin')
   const check=(a,b)=>{
    offer(a,'Uç')
    if(b){
     offer([(a[0]+b[0])/2,(a[1]+b[1])/2],'Orta')
     offer(b,'Uç')
    }
   }
   guides.forEach(g=>check(...g.points))
   for(let i=0;i<guides.length;i++)for(let j=i+1;j<guides.length;j++){
    const [a,b]=guides[i].points,[u,v]=guides[j].points
    if(!b||!v)continue
    const dx=b[0]-a[0],dy=b[1]-a[1],sx=v[0]-u[0],sy=v[1]-u[1]
    const det=dx*sy-dy*sx
    if(Math.abs(det)<1e-10)continue
    const t=((u[0]-a[0])*sy-(u[1]-a[1])*sx)/det
    const k=((u[0]-a[0])*dy-(u[1]-a[1])*dx)/det
    if(t>=0&&t<=1&&k>=0&&k<=1)offer([a[0]+t*dx,a[1]+t*dy],'Kesişim')
   }
   profiles().forEach((p,i)=>{
    if(!p||i===current&&!guideTool)return
    offer(profileCenter(p),'Merkez')
    if(p.points&&!p.radii&&!p.bulges)p.points.forEach((a,k)=>check(a,p.points[(k+1)%p.points.length]))
    if(p.bulges)p.points.forEach((a,k)=>{
     const b=p.points[(k+1)%p.points.length],arc=arcInfo(a,b,p.bulges[k])
     if(arc){offer(a,'Uç');offer(arc.at(.5),'Orta');offer(arc.center,'Yay merkezi')}
     else check(a,b)
    })
    if(p.type==='circle')for(const [x,y] of [[1,0],[0,1],[-1,0],[0,-1]])offer([p.x+x*p.r,p.y+y*p.r],'Çeyrek')
   })
   if(reference&&plane)edges.forEach(path=>{if(path.length===2&&vertices.has(path[0].map(round).join(','))&&vertices.has(path[1].map(round).join(',')))check(...path)})
  }
  if(vertexSnap&&reference&&vertices.size){
   for(const v of vertices.values())offer(v,'Köşe')
  }
  const p=snapped?[...snapped]:raw.map(quant)
  if(!snapped&&smartOn&&!axisLock&&(!closed&&!paused&&!measuring&&!chainTool&&!guideTool&&!cutting&&!selecting&&editing<0)&&!(drag?.i>=0)){
   const pick=smart29.infer(raw,p,pts,mode,contours.filter((_,i)=>i!==current),scale)
   if(pick){snapped=pick.p;guide29=pick.from;snapName=pick.name;return pick.p.slice()}
  }
  const prev=guideTool?guideBase:pts.at(-1)
  if(axisLock&&prev&&!chainTool&&(guideTool||!closed&&mode==='polygon')){
   const k=Math.abs(p[0]-prev[0])>Math.abs(p[1]-prev[1])?1:0
   p[k]=prev[k]
   if(snapped&&p[k]!==snapped[k])snapped=null
  }
  return p
 }
 function chainHint(){
  const label=chainLabels[chainTool]
  if(!pts.length)return label+' · Başlangıç noktasını seç'
  if(chainTool==='tangentArc')return label+' · Bitiş noktasını seç'
  if(!chainPick)return label+(chainTool==='throughArc'?' · Bitiş noktasını seç':' · Merkez noktasını seç')
  return label+(chainTool==='throughArc'?' · Yayın üzerinden geçtiği noktayı seç':' · Bitiş yönünü seç')
 }
 function chainPreview(p){
  if(!pts.length||!chainPick&&chainTool!=='tangentArc')return null
  return chainGeometry(chainTool,pts.at(-1),chainPick,p,pts.at(-2),bulges[pts.length-2])
 }
 function chainPoint(p){
  if(!valid(p))return alert('Yay noktası ±2000 mm içinde olmalı.')
  const a=pts.at(-1)
  if(!a){
   remember();pts.push(p);idx=0;update();return
  }
  if(chainTool!=='tangentArc'&&!chainPick){
   if(dist(a,p)<.01)return alert('Başlangıçtan farklı bir nokta seç.')
   chainPick=p;alert();meta();return
  }
  const result=chainPreview(p)
  if(!result)return alert('Geçerli bir yay oluşmadı. Başka bir nokta seç.')
  let {b,k,arc}=result
  const closing=dist(pts[0],b)<.00001
  if(closing&&cfg.open)return alert('Açık profilin başlangıç ve bitiş noktaları farklı olmalı.')
  if(!closing&&pts.some(v=>dist(v,b)<.01))return alert('Yay başka bir köşenin üstüne geliyor.')
  const split=!cfg.open&&(pts.length===1||closing&&pts.length===2)
  const extra=split?arc.at(.5).map(round):null
  if(extra&&(!valid(extra)||Math.min(dist(a,extra),dist(b,extra))<.01))return alert('Yay orta noktası çizim sınırının dışında.')
  if(!valid(b)||pts.length+Number(!closing)+Number(split)>128)return alert('Yay, profil sınırını aşıyor.')
  if(closing&&pts.length+Number(split)<3)return alert('Kapalı profil için bir kenar daha gerekli.')
  remember()
  bulges=pts.map((_,i)=>bulges[i]||0)
  if(split){k=Math.tan(arc.sweep/8);bulges[pts.length-1]=k;pts.push(extra);bulges.push(k)}
  else bulges[pts.length-1]=k
  if(closing)closed=true
  else{pts.push(b);bulges.push(0)}
  chainTool='';chainPick=null;idx=pts.length-1;queuePoint=[...pts.at(-1)];mouse=null;settings();update()
 }
 function chooseArc(kind){
  if(closed||pts.length&&mode!=='polygon')return alert('Çizilmekte olan bir zincir veya çevrim seç.')
  if(mode!=='polygon')reset('polygon')
  if(kind==='tangentArc'&&pts.length<2)return alert('Teğet yaydan önce en az bir kenar çiz.')
  chainTool=kind;chainPick=null;mouse=null;paused=false;measuring=false;alert();update();canvas.focus()
 }
 function addPoint(p){
  if(closed)return
  if(!valid(p))return alert('Koordinatlar ±2000 mm içinde olmalı.')
  if(!cfg.open&&mode==='polygon'&&pts.length>=3&&dist(pts[0],p)<1e-6)return seal()
  if(pts.some(a=>dist(a,p)<1e-6))return alert('Bu noktayı zaten ekledin.')
  if(pts.length>=128)return alert('En fazla 128 nokta ekleyebilirsin.')
  if(buildTools[mode]){
   if(pts.length+1===buildTools[mode].length-1){
    const out=construct(mode,[...pts,p])
    if(!out||!good(out))return alert('Bu noktalarla şekil oluşmuyor. Konumu ve ölçüleri kontrol et.')
    const line=mode==='midline'
    remember();setProfile(out)
    if(line){closed=false;queuePoint=[...pts.at(-1)]}
    update();return
   }
   remember();pts.push(p);idx=pts.length-1;queuePoint=[...p];update();return
  }
  if(pts.length&&mode==='regular'){
   const [a]=pts
   return makeRegular(a,dist(a,p),sides,Math.atan2(p[1]-a[1],p[0]-a[0])/rad)
  }
  if(pts.length&&curved(mode)){
   const [a]=pts,b=rotate(p,-tilt,a)
   let w=2*Math.abs(b[0]-a[0]),h=2*Math.abs(b[1]-a[1]),angle=tilt
   if(mode==='slot'&&h>w){[w,h]=[h,w];angle=degrees(tilt+90)}
   if(!validCurve(w,h))return alert(curveError())
   remember();pts=[a,[a[0]+w/2,a[1]+h/2]];tilt=angle;idx=1;closed=true;update()
   return
  }
  if(pts.length&&mode==='rect'&&(p[0]===pts[0][0]||p[1]===pts[0][1]))return alert('Dikdörtgen için karşı köşeyi seç.')
  const opposite=mode==='rect'&&centered&&pts.length?pts[0].map((n,i)=>round(2*n-p[i])):null
  if(opposite&&!valid(opposite))return alert('Karşı köşe ±2000 mm içinde olmalı.')
  remember()
  if(opposite)pts[0]=opposite
  if(radii.length)radii.push(0)
  if(bulges.length)bulges.push(0)
  paused=false;measuring=false;pts.push(p);idx=pts.length-1
  if(mode!=='polygon'&&pts.length===2)closed=true
  queuePoint=[...p];update()
 }
 function seal(){
  if(chainTool)return alert('Önce yayı tamamla veya Esc ile yayı bırak.')
  if(closed||pts.length<3||cfg.open)return
  remember();closed=true;idx=-1;mouse=null;paused=false;measuring=false;chainTool="";chainPick=null;update()
 }
 function remove(i){
  if(i<0||i>=pts.length)return
  if(bulges.some(Boolean))return alert('Nokta silmeden önce yayları düz çizgilere dönüştür.')
  remember();pts.splice(i,1);idx=-1
  if(radii.length)radii.splice(i,1)
  if(pts.length<3)closed=false
  update()
 }
 function reset(tool,center=false){
  if(pts.length||mode!==tool||centered!==center)remember()
  mode=tool;centered=center;paused=false;measuring=false;pts=[];mouse=null;idx=-1;closed=false;queuePoint=[0,0];tilt=0
  radii=[];bulges=[];chainTool="";chainPick=null
  if(tool!=='polygon'&&cfg.open){delete cfg.open;delete cfg.thin}
  alert();update()
 }
 function numericShape(save){
  const {x,y,w,h,d,sides:n,radius,tilt:angle}=Object.fromEntries(qa('.sk-geom [data-prop]').map(e=>[e.dataset.prop,e.valueAsNumber]))
  if(mode==='regular')return makeRegular([x,y],radius,n,angle)
  if(curved(mode)){
   if(!valid([x,y])||!validCurve(w,h)||!Number.isFinite(angle)){
    if(save)alert(!valid([x,y])?'Merkez ±2000 mm içinde olmalı.':curveError())
    return false
   }
   if(save&&!closed)remember()
   pts=[[x,y],[x+w/2,y+h/2]];tilt=degrees(angle);closed=true;idx=-1
   if(save)update();else meta()
   return true
  }
  const circle=mode==='circle'
  if(!valid([x,y])||!(circle?d>0&&d<=4000:h>0&&h<=4000&&w>0&&w<=4000)){
   if(save)alert('Geçerli merkez ve pozitif ölçü gir.')
   return false
  }
  const newPoints=circle?[[x,y],[x+d/2,y]]:window.RectAnchor27.resize(pts,centered,{x,y,w,h})
  if(!circle&&!newPoints.every(valid)){
   if(save)alert('Dikdörtgen köşeleri ±2000 mm içinde olmalı.')
   return false
  }
  if(save&&!closed)remember()
  pts=newPoints.map(p=>p.map(round));closed=true;idx=-1
  if(!save&&!circle)window.RectAnchor27.sync(pts,qa('.sk-geom [data-prop]'))
  if(save)update();else meta()
  return true
 }
 function done(ok){
  if(!dialog.isConnected)return
  observer.disconnect();solid?.dispose();cancelAnimationFrame(rid);picture?.close();picture=null
  dialog.close();dialog.remove()
  if(!ok)onCancel?.()
 }
 async function apply(){
  if(busy)return
  if(editing>=0&&!commitDimension())return
  if(!pts.length&&!numericEdited&&!chainTool){
   if(pendingLoop())discardPending()
   else return alert('Eskiz boş. Bir profil çiz veya ölçü girip Ölçülerden çiz’e bas.')
  }
  for(const e of qa('input[required]')){
   if(e.closest('[data-index="-1"]'))continue
   if(!e.reportValidity())return
  }
  if(chainTool||buildTools[mode])return alert('Önce yayı veya şekli tamamla.')
  if(mode!=='polygon'&&(numericEdited||closed)&&!numericShape(true))return
  // Finishing an independent sketch must not invent an edge. Derive openness
  // from the drawn contour only when submitting, so a failed save stays editable.
  if(!standalone&&!closed&&mode==='polygon'&&pts.length>=3)seal()
  const openChain=standalone&&!closed&&mode==='polygon'&&pts.length>=2
  if(openChain&&contours.length!==1)return alert('Birden fazla profil varsa her profili kapat. Açık zinciri ayrı bir eskizde çizebilirsin.')
  if(openChain&&radii.some(Boolean))return alert('Köşe radyüslerini korumak için profili kapat.')
  if(!closed&&!openChain&&!(cfg.open&&pts.length>=2))return alert(standalone&&mode==='polygon'?'Çizgi için en az iki nokta seç.':'Önce profili tamamla.')
  if(cfg.open&&!standalone&&!(cfg.thin>=.01&&cfg.thin<=2000))return alert('Duvar kalınlığı 0,01 ile 2000 mm arasında olmalı.')
  if(contours.length>1&&cfg.thin)return alert('İç profil için önce ince duvar seçeneğini kapat.')
  if(cfg.kind==='revolve'&&cfg.axis==='line'&&(!cfg.axisPoints.every(valid)||dist(...cfg.axisPoints)<.01))return alert('Eksen için ±2000 mm içinde, en az 0,01 mm aralıklı iki nokta seç.')
  if(mode==='polygon'&&!pts.every(valid))return alert('Koordinatlar ±2000 mm içinde olmalı.')
  if(cfg.kind==='extrude'&&(!(Math.abs(cfg.length)>=.01)||Math.abs(cfg.length)>2000))return alert('Uzunluk 0,01 ile 2000 mm arasında olmalı.')
  if(cfg.kind==='revolve'&&!(cfg.angle>=.01&&cfg.angle<=360))return alert('Açı 0,01° ile 360° arasında olmalı.')
  if(Math.abs(cfg.z)>2000)return alert('Z ofseti ±2000 mm içinde olmalı.')
  alert();busy=true;dialog.inert=true;act('apply').textContent='Hesaplanıyor…'
  try{
   const list=profiles()
   list[current]=profile()
   const spec={...cfg,profile:list[0]}
   if(standalone)spec.open=openChain
   if(spec.kind!=='revolve'&&spec.axis==='line')spec.axis='y'
   if(spec.axis!=='line')delete spec.axisPoints
   if(spec.kind==='revolve')for(const k of ['start','endPlane','slopingStart','endOffset','taper','reverseLength'])delete spec[k]
   if(list.length>1)spec.innerProfiles=list.slice(1)
   else delete spec.innerProfiles
   if(spec.regions&&(spec.kind!=='extrude'||list.length!==(original.innerProfiles?.length||0)+1)){
    if(!confirm('Profil sayısı veya işlem türü değişti. Tüm konturlar etkinleştirilsin mi?')){
     busy=false;dialog.inert=false;refreshApply();return
    }
    delete spec.regions
   }
   if(blocks.length&&!spec.open)spec.blocks=cp(blocks)
   else delete spec.blocks
   if(guides.length)spec.guides=cp(guides)
   else delete spec.guides
   if(saved42&&compatible42(list)&&!spec.open)spec.relations=cp(saved42.rows)
   else if(saved42||spec.relations!=null){
    const same=(a,b)=>typeof a==='number'&&typeof b==='number'?Math.abs(a-b)<.00000051:
     a===b||a&&b&&typeof a==='object'&&typeof b==='object'&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>same(a[k],b[k]))
    if(saved42||!same(spec.profile,original.profile)||!same(spec.innerProfiles||[],original.innerProfiles||[])||!!spec.open!==!!original.open){
     if((saved42?.rows.length||spec.relations?.length)&&!confirm('Geometri değişti. Eskiz ilişkileri kaldırılarak devam edilsin mi?')){
      busy=false;dialog.inert=false;refreshApply();return
     }
     delete spec.relations
    }
   }
   if(lock29.checked&&detected29().length&&!spec.relations?.length)spec.relations=detected29()
   if(!spec.open)delete spec.open
   if(spec.thin==null)delete spec.thin
   if(spec.kind!=='extrude'||!['mid','through','face','offset','next','both','two'].includes(spec.end))delete spec.end
   else if(spec.end==='mid')spec.length=Math.abs(spec.length)
   if(spec.kind==='revolve'&&!(Math.abs(spec.length)>=.01&&Math.abs(spec.length)<=2000))spec.length=20
   if(spec.kind==='extrude'&&!(spec.angle>=.01&&spec.angle<=360))spec.angle=360
   const ok=await onApply(spec)
   if(ok===false)throw Error(standalone?'Eskiz kaydedilemedi. Çizgileri ve ölçüleri kontrol et.':'Katı oluşturulamadı. Eskizi ve ölçüleri kontrol et.')
   restoreView?.()
   done(true)
  }catch(e){
   alert(e.message||(standalone?'Eskiz kaydedilemedi.':'Katı oluşturulamadı.'))
   busy=false;dialog.inert=false;refreshApply()
  }
 }
 // Independent entity selection measures the real edges, never the tessellation.
 let selecting=false,chosenLoops=new Set()
 const picked=new Map()
 const selectionFilter=()=>q('[data-prop=pickFilter]').value
 const entityMode=()=>['edges','arc','line','node','guide'].includes(selectionFilter())
 function pickable(){
  const f=selectionFilter(),list=[]
  const point=(id,p)=>list.push({id,a:p,point:true,length:0,at:()=>p})
  if(f==='guide'){
   guides.forEach(({points},i)=>{
    if(points.length===1)point('g'+i,points[0])
    else list.push({...edgeList({points},true)[0],id:'g'+i})
   })
   return list
  }
  const loops=profiles()
  if(!closed&&mode==='polygon'&&pts.length>=2)loops[current]=profile()
  loops.forEach((p,i)=>{
   if(!p)return
   const open=!closed&&current===i,edges=edgeList(p,open)
   if(f==='node'){
    if(!p.points)point(i+'c',[p.x,p.y])
    if(open&&edges.length)point(i+'end',edges.at(-1).b)
    edges.forEach((e,j)=>{
     if(!e.loop)point(i+'v'+j,e.a)
     if(e.arc&&!e.loop)point(i+'c'+j,e.arc.center)
    })
   }else edges.forEach((e,j)=>{
    if(f==='edges'||f==='line'&&!e.arc&&!e.ellipse||f==='arc'&&e.arc)list.push({...e,id:i+'e'+j})
   })
  })
  return list
 }
 function samples(e){
  if(e.point)return [screen(e.a)]
  const n=e.ellipse?192:e.arc?Math.max(8,Math.ceil(Math.abs(e.arc.sweep)*30)):1
  return Array.from({length:n+1},(_,i)=>screen(e.at(i/n)))
 }
 function finishEntities(d,box){
  const cross=d.lasso||box[0][0]>box[1][0],hits=[]
  let best=10,one=null
  ctx.save();ctx.setTransform(1,0,0,1,0,0)
  ctx.beginPath();box.forEach((v,i)=>i?ctx.lineTo(...v):ctx.moveTo(...v));ctx.closePath()
  try{
   for(const e of pickable()){
    const path=samples(e)
    if(!d.moved){
     for(let i=0;i<path.length;i++){
      const a=path[i],b=path[i+1]||a,x=b[0]-a[0],y=b[1]-a[1]
      const t=clamp(((d.pos[0]-a[0])*x+(d.pos[1]-a[1])*y)/(x*x+y*y||1),0,1)
      const delta=dist(d.pos,lerp(a,b,t))
      if(delta<best){best=delta;one=e}
     }
     continue
    }
    const inside=v=>ctx.isPointInPath(...v,'evenodd')
    if(!cross?path.every(inside):path.some(inside)||path.some((v,i)=>i&&box.some((a,j)=>{
     const x=intersect(path[i-1],v,a,box[(j+1)%box.length])
     return x&&within(x.t)&&within(x.u)
    })))hits.push(e)
   }
  }catch(e){return alert(e.message)}
  finally{ctx.restore()}
  if(d.moved&&!d.add)picked.clear()
  if(one){if(picked.has(one.id))picked.delete(one.id);else hits.push(one)}
  hits.forEach(e=>picked.set(e.id,e))
  selectionCount()
 }
 function selectable(p,i){
  const f=selectionFilter()
  return p&&(f==='all'||f==='holes'&&i>0||p.type===f)
 }
 function selectionCount(){
  act('pickTransform').hidden=act('pickBlock').hidden=entityMode()
  if(entityMode()){
   const items=[...picked.values()],total=items.reduce((s,e)=>s+e.length,0)
   const point=items.length===1&&items[0].point
   const v=point?items[0].a.map(pretty).join(' · '):items.length===2&&items.every(e=>e.point)?pretty(dist(items[0].a,items[1].a)):(items.some(e=>e.ellipse)?'≈ ':'')+pretty(total)
   q('.sk-npicked').textContent=items.length+' öğe'+(items.length?' · '+v+' mm':'')
   redraw();return
  }
  const n=chosenLoops.size
  q('.sk-npicked').textContent=n+' profil'
  act('pickTransform').disabled=act('pickBlock').disabled=!n
  redraw()
 }
 function selectionMode(enable){
  if(enable&&(!closed||cfg.open)){
   if(!guides.length&&!(mode==='polygon'&&pts.length>1))return alert('Önce bir profil veya yardımcı öğe oluştur.')
   q('[data-prop=pickFilter]').value=guides.length?'guide':'edges'
  }
  selecting=enable;picked.clear()
  if(enable){
   if(cutting)cutTool(false)
   chosenLoops.clear();measuring=false;guideTool='';guideBase=null;hover=-1;mouse=null
   toggleMore(false);toggleModify(false)
  }
  q('.sk-pickbar').hidden=!enable;act('pick').classList.toggle('active',enable)
  selectionCount()
  canvas.style.cursor=enable?'crosshair':'default';alert();meta()
 }
 function selectionBox(d){
  const [x,y]=d.pos,[u,v]=d.pick.at(-1)
  return d.lasso?d.pick:[[x,y],[u,y],[u,v],[x,v]]
 }
 function displaySelection(line){
  ctx.save()
  for(const e of picked.values()){
   const vs=samples(e)
   if(e.point){
    ctx.beginPath();ctx.arc(...vs[0],5,0,tau);ctx.fillStyle='#ba5212';ctx.fill()
   }else{
    ctx.beginPath();vs.forEach((v,i)=>i?ctx.lineTo(...v):ctx.moveTo(...v))
    ctx.strokeStyle='#ba5212';ctx.lineWidth=3.2;ctx.stroke()
   }
  }
  const items=profiles()
  for(const i of chosenLoops){
   if(!items[i])continue
   ctx.beginPath();trace(ctx,items[i])
   ctx.strokeStyle='#b95a12';ctx.lineWidth=3;ctx.stroke()
   ctx.fillStyle='#e8a22c24';ctx.fill()
  }
  if(drag?.pick&&drag.moved){
   const box=selectionBox(drag),cross=drag.lasso||box[0][0]>box[1][0]
   ctx.beginPath();box.forEach((v,i)=>i?ctx.lineTo(...v):ctx.moveTo(...v));ctx.closePath()
   ctx.strokeStyle=cross?'#127355':'#176cc0';ctx.fillStyle=cross?'#22b58620':'#1983e324'
   ctx.setLineDash(cross?[6,4]:[]);ctx.lineWidth=1.5;ctx.stroke();ctx.fill('evenodd')
  }
  ctx.restore()
 }
 // Sample true circular, tangent fillet and ellipse edges for selection only. Solid geometry
 // is untouched. A right-to-left rectangle or lasso also admits edge crossings.
 function selectionOutline(p){
  if(p.points&&p.bulges)return sample(p).map(screen)
  if(p.points&&p.radii?.some(Boolean)||p.points&&p.r){
   const info=smoothInfo(p),n=p.points.length
   if(!info)return p.points.map(screen)
   return p.points.flatMap((v,i)=>{
    if(!info.radii[i])return [screen(v)]
    const a=p.points[(i+n-1)%n],b=p.points[(i+1)%n]
    const arc=arcInfo(lerp(v,a,info.cuts[i]/dist(a,v)),lerp(v,b,info.cuts[i]/dist(b,v)),Math.tan(info.angles[i]/4))
    return arc?Array.from({length:33},(_,k)=>screen(arc.at(k/32))):[screen(v)]
   })
  }
  if(p.points)return p.points.map(screen)
  const [a,b]=p.type==='circle'?[p.r,p.r]:curveSize(p).map(v=>v/2)
  const pos=(x,y)=>screen(rotate([p.x+x,p.y+y],p.angle||0,[p.x,p.y]))
  if(p.type==='slot')return [1,-1].flatMap(sign=>Array.from({length:65},(_,i)=>{
   const angle=(i/64-.5)*Math.PI
   return pos(sign*(a-b+b*Math.cos(angle)),sign*b*Math.sin(angle))
  }))
  return Array.from({length:144},(_,i)=>pos(a*Math.cos(i*Math.PI/72),b*Math.sin(i*Math.PI/72)))
 }
 function finishSelect(d){
  const box=selectionBox(d)
  if(d.moved&&box.length<3)return
  if(entityMode())return finishEntities(d,box)
  const items=profiles(),hits=[]
  const crosses=d.lasso||box[0][0]>box[1][0]
  ctx.save();ctx.setTransform(1,0,0,1,0,0)
  if(d.moved){
   ctx.beginPath();box.forEach((v,i)=>i?ctx.lineTo(...v):ctx.moveTo(...v));ctx.closePath()
  }
  for(let i=items.length-1;i>=0;i--){
   const p=items[i]
   if(!selectable(p,i))continue
   if(!d.moved){
    ctx.beginPath();trace(ctx,p);ctx.lineWidth=12
    if(ctx.isPointInStroke(...d.pos)||ctx.isPointInPath(...d.pos)){hits.push(i);break}
    continue
   }
   const path=selectionOutline(p)
   const inside=v=>ctx.isPointInPath(...v,'evenodd')
   if(!crosses?path.every(inside):path.some(inside)||path.some((a,k)=>box.some((v,j)=>{
    const x=intersect(a,path[(k+1)%path.length],v,box[(j+1)%box.length])
    return x&&within(x.t)&&within(x.u)
   })))hits.push(i)
  }
  ctx.restore()
  if(d.moved&&!d.add)chosenLoops.clear()
  for(const i of hits){
   if(chosenLoops.has(i)&&!d.moved)chosenLoops.delete(i)
   else chosenLoops.add(i)
  }
  selectionCount()
 }
 function handleSelection(key){
  if(key==='pick'||key==='pickDone')return selectionMode(!selecting)
  if(key==='pickInvert'){
   if(entityMode()){
    try{
     const rest=pickable().filter(e=>!picked.has(e.id))
     picked.clear();rest.forEach(e=>picked.set(e.id,e));selectionCount()
    }catch(e){alert(e.message)}
    return
   }
   const next=new Set()
   profiles().forEach((p,i)=>{if(selectable(p,i)&&!chosenLoops.has(i))next.add(i)})
   chosenLoops=next;selectionCount();return
  }
  if(!chosenLoops.size)return
  selectionMode(false);toggleModify(true)
  if(key==='pickBlock'){
   modifyField('blockId').value='-1';blockForm()
   const panel=q('.sk-block');panel.open=true
   const labels=qa('[data-member]')
   for(const el of labels)el.checked=chosenLoops.has(+el.dataset.member)&&!el.disabled
   if(labels.some(el=>chosenLoops.has(+el.dataset.member)&&el.disabled))alert('Başka bloktaki profiller eklenmedi.')
   panel.scrollIntoView({block:'nearest'})
  }else modifyField('scope').value='selected'
 }
 // Construction lines can overlap freely. A profile remains one continuous chain.
 // Keep trim fragments as guides until the user joins a closed path explicitly.
 let cutting=false,cornerPick=null,probe=null
 const trimMode=()=>q('[data-prop=trimMode]').value
 const cutHints={
  nearest:'Yardımcı çizgiye tıkla veya kırpılacak aralıkların üzerinden sürükle',
  inner:'İlk ve son kesişim arasını silmek için yardımcı çizgiyi seç',
  outer:'İlk ve son kesişim arasını tutmak için yardımcı çizgiyi seç',
  extend:'Kesişime uzatılacak yardımcı çizginin ucuna yakın tıkla',
  corner:'Köşede kalacak tarafları seç · Önce ilk yardımcı çizgiye tıkla',
  adjust:'Düz profil kenarında değişecek uca yakın tıkla · En yakın yardımcı çizgiye taşınır',
  chain:'Uç uca eklenmiş kapalı yardımcı çizgilerden birini seç'
 }
 function cutHint(){
  return cornerPick?'İkinci yardımcı çizginin kalacak tarafını seç':cutHints[trimMode()]
 }
 function cutTool(state){
  cutting=state;cornerPick=probe=null;mouse=null;hover=-1
  if(state){
   measuring=false;guideTool='';guideBase=null
   toggleMore(false);toggleModify(false)
  }
  q('.sk-cut').hidden=!state;act('powerTrim').classList.toggle('active',state)
  canvas.style.cursor=state?'crosshair':'default'
  alert();meta()
 }
 function closest(v){
  const edges=trimMode()==='adjust'
  const shape=edges?profile():null
  if(edges&&(!shape.points||shape.radii||buildTools[mode]))return null
  const lines=edges?shape.points.map((p,i)=>[p,shape.points[(i+1)%shape.points.length]]):guides.map(g=>g.points)
  let best=10/scale,hit=null
  lines.forEach(([a,b],i)=>{
   if(!b||edges&&(shape.bulges?.[i]||!closed&&i===lines.length-1))return
   const l=dist(a,b)**2
   if(!l)return
   const t=clamp(((v[0]-a[0])*(b[0]-a[0])+(v[1]-a[1])*(b[1]-a[1]))/l,0,1)
   const d=dist(v,lerp(a,b,t))
   if(d<best){best=d;hit={i,t,a,b}}
  })
  return hit
 }
 function cuts({i,a,b},adjust=false){
  const hits=[]
  const edge=(u,v)=>{
   const x=intersect(a,b,u,v)
   if(x&&within(x.u))hits.push(x.t)
  }
  guides.forEach((g,n)=>{if((adjust||n!==i)&&g.points.length===2)edge(...g.points)})
  if(!adjust)profiles().forEach(p=>{
   if(!p)return
   try{for(const e of edgeList(p))hits.push(...lineCuts(a,b,e))}
   catch(e){alert(e.message)}
  })
  return hits.sort((x,y)=>x-y).filter((t,i,arr)=>!i||Math.abs(t-arr[i-1])>1.e-8)
 }
 function slice(hit){
  const {a,b,t}=hit,kind=trimMode(),all=cuts(hit,kind==='adjust')
  const mid=all.filter(x=>x>1e-8&&x<1-1e-8)
  if(kind==='extend'||kind==='adjust'){
   const start=t<.5,base=start?0:1
   const bounds=all.filter(v=>kind==='extend'?(start?v< -1e-8:v>1+1e-8):
      (start?v<1-1e-8:v>1e-8)&&Math.abs(v-base)>1e-8)
   const next=bounds.sort((a,b)=>Math.abs(a-base)-Math.abs(b-base))[0]
   if(next===undefined)return []
   return [[base,next]]
  }
  if(kind==='outer'||kind==='inner'){
   if(mid.length<2)return []
   return kind==='outer'?[[0,mid[0]],[mid.at(-1),1]]:[[mid[0],mid.at(-1)]]
  }
  if(kind==='chain'||kind==='chainOpen'||kind==='corner')return [[0,1]]
  return [[mid.filter(x=>x<t).at(-1)??0,mid.find(x=>x>=t)??1]]
 }
 function showCuts(line){
  const marked=drag?.cut?.hits,items=marked?.length?marked:probe?[probe]:[]
  if(cornerPick)line(screen(cornerPick.a),screen(cornerPick.b),'#1268ba',3.2)
  for(const hit of items){
   const {a,b}=hit
   for(const [u,v] of hit.ranges)line(screen(lerp(a,b,u)),screen(lerp(a,b,v)),['extend','adjust','chain','chainOpen'].includes(trimMode())?'#07855c':'#d44826',3.6)
  }
  if(drag?.cut?.trail.length>1){
   const trail=drag.cut.trail
   ctx.setLineDash([3,4])
   for(let i=1;i<trail.length;i++)line(screen(trail[i-1]),screen(trail[i]),'#c0582c',1.2)
   ctx.setLineDash([])
  }
 }
 function pickTrim(pos){
  const hit=closest(coords(...pos))
  probe=hit?{...hit,ranges:slice(hit)}:null
  return probe
 }
 function sweepTrim(d,v){
  const {trail,hits}=d.cut
  if(trimMode()!=='nearest'||dist(trail.at(-1),v)<1e-7)return
  guides.forEach(({points:[a,b]},i)=>{
   if(!b)return
   const x=intersect(a,b,trail.at(-1),v)
   if(!x||!within(x.t)||!within(x.u))return
   const hit={i,a,b,t:x.t},ranges=slice(hit)
   if(!hits.some(h=>h.i===i&&h.ranges[0][0]===ranges[0][0]))hits.push({...hit,ranges})
  })
  if(trail.length>=512)trail.shift()
  trail.push(v)
 }
 function joinGuide(hit){
  const {i,a,b}=hit,path=[a,b],used=new Set([i])
  while(dist(path[0],path.at(-1))>1.e-6){
   const next=[]
   guides.forEach((g,n)=>{
    if(used.has(n)||g.points.length!==2)return
    for(const k of [0,1])if(dist(g.points[k],path.at(-1))<1.e-6)next.push([n,g.points[1-k]])
   })
   if(next.length!==1)return alert('Çizgiler uç uca kapanmalı. Boşluk ve çatalları kontrol et.')
   used.add(next[0][0]);path.push(next[0][1])
  }
  path.pop()
  const p={type:'polygon',points:cp(path)}
  if(path.length<3||!good(p))return alert('Yardımcı çizgiler geçerli bir çevrim oluşturmadı.')
  if(closed&&contours.length>=25)return alert('En fazla 24 iç profil eklenebilir.')
  if(!closed&&pts.length)return alert('Önce çizimi tamamla veya profili temizle.')
  if(closed)copies([p]);else replaceProfile(p)
  cutTool(false)
 }
 function applyCut(d){
  const hits=d.moved&&trimMode()==='nearest'?d.cut.hits:[d.cut.hit].filter(Boolean)
  probe=null
  if(!hits.length)return alert(trimMode()==='adjust'?'Keskin köşeli düz bir profil kenarına tıkla.':'Önce Diğer menüsünden yardımcı çizgi çiz ve çizgiye tıkla.')
  const hit=hits[0],{i,t,a,b,ranges}=hit
  const kind=trimMode(),out=cp(guides)
  if(kind==='chain')return joinGuide(hit)
  if(kind==='chainOpen'){
   if(!standalone||closed||pts.length||contours.length!==1)return alert('Açık zincir için boş bir bağımsız eskiz aç.')
   try{
    const points=openGuidePath(guides,i)
    if(points.length>128||!points.every(valid))return alert('Zincir çizim sınırının dışında.')
    remember();setProfile({type:'polygon',points})
    closed=false;cfg.open=true;delete cfg.thin
    cutTool(false);update()
   }catch(e){alert(e.message)}
   return
  }
  if(!ranges.length)return alert('Uygun kesişim yok. Sınırlar için yardımcı çizgileri kontrol et.')
  if(kind==='corner'){
   if(!cornerPick){cornerPick=hit;alert();meta();return}
   const other=cornerPick
   const cross=intersect(a,b,other.a,other.b)
   if(!cross||other.i===i)return alert('Paralel olmayan ikinci bir çizgi seç.')
   const v=lerp(a,b,cross.t)
   out[i].points[t<cross.t?1:0]=v
   out[other.i].points[other.t<cross.u?1:0]=v
  }else if(kind==='extend'||kind==='adjust'){
   const [k,x]=ranges[0],end=lerp(a,b,x)
   if(kind==='adjust'){
    const p=profile(),j=(i+k)%p.points.length
    p.points[j]=end
    if(!valid(end)||closed&&!good(p)||!closed&&dist(p.points[i],p.points[i+1])<.01)return alert('Kenar konumu geçersiz.')
    remember();pts=p.points;mode='polygon';centered=false;idx=j;update();return
   }
   out[i].points[k]=end
  }else{
   const indices=[...new Set(hits.map(h=>h.i))].sort((a,b)=>b-a)
   for(const n of indices){
    const spans=hits.filter(h=>h.i===n).flatMap(h=>h.ranges).sort((x,y)=>x[0]-y[0])
    const pieces=[],g=out[n],[a,b]=g.points
    let last=0
    for(const [lo,hi] of [...spans,[1,1]]){
     if((lo-last)*dist(a,b)>=.00001)pieces.push({...g,points:[lerp(a,b,last),lerp(a,b,lo)]})
     last=hi
    }
    out.splice(n,1,...pieces)
   }
  }
  if(out.length>64||out.some(g=>!g.points.every(valid)||g.points.length===2&&dist(...g.points)<.00001))return alert('Çizgi sınırı aşıldı veya bir uç çakışıyor.')
  remember();guides=out;cornerPick=null;meta()
 }
 const local=e=>{const b=canvas.getBoundingClientRect();return fromDisplay([e.clientX-b.left,e.clientY-b.top])}
 const hit=p=>handles().findIndex(a=>(solid?.map?.distance(screen(a),p)??dist(screen(a),p))<10)
 canvas.addEventListener('wheel',e=>{
  e.preventDefault()
  if(editing>=0||drag)return
  manualFrame=true
  const p=local(e),before=coords(...p)
  scale=clamp(scale*Math.exp(clamp(-e.deltaY*.0015,-.65,.65)),.03,500)
  const after=coords(...p)
  cx+=before[0]-after[0];cy+=before[1]-after[1];redraw()
 },{passive:false})
 canvas.oncontextmenu=e=>e.preventDefault()
 canvas.onauxclick=e=>e.preventDefault()
 canvas.onpointerdown=e=>{
  if(drag||busy||![0,1,2].includes(e.button))return
  if(editing>=0)closeDimension()
  e.preventDefault();canvas.focus();canvas.setPointerCapture(e.pointerId)
  if(solid&&e.button===1&&!e.ctrlKey){
   mouse=null;canvas.style.cursor='grabbing'
   drag={orbit:true,id:e.pointerId,x:e.clientX,y:e.clientY,pan:true,cx,cy}
   return
  }
  const pos=local(e),pan=e.button===1||e.button===2
  const i=guideTool||chainTool||measuring?-1:hit(pos),edge=pan||guideTool||chainTool?-1:pickDimension(pos)
  if(pan)canvas.style.cursor='grabbing'
  drag={pos,i,pan,edge,id:e.pointerId,cx,cy,before:snapShot(),moved:false}
  if(!pan&&selecting){drag.pick=[pos];drag.lasso=q('[data-prop=pickForm]').value==='lasso';drag.add=e.shiftKey}
  if(!pan&&cutting)drag.cut={hit:pickTrim(pos),hits:[],trail:[coords(...pos)]}
 }
 canvas.onpointermove=e=>{
  if(editing>=0)return
  if(drag?.orbit){
   if(e.pointerId!==drag.id)return
   solid.orbit(e.clientX-drag.x,e.clientY-drag.y)
   drag.x=e.clientX;drag.y=e.clientY
   redraw();return
  }
  if(!liveBox.hidden)return
  const pos=local(e),p=point(...pos,e.shiftKey,e.ctrlKey||e.metaKey)
  mouse=p;cursor(p)
  if(!drag){
   if(selecting)return
   if(cutting){pickTrim(pos);redraw();return}
   if(guideTool||chainTool){canvas.style.cursor='crosshair';redraw();return}
   if(measuring&&dims34){
    mouse=coords(...pos);hover=-1
    const box=!chosen34.length&&label34(toDisplay(pos))
    canvas.style.cursor=box?(box.first.reference||box.second&&!pair42(box))?'help':'pointer':'crosshair';redraw();return
   }
   const node=!measuring&&hit(pos)>=0
   hover=node?-1:pickDimension(pos)
   canvas.style.cursor=node?'grab':hover>=0?'pointer':closed||paused?'default':'crosshair';redraw();return
  }
  if(drag.id!==e.pointerId)return
  const dx=pos[0]-drag.pos[0],dy=pos[1]-drag.pos[1]
  if(!drag.moved&&Math.hypot(dx,dy)<3)return
  drag.moved=true
  hover=-1
  if(drag.pick){
   if(!drag.lasso)drag.pick[1]=pos
   else if(drag.pick.length<256&&dist(drag.pick.at(-1),pos)>1.5)drag.pick.push(pos)
   redraw();return
  }
  if(drag.cut){sweepTrim(drag,coords(...pos));redraw();return}
  if(drag.pan){
   manualFrame=true
   cx=drag.cx-dx/scale;cy=drag.cy+dy/scale;mouse=null;canvas.style.cursor='grabbing'
  }else if(drag.i>=0&&valid(p)){
   const i=drag.i
   if(mode==='rect'&&closed&&centered){
    // The opposite handle follows the pointer about the original center.
    // Use the start of the drag so snap and rounding cannot accumulate drift.
    const [a,b]=drag.before.pts
    const opposite=p.map((v,k)=>round(a[k]+b[k]-v))
    if(!valid(opposite)||opposite.some((v,k)=>Math.abs(v-p[k])<.01-1e-8))return
    pts[1-i]=opposite
   }
   if((mode==='circle'||curved(mode))&&i===0&&closed){
    pts[1]=p.map((v,k)=>round(v+drag.before.pts[1][k]-drag.before.pts[0][k]))
   }
   if(curved(mode)&&i===1){
    const r=rotate(p,-tilt,pts[0]).map((n,k)=>Math.abs(n-pts[0][k]))
    if(!validCurve(2*r[0],2*r[1]))return
    pts[i]=r.map((n,k)=>n+pts[0][k])
   }else pts[i]=p
   idx=i;meta()
  }
  redraw()
 }
 canvas.onpointerup=e=>{
  if(!drag||e.pointerId!==drag.id)return
  const d=drag;drag=null
  if(d.orbit){canvas.style.cursor='crosshair';redraw();return}
  if(d.pick){finishSelect(d);redraw();return}
  if(d.cut){
   if(d.moved)sweepTrim(d,coords(...local(e)))
   applyCut(d);redraw();return
  }
  if(measuring&&dims34&&!d.pan){
   if(!d.moved)select34(d.pos)
   return
  }
  if(closed&&!guideTool&&!d.moved&&!d.pan&&contours.length>1){
   // Canvas paths are drawn in CSS pixels, even with a high-DPI backing store.
   ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.lineWidth=12
   let hit=-1,inside=-1
   for(let i=contours.length-1;i>=0;i--){
    if(i===current)continue
    ctx.beginPath();trace(ctx,contours[i])
    if(ctx.isPointInStroke(...d.pos)){hit=i;break}
    // On a face the first contour can be an independent hole, too.
    if(inside<0&&(i>0||faceProfiles)&&ctx.isPointInPath(...d.pos))inside=i
   }
   ctx.restore()
   if(hit<0)hit=inside
   if(hit!==-1&&(e.altKey||d.edge<0&&d.i<0&&!measuring))return switchLoop(hit)
  }
  if(d.pan){canvas.style.cursor='default';mouse=null;redraw();return}
  const p=point(...local(e),e.shiftKey,e.ctrlKey||e.metaKey)
  if(chainTool){if(!d.moved)chainPoint(p);return}
  if(guideTool){
   if(!valid(p))return alert('Yardımcı nokta ±2000 mm içinde olmalı.')
   if(guides.length>=64)return alert('En fazla 64 yardımcı öğe kullanılabilir.')
   if(guideTool!=='point'&&!guideBase){guideBase=p;alert();meta();return}
   if(guideBase&&dist(p,guideBase)<.01)return alert('Çizginin sonu başlangıçtan farklı olmalı.')
   remember();guides.push({kind:guideTool,points:guideBase?[guideBase,p]:[p]})
   guideTool='';guideBase=null;mouse=null;meta();return
  }
  if(!d.moved&&d.edge>=0&&(d.i<0||mode==='circle'&&d.i===1))return editDimension(d.edge,d.pos)
  if(measuring)return
  if(d.i>=0){
   if(!d.moved&&d.i===0&&!closed&&!paused&&pts.length>=3)return seal()
   if(d.moved&&pts.some((p,k)=>dist(p,d.before.pts[k])>0))remember(d.before)
   idx=d.i;update()
  }else if(!closed&&!paused){
   if(mode!=='polygon'&&!pts.length&&d.moved)addPoint(point(...d.pos,false))
   addPoint(p)
  }else{idx=-1;markNode(idx);redraw()}
 }
 function cancelDrag(){
  const d=drag;drag=null
  if(d.pan){cx=d.cx;cy=d.cy}
  else{pts=d.before.pts;idx=d.before.idx}
  if(canvas.hasPointerCapture(d.id))canvas.releasePointerCapture(d.id)
  canvas.style.cursor='default';mouse=null;update()
 }
 canvas.onlostpointercapture=e=>{if(drag?.id===e.pointerId)cancelDrag()}
 canvas.onpointerleave=()=>{if(!drag){mouse=null;hover=-1;redraw()}}
 dialog.addEventListener('pointerdown',e=>{
  if(!liveBox.hidden&&!e.target.closest('.sk-live29'))dismiss29()
  if(editing>=0&&!e.target.closest('.sk-dimension,[data-sk="apply"]'))closeDimension()
  if(!modify.hidden&&!e.target.closest('.sk-modify,[data-sk="modify"]'))toggleModify(false)
  if(!more.hidden&&!e.target.closest('.sk-more,[data-sk="more"]'))toggleMore(false)
 })
 dialog.addEventListener('focusin',e=>{
  const el=e.target
  if(!el.matches('.sk-geom input'))return
  el.saved=false
  const n=el.closest('[data-index]')
  if(n){idx=Number(n.dataset.index);markNode(idx);redraw()}
 })
 dialog.addEventListener('input',e=>{
  const el=e.target,key=el.dataset.prop
  if(!closed&&mode!=='polygon'&&!buildTools[mode]&&el.closest('.sk-geom')&&key){
   numericEdited=true
   act('clear').disabled=false
   act('newloop').disabled=!!cfg.open||contours.length>=25
  }
  if(key==='picture'){alert();readPicture(el);return}
  if(key?.startsWith('picture')){redraw();return}
  if(key==='pickFilter'){
   if(!closed&&!entityMode()){el.value='edges';alert('Tam profil seçimi için önce profili kapat.')}
   picked.clear();chosenLoops.clear();selectionCount();return
  }
  if(key==='blockId'){blockForm();return}
  if(key==='blockFile'){readBlock(el);return}
  if(key==='trimMode'){cornerPick=probe=null;alert();meta();return}
  if(key==='dual'){q('[data-dual]').hidden=!el.checked;return}
  if(key==='pivot'){q('[data-custom]').hidden=el.value!=='custom';return}
  if(key==='mirrorAxis'){q('[data-axis]').hidden=el.value!=='custom';return}
  if(key==='grid2'){q('[data-grid]').hidden=!el.checked;return}
  if(key==='polar'){q('[data-polar]').hidden=!el.checked;return}
  if(key==='guideId'){guideForm();return}
  if(key==='edgeOp'){resetEdge();return}
  if(el===picker)return switchLoop(+picker.value)
  if(key==='open'){
   remember()
   if(el.checked){cfg.open=true;if(!standalone)cfg.thin=cfg.thin||2}
   else{delete cfg.open;delete cfg.thin}
   update();return
  }
  if(key==='thin'){cfg.thin=el.valueAsNumber;redraw();return}
  const value=el.type==='number'?el.valueAsNumber:el.value
  alert()
  if(typeof value==='number'&&!Number.isFinite(value))return
  if(el.closest('.sk-op')){
   if(key==='axis'){
    if(value.startsWith('guide')){
     cfg.axis='line';cfg.axisPoints=cp(guides[Number(value.slice(5))].points)
    }else{
     cfg.axis=value
     if(value==='line')cfg.axisPoints??=[[0,0],[0,20]]
    }
    settings();redraw();return
   }
   if(key?.startsWith('turnPt')){
    const i=Number(key.slice(6));cfg.axisPoints[i>>1][i%2]=value;redraw();return
   }
   if(key==='direction')cfg.length=Number(value)*Math.abs(cfg.length)
   else if(key==='length'&&el.dataset.unsigned)cfg.length=Number(q('.sk-op [data-prop="direction"]').value)*Math.abs(value)
   else cfg[key]=value
   if(key==='end'){
    if(!['face','offset'].includes(value)){delete cfg.endPlane;delete cfg.endOffset}
    settings()
   }
   redraw()
  }else if(el.closest('.sk-geom')){
   if(!closed&&key==='sides'&&Number.isInteger(value)&&value>=3&&value<=128){sides=value;redraw();return}
   if(!closed&&key==='tilt'){tilt=degrees(value);redraw();return}
   const node=el.closest('[data-index]')
   if(node&&node.dataset.index==='-1'){queuePoint[Number(el.dataset.axis)]=value;return}
   if(!node&&!closed)return
   if(!el.saved){remember();el.saved=true}
   if(node){pts[Number(node.dataset.index)][Number(el.dataset.axis)]=round(value);meta()}
   else if(closed)numericShape(false)
  }else if(el.matches('.sk-grid select')||key==='loop')redraw()
 })
 function addNumeric(){
  const fields=qa('[data-index="-1"] input')
  if(fields.length!==2||!fields.every(el=>el.reportValidity()))return
  const p=fields.map(el=>round(el.valueAsNumber))
  if(chainTool)chainPoint(p);else addPoint(p)
  q('[data-index="-1"] input')?.select()
 }
 function trim(){
  const i=editing,points=profile().points
  if(!points)return
  if(radii.some(Boolean))return alert('Kırpmadan önce köşe radyüslerini sıfırla.')
  remember()
  // A sketch currently holds one connected contour. Removing an interior edge
  // from an open chain would create two independent profiles.
  pts=closed?[...points.slice(i+1),...points.slice(0,i+1)]:i===0?points.slice(1):points.slice(0,-1)
  mode='polygon';centered=false;closed=false;idx=-1;paused=false;measuring=false
  queuePoint=[...pts.at(-1)];closeDimension();update()
 }
 function resetEdge(){
  const key=q('[data-prop=edgeOp]').value,a=q('[data-prop=arcA]'),b=q('[data-prop=arcB]')
  a.hidden=['straight','tangent'].includes(key);b.hidden=key!=='third'
  const p=profile().points
  if(!p)return
  const start=p[editing],end=p[(editing+1)%p.length]
  const len=dist(start,end),k=bulges[editing]||0
  a.value=key==='sag'?round(k?k*len/2:len/4):key==='extend'?5:0;b.value=0
  const arc=arcInfo(start,end,k)
  if(key==='arcRadius')a.value=arc?Math.sign(k)*arc.r:len/2
  if(key==='arcLength')a.value=arc?arc.r*arc.sweep:len*Math.PI/2
  if(key==='third'){
   a.value=round((start[0]+end[0]+(end[1]-start[1])/2)/2)
   b.value=round((start[1]+end[1]-(end[0]-start[0])/2)/2)
  }
  q('.sk-explain').textContent=({arcRadius:'Kısa yay. Negatif yarıçap karşı tarafa yönelir.',arcLength:'Mutlak uzunluk kirişten büyük olmalı. Yön için işareti değiştir.',sag:'Pozitif değer kenarın sağına, negatif soluna eğilir.',center:'Merkezin kiriş ortasından sola uzaklığı. Sıfır yarım daire verir.',third:'Yay üzerindeki üçüncü noktanın X ve '+second()+' koordinatları.',tangent:'Başlangıç yönü önceki doğru veya yayın bitiş teğetinden alınır.',extend:'Son ucu uzat veya kısalt.',straight:'Yay yerine iki uç arasına çizgi yerleştir.'})[key]
 }
 function edgeChange(splitAt=false){
  const i=editing,p=profile(),u=p.points,j=(i+1)%u.length,a=u[i],b=u[j],d=dist(a,b)
  const key=q('[data-prop=edgeOp]').value,x=q('[data-prop=arcA]').valueAsNumber,y=q('[data-prop=arcB]').valueAsNumber
  const dx=b[0]-a[0],dy=b[1]-a[1]
  const B=p.bulges||u.map(()=>0)
  if(splitAt){
   const len=q('[data-prop=breakAt]').valueAsNumber
   const arc=arcInfo(a,b,B[i]),length=arc?Math.abs(arc.sweep)*arc.r:d,t=len/length
   if(!(len>=.01&&length-len>=.01)||u.length>=128)return alert('Her parça en az 0,01 mm olmalı ve toplam 128 nokta aşılmamalı.')
   u.splice(i+1,0,arc?arc.at(t).map(round):lerp(a,b,t))
   B.splice(i,1,...(arc?[t,1-t].map(x=>Math.tan(x*arc.sweep/4)):[0,0]))
  }else if(key==='extend'){
   if(!Number.isFinite(x)||d+x<.01||B[i])return alert('Düz kenarın kalan uzunluğu en az 0,01 mm olmalı.')
   u[j]=b.map((n,k)=>round(n+(b[k]-a[k])*x/d))
  }else{
   let k=0
   if(key==='sag')k=x*2/d
   if(key==='arcRadius'){
    if(!(Math.abs(x)>=d/2&&Math.abs(x)<=2000))return alert('Yarıçap kirişin yarısından küçük olamaz.')
    k=Math.sign(x)*d/(2*(Math.abs(x)+Math.sqrt(x*x-d*d/4)))
   }
   if(key==='arcLength'){
    if(!Number.isFinite(x)||Math.abs(x)<=d)return alert('Yay uzunluğu kirişten büyük olmalı.')
    let lo=0,hi=100
    for(let n=0;n<64;n++){
     const mid=(hi+lo)/2,a=d*(1+mid*mid)*Math.atan(mid)/mid
     if(a<Math.abs(x))lo=mid;else hi=mid
    }
    if(hi===100)return alert('Yay bu kiriş için fazla uzun.')
    k=hi*Math.sign(x)
   }
   if(key==='center')k=x===0?1:Math.sign(x)*d/(2*(Math.hypot(x,d/2)+Math.abs(x)))
   if(key==='third'){
    const cross=dx*(y-a[1])-dy*(x-a[0]),dot=(x-a[0])*(x-b[0])+(y-a[1])*(y-b[1])
    if(!Number.isFinite(cross)||Math.abs(cross)<1e-8)return alert('Üçüncü nokta kiriş dışında olmalı.')
    k=-Math.sign(cross)*Math.tan((Math.PI-Math.atan2(Math.abs(cross),dot))/2)
   }
   if(key==='tangent'){
    const n=(i+u.length-1)%u.length,v=u[n],previous=arcInfo(v,a,B[n])
    const tx=previous?(previous.center[1]-a[1])*Math.sign(previous.sweep):a[0]-v[0]
    const ty=previous?(a[0]-previous.center[0])*Math.sign(previous.sweep):a[1]-v[1]
    k=Math.tan(Math.atan2(tx*dy-ty*dx,tx*dx+ty*dy)/2)
   }
   if(key!=='straight'&&(!Number.isFinite(k)||Math.abs(k)>100||Math.abs(k)*d<.00002||arcInfo(a,b,k).r>2000||arcInfo(a,b,k).r<.01))return alert('Yay yarıçapı 0,01 ile 2000 mm arasında olmalı.')
   B[i]=k
  }
  if(!u.every(valid)||u.some((a,i)=>dist(a,u[(i+1)%u.length])<.01))return alert('Köşe konumlarını ve kenar uzunluklarını kontrol et.')
  remember();pts=u;mode='polygon';centered=false;idx=-1;bulges=B.some(Boolean)?B:[]
  closeDimension();update()
 }
 function split(){
  const n=q('[data-prop="splitCount"]').valueAsNumber,points=profile().points
  const i=editing,j=(i+1)%points.length,a=points[i],b=points[j]
  if(!Number.isInteger(n)||n<2||points.length+n-1>128)return alert('En az 2 parça seç. Profilde en fazla 128 nokta olabilir.')
  if(dist(a,b)/n<.01)return alert('Her bölüm en az 0,01 mm olmalı.')
  if(radii[i]||radii[j])return alert('Bölmek için uçları keskin bir kenar seç.')
  const arc=arcInfo(a,b,bulges[i])
  const added=Array.from({length:n-1},(_,k)=>arc?arc.at((k+1)/n).map(round):lerp(a,b,(k+1)/n))
  if(arc&&Math.abs(Math.tan(arc.sweep/(4*n)))*dist(a,added[0])<.00002)return alert('Yay bu kadar küçük parçalara bölünemiyor.')
  remember();points.splice(i+1,0,...added)
  if(radii.length)radii.splice(i+1,0,...added.map(()=>0))
  if(bulges.length)bulges.splice(i,1,...Array(n).fill(arc?Math.tan(arc.sweep/(4*n)):0))
  pts=points;mode='polygon';centered=false;idx=i+1
  closeDimension();update()
 }
 function toggleMore(show){
  more.hidden=!show
  if(show){
   toggleModify(false)
   act('guide-clear').disabled=!guides.length
   const r=act('more').getBoundingClientRect(),s=canvas.getBoundingClientRect()
   more.style.left=clamp(r.left-s.left,8,W-more.offsetWidth-8)+'px'
   mouse=null;hover=-1;alert()
  }
  act('more').classList.toggle('active',show||!!buildTools[mode])
  redraw()
 }
 // Block membership is stored against the ordered profile list, never a generated face ID.
 const blockIndex=()=>Number(modifyField('blockId').value)
 const validName=s=>typeof s==='string'&&s.trim().length>0&&s.length<=48&&!/[\p{C}<>:/\\|?*"]/u.test(s)
 function availableName(name){
  if(!blocks.some(b=>b.name===name))return name
  let n=2
  const root=Array.from(name).slice(0,39).join('')
  while(blocks.some(b=>b.name===root+' '+n))n++
  return root+' '+n
 }
 function listBlocks(){
  const field=modifyField('blockId')
  field.replaceChildren(new Option('Yeni blok','-1'))
  blocks.forEach((b,i)=>field.add(new Option(b.name,String(i))))
  field.value=String(blocks.findIndex(b=>b.members.includes(current)))
  blockForm()
 }
 function blockForm(){
  const sel=blockIndex(),row=blocks[sel]
  const anchor=row?row.origin:closed?profileCenter(profile()):[0,0]
  modifyField('blockName').value=row?.name||availableName('Blok')
  for(const key of ['block','place'])['X','Y'].forEach((axis,k)=>modifyField(key+axis).value=round(anchor[k]))
  modifyField('placeAngle').value=0;modifyField('placeScale').value=1
  const info=q('.sk-members')
  info.innerHTML=contours.map((_,i)=>{
   const unavailable=blocks.some((b,n)=>n!==sel&&b.members.includes(i))
   const active=row?row.members.includes(i):i===current&&!unavailable
   return '<label><input type="checkbox" data-member="'+i+'" '+(active?'checked ':'')+(unavailable?'disabled':'')+'>'+(i?'İç '+i:'Dış')+'</label>'
  }).join('')
  act('blockBreak').disabled=!row
  q('[data-blockedit]').hidden=!closed
  q('[data-placement]').hidden=!closed
  alert()
 }
 function getBlock(){
  const members=qa('[data-member]:checked').map(e=>+e.dataset.member)
  const origin=['X','Y'].map(k=>round(modifyField('block'+k).valueAsNumber))
  const name=modifyField('blockName').value.trim()
  if(!validName(name)||blocks.some((b,i)=>b.name===name&&i!==blockIndex()))throw Error('Farklı ve geçerli bir blok adı gir.')
  if(!closed||!members.length||!valid(origin))throw Error('Kapalı profilleri ve geçerli referans noktasını seç.')
  return {name,members,origin}
 }
 function insertBlock({name,origin},shapes,move=false){
  const [x,y,angle,factor]=['X','Y','Angle','Scale'].map(k=>modifyField('place'+k).valueAsNumber)
  if(!valid([x,y])||!Number.isFinite(angle)||!(factor>0&&factor<=2000))throw Error('Geçerli konum, açı ve pozitif ölçek gir.')
  if(!closed&&pts.length||cfg.open)throw Error('Önce mevcut profili tamamla.')
  const changed=shapes.map(p=>moveProfile(p,{pivot:origin,dx:x-origin[0],dy:y-origin[1],angle,factor}))
  const list=closed?profiles():[],i=blockIndex(),next=cp(blocks)
  const members=move?getBlock().members:changed.map((_,n)=>list.length+n)
  changed.forEach((p,i)=>list[members[i]]=p)
  if(list.length>25||list.reduce((n,p)=>n+(p.points?.length||0),0)>384||!list.every(good))throw Error('Blok sığmadı. En çok 24 iç profil ve toplam 384 köşe kullan.')
  const row={name:move?name:availableName(name),origin:[round(x),round(y)],members}
  if(move&&i>=0)next[i]=row;else next.push(row)
  replaceList(list,members[0],next)
 }
 function cleanShape(p){
  const numbers=v=>Array.isArray(v)&&v.every(Number.isFinite)
  const pair=v=>numbers(v)&&v.length===2&&valid(v)
  const fail=()=>{throw Error('Dosyada geçersiz blok geometrisi var.')}
  if(!p||typeof p!=='object')fail()
  const type=p.type
  if(type==='polygon'){
   if(!Array.isArray(p.points)||p.points.length<3||p.points.length>128||!p.points.every(pair))fail()
   const out={type,points:p.points}
   if(p.radii&&p.bulges)fail()
   for(const key of ['radii','bulges'])if(p[key]!=null){
    const seq=p[key]
    if(!numbers(seq)||seq.length!==out.points.length||seq.some(v=>key==='radii'?v<0||v>2000:Math.abs(v)>100))fail()
    if(seq.some(Boolean))out[key]=seq
   }
   if(p.r&&!out.radii&&!out.bulges){
    if(!Number.isFinite(p.r)||p.r<=0||p.r>2000)fail()
    out.radii=out.points.map(()=>p.r)
   }
   if(out.bulges)out.bulges.forEach((v,i)=>{
    if(!v)return
    const a=out.points[i],b=out.points[(i+1)%out.points.length]
    if(dist(a,b)*Math.abs(v)<.00002||!(arcInfo(a,b,v)?.r<=2000))fail()
   })
   if(!good(out))fail()
   return out
  }
  const keys=type==='circle'?['r']:type==='slot'?['w','h','angle']:type==='ellipse'?['rx','ry','angle']:null
  if(!keys||!pair([p.x,p.y])||!numbers(keys.map(k=>p[k])))fail()
  const out={type,x:p.x,y:p.y}
  for(const key of keys)out[key]=p[key]
  if(!good(out))fail()
  return out
 }
 function blockAction(key){
  try{
   const i=blockIndex()
   if(key==='blockFile'){modifyField('blockFile').click();return}
   if(key==='blockBreak'){
    if(i<0)return
    remember();blocks.splice(i,1);toggleModify(false);update();return
   }
   const block=getBlock(),items=profiles()
   if(key==='blockSet'){
    remember()
    if(i<0)blocks.push(block);else blocks[i]=block
    toggleModify(false);update();return
   }
   const shapes=block.members.map(k=>items[k])
   if(key==='blockSave'){
    const file={type:'EksenBlock',version:1,name:block.name,origin:block.origin,shapes}
    const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(file)],{type:'application/json'}))
    a.href=url;a.download=block.name+'.ekblok';dialog.append(a);a.click();a.remove()
    setTimeout(()=>URL.revokeObjectURL(url),10000)
    return
   }
   insertBlock(block,shapes,key==='blockMove')
  }catch(e){alert(e.message)}
 }
 async function readBlock(el){
  const file=el.files?.[0];el.value=''
  if(!file)return
  if(file.size>256*1024)return alert('Blok dosyası en fazla 256 KB olmalı.')
  try{
   dialog.inert=true
   const block=JSON.parse((await file.text()).replace(/^\uFEFF/,''))
   if(!dialog.isConnected)return
   if(!block||block.type!=='EksenBlock'||block.version!==1||!validName(block.name)||
      !Array.isArray(block.origin)||block.origin.length!==2||!valid(block.origin)||
      !Array.isArray(block.shapes)||!block.shapes.length||block.shapes.length>25)throw Error('Geçerli bir .ekblok dosyası seç.')
   insertBlock(block,block.shapes.map(cleanShape))
  }catch(e){alert(e instanceof SyntaxError?'Geçerli bir .ekblok dosyası seç.':e.message)}
  finally{dialog.inert=false;canvas.focus()}
 }
 function inspectSketch(){
  const limit=modifyField('checkTol').valueAsNumber,res=q('.sk-findings')
  res.replaceChildren();alert()
  if(!(limit>=.000001&&limit<=10))return alert('Boşluk eşiği 0,000001 ile 10 mm arasında olmalı.')
  const gaps=guideGaps(guides,limit)
  const entries=[]
  const loops=profiles()
  if(!closed&&mode==='polygon'&&pts.length>1)loops[current]=profile()
  try{
   loops.forEach((p,i)=>edgeList(p,i===current&&!closed).forEach((e,k)=>entries.push({...e,label:(i?'İç '+i:'Dış')+' / '+(k+1)})))
  }catch(e){return alert(e.message)}
  guides.forEach(({points},i)=>{
   if(points.length===2)entries.push({...edgeList({points},true)[0],label:'Yardımcı '+(i+1)})
  })
  const matches=[]
  // Use x projections to prune pairs. Full supporting-circle boxes include all major arcs.
  const bounds=entries.map(e=>{
   const r=e.arc?.r||Math.max(e.ellipse?.rx||0,e.ellipse?.ry||0)
   const x=e.arc?.center[0]??e.ellipse?.x
   return {e,left:r?x-r:Math.min(e.a[0],e.b[0]),right:r?x+r:Math.max(e.a[0],e.b[0])}
  }).sort((a,b)=>a.left-b.left)
  outer:for(let i=0;i<bounds.length;i++){
   const {e,right}=bounds[i]
   for(let j=i+1;j<bounds.length&&bounds[j].left<=right+1e-6;j++){
    if(overlap(e,bounds[j].e))matches.push([e,bounds[j].e])
    if(matches.length>=101)break outer
   }
  }
  const message=document.createElement('p')
  message.textContent=gaps.length+' uç boşluğu · '+(matches.length>100?'100+':matches.length)+' örtüşen kenar çifti'
  res.append(message)
  const show=(a,b)=>{
   const m=lerp(a,b,.5)
   cx=m[0]+modify.offsetWidth/(2*scale);cy=m[1];redraw()
  }
  const append=(label,go,merge)=>{
   const row=document.createElement('div')
   row.className='sk-row'
   const btn=(text,fn)=>{
    const b=document.createElement('button')
    b.type='button';b.textContent=text;b.className='secondary'
    b.onclick=ev=>{ev.stopPropagation();fn()}
    row.append(b)
   }
   btn(label,go);if(merge)btn('Birleştir',merge)
   res.append(row)
  }
  gaps.forEach(({a,b,d})=>{
   const label=t=>(t.i+1)+(t.k?'B':'A')
   append(label(a)+' / '+label(b)+' · '+round(d)+' mm',()=>show(a.p,b.p),()=>{
    const m=lerp(a.p,b.p,.5),out=cp(guides)
    out[a.i].points[a.k]=m;out[b.i].points[b.k]=[...m]
    if([a,b].some(t=>dist(...out[t.i].points)<.01))return alert('Birleştirme bir çizgiyi 0,01 mm altına indiriyor.')
    if([a,b].some(t=>out.some((g,j)=>j!==t.i&&g.points.length===2&&overlap(edgeList(g,true)[0],edgeList(out[t.i],true)[0]))))return alert('Birleştirme çakışan çizgi oluşturuyor.')
    remember();guides=out;guideForm();meta();inspectSketch()
   })
  })
  for(const [a,b] of matches.slice(0,100))append(a.label+' ↔ '+b.label,()=>show(a.at(.5),b.at(.5)))
 }
 function toggleModify(show){
  modify.hidden=!show
  act('modify').classList.toggle('active',show)
  if(show){
   toggleMore(false)
   for(const key of ['mirrorX','mirrorY','transform'])act(key).disabled=!closed
   const p=profile()
   q('.sk-findings').replaceChildren()
   q('.sk-stations').hidden=!closed&&!(mode==='polygon'&&pts.length>=2)
   modifyField('stationsStart').closest('label').hidden=!closed
   q('.sk-explode').hidden=!closed||!(p.type==='circle'||p.type==='slot'||p.radii||p.type==='polygon'&&p.r)
   modifyField('partCount').closest('label').hidden=p.type!=='circle'
   modify.querySelector('.sk-offset').hidden=!closed||p.type==='ellipse'||!!p.bulges
   modify.querySelector('.sk-array').hidden=!current||!closed
   modify.querySelector('.sk-corner').hidden=!p.points||!closed||!!p.bulges
   if(p.points){
    modifyField('vertex').innerHTML='<option value="-1">Tümü</option>'+p.points.map((_,i)=>`<option value="${i}">${i+1}. köşe</option>`).join('')
    if(idx>=0&&mode==='polygon')modifyField('vertex').value=idx
   }
   listBlocks()
   q('.sk-mirror').hidden=q('.sk-stretch').hidden=!closed
   modifyField('mirrorAxis').innerHTML='<option value="custom">Nokta ve açı</option>'+guides.map((g,i)=>g.points.length===2?'<option value="'+i+'">'+(i+1)+' · '+(g.kind==='line'?'Yardımcı çizgi':'Merkez çizgisi')+'</option>':'').join('')
   q('[data-axis]').hidden=false
   q('.sk-guides').hidden=!guides.length
   modifyField('guideId').innerHTML=guides.map((g,i)=>'<option value="'+i+'">'+(i+1)+' · '+({line:'Yardımcı çizgi',point:'Nokta',center:'Merkez çizgisi'})[g.kind]+'</option>').join('')
   guideForm()
   const selection=modifyField('scope').querySelector('[value=selected]')
   selection.disabled=!chosenLoops.size
   selection.textContent=chosenLoops.size?'Seçim ('+chosenLoops.size+')':'Seçim'
   modifyField('scope').value='active'
   modifyField('scale').value=1;modifyField('skip').value=''
   for(const k of ['turn','dx','dy'])modifyField(k).value=0
   for(const section of modify.querySelectorAll('details'))section.open=false
   const r=act('modify').getBoundingClientRect(),s=canvas.getBoundingClientRect()
   modify.style.left=clamp(r.left-s.left,8,W-modify.offsetWidth-8)+'px'
   if(loops.length){reference=true;act('ref').classList.add('active')}
   mouse=null;hover=-1;alert()
  }else canvas.focus()
  redraw()
 }
 const modifyField=key=>modify.querySelector(`[data-prop="${key}"]`)
 function replaceProfile(p){
  if(!good(p))return alert('Ölçüleri kontrol et. Koordinatlar ±2000 mm içinde olmalı.')
  remember()
  if(cfg.open){delete cfg.open;delete cfg.thin}
  setProfile(p);toggleModify(false);update();fit()
 }
 function replaceList(items,active=current,newBlocks=blocks){
  if(items.length>25)return alert('En fazla 24 iç profil eklenebilir.')
  if(!items.every(good))return alert('Geometri geçersiz. Boyut ve köşe ölçülerini kontrol et.')
  remember();blocks=newBlocks;contours=items;current=active;setProfile(items[active]);toggleModify(false);update();fit()
 }
 function copies(items){
  const all=profiles().concat(items)
  replaceList(all,all.length-1)
 }
 function transform(key){
  const p=profile(),mirror=key!=='transform'
  const [dx,dy,angle]=mirror?[0,0,0]:['dx','dy','turn'].map(k=>modifyField(k).valueAsNumber)
  const factor=mirror?1:modifyField('scale').valueAsNumber
  if(![dx,dy,angle,factor].every(Number.isFinite)||factor<=0)return alert('Açıyı, ötelemeyi ve pozitif ölçek katsayısını gir.')
  const scope=modifyField('scope').value
  const at=modifyField('pivot').value
  const selected=scope==='selected'?[...chosenLoops]:[]
  const centerOf=ids=>{
   const centers=ids.map(i=>profileCenter(profiles()[i]))
   return [0,1].map(k=>centers.reduce((a,c)=>a+c[k],0)/centers.length)
  }
  const pivot=at==='origin'?[0,0]:at==='custom'?['pivotX','pivotY'].map(k=>modifyField(k).valueAsNumber):selected.length?centerOf(selected):profileCenter(scope==='all'?profiles()[0]:p)
  if(!mirror&&!valid(pivot))return alert('Geçerli bir merkez gir.')
  let move=s=>moveProfile(s,{pivot:mirror?[0,0]:pivot,dx,dy,angle,factor,mirror:mirror?key:''})
  if(key==='mirrorLine'){
   const g=guides[Number(modifyField('mirrorAxis').value)]
   const [ax,ay,an]=['axisX','axisY','axisAngle'].map(k=>modifyField(k).valueAsNumber)
   const [a,b]=g?g.points:[[ax,ay],null]
   const deg=b?Math.atan2(b[1]-a[1],b[0]-a[0])/rad:an
   if(!valid(a)||!Number.isFinite(deg))return alert('Geçerli bir nokta ve açı gir.')
   // Reflection in a line through a equals reflection in X followed by twice its angle.
   move=s=>moveProfile(s,{pivot:a,angle:-2*deg,dy:2*a[1],mirror:'mirrorX'})
  }
  if(scope==='all'||scope==='selected'){
   const active=i=>scope==='all'||chosenLoops.has(i)
   const next=blocks.map(b=>{
    if(!b.members.every(active))return b
    const {x,y}=move({type:'circle',r:1,x:b.origin[0],y:b.origin[1]})
    return {...b,origin:[x,y]}
   })
   if(next.some(b=>!valid(b.origin)))return alert('Blok referansı ±2000 mm dışına çıkıyor.')
   return replaceList(profiles().map((p,i)=>active(i)?move(p):p),current,next)
  }
  if(scope==='copy')return copies([move(p)])
  replaceProfile(move(p))
 }
 function offset(){
  const d=modifyField('offset').valueAsNumber
  if(!Number.isFinite(d)||!d)return alert('Sıfırdan farklı bir ofset gir.')
  const out=shifted(profile(),d)
  if(!good(out))return alert('Bu ofsette kenar kayboluyor. Daha küçük bir değer dene.')
  if(modifyField('offsetCopy').checked)return copies([out])
  replaceProfile(out)
 }
 function stretch(){
  const side=modifyField('stretchDir').value,k=+side[0],sign=side[1]==='+'?1:-1
  const [at,dx,dy]=['stretchAt','stretchX','stretchY'].map(n=>modifyField(n).valueAsNumber)
  if(!Number.isFinite(at+dx+dy)||!dx&&!dy)return alert('Geçerli bir sınır ve öteleme gir.')
  const chosen=v=>sign*(v[k]-at)>1e-8,move=v=>[round(v[0]+dx),round(v[1]+dy)]
  const items=profiles()
  for(const [i,p] of items.entries()){
   if(!modifyField('stretchAll').checked&&i!==current)continue
   if(p.points){
    const pts=p.points.map(v=>chosen(v)?move(v):v)
    if(p.bulges&&p.bulges.some((b,i)=>b&&chosen(p.points[i])!==chosen(p.points[(i+1)%pts.length])))return alert('Yayın iki ucunu birlikte taşı.')
    if(Math.sign(twiceArea(pts))!==Math.sign(twiceArea(p.points)))return alert('Esnetme profili ters çeviriyor.')
    items[i]={...p,points:pts}
   }else if(chosen([p.x,p.y]))items[i]=moveProfile(p,{dx,dy})
  }
  replaceList(items)
 }
 function array(key){
  const read=k=>modifyField(k).valueAsNumber,check=k=>modifyField(k).checked
  const count=read('copies'),circular=key==='circular',polar=circular&&check('polar')
  const rows=!circular&&check('grid2')?read('rows'):1
  if(!Number.isInteger(count)||count<2||!Number.isInteger(rows)||rows<1||rows*count>128)return alert('2–128 arası konum gir. Toplam iç profil sınırı 24.')
  const skip=new Set(modifyField('skip').value.trim().split(/[,;\s]+/).filter(Boolean).map(Number))
  if([...skip].some(i=>!Number.isInteger(i)||i<2||i>rows*count))return alert('Atlama numarası 2 ile '+rows*count+' arasında olmalı.')
  const num=rows*count-skip.size
  if(num<2||num+contours.length-1>25)return alert('Dizi adedi en az 2, toplam iç profil sayısı en fazla 24 olmalı.')
  const [x,y,a]=[read('arrayDX'),read('arrayDY'),polar&&check('equal')?360/count:read('arrayAngle')]
  const [ux,uy]=rows===1?[0,0]:[read('rowX'),read('rowY')]
  const pivot=polar?[read('arrayX'),read('arrayY')]:[0,0]
  if(circular?(!valid(pivot)||!Number.isFinite(a)||!(a%360)):(!Number.isFinite(x+y+ux+uy)||!x&&!y||rows>1&&Math.abs(x*uy-y*ux)<1e-8))return alert('Geçerli bir dizi adımı gir. Satır ve sütun yönleri farklı olmalı.')
  const p=profile(),source=profileCenter(p),results=[],seen=[source]
  for(let i=1;i<rows*count;i++){
   if(skip.has(i+1))continue
   const col=i%count,row=Math.floor(i/count)
   const center=rotate(source,a*i,pivot)
   const options=!circular?{dx:x*col+ux*row,dy:y*col+uy*row}:
     polar&&check('fixed')?{dx:center[0]-source[0],dy:center[1]-source[1]}:{pivot,angle:a*i}
   const out=moveProfile(p,options),c=profileCenter(out)
   if(seen.some(b=>dist(b,c)<1e-5))return alert('Dizi aynı merkezi tekrarlıyor. Adımı veya merkezi değiştir.')
   seen.push(c);results.push(out)
  }
  copies(results)
 }
 function corner(kind){
  const n=Number(modifyField('vertex').value)
  const amount=modifyField('cornerSize').valueAsNumber,p=profile(),points=p.points
  const count=points.length,all=n===-1,chosen=i=>all||i===n
  if(!Number.isFinite(amount)||amount<0||amount>2000||amount<.01&&(kind==='chamfer'||amount!==0))return alert('En az 0,01 mm gir. Radyüsü kaldırmak için sıfır kullan.')
  const rs=p.radii||points.map(()=>0)
  if(kind==='fillet'){
   const out={...p,radii:rs.map((r,i)=>chosen(i)?amount:r)}
   if(!smoothInfo(out))return alert('Radyüs bu köşeye sığmıyor. Daha küçük bir değer dene.')
   return replaceProfile(out)
  }
  const second=modifyField('dual').checked?modifyField('otherSize').valueAsNumber:amount
  if(!(second>=.01&&second<=2000))return alert('İkinci pah için en az 0,01 mm gir.')
  if(count+(all?count:1)>128)return alert('Pah işleminden sonra en fazla 128 köşe olabilir.')
  const out={type:'polygon',points:[],radii:[]}
  for(let i=0;i<count;i++){
   const a=points[i],j=(i+1)%count
   if(dist(a,points[j])<second*Number(chosen(i))+amount*Number(chosen(j))+.01-1e-8)return alert('Pah mesafesi kenarı aşıyor.')
   if(!chosen(i)){out.points.push(a);out.radii.push(rs[i]);continue}
   for(const [b,r] of [[points[(i+count-1)%count],amount],[points[j],second]]){
    out.points.push(a.map((x,k)=>round(x+r*(b[k]-x)/dist(a,b))))
    out.radii.push(0)
   }
  }
  replaceProfile(out)
 }
 function fromLoop(loop){
  const points=loop.slice()
  if(dist(points[0],points.at(-1))<1e-5)points.pop()
  if(points.length<3)return null
  const paths=edges.filter(path=>path.length>2&&dist(path[0],points[0])<1e-5)
  if(paths.length&&points.length>=12){
   // Fit a circle from three well separated samples, then verify every point.
   // This avoids turning a regular polygon or rounded rectangle into a disc.
   const [x,y]=points[0],b=points[Math.floor(points.length/3)],c=points[Math.floor(2*points.length/3)]
   const u=b[0]-x,v=b[1]-y,s=c[0]-x,t=c[1]-y,det=2*(u*t-v*s)
   if(Math.abs(det)>1e-12){
    const d=u*u+v*v,e=s*s+t*t
    const center=[x+(d*t-e*v)/det,y+(u*e-s*d)/det]
    const r=dist(points[0],center)
    if(points.every(p=>Math.abs(dist(p,center)-r)<1e-5)){
     return {type:'circle',x:round(center[0]),y:round(center[1]),r:round(r)}
    }
   }
  }
  const verts=[...vertices.values()]
  const indices=points.flatMap((p,i)=>verts.some(v=>dist(p,v)<1e-5)?[i]:[])
  if(indices.length<3||indices.length>128)return null
  const out={type:'polygon',points:indices.map(i=>points[i])},bulges=[]
  for(const [k,i] of indices.entries()){
   const j=indices[k+1]??indices[0]+points.length
   if(j===i+1){bulges.push(0);continue}
   // Only reconstruct arcs with several samples following a single verified circle.
   if(j-i<4)return null
   const path=Array.from({length:j-i+1},(_,m)=>points[(i+m)%points.length])
   const a=path[0],b=path.at(-1),m=path[Math.floor(path.length/2)]
   const cross=(b[0]-a[0])*(m[1]-a[1])-(b[1]-a[1])*(m[0]-a[0])
   const dot=(m[0]-a[0])*(m[0]-b[0])+(m[1]-a[1])*(m[1]-b[1])
   const value=-Math.sign(cross)*Math.tan((Math.PI-Math.atan2(Math.abs(cross),dot))/2)
   const arc=arcInfo(a,b,value)
   if(!arc||!Number.isFinite(value)||Math.abs(value)>100||arc.r>2000||arc.r<.01)return null
   let prev=0
   for(const pt of path.slice(1,-1)){
    const sweep=(Math.sign(value)*(Math.atan2(pt[1]-arc.center[1],pt[0]-arc.center[0])-arc.start)+2*Math.PI)%(2*Math.PI)
    if(Math.abs(dist(pt,arc.center)-arc.r)>1e-5||sweep<=prev||sweep>=Math.abs(arc.sweep))return null
    prev=sweep
   }
   bulges.push(value)
  }
  if(bulges.some(Boolean))out.bulges=bulges
  return out
 }
 function convert(all=false){
  const items=(all?loops:[loops[Number(modifyField('loop').value)]]).map(fromLoop)
  if(!items.every(good))return alert('Çevrim düz çizgi ve dairesel yaylarla doğrulanamadı. Tek çevrim seç.')
  if(!all)return replaceProfile(items[0])
  if((pts.length||contours.length>1)&&!confirm('Mevcut eskiz profilleri seçilen yüzle değiştirilsin mi?'))return
  if(items.length>25)return alert('Bu yüzde 24’ten fazla iç profil var.')
  replaceList(items,0,[])
  delete cfg.open;delete cfg.thin
 }
 function escape(){
  if(!more.hidden)return toggleMore(false)
  if(!modify.hidden)return toggleModify(false)
  if(editing>=0)return closeDimension()
  if(drag)return cancelDrag()
  if(measuring&&chosen34.length){
   chosen34.pop();mouse=null;alert();meta();return
  }
  if(selecting)return selectionMode(false)
  if(cutting)return cutTool(false)
  if(chainTool){chainTool='';chainPick=null;alert();update();return}
  if(guideTool){guideTool='';guideBase=null;alert();meta();return}
  if(!measuring&&pendingLoop()&&pts.length<2)return discardPending()
  if(!measuring&&!closed&&pts.length<2&&(pts.length||numericEdited)){
   reset(mode,centered);canvas.focus();return
  }
  if(measuring||!paused){
   paused=true;measuring=false;hover=-1;idx=-1;mouse=null
   alert();canvas.focus();canvas.style.cursor='default';markNode(-1);meta()
  }else done(false)
 }
 dialog.addEventListener('click',event=>{
  event.stopPropagation()
  const b=event.target.closest('[data-sk]')
  if(!b||busy)return
  const key=b.dataset.sk
  if(solid&&(key==='frontSketch'||key==='bodySketch')){
   if(drag)return
   if(editing>=0)closeDimension()
   solid.direction(key==='frontSketch');mouse=null;hover=-1
   if(manualFrame)redraw();else fit()
   canvas.focus();return
  }
  if(key.startsWith('pick'))return handleSelection(key)
  if(selecting&&!['fit','snap','vertices','geo','ref'].includes(key))selectionMode(false)
  if(key==='powerTrim'||key==='cutDone')return cutTool(!cutting)
  if(cutting&&!['fit','undo','redo','snap','geo','ref','vertices'].includes(key))cutTool(false)
  if(key==='smart29'){smartOn=!!smart29&&!smartOn;snapped=guide29=null;b.classList.toggle('active',smartOn);meta();canvas.focus();return}
  if(key==='geo'){geoSnap=!geoSnap;snapped=null;b.classList.toggle('active',geoSnap);redraw();canvas.focus();return}
  if(guideTool&&!['fit','snap','vertices','ref'].includes(key)){guideTool='';guideBase=null;mouse=null;meta()}
  if(key==='edgeApply')return edgeChange()
  if(key==='breakAt')return edgeChange(true)
  if(key==='setdim')return commitDimension()
  if(key==='canceldim')return closeDimension()
  if(key==='trim')return trim()
  if(key==='split')return split()
  if(key==='apply')return apply()
  if(key==='cancel')return done(false)
  if(editing>=0)closeDimension()
  if(key==='more')return toggleMore(more.hidden)
  if(!more.hidden)toggleMore(false)
  if(Object.hasOwn(chainLabels,key))return chooseArc(key)
  if(chainTool&&!['fit','snap','geo','ref','vertices','undo','redo','addpoint','seal'].includes(key)){
   chainTool='';chainPick=null;alert();meta()
  }
  if(key.startsWith('block'))return blockAction(key)
  if(key==='guideRemove'||key==='guideEdit')return editGuide(key==='guideRemove')
  if(key==='check10')return inspectSketch()
  if(key==='breakGuide'||key==='divideGuide')return splitGuide(key==='divideGuide')
  if(key==='stations10'){
   try{
    const points=stations(edgeList(profile(),!closed),modifyField('stationsCount').valueAsNumber,closed?modifyField('stationsStart').valueAsNumber:0,closed)
    if(!points.every(valid)||guides.length+points.length>64)return alert('Noktalar ±2000 mm içinde olmalı. En fazla 64 yardımcı öğe olabilir.')
    if(points.some((p,i)=>points.slice(i+1).some(v=>dist(v,p)<1e-6)||guides.some(g=>g.kind==='point'&&dist(g.points[0],p)<1e-6)))return alert('Bazı noktalar çakışıyor. Başlangıç uzaklığını veya adedi değiştir.')
    remember();guides.push(...points.map(v=>({kind:'point',points:[v]})))
    geoSnap=true;act('geo').classList.add('active');toggleModify(false);meta()
   }catch(e){alert(e.message)}
   return
  }
  if(key==='explode10'){
   try{return replaceProfile(expandEdges(profile(),modifyField('partCount').valueAsNumber))}
   catch(e){return alert(e.message)}
  }
  if(key==='pictureRemove'){
   imageRequest++;picture?.close();picture=null;modifyField('picture').value='';redraw();alert();return
  }
  if(key==='guide-clear'){remember();guides=[];meta();canvas.focus();return}
  if(key.startsWith('guide-')){
   guideTool=key.slice(6);guideBase=null;mouse=null;geoSnap=true;act('geo').classList.add('active')
   measuring=false;alert();canvas.focus();meta();return
  }
  if(key==='newloop')return newLoop()
  if(key==='deleteloop')return deleteLoop()
  if(buildTools[key])return selectShape(key)
  if(key==='modify')return toggleModify(modify.hidden)
  if(key==='closemodify')return toggleModify(false)
  if(key==='convert'||key==='convertAll')return convert(key==='convertAll')
  if(key==='offset')return offset()
  if(['linear','circular'].includes(key))return array(key)
  if(['fillet','chamfer'].includes(key))return corner(key)
  if(key==='stretch')return stretch()
  if(['transform','mirrorX','mirrorY','mirrorLine'].includes(key))return transform(key)
  if(!modify.hidden)toggleModify(false)
  if(key==='dimension'){
   measuring=!measuring;hover=-1;mouse=null;alert()
   if(measuring&&saved42&&compatible42(profiles())&&dims34?.restore42)
    placed34.push(...dims34.restore42(profiles(),saved42.rows,38/scale))
   meta();canvas.focus()
  }
  if(key==='snap'){snap=!snap;b.classList.toggle('active',snap);redraw()}
  if(key==='ref'){
   reference=!reference;b.classList.toggle('active',reference)
   if(!reference&&chosen34.some(id=>id.startsWith('face')))chosen34.length=0
   meta()
  }
  if(key==='vertices'){vertexSnap=!vertexSnap;snapped=null;b.classList.toggle('active',vertexSnap);redraw()}
  if(key==='fit')fit()
  if(key==='undo')jump(undo,redo)
  if(key==='redo')jump(redo,undo)
  if(key==='clear')reset(mode,centered)
  if(key==='seal')seal()
  if(key==='reopen'){if(bulges.at(-1))return alert('Kapanış yayı var. Önce son kenarı düz çizgiye dönüştür.');remember();closed=false;paused=false;measuring=false;update()}
  if(key==='remove')remove(Number(b.closest('[data-index]').dataset.index))
  if(key==='addpoint')return addNumeric()
  if(key==='drawshape'&&numericShape(true))fit()
  if(key==='revolve'&&cfg.open&&bulges.some(Boolean))return alert('Açık yay için ince cidarlı ekstrüzyon kullan.')
  if(key==='extrude'||key==='revolve'){cfg.kind=key;settings();update();alert();fit()}
  if(key==='add'||key==='cut'){
   if(key==='add'&&['through','both'].includes(cfg.end))delete cfg.end
   if(cfg.mode!==key&&(!cfg.z||plane)&&cfg.kind==='extrude'){
    cfg.length=key==='cut'?Math.abs(cfg.length):-Math.abs(cfg.length)
   }
   cfg.mode=key;settings();alert();redraw()
  }
  if(key==='editCorners'&&mode==='rect'&&closed){
   remember();pts=profile().points;mode='polygon';centered=false;paused=false;measuring=false;idx=-1;update()
  }
  if(['polygon','rect','center','circle','ellipse','slot','regular'].includes(key)){
   return selectShape(key==='center'?'rect':key,key==='center')
  }
  if(key==='example'){
   remember()
   if(cfg.open){delete cfg.open;delete cfg.thin}
   let points=[[-50,-30],[50,-30],[50,0],[22,0],[22,30],[-34,30],[-50,14]]
   if(cfg.kind==='revolve'){
    points=[[0,-42],[13,-42],[13,-12],[22,-12],[22,-3],[16,-3],[16,25],[11,25],[11,42],[0,42]]
    if(cfg.axis==='x')points=points.map(([x,y])=>[y,x])
   }
   setProfile({type:'polygon',points});update();fit()
  }
  canvas.focus()
 })
 dialog.addEventListener('keydown',e=>{
  e.stopPropagation()
  if(busy){e.preventDefault();return}
  const key=e.key.toLowerCase()
  if(!liveBox.hidden){
   if(key==='escape'){e.preventDefault();dismiss29()}
   if(key==='enter'){e.preventDefault();if(enter29()&&(e.ctrlKey||e.metaKey))return apply()}
   if(key==='tab'){e.preventDefault();if(mode==='rect'&&!/[x×*]/i.test(liveInput.value))liveInput.value+='x';else enter29()}
   return
  }
  if(!drag&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&e.target===canvas&&/^[0-9,.]$/.test(key)&&canType29()){
   e.preventDefault();return start29(key)
  }
  if(key==='escape'){e.preventDefault();if(!e.repeat)escape();return}
  if(drag){e.preventDefault();return}
  const normalKey=key==='n'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.shiftKey&&!e.isComposing&&!e.target.matches('input,select,textarea')&&!e.target.isContentEditable
  if(solid&&(normalKey||((e.ctrlKey||e.metaKey)&&(e.code==='Digit8'||key==='8')))){
   e.preventDefault();if(!solid.front)act('frontSketch').click();return
  }
  if((e.ctrlKey||e.metaKey)&&key==='enter'){e.preventDefault();return apply()}
  if(key==='enter'&&e.target.closest('.sk-edge input')){e.preventDefault();return edgeChange(e.target.dataset.prop==='breakAt')}
  if(key==='enter'&&e.target.dataset.prop==='splitCount'){e.preventDefault();return split()}
  if(key==='enter'&&e.target.dataset.prop==='thin'){e.preventDefault();canvas.focus();return}
  if(key==='enter'&&e.target===size){e.preventDefault();return commitDimension()}
  if(key==='enter'&&e.target.closest('.sk-modify input')){
   e.preventDefault()
   if(e.target.closest('.sk-check10'))return inspectSketch()
   if(e.target.closest('.sk-explode'))return act('explode10').click()
   if(e.target.closest('.sk-stations'))return act('stations10').click()
   if(e.target.closest('[data-guide-split]'))return splitGuide(e.target.dataset.prop==='guideCount')
   if(e.target.closest('.sk-block'))return blockAction('blockSet')
   if(e.target.closest('.sk-stretch'))return stretch()
   if(e.target.closest('.sk-mirror'))return transform('mirrorLine')
   if(e.target.closest('.sk-guides'))return editGuide(false)
   if(e.target.closest('.sk-image'))return toggleModify(false)
   if(e.target.closest('.sk-offset'))return offset()
   if(e.target.closest('.sk-array'))return array('linear')
   if(e.target.closest('.sk-corner'))return corner(modifyField('dual').checked?'chamfer':'fillet')
   if(closed)transform('transform')
   return
  }
  if(key==='enter'&&e.target.closest('[data-index="-1"]')){e.preventDefault();return addNumeric()}
  if(key==='enter'&&e.target.closest('.sk-geom input[data-prop]')){
   e.preventDefault()
   const resized=closed&&mode==='rect'
   if(numericShape(true)){
    // Rebuilding the panel removes the input that had focus. Keep the view
    // stationary for an in-frame resize, then resume drawing shortcuts.
    if(!resized||pts.some(p=>{
     const [x,y]=toDisplay(screen(p))
     return x<24||y<36||x>W-36||y>H-24
    }))fit()
    canvas.focus()
   }
   return
  }
  if(e.target.matches('input,select'))return
  if(measuring&&dims34&&(key==='delete'||key==='backspace')){
   e.preventDefault()
   if(chosen34.length)chosen34.pop()
   else placed34.pop()
   mouse=null;alert();meta();return
  }
  const shortcuts={v:'pick',t:'powerTrim',l:e.shiftKey?'midline':'polygon',r:e.shiftKey?'center':'rect',c:e.shiftKey?'circle3':'circle',a:e.shiftKey?'tangentArc':'throughArc',d:'dimension',h:'newloop',g:'more',m:'modify'}
  if(!e.altKey&&!e.ctrlKey&&!e.metaKey&&Object.hasOwn(shortcuts,key)){
   e.preventDefault()
   if(!e.repeat)act(shortcuts[key]).click()
   return
  }
  if((e.ctrlKey||e.metaKey)&&(key==='z'||key==='y')){
   e.preventDefault()
   if(e.shiftKey||key==='y')jump(redo,undo);else jump(undo,redo)
  }else if(key==='f')fit()
  else if(key==='enter'&&!e.target.matches('button'))seal()
  else if(key==='delete'&&mode==='polygon')remove(idx)
 })
 dialog.addEventListener('cancel',e=>{e.preventDefault();if(!busy)escape()})
 const observer=new ResizeObserver(resize)
 setProfile(cfg.profile)
 if(cfg.open){
  mode='polygon';pts=cp(cfg.profile?.points||[]);closed=false
  // Open geometry is not a permanent ban on closing the chain on a later edit.
  if(standalone)delete cfg.open
 }
 settings();update()
 dialog.showModal();resize();fit();observer.observe(canvas);canvas.focus()
 if(solid&&!cfg.profile)solid.enter(fit)

}
window.SketchPad={open,sample}
})()
