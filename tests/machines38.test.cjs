const test=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const fs=require('node:fs')
const path=require('node:path')
const ctx=vm.createContext({window:{}})
for(const file of ['library39','machines38','audit']){
 vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../ui/'+file+'.js'),'utf8'),ctx)
}
const {Machines38:m,Audit:a}=ctx.window
const normal=o=>JSON.parse(JSON.stringify(o))
const cfg={xmin:-50,xmax:50,ymin:-40,ymax:40,zmin:-15,zmax:20,feed:300,rpm:18000,gap:1,
 name:'CNC 1',post:'iso',minRpm:2000,maxTool:8,plungeMax:100,holder:{diameter:19,stickout:35},
 format:{extension:'tap',sequence:5,end:'M2',decimal:false,program:54,eol:'LF',tape:false,maxLine:64},
 bars:[{xmin:20,xmax:30,ymin:25,ymax:30,z:2}]}
test('portable profiles are independent of project fixtures and controller text',()=>{
 const saved=normal(a.properties({audit:{...cfg,commands:'M9',code:'raw NC'}}).audit)
 assert.deepEqual(saved,cfg)
 const value=normal(m.portable(saved))
 assert.equal(value.profile.bars,undefined)
 assert.equal(value.profile.code,undefined)
 assert.equal(value.frame,'G54')
 assert.deepEqual({...m.unpack(value),bars:cfg.bars},cfg)
 assert.equal(saved.bars.length,1)
 for(const bad of [{axes:5},{units:'inches'},{frame:'G55'},{schema:'next'},{run:'test'}])
  assert.throws(()=>m.unpack({...value,...bad}))
})
test('corrupted machine constraints cannot silently become valid properties',()=>{
 const bad=normal(a.properties({audit:{...cfg,maxTool:'8',name:'<markup>',format:{unsafe:'G0'}}}).audit)
 assert.equal(bad.maxTool,null)
 assert.equal(bad.name,undefined)
 assert.equal(bad.format,null)
 assert.equal(a.label('iso'),'Özel ISO')
 assert.equal(a.label('mach3'),'Mach3 Mill')
})
test('profile picker prechecks actual G54 extrema including safe plane, plunge and RPM',()=>{
 const path={moves:[[0,0,5,'rapid'],[-50,40,-15,'plunge'],[10,2,5,'rapid']]}
 const setup={op:'drill',tool:8,rpm:18000,feed:800,plunge:100}
 const env=m.envelope(path,setup)
 assert.deepEqual(normal(m.excess(env,cfg)),[])
 assert.deepEqual(normal(m.excess(env,{...cfg,xmin:-49,ymax:39,zmax:4,rpm:15000,plungeMax:99,maxTool:6})),
  ['X','Y','Z','devir','çap','dalma'])
 assert.deepEqual(normal(m.excess(m.envelope(path,{...setup,op:'surface37',rpm:500}),cfg)),['devir','ilerleme'])
 assert.equal(m.envelope(null,setup),null)
})

test('catalog and numbered controller programs share the panel without overwriting fields',()=>{
 const controls=m.panel()
 for(const id of ['program39','program40','tool40'])assert.equal(controls.split('id="'+id+'"').length,2)
 assert.equal(Object.keys(m.options).length,14)
 const {format,...base}=cfg
 for(const extra of [{post:'edingcnc',catalogId:'edingcnc-cnc720'},
                    {post:'haas39',catalogId:'haas-vf2-ngc',program39:124},
                    {post:'heidenhain_tnc640',programNumber:4321,toolNumber:6},
                    {post:'sinumerik_iso',programNumber:4567}]){
  const expected={...base,...extra}
  const restored=normal(a.properties({audit:expected})).audit
  assert.deepEqual(restored,expected)
  assert.deepEqual({...normal(m.unpack(m.portable(restored))),bars:base.bars},expected)
 }
})
