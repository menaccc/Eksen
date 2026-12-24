/* Reusable machine snapshots. Keep project clamps and the current operation separate. */
;window.Machines38=(()=>{
 'use strict'
 const tnc='heidenhain_tnc640'
 const named={heidenhain_tnc640:'Heidenhain TNC 640 · Klartext taslağı',haas_ngc:'Haas NGC Mill · taslak',fanuc_iso:'FANUC ISO Mill · taslak',sinumerik_iso:'SINUMERIK ISO Mill · taslak'}
 const options={generic:'Genel',edingcnc:'EdingCNC',grbl:'GRBL',linuxcnc:'LinuxCNC',mach3:'Mach3 Mill',iso:'Özel ISO',...window.Library39?.posts,...named}
 const format={extension:'nc',eol:'CRLF',end:'M30',program:0,sequence:0,tape:true,decimal:true,maxLine:80}
 const alternate=['grbl','linuxcnc','mach3','haas39','fanuc39','fanuc_iso','haas_ngc']
 const isCnc=cfg=>cfg?.post==='iso'?cfg.format?.extension==='cnc':(cfg?.post==='edingcnc'||cfg?.extension43==='cnc')
 const profileLabel=cfg=>(cfg.catalogId&&cfg.post==='iso'?'MASSO Touch':options[cfg.post])+(isCnc(cfg)?' · .cnc':'')
 const extra=['minRpm','maxTool','plungeMax']
 const descriptions={...window.Library39?.help,
  heidenhain_tnc640:'Klartext .h · 3 eksen. TNC takım tablosu ve preset sıfırını doğrula. Simülatör onayı yok.',
  haas_ngc:'Metrik Haas NGC freze taslağı. Program numarası ve kontrol ayarlarını doğrula.',
  fanuc_iso:'Metrik FANUC ISO freze taslağı. Kontrol sürümü ve program numarasını doğrula.',
  sinumerik_iso:'Yalnız ISO freze lehçesi önceden etkin SINUMERIK. Eksen mod değiştirmez.',
  generic:'Genel önizleme. Tezgâha özel komutlar eklenmez.',
  grbl:'GRBL 1.1 · % olmadan, en çok 79 karakter, M2 ile biter.',
  linuxcnc:'LinuxCNC · G61 ile yolu tam izleme, M30 ile bitiş.',
  mach3:'Mach3 Mill · G61, CRLF ve M30 ile .tap taslağı.',
  edingcnc:'EdingCNC · .cnc · G54 · mm · CRLF · M30. Tek takım, doğrusal XYZ hareketleri. İş sıfırını ve takım boyunu EdingCNC’de kontrol et.',
  iso:'Metrik G0/G1 kullanan kontrolcüler için çıktı biçimini kılavuzuna göre ayarla.'
 }
 function props(s){
  const out={...window.Library39?.props(s)}
  if(Object.hasOwn(s,'extension43'))out.extension43=alternate.includes(s.post)&&s.extension43==='cnc'?'cnc':null
  if(typeof s.name==='string'&&s.name.trim()&&s.name.length<=64&&!/[<>\x00-\x1f\x7f]/.test(s.name))out.name=s.name.trim()
  for(const k of extra)if(Object.hasOwn(s,k))out[k]=Number.isFinite(s[k])?s[k]:null
  if(s.post==='iso'||Object.hasOwn(s,'format')){
   const f=s.format
   out.format=s.post==='iso'&&f&&typeof f==='object'&&!Array.isArray(f)&&Object.keys(f).every(k=>Object.hasOwn(format,k))?
    Object.fromEntries(Object.entries(format).map(([k,v])=>[k,!Object.hasOwn(f,k)?v:typeof v===typeof f[k]?f[k]:null])):null
  }
  if(Object.hasOwn(named,s.post)||Object.hasOwn(s,'programNumber'))out.programNumber=Number.isInteger(s.programNumber)?s.programNumber:null
  if(s.post===tnc||Object.hasOwn(s,'toolNumber'))out.toolNumber=Number.isInteger(s.toolNumber)?s.toolNumber:null
  return out
 }
 function portable(cfg){
  const {bars,...profile}=cfg
  return {schema:'eksen.machine.v1',units:'mm',frame:'G54',axes:3,profile}
 }
 function unpack(data){
  if(data?.schema!=='eksen.machine.v1'||data.units!=='mm'||data.frame!=='G54'||data.axes!==3||
    !data.profile||typeof data.profile!=='object'||Array.isArray(data.profile)||Object.keys(data).length!==5)
   throw Error('3 eksenli, metrik bir Eksen tezgâh profili seç.')
  return data.profile
 }
 const select=(key,title,items)=>'<label class="field">'+title+'<select id="fm38-'+key+'">'+
   items.map(([v,t])=>'<option value="'+v+'">'+t+'</option>').join('')+'</select></label>'
 function isoFields(){
  return '<div class="fields" id="iso38" hidden>'+
   select('extension','Uzantı',['nc','ngc','tap','cnc','txt'].map(e=>[e,'.'+e]))+
   select('eol','Satır sonu',[['CRLF','CRLF'],['LF','LF']])+
   select('end','Program sonu',[['M30','M30'],['M2','M2']])+
   select('sequence','Blok numarası',[[0,'Yok'],[1,'N1, N2…'],[5,'N5, N10…'],[10,'N10, N20…']])+
   select('tape','% sınırları',[[true,'Başta ve sonda'],[false,'Kullanma']])+
   select('decimal','Tam sayı yazımı',[[true,'X10. Y0.'],[false,'X10 Y0']])+
   '<label class="field">Program no · 0 kapalı<div class="num"><input id="fm38-program" required type="number" min="0" max="7999" step="1"></div></label>'+
   '<label class="field">Satır başına karakter<div class="num"><input id="fm38-maxLine" required type="number" min="48" max="256" step="1"></div></label></div>'
 }
 function envelope(path,setup){
  if(!path?.moves?.length||!setup)return null
  const axes=Array.from('XYZ',()=>[Infinity,-Infinity])
  for(const pt of path.moves)for(let i=0;i<3;i++){
   axes[i][0]=Math.min(pt[i],axes[i][0])
   axes[i][1]=Math.max(pt[i],axes[i][1])
  }
  const {rpm,tool,feed,plunge,op}=setup
  return {axes,rpm,tool,plunge,feed:['spot','drill','sink'].includes(op)?plunge:Math.max(feed,plunge)}
 }
 function excess(env,m){
  if(!env)return []
  const bad=[]
  for(const [i,k] of Array.from('xyz').entries()){
   if(env.axes[i][0]<m[k+'min']||env.axes[i][1]>m[k+'max'])bad.push(k.toUpperCase())
  }
  if(env.rpm>m.rpm||env.rpm<m.minRpm)bad.push('devir')
  if(env.tool>m.maxTool)bad.push('çap')
  if(env.feed>m.feed)bad.push('ilerleme')
  if(env.plunge>m.plungeMax)bad.push('dalma')
  return bad
 }
 function header(){
  return '<div id="machine38"><div class="pick38"><label class="field">Kayıtlı tezgâh<select id="saved38" disabled><option>Yükleniyor…</option></select></label>'+
   '<label class="field">Profil adı<input type="text" id="name38" maxlength="64" placeholder="Örn. Atölye frezesi"></label>'+
   '<button type="button" class="secondary" id="keep38">'+I('save')+'Profili kaydet</button>'+
   '<button type="button" id="import38">'+I('open')+'İçe al</button>'+
   '<input hidden type="file" id="file38" accept=".json"><button type="button" id="export38">'+I('out')+'Dışa ver</button>'+
   '<button type="button" id="remove38" title="Seçili profili sil" disabled>'+I('trash')+'</button></div>'+
   '<div id="info38" role="status"></div><div id="range38" hidden></div></div>'
 }
 function panel(){
  return '<p id="post38"></p><div id="alt43" hidden><label class="field">Dosya uzantısı<select id="ext43"><option value="">Varsayılan</option><option value="cnc">.cnc</option></select></label>'+
   '<small>Yalnızca uzantı değişir. Kontrolcünün .cnc dosyalarını açabildiğini doğrula.</small></div>'+
   '<label id="named39" class="field" hidden>Boş program numarası<input id="program40" type="number" min="1" max="7999" step="1" required></label>'+
   '<label id="tnc40" class="field" hidden>TNC takım tablosu no<input id="tool40" type="number" min="1" max="999" step="1" required></label>'+isoFields()+(window.Library39?.panel()||'')
 }
 function mount(initial,refresh,read,openLibrary=false){
  const f=$('audForm'),sel=$('saved38'),post=$('auPost'),name=$('name38'),holder=$('auHolder')
  const fields38=qa('input',$('auLimits')),dims=qa('input',$('auDimensions'))
  const state=$('info38'),file=$('file38'),save=$('keep38'),del=$('remove38')
  const env=envelope(plan,camWork)
  if(env){
   const range=$('range38')
   const show=v=>v.toLocaleString('tr-TR',{maximumFractionDigits:6})
   range.textContent='Seçili yol · '+env.axes.map(([a,b],i)=>'XYZ'[i]+' '+show(a)+' … '+show(b)).join('   /   ')+' mm · Ø'+show(env.tool)+' mm · '+show(env.rpm)+' d/dk'
   range.hidden=false
  }
  const active=()=>f.isConnected&&$('modal').open
  const notice=(text,bad=false)=>{state.textContent=text;state.className=bad?'err':''}
  const hint='3 eksen · mm · G54. Sınırları ve takım çıkıntısını bağlamaya göre doğrula. Bağlama bölgeleri projede kalır.'
  const identity=row=>({id:row.id,revision:row.revision})
  let rows=[],templates=[]
  const current=()=>rows.find(r=>r.id===sel.value)
  function buttons(){
   const r=current()
   del.disabled=!r
   save.textContent=r?(name.value.trim()===r.profile.name?'Profili güncelle':'Yeni profil kaydet'):'Profili kaydet'
  }
  const library=window.Library39?.mount({env,fill,post,sel,fields38,notice,openLibrary,refresh})
  function update(){
   library?.update()
   const iso=post.value==='iso',linked=iso&&post.disabled
   post.querySelector('option[value="iso"]').textContent=linked?'MASSO Touch · .cnc':'Özel ISO'
   $('alt43').hidden=!alternate.includes(post.value)
   $('ext43').disabled=$('alt43').hidden
   $('ext43').options[0].textContent=(post.value==='mach3'?'.tap':'.nc')+' · Varsayılan'
   $('post38').textContent=linked?'MASSO · .cnc · G54 · CRLF · M30. Biçim bu modele bağlı. Değiştirmek için Modeli ayır seçeneğini kullan.':descriptions[post.value]||'Çıktı biçimini yeniden seç.'
   $('named39').hidden=!Object.hasOwn(named,post.value)
   $('program40').disabled=$('named39').hidden
   $('tnc40').hidden=post.value!==tnc
   $('tool40').disabled=$('tnc40').hidden
   $('iso38').hidden=!iso||linked
   for(const c of qa('input,select',$('iso38')))c.disabled=!iso||linked
   buttons()
  }
  function fill(v){
   name.value=v.name||''
   post.value=v.post??'generic'
   $('ext43').value=v.extension43||''
   $('program40').value=v.programNumber??''
   $('tool40').value=v.toolNumber??''
   holder.checked=!!v.holder
   for(const el of fields38)el.value=v[el.name]??''
   for(const el of dims)el.value=v.holder?.[el.name]??''
   for(const [k,val] of Object.entries(format))$('fm38-'+k).value=v.format?.[k]??val
   library?.restore(v)
   update();refresh()
   if(v.post==='iso'&&!v.format)notice('Özel biçim eksik. Ayarları doğrula ve yeniden uygula.',true)
  }
  function list(data,selected=''){
   if(!selected&&sel.value==='new')selected='new'
   rows=data.profiles
   templates=data.templates||[]
   sel.replaceChildren(new Option('Projedeki ayarlar',''),new Option('Yeni tezgâh…','new'),
     ...rows.map(r=>{
      const violations=excess(env,r.profile)
      return new Option(r.profile.name+' · '+profileLabel(r.profile)+(violations.length?' · Sınır dışı ('+violations.join(', ')+')':''),r.id)
     }))
   if(templates.length){
    const group=document.createElement('optgroup')
    group.label='Önceki sürümler · kopya olarak aç'
    templates.forEach(({version,profile},i)=>group.append(new Option(version+' · '+profile.name+' · '+options[profile.post],'prior'+i)))
    sel.append(group)
   }
   if(data.unavailable?.length)notice('Önceki sürüm profilleri okunamadı · '+data.unavailable.join(', '),true)
   sel.disabled=false;sel.value=selected||sel.value;buttons()
  }
  function readFormat(){
   const out={}
   for(const [k,d] of Object.entries(format)){
    const v=$('fm38-'+k).value
    out[k]=v===''?null:typeof d==='boolean'?v==='true':typeof d==='number'?Number(v):v
   }
   return out
  }
  function extras(){
   const output=alternate.includes(post.value)&&$('ext43').value==='cnc'?{extension43:'cnc'}:{}
   return {...library?.extra(),...output,...(name.value.trim()?{name:name.value.trim()}:{}),...(post.value==='iso'?{format:readFormat()}:{}),...(Object.hasOwn(named,post.value)?{programNumber:$('program40').valueAsNumber}:{}),...(post.value===tnc?{toolNumber:$('tool40').valueAsNumber}:{})}
  }
  async function run(work){
   if(f.inert)return
   f.inert=true
   try{await work()}catch(e){if(active())notice(errorText(e),true)}
   finally{f.inert=false}
  }
  async function store(exportOnly){
   if(!name.value.trim()){name.focus();return notice('Önce bu tezgâha bir ad ver.',true)}
   for(const el of [...fields38,post,$('program40'),$('tool40'),...dims,...qa('input,select',$('iso38')),...qa('input',$('num39'))])if(!el.disabled&&!el.reportValidity())return
   const p=portable(read(false))
   const r=current(),change=r&&r.profile.name===p.profile.name
   if(!exportOnly&&change&&!confirm('“'+r.profile.name+'” profilindeki ayarlar güncellensin mi? Mevcut projeler olduğu gibi kalır.'))return
   await run(async()=>{
    const data=await api('machines38',{action:exportOnly?'validate':'save',profile:p.profile,...(!exportOnly&&change?identity(r):{})})
    if(!active())return
    if(exportOnly){
     download(new Blob([JSON.stringify(portable(data.profile),null,2)],{type:'application/json'}),'_'+cleanName(data.profile.name)+'.tezgah.json')
     notice('Profil dosyası hazır. Bağlama bölgeleri dosyaya eklenmedi.')
    }else{
     name.value=data.profile.name;list(data,data.id)
     notice('Profil bu bilgisayara kaydedildi. Projeye geçirmek için Kaydet ve denetle’ye tıkla.')
    }
   })
  }
  sel.onchange=()=>{
   notice(hint)
   const old=/^prior([0-9]+)$/.exec(sel.value)
   if(old&&templates[Number(old[1])]){
    const {version,profile}=templates[Number(old[1])]
    fill(profile)
    return notice(version+' profilinin kopyası. Yeni bağlamayı ve tezgâh sınırlarını doğrula. Eski kayıt korunur.')
   }
   fill(current()?.profile||(sel.value==='new'?{post:'generic',gap:0}:initial))
  }
  post.onchange=()=>{update();refresh()}
  name.oninput=buttons
  save.onclick=()=>store(false)
  $('export38').onclick=()=>store(true)
  del.onclick=()=>{
   const r=current()
   if(!r||!confirm('“'+r.profile.name+'” kayıtlı profillerden silinsin mi? Projedeki ayarlar korunur.'))return
   run(async()=>{
    const data=await api('machines38',{action:'delete',...identity(r)})
    if(active()){list(data);fill(initial);notice('Profil silindi. Proje ayarları korundu.')}
   })
  }
  $('import38').onclick=()=>file.click()
  file.onchange=()=>{
   const source=file.files[0];file.value=''
   if(!source)return
   run(async()=>{
    if(source.size>16384)throw Error('Tezgâh profili 16 KB sınırını aşıyor.')
    let parsed
    try{parsed=JSON.parse(await source.text())}catch{throw Error('Tezgâh profili okunamadı. JSON dosyasını kontrol et.')}
    const data=await api('machines38',{action:'validate',profile:unpack(parsed)})
    if(active()){sel.value='new';fill(data.profile);notice('Profil yüklendi. G54 sınırlarını, tutucuyu ve proje bağlamalarını kontrol et.')}
   })
  }
  for(const el of fields38)if(extra.includes(el.name)){el.required=false;el.placeholder='İsteğe bağlı'}
  notice(hint)
  fill(initial)
  api('machines38',{action:'list'}).then(data=>{
   if(active())list(data)
  }).catch(e=>{if(active())notice(errorText(e),true)})
  return {extras}
 }
  return {options,props,header,panel,mount,portable,unpack,envelope,excess,profileLabel}
})()
