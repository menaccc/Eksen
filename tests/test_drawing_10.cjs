/* Headless checks for the pure drawing, layout and table pipeline. */
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const code=fs.readFileSync(require('node:path').join(__dirname,'../ui/drawing.js'),'utf8')
const context={
 window:{},System9:{value:{template:'A4',projection:'1'}},
 project:{name:'Kol & Gövde'},Documents:{effective:()=>({Fabrika:'Yıldız'})},
 esc:s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;'),
 model:()=>({}),mesh:{camModel:{features:[
 {type:'hole',x:8,y:7,d:5,through:true,steps:[{d:11,depth:3},{d:8,depth:5}]},
 {type:'hole',x:5,y:6,d:4,through:false,depth:9,sink:{d:9,angle:90}}
 ]}}
}
vm.runInNewContext(code.replace('window.Drawing={open,normalize}', 'window.Drawing={normalize,plan,render,tabulate,selectedViews,request,mergeRanges,annotation,refs}'),context)
const d=context.window.Drawing
const helper={}
vm.runInNewContext(code.replace('window.Drawing={open,normalize}', 'window.line=magneticPositions'),{window:helper})
const marks=[{tool:'balloon',tail:[5,1]},{tool:'balloon',tail:[2,4]},{tool:'balloon',tail:[5,2]}]
const line=helper.line({magnetic:true,magX:20,magY:10,magEndX:20,magEndY:70,items:marks},{issues:[]})
assert.equal(line.get(marks[1])[1],70)
assert.equal(line.get(marks[2])[1],40)
const clean=o=>d.normalize({sheets:[o]}).sheets[0]
let sheet=clean({table:'general',content:'A|B|C|D|E|F\n1,5|3|=A2*(B2+1)|=C2/2|=F2|=E2\n2|8|=TOPLA(A2:B3)|=SUM(C2;B2)|=D3/0|=X9\n=MIN(A2:B3)|=MAX(A2:B3)|=ORTALAMA(B2:B3)|=B45|=1+2*3|=globalThis.foo()'})
assert.deepEqual(JSON.parse(JSON.stringify(d.tabulate(sheet))).slice(1),[
 ['1,5','3','6','3','#DÖNGÜ','#DÖNGÜ'],
 ['2','8','14,5','9','#DEĞER','#FORMÜL'],
 ['1,5','8','5,5','#ADRES','7','#FORMÜL']
])
sheet=clean({blockStyle:'grid',blockText:'Parça={ad}|İşletme={Fabrika}\nBirim=mm',bottomMargin:13,grid:true,zonesX:9,zonesY:7,reverseY:true,frameWidth:.6,
 table:'general',content:'A|B|C\n1|2|3\n4|5|6',merges:'A2:B3',items:[
 {tool:'polyHatch',xy:[60,12],tail:[20,10],knots:[[25,25],[44,20]],points:[],incline:31},
 {tool:'multiLeader',xy:[90,25],tail:[11,12],knots:[[14,25],[25,30]],points:[],note:'Ölçü <1>'},
 {tool:'weld',xy:[82,24],tail:[80,16],points:[],weldKind:'vee',method:'TIG',bead:55,note:'kök'},
 {tool:'zone',xy:[30,30],tail:[12,11],points:[]}
 ]})
const p=d.plan({},sheet),svg=d.render({},p,{...sheet,index:1,total:1})
for(const check of ['Kol &amp; Gövde','Yıldız','rotate(31)','1   2   4   5','Ölçü &lt;1>','G1','55 mm'])assert.ok(svg.includes(check),check)
assert.ok(!/NaN|undefined|Infinity/.test(svg))
assert.deepEqual(JSON.parse(JSON.stringify(clean(sheet))),JSON.parse(JSON.stringify(sheet)))
assert.throws(()=>d.mergeRanges({...sheet,merges:'A2:B3 A2:B2'},d.tabulate(sheet),3))
assert.throws(()=>d.mergeRanges({...sheet,breakAt:1},d.tabulate(sheet),3))
let weld=d.tabulate({...sheet,table:'weld',weldLinked:true})
assert.equal(weld[1].join('|'),'1|V alın|55|TIG|kök')
let holes=d.tabulate({...sheet,table:'hole'})
assert.equal(holes[1][5],'⌴ Ø11 ↧3 / ⌴ Ø8 ↧5')
assert.equal(holes[2][5],'⌵ Ø9 × 90°')
const detail=clean({layout:'detail',view:'top',cropRect:true,cropW:12,cropH:8,detailX:2,detailY:3,items:[
 {tool:'radius',xy:[120,60],points:[[1,0,8]],view:'detail'},
 {tool:'centerline',xy:[130,70],points:[[0,0],[1,0]],view:'detail'}]})
const views=d.selectedViews({top:{visible:'M0 0L1 0',centers:[],anchors:[[0,0],[1,0],[30,30]],arcs:[],radii:[[1,0,8]]}},detail)
assert.equal(views.detail.anchors.length,2)
const clip=d.render(views,d.plan(views,detail),{...detail,index:1,total:1})
assert.ok(clip.includes('R4')&&clip.includes('stroke-dasharray="8 1.5 1.5 1.5"')&&clip.includes('<clipPath'))
context.model=()=>({components:[{id:'p1'},{id:'p2'}]})
const explosion=clean({layout:'explode',customExplode:true,displacements:[{id:'p2',offset:[1,2,-5]}]})
assert.deepEqual(JSON.parse(JSON.stringify(d.request(explosion).offsets)),[[0,0,0],[1,2,-5]])
console.log('Drawing 0.10 · SVG, tables, formulas, crop, welds, linked hole profiles, assembly offsets and normalization OK')
