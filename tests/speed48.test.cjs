'use strict'
const test=require('node:test'), assert=require('node:assert/strict')
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm')
const source=fs.readFileSync(path.join(__dirname,'../ui/slice46.js'),'utf8')
const profile={
 outer:120,inner:150,infill:200,travel:500,flow:21,accel:10000,minLayer:8,
 process:'Standard <0.30>',filament:'PLA & test',sourceLayer:.3
}
const profiles={
 'cc:0.6:0.30:PLA':{
  balanced:{...profile,outer:95,flow:16.875},efficient:profile,orca:profile,classic:{...profile,outer:32,flow:7.5}
 },
 'cc:0.6:0.20:PLA':{balanced:{...profile,sourceLayer:.18,flow:15}}
}
// Expose the pure view helpers only in this isolated test context.
const ctx={
 window:{},Workspace26:{header:()=>''},Paths46:{legend:[]},I:()=>'',
 esc:s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'),
 kv:(k,v)=>k+' '+v+'\n'
}
Object.assign(ctx,{performance,TextEncoder,TextDecoder,Blob})
vm.runInNewContext(source.replace('return {open}', 'return {open,presets,speedPreview,layout,report,compareAxes,comparisonReport,readSummary}'),ctx)
const {presets,speedPreview,layout,report,compareAxes,comparisonReport,readSummary}=ctx.window.Slice46
test('Speed panel keeps the support shortcut and defaults to automatic balanced flow',()=>{
 const html=layout()
 assert.match(html,/data-s46="smooth"/)
 assert.match(html,/name="speedMode"/)
 assert.match(html,/value="efficient">Verimli · Kısa yollar/)
 assert.match(html,/data-s46="axes"/)
 assert.match(html,/data-s46="apply-axis"/)
 assert.match(html,/data-s46="cancel-axes"/)
 assert.match(html,/name="maxFlow" min="0" max="40" step="0.1"/)
 assert.equal(presets.speedMode,'balanced')
 assert.equal(presets.maxFlow,0)
 const a=speedPreview(profiles,presets)
 assert.match(a.targets,/>95</)
 assert.match(a.limit,/16,875 mm³\/sn/)
 assert.match(a.source,/PLA &amp; test/)
 assert.match(a.source,/Standard &lt;0.30&gt;/)
 assert.match(a.source,/8 sn/)
 assert.doesNotMatch(a.source,/Katman yüksekliği/)
})
test('Manual limits only lower the cap and nozzle or layer changes cannot reuse stale targets',()=>{
 const preview=overrides=>speedPreview(profiles,{...presets,...overrides})
 assert.match(preview({speedMode:'orca',maxFlow:40}).limit,/21 mm³\/sn/)
 assert.match(preview({speedMode:'efficient'}).limit,/21 mm³\/sn/)
 assert.match(preview({speedMode:'orca',maxFlow:12.3}).limit,/12,3 mm³\/sn/)
 assert.match(preview({speedMode:'classic',maxFlow:20}).limit,/7,5 mm³\/sn/)
 assert.match(preview({layer:.20}).source,/0,18 mm.*0,20 mm/)
 assert.equal(preview({nozzle:.4}).targets,'')
 assert.equal(preview({material:'PETG'}).targets,'')
 assert.equal(preview({printer:'p1s'}).targets,'')
 assert.equal(speedPreview(undefined,presets).targets,'')
})
function packet(stats){
 const info=Buffer.from(JSON.stringify(stats))
 const head=Buffer.alloc(8)
 head.writeUInt32LE(info.length,0)
 head.writeUInt32LE(10,4)
 return Buffer.concat([head,info,Buffer.alloc(100000)])
}
test('Streamed summaries tolerate fragmented headers and reject truncated toolpaths',async()=>{
 const stats={seconds:120,grams:5,warnings:['Çıkıntı']}
 const bytes=packet(stats)
 const chunks=[bytes.subarray(0,3),bytes.subarray(3,16),bytes.subarray(16)]
 const s=await readSummary({async read(){return chunks.length?{value:chunks.shift()}:{done:true}}})
 assert.deepEqual({...s,warnings:[...s.warnings]},stats)
 await assert.rejects(readSummary(new Blob([bytes.subarray(0,18)]).stream().getReader()),/eksik/)
})
test('Comparison keeps pose and settings, skips unreliable candidates and waits for explicit acceptance',async()=>{
 const selected={axis:'front',copies:2,gap:8,angle:30,scale:80,x:126,y:122}
 const settings={...presets,brim:3,speedMode:'efficient'}
 const calls=[]
 ctx.Plate46={
  place(_,p){
   assert.equal(p.angle,30)
   assert.equal(p.scale,.8)
   assert.equal(p.brim,3)
   assert.equal(p.copies,2)
   return {...p,faces:[],fits:p.axis!=='bottom',touch:p.axis==='left'?0:20}
  },stl:p=>Buffer.from(p.axis)
 }
 ctx.fetch=async(url,opts)=>{
  assert.equal(url,'slice46')
  const body=Buffer.from(await opts.body.arrayBuffer())
  const end=4+body.readUInt32LE(0)
  assert.deepEqual(JSON.parse(body.subarray(4,end)),settings)
  const axis=body.subarray(end).toString()
  calls.push(axis)
  if(axis==='back')return new Response(JSON.stringify({error:'Kesit açık'}),{status:422})
  return new Response(packet({seconds:axis==='top'?50:80,grams:4,warnings:axis==='top'?['Destek kapalı. Uyarı']:[]}))
 }
 const summary=await compareAxes({},selected,settings,new AbortController(),()=>{},{seconds:100,grams:6})
 assert.deepEqual(calls,['top','back','right'])
 assert.equal(selected.axis,'front')
 assert.equal(summary.best.axis,'right')
 assert.equal(summary.rows.length,6)
 assert.match(comparisonReport(summary),/20 sn daha kısa/)
 assert.match(comparisonReport(summary),/Desteksiz çıkıntı/)
 assert.match(comparisonReport(summary,true),/Uygulandı/)
 const job=new AbortController()
 const partial=await compareAxes({},selected,settings,job,(_,n)=>{if(n===2)job.stop=true},{seconds:100,grams:5})
 assert.equal(partial.rows.length,1)
 assert.equal(partial.stopped,true)
 assert.deepEqual(calls,['top','back','right'])
})
test('Summary includes cooling within print time and the effective output profile',()=>{
 const stats={time:'26 dk',grams:5,meters:1.7,layers:30,nozzleTemp:215,bedTemp:55,
  filament:'PLA',process:'0.30 mm',version:'0.48',
  motion:{...profile,mode:'orca',flow:11.7,printSeconds:1320,setupSeconds:140,
          travelSeconds:100,coolingSeconds:74,travelMm:12345,retracts:32}}
 const html=report(stats,presets)
 assert.match(html,/Orca · Standart/)
 assert.match(html,/11,7 mm³\/sn/)
 assert.match(html,/Baskı 22 dk/)
 assert.match(html,/1 dk 14 sn baskı süresine dahildir/)
 assert.match(html,/Geri çekme 32/)
 assert.doesNotMatch(report({...stats,motion:null},presets),/Süre ve hareketler|undefined|NaN/)
})
