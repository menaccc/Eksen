// No real DOM or server. Resolve native requests out of order to test preview lifecycle.
const test=require('node:test'), assert=require('node:assert/strict')
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm')

function panel(){
 const nodes={}, requests=[], submit={}, camera={zoom:2}
 const field={name:'length',type:'number',valueAsNumber:10,focus(){},select(){},closest(){return {}}}
 const elements=[field,{name:'direction',value:'in',closest(){return {}}}]
 elements.namedItem=k=>elements.find(x=>x.name===k)
 const form=nodes.editor={dataset:{},elements,isConnected:true,
  checkValidity:()=>field.valueAsNumber>0,reportValidity:()=>field.valueAsNumber>0,
  querySelector:s=>s.startsWith('input')?field:submit,querySelectorAll:()=>[field]}
 const document={getElementById:id=>nodes[id]??={dataset:{},classList:{remove(){}}},
  querySelectorAll:()=>[],querySelector:()=>null,addEventListener(){}}
 const ctx=vm.createContext({Issues9:{add(){}},document,camera,queueMicrotask,clearTimeout(){},addEventListener(){},
  setTimeout(fn){ctx.fire=fn},
  request:(action,payload)=>new Promise((resolve,reject)=>requests.push({action,payload,resolve,reject}))})
 ctx.window=ctx
 const run=s=>vm.runInContext(s,ctx)
 for(const name of ['desktop','workbench','draft13','sketchFeature','app']){
  const code=fs.readFileSync(path.join(__dirname,'..','ui',name+'.js'),'utf8')
  run(code.replace(/\binit\(\)\s*$/,''))
 }
 run([
  "selected='@dpanel'",
  "const row={id:selected,name:'Eskiz 1',spec:{profile:{type:'circle',x:0,y:0,r:2}}}",
  "project={model:{features:[],sketchOnly:true,draftSketches:[row]}}",
  "mesh={volume:0,sketchOnly:true}",
  "view={mesh,model:model(),highlight(){},camera(){return camera},restoreCamera(c){this.restored=c},setMesh(m){this.mesh=m},setModel(m){this.model=m}}",
  "face=labelView=()=>{}",
  "resetTool=()=>SketchFeature.clear()",
  "api=request",
  "let commit=null",
  "apply=async(p,id)=>{commit={p,id};return true}",
  "SketchFeature.open(row,'extrude','base')"
 ].join('\n'))
 const change=length=>{field.valueAsNumber=length;form.oninput();return ctx.fire()}
 return {ctx,form,run,requests,change,nodes,submit}
}
const mesh=volume=>({model:{},mesh:{volume}})

test('A late preview cannot replace a newer one or survive cancellation',async()=>{
 const {ctx,run,requests,change}=panel()
 const a=ctx.fire(),b=change(20)
 assert.equal(requests[1].payload.model.base.length,20)
 requests[1].resolve(mesh(200))
 await b
 requests[0].resolve(mesh(100))
 await a
 assert.equal(run('view.mesh.volume'),200)
 assert.equal(run('model().sketchOnly'),true)
 const c=change(30)
 run('resetTool()')
 requests[2].resolve(mesh(300))
 await c
 assert.equal(run('SketchFeature.active()'),false)
 assert.equal(run('view.mesh===mesh&&view.model===model()&&view.restored===camera'),true)
})

test('A changed document cannot receive an old preview or commit',async()=>{
 const {form,run,requests,ctx}=panel()
 const pending=ctx.fire()
 run('project=clone(project)')
 requests[0].resolve(mesh(200))
 await pending
 await form.onsubmit({preventDefault(){}})
 assert.equal(run('view.mesh===mesh&&commit===null'),true)
})

test('Geometry failures remain inline and the next commit uses current input',async()=>{
 const {ctx,run,requests,change,nodes,submit,form}=panel()
 const pending=ctx.fire()
 requests[0].reject(Error('Ölçüyü değiştir.'))
 await pending
 assert.equal(nodes.formerr.textContent,'Ölçüyü değiştir.')
 assert.equal(submit.disabled,true)
 const newer=change(14)
 await form.onsubmit({preventDefault(){}})
 requests[1].resolve(mesh(140))
 await newer
 assert.equal(run('view.mesh===mesh'),true)
 assert.equal(run('commit.id'),'stock')
 assert.equal(run('commit.p.model.base.length'),14)
})
