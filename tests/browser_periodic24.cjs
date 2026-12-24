const assert=require('node:assert/strict'), fs=require('fs'), os=require('os'), path=require('path'), {spawn}=require('child_process')
const win=process.platform==='win32'
const cwd=process.argv[2], fc=process.argv[3],edge=process.argv[4],data=fs.mkdtempSync(path.join(os.tmpdir(),'eksen24-browser-'))
const sleep=(ms=100)=>new Promise(r=>setTimeout(r,ms))
async function until(fn,label){let error;for(let i=0;i<180;i++){try{const r=await fn();if(r)return r}catch(e){error=e}await sleep()}throw Error(label+': '+(error||'no expected state'))}
const env={...process.env,EKSEN_FREECAD_BIN:fc,PATH:fc+path.delimiter+process.env.PATH,HOME:data,USERPROFILE:data}
const server=spawn(win?path.join(fc,'python.exe'):'/usr/bin/python3',['-B','-s','server.py','--no-browser'],{cwd,env,windowsHide:true})
let stdout='',stderr='',browser,socket
server.stdout.on('data',x=>stdout+=x);server.stderr.on('data',x=>stderr+=x)
async function main(){
 const url=(await until(()=>stdout.match(/http:\/\/127\.0\.0\.1:[0-9]+\/[^\s]+/),'server startup: '+stderr))[0]
 browser=spawn(edge,['--headless=new',...(win?[]:['--no-sandbox','--disable-dev-shm-usage']),'--disable-gpu','--disable-extensions','--no-first-run','--remote-debugging-port=0','--user-data-dir='+data,'about:blank'],{windowsHide:true})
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
 const form='#draft18Spline'
 const hasForm=()=>wait("!!document.querySelector('#draft18Spline')&&document.querySelector('#modal').open")
 const closeForm=()=>wait("!document.querySelector('#modal').open&&!waiting")
 const sel=async i=>click('#left [data-id="'+i+'"]')
 // Block and record network attempts outside the local application.
 const external=[]
 const onNetwork=m=>{
  if(m.method==='Network.requestWillBeSent'&&/^https?:/.test(m.params.request.url)&&!m.params.request.url.startsWith('http://127.0.0.1:'))external.push(m.params.request.url)
 }
 const handle=socket.onmessage
 socket.onmessage=e=>{onNetwork(JSON.parse(e.data));handle(e)}
 await cdp('Network.enable');await cdp('Network.setBlockedURLs',{urls:['https://*']})
 await open({version:8,name:'Kapalı spline deneme',model:{sketchOnly:true}})
 await cmd('draft13-periodic');await hasForm()
 await click(form+' button[type=submit]');await closeForm()
 const key=await ev('Draft13.rows()[0].id')
 assert.equal(await ev('Draft13.rows()[0].spec.profile.type'),'periodic-spline')
 assert.equal(await ev('Draft13.rows()[0].spec.open'),false)
 assert.equal(await ev('mesh.draftSketchPaths['+JSON.stringify(key)+'].length'),1)
 await sel(key)
 assert.equal(await ev("!!document.querySelector('#right [data-do=draft13-dxf]')"),false)
 await cmd('draft13-base');await hasForm()
 await set(form+' [name=depth]','8')
 await click(form+' button[type=submit]');await closeForm()
 assert.equal(await ev('model().base.length'),-8)
 assert.equal(await ev('Draft13.rows().length'),0)
 const first=await ev('mesh.volume')
 assert(first>7800 && first<8300,first)
 await sel('stock')
 await cmd('edit-profile');await hasForm()
 await set(form+' [name=x1]','36')
 await set(form+' [name=depth]','12')
 await click(form+' button[type=submit]');await closeForm()
 assert.equal(await ev('model().base.profile.points[1][0]'),36)
 assert.equal(await ev('model().base.length'),-12)
 const revised=await ev('mesh.volume')
 assert(revised>first*1.5,revised)
 await cmd('undo');await wait('!waiting && model().base.length===-8')
 near(await ev('mesh.volume'),first)
 await cmd('undo');await wait('!waiting && model().sketchOnly && Draft13.rows().length===1')
 await cmd('redo');await wait('!waiting && model().base.length===-8')
 const serialized=await ev('JSON.stringify(project)')
 await open({...JSON.parse(serialized),name:'Kapalı spline yeniden açıldı'})
 near(await ev('mesh.volume'),first)
 assert.deepEqual(errors,[])
 assert.deepEqual(external,[])
 console.log('PASS: periodic sketch, first solid, parametric edit, undo/redo, local save round-trip, no external requests.')

}
main().catch(e=>{console.error(e,stdout,stderr);process.exitCode=1}).finally(()=>{socket?.close();browser?.kill();server.kill()})
