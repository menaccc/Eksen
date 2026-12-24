;(()=>{
'use strict'
const norm=s=>s.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('ı','i')
const safe=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const keys=['Tümü','Var','Kısmi','Bekliyor']
const labels={fail:'Çalışmıyor',missing:'Eksik',note:'Not',ok:'Çalışıyor'}
const storeKey='eksen-trial-10'
function init(root,dialog,quick=false){
 const {sections,rows}=window.EksenList
 const recent=new Set(window.EksenList.changes||[])
 const byCode=new Map(rows.map(r=>[r[0],r]))
 byCode.set('GEN-000',['GEN-000','Genel','Genel notlar','—',''])
 const fmt=n=>n.toLocaleString('tr-TR')
 const find=s=>root.querySelector(s)
 const cache=rows.map(([code,group,name,state,note])=>norm([code,group,name,note,sections[code.slice(0,3)].title].join(' ')))
 let state='Tümü',current=[],items={},revision=0,ready=false,writing=false
 const load=async()=>dialog?api('trial10',{op:'read'}):JSON.parse(localStorage.getItem(storeKey)||'{"revision":0,"items":{}}')
 const valid=records=>{
  if(!records||Array.isArray(records)||typeof records!=='object')throw Error('Liste biçimi geçersiz.')
  for(const [k,v] of Object.entries(records)){
   if(!byCode.has(k)||!v||typeof v.state!=='string'||!Object.hasOwn(labels,v.state)||typeof v.note!=='string'||v.note.length>2000||v.note.includes('\u0000')||Object.keys(v).length!==2)throw Error('Geçersiz kayıt · '+k)
  }
  return records
 }
 const save=async next=>{
  if(!ready||writing)throw Error('Liste henüz hazır değil.')
  writing=true
  try{
   valid(next)
   if(dialog)revision=(await api('trial10',{op:'write',revision,items:next})).revision
   else{
    if((await load()).revision!==revision)throw Error('Liste başka pencerede değişti. Sayfayı yenile.')
    localStorage.setItem(storeKey,JSON.stringify({revision:revision+1,items:next}))
    revision++
   }
   items=next
  }finally{writing=false}
 }
 root.innerHTML='<div class="cat-top"><div><div class="cat-brand">EKSEN &nbsp; / &nbsp; 0.45 BETA</div><h1>İşlev listesi</h1></div><div class="cat-out"><button id="catGeneral">Genel not</button><button id="catImport">Liste al</button><input type="file" id="catInput" accept=".json" hidden><button id="catJSON">Yedekle</button><button id="catCSV">CSV indir</button><button id="catIssues">Sorunları indir</button>'+
 (dialog?'<button id="catX" aria-label="Kapat">✕</button>':'')+'</div></div>'+
 '<div class="cat-sub">35 bölüm · '+(dialog?'Notlar bu bilgisayarda saklanır.':'Notlar bu tarayıcıda saklanır. Uygulamaya taşımak için Yedekle ve Liste al düğmelerini kullan.')+' Yalnızca sorun yaşadığın işlevleri işaretleyebilirsin.</div>'+
 '<div class="cat-filter"><input type="search" id="catQuery" placeholder="İşlev veya kod ara" aria-label="İşlev ara"><select id="catGroup" aria-label="Bölüm"><option value="">Bütün bölümler</option>'+
 Object.entries(sections).map(([code,s])=>'<option value="'+code+'">'+code+' · '+safe(s.title)+'</option>').join('')+'</select></div>'+
 '<div class="cat-nav"><div id="catTabs"></div><select id="catFilter" aria-label="Deneme sonucu"><option value="">Tüm sonuçlar</option><option value="recent">Bu sürümde değişenler</option><option value="problem">Sorunlarım</option><option value="done">İşaretlediklerim</option><option value="new">Denemediklerim</option>'+Object.entries(labels).map(([v,l])=>'<option value="'+v+'">'+l+'</option>').join('')+'</select></div><div class="cat-info" role="status"></div><div class="cat-scroll"><table><thead><tr><th>Kod</th><th>İşlev</th><th>Durum</th><th>Eksen’de kullanım ve sınırlar</th><th>Denemem</th></tr></thead><tbody></tbody></table></div><div class="cat-links"></div>'
 if(dialog)find('#catX').onclick=()=>{root.close();root.remove()}
 const select=find('#catGroup'),field=find('#catQuery'),filter=find('#catFilter')
 const issues=()=>Object.keys(items).filter(k=>items[k].state!=='ok')
 const flash=t=>find('.cat-info').textContent=t
 function editor(code){
  if(!ready)return
  const [,,name,,help]=byCode.get(code),old=items[code]
  const box=document.createElement('dialog')
  box.className='cat-editor'
  box.innerHTML='<form><small>'+code+' · DENEME KAYDI</small><h2>'+safe(name)+'</h2><p>'+safe(help)+'</p><fieldset>'+Object.entries(labels).map(([key,label])=>'<label><input type="radio" name="result" value="'+key+'" '+(key===(old?.state||(code==='GEN-000'?'note':'fail'))?'checked':'')+'>'+label+'</label>').join('')+'</fieldset><label>Notun<textarea maxlength="2000" rows="5" placeholder="Ne yaptın, ne bekliyordun, ne oldu?"></textarea></label><output role="alert"></output><div>'+(old?'<button type="button" data-remove>Kaydı sil</button>':'')+'<button type="button" data-cancel>Vazgeç</button><button type="submit">Kaydet</button></div></form>'
  document.body.append(box)
  const form=box.querySelector('form'),area=form.querySelector('textarea')
  area.value=old?.note||''
  form.querySelector('[data-cancel]').onclick=()=>box.close()
  box.oncancel=e=>{if(writing)e.preventDefault()}
  box.onclose=()=>box.remove()
  const submit=async remove=>{
   const next={...items}
   if(remove)delete next[code]
   else next[code]={state:form.elements.result.value,note:area.value.trim()}
   form.inert=true
   try{
    await save(next)
    box.close();render(true)
    flash(code+(remove?' kaldırıldı.':' kaydedildi.')+' · '+issues().length+' sorun veya not')
   }catch(e){form.querySelector('output').textContent=e.message}
   finally{form.inert=false}
  }
  if(old)form.querySelector('[data-remove]').onclick=()=>{if(confirm('Bu deneme kaydı silinsin mi?'))submit(true)}
  form.onsubmit=e=>{e.preventDefault();submit(false)}
  area.onkeydown=e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();form.requestSubmit()}}
  box.showModal();area.focus()
 }
 const render=(keep=false)=>{
  const y=find('.cat-scroll').scrollTop
  const value=norm(field.value.trim()).split(/\s+/)
  const module=select.value
  const match=k=>{const item=items[k];switch(filter.value){
   case '':return true
   case 'recent':return recent.has(k)
   case 'problem':return item&&item.state!=='ok'
   case 'done':return !!item
   case 'new':return !item
   default:return item?.state===filter.value
  }}
  const filtered=rows.filter((r,i)=>(!module||r[0].startsWith(module))&&match(r[0])&&value.every(term=>cache[i].includes(term)||norm(items[r[0]]?.note||'').includes(term)))
  if(items['GEN-000']&&!module&&match('GEN-000')&&value.every(t=>norm('GEN-000 Genel notlar '+items['GEN-000'].note).includes(t)))filtered.unshift(byCode.get('GEN-000'))
  current=filtered.filter(r=>state===keys[0]||state===r[3])
  find('#catTabs').innerHTML=keys.map((k,i)=>'<button aria-pressed="'+(state===k)+'" data-tab="'+i+'">'+k+' <b>'+fmt(i?filtered.filter(r=>r[3]===k).length:filtered.length)+'</b></button>').join('')
  flash(fmt(current.length)+' kayıt · '+Object.keys(items).length+' işaretli · '+issues().length+' sorun veya not · Durum sütunu geliştirme kapsamını gösterir.')
  find('#catIssues').disabled=!issues().length
  find('tbody').innerHTML=current.map(([code,group,name,s,note])=>{
   const item=items[code]
   return '<tr><td><button class="cat-jump"  title="Bölümü aç" data-group="'+code.slice(0,3)+'">'+code+'</button>'+(recent.has(code)?'<small class="trial-new">0.26</small>':'')+'</td><td><small>'+safe(group)+'</small><strong>'+safe(name)+'</strong>'+(item?.note?'<small class="cat-note">'+safe(item.note)+'</small>':'')+'</td><td><span class="cat-tag tag'+keys.indexOf(s)+'">'+s+'</span></td><td>'+safe(note||'—')+'</td><td><button data-log="'+code+'" data-result="'+(item?.state||'')+'">'+(item?labels[item.state]:'İşaretle')+'</button></td></tr>'
  }).join('')||'<tr><td colspan="5">Sonuç bulunamadı.</td></tr>'
  find('.cat-scroll').scrollTop=keep?y:0
  find('.cat-links').innerHTML=module?'Kaynaklar &nbsp; '+sections[module].sources.map(([name,url])=>'<a href="'+safe(url)+'" target="_blank" rel="noopener noreferrer">'+safe(name)+'</a>').join(' · '):'Kaynakları görmek için bir bölüm seç.'
 }
 find('#catTabs').onclick=e=>{const b=e.target.closest('[data-tab]');if(b){state=keys[+b.dataset.tab];render()}}
 find('tbody').onclick=e=>{const b=e.target.closest('[data-group]');if(b){select.value=b.dataset.group;render()}else if(e.target.dataset.log)editor(e.target.dataset.log)}
 field.oninput=select.onchange=filter.onchange=()=>render()
 function downloadFile(data,name,type){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([data],{type}))
  a.download='Eksen_0.45_'+name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),15000)
 }
 function csv(list,name){
  const cells=[['Kod','Bölüm','Grup','İşlev','Durum','Kullanım ve sınırlar','Denemem','Notum'],...list.map(([c,...cols])=>[c,sections[c.slice(0,3)]?.title||'Genel',...cols,labels[items[c]?.state]||'',items[c]?.note||''])]
  const data=cells.map(row=>row.map(x=>'"'+(/^\s*[=+@-]/.test(x)?"'":'')+x.replaceAll('"','""')+'"').join(';')).join('\r\n')
  downloadFile('\uFEFF'+data,name,'text/csv;charset=utf-8')
 }
 find('#catCSV').onclick=()=>csv(current,'Islevler.csv')
 find('#catIssues').onclick=()=>csv(issues().sort().map(c=>byCode.get(c)),'Sorunlar.csv')
 find('#catGeneral').onclick=()=>editor('GEN-000')
 find('#catJSON').onclick=()=>downloadFile(JSON.stringify({format:'EksenTrial1',items},null,2),'Denemeler.json','application/json')
 find('#catImport').onclick=()=>find('#catInput').click()
 find('#catInput').onchange=async e=>{
  const file=e.target.files[0];e.target.value=''
  if(!file)return
  try{
   if(file.size>16000000)throw Error('Yedek çok büyük.')
   const data=JSON.parse(await file.text())
   if(data.format!=='EksenTrial1')throw Error('Eksen deneme yedeği seç.')
   const next=valid(data.items),n=Object.keys(next).filter(k=>items[k]).length
   if(n&&!confirm(n+' kayıt yenilenecek. Diğer notların korunacak. Devam edilsin mi?'))return
   await save({...items,...next});render();flash(Object.keys(next).length+' kayıt alındı.')
  }catch(e){flash(e.message)}
 }
 flash('Deneme kayıtları yükleniyor…')
 load().then(data=>{
  items=valid(data.items);revision=data.revision;ready=true;render()
  if(quick&&root.isConnected)editor('GEN-000')
 }).catch(e=>{render();flash('Notlar yüklenemedi · '+e.message)})
}
function open(quick=false){
 const dialog=document.createElement('dialog');dialog.className='catalog'
 document.body.append(dialog);init(dialog,true,quick===true)
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal()
 dialog.querySelector('input').focus()
}
window.Catalog={open}
const main=document.getElementById('standalone')
if(main)init(main,false)
})()
