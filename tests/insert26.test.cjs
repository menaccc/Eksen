const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const code=name=>fs.readFileSync(path.join(__dirname,'..','ui',name+'.js'),'utf8')
const part={name:'Plaka',model:{stock:{type:'rect',w:20,t:15,h:50}}}
const box=[[22,-34,10],[42,16,25]],center=[32,-9,17.5]
const loaded={mesh:{bounds:box,vertices:[box[0],box[1],[22,16,10]],faces:[[0,1,2]]}}
const parent=[[-120,23,-42],[-20,55,21]]
const match=(a,b)=>a.forEach((n,i)=>assert.ok(Math.abs(n-b[i])<1e-7,n+' != '+b[i]))
function setup(){
 const events=[],nodes={viewName:{textContent:'Üst'},bottom:{append(){}},componentFile:{click(){events.push('file')}},insert26File:{},insert26Error:{}}
 const button={dataset:{from:'tab',part:'0'}}
 let current
 const form={inputs:[{},{},{}],submit:{focus(){}},error:{}}
 const ctx=vm.createContext({
  mode:'assembly',waiting:false,componentSession:null,mesh:{bounds:parent},viewName:'top',labelView:k=>ctx.viewName=k,
  document:{createElement(){return {remove(){}}}},
  project:{model:{components:[{id:'a',name:'Plaka',model:part.model,fixed:true}]}},
  clone:structuredClone,components:()=>ctx.project.model.components,examples:[part,{model:{components:[]}}],
  Documents:{partTabs:()=>[part,{name:'Hidden sketch',model:{sketchOnly:true}}]},
  makeComponent:p=>({id:'b',name:p.name,model:structuredClone(p.model),fixed:false,mate:null,rotation:[0,0,0]}),
  busy:v=>{ctx.waiting=v;events.push(v?'busy':'done')},
  errorText:e=>e.message,msg:s=>events.push(s),showError:s=>events.push(s),
  $:id=>nodes[id],qa:s=>s==='input'?form.inputs:[button],q:s=>s==='form'?form:s==='.err'?form.error:form.submit,
  esc:String,I:()=>'',btn:()=>'',resetTool(){if(current?.open)current.close()},
  InlineTools:{open:(title,html)=>{
   if(!html.includes('<form'))ctx.html=html
   current={open:true,addEventListener(k,fn){this[k+'Fn']=fn},close(){this.open=false;this.closeFn?.();events.push('close')}}
   return ctx.pane=current
  }},
  api:async(cmd,input)=>{assert.equal(cmd,'mesh');assert.deepEqual(input.model,part.model);events.push(cmd);return loaded},
  apply:async(p,id,fit,how)=>{
   assert.equal(ctx.waiting,false);assert.equal(id,'b');assert.equal(fit,false);assert.equal(how,'edit')
   ctx.project=p;ctx.resetTool()
   ctx.view.center=[4,7,8];ctx.view.target=null;ctx.view.span=255
   events.push('apply');return true
  }
 })
 ctx.window=ctx
 vm.runInContext(code('view'),ctx)
 const view=ctx.view=Object.assign(Object.create(ctx.CadView.prototype),{
  W:800,H:540,ratio:1,yaw:.57,elevation:.65,roll:0,perspective:false,distance:2.5,
  target:null,center:[-70,39,-10.5],scale:3,home:3,span:120,offset:[20,10],history:[],
  mesh:{vertices:parent},canvas:{classList:{add(){},remove(){}}},pointers:new Map(),invalidate(){}
 })
 view.axes()
 vm.runInContext(code('insert26'),ctx)
 return {ctx,view,form,nodes,button,events}
}
const frame=()=>new Promise(r=>setImmediate(r))
test('A tab selection prepares the actual solid without inserting or anchoring it',async()=>{
 const {ctx,button,events,view}=setup(),old=ctx.project
 ctx.Insert26.open()
 assert.equal(ctx.html.includes('Hidden sketch'),false)
 assert.match(ctx.html,/<details><summary>Örnek parçalar/)
 assert.equal(await button.onclick(),true)
 assert.equal(ctx.project,old)
 assert.equal(ctx.components().length,1)
 assert.equal(events.includes('apply'),false)
 assert.equal(await ctx.Insert26.add(part,loaded),false)
 assert.equal(ctx.Insert26.move(view,[600,200]),true)
 assert.equal(ctx.components().length,1)
 assert.equal(ctx.Insert26.place(view,[650,190]),true)
 await frame()
 assert.equal(ctx.components().length,2)
 const b=ctx.components()[1]
 assert.equal(old.model.components.length,1)
 assert.equal(b.fixed,false)
 assert.equal(b.mate,null)
 assert.equal(b.name,'Plaka (2)')
 assert.equal(ctx.components()[0].fixed,true)
 assert.equal(ctx.Insert26.active(),false)
 assert.equal(events.filter(m=>m==='apply').length,1)
 assert.match(events.at(-1),/İki yüz/)
 match(view.project(center.map((x,i)=>x+b.position[i])).slice(0,2),[650,190])
})
test('File selection, including a converted STL, releases the dialog and cancellation never adds the part',async()=>{
 const {ctx,nodes,events,view}=setup(),old=ctx.project
 view.scale=32
 const before=view.camera()
 ctx.Insert26.open()
 nodes.insert26File.onclick()
 assert.deepEqual(events,['close','file'])
 assert.equal(await ctx.Insert26.add(part,loaded),true)
 assert.equal(events.includes('mesh'),false)
 assert.equal(ctx.Insert26.active(),true)
 ctx.pane.close()
 assert.equal(ctx.Insert26.active(),false)
 assert.equal(ctx.Insert26.place(view,[250,120]),false)
 assert.equal(ctx.project,old)
 assert.equal(events.includes('apply'),false)
 match(view.camera().pan,before.pan)
 match([view.camera().zoom],[before.zoom])
})
test('Unconstrained movement, depth and click match the cursor in orthographic and perspective cameras',async()=>{
 for(const perspective of [false,true])for(let i=0;i<12;i++){
  const {ctx,view}=setup()
  Object.assign(view,{yaw:i*Math.PI/6,elevation:(i-6)*Math.PI/12,perspective,roll:.2,target:[-72,34,5]})
  view.axes()
  await ctx.Insert26.add(part,loaded)
  const anchor=view.project(parent[0]).slice(0,2)
  assert.equal(ctx.Insert26.depth(view,[554,275],{deltaY:-100,deltaMode:0}),true)
  const depth=view.project([-72,34,5].map((x,j)=>x+3*view.eye[j]))[2]
  const expected=view.unproject(535,123,depth)
  ctx.Insert26.place(view,[535,123])
  await frame()
  const point=ctx.components()[1].position.map((x,j)=>x+center[j])
  match(point,expected)
  match(view.project(point).slice(0,2),[535,123])
  match(view.project(parent[0]).slice(0,2),anchor)
  assert.equal(ctx.components()[1].mate,null)
 }
})
test('A geometry error can be corrected and a numeric placement can be submitted just once',async()=>{
 const {ctx,view,form,events}=setup(),apply=ctx.apply
 await ctx.Insert26.add(part,loaded)
 ctx.apply=async()=>{throw Error('Invalid part')}
 ctx.Insert26.place(view,[100,100])
 await frame()
 assert.equal(form.error.textContent,'Invalid part')
 assert.equal(ctx.Insert26.active(),true)
 assert.equal(ctx.components().length,1)
 form.inputs.forEach((input,i)=>input.valueAsNumber=i*50)
 form.oninput()
 ctx.apply=async(...args)=>{await frame();return apply(...args)}
 const save=form.onsubmit({preventDefault(){}})
 ctx.Insert26.place(view,[600,300])
 assert.equal(await save,true)
 assert.equal(events.filter(m=>m==='apply').length,1)
 match(ctx.components()[1].position,[-32,59,82.5])
})
test('Invalid solids, stale geometry and concurrent clicks leave the assembly intact',async()=>{
 const {ctx,events,nodes}=setup()
 assert.equal(await ctx.Insert26.add({model:{sketchOnly:true}}),false)
 assert.equal(await ctx.Insert26.add({model:{components:[]}}),false)
 assert.equal(await ctx.Insert26.add(part,{mesh:{bounds:[[2,4,6],[5,4,7]]}}),false)
 nodes.editor={dataset:{changed:'1'}}
 assert.equal(await ctx.Insert26.add(part,loaded),false)
 delete nodes.editor
 let done
 ctx.api=()=>new Promise(resolve=>{done=resolve})
 const pending=ctx.Insert26.add(part)
 assert.equal(await ctx.Insert26.add(part),false)
 ctx.project=structuredClone(ctx.project)
 done(loaded)
 assert.equal(await pending,false)
 assert.equal(ctx.waiting,false)
 assert.equal(events.includes('apply'),false)
 assert.equal(ctx.components().length,1)
})

test('The detached preview renders real triangles, reuses cached normals and follows a new camera',async()=>{
 const {ctx,view}=setup()
 let redraws=0,tiles=0
 const surface={save(){},restore(){},setTransform(){},drawImage(){tiles++},beginPath(){},arc(){},fill(){},stroke(){}}
 ctx.document.createElement=()=>({remove(){},getContext:()=>surface})
 Object.assign(view,{surface:{},gpu:true,drawGeometry:(tris,lines)=>{
  assert.ok(tris.length>0&&tris.every(Number.isFinite))
  assert.ok(lines.length>0&&lines.every(Number.isFinite))
  redraws++
 }})
 view.canvas.width=800;view.canvas.height=540
 const solid=structuredClone(loaded)
 solid.mesh.faces.push([2,1,0])
 solid.mesh.edges=[solid.mesh.vertices]
 assert.equal(await ctx.Insert26.add(part,solid),true)
 ctx.Insert26.draw(view,surface)
 ctx.Insert26.move(view,[180,250])
 ctx.Insert26.draw(view,surface)
 assert.equal(redraws,1)
 assert.ok(tiles>=3)
 view.yaw+=.1;view.axes()
 ctx.Insert26.draw(view,surface)
 assert.equal(redraws,2)
 view.perspective=true
 ctx.Insert26.draw(view,surface)
 assert.equal(redraws,3)
 ctx.pane.close()
 ctx.Insert26.draw(view,surface)
 assert.equal(redraws,3)
})
test('Primary click places at canvas-local coordinates. Orbit, depth scroll and drag do not place',async()=>{
 const {ctx,view,events}=setup()
 const listeners={}
 ctx.AbortController=AbortController
 Object.assign(view.canvas,{id:'view',style:{},setPointerCapture(){},getBoundingClientRect:()=>({left:100,top:50}),addEventListener:(k,f)=>listeners[k]=f})
 view.bind()
 await ctx.Insert26.add(part,loaded)
 const ev=(button,x)=>({preventDefault(){},button,clientX:x,clientY:300,pointerId:3,timeStamp:50})
 listeners.pointermove(ev(0,390))
 listeners.wheel({...ev(0,390),shiftKey:true,deltaY:-100,deltaMode:0})
 for(const button of [0,1]){
  listeners.pointerdown(ev(button,390));listeners.pointermove(ev(button,480));listeners.pointerup(ev(button,480))
 }
 assert.equal(events.includes('apply'),false)
 listeners.pointerdown(ev(0,500));listeners.pointerup(ev(0,500))
 await frame()
 assert.equal(events.filter(x=>x==='apply').length,1)
 const actual=ctx.components()[1].position.map((n,i)=>n+center[i])
 match(view.project(actual).slice(0,2),[400,250])
})
