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
 page.setDefaultTimeout(12000)
 page.on('pageerror',e=>errors.push(e.message))
 await page.goto(url)
 const wait=()=>page.waitForFunction(()=>project&&!waiting)
 const click=a=>page.locator('[data-do="'+a+'"]:visible').first().click()
 const fill=(field,v)=>page.fill('#costForm [name="'+field+'"]',String(v))
 const choice=k=>page.selectOption('#costForm [name=method]',k)
 const open=async()=>{await click('tab-production');await click('costs');await page.waitForSelector('#costForm')}
 const calc=async()=>{
  await page.click('#costForm button[type=submit]')
  await page.waitForFunction(()=>!waiting&&(!document.querySelector('#costSave').disabled||document.querySelector('#costError').textContent))
  assert.equal(await page.innerText('#costError'),'')
 }
 await wait()
 await page.evaluate(()=>apply(clone(examples[5]),'stock',true,'reset'))
 await open();await fill('price',180);await fill('qty',4);await fill('rate',200)
 await page.check('#costForm [name=auto]')
 await page.click('#costExtra summary');await page.click('#costAdd')
 await page.fill('#costRows input[type=text]','Kaplama');await fill('line',5)
 await calc()
 assert.match(await page.innerText('#costResult'),/CAM/)
 if(process.env.ED_SHOTS)await page.screenshot({path:'/tmp/costs.png'})
 const [dl]=await Promise.all([page.waitForEvent('download'),page.click('#costCSV')])
 assert(require('fs').readFileSync(await dl.path(),'utf8').includes('Kaplama'))
 await page.evaluate(()=>{window.print=()=>{window.proof=document.getElementById('costPrint').textContent}})
 await page.click('#costPDF')
 assert.match(await page.evaluate(()=>window.proof),/Parti teklifi/)
 if(process.env.ED_SHOTS){
  await page.pdf({path:'/tmp/cost-print.pdf',format:'A4'})
 }
 await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')))
 await page.click('#costSave')
 await page.evaluate(()=>apply(JSON.parse(JSON.stringify(project)),'stock',true,'reset'))
 await open()
 assert.equal(await page.locator('#costForm [name=price]').inputValue(),'180')
 await choice('print');await fill('grams',32);await calc()
 await choice('weld');await fill('weldM',1);await fill('weldRate',2);await calc()
 await choice('mold');await fill('cavities',3);await calc()
 await choice('cast');await calc()
 await page.click('#modal [data-do=close]')
 await page.evaluate(()=>apply(clone(examples[4]),'stock',true,'reset'))
 await open();await fill('price',350)
 await page.locator('#costForm details summary').first().click()
 await fill('part0',240);await calc()
 assert.match(await page.textContent('#costResult'),/Bileşenler/)
 await page.click('#modal [data-do=close]')
 await page.evaluate(()=>apply({name:'Sac',model:{sheet:{type:'L',w:60,h:22,t:2,k:.4,r:3,length:75}}},'stock',true,'reset'))
 await open();await fill('price',140);await fill('cut',5);await fill('bend',12)
 await calc()
 assert.match(await page.innerText('#costResult'),/büküm/)
 assert.deepEqual(errors,[])
 console.log('Costs, seven methods, CAM duration, CSV, quote and project reload OK')
}catch(e){
 console.error(e,errors)
 if(page){console.error(await page.locator('body').innerText().then(t=>t.slice(-650)));await page.screenshot({path:'/tmp/cost_fail.png'})}
 process.exitCode=1
}finally{if(br)await br.close();srv.kill('SIGINT')}
})()
