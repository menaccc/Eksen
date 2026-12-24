const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const sample=JSON.parse(fs.readFileSync(path.join(__dirname,'..','samples','Z_Braket.eksen'),'utf8')).model.sheet
const flush=()=>new Promise(resolve=>setImmediate(resolve))
function setup(sheet=sample,extra={}){
 const frames=new Map(),nodes={},calls=[],fits=[]
 let id=0,clock=0
 const $=name=>nodes[name]??={isConnected:true,dataset:{},setAttribute(k,v){this[k]=v}}
 const mesh={committed:true}
 const view={mesh,dim:true,history:['prior'],selectedFace:3,camera:()=>({yaw:12}),restoreCamera(c){this.yaw=c.yaw},
  setMesh(m,fit){this.mesh=m;fits.push(fit)},setFace(f){this.selectedFace=f},annotations:()=>{}}
 const ctx=vm.createContext({
  mode:'design',waiting:false,project:{model:{sheet,...extra}},view,mesh,viewName:'iso',
  model:()=>ctx.project.model,steps:()=>extra.operations||[],rounds:()=>extra.finishing||[],
  $,I:String,kv:()=>'',btn:()=>'',rightTitle:()=>'',errorText:e=>e.message,
  requestAnimationFrame:f=>{frames.set(++id,f);return id},cancelAnimationFrame:i=>frames.delete(i)
 })
 ctx.window=ctx
 for(const n of ['sheet','bendGeometry26','bend26'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..','ui',n+'.js'),'utf8'),ctx)
 const data=ctx.Sheet.develop(sheet)
 const x=data.left.x-data.left.ba-data.left.len
 const blank=centered=>{
  const a=centered?-data.width/2:x,b=a+data.width,y=sheet.length/2
  const vertices=[0,-sheet.t].flatMap(z=>[[a,-y,z],[b,-y,z],[b,y,z],[a,y,z]])
  const faces=[[0,1,2],[0,2,3],[6,5,4],[7,6,4]]
  for(let i=0;i<4;i++){
   const j=(i+1)%4
   faces.push([i,i+4,j+4],[i,j+4,j])
  }
  return {mesh:{vertices,faces,edges:[]}}
 }
 ctx.api=async(op,p)=>{
  calls.push([op,p])
  if(op==='sheet-flat')return {model:{exchange:{}}}
  return blank(!!p.model.exchange)
 }
 ctx.Sheet.form()
 function advance(n){
  for(let i=0;i<n;i++){
   const queue=[...frames.values()]
   frames.clear()
   clock+=100
   queue.forEach(f=>f(clock))
  }
 }
 return {ctx,$,view,mesh,frames,advance,calls,fits,blank}
}
test('Z bracket playback retains signed asymmetric angles, allows pause and seek, restores the real part on Esc',async()=>{
 const {ctx,$,view,mesh,frames,advance,calls,fits}=setup()
 const annotations=view.annotations,original=JSON.stringify(ctx.project)
 assert.match($('right').innerHTML,/bend26Open/)
 assert.match($('bend26Angles').textContent,/60°.+-110°/)
 $('bend26Open').onclick()
 await flush()
 advance(6)
 assert.equal($('bend26Error').textContent,'')
 assert.ok($('bend26Range').value>0&&$('bend26Range').value<1000)
 assert.notEqual(view.mesh,mesh)
 assert.equal(view.dim,false)
 assert.equal(fits.filter(Boolean).length,1)
 $('bend26Play').onclick()
 assert.equal(frames.size,0)
 const b=$('bend26Range')
 b.valueAsNumber=500;b.oninput()
 assert.match($('bend26Angles').textContent,/30°.+-55°/)
 const half=view.mesh
 assert.equal(ctx.Bend26.handle('fit'),false)
 $('bend26Play').onclick()
 advance(26)
 assert.equal($('bend26Range').value,0)
 assert.equal($('bend26State').textContent,'Açık')
 assert.notDeepEqual(view.mesh.vertices,half.vertices)
 $('bend26Fold').onclick();advance(25)
 assert.equal($('bend26Range').value,1000)
 assert.equal(calls.length,1)
 view.history.push('temporary')
 assert.equal(ctx.Bend26.handle('revert'),true)
 assert.equal(ctx.Bend26.active(),false)
 assert.equal(view.mesh,mesh)
 assert.equal(view.dim,true)
 assert.equal(view.yaw,12)
 assert.equal(view.annotations,annotations)
 assert.deepEqual(view.history,['prior'])
 assert.equal(JSON.stringify(ctx.project),original)
})
test('Single bend opens or closes using the native blank without modifying source links',async()=>{
 const {ctx,$,advance,calls}=setup({type:'L',w:80,t:2,length:100,r:3,k:.4,h:30,open:true,linkedDraft:true,sourceDraft:'a'})
 $('bend26Play').onclick()
 await flush()
 advance(25)
 assert.equal($('bend26Range').value,1000)
 assert.equal($('bend26Angles').textContent,'90°')
 assert.equal(calls[0][1].model.sheet.open2,undefined)
 assert.equal(calls[0][1].model.sheet.linkedDraft,undefined)
 assert.equal(ctx.project.model.sheet.linkedDraft,true)
 assert.equal(ctx.Bend26.handle('sheet-edit'),false)
 assert.equal(ctx.Bend26.active(),false)
})
test('Partially folded sheet with added features uses the checked blank and retains the open flange',async()=>{
 const {$,advance,calls}=setup({...sample,open:true},{operations:[{kind:'extrude',mode:'cut'}]})
 assert.match($('bend26Angles').textContent,/0°.+-110°/)
 $('bend26Open').onclick()
 await flush()
 assert.equal(calls[0][0],'sheet-flat')
 assert.equal(calls[0][1].action,'blank')
 assert.ok(calls[1][1].model.exchange)
 advance(5)
 assert.match($('bend26Angles').textContent,/^Sol 0°.+-/)
 $('bend26Back').onclick()
 assert.match($('bend26Angles').textContent,/^Sol 0°.+-110°/)
})
test('Cancellation invalidates a late frame and an invalid blank reports the error without replacing the model',async()=>{
 const {ctx,$,frames,view,mesh,blank}=setup()
 let done
 ctx.api=()=>new Promise(resolve=>{done=resolve})
 $('bend26Open').onclick()
 $('bend26Back').onclick()
 done(blank(false));await flush()
 assert.equal(frames.size,0)
 assert.equal(view.mesh,mesh)
 ctx.api=async()=>{throw Error('Invalid bend')}
 $('bend26Open').onclick()
 await flush()
 assert.equal($('bend26Error').textContent,'Invalid bend')
 assert.equal(view.mesh,mesh)
 assert.equal(ctx.Bend26.active(),false)
})
test('No playback for plain material or invalid active selections',()=>{
 const plain=setup({type:'P',w:80,t:2,length:100,r:2,h:20,k:.4})
 assert.doesNotMatch(plain.$('right').innerHTML,/bend26Open/)
 const {$,ctx,view,calls}=setup()
 view.section=true
 $('bend26Open').onclick()
 assert.equal(ctx.Bend26.active(),false)
 assert.equal(calls.length,0)
})
test('Cached geometry matches a fresh CadView frame, including normals and vertex shading',async()=>{
 const {ctx,$,view,advance}=setup()
 vm.runInContext(fs.readFileSync(path.join(__dirname,'..','ui','view.js'),'utf8'),ctx)
 const make=()=>Object.assign(Object.create(ctx.CadView.prototype),{
  yaw:.7,elevation:.6,roll:0,W:1200,H:800,ratio:1,history:[],invalidate(){},
  camera:view.camera,restoreCamera:view.restoreCamera
 })
 const v=ctx.view=make(),old={vertices:[[1,2,3],[2,3,4],[4,1,2]],faces:[[0,1,2]],edges:[]}
 const previous=structuredClone(old)
 ctx.mesh=old;v.setMesh(old)
 $('bend26Open').onclick()
 await flush()
 const first=v.mesh,positions=structuredClone(first.vertices)
 advance(11)
 assert.equal(v.mesh,first)
 assert.notEqual(JSON.stringify(v.mesh.vertices),JSON.stringify(positions))
 const second=make()
 second.setMesh(v.mesh)
 const near=(p,q)=>assert.ok(Math.hypot(...p.map((x,i)=>x-q[i]))<1e-6)
 for(const [i,t] of v.tris.entries()){
  near(t.n,second.tris[i].n)
  for(let j=0;j<3;j++)near(t.groups[j].sum,second.tris[i].groups[j].sum)
 }
 ctx.Bend26.clear()
 assert.equal(v.mesh,old)
 assert.deepEqual(old,previous)
})
