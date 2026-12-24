const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
class Node extends EventTarget{
 constructor(){
  super()
  Object.assign(this,{style:{},dataset:{},children:[],isConnected:true,offsetWidth:330,offsetHeight:41,offsetTop:0})
 }
 append(el){this.children.push(el)}
 remove(){this.isConnected=false}
 setAttribute(key,value){this[key]=value}
 click(){if(!this.disabled)this.onclick?.()}
}
function start(){
 const document=new Node(),view=new Node(),stage=Object.assign(new Node(),{clientWidth:780,clientHeight:500})
 const nodes={view,stage,viewTools:new Node(),viewName:new Node(),modal:{}}
 const calls=[],parts=['A','B','C'].map(id=>({id})),model={components:parts,hiddenParts:['C']}
 document.createElement=()=>new Node()
 document.querySelector=()=>null
 const ctx=vm.createContext({
  document,AbortController,Event,mode:'assembly',waiting:false,model:()=>model,components:()=>parts,project:{model},
  activeTool:null,spread:0,view:{invalidate(){},faceNormal:r=>calls.push(r),faceAt:()=>({featureId:'A',source:1})},
  mesh:{planes:[{face:1,component:'A',normal:[1,0,0]}]},select:id=>{ctx.Mate26.clear();ctx.selected=id},
  Groups7:{constrained:()=>false,visibility:(hidden,id)=>calls.push([Array.from(hidden),id])},$:id=>nodes[id],I:k=>'<i>'+k+'</i>',
  ResizeObserver:class{constructor(fn){ctx.resize=fn}observe(){}disconnect(){}},
  MutationObserver:class{constructor(fn){ctx.sync=fn}observe(){}disconnect(){ctx.sync=null}}
 })
 ctx.window=ctx
 for(const file of ['ghost26.js','matePopup26.js','mate26.js']){
  vm.runInContext(fs.readFileSync(path.join(__dirname,'..','ui',file),'utf8'),ctx)
 }
 const bar=()=>stage.children.at(-1)
 const button=action=>bar().children.find(b=>b.dataset.popup26===action)
 const pick=()=>ctx.Mate26.pick(ctx.view,[770,494],{})
 return {ctx,nodes,model,button,bar,pick,calls}
}
// Coordinates from the 931 px wide desktop layout, translated into stage space.
function plates(){
 const setup=start(),{ctx,nodes}=setup
 Object.assign(nodes.stage,{clientWidth:519,clientHeight:771})
 nodes.docTabs={offsetTop:771,offsetHeight:30}
 nodes.corner={offsetTop:49,offsetHeight:38}
 ctx.view.tris=[plate('A',195,167,386,295),plate('B',164,335,355,464)]
 ctx.view.project=([x,y,z])=>[x*2,y*2,z]
 return setup
}
function plate(id,l,t,r,b){
 return {id,pts:[[l/2,t/2,0],[r/2,t/2,0],[r/2,b/2,0]]}
}
test('A wide selection toolbar clears both projected components, the corner and the document tabs',()=>{
 const {ctx,bar}=plates()
 for(const [id,pt] of [['A',[289,218]],['B',[257,389]]]){
  ctx.MatePopup26.pre({component:id,face:4},pt)
  bar().offsetWidth=474
  ctx.resize()
  const x=parseInt(bar().style.left),y=parseInt(bar().style.top)
  assert.ok(x>=8&&x+474<=519-8)
  assert.ok(y>=95&&y+41<=771-8)
  if(id==='A')assert.ok(y+41<167)
  else assert.ok(y>464)
 }
})
test('A preview moving a component beneath the shortcuts relocates them, with no jump for status alone',()=>{
 const {ctx,bar}=plates()
 const commit={disabled:true},status={textContent:'Önizleme',dataset:{}}
 const form={isConnected:true,elements:{},querySelector:k=>({'#mateCommit26':commit,'#mateStatus26':status}[k]),querySelectorAll:()=>[]}
 ctx.MatePopup26.pair({a:{},b:{},form,pickPt:[289,218]})
 const initial=bar().style.top
 ctx.sync()
 assert.equal(bar().style.top,initial)
 ctx.view.tris=[plate('A',195,100,386,295),plate('B',164,335,355,464)]
 commit.disabled=false
 ctx.sync()
 assert.ok(parseInt(bar().style.top)>464)
})
test('If zoom fills the stage, dock on the opposite edge without obscuring controls or tabs',()=>{
 const {ctx,nodes,bar}=plates()
 ctx.view.tris=[plate('A',-200,-200,1200,900)]
 nodes.stage.clientHeight=500
 nodes.docTabs.offsetTop=470
 nodes.notice={offsetTop:58,offsetHeight:46}
 for(const [y,top] of [[134,421],[433,112]]){
  ctx.MatePopup26.pre({component:'A',face:4},[270,y])
  assert.equal(parseInt(bar().style.top),top)
 }
})
test('Canvas pick places shortcuts in bounds. Visibility preserves previously hidden parts and ghosting is temporary',()=>{
 const {ctx,bar,pick,button,model,calls}=start()
 assert.equal(pick(),true)
 assert.equal(bar().style.left,'442px')
 assert.equal(bar().style.top,'439px')
 assert.equal(button('mate-new26').dataset.do,'mate-new26')
 button('ghost').click()
 assert.equal(ctx.Ghost26.has('A'),true)
 assert.equal(ctx.Ghost26.has('B'),false)
 assert.equal(button('ghost')['aria-pressed'],'true')
 ctx.Ghost26.clear()
 assert.equal(button('ghost')['aria-pressed'],'false')
 button('hide').click()
 button('only').click()
 assert.deepEqual(calls,[[['C','A'],'A'],[['B','C'],'A']])
 assert.deepEqual(model.hiddenParts,['C'])
 button('normal').click()
 assert.equal(calls.at(-1),ctx.mesh.planes[0])
 assert.equal(bar().isConnected,false)
})
test('No invalid mate or hide shortcuts on a lone non-planar component. Navigation closes only the floating UI',()=>{
 const {ctx,bar,pick,button,nodes,model}=start()
 ctx.mesh.planes=[]
 model.hiddenParts=['B','C']
 pick()
 assert.ok(button('asm-showall'))
 assert.ok(button('ghost'))
 for(const action of ['mate-new26','hide','only','normal'])assert.equal(button(action),undefined)
 button('ghost').click()
 nodes.view.dispatchEvent(new Event('wheel'))
 assert.equal(bar().isConnected,false)
 assert.equal(ctx.Ghost26.has('A'),true)
 assert.equal(ctx.selected,'A')
 nodes.editor=new Node()
 pick()
 nodes.editor.dispatchEvent(new Event('input'))
 assert.equal(bar().isConnected,false)
})
test('Two valid plain clicks expose both faces in the popup while the last component stays editable',()=>{
 const {ctx,bar,button,nodes,pick}=start()
 nodes.editor=new Node()
 ctx.mesh.planes.push({face:2,component:'B',normal:[-1,0,0]})
 pick()
 const first=bar()
 assert.doesNotMatch(button('mate-new26').innerHTML,/2 yüz/)
 ctx.view.faceAt=()=>({featureId:'B',source:2})
 pick()
 assert.equal(first.isConnected,false)
 assert.equal(bar()['aria-label'],'İki yüz seçildi')
 assert.match(button('mate-new26').innerHTML,/2 yüz/)
 assert.equal(button('mate-new26').dataset.do,'mate-new26')
 assert.equal(ctx.selected,'B')
 assert.equal(ctx.view.mateMarks26.size,2)
 assert.equal(ctx.Mate26.active(),false)
 nodes.editor.dispatchEvent(new Event('input'))
 assert.equal(bar().isConnected,false)
 assert.equal(ctx.view.mateMarks26,null)
})
test('The popup mirrors the editor and delegates confirmation, validation, orientation and cancel',()=>{
 const {ctx,bar,button,calls}=start()
 const action=key=>({title:key,click:()=>calls.push(key)})
 const commit={...action('ok'),disabled:true},status={textContent:'Çözülüyor',dataset:{}}
 const choices=['mode-coincident','mode-angle'].map(m26=>({...action(m26),dataset:{m26},
  querySelector:()=>({outerHTML:'<svg/>'}),classList:{contains:()=>m26==='mode-coincident'}}))
 const controls={'#mateCommit26':commit,'#mateStatus26':status,'[data-m26="flip"]':action('flip'),'[data-m26="cancel"]':action('cancel')}
 const form={isConnected:true,querySelector:name=>controls[name],querySelectorAll:()=>choices,
  elements:{quantity:{focus:()=>calls.push('focus'),select:()=>calls.push('select')}}}
 const session={a:{},b:{},form,pickPt:[20,24]}
 ctx.MatePopup26.pair(session)
 assert.equal(button('mode-coincident')['aria-pressed'],'true')
 assert.equal(button('mode-cylinder'),undefined)
 button('apply').click()
 assert.deepEqual(calls,[])
 button('mode-angle').click()
 button('flip').click()
 commit.disabled=false
 status.dataset.state='warning'
 ctx.sync()
 assert.equal(button('apply').dataset.state,'warning')
 button('apply').click()
 button('cancel').click()
 assert.deepEqual(calls,['mode-angle','focus','select','flip','ok','cancel'])
 ctx.MatePopup26.pair({...session,b:null})
 assert.equal(ctx.sync,null)
 assert.equal(bar().isConnected,false)
})

test('Face menu offers fix only on an independent component with no active mate',()=>{
 const {ctx,pick,button,model}=start()
 pick()
 assert.equal(button('asm-fixed').title,'Sabitle')
 model.components[0].fixed=true
 pick()
 assert.equal(button('asm-fixed').title,'Sabitlemeyi kaldır')
 model.components[0].mate={mode:'set'}
 pick()
 assert.equal(button('asm-fixed'),undefined)
 model.components[0].mate.suppressed=true
 pick()
 assert.equal(button('asm-fixed').title,'Sabitlemeyi kaldır')
 model.components[0].fixed=false
 pick()
 assert.equal(button('asm-fixed').title,'Sabitle')
 delete model.components[0].mate
 ctx.Groups7.owner=()=>({rigid:true})
 pick()
 assert.equal(button('asm-fixed'),undefined)
})
