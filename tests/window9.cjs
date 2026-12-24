/* ARI-030. Left-to-right selection windows use fully enclosed geometry only. */
require('./session9.js')(async({page,assert,cmd,read,$})=>{
 const tools=$('#pick9Tools'),kind=$('#pick9Kind')
 const chosen=k=>$('#selection9 [data-kind9="'+k+'"][data-value9]').evaluateAll(els=>els.map(e=>e.dataset.value9))
 const clear=async()=>{
  if(await $('#multiClear9').isVisible())await $('#multiClear9').click()
  await $('#selection9').waitFor({state:'hidden'})
 }
 await page.evaluate(()=>view.setView('top'))
 const original=await read()
 const expected=await page.evaluate(()=>{
  const cylinders=[...new Set(view.tris.filter(t=>t.id==='f1'&&!t.plane&&t.source>0).map(t=>-t.source))]
  const rings=view.edges.filter(e=>e.number&&e.poly.length>4&&e.poly.every(([x,y])=>Math.abs(Math.hypot(x,y)-20)<.03)).map(e=>e.number)
  const floor=mesh.planes.find(p=>Math.abs(p.origin[0]+43)<.01&&Math.abs(p.origin[2]+8)<.01&&p.normal[2]>.99)
  return {cylinders,rings,floor:floor?.id}
 })
 assert(expected.cylinders.length&&expected.rings.length>=2&&expected.floor>0,JSON.stringify(expected))
 const full=[-22,22,22,-22],half=[-22,22,0,-22],pocket=[-56,26,-30,-26]
 let first=true
 const sweep=async(k,box,cancel=false)=>{
  await cmd('pick9');await tools.waitFor()
  if(first){assert.equal(await kind.inputValue(),'face');assert(await $('#pick9Rect').isEnabled());first=false}
  await kind.selectOption(k)
  const [start,end]=await page.evaluate(([x0,y0,x1,y1])=>{
   const canvas=document.getElementById('view'),r=canvas.getBoundingClientRect()
   return [[x0,y0],[x1,y1]].map(([x,y])=>{
    const p=view.project([x,y,0])
    return [Math.round(r.left+p[0]),Math.round(r.top+p[1])]
   })
  },box)
  assert(start[0]<end[0]&&start[1]<end[1],'Window must be dragged left to right')
  await page.mouse.move(...start);await page.mouse.down()
  try{
   await page.mouse.move(...end,{steps:6})
   if(cancel)await page.keyboard.press('Escape')
  }finally{await page.mouse.up()}
  await tools.waitFor({state:'hidden'})
  return chosen(k)
 }
 assert.deepEqual((await sweep('face',full)).map(Number).sort(),expected.cylinders.slice().sort())
 await clear()
 assert.equal((await sweep('face',half)).length,0)
 await clear()
 const picked=(await sweep('face',pocket)).map(Number)
 assert(picked.includes(expected.floor),'Pocket floor must be fully enclosed')
 assert(!picked.some(id=>expected.cylinders.includes(id)))
 await clear()
 console.log('ARI-030 entire central bore wall, half-window exclusion, planar pocket floor and one-shot close OK')
 assert.deepEqual(await sweep('node',full),['f1'])
 await clear()
 assert(!(await sweep('node',half)).includes('f1'))
 await clear()
 const rings=(await sweep('edge',full)).map(Number)
 for(const id of expected.rings)assert(rings.includes(id),'Full ring missing '+id)
 await clear()
 const partial=(await sweep('edge',half)).map(Number)
 assert(expected.rings.every(id=>!partial.includes(id)),'An arc of a ring cannot select the whole edge')
 await clear()
 assert.deepEqual(await sweep('node',full,true),[])
 const after=await read()
 for(const name of ['tab','project','historyBack','historyNext','dirty'])assert.deepEqual(after[name],original[name])
 console.log('ARI-030 left-to-right whole features and edges only, Escape during drag, unchanged model and history OK')
}).catch(e=>{console.error(e);process.exitCode=1})
