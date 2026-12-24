'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs'), vm=require('node:vm'), path=require('node:path')
const load=(file,marker,expr)=>{
 const src=fs.readFileSync(path.join(__dirname,'..','ui',file+'.js'),'utf8')
 assert.equal(src.split(marker).length,2)
 const context={window:{}}
 vm.runInNewContext(src.replace(marker,'window.test={' + expr + '};'+marker),context)
 return context.window.test
}
const {edgeList,expandEdges,guideGaps,overlap,construct,stations,lineCuts}=load('sketch','window.SketchPad=', 'edgeList,expandEdges,guideGaps,overlap,construct,stations,lineCuts')
const {entities,value}=load('constraints','window.Constraints=', 'entities,value')
const close=(a,b,eps=1e-6)=>assert(Math.abs(a-b)<eps,a+' vs '+b)
const len=p=>edgeList(p).reduce((s,e)=>s+e.length,0)
const circle={type:'circle',x:0,y:0,r:5},square={type:'polygon',points:[[0,0],[10,0],[10,10],[0,10]]}
const slot={type:'slot',x:1,y:4,w:15,h:5,angle:34}
const rounded={...square,radii:[2,2,2,2]}
for(const p of [circle,slot,rounded]){
 const shape=expandEdges(p)
 close(len(shape),len(p),.00001)
 assert(shape.bulges.some(Boolean))
}
close(len(slot),20+5*Math.PI)
close(len(rounded),24+4*Math.PI)
const oval={type:'ellipse',x:3,y:2,rx:10,ry:5,angle:90}
close(len(oval),48.4422411027)
const pts=stations(edgeList(oval),4,0,true)
close(pts[0][0],3);close(pts[1][0],-2);close(pts[2][1],-8)
close(stations(edgeList(square),4,3,true)[1][1],3)
assert.equal(stations(edgeList(square,true),3,0,false).length,2)
assert.throws(()=>stations(edgeList(square),4,40,true))
assert.throws(()=>expandEdges(circle,2))
const a=edgeList(circle)[0],b=edgeList(expandEdges(circle))[0]
assert(overlap(a,b));assert(!overlap(b,edgeList(expandEdges(circle))[1]))
assert(overlap(edgeList(oval)[0],edgeList({...oval,angle:0,rx:5,ry:10})[0]))
const L=(a,b)=>edgeList({points:[a,b]},true)[0]
assert(overlap(L([0,0],[1,0]),L([2,0],[.2,0])))
assert(!overlap(L([0,0],[1,0]),L([2,0],[1,0])))
assert.equal(guideGaps([{points:[[0,0],[1,0]]},{points:[[1.02,0],[2,0]]}],.03).length,1)
assert.equal(guideGaps([{points:[[0,0],[1,0]]},{points:[[1.02,0],[2,0]]}],.01).length,0)
const probe=e=>lineCuts([-10,2],[10,2],e)
assert.equal(probe(a).length,2);assert.equal(probe(b).length,1)
close(probe(edgeList(oval)[0])[0],.4)
const args=[[0,0],[10,0],[0,10],[0,12]]
const small=construct('centerSlot',args),big=construct('majorSlot',args)
close(len(small),14*Math.PI,.00001);close(len(big),34*Math.PI,.00001)
const list=entities({profile:circle,innerProfiles:[square]})
assert.equal(list[4].end,1)
close(value('Length',list[1],list[3]),Math.sqrt(200))
console.log('Sketch geometry, picking, cuts, path lengths, gap and overlap diagnostics OK')
