/* Start an isolated Eksen server. Run with node tests/display.cjs and Playwright. */
const {chromium}=require('playwright'),{spawn}=require('node:child_process')
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const same=(a,b,t=1e-5)=>a.forEach((x,i)=>assert(Math.abs(x-b[i])<=t,JSON.stringify([a,b])))
const run=async(url,gpu)=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(fs.existsSync('/tmp/chromium')?'/tmp/chromium':undefined),args:['--no-sandbox',gpu?'--enable-unsafe-swiftshader':'--disable-webgl']})
 const p=await browser.newPage({viewport:{width:1380,height:880}}),errors=[]
 p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(8000)
 try{
  await p.goto(url);await p.waitForFunction(()=>typeof view!=='undefined'&&view?.mesh&&!waiting)
  const click=a=>p.click('[data-do="'+a+'"]')
  const vm=(fn,arg)=>p.evaluate(fn,arg)
  const vis=a=>click('vis-'+a)
  const submit=()=>p.click('#visForm button[type=submit]')
  const el=k=>'#visForm [name="'+k+'"]'
  const state=()=>vm(()=>view.camera())
  const pixel=()=>vm(()=>{view.draw();return Array.from(view.ctx.getImageData(view.W*.5,view.H*.5,1,1).data)})
  await vm(()=>apply({name:'Plaka',model:{stock:{type:'rect',w:100,h:70,t:10},features:[{id:'h1',type:'hole',x:25,y:0,d:15}]}},'stock',true,'reset'))
  assert.equal(await vm(()=>view.gpu),gpu)
  await click('tab-view')
  await vis('views');await vis('dimetric')
  const eye=await vm(()=>view.eye);same([eye[0]],[eye[2]])
  await vis('views');await vis('trimetric');await vis('previous')
  same(await vm(()=>view.eye),eye)
  await vis('views');await vis('standard')
  same(await vm(()=>view.eye),eye)
  await vis('views');await vis('default');same(await vm(()=>view.eye),[0,-1,0])
  await vm(()=>face('iso'));await vis('perspective')
  assert((await state()).perspective)
  await vis('camera');await p.fill(el('roll'),'32');await p.fill(el('distance'),'2.1');await submit()
  const hit=await vm(()=>{
    const q=[9,-12,0],pt=view.project(q)
    return [view.unproject(...pt),view.topPoint(pt[0],pt[1]),view.faceAt(pt[0],pt[1]).point]
  })
  same(hit[0],[9,-12,0]);same(hit[1],[9,-12]);same(hit[2],[9,-12,0])
  const at=async point=>vm(x=>{
   const r=$('view').getBoundingClientRect(),[a,b]=view.project(x);return [a+r.x,b+r.y]
  },point)
  await vis('target');await p.mouse.click(...await at([9,-12,0]))
  same(await vm(()=>view.target),[9,-12,0],.4)
  const scale=await vm(()=>view.scale)
  await vis('region')
  await p.mouse.move(...await at([-15,10,0]));await p.mouse.down();await p.mouse.move(...await at([15,-10,0]),{steps:3});await p.mouse.up()
  assert(await vm(x=>view.scale>x,scale));await vis('previous')
  await vis('saved');await p.fill('[aria-label="Kameralar adı"]','Test');await p.click('[data-save=views]');await p.click('#modal [data-do=close]')
  const saved=await state()
  await vm(()=>face('top'));await vis('saved');await p.click('[data-restore=views]')
  same([(await state()).roll],[saved.roll]);same((await state()).target,saved.target)
  await vis('perspective');await vm(()=>face('top'))
  await p.mouse.click(...await at([10,10,0]));assert(await vm(()=>view.selectedFace>0))
  await vis('selection');assert(await vm(()=>view.scale>0))
  await vis('color');assert((await p.inputValue(el('scope'))).startsWith('face:'))
  await p.locator(el('color')).evaluate(c=>{c.value='#ff5733';c.dispatchEvent(new Event('input',{bubbles:true}))})
  await p.click('#visCopy');await p.selectOption(el('scope'),'body');await p.click('#visPaste');await submit()
  assert.equal(await vm(()=>view.paints.size),2)
  await vm(()=>{view.setFace(null);view.hoverPlane(null);view.setView('iso')})
  for(const mode of ['clean','hidden','wire','shade','toon','edges']){
   await vis('style');await p.selectOption(el('style'),mode)
   if(mode==='edges'){
    await p.check(el('ambientShade'));await p.fill(el('opacity'),'54');await p.uncheck(el('shadows'))
   }
   await submit();await pixel()
   assert.equal(await vm(()=>view.wire?'wire':view.style),mode)
   assert.equal(await vm(()=>view.gpu),gpu)
  }
  await vis('light');await p.selectOption(el('scene'),'studio');await p.fill(el('azimuth'),'50');await submit();await pixel()
  await vis('details')
  for(const checkbox of await p.locator('#visForm [type=checkbox]').all())await checkbox.check()
  await submit();await pixel()
  await vis('saved');await p.fill('[aria-label="Görüntü durumları adı"]','Stil');await p.click('[data-save=states]');await p.click('#modal [data-do=close]')
  await vis('style');await p.selectOption(el('style'),'wire');await submit();await vis('saved');await p.click('[data-restore=states]')
  assert.equal(await vm(()=>view.wire),false)
  const body=await vm(()=>clone(project))
  await vm(a=>apply(a,'stock',true,'reset'),body)
  assert.equal(await vm(()=>view.paints.size),2);assert.equal(await vm(()=>view.look.opacity),.54)
  await click('tab-view');await vis('multi');assert.equal(await p.locator('.vis-four canvas').count(),4)
  await p.click('#modal [data-do=close]')
  const png=p.waitForEvent('download');await vis('png');const file=await png
  assert(file.suggestedFilename().endsWith('.png'));assert(fs.statSync(await file.path()).size>2000)
  await vm(()=>apply(clone(examples.find(x=>x.model.components)),'stock',true,'reset'))
  await click('tab-view');await vis('color');assert((await p.inputValue(el('scope'))).startsWith('component:'));await p.click('#visPaste');await submit()
  assert.equal(await vm(()=>view.paints.size),1)
  assert.equal(await vm(()=>view.gpu),gpu);assert.deepEqual(errors,[])
  console.log(gpu?'WebGL passed':'CPU passed')
 }catch(e){
  console.error(errors,await p.evaluate(()=>({notice:document.querySelector('#notice')?.textContent,modal:document.querySelector('dialog[open]')?.innerText})));throw e
 }finally{await browser.close()}
}
async function main(){
 const srv=spawn(process.env.EKSEN_PYTHON||'/usr/bin/python3',['-B','server.py','--no-browser'],{cwd:path.resolve(__dirname,'..')})
 srv.stderr.pipe(process.stderr)
 try{
  const url=await new Promise((resolve,reject)=>{
   srv.stdout.on('data',data=>{const url=String(data).match(/http:\/\/[^\s]+/);if(url)resolve(url[0])})
   srv.once('error',reject);srv.once('exit',()=>reject(Error('Server failed')))
  })
  await run(url,false);await run(url,true)
 }finally{srv.kill('SIGINT')}
}
main().catch(e=>{console.error(e);process.exitCode=1})
