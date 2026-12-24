const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const win={}; let pending;
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../ui/view.js'),'utf8'),{
 window:win,AbortController,setTimeout(fn){pending=fn;return 1},clearTimeout(){pending=null}
});
const P=win.CadView.prototype;
function fixture(n,repeat=1){
 const mesh={vertices:[],faces:[],components:[]};
 for(let i=0;i<n;i++){
   const base=mesh.vertices.length,x=i*2;
   mesh.vertices.push([x,0,0],[x+1,0,1],[x,1,1]);
   mesh.components.push({faceStart:mesh.faces.length,faceCount:repeat});
   for(let t=0;t<repeat;t++)mesh.faces.push([base,base+1,base+2]);
 }
 const c={save(){},restore(){},beginPath(){},stroke(){},lineTo(){},moveTo(){},fillText(){},setTransform(){},clearRect(){},drawImage(){}};
 const events={}, canvas={id:'view',style:{},width:1000,height:700,addEventListener:(n,f)=>events[n]=f,setPointerCapture(){},getBoundingClientRect:()=>({left:0,top:0})};
 const v=Object.assign(Object.create(P),{
   mesh,components:new Map(Array.from({length:n},(_,i)=>[i,1])),lo:[0,0,0],hi:[n*2,1,1],
   canvas,ctx:c,base:{getContext:()=>c},W:1000,H:700,ratio:1,moves:[],pointers:new Map(),
   changed:true,yaw:0,elevation:0,axes(){},geometry(){this.full=(this.full??0)+1},shadow(){},
   floor(){},triad(){},edgeHighlights(){},remember(){},path(){},
   invalidate(){this.changed=true},project(p){this.projections=(this.projections??0)+1;return p}
 });
 return {v,mesh,events};
}
test('large assembly navigation restores the original detailed renderer on release',()=>{
 const {v,mesh,events}=fixture(300,100);
 v.bind(); const e={button:0,pointerId:1,preventDefault(){},clientX:50,clientY:50};
 events.pointerdown(e);events.pointermove({...e,clientX:60});v.draw();
 assert.equal(v.projections,2400);assert.equal(v.full,undefined);
 events.pointerup(e);v.draw();assert.equal(v.full,1);assert.equal(v.mesh,mesh);
 assert.equal(mesh.faces.length,30000);
});
test('wheel idle and cancel restore full geometry; wheel keeps detail in CAM',()=>{
 const {v,events}=fixture(300);
 v.beginNav41(true);assert.ok(pending);pending();assert.equal(v.navMoving41,false);
 v.bind();const e={button:1,pointerId:1,preventDefault(){},clientX:20,clientY:20};
 events.pointerdown(e);events.pointermove({...e,clientY:40});assert.ok(v.navMoving41);
 events.pointercancel(e);assert.equal(v.navMoving41,false);
 v.moves=[[0,0,0]];v.beginNav41();assert.equal(v.navMoving41,false);
 v.moves=[];v.section={axis:0};v.beginNav41();assert.equal(v.navMoving41,false);
});
test('small models retain full detail; the 20k proxy is bounded',()=>{
 const small=fixture(20).v;small.beginNav41();small.draw();assert.equal(small.full,1);
 const big=fixture(20000).v;big.beginNav41();big.draw();assert.ok(big.navBoxes41.length>1&&big.navBoxes41.length<=1000)
 assert.equal(big.projections,big.navBoxes41.length*8);
});

test('hidden components do not collapse visible boxes or trigger LOD alone',()=>{
 const {v,mesh}=fixture(300)
 mesh.components[0].faceCount=0
 v.beginNav41();assert.equal(v.navBoxes41.length,299)
 v.endNav41();v.navBoxes41=undefined
 mesh.components.slice(1,-1).forEach(c=>c.faceCount=0);v.beginNav41();assert.ok(!v.navMoving41)
})
test('selected detail and movement stay available with simplified background',()=>{
 const {v,mesh}=fixture(300)
 mesh.components.forEach((c,i)=>{c.id='c'+i;c.edgeCount=0;c.edgeStart=0})
 v.components=new Map(mesh.components.map(c=>[c.id,1]))
 v.selected='c1';v.onMateFace=()=>{};v.beginNav41()
 assert.equal(v.navBoxes41.length,299);assert.equal(v.detail42[0].id,'c1')
 v.moving26={id:'c2'};v.navigation42();assert.equal(v.navBoxes41.length,298)
 v.full42=true;assert.equal(v.navigation42(),false)
})
