/* Independent local server. Only the OS chooser is stubbed, all actual reads use the app. */
const {chromium}=require('playwright'),{spawn,execFileSync}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict')
const {once}=require('node:events'),{createInterface}=require('node:readline')
module.exports=async function test(fn){
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'eksen-q9-')),cwd=path.resolve(__dirname,'..')
 const picker=path.join(home,'picker.txt'),choose=file=>fs.writeFileSync(picker,file||'')
 choose('')
 const server=spawn('/usr/bin/python3',['-B','-s','-c',`from pathlib import Path
import sys,server,localfiles9
localfiles9.pick=lambda p=Path(sys.argv[1]):p.read_text() or None
sys.argv=['server.py','--no-browser']
server.main()`,picker],{cwd,env:{...process.env,HOME:home,EKSEN_FREECAD_BIN:process.env.EKSEN_FREECAD_BIN||'/usr/lib/freecad/lib'},stdio:['ignore','pipe','inherit']})
 let browser,page
 try{
  let url
  for await(const line of createInterface({input:server.stdout}))if(line.startsWith('http://127.0.0.1:')){url=line;break}
  assert(url,'Local server failed')
  browser=await chromium.launch({headless:true,executablePath:process.env.EKSEN_CHROMIUM||undefined,args:['--no-sandbox','--enable-unsafe-swiftshader']})
  page=await browser.newPage({viewport:{width:1366,height:768},acceptDownloads:true})
  const errors=[],dialogs=[],answer=[]
  page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>{dialogs.push(d.message());return answer.shift()===false?d.dismiss():d.accept()})
  page.setDefaultTimeout(12000)
  const $=s=>page.locator(s),cmd=async id=>{await $('[data-do="'+id+'"]:visible').first().click();await idle()}
  const idle=()=>page.waitForFunction(()=>!waiting)
  const doc=async id=>{await cmd('tab-doc');await cmd('doc-'+id)}
  const act=id=>$('.docDialog form [data-doc="'+id+'"]').click()
  const submit=()=>$('.docDialog button[type="submit"]').click()
  const read=()=>page.evaluate(()=>({project,dirty,selected,tab:Documents.tabId(),historyBack,historyNext}))
  const ready=()=>page.waitForFunction(()=>typeof project!=='undefined'&&project&&!waiting)
  const sample=(file='Havsa_Plaka')=>JSON.parse(fs.readFileSync(path.join(cwd,'samples',file+'.eksen'),'utf8'))
  await page.goto(url);await ready()
  await fn({fs,path,os,home,cwd,page,assert,choose,dialogs,answer,ready,idle,cmd,doc,act,submit,read,sample,$,execFileSync})
  assert.deepEqual(errors,[])
 }catch(e){if(page)console.error(await page.evaluate(()=>document.body.innerText.slice(-650)).catch(()=>''));throw e}
 finally{if(browser)await browser.close();if(server.exitCode===null){const ended=once(server,'exit');server.kill('SIGINT');await ended}fs.rmSync(home,{recursive:true,force:true})}
}
