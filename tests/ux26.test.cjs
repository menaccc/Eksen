// Real 0.26 command and draft handlers. The dialog and geometry commit are test seams.
const test=require('node:test'), assert=require('node:assert/strict')
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm')
function session(){
 const nodes={}, document={
  getElementById:id=>nodes[id]??={dataset:{},classList:{remove(){}},scrollIntoView(){}},
  querySelectorAll:()=>[],querySelector:()=>null,addEventListener(){}
 }
 const ctx=vm.createContext({
  document,queueMicrotask,setTimeout(){},clearTimeout(){},addEventListener(){},
  System9:{value:{notice:3300}},Issues9:{add(){}},Ribbon9:{custom:()=>false},
  Area9:{cancel(){}},Select9:{clear(){}},Manager9:{clear(){}},
  SketchPad:{open(opts){ctx.dialog=opts}}
 })
 ctx.window=ctx
 const run=s=>vm.runInContext(s,ctx)
 for(const name of ['desktop','workbench','surfaces','historytools','draft13','sketchSheet','sketchFeature','sketchFlow','app']){
  const code=fs.readFileSync(path.join(__dirname,'..','ui',name+'.js'),'utf8')
  run(code.replace(/\binit\(\)\s*$/,''))
 }
 run(`
  project={name:'Plate',material:{name:'Al',density:2700},density:2700,
   model:{stock:{type:'rect',w:60,h:40,t:12,r:0},features:[]}}
  const topFace={id:3,stockSide:'top',origin:[0,0,0],normal:[0,0,1],u:[1,0,0],v:[0,1,0]}
  const bottomFace={id:4,stockSide:'bottom',origin:[0,0,-12],normal:[0,0,-1],u:[1,0,0],v:[0,-1,0]}
  mesh={planes:[topFace,bottomFace],bounds:[[-30,-20,-12],[30,20,0]]}
  view={setFace(){},setView(){},camera(){return {yaw:0,elevation:1,roll:0}}}
  render=()=>{}
  SketchFeature.open=(row,kind,action)=>{
   window.panel={row,kind,action,preview:SketchFeature.candidate(row,kind,action,{length:5,direction:action==='add'?'out':'in',axis:'y',angle:180,thickness:2})}
  }
  const commitPreview=()=>apply(...panel.preview,true,'edit')
  apply=async(p,id,fit,how)=>{if(how!=='edit')throw Error('Expected edit');project=p;selected=id;return true}
 `)
 const submit=async()=>assert.equal(await ctx.dialog.onApply({...ctx.dialog.spec,
  profile:{type:'circle',x:5,y:2,r:3}}),true)
 return {run,ctx,submit}
}

test('Blank sketch documents keep standalone drafts until the first extrusion',async()=>{
 const {run,ctx,submit}=session()
 run('project.model={sketchOnly:true};mesh={planes:[],faces:[],sketchOnly:true}')
 await run("command('sketch')")
 assert.equal(ctx.dialog.standalone,true)
 await submit()
 assert.equal(run('model().sketchOnly && Draft13.rows().length'),1)
 await run("command('extrude')")
 assert.equal(ctx.panel.action,'base')
 assert.equal(run('model().sketchOnly'),true)
 await run('commitPreview()')
 assert.equal(run('model().base.profile.r'),3)
 assert.equal(run('model().sketchOnly'),undefined)
 assert.equal(run('Draft13.rows().length'),1)
})

test('Reopening a face feature retains the earlier sweep path and later drafts on commit',async()=>{
 const {run,ctx,submit}=session()
 run(`
  const pathRow={id:'@dspine',name:'Path',spec:{open:true,profile:{type:'polygon',points:[[0,0],[10,0]]}}}
  const extra={id:'@dextra',name:'Extra',spec:{profile:{type:'circle',r:2,x:0,y:0}}}
  model().draftSketches=[pathRow,extra]
  model().operations=[
   {kind:'sweep',mode:'add',profile:{type:'circle',r:1},pathDraft:pathRow},
   {kind:'extrude',mode:'cut',plane:topFace,profile:{type:'circle',r:3,x:5,y:2},length:3}
  ]
  selected='@s1'
  api=async(url,{model})=>({model,mesh})
 `)
 await run("command('edit-profile')")
 assert.deepEqual(Array.from(ctx.dialog.solidModel.draftSketches,d=>d.id),['@dspine'])
 await submit()
 assert.deepEqual(Array.from(run('Draft13.rows()'),d=>d.id),['@dspine','@dextra'])
 assert.equal(run('steps()[0].pathDraft.id'),'@dspine')
})

test('Adding on a plate preserves the selected anchor, material and unrelated draft',async()=>{
 const {run,ctx,submit}=session()
 run("model().draftSketches=[{id:'@dA',name:'A',spec:{profile:{type:'circle',x:0,y:0,r:1}}}]")
 await run("onModelFace(3,[5,2,0],'stock')")
 await run("command('sketch')")
 assert.equal(ctx.dialog.spec.mode,'add')
 assert.equal(ctx.dialog.solidModel,run('model()'))
 await submit()
 assert.equal(run('model().operations'),undefined)
 assert.equal(run('Draft13.rows().length'),2)
 await run("command('extrude')")
 assert.equal(ctx.panel.action,'add')
 await run("commitPreview()")
 const p=run('project'),op=p.model.operations[0]
 assert.equal(op.plane.stockFace.side,'top')
 assert.deepEqual([...op.plane.stockFace.at],[5,2])
 assert.equal(p.model.stock.t,12)
 assert.equal(p.model.draftSketches[0].id,'@dA')
 assert.equal(p.material.name,'Al')
 assert.equal(p.material.density,p.density)
})

test('A saved bottom-face draft follows the new stock thickness and face ID when cut',async()=>{
 const {run,ctx,submit}=session()
 await run("onModelFace(4,[5,-2,-12],'stock')")
 await run("command('draft13-new')")
 assert.equal(ctx.dialog.standalone,true)
 assert.equal(ctx.dialog.solidModel,run('model()'))
 ctx.dialog.onCancel()
 assert.equal(run('getPlane()===bottomFace && Draft13.rows().length===0'),true)
 await run("command('draft13-new')")
 await submit()
 const original=run('Draft13.get()')
 run('model().stock.t=18;bottomFace.id=9;bottomFace.origin[2]=-18;mesh.bounds[0][2]=-18')
 await run("command('cut-extrude')")
 assert.equal(ctx.panel.action,'cut')
 assert.equal(original.spec.plane.origin[2],-12)
 await run("commitPreview()")
 const op=run('model().operations[0]')
 assert.equal(op.plane.id,9)
 assert.equal(op.plane.origin[2],-18)
 assert.equal(op.sourceDraft,original.id)
 assert.equal(op.plane.stockFace.side,'bottom')
 assert.deepEqual([...op.plane.stockFace.at],[5,-2])
 assert.equal(run('Draft13.rows().length'),1)
})

test('Sheet uses the drawn outline and keeps its source selectable',async()=>{
 const {run,ctx}=session()
 run('project.model={sketchOnly:true};mesh={planes:[],sketchOnly:true}')
 await run("command('draw-rect')")
 const profile={type:'polygon',points:[[2,3],[42,3],[42,23],[2,23]]}
 assert.equal(await ctx.dialog.onApply({...ctx.dialog.spec,profile}),true)
 const row=run("Draft13.get()")
 await run("command('sheet')")
 assert.equal(ctx.panel.kind,'sheet')
 assert.equal(run("model().sketchOnly"),true)
 await run("commitPreview()")
 assert.equal(run("model().sheet.sourceDraft"),row.id)
 assert.equal(run("SketchFlow.consumed(Draft13.rows()[0].id)"),true)
 assert.equal(run("Draft13.rows().length"),1)
})

test('Only an unused sketch can be picked on a body without first selecting it in the tree',()=>{
 const {run}=session()
 run("model().draftSketches=[{id:'@d1'},{id:'@d2'}];model().operations=[{sourceDraft:'@d1'}]")
 run("const canvas={components:new Set(),mesh:{draftSketchPaths:{'@d1':[[[0,10],[100,10]]],'@d2':[[[0,50],[100,50]]]}},project:p=>p}")
 assert.equal(run("SketchFlow.pick(canvas,[30,10])"),false)
 assert.equal(run("SketchFlow.pick(canvas,[30,52])"),true)
 assert.equal(run("selected"),'@d2')
})
