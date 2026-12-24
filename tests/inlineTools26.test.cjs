// Minimal browser boundary for the real inline editor manager and draft handlers.
const assert=require('node:assert/strict'),test=require('node:test')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const source=name=>fs.readFileSync(path.join(__dirname,'../ui',name+'.js'),'utf8')
function scene(){
 const doc=new EventTarget(),nodes={},calls=[]
 class Panel extends EventTarget{
  constructor(){super();this.dataset={};this.isConnected=false}
  setAttribute(k,v){this[k]=v}
  contains(target){return target===this}
  remove(){this.isConnected=false}
 }
 doc.createElement=()=>new Panel()
 const host=nodes.right={replaceChildren(pane){pane.isConnected=true;host.panel=pane}}
 const submit={},form={requestSubmit:button=>calls.push(button===submit?'submit':'invalid')}
 const ctx=vm.createContext({
  Event,queueMicrotask,document:doc,project:{model:{sketchOnly:true}},waiting:false,
  MutationObserver:class{observe(){}disconnect(){}},$:id=>nodes[id],
  q:(sel,pane)=>sel==='form'&&pane.innerHTML.includes('<form')?form:sel.startsWith('button')?submit:null,qa:()=>[],
  esc:s=>s,I:()=>'',btn:()=>'',msg:m=>calls.push(m),render:()=>calls.push('render')
 })
 ctx.window=ctx
 vm.runInContext(source('inlineTools'),ctx)
 const key=(key,ctrlKey=false)=>doc.dispatchEvent(Object.assign(new Event('keydown',{cancelable:true}),{key,ctrlKey}))
 return {api:ctx.InlineTools,key,ctx,nodes,calls,form,submit,host}
}

test('Opening a side editor protects buffered changes and keeps camera actions available',()=>{
 const {api,nodes,host,calls}=scene()
 nodes.editor={dataset:{changed:'1'}}
 assert.throws(()=>api.open('A','<form></form>'),/onayla/)
 delete nodes.editor
 const dlg=api.open('B','<form></form>',{wide:true})
 assert.equal(host.panel,dlg.root)
 assert.equal(dlg.open,true)
 assert.equal(api.changed(),false)
 dlg.dispatchEvent(new Event('input'))
 assert.equal(api.changed(),true)
 assert.throws(()=>api.open('C',''),/iptal/)
 assert.equal(api.handle('node'),true)
 assert.equal(api.handle('doc-new'),true)
 assert.equal(api.handle('undo'),true)
 assert.equal(api.handle('face-top'),false)
 assert.equal(api.handle('fit'),false)
 assert.equal(api.allowFacePick(),false)
 dlg.allowFacePick=true
 assert.equal(api.allowFacePick(),true)
 assert.equal(calls.length,3)
 assert.equal(api.active(),true)
})
test('Ctrl+Enter submits only a valid active action, Escape restores the properties once',()=>{
 const {api,ctx,key,form,submit,calls}=scene()
 const dlg=api.open('A','<form></form>')
 dlg.addEventListener('close',()=>calls.push('restore'))
 assert.equal(key('Enter',true),false)
 submit.disabled=true;key('Enter',true)
 submit.disabled=false;form.inert=true;key('Enter',true)
 form.inert=false;ctx.waiting=true;key('Escape')
 assert.equal(api.active(),true)
 ctx.waiting=false;assert.equal(key('Escape'),false)
 assert.equal(api.active(),false)
 assert.equal(api.changed(),false)
 assert.equal(key('Escape'),true)
 dlg.close()
 assert.deepEqual(calls,['submit','restore','render'])
})
test('Rebuild cleans the preview without a render and an old completion cannot close the next tool',()=>{
 const {api,calls}=scene()
 const old=api.open('A','<form></form>')
 old.addEventListener('close',()=>calls.push('restore'))
 api.clear()
 const next=api.open('B','<form></form>')
 old.close()
 assert.equal(next.open,true)
 assert.deepEqual(calls,['restore'])
 assert.equal(api.handle('cancel'),true)
 assert.equal(api.active(),false)
 assert.deepEqual(calls,['restore','render'])
})
test('A read-only inspector can be replaced without losing a pending edit',()=>{
 const {api,calls}=scene()
 const dlg=api.open('Curvature','<div></div>')
 assert.equal(api.handle('node'),false)
 assert.equal(dlg.open,false)
 assert.deepEqual(calls,['render'])
})
test('An edited source preserves its supporting face and linked update errors never commit a partial project',async()=>{
 const {ctx}=scene(),events=[]
 const row={id:'@d1',name:'Eskiz 1',spec:{profile:{type:'circle',r:2},plane:{baseFace:{side:'end'}}}}
 Object.assign(ctx,{selected:row.id,mode:'design',clone:structuredClone,model:()=>ctx.project.model,
  mesh:{},view:{camera:()=>({})},resetTool(){},sketchReady:()=>true,getPlane:()=>null,clickedPoint:null,edgeTool:null,draft:null,
  SketchPad:{open:opts=>ctx.submitSketch=opts.onApply},SketchLinks:{
   inUse:()=>true,update(p,old,next){events.push([old.spec.profile.r,next.spec.profile.r]);if(next.spec.profile.r===0)throw Error('Bad sketch')}
  },apply:async p=>{ctx.project=p;return true}})
 ctx.project.model.draftSketches=[row]
 vm.runInContext(source('draft13'),ctx)
 await ctx.Draft13.command('draft13-delete')
 assert.equal(ctx.project.model.draftSketches[0],row)
 await ctx.Draft13.command('draft13-edit')
 await assert.rejects(ctx.submitSketch({profile:{type:'circle',r:0},plane:{}}),/Bad sketch/)
 assert.equal(ctx.project.model.draftSketches[0],row)
 await ctx.submitSketch({profile:{type:'circle',r:8},plane:{}})
 const next=ctx.project.model.draftSketches[0].spec
 assert.equal(next.profile.r,8)
 assert.equal(next.plane.baseFace.side,'end')
 assert.deepEqual(events,[[2,0],[2,8]])
})

test('Spline preview is temporary, then a linked sweep keeps the path and commits the displayed diameter',async()=>{
 const {ctx,nodes,api}=scene()
 const draftView={camera:()=>({}),restoreCamera(){},setFace(){},highlight(){},
  setMesh(m){this.mesh=m},setModel(m){this.model=m},mesh:{sketchOnly:true},model:ctx.project.model}
 const form=elements=>({elements,isConnected:true,reportValidity:()=>true,checkValidity:()=>true})
 const fields={useTangents:{checked:false},startAngle:{},endAngle:{}}
 Object.assign(nodes,{draft18Spline:form(fields),draft18Add:{},draft18Points:{},draft22Tangents:{},
  draft18Status:{},draft18Error:{},draft17Sweep:form({mode:{value:'base'},d:{valueAsNumber:6},transition:{value:'right'}}),
  draft17Status:{},draft17Error:{}})
 const models=[],commits=[]
 Object.assign(ctx,{model:()=>ctx.project.model,mode:'design',selected:'stock',draft:null,edgeTool:null,
  stepNames:{},studioIcons:{},newId:()=>'p',getPlane:()=>null,componentSession:null,view:draftView,viewName:'top',
  mesh:draftView.mesh,clone:structuredClone,rounds:()=>[],face(){},labelView(){},nice:String,errorText:e=>e.message,
  confirmBtn:()=>'',fields:items=>{for(const [name,,value] of items)if(/^[xy]\d+$/.test(name))fields[name]={value};return ''},
  resetTool:api.clear,setTimeout:fn=>{ctx.tick=fn;return 1},clearTimeout(){},same:(a,b)=>JSON.stringify(a)===JSON.stringify(b),
  api:async(endpoint,{model})=>{models.push(model);return {model,mesh:{sketchOnly:model.sketchOnly,volume:model.base?250:0}}},
  apply:async(p,id,fit,how,strict,cache)=>{commits.push({p,id,cache});api.clear();ctx.project=p;ctx.selected=id;return true}})
 vm.runInContext(source('loft'),ctx)
 vm.runInContext(source('draft13'),ctx)
 await ctx.Draft13.command('draft13-spline')
 fields.x1.value='16'
 nodes.draft18Spline.oninput()
 await ctx.tick()
 assert.equal(ctx.project.model.draftSketches,undefined)
 assert.equal(models[0].draftSketches[0].spec.profile.points[1][0],16)
 await nodes.draft18Spline.onsubmit({preventDefault(){}})
 assert.equal(commits[0].id,'@dp')
 assert.equal(commits[0].cache.model,models[0])
 assert.equal(ctx.project.model.sketchOnly,true)
 await ctx.Draft13.command('draft13-sweep')
 await ctx.tick()
 assert.equal(ctx.project.model.base,undefined)
 assert.equal(models[1].base.profile.r,3)
 await nodes.draft17Sweep.onsubmit({preventDefault(){}})
 assert.equal(commits[1].id,'stock')
 assert.equal(commits[1].cache.model,models[1])
 assert.equal(ctx.project.model.base.pathDraft,ctx.project.model.draftSketches[0].id)
 assert.equal(ctx.project.model.sketchOnly,undefined)
})
