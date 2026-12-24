const test=require('node:test')
const assert=require('node:assert/strict')
global.window={}
require('../ui/sheet.js')
require('../ui/bendGeometry26.js')
const {Sheet,BendGeometry26}=window
const basic={type:'U',t:2,k:.4,r:3,w:88,h:34,length:80}
function box(s,centered=false){
 const d=Sheet.develop(s),lo=centered?-d.width/2:d.left.x-d.left.ba-d.left.len,hi=lo+d.width
 const a=s.length/2,t=s.t
 const vertices=[[lo,-a,-t],[hi,-a,-t],[hi,a,-t],[lo,a,-t],[lo,-a,0],[hi,-a,0],[hi,a,0],[lo,a,0]]
 const faces=[[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[2,3,6],[3,7,6],[1,2,6],[1,6,5],[0,4,7],[0,7,3]]
 const edges=[[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]].map(row=>row.map(i=>vertices[i]))
 return {vertices,faces,edges}
}
function close(a,b,eps=1e-7){
 assert.ok(Math.abs(a-b)<eps,a+' differs from '+b)
}
function same(a,b){
 a.forEach((n,i)=>close(n,b[i]))
}
function closed(m){
 const seen=new Map()
 for(const f of m.faces)for(let i=0;i<3;i++){
  const a=f[i],b=f[(i+1)%3]
  assert.notEqual(a,b)
  const key=a+','+b
  assert.ok(!seen.has(key),'edge repeats '+key)
  seen.set(key,true)
 }
 for(const k of seen.keys())assert.ok(seen.has(k.split(',').reverse().join(',')),'missing reverse '+k)
}
test('L, U and Z animation closes the entire original blank and preserves signed flange geometry',()=>{
 for(const type of ['L','U','Z']){
  const s={...basic,type,angle:55,angle2:112,h2:50},raw=box(s)
  const original=JSON.stringify({s,raw})
  const anim=BendGeometry26.prepare(s,raw),d=Sheet.develop(s)
  const flat=anim.frame(0),folded=anim.frame(1)
  close(flat.edges[0].at(-1)[0]-flat.edges[0][0][0],d.width)
  assert.ok(flat.edges[0].length>10)
  closed(folded)
  for(const f of [0,.001,.5,.8,1]){
   const m=anim.frame(f)
   for(const p of m.vertices)for(let i=0;i<3;i++)
    assert.ok(p[i]>=m.bounds[0][i]-1e-6&&p[i]<=m.bounds[1][i]+1e-6)
   for(let j=8;j<12;j++)close(Math.hypot(...m.edges[j][0].map((a,i)=>a-m.edges[j][1][i])),s.t)
  }
  for(const [index,b] of d.bends.entries()){
   const radius=b.direction>0?s.r+s.t:s.r
   const expected=[b.x+b.sign*(radius*Math.sin(b.a)+b.len*Math.cos(b.a)),-s.length/2,
     b.direction*(radius*(1-Math.cos(b.a))+b.len*Math.sin(b.a))-d.top]
   same(folded.edges[0].at(index===0?0:-1),expected)
   same(anim.lines(1)[index][0],Sheet.bendLines(s)[index][0])
  }
  assert.equal(JSON.stringify({s,raw}),original)
 }
})
test('Neutral radius follows actual bend allowance, including explicit deductions, at intermediate angles',()=>{
 const s={...basic,angle:110,ba:7.4,bd2:4}
 const {left:b,top}=Sheet.develop(s)
 const raw=box(s),level=s.t-(b.ba/b.a-s.r)
 raw.edges.push([[b.x,-5,level-s.t],[b.x-b.ba,-5,level-s.t]])
 const anim=BendGeometry26.prepare(s,raw)
 for(const fraction of [1e-8,.2,.6,1]){
  const [x,,z]=anim.frame(fraction).edges.at(-1).at(-1)
  const theta=b.a*fraction,radius=b.ba/theta
  close(b.x-x,radius*Math.sin(theta))
  close(z+top-level,2*radius*Math.sin(theta/2)**2)
 }
})
test('A centered asymmetric blank is transformed back to the sketch plane. Each bend may be driven separately',()=>{
 const s={...basic,type:'Z',angle:48,h2:50,open:true,sketchFrame:{origin:[10,20,30],u:[0,1,0],v:[0,0,1],normal:[1,0,0]}}
 const geom=BendGeometry26.prepare(s,box(s,true),{centered:true}),d=Sheet.develop(s)
 const a=geom.frame([0,1]),b=geom.frame([1,1]),c=geom.frame([0,0])
 same(a.edges[0][0],[10-d.top,20+d.left.x-d.left.ba-d.left.len,30-s.length/2])
 same(a.edges[0].at(-1),b.edges[0].at(-1))
 same(a.edges[0][0],c.edges[0][0])
 assert.notDeepEqual(a.edges[0][0],b.edges[0][0])
 assert.notDeepEqual(a.edges[0].at(-1),c.edges[0].at(-1))
 assert.deepEqual(a.bounds,b.bounds)
 assert.deepEqual(a.bounds,c.bounds)
})
test('A pierced flange retains its slot profile and size as it turns',()=>{
 const s={...basic},raw=box(s),b=Sheet.develop(s).left
 const x=b.x-b.ba-12
 raw.edges.push([[x,-3,0],[x-6,-3,0],[x-6,3,0],[x,3,0],[x,-3,0]])
 const anim=BendGeometry26.prepare(s,raw)
 for(const fraction of [0,.25,.5,.75,1]){
  const loop=anim.frame(fraction).edges.at(-1)
  for(let i=1;i<loop.length;i++)close(Math.hypot(...loop[i].map((n,k)=>n-loop[i-1][k])),6)
 }
 assert.throws(()=>anim.frame(NaN),/geçersiz/)
 assert.throws(()=>BendGeometry26.prepare({...s,type:'P'},raw),/bükümlü/)
})
