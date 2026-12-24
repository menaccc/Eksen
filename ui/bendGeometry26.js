/* Animate the developed neutral fibre. The bend allowance is constant while
   its radius increases as the fold opens. Tangents are fixed to the web.
   No edits to either the source model or its FreeCAD triangle mesh. */
;window.BendGeometry26=(()=>{
 'use strict'
 const EPS=1e-8
 const basis={origin:[0,0,0],u:[1,0,0],v:[0,1,0],normal:[0,0,1]}
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
 function requireValue(valid,message){
  if(!valid)throw Error(message)
 }
 function ratios(progress){
  const values=Array.isArray(progress)?progress:[progress,progress]
  requireValue(values.length===2&&values.every(Number.isFinite),'Büküm adımı geçersiz.')
  return values.map(x=>Math.min(1,Math.max(0,x)))
 }
 function prepare(s,flatMesh,{centered=false}={}){
  requireValue(['L','U','Z'].includes(s?.type),'Animasyon için bükümlü bir sac seç.')
  requireValue(flatMesh?.vertices?.length&&flatMesh?.faces?.length,'Düz sac geometrisi bulunamadı.')
  const {left,right,top,width,bends}=window.Sheet.develop(s)
  const {t,r,length}=s
  const {origin,u,v,normal}=s.sketchFrame||basis
  const lo=left.x-left.ba-left.len,hi=lo+width
  // "blank" in the sheet-flat endpoint is centred on its own XY plane.
  // A native all-open sheet is already expressed in the original sketch frame.
  function local(p){
   let x,y,z
   if(centered){x=p[0]+lo+width/2;y=p[1];z=p[2]+t}
   else{
    const q=[p[0]-origin[0],p[1]-origin[1],p[2]-origin[2]]
    x=dot(q,u);y=dot(q,v);z=dot(q,normal)+t
   }
   const e=1e-4
   requireValue(x>=lo-e&&x<=hi+e&&Math.abs(y)<=length/2+e&&z>=-e&&z<=t+e,
    'Açınım ile büküm ölçüleri uyuşmuyor. Sacı ve kesimleri kontrol et.')
   return [x,y,z]
  }
  const world=(x,y,z)=>[
   origin[0]+x*u[0]+y*v[0]+(z-top)*normal[0],
   origin[1]+x*u[1]+y*v[1]+(z-top)*normal[1],
   origin[2]+x*u[2]+y*v[2]+(z-top)*normal[2]]
  // Split triangles and edge polylines at both tangent lines and across
  // the arc. A two-triangle flat face would otherwise behave like a hinge.
  const splits=[]
  let minX=lo,maxX=hi,minZ=0,maxZ=t
  for(const b of bends){
   const n=Math.min(96,Math.max(4,Math.ceil(b.a/Math.min(Math.PI/30,Math.sqrt(.4/(r+t))))))
   for(let i=0;i<=n;i++)splits.push(b.x+b.sign*b.ba*i/n)
   // Conservative bounds cover intermediate states too, including a flange
   // whose tip travels past vertical and folds back over the web.
   const rise=b.ba*Math.min(1,b.a/2)+t*(1-Math.cos(b.a))+b.len*Math.sin(Math.min(Math.PI/2,b.a))
   const past=b.len*Math.min(0,Math.cos(b.a)),reach=b.ba+b.len+t
   minX=Math.min(minX,b.x+(b.sign<0?-reach:past))
   maxX=Math.max(maxX,b.x+(b.sign>0?reach:-past))
   if(b.direction>0)maxZ=Math.max(maxZ,t+rise)
   else minZ=Math.min(minZ,-rise)
   // A specified BA or BD may override K independently on the two bends.
   const neutral=b.ba/b.a-r
   b.level=b.direction>0?t-neutral:neutral
  }
  splits.sort((a,b)=>a-b)
  const bounds=[[Infinity,Infinity,Infinity],[-Infinity,-Infinity,-Infinity]]
  for(const x of [minX,maxX])for(const y of [-length/2,length/2])for(const z of [minZ,maxZ]){
   const p=world(x,y,z)
   for(let i=0;i<3;i++){
    bounds[0][i]=Math.min(bounds[0][i],p[i])
    bounds[1][i]=Math.max(bounds[1][i],p[i])
   }
  }
  // Store the developed distance into the bend and the rigid extension
  // separately. Frame evaluation then costs only one transform per vertex.
  function locate([x,y,z]){
   const b=x<left.x?left:x>right.x?right:null
   if(!b?.a)return {point:world(x,y,z)}
   const d=(x-b.x)*b.sign
   return {b,y,z,arc:Math.min(b.ba,d),tail:Math.max(0,d-b.ba),delta:b.direction*(b.level-z)}
  }
  function mapper(progress){
   const ratio=ratios(progress)
   const cache=new Map()
   return p=>{
    if(p.point)return p.point.slice()
    const {b,y,z,arc,tail,delta}=p
    let trig=cache.get(b)
    if(!trig){trig=new Map();cache.set(b,trig)}
    let q=trig.get(arc)
    if(!q){
     const angle=b.a*ratio[b.sign<0?0:1]*(arc/b.ba)
     const sin=Math.sin(angle),cos=Math.cos(angle)
     // Stable at flat and nearly flat, where R would tend to infinity.
     const oneMinusCos=2*Math.sin(angle/2)**2
     q={sin,cos,oneMinusCos,run:angle?arc*sin/angle:arc,rise:angle?arc*oneMinusCos/angle:0}
     trig.set(arc,q)
    }
    const dx=q.run+delta*q.sin+tail*q.cos
    const dz=q.rise+delta*q.oneMinusCos+tail*q.sin
    return world(b.x+b.sign*dx,y,z+b.direction*dz)
   }
  }
  const original=flatMesh.vertices.map(local)
  // Material in an ordinary bend strip has a rectangular cross-section.
  // Rebuild its sides directly instead of propagating every triangulation
  // diagonal from distant screw holes through all the angular subdivisions.
  // A V-notch can interrupt that rectangle, so retain its clipped triangles.
  const strips=bends.map(b=>{
   const x=b.x,far=x+b.sign*b.ba
   return {b,start:Math.min(x,far),end:Math.max(x,far),front:b.front-length/2,rear:length/2-b.rear}
  })
  const snap=2e-6
  const regular=!s.vmark&&strips.every(({start,end,front,rear})=>original.every(([x,y,z])=>
   x<start+snap||x>end-snap||(Math.abs(y-front)<snap||Math.abs(y-rear)<snap)&&(Math.abs(z)<snap||Math.abs(z-t)<snap)))
  const limits=regular?strips.flatMap(({start,end})=>[start,end]):splits
  if(regular)for(const p of original){
   for(const x of limits)if(Math.abs(p[0]-x)<snap)p[0]=x
  }
  const vertices=[],faces=[],indices=new Map(),points=[]
  function index(p){
   const tag=p.map(n=>Math.round(n/EPS)).join('/')
   if(!indices.has(tag)){
    indices.set(tag,vertices.length)
    vertices.push(locate(p))
    points.push(p)
   }
   return indices.get(tag)
  }
  function fan(poly){
   if(poly.length<3)return
   if(regular&&strips.some(({start,end})=>poly.every(([x])=>x>=start-EPS&&x<=end+EPS)))return
   const a=index(poly[0])
   let b=index(poly[1])
   for(let i=2;i<poly.length;i++){
    const c=index(poly[i])
    if(a!==b&&b!==c&&a!==c)faces.push([a,b,c])
    b=c
   }
  }
  function crossing(a,b,x){
   const f=(x-a[0])/(b[0]-a[0])
   return [x,a[1]+f*(b[1]-a[1]),a[2]+f*(b[2]-a[2])]
  }
  for(const face of flatMesh.faces){
   let poly=face.map(i=>original[i])
   const low=Math.min(...poly.map(p=>p[0])),high=Math.max(...poly.map(p=>p[0]))
   for(const x of limits){
    if(x<=low+EPS)continue
    if(x>=high-EPS)break
    const before=[],after=[]
    let a=poly.at(-1)
    for(const b of poly){
     if(a[0]<x-EPS&&b[0]>x+EPS||b[0]<x-EPS&&a[0]>x+EPS){
      const mid=crossing(a,b,x)
      before.push(mid);after.push(mid)
     }
     if(b[0]<=x+EPS)before.push(b)
     if(b[0]>=x-EPS)after.push(b)
     a=b
    }
    fan(before);poly=after
   }
   fan(poly)
  }
  if(regular)for(const {start,end,front,rear} of strips){
   function ring(x,join){
    const sides=[[],[],[],[]]
    if(join){
     for(const [i,p] of points.entries()){
      if(Math.abs(p[0]-x)>EPS)continue
      const [,y,z]=p
      if(Math.abs(y-front)<snap)sides[0].push(i)
      if(Math.abs(z-t)<snap)sides[1].push(i)
      if(Math.abs(y-rear)<snap)sides[2].push(i)
      if(Math.abs(z)<snap)sides[3].push(i)
     }
     for(let i=0;i<4;i++){
      const axis=i%2?1:2
      sides[i].sort((a,b)=>(points[a][axis]-points[b][axis])*(i<2?1:-1))
      requireValue(sides[i].length>=2,'Büküm yüzü açınımla eşleştirilemedi.')
     }
    }else{
     const corners=[[x,front,0],[x,front,t],[x,rear,t],[x,rear,0]].map(index)
     for(let i=0;i<4;i++)sides[i]=[corners[i],corners[(i+1)%4]]
    }
    return sides
   }
   let prior=ring(start,true)
   for(const x of splits){
    if(x<=start+EPS||x>end+EPS)continue
    const next=ring(x,x>=end-EPS)
    for(let i=0;i<4;i++){
     const a=prior[i],b=next[i]
     for(let j=1;j<b.length;j++)faces.push([a[0],b[j-1],b[j]])
     for(let j=1;j<a.length;j++)faces.push([a[j-1],b.at(-1),a[j]])
    }
    prior=next
   }
  }
  const descending=splits.slice().reverse()
  const edges=(flatMesh.edges||[]).map(poly=>{
   const row=[]
   let a
   for(const original of poly){
    const b=local(original)
    if(a){
     const low=Math.min(a[0],b[0]),high=Math.max(a[0],b[0])
     for(const x of a[0]<b[0]?splits:descending){
      if(x>low+EPS&&x<high-EPS)row.push(locate(crossing(a,b,x)))
     }
    }
    row.push(locate(b));a=b
   }
   return row
  })
  const axes=bends.map(b=>{
   const x=b.x+b.sign*b.ba/2,z=b.direction>0?0:t
   return [locate([x,b.front-length/2,z]),locate([x,length/2-b.rear,z])]
  })
  function frame(progress){
   const map=mapper(progress)
   return {vertices:vertices.map(map),faces,edges:edges.map(e=>e.map(map)),bounds}
  }
  function lines(progress){
   const map=mapper(progress)
   return axes.map(e=>e.map(map))
  }
  return {frame,lines,bounds}
 }
 return {prepare}
})()
