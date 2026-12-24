// Real panel lifecycle, document commit and design-mode commands. Browser
// controls and the geometry service are test seams.
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path')
const event={preventDefault(){}}
function session(){
 const nodes={}
 const node=()=>({
  dataset:{},isConnected:true,classList:{remove(){}},before(el){if(el.id)nodes[el.id]=el},
  closest(){return {firstChild:{}}},focus(){},select(){},scrollIntoView(){},
  checkValidity:()=>true,reportValidity:()=>true,addEventListener(){},querySelectorAll:()=>[],
  querySelector(sel){return sel==='#formerr'?nodes.formerr:sel==='.fields'?{insertAdjacentHTML(){}}:nodes.submit}
 })
 const get=id=>nodes[id]??=node()
 const doc={getElementById:id=>id==='editor'||id==='pmStatus9'?nodes[id]:get(id),createElement:node,
  addEventListener(){},querySelectorAll:()=>[],querySelector:()=>null}
 const ctx=vm.createContext({document:doc,structuredClone,queueMicrotask,setTimeout(){},clearTimeout(){},addEventListener(){},
  Area9:{cancel(){}},Select9:{clear(){}},Issues9:{add(){}},System9:{value:{notice:3300}},
  Ribbon9:{custom:()=>false},APIcalls:0})
 ctx.window=ctx
 const run=s=>vm.runInContext(s,ctx)
 for(const name of ['desktop','workbench','surfaces','historytools','draft13','sketchLinks','manager9','sketchFeature','app']){
  run(fs.readFileSync(path.join(__dirname,'..','ui',name+'.js'),'utf8').replace(/\binit\(\)\s*$/,''))
 }
 const panel=get('right')
 Object.defineProperty(panel,'innerHTML',{set(html){
  if(nodes.editor)nodes.editor.isConnected=false
  for(const key of ['editor','pmStatus9','pmCancel9','formerr'])delete nodes[key]
  panel.html=html
  if(!html.includes('id="editor"'))return
  const form=nodes.editor=node()
  form.elements=[]
  form.elements.namedItem=k=>form.elements.find(e=>e.name===k)
  for(const [name,value] of Object.entries({length:10,z:0,end:'blind',direction:'in',direction9:'1',taper:0,thin:0,reverseLength:3,endOffset:0})){
   if(html.includes('sf-panel')&&!['length','end','direction'].includes(name))continue
   const field=Object.assign(node(),{name,type:typeof value==='number'?'number':'select-one',value,valueAsNumber:value})
   form.elements.push(field)
  }
  if(!html.includes('sf-panel'))nodes.pmStatus9=node()
  nodes.submit=node()
  nodes.formerr=node()
 }})
 run(`
 const plane={id:5,normal:[0,0,1],origin:[0,0,0],u:[1,0,0],v:[0,1,0]}
 const row={id:'@d1',name:'Eskiz 2',spec:{plane,profile:{type:'circle',r:8.06,x:0,y:0}}}
 selected=row.id
 project={name:'Plaka',model:{stock:{type:'rect',w:76,h:32,t:50,r:0},features:[],draftSketches:[row]}}
 mesh={volume:121600,bounds:[[-38,-16,-50],[38,16,0]]}
 view={model:model(),mesh,camera:()=>({}),setPath(){},setModel(m){this.model=m},setMesh(m){this.mesh=m},setFace(){},highlight(){}}
 api=async(url,{model})=>{
  APIcalls++
  const depth=model.operations[0].length
  if(depth>50)throw Error('Kesim çok derin')
  return {model,mesh:{...mesh,volume:121600-204*depth}}
 }
 render=()=>{Manager9.clear();editForm()}
 partCam=()=>({})
 SketchFeature.open(row,'extrude','cut')
 `)
 return {ctx,nodes,run,panel}
}
test('New cut closes on commit and a tree click reopens its edit form only when requested',async()=>{
 const {ctx,nodes,run,panel}=session(),creation=nodes.editor
 await creation.onsubmit(event)
 assert.equal(run('selected'),'@s0')
 assert.equal(run('historyBack.length'),1)
 assert.equal(nodes.editor,undefined)
 assert.match(panel.html,/Uygulandı/)
 assert.match(panel.html,/Kesim/)
 assert.match(panel.html,/119,56 cm³/)
 assert.match(panel.html,/Yeniden düzenle/)
 await run('onModelFace(null)')
 await run("command('revert')")
 assert.equal(nodes.editor,undefined)
 await run("command('node',{dataset:{id:'@s0'}})")
 const edit=nodes.editor
 assert.ok(edit)
 edit.elements.namedItem('length').valueAsNumber=15
 await Promise.all([edit.onsubmit(event),edit.onsubmit(event)])
 assert.equal(ctx.APIcalls,2)
 assert.equal(run('historyBack.length'),2)
 assert.equal(run('model().operations[0].length'),15)
 assert.equal(nodes.editor,undefined)
 assert.match(panel.html,/15 mm/)
 assert.match(panel.html,/118,54 cm³/)
 await edit.onsubmit(event)
 assert.equal(ctx.APIcalls,2)
})
test('Failed cut keeps typed data and Esc or cancel closes without altering the model',async()=>{
 const {nodes,run,panel}=session()
 await nodes.editor.onsubmit(event)
 run("select('@s0')")
 const edit=nodes.editor
 edit.elements.namedItem('length').valueAsNumber=75
 await edit.onsubmit(event)
 assert.equal(nodes.editor,edit)
 assert.equal(nodes.formerr.textContent,'Kesim çok derin')
 assert.equal(edit.elements.namedItem('length').valueAsNumber,75)
 assert.equal(run('model().operations[0].length'),10)
 await run("command('revert')")
 assert.equal(nodes.editor,undefined)
 assert.match(panel.html,/iptal edildi/)
 run("select('@s0')")
 nodes.pmCancel9.onclick()
 assert.equal(nodes.editor,undefined)
 assert.equal(run('historyBack.length'),1)
})
test('New cut validation failure remains editable until a successful retry',async()=>{
 const {nodes,run}=session()
 const f=nodes.editor
 f.elements.namedItem('length').valueAsNumber=75
 await f.onsubmit(event)
 assert.equal(nodes.editor,f)
 assert.equal(nodes.formerr.textContent,'Kesim çok derin')
 assert.equal(run('historyBack.length'),0)
 f.elements.namedItem('length').valueAsNumber=8
 f.oninput()
 await f.onsubmit(event)
 assert.equal(nodes.editor,undefined)
 assert.equal(run('model().operations[0].length'),8)
})

// Use the application apply() and Documents.switchTo() together. Tab
// activation rebuilds the model and changes the project object's identity.
async function tabSession(){
 const state=session(),{ctx,nodes,run,panel}=state
 await nodes.editor.onsubmit(event)
 const get=ctx.document.getElementById
 ctx.document.getElementById=id=>id==='empty9'?null:get(id)
 get('stage').append=()=>{}
 get('viewName').textContent='İzometrik'
 Object.assign(ctx,{crypto:require('node:crypto').webcrypto,Blob})
 run(`
  view.history=[];view.restoreCamera=()=>{};view.setView=()=>{}
  const meshRequest=api
  api=async (url,data)=>url==='documents'?{items:[]}:meshRequest(url,data)
 `)
 run(fs.readFileSync(path.join(__dirname,'..','ui','documents.js'),'utf8'))
 ctx.Documents.init()
 const first=ctx.Documents.tabId()
 const other=run("({...clone(project),name:'İkinci plaka'})")
 state.original=run('JSON.stringify(project)')
 const commits=[]
 // Track every render, including the first one inside apply().
 const observe=run('render')
 ctx.render=()=>{observe();commits.push(panel.html)}
 await ctx.Documents.open26(other)
 const second=ctx.Documents.tabId()
 return {...state,first,second,docs:ctx.Documents,commits}
}

test('Returning to a tab preserves the cut summary without creating an editor or changing undo history',async()=>{
 const {docs,first,second,original,commits,nodes,panel,run}=await tabSession()
 assert.notEqual(first,second)
 assert.ok(nodes.editor)
 commits.length=0
 await docs.command('doc-tab-0')
 assert.equal(docs.tabId(),first)
 assert.ok(commits.length)
 for(const html of commits)assert.match(html,/Uygulandı/)
 assert.equal(nodes.editor,undefined)
 assert.equal(run('historyBack.length'),1)
 assert.equal(run('JSON.stringify(project)'),original)
 assert.match(panel.html,/Kesim/)
 await run("command('node',{dataset:{id:'@s0'}})")
 assert.ok(nodes.editor)
 nodes.editor.elements.namedItem('length').valueAsNumber=15
 await nodes.editor.onsubmit(event)
 await docs.activate26(second)
 assert.ok(nodes.editor)
 await docs.activate26(first)
 assert.equal(nodes.editor,undefined)
 assert.match(panel.html,/15 mm/)
 assert.equal(run('historyBack.length'),2)
 assert.equal(await run("jump('undo')"),true)
 assert.equal(run('model().operations[0].length'),10)
 assert.equal(run('Manager9.showing()'),false)
})

test('Cancelled and explicitly reopened forms keep separate states even for matching feature ids',async()=>{
 const {docs,first,second,nodes,panel,run}=await tabSession()
 run("select('@s0')")
 nodes.pmCancel9.onclick()
 assert.match(panel.html,/iptal edildi/)
 await docs.activate26(first)
 assert.match(panel.html,/Uygulandı/)
 run("select('@s0')")
 await docs.activate26(second)
 assert.match(panel.html,/iptal edildi/)
 await docs.activate26(first)
 assert.ok(nodes.editor)
 assert.equal(run('Manager9.showing()'),false)
})

test('A failed activation keeps the current summary and a reload never inherits a stale one',async()=>{
 const {docs,first,second,run,panel}=await tabSession()
 await docs.activate26(first)
 run("api=async()=>{throw Error('rebuild failed')}")
 await assert.rejects(docs.activate26(second),/rebuild failed/)
 assert.equal(docs.tabId(),first)
 assert.match(panel.html,/Uygulandı/)
 assert.equal(run('Manager9.showing()'),true)
 run('api=meshRequest')
 docs.saved()
 run('dirty=false')
 await docs.command('doc-reload')
 assert.equal(run('Manager9.showing()'),false)
})
