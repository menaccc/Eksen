'use strict'
const assert=require('node:assert/strict')
global.window={}
require('../ui/sheet.js')
const {parseTable,matchedRows,bendFromTable,jogOffset,jogWidth,tableText,develop}=window.Sheet
const m={type:'Z',w:100,h:40,t:2,r:3,k:.4,length:150,angle:60,angle2:110}
const csv='Malzeme;t;R;Açı;K;Pay;Düşüm\n"Çelik; ince";2;3;60;0,4;;\n"Çelik; ince";2;3;110;;7,25;\n;2;;;0,35;;'
const data=parseTable(csv)
const picked=matchedRows(data,'ÇELİK; İNCE')
assert.equal(picked.length,2)
assert.equal(matchedRows(data,'Alüminyum')[0].k,.35)
const out=bendFromTable(picked,m)
assert.equal(out.ba,+(Math.PI/3*3.8).toFixed(6))
assert.equal(out.ba2,7.25)
const imported=parseTable(tableText(out))
assert.equal(imported[1].angle,-110)
assert.equal(bendFromTable(imported,m).ba2,out.ba2)
assert.equal(parseTable('t,k\n2,.4')[0].k,.4)
assert.equal(parseTable('t\tR\n1,5\t2')[0].t,1.5)
for(const t of ['t;K\n2;1.1','R\n1','t\n=1+2','t;R;Açı;Pay\n2;3;90;0','t;K;t\n1;0,4;2','t;X\n2;3','t\nNaN'])assert.throws(()=>parseTable(t))
for(const rows of [[],[{t:2,k:.3},{t:2,k:.4}],[{t:2,k:.3,angle:60}]])assert.throws(()=>bendFromTable(rows,m))
for(const angle of [5,40,60,90,120,150]){
 const s={...m,angle}
 assert(Math.abs(jogWidth(s,jogOffset(s))-s.w)<1.e-6)
}
assert.equal(jogWidth({...m,angle:90},20),22)
assert.throws(()=>jogWidth(m,1))
const hole={kind:'rect',panel:'right',x:10,y:50,d:10,l:6,rv:1}
assert.equal(develop({...m,holes:[hole]}).cuts[0].dy,2)
assert.throws(()=>develop({...m,holes:[hole,{...hole,x:12}]}))
assert.throws(()=>develop({...m,holes:[{...hole,rv:4}]}))
assert.equal(develop({...m,vmark:{side:'right',edge:'front',depth:1.5}}).right.front,1.5)
console.log('Sheet 0.10 · allowance tables, jog, cut envelopes and bend marks OK')
