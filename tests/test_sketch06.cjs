/* Eksen sketch geometry. Start an isolated Linux FreeCAD session with a
   temporary HOME. Run EKSEN_CHROMIUM=/path/to/chromium node tests/test_dxfprofile.cjs. */
'use strict'
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const {createInterface}=require('node:readline')
async function test(){
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'eksen-sk6-'))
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
  await page.goto(url)
  await page.waitForFunction(()=>typeof project!=='undefined'&&project&&!waiting)
  const sk=k=>$('[data-sk="'+k+'"]').first().click()
  const prop=(k,v)=>$('[data-prop="'+k+'"]').fill(String(v))
  const open=async(spec={})=>{
   await page.evaluate(spec=>{
    window.accepted=null
    SketchPad.open({spec,onApply:async value=>{
     const data=await api('mesh',{model:{base:value}})
     window.accepted=data
     return true
    }})
   },spec)
   await $('.eskiz').waitFor()
   await page.evaluate(()=>document.fonts.ready)
  }
  const submit=async()=>{
   await sk('apply')
   await page.waitForFunction(()=>!!window.accepted||!!document.querySelector('.sk-alert')?.innerText)
   const data=await page.evaluate(()=>window.accepted)
   if(!data)throw Error(await $('.sk-alert').innerText())
   return data
  }
  const rect=async()=>{
   await open()
   await sk('rect')
   const {x,y,width,height}=await $('.sk-stage canvas').boundingBox()
   const scale=Math.min(width/180,height/128)
   const at=(u,v)=>page.mouse.click(x+width/2+u*scale,y+height/2-v*scale)
   await at(-15,-10);await at(15,10)
   return at
  }
  const edge=(kind)=>$('[data-prop=edgeOp]').selectOption(kind)
  for(const kind of ['center','third','tangent','sag','arcLength','arcRadius']){
   const at=await rect()
   await at(0,10)
   await edge(kind)
   if(kind==='sag')await prop('arcA',15)
   if(kind==='third'){await prop('arcA',9);await prop('arcB',22)}
   await sk('edgeApply')
   await sk('undo');await sk('redo')
   await at(0,25)
   assert((await $('.sk-dimension>label').textContent()).includes('47,124'))
   await sk('canceldim')
   const {model,mesh}=await submit()
   assert(Math.abs(mesh.volume-20*(600+Math.PI*112.5))<.0001)
   assert(Math.abs(model.base.profile.bulges[2]-1)<1e-10)
   assert.equal(mesh.camModel,null)
   await open(model.base)
   const check=await submit()
   assert(Math.abs(check.mesh.volume-mesh.volume)<1e-6)
  }
  console.log('Exact arc edits, native volumes, arc selection, undo, roundtrip OK')
  {
   const at=await rect()
   await at(0,-10);await prop('breakAt',8);await sk('breakAt')
   const result=await submit()
   assert.deepEqual(result.model.base.profile.points[1],[-7,-10])
   assert(Math.abs(result.mesh.volume-12000)<.001)
  }
  {
   const at=await rect()
   await at(0,-10);await edge('extend');await prop('arcA',5);await sk('edgeApply')
   const r=await submit()
   assert.deepEqual(r.model.base.profile.points[1],[20,-10])
   assert(Math.abs(r.mesh.volume-13000)<.001)
  }
  console.log('Distance break and extension OK')
  {
   const at=await rect()
   const guide=async kind=>{await sk('more');await sk('guide-'+kind)}
   await guide('line');await at(-15,-10);await at(15,10)
   await guide('center');await at(6,-15);await at(6,15)
   await guide('point');await at(6.3,4.3)
   await sk('newloop');await at(6.2,3.8);await at(9,4)
   const result=await submit()
   assert.equal(result.model.base.guides.length,3)
   assert.deepEqual(result.model.base.guides[2].points[0],[6,4])
   assert.deepEqual(result.model.base.innerProfiles[0],{type:'circle',x:6,y:4,r:3})
   assert(Math.abs(result.mesh.volume-20*(600-Math.PI*9))<.001)
   await open(result.model.base)
   await guide('clear');await sk('undo')
   assert.deepEqual((await submit()).model.base.guides,result.model.base.guides)
  }
  console.log('Construction lines, intersections, snap and guide roundtrip OK')
  for(const tool of ['centerSlot','slot3']){
   await open()
   const {x,y,width,height}=await $('.sk-stage canvas').boundingBox()
   const scale=Math.min(width/180,height/128)
   const at=(u,v)=>page.mouse.click(x+width/2+u*scale,y+height/2-v*scale)
   await sk('more');await sk(tool)
   if(tool==='centerSlot'){await at(0,0);await at(25,0);await at(0,25)}
   else{await at(25,0);await at(0,25);await at(15,20)}
   await at(28,0)
   const result=await submit()
   assert(Math.abs(result.mesh.volume-20*(25*Math.PI*3+Math.PI*9))<.001)
  }
  console.log('Arc slot, circular boss and round ends OK')
  {
   const at=await rect()
   await sk('more');await sk('guide-point');await at(7,3)
   await sk('modify');await $('.sk-guides summary').click()
   await prop('guideX',6);await sk('guideEdit')
   const pixel=()=>page.evaluate(()=>{
    const c=document.querySelector('dialog.eskiz canvas')
    const [r,g,b]=c.getContext('2d').getImageData(c.width/2+13,c.height/2+17,1,1).data
    return [r,g,b]
   })
   await sk('modify');await $('.sk-image summary').click()
   const image=await page.evaluate(()=>{
    const c=document.createElement('canvas');c.width=32;c.height=32
    const ctx=c.getContext('2d');ctx.fillStyle='#ff00ff';ctx.fillRect(0,0,32,32)
    return c.toDataURL('image/png').split(',')[1]
   })
   await $('[data-prop=picture]').setInputFiles({name:'overlay.png',mimeType:'image/png',buffer:Buffer.from(image,'base64')})
   await page.waitForFunction(()=>{
    const c=document.querySelector('dialog.eskiz canvas')
    const [r,g,b]=c.getContext('2d').getImageData(c.width/2+13,c.height/2+17,1,1).data
    return r-g>60&&b-g>60
   })
   await sk('pictureRemove')
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(resolve)))
   const [r,g,b]=await pixel()
   assert(r-g<55||b-g<55)
   await sk('closemodify')
   const result=await submit()
   assert.deepEqual(result.model.base.guides,[{kind:'point',points:[[6,3]]}])
  }
  console.log('Image underlay and construction point editor OK')
  assert.deepEqual(errors,[])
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
