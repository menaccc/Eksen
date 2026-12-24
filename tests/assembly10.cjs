'use strict'
// No DOM or network needed. Exercise transforms used by the preview and submitted model.
const assert=require('node:assert/strict')
global.window={}
require('../ui/assemblytools.js')
const {arrayPoses,deltaPose,matrix,angles,axisMatrix}=window.AssemblyTools.geometry
const approx=(a,b)=>assert.ok(a.length===b.length&&a.every((x,i)=>Math.abs(x-b[i])<1e-7),JSON.stringify({a,b}))
for(const v of [[0,0,0],[60,-89,457],[-55,90,90],[37,-90,11],[180,96,13]]){
 const a=matrix(v);approx(matrix(angles(a)).flat(),a.flat())
}
const origin={position:[20,0,10],rotation:[0,0,90]}
const defaults={mode:'delta',p0:2,p1:10,p2:8,a0:0,a1:0,a2:90}
const d=deltaPose(defaults,origin)
approx(d.map([30,0,10]),[22,20,18])
approx(deltaPose({...defaults,mode:'absolute'},origin).map([30,0,10]),[12,10,8])
const axis={mode:'axis',o0:10,o1:0,o2:0,n0:0,n1:0,n2:4,turn:90}
approx(deltaPose(axis,origin).map(origin.position),[10,10,10])
approx(deltaPose({...axis,n0:1,n1:1,n2:1,turn:120},origin).map([11,0,0]),[10,1,0])
assert.throws(()=>axisMatrix([0,0,0],90))
const linear={kind:'linear',count:4,axis:'other',d0:3,d1:4,d2:0,step:20}
const line=arrayPoses(linear,origin)
approx(line.rows[2].position,[56,48,10]);approx(line.rows[2].local,[48,-36,0])
approx(line.spec.axis,[.8,-.6,0])
const circle={kind:'circle',count:4,axis:'Z',cx:0,cy:0,cz:0,angle:90,spin:true}
const ring=arrayPoses(circle,origin)
approx(ring.rows[0].position,[0,20,10]);approx(ring.rows[1].position,[-20,0,10])
approx(ring.rows[0].relative,[0,0,90])
approx(arrayPoses({...circle,spin:false},origin).rows[0].relative,[0,0,0])
approx(arrayPoses({...circle,axis:'X'},origin).rows[0].position,[20,-10,0])
assert.throws(()=>arrayPoses({...circle,angle:180},origin))
assert.throws(()=>arrayPoses({...circle,cx:20},origin))
assert.throws(()=>arrayPoses({...linear,step:0},origin))
const path={kind:'path',count:4,path:'30 0 0\n30 0 30'}
const along=arrayPoses(path,origin)
approx(along.rows[0].position,[40,0,10])
approx(along.rows[1].position,[50,0,20])
approx(along.spec.points[1],[0,-30,30])
assert.throws(()=>arrayPoses({...path,path:'0 0 0'},origin))
assert.throws(()=>arrayPoses({...path,path:'20 0 0\n10 0 NaN'},origin))
const {stepFrames,transform}=window.AssemblyTools.geometry
const parts=[{id:'a',center:[0,0,0]},{id:'b',center:[10,0,3]},{id:'c',center:[10,0,5]}]
const step={members:['b','c'],kind:'linear',distance:12,angle:0,reference:'a',axis:'Z'}
const sequence=stepFrames(parts,[step,{...step,kind:'rotate',angle:90},{...step,kind:'radial',distance:5}])
approx(transform(sequence[20][1],parts[1].center),[10,0,15])
approx(transform(sequence[40][1],parts[1].center),[0,10,15])
approx(transform(sequence[60][1],parts[1].center),[0,15,15])
approx(transform(sequence[60][2],parts[2].center),[0,15,17])
approx(transform(sequence[60][1],[11,0,3]),[0,16,15])
approx(transform(sequence[60][0],[1,2,3]),[1,2,3])
assert.throws(()=>stepFrames(parts,[{...step,kind:'radial',members:['a']}]))
console.log('Assembly transforms, relative linear, circular and path arrays, sequenced explosions OK')
