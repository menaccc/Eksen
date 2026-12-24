/* DOS-026. The module requires only standard WebCrypto, text encoders and bytes. */
'use strict'
const assert=require('node:assert/strict')
const {createHash,webcrypto}=require('node:crypto')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const script=fs.readFileSync(path.join(__dirname,'../ui/packlinks9.js'),'utf8')
function start(){
 const w={}
 vm.runInNewContext(script,{window:w,TextDecoder,TextEncoder,crypto:webcrypto,Uint8Array})
 return w.PackLinks9
}
const file=(name,text)=>({name,size:Buffer.byteLength(text),arrayBuffer:async()=>Uint8Array.from(Buffer.from(text)).buffer})
const doc=(name,links=[],children=[],variants=[])=>({name,version:8,links9:links,model:{components:children},variants})
const plain=x=>JSON.parse(JSON.stringify(x))
async function main(){
 const api=start()
 const first=file('Mil.STEP','mil 0001'),second=file('Mil.STEP','mil 0002')
 const r1=await api.capture(first),r2=await api.capture(second)
 assert.equal(r1.sha256,createHash('sha256').update('mil 0001').digest('hex'))
 assert.notEqual(r1.sha256,r2.sha256)
 const stored=api.properties({links9:[{...r1,path:'private/absolute',extras:{unknown:true}},r1]})
 assert.deepEqual(plain(stored),{links9:[plain(r1)]})
 for(const name of ['../x.step','..\\x.step','C:mil.step','folder/x.pdf','mil.exe','PRN.png','lpt1.foo.json','a\0b.csv','\u202eexe.step','Çok'.repeat(120)+'.pdf']){
  assert.throws(()=>api.properties({links9:[{...r1,name}]}))
 }
 for(const value of [null,1,{},'path',[],{...r1,sha256:'a'.repeat(63)},{...r1,size:0},{...r1,size:1.5},{...r1,size:128*1024*1024+1}]){
  assert.throws(()=>api.properties({links9:[value]}))
 }
 await assert.rejects(api.capture(file('Boş.step','')))
 await assert.rejects(api.capture({...first,size:100}))
 const huge=doc('Büyük',[{...r1,size:128*1024*1024},r2])
 await assert.rejects(start().resolve(huge),/128 MB/)
 const cycle=doc('Çevrim',[r1])
 cycle.variants.push(cycle)
 assert.equal(api.collect(cycle).length,1)
 console.log('DOS-026 SHA-256, project sanitization, unsafe file names, invalid sizes, byte limits and cyclic models OK')
 const report=file('Ölçüler.pdf','%PDF-1.6')
 const r3=await api.capture(report)
 const deep=file('İç.eksen',JSON.stringify(doc('İç',[],[doc('Alt',[r3])])))
 const r4=await api.capture(deep)
 const src=file('İç montaj.eksen',JSON.stringify(doc('Dış',[r4],[doc('Parça',[r1])])))
 const r5=await api.capture(src)
 const project=doc('Montaj',[r5],[doc('Mil A',[r1]),doc('Mil B',[r1])],[doc('Uzun',[r2])])
 const before=JSON.stringify(project)
 const all=api.collect(project)
 assert.equal(all.length,5)
 assert.equal(all.find(x=>x.sha256===r1.sha256).owners.length,3)
 const cold=start()
 assert.equal(cold.collect(project).length,3)
 const unreadable={...first,arrayBuffer(){throw Error('Not available')}}
 const pending=await cold.resolve(project,[src,deep,unreadable,first,file('Mil.STEP','mil 9999')])
 assert.equal(pending.records.length,5)
 assert.deepEqual(plain(pending.missing.map(x=>x.sha256)).sort(),[r2.sha256,r3.sha256].sort())
 assert(pending.missing.every(r=>r.path===null))
 console.log('DOS-026 root, variant, component, multiple owners, nested document chain and unmatched hashes OK')
 const untouched={size:3351,name:'Unrelated.pdf',arrayBuffer(){throw Error('Should not read unrelated files')}}
 const result=await cold.resolve(project,[untouched,{...second,name:'Yeni isim.stp'},report])
 assert.equal(result.missing.length,0)
 assert.equal(result.files.length,5)
 const paths=result.files.map(([p])=>p)
 assert.equal(new Set(paths).size,5)
 assert.equal(paths.filter(p=>p.endsWith('Mil.STEP')).length,2)
 for(const [p,bytes] of result.files){
  assert.match(p,/^Kaynaklar\/\d+\/[^/]+$/)
  const item=result.records.find(r=>r.path===p)
  assert.equal(item.sha256,createHash('sha256').update(bytes).digest('hex'))
 }
 result.files[0][1].fill(0)
 assert.equal((await cold.resolve(project)).missing.length,0)
 assert.equal(JSON.stringify(project),before)
 const bad=await api.capture(file('Bozuk.eksen','{'))
 await assert.rejects(api.resolve(doc('Test',[bad])),/okunamadı/)
 for(const suffix of ['eksen','json','step','stp','brep','brp','igs','iges','stl','dxf','pdf','csv','png'])await api.capture(file('Mil.'+suffix,'file'))
 console.log('DOS-026 detached cache, renamed file recovery, same basenames, archive bytes, corrupted external document and all extensions OK')
}
main().catch(e=>{console.error(e);process.exitCode=1})
