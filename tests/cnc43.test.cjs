const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const window={}
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../ui/cnc43.js'),'utf8'),{window})
const {reason,program,suggested,valid}=window.Cnc43
test('CNC transfer reads the actual CAM header including catalog padding and job increments',()=>{
 for(const id of ['O0034','O01234']){
  for(const prefix of ['','%\n','%\r\n']){
   const gcode=prefix+id+'\r\nG21\r\n'
   assert.equal(program(gcode),id)
   assert.equal(suggested({gcode,file:'03_DELME_TASLAK.cnc'},'P','T'),id)
  }
 }
 assert.equal(program('(comment)\nO0034\n'),'')
 assert.equal(suggested({gcode:'%\nG21\n',file:'03_DELME_TASLAK.cnc'},'P','T'),'03_DELME_TASLAK')
})
test('Program names are bounded, ASCII, and free of path components or device names',()=>{
 for(const s of ['NUL','prn','AUX','con','lpt1','COM0','C:','a/b','..','DİSK','a.cnc','ABC 10','a\\b','', 'a'.repeat(49)])assert.equal(valid(s),false,s)
 for(const s of ['O0001','01_IS_2','-D','a'.repeat(48)])assert.equal(valid(s),true)
 const name=suggested({gcode:'G21\n'},'Üst plâka / Ø5','Dış kontur')
 assert.equal(name,'UST_PLAKA_5_DIS_KONTUR_TASLAK')
 assert.ok(valid(suggested({gcode:''},'a'.repeat(82),'b'.repeat(20))))
})
test('Native Siemens and Heidenhain programs keep their own extensions',()=>{
 for(const p of ['siemens39','sinumerik_iso'])assert.match(reason(p),/\.mpf/)
 for(const p of ['heidenhain_tnc640','tnc39'])assert.match(reason(p),/Klartext/)
 assert.match(reason('generic'),/Tezgâh/)
 assert.match(reason(),/Tezgâh/)
 for(const p of ['edingcnc','grbl','iso','mach3','linuxcnc','haas_ngc','haas39','fanuc39','fanuc_iso'])assert.equal(reason(p),'')
})
