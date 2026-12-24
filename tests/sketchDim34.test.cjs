'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const dim=require('../ui/sketchDim34.js')
const close=(value,expected)=>assert.ok(Math.abs(value-expected)<1e-6,value+' ≠ '+expected)
const circle=(x,y,r)=>({type:'circle',x,y,r})
const line=(a,b)=>({kind:'line',a,b})
const point=p=>({kind:'point',p})
const poly={type:'polygon',points:[[0,0],[30,0],[30,20],[0,20]]}
const toPixel=([x,y])=>[50+4*x+2*y,90-3*y]

test('Picks projected vertices, edges, centers and circular edges but measures in plane coordinates',()=>{
 const items=dim.entities([poly,circle(10,10,5)])
 const get=p=>dim.pick(items,p,toPixel)
 assert.equal(get([0,0]).kind,'point')
 assert.equal(get([15,0]).kind,'line')
 assert.equal(get([10,10]).kind,'point')
 assert.equal(get([15,10]).kind,'circle')
 assert.equal(get([24,10]),null)
 const m=dim.measure(get([15,10]),null,[24,44])
 close(m.value,10);assert.equal(dim.title(m,n=>n.toFixed(0)),'Ø10 mm')
 close(dim.measure(get([15,0]),null,[15,5]).value,30)
 close(dim.measure(get([15,10]),get([15,0]),[20,9]).value,10)
})
test('The open chain has no phantom closing edge or duplicate endpoint',()=>{
 const items=dim.entities([{...poly,open:true}])
 assert.equal(items.filter(e=>e.kind==='line').length,3)
 assert.equal(items.filter(e=>e.kind==='point').length,4)
 assert.equal(dim.pick(items,[0,10],toPixel),null)
})
test('Angles switch sectors. Parallel lines and centers use perpendicular separation',()=>{
 const a=line([-10,0],[10,0]),b=line([-3,-3],[3,3])
 close(dim.measure(a,b,[5,1]).value,45)
 close(dim.measure(a,b,[-1,6]).value,135)
 close(dim.measure(b,a,[-1,6]).value,135)
 close(dim.measure(a,line([34,8],[20,8]),[0,5]).value,8)
 close(dim.measure(point([50,6]),a,[2,3]).value,6)
 const sloped=line([1,2],[4,6])
 close(dim.measure(sloped,line([12,0],[9,-4]),[0,0]).value,10)
})
test('Two center/vertex positions support aligned, horizontal and vertical distances',()=>{
 const [a,b]=dim.entities([circle(0,0,3),circle(6,8,1)]).filter(e=>e.kind==='circle')
 const m=dim.measure(a,b,[9,10])
 assert.equal(m.kind,'distance');close(m.value,10)
 close(dim.measure(a,b,[3,12]).value,6)
 close(dim.measure(point([0,0]),b,[9,3]).value,8)
 assert.equal(dim.measure(point([0,0]),null,[10,10]),null)
})
test('Radius edits retain the endpoints, major/minor arc branch and sweep sign',()=>{
 const item={kind:'arc',a:[-4,0],b:[4,0],p:[0,0],r:4,start:0,sweep:Math.PI}
 close(dim.measure(item,null,[0,8]).value,4)
 assert.equal(dim.radiusBulge(item,3),null)
 for(const bulge of [.4,-.4,2,-2]){
  const k=dim.radiusBulge({...item,bulge},5)
  close(Math.abs(k),Math.abs(bulge)>1?2:.5)
  close(Math.sign(k),Math.sign(bulge))
 }
})
test('Placed dimensions follow profile changes and return screen-aligned edit targets',()=>{
 const items=dim.entities([poly,circle(10,10,5)])
 const ids=[items.find(e=>e.kind==='circle').id],anchor=[25,36]
 const text=[]
 const ctx=new Proxy({measureText:()=>({width:40}),fillText:s=>text.push(s)},{get:(o,k)=>o[k]||(()=>{})})
 const draw=items=>dim.paint(ctx,toPixel,items,[{ids,anchor}],[],null,Math.round)
 const [box]=draw(items)
 assert.deepEqual([box.x,box.y],toPixel(anchor))
 draw(dim.entities([poly,circle(10,10,8)]))
 assert.deepEqual(text,['Ø10 mm','Ø16 mm'])
 assert.deepEqual(draw(dim.entities([poly])),[])
})

// Reuse the keyboard/DOM fixture without loading the other test suite.
// Capture requestAnimationFrame so the real sketch overlay and label hit tests run.
function sketch(spec={}){
 const source=fs.readFileSync(path.join(__dirname,'sketchFlow27.test.cjs'),'utf8')
 const fixture=source.slice(source.indexOf('function editor('),source.indexOf('const outer='))
  .replace("'smart29','sketch'","'smart29','sketchDim34','sketch'")
  .replace(' const pen={',' const text=[];let draw;const pen={measureText:()=>({width:48}),fillText:s=>text.push(s),')
  .replace('getContext:()=>pen','getContext:()=>new Proxy(pen,{get:(o,k)=>o[k]??(()=>{})})')
  .replace('requestAnimationFrame:()=>1','requestAnimationFrame:f=>{draw=f;return 1}')
  .replace('return {key,point,number','return {render(){text.length=0;draw();return text},key,point,number')
 const ui=f=>path.join(__dirname,'..','ui',f+'.js')
 return vm.runInNewContext(fixture+'\neditor(spec)', {fs,ui,vm,assert,structuredClone,spec})
}
test('D places a diameter, clicking the label resizes the actual profile, undo restores it',async()=>{
 const s=sketch()
 s.key('c');s.point(0,0);s.point(10,0);s.key('d')
 s.point(10,0);s.move(25,10)
 assert.ok(s.render().includes('Ø20 mm'))
 s.point(25,10);s.render();s.point(25,10)
 const input=s.control('#sk-size')
 assert.equal(+input.value,20)
 input.value=26;s.key('Enter',{target:input})
 assert.ok(s.render().includes('Ø26 mm'))
 s.key('z',{ctrlKey:true})
 assert.equal((await s.finish()).profile.r,10)
})
test('D repeats after placing reference dimensions and never rewrites the geometry',async()=>{
 const s=sketch()
 s.key('r');s.point(0,0);s.point(30,20);s.key('d')
 s.point(15,0);s.point(15,20);s.point(50,10)
 assert.ok(s.render().includes('∥ 20 mm'))
 s.point(15,0);s.point(30,10);s.point(43,-9)
 assert.ok(s.render().includes('90°'))
 s.key('Delete')
 assert.ok(!s.render().includes('90°'))
 s.key('Escape')
 assert.deepEqual((await s.finish()).profile.points,poly.points)
})

test('On-face reference edges use the kernel radius and reject off-plane or curved chords',()=>{
 const paths=[
  [[0,0,0],[4,0,0]],[[0,0,3],[4,0,3]],
  [[1,0,0],[0,1,0],[-1,0,0]],[[1,0,0],[0,-1,0],[-1,0,0]],
  [[0,1,0],[2,0,0]],[[1,0,0],[0,-1,0],[1,0,0]]
 ]
 const arc={kind:'arc',center:[0,0,0],length:Math.PI,radius:1}
 const items=dim.references(paths,[{kind:'line'},{kind:'line'},arc,arc,{kind:'curve'},{...arc,kind:'circle'}],p=>p.slice(0,2),p=>p[2])
 assert.ok(items.every(item=>item.reference))
 assert.equal(items.filter(e=>e.kind==='line').length,1)
 assert.deepEqual(items.filter(e=>e.kind==='arc').map(a=>a.sweep),[Math.PI,-Math.PI])
 assert.equal(dim.measure(items.find(e=>e.kind==='circle'),null,[0,8]).value,2)
})
test('An unfinished chain can be dimensioned, edited and continued without a closing edge',async()=>{
 const s=sketch()
 s.key('l');s.point(0,0);s.point(30,0);s.key('d')
 s.point(15,0);s.point(15,10)
 assert.ok(s.render().includes('30 mm'))
 s.point(15,10)
 const input=s.control('#sk-size')
 assert.equal(+input.value,30)
 input.value=40;s.key('Enter',{target:input})
 assert.ok(s.render().includes('40 mm'))
 s.key('d');s.point(40,20)
 const saved=await s.finish()
 assert.deepEqual(saved.profile.points,[[0,0],[40,0],[40,20]])
 assert.equal(saved.open,true)
})

test('42 · editing a placed center distance with D writes a signed native constraint',async()=>{
 const s=sketch()
 s.key('r');s.point(-50,-25);s.point(50,25)
 s.key('c');s.point(-20,0);s.point(-17,0)
 s.key('c');s.point(20,0);s.point(23,0)
 s.key('d');s.point(-20,0);s.point(20,0);s.point(0,12)
 assert.ok(s.render().includes('X 40 mm'))
 s.point(0,12)
 const input=s.control('#sk-size');assert.equal(+input.value,40)
 input.value=55;s.key('Enter',{target:input})
 assert.ok(s.render().includes('X 55 mm'))
 s.key('d');s.key('d')
 assert.ok(s.render().includes('X 55 mm'))
 const saved=await s.finish()
 assert.deepEqual(saved.relations,[{t:'DX',a:4,b:5,v:55}])
 assert.equal(saved.innerProfiles[1].x,35)
 const reopened=sketch(JSON.parse(JSON.stringify(saved)))
 reopened.key('d')
 assert.ok(reopened.render().includes('X 55 mm'))
 assert.deepEqual((await reopened.finish()).relations,saved.relations)
})

test('42 · reverse, aligned and parallel drivers keep sign and preserve the first target',()=>{
 const profiles=[circle(6,8,2),circle(0,0,1)],items=dim.entities(profiles).filter(e=>e.kind==='circle')
 for(const [kind,t,v] of [['horizontal','DX',-5],['vertical','DY',-5],['distance','Length',5]]){
  const pair=dim.paired42(profiles,...items,kind)
  const result=dim.drive42(profiles,[],pair,5)
  assert.deepEqual(result.relations,[{a:0,b:1,t,v}])
  assert.deepEqual(result.profiles[0],profiles[0])
 }
 const edges=dim.entities([poly]).filter(e=>e.kind==='line')
 const op=dim.paired42([poly],edges[0],edges[2],'parallel')
 const result=dim.drive42([poly],[],op,34)
 assert.deepEqual(result.profiles[0].points,[[0,0],[30,0],[30,34],[0,34]])
 assert.equal(dim.paired42([poly],{...edges[0],reference:true},edges[2],'parallel'),undefined)
})
