/* Native dimension study and bounded grid search. */
window.Studies=(()=>{
'use strict'
const goals={light:'En hafif',heavy:'En ağır',compact:'En küçük dış ölçü',area:'En az yüzey',target:'Hedef kütleye en yakın'}
const limits={minMass:'En az (g)',maxMass:'En çok (g)',maxSpan:'Dış ölçü ≤ (mm)',target:'Hedef (g)'}
const fmt=n=>n.toLocaleString('tr-TR',{maximumFractionDigits:4,useGrouping:false})
const label=x=>x.label+(x.unit?' ('+x.unit+')':'')
const empty=()=>({study:undefined})
function properties(p){
 const s=p?.study
 if(!s||!Array.isArray(s.columns)||!s.columns.length||s.columns.length>8||s.columns.some(k=>typeof k!=='string'||k.length>140)||new Set(s.columns).size!==s.columns.length)return empty()
 if(!Array.isArray(s.rows)||!s.rows.length||s.rows.length>36)return empty()
 const rows=[]
 for(const r of s.rows){
  if(!Array.isArray(r?.values)||r.values.length!==s.columns.length||r.values.some(v=>v!==null&&!Number.isFinite(v)))return empty()
  rows.push({name:cleanName(r.name),values:[...r.values]})
 }
 const study={columns:[...s.columns],rows,goal:typeof s.goal==='string'&&Object.hasOwn(goals,s.goal)?s.goal:'light'}
 for(const k of Object.keys(limits))study[k]=Number.isFinite(s[k])&&s[k]>0?s[k]:0
 return {study}
}
function monitor(){
 const foot=document.querySelector('#left .footblock'),s=project?.study
 document.getElementById('studyMonitor')?.remove()
 if(!foot||mode!=='design'||!mesh?.bounds||!s||!(s.minMass||s.maxMass||s.maxSpan))return
 const mass=mesh.volume*(project.density||7850)*1e-6
 const span=Math.max(...mesh.bounds[1].map((x,i)=>x-mesh.bounds[0][i]))
 const failed=mass<s.minMass-1e-7||s.maxMass&&mass>s.maxMass+1e-7||s.maxSpan&&span>s.maxSpan+1e-6
 const b=document.createElement('button')
 b.id='studyMonitor';b.dataset.do='studies';b.className=failed?'failed':''
 b.title='Tasarım tablosu · '+(failed?'Sınır aşıldı':'Sınırlar içinde')
 b.textContent=(failed?'Sınır dışı':'Uygun')+' · '+fmt(mass)+' g · '+fmt(span)+' mm'
 foot.append(b)
}
const decimal=v=>{v=v.trim().replace(',','.');if(!v)return null
 if(!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(v)||!Number.isFinite(+v))throw Error('Geçerli bir sayı gir.')
 return +v
}
function csvLine(line){
 const result=[]
 let cell='',quote=false
 for(let i=0;i<line.length;i++){
  const c=line[i]
  if(c==='"'){
   if(quote&&line[i+1]==='"'){i++;cell+='"'}
   else quote=!quote
  }else if(c===';'&&!quote){result.push(cell);cell=''}
  else cell+=c
 }
 if(quote)throw Error('CSV içinde kapanmamış tırnak var.')
 result.push(cell)
 return result
}
const safeCsv=v=>typeof v==='number'?String(v).replace('.',','):v==null?'':'"'+String(v).replace(/[\r\n]/g,' ').replace(/^\s*([=+@-])/,"'$1").replaceAll('"','""')+'"'
async function open(){
 if(waiting||mode!=='design'||componentSession)return msg('Tasarım tablosu için bağımsız bir parça aç.')
 if(draft||edgeTool||$('editor')?.dataset.changed)return showError('Önce düzenlemeyi bitir.')
 const payload={model:model(),density:project.density||7850}
 let fields
 try{busy(true);fields=(await api('studies',payload)).fields}
 catch(e){return msg(errorText(e),true,6000)}finally{busy(false)}
 const source=new Map(fields.map(f=>[f.id,f]))
 const old=properties(project).study,valid=old&&old.columns.every(k=>source.has(k))
 const columns=valid?old.columns:[fields[0].id]
 const rows=valid?old.rows:[{name:'Deneme 1',values:[null]}]
 let result,working=false
 const choice=(set,selected)=>Object.entries(set).map(([k,v])=>'<option value="'+k+'" '+(k===selected?'selected':'')+'>'+esc(v)+'</option>').join('')
 const b=(key,name,style='')=>'<button type="button" class="'+style+'" data-study="'+key+'">'+name+'</button>'
 const num=(name,value='',attrs='')=>'<input type="number" step="any" name="'+name+'" value="'+value+'" '+attrs+'>'
 modal('Tasarım tablosu','<form id="studyForm">'+
  '<div class="st-line"><select id="stCol" aria-label="Yeni sütun"></select>'+b('column','Sütun ekle')+b('add','Satır ekle')+'<span></span>'+b('read','CSV aç')+b('write','CSV indir')+'<input hidden type="file" id="stFile" accept=".csv,text/csv"></div>'+
  '<details id="stRange"><summary>Aralık tara</summary><div id="stSeries"></div></details>'+
  '<div class="st-line st-limits"><label>Hedef<select name="goal">'+choice(goals,old?.goal)+'</select></label>'+
  Object.entries(limits).map(([k,text])=>'<label>'+text+num(k,old?.[k]||'','min="0" max="10000000000000"')+'</label>').join('')+'</div>'+
  '<div class="st-scroll"><table><thead></thead><tbody></tbody></table></div>'+
  '<div class="detail">Boş hücre kaynaktaki değeri veya denklemi korur. Sınırı kapatmak için boş bırak. En iyi satır yalnızca bu tablodan seçilir.</div>'+
  '<div id="stStatus" role="status"></div><div class="st-line st-actions">'+b('save','Tabloyu sakla')+b('run','Hesapla','primary')+'<span></span>'+b('best','En iyiyi seç')+b('create','Seçilenleri varyant yap')+b('apply','Seçileni uygula','primary')+'</div></form>')
 const f=$('studyForm'),status=$('stStatus'),act=k=>q('[data-study="'+k+'"]',f)
 const feedback=(s,bad=false)=>{status.textContent=s;status.className=bad?'st-bad':''}
 const options=keys=>keys.map(k=>'<option value="'+esc(k)+'">'+esc(label(source.get(k)))+'</option>').join('')
 const selectRows=()=>qa('[data-pick]:checked',f).map(e=>Number(e.dataset.pick))
 function enabled(){
  const n=selectRows().length
  act('apply').disabled=!result||n!==1
  act('create').disabled=!result||!n
  act('best').disabled=result?.best==null
 }
 function summary(){
  qa('tbody tr',f).forEach((tr,i)=>{
   const r=result?.rows[i]
   const box=q('.st-result',tr)
   const state=r?.error||r?.failed?.join(', ')
   box.textContent=state||(!r?'—':result.best===i?'En iyi':'Uygun')
   box.title=state||(!r?'':r.size.map(fmt).join(' × ')+' mm')
   tr.className=state?'st-invalid':result?.best===i?'st-best':''
   for(const key of ['mass','volume','span','area'])q('[data-out="'+key+'"]',tr).textContent=r&&!r.error?fmt(r[key]):'—'
  })
  enabled()
 }
 const reset=()=>{result=null;feedback('');summary()}
 function table(){
  $('stCol').innerHTML=options([...source.keys()].filter(k=>!columns.includes(k)))
  act('column').disabled=columns.length>=8||!$('stCol').value
  act('add').disabled=rows.length>=36
  q('thead',f).innerHTML='<tr><th><input type="checkbox" title="Tümünü seç" id="stAll"></th><th>Varyant</th>'+
   columns.map((k,i)=>'<th>'+esc(label(source.get(k)))+(columns.length>1?'<button type="button" data-drop="'+i+'" title="Sütunu sil">×</button>':'')+'</th>').join('')+
   '<th>Kütle (g)</th><th>Hacim (cm³)</th><th>Dış (mm)</th><th>Alan (cm²)</th><th>Sonuç</th><th></th></tr>'
  q('tbody',f).innerHTML=rows.map((row,i)=>'<tr><td><input type="checkbox" data-pick="'+i+'" '+(i===0?'checked':'')+'></td><td><input type="text" value="'+esc(row.name)+'" maxlength="64" aria-label="Varyant adı"></td>'+
   row.values.map((x,j)=>{
    const item=source.get(columns[j])
    return '<td>'+(item.kind==='off'?'<select data-cell="'+j+'">'+choice({'':'Aynı',1:'Bastır',0:'Etkin'},x==null?'':String(x))+'</select>':
     '<input data-cell="'+j+'" type="number" step="any" aria-label="'+esc(item.label)+'" placeholder="'+esc(String(item.value))+'" value="'+(x??'')+'">')+'</td>'
   }).join('')+
   ['mass','volume','span','area'].map(k=>'<td data-out="'+k+'"></td>').join('')+
   '<td class="st-result"></td><td><button type="button" data-del="'+i+'" title="Satırı sil" '+(rows.length===1?'disabled':'')+'>×</button></td></tr>').join('')
  $('stSeries').innerHTML=[0,1].map((n)=>'<div class="st-line"><select aria-label="Tarama '+(n+1)+'">'+(n?'<option value="">İkinci değişken yok</option>':'')+options(columns.filter(k=>source.get(k).kind!=='off'))+'</select><label>İlk'+num('from'+n)+'</label><label>Son'+num('to'+n)+'</label><label>Adım'+num('step'+n,'1')+'</label></div>').join('')+b('generate','Aralıkla tabloyu yenile')
  for(const line of qa('#stSeries .st-line',f)){
   const sel=q('select',line),[a,z]=qa('input',line)
   sel.onchange=()=>{a.value=z.value=sel.value?source.get(sel.value).value:''}
   sel.onchange()
  }
  reset()
 }
 function collect(){
  for(const [i,tr] of qa('tbody tr',f).entries()){
   rows[i].name=cleanName(q('[type=text]',tr).value)
   rows[i].values=qa('[data-cell]',tr).map(e=>decimal(e.value))
  }
  const out={columns,rows,goal:f.elements.goal.value}
  for(const k of Object.keys(limits)){
   const field=f.elements[k]
   if(!field.reportValidity())throw Error('Sınırı kontrol et.')
   out[k]=decimal(field.value)||0
  }
  if(out.maxMass&&out.maxMass<out.minMass)throw Error('Alt sınır üst sınırı aşıyor.')
  return out
 }
 function series(){
  let list=[Array(columns.length).fill(null)]
  const picked=new Set()
  for(const row of qa('#stSeries .st-line',f)){
   const k=q('select',row).value
   if(!k)continue
   if(picked.has(k))throw Error('İkinci değişken farklı olmalı.')
   picked.add(k)
   const [a,z,d]=qa('input',row).map(n=>decimal(n.value))
   if(a==null||z==null||!d||(z-a)/d<0)throw Error('Başlangıç, son ve işaretli adımı kontrol et.')
   const count=1+Math.floor((z-a)/d+1e-9)
   if(count*list.length>36)throw Error('Toplam en çok 36 farklı satır üretilebilir.')
   list=list.flatMap(item=>Array.from({length:count},(_,i)=>{
    const r=[...item];r[columns.indexOf(k)]=Number((a+d*i).toPrecision(13));return r
   }))
  }
  if(!picked.size)throw Error('Taranacak bir sayısal sütun seç.')
  if(rows.length>1&&!confirm('Tablodaki satırlar yeni taramayla değiştirilsin mi?'))return
  rows.splice(0,rows.length,...list.map((values,i)=>({name:'Deneme '+(i+1),values})))
  table();$('stRange').open=false
 }
 function saveCSV(){
  const header=['Varyant',...columns,'#g','#cm3','#mm','#cm2','#sonuc']
  const file=[header,...rows.map((r,i)=>{
   const v=result?.rows[i]
   return [r.name,...r.values,v?.mass,v?.volume,v?.span,v?.area,v?.error||v?.failed?.join(', ')||(v?'Uygun':'')]
  })].map(row=>row.map(safeCsv).join(';')).join('\r\n')
  download(new Blob(['\uFEFF'+file],{type:'text/csv;charset=utf-8'}),'_tasarim.csv')
 }
 $('stFile').onchange=async e=>{
  try{
   const file=e.target.files[0];e.target.value=''
   if(!file)return
   if(file.size>262144)throw Error('CSV en fazla 256 KB olabilir.')
   const lines=(await file.text()).replace(/^\uFEFF/,'').trim().split(/\r?\n/).map(csvLine)
   const header=lines.shift(),end=header.indexOf('#g'),ids=header.slice(1,end===-1?undefined:end)
   if(header[0]!=='Varyant'||!ids.length||ids.length>8||ids.some(k=>!source.has(k))||new Set(ids).size!==ids.length)throw Error('Başlıkları kontrol et. Bu modelin CSV çıktısını şablon olarak kullan.')
   if(!lines.length||lines.length>36)throw Error('CSV için 1–36 satır seç.')
   const list=lines.map((line,i)=>{
    if(line.length<header.length&&line.length!==ids.length+1||line.length>header.length)throw Error((i+2)+'. satırda sütun sayısı hatalı.')
    return {name:cleanName(line[0]),values:ids.map((key,x)=>{
      const value=decimal(line[x+1])
      if(source.get(key).kind==='off'&&![null,0,1].includes(value))throw Error('Bastırma için 0 veya 1 gir.')
      return value
    })}
   })
   if(!f.isConnected||!confirm('Tablo CSV içeriğiyle değiştirilsin mi?'))return
   columns.splice(0,columns.length,...ids);rows.splice(0,rows.length,...list);table()
   feedback(rows.length+' satır alındı.')
  }catch(e){feedback(errorText(e),true)}
 }
 async function execute(task){
  if(waiting||working)return
  const study=collect()
  if(task==='column'){columns.push($('stCol').value);rows.forEach(r=>r.values.push(null));return table()}
  if(task==='add'){rows.push({name:'Deneme '+(rows.length+1),values:[...rows.at(-1).values]});return table()}
  if(task==='generate')return series()
  if(task==='write')return saveCSV()
  if(task==='read')return $('stFile').click()
  if(task==='save'){
   project.study=clone(study);dirty=true;nameBar();monitor();$('modal').close()
   return msg('Tablo projeye eklendi. Dosya için Ctrl+S.')
  }
  if(task==='best'){
   qa('[data-pick]',f).forEach((el,i)=>el.checked=i===result.best)
   $('stAll').checked=false;enabled();q('.st-best',f)?.scrollIntoView({block:'nearest'});return
  }
  const ids=selectRows(),run=task==='run'
  if(!run&&(!result||!ids.length||ids.some(i=>result.rows[i].error||result.rows[i].failed.length)))throw Error('Yalnız uygun satırları seç.')
  if(task==='create'){
   if(ids.length+(project.variants?.length||0)>19)throw Error('Etkin parçayla birlikte en çok 20 varyant saklanabilir.')
   const taken=new Set([project.variant||'Ana',...(project.variants||[]).map(p=>p.name)])
   for(const i of ids){if(taken.has(rows[i].name))throw Error('Varyant adı tekrarlanıyor. '+rows[i].name);taken.add(rows[i].name)}
  }
  try{
   working=true;f.inert=true;feedback('Katılar yeniden oluşturuluyor…');busy(true)
   const data=await api('studies',{...payload,...study,mode:run?'evaluate':'models',rows:(run?rows:ids.map(i=>rows[i])).map(r=>r.values)})
   if(!f.isConnected||!$('modal').open)return
   if(run){
    result=data;summary()
    const n=data.rows.filter(x=>!x.error&&!x.failed.length).length
    feedback(n+' / '+rows.length+' uygun'+(data.best!=null?' · En iyi satır '+rows[data.best].name:''),!n)
    return
   }
   const p=clone(project)
   p.study=clone(study)
   for(const [idx,r] of data.rows.entries()){
    if(r.error||r.failed.length)throw Error(r.error||r.failed.join(', '))
    const item=task==='create'?{...partCam(project,model()),name:rows[ids[idx]].name}:p
    item.model=r.model
    if(r.density!==payload.density){item.density=r.density;delete item.material}
    if(task==='create')(p.variants??=[]).push(item)
   }
   if(new Blob([JSON.stringify(p)]).size>32*1024*1024)throw Error('Proje 32 MB sınırını aşıyor.')
   busy(false)
   if(await apply(p,'stock',true,'edit',true)){
    dirty=true;nameBar();monitor();$('modal').close()
    msg(task==='create'?ids.length+' varyant eklendi. Gelişmiş → Varyantlar.':'Satır etkin parçaya uygulandı.')
   }
  }finally{working=false;busy(false);f.inert=false}
 }
 f.onsubmit=e=>e.preventDefault()
 f.oninput=e=>{
  if(e.target.closest('#stSeries')||e.target.type==='checkbox'||e.target.type==='file'||e.target.id==='stCol')return
  if(e.target.name==='goal')f.elements.target.closest('label').hidden=e.target.value!=='target'
  reset()
 }
 f.onchange=e=>{
  if(e.target.id==='stAll')qa('[data-pick]',f).forEach(box=>box.checked=e.target.checked)
  if(e.target.dataset.pick!=null)$('stAll').checked=selectRows().length===rows.length
  enabled()
 }
 f.onclick=e=>{
  const el=e.target.closest('button')
  if(!el||working)return
  try{
   if(el.dataset.del!=null){collect();rows.splice(+el.dataset.del,1);table()}
   else if(el.dataset.drop!=null){collect();const i=+el.dataset.drop;columns.splice(i,1);rows.forEach(r=>r.values.splice(i,1));table()}
   else if(el.dataset.study)execute(el.dataset.study).catch(e=>feedback(errorText(e),true))
  }catch(e){feedback(errorText(e),true)}
 }
 f.elements.target.closest('label').hidden=f.elements.goal.value!=='target'
 table()
 if(old&&!valid)feedback('Kaydedilen sütunlar modelde bulunamadı. Yeni sütunları seç.',true)
}
return {open,properties,monitor}
})()
