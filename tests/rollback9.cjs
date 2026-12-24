/* ARI-017. Edit the first feature of an actual model, then rebuild or cancel. */
require('./session9.js')(async({page,assert,cmd,read,idle,$})=>{
 const initial=await read(),features=initial.project.model.features
 assert.equal(features[0].id,'f1')
 assert.equal(features[0].d,40)
 assert(features.length>1)
 const downloads=[]
 page.on('download',d=>downloads.push(d.suggestedFilename()))
 const volume=()=>page.evaluate(()=>mesh.volume)
 const v0=await volume(),t=initial.project.model.stock.t
 const checkVolume=async d=>assert(Math.abs(await volume()-v0-Math.PI*(40**2-d**2)*t/4)<.001)
 const begin=async()=>{
  await cmd('tab-history');await cmd('hist-timeline')
  await $('.time-machine input[type=range]').evaluate(el=>{
   el.value='1';el.dispatchEvent(new Event('input',{bubbles:true}))
  })
  await page.waitForFunction(()=>/^1\s*\//.test(document.querySelector('.time-machine p')?.textContent||''))
  await $('#timeEdit9').click()
  await $('#rollback9').waitFor();await idle()
  assert.deepEqual((await read()).project.model.features.map(f=>f.id),['f1'])
 }
 const diameter=async d=>{
  await $('.node[data-id=f1]').click()
  await $('#editor [name=d]').fill(String(d))
  await $('#editor button[type=submit]').click()
  await page.waitForFunction(d=>!waiting&&project.model.features.length===1&&project.model.features[0].d===d,d)
 }
 const restore=async button=>{
  await $(button).click()
  await $('#rollback9').waitFor({state:'hidden'})
  await idle()
 }
 const checkCancel=async snapshot=>{
  await restore('#timeCancel9')
  const end=await read()
  for(const k of ['project','dirty','tab','historyBack','historyNext'])assert.deepEqual(end[k],snapshot[k],k)
  await checkVolume(40)
 }
 const reject=async()=>{
  await $('#timeReturn9').click()
  await page.waitForFunction(()=>!waiting&&document.querySelector('#timeError9')?.textContent.trim())
  assert(await $('#rollback9').isVisible())
  const temporary=(await read()).project.model.features
  assert.deepEqual(temporary.map(f=>[f.id,f.d]),[['f1',70]])
 }
 await begin()
 await diameter(36)
 await page.keyboard.press('Control+s')
 await restore('#timeReturn9')
 const full=await read()
 assert.deepEqual(full.project.model.features,[{...features[0],d:36},...features.slice(1)])
 assert.equal(full.historyBack.length,initial.historyBack.length+1)
 assert.deepEqual(full.historyBack.at(-1),initial.project)
 assert.equal(full.historyNext.length,0)
 assert(full.dirty)
 assert.deepEqual(downloads,[])
 await checkVolume(36)
 await cmd('undo')
 const old=await read()
 assert.deepEqual(old.project,initial.project)
 assert.deepEqual(old.historyBack,initial.historyBack)
 assert.equal(old.historyNext.length,1)
 await checkVolume(40)
 console.log('ARI-017 first-feature edit, save blocked, complete rebuild, analytical volume and single undo OK')

 await begin();await diameter(34);await checkCancel(old)
 await begin();await diameter(70);await reject();await checkCancel(old)
 console.log('ARI-017 cancel retains undo and redo, overlap with suspended pockets blocks return, cancel after failure OK')

 await begin();await diameter(70);await reject();await diameter(38)
 await restore('#timeReturn9')
 const repaired=await read()
 assert.deepEqual(repaired.project.model.features,[{...features[0],d:38},...features.slice(1)])
 assert.equal(repaired.historyBack.length,old.historyBack.length+1)
 assert.equal(repaired.historyNext.length,0)
 await checkVolume(38)
 await cmd('undo')
 assert.deepEqual((await read()).project,initial.project)
 assert.deepEqual(downloads,[])
 console.log('ARI-017 editing the conflicting diameter restores downstream geometry and commits exactly once OK')
}).catch(e=>{console.error(e);process.exitCode=1})
