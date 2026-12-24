const assert=require('node:assert/strict'), fs=require('fs'), os=require('os'), path=require('path'), {spawn}=require('child_process')
const cwd=process.argv[2], fc=process.argv[3],edge=process.argv[4],data=fs.mkdtempSync(path.join(os.tmpdir(),'eksen12-browser-'))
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
 const near=(x,y)=>assert(Math.abs(x-y)<1e-4,x+' vs '+y)
 const volume=async(t)=>near(await ev('mesh.volume'),t*(2400-9*Math.PI))
 await cdp('Runtime.enable');await cdp('Page.enable')
 await cdp('Emulation.setDeviceMetricsOverride',{width:1366,height:768,deviceScaleFactor:1,mobile:false})
 await cdp('Page.navigate',{url});await wait("typeof project!=='undefined'&&!!project&&!waiting",'Eksen ready')
 const xy=async(x,y)=>{
  // Drive the sketch's public numeric controls, not a synthetic shape setter.
  await set('.eskiz [data-index="-1"] [data-axis="0"]',String(x))
  await set('.eskiz [data-index="-1"] [data-axis="1"]',String(y))
  await sk('addpoint')
 }
 const choose=async k=>{await sk('more');await sk(k)}
 const verify=async(want,count,closedByArc=false)=>{
  if(!closedByArc)await sk('seal')
  await set('.eskiz [data-prop="length"]','5')
  await sk('apply')
  await wait("!document.querySelector('.eskiz[open]')&&!waiting",'analytic geometry committed')
  near(await ev('mesh.volume'),5*want)
  assert.equal(await ev("model().base.profile.bulges.filter(Boolean).length"),count)
 }
 const fresh=async()=>{await cmd('new');await cmd('new-sketch');await wait("document.querySelector('.eskiz[open]')")}
 await fresh();await choose('throughArc');await xy(-10,0);await xy(10,0);await xy(0,10);await sk('undo');await sk('redo')
 await verify(50*Math.PI,2)
 await fresh();await choose('centerArc');await xy(10,0);await xy(0,0);await xy(0,25);await xy(0,0)
 await verify(25*Math.PI,2)
 await fresh();await choose('majorArc');await xy(10,0);await xy(0,0);await xy(0,25);await xy(0,0)
 await verify(75*Math.PI,2)
 await fresh();await xy(-10,0);await xy(0,0);await choose('tangentArc');await xy(10,10);await xy(-10,10)
 await verify(100+25*Math.PI,1)
 await fresh();await xy(-10,0);await xy(10,0);await choose('throughArc');await xy(-10,0);await xy(0,0)
 await wait("document.querySelector('.sk-alert').textContent.includes('Geçerli bir yay oluşmadı')")
 await xy(0,10);await verify(50*Math.PI,2,true)
 await fresh();await choose('throughArc')
 const stage=await ev(`(()=>{const b=document.querySelector('.eskiz canvas').getBoundingClientRect();return [b.left,b.top,b.width,b.height]})()`)
 const [left,top,width,height]=stage,scale=Math.min(width/180,height/128)
 for(const [u,v] of [[-10,0],[10,0],[0,10]]){
  const x=left+width/2+scale*u,y=top+height/2-scale*v
  for(const type of ['mousePressed','mouseReleased'])await cdp('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1})
 }
 await verify(50*Math.PI,2)
 assert.deepEqual(errors,[])
 console.log('EDGE PASS: 6 native solid checks, mouse and numeric input, short & long arcs, tangent, closure, rejected collinear point, undo/redo.')

}
main().catch(e=>{console.error(e,stdout,stderr);process.exitCode=1}).finally(()=>{socket?.close();browser?.kill();server.kill()})
