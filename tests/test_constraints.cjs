/* Eksen native driving sketch constraints. Start an isolated Linux FreeCAD session with a
   temporary HOME. Run EKSEN_CHROMIUM=/path/to/chromium node tests/test_constraints.cjs. */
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
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'eksen-constraints-'))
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

  const rect={kind:'extrude',length:10,profile:{type:'polygon',points:[[-25,-15],[25,-15],[25,15],[-25,15]]}}
  await page.evaluate(async base=>apply({name:'Zincir',model:{base}},'stock',true,'reset',true),rect)
  const ready=()=>page.waitForFunction(()=>{const el=document.getElementById('conEditor');return el&&!el.inert})
  const open=async()=>{await cmd('tab-sketch');await cmd('constraints');await ready()}
  const action=async id=>{await page.click('#con'+id);await ready()}
  const solve=async(t,a,v,b,ref=false)=>{
   await page.selectOption('#conKind',t)
   await page.selectOption('#conA',String(a))
   if(b!=null)await page.selectOption('#conB',String(b))
   if(v!=null)await page.fill('#conValue',String(v))
   if(ref)await page.check('#conRef')
   await action('Add')
  }
  const save=async()=>{await page.click('#conEditor button[type=submit]');await page.waitForFunction(()=>!waiting&&!document.querySelector('#modal[open]'))}
  const dof=async()=>page.textContent('#conDof')
  const rows=()=>page.locator('#conRows button').count()
  const volume=()=>page.evaluate(()=>mesh.volume)
  await open()
  assert.match(await dof(),/^8 /)
  await action('Auto');assert.match(await dof(),/^4 /)
  await solve('Distance',0,65)
  await solve('Distance',1,22)
  await solve('Length',0,null,2,true)
  assert.equal(await rows(),7)
  assert.match(await dof(),/^2 /)
  await action('Full');assert.equal(await dof(),'Tam tanımlı')
  if(process.env.CON_SHOTS)await page.screenshot({path:'/tmp/constraints.png'})
  await solve('Distance',0,10)
  assert.match(await page.innerText('#conEditor .err'),/ilişki|çözülemedi/i)
  assert.equal(await rows(),9)
  await page.click('[data-rel="4"]')
  await page.fill('#conValue','60');await action('Add')
  assert.equal(await rows(),9)
  await save()
  assert(Math.abs((await volume())-60*22*10)<1e-4)
  await cmd('undo');await page.waitForFunction(()=>!waiting)
  assert(Math.abs((await volume())-50*30*10)<1e-4)
  await cmd('redo');await page.waitForFunction(()=>!waiting)
  assert(Math.abs((await volume())-60*22*10)<1e-4)
  const [file]=await Promise.all([page.waitForEvent('download'),cmd('save')])
  await page.setInputFiles('#file',{name:'Yeni.eksen',mimeType:'application/json',buffer:fs.readFileSync(await file.path())})
  await page.waitForFunction(()=>!waiting&&!dirty&&project.model.base.relations?.length===9)
  await open();assert.equal(await dof(),'Tam tanımlı')
  await page.click('[data-rel="4"]')
  await action('Delete');assert.match(await dof(),/^1 /)
  await action('Undo');assert.equal(await dof(),'Tam tanımlı')
  await action('Clear');assert.equal(await rows(),0)
  await save();assert.equal(await page.evaluate(()=>model().base.relations),undefined)
  const circle={type:'circle',x:0,y:0,r:20}
  await page.evaluate(async c=>apply({name:'Halka',model:{base:{kind:'extrude',length:3,profile:c,innerProfiles:[{...c,x:1,r:2}]}}},'stock',true,'reset',true),circle)
  await open()
  await solve('Concentric',0,null,1)
  await solve('Diameter',0,50)
  await solve('Radius',1,6)
  await solve('Lock',0)
  assert.equal(await dof(),'Tam tanımlı')
  await save()
  assert(Math.abs((await volume())-Math.PI*(25**2-36)*3)<1e-3)
  assert.deepEqual(errors,[])
  console.log('OK · driving dimensions, conflicts, auto relations, DoF, references, undo, file roundtrip and annulus')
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
