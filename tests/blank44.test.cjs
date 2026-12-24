const test=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm'),path=require('node:path'),fs=require('node:fs')
const source=fs.readFileSync(path.join(__dirname,'../ui/blank44.js'),'utf8')
const rect={type:'rect',w:80,h:60,t:12,r:0}
const disc={type:'disc',w:40,h:40,t:10,r:20}
const block={type:'rect',w:90,h:74,t:16,x:3,y:-2,top:1}
const round={type:'disc',w:60,h:60,t:14,x:3,y:-4,top:1.5}
const normal=value=>JSON.parse(JSON.stringify(value))
const near=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,a+' ≠ '+b)
function load(project={}){
 const sandbox={window:{},project}
 vm.runInNewContext(source,sandbox)
 return sandbox.window.Blank44
}
const b=load()
test('Blank properties survive a JSON round trip without bringing in paths or executable fields',()=>{
 assert.deepEqual(normal(b.properties({})),{})
 assert.deepEqual(normal(b.properties({blank44:null})),{})
 const raw={...block,gcode:'M3',post:'iso',material:{name:'  Çelik  ',density:7850,other:'ignored'}}
 const projected=b.properties({blank44:raw,model:{},cam:{}})
 assert.deepEqual(normal(projected),{blank44:{...block,material:{name:'Çelik',density:7850}}})
 assert.deepEqual(normal(b.properties(normal(projected))),normal(projected))
 projected.blank44.material.name='POM'
 projected.blank44.x=0
 assert.equal(raw.material.name,'  Çelik  ');assert.equal(raw.x,3)
})
test('Malformed geometry and material never become valid project metadata',()=>{
 for(const edit of [{type:'tube'},{w:0},{h:.0001},{t:-1},{x:Infinity},{y:NaN},{x:true},
  {top:-1},{top:.0001},{top:1000},{y:'2'},{x:100001},{type:'disc'}]){
  assert.throws(()=>b.properties({blank44:{...block,...edit}}),/Kütük/)
 }
 for(const key of Object.keys(block)){
  const partial={...block};delete partial[key]
  assert.throws(()=>b.properties({blank44:partial}),/Kütük/)
 }
 for(const material of [null,{},'metal',{name:' '},{name:'a'.repeat(65)},{name:'<bad>'},
  {name:'A\nB'},...[NaN,true,0,1e7,'7850'].map(density=>({name:'Çelik',density}))]){
  assert.throws(()=>b.properties({blank44:{...round,material}}),/Kütük/)
 }
})
test('CAM stock takes precedence over a loose mesh box and disk diameter supplies both extents',()=>{
 const bounds=[[-5,-10,-8],[5,10,0]]
 assert.deepEqual(normal(b.part({bounds})),{type:'rect',w:10,h:20,t:8,r:0})
 assert.deepEqual(normal(b.part({bounds,camModel:{stock:rect}})),rect)
 const stock={...disc};delete stock.h
 assert.deepEqual(normal(b.part({bounds,camModel:{stock}})),disc)
 assert.equal(stock.h,undefined)
})
test('Rectangular side allowances place the blank centre without moving finished G54',()=>{
 const gaps={xm:2,xp:8,ym:9,yp:5,top:1,bottom:3}
 assert.deepEqual(normal(b.byGaps(rect,'rect',gaps)),block)
 const {radial,...back}=b.gaps(rect,block)
 assert.deepEqual(normal(back),gaps)
 assert.equal(b.issue(rect,block),'')
 for(const [edit,label] of [[{x:-5.001},'X'],[{y:7.001},'Y'],[{t:12.99},'Z']]){
  assert.ok(b.issue(rect,{...block,...edit}).includes(label))
 }
 const min=b.minimum(rect,'rect',.5)
 assert.deepEqual(normal(min),{type:'rect',w:80,h:60,t:12.5,x:0,y:0,top:.5})
 assert.equal(b.issue(rect,min),'')
})
test('Round blanks contain the farthest rounded corner and account for off-centre disks',()=>{
 near(b.diameter(rect),100)
 near(b.diameter({...rect,r:10},-2,4),2*(Math.hypot(32,24)+10))
 near(b.diameter(disc,3,-4),50)
 const g=b.gaps(disc,round)
 near(g.radial,5);near(g.bottom,2.5)
 assert.deepEqual(normal(b.byGaps(disc,'disc',{...g,x:3,y:-4})),round)
 assert.equal(b.issue(disc,round),'')
 assert.match(b.issue(disc,{...round,w:49.99,h:49.99}),/Çap/)
 assert.match(b.issue(rect,{...round,w:99,h:99,x:0,y:0,t:16}),/Çap/)
 const part={...rect,w:91.1234567,h:39.1234567,r:3.2,t:1.2345678}
 const min=b.minimum(part,'disc',.5),actual=b.diameter(part)
 assert.equal(min.w,min.h);assert.ok(min.w>=actual&&min.w-actual<1e-6)
 assert.ok(min.t>=part.t+.5&&min.t-part.t-.5<1e-6)
 assert.equal(b.issue(part,min),'')
})
test('Nominal stock accepts sub-micron bounding noise, still rejecting undersize blanks',()=>{
 const min=b.minimum(rect)
 assert.equal(b.issue({...rect,w:80.0000002,h:60.0000002,t:12.0000002},min),'')
 assert.match(b.issue({...rect,t:12.00001},min),/Z/)
})
test('Stock volume is in mm³ and density in kg/m³ yields kilograms without implicit material',()=>{
 assert.equal(b.volume(block),90*74*16)
 near(b.volume(round),900*Math.PI*14)
 assert.equal(b.mass(block),null)
 assert.equal(b.mass({...round,material:{name:'Özel'}}),null)
 near(b.mass({...block,material:{name:'Çelik',density:7850}}),90*74*16*7850/1e9)
 near(b.mass({...round,material:{name:'Alüminyum',density:2700}}),900*Math.PI*14*2700/1e9)
 assert.match(b.display(round),/Ø60.*14 mm/);assert.match(b.display(block),/90.*74.*16 mm/)
})
test('Only CAM requests for the current model receive a detached raw stock snapshot',()=>{
 const project={model:{stock:rect},blank44:{...block,material:{name:'POM'}}}
 const ui=load(project),input={model:project.model,cam:{op:'drill'},fmt:'path'}
 for(const name of ['cam','audit','jobs','export']){
  const out=ui.request(name,input)
  assert.deepEqual(normal(out.blank44),project.blank44)
  assert.notEqual(out.blank44,project.blank44)
  assert.equal(out.model,input.model);assert.equal(out.cam,input.cam)
 }
 assert.equal(input.blank44,undefined)
 for(const name of ['mesh','dfm','autocam','cnc43','machines38'])assert.equal(ui.request(name,input),input)
 for(const fmt of ['step','dxf','stl',undefined]){
  const req={...input,fmt}
  assert.equal(ui.request('export',req),req)
 }
 const different={...input,model:normal(project.model)}
 assert.equal(ui.request('cam',different),different)
 delete project.blank44
 assert.equal(ui.request('jobs',input),input)
})
test('The viewport encloses the true blank top, bottom and offset in part coordinates',()=>{
 const {top,bottom,points}=b.outline(block)
 assert.equal(points.length,8)
 assert.deepEqual(normal(top),[[48,35,1],[-42,35,1],[-42,-39,1],[48,-39,1]])
 assert.ok(bottom.every(([x,y,z],i)=>x===top[i][0]&&y===top[i][1]&&z===-15))
 const ring=b.outline(round)
 assert.ok(ring.top.length>=32&&ring.bottom.length===ring.top.length)
 for(const [x,y,z] of ring.points){
  near(Math.hypot(x-3,y+4),30)
  assert.ok(z===1.5||z===-12.5)
 }
})
test('Facing alone uses the saved top allowance, retaining independent spot and engraving depths',()=>{
 const project={blank44:block},ui=load(project)
 for(const op of ['spot','engrave','face']){
  const skin={value:.5,readOnly:false}
  ui.bindFace({elements:{skin}},{op})
  assert.equal(skin.value,op==='face'?block.top:.5)
  assert.equal(skin.readOnly,op==='face')
 }
})
