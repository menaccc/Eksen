require('./session9.js')(async({page,assert,cmd,read,$})=>{
 const part=(x,id)=>({id,name:id,fixed:true,position:[x,0,0],rotation:[0,0,0],model:{stock:{type:'rect',w:40,h:30,r:0,t:12},features:[]}})
 const data={version:8,name:'İkili',model:{components:[part(-45,'leftA'),part(45,'rightB')]}}
 await $('#file').setInputFiles({name:'İkili.eksen',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
 await page.waitForFunction(()=>mode==='assembly'&&!waiting)
 const before=await read()
 await page.evaluate(()=>view.setView('top'))
 const drag=async x=>{
  await cmd('pick9');assert.equal(await $('#pick9Kind').inputValue(),'node')
  const [a,b]=await page.evaluate(x=>[[x,6,0],[-35,-6,0]].map(p=>{
   const v=view.project(p),r=document.getElementById('view').getBoundingClientRect()
   return [v[0]+r.x,v[1]+r.y]
  }),x)
  await page.mouse.move(...a);await page.mouse.down()
  await page.mouse.move(...b,{steps:6});await page.mouse.up()
  return $('#selection9 [data-kind9=node]').evaluateAll(rows=>rows.map(r=>r.dataset.value9))
 }
 assert.deepEqual(await drag(-53),[])
 assert.deepEqual(await drag(-30),['leftA'])
 assert.deepEqual(await read(),before)
 console.log('ARI-031 projected crossing over one of two fixed parts, partial enclosure excluded and model unchanged OK')
}).catch(e=>{console.error(e);process.exitCode=1})
