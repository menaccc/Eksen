;(async()=>{
const {chromium}=require('playwright')
const {spawn}=require('child_process')
const assert=require('node:assert/strict')
const path=require('node:path')
const srv=spawn('sh',['Eksen.sh','--no-browser'],{cwd:path.resolve(__dirname,'..')})
let br,page
const errors=[]
try{
 const url=await new Promise((res,rej)=>{
  srv.stdout.on('data',d=>{const match=String(d).match(/http:\/\/[^\s]+/);if(match)res(match[0])})
  srv.on('error',rej);srv.on('exit',code=>rej(new Error('Server exit '+code)))
 })
 br=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||'/tmp/chromium',headless:true,args:['--no-sandbox','--enable-unsafe-swiftshader']})
 page=await br.newPage({viewport:{width:1366,height:820}})
 page.setDefaultTimeout(28000)
 const fs=require('node:fs')
 page.on('pageerror',e=>errors.push(e.message))
 page.on('dialog',d=>d.accept())
 await page.goto(url)
 await page.waitForFunction(()=>!waiting&&project&&window.Routing)
 const click=async key=>page.locator('[data-do="'+key+'"]:visible').first().click()
 const act=key=>page.locator('[data-route="'+key+'"]').click()
 const ready=async()=>page.waitForSelector('[data-route="insert"]:enabled')
 const param=k=>page.locator('#routeForm [name="'+k+'"]')
 const launch=async()=>{await click('tab-production');await click('routing');await ready()}
 const insert=async()=>{await act('insert');await page.waitForSelector('#routeForm',{state:'hidden'});await page.waitForFunction(()=>!waiting)}
 await launch()
 if(process.env.RT_SHOT)await page.screenshot({path:'/tmp/route-ui.png'})
 assert.equal(await page.locator('#routeForm .rt-breakdown tbody tr').count(),5)
 await param('radius').fill('99')
 await page.waitForFunction(()=>document.querySelector('#routeForm .err')?.textContent.includes('kısa'))
 assert(await page.locator('[data-route=insert]').isDisabled())
 await param('radius').fill('26');await ready()
 const files={}
 for(const k of ['step','csv','points','dxf','template']){
  const [file]=await Promise.all([page.waitForEvent('download'),act(k)])
  files[k]=fs.readFileSync(await file.path())
  assert(files[k].length>30)
 }
 assert(files.step.toString().includes('ISO-10303'))
 assert(files.dxf.toString().includes('BEND_END'))
 assert(files.csv.toString().includes('Kesim boyu'))
 console.log('Previews, tangent limit, STEP, DXF, CSV and template export OK')
 await act('reverse');await ready()
 await page.selectOption('#rtAxis','ZXY');await act('auto');await ready()
 await page.setInputFiles('#rtFile',{name:'waypoints.csv',mimeType:'text/csv',buffer:files.points})
 await page.waitForFunction(()=>document.querySelector('[aria-label="P1 Z"]').value==='0')
 await ready()
 for(const k of ['hose','cable','wire','tray','duct','conduit','round','rect','ribbon']){
  await param('kind').selectOption(k)
  if(['cable','hose'].includes(k))await param('mode').selectOption('spline')
  await ready()
 }
 await page.setInputFiles('#rtFile',{name:'saved.json',mimeType:'application/json',buffer:files.template})
 await page.waitForFunction(()=>document.querySelector('#routeForm [name=kind]').value==='pipe')
 await ready();await insert()
 const info=()=>page.evaluate(()=>model().exchange.route)
 assert.equal((await info()).d,16)
 console.log('All sections, flex, XYZ and JSON import, insertion OK')
 await click('routing');await ready();await param('d').fill('13')
 await ready();await insert()
 assert.equal((await info()).d,13)
 const [file]=await Promise.all([page.waitForEvent('download'),click('save')])
 const blob=fs.readFileSync(await file.path())
 assert.equal(JSON.parse(blob).model.exchange.route.d,13)
 await click('undo');await page.waitForFunction(()=>!waiting&&model().exchange?.route?.d===16)
 await page.setInputFiles('#file',{name:'saved.eksen',mimeType:'application/json',buffer:blob})
 await page.waitForFunction(()=>!waiting&&model().exchange?.route?.d===13)
 console.log('Edit, save, undo and project reload OK')
 await click('assembly');await page.waitForFunction(()=>mode==='assembly')
 await launch();await param('kind').selectOption('wire')
 await page.setInputFiles('#rtFile',{name:'wire.csv',mimeType:'text/csv',buffer:Buffer.from('0;200;0\n100;200;0')})
 await page.waitForFunction(()=>document.querySelectorAll('#routeForm .rt-table tbody tr').length===2)
 await ready();await insert()
 assert(await page.evaluate(()=>components().length===2&&components()[1].model.exchange.route.kind==='wire'))
 assert.deepEqual(errors,[])
 console.log('Assembly addition OK')
}catch(err){
 if(page){
  console.error(errors,await page.evaluate(()=>document.querySelector('#routeForm .err')?.textContent||document.querySelector('#notice')?.textContent))
  if(process.env.RT_SHOT)await page.screenshot({path:'/tmp/route-error.png'})
 }
 throw err
}finally{if(br)await br.close();srv.kill('SIGINT')}
})().catch(e=>{console.error(e);process.exitCode=1})
