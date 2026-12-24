const {chromium}=require('playwright'),{spawn}=require('child_process'),assert=require('node:assert/strict')
const srv=spawn('sh',['Eksen.sh','--no-browser'],{cwd:require('node:path').resolve(__dirname,'..')})
srv.stderr.on('data',d=>console.error(String(d).slice(-250)))
let br,page;const errors=[]
;(async()=>{
 const url=await new Promise((res,rej)=>{srv.stdout.on('data',d=>{let s=String(d).match(/http:\/\/[^\s]+/);if(s)res(s[0])});srv.on('error',rej)})
 br=await chromium.launch({executablePath:process.env.EKSEN_CHROMIUM||undefined,headless:true,args:['--no-sandbox','--enable-unsafe-swiftshader']})
 page=await br.newPage({viewport:{width:1366,height:768}})
 page.setDefaultTimeout(17000)
 page.on('pageerror',e=>{errors.push(e.message);console.log('ERROR',e)})
 page.on('dialog',async d=>d.accept())
 await page.goto(url);await page.waitForFunction(()=>project&&!waiting)
 const click=async a=>page.locator('button[data-do="'+a+'"]:visible').first().click()
 const hw=async k=>page.locator('.hole-wiz [data-hw="'+k+'"]').click()
 const type=async k=>page.locator('.hole-wiz [data-kind="'+k+'"]').click()
 const field=k=>page.locator('.hole-wiz [name="'+k+'"]')
 const fill=async(k,v)=>field(k).fill(String(v))
 const use=async(k,v)=>field(k).selectOption(String(v))
 const point=async xyz=>{
   const pos=await page.evaluate(xyz=>{const p=view.project(xyz),r=$('view').getBoundingClientRect();return [p[0]+r.left,p[1]+r.top]},xyz)
   await page.mouse.click(...pos)
 }
 const wizard=async(xyz,selectFirst=false)=>{
  if(selectFirst)await point(xyz)
  await click('tab-more');await click('holes')
  if(!selectFirst)await point(xyz)
  await page.locator('dialog.hole-wiz[open]').waitFor()
 }
 const ready=async()=>page.waitForFunction(()=>!waiting)
 const verify=async expected=>{
  await ready()
  const actual=await page.evaluate(()=>mesh.volume)
  assert.ok(Math.abs(actual-expected)<.002,actual+' vs '+expected)
 }
 const submit=async expected=>{
  assert.ok(await page.locator('.hole-wiz button[type=submit]').isEnabled(),await page.locator('.hw-foot [role=status]').innerText())
  await page.locator('.hole-wiz button[type=submit]').click()
  await page.waitForSelector('.hole-wiz',{state:'detached'})
  await verify(expected)
 }
 const fresh=async()=>{await click('new');await click('blank-rect');await ready();await wizard([0,0,0]);await hw('center')}
 const disabled=()=>page.locator('.hole-wiz button[type=submit]').isDisabled()
 const V=120*80*12,pi=Math.PI
 const preview=async()=>{
  await hw('preview')
  await page.waitForFunction(()=>document.querySelector('.hw-foot [role=status]').innerText.includes('hacim')||document.querySelector('.hw-error'))
  assert(await page.locator('.hw-map canvas').isVisible(),await page.locator('.hw-foot [role=status]').innerText())
  await verify(V)
  if(process.env.EKSEN_HOLE_SHOT)await page.screenshot({path:process.env.EKSEN_HOLE_SHOT})
 }
 await fresh()
 await use('end','blind');await use('tip','cone');await fill('pointAngle',90)
 await fill('depth',3);assert(await disabled())
 await fill('depth',9);await preview()
 await submit(V-pi*9*7)
 await click('undo');await verify(V)
 await click('redo');await verify(V-pi*9*7)
 console.log('Blind drill, physical point depth, preview and undo OK')
 await fresh()
 await type('step');await fill('middle',14);assert(await disabled())
 await fill('middle',9);await fill('bore',2);await fill('middleDepth',5)
 await submit(V-pi*(9*12+2*(36-20.25)+5*(20.25-9)))
 assert.equal(await page.evaluate(()=>steps().length),3)
 console.log('Three diameters and depth constraints OK')
 const A=d=>pi*d*d/4+d*20
 for(const kind of ['plain','bore','sink','step']){
  await fresh();await type(kind);await use('shape','slot');await fill('pitch',20)
  await fill('x',52);assert(await disabled())
  await fill('x',0);await fill('rotation',35)
  let extra=0
  if(kind==='bore'||kind==='step'){await fill('bore',3);extra=3*(A(12)-A(6))}
  if(kind==='step'){await fill('middleDepth',7);extra+=4*(A(9)-A(6))}
  if(kind==='sink'){await fill('angle',90);extra=3*(20*9+pi*21-A(6));await preview()}
  await submit(V-12*A(6)-extra)
  assert.equal(await page.evaluate(()=>steps()[0].profile.type),'slot')
  console.log(kind+' oblique slot volume, boundary check OK')
 }
 await fresh();await use('shape','slot')
 await hw('add')
 await page.locator('.hw-face').click({position:{x:120,y:135}})
 await fill('x',9);await fill('y',3)
 assert(await disabled())
 await fill('y',10);assert(!await disabled())
 await hw('cancel')
 console.log('Multiple slot clearance OK')
 assert.deepEqual(errors,[])
})().catch(async e=>{
 console.error(e)
 if(page){console.error(await page.evaluate(()=>document.querySelector('.hw-foot')?.innerText||document.querySelector('#notice')?.innerText));if(process.env.EKSEN_HOLE_SHOT)await page.screenshot({path:process.env.EKSEN_HOLE_SHOT+'.err.png'})}
 process.exitCode=1
}).finally(async()=>{if(br)await br.close();srv.kill('SIGINT')})
