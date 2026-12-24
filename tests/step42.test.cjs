const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')

function scene(){
 const bounds=[[0,0,0],[10,10,10]]
 const parts=[0,1,2].map(id=>({id,start:id*3,count:3,name:'Katı '+id,bounds,solid:id!==0}))
 const header=new TextEncoder().encode(JSON.stringify({parts,bounds,triangles:3}))
 const size=(header.length+3)&~3,bytes=new ArrayBuffer(8+size+108)
 new Uint8Array(bytes,0,4).set([69,83,48,51])
 new DataView(bytes).setUint32(4,size,true)
 new Uint8Array(bytes,8,size).fill(32).set(header)
 return bytes
}

test('Cancelling a large STEP upload keeps the active project and removes the busy button',async()=>{
 const {ctx}=viewer(false)
 const before=ctx.project
 let cancel,removed=false,message
 const text={textContent:'',parentElement:{id:'busy',append(button){cancel=button}}}
 ctx.$=id=>id==='busy'?{lastChild:text}:null
 ctx.document.createElement=tag=>({remove(){removed=true}})
 ctx.msg=s=>{message=s}
 ctx.fetch=async(route,{signal})=>new Promise((resolve,reject)=>{
  signal.addEventListener('abort',()=>reject(Error('Abort')))
 })
 const request=ctx.readProject({name:'large.step',size:200*1024**2})
 assert.match(text.textContent,/200 MiB/)
 assert.equal(cancel.textContent,'İptal')
 cancel.onclick({preventDefault(){},stopPropagation(){}})
 await request
 assert.match(message,/iptal/)
 assert.equal(ctx.project,before)
 assert.equal(ctx.waiting,false)
 assert.equal(removed,true)
})

function viewer(add){
 const source=new File(['ISO-10303-21;'],'fixture.STP')
 const events=[],nodes={},listeners={}
 const pick=q=>nodes[q]??={style:{},focus(){},addEventListener(){},classList:{toggle(){}},scrollTop:0,clientHeight:130}
 const dlg={setAttribute(){},querySelector:pick,showModal(){this.open=true},remove(){},close(){this.open=false},
  addEventListener:(key,fn)=>listeners[key]=fn}
 const ctx=vm.createContext({
  window:null,document:{body:{append(){}},createElement:()=>dlg},TextDecoder,Blob,AbortController,setInterval,clearInterval,
  I:()=>'',esc:String,svg:()=>'',cancelAnimationFrame(){},ResizeObserver:class{observe(){}disconnect(){}},
  StepView:class{constructor(){ctx.view=this}setView(){}highlight(){}destroy(){}},
  waiting:false,componentSession:null,HistoryTools:{rolling:()=>false},draft:null,edgeTool:null,mode:add?'assembly':'design',
  $:id=>id==='busy'?{lastChild:{}}:null,project:{name:'keep'},pause(){},msg(){},busy:b=>ctx.waiting=b,
  canReplace:()=>{throw Error('preview must not replace')},cleanName:String,errorText:e=>e.message,
  PackLinks9:{capture:async file=>({name:file.name})},
  Documents:{newPart:async p=>{events.push(['new',p]);return true}},
  insertComponent:async p=>{events.push(['insert',p]);return true},
  fetch:async route=>{
   assert.equal(route,'step')
   return {ok:true,headers:{get:()=> 'application/octet-stream'},arrayBuffer:async()=>scene()}
  }
 })
 ctx.window=ctx
 for(const file of ['stepreader','exchange']){
  vm.runInContext(fs.readFileSync(path.join(__dirname,'..','ui',file+'.js'),'utf8'),ctx)
 }
 async function click(step){
  const button=pick('[data-step="'+step+'"]')
  button.dataset={step};button.closest=()=>null
  listeners.click({stopPropagation(){},target:{closest:()=>button}})
  await new Promise(r=>setImmediate(r))
 }
 return {ctx,pick,click,source,events,dlg}
}

for(const add of [false,true])test('STEP fallback to '+(add?'assembly':'new tab'),async()=>{
 const {ctx,pick,click,source,events,dlg}=viewer(add)
 const original=ctx.project
 await ctx.readProject(source,add)
 assert.equal(dlg.open,true)
 ctx.view.onPick(0)
 assert.doesNotMatch(pick('.sr-detail').innerHTML,/data-step="part42"/)
 ctx.view.onPick(2)
 assert.match(pick('.sr-detail').innerHTML,/data-step="part42"/)
 ctx.fetch=async()=>({ok:false,json:async()=>({error:'failed'})})
 await click('part42')
 assert.equal(dlg.open,true)
 assert.equal(pick('.sr-message').textContent,'failed')
 ctx.fetch=async(route,opt)=>{
  assert.equal(route,'step-part42')
  const data=await opt.body.arrayBuffer()
  assert.equal(new DataView(data).getUint32(0,true),2)
  assert.equal(new TextDecoder().decode(data.slice(4)),await source.text())
  return {ok:true,json:async()=>({model:{exchange:{label:'Katı 2'}},mesh:{}})}
 }
 await click('part42')
 assert.equal(ctx.project,original)
 assert.equal(dlg.open,false)
 assert.equal(events[0][0],add?'insert':'new')
 assert.equal(events[0][1].name,'Katı 2')
 assert.equal(events[0][1].links9[0].name,source.name)
})

test('Browser STEP open and explicit preview pass the original File through without a buffer or byte cap',async()=>{
 for(const viewOnly of [false,true]){
  const {ctx,dlg,pick,click,events}=viewer(false)
  const file=new File(['ISO-10303-21;'],'Big.STEP')
  Object.defineProperty(file,'size',{value:3*1024**3})
  file.arrayBuffer=()=>assert.fail('must not read original bytes')
  ctx.PackLinks9.capture=()=>assert.fail('must not capture oversized STEP')
  const busy={lastChild:{}},notices=[]
  ctx.$=id=>id==='busy'?busy:null
  ctx.msg=s=>notices.push(s)
  ctx.fetch=async(route,opt)=>{
   assert.equal(route,viewOnly?'step-view':'step')
   assert.equal(opt.body,file)
   assert.match(busy.lastChild.textContent,/STEP açılıyor/)
   return {ok:true,headers:{get:()=> 'application/octet-stream'},arrayBuffer:async()=>scene()}
  }
  await ctx.readProject(file,false,viewOnly)
  assert.equal(ctx.waiting,false)
  assert.equal(dlg.open,true)
  ctx.view.onPick(2)
  ctx.fetch=async(route,opt)=>{
   assert.equal(route,'step-part42')
   assert.match(pick('.sr-progress').textContent,/Katı okunuyor/)
   assert.equal(new DataView(await opt.body.slice(0,4).arrayBuffer()).getUint32(0,true),2)
   return {ok:true,json:async()=>({model:{exchange:{}},mesh:{}})}
  }
  await click('part42')
  assert.equal(events.length,1)
  assert.equal(events[0][1].links9,undefined)
  assert.match(notices.at(-1),/ZIP/)
 }
})
test('Disk STEP requests reuse an opaque picker ID and revision for occurrence extraction',async()=>{
 const {ctx,events,click,dlg}=viewer(true)
 const info={id:'a'.repeat(32),name:'Group.stp',size:134217729,modified:1766000000000,path:'private'}
 ctx.disk=info
 const file=vm.runInContext('Step45.fromDisk(disk)',ctx)
 assert.equal(file.path,undefined)
 assert.equal(file.id,undefined)
 let reads=0
 ctx.fetch=async(url,options)=>{
  assert.equal(url,'files9')
  assert.equal(options.headers['Content-Type'],'application/json')
  const payload=JSON.parse(options.body)
  assert.deepEqual(payload,{op:'step',id:info.id,size:info.size,modified:info.modified,viewOnly:false,...(reads?{selected:1}:{})})
  if(reads++===0)return {ok:true,headers:{get:()=> 'application/octet-stream'},arrayBuffer:async()=>scene()}
  return {ok:true,json:async()=>({model:{exchange:{}},mesh:{}})}
 }
 await ctx.readProject(file,true)
 assert.equal(dlg.open,true)
 ctx.view.onPick(1)
 await click('part42')
 assert.equal(reads,2)
 assert.equal(events[0][0],'insert')
 assert.equal(events[0][1].links9,undefined)
})
test('Large direct solid opens without a dependency. Failed requests preserve the active model and other format limits.',async()=>{
 const {ctx}=viewer(false)
 let opened,loaded,notice,requests=0
 const file={name:'simple.step',size:134217729}
 const original=ctx.project
 ctx.canReplace=()=>true
 ctx.apply=async p=>{loaded=p;return true}
 ctx.Documents.opened=(f,settings,link)=>{opened={f,link}}
 ctx.msg=s=>{notice=s}
 ctx.fetch=async()=>{
  requests++
  return {ok:true,headers:{get:()=> 'application/json'},json:async()=>({model:{exchange:{}},mesh:{}})}
 }
 await ctx.readProject(file)
 assert.equal(loaded.model.exchange.label,'simple')
 assert.equal(loaded.links9,undefined)
 assert.deepEqual(opened,{f:file,link:null})
 assert.match(notice,/ZIP/)
 for(const ext of ['stl','iges','brep','json','eksen']){
  await ctx.readProject({...file,name:'big.'+ext})
  assert.match(notice,/MB/)
 }
 assert.equal(requests,1)
 ctx.fetch=async()=>({ok:false,json:async()=>({error:'Disk dolu'})})
 await ctx.readProject(file)
 assert.equal(notice,'Disk dolu')
 assert.equal(ctx.waiting,false)
 assert.equal(ctx.project,original)
})
