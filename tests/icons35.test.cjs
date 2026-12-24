const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const src=n=>fs.readFileSync(path.join(__dirname,'..','ui',n+'.js'),'utf8')
function setup(){
 const body=[],ctx=vm.createContext({document:{createElementNS:()=>({setAttribute(){}}),body:{append:e=>body.push(e)}}})
 ctx.window=ctx
 for(const n of ['sketchIcons35','assemblyIcons35','icon35'])vm.runInContext(src(n),ctx)
 ctx.Icon35.install({plus:'M2 1v2',viewList:'M3 2h6v6',grid:'M4 4h3',other:'M4 4h9',bad:'<script />'})
 return {sheet:body[0].innerHTML,icon:ctx.Icon35}
}
test('Tool symbols reference a single local library and valid paint IDs',()=>{
 const {sheet,icon}=setup()
 const names=[...sheet.matchAll(/ id="([^"]+)"/g)].map(m=>m[1])
 const unique=new Set(names)
 assert.equal(unique.size,names.length)
 assert.ok(names.filter(s=>s.startsWith('tool35-')).length>64)
 for(const ref of sheet.matchAll(/url\(#([^)]+)\)/g))assert.ok(unique.has(ref[1]),ref[1])
 for(const n of ['cube','revolve','fillet','cut','chamfer','extrude','sketch','rect','circle','center','plane','measure','layer','assembly','link','drawing35','cam','light','palette','shade','new','open','save','samples','other']){
  const svg=icon.render(n)
  assert.ok(svg.includes('aria-hidden="true"'))
  assert.ok(svg.includes('#tool35-'+n+'"'))
  assert.ok(unique.has('tool35-'+n))
 }
 assert.equal(icon.render('plus'),'')
 assert.equal(icon.render('bad'),'')
 assert.doesNotMatch(sheet,/script|NaN|undefined|http:/)
})
test('Commands sharing legacy paths have distinct machining, forming and spline symbols',()=>{
 const {icon}=setup()
 for(const [key,commands] of [['revolve',['revolve','cut-revolve']],['layer',['sheet','doc-tabs']],['sketch',['sketch','draft13-spline','draft13-control-spline','draft13-periodic']]]){
  const icons=commands.map(a=>icon.render(key,a))
  assert.ok(icons.every(Boolean));assert.equal(new Set(icons).size,icons.length)
 }
})
test('Existing camera states get default lighting and a disabled preference persists through serialization',()=>{
 const ctx=vm.createContext({studioIcons:{},System9:{value:{style:'edges',scene:'white',shadow:true,grid:true}}})
 ctx.window=ctx;vm.runInContext(src('display'),ctx)
 const pref=look=>ctx.Display.persistent({display:{look,states:[{name:'Test',value:look}]}}).display
 assert.equal(pref({}).look.studio35,true)
 assert.equal(pref({studio35:'false'}).look.studio35,true)
 const saved=JSON.parse(JSON.stringify(pref({studio35:false})))
 assert.equal(saved.look.studio35,false)
 assert.equal(saved.states[0].value.studio35,false)
 assert.equal(ctx.Display.persistent({display:saved}).display.look.studio35,false)
})
test('Every brand surface uses the installed PNG with transparency. The launcher has a matching multi-size icon.',()=>{
 for(const f of ['documents','sketch','drawing','stepreader','workspace26'])assert.match(src(f),/src="mark35.png"/)
 const root=path.join(__dirname,'..')
 const png=fs.readFileSync(path.join(root,'ui','mark35.png'))
 const ico=fs.readFileSync(path.join(root,'launcher','Eksen.ico'))
 assert.equal(png.readUInt32BE(16),128);assert.equal(png.readUInt8(25),6)
 assert.equal(ico.readUInt16LE(2),1)
 const sizes=new Set()
 for(let i=0;i<ico.readUInt16LE(4);i++){
  const p=6+i*16,dim=ico[p]||256,start=ico.readUInt32LE(p+12),length=ico.readUInt32LE(p+8)
  sizes.add(dim)
  assert.ok(start+length<=ico.length)
  assert.equal(ico.readUInt32BE(start+16),dim)
  if(dim===128)assert.deepEqual(ico.subarray(start,start+length),png)
 }
 for(const d of [16,24,32,48,128,256])assert.ok(sizes.has(d))
})
