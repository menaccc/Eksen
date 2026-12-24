const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const code=fs.readFileSync(path.join(__dirname,'..','ui','source26.js'),'utf8')
const part={stock:{type:'rect',w:40,h:20,t:3},features:[]}
const project={version:8,name:'Plaka',model:part}
const assembly={version:8,name:'Grup',model:{components:[{id:'X',model:part,density:7800}]}}
const file=(name,p=project)=>({name,size:800,text:async()=>'\uFEFF'+JSON.stringify(p)})
function setup(){
 const calls=[],origin=Object.freeze({name:'Açık proje',model:Object.freeze({})})
 const ctx=vm.createContext({
  project:origin,cleanName:s=>s.trim(),
  api:async(url,data)=>{
   calls.push(url)
   return {model:structuredClone(data.model),mesh:{volume:2400}}
  },
  fetch:async(url,options)=>{
   calls.push(url)
   assert.equal(options.method,'POST')
   assert.equal(options.headers['Content-Type'],'application/octet-stream')
   assert.equal(options.body.size,800)
   return {ok:true,headers:{get:()=>'application/json'},json:async()=>({model:{exchange:{source:url}},mesh:{volume:100}})}
  },
  PackLinks9:{
   properties:()=>({}),
   async capture(f){calls.push('capture');return {name:f.name,size:f.size,sha256:'a'.repeat(64)}}
  }
 })
 ctx.window=ctx
 vm.runInContext(fs.readFileSync(path.join(__dirname,'..','ui','exchange.js'),'utf8'),ctx)
 vm.runInContext(code,ctx)
 return {origin,ctx,calls,source:ctx.Source26}
}
test('Native model gets a new component dependency without mutating the active tab',async()=>{
 const {source,ctx,calls,origin}=setup()
 const input={...project,links9:[{name:'Eski.step',sha256:'b'.repeat(64)}]}
 const result=await source.read(file('Plaka.EKSEN',input),'assembly')
 assert.deepEqual(calls,['mesh','capture'])
 assert.equal(result.project.links9[0],result.original)
 assert.equal(result.project.links9[1].name,'Eski.step')
 assert.equal(result.project.model,result.loaded.model)
 assert.equal(ctx.project,origin)
})
test('Drawing retains assembly metadata, uses one mesh request and no self-reference',async()=>{
 const {source,ctx}=setup()
 const data={model:{components:[{id:'X',model:part}]},mesh:{}}
 ctx.api=async()=>data
 const result=await source.read(file('Grup.json',assembly),'drawing')
 assert.equal(result.project.model.components[0].density,7800)
 assert.equal(result.project.links9,undefined)
 assert.equal(result.loaded,data)
 assert.equal(result.original.name,'Grup.json')
})
test('Wrong model kind, damaged file, format and size failures happen before the mesh and dependency cache',async()=>{
 const {source,calls}=setup()
 await assert.rejects(source.read(file('x.eksen',assembly),'assembly'),/İlk bileşen/)
 await assert.rejects(source.read(file('x.eksen',{...project,model:{sketchOnly:true}}),'drawing'),/eskiz/)
 await assert.rejects(source.read(file('x.json',{...project,version:9}),'drawing'),/projesi/)
 await assert.rejects(source.read({...file('x.json'),text:async()=>'{'},'assembly'),/projesi/)
 await assert.rejects(source.read({name:'source.eksen',size:32*1024**2+1},'drawing'),/32 MB/)
 await assert.rejects(source.read({name:'source.iges',size:128*1024**2+1},'drawing'),/128 MB/)
 await assert.rejects(source.read({name:'x.iges',size:0},'drawing'),/boş/)
 await assert.rejects(source.read(file('x.pdf'),'drawing'),/dosyası/)
 await assert.rejects(source.read(file('x'),'drawing'),/dosyası/)
 assert.deepEqual(calls,[])
})
test('Large STEP initial component and drawing use the original file, never the ZIP cache',async()=>{
 for(const kind of ['drawing','assembly']){
  const {source,ctx,calls}=setup()
  const file={name:'Large.STP',size:3*1024**3,arrayBuffer(){assert.fail('must not read the STEP into JS')}}
  ctx.fetch=async(url,options)=>{
   assert.equal(url,'step')
   assert.equal(options.body,file)
   return {ok:true,headers:{get:()=>'application/json'},json:async()=>({model:{exchange:{}},mesh:{}})}
  }
  const result=await source.read(file,kind)
  assert.equal(result.project.links9,undefined)
  assert.equal(result.original,null)
  assert.deepEqual(calls,[])
 }
})
test('STEP, IGES, BREP and closed STL use the solid endpoints and reuse the returned mesh',async()=>{
 for(const [extension,route] of Object.entries({step:'step',stp:'step',igs:'iges',iges:'iges',brep:'brep',stl:'stl-solid'})){
  const {source,calls}=setup()
  assert.ok(source.accept.split(',').includes('.'+extension))
  const result=await source.read(file('Gövde.V1.'+extension.toUpperCase()),'assembly')
  assert.deepEqual(calls,[route,'capture'])
  assert.equal(result.project.model.exchange.label,'Gövde.V1')
  assert.equal(result.loaded.mesh.volume,100)
  assert.equal(result.project.links9[0],result.original)
 }
})
test('Invalid solids and view-only streams never enter the working model or source cache',async()=>{
 const {source,ctx,calls,origin}=setup()
 ctx.fetch=async()=>({ok:true,headers:{get:()=>'application/octet-stream'}})
 await assert.rejects(source.read(file('x.step'),'drawing'),/önizleme/)
 ctx.fetch=async()=>({ok:false,json:async()=>({error:'Ağ açık.'})})
 await assert.rejects(source.read(file('x.stl'),'assembly'),/Ağ açık/)
 ctx.fetch=async()=>({ok:true,headers:{get:()=>'application/json'},json:async()=>({model:assembly.model,mesh:{}})})
 await assert.rejects(source.read(file('x.stp'),'assembly'),/tek katı/)
 ctx.api=async()=>{throw Error('Geometri geçersiz.')}
 await assert.rejects(source.read(file('x.eksen'),'assembly'),/Geometri geçersiz/)
 assert.equal(ctx.project,origin)
 assert.deepEqual(calls,[])
})
