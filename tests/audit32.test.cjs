const assert=require('node:assert/strict')
const test=require('node:test')
const vm=require('node:vm')
const fs=require('node:fs')
const path=require('node:path')
const source=fs.readFileSync(path.resolve(__dirname,'../ui/audit.js'),'utf8')
const limits={xmin:-100,xmax:100,ymin:-50,ymax:50,zmin:-30,zmax:30,rpm:12000,feed:1000,gap:1}
const holder={diameter:28,stickout:24}
const normal=v=>JSON.parse(JSON.stringify(v))
function start(){
 const section=map=>({inputs:Object.entries(map).map(([name,valueAsNumber])=>({name,valueAsNumber}))})
 const nodes={auLimits:section(limits),auDimensions:section(holder),auBars:{children:[]},auHolder:{checked:false},
  auPost:{value:'generic'},auInfo:{append(){}},auOff:{},auAdd:{},audForm:{isConnected:true},modal:{open:true,close(){this.open=false}}}
 const ctx=vm.createContext({window:{},mode:'cam',project:{},dirty:false,camWork:{op:'drill'},model:()=>({}),values:()=>({}),
  modal(){},fields(){return ''},I(){return ''},$:name=>nodes[name],qa:(sel,root)=>root.inputs,document:{createElement:()=>({})},
  nameBar(){},clearPlan(){ctx.invalidated=true},calculate(){ctx.rechecked=true},api:async(key,body)=>{
   assert.equal(key,'audit')
   ctx.submitted=normal(body.audit)
   return {issues:[],limits:[]}
  }})
 vm.runInContext(source,ctx)
 return {audit:ctx.window.Audit,ctx,nodes}
}
test('Machine settings survive JSON round-trip without project G-code or UI injection',()=>{
 const {audit}=start()
 const legacy={...limits,bars:[]}
 assert.deepEqual(normal(audit.properties({audit:legacy})),{audit:legacy})
 for(const post of ['grbl','linuxcnc','generic']){
  const cfg={...legacy,post,holder}
  const restored=normal(audit.properties({audit:{...cfg,gcode:'G0 Z999',holder:{...holder,extra:1}}}))
  assert.deepEqual(restored,{audit:cfg})
  assert.match(audit.summary(restored.audit),/Tutucu denetimi açık/)
  assert.match(audit.summary(restored.audit),/Bağlama bölgesi yok/)
 }
 for(const bad of ['<img>','__proto__',null,['linuxcnc']]){
  const data=audit.properties({audit:{...legacy,post:bad,holder:{stickout:'12'}}}).audit
  assert.equal(data.post,'')
  assert.equal(data.holder.stickout,null)
  assert.match(audit.summary(data),/Geçersiz/)
 }
})
test('Selecting a controller format requires holder dimensions and rechecks current CAM operation',async()=>{
 const {audit,ctx,nodes}=start()
 audit.open()
 assert.equal(nodes.auDimensions.hidden,true)
 assert.ok(nodes.auDimensions.inputs.every(el=>el.disabled))
 nodes.auPost.value='grbl'
 nodes.audForm.oninput()
 assert.equal(nodes.auDimensions.hidden,false)
 assert.ok(nodes.auDimensions.inputs.every(el=>!el.disabled))
 assert.equal(nodes.auHolder.checked,true)
 assert.equal(nodes.auHolder.disabled,true)
 await nodes.audForm.onsubmit({preventDefault(){},submitter:{id:'auSave'}})
 const expected={...limits,bars:[],post:'grbl',holder}
 assert.deepEqual(ctx.submitted,expected)
 assert.deepEqual(normal(ctx.project.audit),expected)
 assert.ok(ctx.dirty&&ctx.invalidated&&ctx.rechecked)
})
test('A one-off check leaves the saved profile and existing path intact',async()=>{
 const {audit,ctx,nodes}=start()
 audit.open()
 await nodes.audForm.onsubmit({preventDefault(){}})
 assert.deepEqual(ctx.submitted,{...limits,bars:[],post:'generic'})
 assert.equal(ctx.project.audit,undefined)
 assert.equal(ctx.invalidated,undefined)
 assert.equal(ctx.dirty,false)
})
