/* ARI-021. Reassign a sketch plane, verify the rebuilt solid and preserve history on failure. */
require('./session9.js')(async({page,assert,cmd,read,$})=>{
 const open=async(name,model)=>{
  await $('#file').setInputFiles({name:name+'.eksen',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({name,model,version:8}))})
  await page.waitForFunction(name=>!waiting&&project.name===name,name)
 }
 const form=key=>$('#form-plane [name="'+key+'"]')
 const shape=()=>page.evaluate(()=>({bounds:mesh.bounds,volume:mesh.volume}))
 const close=async()=>{await page.keyboard.press('Escape');await $('#modal[open]').waitFor({state:'hidden'})}
 const near=(a,b)=>assert(Math.abs(a-b)<1e-4,String(a)+' vs '+b)
 const preview=async(id,which,offset,angle,flip,state='ok')=>{
  await $('#left [data-id="'+id+'"]').first().click()
  await cmd('tab-history')
  const saved=await read()
  assert.equal(saved.selected,id)
  await cmd('hist-plane')
  await form('which').selectOption(which)
  await form('offset').fill(String(offset))
  await form('angle').fill(String(angle))
  await form('flip').setChecked(flip)
  await $('#planeTry9').click()
  await $('#planeResult9[data-state="'+state+'"]').waitFor()
  assert.deepEqual(await read(),saved,'preview cannot edit the project or history')
  return saved
 }
 const apply=async()=>{
  await $('#form-plane button[type=submit]').click()
  await $('#modal[open]').waitFor({state:'hidden'})
  await page.waitForFunction(()=>!waiting&&dirty&&historyBack.length===1)
 }
 const undo=async(saved,geometry)=>{
  await cmd('undo')
  await page.waitForFunction(()=>!waiting&&historyBack.length===0&&historyNext.length===1)
  assert.deepEqual((await read()).project.model,saved.project.model)
  assert.deepEqual(await shape(),geometry)
 }
 const circle={type:'circle',r:10,x:0,y:0}
 await open('Düzlem deneyi',{base:{kind:'extrude',mode:'base',length:10,profile:circle,z:0},features:[]})
 const original=await shape()
 const initial=await preview('stock','front',3,90,false)
 await apply()
 const result=await shape(),plane=(await read()).project.model.base.plane
 near(result.bounds[0][1],-3);near(result.bounds[1][1],7);near(result.volume,1000*Math.PI)
 near(plane.normal[1],-1);near(plane.u[0],0);near(Math.abs(plane.u[2]),1)
 await undo(initial,original)
 console.log('ARI-021 isolated preview, front offset 3 mm, 90-degree rotation, analytic cylinder volume and undo OK')

 const cancelled=await preview('stock','front',0,0,true)
 await close()
 assert.deepEqual(await read(),cancelled)
 assert.deepEqual(await shape(),original)
 const reversed=await preview('stock','front',0,0,true)
 await apply()
 const back=await shape()
 near(back.bounds[0][1],-10);near(back.bounds[1][1],0);near(back.volume,1000*Math.PI)
 near((await read()).project.model.base.plane.normal[1],1)
 await undo(reversed,original)
 console.log('ARI-021 Escape retains redo stack, reversed Y direction and undo OK')

 await open('Kör delik',{stock:{type:'rect',w:50,h:40,t:10,r:0},features:[],
  operations:[{kind:'extrude',mode:'cut',end:'blind',length:5,profile:{...circle,r:3},z:0}]})
 const start=await shape()
 near(start.volume,20000-45*Math.PI)
 const invalid=await preview('@s0','top',1000,0,false,'error')
 assert((await $('#planeResult9').textContent()).trim().length>0)
 await close()
 assert.deepEqual(await read(),invalid)
 assert.deepEqual(await shape(),start)
 console.log('ARI-021 disjoint blind cut at 1000 mm rejected without modifying model or undo stacks OK')
}).catch(e=>{console.error(e);process.exitCode=1})
