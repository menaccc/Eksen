const test=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm'),path=require('node:path'),fs=require('node:fs')
const read=name=>fs.readFileSync(path.join(__dirname,'..','ui',name+'.js'),'utf8')
const near=(a,b,eps=1e-7)=>assert.ok(Math.abs(a-b)<eps,a+' != '+b)
const plane=(z=0,n=1)=>({origin:[0,0,z],normal:[0,0,n],id:5,u:[1,0,0],v:[0,n,0]})
const base={kind:'extrude',mode:'base',length:10,z:0,profile:{type:'polygon',points:[[-40,-25],[40,-25],[40,25],[-40,25]]}}
const area={name:'Parça 1',model:{base,features:[]}}
const flush=()=>new Promise(resolve=>setImmediate(resolve))
function session(){
 const handlers={},nodes={},requests=[],commits=[],notices=[]
 const create=()=>({
  hidden:false,classList:{toggle(){}},style:{setProperty(){}},offsetWidth:110,
  setPointerCapture(){this.captured=true},hasPointerCapture(){return this.captured},
  releasePointerCapture(){this.captured=false},setAttribute(){},
  addEventListener(type,f){this[type]=f},contains(){return false},
  append(...list){for(const item of list)nodes[item.id]=item}
 })
 const stage=create()
 const ctx=vm.createContext({
  document:{createElement:create,addEventListener(){}},addEventListener(type,f){handlers[type]=f},
  setTimeout(fn){ctx.fire=fn;return 1},clearTimeout(){ctx.fire=null},
  mode:'design',project:structuredClone(area),model:()=>ctx.project.model,
  waiting:false,activeTool:'',edgeTool:null,draft:null,pendingSketch:null,pendingFace:'',
  $:k=>nodes[k],q:()=>null,clone:structuredClone,nice:n=>String(n),getPlane:()=>ctx.plane,plane:plane(),clickedPoint:[0,0,0],
  mesh:{volume:40000},errorText:e=>e.message,msg:t=>notices.push(t),
  api:(what,p)=>new Promise((resolve,reject)=>requests.push({what,p,resolve,reject})),
  apply:async(...args)=>{commits.push(args);return true}
 })
 ctx.window=ctx
 vm.runInContext(read('view')+'\n;'+read('directDrag'),ctx)
 const v=ctx.view=Object.create(ctx.CadView.prototype)
 Object.assign(v,{canvas:{parentElement:stage},model:ctx.model(),mesh:ctx.mesh,W:800,H:550,span:95,distance:2.5,
  scale:5,target:null,center:[0,0,-5],offset:[0,0],selectedFace:5,pointers:new Map(),
  yaw:Math.PI/4,elevation:Math.asin(1/Math.sqrt(3)),roll:0,perspective:false,faceAt(){return {id:5}},
  invalidate(){},setModel(m){this.model=m},setMesh(m){this.mesh=m;this.selectedFace=null},
  restoreCamera(c){this.target=c.target;this.restored=true},setFace(id){this.selectedFace=id}
 })
 v.axes()
 const d=ctx.DirectDrag
 d.bind(v);d.draw(v)
 const trigger=(type,y=0,extra={})=>nodes.directDrag['pointer'+type]({pointerId:13,button:0,preventDefault(){},stopPropagation(){},clientX:100,clientY:100+y,...extra})
 return {ctx,v,d,trigger,nodes,requests,commits,handlers,notices}
}
test('Selects the two end faces, rejects sides, unsupported operations and driven stock',()=>{
 const {d}=session()
 const hit=(f,m)=>d.info(f,f.origin,m)
 assert.equal(hit(plane(),{base}).label,'Yükseklik')
 assert.equal(hit(plane(-10,-1),{base}).value,10)
 assert.equal(hit({...plane(),normal:[1,0,0]},{base}),null)
 assert.equal(hit(plane(-2),{base}),null)
 assert.equal(hit(plane(),{base:{...base,end:'through'}}),null)
 assert.equal(hit(plane(),{base:{...base,kind:'revolve'}}),null)
 const top={...plane(),stockSide:'top'},stock={type:'rect',t:12}
 assert.equal(hit(top,{stock}).value,12)
 assert.equal(hit(top,{stock,equations:{links:[{target:'stock.t'}]}}),null)
 assert.equal(hit(top,{stock,equations:{links:[{target:'stock.t',off:true}]}}).key,'t')
 assert.equal(hit(plane(),{sheet:{type:'P',t:2}}).label,'Sac kalınlığı')
 assert.equal(hit(plane(),{sheet:{type:'U',t:2}}),null)
})
test('Blind bosses and pocket floors are matched by depth, orientation and footprint',()=>{
 const {d}=session()
 const op={...base,mode:'cut',length:3,plane:plane(),profile:{type:'circle',r:4,x:0,y:0}}
 const m={base,operations:[op]}
 assert.equal(d.info(plane(-3),[0,0,-3],m).id,'@s0')
 assert.equal(d.info(plane(-3),[8,0,-3],m),null)
 assert.equal(d.info(plane(-3,-1),[0,0,-3],m),null)
 m.operations.push({...op,profile:{...op.profile,x:15}})
 assert.equal(d.info(plane(-3),[15,1,-3],m).id,'@s1')
 m.operations.push({...op,mode:'add',length:-3})
 const item=d.info(plane(3),[1,1,3],m)
 assert.equal(item.id,'@s2')
 const copy=d.candidate({model:m},item,8.1)
 assert.equal(copy.model.operations[2].length,-8.1)
 assert.equal(m.operations[2].length,-3)
 m.operations.push({...op,mode:'add',length:-3})
 assert.equal(d.info(plane(3),[0,0,3],m),null)
})
test('Inverts true projected displacement over oblique, rolled, mirrored and perspective cameras',()=>{
 const {v,d}=session()
 for(const perspective of [true,false])for(const roll of [0,.43,-1.2])for(const sign of [-1,1])for(const mid of [true,false]){
  const p=plane(sign*(mid?5:10),sign)
  const item=d.info(p,[8,-7,p.origin[2]],{base:{...base,length:-sign*10,end:mid?'mid':'blind'}})
  v.perspective=perspective;v.roll=roll;v.axes()
  const proj=d.projection(v,item)
  for(const delta of [-3,7,31]){
   const [x,y]=v.project(item.anchor.map((n,i)=>n+item.direction[i]*item.half*delta))
   near(proj.delta(x-proj.start[0],y-proj.start[1]),delta)
   near(proj.at(delta)[0],x);near(proj.at(delta)[1],y)
  }
 }
 v.elevation=Math.PI/2;v.roll=0;v.perspective=false;v.axes()
 const p=d.projection(v,d.info(plane(),[0,0,0],{base}))
 assert.equal(p.fallback,true)
 near(p.delta(0,-50),10)
})
test('Drag previews immutable revisions; one valid result is reused as one undoable edit',async()=>{
 const {trigger,ctx,nodes,requests,commits,v,d}=session()
 assert.equal(nodes.directDrag.hidden,false)
 trigger('down');trigger('move',40)
 const pending=ctx.fire()
 assert.equal(requests.length,1)
 assert.equal(requests[0].p.model.base.length,19.8)
 const data={model:requests[0].p.model,mesh:{volume:79200}}
 requests[0].resolve(data);await pending
 assert.equal(ctx.model().base.length,10)
 assert.equal(v.mesh.volume,79200)
 trigger('up',40);await flush()
 assert.equal(d.active(),false)
 assert.equal(commits.length,1)
 assert.equal(commits[0][1],'stock')
 assert.equal(commits[0][3],'edit')
 assert.equal(commits[0][5],data)
 assert.equal(requests.length,1)
})
test('Coalesces motion while waiting and ignores stale results across selection/cancel',async()=>{
 const {trigger,ctx,requests,commits,v,handlers,d}=session()
 trigger('down');trigger('move',30)
 const first=ctx.fire()
 trigger('move',60);trigger('up',60)
 assert.equal(requests.length,1)
 requests[0].resolve({mesh:{volume:1234},model:{}});await first
 assert.equal(requests.length,2)
 assert.equal(requests[1].p.model.base.length,24.7)
 handlers.keydown({key:'Escape',preventDefault(){},stopImmediatePropagation(){}})
 assert.equal(d.active(),false)
 requests[1].resolve({mesh:{volume:5678},model:{}});await flush()
 assert.equal(commits.length,0)
 assert.equal(v.mesh.volume,40000)
})
test('Pointer cancellation restores the original mesh, face and camera; no-op gestures produce no edit',async()=>{
 const {trigger,ctx,requests,commits,v}=session()
 trigger('down');trigger('up',1)
 assert.equal(requests.length,0)
 trigger('down');trigger('move',30)
 const pending=ctx.fire()
 requests[0].resolve({mesh:{volume:11000},model:{}})
 await pending
 trigger('cancel')
 assert.equal(v.mesh,ctx.mesh)
 assert.equal(v.selectedFace,5)
 assert.equal(v.restored,true)
 assert.equal(commits.length,0)
})
test('An invalid drag cannot commit or mutate another tab',async()=>{
 const {trigger,ctx,requests,commits,notices,d}=session()
 trigger('down');trigger('up',-90)
 assert.equal(requests[0].p.model.base.length,.01)
 requests[0].reject(Error('Geçersiz kesim.'));await flush()
 assert.equal(commits.length,0);assert.equal(notices.at(-1),'Geçersiz kesim.')
 trigger('down');trigger('up',20)
 ctx.project=structuredClone(ctx.project)
 requests[1].resolve({mesh:{volume:12},model:{}});await flush()
 assert.equal(commits.length,0);assert.equal(d.active(),false)
})
