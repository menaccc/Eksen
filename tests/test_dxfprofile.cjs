/* Eksen native DXF profiles. Start an isolated Linux FreeCAD session with a
   temporary HOME. Run EKSEN_CHROMIUM=/path/to/chromium node tests/test_dxfprofile.cjs. */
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
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'eksen-dxf-'))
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
  const file=rows=>({name:'Şase.dxf',mimeType:'image/vnd.dxf',buffer:Buffer.from([0,'SECTION',2,'ENTITIES',...rows,0,'ENDSEC',0,'EOF'].join('\n'))})
  const outer=[0,'LWPOLYLINE',90,4,70,1,10,0,20,0,10,60,20,0,10,60,20,40,10,0,20,40]
  await cmd('tab-doc')
  const picking=page.waitForEvent('filechooser')
  await cmd('dxf-import')
  await (await picking).setFiles(file([...outer,0,'CIRCLE',10,30,20,20,40,4]))
  await $('.dxfPreview svg').waitFor()
  await $('.dxfDialog [name=depth]').fill('8')
  await $('.dxfDialog [name=reverse]').check()
  await $('.dxfDialog [type=submit]').click()
  await page.waitForFunction(()=>typeof project!=='undefined'&&project.name==='Şase'&&!waiting)
  const [volume,count,lo,hi]=await page.evaluate(()=>[mesh.volume,model().base.innerProfiles.length,...mesh.bounds])
  assert.equal(count,1)
  assert(Math.abs(volume-8*(2400-Math.PI*16))<.01)
  assert(Math.abs(lo[0]+30)<.001&&Math.abs(hi[2]-8)<.001)
  await cmd('edit-profile')
  await $('dialog.eskiz').waitFor()
  await page.locator("dialog.eskiz [data-sk=cancel]").click()
  await page.locator('dialog.eskiz').waitFor({state:'detached'})
  await $('#file').setInputFiles(file([...outer,0,'ARC',40,2]))
  await $('.dxfDialog .err:not(:empty)').waitFor()
  assert((await $('.dxfDialog .err').innerText()).includes('ARC'))
  assert(await $('.dxfDialog [type=submit]').isDisabled())
  assert.deepEqual(errors,[])
  console.log('OK · DXF preview, native extrusion, inner circle, reopened sketch, unsupported geometry')
 }catch(e){
  if(page)console.error(await page.evaluate(()=>document.body.innerText.slice(-1050)))
  throw e
 }finally{
  if(browser)await browser.close()
  if(server.exitCode===null){const ended=once(server,'exit');server.kill('SIGINT');await ended}
  fs.rmSync(home,{recursive:true,force:true})
 }
}
test().catch(e=>{console.error(e);process.exitCode=1})
