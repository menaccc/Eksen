/* Eksen document round-trip. Start an isolated Linux FreeCAD session with a
   temporary HOME. Run EKSEN_CHROMIUM=/path/to/chromium node tests/test_documents.cjs. */
'use strict'
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const {spawn,execFileSync}=require('node:child_process')
const {once}=require('node:events')
const {createInterface}=require('node:readline')
async function test(){
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'eksen-documents-'))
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
  const doc=async id=>{await cmd('tab-doc');await cmd('doc-'+id)}
  const act=id=>$('.docDialog form [data-doc="'+id+'"]').click()
  const save=()=>$('.docDialog button[type="submit"]').click()
  const fill=(name,text)=>$('.docDialog [name="'+name+'"]').fill(text)
  const ready=()=>page.waitForFunction(()=>typeof project!=='undefined'&&project&&!waiting)
  const projectName=()=>page.evaluate(()=>project.name)
  await page.goto(url);await ready()
  await doc('settings')
  await $('.docDialog [name="remember"]').check()
  await $('.docDialog [name="backups"]').selectOption('3');await save()
  await doc('info');await fill('name','Göbek');await fill('author','Şahin')
  await act('add');await fill('prop','Sınıf');await fill('value','A');await save()
  assert.equal(await projectName(),'Göbek')
  await doc('template');await fill('label','İlk şablon');await save()
  await $('.docDialog [data-doc^="load-"]').click()
  await page.waitForFunction(()=>project.name==='İlk şablon kopya')
  assert.equal(await page.evaluate(()=>project.metadata.custom[0].value),'A')
  await cmd('doc-tab-0');await page.waitForFunction(()=>project.name==='Göbek')
  assert(await page.evaluate(()=>dirty))
  await doc('copy');await fill('filename','Göbek 2')
  await $('.docDialog [name="after"]').selectOption('open')
  let readyFile=page.waitForEvent('download');await save()
  const copy=await readyFile
  assert.equal(copy.suggestedFilename(),'Göbek 2.eksen')
  await copy.saveAs(path.join(home,'copy.eksen'))
  assert.equal(JSON.parse(fs.readFileSync(path.join(home,'copy.eksen'))).metadata.author,'Şahin')
  await page.waitForFunction(()=>project.name==='Göbek 2')
  readyFile=page.waitForEvent('download');await doc('saveall')
  await (await readyFile).saveAs(path.join(home,'tabs.zip'))
  execFileSync('python3',['-c','import sys, zipfile; f=zipfile.ZipFile(sys.argv[1]); assert f.testzip() is None and len(f.namelist())==3',path.join(home,'tabs.zip')])
  await cmd('assembly');await page.waitForFunction(()=>mode==='assembly'&&!waiting)
  readyFile=page.waitForEvent('download');await doc('zip')
  await (await readyFile).saveAs(path.join(home,'model.zip'))
  execFileSync('python3',['-c','import sys,zipfile; f=zipfile.ZipFile(sys.argv[1]); assert f.testzip() is None and len(f.namelist())==3 and "icerik.json" in f.namelist()',path.join(home,'model.zip')])
  await doc('reload');await page.waitForFunction(()=>mode==='design'&&!waiting)
  await doc('recent');await $('.docDialog [data-doc^="load-"]').first().waitFor();await act('cancel')
  const pending=page.waitForResponse(r=>r.url().endsWith('/documents')&&
   r.request().postDataJSON().name==='Kurtarma örneği')
  await doc('info');await fill('name','Kurtarma örneği');await save()
  const recovery=await (await pending).json()
  assert(recovery.items.some(i=>i.name==='Kurtarma örneği'&&i.pending))
  await page.reload();await ready();await $('#docRecover [data-do="doc-recovery"]').click()
  await $('.docDialog [data-doc^="load-"]').first().click()
  await page.waitForFunction(()=>project.name==='Kurtarma örneği'&&dirty)
  await doc('tabs');await act('all')
  await page.waitForFunction(()=>project===null&&mesh===null&&Documents.tabId()==null&&!dirty&&document.getElementById('empty9'))
  assert.deepEqual(errors,[])
  console.log('OK · document properties, templates, tabs, copies, ZIP, recent, recovery, close')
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
