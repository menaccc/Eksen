window.Select9=(()=>{
 'use strict'
 let kind='',values9=[],anchor=null
 const panel=document.createElement('section')
 panel.id='selection9';panel.hidden=true
 document.getElementById('stage').append(panel)
 const caption=k=>({vertex:'Köşe',node:mode==='assembly'?'Bileşen':'Unsur',face:'Yüz',edge:'Kenar'})[k]
 const label=(k,id)=>k==='vertex'?'Köşe '+id+' · '+(mesh.corners10[id-1]||[]).map(nice).join(' / ')+' mm':k==='face'?'Yüz '+(id<0?'· '+(-id):id):k==='edge'?'Kenar '+id:
  id==='stock'?'Ana gövde':mode==='assembly'?components().find(c=>c.id===id)?.name||id:HistoryTools.name(id)
 function draw(){
  panel.hidden=!values9.length
  const nodes=new Set(kind==='node'?values9:[])
  for(const el of qa('#left .node[data-id]'))el.classList.toggle('multi9',nodes.has(el.dataset.id))
  if(view){
   view.multiNodes9=nodes;view.multiFaces9=new Set(kind==='face'?values9:[])
   if(kind==='edge')view.setEdges(values9)
   view.invalidate()
  }
  panel.replaceChildren()
  if(panel.hidden)return
  const group=kind==='node'&&mode==='design'&&values9.some(id=>id!=='stock')
  panel.innerHTML='<div><b>'+caption(kind)+' · '+values9.length+'</b>'+(group?'<button id="multiFolder9">Klasör</button><button id="multiSuppress9">Bastır</button><button id="multiEnable9">Etkinleştir</button>':'')+'<button id="multiInvert9" title="Seçimi tersine çevir">Tersini seç</button><button id="multiStore9">Küme kaydet</button><button id="multiClear9" title="Seçimi temizle">×</button></div><div class="selectionList9"></div>'
  if(kind==='edge'&&mode==='design')q('div',panel).querySelector('b').insertAdjacentHTML('afterend',btn('fillet','fillet','Radyüs')+btn('chamfer','chamfer','Pah'))
  for(const id of values9){
   const el=document.createElement('button')
   el.dataset.kind9=kind;el.dataset.value9=id;el.textContent=label(kind,id)+' ×'
   if(kind==='edge'&&mode==='design'){
    const detail=window.Measure34?.edgeLabel(mesh,id)
    if(detail)el.textContent='Kenar '+id+' · '+detail+' ×'
   }
   el.title='Seçimden çıkar';el.onclick=()=>set(kind,values9.filter(x=>x!==id))
   q('.selectionList9',panel).append(el)
  }
  if(kind==='edge'&&mode==='design'&&values9.length>1){
   const total=window.Measure34?.total(mesh,values9)
   if(total){
    const line=document.createElement('div')
    line.className='total34';line.textContent=total;panel.append(line)
   }
  }
  $('multiClear9').onclick=clear
  $('multiStore9').onclick=Sets9.open
  $('multiInvert9').onclick=()=>invert(kind)
  if(group){
   $('multiFolder9').onclick=()=>HistoryTools.folderEdit(null,values9)
   $('multiSuppress9').onclick=()=>toggle(true)
   $('multiEnable9').onclick=()=>toggle(false)
  }
 }
 function clear(){
  anchor=null
  if(!values9.length)return
  window.Measure34?.clear()
  if(kind==='edge'&&view&&!edgeTool)view.setEdges([])
  values9=[];kind='';draw()
 }
 function set(k,rows,point=null){
  if(!rows.length)return clear()
  if(kind==='edge'&&k!=='edge')view.setEdges([])
  kind=k;values9=[...new Set(rows)]
  if(kind==='edge'&&mode==='design')window.Measure34?.selectEdges(view,values9,point)
  else window.Measure34?.clear()
  draw()
 }
 const safe=()=>project&&!window.Bend26?.active()&&!window.Mate26?.active()&&!window.InlineTools?.active()&&!window.DirectDrag?.active()&&!waiting&&mode!=='cam'&&!edgeTool&&!draft&&!activeTool&&!sectionAxis&&!$('editor')?.dataset.changed&&!q('dialog[open]')
 async function toggle(off){
  if(!safe())return msg('Önce açık işlemi tamamla.',true)
  const p=clone(project)
  for(const id of values9){
   const obj=HistoryTools.at(p.model,id)
   if(!obj)continue
   obj.node={...obj.node,off}
  }
  await apply(p,selected,false)
 }
 function node(id,shift,ctrl){
  const rows=qa('#left .node[data-id]').filter(el=>el.getClientRects().length).map(el=>el.dataset.id)
  const last=anchor||selected
  const start=rows.indexOf(last),end=rows.indexOf(id)
  if(end<0)return
  const old=kind==='node'?values9:!kind&&last&&last!=='stock'?[last]:[]
  if(shift&&start>=0){
   const range=rows.slice(Math.min(start,end),Math.max(start,end)+1)
   set('node',ctrl?[...old,...range]:range)
  }else{
   set('node',old.includes(id)?old.filter(x=>x!==id):[...old,id])
  }
  if(!shift||!anchor)anchor=shift?last:id
 }
 document.addEventListener('click',e=>{
  const el=e.target.closest('#left .node[data-id]')
  if(!el||(!e.shiftKey&&!e.ctrlKey&&!e.metaKey))return
  if(mode==='cam'||edgeTool||draft)return
  e.preventDefault();e.stopImmediatePropagation()
  if(!safe())return msg('Önce açık işlemi tamamla.',true)
  node(el.dataset.id,e.shiftKey,e.ctrlKey||e.metaKey)
 },true)
 document.addEventListener('keydown',e=>{
  if(!values9.length||q('dialog[open]')||e.target.matches('input,select,textarea')||e.target.isContentEditable)return
  if(e.key==='Escape'){clear();e.stopImmediatePropagation();e.preventDefault()}
  if(e.key==='Delete'){e.stopImmediatePropagation();e.preventDefault();msg('Silmek için tek unsur seç.')}
 },true)
 function universe(k){
  if(k==='node'){
   if(mode==='assembly')return [...Area9.geometry(k).keys()]
   return HistoryTools.order(model())
  }
  return [...Area9.geometry(k).keys()]
 }
 function invert(k){
  if(!safe())return msg('Önce açık işlemi tamamla.')
  const taken=new Set(kind===k?values9:[])
  if(!kind&&k==='face'&&getPlane()?.id>0){taken.add(getPlane().id);resetTool()}
  const next=universe(k).filter(key=>!taken.has(key))
  set(k,next)
 }
 function pick(x,y,e){
  if(!(e.ctrlKey||e.metaKey)||!safe())return false
  if(mode==='assembly'){
   const key=view.pick(x,y)
   if(key)node(key,false,true)
  }else{
   const hit=view.faceAt(x,y),id=hit.id>0?hit.id:hit.point&&hit.source>0?-hit.source:null
   if(id){
    const old=kind==='face'?values9:!kind&&getPlane()?.id>0?[getPlane().id]:[]
    if(getPlane())resetTool()
    set('face',old.includes(id)?old.filter(x=>x!==id):[...old,id])
   }else{
    const key=view.pick(x,y)
    if(key&&key!=='stock')node(key,false,true)
   }
  }
  return true
 }
 return {clear,set,pick,safe,universe,invert,kind:()=>kind,items:()=>values9.slice()}
})()
