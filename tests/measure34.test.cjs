const test=require('node:test'), assert=require('node:assert/strict')
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm')
const src=name=>fs.readFileSync(path.join(__dirname,'..','ui',name+'.js'),'utf8')
function setup(){
 const el=()=>({style:{},setAttribute(){},offsetWidth:125,offsetHeight:30})
 const nodes={bottom:{},right:{}}
 const mesh={edgeIds:[2,5,9,11],measure34:{
  edges:[{kind:'line',length:80},{kind:'circle',length:16.12*Math.PI,radius:8.06},null,
   {kind:'arc',radius:3,length:Math.PI*1.5}],
  faces:{5:{kind:'cylinder',radius:8.06},8:{kind:'disk',radius:56},9:{kind:'cylinder',radius:3,partial:true}}
 },planes:[{id:8,normal:[0,0,1]}]}
 const ctx=vm.createContext({mesh,mode:'design',activeTool:'',draft:null,edgeTool:null,waiting:false,
  document:{createElement:el},$:id=>nodes[id],model:()=>({}),Draft13:{get:()=>null},btn:()=>'',esc:x=>x,I:()=>'',render(){},
  validateSelection:()=> 'stock',selected:'stock',msg(){},errorText:String,busy(on){ctx.waiting=on},
  api:async()=>({id:0,source:5,origin:[1,2,3],normal:[0,1,0]}),
  Select9:{kind:()=>'',safe:()=>true,set(k,rows,p){this.selected=rows;ctx.Measure34.selectEdges(ctx.view,rows,p)}}})
 ctx.window=ctx
 for(const name of ['view','measure34','context26','surfaces'])vm.runInContext(src(name),ctx)
 ctx.resetTool=()=>ctx.resetPlane()
 const view=ctx.view=Object.assign(Object.create(ctx.CadView.prototype),{
  mesh,canvas:{id:'view',parentElement:{append(...els){for(const e of els)nodes[e.id]=e}}},
  W:720,H:500,components:new Map(),center:[0,0,0],span:100,offset:[0,0],target:null,
  right:[1,0,0],eye:[0,0,1],up:[0,1,0],scale:4,perspective:true,distance:3,
  invalidate(){},selectedFace:null,section:null,
  edges:[{number:2,poly:[[-40,0,-8],[40,0,8]]}],tris:[]
 })
 return {ctx,mesh,nodes,view,m:ctx.Measure34}
}
test('Edge metadata uses OCCT IDs with gaps. Labels use model lengths and reject incomplete totals',()=>{
 const {mesh,m}=setup()
 assert.equal(m.edgeLabel(mesh,2),'80 mm')
 assert.equal(m.edgeLabel(mesh,5),'Ø16,12 mm · Çevre 50,642 mm')
 assert.equal(m.edgeLabel(mesh,11),'R3 mm · Yay 4,712 mm')
 assert.equal(m.edgeLabel(mesh,9),'')
 assert.equal(m.total(mesh,[2,11]),'Toplam uzunluk · 84,712 mm')
 assert.equal(m.total(mesh,[2,9]),'')
 assert.equal(m.edgeLabel({},2),'')
 assert.equal(m.describe({kind:'cylinder',radius:NaN}),null)
})
test('Ordinary edge click keeps the original ID for finishes and a real anchor through perspective and zoom',()=>{
 const {ctx,nodes,view,m}=setup()
 assert.ok(ctx.Context26.edge(view,[396,252],{}))
 assert.equal(ctx.Select9.selected[0],2)
 m.draw(view)
 assert.match(nodes.measure34.textContent,/Uzunluk +80 mm/)
 assert.equal(parseFloat(nodes.leader34.style.top),250)
 assert.equal(parseFloat(nodes.leader34.style.left),396)
 view.scale=8;m.draw(view)
 assert.ok(Math.abs(parseFloat(nodes.leader34.style.left)-432)<1e-6)
 view.mesh={};m.draw(view);assert.equal(nodes.measure34.hidden,true)
})
test('Normal picks respect hidden edges, explicit sketch commands, seams, assembly and selection guards',()=>{
 const {ctx,view}=setup()
 const pick=()=>ctx.Context26.edge(view,[396,252],{})
 view.edgeVisible=()=>false;assert.equal(pick(),false)
 view.edgeVisible=()=>true
 view.components.set('a',true);assert.equal(pick(),false);view.components.clear()
 vm.runInContext('pendingSketch={}',ctx);assert.equal(pick(),false)
 vm.runInContext('pendingSketch=null',ctx)
 view.edgeAt=()=>9;assert.equal(pick(),false)
 view.edgeAt=()=>2;ctx.Select9.safe=()=>false;assert.equal(pick(),false)
})
test('Side wall shows diameter before tangent resolves and still supports face actions. Replacing/clearing selection removes it',async()=>{
 const {ctx,view,nodes,m}=setup()
 const pending=ctx.onModelFace(0,[1,2,3],'stock',5)
 m.draw(view)
 assert.equal(view.curved34,5)
 assert.match(nodes.measure34.textContent,/Çap +Ø16,12 mm/)
 await pending
 ctx.facePanel(vm.runInContext('getPlane()',ctx))
 assert.match(nodes.right.innerHTML,/Ø16,12 mm/)
 await ctx.onModelFace(8,[1,2,3],'stock',8)
 m.draw(view)
 assert.equal(view.curved34,null)
 assert.equal(view.selectedFace,8)
 assert.match(nodes.measure34.textContent,/Dış çap +Ø112 mm/)
 m.selectFace(view,9,[1,2,3]);assert.match(m.facePanel(),/R3 mm/)
 ctx.resetTool();assert.equal(nodes.measure34.hidden,true);assert.equal(m.facePanel(),'')
})
test('Badge stays inside the viewport and avoids the thickness handle',()=>{
 const {m}=setup(),block={offsetLeft:300,offsetTop:140,offsetWidth:150,offsetHeight:60}
 const p=m.position(280,210,125,30,600,420,[block],100)
 assert.ok(p.left+125<300||p.top>200)
 for(const x of [0,2,450,597,600])for(const y of [0,3,410,420]){
  const q=m.position(x,y,125,30,600,420,[],100)
  assert.ok(q.left>=6&&q.left+125<=594&&q.top>=53&&q.top+30<=320)
 }
})
