/* ARI-002. Exercise the five independent toolbars through the actual settings form. */
require('./session9.js')(async({page,assert,read,ready,$})=>{
 const bars={quick:'header .quick',tools:'#tools',modes:'#modes',view:'#viewTools',status:'body>footer'}
 const keys=Object.keys(bars)
 const checkbox=k=>$('#bindings #bars9 input[type=checkbox][value="'+k+'"]')
 const edit=async()=>{await $('#shortcuts').click();await $('#bindings #bars9').waitFor()}
 const finish=async save=>{
  await (save?$('#bindings button.primary'):$('#modal [data-do=close]').first()).click()
  await $('#modal[open]').waitFor({state:'hidden'})
 }
 const restart=async()=>{await page.reload();await ready()}
 const check=async(hidden=[])=>{
  for(const k of keys)assert.equal(await $(bars[k]).isVisible(),!hidden.includes(k),'bar '+k)
  assert(await $('#shortcuts').isVisible(),'customize button must stay reachable')
  const main=await $('body>main').boundingBox(),stage=await $('#stage').boundingBox()
  const size=page.viewportSize()
  assert(main.width>=size.width-2&&main.width<=size.width+1,'main fits the viewport width')
  assert(main.height>size.height/2&&main.y+main.height<=size.height+1,'main fits the viewport height')
  assert(stage.width>0&&stage.height>0&&stage.height<=main.height+1,'the model stays visible')
  return main
 }
 const set=async hidden=>{
  await edit()
  for(const k of keys)await checkbox(k).setChecked(!hidden.includes(k))
  await finish(true)
  return check(hidden)
 }
 const initial=await check(),project=await read()
 await edit()
 for(const k of keys){assert(await checkbox(k).isChecked());await checkbox(k).uncheck()}
 await finish(false);assert.deepEqual(await check(),initial)
 for(const k of keys){
  const rect=await set([k])
  if(['tools','modes','status'].includes(k))assert(rect.height>initial.height,'hiding '+k+' must free vertical space')
 }
 assert.deepEqual(await read(),project)
 console.log('ARI-002 independent toolbar switches, cancellation, main layout and document isolation OK')
 const expanded=await set(keys)
 assert(expanded.height>initial.height+80,'hidden bars must release their grid rows')
 await restart()
 assert.deepEqual(await check(keys),expanded)
 await edit()
 for(const k of keys)assert(!await checkbox(k).isChecked())
 await $('#resetBars9').click()
 for(const k of keys)assert(await checkbox(k).isChecked())
 await finish(false)
 assert.deepEqual(await check(keys),expanded)
 await set(['quick','view'])
 await restart();await check(['quick','view'])
 console.log('ARI-002 all bars hidden, settings reachable, persisted choices, cancelled reset and manual restore OK')
 await edit()
 const independentTab=$('#bindings .tabChoices input[type=checkbox][value="tab-more"]')
 await independentTab.uncheck()
 await $('#resetBars9').click()
 assert(!await independentTab.isChecked(),'toolbar reset must leave individual ribbon tabs unchanged')
 await finish(true)
 await restart()
 assert.deepEqual(await check(),initial)
 assert(!await $('#modes [data-do=tab-more]').isVisible())
 await page.setViewportSize({width:1024,height:720})
 const compact=await check(),compactHidden=await set(keys)
 assert(compactHidden.height>compact.height)
 await set([])
 console.log('ARI-002 dedicated toolbar reset, tab independence, restart and compact layout OK')
}).catch(e=>{console.error(e);process.exitCode=1})
