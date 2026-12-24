require('./session9.js')(async({page,assert,doc,cmd,act,read,answer,dialogs,$,ready})=>{
 const empty=async()=>{await $('#empty9').waitFor();assert(await page.evaluate(()=>project===null&&mesh===null&&!historyBack.length&&!historyNext.length&&!Documents.tabId()&&!dirty))}
 const newTab=async type=>{const old=(await read()).tab;await doc('new');await act(type);await page.waitForFunction(id=>!waiting&&Documents.tabId()!==id,old)}
 const edit=async t=>{await $('#editor [name=t]').fill(String(t));await $('#editor [type=submit]').click();await page.waitForFunction(n=>!waiting&&project.model.stock.t===n,t)}
 await newTab('plate');await edit(17);const a=await read()
 await newTab('disc');await edit(20);const b=await read()
 await newTab('plate');const c=await read()
 answer.push(false);await doc('closeall')
 assert.equal(dialogs.length,1);assert(dialogs[0].includes(b.project.name)&&dialogs[0].includes(a.project.name))
 assert.equal(await $('#docTabs [data-do^=doc-tab-]').count(),4)
 assert.deepEqual(await read(),c)
 await cmd('doc-tab-1');assert.deepEqual(await read(),a)
 await cmd('doc-tab-2');assert.deepEqual(await read(),b)
 await doc('tabs');await act('all');await empty()
 assert.equal(dialogs.length,2);assert.equal(await $('#docTabs button').count(),0)
 console.log('DOS-021 cancelled bulk close preserves four tabs, dirty names, edits and undo stacks. Confirmed close removes all tabs OK')
 await cmd('samples');await cmd('sample-4');await ready()
 await newTab('plate');await doc('closeall');await empty()
 assert.equal(dialogs.length,2)
 await cmd('blank-disc');await doc('closeall');await empty()
 assert.equal(dialogs.length,2)
 console.log('DOS-021 clean assembly, part, single tab, closing from menu and empty screen OK')
}).catch(e=>{console.error(e);process.exitCode=1})
