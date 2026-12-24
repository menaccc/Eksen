const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const source=n=>fs.readFileSync(path.join(__dirname,'..','ui',n+'.js'),'utf8')
const point=(a,b)=>a.forEach((n,i)=>assert.ok(Math.abs(n-b[i])<1e-7))
const sample={name:'dense.STL',size:84+50*30001}
function packed(count=30001){
 const meta={source:'stl',canConvert:true,triangles:count,bounds:[[0,0,0],[10,10,10]],parts:[{id:0,start:0,count:count*3}]}
 const header=new TextEncoder().encode(JSON.stringify(meta)),size=(header.length+3)&~3
 const buffer=new ArrayBuffer(8+size+36*count)
 new Uint8Array(buffer,0,4).set([69,83,48,51])
 new DataView(buffer).setUint32(4,size,true)
 new Uint8Array(buffer,8,size).fill(32).set(header)
 new Float32Array(buffer,size+8).set([0,0,0,10,0,0,0,10,0])
 return buffer
}
function scene(){
 const listeners={},controls={},events=[],busyLabel={lastChild:{}}
 const make=()=>({style:{},dataset:{},classList:{toggle(){}},setAttribute(){},addEventListener(){},scrollTop:0,clientHeight:130,focus(){}})
 const select=q=>q==='input[type=search]'?null:(controls[q]??=make())
 const dlg={...make(),addEventListener:(k,fn)=>listeners[k]=fn,querySelector:select,showModal(){this.open=true},close(){this.open=false},remove(){}}
 const context=vm.createContext({TextDecoder,Float32Array,AbortController,console,document:{
  body:{append(){}},createElement:()=>dlg,getElementById:()=>make()
 },window:null,I:()=>'',esc:String,svg:()=>'',cancelAnimationFrame(){},ResizeObserver:class{observe(){}disconnect(){}},
 waiting:false,componentSession:null,HistoryTools:{rolling:()=>false},draft:null,edgeTool:null,mode:'design',
 $:id=>id==='busy'?busyLabel:null,project:{name:'not saved'},pause(){},msg:(...args)=>events.push(args),busy:b=>context.waiting=b,
 canReplace:()=>{throw Error('Viewer must not replace a document')},cleanName:String,errorText:e=>e.message,
 PackLinks9:{capture:async file=>({name:file.name})},Documents:{newPart:async(p,result)=>{events.push(['new',p,result]);return true}},
 insertComponent:async(p,result)=>{events.push(['insert',p,result]);return true},
 fetch:async endpoint=>{
  assert.equal(endpoint,'stl')
  return {ok:true,headers:{get:()=> 'application/octet-stream'},arrayBuffer:async()=>packed()}
 }})
 context.window=context
 for(const name of ['stepreader','stepview','exchange','files9'])vm.runInContext(source(name),context)
 const real=context.StepView.prototype
 context.StepView=class{constructor(){context.view=this}setView(){}destroy(){}projectPoint(p){return p}}
 const click=async id=>{
  const btn=select('[data-step="'+id+'"]')
  btn.dataset={step:id};btn.closest=()=>null
  listeners.click({stopPropagation(){},target:{closest:()=>btn}})
  await new Promise(r=>setImmediate(r))
 }
 return {context,real,click,select,events,dlg}
}
test('Dense STL keeps every triangle and the source file through both open routes',async()=>{
 const {context:ctx,dlg,events}=scene()
 const p=ctx.project
 const {large}=await ctx.Files9.decode(sample)
 assert.equal(large.vertices.length,30001*9)
 assert.equal(large.file,sample)
 assert.throws(()=>ctx.StepReader.decode(sample,packed(4).slice(0,-36)),/Geçersiz/)
 assert.throws(()=>ctx.StepReader.decode(sample,new ArrayBuffer(4)),/Geçersiz/)
 await ctx.readProject(sample)
 assert.ok(dlg.open)
 assert.match(dlg.innerHTML,/Katıya dönüştür/)
 assert.equal(ctx.project,p)
 assert.equal(ctx.waiting,false)
 assert.ok(!events.some(x=>x[1]===true))
})
test('A measurement picks the closest visible triangle and follows reorientation',()=>{
 const {real}=scene()
 const near=[0,0,8,0,10,8,10,0,8],far=[0,0,-3,10,0,-3,0,10,-3]
 const data=new Float32Array(30001*9)
 data.set(near,30000*9);data.set(far)
 const view=Object.assign(Object.create(real),{parts:[{}],vertices:data,hidden:new Set(),scale:10,W:400,H:400,center:[0,0,0],right:[1,0,0],up:[0,1,0],eye:[0,0,1]})
 point(view.measurePoint(220,170).point,[2,3,8])
 point(view.measurePoint(203,198).point,[0,0,8])
 point(view.measurePoint(203,198,0).point,[.3,.2,8])
 assert.equal(view.measurePoint(180,170),null)
 view.yaw=.4;view.elevation=.78;view.upAxis='Z';view.axes()
 const xy=view.projectPoint([4,3,8])
 point(view.measurePoint(...xy,0).point,[4,3,8])
})
test('Measurement shows spatial distance and resets independently of the viewer',async()=>{
 const {context:ctx,click,select,dlg}=scene()
 await ctx.readProject(sample)
 await click('measure')
 ctx.view.onMeasure({point:[1,2,3],vertex:true})
 ctx.view.onMeasure({point:[1,5,7],vertex:false})
 assert.match(select('.sr-result').innerHTML,/5 mm/)
 assert.match(select('.sr-points').innerHTML,/line/)
 await click('measure')
 assert.equal(select('.sr-result').hidden,true)
 assert.ok(dlg.open)
})
test('Failed conversion retains the viewer. Success only opens a new tab or inserts as requested',async()=>{
 for(const add of [false,true]){
  const {context:ctx,dlg,events,select,click}=scene()
  ctx.mode=add?'assembly':'design'
  await ctx.readProject(sample,add)
  if(add)assert.match(dlg.innerHTML,/Katı yap ve montaja ekle/)
  ctx.fetch=async()=>({ok:false,json:async()=>({error:'Invalid shell'})})
  await click('solid')
  assert.equal(select('.sr-message').textContent,'Invalid shell')
  assert.equal(dlg.open,true)
  const loaded={model:{exchange:{}},mesh:{volume:125}}
  ctx.fetch=async(path,opts)=>{
   assert.equal(path,'stl-solid')
   assert.equal(opts.body,sample)
   return {ok:true,json:async()=>loaded}
  }
  await click('solid')
  assert.equal(dlg.open,false)
  const call=events.find(e=>e[0]===(add?'insert':'new'))
  assert.equal(call[1].model.exchange.label,'dense')
  assert.equal(call[2],loaded)
 }
})
test('Closing the viewer cancels asynchronous conversion without creating a tab',async()=>{
 const {context:ctx,events,dlg,click}=scene()
 await ctx.readProject(sample)
 let resolve,signal
 ctx.fetch=async(path,opts)=>{
  signal=opts.signal
  return new Promise(r=>resolve=r)
 }
 await click('solid')
 await click('close')
 assert.ok(signal.aborted)
 resolve({ok:true,json:async()=>({model:{exchange:{}},mesh:{}})})
 await new Promise(r=>setImmediate(r))
 assert.equal(dlg.open,false)
 assert.ok(!events.some(e=>e[0]==='new'))
})
