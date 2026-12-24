/* ARI-008. Exercise operation properties, preview isolation and committed geometry. */
require('./session9.js')(async({page,path,cwd,assert,read,cmd,sample,$})=>{
 const volume=()=>page.evaluate(()=>mesh.volume)
 const open=async(file,name)=>{
  await $('#file').setInputFiles(file)
  await page.waitForFunction(name=>!waiting&&project.name===name,name)
 }
 const preview=async(state,saved)=>{
  await $('#pmTry9').click()
  await $('#pmStatus9[data-state="'+state+'"]').waitFor()
  assert.deepEqual(await read(),saved,'preview must not write the model, dirty flag or history')
 }
 const commit=async()=>{
  await $('#editor button[type=submit]').click()
  await page.waitForFunction(()=>!waiting&&dirty&&historyBack.length===1)
 }
 const undo=async(saved,original)=>{
  await cmd('undo')
  await page.waitForFunction(()=>!waiting&&historyBack.length===0&&historyNext.length===1)
  assert.deepEqual((await read()).project.model,saved.project.model)
  assert(Math.abs(await volume()-original)<1e-4)
 }
 await open(path.join(cwd,'samples','Havsa_Plaka.eksen'),sample('Havsa_Plaka').name)
 await $('#left [data-id="@s0"]').first().click()
 const plate=await read(),initial=await volume()
 assert.equal(plate.project.model.operations[0].end,'through')
 const end=$('#editor select[name=end]')
 assert.equal(await end.inputValue(),'through')
 await end.selectOption('blind')
 await $('#editor input[name=length]').fill('5')
 await preview('ok',plate)
 await commit()
 const cut=(await read()).project.model.operations[0]
 assert.equal(cut.end,'blind');assert.equal(cut.length,5)
 // The subsequent radius-5 counterbore still removes the upper 6 mm.
 assert(Math.abs(await volume()-initial-6*3*3*Math.PI)<1e-4)
 await undo(plate,initial)
 console.log('ARI-008 through to 5 mm blind cut, isolated preview, counterbore volume and undo OK')

 // A partial turn changes the edge keys of the full-turn fillet. Test the
 // same shaft profile without that downstream reference, in memory only.
 const shaft=sample('Kademeli_Mil')
 shaft.model.finishing=[]
 shaft.name='Kademeli mil deneyi'
 await open({name:'Kademeli_Mil.eksen',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(shaft))},shaft.name)
 await $('#left [data-id=stock]').first().click()
 const full=await read(),fullVolume=await volume()
 assert.equal(full.project.model.base.angle,360)
 await $('#editor select[name=angleMode]').selectOption('two')
 await $('#editor input[name=angle]').fill('240')
 await $('#editor input[name=reverseAngle]').fill('130')
 await preview('error',full)
 await $('#editor input[name=reverseAngle]').fill('30')
 await preview('ok',full)
 await commit()
 const turn=(await read()).project.model.base
 assert.equal(turn.angleMode,'two')
 assert.equal(turn.angle,240)
 assert.equal(turn.reverseAngle,30)
 assert(Math.abs(await volume()-fullVolume*270/360)<1e-4)
 await undo(full,fullVolume)
 console.log('ARI-008 two-direction revolve rejects 370 degrees, accepts 270, verifies 75 percent volume and undo OK')
}).catch(e=>{console.error(e);process.exitCode=1})
