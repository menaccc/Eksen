const test=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm'),path=require('node:path'),fs=require('node:fs')
const source=fs.readFileSync(path.join(__dirname,'../ui/rest42.js'),'utf8')
const {simulate}=(()=>{const env={window:{}};vm.runInNewContext(source,env);return env.window.Rest42})()
const mesh={bounds:[[-3,-3,-5],[3,3,0]],vertices:[[-3,-3,-2],[3,-3,-2],[3,3,-2],[-3,3,-2]],faces:[[0,1,2],[0,2,3]]}
const stage=(op,tool,z)=>({cam:{op,tool,tolerance:.05,allowance:0},moves:[[0,0,5,'rapid'],[-3,0,5,'rapid'],[-3,0,z,'plunge'],[3,0,z,'cut'],[3,0,5,'rapid']]})
const rough=stage('rough37',2,-1),fine=stage('surface37',2,-2)
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-7,String(x)+' ≠ '+y)
test('Flat cutter removes a continuous strip, with no repeated subtraction or rapid removal',()=>{
 const result=simulate({mesh,stages:[rough]},6)
 const row=result.results[0]
 near(row.removed,12);near(row.delta,12);near(row.left,60);near(row.over,0)
 assert.equal(row.stock.filter(z=>z===-1).length,12)
 assert.ok(result.target.every(z=>z===-2))
})
test('Ball finish is applied to the previous grid. Snapshots and volumes are independent.',()=>{
 const stages=[stage('rough37',4,-1),fine]
 const {results:[a,b]}=simulate({mesh,stages},6)
 near(a.removed,24);near(b.delta,12*Math.sqrt(.75))
 near(b.removed+b.left-b.over,72)
 near(b.stock[8],-1);near(b.stock[14],-1-Math.sqrt(.75));near(a.stock[14],-1)
 assert.ok(b.stock.every((z,i)=>z<=a.stock[i]))
})
test('Sloped ball path minimizes spherical sweep along each segment, including plunges',()=>{
 const ramp=stage('surface37',2,-1)
 ramp.moves[3][2]=-4
 const {results:[,b]}=simulate({mesh,stages:[stage('rough37',2,-.1),ramp]},7)
 near(b.stock[24],-2.5+1-Math.sqrt(1.25))
 assert.ok(b.over>0&&b.gouge>0)
 near(b.removed+b.left-b.over,72)
})
test('Vertical projection keeps the highest triangle irrespective of winding or face order',()=>{
 const expanded={...mesh,vertices:[...mesh.vertices,[-3,-3,0],[3,-3,0],[3,3,-1]],faces:[[6,5,4],...mesh.faces]}
 const {target}=simulate({mesh:expanded,stages:[rough]},6)
 near(target[3],-1/12);near(target[18],-2)
})
test('Mismatched stage, unresolved cutter and displaced work coordinates do not yield results',()=>{
 assert.throws(()=>simulate({mesh,stages:[fine]},6))
 assert.throws(()=>simulate({mesh,stages:[stage('rough37',.1,-1)]},6))
 assert.throws(()=>simulate({mesh:{...mesh,bounds:[[-3,-3,-5],[3,3,1]]},stages:[rough]},6))
})
test('Worker reports failures without substituting geometry',()=>{
 let out
 const self={postMessage:v=>{out=v}}
 vm.runInNewContext(source,{self})
 self.onmessage({data:{mesh,stages:[fine]}})
 assert.ok(out.error)
 self.onmessage({data:{mesh,stages:[rough,fine]}})
 assert.equal(out.results.length,2)
})
test('Planning both stages uses the same CAD, setup and active audit, dropping stale results',async()=>{
 const current={audit:{post:'generic'}},sourceModel={},surface={...mesh,camPlacement:{complexOps:['rough37','surface37']}}
 const calls=[],jobs=[],panels={modal:{open:true,addEventListener(){}},rest42:{isConnected:true},progress42:{}}
 const ctx={window:{},project:current,model:()=>sourceModel,AutoCam36:{surface:()=>surface},plan:{},mode:'cam',camSeq:1,
  modal(){},$:id=>panels[id],Worker:class {postMessage(data){jobs.push(data)}},errorText:e=>e.message,
  api:async (url,data)=>{
   calls.push(data)
   const moves=data.cam.op==='surface37'?fine.moves:rough.moves
   return {moves,gcode:'draft',geometryCheck:{segments:moves.length-1}}
  }}
 vm.runInNewContext(source,ctx)
 await ctx.window.Rest42.open([rough.cam,fine.cam])
 assert.deepEqual(calls.map(c=>c.cam.op),['rough37','surface37'])
 assert.ok(calls.every(c=>c.model===sourceModel&&c.audit===current.audit))
 assert.equal(jobs.length,1)
 assert.equal(jobs[0].stages.length,2)
 assert.equal(jobs[0].mesh.vertices,surface.vertices)
 const pending=ctx.window.Rest42.open([rough.cam,fine.cam])
 ctx.camSeq++
 await pending
 assert.equal(jobs.length,1)
})
