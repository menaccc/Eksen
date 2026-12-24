const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const circle=(r=10)=>({type:'circle',r,x:0,y:0})
const poly=(w=40)=>({type:'polygon',points:[[0,0],[w,0],[w,30],[0,30]]})
function setup(profile=circle()){
 const row={id:'@d1',name:'Sketch',spec:{profile}}
 const ctx=vm.createContext({
  project:{model:{sketchOnly:true,draftSketches:[row]}},selected:row.id,
  clone:structuredClone,model:()=>ctx.project.model,mode:'design',mesh:{},view:{camera:()=>({})},
  resetTool(){},render(){},sketchReady:()=>true,clickedPoint:null,getPlane:()=>null,rounds:()=>[],
  SketchPad:{open:opts=>ctx.submit=opts.onApply},q:()=>null,
  apply:async(p,id,fit)=>{ctx.project=p;ctx.fit=fit;return true},
  btn:(a,i,label,style)=>style==='contextPrimary'?'!'+a+'!':a
 })
 ctx.window=ctx
 for(const n of ['draft13','sketchSheet','sketchFeature','sketchLinks','context26']){
  vm.runInContext(fs.readFileSync(path.join(__dirname,'..','ui',n+'.js'),'utf8'),ctx)
 }
 return {ctx,row,m:ctx.project.model,links:ctx.SketchLinks}
}
test('Only equivalent legacy snapshots adopt a source, preserving the old profile until the kernel resolves it',()=>{
 const {m,ctx,row,links}=setup()
 const stock={kind:'extrude',sourceDraft:row.id,length:-10,profile:circle()}
 delete m.sketchOnly
 m.base=stock
 m.operations=[{...stock,mode:'cut',profile:circle(8)},{...stock,mode:'add',length:-50}]
 links.update(ctx.project,row,{...row,spec:{profile:circle(14)}})
 assert.equal(m.base.linkedDraft,true)
 assert.equal(m.base.profile.r,10)
 assert.equal(m.operations[0].linkedDraft,undefined)
 assert.equal(m.operations[0].profile.r,8)
 assert.equal(m.operations[1].linkedDraft,true)
 assert.equal(m.operations[1].length,-50)
 assert.throws(()=>links.update(ctx.project,row,{...row,spec:{open:true,profile:poly()}}),/açık veya kapalı/)
})
test('A sheet edit preserves thickness and updates the contour. An unrelated sketch keeps the existing camera',async()=>{
 const {m,row,ctx}=setup(poly())
 const [p]=ctx.SketchFeature.candidate(row,'sheet','base',{thickness:2.5})
 assert.equal(m.sheet,undefined)
 assert.equal(p.model.sheet.linkedDraft,true)
 ctx.project=p
 ctx.Draft13.edit(ctx.Draft13.get())
 await ctx.submit({profile:poly(65)})
 assert.equal(ctx.project.model.sheet.w,65)
 assert.equal(ctx.project.model.sheet.t,2.5)
 assert.equal(ctx.fit,true)
 ctx.Draft13.edit(ctx.Draft13.get())
 await ctx.submit({profile:circle(22)})
 assert.equal(ctx.project.model.sheet.outline.profile.r,22)
 assert.equal(ctx.project.model.sheet.t,2.5)
 assert.equal(ctx.fit,true)
 ctx.selected='@d2'
 ctx.project.model.draftSketches.push({id:ctx.selected,spec:{profile:circle(3)}})
 ctx.Draft13.edit(ctx.Draft13.get())
 await ctx.submit({profile:circle(4)})
 assert.equal(ctx.fit,false)
 assert.equal(ctx.project.model.sheet.outline.profile.r,22)
})
test('A revolve remembers its selected edge or guide, and unlink preserves the current geometry',async()=>{
 const {ctx,row}=setup(poly())
 row.spec.guides=[{kind:'center',points:[[0,0],[0,25]]}]
 const make=axis=>ctx.SketchFeature.candidate(row,'revolve','base',{angle:65,axis})[0]
 const p=make('l2')
 assert.equal(p.model.base.axisSource.kind,'guide')
 assert.equal(p.model.base.linkedDraft,true)
 assert.equal(make('l3').model.base.axisSource.kind,'edge')
 ctx.project=p
 await ctx.Context26.command('context-unlink')
 const op=ctx.project.model.base
 assert.equal(op.angle,65)
 assert.equal(op.axisSource,undefined)
 assert.equal(op.sourceDraft,undefined)
 assert.equal(op.linkedDraft,undefined)
 assert.deepEqual(op.axisPoints,row.spec.guides[0].points)
 assert.equal(p.model.base.linkedDraft,true)
})
test('Suggestions follow sketch, face and history without pre-applying the operation',()=>{
 const {row,ctx,m}=setup()
 const first=(r,start=false)=>ctx.Context26.options(r,start)[0][0]
 assert.equal(first(row,true),'extrude')
 row.spec.plane={id:4}
 delete m.sketchOnly
 assert.equal(first(row),'context-bore')
 assert.match(ctx.Context26.ribbon(''),/!context-bore!/)
 const [p]=ctx.SketchFeature.candidate(row,'extrude','cut',{end:'through',direction:'in'})
 assert.equal(m.operations,undefined)
 assert.equal(p.model.operations[0].end,'through')
 assert.equal(p.model.operations[0].linkedDraft,true)
 ctx.project=p
 assert.match(ctx.Context26.ribbon(''),/!draft13-edit!/)
 assert.doesNotMatch(ctx.Context26.ribbon(''),/!context-bore!/)
 row.spec.innerProfiles=[circle(1)]
 assert.equal(first(row),'cut-extrude')
 const section={spec:{open:true,profile:poly()}}
 assert.equal(first(section,true),'sheet')
 section.spec.profile.points.push([-10,30])
 assert.equal(first(section,true),'draft13-sweep')
})

test('Inline pattern preview and removal preserve the source feature and its live link',async()=>{
 const {ctx,m}=setup()
 const nodes={arr:{reset(){}},arrRemove:{}}
 m.operations=[{kind:'extrude',mode:'cut',profile:circle(4),sourceDraft:'@d1',linkedDraft:true,pattern:{type:'linear',count:2}}]
 Object.assign(ctx,{selected:'@s0',steps:()=>m.operations,waiting:false,$:id=>nodes[id],
  labelSpec:()=>'',nice:String,kv:()=>'',fields:()=>'',confirmBtn:()=>'',values:()=>({count:5}),
  InlineTools:{open:(title,html)=>{assert.ok(html.includes('arrRemove'));return {}}},
  InlineSolid:{preview:(pane,form,build)=>({refresh:()=>ctx.peek=build(),submit:async()=>ctx.change=build()})}})
 vm.runInContext(fs.readFileSync(path.join(__dirname,'..','ui','surfaces.js'),'utf8'),ctx)
 for(const type of ['linear','circular','mirror']){
  ctx.patternAction('array-'+type)
  assert.equal(ctx.peek.chosen,'@s0')
  assert.equal(ctx.peek.p.model.operations[0].pattern.type,type)
  assert.equal(ctx.peek.p.model.operations[0].linkedDraft,true)
  await nodes.arrRemove.onclick({})
  assert.equal(ctx.change.p.model.operations[0].pattern,undefined)
  assert.equal(ctx.change.p.model.operations[0].sourceDraft,'@d1')
  assert.equal(m.operations[0].pattern.count,2)
 }
})
