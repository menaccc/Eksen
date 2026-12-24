window.Machining=(()=>{
'use strict'
const fmt=a=>a.map(nice).join(' / ')
const seq=['wall','tool','ratio','reach']
const labels=['En az et','Freze çapı','Derinlik / çap sınırı','Takım erişimi']
const valid=s=>Number.isFinite(s)&&s>0&&s<=10000
function preset(v){
 if(typeof v?.name!=='string'||!v.name.trim()||!Object.hasOwn(ops,v.cam?.op))return null
 const c=normalizedCam(v.cam)
 c.target=c.op==='drill'?'matched':'all'
 if(![c.tool,c.safe,c.stepdown,c.plunge,c.rpm,c.feed,c.stepover].every(x=>Number.isFinite(x)&&x>0)||!(c.allowance>=0))return null
 return {name:v.name.trim().slice(0,64),cam:c}
}
function properties(p){
 const out={}
 if(seq.every(k=>valid(p?.rules?.[k])))out.rules=Object.fromEntries(seq.map(k=>[k,p.rules[k]]))
 if(Array.isArray(p?.cutters))out.cutters=p.cutters.slice(0,100).map(preset).filter(Boolean)
 return out
}
function orient(){
 if(componentSession||mode!=='design')return msg('Önce bağımsız bir parça aç.',true)
 const planes=mesh.planes.filter(p=>p.id>0).sort((a,b)=>b.area-a.area)
 if(!planes.length)return msg('Bağlama için düz yüz bulunamadı.',true)
 const face=getPlane()?.id||planes.find(f=>f.normal[2]>.9999)?.id||planes[0].id
 modal('Bağlama yönü',`<form class="m7" id="orient7"><div class="fields">
 <label class="field full">İşleme yüzü<select name="face">${planes.map(f=>`<option value="${f.id}" ${f.id===face?'selected':''}>Yüz ${f.id} · ${nice(f.area)} mm² · Normal ${fmt(f.normal)}</option>`).join('')}</select></label>
 <label class="field full">Yeni X ekseni · yüz düzleminde<select name="angle">${[0,90,180,270].map(a=>`<option value="${a}">${a}°</option>`).join('')}</select></label></div>
 <p>G54 sıfırı üst yüzün merkezine taşınır. Delikler, havşalar ve cepler katı modelle karşılaştırılır.</p>
 <div class="report7"></div><div class="actions">${btn('close','close','Kapat')}<button type="submit" class="secondary">Kontrol et</button><button type="button" class="primary" id="applyOrient" disabled>CAM kopyası aç</button></div></form>`)
 const form=$('orient7'),output=q('.report7',form),start=$('applyOrient')
 let validResult=null,serial=0
 const preview=async()=>{
  const id=++serial
  validResult=null;start.disabled=true
  const no=Number(form.elements.face.value),angle=Number(form.elements.angle.value)
  view.setFace(no);output.textContent='Katı denetleniyor…'
  try{
   const info=await api('orient',{model:model(),face:no,angle})
   if(id!==serial||!form.isConnected)return
   const s=info.model.stock
   output.innerHTML=kv('İş parçası',fmt([s.w,s.h,s.t])+' mm')+kv('Özgün modelde G54',fmt(info.zero)+' mm')+kv('X yönü',fmt(info.axes[0]))+kv('Z yönü',fmt(info.axes[2]))+kv('Tanınan kesimler',info.model.features.length+(info.model.operations?.length||0))
   validResult=info;start.disabled=false
  }catch(e){if(id===serial)output.textContent=errorText(e)}
 }
 $('modal').addEventListener('close',()=>view.setFace(getPlane()?.id||null),{once:true})
 form.onchange=preview;form.onsubmit=e=>{e.preventDefault();preview()};preview()
 start.onclick=async()=>{
  if(!validResult)return
  const p={name:project.name.slice(0,55)+' · CAM',model:validResult.model,...properties(project)}
  $('modal').close()
  try{if(await Documents.newPart(p)&&canCam())goCam()}catch(e){msg(errorText(e),true)}
 }
}
function examine(){
 if(!canCam())return msg('Önce bağlama yönünü belirle.',true)
 const config=properties(project).rules||{wall:1,tool:mode==='cam'?camWork.tool:6,ratio:5,reach:25}
 modal('Üretilebilirlik · Delik ve cep',`<form class="m7" id="rules7"><div class="fields">${fields(seq.map((k,i)=>[k,labels[i],config[k],i===2?'×':'mm']))}</div>
 <p>Bu değerler proje kurallarıdır. Eksenlere paralel ceplerde köşe yarıçapı, deliklerde derinlik oranı, et ve erişim denetlenir.</p>
 <div class="report7" id="ruleReport"></div><div class="actions">${btn('close','close','Kapat')}<button type="submit" class="secondary">Denetle</button><button type="button" class="primary" id="keepRules" disabled>Kuralları kaydet</button></div></form>`)
 const f=$('rules7'),output=$('ruleReport'),save=$('keepRules')
 let serial=0
 f.oninput=()=>{serial++;save.disabled=true;output.innerHTML=''}
 const check=async()=>{
  const id=++serial;save.disabled=true;output.textContent='Denetleniyor…'
  try{
   const r=await api('dfm',{model:model(),rules:values(f)})
   if(id!==serial)return
   output.innerHTML='<b>'+r.checked+' kontrol · '+r.issues.length+' ihlal</b>'+r.issues.map(v=>kv(v.name+' · '+v.rule,nice(v.value)+(v.high?' &gt; ':' &lt; ')+nice(v.limit))).join('')
   save.disabled=false
  }catch(e){if(id===serial)output.textContent=errorText(e)}
 }
 f.onsubmit=e=>{e.preventDefault();check()};check()
 save.onclick=()=>{project.rules=values(f);dirty=true;nameBar();$('modal').close()}
}
function library(){
 const form=$('mach')
 if(!form||!form.reportValidity())return
 const entry={...camWork,...values(form)}
 const stored=properties(project).cutters||[]
 modal('Takımlar ve kesme ayarları',`<section class="m7" id="cut7">
 <h3>${ops[entry.op]} · Ø${nice(entry.tool)} · ${nice(entry.rpm)} d/dk</h3>
 <form><div class="actions"><input aria-label="Ayar adı" name="name" required maxlength="64" placeholder="Ayar adı"><button class="primary">Listeye ekle</button></div></form>
 <div class="report7" id="toolRows"></div><div class="err" role="status"></div>
 <p>Takım çapı, işlem ve kesme ayarları bu projede saklanır. Geometri hedeflerini yeni parçada tekrar seç.</p>
 <div class="actions"><button id="toolImport">JSON al</button><input type="file" accept=".json" hidden><button id="toolExport">JSON ver</button>${btn('close','close','Kapat','secondary')}</div></section>`)
 const root=$('cut7'),note=q('.err',root),f=q('form',root),file=q('[type=file]',root)
 function paint(){
  $('toolRows').innerHTML=stored.map(({name,cam:c},i)=>`<div class="toolrow7"><div><b>${esc(name)}</b><small>${ops[c.op]} · Ø${nice(c.tool)} · ${nice(c.rpm)} d/dk · ${nice(c.feed)} mm/dk</small></div>
   <button data-pick="${i}">Kullan</button><button data-del="${i}" title="Sil">${I('trash')}</button></div>`).join('')||'Henüz kayıt yok.'
  $('toolExport').disabled=!stored.length
 }
 function save(){project.cutters=clone(stored);dirty=true;nameBar();note.textContent='';paint()}
 f.onsubmit=e=>{
  e.preventDefault()
  const n=preset({cam:entry,name:f.elements.name.value})
  if(!n||stored.length>=100){note.textContent='Adı ve ayarları kontrol et. En fazla 100 kayıt.';return}
  const i=stored.findIndex(c=>c.name===n.name)
  if(i>=0){if(!confirm(n.name+' güncellensin mi?'))return;stored[i]=n}else stored.push(n)
  f.reset();save()
 }
 $('toolRows').onclick=e=>{
  const b=e.target.closest('button');if(!b)return
  if(b.dataset.del){stored.splice(+b.dataset.del,1);save();return}
  const c=stored[+b.dataset.pick]?.cam
  if(!c)return
  $('modal').close();clearPlan();camWork=clone(c);camForm();camLeft();camTools();$('mach').dataset.changed='true'
 }
 $('toolExport').onclick=()=>download(new Blob([JSON.stringify({eksen:1,cutters:stored},null,2)],{type:'application/json'}),'_takimlar.json')
 $('toolImport').onclick=()=>file.click()
 file.onchange=async()=>{
  try{
   const item=file.files[0];if(!item||item.size>200000)throw Error('Dosya sınırı 200 kB.')
   const data=JSON.parse(await item.text())
   if(data?.eksen!==1||!Array.isArray(data.cutters)||data.cutters.length+stored.length>100||!data.cutters.every(v=>preset(v)))throw Error('Geçersiz takım listesi veya 100 kayıt sınırı aşıldı.')
   const rows=data.cutters.map(preset)
   const keys=new Set(stored.map(v=>v.name))
   for(const v of rows){let n=2,s=v.name;while(keys.has(s))s=v.name.slice(0,56)+' ('+n+++')';v.name=s;keys.add(s)}
   stored.push(...rows);save()
  }catch(e){note.textContent=errorText(e)}finally{file.value=''}
 }
 paint()
}
return {properties,orient,examine,library}
})()
