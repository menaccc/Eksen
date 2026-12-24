/* Eksen quality inspection. Start an isolated Linux FreeCAD session with a
   temporary HOME. Run EKSEN_CHROMIUM=/path/to/chromium node tests/test_quality.cjs. */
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
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'eksen-quality-'))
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
  const open=async()=>{await cmd('tab-production');await cmd('quality');await $('#qcEditor tbody tr').first().waitFor()}
  const row=(i,k)=>$('#qcEditor tbody tr').nth(i).locator('[data-field="'+k+'"]')
  const save=async()=>{await $('#qcEditor [type=submit]').click();await page.waitForFunction(()=>!document.querySelector('#modal[open]'))}
  await open()
  assert.equal(await $('#qcEditor tbody tr').count(),43)
  await $('#qcFirst').fill('8')
  await $('#qcLot').fill('Lot 123')
  await $('#qcTol').fill('0.1');await $('#qcFill').click()
  await row(0,'a').fill('144.1')
  await row(0,'b').fill('143.89')
  assert.equal(await row(0,'a').getAttribute('data-result'),'Uygun')
  assert.equal(await row(0,'b').getAttribute('data-result'),'Ret')
  if(process.env.FRAME_SHOTS)await page.screenshot({path:'/tmp/quality.png'})
  for(const id of ['qcCSV','qcReport','qcSVG']){
   const [dl]=await Promise.all([page.waitForEvent('download'),$('#'+id).click()])
   const raw=fs.readFileSync(await dl.path(),'utf8')
   assert(raw.includes(id==='qcSVG'?'>8<':'Lot 123'))
   if(id!=='qcSVG')assert(raw.includes('Ret')&&raw.includes('Uygun'))
  }
  await row(0,'lo').fill('1');await $('#qcEditor [type=submit]').click()
  assert((await $('#qcFeedback').innerText()).includes('aşıyor'))
  await row(0,'lo').fill('-0.1');await save()
  const [archive]=await Promise.all([page.waitForEvent('download'),cmd('save')])
  const file=await archive.path()
  assert.equal(JSON.parse(fs.readFileSync(file)).quality.rows[0].a,144.1)
  await $('#file').setInputFiles({name:'Kontrol.eksen',mimeType:'application/json',buffer:fs.readFileSync(file)})
  await page.waitForFunction(()=>!waiting&&project.quality)
  await open()
  assert.equal(await row(0,'b').inputValue(),'143.89')
  await save()
  await page.evaluate(async()=>{const p=clone(project);p.model.stock.w=145;await apply(p,'stock',true,'edit',true)})
  await open()
  assert(await $('#qcCSV').isDisabled())
  await $('#qcReset').click()
  assert.equal(await row(0,'a').inputValue(),'')
  await save()
  await page.evaluate(async()=>{
   const {top}=await api('drawing',{model:model()})
   const point=top.centers.find(c=>Math.abs(c[2]-40)<.001)
   if(!point)throw Error('Missing top circle')
   const item={view:'top',tool:'dia',xy:[1,1],points:[point],tol:'pair',low:-.025,up:.05}
   project.drawings=Drawing.normalize({sheets:[{items:[item,item,item]}]})
  })
  await open()
  await $('#qcReset').click()
  assert.equal(await $('#qcEditor tbody tr').count(),46)
  assert.equal(await row(43,'lo').inputValue(),'-0.025')
  assert.equal(await row(43,'hi').inputValue(),'0.05')
  await $('#qcNext').click()
  assert.equal(await $('#qcSketch [data-qgroup]').count(),1)
  await $('#qcPrev').click()
  assert.equal(await $('#qcSketch [data-qgroup]').count(),12)
  await save()
  assert.deepEqual(errors,[])
  console.log('Inspection balloons, signed tolerances, results, exports, persistence and stale checks passed')
 }catch(e){
  console.error(e,await page?.locator('#qcResult').allTextContents())
  if(page)await page.screenshot({path:'/tmp/qc-error.png'})
  process.exitCode=1
 }finally{
  if(browser)await browser.close()
  server.kill('SIGINT')
  if(server.exitCode==null)await Promise.race([once(server,'exit'),new Promise(r=>setTimeout(r,1500))])
  fs.rmSync(home,{force:true,recursive:true})
 }
}
test().catch(e=>{console.error(e);process.exitCode=1})
