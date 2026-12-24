const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const ctx={window:{}}
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../ui/freedom26.js'),'utf8'),ctx)
const {analyze}=ctx.window.Freedom26
const X=[1,0,0],Y=[0,1,0],Z=[0,0,1],tilt=[3/5,4/5,0]
const dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0)
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' ≠ '+b)
const link=(mode,face=1,target='base',extra={})=>({mode,face,targetFace:face,target,...extra})
const stack=(...constraints)=>({mode:'set',target:constraints[0].target,constraints})
function example(...rows){
 const part={id:'moving',fixed:false,mate:rows.length?stack(...rows):null}
 const model={components:[part,{id:'base',fixed:true},{id:'side',fixed:true}]}
 const mesh={components:[],planes:[],cylinders:[]}
 for(const {id} of model.components){
  mesh.components.push({id,position:[1,2,3],rotation:[0,0,0]})
  const normals=[Z,X,Y,tilt,[0,0,-1],[0,1e-12,1]]
  normals.forEach((normal,i)=>mesh.planes.push({component:id,face:i+1,normal,localNormal:Y}))
  ;[tilt,Z].forEach((axis,i)=>mesh.cylinders.push({component:id,face:i+7,axis,localAxis:X}))
 }
 function check(rank){
  const {basis,label,reason}=analyze(model,mesh,part.id)
  assert.ok(label)
  assert.equal(basis.length,rank,label+' '+reason)
  assert.equal(Boolean(reason),!rank)
  for(let i=0;i<rank;i++){
   near(Math.hypot(...basis[i]),1)
   for(let j=0;j<i;j++)near(dot(basis[i],basis[j]),0)
  }
  return basis
 }
 return {model,mesh,part,check}
}
test('Free, fixed, suppressed and rigid group pieces are distinguished without mutation',()=>{
 const {model,part,mesh,check}=example()
 const saved=structuredClone({model,mesh})
 check(3)[0][0]=99
 check(3)
 assert.deepEqual({model,mesh},saved)
 part.fixed=true;check(0);part.fixed=false
 model.hiddenParts=['moving'];check(0);delete model.hiddenParts
 model.groups=[{members:['moving','base'],anchor:'moving',rigid:true}];check(0)
 model.groups[0].anchor='base';check(0)
 model.groups[0].rigid=false;check(3)
 part.mate={mode:'rigid',target:'base'};check(0)
 part.mate.suppressed=true;check(3)
})
test('A dependent link anywhere in a constraint stack blocks movement, even when the dependent is hidden',()=>{
 const {model,check}=example()
 const dependent={id:'child',mate:stack(link('parallel',2),link('distance',1,'moving'))}
 model.components.push(dependent)
 model.hiddenParts=['child']
 check(0)
 dependent.mate.suppressed=true;check(3)
 dependent.mate={mode:'coaxial',target:'moving'};check(0)
})
test('Coincident and offset faces permit only translation in solved world planes',()=>{
 for(const mode of ['coincident','distance']){
  const {check}=example(link(mode,4,'side',{offset:6}))
  const [a,b]=check(2)
  near(dot(a,tilt),0);near(dot(b,tilt),0)
  near(Math.abs(dot(cross(a,b),tilt)),1)
 }
 const {part,check}=example(link('coincident'),link('distance',2,'side'))
 near(Math.abs(dot(check(1)[0],Y)),1)
 part.mate.constraints.push(link('coincident',3))
 check(0)
 example(link('center')).check(0)
})
test('Duplicate, opposing and almost identical planes count once',()=>{
 const {check}=example(link('coincident'),link('coincident',5,'side'),link('distance',6))
 for(const b of check(2))near(dot(b,Z),0)
})
test('Concentric cylinders follow the actual shaft axis and stop at axial contact',()=>{
 const {check,part}=example(link('cylinder',7))
 near(Math.abs(dot(check(1)[0],tilt)),1)
 part.mate.constraints.push(link('coincident',1,'side'))
 near(Math.abs(dot(check(1)[0],tilt)),1)
 part.mate.constraints.push(link('distance',2))
 check(0)
 example(link('cylinder',7),link('cylinder',8,'side')).check(0)
 example(link('cylinder',8),link('coincident',1)).check(0)
})
test('Parallel, perpendicular and angle constraints do not lock translation',()=>{
 example(link('parallel')).check(3)
 example(link('perpendicular',1,'base',{targetFace:2})).check(3)
 example(link('angle',2,'base',{targetFace:4,angle:Math.acos(.6)*180/Math.PI})).check(3)
 example(link('coincident'),link('parallel',3)).check(2)
})
test('Missing geometry, broken references and malformed modes never become free movement',()=>{
 for(const args of [[],[{},{}],[{components:[null]},{components:[]}]]){
  assert.equal(analyze(...args).basis.length,0)
 }
 for(const row of [link('unknown'),link('angle'),link('parallel',64),link('distance',1,'missing'),
  link('cylinder',1),link('coincident',1,'moving'),link('distance',1,'base',{offset:Infinity}),
  link('coincident',1,'base',{targetFace:2})])example(row).check(0)
 const {part,mesh,check}=example(link('coincident'))
 mesh.planes[0].normal=[0,0,0];check(0)
 mesh.planes[0].normal=[1,Infinity,0];check(0)
 part.mate.constraints=[];check(0)
 part.mate={mode:'set',constraints:[null]};check(0)
 part.mate=null;mesh.components[0].position=[0,0,NaN];check(0)
})
