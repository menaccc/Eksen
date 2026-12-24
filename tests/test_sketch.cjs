/* Local Chromium regression checks. Run with node tests/test_sketch.cjs.
 * Set EKSEN_CHROMIUM to a local Chromium executable when Playwright has none.
 * Optional EKSEN_FREECAD_PYTHON enables live CAD round-trip volume checks.
 */
'use strict'
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const path=require('node:path')

async function run(){
 const browser=await chromium.launch({headless:true,executablePath:process.env.EKSEN_CHROMIUM||undefined})
 try{
 const page=await browser.newPage({viewport:{width:1366,height:768}})
 const errors=[]
 page.on('pageerror',err=>errors.push(err.message))
 const html=`<!doctype html><html lang="tr"><head><meta charset="utf-8">
  <link rel="stylesheet" href="style.css"><link rel="stylesheet" href="workbench.css">
  <link rel="stylesheet" href="desktop.css"><link rel="stylesheet" href="sketch.css">
  </head><body><script>
   function I(key){return '<i data-i="'+key+'"><svg></svg></i>'}
  </script><script src="rectAnchor27.js"></script><script src="sketch.js"></script></body></html>`
 await page.route('**/index.html',route=>route.fulfill({contentType:'text/html',body:html}))
 await page.goto(pathToFileURL(path.join(__dirname,'../ui/index.html')).href)
 const wait=async()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
 const open=async(spec={},mesh=null)=>{
  await page.evaluate(({spec,mesh})=>{
   window.result=null
   SketchPad.open({spec,mesh,allowBoolean:!!mesh,onApply:async data=>{window.result=data;return true}})
  },{spec,mesh})
  await page.evaluate(()=>document.fonts.ready)
  await wait()
 }
 const canvas=page.locator('.sk-stage canvas')
 const press=key=>page.keyboard.press(key)
 const sk=k=>page.locator('[data-sk='+k+']')
 const click=k=>sk(k).click()
 const prop=k=>page.locator('[data-prop='+k+']').evaluate(el=>el.valueAsNumber)
 const size=page.locator('#sk-size')
 const apply=async()=>{await click('apply');return await page.evaluate(()=>window.result.profile)}
 const getXY=async()=>{
  const {x,y,width,height}=await canvas.boundingBox()
  return [x+width/2,y+height/2,Math.min(width/180,height/128)]
 }
 {
  await open()
  const [x,y,s]=await getXY(), at=(u,v)=>page.mouse.click(x+s*u,y-s*v),move=(u,v)=>page.mouse.move(x+s*u,y-s*v)
  const node=i=>page.locator('.sk-node[data-index="'+i+'"] [data-axis]').evaluateAll(els=>els.map(e=>e.valueAsNumber))
  const dim=async n=>{assert(await size.isVisible(),'dimension not open');await size.fill(String(n));await press('Enter');assert(!await size.isVisible(),'dimension stayed open')}
  await press("Shift+r")
  await at(7,-1);await at(42,20)
  assert.equal(await prop('w'),70);assert.equal(await prop('h'),42)
  await at(7,20);assert.equal(await size.inputValue(),'70')
  await size.fill('0');await press('Enter');assert(await size.isVisible())
  await dim(80);assert.equal(await prop('w'),80)
  assert.equal(await prop('x'),7)
  await press('Control+z');assert.equal(await prop('w'),70)
  await press('Control+y');assert.equal(await prop('w'),80)
  await at(47,-1);assert.equal(await size.inputValue(),'42')
  await size.fill('50');await press('Escape');assert.equal(await prop('h'),42);assert(!await size.isVisible())
  const centered=await apply()
  assert.deepEqual(centered.points,[[-33,-22],[47,-22],[47,20],[-33,20]])
  console.log("center and undo ok")
  await open();await press("r");await move(-15,-25);await page.mouse.down();await move(15,25);await page.mouse.up()
  assert.equal(await prop('w'),30);assert.equal(await prop('h'),50)
  await sk('editCorners').click()
  assert.deepEqual(await node(2),[15,25])
  await sk('clear').click()
  await press('c')
  await at(-10,-10);await at(0,-10);assert.equal(await prop('d'),20)
  await at(-10,0);await dim(16);assert.equal(await prop('d'),16)
  await wait();await page.mouse.click(x-s*10,y+s*2-18);assert(await size.isVisible());await size.fill('50')
  assert.deepEqual(await apply(),{type:'circle',x:-10,y:-10,r:25})
  console.log("rect, circle, click on text, commit ok")
  await open()
  await press('l')
  await at(-10,-10);await at(20,30);await at(50,0)
  await press('d');await at(5,10);assert.equal(await size.inputValue(),'50');await dim(25)
  assert.deepEqual(await node(0),[-10,-10]);assert.deepEqual(await node(1),[5,10])
  await press('Escape');await at(70,20);assert.deepEqual(await node(3),[])
  await press('l');await press('Enter')
  await at(20,-5);assert(await size.isVisible())
  await size.fill('30');await click('setdim');assert(!await size.isVisible())
  const polygon=await apply()
  const end=polygon.points[0]
  assert(Math.abs(Math.hypot(end[0]-50,end[1])-30)<1e-5)
  assert(Math.abs((end[0]-50)/end[1]-6)<1e-5)
  console.log("incomplete and closing diagonal dimension ok")
  await open();await press("r");await at(-20,-20);await at(20,20)
  await move(-20,-20);await page.mouse.down();await move(-10,-10);await press('Escape');await page.mouse.up();assert.equal(await prop('w'),40)
  await move(-20,-20);await page.mouse.down({button:'middle'});await move(0,0);await page.mouse.up({button:'middle'})
  await at(20,40);assert.equal(await size.inputValue(),'40');await press('Escape')
  await press('Escape');assert(await canvas.isVisible());await press('Escape');assert(!await canvas.isVisible())
  console.log("pan, escape, rollback ok")
  await open()
  await click('example')
  await click('revolve');await click('example')
  const profile=await apply()
  assert.equal(profile.points.length,10)
  console.log("revolve ok")
 }

 {
  const q=Math.SQRT1_2
  const plane={id:19,origin:[25,22,-30],normal:[q,0,q],u:[q,0,-q],v:[0,1,0]}
  const world=([x,y,z=0])=>plane.origin.map((n,k)=>n+plane.u[k]*x+plane.v[k]*y+plane.normal[k]*z)
  const loops=[[[10.25,20.125],[90.25,20.125],[90.25,70.125],[10.25,70.125]],[[20.25,30.125],[30.25,30.125],[30.25,40.125],[20.25,40.125]]]
  const mesh={planes:[{...plane,loops,area:3900}],edges:loops.flatMap(path=>path.map((p,i)=>[world(p),world(path[(i+1)%path.length])]))}
  mesh.edges.push([world([0,0,-77]),world([-100,-200,-77])])
  await open({plane,mode:'cut',finishCount:4},mesh)
  const box=await canvas.boundingBox()
  const f=Math.min(.72*box.width/80,.68*box.height/50)
  const toScreen=(x,y)=>[box.x+box.width/2+f*(x-50.25),box.y+box.height/2-f*(y-45.125)]
  const pixel=async(x,y)=>page.evaluate(([x,y])=>{
   const el=document.querySelector('canvas'),r=el.getBoundingClientRect()
   return Array.from(el.getContext('2d').getImageData(x-r.left,y-r.top,1,1).data)
  },toScreen(x,y))
  const fill=await pixel(42.7,41.7),hole=await pixel(22.7,31.7)
  assert(fill[2]-fill[0]>16,"face fill absent")
  assert(hole[2]-hole[0]<16,"hole was filled")
  await page.mouse.click(...toScreen(10.8,20.44))
  await page.mouse.click(...toScreen(90.5,20.45))
  await page.mouse.click(...toScreen(40,50))
  assert.deepEqual(await page.locator('.sk-node[data-index="0"] [data-axis]').evaluateAll(els=>els.map(e=>e.valueAsNumber)),[10.25,20.125])
  await click('revolve')
  assert((await page.locator('.sk-plane').textContent()).includes("XY"))
  assert((await page.locator('[data-prop=axis] option:checked').textContent()).includes('Y'))
  await click('extrude')
  const endChoice=page.locator('[data-prop=end]')
  await endChoice.selectOption('through')
  assert(await page.locator('[data-prop=direction]').isVisible())
  await page.locator('[data-prop=direction]').selectOption('-1')
  await page.locator('[data-prop=z]').fill('1.5')
  await press('Enter');await wait()
  await apply()
  const cut=await page.evaluate(()=>window.result)
  assert.deepEqual(cut.plane,plane)
  assert.equal(cut.finishCount,4)
  assert.equal(cut.z,1.5)
  assert.equal(cut.end,'through')
  assert(cut.length<0)
  await open(cut,mesh)
  await click('add')
  assert.equal(await endChoice.inputValue(),'blind')
  assert((await prop('length'))<0)
  await endChoice.selectOption('mid')
  await apply()
  const mid=await page.evaluate(()=>window.result)
  assert.equal(mid.end,'mid')
  assert(mid.length>0)
  await open({plane,mode:'add'},mesh)
  assert((await prop('length'))<0)
  await click('cut')
  assert((await prop('length'))>0)
  await click('cancel')
  console.log('Face frame, hole shading, vertex snap, depth modes and metadata passed')
  
  const ring=Array.from({length:61},(_,i)=>[43+8*Math.cos(2*Math.PI*i/60),35+8*Math.sin(2*Math.PI*i/60)])
  mesh.edges.push(ring.map(world))
  mesh.planes[0].loops.push(ring)
  await open({plane,mode:'add'},mesh)
  await click('modify')
  await page.locator('[data-prop=loop]').selectOption('2')
  await click('convert')
  assert.deepEqual(await apply(),{type:'circle',x:43,y:35,r:8})
  await open({plane,mode:'add'},mesh)
  await click('modify');await page.locator('[data-prop=loop]').selectOption('1');await click('convert')
  assert.deepEqual((await apply()).points,loops[1])
  console.log('Converted circle and hole rectangle passed')
 }

 {
  const fillProp=(key,n)=>page.locator('[data-prop='+key+']').fill(String(n))
  await open()
  const [X,Y,S]=await getXY()
  const pointAt=(u,v)=>page.mouse.click(X+S*u,Y-S*v)
  await click("ellipse")
  await pointAt(0,0);await pointAt(30,20)
  assert.equal(await prop('w'),60)
  assert.equal(await prop('h'),40)
  await pointAt(30,0);assert.equal(await size.inputValue(),'60')
  await size.fill("80");await press("Enter")
  await fillProp('tilt',30)
  const ellipse=await apply()
  assert.deepEqual(ellipse,{type:'ellipse',x:0,y:0,rx:40,ry:20,angle:30})
  await open({profile:ellipse})
  await click("modify");await fillProp('dx',20);await fillProp('dy',-15);await fillProp('turn',45)
  await click('transform');await click('modify');await click('mirrorX')
  assert.deepEqual(await apply(),{type:'ellipse',x:20,y:15,rx:40,ry:20,angle:285})
  await open()
  await click('slot')
  await pointAt(0,0);await pointAt(5,25)
  assert.equal(await prop('w'),50);assert.equal(await prop('h'),10);assert.equal(await prop('tilt'),90)
  await pointAt(0,25);assert.equal(await size.inputValue(),'50')
  await size.fill('5');await press('Enter');assert(await size.isVisible());await press('Escape')
  await fillProp('tilt',0);await fillProp('w',60)
  const slot=await apply()
  assert.deepEqual(slot,{type:'slot',x:0,y:0,w:60,h:10,angle:0})
  await open({profile:slot});assert.deepEqual(await apply(),slot)
  await open();await click('regular');await fillProp('sides',5);await pointAt(0,0);await pointAt(30,0)
  const polygon5=await apply();assert.equal(polygon5.points.length,5)
  for(const point of polygon5.points)assert(Math.abs(Math.hypot(...point)-30)<1e-5)
  await open();await click('regular');await fillProp('sides',8);await fillProp('radius',12);await fillProp('tilt',45);await click('drawshape')
  assert.equal((await apply()).points.length,8)
  await open();await click('rect');await pointAt(-15,-10);await pointAt(15,10);await pointAt(0,-10);await click('trim')
  assert(await sk('seal').isVisible())
  await press('Enter');assert.deepEqual((await apply()).points,[[15,-10],[15,10],[-15,10],[-15,-10]])
  console.log('Curves, regular polygons, transforms and trim passed')
 }

 {
  const outer={type:'polygon',points:[[-50,-30],[50,-30],[50,30],[-50,30]]}
  const data=k=>page.locator('[data-prop="'+k+'"]')
  const val=(k,v)=>data(k).fill(String(v))
  const choose=(k,v)=>data(k).selectOption(String(v))
  const result=async()=>{await click('apply');assert(!await canvas.isVisible());return page.evaluate(()=>window.result)}
  const inner=async (x,y,d)=>{
   await click('newloop')
   await val('x',x);await val('y',y);await val('d',d);await click('drawshape')
  }
  const expand=async key=>{await click('modify');await page.locator('.sk-'+key+' summary').click()}
  await open({profile:outer})
  await inner(-25,0,10)
  await inner(25,0,10)
  await choose('contour',1)
  assert.equal(await prop('x'),-25)
  await click('deleteloop')
  assert.equal(await data('contour').inputValue(),'0')
  await press('Control+z')
  assert.equal(await data('contour').inputValue(),'1')
  await choose('contour',0)
  assert.equal(await prop('w'),100)
  const two=await result()
  assert.equal(two.innerProfiles.length,2)
  assert.deepEqual(two.innerProfiles.map(p=>p.x),[-25,25])
  await open(two)
  await click('modify');await choose('scope','all');await val('scale',.5);await val('dx',5);await click('transform')
  const scaled=await result()
  assert.deepEqual(scaled.innerProfiles.map(p=>p.x),[-7.5,17.5])
  assert.deepEqual(scaled.innerProfiles.map(p=>p.r),[2.5,2.5])
  assert.deepEqual(scaled.profile.points[0],[-20,-15])
  await open({profile:outer})
  await expand('offset')
  await val('offset',-3);await data('offsetCopy').check();await click('offset')
  const offset=await result()
  assert.deepEqual(offset.innerProfiles[0].points,[[-47,-27],[47,-27],[47,27],[-47,27]])
  await open({profile:outer})
  await expand('corner');await val('cornerSize',3);await click('fillet')
  const filleted=await result()
  assert.deepEqual(filleted.profile.radii,[3,3,3,3])
  await open({profile:outer})
  await expand('corner');await choose('vertex',0);await val('cornerSize',4);await click('chamfer')
  const chamfered=await result()
  assert.deepEqual(chamfered.profile.points.slice(0,2),[[-50,-26],[-46,-30]])
  await open({profile:outer})
  await inner(-30,0,6)
  await expand('array');await val('copies',4);await val('arrayDX',20);await click('linear')
  const pattern=await result()
  assert.deepEqual(pattern.innerProfiles.map(p=>p.x),[-30,-10,10,30])
  await open({profile:outer})
  await inner(15,0,4)
  await expand('array');await val('copies',4);await click('circular')
  const polar=await result()
  assert.deepEqual(polar.innerProfiles.map(p=>[p.x,p.y]),[[15,0],[0,15],[-15,0],[0,-15]])
  console.log('Loops, transform, pattern, offset, rounded corners and chamfer passed')
  
  const drawTool=async(key,points)=>{
   await open()
   await press('g');await click(key)
   const [cx,cy,f]=await getXY()
   for(const [u,v] of points)await page.mouse.click(cx+u*f,cy-v*f)
  }
  await drawTool('oriented',[[0,0],[20,20],[4,24]])
  const angled=await result()
  assert.deepEqual(angled.profile.points,[[0,0],[20,20],[10,30],[-10,10]])
  await drawTool('orientedCenter',[[0,0],[10,10],[5,15]])
  const centeredRect=await result()
  assert.deepEqual(centeredRect.profile.points,[[-5,-15],[15,5],[5,15],[-15,-5]])
  await drawTool('parallelogram',[[0,0],[20,0],[25,10]])
  assert.deepEqual((await result()).profile.points,[[0,0],[20,0],[25,10],[5,10]])
  await drawTool('circle3',[[15,0],[0,15],[-15,0]])
  assert.deepEqual((await result()).profile,{type:'circle',x:0,y:0,r:15})
  await drawTool('endSlot',[[-10,0],[10,0],[10,5]])
  assert.deepEqual((await result()).profile,{type:'slot',x:0,y:0,w:30,h:10,angle:0})
  await drawTool('midline',[[5,10],[25,10]])
  await data('open').check();await val('thin',3)
  const thin=await result()
  assert.equal(thin.open,true)
  assert.equal(thin.thin,3)
  assert.deepEqual(thin.profile.points,[[-15,10],[25,10]])
  await open(thin)
  assert(await data('open').isChecked())
  assert.deepEqual((await result()).profile.points,thin.profile.points)
  await open()
  const [cx,cy,f]=await getXY()
  await press('r')
  for(const [u,v] of [[-30,-15],[30,15],[0,-15]])await page.mouse.click(cx+u*f,cy-v*f)
  await val('splitCount',4)
  await click('split')
  const split=await result()
  assert.deepEqual(split.profile.points.slice(0,5),[[-30,-15],[-15,-15],[0,-15],[15,-15],[30,-15]])
  console.log('Three-point tools, open profiles, equal divisions passed')
  
  await open({profile:outer})
  await inner(25,0,6)
  await click('modify')
  await choose('scope','copy')
  await click('mirrorY')
  assert.deepEqual((await result()).innerProfiles.map(p=>p.x),[25,-25])
  await open({profile:outer,end:'two',reverseLength:9})
  const reuse=await result()
  assert.equal(reuse.end,'two');assert.equal(reuse.reverseLength,9)
  await open({profile:outer})
  await press('h');await click('slot');await val('y',10);await val('w',24);await val('h',8);await click('drawshape')
  await press('h');await click('ellipse');await val('y',-10);await val('w',23);await val('h',8);await click('drawshape')
  const mixed=await result()
  assert.deepEqual(mixed.innerProfiles.map(p=>p.type),['slot','ellipse'])
  
  if(process.env.EKSEN_FREECAD_PYTHON){
   const {execFileSync}=require('node:child_process')
   function verifyVolume(spec,area){
    const bytes=execFileSync(process.env.EKSEN_FREECAD_PYTHON,['-B','-c','import server,json,sys;print(server.compute("mesh",json.load(sys.stdin),True)["mesh"]["volume"])'],{input:JSON.stringify({model:{base:spec}}),cwd:path.join(__dirname,'..')})
    const actual=Number(bytes.toString().trim()),expected=area*spec.length
    assert(Math.abs(actual-expected)<1e-4,actual+' expected '+expected)
   }
   for(const [spec,area] of [[two,6000-50*Math.PI],[scaled,(6000-50*Math.PI)/4],[offset,6000-94*54],[filleted,6000-(4-Math.PI)*9],[chamfered,5992],[pattern,6000-36*Math.PI],[polar,6000-16*Math.PI],[angled,400],[centeredRect,400],[thin,3*40+Math.PI*2.25],[split,1800],[mixed,6000-(16*8+16*Math.PI)-46*Math.PI]]){
    verifyVolume(spec,area)
   }
   console.log('12 native volumes passed')
  }
 }

 if(process.env.EKSEN_FREECAD_PYTHON){
  const {execFileSync}=require('node:child_process')
  function compute(model){
   const bytes=execFileSync(process.env.EKSEN_FREECAD_PYTHON,['-B','-c','import server,json,sys;sys.stdout.buffer.write(server.compute("mesh",json.load(sys.stdin)))'],{input:JSON.stringify({model}),cwd:path.join(__dirname,'..'),maxBuffer:1e7})
   return JSON.parse(bytes.toString())
  }
  const model={stock:{type:'rect',w:80,h:45,t:15,r:0},features:[{type:'hole',d:10,x:20,y:3,through:true,id:'h'}]}
  const {mesh}=compute(model)
  const {area,loops,...plane}=mesh.planes.find(f=>f.normal[2]>.99)
  await open({plane,mode:'add'},mesh);await click('modify');await page.locator('[data-prop=loop]').selectOption('1');await click('convert')
  assert.deepEqual(await apply(),{type:'circle',x:20,y:3,r:5})
  console.log('native conversion passed')
  for(const type of ['slot','ellipse']){
   await open({plane,mode:'cut',end:'through',finishCount:0},mesh)
   await click(type)
   const field=(key,n)=>page.locator('[data-prop='+key+']').fill(String(n))
   await field('x',-10);await field('y',-5);await field('w',30);await field('h',8);await field('tilt',-30)
   await apply()
   const op=await page.evaluate(()=>window.result)
   const area=type==='slot'?22*8+Math.PI*16:Math.PI*15*4
   const shape=compute({...model,operations:[op]})
   assert(Math.abs(shape.mesh.volume-(mesh.volume-area*15))<1e-4)
  }
  const {loops:sideLoop,area:sideArea,...side}=mesh.planes.find(f=>f.normal[0]>.99)
  await open({plane:side,mode:'add',length:-6,finishCount:0},mesh)
  await click('regular')
  await page.locator('[data-prop=sides]').fill('6')
  await page.locator('[data-prop=radius]').fill('5')
  await apply()
  const op=await page.evaluate(()=>window.result)
  const added=compute({...model,operations:[op]})
  console.log('side added volume',added.mesh.volume-mesh.volume)
  assert(Math.abs(added.mesh.volume-mesh.volume-25*6*3*Math.sqrt(3)/2)<1e-4)
 }

 {
  await open()
  await click('example')
  for(const width of [1600,1501,1500,1366,1331,1330,1291,1290,1240,1221,1220,1191,1190,1111,1110,1024,981,980,950,901,900,820]){
   await page.setViewportSize({width,height:720});await wait()
   const layout=await page.locator('.sk-bar').evaluate(b=>[b.scrollWidth,b.clientWidth])
   assert.equal(layout[0],layout[1],"Toolbar exceeds available width at "+width)
  }
  await click("cancel")
 }

 assert.deepEqual(errors,[])
 console.log("Sketch editor checks passed")
 }finally{await browser.close()}
}

run().catch(err=>{console.error(err);process.exitCode=1})
