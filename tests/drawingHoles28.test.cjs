// Exercise both drawing commands, keeping real projection coordinates and SVG
// generation. Only the host dialog and the redraw/undo hooks are omitted.
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const src=fs.readFileSync(path.join(__dirname,'../ui/drawing.js'),'utf8')
const commands=src.slice(src.indexOf(' function holePositions(){'),src.indexOf(' function editItem(i){'))
const code=src.replace('window.Drawing={open,normalize}',`
 window.Drawing={run(views,change){
  const o={...blank(),layout:'single',view:'top',scale:2,index:1,total:1}
  const current={views,p:plan(views,o)},active=()=>o,stash=()=>{},refresh=()=>{}
  const warnings=[],info=(message,warn)=>{if(warn)warnings.push(message)}
  ${commands}
  for(let i=0;i<2;i++){placeDimensions();holePositions()}
  if(change){
   const old=normalize(JSON.parse(JSON.stringify({sheets:[o]}))).sheets[0]
   old.items.push(annotation({tool:'text',note:'Elle',view:'top',xy:[60,60],points:[]}))
   change()
   const p=plan(views,old)
   const next=refreshHoles30(old,views,p)
   if(next)Object.assign(old,next)
   return {items:old.items,repeat:!!refreshHoles30(old,views,p),warnings,svg:render(views,p,old),issues:p.issues}
  }
  return {items:o.items,warnings,svg:render(views,current.p,o),rows:tabulate({...o,table:'hole'})}
 }}
`)

function run(mesh,centers,changed){
 const ctx={window:{},mesh,model:()=>mesh.sheetTopHoles?{sheet:{}}:{},
            project:{name:'Deneme'},System9:{value:{template:'A3',projection:'1'}},
            Documents:{effective:()=>({})},esc:s=>String(s)}
 vm.runInNewContext(code,ctx)
 const top={bounds:[-25,-15,25,15],visible:'M-25 -15h50v30h-50Z',hidden:'',tangent:'',
            anchors:[[-25,-15],[-25,15],[25,-15],[25,15],...centers.map(p=>p.slice(0,2))],
            centers,arcs:[],radii:[]}
 return JSON.parse(JSON.stringify(ctx.window.Drawing.run({top},changed?()=>{
  mesh.sheetTopHoles=changed.map(([x,y,d])=>[x,-y,d])
  top.centers=changed
  top.anchors=[...top.anchors.slice(0,4),...changed.map(p=>p.slice(0,2))]
 }:null)))
}

for(const [kind,x] of [['flat',-10],['bent',-6]]){
 test(kind+' sheet produces one 2 × Ø8 callout and three unique dimensions',()=>{
  const holes=[[x,3,8],[x+20,3,8]]
  const result=run({sheetTopHoles:holes},[[x,-3,8],[x+20,-3,8],[0,0,1]])
  assert.deepEqual(result.warnings,[])
  assert.deepEqual(result.items.map(v=>v.tool),['hole','x','x','y'])
  assert.deepEqual(result.items[0].points,[[x,-3,8]])
  assert.deepEqual(result.items.slice(1).map(i=>i.points[1]),[[x,-3],[x+20,-3],[x,-3]])
  assert.match(result.svg,/2 × Ø8 BOYDAN BOYA/)
  assert.equal(result.rows.length,3)
  assert.deepEqual(result.rows[1],[1,String(x),'3','8','Tümü'])
 })
}

test('unmatched projected circles are not inferred to be holes',()=>{
 const result=run({sheetTopHoles:[]},[[0,0,12]])
 assert.equal(result.items.length,0)
 assert.equal(result.rows.length,1)
})

test('ordinary blind holes remain depth-labelled',()=>{
 const features=[-10,10].map(x=>({type:'hole',x,y:0,d:12,through:false,depth:5}))
 const result=run({camModel:{features}},[[-10,0,12],[10,0,12]])
 assert.match(result.svg,/2 × Ø12 ↧5/)
 assert.deepEqual(result.items.map(v=>v.tool),['hole','x','x','y'])
})

test('30 regenerated drawing picks up diameter and centre changes after save and reopen',()=>{
 const old=[[-10,0,8],[10,0,8]],next=[[-9,2,10],[11,2,10]]
 const r=run({sheetTopHoles:old},old,next)
 assert.equal(r.repeat,false)
 assert.equal(r.items.filter(x=>x.tool==='text'&&x.note==='Elle').length,1)
 assert.match(r.svg,/2 × Ø10 BOYDAN BOYA/)
 assert.doesNotMatch(r.svg,/Ø8/)
 assert.deepEqual(r.items.filter(x=>x.tool==='x').map(i=>i.points[1]),[[-9,2],[11,2]])
})
test('30 changing one diameter splits a grouped callout without duplicating existing holes',()=>{
 const old=[[-10,0,8],[10,0,8]]
 const r=run({sheetTopHoles:old},old,[[-10,0,8],[10,0,10]])
 assert.equal(r.items.filter(i=>i.tool==='hole').length,2)
 assert.match(r.svg,/Ø10 BOYDAN BOYA/)
 assert.match(r.svg,/Ø8 BOYDAN BOYA/)
 assert.doesNotMatch(r.svg,/2 × Ø/)
})
