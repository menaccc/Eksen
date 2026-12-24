/* World-space translations with the solved rotation held fixed.
   The FreeCAD mate solver remains authoritative on release. */
;window.Freedom26=(()=>{
 'use strict'
 const xyz=[[1,0,0],[0,1,0],[0,0,1]]
 const eps=1e-9 // Same independence test as mateconstraints._position.
 const vector=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite)
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
 function unit(v){
  if(!vector(v))return null
  const size=Math.hypot(...v)
  return size>=eps&&Number.isFinite(size)?v.map(x=>x/size):null
 }
 function perpendicular(n){
  const pivot=xyz.reduce((a,b)=>Math.abs(dot(a,n))<=Math.abs(dot(b,n))?a:b)
  const u=unit(cross(n,pivot))
  return [u,unit(cross(n,u))]
 }
 // Build an orthonormal span of blocked directions. Repeated constraints
 // and opposed normals must not remove another degree of freedom.
 function restrict(blocked,n){
  if(blocked.length===3)return
  for(let pass=0;pass<2;pass++)for(const b of blocked){
   const amount=dot(n,b)
   n=n.map((x,i)=>x-amount*b[i])
  }
  const independent=unit(n)
  if(independent)blocked.push(independent)
 }
 const stop=(label,reason)=>({basis:[],label,reason})
 const invalid=()=>stop('Kontrol gerekli','Parçayı ve ilişki yüzlerini yeniden kontrol et.')
 const free=()=>({basis:xyz.map(n=>n.slice()),label:'Serbest',reason:''})
 function direction(mesh,id,face,cylinder){
  if(!Number.isInteger(face)||face<1)return null
  const faces=cylinder?mesh.cylinders:mesh.planes
  if(!Array.isArray(faces))return null
  const row=faces.find(f=>f?.component===id&&f.face===face)
  return unit(cylinder?row?.axis:row?.normal)
 }
 function analyze(model,mesh,id){
  const parts=model?.components,poses=mesh?.components
  if(typeof id!=='string'||!id||!Array.isArray(parts)||!Array.isArray(poses))return invalid()
  const part=parts.find(p=>p?.id===id),pose=poses.find(p=>p?.id===id)
  if(!part||!pose||!vector(pose.position)||!vector(pose.rotation))return invalid()
  if(part.fixed)return stop('Sabit','Parçayı taşımak için önce sabitlemeyi kaldır.')
  const groups=model.groups??[],hidden=model.hiddenParts??[]
  if(!Array.isArray(groups)||!Array.isArray(hidden))return invalid()
  if(hidden.includes(id))return stop('Gizli','Taşımak için önce parçayı göster.')
  for(const group of groups){
   if(!Array.isArray(group?.members))return invalid()
   if(group.rigid&&group.members.includes(id))
    return stop('Rijit alt montaj','Alt montajı taşımak için Taşı ve döndür komutunu kullan.')
  }
  // A drag previews one component only. A referenced part might move
  // dependants, including a hidden component or a second constraint target.
  const ids=new Set()
  for(const other of parts){
   if(typeof other?.id!=='string'||!other.id||ids.has(other.id))return invalid()
   ids.add(other.id)
   const link=other.mate
   if(link==null||link.suppressed===true)continue
   if(typeof link.mode!=='string'||(link.suppressed!=null&&typeof link.suppressed!=='boolean'))return invalid()
   const refs=link.mode==='set'?link.constraints:[link]
   if(!Array.isArray(refs)||!refs.length||refs.length>12||refs.some(r=>typeof r?.target!=='string'))return invalid()
   if(other.id!==id&&refs.some(r=>r.target===id))
    return stop('Referans parça','Bu parçaya bağlı bileşenler var. Taşı ve döndür komutunu kullan.')
  }
  const mate=part.mate
  if(mate==null||mate.suppressed===true)return free()
  if(mate.mode!=='set')return stop('İlişkiyle bağlı','Konumu değiştirmek için parçanın ilişkisini düzenle.')
  if(mate.target!==mate.constraints[0].target)return invalid()
  const blocked=[]
  let axial=false
  for(const row of mate.constraints){
   const {mode,target}=row
   if(target===id||!ids.has(target))return invalid()
   const cylinder=mode==='cylinder'
   const axis=direction(mesh,target,row.targetFace,cylinder)
   const moving=direction(mesh,id,row.face,cylinder)
   if(!axis||!moving)return invalid()
   // These relations constrain the orientation only. The plane normals
   // may be nonparallel for angle and perpendicular mates.
   if(mode==='angle'){
    if(!Number.isFinite(row.angle)||row.angle<0||row.angle>180)return invalid()
    continue
   }
   if(mode==='perpendicular')continue
   if(Math.abs(dot(axis,moving))<1-1e-7)return invalid()
   if(mode==='parallel')continue
   if(mode==='coincident'||mode==='distance'){
    if(mode==='distance'&&row.offset!=null&&!Number.isFinite(row.offset))return invalid()
    restrict(blocked,axis)
   }else if(cylinder){
    axial=true
    for(const n of perpendicular(axis))restrict(blocked,n)
   }else if(mode==='center'){
    return stop('Merkezler bağlı','Yüz merkezleri bağlı olduğu için parça ötelenemez.')
   }else return invalid()
  }
  if(!blocked.length)return free()
  if(blocked.length===1)return {basis:perpendicular(blocked[0]),label:'Düzlemde kaydır',reason:''}
  if(blocked.length===2)return {basis:[unit(cross(...blocked))],label:axial?'Eksen boyunca kaydır':'Doğrultuda kaydır',reason:''}
  return stop('Konum bağlı','İlişkiler tüm öteleme yönlerini kısıtlıyor.')
 }
 return {analyze}
})()
