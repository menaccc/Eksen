/* ARI-032. Real drags, concave lassos and automatic closing of the final segment. */
require('./session9.js')(async({page,assert,cmd,read,$})=>{
 const tools=$('#pick9Tools'),kind=$('#pick9Kind'),cross=$('#pick9Cross')
 await page.evaluate(()=>view.setView('top'))
 const original=await read(),volume=await page.evaluate(()=>mesh.volume)
 const clear=async()=>{
  if(await $('#multiClear9').isVisible())await $('#multiClear9').click()
  await $('#selection9').waitFor({state:'hidden'})
 }
 let first=true
 const lasso=async(k,outline,intersect=false,cancel=false)=>{
  await cmd('pick9');await tools.waitFor()
  await kind.selectOption(k)
  await $('#pick9Lasso').click()
  if(first){assert(!(await cross.isChecked()));first=false}
  await cross.setChecked(intersect)
  const [start,...rest]=await page.evaluate(points=>{
   const canvas=document.getElementById('view'),r=canvas.getBoundingClientRect()
   return points.map(([x,y])=>{
    const p=view.project([x,y,0])
    return [Math.round(r.left+p[0]),Math.round(r.top+p[1])]
   })
  },outline)
  await page.mouse.move(...start);await page.mouse.down()
  try{
   // Deliberately omit the closing segment. The tool must supply it on release.
   for(const [x,y] of rest)await page.mouse.move(x,y,{steps:4})
   if(cancel)await page.keyboard.press('Escape')
  }finally{await page.mouse.up()}
  await tools.waitFor({state:'hidden'})
  return $('#selection9 [data-kind9="'+k+'"][data-value9]').evaluateAll(rows=>rows.map(r=>r.dataset.value9))
 }
 // The bounding box contains all of f3, but the notch excludes that pocket.
 const outline=[[-23,-27],[57,-27],[57,-25],[26,-25],[26,25],[57,25],[57,27],[-23,27]]
 const third=original.project.model.features.find(x=>x.id==='f3')
 assert(third.x-third.w/2>26&&third.x+third.w/2<57&&Math.abs(third.y)+third.h/2<25)
 assert.deepEqual(await lasso('node',outline),['f1'])
 await clear()
 assert.deepEqual(await lasso('node',outline,true),['f1'])
 await clear()
 console.log('ARI-032 concave lasso and automatic closure select the bore, excluding a pocket inside the bounding box OK')
 // x=-54, y=-16..16. The notch removes the middle 10 mm of this straight edge.
 const notch=[[-59,-21],[-49,-21],[-49,21],[-59,21],[-59,5],[-52,5],[-52,-5],[-59,-5]]
 const straight=await page.evaluate(()=>view.edges.filter(e=>e.number>0&&e.poly.length===2&&
  e.poly.every(([x,y])=>Math.abs(x+54)<.01&&Math.abs(y)>10&&Math.abs(y)<20)&&e.poly[0][1]*e.poly[1][1]<0).map(e=>e.number))
 assert(straight.length>0)
 const enclosed=(await lasso('edge',notch)).map(Number)
 for(const id of straight)assert(!enclosed.includes(id),'Both endpoints inside do not imply full containment')
 await clear()
 const touched=(await lasso('edge',notch,true)).map(Number)
 for(const id of straight)assert(touched.includes(id),'Crossing mode must accept the partially enclosed edge')
 await clear()
 assert.deepEqual(await lasso('node',outline,false,true),[])
 assert.equal(await $('#selection9 [data-value9]').count(),0)
 const after=await read()
 for(const name of ['tab','dirty','project','historyBack','historyNext'])assert.deepEqual(after[name],original[name])
 assert.equal(await page.evaluate(()=>mesh.volume),volume)
 console.log('ARI-032 partly enclosed segment rejected despite both endpoints inside, accepted on crossing, Escape and model integrity OK')
}).catch(e=>{console.error(e);process.exitCode=1})
