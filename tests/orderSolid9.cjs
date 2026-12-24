/* A boss built over an existing bore caps it. Performing the bore last must cut through the boss. */
require('./session9.js')(async({page,assert,cmd,read,idle,$})=>{
 const part={version:8,name:'Sıra ve katı',model:{stock:{type:'rect',w:80,h:60,t:10,r:0},features:[
  {id:'f1',type:'hole',x:0,y:0,d:8,through:true}],
  operations:[{kind:'extrude',mode:'add',profile:{type:'circle',x:0,y:0,r:12},length:-7,z:0,finishCount:0}]}}
 const open=async p=>{
  await $('#file').setInputFiles({name:'Kesim.eksen',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(p))})
  await page.waitForFunction(name=>!waiting&&project?.name===name,p.name)
 }
 const pick=async id=>{await $('.branch .node[data-id="'+id+'"]').click();await cmd('tab-history')}
 const vol=async value=>{await idle();const v=await page.evaluate(()=>mesh.volume);assert(Math.abs(v-value)<.001,v+' vs '+value)}
 await open(part)
 const base=48000+Math.PI*(144*7-16*10)
 await vol(base)
 await pick('f1');await cmd('hist-down')
 await vol(base-Math.PI*16*7)
 assert.equal((await read()).project.model.features[0].after9,1)
 await cmd('undo');await vol(base)
 await cmd('redo');await vol(base-Math.PI*16*7)
 await pick('@s0');await cmd('hist-toggle')
 await vol(48000-Math.PI*16*10)
 await cmd('hist-toggle');await vol(base-Math.PI*16*7)
 await pick('@s0');await cmd('design')
 await page.keyboard.press('Delete');await vol(48000-Math.PI*16*10)
 assert(!(await read()).project.model.features[0].after9)
 console.log('ARI-015 added material then through-bore, volume difference 112π mm³, suppress/resume, delete and remap OK')
 part.name='Geçersiz sıra'
 part.model.operations[0].mode='cut'
 part.model.operations[0].profile.r=9
 part.model.operations[0].length=10
 await open(part);await pick('f1');const saved=await read()
 await cmd('hist-order');await $('#orderPos9').selectOption('2')
 await $('#order9 button[type=submit]').click();await $('#orderError9:not(:empty)').waitFor()
 assert.deepEqual(await read(),saved)
 await page.keyboard.press('Escape')
 console.log('ARI-015 invalid second cut rejected, model and both history stacks unchanged OK')
}).catch(e=>{console.error(e);process.exitCode=1})
