// Real inline model candidate/preview and wizard handlers, with deterministic timers.
const test=require('node:test'),assert=require('node:assert/strict')
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path')
const script=name=>fs.readFileSync(path.join(__dirname,'../ui',name+'.js'),'utf8')
function session(){
 const timers=new Set(),commits=[],pending=[]
 const project={name:'Parça 1',model:{sketchOnly:true,draftSketches:[{id:'@d1'}],refs:[{name:'XY'}]},density:2700}
 const mesh={sketchOnly:true},view={
  model:project.model,mesh,selectedFace:5,
  setModel(m){this.model=m},setMesh(m){this.mesh=m;this.selectedFace=null},
  setFace(v){this.selectedFace=v},highlight(v){this.selection=v},
  camera(){return {zoom:4}},restoreCamera(c){this.zoom=c.zoom},invalidate(){}
 }
 const ctx=vm.createContext({
  project,mesh,view,viewName:'top',mode:'design',selected:'stock',waiting:false,componentSession:null,
  clone:x=>JSON.parse(JSON.stringify(x)),model:()=>ctx.project.model,stepNames:{},studioIcons:{},nice:String,
  labelView:v=>ctx.viewName=v,face:v=>ctx.viewName=v,errorText:e=>e.message,
  same:(a,b)=>JSON.stringify(a)===JSON.stringify(b),
  setTimeout(fn){timers.add(fn);return fn},clearTimeout(fn){timers.delete(fn)},
  api:(_,p)=>new Promise((resolve,reject)=>pending.push({resolve,reject,p})),
  apply:async (...args)=>{commits.push({action:'apply',args});return true},
  Documents:{newPart:async(...args)=>{commits.push({action:'tab',args});return true}}
 })
 ctx.window=ctx
 vm.runInContext(script('loft'),ctx)
 const dlg=new EventTarget()
 dlg.open=true;dlg.close=()=>{dlg.open=false;dlg.dispatchEvent(new Event('close'))}
 const form={isConnected:true,checkValidity:()=>true,reportValidity:()=>true}
 const status={textContent:''},err={textContent:''}
 const build=()=>({p:ctx.InlineSolid.base({member:{w:ctx.width}},'Kutu profil'),creating:true,chosen:'stock'})
 const scene=ctx.InlineSolid.preview(dlg,form,build,status,err)
 const tick=()=>{for(const fn of timers){timers.delete(fn);fn()}}
 const resolve=async(i,m)=>{pending[i].resolve({model:pending[i].p.model,mesh:m});await new Promise(r=>setImmediate(r))}
 const commit=()=>scene.submit({preventDefault(){}})
 return {ctx,dlg,scene,form,err,status,view,mesh,project,build,commits,tick,resolve,commit}
}
test('Creating a profile retains drafts, references and material on a blank sketch document',async()=>{
 const {ctx,scene,project,commits,tick,resolve,commit}=session()
 ctx.width=42
 scene.refresh();tick();await resolve(0,{volume:42})
 assert.equal(project.model.sketchOnly,true)
 await commit()
 assert.equal(commits.length,1)
 const {action,args:[p,selected,fit,how,strict,cache]}=commits[0]
 assert.equal(action,'apply');assert.equal(selected,'stock');assert.equal(fit,true)
 assert.equal(how,'edit');assert.equal(strict,true);assert.equal(cache.mesh.volume,42)
 assert.equal(p.model.sketchOnly,undefined);assert.equal(p.model.member.w,42)
 assert.deepEqual(p.model.draftSketches,project.model.draftSketches)
 assert.deepEqual(p.model.refs,project.model.refs);assert.equal(p.density,2700)
})
test('A new profile on an existing solid opens a fresh tab and never replaces the original',async()=>{
 const {ctx,project,commits,commit}=session()
 project.model={stock:{type:'rect',t:7}}
 ctx.width=30;await commit()
 assert.equal(commits.length,1)
 assert.equal(commits[0].action,'tab')
 assert.equal(commits[0].args[0].model.member.w,30)
 assert.equal(project.model.stock.t,7)
})
test('A cancelled or superseded preview cannot change geometry, selected face or camera',async()=>{
 const {ctx,view,mesh,scene,dlg,tick,resolve,commits}=session()
 ctx.width=20;scene.refresh();tick()
 ctx.width=30;scene.refresh();tick()
 await resolve(1,{volume:30});await resolve(0,{volume:20})
 assert.equal(view.mesh.volume,30);assert.equal(ctx.viewName,'iso')
 scene.refresh();tick();dlg.close()
 await resolve(2,{volume:99})
 assert.equal(view.mesh,mesh);assert.equal(view.selectedFace,5);assert.equal(view.zoom,4)
 assert.equal(ctx.viewName,'top');assert.equal(commits.length,0)
})
test('An invalid entry restores the original and unpreviewed changes bypass the cache',async()=>{
 const {ctx,view,form,mesh,scene,tick,resolve,commits,commit}=session()
 ctx.width=42;scene.refresh();tick();await resolve(0,{volume:42})
 form.checkValidity=()=>false;scene.refresh()
 assert.equal(view.mesh,mesh)
 form.checkValidity=()=>true;scene.refresh();tick();await resolve(1,{volume:42})
 ctx.width=54;await commit()
 assert.equal(commits[0].args[0].model.member.w,54)
 assert.equal(commits[0].args[5],null)
})
test('The hole wizard accepts only the chosen face and releases model callbacks on close',async()=>{
 const {ctx,dlg,view,project,form,commits}=session()
 const original=view.onFace=()=>{},overlay=view.overlay=()=>{}
 const plane={id:6,origin:[0,0,0],u:[1,0,0],v:[0,1,0],normal:[0,0,1],loops:[[[-50,-40],[50,-40],[50,40],[-50,40],[-50,-40]]]}
 const fields={kind:'plain',shape:'round',nominal:'6',fit:'0',end:'through',rotation:'0',pitch:'18',x:'0',y:'0',d:'6',bore:'1',angle:'90',outer:'12',depth:'6'}
 const make=()=>({classList:{toggle(){},add(){}},closest:()=>({}),setAttribute(){},style:{}})
 form.elements=Object.entries(fields).map(([name,value])=>Object.assign(make(),{name,value,type:'text'}))
 form.elements.namedItem=k=>{
  let item=form.elements.find(x=>x.name===k)
  if(!item){item=Object.assign(make(),{name:k,value:'',type:'text'});form.elements.push(item)}
  return item
 }
 const nodes={form}
 Object.assign(dlg,{dataset:{},classList:{add(){}},querySelector:s=>nodes[s]??=make(),querySelectorAll:()=>[]})
 Object.assign(ctx,{
  mesh:{vertices:[[-60,-50,-10],[60,-50,-10],[0,70,-10]],faces:[[0,1,2]]},
  getPlane:()=>plane,clickedPoint:[0,0,0],planeName:()=>'',frameOf:f=>f,steps:()=>[],rounds:()=>[],
  dot3:(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),minus3:(a,b)=>a.map((x,i)=>x-b[i]),
  esc:String,I:()=>'',sketchReady:()=>true,msg:()=>{},InlineTools:{open:()=>dlg}
 })
 project.model={stock:{type:'rect',t:10}}
 vm.runInContext(script('holes'),ctx)
 ctx.Holes.open()
 assert.equal(dlg.allowFacePick,true)
 view.onFace(5,[10,4,0]);assert.equal(Number(form.elements.namedItem('x').value),0)
 view.onFace(6,[4.5,1,0]);assert.equal(Number(form.elements.namedItem('x').value),4.5)
 nodes['[data-hw="add"]'].onclick();view.onFace(6,[-10,-2,0])
 await form.onsubmit({preventDefault(){}})
 assert.equal(commits.length,1)
 assert.deepEqual(Array.from(commits[0].args[0].model.operations,o=>Number(o.profile.x)),[4.5,-10])
 assert.equal(view.onFace,original);assert.equal(view.overlay,overlay)
 assert.equal(project.model.operations,undefined)
})
