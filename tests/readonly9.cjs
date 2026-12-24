/* DOS-010. EKSEN_CHROMIUM=/path/to/chromium node tests/readonly9.cjs */
'use strict'
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const {createInterface}=require('node:readline')

async function test(){
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'eksen-ro9-'))
 const cwd=path.resolve(__dirname,'..')
 const server=spawn('sh',['Eksen.sh','--no-browser'],{cwd,env:{...process.env,HOME:home},stdio:['ignore','pipe','inherit']})
 let browser,page
 try{
  let url=''
  for await(const line of createInterface({input:server.stdout})){
   if(line.startsWith('http://127.0.0.1:')){url=line;break}
  }
  assert(url,'Local server failed to start')
  browser=await chromium.launch({headless:true,executablePath:process.env.EKSEN_CHROMIUM||undefined,
   args:['--no-sandbox',process.argv.includes('--no-webgl')?'--disable-webgl':'--enable-unsafe-swiftshader']})
  page=await browser.newPage({viewport:{width:1366,height:768},acceptDownloads:true})
  const errors=[],dialogs=[],downloads=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('dialog',async d=>{dialogs.push(d.message());await d.dismiss()})
  page.setDefaultTimeout(20000)
  const $=s=>page.locator(s),cmd=id=>$('[data-do="'+id+'"]:visible').first().click()
  const ready=()=>page.waitForFunction(()=>typeof project!=='undefined'&&project&&!waiting)
  const current=()=>page.evaluate(()=>({
   project,selected,mode,historyBack,historyNext,dirty,tab:Documents.tabId(),volume:mesh.volume,
   camera:[viewName,view.yaw,view.elevation,view.roll,view.offset,view.scale]
  }))
  const thickness=async n=>{
   await $('#editor [name=t]').fill(String(n))
   await $('#editor [type=submit]').click()
   await page.waitForFunction(n=>!waiting&&project.model.stock.t===n,n)
  }
  const source=(name,buffer)=>({name,mimeType:'application/octet-stream',buffer:Buffer.from(buffer)})
  const pick=async file=>{
   await cmd('tab-doc')
   const [picker]=await Promise.all([page.waitForEvent('filechooser'),cmd('readonly9')])
   assert.equal(await picker.element().getAttribute('id'),'readonlyFile9')
   await picker.setFiles(file)
   await $('#readonlyView9').waitFor()
  }
  const show=async file=>{
   await pick(file)
   await page.waitForFunction(()=>document.querySelector('#ro9Error')?.textContent.trim()||
    (document.querySelector('#ro9Fit:enabled')&&document.querySelector('#ro9Canvas')?.offsetWidth))
   assert.equal((await $('#ro9Error').textContent()).trim(),'')
   assert((await $('#ro9Canvas').boundingBox()).width>120)
  }
  const close=async(esc=false)=>{
   if(esc)await page.keyboard.press('Escape')
   else await $('#ro9Close').click()
   await $('#readonlyView9').waitFor({state:'hidden'})
   await ready()
  }
  await page.goto(url);await ready()
  await cmd('new');await cmd('blank-rect');await ready()
  // Export actual OCCT files before making unsaved modifications.
  const exports={}
  for(const fmt of ['iges','brep','stl']){
   await cmd('export')
   const [d]=await Promise.all([page.waitForEvent('download'),cmd('exp-'+fmt)])
   exports[fmt]=fs.readFileSync(await d.path())
   await ready()
  }
  page.on('download',d=>downloads.push(d.suggestedFilename()))
  const example=file=>fs.readFileSync(path.join(cwd,'samples',file))
  const assy=example('Mil_Flans.eksen'),step=example('Konsol.step')
  const part=example('Markali_Plaka.eksen')
  const src=path.join(home,'İş parçası.eksen')
  fs.writeFileSync(src,part)
  const clean=await current()
  await show(src);await close(true)
  assert.deepEqual(await current(),clean)

  await thickness(15);await thickness(18);await cmd('undo')
  await page.waitForFunction(()=>!waiting&&historyNext.length===1)
  const initial=await current()
  assert(initial.dirty&&initial.historyBack.length===1&&initial.project.model.stock.t===15)
  await show(src)
  const canvas=$('#ro9Canvas')
  await $('#ro9View').selectOption('top')
  const top=await canvas.screenshot()
  await $('#ro9View').selectOption('front')
  assert(!top.equals(await canvas.screenshot()),'Camera should show a different projection')
  await $('#ro9Fit').click()
  await canvas.click()
  for(const key of ['Control+z','Control+y','Control+s','Control+b','Delete','F2'])await page.keyboard.press(key)
  // Dropping another project on a modal must not replace the active project.
  await canvas.evaluate((el,p)=>{
   const dataTransfer=new DataTransfer()
   dataTransfer.items.add(new File([p],'dropped.eksen',{type:'application/json'}))
   el.dispatchEvent(new DragEvent('drop',{dataTransfer,bubbles:true,cancelable:true}))
  },assy.toString())
  assert(await $('#readonlyView9').isVisible())
  await close()
  assert.deepEqual(await current(),initial)
  assert.deepEqual(dialogs,[]);assert.deepEqual(downloads,[])
  console.log('DOS-010 clean/dirty project, undo/redo stacks, projection, save and drop isolation OK')

  for(const [name,b] of [['Montaj.eksen',assy],['Eski.JSON',assy],['A.step',step],['B.STP',step],
   ['C.brep',exports.brep],['D.BRP',exports.brep],['E.iges',exports.iges],['F.IGS',exports.iges],['G.STL',exports.stl]]){
   await show(source(name,b));await close()
   assert.deepEqual(await current(),initial,name)
  }
  const profile=source('Bağlantı.DXF',[0,'SECTION',2,'ENTITIES',0,'LWPOLYLINE',90,4,70,1,
   10,0,20,0,10,60,20,0,10,60,20,40,10,0,20,40,0,'CIRCLE',10,30,20,20,40,4,0,'ENDSEC',0,'EOF'].join('\n'))
  await pick(profile);await $('#ro9Dxf svg').waitFor();await close()
  assert.deepEqual(await current(),initial)
  console.log('DOS-010 .eksen part and assembly, JSON, STEP/STP, BREP/BRP, IGES/IGS, STL, DXF OK')

  for(const bad of ['{','{"version":999,"model":{}}','{"version":8,"model":{"stock":{"type":"disc","w":-5,"t":10}}}']){
   await pick(source('Bozuk.eksen',bad))
   await $('#ro9Error:not(:empty)').waitFor()
   assert.equal(await $('#ro9Copy:enabled:visible').count(),0)
   await close()
   assert.deepEqual(await current(),initial)
  }
  await show(src);await $('#ro9Copy').click()
  await page.waitForFunction(id=>!waiting&&Documents.tabId()!==id,initial.tab)
  const copy=await current()
  assert(copy.dirty)
  assert.equal(copy.project.jobs.rows.length,4)
  assert.equal(copy.project.model.stock.t,12)
  await thickness(14)
  assert.deepEqual(fs.readFileSync(src),part)
  await cmd('doc-tab-0');await page.waitForFunction(id=>!waiting&&Documents.tabId()===id,initial.tab)
  assert.deepEqual(await current(),initial)
  await show(src);await close()
  assert.deepEqual(await current(),initial)
  await pick(profile);await $('#ro9Dxf svg').waitFor()
  await $('#ro9Copy').click()
  await $('.dxfDialog [type=submit]:enabled').waitFor()
  await $('.dxfDialog [name=depth]').fill('8')
  await $('.dxfDialog [type=submit]').click()
  await page.waitForFunction(id=>!waiting&&Documents.tabId()!==id,initial.tab)
  const dxf=await current()
  assert(dxf.dirty&&dxf.project.model.base.innerProfiles.length===1)
  assert(Math.abs(dxf.volume-8*(2400-16*Math.PI))<.01)
  await cmd('doc-tab-0');await page.waitForFunction(id=>!waiting&&Documents.tabId()===id,initial.tab)
  assert.deepEqual(await current(),initial)
  assert.deepEqual(downloads,[]);assert.deepEqual(dialogs,[]);assert.deepEqual(errors,[])
  console.log('DOS-010 invalid files, editable copy in new tab, source bytes, original tab and reopen OK')
 }catch(e){
  if(page)console.error(await page.evaluate(()=>document.body.innerText.slice(-820)))
  throw e
 }finally{
  if(browser)await browser.close()
  if(server.exitCode===null){const ended=once(server,'exit');server.kill('SIGINT');await ended}
  fs.rmSync(home,{recursive:true,force:true})
 }
}
test().catch(e=>{console.error(e);process.exitCode=1})
