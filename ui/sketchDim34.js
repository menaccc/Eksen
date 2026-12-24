// Sketch measurements are in the profile's XY plane. Only the overlay and
// pick tolerances use the camera projection, including oblique face views.
;(function(root){
 'use strict'
 const tau=Math.PI*2,eps=1e-8
 const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]],add=(a,b,t=1)=>[a[0]+t*b[0],a[1]+t*b[1]]
 const norm=a=>Math.hypot(...a),dot=(a,b)=>a[0]*b[0]+a[1]*b[1],cross=(a,b)=>a[0]*b[1]-a[1]*b[0]
 const unit=a=>norm(a)>eps?a.map(x=>x/norm(a)):[1,0]
 const at=(p,r,t)=>add(p,[Math.cos(t),Math.sin(t)],r)
 const theta=a=>Math.atan2(a[1],a[0])
 const pos=t=>(t%tau+tau)%tau
 function entities(profiles,arcInfo,guides=[],smoothInfo){
  const result=[]
  profiles.forEach((s,i)=>{
   if(!s)return
   function push(kind,j,data){
    result.push({id:i+':'+kind+':'+j,loop:i,index:j,kind,...data})
   }
   if(!s.points){
    const p=[s.x,s.y]
    push('point',0,{p})
    if(s.type==='circle')push('circle',0,{p,r:s.r,start:0,sweep:tau})
    return
   }
   const arr=s.points,N=arr.length
   const rounded=!s.open&&!s.bulges&&(s.radii||s.r)&&smoothInfo?.(s)
   arr.forEach((a,j)=>{
    const k=(j+1)%N,b=arr[k],u=unit(sub(b,a))
    if(!rounded||!rounded.cuts[j])push('point',j,{p:a})
    if(k===0&&s.open||norm(sub(b,a))<eps)return
    const arc=s.bulges?.[j]&&arcInfo(a,b,s.bulges[j])
    if(arc){
     push('arc',j,{a,b,p:arc.center,r:arc.r,start:arc.start,sweep:arc.sweep,bulge:s.bulges[j]})
    }else if(rounded){
     const start=add(a,u,rounded.cuts[j]),end=add(b,u,-rounded.cuts[k])
     push('line',j,{a:start,b:end,reference:!!(rounded.cuts[j]||rounded.cuts[k])})
     if(rounded.cuts[j]){
      const r=rounded.radii[j],v=unit(sub(a,arr[(j+N-1)%N]))
      const sweep=Math.atan2(cross(v,u),dot(v,u))
      const p=add(start,[-u[1],u[0]],Math.sign(sweep)*r)
      push('arc',j,{p,r,start:theta(sub(start,p))-sweep,sweep,reference:true})
     }
    }else push('line',j,{a,b})
   })
  })
  guides.forEach(({points},i)=>{
   const [a,b]=points
   points.forEach((p,j)=>result.push({kind:'point',id:'v'+i+':'+j,p,reference:true}))
   if(b&&norm(sub(b,a))>eps)result.push({kind:'line',id:'g'+i,a,b,reference:true})
  })
  return result
 }
 // A projected chord, or the silhouette of an edge behind the sketch,
 // must never be interpreted as the length of a real edge on this face.
 function references(paths,metrics,project,depth){
  const out=[]
  if(!metrics)return out
  paths.forEach((path,i)=>{
   const info=metrics[i]
   if(!info||path.length<2||!path.every(p=>Math.abs(depth(p))<1e-5))return
   const a=project(path[0]),b=project(path.at(-1))
   const push=(kind,data,key='')=>out.push({id:'face'+i+key,kind,reference:true,...data})
   if(info.kind==='line'&&norm(sub(b,a))>eps)push('line',{a,b})
   else if((info.kind==='circle'||info.kind==='arc')&&info.radius>0&&info.center){
    const p=project(info.center),r=info.radius
    if(Math.abs(depth(info.center))>1e-5||Math.abs(norm(sub(a,p))-r)>1e-5)return
    push('point',{p},'center')
    if(info.kind==='circle'){
     push('circle',{p,r,start:0,sweep:tau})
     return
    }
    const dir=Math.sign(cross(sub(a,p),sub(project(path[1]),p)))
    if(!dir||!(info.length>0))return
    push('arc',{a,b,p,r,start:theta(sub(a,p)),sweep:dir*info.length/r})
   }else return
   push('point',{p:a},'a');push('point',{p:b},'b')
  })
  return out
 }
 function pick(items,cursor,project){
  const pixel=project(cursor)
  let best=null,distance=9
  for(const item of items){
   const {kind,a,b,p,r,start,sweep}=item
   let d
   if(kind==='point'){
    d=norm(sub(pixel,project(p)))
    if(d<7&&d-7<distance){distance=d-7;best=item}
    continue
   }
   if(kind==='line'){
    const x=project(a),v=sub(project(b),x),t=dot(sub(pixel,x),v)/(dot(v,v)||1)
    d=norm(sub(pixel,add(x,v,Math.max(0,Math.min(t,1)))))
   }else{
    const t=theta(sub(cursor,p))
    if(kind==='arc'&&pos((t-start)*Math.sign(sweep))>Math.abs(sweep)+eps)continue
    d=norm(sub(pixel,project(at(p,r,t))))
   }
   if(d<distance){best=item;distance=d}
  }
  return best
 }
 function linear(a,b,kind='length'){
  return {a,b,kind,value:norm(sub(b,a))}
 }
 function measure(first,second,cursor){
  if(!first)return null
  if(!second){
   if(first.kind==='point')return null
   if(first.kind==='line')return linear(first.a,first.b)
   const {p,r,start,sweep}=first,angle=theta(sub(cursor,p))
   if(first.kind==='circle')return linear(at(p,-r,angle),at(p,r,angle),'diameter')
   const t=pos((angle-start)*Math.sign(sweep))<=Math.abs(sweep)?angle:start+sweep/2
   return linear(p,at(p,r,t),'radius')
  }
  if(first.kind!=='line'&&second.kind==='line')return measure(second,first,cursor)
  if(first.kind==='line'){
   const {a,b}=first,u=unit(sub(b,a)),foot=p=>add(a,u,dot(sub(p,a),u))
   if(second.kind!=='line')return linear(foot(second.p),second.p,'normal')
   const v=unit(sub(second.b,second.a)),s=cross(u,v)
   if(Math.abs(s)<eps)return linear(foot(second.a),second.a,'parallel')
   // Use the sector containing the label to select the supplementary angle.
   const p=add(a,u,cross(sub(second.a,a),v)/s)
   const rays=[theta(u),theta(v),theta(u)+Math.PI,theta(v)+Math.PI].map(pos).sort((x,y)=>x-y)
   const t=pos(theta(sub(cursor,p)))
   let i=rays.findIndex(x=>x>t)
   if(i<0)i=0
   const start=rays[(i+3)%4],sweep=pos(rays[i]-start)
   return {kind:'angle',value:sweep*360/tau,p,start,sweep}
  }
  const a=first.p,b=second.p
  const inside=k=>(a[k]-cursor[k])*(b[k]-cursor[k])<=0&&Math.abs(a[k]-b[k])>eps
  if(inside(0)&&!inside(1))return {...linear(a,b,'horizontal'),value:Math.abs(b[0]-a[0])}
  if(inside(1)&&!inside(0))return {...linear(a,b,'vertical'),value:Math.abs(b[1]-a[1])}
  return linear(a,b,'distance')
 }
 function radiusBulge(item,r){
  const h=norm(sub(item.b,item.a))/2
  if(!Number.isFinite(r)||r<h-.00000051||h<eps)return null
  r=Math.max(r,h)
  const k=h/(r+Math.sqrt(Math.max(0,(r-h)*(r+h))))
  return Math.sign(item.bulge)*(Math.abs(item.bulge)>1?1/k:k)
 }
 const prefixes={diameter:'Ø',radius:'R ',horizontal:'X ',vertical:'Y ',parallel:'∥ ',normal:'⊥ '}
 function title(m,pretty){
  return (prefixes[m.kind]||'')+pretty(m.value)+(m.kind==='angle'?'°':' mm')
 }
 // Geometry order is shared with constraints._layout. Synthetic face references,
 // construction guides, blends and incomplete contours never become drivers.
 function layout42(profiles){
  const map=[]
  for(const [loop,p] of profiles.entries()){
   if(!p||p.open)return null
   if(p.type==='circle')map.push({loop,index:0,p:[p.x,p.y],id:loop+':circle:0'})
   else if(p.type==='polygon'&&!p.r&&!p.radii?.some(Boolean)&&!p.bulges?.some(Boolean)){
    p.points.forEach((pt,index)=>map.push({loop,index,p:pt,id:loop+':point:'+index}))
   }else return null
  }
  return map.length<=64?map:null
 }
 const axis42={horizontal:'DX',vertical:'DY',distance:'Length'}
 const kind42={DX:'horizontal',DY:'vertical',Length:'distance'}
 function paired42(profiles,first,second,kind){
  if(!first||!second||first.reference||second.reference)return
  const map=layout42(profiles)
  if(!map||![first,second].every(e=>['point','circle','line'].includes(e.kind)))return
  const lines=[first,second].filter(e=>e.kind==='line')
  if(lines.length){
   if(!['parallel','normal'].includes(kind))return
   if(lines.every(l=>Math.abs(l.a[0]-l.b[0])<eps))kind='horizontal'
   else if(lines.every(l=>Math.abs(l.a[1]-l.b[1])<eps))kind='vertical'
   else return
   // A point-to-line distance always drives the selected point.
   if(second.kind==='line'&&first.kind!=='line')[first,second]=[second,first]
  }
  const key=e=>map.findIndex(m=>m.loop===e.loop&&m.index===e.index)
  const a=key(first),b=key(second),t=axis42[kind]
  if(a<0||b<0||a===b||!t)return
  const p=map[a].p,q=map[b].p
  const d=sub(q,p),v=t==='DX'?d[0]:t==='DY'?d[1]:norm(d)
  if(Math.abs(v)<1e-6)return
  return {t,a,b,v,first,second,p,q}
 }
 function drive42(profiles,rows,driver,value){
  if(!Number.isFinite(value)||value<.001||value>6000)throw Error('Mesafe 0,001 ile 6000 mm arasında olmalı.')
  const {t,a,b,v,second,p,q}=driver,step=sub(q,p),axis=t==='DX'?0:t==='DY'?1:-1
  const desired=Math.sign(v)*value
  if(axis>=0&&value>4000)throw Error('Eksen ölçüsü 4000 mm değerini aşamaz.')
  if(axis>=0)step[axis]=desired
  else for(let j=0;j<2;j++)step[j]*=value/v
  const dest=add(p,step).map(n=>Math.round(n*1e6)/1e6)
  const next=JSON.parse(JSON.stringify(profiles)),profile=next[second.loop]
  const [dx,dy]=sub(dest,q)
  if(profile.type==='circle')[profile.x,profile.y]=dest
  else {
   const pts=profile.points
   // An axis-aligned rectangle remains a rectangle when a corner is moved.
   const rect=pts.length===4&&pts[0][0]===pts[3][0]&&pts[1][0]===pts[2][0]&&pts[0][1]===pts[1][1]&&pts[2][1]===pts[3][1]
   if(rect)profile.points=pts.map(pt=>pt.map((n,k)=>n===q[k]?dest[k]:n))
   else{
    const k=second.index
    pts[k]=dest
    if(second.kind==='line')pts[(k+1)%pts.length]=add(pts[(k+1)%pts.length],[dx,dy])
   }
   if(profile.points.some((pt,i,all)=>all.some((u,j)=>j!==i&&norm(sub(u,pt))<1e-6)))throw Error('Ölçü iki köşeyi çakıştırıyor.')
  }
  const mapped=layout42(next)
  if(norm(sub(mapped[a].p,p))>1e-6)throw Error('İlk nokta sabit kalmalı. Diğer köşeyi seç.')
  if(mapped.some(m=>m.p.some(n=>!Number.isFinite(n)||Math.abs(n)>2000)))throw Error('Koordinatlar ±2000 mm içinde olmalı.')
  const match=r=>r.t===t&&((r.a===a&&r.b===b)||(r.a===b&&r.b===a))
  const stored=rows.find(r=>match(r)&&!r.ref)||rows.find(match)
  const row={t,a,b,v:desired}
  const relations=rows.map(r=>r===stored?row:r)
  if(!stored)relations.push(row)
  if(relations.length>200)throw Error('En fazla 200 ölçü veya ilişki kaydedilebilir.')
  return {profiles:next,relations}
 }
 function restore42(profiles,rows,offset){
  const map=layout42(profiles),out=[]
  if(!map)return out
  for(const r of rows){
   const kind=kind42[r.t],a=map[r.a],b=map[r.b]
   if(!kind||!a||!b||r.ref)continue
   const mid=add(a.p,sub(b.p,a.p),.5),delta=unit(sub(b.p,a.p)),d=offset*(1+(out.length%3)*.56)
   const dir=kind==='horizontal'?[0,1]:kind==='vertical'?[1,0]:[-delta[1],delta[0]]
   out.push({ids:[a.id,b.id],kind,anchor:add(mid,dir,d)})
  }
  return out
 }
 function paint(c,project,items,placed,chosen,cursor,pretty){
  const byId=new Map(items.map(e=>[e.id,e])),boxes=[]
  const hot=cursor&&pick(items,cursor,project)
  const path=(points,color,width=1.35)=>{
   c.beginPath();c.strokeStyle=color;c.lineWidth=width
   points.forEach((p,i)=>i?c.lineTo(...p):c.moveTo(...p));c.stroke()
  }
  function curve(p,r,start,sweep){
   const n=Math.ceil(Math.abs(sweep)*22)+1
   return Array.from({length:n+1},(_,i)=>project(at(p,r,start+i*sweep/n)))
  }
  function mark(e,color){
   if(!e)return
   if(e.kind==='point'){
    c.beginPath();c.arc(...project(e.p),5,0,tau);c.fillStyle=color;c.fill()
   }else path(e.kind==='line'?[project(e.a),project(e.b)]:curve(e.p,e.r,e.start,e.sweep),color,3)
  }
  function arrow(a,b,color){
   const u=unit(sub(b,a)),v=[-u[1],u[0]],end=add(a,u,7)
   path([add(end,v,3),a,add(end,v,-3)],color,1.6)
  }
  function draw(ids,anchor,live,storedKind){
   const [first,second]=ids.map(id=>byId.get(id))
   if(!first||ids.length===2&&!second)return
   let m=measure(first,second,anchor)
   if(second&&axis42[storedKind]&&first.p&&second.p){
    const {p:a}=first,{p:b}=second
    m=linear(a,b,storedKind)
    if(storedKind!=='distance'){
     const k=storedKind==='horizontal'?0:1
     m.value=Math.abs(a[k]-b[k])
    }
   }
   if(!m)return
   const color=live?'#075fb6':'#066e63',point=project(anchor)
   if(m.kind==='angle'){
    const r=norm(sub(anchor,m.p))
    const arc=curve(m.p,r,m.start,m.sweep)
    path([project(m.p),...arc,project(m.p)],color)
   }else{
    let a=m.a,b=m.b
    if(!['diameter','radius'].includes(m.kind)){
     const u=m.kind==='horizontal'?[1,0]:m.kind==='vertical'?[0,1]:unit(sub(b,a))
     const offset=p=>add(anchor,u,dot(sub(p,anchor),u))
     a=offset(a);b=offset(b)
     path([project(m.a),project(a)],color,1)
     path([project(m.b),project(b)],color,1)
    }
    const x=project(a),y=project(b)
    path([x,y],color)
    if(norm(sub(x,y))>1){
     if(m.kind!=='radius')arrow(x,y,color)
     arrow(y,x,color)
    }
    path([norm(sub(x,point))<norm(sub(y,point))?x:y,point],color)
   }
   const text=title(m,pretty),w=c.measureText(text).width+16
   const [x,y]=point
   c.fillStyle=live?'#ebf5ff':'#f2fffc'
   c.fillRect(x-w/2,y-11,w,22);c.strokeStyle=color;c.lineWidth=1;c.strokeRect(x-w/2,y-11,w,22)
   c.fillStyle=color;c.fillText(text,x,y)
   if(!live)boxes.push({x,y,w,first,second,ids,kind:m.kind,value:m.value})
  }
  c.font='600 12px "Segoe UI",sans-serif';c.textAlign='center';c.textBaseline='middle'
  c.setLineDash([])
  for(const item of placed)draw(item.ids,item.anchor,false,item.kind)
  chosen.forEach(id=>mark(byId.get(id),'#006ad5'))
  if(hot&&chosen.length<2)mark(hot,'#cb5b00')
  if(cursor&&hot&&chosen.length<2){
   const first=chosen.length?byId.get(chosen[0]):hot
   const m=measure(first,first===hot?null:hot,cursor)
   if(m){
    const [x,y]=project(cursor),text=title(m,pretty),w=c.measureText(text).width+16
    c.fillStyle='#075fb6';c.fillRect(x-w/2,y-37,w,22);c.fillStyle='white';c.fillText(text,x,y-26)
   }
  }else if(cursor&&chosen.length)draw(chosen,cursor,true)
  return boxes
 }
 const api={entities,references,pick,measure,radiusBulge,title,paint,paired42,drive42,restore42}
 if(typeof window!=='undefined')root.SketchDim34=api
 if(typeof module!=='undefined'&&module.exports)module.exports=api
})(typeof window!=='undefined'?window:globalThis)
