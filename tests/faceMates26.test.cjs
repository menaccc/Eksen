const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
function start(){
 const nodes={right:{},editor:{dataset:{},isConnected:true},mateStatus26:{dataset:{}},mateCommit26:{},bottom:{},modal:{}}
 const components=[{id:'A',name:'Plate',fixed:true},{id:'B',name:'Axle',position:[0,0,0]}]
 const pose=id=>({id,position:[11,22,33],rotation:[0,0,0]})
 const mesh={components:components.map(c=>pose(c.id)),planes:[],cylinders:[]}
 for(const c of components){
  const normal=[0,0,1],localCenter=[1,2,3]
  mesh.planes.push({face:4,component:c.id,normal,localNormal:normal,localCenter})
  mesh.cylinders.push({face:2,component:c.id,axis:normal,localAxis:normal,localCenter,radius:3,internal:c.fixed})
 }
 const calls=[]
 const ctx=vm.createContext({mode:'assembly',mesh,waiting:false,selected:'B',project:{model:{components}},ribbonPage:'design',
  activeTool:'',spread:0,select:id=>{ctx.resetTool();ctx.selected=id},
  rightTitle:()=>'',btn:()=>'',I:()=>'',nice:String,errorText:e=>e.message,clone:structuredClone,esc:String,
  resetTool:()=>ctx.Mate26.clear(),render(){},msg(){},fields:()=>'',components:()=>ctx.project.model.components,
  chosenPart:()=>ctx.components().find(c=>c.id===ctx.selected),Groups7:{filtered:m=>m,constrained:()=>false},$:id=>nodes[id],
  view:{mesh,invalidate(){},highlight(){},restoreCamera(){},camera:()=>({}),setMesh(m){this.mesh=m}},
  setTimeout:fn=>{ctx.tick=fn;return 1},clearTimeout(){},
  api:async (url,data)=>{calls.push(data);return {model:data.model,mesh:{clashes:[]}}},
  apply:async(p,id,fit,mode,strict,data)=>{assert.equal(p.model,data.model);ctx.Mate26.clear();nodes.editor={dataset:{},isConnected:true};ctx.project=p;return true}})
 ctx.window=ctx
 vm.runInContext(fs.readFileSync(path.join(__dirname,'..','ui','mate26.js'),'utf8'),ctx)
 const pick=(owner,n)=>ctx.view.onMateFace(1,null,owner,n)
 const click=cmd=>nodes.editor.onclick({target:{closest:()=>({dataset:{m26:cmd}})}})
 const commit=()=>ctx.Mate26.handle('commit')
 const items=()=>ctx.project.model.components[1].mate.constraints
 const face=(featureId,source=4,e={})=>{
  ctx.view.faceAt=()=>({featureId,source})
  return ctx.Mate26.pick(ctx.view,[11,22],e)
 }
 return {ctx,nodes,click,pick,commit,items,calls,face}
}
for(const n of [4,2])test('Plain '+(n===4?'plane':'cylinder')+' picks only offer a relationship until chosen and confirmed',async()=>{
 for(const pair of [['A','B'],['B','A']]){
  const {ctx,nodes,face,calls,commit,items}=start(),before=JSON.stringify(ctx.project)
  const offered=[]
  ctx.MatePopup26={clear(){},pair(){},pre:(r,pt,both)=>offered.push(both)}
  assert.equal(face(pair[0],n),true)
  assert.equal(face(pair[1],n),true)
  assert.deepEqual(offered,[false,true])
  assert.equal(ctx.selected,pair[1])
  assert.deepEqual([...ctx.view.mateMarks26.keys()],['B','A'])
  assert.equal(ctx.Mate26.active(),false)
  assert.equal(ctx.tick,undefined)
  assert.equal(calls.length,0)
  assert.equal(ctx.view.mesh,ctx.mesh)
  assert.equal(JSON.stringify(ctx.project),before)
  ctx.Mate26.handle('mate-new26')
  assert.equal(ctx.Mate26.active(),true)
  assert.match(nodes.editor.innerHTML,/Hareketli/)
  assert.equal(nodes.mateCommit26.disabled,true)
  await ctx.tick()
  assert.equal(calls.length,1)
  assert.equal(JSON.stringify(ctx.project),before)
  commit()
  assert.equal(items()[0].target,'A')
  assert.equal(items()[0].mode,n===4?'coincident':'cylinder')
 }
})
test('A new face, blank-space click, a different mesh and explicit dismissal discard stale pairs',()=>{
 const {ctx,face}=start(),shown=[]
 ctx.MatePopup26={clear(){},pre:(r,pt,both)=>shown.push(both)}
 face('A');face('A');face('A',2);face('B',2)
 assert.deepEqual(shown,[false,false,false,true])
 face('B',2)
 assert.equal(shown.at(-1),false)
 assert.equal(ctx.view.mateMarks26.size,1)
 face('A',2)
 assert.equal(shown.at(-1),true)
 assert.equal(face(null),false)
 assert.equal(ctx.view.mateMarks26,null)
 face('B');ctx.mesh=structuredClone(ctx.mesh);face('A')
 assert.equal(shown.at(-1),false)
 ctx.Mate26.handle('mate-clear26')
 assert.equal(ctx.view.mateMarks26,null)
 face('B')
 assert.equal(shown.at(-1),false)
 assert.equal(ctx.tick,undefined)
})
for(const [a,b,kind,hint] of [[4,2,'coincident',/düz yüz/],[2,4,'cylinder',/silindirik/]]){
 test('Wrong or unsupported second face keeps the first '+kind+' pick until a compatible click',async()=>{
  const {ctx,face,commit,items,calls}=start(),messages=[],shown=[]
  ctx.msg=s=>messages.push(s)
  ctx.MatePopup26={clear(){},pair(){},pre:(r,pt,both)=>shown.push(both)}
  face('A',a)
  const original=ctx.view.mateMarks26
  for(const wrong of [b,99])for(const ctrlKey of [false,true]){
   assert.equal(face('B',wrong,{ctrlKey}),true)
   assert.equal(ctx.view.mateMarks26,original)
   assert.equal(ctx.selected,'A')
   assert.match(messages.at(-1),hint)
   assert.match(messages.at(-1),/Esc/)
   assert.equal(ctx.tick,undefined)
   assert.deepEqual(shown,[false])
  }
  face('B',a)
  assert.deepEqual(shown,[false,true])
  assert.equal(calls.length,0)
  ctx.Mate26.handle('mate-new26')
  await ctx.tick()
  commit()
  assert.equal(items()[0].mode,kind)
  assert.equal(items()[0].target,'A')
 })
}
test('Two fixed parts cannot form a pair. Escape clears the first pick and allows reselection',()=>{
 const {ctx,face,nodes}=start(),messages=[]
 nodes.notice={}
 ctx.msg=s=>messages.push(nodes.notice.textContent=s)
 ctx.components()[1].fixed=true
 face('A');face('B')
 assert.equal(ctx.selected,'A')
 assert.match(messages.at(-1),/sabit/)
 assert.equal(ctx.Mate26.handle('revert'),true)
 assert.equal(ctx.view.mateMarks26,null)
 assert.equal(messages.at(-1),'')
 ctx.components()[1].fixed=false
 face('B',2)
 assert.equal(ctx.selected,'B')
 assert.deepEqual([...ctx.view.mateMarks26.keys()],['B'])
 face('A',2)
 assert.equal(ctx.view.mateMarks26.size,2)
 assert.equal(ctx.tick,undefined)
})
test('Two cylinder picks choose the free side. Add a face offset without losing the shaft axis',async()=>{
 const {ctx,pick,click,commit,items,nodes}=start()
 ctx.Mate26.open()
 pick('A',2);pick('B',2)
 assert.equal(nodes.mateCommit26.disabled,true)
 await ctx.tick()
 assert.equal(nodes.mateCommit26.disabled,false)
 assert.equal(ctx.components()[1].mate,undefined)
 commit()
 assert.equal(items()[0].mode,'cylinder')
 assert.equal(items()[0].anchors.targetFace.internal,true)
 assert.deepEqual(ctx.components()[1].position,[11,22,33])
 ctx.Mate26.open()
 pick('B',4);pick('A',4)
 click('mode-distance')
 nodes.editor.oninput({target:{name:'quantity',valueAsNumber:28}})
 await ctx.tick()
 commit()
 assert.equal(items().length,2)
 assert.equal(items()[1].offset,28)
 assert.equal(items()[1].flip,true)
 assert.equal(items()[0].mode,'cylinder')
})
test('An invalid second pick keeps the first. A stale preview cannot change an abandoned assembly',async()=>{
 const {ctx,nodes,pick}=start()
 ctx.Mate26.open()
 pick('A',4);pick('A',4)
 assert.match(nodes.mateStatus26.textContent,/başka/)
 pick('B',2)
 assert.match(nodes.mateStatus26.textContent,/düz yüz/)
 pick('B',4)
 let release
 ctx.api=()=>new Promise(res=>release=res)
 const run=ctx.tick()
 ctx.Mate26.clear()
 release({mesh:{clashes:[]}})
 await run
 assert.equal(ctx.view.mesh,ctx.mesh)
 assert.equal(ctx.Mate26.active(),false)
 assert.equal(ctx.components()[1].mate,undefined)
})
test('A saved mate can be edited individually. Existing legacy relations require explicit replacement',async()=>{
 const {ctx,nodes,pick,click,commit,items,calls}=start()
 ctx.components()[1].mate={mode:'top',target:'A'}
 ctx.Mate26.open()
 pick('A',4);pick('B',4)
 assert.match(nodes.mateStatus26.textContent,/onay kutusu/)
 assert.equal(calls.length,0)
 nodes.editor.oninput({target:{name:'replace',checked:true}})
 await ctx.tick();commit()
 assert.equal(items()[0].mode,'coincident')
 ctx.Mate26.open(null,0)
 click('mode-parallel')
 await ctx.tick();commit()
 assert.equal(items().length,1)
 assert.equal(items()[0].mode,'parallel')
})

test('Shaft seating is optional, commits two independent mates and ignores non-adjacent planes',async()=>{
 const {ctx,nodes,pick,commit,items,click,calls}=start()
 for(const c of ctx.mesh.cylinders){
  Object.assign(c,{closed:true,length:8,endFaces:[4,5]})
  for(const [face,side] of [[4,1],[5,-1],[9,1]]){
   const n=[0,0,side]
   const p={component:c.component,face,normal:n,localNormal:n,localCenter:[1,2,3+side*4]}
   if(face===4)Object.assign(ctx.mesh.planes.find(x=>x.component===c.component),p)
   else ctx.mesh.planes.push(p)
  }
 }
 ctx.Mate26.open()
 pick('A',2);pick('B',2)
 assert.match(nodes.editor.innerHTML,/Eksen boyunca serbest/)
 assert.doesNotMatch(nodes.editor.innerHTML,/Yüz 9/)
 await ctx.tick()
 assert.equal(calls.at(-1).model.components[1].mate.constraints.length,1)
 nodes.editor.oninput({target:{name:'seat31',value:'4-4'}})
 await ctx.tick()
 let link=calls.at(-1).model.components[1].mate.constraints[1]
 assert.equal(link.mode,'coincident')
 assert.equal(link.flip,true)
 assert.equal(link.anchors.face.type,'plane')
 click('flip')
 await ctx.tick()
 assert.equal(calls.at(-1).model.components[1].mate.constraints[1].flip,false)
 nodes.editor.oninput({target:{name:'seatGap31',valueAsNumber:2.5}})
 await ctx.tick()
 assert.equal(ctx.components()[1].mate,undefined)
 commit()
 assert.equal(items().length,2)
 assert.equal(items()[0].mode,'cylinder')
 assert.equal(items()[1].mode,'distance')
 assert.equal(items()[1].offset,2.5)
})
test('Pattern preview supports hundreds of parts but rejects unreasonable inputs before allocation',()=>{
 const app={};const env=vm.createContext({window:app,TextEncoder})
 vm.runInContext(fs.readFileSync(path.join(__dirname,'..','ui','assemblytools.js'),'utf8'),env)
 const generate=count=>app.AssemblyTools.geometry.arrayPoses({count,kind:'linear',axis:'X',step:24},{position:[0,0,0],rotation:[0,0,0]})
 assert.equal(generate(256).rows.length,255)
 for(const n of [NaN,1e10,1,-1,3.2,Infinity])assert.throws(()=>generate(n))
 assert.throws(()=>app.AssemblyTools.checkBatch(512,{brep:'a'.repeat(70000)}),/boyut/)
})
