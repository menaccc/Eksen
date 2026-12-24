const assert=require('node:assert/strict'), fs=require('fs'), os=require('os'), path=require('path'), {spawn}=require('child_process')
const cwd=process.argv[2], fc=process.argv[3],edge=process.argv[4],data=fs.mkdtempSync(path.join(os.tmpdir(),'eksen21-browser-'))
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
 const form='#draft18Spline'
 const hasForm=()=>wait("!!document.querySelector('#draft18Spline')&&document.querySelector('#modal').open")
 const closeForm=()=>wait("!document.querySelector('#modal').open&&!waiting")
 const sel=async i=>click('#left [data-id="'+i+'"]')
 await open({version:8,name:'Spline deneme',model:{sketchOnly:true}})
 await cmd('draft13-control-spline');await hasForm()
 await click(form+' button[data-insert="0"]')
 await set(form+' [name=x1]','10');await set(form+' [name=y1]','1')
 assert.equal(await ev("document.querySelectorAll('#draft18Points button[data-remove]').length"),5)
 await click(form+' button[data-remove="1"]')
 await set(form+' [name=x1]','0');await set(form+' [name=y1]','0')
 await click(form+' button[type=submit]')
 await wait("document.querySelector('#draft18Error')?.textContent.includes('0,01')",'invalid duplicate rejected')
 assert.equal(await ev('Draft13.rows().length'),0)
 await set(form+' [name=x1]','12');await set(form+' [name=y1]','0')
 await click(form+' button[type=submit]');await closeForm()
 const key=await ev('Draft13.rows()[0].id')
 assert.equal(await ev('Draft13.rows()[0].spec.profile.type'),'control-spline')
 assert.equal(await ev('mesh.draftSketchPaths['+JSON.stringify(key)+'].length'),1)
 await sel(key);await cmd('draft13-knot')
 await wait("!!document.querySelector('#draft21Knot')")
 await set('#draft21Knot [name=percent]','0')
 await click('#draft21Knot button[type=submit]')
 await wait("document.querySelector('#formerr')?.textContent.includes('farklı')")
 await set('#draft21Knot [name=percent]','42')
 await click('#draft21Knot button[type=submit]');await closeForm()
 const points=()=>ev('Draft13.rows()[0].spec.profile.points.length')
 assert.equal(await points(),5)
 assert.deepEqual(await ev('Draft13.rows()[0].spec.profile.knots'),[0,.42,1])
 await cmd('undo');await wait('!waiting&&Draft13.rows()[0].spec.profile.points.length===4')
 await sel(key);await cmd('draft13-knot');await wait("!!document.querySelector('#draft21Knot')")
 await set('#draft21Knot [name=percent]','42');await click('#draft21Knot button[type=submit]');await closeForm()
 const dl=path.join(data,'downloads');fs.mkdirSync(dl)
 await cdp('Page.setDownloadBehavior',{behavior:'allow',downloadPath:dl})
 const exportDXF=async count=>{
  await sel(key);await cmd('draft13-dxf')
  const files=await until(()=>{const list=fs.readdirSync(dl).filter(x=>x.endsWith('.dxf'));return list.length===count&&list},'download DXF')
  return files.map(file=>fs.readFileSync(path.join(dl,file),'ascii'))
 }
 const parse=raw=>{
  const lines=raw.trim().split(/\r?\n/)
  const tags=[]
  for(let i=0;i<lines.length;i+=2)tags.push([Number(lines[i]),lines[i+1]])
  const at=tags.findIndex(([k,v])=>k===0&&v==='SPLINE')
  assert(at>0)
  assert(!tags.some(([k,v])=>k===0&&v==='LWPOLYLINE'))
  const coords=tags.slice(at).filter(([k])=>k===10).map(([,v])=>Number(v))
  assert.equal(tags.find(([k,v])=>k===9&&v==='$INSUNITS')!==undefined,true)
  return coords
 }
 const first=await exportDXF(1);assert.deepEqual(parse(first[0]).map(x=>Math.round(x*100)/100),[0,5.04,18.72,33.04,40]);assert(first[0].includes('\n40\n0.41999999999999998\n')||first[0].includes('\n40\n0.42\n'))
 await cmd('draft13-edit');await hasForm()
 await set(form+' [name=x4]','50')
 await click(form+' button[type=submit]');await closeForm()
 for(const file of fs.readdirSync(dl).filter(x=>x.endsWith('.dxf')))fs.unlinkSync(path.join(dl,file))
 const newFile=await exportDXF(1)
 assert.equal(parse(newFile[0]).at(-1),50)
 assert.deepEqual(errors,[])
 console.log('EDGE PASS: exact knot action, endpoint rejection, undo, and DXF after insertion and editing.')

}
main().catch(e=>{console.error(e,stdout,stderr);process.exitCode=1}).finally(()=>{socket?.close();browser?.kill();server.kill()})
