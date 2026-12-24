/* Independent CAM operations; persist settings and the geometry they were checked against. */
(() => {
'use strict'
const MAX=24
const presetDiameters=[1,2,3,4,6,8,10,12,16]
const button=(key,icon,text,title=text,cls='secondary')=>`<button type="button" class="${cls}" data-job="${key}" title="${title}" aria-label="${title}">${I(icon)}${text}</button>`
const stamp=n=>String(n+1).padStart(2,'0')
const number=n=>Number.isFinite(n)?Number(n.toFixed(4)).toLocaleString('tr-TR',{maximumFractionDigits:4}):'—'
const duration=n=>Math.floor(Math.round(n)/60)+' dk '+Math.round(n)%60+' sn'
function properties(p){
 const j=p?.jobs
 if(!j||!Array.isArray(j.rows)||!j.rows.length||j.rows.length>MAX)return {}
 const rows=[]
 for(const row of j.rows){
  if(!row||!Object.hasOwn(ops,row.op)||typeof row.target!=='string'||row.target.length>96)return {}
  const clean={op:row.op,target:row.target}
  for(const k of Object.keys(baseCam)){
   if(k==='op'||k==='target')continue
   if((k==='angle'||k==='nose')&&row[k]==null&&row.op!=='sink'){clean[k]=baseCam[k];continue}
   if(k==='skin'&&row[k]==null&&!['face','spot'].includes(row.op)){clean.skin=baseCam.skin;continue}
   if(!Number.isFinite(row[k]))return {}
   clean[k]=row[k]
  }
  rows.push(Engrave8.read(clean,row))
 }
 return {jobs:{geometry:clone(j.geometry||null),rows,...window.Blank44?.properties(j)}}
}
function defaults(op){
 const c={...baseCam,op,target:'all'}
 if(op==='engrave')Engrave8.init(c)
 if(op==='drill'){c.target='matched';c.tool=chooseDrill()}
 if(['seat','sink'].includes(op))seatDefault(c,op)
 if(op==='face'){c.tool=12;c.skin=project.blank44?.top??.5}
 if(op==='spot')c.tool=Math.min(3,chooseDrill())
 if(op==='millbore')c.tool=Math.min(6,chooseDrill()/2)
 if(op==='pocket'&&pockets().length){
  const cap=2*Math.min(...pockets().map(p=>p.r))
  c.tool=presetDiameters.filter(d=>d<=Math.min(cap,6)).at(-1)||6
 }
 return c
}
function withFacing(rows){
 const b=project.blank44
 if(!b)return rows
 if(b.top>0&&!rows.some(r=>r.op==='face'))return [defaults('face'),...rows]
 return rows.map(r=>r.op==='face'?{...r,skin:b.top}:r)
}
function suggested(previous){
 const rows=previous.filter(r=>r.op==='face')
 if(pockets().length)rows.push(defaults('pocket'))
 for(const d of new Set(holes().map(h=>h.d)))rows.push({...defaults('drill'),tool:d})
 if(holes().some(f=>f.steps))rows.push(defaults('seat'))
 const conical=holes().filter(f=>f.sink)
 if(new Set(conical.map(f=>f.sink.angle)).size===1)rows.push(defaults('sink'))
 else for(const f of conical)rows.push({...defaults('sink'),target:f.id,angle:f.sink.angle,tool:f.sink.d})
 rows.push(defaults('profile'))
 return withFacing(rows)
}
function open(){
 if(!canCam())return msg('İşlem planı için desteklenen bir plaka veya disk aç.',true)
 const source=clone(camSurface().camModel),active=mode==='cam'?{...camWork,...values($('mach'))}:clone(project.cam)
 const work=properties(project).jobs||{geometry:clone(source),rows:withFacing([active]),...window.Blank44?.properties(project)}
 let index=0,report=null,processing=false
 modal('CAM · İşlem planı',`<div id="jobPlanner">
  <div class="job-mismatch" hidden>Model veya kütük değişti. Hedefleri ve takım ölçülerini yeniden kontrol et.
   ${button('bind','reset','Güncel modeli ve kütüğü kullan')}</div>
  <div class="job-cols">
   <section class="job-queue">
    <div class="job-head"><h3>İşlem sırası</h3><span id="jobCount"></span></div>
    <div class="job-list" role="list" aria-label="İşlem sırası"></div>
    <div class="job-tools">
     ${button('append','plus','Ekle','Etkin CAM işlemini plana ekle')}
     ${button('duplicate','copy','','Seçileni çoğalt')}
     ${button('up','down','','Yukarı taşı')}
     ${button('down','down','','Aşağı taşı')}
     ${button('remove','trash','','Seçili işlemi sil')}
    </div>
    ${button('suggest','tree','Modelden plan oluştur','Düzenlenen listenin yerine cepler, delikler ve kontur için başlangıç planı hazırla','secondary fullbtn')}
    <div class="job-total"></div>
   </section>
   <form class="job-form"></form>
  </div>
  <div class="job-result" role="status"></div>
  <div class="job-note">${Audit.summary(project.audit)} G54 sıfırı bitmiş parçanın üst yüzey merkezidir. Biçimi ve sınırları Tezgâh ve bağlama’dan düzenle. Her NC bağımsız bir taslaktır. Tezgâhta doğrudan çalıştırma.</div>
  <div class="job-actions">
   ${button('check','check','Kontrol et')}
   ${button('preview','play','Seçileni izle','Planı kaydet ve seçilen işlemi CAM ekranında göster')}
   ${button('cnc43','out','.cnc aktar','Her işlemi ayrı bir .cnc programı olarak klasöre aktar')}
   ${button('zip','out','Taslak ZIP','Planı kaydet, ayrı NC taslaklarını ve kurulum CSV dosyasını indir')}
   <span></span>${btn('close','close','Vazgeç')}${button('save','save','Plana kaydet','İşlem sırasını projede sakla','primary')}
  </div>
 </div>`)
 const root=$('jobPlanner'),form=q('.job-form',root),status=q('.job-result',root),list=q('.job-list',root)
 const act=k=>q(`[data-job="${k}"]`,root)
 const current=()=>work.rows[index]
 const stale=()=>!same(work.geometry,source)||!same(work.blank44,project.blank44)
 function feedback(text='',error=false){
  status.classList.toggle('bad',error);status.textContent=text
 }
 function targetText(c){
  if(c.op==='engrave')return c.mark
  if(c.op==='face')return 'Üst yüz'
  if(c.op==='profile')return 'Parça çevresi'
  if(c.target==='matched')return 'Eşleşen delikler'
  if(c.target==='all')return c.op==='pocket'?'Tüm cepler':'Tüm delikler'
  const f=source.features.find(f=>f.id===c.target)
  return f?itemTitle(f):'Hedef bulunamadı'
 }
 function queue(){
  const rows=work.rows
  $('jobCount').textContent=rows.length+' / '+MAX
  const scroll=list.scrollTop
  list.innerHTML=rows.map((r,i)=>`<button type="button" role="listitem" data-job="select" data-index="${i}" class="${index===i?'active':''}" aria-current="${index===i}">
   <span>${stamp(i)}</span>${I(opIcon[r.op])}
   <div><b>${ops[r.op]} · Ø${number(r.tool)}</b><small>${esc(targetText(r))}</small></div>
   <small>${report?duration(report.rows[i].seconds):''}</small></button>`).join('')
  list.scrollTop=scroll
  act('up').disabled=index<=0
  act('down').disabled=index>=rows.length-1
  act('duplicate').disabled=act('append').disabled=rows.length>=MAX
  act('remove').disabled=rows.length<=1
  q('.job-mismatch',root).hidden=!stale()
  for(const k of ['check','preview','zip','cnc43','save'])act(k).disabled=stale()
  const s=source.stock
  q('.job-total',root).innerHTML=kv('Parça',number(s.w)+' × '+number(s.h)+' × '+number(s.t)+' mm')+
   (project.blank44?kv('Kütük',window.Blank44.display(project.blank44)):'')+
   kv('Toplam kesme',report?number(report.length)+' mm':'—')+kv('Tahmini süre',report?duration(report.seconds):'—')
 }
 function editor(){
  const c=current(),{dr,pk,bore,spot,face,point,sink,seat,list:features}=cutOptions(c)
  if(face&&project.blank44)c.skin=project.blank44.top
  const target=dr?'matched':'all'
  const missing=c.target!==target&&!features.some(f=>f.id===c.target)
  const choices=dr?[...new Set(features.map(f=>f.d))].sort((a,b)=>a-b):presetDiameters
  form.innerHTML=`<div class="job-head"><h3>${stamp(index)} · İşlem ayarları</h3></div>
   <div class="fields">
    <label class="field">İşlem<select name="op">${Object.keys(ops).map(op=>`<option value="${op}" ${op===c.op?'selected':''}>${ops[op]}</option>`).join('')}</select></label>
    <label class="field">Takım listesi<select name="preset">
     <option value="">Özel çap</option>${choices.map(d=>`<option value="${d}" ${d===c.tool?'selected':''}>Ø${number(d)} · ${sink?'Havşa':point?'Matkap':'Freze'}</option>`).join('')}
    </select></label>
    ${dr||pk||spot||bore||sink||seat?`<label class="field full">Hedef<select name="target" required>
     ${missing?'<option selected disabled value="">Hedefi yeniden seç</option>':''}
     <option value="${target}">${dr?'Çapa uyan delikler':pk?'Tüm cepler':'Tüm delikler'}</option>
     ${features.map(f=>`<option value="${esc(f.id)}" ${f.id===c.target?'selected':''}>${esc(itemTitle(f))} · ${summary(f)} · X ${number(f.x)} Y ${number(f.y)}</option>`).join('')}
    </select></label>`:''}
    ${Engrave8.inputs(c)}${fields(cutFields(c))}
   </div>
   <div class="detail">${cutNote(c)}</div>`
  window.Blank44?.bindFace(form,c)
 }
 function refresh(){
  editor();queue()
  q('.active',list)?.scrollIntoView({block:'nearest'})
 }
 function change(){
  report=null;feedback();queue()
 }
 function savePlan(){
  if(!same(project.jobs,work)){
   project.jobs=clone(work);dirty=true;nameBar()
  }
 }
 async function run(key){
  if(stale()||processing||!form.reportValidity())return
  if(!same(source,camSurface().camModel))return feedback('Model değişti. Planı yeniden aç.',true)
  if(key==='cnc43'&&Cnc43.reason(project.audit?.post))return feedback(Cnc43.reason(project.audit?.post),true)
  const action=['preview','zip','cnc43'].includes(key)?key:'check'
  const owner=project,seq=camSeq,audit=JSON.stringify(project.audit)
  const active=()=>root.isConnected&&$('modal').open&&owner===project&&seq===camSeq&&audit===JSON.stringify(project.audit)&&!stale()&&same(source,camSurface().camModel)
  processing=true;root.inert=true;feedback('Takım yolları hesaplanıyor…')
  try{
   const response=await api('jobs',{model:model(),jobs:work,index,action,audit:project.audit},action==='zip')
   if(!active())return
   if(key!=='zip'){
    report=response;queue()
    feedback(response.warnings.join(' ')||'Tüm işlemler için takım yolu hesaplandı.')
   }
   if(key==='check')return
   if(key==='cnc43'){
    const original=clone(work)
    Cnc43.batch(response,work.rows,()=>active()&&same(original,work))
    return
   }
   savePlan()
   if(key==='zip'){
    download(response,'_CAM_TASLAKLARI.zip')
    feedback('Ayrı NC taslakları ve kurulum çizelgesi indirildi.')
    return
   }
   $('modal').close()
   if(key==='preview'){
    resetTool();clearPlan()
    mode='cam';camWork=clone(current());project.cam=clone(camWork);project.setups[camWork.op]=clone(camWork)
    dirty=true;plan=response.preview
    render();view.setPath(plan.moves,camWork.tool);transport()
   }else msg('İşlem planı projeye eklendi. Dosya için Ctrl+S.')
  }catch(e){
   report=null;queue();feedback(errorText(e),true)
  }finally{processing=false;root.inert=false}
 }
 form.onsubmit=e=>{e.preventDefault();run('check')}
 form.oninput=e=>{
  const el=e.target,k=el.name,c=current()
  if(k==='op'){work.rows[index]=defaults(el.value);editor()}
  else if(k==='preset'){
   if(el.value){c.tool=Number(el.value);if(c.op==='drill')c.target='matched';editor()}
  }else if(k==='target'){
   c.target=el.value
   const h=holes().find(f=>f.id===c.target)
   if(c.op==='seat'||c.op==='sink'){seatDefault(c,c.op,h?[h]:holes());editor()}
   if(c.op==='drill'&&h){c.tool=h.d;editor()}
  }else{
   c[k]=k==='mark'?el.value:el.valueAsNumber
   if(k==='tool')form.elements.preset.value=''
  }
  change()
 }
 root.onclick=e=>{
  const b=e.target.closest('[data-job]')
  if(!b||processing)return
  const key=b.dataset.job,rows=work.rows
  if(['check','save','zip','cnc43','preview'].includes(key))return run(key)
  if(key==='select'){index=Number(b.dataset.index);refresh();return}
  if(key==='bind'||key==='suggest'){
   const next=key==='suggest'?suggested(rows):withFacing(rows)
   if(next.length>MAX)return feedback(key==='bind'?'Alın frezeleme için listede bir yer aç. En fazla 24 işlem eklenebilir.':'Öneri 24 işlemi aşıyor. Çapları ayrı planlara böl.',true)
   if(key==='suggest'||next.length>rows.length)index=0
   work.rows=next
   work.geometry=clone(source)
   delete work.blank44
   Object.assign(work,window.Blank44?.properties(project))
  }
  if(key==='append'){rows.push(clone(active));index=rows.length-1}
  if(key==='duplicate'){rows.splice(index+1,0,clone(current()));index++}
  if(key==='remove'){rows.splice(index,1);index=Math.min(index,rows.length-1)}
  if(key==='up'||key==='down'){
   const to=index+(key==='up'?-1:1)
   ;[rows[index],rows[to]]=[rows[to],rows[index]];index=to
  }
  change();refresh()
  if(key==='bind'||key==='suggest'){
   if(project.blank44?.top===0&&work.rows.some(r=>r.op==='face'))
    feedback('Kütüğün üst payı sıfır. Alın frezelemeyi listeden kaldır veya kütüğün üst payını değiştir.',true)
   else feedback('Hedefleri ve takım ayarlarını kontrol et.')
  }
 }
 refresh()
}
window.Jobs={open,properties}
})()
