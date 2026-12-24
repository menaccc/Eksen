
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
await click('new');await click('blank-rect');await dl('save','raw.eksen')
await click('tab-doc');await click('macro');await page.click('#startRec')
await click('hole');await fill('x',15);await fill('y',0);await fill('d',5);await submit()
await page.click('#macroBadge');await page.click('#endRec')
await page.waitForSelector('#recipeRows [name=d]')
const take=async(id,name)=>{let d=page.waitForEvent('download');await page.click(id);await (await d).saveAs('tmp/'+name)}
await take('#writeRec','test.ekmakro');await page.click('#emptyRec')
await page.setInputFiles('#recipe7 [type=file]','tmp/test.ekmakro')
await page.fill('#recipeRows [name=x]','-15')
await page.click('#previewRec');await page.waitForFunction(()=>document.querySelector('#recipe7 .err').textContent.includes('Hacim'))
await page.click('#playRec');await page.waitForFunction(()=>!waiting&&model().features.length===2)
assert.deepEqual((await read()).model.features.map(f=>f.x),[15,-15])
await page.keyboard.press('Control+Shift+m')
await page.waitForSelector('#recipeRows')
await page.click('#modal h2 [data-do=close]')
await click('tab-doc');await click('batch')
fs.writeFileSync('tmp/bad.eksen','{}')
await page.setInputFiles('#batch7 [type=file]',['tmp/raw.eksen','tmp/bad.eksen'])
await page.check('#batch7 [name=macro]');await page.fill('#batch7 [name=rev]','B')
await take('#batch7 button[type=submit]','a.zip')
await page.selectOption('#batch7 select','step')
await take('#batch7 button[type=submit]','b.zip')
require('child_process').execFileSync('python3',['-c',`
from zipfile import ZipFile
import json
for name in ['a','b']:
 z=ZipFile('tmp/'+name+'.zip')
 assert z.testzip() is None
 assert 'bad.eksen' in z.read('Ozet.csv').decode('utf-8-sig')
 if name=='a':
  p=json.loads(z.read('01_raw.eksen'));assert p['metadata']['revision']=='B'
  assert p['model']['features'][0]['x']==-15
 else:assert b'ISO-10303' in z.read('01_raw.step')
`])
assert.deepEqual(errors,[])
console.log('Recorded, saved, edited, replayed, STEP and Eksen batch with rejected file OK')
})().catch(async e=>{console.error(e,errors);if(page){console.error(await page.evaluate(()=>document.querySelector('.sk-alert')?.innerText||document.querySelector('#notice')?.innerText));await page.screenshot({path:'release6/error.png'})}process.exitCode=1}).finally(async()=>{if(br)await br.close();srv.kill('SIGINT');process.chdir(cwd);if(!process.exitCode)fs.rmSync(scratch,{recursive:true,force:true});else console.error(scratch)})
