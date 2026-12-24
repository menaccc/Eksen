const assert=require('node:assert/strict'), fs=require('fs'), os=require('os'), path=require('path'), {spawn,spawnSync}=require('child_process')
const win=process.platform==='win32'
const cwd=process.argv[2], fc=process.argv[3],edge=process.argv[4],data=fs.mkdtempSync(path.join(os.tmpdir(),'eksen26-browser-'))
const sleep=(ms=100)=>new Promise(r=>setTimeout(r,ms))
async function until(fn,label){let error;for(let i=0;i<300;i++){try{const r=await fn();if(r)return r}catch(e){error=e}await sleep()}throw Error(label+': '+(error||'no expected state'))}
const env={...process.env,EKSEN_FREECAD_BIN:fc,PATH:fc+path.delimiter+process.env.PATH,HOME:data,USERPROFILE:data}
const server=spawn(win?path.join(cwd,'Eksen.exe'):'/usr/bin/python3',win?['--no-browser']:['-B','-s','server.py','--no-browser'],{cwd,env,windowsHide:true})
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
 await open({version:8,name:'Korunacak mevcut belge',model:{stock:{type:'rect',w:44,h:26,t:4},features:[]}})
 const old=await ev('JSON.stringify(project)')
 await cmd('chat26')
 await wait("document.getElementById('chat26Form')&&document.getElementById('modal').open")
 async function talk(text,expected,done=true){
  await set('#chat26Input',text)
  await click('#chat26Send')
  await wait("document.getElementById('chat26History').lastElementChild?.textContent.includes("+JSON.stringify(expected)+") && !document.getElementById('chat26Send').disabled",text)
  if(done){
   const ms=await ev("Number(document.getElementById('chat26Status').dataset.ms)")
   assert(ms>0&&ms<20000,'preview milliseconds '+ms)
   return ms
  }
 }
 const car=await talk('Bana V6 motorlu bir fastback araba yap','4400')
 assert.equal(await ev('JSON.stringify(project)'),old)
 const rev=await talk('Boyu 4600 mm yap','4600')
 const still=await talk('Karbondan yap','Tarifi tanıyamadım',false)
 assert.equal(await ev("document.getElementById('chat26Adopt').disabled"),false)
 await click('#chat26Iso')
 await click('#chat26Adopt')
 await wait("!waiting && project?.name.includes('V6 Fastback') && !document.getElementById('modal').open",'new editable assembly')
 assert.equal(await ev("model().components.length"),17)
 assert.equal(await ev("model().components.some(c=>c.id==='engine')"),true)
 assert.equal(await ev("document.body.textContent.includes('Korunacak mevcut belge')"),true)
 assert.equal(await ev("project.display.look.paints.length"),17)
 await cmd('chat26');await wait("document.getElementById('chat26Form')&&document.getElementById('modal').open")
 const plate=await talk('80×50×6 mm plaka, köşelerden 8 mm içeride dört Ø5 delik aç','4 düzenlenebilir unsur')
 const hole=await talk('Delikleri 6 mm yap','4 düzenlenebilir unsur')
 await click('#chat26Adopt')
 await wait("!waiting && project?.name==='Ölçülü plaka' && !document.getElementById('modal').open")
 assert.deepEqual(await ev("model().features.map(x=>x.d)"),[6,6,6,6])
 assert.deepEqual(errors,[])
 console.log('PASS from Turkish text to visible preview: fastback '+car.toFixed(1)+' ms / revision '+rev.toFixed(1)+' ms; plate '+plate.toFixed(1)+' ms / hole resize '+hole.toFixed(1)+' ms; old document retained.')

}
main().catch(e=>{console.error(e,stdout,stderr);process.exitCode=1}).finally(()=>{socket?.close();browser?.kill();if(win&&server.pid&&server.exitCode===null)spawnSync('taskkill',['/PID',String(server.pid),'/T','/F'],{windowsHide:true});else server.kill()})
