/* ARI-024. A suppressed boss supports a second boss and a blind cut.
   A later, unrelated plate pocket must stay suppressed. */
require('./session9.js')(async({page,assert,cmd,read,idle,$,home,path,fs})=>{
 const op=(mode,x,r,z,length)=>({kind:'extrude',mode,profile:{type:'circle',x,y:0,r},z,length,finishCount:0,node:{off:true}})
 const data={version:8,name:'Bağımlı unsurlar',model:{
  stock:{type:'rect',w:80,h:60,t:10,r:0},features:[],
  operations:[op('add',0,10,0,-5),op('add',0,6,5,-5),op('cut',0,3,10,2),op('cut',30,4,0,5)]}}
 const initial=80*60*10,restored=initial+Math.PI*(10**2*5+6**2*5-3**2*2)
 const load=async file=>{
  await $('#file').setInputFiles(file)
  await page.waitForFunction(name=>!waiting&&project?.name===name,data.name)
 }
 const verify=async enabled=>{
  await idle()
  const actual=await page.evaluate(()=>mesh.volume),expected=enabled?restored:initial
  assert(Math.abs(actual-expected)<.001,actual+' vs '+expected)
  const ops=(await read()).project.model.operations
  assert.deepEqual(ops.map(s=>!!s.node?.off),enabled?[false,false,false,true]:[true,true,true,true])
  assert.deepEqual(ops.map(s=>[s.mode,s.profile.x,s.profile.r,s.z,s.length]),data.model.operations.map(s=>[s.mode,s.profile.x,s.profile.r,s.z,s.length]))
 }
 const preview=async()=>{
  await $('.branch .node[data-id="@s0"]').click()
  await cmd('tab-history');await cmd('hist-dependents')
  await $('#deps9').waitFor()
  await page.waitForFunction(()=>document.querySelectorAll('#deps9List [data-id]').length>=3)
  const ids=await $('#deps9List [data-id]').evaluateAll(nodes=>nodes.map(el=>el.dataset.id))
  assert.deepEqual(ids.sort(),['@s0','@s1','@s2'])
  await verify(false)
 }
 const closed=async()=>{await $('#modal[open]').waitFor({state:'hidden'});await idle()}
 await load({name:'Basamak.eksen',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
 await verify(false)
 await $('.branch .node[data-id="@s0"]').click()
 const before=await read()
 await preview();await page.keyboard.press('Escape');await closed()
 assert.deepEqual(await read(),before)
 await verify(false)
 console.log('ARI-024 transitive three-feature preview excludes independent cut, Escape preserves state and volume OK')
 await preview()
 await $('#deps9 button[type=submit]').click();await closed()
 await verify(true)
 const after=await read()
 assert.equal(after.dirty,true)
 assert.equal(after.historyBack.length,before.historyBack.length+1)
 await cmd('undo');await verify(false)
 await cmd('redo');await verify(true)
 console.log('ARI-024 two bosses and blind cut yield +662π mm³, independent pocket stays suppressed, one-step undo/redo OK')
 const [download]=await Promise.all([page.waitForEvent('download'),cmd('save')])
 const file=path.join(home,'Basamak.eksen')
 await download.saveAs(file)
 assert.deepEqual(JSON.parse(fs.readFileSync(file,'utf8')).model.operations.map(s=>!!s.node?.off),[false,false,false,true])
 await cmd('new');await cmd('blank-rect')
 await load(file);await verify(true)
 assert.equal((await read()).dirty,false)
 console.log('ARI-024 saved and reopened model retains feature order, suppression and final volume OK')
 await cmd('new');await cmd('blank-rect')
 await load({name:'Tekil.eksen',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
 await $('.branch .node[data-id="@s3"]').click()
 await cmd('tab-history');await cmd('hist-dependents')
 await $('#deps9 button[type=submit]:enabled').waitFor()
 assert.deepEqual(await $('#deps9List [data-id]').evaluateAll(el=>el.map(e=>e.dataset.id)),['@s3'])
 await $('#deps9 button[type=submit]').click();await closed()
 assert.deepEqual((await read()).project.model.operations.map(o=>!!o.node?.off),[true,true,true,false])
 assert(Math.abs(await page.evaluate(()=>mesh.volume)-(initial-Math.PI*80))<.001)
 console.log('ARI-024 selecting the independent final operation keeps the three previous operations suppressed OK')
}).catch(e=>{console.error(e);process.exitCode=1})
