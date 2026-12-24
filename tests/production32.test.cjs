const test=require('node:test'),assert=require('node:assert/strict')
global.window={}
require('../ui/sheet.js')
const {develop,packet32}=window.Sheet
const s={type:'L',w:80,h:20,r:3,k:.4,t:2,length:100},w=develop(s).width
const flat={width:w,length:100,area:w*100,loops:1,cutLength:2*(w+100),
 paths:[['line',0,0,w,0],['line',w,0,w,100],['line',w,100,0,100],['line',0,100,0,0]]}
test('Cutting file contains no bend geometry, reference contains one bend',()=>{
 const files=Object.fromEntries(packet32(s,flat))
 assert(!files['Kesim.dxf'].includes('\r\n8\r\nBEND\r\n'))
 assert(files['Bukum_Referansi.dxf'].includes('\r\n8\r\nBEND\r\n'))
 assert(files['Bukum.csv'].includes('Açı'))
 assert(files['Kontrol.txt'].includes('Net alan'))
})
test('Inconsistent flat dimensions refuse the export',()=>{
 assert.throws(()=>packet32(s,{...flat,width:w+1}),/eşleşmiyor/)
 assert.throws(()=>packet32(s,{...flat,paths:[]}),/doğrulanamadı/)
})

test('42 · panel warnings respect suppression and active contour selection',()=>{
 const {warnings42,advice42}=window.Sheet
 const cut={kind:'extrude',mode:'cut',profile:{type:'circle'},innerProfiles:[{type:'ellipse'}],length:1}
 assert.equal(warnings42(s,[cut]).length,2)
 assert.match(advice42(s,[cut]),/2. kontur/)
 assert.equal(advice42(s,[{...cut,node:{off:true}}]),'')
 assert.equal(advice42(s,[{...cut,end:'through',regions:[0]}]),'')
 assert.equal(advice42({...s,outline:{}},[{...cut,length:2}]),'')
})
test('42 · shop limits are opt-in and compare against unrounded readings',()=>{
 const {gaps42}=window.Sheet
 const sample={...flat,bendGaps32:[{gap:1.999,x:5,y:6,side:'left'}],walls42:{edge:2.5,between:3}}
 const limits={bend:2,edge:2.5,between:4}
 assert.deepEqual(gaps42(sample).map(g=>g.low),[false,false,false])
 assert.deepEqual(gaps42(sample,limits).map(g=>g.low),[true,false,true])
 const report=Object.fromEntries(packet32(s,sample,limits))['Kontrol.txt']
 assert.equal(report.match(/SINIRIN ALTINDA/g).length,2)
})
