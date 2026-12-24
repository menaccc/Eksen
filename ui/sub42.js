/* A placed assembly is a rigid instance in the parent's one-level solver.
   Stable child IDs permit replacing source geometry without renumbering parent mates. */
;window.Sub42=(()=>{
 const valid=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x)
 const key=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('')
 function identity(p,how,previous){
  if(!p.model.components)return {}
  const id=how!=='reset'&&previous?.assemblyId42||p.assemblyId42
  return {assemblyId42:valid(id)?id:key()}
 }
 function restore(c,raw,m){
  const a=raw?.sub42
  if(a&&valid(a.source)&&typeof a.child==='string'&&a.child.length<=96&&typeof a.group==='string'&&a.group.length<=96)
   c.sub42={source:a.source,child:a.child,group:a.group,variant:cleanName(a.variant||'Ana')}
 }
 function relative(x,root,target){
  const {matrix,angles,trans,mul,compose}=AssemblyTools.geometry
  const inv=trans(matrix(root.rotation))
  return {target,mode:'rigid',offset:0,position:mul(inv,x.position.map((v,k)=>v-root.position[k])),rotation:angles(compose(inv,matrix(x.rotation)))}
 }
 function make(p,data,origin){
  const rows=data.model.components,poses=new Map(data.mesh.components.map(x=>[x.id,x]))
  if(!rows?.length||poses.size!==rows.length)throw Error('Alt montajın konumları çözülemedi.')
  const source=valid(p.assemblyId42)?p.assemblyId42:null
  if(source&&source===origin.assemblyId42)throw Error('Montaj kendi içine eklenemez.')
  const names=new Set((origin.model.groups||[]).map(g=>g.name.toLowerCase()))
  const base=cleanName(p.name).slice(0,54)||'Alt montaj'
  let name=base
  for(let i=2;names.has(name.toLowerCase());i++)name=base+' ('+i+')'
  const id=newId(),anchor=newId(),root=poses.get(rows[0].id)
  const originals=new Map(p.model.components.map(c=>[c.id,c]))
  const parts=rows.map((c,i)=>{
   const pose=poses.get(c.id),raw=originals.get(c.id)
   return {id:i?newId():anchor,name:c.name,model:clone(c.model),fixed:false,
    position:[...pose.position],rotation:[...pose.rotation],mate:i?relative(pose,root,anchor):null,
    ...partCam(raw,c.model),...(source?{}:Linked30.bind(raw)),...(source?{sub42:{source,child:c.id,group:id,variant:cleanName(p.variant||'Ana')}}:{})}
  })
  const members=parts.map(c=>c.id)
  return {id:anchor,name,position:[0,0,0],bundle42:{parts,group:{id,name,rigid:true,anchor,members,attached:members.slice(1)}}}
 }
 function insert(next,part){
  const {parts,group}=part.bundle42
  for(const c of parts)next.model.components.push({...c,position:c.position.map((v,i)=>v+part.position[i])})
  ;(next.model.groups??=[]).push(clone(group))
  if(new Blob([JSON.stringify(next)]).size>32*1024**2)throw Error('Yeni montaj 32 MB proje sınırını aşıyor.')
 }
 function moved(a,b){
  if(a===b)return false
  return !a||!b||a.mode!==b.mode||a.target!==b.target||['position','rotation'].some(k=>
   !a[k]||!b[k]||a[k].some((v,i)=>Math.abs(v-b[k][i])>1e-7))
 }
 function update(p,src,data){
  if(!valid(src.assemblyId42))throw Error('Kaynak montaj kimliği eksik.')
  const next=clone(p),rows=new Map(next.model.components.map(x=>[x.id,x]))
  const sol=new Map(data.mesh.components.map(x=>[x.id,x])),defs=new Map(data.model.components.map(x=>[x.id,x]))
  const groups=new Set(next.model.components.filter(c=>c.sub42?.source===src.assemblyId42).map(c=>c.sub42.group))
  const diffs=[]
  for(const id of groups){
   const g=next.model.groups?.find(x=>x.id===id)
   const check=g?.members.map(k=>rows.get(k))
   if(!g?.rigid||check.length!==defs.size||check.some(c=>!c||c.sub42?.group!==id||c.sub42.source!==src.assemblyId42||cleanName(c.sub42.variant||'Ana')!==cleanName(src.variant||'Ana')||!sol.has(c.sub42.child))||
     new Set(check.map(c=>c.sub42.child)).size!==defs.size)throw Error('Üye listesi, varyant veya rijit grup değişmiş. Önce alt montajı yeniden yerleştir.')
   const root=sol.get(rows.get(g.anchor).sub42.child)
   for(const c of check){
    const k=c.sub42.child,m=defs.get(k).model
    const mate=c.id===g.anchor?c.mate:relative(sol.get(k),root,g.anchor)
    if(c.id!==g.anchor&&(c.mate?.mode!=='rigid'||c.mate.suppressed||c.mate.target!==g.anchor))throw Error('Alt montajın ilişkileri değişmiş.')
    if(!same(m,c.model)||moved(c.mate,mate)){
     diffs.push({name:g.name+' / '+c.name,old:c.model,model:m,moved:moved(c.mate,mate)})
     c.model=clone(m);c.mate=mate
    }
   }
  }
  return {next,undo:clone(p),count:diffs.length,diffs}
 }
 return {identity,restore,make,insert,update,relative}
})()
