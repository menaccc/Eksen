const assert=require('node:assert/strict'), fs=require('fs'), os=require('os'), path=require('path'), {spawn}=require('child_process')
const cwd=process.argv[2], fc=process.argv[3],edge=process.argv[4],data=fs.mkdtempSync(path.join(os.tmpdir(),'eksen14-browser-'))
const sleep=(ms=100)=>new Promise(r=>setTimeout(r,ms))
async function until(fn,label){let error;for(let i=0;i<180;i++){try{const r=await fn();if(r)return r}catch(e){error=e}await sleep()}throw Error(label+': '+(error||'no expected state'))}
const env={...process.env,EKSEN_FREECAD_BIN:fc,PATH:fc+';'+process.env.PATH,HOME:data,USERPROFILE:data}
const server=spawn(path.join(fc,'python.exe'),['-B','-s','server.py','--no-browser'],{cwd,env,windowsHide:true})
let stdout='',stderr='',browser,socket
server.stdout.on('data',x=>stdout+=x);server.stderr.on('data',x=>stderr+=x)
async function main(){
 const url=(await until(()=>stdout.match(/http:\/\/127\.0\.0\.1:[0-9]+\/[^\s]+/),'server startup: '+stderr))[0]
 browser=spawn(edge,['--headless=new','--disable-gpu','--disable-extensions','--no-first-run','--remote-debugging-port=0','--user-data-dir='+data,'about:blank'],{windowsHide:true})
 const port=await until(()=>fs.readFileSync(path.join(data,'DevToolsActivePort'),'utf8').split(/\r?\n/)[0],'Edge boot')
 const tabs=await until(async()=>{const res=await fetch('http://127.0.0.1:'+port+'/json/list');return (await res.json()).find(x=>x.type==='page')},'Edge tab')
 socket=new WebSocket(tabs.webSocketDebuggerUrl);await new Promise((r,j)=>{socket.onopen=r;socket.onerror=j})
 let id=0;const calls=new Map(),errors=[]
 socket.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const [resolve,reject]=calls.get(m.id)||[];calls.delete(m.id);m.error?reject?.(Error(JSON.stringify(m.error))):resolve?.(m.result)}else if(m.method==='Page.javascriptDialogOpening')cdp('Page.handleJavaScriptDialog',{accept:true});else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.text)}
 const cdp=(method,params={})=>new Promise((resolve,reject)=>{calls.set(++id,[resolve,reject]);socket.send(JSON.stringify({id,method,params}))})
 const ev=async expr=>{const r=await cdp('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value}
 const wait=(expr,label=expr)=>until(()=>ev(expr),label)
 const click=s=>ev(`(()=>{const e=[...document.querySelectorAll(${JSON.stringify(s)})].find(x=>x.getClientRects().length);if(!e) throw Error('Missing '+${JSON.stringify(s)});e.click();return true})()`)
 const cmd=k=>click('[data-do="'+k+'"]')
 const sk=k=>click('.eskiz [data-sk="'+k+'"]')
 const set=(s,v)=>ev(`(()=>{const e=document.querySelector(${JSON.stringify(s)});if(!e)throw Error('Missing '+${JSON.stringify(s)});e.value=${JSON.stringify(v)};e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`)
 const open=async content=>{
  await ev(`(()=>{const data=new DataTransfer();data.items.add(new File([${JSON.stringify(JSON.stringify(content))}],'Test.eksen',{type:'application/json'}));const e=document.getElementById('file');e.files=data.files;e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`)
  await wait('!waiting&&project.name==='+JSON.stringify(content.name))
 }
 const near=(x,y)=>assert(Math.abs(x-y)<1e-5,x+' vs '+y)
 const volume=async(t)=>near(await ev('mesh.volume'),t*(2400-9*Math.PI))
 await cdp('Runtime.enable');await cdp('Page.enable')
 await cdp('Emulation.setDeviceMetricsOverride',{width:1366,height:768,deviceScaleFactor:1,mobile:false})
 await cdp('Page.navigate',{url});await wait("typeof project!=='undefined'&&!!project&&!waiting",'Eksen ready')
 const readyBlank=()=>wait('model().sketchOnly&&view.mesh?.sketchOnly&&!waiting','empty sketch document ready')
 const closeSketch=()=>wait("!document.querySelector('.eskiz[open]')&&!waiting",'sketch dialog closed')
 const box=async(w,h)=>{
  await sk('rect')
  for(const [k,v] of [['x',0],['y',0],['w',w],['h',h]])await set('.eskiz [data-prop="'+k+'"]',String(v))
  await sk('drawshape')
 }
 const circle=async d=>{
  await sk('circle')
  for(const [k,v] of [['x',12],['y',6],['d',d]])await set('.eskiz [data-prop="'+k+'"]',String(v))
  await sk('drawshape')
 }
 await cmd('new');await cmd('blank-sketch');await readyBlank()
 assert.equal(await ev('mesh.volume'),0)
 assert.equal(await ev('mesh.faces.length'),0)
 await cmd('draft13-new');await box(60,40);await sk('apply');await closeSketch()
 await wait('model().draftSketches?.length===1')
 const mainId=await ev('Draft13.get().id')
 const select=async draftId=>click('#left [data-id="'+draftId+'"]')
 await select('stock');await cmd('plane-front');await cmd('draft13-new')
 await circle(8);await sk('apply');await closeSketch()
 assert.equal(await ev('model().draftSketches.length'),2)
 assert.deepEqual(await ev('Draft13.get().spec.plane.normal'),[0,-1,0])
 assert.equal(await ev('mesh.faces.length'),0)
 const dl=path.join(data,'downloads');fs.mkdirSync(dl)
 await cdp('Page.setDownloadBehavior',{behavior:'allow',downloadPath:dl})
 await cmd('save')
 const docPath=await until(()=>fs.readdirSync(dl).find(x=>x.endsWith('.eksen')),'save')
 const saved=JSON.parse(fs.readFileSync(path.join(dl,docPath),'utf8'))
 await open({...saved,name:'Geri açılmış boş belge'});await readyBlank()
 assert.equal(await ev('Object.keys(mesh.draftSketchPaths).length'),2)
 await cmd('export');await cmd('exp-fcstd')
 const native=await until(()=>fs.readdirSync(dl).find(x=>x.endsWith('.FCStd')),'native export')
 assert.equal(fs.readFileSync(path.join(dl,native)).subarray(0,2).toString(),'PK')
 await select(mainId)
 await cmd('draft13-base');await sk('cancel');await closeSketch()
 assert.equal(await ev('model().draftSketches.length'),2)
 await cmd('draft13-base');await set('.eskiz [data-prop=length]','-4');await sk('apply');await closeSketch()
 await wait('!model().sketchOnly&&!waiting')
 near(await ev('mesh.volume'),9600)
 assert.equal(await ev('model().draftSketches.length'),1)
 assert.deepEqual(await ev('model().draftSketches[0].spec.plane.normal'),[0,-1,0])
 await cmd('undo');await readyBlank()
 assert.equal(await ev('model().draftSketches.length'),2)
 assert.equal(await ev('mesh.volume'),0)
 await cmd('redo');await wait('!model().sketchOnly&&!waiting')
 near(await ev('mesh.volume'),9600)
 assert.deepEqual(errors,[])
 console.log('EDGE PASS: empty document, XY and XZ drafts, save/reopen, FCStd, initial solid, preserved second sketch, undo/redo.')

}
main().catch(e=>{console.error(e,stdout,stderr);process.exitCode=1}).finally(()=>{socket?.close();browser?.kill();server.kill()})
