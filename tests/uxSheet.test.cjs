const assert=require('node:assert/strict')
const test=require('node:test')
global.window={}
require('../ui/sketchSheet.js')
require('../ui/sheet.js')
const {make,info}=window.SketchSheet
const rect={type:'polygon',points:[[100,60],[100,20],[20,20],[20,60]]}
const draft=(profile,extra={})=>({id:'@dsheet',spec:{profile,...extra}})

test('Flat sheet preserves an off-centre rectangle, radii and all inner loops',()=>{
 const row=draft({...rect,radii:[1,2,3,0]},{
  innerProfiles:[{type:'circle',x:40,y:35,r:2},{type:'slot',x:67,y:38,h:4,w:10,angle:90},
   {type:'polygon',points:[[80,45],[88,45],[88,52],[80,52]],r:1}]})
 const before=JSON.stringify(row)
 assert.deepEqual(info(row),{width:80,length:40})
 const s=make(row,1.5)
 assert.equal(JSON.stringify(row),before)
 assert.equal(s.sourceDraft,row.id)
 assert.deepEqual(s.sketchFrame.origin,[60,40,0])
 assert.equal(s.corner.items.rightRear.size,1)
 assert.equal(s.corner.items.rightFront.size,2)
 assert.equal(s.corner.items.leftFront.size,3)
 assert.equal(s.corner.items.leftRear,undefined)
 assert.deepEqual(s.holes.map(a=>[a.kind,a.x,a.y]),[['circle',20,15],['slotY',47,18],['rect',64,28.5]])
})
test('Rotated rectangle and plane offset map to global axes',()=>{
 const row=draft({type:'polygon',points:[[0,0],[8,6],[5,10],[-3,4]]},{
  plane:{u:[1,0,0],v:[0,0,1],normal:[0,-1,0],origin:[1,5,20]},z:3})
 const s=make(row,2)
 assert.equal(s.w,10)
 assert.equal(s.length,5)
 assert.deepEqual(s.sketchFrame.origin,[3.5,2,25])
 assert.deepEqual(s.sketchFrame.u,[.8,0,.6])
 assert.deepEqual(s.sketchFrame.v,[-.6,0,.8])
})
test('Non-rectangular contours and rotated cutouts keep original curves for the kernel',()=>{
 for(const row of [draft({...rect,bulges:[0,.3,0,0]}),
                   draft({type:'polygon',points:[[0,0],[8,0],[7,4],[0,4]]}),
                   draft(rect,{innerProfiles:[{type:'ellipse',x:47,y:34,rx:1,ry:3}]}),
                   draft(rect,{innerProfiles:[{type:'slot',x:46,y:37,w:6,h:3,angle:30}]})]){
  const sheet=make(row,1.5)
  assert.deepEqual(sheet.outline,row.spec)
  assert.notEqual(sheet.outline.profile,row.spec.profile)
  assert.equal(info(row).freeform,true)
 }
 assert.throws(()=>info(draft(rect,{open:true})))
 assert.throws(()=>info(draft({type:'polygon',points:[[0,0],[3,1]]})))
 for(const thickness of [0,-1,NaN,Infinity,2001])assert.throws(()=>make(draft(rect),thickness))
})
test('Bend overlays follow the positions of edited sheets',()=>{
 const s={...make(draft(rect,{plane:{u:[1,0,0],v:[0,0,1],normal:[0,-1,0],origin:[2,6,1]}}),2),type:'L'}
 const points=window.Sheet.bendLines({...s,sketchFrame:null})[0]
 assert.deepEqual(window.Sheet.bendLines(s)[0],points.map(([x,y,z])=>[62+x,6-z,41+y]))
})
test('A folded midline is sent to the bend tool instead of being closed',()=>{
 require('../ui/foldSketch.js')
 const row=draft({type:'polygon',points:[[0,20],[0,0],[60,0],[60,20]]},{open:true})
 const s=make(row,2,{length:80,r:3,k:.4})
 assert.equal(s.type,'U')
 assert.equal(s.length,80)
 assert.equal(s.w,62)
 assert.equal(s.h,21)
 assert.equal(s.r,3)
 assert.equal(s.sourceDraft,row.id)
 assert.equal(s.outline,undefined)
})
