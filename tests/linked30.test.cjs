// Real Eksen tab, apply and history logic, including the geometry service boundary.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path')
const test=require('node:test'),assert=require('node:assert/strict')
const read=s=>fs.readFileSync(path.join(__dirname,'..','ui',s+'.js'),'utf8')
async function session(){
 const el=()=>({dataset:{},textContent:'',hidden:true,append(){},querySelector(){return null}})
 const nodes={},messages=[],calls=[]
 const ctx=vm.createContext({
  crypto:require('node:crypto').webcrypto,Blob,TextEncoder,setTimeout,clearTimeout,
  addEventListener(){},document:{createElement:el,addEventListener(){}},
  $:k=>k==='empty9'?null:nodes[k]??=el(),btn:k=>k,cleanName:String,esc:String,I:String,
  clone:structuredClone,same:(a,b)=>JSON.stringify(a)===JSON.stringify(b),newId:()=> 'a',
  waiting:false,project:null,mesh:null,mode:'design',dirty:false,selected:'stock',ribbonPage:'design',
  componentSession:null,draft:null,edgeTool:null,historyBack:[],historyNext:[],viewName:'iso',
  HistoryTools:{remember(){},rolling:()=>false},feature:()=>{},features:()=>[],model:()=>ctx.project.model,
  partCam:()=>({}),variantInfo:()=>({}),validateSelection:s=>s,resetTool(){},clearPlan(){},face(){},
  pause(){},render(){},nameBar(){},labelView(){},download:b=>ctx.archive=b,
  view:{camera:()=>({}),history:[],setModel(){},setMesh(m){ctx.display=m.volume},restoreCamera(){}},
  msg:s=>messages.push(s),errorText:e=>e.message,busy:b=>ctx.waiting=b,
  api:async(url,data)=>{
   if(url==='documents')return {items:[]}
   assert.equal(url,'mesh')
   const model=structuredClone(data.model)
   calls.push(model)
   for(const c of model.components||[])delete c.source30
   if(ctx.fail&&model.components?.some(c=>c.model.d===10))throw Error('Yüz bulunamadı')
   return {model,mesh:{volume:model.components?.reduce((n,c)=>n+c.model.d,0)||model.d}}
  }
 })
 ctx.window=ctx
 const run=src=>vm.runInContext(src,ctx)
 const work=read('workbench'),app=read('app')
 run(read('linked30'));run(read('documents'))
 run(work.slice(work.indexOf('function makeComponent('),work.indexOf('async function editComponent(')))
 run(app.slice(app.indexOf('async function apply('),app.indexOf('function showError(')))
 run(app.slice(app.indexOf('async function jump('),app.indexOf('function rename(')))
 await ctx.apply({name:'Flanş',model:{d:8}},'stock',true,'reset',true)
 ctx.Documents.init()
 const source=ctx.Documents.tabId(),id=ctx.project.documentId30
 await ctx.enterAssembly()
 const asm=ctx.Documents.tabId()
 const next=structuredClone(ctx.project)
 next.model.components.push({...ctx.makeComponent(ctx.Documents.partTabs()[0]),id:'b',position:[40,0,0]})
 await ctx.apply(next,'b',false,'edit',true)
 const resize=async d=>{
  await ctx.Documents.activate26(source)
  await ctx.apply({name:'Flanş',model:{d}},'stock',false,'edit',true)
  assert.equal(ctx.project.documentId30,id)
 }
 return {ctx,id,source,asm,docs:ctx.Documents,resize,messages,calls}
}
test('Source revisions rebuild both snapshots together and undo pauses only their links',async()=>{
 const {ctx,id,asm,docs,resize}=await session()
 assert.match(id,/^[a-f0-9]{32}$/)
 assert.ok(ctx.project.model.components.every(c=>c.source30.id===id))
 await resize(10)
 await docs.activate26(asm)
 assert.equal(ctx.display,20)
 assert.equal(ctx.project.model.components[1].position[0],40)
 assert.equal(ctx.dirty,true)
 await ctx.jump('undo',1,true)
 assert.equal(ctx.display,16)
 assert.equal(ctx.project.model.components[0].source30.paused,true)
 await resize(11)
 await docs.activate26(asm)
 assert.equal(ctx.display,16)
 await ctx.Linked30.command('source30-update',ctx.project.model.components[0])
 assert.equal(ctx.display,19)
 assert.equal(ctx.project.model.components[0].source30.paused,undefined)
 assert.equal(ctx.project.model.components[1].source30.paused,true)
})
test('Unlink preserves the local snapshot and reloading a part with its identity refreshes the other',async()=>{
 const {ctx,asm,docs,resize}=await session()
 await ctx.Linked30.command('source30-unlink',ctx.project.model.components[0])
 assert.equal(ctx.project.model.components[0].source30,undefined)
 await resize(10);await docs.activate26(asm)
 assert.equal(ctx.display,18)
 const saved=JSON.parse(JSON.stringify(ctx.project))
 await resize(14)
 await docs.open26(saved)
 assert.equal(ctx.display,22)
 assert.equal(ctx.project.model.components[0].source30,undefined)
})
test('Duplicate source IDs, variants and invalid metadata never silently rebind',async()=>{
 const {ctx,id,docs,resize,asm,messages}=await session()
 await resize(10)
 assert.notEqual(ctx.Linked30.copy(ctx.project).documentId30,id)
 assert.equal(ctx.Linked30.read({source30:{id:'../../part.eksen'}}),null)
 await docs.newPart({...ctx.project,model:{d:33}})
 await docs.activate26(asm)
 assert.equal(ctx.display,16)
 assert.match(messages.at(-1),/Birden fazla/)
 const source=docs.sources30()[0]
 assert.match(ctx.Linked30.propose(ctx.project,[{...source,variant:'B'}]).note,/varyantı kapalı/)
 assert.match(ctx.Linked30.propose(ctx.project,[]).note,/Kaynak kapalı/)
})
test('A broken mate preserves all snapshots. Retry after a source repair succeeds',async()=>{
 const {ctx,docs,resize,asm,messages}=await session()
 await resize(10);ctx.fail=true
 await docs.activate26(asm)
 assert.equal(ctx.display,16);assert.match(messages.at(-1),/Yüz bulunamadı/)
 assert.equal(ctx.historyBack.length,1)
 await resize(12);await docs.activate26(asm)
 assert.equal(ctx.display,24)
})
test('Save all validates dormant assemblies before download and updates their undo stacks',async()=>{
 const {ctx,docs,resize,asm}=await session()
 await resize(10);ctx.fail=true
 await assert.rejects(docs.command('doc-saveall'),/Yüz bulunamadı/)
 assert.equal(ctx.archive,undefined)
 assert.equal(docs.source26(asm).project.model.components[0].model.d,8)
 ctx.fail=false
 await docs.command('doc-saveall')
 assert.match(await ctx.archive.text(),/"d":10/)
 assert.equal(docs.source26(asm).project.model.components[1].model.d,10)
 await docs.activate26(asm)
 assert.equal(ctx.dirty,false)
 await ctx.jump('undo',1,true)
 assert.equal(ctx.display,16)
})
test('A local component override is detached without changing its twin',async()=>{
 const {ctx,docs,resize,asm}=await session()
 const p=structuredClone(ctx.project)
 p.model.components[0].model.d=5
 await ctx.apply(p,'a',false,'edit',true)
 assert.equal(ctx.project.model.components[0].source30,undefined)
 await resize(11);await docs.activate26(asm)
 assert.equal(ctx.display,16)
 assert.equal(ctx.project.model.components[0].model.d,5)
})
