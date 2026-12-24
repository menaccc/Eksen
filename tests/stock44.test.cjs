const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const read=name=>fs.readFileSync(path.join(__dirname,'../ui',name+'.js'),'utf8')
const ctx=vm.createContext({window:{}})
for(const name of ['stock8','rest42'])vm.runInContext(read(name),ctx)
const {Stock8:{compute,report},Rest42:{simulate}}=ctx.window
const near=(a,b,epsilon=1e-7)=>assert.ok(Math.abs(a-b)<epsilon,a+' ≠ '+b)
const part={stock:{type:'rect',w:4,h:2,t:3,r:0},features:[]}
const mesh={bounds:[[-2,-1,-3],[2,1,0]],vertices:[[-2,-1,0],[2,-1,0],[2,1,0],[-2,1,0]],faces:[[0,1,2],[0,2,3]]}
const blank44={type:'rect',w:8,h:6,t:6,x:1,y:-1,top:1}
const face={op:'face',tool:2,skin:.5}
const facePath=[-3,-1,1].flatMap(y=>[[-4,y,5,'rapid'],[-4,y,0,'plunge'],[6,y,0,'cut'],[6,y,5,'rapid']])
const stage={cam:{op:'rough37',tool:2,tolerance:.05,allowance:0},moves:facePath}
test('Offset stock uses finished G54, face covers the whole raw workpiece and its bottom remains',()=>{
 const g=compute(part,[face],[facePath],8,blank44)
 assert.equal(g.left,-3);assert.equal(g.north,2)
 assert.equal(g.goal[0],-5);assert.equal(g.goal[g.nx+1],0)
 const raw=report(g,0,0),faced=report(g,1,0)
 near(raw.excess,8*6*6-4*2*3);near(raw.lower,8*6*2);near(raw.removed,0)
 near(faced.removed,8*6);near(faced.excess+faced.removed,raw.excess)
 assert.ok(g.layers[1].every(z=>z===0))
 assert.equal(g.initial,1) // blank top takes precedence over the old facing setting.
 assert.equal(compute(part,[],[],8,blank44).layers.length,1)
})
test('Standalone drilling starts after facing and leaves raw backing under through holes',()=>{
 const drilled={...part,features:[{type:'hole',x:.5,y:.5,d:1,depth:3,through:true}]}
 const moves=[[.5,.5,5,'rapid'],[.5,.5,-3,'plunge'],[.5,.5,5,'rapid']]
 const g=compute(drilled,[{op:'drill',tool:1}],[moves],8,blank44)
 assert.ok(g.faced)
 const after=report(g,1,0)
 near(after.removed,3);near(after.excess,8*6*5-(4*2*3-3)-3)
 near(after.lower,8*6*2);near(after.under,0)
 const cell=g.nx+3
 near(g.goal[cell],-5);near(g.layers[1][cell],-3)
})
test('Top-down solid simulation matches stock quantities, including partial facing above Z0',()=>{
 const g=simulate({mesh,stages:[stage],blank44},8)
 near(g.x0,-2.5);near(g.y0,-3.5)
 near(g.initial.left,264);near(g.initial.lower,96);near(g.initial.removed,0)
 near(g.results[0].left,216);near(g.results[0].lower,96);near(g.results[0].removed,48)
 assert.ok(g.initial.stock.every(z=>z===1))
 assert.ok(g.results[0].stock.every(z=>z===0))
 const half={...stage,moves:stage.moves.map(([x,y,z,m])=>[x,y,z===0?.5:z,m])}
 const {results:[a]}=simulate({mesh,stages:[half],blank44},8)
 near(a.removed,24);near(a.left,240)
})
test('Both maps mask the outer corners of circular blanks and exclude them from removal',()=>{
 const disk={...blank44,type:'disc',h:8,x:.5,y:0}
 const g=compute(part,[face],[facePath],256,disk)
 const s=simulate({mesh,stages:[stage],blank44:disk},256)
 assert.ok(Number.isNaN(g.goal[0])&&Number.isNaN(s.initial.stock[0]))
 const count=g.goal.filter(Number.isFinite).length
 near(count*g.cell,16*Math.PI,.05)
 near(report(g,0,0).excess,s.initial.left)
 near(report(g,1,0).removed,s.results[0].removed)
 near(report(g,1,0).excess,s.results[0].left)
 near(report(g,1,0).lower,s.results[0].lower)
})
test('Legacy stock, including a disk, needs no extra stock record',()=>{
 const disk={stock:{type:'disc',w:8,h:8,t:3,r:4},features:[]}
 const old=compute(disk,[face],[facePath],128)
 near(old.initial,.5);near(old.bottom,-3)
 near(report(old,0,0).excess,8*Math.PI,.08)
 near(report(old,0,0).lower,0)
})
test('Invalid or off-part stock fails without partially displaying a map',()=>{
 for(const edit of [{top:4},{x:2.1},{y:-2.1},{x:NaN},{type:'disc'},{type:'disc',h:8,x:2}]){
  const invalid={...blank44,...edit}
  assert.throws(()=>compute(part,[face],[facePath],8,invalid))
  assert.throws(()=>simulate({mesh,stages:[stage],blank44:invalid},8))
 }
})
test('A raw-only inspection needs no cutter path and probes offset G54 coordinates',()=>{
 const nodes={stkCanvas:{style:{},getBoundingClientRect:()=>({left:0,top:0,width:8,height:6}),
  getContext:()=>({clearRect(){},putImageData(){},createImageData:(w,h)=>({data:new Uint8ClampedArray(4*w*h)})})},
  stock8:{isConnected:true},modal:{open:true},stkSource:{value:'blank'},stkSize:{value:8},
  stkTol:{valueAsNumber:.02},stkMode:{value:'diff'}}
 const $=id=>(nodes[id]??={})
 const env={window:{},project:{blank44},plan:null,modal(){},camSurface:()=>({camModel:part}),
  $,qa:()=>[],clone:structuredClone,esc:String,kv:(k,v)=>k+' '+v,errorText:e=>e.message}
 vm.runInNewContext(read('stock8'),env)
 env.window.Stock8.open()
 assert.equal(nodes.stkTime.disabled,true)
 assert.match(nodes.stkRows.innerHTML,/İşlenmemiş kütük/)
 assert.match(nodes.stkNumbers.innerHTML,/0,264 cm³/)
 nodes.stkCanvas.onpointermove({clientX:.5,clientY:.5})
 assert.equal(nodes.stkRead.textContent,'X -2,5 · Y 1,5 · Z 1 · Hedef -5 mm')
})
test('A stale stock selection cannot reach the solid maps worker',async()=>{
 const project={blank44},surface={...mesh,camPlacement:{complexOps:['rough37']}},sourceModel={}
 const nodes={modal:{open:true,addEventListener(){}},rest42:{isConnected:true},progress42:{}},jobs=[]
 const env={window:{},project,plan:{},camSeq:1,mode:'cam',modal(){},model:()=>sourceModel,
  AutoCam36:{surface:()=>surface},$:id=>nodes[id],Worker:class {postMessage(data){jobs.push(data)}},
  api:async()=>({moves:facePath,geometryCheck:{segments:facePath.length-1},gcode:'draft'}),errorText:e=>e.message}
 vm.runInNewContext(read('rest42'),env)
 await env.window.Rest42.open([stage.cam])
 assert.equal(jobs[0].blank44,blank44)
 const pending=env.window.Rest42.open([stage.cam])
 project.blank44={...blank44,x:0}
 await pending
 assert.equal(jobs.length,1)
})
