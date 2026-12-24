/* ARI-031. Right-to-left crossing boxes intersect edges and triangle interiors. */
require('./session9.js')(async({page,assert,cmd,read,$})=>{
 const tools=$('#pick9Tools'),kind=$('#pick9Kind'),rubber=$('#pick9Rubber')
 await page.evaluate(()=>view.setView('top'))
 const original=await read()
 const clear=async()=>{
  if(await $('#multiClear9').isVisible())await $('#multiClear9').click()
  await $('#selection9').waitFor({state:'hidden'})
 }
 const sweep=async(k,box,ctrl=false)=>{
  await cmd('pick9');await tools.waitFor()
  await kind.selectOption(k)
  const [start,end]=await page.evaluate(([x0,y0,x1,y1])=>{
   const r=document.getElementById('view').getBoundingClientRect()
   return [[x0,y0],[x1,y1]].map(([x,y])=>{
    const p=view.project([x,y,0])
    return [Math.round(r.left+p[0]),Math.round(r.top+p[1])]
   })
  },box)
  assert(start[0]>end[0]&&start[1]<end[1],'Crossing must be dragged right to left')
  await page.mouse.move(...start)
  if(ctrl)await page.keyboard.down('Control')
  await page.mouse.down()
  try{
   await page.mouse.move(...end,{steps:6})
   await rubber.waitFor({state:'visible'})
   const color=await rubber.evaluate(el=>getComputedStyle(el).borderTopColor)
   const [r,g,b]=color.match(/[0-9.]+/g).map(Number)
   assert(g>r&&g>b,'Expected green crossing border, got '+color)
  }finally{
   await page.mouse.up()
   if(ctrl)await page.keyboard.up('Control')
  }
  await rubber.waitFor({state:'hidden'});await tools.waitFor({state:'hidden'})
  return $('#selection9 [data-kind9="'+k+'"][data-value9]').evaluateAll(els=>els.map(e=>e.dataset.value9))
 }
 const half=[1,22,-22,-22],rim=[21,3,19,-3],middle=[-52,3,-56,-3],inside=[-41,2,-45,-2]
 const expected=await page.evaluate(()=>{
  const floor=mesh.planes.find(p=>Math.abs(p.origin[0]+43)<.01&&Math.abs(p.origin[2]+8)<.01&&p.normal[2]>.99)?.id
  const triangles=view.tris.filter(t=>t.plane===floor)
  const cornersOutside=triangles.length>0&&triangles.every(t=>t.pts.every(([x,y])=>Math.abs(x+43)>3||Math.abs(y)>3))
  const long=view.edges.filter(e=>e.number>0&&e.poly.length===2&&e.poly.every(([x,y])=>Math.abs(x+54)<.01&&Math.abs(y)>10)&&e.poly[0][1]*e.poly[1][1]<0).map(e=>e.number)
  const rings=view.edges.filter(e=>e.number>0&&e.poly.length>4&&e.poly.every(([x,y])=>Math.abs(Math.hypot(x,y)-20)<.03)).map(e=>e.number)
  const unrelated=[...new Set(view.tris.filter(t=>t.id!=='stock'&&t.id!=='f2').map(t=>t.plane>0?t.plane:-t.source))]
  return {floor,cornersOutside,long,rings,unrelated}
 })
 assert(expected.floor>0&&expected.cornersOutside,'Pocket floor must have no triangulation vertex in test box')
 assert(expected.long.length>=1&&expected.rings.length>=2)
 assert.deepEqual(await sweep('node',half),['f1'])
 assert.deepEqual((await sweep('node',middle,true)).sort(),['f1','f2'])
 assert.deepEqual((await sweep('node',rim,true)).sort(),['f1','f2'])
 assert.deepEqual(await sweep('node',inside),['f2'])
 await clear()
 console.log('ARI-031 half bore, narrow strips, Ctrl union with deduplication and replacement OK')
 const edgeHits=(await sweep('edge',middle)).map(Number)
 assert.deepEqual(edgeHits.sort(),expected.long.sort(),'Middle of the long pocket walls, both endpoints outside')
 const ringHits=(await sweep('edge',rim)).map(Number)
 for(const id of expected.rings)assert(ringHits.includes(id),'Arc crosses box on edge '+id)
 assert(!ringHits.some(id=>expected.long.includes(id)))
 await clear()
 const faceHits=(await sweep('face',inside)).map(Number)
 assert(faceHits.includes(expected.floor),'Entire box lies inside pocket floor')
 assert(!faceHits.some(id=>expected.unrelated.includes(id)),'Unrelated feature selected')
 await clear()
 const after=await read()
 for(const name of ['tab','dirty','project','historyBack','historyNext'])assert.deepEqual(after[name],original[name])
 console.log('ARI-031 segment crossing without captured endpoints, partial arcs and triangle interior without captured vertices, unchanged project OK')
}).catch(e=>{console.error(e);process.exitCode=1})
