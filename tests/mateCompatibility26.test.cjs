const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const event={preventDefault(){}}
const src=module=>fs.readFileSync(path.join(__dirname,'..','ui',module+'.js'),'utf8')
function scene(){
 const rows=['A','B','C','D'].map(id=>({id,name:id,fixed:false,position:[0,0,0],rotation:[0,0,0],model:{},mate:null}))
 rows[0].mate={mode:'set',target:'B',constraints:[
  {mode:'distance',face:1,targetFace:2,target:'B',offset:10},
  {mode:'parallel',face:3,targetFace:4,target:'C',flip:true},
  {mode:'coincident',face:5,targetFace:6,target:'B'}
 ]}
 const mesh={components:rows.map((c,i)=>({...c,position:[i*20+10,20,30],rotation:[0,0,0]}))}
 const nodes={asmForm:{dataset:{},isConnected:true},partsPaste10:{},modal:{close(){}}}
 const next=(()=>{let n=0;return ()=>'copy'+(++n)})()
 const ctx=vm.createContext({
  mode:'assembly',selected:'A',project:{model:{components:rows}},waiting:false,draft:null,activeTool:null,
  $:id=>nodes[id],q:()=>({}),modal:(title,html)=>ctx.html=html,values:()=>ctx.inputs,
  fields:()=>'',confirmBtn:()=>'',kv:()=>'',btn:()=>'',esc:String,treeNode:(k,i,name,tag)=>tag,
  clone:structuredClone,mesh,newId:next,makeComponent:c=>({...c,id:next(),mate:null}),
  model:()=>ctx.project.model,components:()=>ctx.project.model.components,chosenPart:()=>ctx.components().find(c=>c.id===ctx.selected),
  Select9:{kind:()=>ctx.ids?'node':null,items:()=>ctx.ids,set:(type,items)=>ctx.ids=items},
  cleanName:String,msg:()=>{},errorText:e=>{throw e},showError:x=>ctx.error=x,
  apply:async p=>{ctx.project=p;return true}
 })
 ctx.window=ctx
 for(const module of ['groups7','edit10','assemblytools'])vm.runInContext(src(module),ctx)
 return {ctx,nodes,rows}
}
test('Group import remaps all targets, preserves anchor values and rejects external references',()=>{
 const {ctx,rows}=scene()
 const mate=rows[0].mate
 mate.constraints[0].anchors={face:{center:[1,2,3]}}
 const ids=new Map([['B','BB'],['C','CC']])
 const changed=ctx.Groups7.remap(mate,ids)
 assert.equal(changed.target,'BB')
 assert.equal(changed.constraints.map(r=>r.target).join(','),'BB,CC,BB')
 assert.deepEqual(changed.constraints[0].anchors,mate.constraints[0].anchors)
 assert.equal(mate.constraints[1].target,'C')
 ids.delete('C')
 assert.throws(()=>ctx.Groups7.remap(mate,ids),/dış referans/)
 assert.equal(ctx.Groups7.remap({mode:'rigid',target:'B'},ids).target,'BB')
 assert.match(ctx.Groups7.tree(),/3 ilişki/)
})
test('Removing one of multiple targets retains all unrelated mates and seeds the current pose',()=>{
 const {ctx}=scene()
 const p=structuredClone(ctx.project),c=p.model.components[0]
 assert.equal(ctx.Groups7.beforeDelete(p,'B'),true)
 assert.deepEqual(c.position,[10,20,30])
 assert.equal(c.mate.target,'C')
 assert.equal(c.mate.constraints.length,1)
 assert.equal(c.mate.constraints[0].flip,true)
 assert.equal(ctx.Groups7.beforeDelete(p,'C'),true)
 assert.equal(c.mate,null)
 assert.equal(ctx.chosenPart().mate.constraints.length,3)
})
test('Cut handles a secondary target, clipboard remaps only internal links and supports free copies',async()=>{
 const {ctx,nodes}=scene()
 ctx.selected='C'
 await ctx.Edit10.assembly('cut')
 const source=ctx.components()[0]
 assert.equal(source.mate.constraints.map(r=>r.target).join(','),'B,B')
 ctx.ids=['A','B']
 await ctx.Edit10.assembly('copy')
 await ctx.Edit10.assembly('paste')
 assert.match(ctx.html,/keepMates/)
 ctx.inputs={x:40,y:0,z:0,keepMates:true}
 await nodes.partsPaste10.onsubmit(event)
 const [a,b]=ctx.components().slice(-2)
 assert.equal(a.mate.target,b.id)
 assert.ok(a.mate.constraints.every(r=>r.target===b.id))
 assert.equal(a.position[0],50)
 assert.equal(source.mate.target,'B')
 ctx.inputs.keepMates=false
 await ctx.Edit10.assembly('paste')
 await nodes.partsPaste10.onsubmit(event)
 assert.equal(ctx.components().at(-2).mate,null)
})
test('Copy with mates remaps distinct targets while keeping the relative seed; suppression is reversible',async()=>{
 const {ctx,nodes}=scene()
 ctx.AssemblyTools.command('asm-copy')
 assert.match(ctx.html,/name="ref1"/)
 ctx.inputs={ref0:'D',ref1:'C'}
 await nodes.asmForm.onsubmit(event)
 const copy=ctx.components().at(-1)
 assert.equal(copy.mate.target,'D')
 assert.equal(copy.mate.constraints.map(r=>r.target).join(','),'D,C,D')
 assert.equal(copy.position[0],50)
 const old=structuredClone(ctx.chosenPart().mate)
 await ctx.AssemblyTools.command('asm-suppress')
 assert.equal(ctx.chosenPart().mate.suppressed,true)
 await ctx.AssemblyTools.command('asm-suppress')
 assert.deepEqual(ctx.chosenPart().mate,old)
 ctx.AssemblyTools.command('asm-lock')
 assert.match(ctx.error,/yüz ilişkilerinin/)
 assert.deepEqual(ctx.chosenPart().mate,old)
})
test('Ribbon and both fix commands block active mates. Suppressing, fixing and releasing preserves them',async()=>{
 const {ctx,rows}=scene(),original=structuredClone(rows[0].mate),buttons={}
 Object.assign(ctx,{ribbonPage:'relations26',view:{keepFrame26:()=>()=>{}},
  btn:(id,icon,label,cls,title,off)=>{buttons[id]={label,title,off};return ''},
  document:{createElement:()=>({})}})
 for(const module of ['workspace26','mates'])vm.runInContext(src(module),ctx)
 const paint=()=>{
  ctx.Workspace26.assemblyTools({insertAdjacentHTML(){},querySelectorAll:()=>[],replaceChildren(){}})
  return buttons['asm-fixed']
 }
 assert.equal(paint().off,true)
 assert.match(paint().title,/bastır/)
 const before=ctx.project
 await ctx.AssemblyTools.command('asm-fixed')
 assert.match(ctx.error,/bastır/)
 ctx.error=null
 await ctx.Mates.command('mate-fix')
 assert.match(ctx.error,/bastır/)
 assert.equal(ctx.project,before)
 await ctx.AssemblyTools.command('asm-suppress')
 assert.equal(paint().off,false)
 await ctx.AssemblyTools.command('asm-fixed')
 assert.equal(ctx.chosenPart().fixed,true)
 assert.equal(ctx.chosenPart().mate.suppressed,true)
 assert.deepEqual(ctx.chosenPart().position,ctx.mesh.components[0].position)
 assert.match(paint().label,/kaldır/)
 await ctx.AssemblyTools.command('asm-fixed')
 await ctx.AssemblyTools.command('asm-suppress')
 assert.equal(ctx.chosenPart().fixed,false)
 assert.deepEqual(ctx.chosenPart().mate,original)
 await ctx.Mates.command('mate-free')
 assert.equal(ctx.chosenPart().mate,null)
 assert.equal(paint().off,false)
 ctx.project.model.groups=[{rigid:true,anchor:'B',members:['A','B']}]
 assert.equal(paint().off,true)
 await ctx.AssemblyTools.command('asm-fixed')
 assert.match(ctx.error,/rijit/)
 assert.equal(ctx.chosenPart().fixed,false)
})
test('Simple placement and face mates are distinct controls. An active placement cannot be lost on fix',()=>{
 const {ctx,rows,nodes}=scene()
 const el={fixed:{checked:false},mate:{value:'top'},target:{value:'B'},offset:{valueAsNumber:2},spin:{valueAsNumber:0}}
 rows[0].mate={mode:'top',target:'B',offset:2}
 for(const key of ['left','right','place','relation','free','mateInfo'])nodes[key]={}
 nodes.editor={elements:el}
 Object.assign(ctx,{view:{},Manager9:{bind:(form,build)=>ctx.build=build},qa:()=>[],renderAssemblyTools(){},
  rightTitle:()=>'',I:()=>'',nice:String,btn:id=>'['+id+']',errorBox:''})
 ctx.mesh.clashes=[]
 ctx.Groups7.tree=()=>''
 const work=src('workbench')
 vm.runInContext(work.slice(work.indexOf('const mates='),work.indexOf('function renderAssemblyTools('))+
  work.slice(work.indexOf('function renderAssembly()'),work.indexOf('function endSpread()'))+';renderAssembly()',ctx)
 assert.match(nodes.right.innerHTML,/Basit yerleşim<select name="mate"/)
 assert.match(nodes.right.innerHTML,/\[mate-new26\]/)
 assert.doesNotMatch(nodes.right.innerHTML,/Montaj ilişkisi<select/)
 assert.equal(el.fixed.disabled,true)
 const [kept]=ctx.build()
 assert.equal(kept.model.components[0].mate.mode,'top')
 el.fixed.checked=true
 assert.throws(()=>ctx.build(),/Serbest/)
 el.fixed.checked=false;el.mate.value='free';el.mate.onchange()
 assert.equal(el.fixed.disabled,false)
 el.fixed.checked=true;el.fixed.onchange()
 const [fixed]=ctx.build()
 assert.equal(fixed.model.components[0].fixed,true)
 assert.equal(fixed.model.components[0].mate,null)
 assert.equal(rows[0].mate.mode,'top')
})
test('Constrained motion starts at the solved world pose and preserves links through collision checks',async()=>{
 const {ctx,nodes,rows}=scene()
 ctx.mesh.components[0].rotation=[0,0,45]
 rows[0].position=[-3,-3,-3]
 const el=nodes.asmForm.elements={}
 for(const key of ['mode','source','pickAxis','turn',...[...'paon'].flatMap(k=>[k+0,k+1,k+2])])el[key]={}
 el.source.value='A';el.mode.value='absolute'
 for(const key of ['asmAxis10','asmCartesian10','asmReset10','asmDrag10','asmSpin10','asmGroup','asmStatus10','asmSolve10'])
  nodes[key]={setAttribute(){}}
 nodes.modal.open=true
 nodes.modal.addEventListener=()=>{}
 Object.assign(ctx,{qa:()=>[],q:()=>({addEventListener(){}}),busy(){},requestAnimationFrame:()=>1,
  clearTimeout,api:async(url,body)=>{ctx.request=structuredClone(body);return body},
  CadView:class{setMesh(){} setGrid(){} axes(){}}})
 ctx.AssemblyTools.command('asm-move')
 assert.equal(el.a2.value,45)
 assert.equal(el.p0.value,10)
 ctx.inputs={mode:'delta',source:'A',p0:5,p1:0,p2:0,a0:0,a1:0,a2:10,guard:true}
 await nodes.asmForm.onsubmit(event)
 assert.deepEqual(ctx.request.model.motionStart.A.rotation,[0,0,45])
 assert.deepEqual(ctx.request.model.motionStart.A.position,[10,20,30])
 const a=ctx.request.model.components[0]
 assert.deepEqual(a.position,[15,20,30])
 assert.deepEqual(a.rotation,[0,0,55])
 assert.equal(a.mate.constraints.length,3)
})
