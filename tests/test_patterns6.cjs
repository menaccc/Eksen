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
 await page.waitForFunction(()=>!waiting&&project&&window.Patterns6)
 const click=async key=>page.locator('[data-do="'+key+'"]:visible').first().click()

 const act=k=>page.locator('[data-pat="'+k+'"]').click()
 const ready=()=>page.waitForSelector('[data-pat="apply"]:enabled')
 const param=k=>page.locator('#patternTable [name="'+k+'"]')
 const launch=async()=>{await click('tab-history');await click('patterns6');await ready()}
 const check=async n=>assert(Math.abs(await page.evaluate(()=>mesh.volume)-(160000-n*4*Math.PI*5))<.001)
 const submit=async k=>{await act(k);await page.waitForSelector('#patternTable',{state:'hidden'});await page.waitForFunction(()=>!waiting)}
 await page.evaluate(()=>apply({name:'Test',model:{stock:{type:'rect',w:100,h:80,t:20,r:0},features:[],operations:[{kind:'extrude',mode:'cut',length:5,profile:{type:'circle',x:-20,y:0,r:2},guides:[{kind:'point',points:[[0,20]]},{kind:'point',points:[[15,5]]}]}]}},'@s0',true,'reset'))
 await check(1);await launch()
 await act('generate');await ready()
 if(process.env.PT_SHOT)await page.screenshot({path:'/tmp/pt-view.png'})
 assert.equal(await page.locator('.pt-table tbody tr').count(),5)
 await page.getByLabel('Kopya 3 atla').check()
 await page.getByLabel('Kopya 1 Ölçek').fill('2')
 await ready();await submit('apply');await check(12)
 console.log('Grid, skip and scale OK')
 await launch()
 assert(await page.getByLabel('Kopya 3 atla').isChecked())
 const [file]=await Promise.all([page.waitForEvent('download'),act('csv')])
 const blob=fs.readFileSync(await file.path())
 for(const type of ['stagger','radial','guides','path']){
  await param('type').selectOption(type);await act('generate');await ready()
 }
 await param('type').selectOption('repeat');await param('n').fill('2');await param('dx').fill('20');await param('dy').fill('-16')
 await act('generate');await ready()
 await page.setInputFiles('#ptFile',{name:'sample.csv',mimeType:'text/csv',buffer:blob})
 await page.waitForFunction(()=>document.querySelector('[aria-label="Kopya 3 atla"]').checked)
 await ready();await submit('apply');await check(12)
 await launch();await submit('remove');await check(1)
 console.log('Staggered, radial, guides, path, nested, CSV and removal OK')
 assert.deepEqual(errors,[])
}catch(err){
 if(page){
  console.error(errors,await page.evaluate(()=>document.querySelector('#patternTable .err')?.textContent||document.querySelector('#notice')?.textContent))
  if(process.env.PT_SHOT)await page.screenshot({path:'/tmp/pattern-error.png'})
 }
 throw err
}finally{if(br)await br.close();srv.kill('SIGINT')}
})().catch(e=>{console.error(e);process.exitCode=1})
