const test=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const fs=require('node:fs')
const path=require('node:path')
const read=p=>fs.readFileSync(path.resolve(__dirname,'..',p),'utf8')
const ctx=vm.createContext({window:{}})
for(const f of ['library39','machines38','audit','motion38'])vm.runInContext(read('ui/'+f+'.js'),ctx)
const {Library39:l,Machines38:m,Audit:a,Motion38:t}=ctx.window
const normal=obj=>JSON.parse(JSON.stringify(obj))
const rows=JSON.parse(read('catalog39.json'))
test('brand and controller filters disambiguate variants, Turkish text search tolerates case and spaces',()=>{
 assert.equal(new Set(rows.map(r=>r.id)).size,rows.length)
 for(const row of rows){
  if(row.post==='edingcnc'){
   assert.equal(row.output,'cnc')
   assert.equal(a.label(row.post),'EdingCNC')
   assert.equal(l.extension(row),'cnc')
  }else if(row.output==='cnc'){
   assert.equal(row.post,'iso')
   assert.match(row.controller,/MASSO/)
   assert.equal(l.extension(row),'cnc')
  }else{
   assert.ok(l.industrial(row.post))
   assert.equal(a.label(row.post),l.posts[row.post])
  }
  assert.ok(l.filter(rows,row.brand,row.post,row.model).some(r=>r.id===row.id))
  assert.match(row.source,/^https:\/\//)
 }
 const dmg=l.filter(rows,'DMG MORI','siemens39','CMX 600v siemens')
 assert.equal(dmg.length,1)
 assert.equal(dmg[0].controller,'Siemens SINUMERIK 840D sl')
 assert.equal(l.filter(rows,'Haas','tnc39','').length,0)
 assert.equal(l.filter(rows,'Haas','haas39','vf 2ss')[0].id,'haas-vf2ss-ngc')
})
test('.cnc catalog search and badge select documented models only, without renaming unrelated posts',()=>{
 const group=rows.filter(r=>r.output==='cnc')
 const masso=group.filter(r=>r.post==='iso')
 assert.equal(masso.length,11)
 assert.equal(group.length,26)
 assert.deepEqual(l.filter(rows,'','','masso .cnc'),masso)
 for(const term of ['.cnc','CNC','.CNC'])assert.deepEqual(l.filter(rows,'','',term),group)
 assert.deepEqual(l.filter(rows,'','','',true),group)
 assert.equal(l.filter(rows,'Haas','','.cnc').length,0)
 assert.equal(l.filter(rows,'','fanuc39','',true).length,0)
 assert.equal(l.filter(rows,'Onefinity','iso','.cnc').length,3)
 for(const row of masso){
  const cfg=l.preset(row)
  assert.equal(cfg.catalogId,row.id)
  assert.equal(cfg.format.extension,'cnc')
  assert.match(m.profileLabel(cfg),/MASSO.*\.cnc/)
  assert.deepEqual(normal(m.props(cfg).format),normal(cfg.format))
  assert.equal(cfg.program39,undefined)
 }
 assert.ok(l.compare(group.find(r=>r.brand==='Phantom'),{axes:[[0,0],[0,0],[0,0]],rpm:3000,feed:1}).includes('devir'))
})
test('EdingCNC controller and machine filters, model limits and portable profiles',()=>{
 const eding=rows.filter(r=>r.post==='edingcnc')
 assert.equal(eding.length,15)
 assert.equal(eding.filter(r=>r.controllerOnly).length,10)
 for(const word of ['edingcnc','Eding CNC','edinc cnc','USBCNC','EDİNGCNC .cnc'])
  assert.deepEqual(l.filter(rows,'','',word),eding)
 assert.deepEqual(l.filter(rows,'','edingcnc','',true),eding)
 assert.equal(l.filter(rows,'EdingCNC','edingcnc','CNC 720')[0].id,'edingcnc-cnc720')
 assert.equal(l.filter(rows,'','edingcnc','MASSO').length,0)
 assert.equal(l.filter(rows,'','iso','EdingCNC').length,0)
 for(const row of eding){
  const cfg=l.preset(row)
  assert.equal(cfg.catalogId,row.id)
  assert.equal(cfg.post,'edingcnc')
  assert.equal(cfg.format,undefined)
  assert.equal(cfg.program39,undefined)
  assert.equal(m.profileLabel(cfg),'EdingCNC · .cnc')
  assert.equal(m.props(cfg).catalogId,row.id)
  assert.equal(m.unpack(m.portable(cfg)).catalogId,row.id)
  const env={axes:[[0,4000],[0,100],[0,80]],rpm:25000,feed:22000}
  if(row.controllerOnly){
   assert.equal(cfg.rpm,null)
   assert.equal(cfg.feed,null)
   assert.deepEqual(normal(l.compare(row,env)),[])
  }else{
   assert.ok(l.compare(row,env).includes('X'))
   if(row.rpm)assert.ok(l.compare(row,env).includes('devir'))
   if(row.feed)assert.ok(l.compare(row,env).includes('ilerleme'))
  }
 }
})
test('optional suffix survives named profiles without appearing as model file support',()=>{
 for(const post of ['fanuc39','haas39','mach3','linuxcnc','haas_ngc','grbl','fanuc_iso']){
  const cfg={post,extension43:'cnc'}
  assert.equal(m.props(cfg).extension43,'cnc')
  assert.match(m.profileLabel(cfg),/\.cnc/)
 }
 for(const post of ['iso','generic','siemens39','tnc39'])assert.equal(m.props({post,extension43:'cnc'}).extension43,null)
})
test('stroke and setup limits are distinct, never guess a spindle option or fixture offset',()=>{
 const haas=rows.find(r=>r.id==='haas-vf2-ngc')
 const env={axes:[[-400,400],[10,200],[-25,5]],rpm:9000,feed:150}
 assert.deepEqual(normal(l.compare(haas,env)),['X','devir'])
 assert.deepEqual(normal(l.compare({...haas,rpm:null},env)),['X'])
 assert.deepEqual(normal(l.bounds(haas.travel,[-200,-100,-40])),[562,306,468])
 for(const x of [NaN,undefined,null,10,-800])assert.throws(()=>l.bounds(haas.travel,[x,-50,-20]))
})
test('catalog and program survive portable preset and project serialization with no user NC',()=>{
 const cfg={xmin:-90,xmax:120,ymin:-50,ymax:80,zmin:-25,zmax:60,rpm:8000,feed:2500,gap:.5,holder:{diameter:14,stickout:40},post:'haas39',program39:34,catalogId:'haas-vf2-ngc',name:'Freze',bars:[]}
 const obj=normal(a.properties({audit:{...cfg,source:'file://bad',ncText:'M6'}}).audit)
 assert.deepEqual(obj,cfg)
 assert.deepEqual({...normal(m.unpack(m.portable(obj))),bars:[]},cfg)
 assert.equal(l.props({...obj,catalogId:'<invalid>'}).catalogId,null)
})
test('controller-independent CSV validates the original planner feed and endpoints',()=>{
 const gcode='G21\nG17\nG90\nG94\nG40\nG80\nG54\nG0 Z5\nG0 X0 Y0\nM3 S6000\nG1 Z-1 F125\nG0 Z5\nM5\nM30\n'
 const neutral={gcode,moves:[[0,0,5,'rapid'],[0,0,-1,'plunge'],[0,0,5,'rapid']]}
 const c={op:'drill',tool:6,rpm:6000,plunge:125}
 for(const post of Object.keys(l.posts)){
  const plan={...neutral,post,check39:{moves:3,rpm:6000},gcode:'different syntax',neutral39:gcode}
  assert.equal(t.csv(plan,c),t.csv(neutral,c))
  assert.throws(()=>t.csv({...plan,neutral39:gcode.replace('F125','F100')},c))
  assert.throws(()=>t.csv({...plan,check39:null},c))
 }
})
