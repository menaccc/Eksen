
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
const a=await read()
await sel('f1');await click('tab-history');await click('hist-rename')
await fill('label','Mil deliği');await fill('folder','Gövde');await page.click('#renameNode button[type=submit]');await wait()
await page.fill('#treeSearch','mil')
assert.equal(await page.locator('.branch .node:visible').count(),1)
await page.keyboard.press('Escape');await shot('tree')
await click('hist-toggle')
assert(Math.abs((await read()).volume-a.volume-400*Math.PI*16)<.001)
assert(!(await page.evaluate(()=>mesh.camModel.features.some(f=>f.id==='f1'))))
await click('hist-toggle');assert.equal((await read()).volume,a.volume)
await click('hist-down');assert.equal((await read()).model.features[1].id,'f1')
await click('hist-timeline');await page.waitForSelector('#timeBack')
await page.click('#timeBack');await page.waitForFunction(()=>document.querySelector('.time-machine p').innerText.includes('cm³'))
await shot('rollback');await page.click('#timeEnd');await page.keyboard.press('Escape')
await click('hist-tail');assert((await read()).volume>a.volume)
await click('hist-restore');assert(Math.abs((await read()).volume-a.volume)<.001)
await dl('save','tree.eksen');await click('undo');await click('redo')
await click('new');await click('blank-rect');await page.setInputFiles('#file','tmp/tree.eksen')
await page.waitForFunction(()=>!waiting&&model().features.some(x=>x.node?.label==='Mil deliği'))
assert(Math.abs((await read()).volume-a.volume)<.001)
console.log('History rename, filter, reorder, suppression, CAM safety, undo, timeline, reopen pass',errors)
assert.deepEqual(errors,[])
})().catch(async e=>{console.error(e,errors);if(page){console.error(await page.evaluate(()=>document.querySelector('.sk-alert')?.innerText||document.querySelector('#notice')?.innerText));await page.screenshot({path:'release5/herror.png'})}process.exitCode=1}).finally(async()=>{if(br)await br.close();srv.kill('SIGINT');process.chdir(cwd);if(!process.exitCode)fs.rmSync(scratch,{recursive:true,force:true});else console.error(scratch)})
