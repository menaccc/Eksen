/* Eksen advanced assembly mates. Start an isolated Linux FreeCAD session with a
   temporary HOME. Run EKSEN_CHROMIUM=/path/to/chromium node tests/test_mates8.cjs. */
'use strict'
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const {createInterface}=require('node:readline')
async function test(){
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'eksen-mates8-'))
 const server=spawn('sh',['Eksen.sh','--no-browser'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOME:home},stdio:['ignore','pipe','inherit']})
 let browser,page
 try{
  let url=''
  for await(const line of createInterface({input:server.stdout})){
   if(line.startsWith('http://127.0.0.1:')){url=line;break}
  }
  assert(url,'Cannot start local FreeCAD session')
  browser=await chromium.launch({headless:true,executablePath:process.env.EKSEN_CHROMIUM||undefined,args:['--enable-unsafe-swiftshader','--no-sandbox']})
  page=await browser.newPage({viewport:{width:1366,height:768}})
  const errors=[]
  page.on('pageerror',e=>{console.log(e);errors.push(e.message)})
  page.on('dialog',d=>d.accept())
  page.setDefaultTimeout(6500)
  const $=s=>page.locator(s),cmd=id=>$('[data-do="'+id+'"]').first().click()
  await page.goto(url)
  await page.waitForFunction(()=>typeof project!=='undefined'&&project&&!waiting)
  const idle=()=>page.waitForFunction(()=>!waiting)
  const commit=async(sel='#subEdit [type=submit]')=>{
   await $(sel).click()
   await page.waitForFunction(()=>!waiting&&!document.querySelector('#modal[open]'))
  }
  const assembly=async()=>page.evaluate(()=>({model:model(),poses:mesh.components,volume:mesh.volume,
    visible:[...new Set(view.tris.map(x=>x.id))]}))
  const saved=async action=>{
   const [doc]=await Promise.all([page.waitForEvent('download'),action()])
   const input=path.join(home,doc.suggestedFilename())
   await doc.saveAs(input)
   return input
  }
  const fixture={version:8,name:'Yuva',model:{components:[
    {id:'a',name:'Kızak',fixed:true,model:{stock:{type:'rect',w:80,h:45,t:10},
      operations:[{kind:'extrude',mode:'cut',length:11,profile:{type:'slot',x:0,y:0,w:40,h:12,angle:20}}]}},
    {id:'b',name:'Pim',position:[80,0,0],model:{stock:{type:'disc',w:8,t:10}}}
  ]}}
  const load=async()=>{
   await $('#file').setInputFiles({name:'mate.eksen',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))})
   await idle()
   await page.waitForFunction(()=>mode==='assembly'&&components().length===2)
   await $('.node[data-id=b]').click()
  }
  const select=(n,v)=>$('#guide8 [name='+n+']').selectOption(v)
  const field=n=>$('#guide8 [name='+n+']')
  const run=()=>commit('#guide8 [type=submit]')
  const open=async k=>{
   await cmd(k==='quick'?'mate-fast':'mate-guide')
   await select('kind',k)
  }
  const inspect=async k=>{
   const b=(await assembly()).model.components[1]
   assert.equal(b.mate.mode,k)
   console.log(k,'OK')
   return b.mate
  }
  await load()
  await open('slot')
  await field('travel').fill('14')
  await $('#g8Try').click()
  await page.waitForFunction(()=>document.querySelector('#g8Dims').textContent.includes('Önizleme'))
  if(process.env.ASSEMBLY_SHOT)await page.screenshot({path:'/tmp/slot8.png'})
  await run()
  assert.equal((await inspect('slot')).travel,14)
  const pos=(await assembly()).poses[1].position
  assert(Math.hypot(pos[0],pos[1])<1e-5)
  await $('#editor [name=travel]').fill('7')
  await $('#editor [type=submit]').click();await idle()
  assert.equal((await inspect('slot')).travel,7)
  await open('path')
  await field('travel').fill('43')
  await field('flip').check()
  await run()
  assert.deepEqual((await assembly()).poses[1].position,[40,3,0])
  await inspect('path')
  for(const kind of ['symmetry','tangent','center']){
   await open(kind);await run()
   await inspect(kind)
  }
  await open('quick');await run()
  assert((await inspect('center')).anchors)
  for(const moving of ['a','b']){
   await cmd('asm-relations');await cmd('mate-port')
   await select('moving',moving)
   await run()
  }
  assert((await assembly()).model.components.every(x=>x.port))
  await open('magnet')
  await field('range').fill('1000')
  await run()
  await inspect('center')
  for(const kind of ['belt','cardan']){
   await cmd('asm-relations');await $('#modal [data-do=asm-coupling]').click()
   await $('#asmForm [name=kind]').selectOption(kind)
   await commit('#asmForm [type=submit]')
   await inspect(kind)
  }
  fixture.model.components[0].model={stock:{type:'disc',w:60,t:10}}
  await load();await open('cam');await run();await inspect('cam')
  await open('width');await run();await inspect('width')
  fixture.model.components[1].position=[0,0,10]
  fixture.model.components[1].model={stock:{type:'rect',w:50,h:50,t:10}}
  await load()
  const v=(await assembly()).volume
  await cmd('asm-components');await cmd('asm-cut')
  await $('#asmForm [name=kind]').selectOption('revolve')
  await $('#asmForm [name=pick0]').check()
  await $('#asmForm [name=start]').fill('-10')
  await $('#asmForm [name=depth]').fill('20')
  await $('#asmForm [name=angle]').fill('180')
  await commit('#asmForm [type=submit]')
  const after=await assembly()
  assert(after.model.components.every(x=>x.model.operations[0]?.kind==='revolve'))
  assert(Math.abs(v-after.volume-250*Math.PI)<1e-4)
  assert.deepEqual(errors,[])
  console.log('Multi-component revolved cut OK')
  fixture.model.components[0].model={stock:{type:'rect',w:50,h:50,t:10}}
  fixture.model.components[1].rotation=[15,20,30]
  for(const kind of ['fillet','chamfer']){
   await load()
   const initial=(await assembly()).volume
   await cmd('asm-components');await cmd('asm-finish')
   await $('#asmForm [name=kind]').selectOption(kind)
   for(const i of ['0','12'])await $('#asmEdge8').selectOption(i)
   await $('#asmForm .asm-show').click()
   await page.waitForFunction(()=>document.querySelector('#asmForm .asm-show')?.textContent==='Seçime dön')
   await commit('#asmForm [type=submit]')
   const state=await assembly()
   assert(state.model.components.every(x=>x.model.finishing[0]?.type===kind))
   assert(state.volume<initial)
   console.log('Rotated multi-component '+kind+' OK')
  }
  assert.deepEqual(errors,[])
 }catch(e){
  console.error(e,await page?.locator('.err').allTextContents(),await page?.locator('#notice').allTextContents())
  if(page)await page.screenshot({path:'/tmp/mates8-error.png'})
  process.exitCode=1
 }finally{
  if(browser)await browser.close()
  server.kill('SIGINT')
  if(server.exitCode==null)await Promise.race([once(server,'exit'),new Promise(r=>setTimeout(r,1500))])
  fs.rmSync(home,{force:true,recursive:true})
 }
}
test().catch(e=>{console.error(e);process.exitCode=1})
