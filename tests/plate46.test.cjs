'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const window={}
new Function('window',fs.readFileSync(path.join(__dirname,'../ui/plate46.js'),'utf8'))(window)
const {read,place,stl,MAX_FACES}=window.Plate46
const near=(a,b,tol=1e-5)=>assert.ok(Math.abs(a-b)<=tol,a+' ≠ '+b)
function block(w=20,h=10,d=6,x=-100,y=200,z=50){
 const pts=Array.from({length:8},(_,i)=>[x+(i&1?w:0),y+(i&2?h:0),z+(i&4?d:0)])
 const sides=[[0,2,3,1],[4,5,7,6],[0,1,5,4],[2,6,7,3],[1,3,7,5],[0,4,6,2]]
 let text='solid test\n'
 for(const [a,b,c,e] of sides)for(const face of [[a,b,c],[c,e,a]]){
  text+='facet normal 0 0 0\nouter loop\n'
  for(const i of face)text+='vertex '+pts[i].join(' ')+'\n'
  text+='endloop\nendfacet\n'
 }
 return text+'endsolid test\n'
}
const source=read(Buffer.from(block()))
test('Both STL encodings preserve faces and arbitrary world coordinates',()=>{
 assert.equal(source.vertices.length,8)
 assert.equal(source.faces.length,12)
 assert.deepEqual(source.bounds,[[-100,200,50],[-80,210,56]])
 const plate=place(source,{x:27,y:90})
 const bytes=stl(plate)
 assert.equal(bytes.byteLength,84+12*50)
 new Uint8Array(bytes).set(Buffer.from('solid'))
 const parsed=read(bytes)
 assert.deepEqual(parsed.bounds,[[17,85,0],[37,95,6]])
 assert.deepEqual(parsed.vertices,plate.vertices)
 assert.deepEqual(parsed.faces,plate.faces)
 assert.equal(new DataView(bytes).getFloat32(92,true),-1)
})
test('Six upward directions preserve handedness and place the lowest face on the bed',()=>{
 const expected={top:[20,10,6],bottom:[20,10,6],front:[20,6,10],back:[20,6,10],right:[6,10,20],left:[6,10,20]}
 const corners={top:[-10,-5,0],bottom:[-10,5,6],front:[-10,-3,10],back:[-10,3,0],right:[3,-5,0],left:[-3,-5,20]}
 for(const [axis,dims] of Object.entries(expected)){
  const p=place(source,{axis,scale:2})
  assert.deepEqual(p.dims,dims.map(v=>v*2))
  assert.deepEqual(p.vertices[0],corners[axis].map((v,k)=>v*2+(k===2?0:128)))
  assert.equal(p.touch,dims[0]*dims[1]*4)
  assert.equal(p.risky,0)
  assert.equal(p.facePlanes.filter(x=>x===2).length,2)
  assert.equal(p.bounds[0][2],0)
  assert.equal(p.fits,true)
 }
})
test('Spin around the plate Z axis and calculate the true rotated envelope',()=>{
 const p=place(source,{angle:90,x:50,y:60})
 assert.deepEqual(p.dims,[10,20,6])
 assert.deepEqual(p.vertices[0],[55,50,0])
 const a=place(source,{angle:-45})
 near(a.dims[0],30/Math.sqrt(2))
 near(a.dims[1],a.dims[0])
 const b=read(stl(a))
 for(let k=0;k<3;k++)for(let i=0;i<2;i++)near(b.bounds[i][k],a.bounds[i][k])
 assert.deepEqual(source.bounds,[[-100,200,50],[-80,210,56]])
})
test('Copies form a centered grid with room for brims, including partial rows',()=>{
 const p=place(source,{copies:5,brim:5,gap:2})
 assert.equal(p.gap,11)
 assert.deepEqual(p.partDims,[20,10,6])
 assert.deepEqual(p.dims,[51,52,6])
 assert.equal(p.touch,1000)
 assert.equal(p.faces.length,60)
 assert.equal(p.vertices.length,40)
 assert.equal(p.facePlanes.filter(n=>n===2).length,10)
 assert.equal(p.vertices[32][0],118)
 assert.deepEqual(read(stl(p)).bounds,p.bounds)
 const line=place(read(Buffer.from(block(140,10,10))),{copies:8})
 assert.equal(line.cols,1)
 assert.equal(line.rows,8)
 assert.equal(line.fits,true)
})
test('Reject both excluded corners, excess height, edge spill and oversized copy plans',()=>{
 const options=[{x:240,y:10},{x:20,y:10,printer:'p1s'},{x:12,brim:3},{x:128,y:3},{x:246,brim:2},{copies:16,scale:5}]
 for(const opts of options){
  const p=place(source,opts)
  assert.equal(p.fits,false,JSON.stringify(opts))
  assert.throws(()=>stl(p))
 }
 assert.equal(place(source,{x:236,y:10}).fits,true)
 assert.equal(place(source,{x:235,y:10,brim:2}).fits,false)
 assert.equal(place(source,{x:30,y:10,brim:2,printer:'p1s'}).fits,true)
 const tall=read(Buffer.from(block(20,10,251)))
 assert.equal(place(tall,{printer:'cc'}).fits,true)
 assert.equal(place(tall,{printer:'p1s'}).fits,false)
})
test('An elevated lower face is an overhang, separate from bed contact',()=>{
 const p=place(read(Buffer.from(block()+block(24,6,6,-102,202,60))))
 assert.equal(p.risky,144)
 assert.equal(p.touch,200)
 assert.equal(p.facePlanes.filter(n=>n===1).length,2)
})
test('Bad geometry and invalid options are rejected without partial import',()=>{
 for(const text of ['',block().replace('vertex','foo'),block().replace('200','1e309'),block().replace('endsolid',''),block(0,0,0)]){
  assert.throws(()=>read(Buffer.from(text)))
 }
 const bytes=stl(place(source))
 assert.throws(()=>read(bytes.slice(0,-1)))
 new DataView(bytes).setFloat32(96,NaN,true)
 assert.throws(()=>read(bytes))
 for(const opts of [{x:NaN},{y:Infinity},{brim:-1},{scale:0},{gap:-2},{axis:'valueOf'},{copies:17},{copies:1.2},{printer:'?'}]){
  assert.throws(()=>place(source,opts))
 }
})
test('Dense STL stays intact beyond 30k triangles, with the total preview budget enforced',()=>{
 const tile=new Uint8Array(stl(place(source)),84),count=2600
 const buf=new ArrayBuffer(84+tile.length*count),view=new Uint8Array(buf)
 new DataView(buf).setUint32(80,count*12,true)
 for(let i=0;i<count;i++)view.set(tile,84+tile.length*i)
 const dense=read(buf)
 assert.equal(place(dense).faces.length,31200)
 assert.throws(()=>place(dense,{copies:Math.floor(MAX_FACES/dense.faces.length)+1}))
})
