require('./session9.js')(async({page,assert,doc,read,$,cmd})=>{
 const disk=(t,name='Piston.eksen')=>({name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify({name:'Piston',version:8,model:{stock:{type:'disc',w:30,t},features:[]}}))})
 await $('#file').setInputFiles(disk(9))
 await page.waitForFunction(()=>!waiting&&project.name==='Piston')
 const old=await read()
 const reload=async file=>{
  const choosing=page.waitForEvent('filechooser'),opened=doc('reload'),picker=await choosing
  await picker.setFiles(file);await opened
  await page.waitForFunction(()=>!waiting)
 }
 await reload(disk(12,'Diger.eksen'))
 await $('#notice.error:visible').waitFor();assert.deepEqual(old,await read())
 await reload(disk(12))
 await page.waitForFunction(()=>!waiting&&project.model.stock.t===12)
 assert.equal((await read()).tab,old.tab)
 await cmd('new');await cmd('blank-disc');await doc('reload')
 assert.equal((await read()).project.model.stock.w,100)
 console.log('DOS-012 browser file selection, different name refused, same tab refreshed, new document detached OK')
}).catch(e=>{console.error(e);process.exitCode=1})
