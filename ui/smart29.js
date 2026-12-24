/* Predictions are expressed in sketch coordinates and limited in screen pixels.
   A snap only changes the pending point. Permanent constraints are explicit. */
window.Smart29=(()=>{
 'use strict'
 const mm=n=>Math.round(n*1e6)/1e6
 function infer(raw,grid,pts,mode,others,scale){
  if(!(scale>0))return
  const a=pts.at(-1),b=pts.at(-2),dx=raw[0]-a?.[0],dy=raw[1]-a?.[1],len=Math.hypot(dx,dy)
  const result=(p,name,from=a)=>({p:p.map(mm),name,from})
  if(mode==='circle'&&a&&len*scale>13){
   const same=others.filter(o=>o?.type==='circle'&&Math.abs(o.r-len)*scale<3.5&&Math.abs(o.r-len)<.08*len)
    .sort((p,q)=>Math.abs(p.r-len)-Math.abs(q.r-len))[0]
   if(same)return result([a[0]+same.r,a[1]],'Eş çap Ø'+mm(same.r*2),[same.x,same.y])
   return
  }
  if(mode==='polygon'&&a){
   if(len*scale<14)return
   if(pts.length>=3&&Math.hypot(pts[0][0]-raw[0],pts[0][1]-raw[1])*scale<8)return result(pts[0],'Kapat')
   const tolerance=Math.min(len*.058,5/scale)
   for(const k of [0,1]){
    if(Math.abs(raw[k]-a[k])<=tolerance){
     const p=grid.slice();p[k]=a[k]
     const prev=pts.slice(0,-1).find(pt=>Math.abs(pt[1-k]-raw[1-k])*scale<4&&Math.abs(pt[1-k]-a[1-k])*scale>12)
     if(prev)p[1-k]=prev[1-k]
     return result(p,(k?'Yatay':'Dikey')+(prev?' · Hizalı':''),prev||a)
    }
   }
   const dirs=[]
   if(b){
    const u=a[0]-b[0],v=a[1]-b[1]
    dirs.push([-v,u,'Dik'])
    if(pts.length>2)dirs.push([b[0]-pts.at(-3)[0],b[1]-pts.at(-3)[1],'Paralel'])
   }
   dirs.push([1,Math.sign(dx*dy),'45°'])
   for(const [u,v,name] of dirs){
    const m=Math.hypot(u,v)
    if(m<1e-6||Math.abs(dx*v-dy*u)/m>tolerance*.8)continue
    const t=((grid[0]-a[0])*u+(grid[1]-a[1])*v)/(m*m)
    return result([a[0]+t*u,a[1]+t*v],name)
   }
  }
  if((!a&&['circle','rect','polygon'].includes(mode))||mode==='polygon'){
   const refs=[...pts.slice(0,-1),...others.filter(o=>o?.type==='circle').map(o=>[o.x,o.y]),[0,0]]
   let best,limit=4.5
   for(const v of refs)for(const k of [0,1]){
    const offset=Math.abs(v[k]-raw[k])*scale
    if(offset>=limit||Math.abs(raw[1-k]-v[1-k])*scale<12)continue
    const p=grid.slice();p[k]=v[k]
    if(a&&Math.abs(raw[k]-a[k])*scale<7)continue
    best=result(p,k?'Yatay hizalı':'Dikey hizalı',v);limit=offset
   }
   return best
  }
 }
 function size(mode,a,p,center,text){
  const parts=text.trim().toLowerCase().replaceAll(',','.').split(/\s*[x×*]\s*/)
  const [w,h]=parts.map(Number)
  if(parts.length!==(mode==='rect'?2:1)||parts.some(v=>!/^(\d+(\.\d*)?|\.\d+)$/.test(v)||!(+v>0&&+v<=4000)))return
  const x=p?p[0]-a[0]:0,y=p?p[1]-a[1]:0
  if(mode==='rect')return [a[0]+(x<0?-1:1)*w/(center?2:1),a[1]+(y<0?-1:1)*h/(center?2:1)].map(mm)
  if(mode==='circle')return [mm(a[0]+w/2),a[1]]
  const d=Math.hypot(x,y)
  return [a[0]+(d?x/d:1)*w,a[1]+(d?y/d:0)*w].map(mm)
 }
 function axes(p){
  if(!p?.points||p.type!=='polygon'||p.points.length>64||p.r||p.radii||p.bulges)return []
  const out=[]
  p.points.forEach(([x,y],i)=>{
   const [u,v]=p.points[(i+1)%p.points.length]
   if(x===u||y===v)out.push({t:x===u?'Vertical':'Horizontal',a:i})
  })
  return out
 }
 return {infer,size,axes}
})()
