/* ARI-004. Drive physical secondary-button drags against the CAD viewport. */
require('./session9.js')(async({page,assert,ready,read,$})=>{
 const keys=page.keyboard,mouse=page.mouse
 const mode=$('#gestureMode9'),count=$('#gestureCount9'),minimum=$('#gestureMin9'),preview=$('#gesturePreview9')
 const bind=i=>$('#keyBind'+i)
 const edit=async()=>{await $('#shortcuts').click();await $('#bindings').waitFor()}
 const hidden=()=>$('#modal[open]').waitFor({state:'hidden'})
 const save=async()=>{await $('#bindings button.primary').click();await hidden()}
 const close=async()=>{await $('#modal [data-do=close]').first().click();await hidden()}
 const nextFrame=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
 const reload=async()=>{await page.reload();await ready()}
 const drag=async(mod,dx,dy,{live=false,cancel=false}={})=>{
  const rect=await $('#view').boundingBox()
  const x=Math.round(rect.x+rect.width/2),y=Math.round(rect.y+rect.height/2)
  await mouse.move(x,y);await keys.down(mod);await mouse.down({button:'right'})
  try{
   await mouse.move(x+dx,y+dy,{steps:5})
   if(live)await preview.waitFor({state:'visible'})
   if(cancel){
    await keys.press('Escape');await preview.waitFor({state:'hidden'})
    await mouse.move(x+dx+15,y+dy,{steps:2})
   }
  }finally{await mouse.up({button:'right'});await keys.up(mod)}
  await preview.waitFor({state:'hidden'})
 }
 const inactive=async(...args)=>{
  await drag(...args);await nextFrame()
  assert.equal(await $('dialog[open]').count(),0,'Unexpected command for '+args.slice(0,3).join(' / '))
 }
 const invoke=async(mod,dx,dy,expected)=>{
  await drag(mod,dx,dy,{live:true})
  await $(expected).waitFor()
  if(expected==='#matEditor')assert.match(await $('#modal').innerText(),/Malzeme/)
  await close()
 }
 const initial=await read()
 await edit()
 assert.equal(await mode.inputValue(),'shift');assert.equal(await count.inputValue(),'4')
 assert.equal(await minimum.inputValue(),'32')
 await bind(7).selectOption('test-check')
 await save()
 await inactive('Shift',23,0)
 await invoke('Shift',94,0,'#inspectForm')
 await inactive('Shift',94,0,{live:true,cancel:true})
 assert.deepEqual(await read(),initial)
 console.log('ARI-004 four directions, default threshold, preview, Shift + right and Escape cancellation OK')
 await edit()
 await count.selectOption('8');await mode.selectOption('alt')
 await minimum.fill('15');assert.equal(await minimum.evaluate(e=>e.checkValidity()),false)
 await minimum.fill('121');assert.equal(await minimum.evaluate(e=>e.checkValidity()),false)
 await minimum.fill('72')
 const directions=[[0,-91],[91,0],[0,91],[-91,0],[69,-69],[69,69],[-69,69],[-69,-69]]
 for(let i=0;i<8;i++)await bind(6+i).selectOption(i>=4?'materials':'test-check')
 await save();await reload();await edit()
 assert.equal(await count.inputValue(),'8');assert.equal(await mode.inputValue(),'alt')
 assert.equal(await minimum.inputValue(),'72')
 for(let i=0;i<8;i++)assert.equal(await bind(6+i).inputValue(),i>=4?'materials':'test-check')
 await close()
 const afterReload=await read()
 await inactive('Shift',92,0)
 await inactive('Alt',64,0)
 await inactive('Alt',40,-40)
 await inactive('Alt',69,-69,{live:true,cancel:true})
 for(const [i,[dx,dy]] of directions.entries())await invoke('Alt',dx,dy,i>=4?'#matEditor':'#inspectForm')
 assert.deepEqual(await read(),afterReload)
 console.log('ARI-004 persisted eight-way Alt gestures, all sectors, radial threshold and valid range OK')
 await edit();await mode.selectOption('off');await save();await reload()
 await inactive('Alt',98,0);await inactive('Shift',75,-75)
 await edit();assert.equal(await mode.inputValue(),'off')
 await $('#resetBinds').click()
 assert.equal(await mode.inputValue(),'shift');assert.equal(await count.inputValue(),'4')
 assert.equal(await minimum.inputValue(),'32');assert.equal(await bind(7).inputValue(),'')
 await save();await reload();await inactive('Shift',98,0)
 console.log('ARI-004 disabled gestures, restored defaults and cleared assignments after restart OK')
}).catch(e=>{console.error(e);process.exitCode=1})
