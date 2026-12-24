/* ARI-029. Use real modifier clicks on the tree and two visible planar faces. */
require('./session9.js')(async({page,assert,cmd,read,$})=>{
 const node=(id,...modifiers)=>$('#left .node[data-id="'+id+'"]').first().click({modifiers})
 const chosen=()=>$('#left .node.multi9').evaluateAll(rows=>rows.map(r=>r.dataset.id).sort())
 const volume=()=>page.evaluate(()=>mesh.volume)
 const clear=async()=>{
  await page.keyboard.press('Escape')
  await $('#selection9').waitFor({state:'hidden'})
  assert.deepEqual(await chosen(),[])
 }
 const start=await read(),v=await volume()
 const undo=async()=>{
  await cmd('undo')
  await page.waitForFunction(()=>!waiting&&historyBack.length===0&&historyNext.length===1)
  assert.deepEqual((await read()).project.model,start.project.model)
  assert(Math.abs(await volume()-v)<1e-4)
 }
 await node('f1');await node('f3','Control')
 assert.deepEqual(await chosen(),['f1','f3'])
 await $('#selection9').waitFor()
 await node('f3','Control')
 assert(!(await chosen()).includes('f3'))
 await node('f1');await node('f4','Shift')
 const group=['f1','f2','f3','f4']
 assert.deepEqual(await chosen(),group)
 await $('#multiFolder9').click()
 await $('#folder9Members').waitFor()
 assert.deepEqual(await $('#folder9Members input:checked').evaluateAll(inputs=>inputs.map(i=>i.value).sort()),group)
 await $('#folderName9').fill('Ortak seçim')
 await $('#folder9 button[type=submit]').click()
 await $('#modal[open]').waitFor({state:'hidden'})
 await page.waitForFunction(()=>!waiting&&historyBack.length===1)
 const folder=(await read()).project.model.features.filter(f=>f.node?.folder==='Ortak seçim').map(f=>f.id)
 assert.deepEqual(folder,group)
 assert(Math.abs(await volume()-v)<1e-4)
 await undo()
 console.log('ARI-029 Ctrl add/remove, Shift range, preselected folder members, one-step undo OK')

 await node('f1');await node('f2','Control')
 assert.deepEqual(await chosen(),['f1','f2'])
 await $('#multiSuppress9').click()
 await page.waitForFunction(()=>!waiting&&historyBack.length===1)
 const off=(await read()).project.model.features.filter(f=>f.node?.off).map(f=>f.id)
 assert.deepEqual(off,['f1','f2'])
 assert(await volume()>v)
 await undo()
 await node('f1');await node('f2','Control')
 await clear()
 console.log('ARI-029 multi-suppression changes volume, single undo restores both features, Escape clears selection OK')

 const points=await page.evaluate(()=>{
  const canvas=document.getElementById('view'),box=canvas.getBoundingClientRect()
  const planes=new Set(mesh.planes.map(p=>p.id)),hits=new Map()
  for(let y=70;y<box.height-60;y+=6){
   for(let x=36;x<box.width-36;x+=6){
    if(document.elementFromPoint(box.left+x,box.top+y)!==canvas)continue
    const {id,point}=view.faceAt(x,y)
    if(!point||!planes.has(id))continue
    if(![[0,7],[0,-7],[7,0],[-7,0]].every(([dx,dy])=>view.faceAt(x+dx,y+dy).id===id))continue
    const hit=hits.get(id)||{id,x,y,count:0}
    hit.count++
    hits.set(id,hit)
   }
  }
  return [...hits.values()].sort((a,b)=>b.count-a.count).slice(0,2)
 })
 assert.equal(points.length,2,'Two distinct visible planar faces required')
 const saved=await read()
 for(const {x,y} of points)await $('#view').click({position:{x,y},modifiers:['Control']})
 await $('#selection9 [data-kind9=face]').nth(1).waitFor()
 assert.equal(await $('#selection9 [data-kind9=face]').count(),2)
 await clear()
 const after=await read()
 for(const key of ['project','historyBack','historyNext','dirty'])assert.deepEqual(after[key],saved[key])
 console.log('ARI-029 Ctrl picks two independent planar faces through the visible mesh without changing the model or history OK')
}).catch(e=>{console.error(e);process.exitCode=1})
