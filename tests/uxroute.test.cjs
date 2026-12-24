// Exercise the actual router and history with a stand-in dialog and mesh driver.
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const source=name=>fs.readFileSync(path.join(__dirname,'..','ui',name+'.js'),'utf8')
function setup(){
 const nodes={},events={},deferred=[],get=id=>nodes[id]??={dataset:{},classList:{remove(){}},scrollIntoView(){}}
 const document={
  getElementById:get,querySelectorAll:()=>[],addEventListener(k,f){events[k]=f},
  querySelector(selector){
   const action=selector.match(/data-sk="(\w+)"/)
   return action?{click(){ctx.picked=action[1]}}:null
  }
 }
 const ctx=vm.createContext({Issues9:{add(){}},
  document,queueMicrotask,setTimeout(fn,delay){if(delay===0)deferred.push(fn)},clearTimeout(){},addEventListener(){},System9:{value:{notice:3300}},
  Area9:{cancel(){}},Select9:{clear(){}},Manager9:{clear(){}},Ribbon9:{custom:()=>false},InputTools:{onKey:()=>false},
  SketchPad:{open(config){ctx.sketch=config}},Documents:{command(action){ctx.docAction=action}},
  SketchFeature:{active:()=>false,clear(){},open(row,kind,action){ctx.feature={row,kind,action}}}
 })
 ctx.window=ctx
 const run=s=>vm.runInContext(s,ctx)
 for(const name of ['desktop','workbench','surfaces','historytools','draft13','sketchFlow','app'])run(source(name).replace(/\binit\(\)\s*$/,''))
 run(`
  const topFace={id:3,origin:[0,0,0],normal:[0,0,1],u:[1,0,0],v:[0,1,0]}
  project={name:'Part',model:{stock:{type:'rect',w:120,h:80,t:12,r:0},features:[]},metadata:{number:'A'}}
  dirty=true;historyBack.push({name:'prior'})
  mesh={planes:[topFace],bounds:[[-60,-40,-12],[60,40,0]]}
  view={setFace(p){this.chosen=p},setView(v){this.v=v},camera(){return {v:this.v||'iso'}}}
  render=()=>{}
  api=async(url,{model})=>({model,mesh:{before:true}})
  apply=async(p,id,fit,how)=>{globalThis.applied={p,id,how};project=p;selected=id;return true}
 `)
 const submit=()=>ctx.sketch.onApply({...ctx.sketch.spec,profile:{type:'circle',x:4,y:2,r:3}})
 const flush=()=>{for(const fn of deferred.splice(0))fn()}
 return {run,ctx,get,events,submit,flush}
}
test('Sketch and shape-first tools store an independent draft and preserve the active solid',async()=>{
 for(const tool of ['','rect','center','circle','polygon']){
  const {run,ctx,get,submit,flush}=setup()
  await run("command('"+(tool?'draw-'+tool:'sketch')+"')")
  assert.match(get('bottom').innerHTML,/plane-front/)
  assert.equal(ctx.sketch,undefined)
  await run("onModelFace(3,[23,10,0],'stock')")
  assert.equal(ctx.sketch.standalone,true)
  assert.equal(ctx.sketch.spec.plane.id,3)
  assert.equal(ctx.picked,tool||undefined)
  assert.equal(ctx.sketch.camera.v,'iso')
  assert.equal(ctx.sketch.solidModel,run('model()'))
  assert.equal(ctx.sketch.mesh,run('mesh'))
  assert.equal(await submit(),true)
  flush()
  assert.equal(ctx.applied.p.model.stock.w,120)
  assert.equal(ctx.applied.p.model.operations,undefined)
  const [row]=ctx.applied.p.model.draftSketches
  assert.equal(ctx.applied.id,row.id)
  assert.equal(row.spec.profile.r,3)
  assert.equal(row.spec.plane.id,3)
  assert.equal(row.spec.mode,undefined)
  assert.equal(ctx.applied.how,'edit')
  assert.equal(ctx.docAction,undefined)
  assert.equal(ctx.feature,undefined)
 }
})
for(const order of ['face first','command first'])test('Face sketches retain the rendered solid and its holes, '+order,async()=>{
 for(const action of ['surface-choose','sketch','surface-sketch','draft13-new','draw-circle']){
  const {run,ctx,submit}=setup()
  run(`
   model().operations=[{kind:'extrude',mode:'cut',end:'through',plane:topFace,profile:{type:'circle',r:3,x:-21,y:8}}]
   mesh.vertices=[[-60,-40,0],[60,-40,0],[60,40,0],[-60,40,0]]
   mesh.faces=[[0,1,2],[0,2,3]]
  `)
  const before=run('model()'),body=run('mesh')
  const pick=()=>run("onModelFace(3,[23,10,0],'stock')")
  if(order==='face first')await pick()
  await run("command('"+action+"')")
  if(order==='command first'){
   assert.equal(ctx.sketch,undefined,action+' should wait for a face on an existing body')
   await pick()
  }
  assert.equal(ctx.sketch.spec.plane.id,3,action)
  assert.equal(ctx.sketch.standalone,true,action)
  assert.equal(ctx.sketch.allowBoolean,true,action)
  assert.equal(ctx.sketch.mesh,body,action)
  assert.equal(ctx.sketch.solidModel,before,action)
  assert.equal(await submit(),true,action)
  const saved=ctx.applied.p.model
  assert.equal(saved.sketchOnly,undefined,action)
  assert.deepEqual(saved.stock,before.stock,action)
  assert.deepEqual(saved.operations,before.operations,action)
  assert.equal(saved.draftSketches[0].spec.plane.id,3,action)
 }
})
test('Yüzde çizim on a selected face starts a new sketch instead of reopening the source of the extrusion',async()=>{
 for(const action of ['sketch','surface-choose']){
  const {run,ctx,submit}=setup()
  run(`
   const profile={type:'polygon',points:[[-60,-40],[60,-40],[60,40],[-60,40]]}
   project.model={base:{kind:'extrude',mode:'base',length:12,sourceDraft:'@dA',profile},
    draftSketches:[{id:'@dA',name:'Eskiz 1',spec:{profile}}]}
   mesh.vertices=[[-60,-40,0],[60,-40,0],[60,40,0],[-60,40,0]]
   mesh.faces=[[0,1,2],[0,2,3]]
   selected='@dA'
  `)
  const before=run('model()')
  await run("onModelFace(3,[23,10,0],'stock')")
  run("selected='@dA'")
  assert.equal(run('Draft13.get().id'),'@dA')
  assert.equal(run('getPlane().id'),3)
  await run("command('"+action+"')")
  assert.equal(ctx.sketch.spec.plane.id,3,action)
  assert.equal(ctx.sketch.spec.profile,undefined,action)
  assert.equal(ctx.sketch.mesh,run('mesh'),action)
  assert.equal(ctx.sketch.solidModel,before,action)
  assert.equal(await submit(),true,action)
  const saved=ctx.applied.p.model
  assert.deepEqual(saved.base,before.base,action)
  assert.deepEqual(saved.draftSketches[0],before.draftSketches[0],action)
  assert.equal(saved.draftSketches.length,2,action)
  assert.equal(saved.draftSketches[1].spec.plane.id,3,action)
 }
})
test('A tree reference keeps the requested tool and records the oriented camera',async()=>{
 for(const axis of ['top','front','right']){
  const {run,ctx}=setup()
  await run("command('draw-circle')")
  await run("command('plane-"+axis+"')")
  assert.equal(ctx.picked,'circle')
  assert.equal(ctx.sketch.spec.plane.id,0)
  assert.equal(ctx.sketch.camera.v,axis)
 }
})
test('Escape clears the pending command without changing the selection or project history',async()=>{
 const {run,events,ctx}=setup()
 await run("command('draw-rect')")
 events.keydown({key:'Escape',target:{matches:()=>false},preventDefault(){}})
 await run("onModelFace(3,[0,0,0],'stock')")
 assert.equal(run('getPlane().id'),3)
 assert.equal(ctx.sketch,undefined)
 assert.equal(run('dirty&&historyBack.length===1'),true)
})
test('Cancel restores the face and clicked position, including when using a tangent plane',async()=>{
 for(const tangent of [false,true]){
  const {run,ctx}=setup()
  if(tangent)run('topFace.source=9;topFace.id=0')
  run('setWorkingPlane(topFace,[4,5,0])')
  await run("command('sketch')")
  assert.equal(ctx.sketch.standalone,true)
  assert.equal(ctx.sketch.spec.plane.id,tangent?0:3)
  ctx.sketch.onCancel()
  assert.equal(run('getPlane()===topFace&&clickedPoint[0]===4&&clickedPoint[1]===5'),true)
 }
})
test('Sketch and plane selection cannot discard a pending form',async()=>{
 for(const pending of ["$('editor').dataset.changed='true'","draft={type:'hole'}"]){
  const {run,ctx}=setup()
  run(pending)
  for(const action of ['sketch','surface-choose','draw-circle','plane-top'])await run("command('"+action+"')")
  assert.equal(run('getPlane()'),null)
  assert.equal(ctx.sketch,undefined)
  assert.equal(run("!!(draft||$('editor').dataset.changed)"),true)
 }
})
test('New routes to a fresh document without opening a feature or modifying the active project',async()=>{
 for(const action of ['new','new-sketch','blank-sketch']){
  const {run,ctx}=setup()
  await run("command('"+action+"')")
  assert.equal(ctx.docAction,'doc-new')
  assert.equal(ctx.sketch,undefined)
  assert.equal(ctx.feature,undefined)
  assert.equal(ctx.applied,undefined)
  assert.equal(run('project.metadata.number'),'A')
 }
})
test('Editing a face feature reconstructs the prefix, retaining subsequent operations on apply',async()=>{
 const {run,ctx}=setup()
 run(`model().operations=['add','cut','add'].map(mode=>({mode,kind:'extrude',plane:topFace}));selected='@s1'`)
 await run("command('edit-profile')")
 assert.equal(ctx.sketch.solidModel.operations.length,1)
 assert.equal(ctx.sketch.mesh.before,true)
 await ctx.sketch.onApply({...ctx.sketch.spec,length:42})
 assert.equal(ctx.applied.p.model.operations.length,3)
 assert.equal(ctx.applied.p.model.operations[1].length,42)
 assert.equal(ctx.applied.how,'edit')
 assert.equal(run('waiting'),false)
})

test('A requested feature waits for the drawing to finish before opening its parameters',async()=>{
 for(const kind of ['extrude','revolve'])for(const action of ['add','cut']){
  const {run,ctx,get,submit,flush}=setup()
  await run("command('"+(action==='cut'?'cut-':'')+kind+"')")
  assert.match(get('bottom').innerHTML,action==='cut'?/Kesim/:/Ekle/)
  assert.equal(ctx.sketch,undefined)
  await run("onModelFace(3,[1,2,0],'stock')")
  assert.equal(ctx.sketch.standalone,true)
  assert.equal(ctx.sketch.solidModel,run('model()'))
  assert.equal(ctx.sketch.spec.plane.id,3)
  assert.equal(ctx.feature,undefined)
  assert.equal(await submit(),true)
  flush()
  assert.equal(ctx.feature.action,action)
  assert.equal(ctx.feature.kind,kind)
  assert.equal(ctx.feature.row,run('Draft13.get()'))
  assert.equal(run('model().operations'),undefined)
  assert.equal(ctx.docAction,undefined)
 }
})
test('Features reuse a selected sketch directly without launching the drawing tool again',async()=>{
 for(const action of ['add','cut','base']){
  const {run,ctx}=setup()
  if(action==='base')run('project.model={sketchOnly:true}')
  run("model().draftSketches=[{id:'@dA',name:'A',spec:{profile:{type:'circle',x:2,y:3,r:1}}}];selected='@dA'")
  await run(action==='cut'?"command('cut-extrude')":"command('extrude')")
  assert.equal(ctx.feature.action,action)
  assert.equal(ctx.feature.kind,'extrude')
  assert.equal(ctx.feature.row,run('Draft13.get()'))
  assert.equal(ctx.sketch,undefined)
  assert.equal(ctx.applied,undefined)
 }
})
test('Automatic reuse only considers unused sketches when no sketch or face was selected',async()=>{
 for(const spare of [true,false]){
  const {run,ctx,get}=setup()
  run(`
   const row=id=>({id,name:id,spec:{profile:{type:'circle',x:0,y:0,r:3}}})
   model().draftSketches=[row('@dA')]
   model().operations=[{kind:'extrude',mode:'add',sourceDraft:'@dA'}]
   selected='stock'
  `)
  if(spare)run("model().draftSketches.push(row('@dB'))")
  await run("command('cut-extrude')")
  if(spare)assert.equal(ctx.feature.row.id,'@dB')
  else{
   assert.equal(ctx.feature,undefined)
   assert.match(get('bottom').innerHTML,/plane-front/)
  }
  assert.equal(ctx.sketch,undefined)
  assert.equal(ctx.applied,undefined)
 }
})
test('A deferred feature never opens in another document after the sketch was saved',async()=>{
 const {run,ctx,submit,flush}=setup()
 run('setWorkingPlane(topFace,[0,0,0])')
 await run("command('extrude')")
 assert.equal(await submit(),true)
 assert.equal(ctx.feature,undefined)
 run("project=clone(project);project.name='Another tab'")
 flush()
 assert.equal(ctx.feature,undefined)
 assert.equal(ctx.applied.p.model.draftSketches.length,1)
})
