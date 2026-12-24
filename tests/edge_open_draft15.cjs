const assert=require('node:assert/strict'), fs=require('fs'), os=require('os'), path=require('path'), {spawn}=require('child_process')
const cwd=process.argv[2], fc=process.argv[3],edge=process.argv[4],data=fs.mkdtempSync(path.join(os.tmpdir(),'eksen15-browser-'))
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
 const xy=async(x,y)=>{
  await set('.eskiz [data-index="-1"] [data-axis="0"]',String(x))
  await set('.eskiz [data-index="-1"] [data-axis="1"]',String(y))
  await sk('addpoint')
 }
 const select=async i=>click('#left [data-id="'+i+'"]')
 await cmd('new');await cmd('blank-sketch');await readyBlank()
 await cmd('draft13-new')
 await click('.eskiz [data-prop=open]')
 await xy(0,0);await xy(12,0);await xy(12,7)
 assert.equal(await ev("document.querySelector('.eskiz [data-prop=thin]')===null"),true)
 await sk('apply');await closeSketch()
 const draftId=await ev('Draft13.get().id')
 assert.equal(await ev('Draft13.get().spec.open'),true)
 assert.equal(await ev('mesh.volume'),0)
 assert.equal(await ev('mesh.draftSketchPaths[selected].length'),2)
 const dl=path.join(data,'downloads');fs.mkdirSync(dl)
 await cdp('Page.setDownloadBehavior',{behavior:'allow',downloadPath:dl})
 await cmd('save')
 const docPath=await until(()=>fs.readdirSync(dl).find(x=>x.endsWith('.eksen')),'save')
 const saved=JSON.parse(fs.readFileSync(path.join(dl,docPath),'utf8'))
 await open({...saved,name:'Açık zincir geri açıldı'});await readyBlank();await select(draftId)
 await cmd('draft13-edit');await xy(16,7);await sk('apply');await closeSketch()
 assert.deepEqual(await ev('Draft13.get().spec.profile.points'),[[0,0],[12,0],[12,7],[16,7]])
 await cmd('draft13-dxf')
 const fp=await until(()=>fs.readdirSync(dl).find(x=>x.endsWith('.dxf')),'DXF export')
 const dxf=fs.readFileSync(path.join(dl,fp),'ascii')
 assert.match(dxf,/LWPOLYLINE/);assert.match(dxf,/90\n4\n70\n0/);assert.match(dxf,/10\n16\n20\n7/);
 await cmd('draft13-base')
 assert.equal(await ev("document.querySelector('.eskiz [data-prop=thin]').valueAsNumber"),2)
 await set('.eskiz [data-prop=length]','-5');await sk('apply');await closeSketch()
 await wait('!model().sketchOnly&&!waiting')
 near(await ev('mesh.volume'),(46+Math.PI)*5)
 await cmd('undo');await readyBlank()
 assert.equal(await ev('model().draftSketches[0].spec.open'),true)
 assert.equal(await ev('mesh.volume'),0)
 assert.deepEqual(errors,[])
 console.log('EDGE PASS: open sketch, editable roundtrip, local-XY open DXF, thin wall and undo restored the unthickened sketch.')

}
main().catch(e=>{console.error(e,stdout,stderr);process.exitCode=1}).finally(()=>{socket?.close();browser?.kill();server.kill()})
