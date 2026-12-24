const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const window={}
vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'../ui/motion38.js'),'utf8'),{window})
const {csv}=window.Motion38
const pre=['G21','G17','G90','G94','G40','G80','G54']
const start=['G0 Z5','G0 X0 Y0','M3 S10000']
const base={
 moves:[[0,0,5,'rapid'],[-2.3,1,5,'rapid'],[-2.3,1,-2,'plunge'],[2,1,-2,'cut'],[2,1,5,'rapid']],
 gcode:['%','(EKSEN - METRIC DRAFT)','(POCKET - 4.5 MM CENTER CUT END MILL)',...pre,...start,'G0 X-2.3 Y1','G1 Z-2 F150','G1 X2 Y1 F600','G0 Z5','M5','M30','%',''].join('\n')
}
const setup={op:'pocket',tool:4.5,safe:5,rpm:10000,plunge:150,feed:600}
test('One CSV record per preview point with a distinct origin, G54 tip frame and no assumed rapid feed',()=>{
 const result=csv(base,setup)
 assert.equal(result,[
  'index,motion,x_center_mm,y_center_mm,z_tip_mm,feed_mm_min,spindle_rpm,tool_diameter_mm,operation,frame',
  '0,origin,0,0,5,,10000,4.5,pocket,G54_ABSOLUTE',
  '1,rapid,-2.3,1,5,,10000,4.5,pocket,G54_ABSOLUTE',
  '2,plunge,-2.3,1,-2,150,10000,4.5,pocket,G54_ABSOLUTE',
  '3,cut,2,1,-2,600,10000,4.5,pocket,G54_ABSOLUTE',
  '4,rapid,2,1,5,,10000,4.5,pocket,G54_ABSOLUTE',''
 ].join('\r\n'))
 for(const variant of [
  base.gcode.replaceAll('%','').replace('M30','M2'),
  base.gcode.replace('G54','G54\nG61'),
  base.gcode.replace('%','%\nO1234').replace('X0 Y0','X0. Y0.').replace('F600','F600.')
   .split('\n').map((s,i)=>s&&s!=='%'&&!s.startsWith('O')?'N'+i*10+' '+s:s).join('\r\n')
 ])assert.equal(csv({...base,gcode:variant},setup),result)
})
test('Sloped finish uses the actual reduced feed on descent and full feed uphill',()=>{
 const plan={
  moves:[[0,0,5,'rapid'],[0,0,-1,'plunge'],[1,2,-2.25,'cut'],[3,4,-.000001,'cut'],[3,4,5,'rapid']],
  gcode:[...pre,...start,'G1 Z-1 F150','G1 X1 Y2 Z-2.25 F150','G1 X3 Y4 Z-0.000001 F600.123457','G0 Z5','M5','M2'].join('\n')
 }
 const value=csv(plan,{op:'surface37',feed:600.12345678})
 assert.match(value,/2,cut,1,2,-2.25,150,10000,6,surface37,G54_ABSOLUTE/)
 assert.match(value,/3,cut,3,4,-0.000001,600.123457,/)
 assert.throws(()=>csv({...plan,gcode:plan.gcode.replace('Z-2.25 F150','Z-2.25 F600')},{op:'surface37'}))
})
test('Peck drill at center omits redundant rapid XY and carries no project text',()=>{
 const plan={
  moves:[[0,0,5,'rapid'],[0,0,-2,'plunge'],[0,0,5,'rapid'],[0,0,-4,'plunge'],[0,0,5,'rapid']],
  gcode:['(=UNTRUSTED)',...pre,...start,'G1 Z-2 F150','G0 Z5','G1 Z-4 F150','G0 Z5','M5','M2'].join('\n')
 }
 const result=csv(plan,{op:'drill',name:'=UNTRUSTED'})
 assert.doesNotMatch(result,/UNTRUSTED/)
 assert.match(result,/3,plunge,0,0,-4,150,10000,6,drill,G54_ABSOLUTE/)
})
test('Reject stale, shortened, extraneous or malformed machine data and unsafe fields',()=>{
 for(const [a,b] of [['G21','G20'],['G54','G55'],['G90','G91'],['M3 S10000','M3 S9000'],['Z5','Z6'],
  ['X-2.3','X-2.31'],['X2 Y1','X2 Y2'],['F150','F600'],['G1 X2','G0 X2'],['M5','G0 X0 Y0\nM5'],
  ['M5','M5\nG0 Z-2'],['M30',''],['F600','F600 G91']]){
  assert.throws(()=>csv({...base,gcode:base.gcode.replace(a,b)},setup),/yeniden hesapla/)
 }
 for(const change of [{op:'=CMD'},{op:'profile'},{tool:4},{tool:'6,2'},{feed:1},{tool:Infinity},{rpm:NaN},{safe:8},{plunge:-1},{op:['pocket']}]){
  assert.throws(()=>csv(base,{...setup,...change}),/yeniden hesapla/)
 }
 for(const p of [null,{}, {...base,moves:base.moves.slice(0,-1)},
  {...base,moves:[...base.moves.slice(0,2),[0,'=CMD',-2,'plunge'],...base.moves.slice(3)]}]){
  assert.throws(()=>csv(p,setup),/yeniden hesapla/)
 }
})
