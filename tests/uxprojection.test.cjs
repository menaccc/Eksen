const test=require('node:test')
const assert=require('node:assert/strict')
const {frame,at}=require('../ui/faceSketch.js')
const top={u:[1,0,0],v:[0,1,0],normal:[0,0,1],origin:[18,9,10]}
const side={u:[1,0,0],v:[0,0,1],normal:[0,-1,0],origin:[0,-40,6]}
const near=(p,q)=>assert.ok(Math.hypot(...p.map((n,i)=>n-q[i]))<1e-8, p+' vs '+q)
test('Face origins and signed depths stay in local millimetres',()=>{
 near(at(top,-3,6,8),[15,15,18])
 near(at(side,-12,2,-6),[-12,-34,8])
 near(at(side,4,-2,6),[4,-46,4])
})
test('Normal and oblique projections invert the pointer, including rolls',()=>{
 for(const p of [top,side]){
  const direct=frame(p,p.u,p.v,911,675)
  near(direct.project([21,13]),[21,13])
  for(const t of [0,0.1,0.7,1.3]) for(const roll of [-1.3,0,0.6,2.4]){
   const base=p.v.map((x,i)=>x*Math.cos(t)-p.normal[i]*Math.sin(t))
   const r=p.u.map((x,i)=>x*Math.cos(roll)+base[i]*Math.sin(roll))
   const up=p.u.map((x,i)=>base[i]*Math.cos(roll)-x*Math.sin(roll))
   const f=frame(p,r,up,911,675)
   const center=[455.5,337.5]
   near(f.project(center),center)
   for(const s of [[-12,38],[65,427],[901,654]]){
    const e=f.project(s)
    near(f.inverse(e),s)
    near([f.distance(s,center)],[Math.hypot(e[0]-center[0],e[1]-center[1])])
   }
  }
 }
})
test('A plane seen from behind or edge-on cannot receive a mirrored point',()=>{
 assert.equal(frame(top,top.u,top.normal,800,600),null)
 assert.equal(frame(top,top.u,[0,-1,0],800,600),null)
})