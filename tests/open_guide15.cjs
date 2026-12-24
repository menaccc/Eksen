'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),vm=require('node:vm')
const context={window:{}}
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../ui/sketch.js'),'utf8').replace('window.SketchPad=','window.pathTest=openGuidePath;window.SketchPad='),context)
const pick=context.window.pathTest, apt=(a,b)=>({kind:'line',points:[a,b]})
const a=[0,0],b=[4,0],c=[4,5],d=[9,5],x=[9,-4]
const chain=[apt(d,c),apt(b,c),apt(a,b)]
assert.deepEqual(JSON.parse(JSON.stringify(pick(chain,1))),[a,b,c,d])
assert.throws(()=>pick([...chain,apt(c,x)],1),/çatallanıyor/)
assert.throws(()=>pick([...chain,apt(d,a)],1),/kapalı/)
assert.deepEqual(JSON.parse(JSON.stringify(pick([apt(a,b),apt(c,d)],0))),[a,b])
console.log('Open guide walk: both directions, branches and closed wire rejected')
