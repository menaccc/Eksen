/* Eksen weldment assemblies. Start an isolated Linux FreeCAD session with a
   temporary HOME. Run EKSEN_CHROMIUM=/path/to/chromium node tests/test_framebuilder.cjs. */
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
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'eksen-frames-'))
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
  const open=async()=>{await cmd('tab-production');await cmd('framebuilder');await ready()}
  const button=k=>$('[data-frame="'+k+'"]').click(),field=k=>$('#frameEditor [name="'+k+'"]')
  const ready=async()=>page.waitForFunction(()=>document.querySelector('#frMsg')?.textContent.includes('Çakışma yok'))
  const shape=()=>page.evaluate(()=>[model().components.length,mesh.clashes.length,mesh.volume,model().frame.rows.length])
  const apply=async()=>{await $('#frameEditor [type=submit]').click();await page.waitForFunction(()=>!document.querySelector('#modal[open]')&&!waiting)}
  await open()
  assert.equal(await $('#frList tbody tr').count(),4)
  await $('#frGroup').check()
  assert.equal(await $('#frList tbody tr').count(),2)
  const [csv]=await Promise.all([page.waitForEvent('download'),button('csv')])
  assert.equal(fs.readFileSync(await csv.path(),'utf8').split('\r\n').length,5)
  if(process.env.FRAME_SHOTS)await page.screenshot({path:'/tmp/frame-1.png'})
  await $('#frameEditor details').nth(1).locator('summary').click()
  await $('#frameTarget').selectOption('2');await button('bridge');await ready()
  assert.equal(await field('trimA').inputValue(),'20')
  assert.equal(await field('trimB').inputValue(),'20')
  await button('delete');await ready()
  await pickerFirst()
  async function pickerFirst(){await $('#frameRow').selectOption('0')}
  await $('#frameEditor details').first().locator('summary').click()
  await field('mirrorOffset').fill('500')
  await button('mirror');await ready()
  assert.equal(await field('a').inputValue(),'-45')
  assert.equal(await field('start0').inputValue(),'1380')
  await field('template').selectOption('box');await field('joint').selectOption('butt')
  await button('preset');await ready();await $('#frGroup').uncheck()
  assert.equal(await $('#frList tbody tr').count(),12)
  await button('cut');assert((await $('#frPlan').innerText()).includes('kalan'))
  if(process.env.FRAME_SHOTS){await page.waitForTimeout(300);await page.screenshot({path:'/tmp/frame-2.png'})}
  await apply()
  const a=await shape();assert.equal(a[0],12);assert.equal(a[1],0);assert.equal(a[3],12)
  assert(Math.abs(a[2]-(4*(800+420+520))*(1600-36*36))<.01)
  const [archive]=await Promise.all([page.waitForEvent('download'),cmd('save')])
  const file=await archive.path()
  assert.equal(JSON.parse(fs.readFileSync(file)).model.frame.rows.length,12)
  await open()
  await field('name').fill('Travers');await field('trimA').fill('1000')
  await page.waitForFunction(()=>document.querySelector('#frMsg')?.textContent.includes('kesişiyor'))
  assert(await $('#frameEditor [type=submit]').isDisabled())
  await field('trimA').fill('10');await ready();await apply()
  assert.equal(await page.evaluate(()=>model().frame.rows[0].name),'Travers')
  assert(Math.abs((await shape())[2]-a[2]+3040)<.01)
  await cmd('undo');await page.waitForFunction(()=>!waiting&&model().frame.rows[0].name!=='Travers')
  assert.deepEqual(await shape(),a)
  await cmd('redo');await page.waitForFunction(()=>!waiting&&model().frame.rows[0].name==='Travers')
  await $('#file').setInputFiles({name:'Şase.eksen',mimeType:'application/json',buffer:fs.readFileSync(file)})
  await page.waitForFunction(()=>!waiting&&model().frame.rows[0].name!=='Travers')
  assert.deepEqual(await shape(),a)
  await open()
  assert.equal(await $('#frList tbody tr').count(),12)
  await button('cancel')
  assert.deepEqual(errors,[])
  console.log('Frame preview, miter grouping, CSV, twelve-piece butt frame, trimming, validation, undo, redo and reload passed')
 }catch(e){
  console.error(e,await page?.locator('#frMsg').allTextContents())
  if(page)await page.screenshot({path:'/tmp/frame-error.png'})
  process.exitCode=1
 }finally{
  if(browser)await browser.close()
  server.kill('SIGINT')
  if(server.exitCode==null)await Promise.race([once(server,'exit'),new Promise(r=>setTimeout(r,1500))])
  fs.rmSync(home,{force:true,recursive:true})
 }
}
test().catch(e=>{console.error(e);process.exitCode=1})
