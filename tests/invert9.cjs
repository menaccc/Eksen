/* ARI-034. Compare selection complements against independent model and mesh IDs. */
require('./session9.js')(async({page,assert,cmd,read,$})=>{
 const original=await read()
 const initialVolume=await page.evaluate(()=>mesh.volume)
 const unchanged=async()=>{
  const current=await read()
  for(const key of ['tab','project','dirty','historyBack','historyNext'])assert.deepEqual(current[key],original[key])
  assert.equal(await page.evaluate(()=>mesh.volume),initialVolume)
 }
 const panel=$('#selection9'),invert=$('#selection9 #multiInvert9')
 const chips=k=>$('.selectionList9 [data-kind9="'+k+'"][data-value9]').evaluateAll(rows=>rows.map(r=>r.dataset.value9).sort())
 const highlighted=()=>$('#left .node.multi9').evaluateAll(rows=>rows.map(r=>r.dataset.id).sort())
 const pair=['f1','f3']
 const complement=original.project.model.features.map(f=>f.id).filter(id=>!pair.includes(id)).sort()
 assert(complement.includes('f2')&&complement.includes('f4'))
 await $('#left .node[data-id=f1]').click()
 await $('#left .node[data-id=f3]').click({modifiers:['Control']})
 assert.deepEqual(await chips('node'),pair)
 await invert.click()
 assert.deepEqual(await chips('node'),complement)
 assert.deepEqual(await highlighted(),complement)
 await invert.click()
 assert.deepEqual(await chips('node'),pair)
 assert.deepEqual(await highlighted(),pair)
 await $('#multiClear9').click();await panel.waitFor({state:'hidden'})
 await unchanged()
 console.log('ARI-034 tree complement excludes stock, exact selected IDs and highlights restored by second inversion OK')

 const expected=await page.evaluate(()=>{
  const face=new Set(),edge=new Set()
  mesh.faces.forEach((_,index)=>{
   const plane=mesh.facePlanes?.[index],source=mesh.faceSources?.[index]
   if(plane>0)face.add(plane)
   else if(source>0)face.add(-source)
  })
  mesh.edges.forEach((poly,index)=>{
   const id=mesh.edgeIds?.[index]??index+1
   if(id>0&&poly.length>=2)edge.add(id)
  })
  return {face:[...face].map(String).sort(),edge:[...edge].map(String).sort()}
 })
 assert(expected.face.some(x=>+x>0)&&expected.face.some(x=>+x<0),'fixture must have planar and curved faces')
 assert(expected.edge.length>0)
 for(const k of ['face','edge']){
  if(!await $('#pick9Tools').isVisible())await cmd('pick9')
  await $('#pick9Kind').selectOption(k)
  await $('#pick9Invert').click()
  await panel.waitFor()
  assert.deepEqual(await chips(k),expected[k],k+' complement from an empty selection')
  assert.equal(await $('.selectionList9 [data-kind9][data-value9]').count(),expected[k].length)
  await invert.click()
  await panel.waitFor({state:'hidden'})
  assert.deepEqual(await chips(k),[])
  assert.deepEqual(await highlighted(),[])
  await unchanged()
  console.log('ARI-034 '+k+' empty to all '+expected[k].length+' unique IDs to empty, model and history preserved OK')
 }
}).catch(e=>{console.error(e);process.exitCode=1})
