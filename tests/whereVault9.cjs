require('./session9.js')(async({page,fs,path,home,sample,assert,$,choose,doc,cmd,read})=>{
 const file=path.join(home,'Yatak.eksen'),assembly=sample('Mil_Flans')
 const ref=assembly.model.components[0],p={version:8,name:'Yatak',model:ref.model}
 fs.writeFileSync(file,JSON.stringify(p))
 ref.links9=[{name:path.basename(file),size:fs.statSync(file).size,sha256:require('node:crypto').createHash('sha256').update(fs.readFileSync(file)).digest('hex')}]
 await page.evaluate(async project=>{
  const call=(op,data={})=>api('vault8',{op,...data})
  const {id:vault}=await call('create',{name:'Yedekler'})
  const {id}=await call('add',{vault,title:'Takım',project,rev:'A'})
  const {token}=await call('checkout',{id,seq:1})
  delete project.model.components[0].links9
  await call('checkin',{id,token,head:1,rev:'B',project})
 },assembly)
 await $('#file').setInputFiles({name:'Ünite.eksen',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(assembly))})
 await page.waitForFunction(()=>!waiting&&mode==='assembly')
 choose(file);await doc('disk');await page.waitForFunction(()=>!waiting&&project.name==='Yatak')
 await doc('where');await $('#where9Rows .use9').first().waitFor()
 assert.match(await $('#where9Rows').innerText(),/Sekme/)
 await $('#w9Vault').click();await page.waitForFunction(()=>document.querySelectorAll('.use9').length===3)
 assert.match(await $('#where9Rows').innerText(),/Takım · A/)
 assert.match(await $('#where9Rows').innerText(),/Takım · B/)
 await $('#w9Kind').selectOption('Dosya')
 assert.equal(await $('.use9').count(),2)
 await $('#where9Query').fill('Takım');assert.equal(await $('.use9').count(),1)
 const [out]=await Promise.all([page.waitForEvent('download'),$('#w9Out').click()])
 const text=fs.readFileSync(await out.path(),'utf8');assert(text.includes('Takım · A')&&!text.includes('Takım · B'))
 console.log('DOS-030 open tabs, vault revisions, reference vs model equivalence, filtering and CSV OK')
}).catch(e=>{console.error(e);process.exitCode=1})
