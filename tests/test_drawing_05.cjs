/* Run with Playwright and a Chromium browser at CHROMIUM_BIN. */
;(async()=>{
const {chromium}=require('playwright')
const {spawn}=require('child_process')
const assert=require('node:assert/strict')
const path=require('node:path')
const srv=spawn('sh',['Eksen.sh','--no-browser'],{cwd:path.resolve(__dirname,'..')})
let br,page
const errors=[]
try{
 const url=await new Promise((res,rej)=>{
  srv.stdout.on('data',d=>{const match=String(d).match(/http:\/\/[^\s]+/);if(match)res(match[0])})
  srv.on('error',rej);srv.on('exit',code=>rej(new Error('Server exit '+code)))
 })
 br=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||'/tmp/chromium',headless:true,args:['--no-sandbox','--enable-unsafe-swiftshader']})
 page=await br.newPage({viewport:{width:1366,height:820}})
 page.setDefaultTimeout(12000)
 page.on('pageerror',e=>errors.push(e.message))
 await page.goto(url)
 await page.waitForFunction(()=>window.Drawing&&project&&!waiting)
 await page.evaluate(()=>{
  const invalid={active:900,sheets:[{layout:'bad',name:'\x00unsafe',scale:Infinity,items:[null,{'tool':'bad'}],transforms:{top:{dx:Infinity,factor:-1,degree:-Infinity}}}]}
  const norm=Drawing.normalize(invalid)
  if(norm.active!==0||norm.sheets[0].items.length||norm.sheets[0].layout!=='four'||norm.sheets[0].transforms.top.dx!==0||norm.sheets[0].name!=='unsafe')throw Error('Normalizer')
 })
 for(const sample of [0,4]){
  console.log('drawing sample',sample)
  await page.evaluate(async i=>await apply(clone(examples[i]),'stock',true,'reset'),sample)
  await page.click('[data-do=drawing]')
  await page.waitForSelector('.ed-page svg')
  const run=fn=>page.evaluate(fn,sample)
  await page.evaluate(async sample=>{
   const find=s=>document.querySelector('.ek-draw '+s),check=(ok,msg)=>{if(!ok)throw Error(msg)}
   const svg=()=>find('.ed-page svg')
   async function ready(){
    for(let i=0;i<400&&!svg();i++)await new Promise(resolve=>setTimeout(resolve,25))
    check(svg(),find('.ed-message').textContent)
   }
   const change=async(k,val)=>{
    const field=find('[name="'+k+'"]')
    check(field,'Missing control '+k)
    if(field.type==='checkbox')field.checked=val
    else field.value=String(val)
    check(field.checkValidity(),'Invalid '+k+' '+val)
    field.dispatchEvent(new Event('change',{bubbles:true}))
    await ready()
   }
   const press=async name=>{find('[data-d="'+name+'"]').click();await ready()}
   const click=async(element,x=0,y=0)=>{
    const screen=new DOMPoint(x,y).matrixTransform(svg().getScreenCTM())
    element.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:screen.x,clientY:screen.y}))
    await ready()
   }
   await change('layout','three')
   check(svg().querySelectorAll('[data-view]').length===3,'three')
   await change('layout','four')
   await change('projection','3')
   await change('key','top')
   for(const [key,value] of Object.entries({degree:15,dx:5,dy:3,factor:.5,style:'visible',locked:true}))await change(key,value)
   check(find('[name=dx]').matches(':disabled'),'locked')
   check(find('[data-view=top] g').getAttribute('transform').includes('rotate(15) scale(0.5)'),'transform')
   await change('hide',true);check(!find('[data-view=top]'),'hide')
   await change('hide',false);await change('locked',false);await press('align')
   await change('grid',true);await change('margin',10);await change('tangent',false)
   await change('name','Resim A')
   await change('no','S-21')
   await change('by','A & B <br>')
   check(svg().textContent.includes('A & B <br>')&&!svg().querySelector('br'),'text encoding')
   await change('mat','Çelik')
   await change('table',sample===4?'bom':'hole')
   check(svg().textContent.includes(sample===4?'Bağlantı flanşı':'Derinlik'),'table')
   await change('tabpos','tl')
   if(sample===4){
    await change('sort',true);await change('start',10)
    await change('exclude','1')
    check(!svg().textContent.includes('Bağlantı flanşı'),'exclude')
    await change('exclude','')
   }
   const testTools=['x','y','aligned','angle','dia','radius','hole','leader','balloon','datum','finish','weld','revision','gdt','text']
   const tolerance=['sym','pair','limits','max','fit','ref','min']
   for(const [i,t] of testTools.entries()){
    await change('tool',t)
    if(i<7){
     await change('tol',tolerance[i])
     if(i===0)await change('dual',true)
     const refs=()=>[...svg().querySelectorAll('[data-ref=top]')]
     const first=refs()[0]
     check(first,'missing first target '+t)
     const axis=t==='y'?'cy':'cx',value=first.getAttribute(axis)
     await click(first)
     if(i<4){
      const second=refs().find(node=>node.getAttribute(axis)!==value)
      check(second,'second target '+t)
      await click(second)
      if(t==='angle')await click(refs().find(node=>!node.classList.contains('selected')))
     }
    }else if(t!=='revision'&&t!=='text')await click(svg(),120,80)
    if(t==='text')await change('note','{ad} {no} {malzeme} {ölçek}')
    await click(svg(),180,30+i*10)
    check(find('.ed-items')?.children.length===i+1,'did not add '+t+' '+find('.ed-message').textContent)
   }
   check(svg().textContent.includes('±')&&svg().textContent.includes(' in]')&&svg().textContent.includes('H7'),'tolerances')
   check(svg().textContent.includes('S-21 Çelik'),'metadata')
   await change('show',false);check(!svg().textContent.includes('S-21 Çelik'),'hide annotations')
   await change('show',true);await change('tool','')
   await press('remove-0');await press('undo');await press('redo');await press('undo')
   check(find('.ed-items').children.length===testTools.length,'undo')
   await press('save')
   check(project.drawings.sheets[0].items.length===testTools.length,'saved items')
   await press('copy');await press('prev')
   check(find('.ed-items').children.length===testTools.length,'clone')
   await press('next');await press('delete');await press('new')
   await change('sheet','A4');await change('portrait',true)
   await change('layout','blank');await change('table','revision')
   await change('content','A|16.12.2026|Yeni pafta')
   check(svg().textContent.includes('Yeni pafta'),'revision')
   await change('table','general');await change('content','No|Değer\n1|Özel değer')
   check(svg().textContent.includes('Özel değer'),'general table')
   await change('table','none');await change('layout','single');await change('view','top')
   check(svg().querySelectorAll('[data-view]').length===1,'single')
   await change('layout','detail');await change('radius',35)
   check(svg().querySelector('clipPath'),'detail')
   await change('layout','aux');await change('az',45);await change('el',20)
   check(svg().textContent.includes('45° / 20°'),'aux')
   if(sample===4){
    await change('layout','explode')
    await change('spacing',80)
    check(find('[data-view=explode]'),'explode')
   }
   await change('layout','section');await change('axis','z')
   check(svg().querySelector('pattern')&&find('.ed-message').textContent.includes('Kesit alanı'),'section')
   await press('save')
   check(project.drawings.sheets.length===2&&project.drawings.active===1&&dirty,'record')
  },sample)
  if(process.env.ED_SHOTS)await page.screenshot({path:'/tmp/edsection'+sample+'.png'})
  await page.click('[data-d=close]')
  await page.evaluate(async()=>{const raw=JSON.stringify(project);await apply(JSON.parse(raw),'stock',true,'reset')})
  assert.equal(await page.evaluate(()=>project.drawings?.sheets[0].items.length),15)
  await page.click('[data-do=drawing]')
  await page.waitForSelector('.ed-page svg')
  assert.equal(await page.locator('.ed-page pattern').count(),2)
  const [svg]=await Promise.all([page.waitForEvent('download'),page.click('[data-d=svg]')])
  const fs=require('node:fs')
  const data=fs.readFileSync(await svg.path(),'utf8')
  assert.match(data,/width="210mm" height="297mm"/)
  assert.match(data,/fill-rule="evenodd"/)
  assert.ok(!data.includes('edTarget'))
  await page.evaluate(()=>window.print=()=>{})
  await page.click('[data-d=print]')
  await page.waitForSelector('.ed-print',{state:'attached'})
  const pdf=await page.pdf({preferCSSPageSize:true})
  if(process.env.ED_SHOTS)fs.writeFileSync('/tmp/edmulti'+sample+'.pdf',pdf)
  assert.equal((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length,2)
  await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')))
  await page.click('[data-d=select-0]')
  await page.locator('[data-section=table] summary').click()
  const [csv]=await Promise.all([page.waitForEvent('download'),page.click('[data-d=csv]')])
  assert.match(fs.readFileSync(await csv.path(),'utf8'),sample===4?/Bağlantı flanşı/:/Derinlik/)
  await page.click('[data-d=save]')
  await page.click('[data-d=close]')
 }
 assert.deepEqual(errors,[])
 console.log('Drawing UI tests passed')
}finally{
 if(br)await br.close()
 srv.kill('SIGINT')
}
})().catch(err=>{console.error(err);process.exitCode=1})
