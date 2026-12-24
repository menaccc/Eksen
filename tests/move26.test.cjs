const test=require('node:test'),assert=require('node:assert/strict')
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path')
const code=name=>fs.readFileSync(path.join(__dirname,'../ui',name+'.js'),'utf8')
const tick=()=>new Promise(r=>setImmediate(r))
const close=(a,b)=>a.forEach((x,i)=>assert.ok(Math.abs(x-b[i])<1e-6,x+' != '+b[i]))
function setup({link=null,axis=[0,0,1],perspective=false,fixed=false,guard=false,tilt=Math.PI/2}={}){
 const inputs={},keys={},actions=[],calls=[],requests=[],notices=[]
 const body={id:'b',name:'Mil',fixed,position:[0,0,0],rotation:[0,0,0]}
 const base={...structuredClone(body),id:'a',name:'Bilezik',position:[-30,20,0],fixed:true}
 const components=[base,body]
 const poses=structuredClone(components)
 const planes=components.map(({id})=>({component:id,face:1,normal:axis,axis}))
 if(link){
  body.mate={mode:'set',target:'a',constraints:[{mode:link,face:1,targetFace:1,target:'a'}]}
  body.position=[200,10,0]
  body.rotation=[45,0,0]
 }
 const original={model:{components,collisionGuard:guard}}
 const mesh={components:poses,faces:[],planes,cylinders:planes,vertices:[[-20,-20,-20],[20,20,20]]}
 const ctx=vm.createContext({
  AbortController,mode:'assembly',project:original,mesh,waiting:false,spread:0,model:()=>ctx.project.model,
  clone:structuredClone,nice:x=>String(x),$:()=>({append(){}}),msg:m=>notices.push(m),errorText:e=>e.message,
  HistoryTools:{rolling:()=>false},Select9:{safe:()=>true,items:()=>[]},Mate26:{clear:()=>actions.push('clear'),pick:()=>{actions.push('pick');return true}},
  AssemblyTools:{geometry:{matrix:a=>[a]}},document:{createElement:()=>({remove(){}})},addEventListener:(k,f)=>keys[k]=f,
  busy:b=>ctx.waiting=b,
  api:async(endpoint,{model})=>{
   assert.equal(endpoint,'mesh')
   requests.push(structuredClone(model))
   return {model,mesh:{components:structuredClone(model.components),clashes:[]}}
  },
  apply:async(p,id,fit,how,propagate,data)=>{
   calls.push({p,id,how,fit,data})
   ctx.project=p
   ctx.view.center=[18,20,25];ctx.view.span=144;ctx.view.target=null
   return true
  }
 })
 ctx.window=ctx
 for(const name of ['view','freedom26','move26'])vm.runInContext(code(name),ctx)
 const origin=[0,0,0],endpoint=[1,1,1],pts=[origin,endpoint,[2,0,0]]
 const v=ctx.view=Object.assign(Object.create(ctx.CadView.prototype),{
  W:800,H:540,ratio:1,perspective,distance:2.5,center:[0,0,0],span:120,scale:4,offset:[0,0],home:4,
  target:null,history:[],yaw:0,elevation:tilt,roll:0,pointers:new Map(),components:new Map(poses.map(c=>[c.id,c])),
  mesh,selected:'a',tris:[{id:'a',pts},{id:'b',pts}],edges:[{id:'a',poly:pts},{id:'b',poly:pts}],
  invalidate(){},canvas:{id:'view',style:{},classList:{add(){},remove(){}},setPointerCapture(){},getBoundingClientRect:()=>({left:35,top:10}),addEventListener:(k,f)=>inputs[k]=f},
  faceAt(x,y){return {point:v.unproject(x,y,0),featureId:'b'}}
 })
 v.axes();v.bind();ctx.Move26.bind(v)
 const mouse=(name,x=400,y=270,opts={})=>{
  inputs[name]({button:0,pointerId:5,pointerType:'mouse',clientX:x+35,clientY:y+10,preventDefault(){},...opts})
 }
 const key=key=>keys.keydown({key,preventDefault(){},stopImmediatePropagation(){}})
 const start=(opts={})=>mouse('pointerdown',400,270,opts)
 const drag=(x=440,y=250)=>mouse('pointermove',x,y)
 const release=(x=440,y=250)=>mouse('pointerup',x,y)
 return {v,ctx,actions,original,calls,requests,notices,mouse,key,keys,start,drag,release}
}
test('The same viewport selects on click, moves on primary drag, and preserves the original vertices and frame',async()=>{
 const {v,ctx,actions,calls,start,drag,release}=setup()
 start();drag(401,270);release(401,270)
 assert.deepEqual(actions,['pick'])
 const camera=v.camera(),raw=structuredClone(v.tris)
 start();drag()
 assert.equal(ctx.Move26.active(),true)
 assert.deepEqual(v.tris,raw)
 close(v.moving26.tris[1].pts[0],[10,5,0])
 close(v.moving26.edges[1].poly[1],[11,6,1])
 assert.equal(v.moving26.tris[0],v.tris[0])
 assert.equal(calls.length,0)
 drag(444,260);release(444,260);await tick()
 assert.equal(ctx.Move26.active(),false)
 assert.equal(v.moving26,null)
 assert.equal(calls.length,1)
 assert.equal(calls[0].id,'b')
 assert.equal(calls[0].how,'edit')
 assert.equal(calls[0].fit,false)
 close(calls[0].p.model.components[1].position,[11,2.5,0])
 close(v.project([11,2.5,0]).slice(0,2),[444,260])
 assert.equal(camera.yaw,v.yaw)
 assert.deepEqual(actions,['pick','clear'])
})
test('Middle button, modifiers, touch, background and open tools do not move a part',async()=>{
 for(const opts of [{button:1},{ctrlKey:true},{shiftKey:true},{metaKey:true},{altKey:true},{pointerType:'touch'}]){
  const {ctx,start,drag,release,calls}=setup()
  start(opts);drag();release();await tick()
  assert.equal(ctx.Move26.active(),false)
  assert.equal(calls.length,0)
 }
 for(const block of [x=>x.v.faceAt=()=>({}),x=>x.ctx.Select9.safe=()=>false,x=>x.ctx.Select9.items=()=>['b'],x=>x.v.section={},x=>x.ctx.spread=22]){
  const x=setup();block(x);x.start();x.drag();x.release();await tick()
  assert.equal(x.calls.length,0)
 }
})
test('Escape, blur, lost capture and pointer cancellation discard all transient work, even after a late mouse up',async()=>{
 for(const cancel of [x=>x.key('Escape'),x=>x.keys.blur(),x=>x.mouse('pointercancel'),x=>x.mouse('lostpointercapture')]){
  const x=setup()
  x.start();x.drag();cancel(x);x.release();await tick()
  assert.equal(x.ctx.project,x.original)
  assert.equal(x.calls.length,0)
  assert.equal(x.requests.length,0)
  assert.equal(x.v.moving26,null)
  assert.equal(x.v.selected,'a')
 }
})
test('A fixed component and an unchanged end point never trigger a rebuild or a camera orbit',async()=>{
 for(const fixed of [true,false]){
  const x=setup({fixed})
  x.start();x.drag();x.release(400,270);await tick()
  assert.equal(x.requests.length,0)
  assert.equal(x.v.yaw,0)
  assert.equal(x.calls.length,0)
  if(fixed)assert.match(x.notices[0],/sabit/i)
 }
})
test('Axes toggle during a free drag and Shift + wheel changes depth without zooming',async()=>{
 const x=setup()
 x.start();x.drag()
 x.key('x');close(x.v.moving26.tris[1].pts[0],[10,0,0])
 x.key('Y');close(x.v.moving26.tris[1].pts[0],[0,5,0])
 x.key('y')
 x.mouse('wheel',440,250,{shiftKey:true,deltaY:-100,deltaMode:0})
 x.release();await tick()
 close(x.calls[0].p.model.components[1].position,[10,5,3])
 assert.equal(x.v.scale,4)
})
test('A plane mate slides with no normal drift, no camera jump, and the solved rotation instead of the old seed',async()=>{
 for(const perspective of [false,true]){
  const x=setup({link:'coincident',perspective,tilt:.8})
  x.start();x.drag();x.release();await tick()
  const b=x.calls[0].p.model.components[1]
  close(b.rotation,[0,0,0])
  assert.ok(Math.abs(b.position[2])<1e-7)
  assert.equal(b.mate.constraints[0].mode,'coincident')
  close(x.v.project(b.position).slice(0,2),[440,250])
  close(x.v.project([0,0,0]).slice(0,2),[400,270])
 }
})
test('A concentric slide cannot be pulled sideways and an end-on slide uses vertical travel',async()=>{
 for(const axis of [[1,0,0],[0,0,1]]){
  const x=setup({link:'cylinder',axis})
  x.start();x.drag();x.release();await tick()
  close(x.calls[0].p.model.components[1].position,axis[0]?[10,0,0]:[0,0,5])
 }
})
test('Collision guard uses the solved starting pose exactly once and never becomes a persistent movement',async()=>{
 const x=setup({link:'distance',guard:true})
 x.start();x.drag();x.drag(460,250);x.release();x.mouse('lostpointercapture');await tick()
 assert.equal(x.requests.length,1)
 close(x.requests[0].motionStart.b.position,[0,0,0])
 close(x.requests[0].motionStart.b.rotation,[0,0,0])
 assert.equal(x.calls[0].p.model.motionStart,undefined)
 assert.equal(x.calls[0].data.model.motionStart,undefined)
})
test('A collision or a solver modifying another reference cannot be committed',async()=>{
 for(const reject of [true,false]){
  const x=setup({guard:true}),solve=x.ctx.api
  x.ctx.api=async(...args)=>{
   if(reject)throw Error('Çakışma')
   const data=await solve(...args);data.mesh.components[0].position[0]++;return data
  }
  x.start();x.drag();x.release();await tick()
  assert.equal(x.calls.length,0)
  assert.equal(x.ctx.project,x.original)
  assert.equal(x.notices.length,1)
  assert.equal(x.v.moving26,null)
  assert.equal(x.ctx.waiting,false)
 }
})
test('A pending result is discarded after cancellation or document replacement',async()=>{
 for(const cancel of [x=>x.key('Escape'),x=>x.ctx.project=structuredClone(x.original)]){
  const x=setup(),solve=x.ctx.api
  let done
  x.ctx.api=(...args)=>new Promise(r=>{done=()=>r(solve(...args))})
  x.start();x.drag();x.release()
  assert.equal(x.ctx.waiting,true)
  cancel(x);done();await tick()
  assert.equal(x.calls.length,0)
  assert.equal(x.ctx.waiting,false)
  assert.equal(x.ctx.Move26.active(),false)
 }
})
