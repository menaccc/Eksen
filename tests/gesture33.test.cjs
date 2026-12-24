const test=require('node:test'),assert=require('node:assert/strict')
global.window={}
require('../ui/context26.js')
global.Context26=window.Context26
require('../ui/gesture33.js')
const g=window.Gesture33
test('33 an empty workspace has no suggestions, face and sketch offer distinct actions',()=>{
 const r={spec:{profile:{type:'polygon',points:[[0,0],[10,0],[10,10],[0,10]]}}}
 assert.deepEqual(g.choices(null,true,false,false),[])
 assert.deepEqual(g.choices(r,true,false,false).map(c=>c[0]),['extrude','sheet','draft13-edit'])
 assert.deepEqual(g.choices(r,false,true,false),[])
 assert.equal(g.choices(null,false,false,true)[0][0],'draw-circle')
 r.spec.open=true
 assert.equal(g.choices(r,true,false,false)[0][0],'sheet')
})
test('33 disjoint circular contours offer a single through-cut but nested circles and overlaps do not',()=>{
 const hole=x=>({type:'circle',x,y:0,r:4})
 const r={spec:{plane:{id:5},profile:hole(-12),innerProfiles:[hole(12)]}}
 assert.deepEqual(g.choices(r,false,false,false)[0],['context-bore','hole','2 deliği boydan boya aç'])
 for(const x of [-12,-11,-4]){
  r.spec.innerProfiles=[hole(x)]
  assert.equal(g.choices(r,false,false,false)[0][0],'cut-extrude')
 }
})
test('33 anchor uses the local plane and offset, handle steps respect precision modifiers',()=>{
 const p={z:2,profile:{type:'polygon',points:[[0,0],[4,0],[4,10],[0,10]]},plane:{origin:[1,0,0],normal:[1,0,0],u:[0,1,0],v:[0,0,1]}}
 assert.deepEqual(g.anchor(p),{anchor:[3,2,5],axis:[1,0,0]})
 assert.equal(g.dragValue(10,.66),10.7)
 assert.equal(g.dragValue(10,.66,true),10.66)
 assert.equal(g.dragValue(10,.66,false,true),11)
 assert.equal(g.dragValue(10,-11),.01)
})
