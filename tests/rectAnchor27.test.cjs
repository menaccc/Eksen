'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {resize,sync}=require('../ui/rectAnchor27.js')

test('R keeps the first picked vertex in all quadrants for both edge dimensions',()=>{
 for(const sx of [1,-1])for(const sy of [1,-1]){
  const start=[[12,9],[12+40*sx,9+30*sy]]
  const width=resize(start,false,{w:60})
  assert.deepEqual(width,[[12,9],[12+60*sx,9+30*sy]])
  assert.deepEqual(resize(width,false,{h:24}),[[12,9],[12+60*sx,9+24*sy]])
  assert.deepEqual(start,[[12,9],[12+40*sx,9+30*sy]])
 }
})

test('Shift+R holds the original center and axis signs during repeated resizing',()=>{
 const from=[[30,-30],[-10,10]]
 const wider=resize(from,true,{w:60})
 assert.deepEqual(wider,[[40,-30],[-20,10]])
 assert.deepEqual(resize(wider,true,{w:60,h:30,x:10,y:-10}),[[40,-25],[-20,5]])
})

test('Panel edit updates center fields and Apply keeps the newly anchored rectangle',()=>{
 const result=resize([[0,0],[40,30]],false,{x:20,y:15,w:60,h:30})
 assert.deepEqual(result,[[0,0],[60,30]])
 const fields=['x','y','w','h'].map((prop,i)=>({
  dataset:{prop},value:['20','15.00','60.0','30'][i],
  get valueAsNumber(){return Number(this.value)}
 }))
 sync(result,fields)
 assert.deepEqual(fields.map(el=>el.value),['30','15.00','60.0','30'])
 const params=Object.fromEntries(fields.map(el=>[el.dataset.prop,el.valueAsNumber]))
 assert.deepEqual(resize(result,false,params),result)
})

test('Explicit center edits translate a rectangle and subsequent width edits keep its new corner',()=>{
 const translated=resize([[0,0],[40,30]],false,{x:5,y:-7,w:40,h:30})
 assert.deepEqual(translated,[[-15,-22],[25,8]])
 assert.deepEqual(resize(translated,false,{w:60}),[[-15,-22],[45,8]])
 const x={dataset:{prop:'x'},value:'5.'}
 x.ownerDocument={activeElement:x}
 sync(translated,[x])
 assert.equal(x.value,'5.')
})

test('Numeric creation respects the first pick and handles a form without a picked point',()=>{
 const fields={x:7,y:8,w:50,h:24}
 assert.deepEqual(resize([[7,8]],false,fields),[[7,8],[57,32]])
 assert.deepEqual(resize([[2,3]],false,fields),[[7,8],[57,32]])
 assert.deepEqual(resize([[7,8]],true,fields),[[-18,-4],[32,20]])
 assert.deepEqual(resize([],false,fields),[[-18,-4],[32,20]])
})

test('Re-reading rounded center fields never drifts a half-micron offset rectangle',()=>{
 const precise=[[0,0],[40.000001,30.000001]]
 for(const centered of [true,false]){
  const same=resize(precise,centered,{x:20.000001,y:15.000001,w:40.000001,h:30.000001})
  assert.deepEqual(same,precise)
 }
})
