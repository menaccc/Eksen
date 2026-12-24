/* ARI-003. Assign and invoke keyboard shortcuts with the real settings UI. */
require('./session9.js')(async({page,assert,ready,read,$})=>{
 const keys=page.keyboard, one=$('#keyBind0')
 const drop=$('#comboList9 button[data-drop9="Shift+K"]')
 const edit=async()=>{await $('#shortcuts').click();await $('#bindings').waitFor()}
 const save=async()=>{await $('#bindings button.primary').click();await $('#modal[open]').waitFor({state:'hidden'})}
 const close=async()=>{await $('#modal [data-do=close]').first().click();await $('#modal[open]').waitFor({state:'hidden'})}
 const add=async key=>{
  await $('#combo9').focus();await keys.press(key)
  await $('#comboCmd9').selectOption('materials')
  if(await $('#addCombo9').isEnabled())await $('#addCombo9').click()
 }
 const reload=async()=>{await page.reload();await ready()}
 const invoke=async()=>{
  await keys.press('1');await $('#inspectForm').waitFor();await close()
  await keys.press('Shift+K');await $('#matEditor').waitFor()
  assert.match(await $('#modal').innerText(),/Malzeme/);await close()
 }
 const inactive=async key=>{
  await keys.press(key)
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  assert.equal(await $('dialog[open]').count(),0,key)
 }
 const initial=await read(),downloads=[]
 page.on('download',d=>downloads.push(d.suggestedFilename()))
 await edit()
 assert(await $('#combo9').evaluate(el=>el.readOnly))
 await one.selectOption('test-check')
 await add('Control+s')
 assert((await $('#comboError9').textContent()).trim(),'Ctrl+S must remain reserved')
 assert.equal(await $('#comboList9 button[data-drop9]').count(),0)
 await add('Shift+K');await drop.waitFor()
 assert.equal((await $('#comboError9').textContent()).trim(),'')
 await add('Shift+K')
 assert((await $('#comboError9').textContent()).trim(),'Duplicate shortcut must be rejected')
 assert.equal(await drop.count(),1)
 await save()
 assert.deepEqual(await read(),initial)
 await invoke()
 await reload();await invoke()
 console.log('ARI-003 digit and Shift+K assignment, reserved/duplicate rejection, dispatch, persistence and unchanged model OK')
 const input=$('#treeSearch')
 await input.fill('');await input.focus()
 await inactive('1');await inactive('Shift+K')
 assert.equal((await input.inputValue()).toUpperCase(),'1K')
 await input.fill('');await input.blur()
 await edit();await drop.click();await one.selectOption('');await close()
 await invoke()
 await edit();assert.equal(await one.inputValue(),'test-check');await drop.click();await save()
 await reload();await inactive('Shift+K')
 await keys.press('1');await $('#inspectForm').waitFor();await close()
 console.log('ARI-003 normal input typing, cancelled removal and persisted removal without changing digit binding OK')
 await edit();await add('Shift+K');await drop.waitFor()
 await $('#resetBinds').click()
 assert.equal(await drop.count(),0);assert.equal(await one.inputValue(),'')
 await save();await reload()
 await inactive('1');await inactive('Shift+K')
 await edit()
 assert.equal(await drop.count(),0);assert.equal(await one.inputValue(),'')
 await close()
 assert.deepEqual(downloads,[])
 console.log('ARI-003 reset, disabled shortcuts after reload and no unintended download OK')
}).catch(e=>{console.error(e);process.exitCode=1})
