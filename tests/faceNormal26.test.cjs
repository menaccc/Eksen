// Exercise the actual viewport math, while bypassing only the canvas renderer.
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const source=n=>fs.readFileSync(path.join(__dirname,'..','ui',n+'.js'),'utf8')
const near=(a,b)=>assert.ok(Math.hypot(...a.map((x,i)=>x-b[i]))<1e-8,a+' / '+b)
const anchor={id:4,origin:[0,0,5]},k=Math.SQRT1_2
const planes=[
 {...anchor,u:[1,0,0],v:[0,1,0],normal:[0,0,1]},
 {...anchor,u:[1,0,0],v:[0,-1,0],normal:[0,0,-1]},
 {...anchor,u:[0,1,0],v:[0,0,1],normal:[1,0,0]},
 {...anchor,u:[0,1,0],v:[-k,0,k],normal:[k,0,k]}
]
function setup(){
 const mesh={faces:[[0,1,2]],vertices:[[-10,-20,-5],[10,-20,-5],[10,20,5]],bounds:[[-10,-20,-5],[10,20,5]]}
 const ctx=vm.createContext({document:{createElement:()=>({setAttribute(){},remove(){}})},cancelAnimationFrame(){}})
 ctx.window=ctx
 vm.runInContext(source('view'),ctx)
 const {prototype}=ctx.CadView
 const camera=()=>Object.assign(Object.create(prototype),{
  W:800,H:600,ratio:1,center:[0,0,0],span:Math.hypot(20,40,10),mesh,
  scale:9,offset:[31,24],eye:[0,0,1],up:[0,1,0],right:[1,0,0],target:[2,-7,1],
  perspective:true,distance:2.5,yaw:.6,elevation:.7,roll:.3,resize(){},draw(){},
  invalidate(){},setMesh(m){this.mesh=m},setModel(m){this.model=m},destroy(){this.destroyed=true}
 })
 const parent=camera(),solid=camera(),model={stock:{}}
 ctx.CadView=function(){return solid}
 vm.runInContext(source('faceSketch'),ctx)
 const buttons=['bodySketch','frontSketch'].map(sk=>({dataset:{sk},classList:{toggle(){}},setAttribute(name,v){this[name]=v}}))
 const controls={hidden:true,querySelectorAll:()=>buttons}
 const dialog={classList:{add(){}},querySelector:()=>controls}
 const mount=(plane,input=parent.camera())=>ctx.FaceSketch.mount({dialog,canvas:{before(){}},plane,face:plane,mesh,model,camera:input})
 return {parent,solid,model,ctx,buttons,mount}
}
test('Top, underside, side and tilted sketches open normal to the local plane with the shaded body visible',()=>{
 for(const plane of planes)for(const input of [null,{yaw:0,elevation:0,roll:0},{yaw:.6,elevation:.7,roll:1.25}]){
  const {solid,model,ctx,buttons,mount}=setup()
  const sk=mount(plane,input)
  assert.equal(sk.front,true)
  assert.equal(buttons[1]['aria-pressed'],'true')
  assert.equal(solid.perspective,false)
  assert.equal(solid.model,model)
  near(solid.right,plane.u);near(solid.up,plane.v);near(solid.eye,plane.normal)
  near(sk.map.project([12,61]),[12,61])
  const {cx,cy,scale}=sk.fit([],0)
  sk.sync(cx,cy,scale,0,true)
  assert.equal(solid.selectedFace,plane.id)
  near(solid.project(ctx.FaceSketch.at(plane,cx+2,cy-3,0)).slice(0,2),[400+2*scale,300+3*scale])
 }
})
test('Manual 3D, orbit, back to normal and cancel keep precise picking and never move the parent view',()=>{
 const {parent,solid,mount}=setup(),plane=planes[0],before=parent.camera()
 const sk=mount(plane)
 sk.direction(false)
 assert.equal(sk.front,false)
 assert.ok(Math.abs(solid.yaw-before.yaw)<1e-8)
 sk.orbit(21,19)
 const rotated=solid.eye.slice()
 near(sk.map.inverse(sk.map.project([121,340])),[121,340])
 sk.direction(true);near(solid.eye,plane.normal)
 sk.direction(false);near(solid.eye,rotated)
 sk.dispose()
 assert.equal(solid.destroyed,true)
 assert.deepEqual(parent.camera(),before)
})
test('Saving restores camera, roll, zoom and pivot. A changed envelope retains direction but fits the updated part',()=>{
 const {ctx,parent}=setup(),before=parent.camera(),restore=ctx.FaceSketch.bookmark(parent)
 parent.target=null;parent.perspective=false;parent.orient([1,0,0],[0,1,0]);parent.fit()
 restore()
 const after=parent.camera()
 near(after.pan,before.pan);near(after.target,before.target)
 near([after.zoom,after.yaw,after.roll,after.elevation],[before.zoom,before.yaw,before.roll,before.elevation])
 assert.equal(after.perspective,true)
 parent.mesh={...parent.mesh,bounds:[[-10,-20,-5],[30,20,5]]}
 restore()
 near(parent.offset,[0,0]);assert.equal(parent.target,null)
 assert.equal(parent.scale,parent.home)
 assert.equal(parent.yaw,before.yaw)
})

test('The numeric spline editor also faces its plane and restores the original camera on exit',async()=>{
 const {ctx,parent}=setup(),plane=planes[2],before=parent.camera(),nodes={viewName:{innerHTML:'Önceki görünüm'}}
 const dlg=new EventTarget()
 Object.assign(ctx,{mode:'design',waiting:false,draft:null,edgeTool:null,project:{model:{}},model:()=>ctx.project.model,
  mesh:parent.mesh,view:parent,viewName:'iso',getPlane:()=>plane,faceDefaults:s=>s.plane=plane,newId:()=>'test',
  render(){},resetTool(){},fields:()=>'',confirmBtn:()=>'',btn:()=>'',I:()=>'',queueMicrotask,
  InlineTools:{open:()=>dlg,active:()=>false},InlineSolid:{preview:()=>({refresh(){}})},
  $:id=>nodes[id]??={dataset:{}}})
 vm.runInContext(source('draft13'),ctx)
 await ctx.Draft13.command('draft13-periodic')
 near(parent.eye,plane.normal);near(parent.right,plane.u)
 assert.equal(parent.perspective,false)
 dlg.dispatchEvent(new Event('close'))
 await Promise.resolve()
 assert.deepEqual(parent.camera(),before)
 assert.equal(nodes.viewName.innerHTML,'Önceki görünüm')
})
