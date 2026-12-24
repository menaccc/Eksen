const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')

// Two overlapping surfaces. The front triangle extends beyond the one behind
// it so both click-through and a translucent-only hit can be checked.
function start({cylinder=false,gpu=false}={}){
 const front={id:'cover',name:'Kapak',fixed:true},back={id:'body',name:'Gövde'}
 const components=[front,back],axis=[0,0,1],draws=[],images=[],popups=[]
 const pose=(c,i)=>({id:c.id,faceStart:i,faceCount:1,edgeStart:0,edgeCount:0,position:[0,0,0],rotation:[0,0,0]})
 const refs=components.map((c,i)=>({id:i+1,component:c.id,face:4+i,localCenter:[0,0,1-i],origin:[0,0,1-i],
  ...cylinder?{localAxis:axis,axis,radius:3}:{localNormal:axis,normal:axis}}))
 const mesh={vertices:[[-8,-8,1],[8,-8,1],[0,8,1],[-4,-4,0],[4,-4,0],[0,4,0]],
  faces:[[0,1,2],[3,4,5]],facePlanes:cylinder?[0,0]:[1,2],faceSources:[4,5],
  planes:cylinder?[]:refs,cylinders:cylinder?refs:[],components:components.map(pose)}
 const fakeGL=new Proxy({getShaderParameter:()=>true,getProgramParameter:()=>true,isContextLost:()=>false},
  {get:(o,k)=>o[k]??(k===k.toUpperCase()?k:(...args)=>draws.push([k,...args]))})
 const canvas2d={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4),width:w,height:h}),
  putImageData:m=>images.push(m),save(){},drawImage(){},restore(){}}
 const canvas=()=>({style:{},events:{},addEventListener(name,fn){this.events[name]=fn},
  getBoundingClientRect:()=>({width:128,height:128,left:0,top:0}),getContext:type=>type==='2d'?canvas2d:gpu?fakeGL:null})
 const nodes={right:{},editor:{dataset:{},isConnected:true},mateStatus26:{dataset:{}},mateCommit26:{},bottom:{},modal:{}}
 const toolbar={span:{},querySelector(){return this.span},setAttribute(k,v){this[k]=v}},reset={}
 const document=Object.assign(new EventTarget(),{createElement:canvas,querySelector:k=>k.includes('Toggle')?toolbar:reset})
 const ctx=vm.createContext({document,AbortController,Event,ResizeObserver:class{observe(){}},requestAnimationFrame:()=>1,
  project:{model:{components}},selected:'cover',mode:'assembly',mesh,waiting:false,activeTool:'',spread:false,ribbonPage:'design',
  I:()=>'',rightTitle:()=>'',fields:()=>'',nice:String,esc:String,btn:()=>'',errorText:e=>e.message,msg(){},
  clone:structuredClone,$:id=>nodes[id],components:()=>ctx.project.model.components,Groups7:{constrained:()=>false,filtered:m=>m},
  resetTool:()=>ctx.Mate26.clear(),render:()=>ctx.Ghost26.sync(),select:id=>{ctx.resetTool();ctx.selected=id;ctx.render()},
  setTimeout:fn=>{ctx.tick=fn;return 1},clearTimeout(){},
  api:async()=>{ctx.calls++;return {mesh:{...mesh,clashes:[]}}},calls:0,
  MatePopup26:{pre:(r,pt)=>popups.push(['pre',r,pt]),pair:s=>popups.push(['pair',s.pickPt]),clear(){}}})
 ctx.window=ctx
 for(const file of ['view','ghost26','mate26'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..','ui',file+'.js'),'utf8'),ctx)
 const v=ctx.view=new ctx.CadView(canvas())
 v.setMesh(mesh)
 v.setView('top')
 v.scale=6
 v.paints=new Map([['partface:cover:4',[212,18,32]],['component:body',[32,45,191]]])
 ctx.render()
 const pick=(pt=[64,64],e={})=>ctx.Mate26.pick(v,pt,e)
 const input=(name,checked)=>nodes.editor.oninput({target:{name,checked}})
 const pixel=()=>{
  v.geometry(canvas2d)
  const {width:w,height:h,data}=images.at(-1),i=4*(Math.floor(h/2)*w+Math.floor(w/2))
  return [...data.slice(i,i+4)]
 }
 return {ctx,v,nodes,toolbar,reset,pick,input,pixel,draws,popups}
}
for(const cylinder of [false,true])test('First '+(cylinder?'cylinder':'plane')+' becomes transparent and permits a second pick at the very same pixel',async()=>{
 const {ctx,v,nodes,pick,input,popups}=start({cylinder})
 const cam=v.camera(),s=ctx.Mate26.open()
 assert.equal(pick(),true)
 assert.equal(s.a.component,'cover')
 assert.equal(ctx.Ghost26.has('cover'),true)
 assert.equal(v.faceAt(64,64).source,5)
 assert.match(nodes.editor.innerHTML,/name="ghostPick26" checked/)
 input('ghostPick26',false)
 assert.equal(v.faceAt(64,64).source,4)
 input('ghostPick26',true)
 assert.equal(pick(),true)
 assert.equal(s.a.component,'body')
 assert.equal(s.b.component,'cover')
 assert.equal(s.kind,cylinder?'cylinder':'coincident')
 assert.deepEqual(popups.at(-1),['pair',[64,64]])
 assert.equal(v.ghost26,null)
 assert.match(nodes.editor.innerHTML,/name="ghostPreview26"/)
 await ctx.tick()
 const candidate=s.cache,preview=v.mesh
 input('ghostPreview26',true)
 assert.equal(ctx.Ghost26.has('body'),true)
 v.canvas.events.dblclick({button:0})
 assert.deepEqual(v.camera(),cam)
 input('ghostPreview26',false)
 assert.equal(v.ghost26,null)
 assert.equal(v.mesh,preview)
 assert.equal(s.cache,candidate)
 assert.equal(ctx.calls,1)
 assert.equal(nodes.mateCommit26.disabled,false)
 input('ghostPreview26',true)
 ctx.Mate26.clear()
 assert.equal(v.mesh,ctx.mesh)
 assert.equal(v.ghost26,null)
 assert.deepEqual(v.camera(),cam)
})
test('A changed preview envelope leaves the stationary reference in place and Esc restores the original view',async()=>{
 for(const perspective of [false,true]){
  const {ctx,v,pick}=start()
  v.perspective=perspective
  v.offset=[7,-11]
  v.target=[3,2,0]
  const cam=v.camera(),ref=ctx.mesh.planes[0].origin
  const before=v.project(ref)
  ctx.api=async()=>({mesh:{...ctx.mesh,bounds:[[-8,-8,0],[34,18,12]],clashes:[]}})
  ctx.Mate26.open()
  pick(before.slice(0,2))
  pick(before.slice(0,2))
  await ctx.tick()
  assert.notEqual(v.mesh,ctx.mesh)
  const after=v.project(ref)
  assert.ok(Math.hypot(before[0]-after[0],before[1]-after[1])<1e-8)
  ctx.Mate26.handle('cancel')
  assert.deepEqual(v.camera(),cam)
 }
})
test('Apply keeps the camera used to inspect the preview while removing transient transparency',async()=>{
 const {ctx,v,pick,input}=start()
 ctx.apply=async(p,id,fit,how,strict,data)=>{
  ctx.project=p
  ctx.resetTool()
  v.setMesh(data.mesh,fit)
  ctx.render()
  return true
 }
 ctx.Mate26.open()
 pick()
 pick()
 await ctx.tick()
 input('ghostPreview26',true)
 v.zoom(1.8,29,42)
 v.offset=[16,8]
 const inspected=v.camera()
 ctx.Mate26.handle('commit')
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(ctx.Mate26.active(),false)
 assert.equal(v.ghost26,null)
 assert.deepEqual(v.camera(),inspected)
})
test('Manual transparency survives ordinary selection, can be removed through the toolbar and resets on project changes',()=>{
 const {ctx,v,toolbar,reset,pick,popups}=start()
 const cache=v.pickData(),cam=v.camera(),original=JSON.stringify(ctx.project)
 assert.equal(v.pick(64,64),'cover')
 assert.equal(ctx.Mate26.handle('ghost26-toggle'),true)
 assert.equal(toolbar['aria-pressed'],'true')
 assert.equal(reset.hidden,false)
 assert.equal(v.pick(64,64),'body')
 assert.equal(v.pick(64,25),'cover')
 assert.equal(v.pickData(),cache)
 assert.deepEqual(v.camera(),cam)
 assert.equal(pick(),true)
 assert.equal(ctx.selected,'body')
 assert.equal(popups.at(-1)[1].component,'body')
 ctx.Ghost26.toggle('body')
 assert.equal(v.pick(64,64),'cover')
 ctx.Mate26.open()
 pick()
 assert.equal(v.pick(64,64),'body')
 ctx.Mate26.clear()
 assert.equal(v.ghost26.size,2)
 ctx.Mate26.handle('ghost26-clear')
 assert.equal(reset.hidden,true)
 assert.equal(v.ghost26,null)
 assert.equal(v.pick(64,64),'cover')
 ctx.Ghost26.toggle('cover')
 assert.equal(JSON.stringify(ctx.project),original)
 ctx.project=structuredClone(ctx.project)
 ctx.render()
 assert.equal(v.ghost26,null)
 ctx.Ghost26.toggle('cover')
 ctx.mode='design'
 ctx.render()
 assert.equal(v.ghost26,null)
})
test('Ctrl selection falls through without a first face and preserves manual visibility after a cancelled preview',async()=>{
 const {ctx,v,pick,input,popups}=start()
 const pt=[64,64]
 assert.equal(pick(pt,{ctrlKey:true}),false)
 assert.equal(pick(pt),true)
 ctx.Ghost26.toggle('cover')
 assert.equal(pick(pt,{ctrlKey:true}),true)
 assert.deepEqual(popups.at(-1),['pair',pt])
 input('ghostPreview26',true)
 assert.equal(v.ghost26.size,2)
 let finish
 ctx.api=()=>new Promise(resolve=>{finish=resolve})
 const pending=ctx.tick()
 ctx.Mate26.handle('cancel')
 finish({mesh:{...ctx.mesh,clashes:[]}})
 await pending
 assert.equal(v.mesh,ctx.mesh)
 assert.deepEqual([...v.ghost26],['cover'])
 assert.equal(ctx.Mate26.active(),false)
})
test('A partial material opacity mixes with the rear face and round-trips without changing face or body paints',()=>{
 const {ctx,v,pixel}=start()
 v.alphas.set('partface:cover:4',.85)
 const maps=[...v.paints,...v.alphas],before=pixel()
 ctx.Ghost26.toggle('cover')
 const after=pixel()
 assert.ok(after[0]<before[0]&&after[2]>before[2])
 assert.equal(after[3],255)
 ctx.Ghost26.toggle('cover')
 assert.deepEqual(pixel(),before)
 assert.deepEqual([...v.paints,...v.alphas],maps)
 assert.equal(v.opacity,1)
 v.alphas.set('partface:cover:4',.1)
 const low=pixel()
 ctx.Ghost26.toggle('cover')
 assert.deepEqual(pixel(),low)
})
test('Single ghost on WebGL draws after solid faces without writing depth and restores GPU state',()=>{
 const {ctx,v,draws}=start({gpu:true})
 assert.equal(v.gpu,true)
 ctx.Ghost26.toggle('cover')
 v.geometry({save(){},drawImage(){},restore(){}})
 assert.deepEqual(draws.filter(r=>['drawArrays','depthMask','blendFunc'].includes(r[0])),[
  ['drawArrays','TRIANGLES',0,3],['depthMask',false],['blendFunc','CONSTANT_ALPHA','ONE_MINUS_CONSTANT_ALPHA'],
  ['drawArrays','TRIANGLES',0,3],['depthMask',true]
 ])
 assert.ok(draws.some(r=>r[0]==='disable'&&r[1]==='BLEND'))
})
