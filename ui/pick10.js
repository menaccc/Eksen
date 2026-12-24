/* Filtered point picks use the visible OCC tessellation, including rear triangles. */
window.Pick10=(()=>{
 'use strict'
 let past=null
 function stack(x,y,kind){
  const hits=new Map()
  for(const t of view.tris){
   if(t.cap)continue
   const id=kind==='node'?t.id:t.plane>0?t.plane:t.source>0?-t.source:null
   if(id==null||id==='stock')continue
   const [a,b,c]=t.pts.map(v=>view.project(v))
   const ux=b[0]-a[0],uy=b[1]-a[1],vx=c[0]-a[0],vy=c[1]-a[1],dx=x-a[0],dy=y-a[1]
   const det=ux*vy-vx*uy
   if(Math.abs(det)<1e-10)continue
   const u=(dx*vy-dy*vx)/det,v=(ux*dy-uy*dx)/det
   if(u< -1e-7||v< -1e-7||u+v>1.0000001)continue
   const depth=a[2]*(1-u-v)+b[2]*u+c[2]*v
   if(depth>(hits.get(id)??-Infinity))hits.set(id,depth)
  }
  return [...hits.keys()].sort((a,b)=>hits.get(b)-hits.get(a))
 }
 function point(kind,x,y,add,rear){
  let id
  if(rear){
   const ids=stack(x,y,kind)
   if(!ids.length)return msg('Bu noktada seçim bulunamadı.')
   const idx=past&&past.mesh===mesh&&past.kind===kind&&Math.hypot(x-past.x,y-past.y)<4&&same(ids,past.ids)?(past.idx+1)%ids.length:Math.min(1,ids.length-1)
   past={ids,kind,x,y,idx,mesh}
   id=ids[idx]
   msg('Sıra '+(idx+1)+' / '+ids.length+' · Sıradaki için aynı noktaya tıkla.')
  }else if(kind==='vertex'){
   let best=100
   for(const [i,v] of (mesh.corners10||[]).entries()){
    const p=view.project(v),d=(x-p[0])**2+(y-p[1])**2
    if(d<best&&view.edgeVisible(p)){best=d;id=i+1}
   }
  }else if(kind==='edge')id=view.edgeAt(x,y)
  else if(kind==='face'){
   const h=view.faceAt(x,y);id=h.id>0?h.id:h.source>0?-h.source:null
  }else id=view.pick(x,y)
  if(!id||id==='stock')return msg('Filtreye uygun öğe bulunamadı.')
  const old=add&&Select9.kind()===kind?Select9.items():[]
  Select9.set(kind,old.includes(id)?old.filter(k=>k!==id):[...old,id])
 }
 function draw(ctx,v){
  if(v!==view||!mesh?.corners10)return
  const chosen=new Set(Select9.kind()==='vertex'?Select9.items():[])
  const show=!$('pick9Tools').hidden&&$('pick9Kind')?.value==='vertex'
  if(!chosen.size&&!show)return
  ctx.save()
  for(const [i,xyz] of mesh.corners10.entries()){
   const on=chosen.has(i+1)
   if(!on&&!show)continue
   const p=v.project(xyz)
   if(!on&&!v.edgeVisible(p))continue
   ctx.fillStyle=on?'#d1590b':'#165da1';ctx.strokeStyle='white';ctx.lineWidth=1.5
   ctx.beginPath();ctx.arc(p[0],p[1],on?5:3,0,Math.PI*2);ctx.fill();ctx.stroke()
  }
  ctx.restore()
 }
 async function expand(action){
  const kind=action==='faces'?'face':'edge'
  const ids=Select9.kind()===kind?Select9.items().map(Math.abs):kind==='face'&&getPlane()?.id>0?[getPlane().id]:[]
  if(!ids.length)return msg('Tek tek ile önce '+(kind==='face'?'yüz':'kenar')+' seç.',true)
  const limit=action==='faces'?Number($('depth10').value):action==='tangent'?$('tol10').valueAsNumber:0
  if(!Number.isFinite(limit)||limit<0||limit>45)return msg('Açı 0–45° arasında olmalı.',true)
  Area9.cancel()
  busy(true)
  try{
   const result=await api('select10',{action,ids,limit,model:model()})
   const visible=new Map(Select9.universe(kind).map(k=>[Math.abs(k),k]))
   const keys=result.ids.map(k=>visible.get(k))
   if(keys.some(k=>k==null))throw Error('Seçim geçerli görünüşle eşleşmiyor.')
   if(getPlane())resetTool()
   Select9.set(kind,keys)
   msg(keys.length+' '+(kind==='face'?'yüz':'kenar')+' seçildi.')
  }catch(e){msg(errorText(e),true)}finally{busy(false)}
 }
 function mount(tools,choose,filter){
  $('pick9Kind').insertAdjacentHTML('afterend','<button id="single10">Tek tek</button><button id="rear10" title="Tekrar tıklayarak derinlik boyunca ilerle">Arkadaki</button>')
  $('single10').onclick=()=>choose('point')
  $('rear10').onclick=()=>{past=null;choose('rear')}
  if(mode==='design'){
   $('pick9Kind').add(new Option('Köşe','vertex'))
   tools.insertAdjacentHTML('beforeend','<div id="expand10"><button data-expand="chain" title="Dallanmayan bağlı kenarlar">Zincir</button><button data-expand="tangent">Teğet kenarlar</button><input id="tol10" type="number" min="0" max="45" step="any" value="0.1" title="Açı toleransı (°)" aria-label="Açı toleransı">°<button data-expand="faces">Bağlı yüzler</button><select id="depth10" aria-label="Komşu sırası"><option value="1">1 komşuluk</option><option value="2">2 komşuluk</option><option value="0">Tümü</option></select></div>')
   for(const el of qa('[data-expand]',tools))el.onclick=()=>expand(el.dataset.expand)
  }
  $('pick9Exit').title='Seçim filtrelerini kapat (Esc)'
  $('pick9Kind').value=filter
  view.invalidate(false)
 }
 return {mount,point,draw,stack}
})()
