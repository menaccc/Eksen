const test=require('node:test')
const assert=require('node:assert/strict')
global.window={}
require('../ui/sheet.js')
require('../ui/foldSketch.js')
require('../ui/sketchSheet.js')
require('../ui/sketchLinks.js')
const make=window.FoldSketch.make
const draft=(points,extra={})=>({id:'@dfold',spec:{open:true,profile:{type:'polygon',points,...extra}}})
test('Straight and folded section widths are measured at the outside of virtual corners',()=>{
 const points=[[0,20],[0,0],[50,0],[50,-25]]
 const two=make(draft(points.slice(1,3)),2)
 assert.deepEqual([two.type,two.w,two.length,two.sketchFrame.origin],['P',50,100,[25,1,0]])
 const three=make(draft(points.slice(0,3)),2)
 assert.deepEqual([three.type,three.w,three.h,three.angle,three.sketchFrame.origin],['L',51,21,90,[24.5,20,0]])
 const row=draft(points),original=JSON.stringify(row)
 const four=make(row,2,{length:84,k:.42,r:3})
 assert.equal(JSON.stringify(row),original)
 assert.deepEqual([four.type,four.w,four.h,four.h2,four.angle,four.angle2],['Z',52,21,26,90,90])
 assert.deepEqual([four.sourceDraft,four.length,four.k,four.r],['@dfold',84,.42,3])
 const flipped=make(draft([[0,-20],[0,0],[50,0],[50,-25]]),2)
 assert.deepEqual([flipped.type,flipped.sketchFrame.origin],['U',[25,-25,0]])
})
test('Open sheets reject unsupported curves, angular limits and impossible panel dimensions',()=>{
 const points=[[0,20],[0,0],[50,0]]
 for(const row of [draft(points,{bulges:[.2,0,0]}),draft(points,{radii:[0,1,0]}),
  draft([[0,0]]),draft([[0,0],[0,0]]),draft([[0,0],[0,10],[0,20]]),
  draft([[0,0],[0,1],[20,1]]),draft([[0,0],[0,1],[2,1],[2,9],[1,9]]),
  draft([[0,0],[0,100],[1,0]]),draft([[0,0],[0,100],[1,200]]),
  draft([[0,0],[NaN,2]]),draft([[0,0],[10,0],[10,3],[0,3]])]){
  assert.throws(()=>make(row,2))
 }
 const row=draft(points)
 for(const key of ['length','r','k']){
  for(const value of [-1,NaN,Infinity,2001])assert.throws(()=>make(row,2,{[key]:value}))
 }
 assert.throws(()=>make(row,0))
 assert.throws(()=>make({...row,spec:{...row.spec,open:false}},2))
})
test('Editing a linked U section changes the source dimensions while retaining the bend settings',()=>{
 const old=draft([[0,20],[0,0],[50,0],[50,25]])
 const next=draft([[0,26],[0,0],[80,0],[80,39]])
 const sheet=window.SketchSheet.make(old,2,{length:70,r:4,k:.45})
 const project={model:{sheet:{...sheet,linkedDraft:true},draftSketches:[old]}}
 global.SketchSheet=window.SketchSheet
 try{
  window.SketchLinks.update(project,old,next)
  const s=project.model.sheet
  assert.deepEqual([s.w,s.h,s.h2,s.r,s.t,s.k,s.length],[82,27,40,4,2,.45,70])
  assert.deepEqual(s.sketchFrame.origin,[40,39,0])
  const incompatible=draft([[0,26],[0,0],[80,0],[80,-39]])
  assert.throws(()=>window.SketchLinks.update(project,next,incompatible))
  assert.equal(project.model.sheet,s)
 }finally{delete global.SketchSheet}
})
