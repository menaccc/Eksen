require('./session9.js')(async({page,assert,read,cmd,$,idle})=>{
 const close=()=>$('#modal[open]').waitFor({state:'hidden'})
 const manage=async()=>{await cmd('pick9');await $('#pick9Manage').click();await $('#sets9').waitFor()}
 const select=async k=>{await cmd('pick9');await $('#pick9Kind').selectOption(k);await $('#pick9Invert').click()}
 const count=()=>$('#selection9 [data-value9]').count()
 const save=async name=>{await $('#multiStore9').click();await $('#setName9').fill(name);await $('#setSave9').click();await close();await $('#multiClear9').click()}
 const chosen={}
 for(const kind of ['face','edge']){
  await select(kind);chosen[kind]=await count()
  assert(chosen[kind]>3);await save(kind)
 }
 for(const [i,k] of ['face','edge'].entries()){
  await manage();await $('[data-recall9="'+i+'"]').click();await close()
  assert.equal(await count(),chosen[k])
  await $('#multiClear9').click()
 }
 await $('#editor [name=t]').fill('23');await $('#editor button[type=submit]').click();await idle()
 const before=await read()
 assert.equal(before.project.model.stock.t,23)
 await $('.node[data-id=f1]').click({modifiers:['Control']});assert.equal(await count(),1)
 for(const i of [0,1]){
  await manage();await $('[data-recall9="'+i+'"]').click()
  await $('#setError9:not(:empty)').waitFor()
  assert.equal(await count(),1)
  await page.keyboard.press('Escape');await close()
 }
 const after=await read()
 for(const key of ['project','historyBack','historyNext','dirty'])assert.deepEqual(after[key],before[key])
 console.log('ARI-035 same face/edge IDs after thickness change rejected, exact recall on unchanged geometry, existing selection retained OK')
}).catch(e=>{console.error(e);process.exitCode=1})
