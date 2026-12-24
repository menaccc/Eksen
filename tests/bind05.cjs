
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

await page.keyboard.press('s')
await page.fill('#commandTerm','kalip acisi')
assert.equal(await page.locator('#results button').count(),1)
await page.locator('#modal [data-do=close]').first().click()
await click('customize')
await page.locator('.tabChoices [value="tab-more"]').uncheck()
await page.selectOption('#keyBind0','test-check')
await page.selectOption('#keyBind7','materials')
await shot('bind')
await page.locator('#bindings button.primary').click();await page.locator('#modal[open]').waitFor({state:'hidden'})
assert.equal(await page.locator('#modes [data-do="tab-more"]').isVisible(),false)
await page.keyboard.press('1');await page.waitForSelector('#inspectForm')
await page.locator('#modal [data-do=close]').first().click()
let center=await page.locator('#view').boundingBox()
await page.keyboard.down('Shift');await page.mouse.move(center.x+125,center.y+125);await page.mouse.down({button:'right'});await page.mouse.move(center.x+220,center.y+125,{steps:4});await page.mouse.up({button:'right'});await page.keyboard.up('Shift')
await page.waitForSelector('#modal[open]')
assert.match(await page.innerText('#modal'),/Malzeme/)
await page.locator('#modal [data-do=close]').first().click()
await click('customize');await page.click('#resetBinds');await page.locator('#bindings button.primary').click();await page.locator('#modal[open]').waitFor({state:'hidden'})
assert(await page.locator('#modes [data-do="tab-more"]').isVisible())
await page.keyboard.press('1');assert(!await page.locator('#modal').isVisible())
for(const a of ['tab-doc','tab-more','tab-inspect','tab-history','tab-view','tab-sketch','design','assembly']){
 await click(a)
 console.log(a,await page.evaluate(()=>[commandRows().length,$('tools').scrollWidth-$('tools').offsetWidth]))
}
console.log('Search, custom tabs, shortcuts and gestures OK')
assert.deepEqual(errors,[])
})().catch(async e=>{console.error(e,errors);if(page){console.error(await page.evaluate(()=>document.querySelector('.sk-alert')?.innerText||document.querySelector('#notice')?.innerText));await page.screenshot({path:'release5/berror.png'})}process.exitCode=1}).finally(async()=>{if(br)await br.close();srv.kill('SIGINT');process.chdir(cwd);if(!process.exitCode)fs.rmSync(scratch,{recursive:true,force:true});else console.error(scratch)})
