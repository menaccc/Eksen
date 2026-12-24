require('./session9.js')(async({page,assert,$,cmd,doc,act,fs,read})=>{
 const v=t=>({name:'Plaka',model:{stock:{type:'rect',t,w:10,h:30,r:0},features:[]}})
 const p={version:8,...v(4),variant:'Özel',variants:[{...v(5),name:'Ana'}],
 metadata:{custom:[{name:'Kod',variant:'Özel',value:'Y22'},{name:'Kod',variant:'Ana',value:'Y24'},{name:'Et',value:'z',kind9:'link',variant:''}]}}
 await $('#file').setInputFiles({name:'A.eksen',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(p))})
 await page.waitForFunction(()=>project.variant==='Özel'&&!waiting)
 await doc('info')
 const [d]=await Promise.all([page.waitForEvent('download'),act('csv')])
 const text=fs.readFileSync(await d.path(),'utf8')
 assert(text.includes('Y24')&&text.includes('Y22')&&text.includes('"5"')&&text.includes('"4"'))
 await $('.docDialog h2 [data-doc=cancel]').click()
 await cmd('tab-inspect');await cmd('variants');await $('#variantEditor [data-forget]').click()
 await page.waitForFunction(()=>!waiting&&!project.variants)
 assert.deepEqual(await page.evaluate(()=>Documents.effective()),{Kod:'Y22',Et:'4'})
 await cmd('undo');await page.waitForFunction(()=>!waiting&&project.variant==='Özel')
 assert.equal((await read()).project.metadata.custom.length,3)
 console.log('DOS-033 all variants CSV, last variant removal and undo preserve intended scopes OK')
}).catch(e=>{console.error(e);process.exitCode=1})
