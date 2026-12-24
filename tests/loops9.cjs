/* ARI-037. Match actual topological edge IDs, not just the length of a loop. */
require('./session9.js')(async({page,assert,cmd,read,$})=>{
 const before=await read()
 const geometry=await page.evaluate(()=>{
  const {t,w,h,r}=model().stock
  const plane=sign=>mesh.planes.filter(p=>p.normal[2]*sign>.999).sort((a,b)=>b.area-a.area)[0].id
  const level=(e,z)=>e.poly.every(p=>Math.abs(p[2]-z)<1e-4)
  const ring=z=>view.edges.filter(e=>e.number>0&&level(e,z)&&e.poly.length>4&&e.poly.every(([x,y])=>Math.abs(Math.hypot(x,y)-20)<.01)).map(e=>e.number)
  const boundary=view.edges.filter(e=>e.number>0&&level(e,0)&&e.poly.some(([x,y])=>Math.abs(Math.abs(x)-w/2)<1e-4||Math.abs(Math.abs(y)-h/2)<1e-4)).map(e=>e.number)
  return {top:plane(1),bottom:plane(-1),ring:ring(0),back:ring(-t),boundary,length:2*(w+h-4*r)+2*Math.PI*r,volume:mesh.volume}
 })
 assert.equal(geometry.ring.length,1);assert.equal(geometry.back.length,1)
 assert.notDeepEqual(geometry.ring,geometry.back);assert.equal(geometry.boundary.length,8)
 const ids=()=>$('#selection9 [data-kind9=edge][data-value9]').evaluateAll(rows=>rows.map(r=>Number(r.dataset.value9)).sort((a,b)=>a-b))
 const choose=async(face,outer)=>{
  await cmd('pick9');await $('#pick9Loop').click();await $('#loops9').waitFor()
  await $('#loopFace9').selectOption(String(face))
  const length=outer?geometry.length:40*Math.PI
  await page.waitForFunction(({outer,length})=>Array.from(document.querySelectorAll('#loopPath9 option')).some(o=>o.dataset.outer===String(outer)&&Math.abs(Number(o.dataset.length)-length)<.1),{outer,length})
  const options=await $('#loopPath9 option').evaluateAll(opts=>opts.map(o=>({value:o.value,outer:o.dataset.outer,length:Number(o.dataset.length)})))
  const matches=options.filter(o=>o.outer===String(outer)&&Math.abs(o.length-length)<.1)
  assert.equal(matches.length,1,'Expected exactly one matching perimeter on this face')
  await $('#loopPath9').selectOption(matches[0].value)
 }
 const submit=async add=>{
  await $('#loopAdd9').setChecked(add)
  await $('#loops9 button[type=submit]').click()
  await $('#loops9').waitFor({state:'hidden'})
 }
 await choose(geometry.top,false);await submit(false)
 assert.deepEqual(await ids(),geometry.ring)
 await choose(geometry.top,true);await submit(true)
 const top=[...geometry.ring,...geometry.boundary].sort((a,b)=>a-b)
 assert.equal((await ids()).length,9);assert.deepEqual(await ids(),top)
 console.log('ARI-037 upper Ø40 bore selects one edge, rounded perimeter adds four lines and four arcs with exact IDs OK')
 await choose(geometry.bottom,false);await page.keyboard.press('Escape')
 await $('#loops9').waitFor({state:'hidden'})
 assert.deepEqual(await ids(),top)
 await choose(geometry.bottom,false);await submit(false)
 assert.deepEqual(await ids(),geometry.back)
 await $('#multiClear9').click();await $('#selection9').waitFor({state:'hidden'})
 const after=await read()
 for(const key of ['project','tab','dirty','historyBack','historyNext'])assert.deepEqual(after[key],before[key])
 assert.equal(await page.evaluate(()=>mesh.volume),geometry.volume)
 console.log('ARI-037 Escape preserves prior selection, equal-length lower bore distinguished, state and volume unchanged OK')
 await choose(geometry.top,false);await submit(false)
 await cmd('fillet')
 assert.deepEqual(await page.evaluate(()=>edgeTool.ids),geometry.ring)
 await $('#editor [name=value]').fill('1')
 await $('#edgeApply').click()
 await page.waitForFunction(()=>!waiting&&model().finishing?.length===1)
 assert.deepEqual((await read()).project.model.finishing[0].edges,geometry.ring)
 assert(await page.evaluate(()=>mesh.volume)<geometry.volume)
 await cmd('undo')
 assert.deepEqual((await read()).project.model,before.project.model)
 console.log('ARI-037 selection transfers into native radius operation and can be undone OK')
}).catch(e=>{console.error(e);process.exitCode=1})
