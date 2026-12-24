const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')

// A closed plate, including its underside, outside walls and square through-hole.
function plate(){
 const square=r=>[[-r,-r],[r,-r],[r,r],[-r,r]]
 const loops=[square(8),square(2)]
 const plane={id:3,origin:[0,0,0],normal:[0,0,1],u:[1,0,0],v:[0,1,0],loops}
 const vertices=[0,-1].flatMap(z=>loops.flat().map(p=>[...p,z]))
 const faces=[],facePlanes=[]
 function quad(a,b,c,d,id=0){
  faces.push([a,b,c],[c,d,a])
  facePlanes.push(id,id)
 }
 for(let i=0;i<4;i++){
  const j=(i+1)%4
  quad(i,j,j+4,i+4,plane.id)
  quad(i+8,i+12,j+12,j+8)
  quad(i,i+8,j+8,j)
  quad(i+4,j+4,j+12,i+12)
 }
 return {vertices,faces,facePlanes,planes:[plane],bounds:[[-8,-8,-1],[8,8,0]]}
}

// Exercise the actual CadView CPU rasterizer. Trace drawImage copies through
// the intermediate base canvas to the body layer mounted by FaceSketch.
function mount(camera=null){
 let body
 function canvas(){
  const node={style:{},addEventListener(){},setAttribute(){},remove(){this.removed=true},
   getBoundingClientRect:()=>({width:128,height:128,left:0,top:0})}
  const pen=new Proxy({
   createImageData:(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)}),
   putImageData(image){node.image=image},
   clearRect(){node.image=null},
   drawImage(source){node.image=source.image}
  },{get:(obj,key)=>obj[key]??(()=>{})})
  node.getContext=type=>type==='2d'?pen:null
  return node
 }
 const ctx=vm.createContext({document:{createElement:canvas},AbortController,
  ResizeObserver:class{observe(){}disconnect(){}},requestAnimationFrame:()=>1,cancelAnimationFrame(){}})
 ctx.window=ctx
 for(const name of ['view','faceSketch']){
  vm.runInContext(fs.readFileSync(path.join(__dirname,'..','ui',name+'.js'),'utf8'),ctx,{filename:name+'.js'})
 }
 const dialog={classList:{add(){}},querySelector:selector=>selector==='.sk-camera'?{querySelectorAll:()=>[]}:null}
 const mesh=plate(),plane=mesh.planes[0]
 const sketch=ctx.FaceSketch.mount({dialog,camera,canvas:{before(node){body=node}},mesh,model:{},plane,face:plane})
 return {sketch,body,canvas,ctx,dialog}
}

test('A face sketch keeps the shaded plate visible and its hole open with or without highlights and after orbit',()=>{
 const {sketch,body}=mount()
 assert.equal(sketch.front,true)
 function check(reference){
  const {cx,cy,scale}=sketch.fit([],0)
  const prior=body.image
  sketch.sync(cx,cy,scale,0,reference)
  assert.ok(body.image&&body.image!==prior,'the visible layer must receive a fresh raster')
  const {width,height,data}=body.image
  const pixel=(x,y)=>{
   const i=4*(Math.floor(y*height)*width+Math.floor(x*width))
   return [...data.slice(i,i+4)]
  }
  const plate=pixel(.72,.5)
  assert.ok(plate[3]>0&&Math.min(...plate.slice(0,3))<250,'plate surface must be visible on white')
  assert.equal(pixel(.5,.5)[3],0,'the through-hole must be open')
  assert.equal(pixel(.02,.02)[3],0,'the outside of the plate must be clear')
 }
 check(true)
 check(false)
 sketch.direction(false)
 check(true)
 sketch.orbit(9,5)
 check(true)
 sketch.direction(true)
 check(true)
 sketch.dispose()
 assert.ok(body.removed)
})

test('The alternate camera shows the same solid while the edited profile is repainted, without affecting the face camera',()=>{
 const {sketch,body,canvas}=mount(),mini=canvas(),render=sketch.overview(mini)
 const {cx,cy,scale}=sketch.fit([],0)
 sketch.sync(cx,cy,scale,0,true)
 const base=body.image,mat=[...sketch.map.matrix]
 let draws=0
 const next=()=>render(cx,cy,scale,0,pen=>{pen.rect(20,20,80,40);draws++})
 next()
 const angle=mini.image
 assert.ok(angle.data.some(x=>x!==0))
 next()
 assert.equal(draws,2)
 assert.equal(mini.image,angle)
 assert.equal(body.image,base)
 assert.deepEqual([...sketch.map.matrix],mat)
 sketch.direction(false)
 next()
 assert.notEqual(mini.image,angle)
 const {data,width,height}=mini.image
 assert.equal(data[(Math.floor(height/2)*width+Math.floor(width/2))*4+3],0)
 assert.ok(data[(Math.floor(height/2)*width+Math.floor(.64*width))*4+3]>0)
 sketch.dispose()
})
test('Turning towards a face respects reduced motion and completes before any input is mapped',()=>{
 for(const trigger of ['pointerdown','keydown','wheel','complete','reduced']){
  const {sketch,ctx,dialog}=mount({yaw:.4,elevation:.7,roll:-.22})
  const handlers=new Map(),front=[...sketch.map.matrix]
  dialog.addEventListener=(k,f)=>handlers.set(k,f)
  dialog.removeEventListener=k=>handlers.delete(k)
  ctx.matchMedia=()=>({matches:trigger!=='reduced'})
  ctx.performance={now:()=>0}
  let next=null
  ctx.requestAnimationFrame=fn=>{next=fn;return 22}
  sketch.enter(()=>{})
  if(trigger!=='reduced'){
   assert.notDeepEqual([...sketch.map.matrix],front)
   next(95)
   assert.ok(sketch.map.det>.25)
   if(trigger==='complete')next(280)
   else handlers.get(trigger)()
  }
  assert.deepEqual([...sketch.map.matrix],front)
  assert.equal(handlers.size,0)
  sketch.dispose()
 }
})
