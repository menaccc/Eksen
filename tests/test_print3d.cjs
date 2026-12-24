/* Eksen print exports. Start an isolated Linux FreeCAD session with a
   temporary HOME. Run EKSEN_CHROMIUM=/path/to/chromium node tests/test_print3d.cjs. */
'use strict'
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const {spawn,execFileSync}=require('node:child_process')
const {once}=require('node:events')
const {createInterface}=require('node:readline')
async function test(){
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'eksen-print-'))
 const server=spawn('sh',['Eksen.sh','--no-browser'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOME:home},stdio:['ignore','pipe','inherit']})
 let browser,page
 try{
  let url=''
  for await(const line of createInterface({input:server.stdout})){
   if(line.startsWith('http://127.0.0.1:')){url=line;break}
  }
  assert(url,'Cannot start local FreeCAD session')
  browser=await chromium.launch({headless:true,executablePath:process.env.EKSEN_CHROMIUM||undefined,args:['--enable-unsafe-swiftshader','--no-sandbox']})
  page=await browser.newPage({viewport:{width:1366,height:768}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('dialog',d=>d.accept())
  page.setDefaultTimeout(10000)
  const $=s=>page.locator(s),cmd=id=>$('[data-do="'+id+'"]').first().click()
  const click=id=>$('[data-p3="'+id+'"]').click()
  const p3=()=>page.waitForFunction(()=>document.querySelector('.p3-dialog')?.open)
  const input=(id,v)=>$('.p3-dialog [name="'+id+'"]').fill(String(v))
  const wait=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
  const download=async fmt=>{
   const readyFile=page.waitForEvent('download')
   await click(fmt)
   const file=await readyFile
   assert(file.suggestedFilename().endsWith('.'+fmt))
   await file.saveAs(path.join(home,'part.'+fmt))
  }
  await page.goto(url)
  await page.waitForFunction(()=>typeof project!=='undefined'&&project&&!waiting)
  const before=await page.evaluate(()=>JSON.stringify(project))
  await cmd('export');await cmd('print-3d');await p3()
  assert.equal(await $('.p3-checkfit').getAttribute('data-fits'),'true')
  const dims={top:'144 × 96 × 16',bottom:'144 × 96 × 16',left:'16 × 96 × 144',
   right:'16 × 96 × 144',front:'144 × 16 × 96',back:'144 × 16 × 96'}
  for(const [k,text] of Object.entries(dims)){
   await click('axis-'+k);await wait()
   const size=await $('.p3-checkfit').innerText()
   assert(size.includes(text),size)
  }
  await click('axis-front')
  await input('X',72);await wait()
  assert.equal(await $('.p3-checkfit').getAttribute('data-fits'),'false')
  await click('auto');await wait()
  assert.equal(await $('.p3-dialog [name="percent"]').inputValue(),'50')
  assert.equal(await $('.p3-checkfit').getAttribute('data-fits'),'true')
  await click('inspect');await wait()
  assert((await $('.p3-stats strong').first().innerText()).split(' ')[0]!=='0')
  const orange=await page.evaluate(()=>{
   const c=document.querySelector('.p3-dialog canvas')
   const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data
   let pixels=0
   for(let i=0;i<data.length;i+=4)if(data[i]>data[i+1]*1.7&&data[i]>data[i+2]*2&&data[i+3]>20)pixels++
   return pixels
  })
  assert(orange>50,'No highlighted overhang in bottom projection')
  await download('3mf');await download('stl')
  execFileSync('python3',['-c',`
import sys,zipfile,struct,xml.etree.ElementTree as ET
from pathlib import Path
home=Path(sys.argv[1])
with zipfile.ZipFile(home/'part.3mf') as f:
    root=ET.fromstring(f.read('3D/3dmodel.model'))
    points=[tuple(float(p.get(k)) for k in 'xyz') for p in root.findall('.//{*}vertex')]
raw=(home/'part.stl').read_bytes()
n,=struct.unpack_from('<I',raw,80)
assert n>0 and len(raw)==84+n*50
stl=[struct.unpack_from('<3f',raw,96+i*50+j*12) for i in range(n) for j in range(3)]
for coords in (points,stl):
    assert coords
    for vals,lo,hi in zip(zip(*coords),[-36,-4,0],[36,4,48]):
        assert abs(min(vals)-lo)<.0001 and abs(max(vals)-hi)<.0001
`,home])
  await input('angle',90);await wait()
  assert(await $('[data-p3="stl"]').isDisabled())
  await click('close');assert.equal(before,await page.evaluate(()=>JSON.stringify(project)))
  assert.deepEqual(errors,[])
  console.log('OK · 6 orientations, volume, fit, highlighted overhang, centered STL and 3MF geometry')
 }catch(e){
  if(page)console.error(await page.evaluate(()=>document.body.innerText.slice(-1050)))
  throw e
 }finally{
  if(browser)await browser.close()
  if(server.exitCode===null){const ended=once(server,'exit');server.kill('SIGINT');await ended}
  fs.rmSync(home,{recursive:true,force:true})
 }
}
test().catch(e=>{console.error(e);process.exitCode=1})
