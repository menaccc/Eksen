/* Eksen press brake editor. Start an isolated Linux FreeCAD session with a
   temporary HOME. Run EKSEN_CHROMIUM=/path/to/chromium node tests/test_sheet7.cjs. */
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
  page.setDefaultTimeout(28000)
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
  const submit=async()=>{
   await $('#sheetEditor [type=submit]').click()
   await page.waitForFunction(()=>!waiting&&!document.querySelector('#modal').open)
  }
  const load=async data=>{
   await page.setInputFiles('#file',{name:'test.eksen',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
   await page.waitForFunction(name=>!waiting&&project.name===name,data.name)
  }
  const verify=async()=>{await page.waitForSelector('#sheetDxf:enabled');await page.waitForSelector('#smImage path.sm-actual')}
  await pick('gauge','t1.5')
  assert.equal(await $('[name=t]').last().inputValue(),'1.5')
  await pick('type','Z');await set('angle',60);await set('angle2',110);await set('h2',47)
  await $('#smSpecial').click()
  await pick('corner','chamfer');await set('cornerSize',6);await pick('reliefSide','both');await pick('reliefEdge','front')
  await set('rows',25);await $('#smGrid').click()
  assert((await $('#sheetEditor .err').innerText()).includes('64'))
  await set('rows',2);await checked('stagger')
  await $('#smGrid').click()
  assert.equal(await $('.sm-cutrow').count(),8)
  await verify()
  const grid=await download('#sheetDxf')
  assert.equal(grid.split('\nCIRCLE\n').length-1,8)
  assert.equal(grid.split('\nLINE\n').length-1,18)
  assert.equal(grid.split('\n20\n4\n30\n0\n11\n').length-1>=2,true)
  assert((await page.evaluate(()=>document.querySelector('#smStatus').innerText)).includes('Net alan'))
  await submit()
  assert.equal(await page.evaluate(()=>Sheet.bendLines(model().sheet)[0][0][1]),-71)
  assert.equal(await page.evaluate(()=>model().sheet.holes[4].x-model().sheet.holes[0].x),7.5)
  assert.equal(await download('#sheetFlat'),grid)
  const plate={name:'Test 1',version:6,model:{stock:{type:'rect',w:100,h:80,t:2,r:5},features:[{type:'hole',d:8,x:-15,y:0,id:'W',through:true}]}}
  await load(plate)
  const before=await page.evaluate(()=>mesh.volume)
  await cmd('tab-production');await cmd('sheet');await $('#smConvert').click()
  await $('#smConverted').waitFor()
  await verify()
  const converted=await download('#sheetDxf')
  await checked('reverse')
  assert((await download('#sheetDxf')).includes('\n10\n65\n20\n40\n'))
  await checked('rotate')
  assert((await download('#sheetDxf')).includes('\n10\n40\n20\n65\n'))
  assert.equal(converted.split('\nARC\n').length-1,4)
  assert.equal(converted.split('\nCIRCLE\n').length-1,1)
  await submit()
  assert(Math.abs(await page.evaluate(()=>mesh.volume)-before)<1e-5)
  await cmd('undo');await page.waitForFunction(()=>!waiting&&model().stock?.w===100)
  const u={type:'U',w:100,h:40,length:150,t:2,r:3,k:.4}
  const slot={kind:'extrude',mode:'cut',length:2.1,plane:{id:2,u:[0,0,-1],v:[0,1,0],normal:[1,0,0],origin:[-48,-15,-15]},
   profile:{type:'slot',w:15,h:5,angle:30,x:0,y:0}}
  await load({name:'Test 2',version:6,model:{sheet:u,operations:[slot]}})
  const first=await download('#sheetFlat')
  assert.equal(first.split('\nARC\n').length-1,2)
  await cmd('sheet-edit');await verify();await checked('rotate')
  await verify()
  const rotated=await download('#sheetDxf')
  assert.notEqual(first,rotated)
  assert(rotated.includes('\n50\n30\n51\n210\n')||rotated.includes('\n50\n210\n51\n30\n'))
  await $('#smFold').click();await verify()
  if(process.env.ED_SHOTS)await page.screenshot({path:'/tmp/sheet7.png'})
  await submit()
  assert.equal(await page.evaluate(()=>model().sheet.open),true)
  assert(Math.abs(await page.evaluate(()=>model().operations[0].plane.normal[2])-1)<1.e-7)
  await cmd('sheet-edit');await $('#smFold').click();await verify();await submit()
  assert.equal(await page.evaluate(()=>model().sheet.open),undefined)
  await load({name:'Test 3',version:6,model:{sheet:u,operations:[{...slot,length:1}]}})
  await $('#sheetFlat').click()
  await page.waitForFunction(()=>document.querySelector('#smDirectError')?.textContent.includes('kesim'))
  await cmd('sheet-edit')
  await page.waitForFunction(()=>document.querySelector('#smStatus')?.textContent.includes('kapalı'))
  assert(await $('#sheetDxf').isDisabled())
  assert.deepEqual(errors,[])
  console.log('Gauge, grid, clipped corners, plate conversion and undo, folded sketch DXF, blind cut rejection OK')
 }catch(e){
  if(page){
   console.error(await page.evaluate(()=>document.querySelector('dialog[open]')?.innerText||document.querySelector('#notice')?.innerText))
   await page.screenshot({path:'/tmp/sheet7-error.png'})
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
