window.Audit=(()=>{
'use strict'
const fields6=['xmin','xmax','ymin','ymax','zmin','zmax','rpm','feed','gap']
const barKeys=['xmin','xmax','ymin','ymax','z']
const posts=window.Machines38?.options||{generic:'Genel',grbl:'GRBL',linuxcnc:'LinuxCNC'}
const label=post=>typeof post==='string'&&Object.hasOwn(posts,post)?posts[post]:'Geçersiz'
function summary(cfg){
 if(!cfg)return 'Genel taslak · Yol denetimi kapalı.'
 return [(window.Machines38?.profileLabel(cfg)||label(cfg.post??'generic'))+' taslak',cfg.holder?'Tutucu denetimi açık':'Tutucu denetimi kapalı',
  cfg.bars?.length?cfg.bars.length+' bağlama bölgesi':'Bağlama bölgesi yok'].join(' · ')+'.'
}
const copy=(obj,keys)=>Object.fromEntries(keys.map(k=>[k,Number.isFinite(obj?.[k])?obj[k]:null]))
function properties(p){
 const s=p?.audit
 if(!s)return {audit:undefined}
 const audit={...copy(s,fields6),bars:Array.isArray(s.bars)?s.bars.slice(0,9).map(b=>copy(b,barKeys)):[{}]}
 if(Object.hasOwn(s,'post'))audit.post=label(s.post)==='Geçersiz'?'':s.post
 if(Object.hasOwn(s,'holder'))audit.holder=copy(s.holder,['diameter','stickout'])
 Object.assign(audit,window.Machines38?.props(s))
 return {audit}
}
function open(openLibrary=false){
 if(mode!=='cam')return
 const setup={...camWork,...values($('mach'))}
 const saved=properties(project).audit
 const initial=saved||{bars:[],gap:0}
 const metric=(key,name,unit='mm')=>[key,name,initial[key]??'',unit]
 modal('Tezgâh ve bağlama',`<form id="audForm">
 ${window.Library39?.title()||""}
 <div id="config39">
 ${window.Machines38?.header()||""}
 <div class="au-grid"><section>${window.Library39?.card()||''}<h3>Takım merkezi sınırları · G54</h3>
 <div class="fields" id="auLimits">${fields(['x','y','z'].flatMap(k=>[metric(k+'min',k.toUpperCase()+' min'),metric(k+'max',k.toUpperCase()+' maks')]))}
 ${fields([metric('minRpm','En düşük devir','d/dk'),metric('rpm','En yüksek devir','d/dk'),metric('feed','İlerleme sınırı','mm/dk'),metric('plungeMax','Dalma sınırı','mm/dk'),metric('maxTool','En büyük takım çapı'),metric('gap','Ek boşluk')])}</div></section>
 <section><h3>NC taslak biçimi</h3>
 <div id="auPostRow"><label class="field"><select id="auPost" required aria-label="NC taslak biçimi">
 ${initial.post===''?'<option value="" disabled selected>Biçimi yeniden seç</option>':''}
 ${Object.entries(posts).map(([key,text])=>`<option value="${key}" ${initial.post===key?'selected':''}>${text}</option>`).join('')}</select></label>
 <label><input type="checkbox" id="auHolder" ${initial.holder?'checked':''}> Tutucuyu denetle</label></div>
 ${window.Machines38?.panel()||''}
 <div id="auDimensions" hidden><div class="fields">${fields([['diameter','En büyük tutucu çapı',initial.holder?.diameter??''],['stickout','En kısa takım çıkıntısı',initial.holder?.stickout??'']])}</div>
 <p>Tüm işlemlerdeki en geniş tutucuyu ve takım ucundan tutucuya en kısa mesafeyi gir. Kontrol, silindirik tutucuyu işlenmemiş stok ve bağlama bölgeleriyle karşılaştırır.</p></div>
 <h3>Bağlama bölgeleri · mm</h3><div id="auBars"></div>
 <button type="button" class="secondary" id="auAdd">${I('plus')}Bölge ekle</button>
 <div id="auInfo" role="status"></div></section></div>
 <p>Bağlamalar üst Z’den aşağı uzanır. Kontrol ilk yaklaşmayı, takım değişimini veya tezgâh gövdesini kapsamaz. NC taslağını doğrudan çalıştırma.</p>
 <div class="actions"><button type="button" id="auOff" ${saved?'':'disabled'}>Denetimi kapat</button><span class="grow"></span><button type="submit" class="secondary">Yolu kontrol et</button><button type="submit" id="auSave" class="primary">Kaydet ve denetle</button></div></div></form>`)
 const f=$('audForm'),list=$('auBars'),status=$('auInfo')
 const post=$('auPost'),toggle=$('auHolder'),dims=$('auDimensions')
 function refresh(){
  status.textContent=''
  toggle.disabled=!!post.value&&post.value!=='generic'
  if(toggle.disabled)toggle.checked=true
  dims.hidden=!toggle.checked
  for(const entry of qa('input',dims))entry.disabled=!toggle.checked
  $('auAdd').disabled=list.children.length>=8
  if(!list.children.length)status.textContent='Bağlama bölgesi eklenmedi.'
 }
 function add(values={}){
  const line=document.createElement('div')
  line.innerHTML=fields(barKeys.map((k,i)=>[k,['X min','X maks','Y min','Y maks','Üst Z'][i],values[k]??'','']))+'<button type="button" title="Kaldır">'+I('trash')+'</button>'
  q('button',line).onclick=()=>{line.remove();refresh()}
  list.append(line);refresh()
 }
 for(const b of initial.bars)add(b)
 refresh()
 $('auAdd').onclick=()=>add()
 f.oninput=refresh
 function update(v){
  if(v)project.audit=v
  else delete project.audit
  dirty=true;nameBar();$('modal').close()
  clearPlan();calculate()
 }
 $('auOff').onclick=()=>update(null)
 function read(withBars=true){
  const readNumbers=section=>Object.fromEntries(qa('input',section).filter(el=>el.required!==false||el.value!==''||el.validity?.badInput).map(v=>[v.name,v.valueAsNumber]))
  const cfg={...readNumbers($('auLimits')),post:post.value,...pane?.extras()}
  if(withBars)cfg.bars=[...list.children].map(readNumbers)
  if(toggle.checked)cfg.holder=readNumbers(dims)
  return cfg
 }
 const pane=window.Machines38?.mount(initial,refresh,read,openLibrary)
 f.onsubmit=async e=>{
  e.preventDefault()
  if($('browser39')&&!$('browser39').hidden)return
  const cfg=read()
  const save=e.submitter?.id==='auSave'
  try{
   f.inert=true;status.textContent='Hesaplanıyor…'
   const result=await api('audit',{model:model(),cam:setup,audit:cfg})
   if(!f.isConnected||!$('modal').open)return
   status.innerHTML='<div class="auRange">'+result.limits.map(([a,b],i)=>kv('XYZ'[i],nice(a)+' … '+nice(b)+' mm')).join('')+'</div>'
   const report=document.createElement('div')
   report.className=result.issues.length?'err':'auGood'
   report.textContent=result.issues.join(' ')||'Seçili yolda tanımlanan sınırlar aşılmadı. '+summary(cfg)
   status.append(report)
   if(save)update(cfg)
   else status.scrollIntoView?.({block:'nearest'})
  }catch(e){status.textContent=errorText(e)}
  finally{f.inert=false}
 }
}
function openCnc(control=''){
 open(true)
 const filter=$('onlyCnc43')
 if(filter?.getAttribute('aria-pressed')==='false')filter.click()
 if(control==='edingcnc'&&$('control39')){
  $('control39').value=control
  $('control39').onchange()
 }
}
return {open,openCnc,properties,label,summary}
})()
