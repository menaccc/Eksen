
const {chromium}=require('playwright'),{spawn}=require('child_process'),fs=require('fs'),assert=require('node:assert/strict')
const cwd=require('node:path').resolve(__dirname,'..')
const scratch=fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'eksen-test-'))
process.chdir(scratch);fs.mkdirSync('tmp');fs.mkdirSync('release5')
const srv=spawn('sh',['Eksen.sh','--no-browser'],{cwd,env:{...process.env,HOME:scratch}})
srv.stderr.on('data',d=>console.error(String(d).slice(0,250)))
let br,page;const errors=[]
;(async()=>{
const url=await new Promise((res,rej)=>{srv.stdout.on('data',d=>{let s=String(d).match(/http:\/\/[^\s]+/);if(s)res(s[0])});srv.on('error',rej)})
br=await chromium.launch({executablePath:process.env.EKSEN_CHROMIUM||undefined,headless:true,args:['--no-sandbox',process.argv[3]?'--disable-webgl':'--enable-unsafe-swiftshader']})
page=await br.newPage({viewport:{width:1366,height:768},acceptDownloads:true})
page.setDefaultTimeout(20000)
page.on('pageerror',e=>errors.push(e.message))
page.on('dialog',async d=>d.accept())
await page.goto(url)
const wait=async()=>page.waitForFunction(()=>!waiting&&project!==undefined)
const click=async a=>{await page.locator(`button[data-do="${a}"]:visible`).first().click();await wait()}
const fill=async(n,v)=>page.locator(`input[name="${n}"]`).fill(String(v))
const submit=async()=>{await page.locator('#editor button[type=submit]').click();await wait();let m=await page.locator('#formerr').innerText();if(m)throw Error(m)}
const count=async n=>assert.equal(await page.locator('.node').count(),n)
const ready=async()=>await page.locator('#seek').waitFor()
const dl=async(btn,file)=>{
 const [d]=await Promise.all([page.waitForEvent('download'),click(btn)])
 await d.saveAs('tmp/'+file);const n=fs.statSync('tmp/'+file).size
 assert(n>140);console.log(d.suggestedFilename(),n)
}
await wait()

const sk=async k=>page.locator(`[data-sk="${k}"]`).first().click()
const shot=async name=>{await page.waitForTimeout(230);await page.screenshot({path:'release5/'+name+'.png'})}
const done=async()=>{await sk('apply');await page.locator('dialog.eskiz').waitFor({state:'detached'});await wait()}
const sel=async k=>{await page.locator(`[data-id="${k}"]`).first().click();await wait()}
const sample=async id=>{await click('samples');await click('sample-'+id)}
const prop=async(n,v)=>page.locator(`[data-prop="${n}"]`).fill(String(v))
const read=async()=>page.evaluate(()=>({mode,volume:mesh.volume,clashes:mesh.clashes,model:model(),selection:selected}))
const open=async op=>{await click('tab-inspect');await click('test-'+op)}
const close=async()=>page.keyboard.press('Escape')
const result=async()=>{await wait();return page.innerText('#inspectData')}
await open('distance')
assert((await result()).includes('Minimum mesafe'))
await page.selectOption('#geomKind','face');await page.click('#inspectForm button[type=submit]');await wait();await shot('face-measure')
assert((await result()).includes('Alan'))
await close();await open('section');assert((await result()).includes('Kontur'))
await close();await open('axes');assert((await result()).includes('Eksen 1'))
await close();await open('symmetry');assert((await result()).includes('hacim'))
await close();await open('check');await fill('minFace',150);await page.check('#keepCheck');await page.click('#inspectForm button[type=submit]');await wait();await shot('analysis')
assert((await result()).includes('Bulgu'))
await close();await dl('save','check.eksen');await open('compare')
await page.setInputFiles('#inspectFile','tmp/check.eksen');await page.click('#inspectForm button[type=submit]');await wait()
assert((await result()).includes('Aynı hacimsel'))
await close();await click('assembly');await click('component-copy');await open('distance')
assert((await result()).includes('Minimum mesafe'))
console.log('Analysis UI checks pass',errors);assert.deepEqual(errors,[])
})().catch(async e=>{console.error(e,errors);if(page){console.error(await page.evaluate(()=>document.querySelector('.sk-alert')?.innerText||document.querySelector('#notice')?.innerText));await page.screenshot({path:'release5/ierror.png'})}process.exitCode=1}).finally(async()=>{if(br)await br.close();srv.kill('SIGINT');process.chdir(cwd);if(!process.exitCode)fs.rmSync(scratch,{recursive:true,force:true});else console.error(scratch)})
