/* Eksen sketch geometry. Start an isolated Linux FreeCAD session with a
   temporary HOME. Run EKSEN_CHROMIUM=/path/to/chromium node tests/test_sketch07.cjs. */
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
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'eksen-sk7-'))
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
  page.setDefaultTimeout(25000)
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
  const outer={type:'polygon',points:[[-50,-30],[50,-30],[50,30],[-50,30]]}
  const circle=(x,y,r=2)=>({type:'circle',x,y,r})
  const select=(k,v)=>$('[data-prop="'+k+'"]').selectOption(String(v))
  const check=k=>$('[data-prop="'+k+'"]').check()
  const edit=async section=>{await sk('modify');await $('.sk-'+section+' summary').click()}
  const base=async()=> (await submit()).model.base
  const sketch=async(spec={})=>{await open({profile:outer,...spec})}
  const P=async(scaleX=100,scaleY=60)=>{
   const {x,y,width,height}=await $('.sk-stage canvas').boundingBox()
   const scale=Math.min(.72*width/scaleX,.68*height/scaleY)
   return (u,v)=>[x+width/2+u*scale,y+height/2-v*scale]
  }
  {
   await sketch({innerProfiles:[circle(-30,-12)]});const xy=await P()
   await page.mouse.click(...xy(-30,-12))
   assert.equal(await $('[data-prop=contour]').inputValue(),'1')
   await edit('array');await check('grid2')
   await prop('copies',4);await prop('arrayDX',20);await prop('rowY',24);await prop('skip','3, 6');await sk('linear')
   const {model,mesh}=await submit()
   assert.deepEqual(model.base.innerProfiles.map(p=>[p.x,p.y]),[[-30,-12],[-10,-12],[30,-12],[-30,12],[10,12],[30,12]])
   assert(Math.abs(mesh.volume-20*(6000-24*Math.PI))<1e-4)
   await sketch({innerProfiles:[{type:'slot',x:30,y:0,w:8,h:4,angle:15}]})
   await select('contour',1);await edit('array');await prop('copies',4);await check('polar');await prop('arrayX',10);await check('equal');await check('fixed');await sk('circular')
   assert.deepEqual((await base()).innerProfiles.map(p=>[p.x,p.y,p.angle]),[[30,0,15],[10,20,15],[-10,0,15],[10,-20,15]])
   console.log('Contour selection, grid, skip and polar slot pattern OK')
  }
  {
   await sketch({innerProfiles:[circle(-28,0)],guides:[{kind:'line',points:[[1,0],[1,15]]}]})
   await select('contour',1);await edit('mirror');await select('scope','copy');await select('mirrorAxis','0');await sk('mirrorLine')
   await edit('stretch');await prop('stretchX',10);await sk('stretch')
   const test=await base()
   assert.deepEqual(test.innerProfiles,[circle(-28,0),circle(40,0)])
   assert.deepEqual(test.profile.points,[[-50,-30],[60,-30],[60,30],[-50,30]])
   await sketch({innerProfiles:[circle(0,10)]});await select('contour',1);await edit('mirror');await sk('mirrorLine')
   assert.deepEqual((await base()).innerProfiles,[circle(10,0)])
   await sketch({innerProfiles:[circle(0,10)]});await select('contour',1);await sk('modify')
   await select('pivot','custom');await prop('pivotX',5);await prop('turn',180);await sk('transform')
   assert.deepEqual((await base()).innerProfiles,[circle(10,-10)])
   console.log('Stretch, custom pivot and arbitrary axis mirror OK')
  }
  {
   await sketch({profile:{...outer,radii:[6,6,6,6]}});await edit('offset');await prop('offset',-3);await check('offsetCopy');await sk('offset')
   const {model,mesh}=await submit()
   assert.deepEqual(model.base.innerProfiles[0].radii,[3,3,3,3])
   assert(Math.abs(mesh.volume-20*(6000-94*54-(4-Math.PI)*27))<1e-4)
   await sketch();await edit('corner');await select('vertex',0);await prop('cornerSize',4);await check('dual');await prop('otherSize',7);await sk('chamfer')
   assert.deepEqual((await base()).profile.points.slice(0,2),[[-50,-26],[-43,-30]])
   console.log('Rounded polygon offset and unequal chamfer OK')
  }
  for(const key of ['split','breakAt']){
   const at=await rect()
   await at(0,10);await prop('arcA',15);await sk('edgeApply')
   await at(0,25);await sk(key)
   const {model,mesh}=await submit()
   assert(Math.abs(mesh.volume-20*(600+112.5*Math.PI))<.001)
   assert.equal(model.base.profile.bulges.length,5)
  }
  console.log('Arc distance and equal split preserve exact volumes')
  {
   await page.evaluate(async()=>{
    window.accepted=null
    const {mesh}=await api('mesh',{model:{stock:{type:'rect',w:80,h:60,t:12,r:5},features:[{type:'hole',x:7,y:3,d:6,id:'f1'}]}})
    const plane=mesh.planes.find(f=>f.normal[2]>.99)
    SketchPad.open({spec:{plane},mesh,onApply:async value=>{
     window.accepted=await api('mesh',{model:{base:{kind:'extrude',length:12,profile:value.profile,innerProfiles:value.innerProfiles}}})
     return true
    }})
   })
   await sk('modify');await sk('convertAll')
   const {model,mesh}=await submit()
   assert.equal(model.base.profile.bulges.filter(Boolean).length,4)
   assert.equal(model.base.innerProfiles[0].r,3)
   assert(Math.abs(mesh.volume-12*(4800-(4-Math.PI)*25-9*Math.PI))<.001)
   console.log('Rounded face plus hole transferred to independent profile OK')
  }
  const line=(x,y,u,v)=>({kind:'line',points:[[x,y],[u,v]]})
  const cut=async kind=>{await sk('powerTrim');await select('trimMode',kind)}
  for(const kind of ['inner','outer','nearest']){
   await sketch({guides:[line(-40,0,40,0),line(-15,-10,-15,10),line(15,-10,15,10)]})
   const xy=await P()
   await cut(kind);await page.mouse.click(...xy(0,0))
   await sk('undo');await sk('redo')
   const out=await base()
   assert.deepEqual(out.guides.slice(0,-2),kind==='outer'?[line(-15,0,15,0)]:[line(-40,0,-15,0),line(15,0,40,0)])
  }
  {
   await sketch({guides:[line(-30,-5,30,-5),line(-30,5,30,5),line(-10,-15,-10,15),line(10,-15,10,15)]})
   const xy=await P()
   await cut('nearest');await page.mouse.move(...xy(0,15));await page.mouse.down();await page.mouse.move(...xy(0,-15),{steps:10});await page.mouse.up()
   assert.deepEqual((await base()).guides.slice(0,4),[line(-30,-5,-10,-5),line(10,-5,30,-5),line(-30,5,-10,5),line(10,5,30,5)])
  }
  console.log('Power trim, inner, outer and nearest interval OK')
  {
   await sketch({guides:[line(-35,0,-10,0),line(10,-15,10,15)]})
   const xy=await P()
   await cut('extend');await page.mouse.click(...xy(-11,0));await select('trimMode','corner')
   await page.mouse.click(...xy(-20,0));await page.mouse.click(...xy(10,10))
   assert.deepEqual((await base()).guides,[line(-35,0,10,0),line(10,0,10,15)])
   await sketch({guides:[line(20,-30,20,30)]})
   await cut('adjust');await page.mouse.click(...xy(40,-30))
   assert.deepEqual((await base()).profile.points,[[-50,-30],[20,-30],[50,30],[-50,30]])
   await sketch({guides:[line(-12,-8,12,-8),line(12,8,12,-8),line(-12,8,12,8),line(-12,8,-12,-8)]})
   await cut('chain');await page.mouse.click(...xy(0,-8))
   assert.deepEqual((await base()).innerProfiles[0].points,[[-12,-8],[12,-8],[12,8],[-12,8]])
   console.log('Corner, extend, trim to guide, join closed guides OK')
  }
  {
   const trigger=async(n,v)=>$('[data-member="'+n+'"]').setChecked(v)
   await sketch({innerProfiles:[circle(-20,0),circle(20,0),circle(0,10)]})
   await edit('block')
   await trigger(0,false);await trigger(1,true);await trigger(2,true)
   await prop('blockName','Delik çifti')
   await sk('blockSet')
   const original=await base()
   assert.deepEqual(original.blocks,[{name:'Delik çifti',origin:[0,0],members:[1,2]}])
   await sketch(original);await select('contour',1)
   await edit('block')
   await prop('placeScale',.5);await prop('placeAngle',90);await prop('placeX',10)
   await sk('blockMove')
   const moved=await base()
   assert.deepEqual(moved.innerProfiles,[circle(10,-10,1),circle(10,10,1),circle(0,10)])
   assert.deepEqual(moved.blocks[0].origin,[10,0])
   await sketch(moved);await select('contour',1);await edit('block')
   const down=page.waitForEvent('download')
   await sk('blockSave')
   const f=await down
   assert.equal(f.suggestedFilename(),'Delik çifti.ekblok')
   const content=fs.readFileSync(await f.path())
   await prop('placeX',-15);await sk('blockCopy');await sk('undo');await sk('redo')
   const copied=await base()
   assert.equal(copied.blocks[1].name,'Delik çifti 2')
   assert.deepEqual(copied.blocks[1].members,[4,5])
   assert.deepEqual(copied.innerProfiles.slice(3),[circle(-15,-10,1),circle(-15,10,1)])
   await sketch(copied);await select('contour',1);await sk('deleteloop')
   await select('contour',3);await edit('block');await trigger(4,false);await trigger(2,true);await sk('blockSet')
   const revised=await base()
   assert.deepEqual(revised.blocks.map(b=>b.members),[[1],[2,3]])
   await sketch(revised);await select('contour',1);await edit('block');await sk('blockBreak')
   const dissolved=await base()
   assert.equal(dissolved.blocks.length,1)
   assert.deepEqual(dissolved.innerProfiles,revised.innerProfiles)
   await sketch();await edit('block')
   const file=buffer=>$('[data-prop=blockFile]').setInputFiles({name:'pair.ekblok',mimeType:'application/json',buffer})
   await file(Buffer.from('{}'))
   await page.waitForFunction(()=>document.querySelector('.sk-alert').textContent.includes('ekblok'))
   await prop('placeX',5);await file(content)
   await $('.sk-modify').waitFor({state:'hidden'})
   const loaded=await base()
   assert.deepEqual(loaded.innerProfiles,[circle(5,-10,1),circle(5,10,1)])
   assert.deepEqual(loaded.blocks,[{name:'Delik çifti',origin:[5,0],members:[1,2]}])
   console.log('Named blocks, insertion, save, edits, delete, transform and reopen OK')
  }
  {
   await sketch({innerProfiles:[circle(-30,-5,5),circle(0,-5,5),circle(30,-5,5)]})
   const xy=await P()
   const drag=async(...vertices)=>{
    await page.mouse.move(...xy(...vertices[0]));await page.mouse.down()
    for(const v of vertices.slice(1))await page.mouse.move(...xy(...v),{steps:4})
    await page.mouse.up()
   }
   const count=async n=>assert.equal(await $('.sk-npicked').textContent(),n+' profil')
   await sk('pick');await select('pickFilter','circle')
   await drag([-40,-15],[0,4]);await count(1)
   await drag([0,4],[-40,-15]);await count(2)
   await sk('pickInvert');await count(1)
   await select('pickForm','lasso')
   await drag([-40,-15],[15,-15],[10,5],[-40,5],[-40,-15]);await count(2)
   await sk('pickTransform');await prop('dy',10);await sk('transform')
   await sk('pick')
   await page.mouse.click(...xy(-30,5));await page.mouse.click(...xy(0,5))
   await count(2)
   await sk('pickBlock');await prop('blockName','İki delik');await sk('blockSet')
   const picked=await base()
   assert.deepEqual(picked.innerProfiles.map(p=>p.y),[5,5,-5])
   assert.deepEqual(picked.blocks[0].members,[1,2])
   console.log('Filter, window, crossing, lasso, invert, group transform, block membership OK')
  }
  {
   await open();await sk('more');await sk('midSlot')
   const {x,y,width,height}=await $('.sk-stage canvas').boundingBox()
   const scale=Math.min(width/180,height/128)
   for(const [u,v] of [[0,0],[20,0],[0,5]])await page.mouse.click(x+width/2+u*scale,y+height/2-v*scale)
   assert.deepEqual((await base()).profile,{type:'slot',x:0,y:0,w:50,h:10,angle:0})
   console.log('Center slot OK')
  }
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
