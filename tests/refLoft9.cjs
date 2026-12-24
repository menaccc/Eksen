require('./session9.js')(async({page,assert,read,cmd,idle,$,sample})=>{
 const raw=sample('Gecis')
 const plane={origin:[10,20,30],id:0,u:[0,1,0],v:[0,0,1],normal:[1,0,0]}
 raw.model.refs=[{name:'Bağlantı düzlemi',plane}]
 await $('#file').setInputFiles({name:'Geçiş.eksen',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(raw))})
 await page.waitForFunction(n=>!waiting&&project.name===n,raw.name)
 const old=await read(),v=await page.evaluate(()=>mesh.volume)
 await cmd('tab-history');await cmd('hist-plane')
 await $('#form-plane select').selectOption('ref0')
 await $('#planeTry9').click();await $('#planeResult9[data-state=ok]').waitFor()
 assert.deepEqual(await read(),old)
 await $('#form-plane button[type=submit]').click();await $('#modal[open]').waitFor({state:'hidden'});await idle()
 assert.deepEqual((await read()).project.model.base.plane,plane)
 assert(Math.abs(await page.evaluate(()=>mesh.volume)-v)<.001)
 await cmd('undo')
 assert.deepEqual((await read()).project.model,old.project.model)
 console.log('ARI-021 four-section loft on named reference, volume invariant and undo OK')
}).catch(e=>{console.error(e);process.exitCode=1})
