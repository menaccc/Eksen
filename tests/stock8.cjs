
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
await sample(8);await click('cam');await ready()
await click('stock8')
await page.waitForSelector('#stkCSV:enabled')
assert.equal(await page.locator('#stkRows button').count(),4)
await page.click('[data-sidx="0"]')
const vals=()=>page.locator('#stkNumbers strong').allTextContents()
const empty=await vals()
assert.equal(empty[0],'0 cm³')
assert.notEqual(empty[1],'0 cm³')
await page.click('[data-sidx="3"]')
const final=await vals()
assert.equal(final[1],'0 cm³')
assert.equal(final[2],'0 cm³')
const [d]=await Promise.all([page.waitForEvent('download'),page.click('#stkCSV')])
await d.saveAs('tmp/check.csv')
assert.equal(fs.readFileSync('tmp/check.csv','utf8').split('\n').length,5)
await page.selectOption('#stkSource','active');await page.waitForSelector('#stkCSV:enabled')
assert.equal(await page.locator('#stkRows button').count(),2)
assert.notEqual((await vals())[1],'0 cm³')
const result=await page.evaluate(()=>{
 const part={stock:{type:'rect',w:40,h:20,t:10,r:0},features:[{type:'hole',x:0,y:0,d:10,depth:8}]}
 const g=Stock8.compute(part,[{op:'drill',tool:10}],[[[0,0,5,'rapid'],[0,0,-8,'plunge'],[0,0,5,'rapid']]],512)
 return [Stock8.report(g,0,0),Stock8.report(g,1,0)]
})
assert(Math.abs(result[0].excess-200*Math.PI)<2)
assert.equal(result[1].excess,0);assert.equal(result[1].under,0)
assert.deepEqual(errors,[])
console.log('Heightfield and cone map, job plan, extra stock and CSV OK',final)
})().catch(async e=>{console.error(e,errors);if(page){console.error(await page.evaluate(()=>document.querySelector('.sk-alert')?.innerText||document.querySelector('#notice')?.innerText));await page.screenshot({path:'release6/error.png'})}process.exitCode=1}).finally(async()=>{if(br)await br.close();srv.kill('SIGINT');process.chdir(cwd);if(!process.exitCode)fs.rmSync(scratch,{recursive:true,force:true});else console.error(scratch)})
