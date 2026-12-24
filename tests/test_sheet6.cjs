/* Eksen press brake editor. Start an isolated Linux FreeCAD session with a
   temporary HOME. Run EKSEN_CHROMIUM=/path/to/chromium node tests/test_sheet6.cjs. */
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
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'eksen-sheet-'))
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
  await cmd('tab-more');await cmd('sheet')
  const set=(n,v)=>$('#sheetEditor [name="'+n+'"]').fill(String(v))
  const pick=(n,v)=>$('#sheetEditor [name="'+n+'"]').selectOption(v)
  const checked=(n,c=true)=>$('#sheetEditor [name="'+n+'"]').setChecked(c)
  const download=async(id)=>{
   const file=page.waitForEvent('download')
   await $(id).click()
   return fs.readFileSync(await (await file).path(),'utf8').replaceAll('\r','')
  }
  await pick('type','Z')
  await set('angle',60);await set('angle2',110);await set('h2',47)
  await set('h',0);assert(await $('#sheetDxf').isDisabled())
  await set('h',40)
  await pick('method','ba');await set('amount',4)
  assert.equal(await $('#sheetEditor .err').innerText(),'')
  if(process.env.ED_SHOTS)await page.screenshot({path:'/tmp/sheet06.png'})
  await $('#smCut').click()
  await $('#smAdd').click()
  await set('sm0_x',30);await set('sm0_y',35)
  await $('#smAdd').click();await pick('sm1_panel','left')
  await set('sm1_x',11);await set('sm1_y',23);await pick('sm1_kind','slotY');await set('sm1_l',19)
  await $('#smAdd').click();await pick('sm2_panel','right')
  await set('sm2_x',9);await set('sm2_y',75);await pick('sm2_kind','slotX')
  assert.equal(await $('#sheetEditor .err').innerText(),'')
  if(process.env.ED_SHOTS)await page.screenshot({path:'/tmp/sheet06b.png'})
  const dxf=await download('#sheetDxf')
  assert.equal(dxf.split('\nARC\n').length-1,4)
  assert.equal(dxf.split('\nCIRCLE\n').length-1,1)
  assert.equal(dxf.split('\n8\nBEND\n').length-1,2)
  const circleX=40-5*Math.tan(Math.PI/6)+4+30
  assert(dxf.includes('\n10\n'+circleX.toFixed(6)+'\n20\n35\n'))
  const csv=await download('#smBends')
  assert(csv.includes(';-110;')&&csv.includes(';60;')&&csv.includes(';4;'))
  await checked('rotate');await checked('axes',false)
  const rotated=await download('#sheetDxf')
  assert(!rotated.includes('\n8\nBEND\n'))
  assert(rotated.includes('\n10\n115\n20\n'+circleX.toFixed(6)+'\n'))
  const submit=async()=>{
   await $('#sheetEditor [type=submit]').click()
   await page.waitForFunction(()=>!waiting&&!document.querySelector('#modal').open)
  }
  await submit()
  const a=await page.evaluate(()=>[model().sheet,mesh.volume,Sheet.bendLines(model().sheet)])
  assert.equal(a[0].holes.length,3)
  assert.equal(a[2].length,2)
  await cmd('sheet-edit');await checked('open');await checked('open2')
  await submit()
  assert(Math.abs(await page.evaluate(()=>mesh.bounds[1][2]-mesh.bounds[0][2])-2)<1e-5)
  assert.equal(await download('#sheetFlat'),dxf)
  await cmd('sheet-edit');await checked('open',false);await checked('open2',false);await submit()
  assert(Math.abs(await page.evaluate(()=>mesh.volume)-a[1])<1e-5)
  assert.deepEqual(errors,[])
  console.log('Sheet Z, unfold/refold, CUT/ARC/CIRCLE/BEND, rotated DXF and bend table OK')
 }catch(e){
  if(page){
   console.error(await page.evaluate(()=>document.querySelector('dialog[open]')?.innerText||document.querySelector('#notice')?.innerText))
   await page.screenshot({path:'/tmp/sheet6-error.png'})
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
