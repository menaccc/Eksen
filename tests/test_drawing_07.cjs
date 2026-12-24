
/* Playwright and FreeCAD integration for associative drawing views and marks. */
const {chromium}=require('playwright'),{spawn}=require('node:child_process')
const fs=require('node:fs'),os=require('node:os'),assert=require('node:assert/strict'),path=require('node:path')
;(async()=>{
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'eksen-drawing-'))
 const srv=spawn('sh',['Eksen.sh','--no-browser'],{cwd:path.resolve(__dirname,'..'),env:{...process.env,HOME:home}})
 const errors=[]
 let br
 try{
  const url=await new Promise((res,rej)=>{
   srv.stdout.on('data',d=>{const match=String(d).match(/http:\/\/[^\s]+/);if(match)res(match[0])})
   srv.on('error',rej);srv.on('exit',code=>rej(new Error('Server exit '+code)))
  })
  br=await chromium.launch({executablePath:process.env.EKSEN_CHROMIUM||process.env.CHROMIUM_BIN||'/tmp/chromium',headless:true,args:['--no-sandbox','--enable-unsafe-swiftshader']})
  const page=await br.newPage({viewport:{width:1366,height:800}})
  page.setDefaultTimeout(30000)
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  page.on('console',c=>{if(c.type()==='log')console.log(c.text())})
  await page.goto(url)
  await page.waitForFunction(()=>window.Drawing&&project&&!waiting)
  const inspect=async sample=>page.evaluate(async sample=>{
   const check=(b,s)=>{if(!b)throw Error('Drawing '+sample+' · '+s+' · '+document.querySelector('.ed-message')?.textContent)}
   const p=clone(examples[sample===9?0:sample])
   if(sample===9){
    const rows=[0,100].map(y=>({start:[0,y,0],end:[500,y,0],type:'rectTube',w:40,h:20,t:2}))
    p.model=(await api('framebuilder',{frame:{rows}})).model
   }
   if(sample===4){
    p.model.groups=[{id:'g1',members:['c1','c2'],name:'Tahrik <mil>',rigid:false}]
    p.variants=[{name:'İkinci',model:clone(p.model)}]
   }
   check(await apply(p,'stock',true,'reset'),'load')
   Drawing.open()
   const query=s=>document.querySelector('.ek-draw '+s)
   const svg=()=>query('.ed-page svg')
   const ready=async()=>{
    for(let i=0;i<400&&!svg()&&!query('.ed-message').classList.contains('warn');i++)await new Promise(r=>setTimeout(r,25))
    if(!svg())for(let i=0;i<400&&!svg()&&!query('.ed-page').textContent.includes('oluşturulamadı');i++)await new Promise(r=>setTimeout(r,25))
    check(svg(),'render')
   }
   await ready()
   const change=async(k,v)=>{
    const e=query('[name="'+k+'"]')
    check(e,'field '+k)
    if(e.type==='checkbox')e.checked=v;else e.value=String(v)
    check(e.checkValidity()&&(e.type!=='select-one'||e.value===String(v)),'invalid '+k)
    e.dispatchEvent(new Event('change',{bubbles:true}));await ready()
   }
   const press=async key=>{const e=query('[data-d="'+key+'"]');check(e,'button '+key);e.click();await ready()}
   const click=async(x,y,target=svg())=>{
    check(target,'target')
    const a=new DOMPoint(x,y).matrixTransform(svg().getScreenCTM())
    target.dispatchEvent(new MouseEvent('click',{clientX:a.x,clientY:a.y,bubbles:true}))
    await ready()
   }
   const has=s=>svg().textContent.includes(s)
   if(sample===6){
    await change('table','hole');await change('tagHoles',true);await change('holeOrder','size');await change('zeroX',-30)
    check(svg().querySelectorAll('[data-hole]').length===5,'5 recognized bores')
    await press('modelDims')
    check(has('4 × Ø6 BOYDAN BOYA')&&has('Ø20 BOYDAN BOYA'),'model callouts')
    await press('edit-0');await change('tol','basic');await press('applyEdit')
    check(svg().querySelector('[data-basic]'),'basic edit')
    await change('tool','thread');await click(0,0,query('[data-ref=top]'));await click(395,95)
    check(has('M6'),'cosmetic thread')
    for(const t of ['smart','ox','oy','chain','baseline']){
     await change('tool',t)
     const at=()=>[...svg().querySelectorAll('[data-ref=top]')],a=at()[0]
     check(a,'anchor')
     const axis=t==='oy'?'cy':'cx',x=a.getAttribute(axis)
     await click(0,0,a);await click(0,0,at().find(q=>q.getAttribute(axis)!==x));await click(220,115)
     if(t==='chain'||t==='baseline')check(svg().querySelector('.edTarget.selected'),'chained anchor')
    }
    await change('tool','')
    check(svg().querySelectorAll('[data-mark]').length===8,'linked dimensions')
    await press('save')
    console.log('driving hole list, annotations, dimension edits, chains OK')
   }
   if(sample===4){
    await change('table','bom');await change('indent',true);await change('autoBalloon',true);await change('pinGap',20)
    await change('col-mass',true);await change('col-total',true);await change('col-mat',true);await change('col-desc',true)
    await change('desc-0','Mil <45>');await change('code-0',81)
    check(has('Tahrik <mil>')&&has('Mil <45>')&&has('Toplam kg'),'BOM')
    check(svg().querySelector('[data-auto="81"]')&&svg().querySelectorAll('[data-auto]').length===2,'auto balloons')
    await change('tool','stack');await change('stack-0',true);await change('stack-1',true)
    await click(42,62);await click(135,45)
    check(svg().querySelectorAll('[data-mark] circle').length===3,'stack')
    await change('tool','')
    await change('layout','explode');await change('spacing',100)
    check(svg().querySelectorAll('[data-auto]').length===2,'exploded markers')
    await change('omit-0',true);check(svg().querySelectorAll('[data-auto]').length===1,'hide part')
    await change('omit-0',false)
    await change('layout','section');await change('axis','z');await change('scope-1',true)
    check(svg().querySelectorAll('path[fill-rule]').length===1,'scoped cut')
    await change('table','variant');check(has('İkinci'),'variant')
    await change('layout','four');await change('table','bom')
    await press('save')
    console.log('BOM, attachment numbers, stack, material/mass, section scope, view hiding OK')
   }
   if(sample===7){
    await change('layout','flat');await change('table','bend')
    check(has('B1')&&has('B2')&&has('-110')&&has('Soldan'),'bends')
    await change('tool','arc');await click(0,0,query('[data-ref=flat]'));await click(300,25)
    check(has('⌒ 6,283')||has('⌒ 4,712'),'arc')
    await change('tool','')
    await press('save')
    console.log('sheet DXF paths to flat drawing, arc and bend schedule OK')
   }
   if(sample===9){
    await change('table','cut')
    check(has('500')&&has('1, 2')&&has('Kesit'),'frame cut list')
    await press('save')
    console.log('frame table, grouped lengths OK')
   }
   if(sample===0){
    await change('layout','single');await change('view','top')
    await change('tool','x')
    const refs=()=>Array.from(svg().querySelectorAll('[data-ref=top]'))
    for(const n of [0,1]){
     const a=refs()[n],x=a.getAttribute('cx')
     await click(0,0,a);await click(0,0,refs().find(e=>e.getAttribute('cx')!==x));await click(90,80)
    }
    await press('dimTop');await change('dimStep',7);await press('dimBottom')
    await change('layout','blank')
    for(const kind of ['tol','weld','punch']){
     await change('table',kind);await change('content','A|B|Değer')
     check(has('Değer'),'table '+kind)
    }
    await change('table','design');check(has('144'),'model dimensions')
    await change('table','general');await change('content','A|B|C\n3,5|4|=A2*B2\n4|0|=A3/B3')
    check(has('14')&&has('#DEĞER'),'safe formula')
    for(const t of ['cloud','zone','pin','fill','hatch','linear','polar','bent','target']){
     await change('tool',t);await click(20,55)
     if(t==='bent')await click(64,72)
     await click(80,90)
    }
    check(has('N4')&&has('A1')&&svg().querySelector('pattern'),'symbols')
    await change('tool','');await change('table','general');await change('content','No|Parça\n20|B\n3|A')
    await press('ascending');check(query('[name=content]').value.includes('3|A\n20|B'),'sort')
    await change('colNo',1);await press('colprev');await press('col+')
    await press('row+');await press('rownext');await press('row-');await press('col-')
    await change('breakAt',1);await change('merge',true)
    check(svg().querySelectorAll('[data-table]').length===2,'split')
    await press('save')
    console.log('symbols and table operations OK')
   }
   const prior=JSON.stringify(project.drawings)
   for(const b of document.querySelectorAll('.ek-draw details'))b.open=b.dataset.section==='table'
   query('[data-d=close]').click()
   await new Promise(r=>setTimeout(r,30))
   check(await apply(clone(project),'stock',true,'reset'),'reopen')
   check(JSON.stringify(project.drawings)===prior,'persistence')
   Drawing.open();await ready()
  },sample)
  for(const sample of [0,9,6,4,7]){
   await inspect(sample)
   if(process.env.ED_SHOTS)await page.screenshot({path:'/tmp/dr07-'+sample+'.png'})
   const [file]=await Promise.all([page.waitForEvent('download'),page.click('[data-d=svg]')])
   const text=fs.readFileSync(await file.path(),'utf8')
   assert(!/NaN|undefined|edTarget|Infinity/.test(text))
   if(sample===4)assert(text.includes('data-auto="81"'))
   if(sample===6)assert(text.includes('data-basic'))
   if(sample===7)assert(text.includes('AÇINIM'))
   if(sample===0){
    await page.locator('[data-section=table] summary').click()
    const [t]=await Promise.all([page.waitForEvent('download'),page.click('[data-d=template]')])
    assert.equal(JSON.parse(fs.readFileSync(await t.path(),'utf8')).format,'EksenTablo1')
    await page.selectOption('.ek-draw [name=table]','none')
    const [upload]=await Promise.all([page.waitForEvent('filechooser'),page.click('[data-d=load]')])
    await upload.setFiles({name:'tpl.json',mimeType:'application/json',buffer:fs.readFileSync(await t.path())})
    await page.waitForFunction(()=>document.querySelectorAll('[data-table=general]').length===2)
    await page.click('[data-d=save]')
   }
   await page.click('[data-d=close]')
   await page.waitForSelector('dialog.ek-draw',{state:'detached'})
  }
  assert.deepEqual(errors,[])
  console.log('SVG, templates and .eksen roundtrip OK')
 }finally{
  if(br)await br.close()
  srv.kill('SIGINT')
  fs.rmSync(home,{recursive:true,force:true})
 }
})().catch(e=>{console.error(e);process.exitCode=1})

