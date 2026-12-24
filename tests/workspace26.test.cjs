const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const read=name=>fs.readFileSync(path.join(__dirname,'../ui/',name+'.js'),'utf8')
function setup(){
 const nodes={},messages=[],dialogs=[]
 const make=()=>({dataset:{},hidden:true,textContent:'',querySelector:()=>null,append(){},setAttribute(){},showModal(){this.open=true},close(){this.open=false},remove(){this.removed=true}})
 const ctx=vm.createContext({
  document:{addEventListener(){},body:{append:d=>dialogs.push(d)},createElement:make},addEventListener(){},
  crypto:require('node:crypto').webcrypto,clearTimeout,setTimeout,Blob,examples:[],
  waiting:false,draft:null,edgeTool:null,mode:'design',componentSession:null,dirty:true,
  project:{version:8,name:'Pim',model:{width:6}},historyBack:[{name:'Pim',model:{width:4}}],historyNext:[],
  selected:'hole',ribbonPage:'sketch',viewName:'top',view:{state:{yaw:2},history:[{yaw:0}],camera(){return this.state},restoreCamera(c){this.state=c}},
  labelView:k=>ctx.viewName=k,model:()=>ctx.project.model,btn:k=>k,esc:String,I:()=>'',clone:structuredClone,cleanName:s=>s,
  $:k=>k==='empty9'?null:(nodes[k]??=make()),q:()=>({focus(){}}),partCam:()=>({}),newId:()=> 'p1',
  busy(){},pause(){},render(){},msg:m=>messages.push(m),errorText:e=>e.message,api:async()=>({items:[]}),
  HistoryTools:{rolling:()=>false},Source26:{accept:'.eksen'},Drawing:{open(){ctx.drawn=ctx.project}},
  apply:async(p,id,fit,how,propagate,loaded)=>{
   if(ctx.fail)throw Error('Katı oluşturulamadı')
   ctx.loaded=loaded;ctx.project=structuredClone(p)
   ctx.selected=id;ctx.historyBack=[];ctx.historyNext=[];ctx.dirty=false
   ctx.view.state={yaw:1};ctx.viewName='iso';ctx.ribbonPage='design'
   ctx.mode=p.model.components?'assembly':'design'
   return true
  }
 })
 ctx.window=ctx
 const work=read('workbench')
 vm.runInContext(work.slice(work.indexOf('function makeComponent('),work.indexOf('async function editComponent(')),ctx)
 vm.runInContext(read('documents'),ctx)
 vm.runInContext(read('workspace26'),ctx)
 ctx.Documents.init()
 return {ctx,docs:ctx.Documents,nav:ctx.Workspace26,messages,dialogs}
}
test('A new assembly owns a fixed copy and part navigation restores history, camera, selection and ribbon',async()=>{
 const {ctx,nav,docs}=setup()
 const id=docs.tabId()
 await nav.go('assembly')
 const asm=docs.tabId()
 assert.notEqual(asm,id)
 assert.equal(ctx.project.model.components[0].fixed,true)
 assert.equal(ctx.historyBack.length,0)
 ctx.project.model.components[0].model.width=8
 ctx.ribbonPage='relations26'
 ctx.view.state={yaw:7}
 ctx.view.history.push({yaw:6})
 await nav.go('part')
 assert.equal(docs.tabId(),id)
 assert.equal(ctx.project.model.width,6)
 assert.equal(ctx.dirty,true)
 assert.equal(ctx.historyBack[0].model.width,4)
 assert.equal(ctx.selected,'hole')
 assert.equal(ctx.ribbonPage,'sketch')
 assert.equal(ctx.viewName,'top')
 assert.equal(ctx.view.state.yaw,2)
 assert.equal(ctx.view.history.length,1)
 await nav.go('assembly')
 assert.equal(docs.tabId(),asm)
 assert.equal(ctx.project.model.components[0].model.width,8)
 assert.equal(ctx.ribbonPage,'relations26')
 assert.equal(ctx.view.state.yaw,7)
 assert.equal(ctx.view.history[0].yaw,6)
 assert.equal(docs.workspaces26().length,2)
})
test('The drawing source is the active model, without a duplicate tab or an automatic solid',async()=>{
 const {ctx,nav,docs,dialogs}=setup()
 await nav.go('drawing')
 assert.equal(ctx.drawn,ctx.project)
 assert.equal(docs.workspaces26().length,1)
 ctx.project.model={sketchOnly:true}
 await nav.go('assembly')
 assert.match(dialogs[0].innerHTML,/İlk parçayı seç/)
 dialogs[0].oncancel({preventDefault(){}})
 assert.equal(dialogs[0].removed,true)
 await nav.go('drawing')
 assert.match(dialogs[1].innerHTML,/Modeli seç/)
 assert.equal(docs.workspaces26().length,1)
 assert.deepEqual(ctx.project.model,{sketchOnly:true})
})
test('Failed builds and unfinished forms leave the previous part untouched',async()=>{
 const {ctx,docs,nav,messages}=setup()
 const before=ctx.project,id=docs.tabId()
 ctx.$('editor').dataset.changed='1'
 await nav.go('assembly')
 assert.match(messages.at(-1),/uygula/i)
 delete ctx.$('editor').dataset.changed
 ctx.fail=true
 assert.equal(await nav.go('assembly'),false)
 assert.equal(ctx.project,before)
 assert.equal(docs.tabId(),id)
 assert.equal(ctx.historyBack.length,1)
 assert.equal(docs.workspaces26().length,1)
 assert.equal(ctx.dirty,true)
 assert.match(messages.at(-1),/Katı/)
})
test('An open part chooser closes its own panel before drawing and never resets a pending form',async()=>{
 const {ctx,nav}=setup()
 let closed=false
 ctx.InlineTools={active:()=>!closed,handle:a=>{if(a==='close')closed=true}}
 await nav.go('drawing')
 assert.equal(closed,false)
 assert.equal(ctx.drawn,undefined)
 ctx.q=()=>null
 await nav.go('drawing')
 assert.equal(closed,true)
 assert.equal(ctx.drawn,ctx.project)
})
test('The last used assembly is reused even with other documents open',async()=>{
 const {ctx,docs,nav}=setup()
 await nav.go('assembly')
 const a=docs.tabId()
 await docs.newPart({name:'Montaj B',model:{components:[{fixed:true}]}})
 const b=docs.tabId()
 await nav.go('part')
 await nav.go('assembly')
 assert.equal(docs.tabId(),b)
 await docs.activate26(a)
 await nav.go('part')
 await nav.go('assembly')
 assert.equal(docs.tabId(),a)
 assert.equal(docs.workspaces26().length,3)
 assert.equal(ctx.mode,'assembly')
})
test('Cancelling a source change reopens the original drawing',()=>{
 const {ctx,nav,dialogs}=setup()
 nav.choose('drawing',true)
 assert.match(dialogs[0].innerHTML,/Açık belgeler/)
 dialogs[0].oncancel({preventDefault(){}})
 assert.equal(ctx.drawn,ctx.project)
})
