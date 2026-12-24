const test=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm'),path=require('node:path'),fs=require('node:fs')
const src=n=>fs.readFileSync(path.join(__dirname,'..','ui',n+'.js'),'utf8')
const noop=()=>{}
function setup(handler){
 const nodes={},calls=[],events=[]
 const get=id=>nodes[id]??={textContent:'',innerHTML:'',elements:[],reportValidity:()=>true,scrollIntoView:noop,dataset:{},classList:{remove:noop,toggle:noop},lastChild:{textContent:'Model hesaplanıyor'}}
 const cad={base:{kind:'extrude',length:12,z:25,profile:{type:'circle',r:12,x:55,y:30}}}
 const source={camModel:null,faces:[[0,1,2]]}
 const work={stock:{type:'disc',w:24,t:12},features:[{id:'@face0',type:'hole',x:3,y:2,d:4,depth:12}]}
 const aligned={vertices:[[0,0,0]],faces:[[0,1,2]],bounds:[[-12,-12,-12],[12,12,0]],camModel:work,
  camPlacement:{face:4,zero:[55,30,25],axes:[[1,0,0],[0,1,0],[0,0,1]]}}
 const viewer={mesh:source,model:cad,standard:'custom',history:[1,2],camera:()=>({zoom:3}),
  restoreCamera:c=>events.push(c.zoom),setView:()=>events.push('iso'),setMesh(m){this.mesh=m},
  setModel(m){this.model=m},setPath:noop,highlight:noop,onOrbit:()=>events.push('free')}
 const ctx=vm.createContext({
  desktopIcons:{},ribbonPage:"design",viewer,source,cad,events,console,
  document:{getElementById:get,querySelectorAll:()=>[],querySelector:get,body:{dataset:{}}},
  System9:{value:{notice:0}},Issues9:{add:t=>events.push(t)},Manager9:{clear:noop,
   snapshotResult:()=>({id:'stock',saved:true}),finished:s=>events.push(s)},
  Draft13:{get:noop},HistoryTools:{blocked:()=>false},Ribbon9:{custom:()=>false},Audit:{label:()=>''},
  Jobs:{open:()=>events.push('jobs')},Machining:{examine:()=>events.push('dfm')},
  syncDesktop:noop,queueMicrotask:noop,cancelAnimationFrame:noop,setTimeout:noop,clearTimeout:noop,tools:noop,tree:noop,
  async fetch(url,options){
   const payload=JSON.parse(options.body)
   calls.push([url,payload])
   const reply=handler?await handler(url,aligned,payload):{mesh:aligned}
   return {ok:true,json:async()=>reply}
  }
 })
 ctx.window=ctx
 const run=js=>vm.runInContext(js,ctx)
 run(src('workbench'));run(src('autocam36'));run(src('complex37'));run(src('app').split("$('project').onclick=")[0])
 run(`
  project={model:cad,name:'Parça',setups:{},cam:{...baseCam,op:'profile'}}
  view=viewer;mesh=source
  resetTool=()=>{};editForm=()=>{};tools=()=>{};tree=()=>{}
  camForm=()=>{};const builtIn=calculate;calculate=()=>Complex37.active()?builtIn():api('cam',{model:model(),cam:camWork})
  $('viewName').textContent='Serbest'
 `)
 return {run,ctx,get,calls,events,source,cad,viewer,aligned}
}
test('CAM tab aligns just the viewer. Operations, jobs and CAM exports use G54, CAD exports keep the original model',async()=>{
 const {run,viewer,source,cad,aligned,calls,get,events}=setup()
 const original=JSON.stringify(cad)
 await run("command('cam')")
 assert.equal(run('mode'),'cam')
 assert.equal(run('mesh'),source);assert.equal(viewer.mesh,aligned);assert.equal(viewer.model,aligned.camModel)
 assert.equal(run('holes()[0].x'),3)
 assert.equal(viewer.standard,null)
 assert.match(get('left').innerHTML,/Otomatik yerleşim/)
 assert.match(get('left').innerHTML,/55 \/ 30 \/ 25/)
 assert.deepEqual(calls.map(([key])=>key),['autocam','cam'])
 for(const [key,fmt] of [['audit'],['dfm'],['jobs'],['export','path'],['export','step'],['export','fcstd'],['export','dxf'],['mesh']]){
  await run("api('"+key+"',{model:model(),fmt:'"+fmt+"'})")
 }
 assert.deepEqual(calls.map(([,data])=>!!data.autoCam),[false,true,true,true,true,true,false,false,false,false])
 await run("command('op-drill')")
 assert.equal(run('camWork.tool'),4)
 assert.equal(calls.filter(([k])=>k==='autocam').length,1)
 assert.equal(run('AutoCam36.snapshot().camera26.zoom'),3)
 await run("command('design')")
 assert.equal(run('mode'),'design');assert.equal(viewer.mesh,source);assert.equal(viewer.model,cad)
 assert.equal(JSON.stringify(cad),original);assert.equal(viewer.standard,'custom')
 assert.deepEqual(viewer.history,[1,2]);assert.deepEqual(events,['iso',3,'free',true])
 assert.equal(run('canCam()'),false);assert.equal(run('waiting'),false)
 assert.equal(run('AutoCam36.surface()'),undefined)
})
test('Preview-only placement cannot calculate a path or retain a previous NC draft',async()=>{
 const {run,get,calls}=setup((url,mesh)=>({mesh:{...mesh,camPlacement:{...mesh.camPlacement,previewOnly:true},camModel:null}}))
 run("plan={gcode:'stale'}")
 await run("command('cam')")
 assert.equal(run('plan'),null);assert.equal(run('mode'),'cam');assert.equal(run('canCam()'),false)
 assert.match(get('right').innerHTML,/Yerleşim önizlemesi/)
 assert.doesNotMatch(get('tools').innerHTML,/G-code/)
 for(const key of ['calc','jobs','audit','stock8','op-profile','exp-path','nc'])await run("command('"+key+"')")
 await assert.rejects(run("api('cam',{model:model()})"),/önizleme/)
 assert.equal(calls.length,1)
 await run("command('design')")
 assert.equal(run('mode'),'design')
})
test('An error, invalid response or stale project cannot replace the active CAD document',async()=>{
 for(const handler of [()=>{throw Error('Geometri hatası')},()=>({mesh:{}})]){
  const {run,viewer,source,get}=setup(handler)
  await run("command('cam')")
  assert.equal(run('mode'),'design');assert.equal(viewer.mesh,source)
  assert.equal(run('waiting'),false);assert.equal(get('busy').hidden,true)
  assert.ok(get('notice').textContent)
 }
 let finish
 const {run,source,viewer,aligned,calls}=setup(()=>new Promise(r=>{finish=r}))
 const started=run("command('cam')")
 await run("command('cam')")
 assert.equal(calls.length,1)
 run("project={...project,name:'Yeni'}")
 finish({mesh:aligned});await started
 assert.equal(run('mode'),'design');assert.equal(viewer.mesh,source)
})
test('Existing centered workpieces keep direct CAM and assembly blocks placement',async()=>{
 const {run,calls,source,aligned}=setup()
 source.camModel=aligned.camModel
 await run("command('cam')")
 assert.equal(run('mode'),'cam')
 assert.equal(calls.length,1);assert.equal(calls[0][0],'cam');assert.equal(calls[0][1].autoCam,undefined)
 run("mode='assembly';mesh={};project.model={components:[]}")
 await run("command('cam')")
 assert.equal(calls.length,1)
})
test('Production shortcuts share the placement and open the requested panel without a second calculation',async()=>{
 for(const key of ['jobs','dfm']){
  const {run,events,calls}=setup()
  await run("command('"+key+"')")
  assert.equal(run('mode'),'cam')
  assert.deepEqual(events,['iso',key])
  assert.equal(calls.length,1)
 }
})

test('The origin badge stays opposite a rapid move and disappears during cutting',async()=>{
 const {run,viewer}=setup()
 await run("command('cam')")
 const labels=[]
 const draw=new Proxy({fillText:(name,x)=>labels.push([name,x])},{get:(o,k)=>o[k]||noop})
 Object.assign(viewer,{eye:[0,0,1],W:500,H:300,project:p=>[240+p[0],140],moves:[[0,0,5],[10,0,5]]})
 const mark=run('AutoCam36.mark')
 mark(draw,viewer)
 viewer.moves[1][0]=-10;mark(draw,viewer)
 viewer.frac=0;mark(draw,viewer)
 assert.deepEqual(labels,[['G54',-29],['G54',27]])
})

function complexReply(url,mesh,body){
 if(url==='autocam')return {mesh:{...mesh,camModel:null,camPlacement:{...mesh.camPlacement,
  complexOps:['surface37','rough37'],direction:body.direction37}}}
 return {moves:[[0,0,5,'rapid'],[0,0,-3,'plunge']],passes:2,length:30,seconds:10,
  geometryCheck:{segments:1},warnings:['Deneme'],gcode:'(DRAFT)'}
}
test('A complex CAM setup runs on entry, switches operation, changes direction and leaves CAD clean',async()=>{
 const {run,get,calls,viewer,source}=setup(complexReply)
 await run("command('cam')")
 assert.equal(run('mode'),'cam')
 assert.equal(calls[0][1].complexCam,true)
 assert.equal(calls[1][1].cam.op,'surface37')
 assert.ok(calls[1][1].autoCam)
 assert.match(get('left').innerHTML,/3B yüzey finişi/)
 assert.match(get('right').innerHTML,/Küre uçlu freze/)
 assert.match(get('summary37').innerHTML,/Geometri denetlendi/)
 assert.equal(run('outputSetup().op'),'surface37')
 await run("command('mill-rough37')")
 assert.equal(run('outputSetup().op'),'rough37')
 assert.equal(calls[2][1].cam.allowance,.25)
 await run("AutoCam36.orient37('+x')")
 assert.equal(calls.at(-1)[1].direction37,'+x')
 assert.equal(run('project.complex37.direction'),'+x')
 assert.equal(run('project.cam.op'),'profile')
 assert.equal(run('Complex37.properties(project).complex37.setups.rough37.op'),'rough37')
 assert.equal(run("AutoCam36.request('export',{model:model(),fmt:'step'}).autoCam"),undefined)
 assert.equal(run("AutoCam36.request('export',{model:model(),fmt:'path'}).direction37"),'+x')
 get('mach').oninput()
 assert.equal(run('plan'),null)
 await run("command('design')")
 assert.equal(viewer.mesh,source)
 assert.equal(run('Complex37.active()'),false)
})
test('No complex NC remains after failure and inactive jobs cannot publish stale data',async()=>{
 let finish
 const {run,get,calls}=setup((url,m,body)=>{
  if(url==='cam'&&body.cam.op==='rough37')return new Promise(resolve=>{finish=resolve})
  if(url==='cam')throw Error('Uygun kesim yok')
  return complexReply(url,m,body)
 })
 await run("command('cam')")
 assert.equal(run('plan'),null)
 assert.equal(get('formerr').textContent,'Uygun kesim yok')
 const pending=run("command('mill-rough37')")
 await run("command('design')")
 finish(complexReply('cam'))
 await pending
 assert.equal(run('plan'),null)
 assert.equal(run('mode'),'design')
 assert.equal(calls.length,3)
})
