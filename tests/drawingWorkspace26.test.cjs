const test=require('node:test'),assert=require('node:assert/strict')
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path')
const code=fs.readFileSync(path.join(__dirname,'../ui/drawing.js'),'utf8')
const nextFrame=()=>new Promise(resolve=>setImmediate(resolve))

// Exercise the real open, edit, render, export and leave handlers without a desktop.
function start(){
 const events=[],dialogs=[],downloads=[],listeners={},printJobs=[]
 function element(){
  const listeners={},nodes={}
  return {
   dataset:{},style:{},classList:{add(){},remove(){},toggle(){}},clientWidth:980,clientHeight:690,
   children:[],append(node){this.children.push(node)},checkValidity:()=>true,
   querySelector(s){return nodes[s]??=element()},querySelectorAll:()=>[],contains:()=>false,
   setAttribute(k,v){this[k]=v},scrollIntoView(){},focus(){},select(){this.selected=true},matches(){return false},
   addEventListener(k,fn){listeners[k]=fn},emit(k,e={}){listeners[k]?.({preventDefault(){},stopPropagation(){},...e})},
   showModal(){this.open=true},close(){this.open=false;this.emit('close')},remove(){this.removed=true},
   getBoundingClientRect(){return {left:0,top:0,width:parseFloat(this.style.width)||980,height:parseFloat(this.style.height)||690}}
  }
 }
 const drawingView={bounds:[0,0,20,10],visible:'M0 0L20 10',anchors:[[0,0],[20,10]],centers:[],arcs:[]}
 const ctx=vm.createContext({
  project:{name:'Plaka <1>',model:{}},historyBack:[],historyNext:[],syncDesktop(){},dirty:false,model:()=>ctx.project.model,clone:structuredClone,
  nameBar:()=>events.push('dirty'),I:()=>'',esc:s=>String(s).replaceAll('<','&lt;'),errorText:e=>e.message,
  System9:{value:{template:'A4',projection:'1'}},Documents:{effective:()=>({})},
  api:async()=>({front:drawingView,top:drawingView,right:drawingView,iso:drawingView}),
  command:a=>events.push(a),Blob,download:(blob,name)=>downloads.push({blob,name}),
  Workspace26:{header:id=>'<div class="workspaceTabs26">'+id+'</div>',
   sync:()=>events.push('sync'),go:id=>events.push(id),choose:(id,force)=>events.push([id,force])},
  document:{createElement:element,head:element(),body:{...element(),append:node=>(node.className==='ed-print'?printJobs:dialogs).push(node)}},
  ResizeObserver:class{observe(){}disconnect(){}},addEventListener(k,fn){listeners[k]=fn},removeEventListener(k){delete listeners[k]},
  print(){events.push('print');listeners.afterprint()}
 })
 ctx.window=ctx
 vm.runInContext(code,ctx)
 const active=()=>dialogs.at(-1)
 const click=(id,tab=false)=>active().emit('click',{target:{closest:s=>{
  if(tab)return {dataset:{space26:id}}
  return s==='button[data-d]'?{dataset:{d:id}}:null
 }}})
 const change=(name,value)=>active().querySelector('.ed-opts').emit('change',{target:{name,value,type:'text',checkValidity:()=>true}})
 const key=key=>active().emit('keydown',{key,target:active(),ctrlKey:true})
 return {ctx,dialogs,events,downloads,active,click,change,key,printJobs,listeners}
}

test('Inspecting a part or zooming leaves the source and default sheet untouched',async()=>{
 const {ctx,dialogs,events,active,click}=start()
 const part=ctx.project
 ctx.Drawing.open();ctx.Drawing.open()
 assert.equal(dialogs.length,1)
 assert.match(active().innerHTML,/workspaceTabs26.*drawing/)
 assert.match(active().innerHTML,/Plaka &lt;1>/)
 await nextFrame()
 assert.match(active().querySelector('.ed-page').innerHTML,/data-view="front"/)
 click('panel')
 assert.equal(active().querySelector('.ed-opts').hidden,true)
 click('open-title')
 assert.equal(active().querySelector('.ed-opts').hidden,false)
 click('in')
 assert.equal(active().querySelector('.edZoom span').textContent,'130%')
 click('drawing',true)
 assert.equal(ctx.Drawing.active(),true)
 active().emit('cancel')
 assert.equal(ctx.Drawing.active(),false)
 assert.equal(active().removed,true)
 assert.equal(ctx.project,part)
 assert.equal(part.drawings,undefined)
 assert.equal(ctx.dirty,false)
 assert.deepEqual(events,['sync'])
})

test('Changing workspaces commits sheet edits once and restores the active sheet on return',async()=>{
 const {ctx,events,active,click,change}=start()
 ctx.project.model={components:[]}
 ctx.Drawing.open()
 assert.match(active().innerHTML,/<small>Montaj<\/small>/)
 change('name','Parça listesi');click('copy');change('name','Kesit')
 click('undo');click('redo')
 click('part',true)
 assert.deepEqual(events,['dirty','sync','part'])
 assert.equal(ctx.project.drawings.active,1)
 assert.equal(ctx.project.drawings.sheets[0].name,'Parça listesi')
 assert.equal(ctx.project.drawings.sheets[1].name,'Kesit')
 ctx.Drawing.open()
 await nextFrame()
 assert.match(active().querySelector('.ed-message').textContent,/Kesit/)
 click('close')
 assert.deepEqual(events,['dirty','sync','part','sync'])
})

test('Changing the source commits before the picker opens, even during projection',async()=>{
 const {ctx,events,active,click,change}=start()
 let finish
 ctx.api=()=>new Promise(resolve=>{finish=resolve})
 ctx.Drawing.open()
 change('name','Açınım')
 const old=active()
 click('source')
 assert.deepEqual(events,['dirty','sync',['drawing',true]])
 assert.equal(ctx.project.drawings.sheets[0].name,'Açınım')
 assert.equal(ctx.Drawing.active(),false)
 ctx.project={name:'Yeni',model:{},drawings:{sheets:[{layout:'blank'}]}}
 ctx.Drawing.open()
 finish({})
 await nextFrame()
 assert.equal(old.querySelector('.ed-page').innerHTML,undefined)
 assert.match(active().querySelector('.ed-page').innerHTML,/Yeni/)
 assert.equal(ctx.Drawing.leave(),true)
})

test('Explicit apply, SVG and Ctrl+S use the current sheet without leaving drawing',async()=>{
 const {ctx,events,downloads,click,change,key}=start()
 ctx.Drawing.open()
 click('save')
 assert.equal(ctx.project.drawings.sheets.length,1)
 change('name','A-002')
 await nextFrame()
 click('svg')
 assert.equal(downloads[0].name,'-pafta-1.svg')
 assert.match(await downloads[0].blob.text(),/<svg /)
 key('s')
 assert.deepEqual(events,['dirty','dirty','save'])
 assert.equal(ctx.project.drawings.sheets[0].name,'A-002')
 assert.equal(ctx.Drawing.active(),true)
 click('assembly',true)
 assert.equal(events.at(-1),'assembly')
})

test('Quick annotation tools enter selection mode, then Escape cancels only that tool',async()=>{
 const {ctx,active,click}=start()
 ctx.Drawing.open()
 const opts=active().querySelector('.ed-opts')
 Object.assign(opts.querySelector('[name=tool]'),{name:'tool',tagName:'SELECT'})
 click('smart')
 await nextFrame()
 assert.equal(active().querySelector('[data-d=smart]')['aria-pressed'],'true')
 assert.match(active().querySelector('.ed-page').innerHTML,/data-ref="front"/)
 click('text')
 assert.equal(opts.querySelector('[name=note]').selected,true)
 active().emit('cancel')
 assert.equal(ctx.Drawing.active(),true)
 assert.equal(active().querySelector('[data-d=text]')['aria-pressed'],'false')
 active().emit('cancel')
 assert.equal(ctx.Drawing.active(),false)
 assert.equal(ctx.project.drawings,undefined)
})

test('PDF builds all pages, cleans temporary print nodes and retains the active drawing',async()=>{
 const {ctx,click,key,events,printJobs,listeners}=start()
 ctx.Drawing.open()
 click('new')
 let warned=false
 listeners.beforeunload({preventDefault(){warned=true}})
 assert.equal(warned,true)
 key('p')
 await nextFrame()
 assert.deepEqual(events,['print'])
 assert.equal(printJobs[0].children.length,2)
 assert.match(printJobs[0].children[1].innerHTML,/data-view="iso"/)
 assert.equal(printJobs[0].removed,true)
 assert.equal(ctx.Drawing.active(),true)
 ctx.Drawing.leave()
 assert.equal(listeners.beforeunload,undefined)
})

test('A sheet edit records the previous book and prevents stale geometry redo',()=>{
 const {ctx,click,change}=start()
 ctx.historyNext.push({model:{changed:true}})
 ctx.Drawing.open()
 ctx.Drawing.leave()
 assert.equal(ctx.historyBack.length,0)
 assert.equal(ctx.historyNext.length,1)
 ctx.Drawing.open()
 change('name','Montaj A')
 click('save')
 assert.equal(ctx.historyNext.length,0)
 assert.equal(ctx.historyBack.length,1)
 assert.equal(ctx.historyBack[0].drawings,undefined)
 change('name','Montaj B')
 ctx.Drawing.leave()
 assert.equal(ctx.historyBack.length,2)
 assert.equal(ctx.historyBack[1].drawings.sheets[0].name,'Montaj A')
 assert.equal(ctx.project.drawings.sheets[0].name,'Montaj B')
})

test('42 · orphan blocks SVG/print, rebinds in place and survives reopening with tolerances',async()=>{
 const {ctx,active,click,key,events,downloads}=start()
 const old={tool:'x',view:'front',xy:[70,55],points:[[0,0],[25,10]],note:'Önemli',tol:'pair',up:.05,low:-.05}
 ctx.project.drawings={sheets:[{items:[old]}],active:0}
 ctx.Drawing.open();await nextFrame()
 const panel=active().querySelector('.ed-check32'),page=active().querySelector('.ed-page')
 assert.match(panel.querySelector('div').innerHTML,/relink-0/)
 click('svg');key('p');await nextFrame()
 assert.equal(downloads.length,0);assert.equal(events.includes('print'),false)
 click('relink-0');await nextFrame()
 const pick=async idx=>{page.emit('click',{target:{closest:()=>({dataset:{ref:'front',idx}})}});await nextFrame()}
 await pick(0);click('applyEdit');await nextFrame()
 assert.match(page.innerHTML,/data-ref="front"/)
 await pick(1);click('applyEdit');await nextFrame()
 assert.equal(panel.dataset.warn,'no')
 click('undo');await nextFrame();assert.equal(panel.dataset.warn,'yes')
 click('redo');await nextFrame();assert.equal(panel.dataset.warn,'no')
 click('save')
 const [item]=ctx.project.drawings.sheets[0].items
 assert.deepEqual([...item.points[1]],[20,10])
 assert.deepEqual([...item.xy],old.xy);assert.equal(item.note,'Önemli');assert.equal(item.up,.05)
 click('close');ctx.Drawing.open();await nextFrame()
 click('svg');key('p');await nextFrame()
 assert.equal(downloads.length,1);assert.ok(events.includes('print'))
})
