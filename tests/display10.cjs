// Run with Node. No interactive browser or FreeCAD needed for this geometry batch.
const assert=require('node:assert/strict')
global.window=global
global.studioIcons={}
global.System9={value:{style:'edges',scene:'white',grid:false,shadow:false}}
require('../ui/view.js')
require('../ui/display.js')
const test=Object.create(CadView.prototype)
const vertices=Array.from({length:8},(_,k)=>[1,2,4].map(j=>k&j?1:-1))
const faces=[[0,2,3],[0,3,1],[4,5,7],[4,7,6],[0,1,5],[0,5,4],
 [1,3,7],[1,7,5],[3,2,6],[3,6,7],[2,0,4],[2,4,6]]
Object.assign(test,{mesh:{vertices,faces,faceSources:faces.map((_,i)=>1+(i>>1))},
 invalidate(){},model:{},lo:[-1,-1,-1],hi:[1,1,1],W:70,H:70,ratio:1,
 center:[0,0,0],offset:[0,0],span:Math.sqrt(12),scale:27,style:'shade',opacity:1,
 yaw:0,elevation:Math.PI/2,paints:new Map(),alphas:new Map()})
test.axes();test.prepare()
const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-7,JSON.stringify({x,y}))
const area=(tris)=>tris.reduce((sum,{pts:[a,b,c]})=>{
 const u=b.map((x,i)=>x-a[i]),w=c.map((x,i)=>x-a[i])
 return sum+.5*Math.hypot(...u.map((x,i)=>x*w[(i+1)%3]-w[i]*u[(i+1)%3]))
},0)
const cap=()=>test.tris.filter(t=>t.cap)
test.setSection('x');close(area(cap()),4)
test.setSection([1,1,0]);close(area(cap()),4*Math.sqrt(2))
test.setSections([{axis:'x'},{axis:'y',reverse:true},{axis:'z'}])
close(area(cap()),3)
for(const tri of test.tris)for(const [x,y,z] of tri.pts)assert.ok(x<=1e-9&&y>=-1e-9&&z<=1e-9)
assert.equal(test.clipLine([0,-2,0],[0,-1,0]),null)
assert.throws(()=>test.setSection([0,0,0]))
assert.throws(()=>test.setSections(Array(4).fill({axis:'x'})))
test.setSection(null);assert.equal(test.tris.length,12)
const look={paints:[['face:2','#3478ff'],['invalid','bad']],alphas:[['face:2',.45],['body',5]]}
const {display}=Display.persistent({display:{look,states:[{name:'A',value:look}],guides:[
 {name:'curve',path:[[0,0,0],[1,2,3]]},{name:'bad',path:[[1,2,NaN]]}]}})
assert.equal(display.look.paints.length,1);assert.equal(display.states[0].value.alphas.length,1)
assert.equal(display.guides.length,1)
test.alphas=new Map(display.look.alphas)
assert.equal(test.appearance(test.alphas,'stock',0,2),.45)
let pixels
const cpu={createImageData(w,h){return{data:new Uint8ClampedArray(w*h*4)}},putImageData(image){pixels=image.data}}
test.alphaLayer={getContext(){return cpu}}
test.geometry({save(){},restore(){},drawImage(){}})
const at=(x,y)=>pixels[4*(y*test.alphaLayer.width+x)+3]
assert.ok(Math.abs(at(31,39)-.45*255)<1)
for(let i=15;i<70;i++)assert.ok(Math.abs(at(i,test.alphaLayer.height-1-i)-.45*255)<1)
test.components.set('c',[1,1,1])
const map=new Map([['component:c',.52],['partface:c:2',.83],['face:2',.2]])
assert.equal(test.appearance(map,'c',0,2),.83)
assert.equal(test.appearance(map,'c',0,3),.52)
// Batch the annotation layout and projection through the real Display hooks.
global.q=()=>null
global.view=test
test.setDimensions=()=>{}
test.W=780;test.H=620
test.model={features:[{id:'f1',type:'hole',x:0,y:0,d:3,through:true}],
 operations:[{kind:'extrude',profile:{type:'circle',x:.2,y:.1,r:.3},length:1,
 relations:[{t:'Diameter',a:0,v:.6},{t:'Concentric',a:0,b:1}]},
 {kind:'loft',profile:{type:'ellipse',x:1,y:2,w:4,h:3}}]}
test.mesh.rotationAxes=[{axis:[0,0,1],center:[0,0,0]}]
test.mesh.sketchPaths=[[[0,0,0],[1,1,0]]]
global.project={display:{...display,look:{...display.look,details:{
 featureDims:true,names:true,curves:true,temp:true,relations:true,sketch:true}}}}
Display.restore('edit')
const labels=[]
const draw=new Proxy({measureText:s=>({width:s.length*6}),fillText:s=>labels.push(s)},
 {get:(o,k)=>o[k]||(()=>{})})
test.annotations(draw,test)
assert.ok(labels.some(s=>s.includes('Eşmerkezli')))
assert.ok(labels.some(s=>s.includes('Ø3')))
assert.ok(labels.includes('curve'))
assert.ok(labels.every(s=>!s.includes('NaN')))
console.log('Section geometry, alpha depth and seams, appearance precedence, labels and display persistence passed.')
