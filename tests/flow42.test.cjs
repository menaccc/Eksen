// Tests pure UI transactions. For the real app + FreeCAD round trip run node tests/flow42.test.cjs --live
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process')
const assert=require('node:assert/strict'),test=require('node:test')
const cwd=path.join(__dirname,'..'),read=name=>fs.readFileSync(path.join(cwd,'ui',name+'.js'),'utf8')
const clone=structuredClone
function init(){
 let k=0
 const s=vm.createContext({Blob,TextEncoder,crypto:require('node:crypto').webcrypto,clone,partCam:()=>({}),newId:()=>'f'+(++k),
  same:(a,b)=>JSON.stringify(a)===JSON.stringify(b),cleanName:String,Documents:{sources30:()=>[]}})
 s.window=s
 for(const file of ['assemblytools','linked30','sources42','sub42','number42','measure34'])vm.runInContext(read(file),s,{filename:file})
 return s
}
function plate(){
 return {stock:{type:'rect',w:80,h:50,t:6},features:[[-20,-10],[20,-10],[-20,10],[20,10]].map(([x,y],i)=>({id:'f'+i,type:'hole',x,y,d:5,through:true}))}
}
test('0.42 Numbers change exactly two holes without touching the original',()=>{
 const a=init().Number42,m=plate(),next=a.change(m,'2 ve 4',8).next
 assert.deepEqual(next.features.map(f=>f.d),[5,8,5,8]);assert.deepEqual(m,plate())
 for(const expr of ['2x4','2 ve 5','0','2 veya 4','2 ve','-1'])assert.throws(()=>a.change(m,expr,7))
})
test('0.42 Readout in the assembly toolbar ignores occluded geometry',()=>{
 const u=init().Measure34,v={project:x=>x,edgeVisible:p=>p[2]>1,
 mesh:{edgeLengths42:[87,20,35]},edges:['other','a','a'].map((id,i)=>({id,number:i+1,poly:[[0,0,3-i],[8,0,3-i]]}))}
 const p={component:'a',origin:[3,4,-15],normal:[0,0,-1]},q={origin:[1,1,5],normal:[0,0,1]}
 assert.equal(u.assembly42(v,p,[3,1],q),'Aralık 20 mm · Kenar 20 mm')
 assert.equal(u.assembly42(v,{component:'b',radius:3.25},[4,4]),'Ø6,5 mm')
 assert.equal(u.assembly42(v,p,[80,80],{...q,normal:[1,0,0]}),'')
})
test('0.42 Source variant matching, ambiguous identities and paused overrides',()=>{
 const {Sources42}=init(),id='c'.repeat(32)
 const src={documentId30:id,name:'plaka',model:plate(),variant:'Ana'}
 const c={name:'a',id:'a',model:plate(),source30:{name:'plaka',id,variant:'Ana'}}
 const p={model:{components:[c,{...clone(c),id:'b'},{...clone(c),id:'c',source30:{...c.source30,paused:true}}]}}
 src.model.stock.t=9
 const plan=Sources42.planPart(p,src)
 assert.equal(plan.count,2);assert.equal(plan.diffs.length,2)
 assert.deepEqual(plan.next.model.components.map(x=>x.model.stock.t),[9,9,6])
 assert.throws(()=>Sources42.planPart(p,{...src,variant:'Beta'}))
 assert.throws(()=>Sources42.planPart(p,{...src,documentId30:'d'.repeat(32)}))
 assert.equal(c.model.stock.t,6)
})
async function bundles(api){
 const ctx=init(),{Sub42}=ctx
 ctx.api=api
 const part=(id,x)=>({id,name:id,position:[x,10,0],rotation:[0,0,90],fixed:id==='motor',model:{stock:{type:'rect',w:10,h:4,t:4}}})
 const src={name:'Motor grubu',assemblyId42:'e'.repeat(32),model:{components:[part('motor',10),part('gear',25)]}}
 const p={name:'Ana makine',model:{components:[]}},raw=await api('mesh',{model:src.model})
 for(const x of [0,80]){
  const a=Sub42.make(src,raw,p);a.position=[x,0,0];Sub42.insert(p,a)
 }
 const data=await api('mesh',{model:p.model})
 for(const [i,x] of data.model.components.entries())Sub42.restore(x,p.model.components[i],data.model)
 p.model=data.model
 assert.equal(p.model.groups.length,2);assert.equal(new Set(p.model.components.map(c=>c.id)).size,4)
 assert.equal(p.model.components.filter(x=>x.fixed).length,0)
 assert.deepEqual(Array.from(data.mesh.components,x=>Math.round(x.position[0])),[10,25,90,105])
 assert.equal(Sub42.update(p,src,raw).count,0)
 src.model.components[1].model.stock.w=12
 src.model.components[1].position[0]=30
 const plan=await ctx.Sources42.build(p,src)
 assert.equal(plan.count,2)
 const next=await api('mesh',{model:plan.next.model})
 assert.deepEqual(Array.from(next.mesh.components,c=>Math.round(c.position[0])),[10,30,90,110])
 assert.equal(next.model.components[3].model.stock.w,12)
 assert.equal(p.model.components[3].model.stock.w,10)
 assert.equal(plan.undo.model.components[3].model.stock.w,10)
 assert.throws(()=>Sub42.update(p,src,{model:{components:[]},mesh:{components:[]}}))
}
test('0.42 Two rotated subassembly instances, revision and retained parent links',async()=>{
 await bundles(async(_,x)=>{
  const model=clone(x.model),rows=model.components
  return {model,mesh:{components:rows.map(c=>{
   if(!c.mate)return c
   const root=rows.find(t=>t.id===c.mate.target),[dx,dy,dz]=c.mate.position
   return {...c,position:[root.position[0]-dy,root.position[1]+dx,dz]}
  })}}
 })
})
if(process.argv.includes('--live'))test('0.42 Local app server, full asset bundle, geometry, revision and hidden components',async t=>{
 const win=process.platform==='win32',fc=process.env.EKSEN_FREECAD_BIN
 const executable=fc?path.join(fc,win?'python.exe':'python3'):'python3'
 const child=spawn(executable,['-B','-s','server.py','--no-browser'],{cwd,windowsHide:true})
 t.after(()=>child.kill())
 child.stderr.on('data',x=>process.stderr.write(x))
 const url=await new Promise((resolve,reject)=>{
  let out=''
  const timer=setTimeout(()=>reject(Error('Startup timeout')),25000)
  child.on('error',reject)
  child.stdout.on('data',x=>{out+=x;const u=out.match(/http:\/\/127\.0\.0\.1:\d+\/\S+\//);if(u){clearTimeout(timer);resolve(u[0])}})
 })
 const api=async(ep,obj)=>{
  const r=await fetch(url+ep,{method:'POST',headers:{'Content-Type':'application/json','Origin':new URL(url).origin},body:JSON.stringify(obj)})
  const data=await r.json()
  if(!r.ok)throw Error(ep+' '+data.error)
  return data
 }
 const html=await (await fetch(url)).text()
 assert.match(html,/Eksen 0\.42 Beta/)
 const js=Array.from(html.matchAll(/<script src="([^"]+\.js)"/g),m=>m[1])
 assert(js.length)
 const all=(await Promise.all(js.map(async k=>(await fetch(url+k)).text()))).join('\n;\n')
 new vm.Script(all)
 for(const key of ['Rest42','Sub42','Sources42','Number42','Measure34','Complex37'])assert(all.includes(key),key)
 assert.equal((await fetch(url+'rest42.js')).status,200)
 await bundles(api)
 const example=n=>JSON.parse(fs.readFileSync(path.join(cwd,'Ornekler_042',n+'.eksen'),'utf8'))
 const demo=example('Cift_Tahrik'),ctx=init()
 ctx.api=api
 const noChanges=await ctx.Sources42.build(demo,example('Tahrik_A'))
 assert.equal(noChanges.count,0)
 const updated=await ctx.Sources42.build(demo,example('Tahrik_B'))
 assert.equal(updated.count,2)
 const result=await api('mesh',{model:updated.next.model})
 assert.equal(result.mesh.cylinders.filter(x=>x.radius===7).length,2)
 assert.equal(result.mesh.clashes.length,0)
 const m=plate(),before=await api('mesh',{model:m})
 const {Number42}=init(),after=await api('mesh',{model:Number42.change(before.model,'2 ve 4',8).next})
 assert(Math.abs(before.mesh.volume-after.mesh.volume-2*6*Math.PI*(16-6.25))<1e-4)
 const model={components:[{id:'a',model:m},{id:'b',model:m,position:[60,0,0]}]}
 const visible=await api('mesh',{model}),hidden=await api('mesh',{model:{...model,hiddenParts:['b']}})
 assert.equal(hidden.mesh.volume,visible.mesh.volume);assert.equal(visible.mesh.clashes.length,1)
 assert.deepEqual(hidden.mesh.clashes,visible.mesh.clashes)
 assert.equal(hidden.mesh.faces.length*2,visible.mesh.faces.length)
 assert.equal(hidden.mesh.edges.length,hidden.mesh.edgeLengths42.length)
 assert(hidden.mesh.cylinders.some(r=>r.radius===2.5))
})
