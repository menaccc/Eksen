/* Eksen mold tools. Start an isolated Linux FreeCAD session with a
   temporary HOME. Run EKSEN_CHROMIUM=/path/to/chromium node tests/test_mold.cjs. */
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
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'eksen-mold-'))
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
  page.on('pageerror',e=>errors.push(e.message))
  page.on('dialog',d=>d.accept())
  page.setDefaultTimeout(10000)
  const $=s=>page.locator(s),cmd=id=>$('[data-do="'+id+'"]').first().click()
  await page.goto(url)
  await page.waitForFunction(()=>typeof project!=='undefined'&&project&&!waiting)
  const original=await page.evaluate(()=>JSON.stringify(model()))
  await cmd('tab-production');await cmd('mold')
  const ready=async()=>{
   await page.waitForFunction(()=>document.querySelector('#mlOut')?.disabled===false||document.querySelector('#moldForm .err')?.textContent)
   assert.equal(await $('#moldForm .err').innerText(),'')
  }
  const choose=async k=>{await $('[data-ml="'+k+'"]').click();await ready()}
  const change=async(n,v)=>{
   await $('#moldForm [name="'+n+'"]').fill(String(v));await ready()
  }
  const download=async()=>{
   const file=page.waitForEvent('download')
   await $('#mlOut').click()
   return fs.readFileSync(await (await file).path(),'utf8')
  }
  await ready()
  assert.equal(await $('.ml-legend').count(),4)
  if(process.env.ED_SHOTS)await page.screenshot({path:'/tmp/edmold.png'})
  assert((await download()).includes('Ters açı adayı'))
  await choose('parting')
  assert(await $('#mlLine svg path').count())
  assert((await download()).includes('LWPOLYLINE'))
  await choose('scaled')
  await change('shrink',1.5)
  await choose('block')
  await choose('split')
  await change('ratio',52)
  assert.match(await $('#mlState').textContent(),/Ayrık/)
  if(process.env.ED_SHOTS)await page.screenshot({path:'/tmp/edmoldsplit.png'})
  await $('#moldForm [name=half]').selectOption('0')
  assert.match(await $('#mlState').textContent(),/Sabit/)
  await $('#moldForm [name=half]').selectOption('both')
  const raw=await download()
  assert(raw.includes('ISO-10303-21'))
  await $('#mlAdopt').click()
  await page.waitForFunction(()=>!waiting&&mode==='assembly'&&components().length===4)
  assert.equal(await page.evaluate(()=>mesh.clashes.length),0)
  await cmd('undo')
  await page.waitForFunction(()=>mode==='design'&&!waiting)
  assert.equal(await page.evaluate(()=>JSON.stringify(model())),original)
  assert.deepEqual(errors,[])
  console.log('Draft + contours + scale + block + split + STEP + assembly + undo OK')
 }catch(e){
  if(page){
   console.error(await page.evaluate(()=>document.querySelector('dialog[open]')?.innerText||document.querySelector('#notice')?.innerText))
   await page.screenshot({path:'/tmp/edmolderror.png'})
  }
  throw e
 }finally{
  if(browser)await browser.close()
  server.kill('SIGINT')
  if(server.exitCode==null)await once(server,'exit')
  fs.rmSync(home,{recursive:true,force:true})
 }
}
test().catch(e=>{console.error(e);process.exitCode=1})
