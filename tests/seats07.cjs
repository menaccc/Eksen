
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
await sample(8)
await click('cam');await ready()
await click('op-seat');await ready()
assert.equal(await page.evaluate(()=>plan.passes),5)
await click('op-sink');await ready()
await fill('angle',82)
await click('calc')
await page.waitForFunction(()=>document.querySelector('#formerr').textContent.includes('90'))
assert(!await page.evaluate(()=>plan))
await fill('angle',90);await fill('nose',2);await click('calc');await ready()
assert.equal(await page.evaluate(()=>Math.min(...plan.moves.map(p=>p[2]))),-5)
await click('jobs')
const check=async()=>{await page.click('[data-job=check]');await page.waitForFunction(()=>document.querySelector('.job-result')?.textContent.includes('hesaplandı'))}
await check()
assert.equal(await page.locator('[data-job=select]').count(),3)
await page.click('[data-job=down]')
await page.click('[data-job=check]')
await page.waitForFunction(()=>document.querySelector('.job-result')?.textContent.includes('ana deliği'))
await page.click('[data-job=suggest]')
await check()
assert.equal(await page.locator('[data-job=select]').count(),4)
await page.click('[data-job=save]')
await page.waitForFunction(()=>!document.querySelector('#modal').open)
await dl('save','plate7.eksen')
await click('design')
await page.setInputFiles('#file','tmp/plate7.eksen')
await page.waitForFunction(()=>!waiting&&project.jobs?.rows[2]?.op==='sink')
assert.equal(await page.evaluate(()=>project.jobs.rows[2].angle),90)
assert.deepEqual(errors,[])
console.log('Havşalı plaka, 2 basamak, açı, dip, sıralama ve plan OK')
})().catch(async e=>{console.error(e,errors);if(page){console.error(await page.evaluate(()=>document.querySelector('.sk-alert')?.innerText||document.querySelector('#notice')?.innerText));await page.screenshot({path:'release6/error.png'})}process.exitCode=1}).finally(async()=>{if(br)await br.close();srv.kill('SIGINT');process.chdir(cwd);if(!process.exitCode)fs.rmSync(scratch,{recursive:true,force:true});else console.error(scratch)})
