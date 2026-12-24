// Run with node --test tests/uxcut.test.cjs. No browser, server or CAD kernel required.
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const source=name=>fs.readFileSync(path.join(__dirname,'..','ui',name+'.js'),'utf8')
function setup(){
 const nodes={},events={},timers=new Map()
 const element=()=>({
  isConnected:true,dataset:{},classList:{add(){},remove(){}},
  addEventListener(k,f){this[k]=f},focus(){},select(){},before(x){if(x.id)nodes[x.id]=x},
  querySelector(k){return get(k)},checkValidity(){return true},closest(){return {}}
 })
 const get=k=>nodes[k]??=element()
 const document={
  getElementById:get,querySelectorAll:()=>[],querySelector:()=>null,createElement:element,
  addEventListener(k,f){events[k]=f}
 }
 const ctx=vm.createContext({Issues9:{add(){}},
  document,Event,studioIcons:{},desktopIcons:{},addEventListener(){},edgeTool:null,
  InputTools:{onKey:()=>false},HistoryTools:{blocked:()=>false},Ribbon9:{custom:()=>false},
  componentSession:null,isStudioAction:()=>false,System9:{value:{notice:3300}},
  Area9:{cancel(){}},Select9:{clear(){}},endFinish(){},endSpread(){},specialForm:()=>false,
  validateSelection:x=>x,openSketch:(...args)=>args,SketchPad:{open(config){ctx.sketch=config}},
  setTimeout(fn,delay){if(delay!==3300)timers.set(fn,fn);return fn},clearTimeout(fn){timers.delete(fn)}
 })
 ctx.window=ctx
 const run=s=>vm.runInContext(s,ctx)
 Object.defineProperty(get('right'),'innerHTML',{set(html){
  const form=nodes.editor=element(),els=form.elements=[]
  for(const [tag,type,name] of html.matchAll(/<input type="(number|checkbox)"[^>]*name="(\w+)"[^>]*>/g)){
   const field=els[name]=Object.assign(element(),{
    type,name,value:tag.match(/value="([^"]+)"/)?.[1],checked:tag.includes('checked'),
    dispatchEvent(e){assert(e.bubbles);form.oninput();form.input()},
    focus(){ctx.focused=name}
   })
   Object.defineProperty(field,'valueAsNumber',{get:()=>Number(field.value)})
   els.push(field)
  }
 }})
 run(source('draft13'));run(source('manager9'));run(source('surfaces'));run(source('app').replace(/\binit\(\)\s*$/,''))
 run(`
  project={model:{stock:{type:'rect',w:120,h:80,t:12,r:0},features:[]}}
  const topFace={id:3,normal:[0,0,1],origin:[0,0,0],u:[1,0,0],v:[0,1,0]}
  mesh={planes:[topFace],volume:120*80*12,bounds:[[-60,-40,-12],[60,40,0]]}
  view={model:project.model,mesh,camera(){return {}},setFace(){},highlight(){},setMesh(m){this.mesh=m},setModel(m){this.model=m}}
  render=()=>editForm()
  api=async(url,{model})=>({model,mesh:{...model.features.at(-1),volume:mesh.volume-1}})
  apply=async p=>{globalThis.committed=p;return true}
  historyBack.push(project)
 `)
 const flush=()=>{assert.equal(timers.size,1);const [fn]=timers.keys();timers.delete(fn);return fn()}
 return {run,get,flush,ctx,events}
}
test('Direct cuts preview editable dimensions and focus the appropriate field',async()=>{
 for(const stock of ['rect','disc'])for(const [tool,focus] of [['hole','d'],['pocket','w']]){
  const {run,ctx,flush}=setup()
  run("stock().type='"+stock+"'")
  await run("command('"+tool+"')")
  run("view.onPoint(23.12,-11.03)")
  assert.equal(ctx.focused,focus)
  await flush()
  assert.equal(run('view.mesh.x'),23.1)
  assert.equal(run('view.mesh.type'),tool)
  assert.equal(run('features().length'),0)
 }
})
test('Face holes keep the circle tool and pockets start a standalone sketch on the selected plane',async()=>{
 for(const change of ['','currentPlane.id=0','currentPlane.normal=[1,0,0]','currentPlane.normal=[0,0,-1]',
  'currentPlane.origin[2]=-2','currentPlane.source=3','mesh.planes.push({...topFace,id:4})',
  "model().exchange={source:'step'}",'delete model().stock']){
  const {run,ctx}=setup()
  run('render=()=>{};currentPlane=topFace;'+change)
  assert.deepEqual(await run("command('hole')"),['extrude','cut',null,'circle'])
  await run("command('pocket')")
  assert.equal(ctx.sketch.standalone,true)
  assert.equal(ctx.sketch.solidModel,run('model()'))
  assert.equal(ctx.sketch.spec.plane.id,run('topFace.id'))
  assert.deepEqual(ctx.sketch.spec.plane.normal,run('topFace.normal'))
  assert.deepEqual(ctx.sketch.spec.plane.origin,run('topFace.origin'))
  assert.equal(ctx.committed,undefined)
 }
})
test('A new point refreshes the preview and changes exactly the committed position',async()=>{
 const {run,get,flush}=setup()
 run("startCut('hole')")
 await flush()
 assert.equal(get('pmStatus9').dataset.state,'ok')
 run('view.onPoint(25,-15)')
 assert.equal(run('view.mesh===mesh'),true)
 assert.equal(get('pmStatus9').dataset.state,'loading')
 await flush()
 assert.equal(run('view.mesh.x'),25)
 await get('editor').onsubmit({preventDefault(){}})
 assert.equal(run('committed.model.features[0].x'),25)
 assert.equal(run('committed.model.features[0].y'),-15)
})
test('Late and invalid previews cannot overwrite the last committed mesh',async()=>{
 const {run,flush,get}=setup()
 run("let resolve;api=()=>new Promise(r=>resolve=r);startCut('pocket')")
 const pending=flush()
 run("view.onPoint(12,17);resolve({model:{},mesh:{volume:9}})")
 await pending
 assert.equal(run('view.mesh===mesh'),true)
 run("api=async()=>{throw Error('Geçersiz cep')}")
 await flush()
 assert.equal(get('pmStatus9').dataset.state,'error')
 assert.equal(run('view.mesh===mesh'),true)
})
test('Ctrl+Z skips native fields, then cancels a pending draft before touching model history',()=>{
 const {run,events}=setup()
 run("startCut('hole')")
 let prevented=false
 const key=input=>events.keydown({key:'z',ctrlKey:true,target:{matches:()=>input},preventDefault(){prevented=true}})
 key(true)
 assert.equal(prevented,false)
 assert.equal(run('draft.type'),'hole')
 key(false)
 assert.equal(prevented,true)
 assert.equal(run('draft'),null)
 assert.equal(run('historyBack.length'),1)
})
