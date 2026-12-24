const assert=require('node:assert/strict'), fs=require('fs'), os=require('os'), path=require('path'), {spawn}=require('child_process')
const cwd=process.argv[2], fc=process.argv[3],edge=process.argv[4],data=fs.mkdtempSync(path.join(os.tmpdir(),'eksen17-browser-'))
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
 const fold={version:8,name:'Bağlı süpürme testi',model:{sketchOnly:true,draftSketches:[
  {id:'@dspine',name:'Bağlı yol',spec:{open:true,profile:{type:'polygon',points:[[0,0],[10,0],[20,10]],bulges:[0,Math.tan(Math.PI/8),0]}}}
 ]}}
 await open(fold);await readyBlank();await select('@dspine')
 await cmd('draft13-sweep')
 await set('#draft17Sweep [name=d]','2');await click('#draft17Sweep button[type=submit]')
 await wait("!model().sketchOnly&&!waiting&&model().base.pathDraft?.id==='@dspine'",'created linked sweep')
 near(await ev('mesh.volume'),Math.PI*(10+5*Math.PI))
 assert.equal(await ev('model().draftSketches.length'),1)
 const dl=path.join(data,'downloads');fs.mkdirSync(dl)
 await cdp('Page.setDownloadBehavior',{behavior:'allow',downloadPath:dl})
 await cmd('save')
 const docPath=await until(()=>fs.readdirSync(dl).find(x=>x.endsWith('.eksen')),'save')
 const saved=JSON.parse(fs.readFileSync(path.join(dl,docPath),'utf8'))
 await open({...saved,name:'Bağlı süpürme geri açıldı'})
 near(await ev('mesh.volume'),Math.PI*(10+5*Math.PI))
 await select('@dspine');await cmd('draft13-edit')
 // Move the whole last arc while extending the incoming tangent line.
 for(const [node,x] of [[1,20],[2,30]])
  await set('.eskiz [data-index="'+node+'"] [data-axis="0"]',String(x))
 await sk('apply');await closeSketch()
 near(await ev('mesh.volume'),Math.PI*(20+5*Math.PI))
 await select('stock');await cmd('loft-edit')
 await set('#draft17Sweep [name=d]','4');await click('#draft17Sweep button[type=submit]')
 await wait("!waiting&&model().base.profile.r===2",'edited linked sweep diameter')
 near(await ev('mesh.volume'),4*Math.PI*(20+5*Math.PI))
 await cmd('undo');await wait("!waiting&&model().base.profile.r===1")
 near(await ev('mesh.volume'),Math.PI*(20+5*Math.PI))
 await cmd('undo');await wait("!waiting&&model().draftSketches[0].spec.profile.points[1][0]===10")
 near(await ev('mesh.volume'),Math.PI*(10+5*Math.PI))
 await select('@dspine');await cmd('draft13-delete')
 assert.equal(await ev('model().draftSketches.length'),1)
 assert.deepEqual(errors,[])
 console.log('EDGE PASS: linked open arc sweep, save/reopen, source edit rebuild, diameter edit, undo and protected source.')

}
main().catch(e=>{console.error(e,stdout,stderr);process.exitCode=1}).finally(()=>{socket?.close();browser?.kill();server.kill()})
