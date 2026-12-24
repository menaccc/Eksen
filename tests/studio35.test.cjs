const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const source=fs.readFileSync(path.join(__dirname,'..','ui','view.js'),'utf8')

function fixture(){
 const ctx={save(){},drawImage(){},restore(){},setTransform(){}}
 const canvas=()=>({style:{},getContext:name=>name==='2d'?ctx:null,addEventListener(){},
  getBoundingClientRect:()=>({width:420,height:350,left:0,top:0})})
 const env=vm.createContext({document:{createElement:canvas},AbortController,
  ResizeObserver:class{observe(){}},requestAnimationFrame:()=>1})
 env.window=env
 vm.runInContext(source,env)
 const v=new env.CadView(canvas())
 const vertices=[[-8,-4,1],[8,-4,1],[0,4,1]]
 v.setMesh({vertices,faces:[[0,1,2]],facePlanes:[1],faceSources:[7],edges:[vertices],
   bounds:[[-8,-4,-1],[8,4,1]]})
 v.setView('iso')
 // Capture the exact position, color and edge streams sent to either backend.
 let data
 v.drawGeometry=(tri,lines)=>{data={tri:[...tri],lines:[...lines]}}
 const render=()=>{v.geometry(ctx);return data}
 return {v,render}
}

test('Studio highlights move with orbit but remain fixed under pan and zoom',()=>{
 const {v}=fixture()
 assert.equal(v.studio35,true)
 const sample=()=>[...v.color([0,0,0],[0,-1,0],'stock')]
 v.yaw=0;v.axes()
 const base=sample()
 v.yaw=Math.asin(.52);v.axes()
 const gloss=sample()
 assert.ok(gloss[1]>base[1]+50)
 v.zoom(1.6,76,94);assert.deepEqual(sample(),gloss)
 v.studio35=false
 assert.deepEqual([...v.color([0,0,0],[0,0,1],'stock')],[187,200.5,213])
})

test('Solid shading leaves edge geometry, picking, technical modes and face tint intact',()=>{
 const {v,render}=fixture(),before=v.faceAt(...v.project([0,0,1]))
 assert.equal(before.source,7)
 const studio=render()
 v.gpu=true
 assert.deepEqual(render(),studio)
 v.studio35=false
 const classic=render()
 assert.notDeepEqual(classic.tri,studio.tri)
 assert.deepEqual(classic.lines,studio.lines)
 const positions=b=>b.tri.filter((x,i)=>i%6<3)
 assert.deepEqual(positions(studio),positions(classic))
 assert.deepEqual(v.faceAt(...v.project([0,0,1])),before)
 for(const name of ['toon','clean','hidden']){
  v.style=name;v.studio35=false
  const legacy=render()
  v.studio35=true
  assert.deepEqual(render(),legacy)
 }
 v.style='edges';v.selectedFace=1
 const tint=render().tri
 assert.ok(tint[5]-tint[3]>95)
 v.faceTint=0;assert.deepEqual(render().tri,studio.tri)
})

test('Studio respects face paint, light controls and component colors without mutating them',()=>{
 const {v}=fixture(),p=[1,-2,0],n=[0,0,1]
 const sample=()=>[...v.color(p,n,'stock',1,7)]
 v.paints=new Map([['body',[22,35,168]],['face:7',[202,36,32]]])
 const paints=structuredClone(v.paints)
 v.light={direction:[0,0,1],intensity:.7,ambient:0}
 const red=sample()
 assert.ok(red[0]>red[2]+80)
 v.light.intensity=.4;assert.ok(sample()[0]<red[0])
 v.light.ambient=40;assert.ok(sample()[0]>red[0]-40)
 assert.deepEqual(v.paints,paints)
 v.paints.clear();v.components.set('gold',[1.14,.87,.57])
 const part=v.color(p,n,'gold',1,7)
 assert.ok(part[0]>part[2]+25)
 for(const intensity of [.2,1.8])for(const ambient of [-80,80]){
  v.light={direction:[0,1,0],intensity,ambient}
  assert.ok(sample().every(x=>Number.isFinite(x)&&x>=0&&x<=255))
 }
})
