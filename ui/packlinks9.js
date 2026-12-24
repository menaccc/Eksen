/* External dependencies of a portable Eksen project. Only a basename, SHA-256
   and byte count persist. Source paths and file handles never enter the project. */
window.PackLinks9=(()=>{
'use strict'
const LIMIT=128*1024*1024,cache=new Map()
const invalid=()=>Error('Geçersiz kaynak dosya kaydı.')
const key=r=>r.sha256+'|'+r.name
const supported=/\.(?:eksen|json|step|stp|brep|brp|igs|iges|stl|dxf|pdf|csv|png)$/i
let used=0
function basename(name){
 if(typeof name!=='string'||!supported.test(name)||name.trim()!==name||/[\ud800-\udfff]/u.test(name)||
    /[<>:"/\\|?*\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(name)||
    /^(?:con|prn|aux|nul|(?:com|lpt)[0-9¹²³]) *\./i.test(name)||
    /^[. ]+\.[^.]+$/.test(name)||/^[.][^.]+$/.test(name)||
    new TextEncoder().encode(name).length>255)throw Error('Kaynak dosya adı veya uzantısı geçersiz.')
 return name
}
function sizeOf(n){
 if(!Number.isSafeInteger(n)||n<=0||n>LIMIT)throw Error('Kaynak boş veya 128 MB sınırını aşıyor.')
 return n
}
function properties(p){
 const src=p?.links9
 if(src==null)return {}
 if(!Array.isArray(src)||src.length>2048)throw invalid()
 const unique=new Map()
 for(const r of src){
  if(!r||typeof r!=='object'||Array.isArray(r)||!['name','size','sha256'].every(k=>Object.hasOwn(r,k))||
     typeof r.sha256!=='string'||!/^[a-f0-9]{64}$/.test(r.sha256))throw invalid()
  const item={name:basename(r.name),size:sizeOf(r.size),sha256:r.sha256}
  const k=key(item)
  if(unique.has(k)&&unique.get(k).size!==item.size)throw invalid()
  unique.set(k,item)
 }
 return unique.size?{links9:[...unique.values()]}:{}
}
async function read(file){
 const n=sizeOf(file.size)
 const bytes=new Uint8Array(await file.arrayBuffer())
 if(bytes.length!==n)throw Error('Kaynak okunurken değişti.')
 const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
 return {bytes,hash:Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('')}
}
function keep(hash,bytes){
 if(cache.has(hash)){used-=cache.get(hash).length;cache.delete(hash)}
 while(used+bytes.length>LIMIT||cache.size>=2048){
  const first=cache.keys().next().value
  used-=cache.get(first).length;cache.delete(first)
 }
 cache.set(hash,bytes);used+=bytes.length
}
async function capture(file){
 const name=basename(file?.name)
 const {bytes,hash}=await read(file)
 keep(hash,bytes)
 return {name,sha256:hash,size:bytes.length}
}
function nested(r,bytes){
 const isProject=/\.eksen$/i.test(r.name)
 if(!isProject&&!/\.json$/i.test(r.name))return null
 let doc
 try{doc=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))}
 catch{if(isProject)throw Error(r.name+' okunamadı.');return null}
 if(!doc?.model&&isProject)throw Error(r.name+' geçerli bir Eksen belgesi değil.')
 return doc?.model?doc:null
}
// Each dependency is requested once. Both the synchronous preview and the
// asynchronous directory search traverse exactly the same reference graph.
function* walk(project){
 const unique=new Map(),sizes=new Map(),expanded=new Set(),outputs=new Map()
 const nameOf=(p,fallback)=>typeof p?.name==='string'&&p.name?p.name.slice(0,255):fallback
 const queue=[[project,nameOf(project,'Proje'),null]],ancestry=(parent,p)=>({parent,p})
 let total=0,links=0
 for(let i=0;i<queue.length;i++){
  const [p,owner,parent]=queue[i]
  if(!p||typeof p!=='object')continue
  let cycle=false
  for(let a=parent;a;a=a.parent)if(a.p===p){cycle=true;break}
  if(cycle)continue
  const here=ancestry(parent,p)
  for(const [rows,fallback] of [[p.model?.components,'Bileşen'],[p.variants,'Varyant']]){
   if(!Array.isArray(rows))continue
   if(queue.length+rows.length>8192)throw Error('Başvuru ağacı çok büyük.')
   rows.forEach((v,j)=>queue.push([v,(owner+' / '+nameOf(v,fallback+' '+(j+1))).slice(-480),here]))
  }
  for(const r of properties(p).links9||[]){
   if(++links>16384)throw Error('Çok fazla dış başvuru var.')
   const k=key(r),hash=r.sha256
   if(sizes.has(hash)&&sizes.get(hash)!==r.size)throw invalid()
   sizes.set(hash,r.size)
   if(unique.has(k)){unique.get(k).owners.add(owner);continue}
   total+=r.size
   if(total>LIMIT)throw Error('Bağlı kaynaklar toplam 128 MB sınırını aşıyor.')
   if(unique.size>=2048)throw Error('Bir pakette en fazla 2048 kaynak olabilir.')
   unique.set(k,{...r,owners:new Set([owner])})
   const bytes=yield r
   if(!bytes)continue
   if(bytes.length!==r.size)throw invalid()
   outputs.set(k,bytes)
   if(!expanded.has(hash)){
    const external=nested(r,bytes)
    if(external){
     expanded.add(hash)
     if(queue.length>=8192)throw Error('Başvuru ağacı çok büyük.')
     queue.push([external,r.name,null])
    }
   }
  }
 }
 const records=[...unique.values()].map(r=>({...r,owners:[...r.owners]}))
 return {records,outputs}
}
function collect(project){
 const g=walk(project)
 let step=g.next()
 while(!step.done)step=g.next(cache.get(step.value.sha256))
 return step.value.records
}
async function resolve(project,files=[]){
 const bySize=new Map(),found=new Map(),seen=new Map()
 for(const f of files){
  if(!f||!Number.isSafeInteger(f.size)||f.size<1||f.size>LIMIT||typeof f.arrayBuffer!=='function')continue
  if(!bySize.has(f.size))bySize.set(f.size,[])
  bySize.get(f.size).push(f)
 }
 const g=walk(project)
 let step=g.next()
 while(!step.done){
  const r=step.value,hash=r.sha256
  let bytes=found.get(hash)||cache.get(hash)
  if(!bytes){
   // A folder can contain unrelated files. Only hash same-size candidates.
   // Match original name first, but allow a renamed source with identical bytes.
   const choices=bySize.get(r.size)||[]
   const match=choices.findIndex(f=>f.name===r.name)
   if(match>0)choices.unshift(...choices.splice(match,1))
   for(const f of choices){
    if(seen.has(f)&&seen.get(f)!==hash)continue
    let candidate
    try{candidate=await read(f)}catch{seen.set(f,null);continue}
    seen.set(f,candidate.hash)
    if(candidate.hash===hash){bytes=candidate.bytes;break}
   }
  }
  if(bytes)found.set(hash,bytes)
  step=g.next(bytes)
 }
 const {records,outputs}=step.value,packed=[],missing=[]
 for(const [hash,b] of found)keep(hash,b)
 records.forEach((r,i)=>{
  const b=outputs.get(key(r))
  r.path=b?'Kaynaklar/'+String(i+1).padStart(4,'0')+'/'+r.name:null
  if(!b)missing.push(r)
  else packed.push([r.path,b.slice()])
 })
 return {records,missing,files:packed}
}
return {properties,capture,collect,resolve}
})()
