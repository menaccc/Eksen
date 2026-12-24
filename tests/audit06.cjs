
const {chromium}=require('playwright'),{spawn}=require('child_process'),fs=require('fs'),assert=require('node:assert/strict')
const cwd=require('node:path').resolve(__dirname,'..')
const scratch=fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'eksen-test-'))
process.chdir(scratch);fs.mkdirSync('tmp');fs.mkdirSync('release6')
const srv=spawn('sh',['Eksen.sh','--no-browser'],{cwd,env:{...process.env,HOME:scratch}})
srv.stderr.on('data',d=>console.error(String(d).slice(0,250)))
let br,page;const errors=[]
;(async()=>{
const url=await new Promise((res,rej)=>{srv.stdout.on('data',d=>{let s=String(d).match(/http:\/\/[^\s]+/);if(s)res(s[0])});srv.on('error',rej)})
br=await chromium.launch({executablePath:process.env.EKSEN_CHROMIUM||undefined,headless:true,args:['--no-sandbox',process.argv[3]?'--disable-webgl':'--enable-unsafe-swiftshader']})
page=await br.newPage({viewport:{width:1366,height:768},acceptDownloads:true})
page.setDefaultTimeout(25000)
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
const shot=async name=>{await page.waitForTimeout(230);await page.screenshot({path:'release6/'+name+'.png'})}
const done=async()=>{await sk('apply');await page.locator('dialog.eskiz').waitFor({state:'detached'});await wait()}
const sel=async k=>{await page.locator(`[data-id="${k}"]`).first().click();await wait()}
const sample=async id=>{await click('samples');await click('sample-'+id)}
const prop=async(n,v)=>page.locator(`[data-prop="${n}"]`).fill(String(v))
const read=async()=>page.evaluate(()=>({mode,volume:mesh.volume,clashes:mesh.clashes,model:model(),selection:selected}))
const point=async xyz=>{const pix=await page.evaluate(xyz=>{const a=view.project(xyz);const r=$('view').getBoundingClientRect();return [a[0]+r.left,a[1]+r.top]},xyz);await page.mouse.click(...pix)}
const plane=async()=>page.evaluate(()=>getPlane()?.normal)
await click('new');await click('blank-rect')
await point([0,0,0]);await click('surface-hole');await prop('d',12);await done()
assert(await page.evaluate(()=>mesh.camFromFaces))
await click('cam')
const planned=()=>page.waitForFunction(()=>plan&&mode==='cam')
await planned()
await click('op-drill');await planned()
await click('audit')
for(const [k,v] of Object.entries({xmin:-120,xmax:120,ymin:-100,ymax:100,zmin:-25,zmax:25,rpm:12000,feed:4000,gap:1}))await page.fill('#audForm input[name='+k+']',String(v))
await page.click('#auAdd')
for(const [k,v] of Object.entries({xmin:-1,xmax:1,ymin:-1,ymax:1,z:1}))await page.fill('#auBars input[name='+k+']',String(v))
await page.click('#audForm button.secondary[type=submit]')
await page.waitForFunction(()=>document.querySelector('#auInfo')?.textContent.includes('Bağlama 1'))
await shot('audit')
await page.click('#auSave')
await page.waitForFunction(()=>document.querySelector('#formerr').textContent.includes('Bağlama 1'))
assert.equal(await page.evaluate(()=>plan),null)
await click('audit');await page.click('#auBars button');await page.click('#auSave');await planned()
assert.deepEqual(await page.evaluate(()=>project.audit.bars),[])
await dl('save','guards.eksen')
await click('design')
await page.setInputFiles('#file','tmp/guards.eksen')
await page.waitForFunction(()=>!waiting&&project.audit?.xmin===-120)
await click('cam');await planned();await click('audit');await page.click('#auOff');await planned()
assert.equal(await page.evaluate(()=>project.audit),undefined)
assert.deepEqual(errors,[]);console.log('Audit & guard UI OK')
})().catch(async e=>{console.error(e,errors);if(page){console.error(await page.evaluate(()=>document.querySelector('.sk-alert')?.innerText||document.querySelector('#notice')?.innerText));await page.screenshot({path:'release6/aerror.png'})}process.exitCode=1}).finally(async()=>{if(br)await br.close();srv.kill('SIGINT');process.chdir(cwd);if(!process.exitCode)fs.rmSync(scratch,{recursive:true,force:true});else console.error(scratch)})
