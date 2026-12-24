/* ARI-015. Move individual holes past a later sketch cut and restore the order. */
require('./session9.js')(async({fs,path,home,page,assert,cmd,read,idle,$})=>{
 const hole=(id,x)=>({id,type:'hole',x,y:0,d:6,through:true,depth:10})
 const part={version:8,name:'Sıra denemesi',model:{
  stock:{type:'rect',w:100,h:80,t:10,r:0},
  features:[hole('f1',-20),hole('f2',20)],
  operations:[{kind:'extrude',mode:'cut',profile:{type:'circle',x:0,y:0,r:5},length:5,z:0,finishCount:0}]
 }}
 const original=['f1','f2','@s0'],later=['f1','@s0','f2'],moved=['f2','@s0','f1']
 const volume=100*80*10-Math.PI*(2*3**2*10+5**2*5)
 const check=async expected=>{
  await idle()
  const ids=await $('.branch .node[data-id]').evaluateAll(nodes=>nodes.map(n=>n.dataset.id))
  assert.deepEqual(ids,['stock',...expected])
  const current=await read(),features=current.project.model.features
  for(const id of ['f1','f2']){
   const f=features.find(x=>x.id===id)
   assert.equal(f.after9??0,expected.indexOf(id)>expected.indexOf('@s0')?1:0,id+' placement')
  }
  assert(Math.abs((await page.evaluate(()=>mesh.volume))-volume)<.001,'Volume changed when moving independent operations')
 }
 const select=async id=>{
  await $('.branch .node[data-id="'+id+'"]').click()
  await page.waitForFunction(id=>selected===id&&!waiting,id)
  await cmd('tab-history')
 }
 const opened=async()=>page.waitForFunction(name=>!waiting&&project?.name===name,part.name)
 await $('#file').setInputFiles({name:'Sıra.eksen',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(part))})
 await opened();await check(original)
 await select('f2');await cmd('hist-down');await check(later)
 const [download]=await Promise.all([page.waitForEvent('download'),cmd('save')])
 const saved=path.join(home,'Sıra 2.eksen')
 await download.saveAs(saved)
 assert.equal(JSON.parse(fs.readFileSync(saved,'utf8')).model.features.find(f=>f.id==='f2').after9,1)
 await cmd('new');await cmd('blank-rect')
 await $('#file').setInputFiles(saved);await opened();await check(later)
 await select('f2');await cmd('hist-up');await check(original)
 console.log('ARI-015 hole moved past sketch cut and back, tree order, volume and saved placement OK')
 await select('f1');await cmd('hist-order');await $('#order9').waitFor()
 assert.deepEqual(await $('#orderPos9 option').evaluateAll(options=>options.map(n=>n.value)),['1','2','3'])
 await $('#orderPos9').selectOption('3')
 await $('#order9 button[type=submit]').click()
 await $('#order9').waitFor({state:'hidden'});await check(moved)
 await cmd('undo');await check(original)
 await cmd('redo');await check(moved)
 console.log('ARI-015 direct first-to-third placement, undo and redo retain analytical volume and feature order OK')
}).catch(e=>{console.error(e);process.exitCode=1})
