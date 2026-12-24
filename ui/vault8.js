window.Vault8=(()=>{
'use strict'
const keyring=new Map(),states={draft:'Taslak',review:'İncelemede',approved:'Onaylı'}
const fields8={base:'İlk eskiz',stock:'Gövde',exchange:'İçe aktarılan katı',member:'Profil',sheet:'Sac',features:'Delik / cep',operations:'Eskiz',finishing:'Son işlem',components:'Bileşen',groups:'Alt montaj',refs:'Referans',number:'Parça kodu',author:'Hazırlayan',revision:'Belge revizyonu',description:'Açıklama'}
const req=(op,data={})=>api('vault8',{...data,op})
const button=(a,t,c='')=>`<button type="button" data-v="${a}" class="${c}">${t}</button>`
const opts=(items,id)=>items.map(([key,t])=>`<option value="${esc(key)}" ${key===id?'selected':''}>${esc(t)}</option>`).join('')
const when=t=>new Date(t*1000).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'})
const row=(a,b)=>kv(esc(a),esc(b))
let current=0,choice=0
async function open(){
 if(componentSession)return
 modal('Proje kasası',`<div id="vault8"><header>
 <select id="vtShelf" aria-label="Kasa"></select>${button('create','+ Kasa')}
 <input type="search" aria-label="Ara" id="vtSearch" placeholder="Parça, kod, kişi, not ara">
 <select id="vtFilter" aria-label="Durum">${opts([['','Tümü'],...Object.entries(states),['locked','Kilitli'],['pending','Açık işler']],'')}</select>
 ${button('report','CSV')}${button('add','+ Açık projeyi ekle','primary')}</header>
 <section><aside><div id="vtStats"></div><div id="vtIndex"></div></aside>
 <article><div id="vtMain"></div></article></section>
 <footer><span id="vtMsg" role="status"></span>${btn('close','close','Kapat','secondary')}</footer></div>`)
 const root=$('vault8'),main=$('vtMain'),status=$('vtMsg'),shelf=$('vtShelf'),search=$('vtSearch'),filter=$('vtFilter')
 let items=[],stores=[],selectedRow,detail,seq,tab='card',viewer=null,serial=0,lock=false
 const dispose=()=>{viewer?.destroy();viewer=null}
 $('modal').addEventListener('close',()=>{dispose();serial++},{once:true})
 const say=(s='',bad=false)=>{status.textContent=s;status.classList.toggle('err',bad)}
 const usable=()=>root.isConnected&&$('modal').open
 const list=()=>items.filter(x=>x.vault===current)
 const selectedList=()=>list().filter(x=>[x.title,x.kind,x.rev,x.note,...Object.values(x.meta)].join(' ').toLocaleLowerCase('tr-TR').includes(search.value.trim().toLocaleLowerCase('tr-TR'))&&
  (!filter.value||(filter.value==='locked'?x.locked:filter.value==='pending'?x.pending:x.stage===filter.value)))
 const identity=()=>({id:choice,head:selectedRow?.head,token:keyring.get(choice)?.token})
 function index(){
  const all=list(),visible=selectedList()
  $('vtStats').innerHTML=`<b>${all.length} proje</b><span>${all.filter(x=>x.stage==='approved').length} onaylı</span><span>${all.reduce((n,x)=>n+x.pending,0)} açık iş</span>`
  $('vtIndex').innerHTML=visible.map(v=>button('item-'+v.id,`<b>${esc(v.title)}</b><span>${esc(v.kind)} · ${esc(v.rev)} ${v.locked?'· Kilitli':''}</span><small>${states[v.stage]} · ${when(v.edited)} ${v.pending?' · '+v.pending+' iş':''}</small>`,v.id===choice?'chosen':'')).join('')||'<p>Kayıt yok.</p>'
 }
 async function load(id=choice){
  const store=await req('list')
  if(!usable())return
  stores=store.vaults;items=store.items
  if(!stores.some(v=>v.id===current))current=stores[0]?.id||0
  shelf.innerHTML=opts(stores.map(v=>[v.id,v.name]),current)||'<option>Kasa yok</option>'
  q('[data-v=add]',root).disabled=!current
  await focus(id)
 }
 async function focus(id,version){
  const ticket=++serial;dispose()
  const v=selectedList()
  selectedRow=v.find(x=>x.id===id)||v[0];choice=selectedRow?.id||0;index()
  if(!choice){
   main.innerHTML=current?'<h3>Eşleşen proje yok</h3><p>Filtreyi temizle veya açık projeyi ekle.</p>':'<h3>Yerel revizyon arşivi</h3><p>Projeler bu bilgisayardaki kullanıcı klasöründe kalır. Her teslim yeni bir sürüm oluşturur. Eski kayıtlar korunur.</p>'+button('create','İlk kasayı oluştur','primary')
   return
  }
  seq=version||selectedRow.head
  const info=await req('detail',{id:choice,seq})
  if(ticket!==serial||!usable())return
  detail=info;draw()
 }
 function draw(){
  dispose()
  const it=selectedRow,s=detail.summary,h=detail.history,currentVersion=seq===it.head
  const mine=it.locked&&keyring.get(it.id)?.tab===Documents.tabId()
  const head=`<div class="vtHead"><div><h3>${esc(it.title)}</h3><small>${states[it.stage]} · ${it.locked?'Kilitli':'Serbest'} · ${s.kind}</small></div>
  <select id="vtSeq" aria-label="Sürüm">${opts(h.map(v=>[v.seq,v.seq+' · '+v.rev]),seq)}</select>
  ${button('copy','Kopya aç')}${button('download','İndir')}
  ${mine?button('checkin','Teslim et','primary'):!it.locked&&currentVersion&&it.stage==='draft'?button('checkout','Teslim al','primary'):''}
  ${it.locked?button('cancel','Kilidi kaldır'):''}</div>`
  const nav=Object.entries({card:'Bilgiler',history:'Sürümler',bom:'Parçalar',work:'İşler',events:'Geçmiş'}).map(([k,name])=>button('tab-'+k,name,tab===k?'chosen':'')).join('')
  let content=''
  if(tab==='card'){
   const record=h.find(v=>v.seq===seq)
   content=`<div class="vtSplit"><div id="vtPreview">${button('preview','3B önizle')}</div><div><h4>Belge kartı</h4>
   ${row('Kutu · mm',s.size.map(nice).join(' × '))}${row('Hacim',nice(s.volume/1000)+' cm³')}${row('Kayıt',when(record.edited))}
   ${Object.entries(s.metadata).filter(([k,v])=>v).map(([k,v])=>row(fields8[k],v)).join('')}
   ${row('Kayıt notu',record.note||'—')}${row('Dosya',nice(record.size/1024)+' KB')}</div></div>
   <div class="vtActions">${!currentVersion?'Geçmiş sürüm · Salt okunur':it.locked?(mine?'Açık sekmede düzenleniyor.':'Düzenleme için ayrıldı. Teslimi ilgili sekmede yap.'):it.stage==='draft'?button('stage-review','İncelemeye al'):button('stage-draft','Taslağa dön')+(it.stage==='review'?button('stage-approved','Onayla','primary'):'')}</div>`
  }else if(tab==='history'){
   content=h.map(x=>`<div class="vtLine">${button('seq-'+x.seq,'Sürüm '+x.seq,x.seq===seq?'chosen':'')}<b>${esc(x.rev)}</b><span>${esc(x.note)}</span><small>${when(x.edited)}</small></div>`).join('')
   if(h.length>1)content+=`<div class="vtActions"><select id="vtA" aria-label="Önce">${opts(h.map(x=>[x.seq,x.rev]),h[1].seq)}</select> → <select id="vtB" aria-label="Sonra">${opts(h.map(x=>[x.seq,x.rev]),h[0].seq)}</select>${button('compare','Karşılaştır','primary')}</div><div id="vtDiff"></div>`
  }else if(tab==='bom'){
   const groups=new Map()
   for(const x of s.bom){if(!groups.has(x.hash))groups.set(x.hash,[]);groups.get(x.hash).push(x)}
   content='<h4>Gömülü bileşenler</h4>'+([...groups.values()].map(g=>row(g.map(x=>x.name).join(' · '),g.length+' adet')).join('')||'Tek parça')+
    '<h4>Kullanıldığı montajlar</h4><p>Bu kasadaki güncel montajlarla model verileri karşılaştırılır.</p>'+
    (detail.uses.map(x=>button('item-'+x.id,esc(x.title)+' · '+x.count+' adet')).join(' ')||'Aynı model bulunamadı.')
  }else if(tab==='events'){
   content=detail.events.map(v=>row(when(v.edited)+' · v'+v.seq+' '+v.action,v.info)).join('')
  }else{
   content=`<div class="vtActions"><select id="vtKind"><option>Görev</option><option>Sorun</option><option>Değişiklik</option></select><input id="vtText" maxlength="320" placeholder="Güncel sürüme iş ekle">${button('task','Ekle','primary')}</div>`+
    detail.tasks.map(v=>`<div class="vtLine"><small>v${v.seq} · ${esc(v.kind)}</small><span>${esc(v.text)}</span>${v.done?'Kapandı':button('done-'+v.id,'Sonuçlandır')}</div>`).join('')
  }
  main.innerHTML=head+'<nav>'+nav+'</nav><div class="vtBody">'+content+'</div>'
  $('vtSeq').onchange=e=>run(()=>focus(choice,Number(e.target.value)))
 }
 function enter(kind){
  serial++;dispose()
  const create=kind==='create',add=kind==='add'
  main.innerHTML=`<form id="vtForm"><h3>${create?'Kasa oluştur':add?'Açık projeyi ekle':'Yeni sürüm teslim et'}</h3>
   ${create||add?`<label>${create?'Kasa adı':'Proje adı'}<input name="title" maxlength="80" required value="${create?'':esc(project.name)}"></label>`:''}
   ${!create?`<p>Açık belge · ${esc(project.name)}</p><label>Revizyon<input name="rev" maxlength="32" required value="${add?'A':('R'+(selectedRow.head+1))}"></label><label>Not<input name="note" maxlength="320"></label>`:''}
   <div class="vtActions">${button('return','Vazgeç')}<button class="primary" type="submit">Kaydet</button></div></form>`
  const form=$('vtForm')
  q('input',form).focus()
  form.onsubmit=e=>{
   e.preventDefault()
   run(async()=>{
    const v=values(form)
    const r=create?await req('create',{name:v.title}):await req(kind,{...identity(),vault:current,project,...v})
    if(create)current=r.id
    else keyring.delete(r.id)
    search.value=filter.value='';tab='card'
    await load(create?0:r.id)
    say(create?'Kasa oluşturuldu.':'Sürüm kaydedildi.')
   })
  }
 }
 async function act(k){
  if(['create','add','checkin'].includes(k))return enter(k)
  if(k==='return')return focus(choice)
  if(k.startsWith('item-')){tab='card';return focus(+k.slice(5))}
  if(k.startsWith('seq-'))return focus(choice,+k.slice(4))
  if(k.startsWith('tab-')){tab=k.slice(4);return draw()}
  if(k==='report'){
   const csv=x=>'"'+String(x).replace(/^[=+@\-\r\t]/,"'$&").replaceAll('"','""')+'"'
   const data=[['Proje','Tür','Revizyon','Durum','Kilit','Açık işler','Bileşen','Son kayıt','Hacim mm³'],...selectedList().map(v=>[v.title,v.kind,v.rev,states[v.stage],v.locked,v.pending,v.parts,when(v.edited),v.volume])]
   return download(new Blob(['\uFEFF'+data.map(r=>r.map(csv).join(';')).join('\r\n')],{type:'text/csv'}),'_kasa.csv')
  }
  if(k==='compare'){
   const out=await req('compare',{id:choice,a:+$('vtA').value,b:+$('vtB').value})
   $('vtDiff').innerHTML=row('Hacim farkı',nice(out.volume)+' mm³')+row('Boyut farkı · mm',out.size.map(nice).join(' / '))+
    [['Unsurlar',out.features],['Belge',out.metadata],['Bileşenler',out.bom]].map(([title,delta])=>'<h4>'+title+'</h4>'+(Object.entries(delta).map(([key,v])=>{const [a,b]=key.split('/');return row((Object.hasOwn(fields8,a)?fields8[a]:a)+(b?' '+b:''),v)}).join('')||'Değişmedi')).join('')
   $('vtDiff').scrollIntoView({block:'nearest'});return
  }
  if(k==='preview'||k==='copy'||k==='download'||k==='checkout'){
   const target=choice,head=seq
   const {project:p,token}=await req(k==='checkout'?'checkout':'get',{id:target,seq:head})
   if(k==='preview'){
    const r=await api('mesh',{model:p.model})
    if(!usable())return
    const host=$('vtPreview');host.innerHTML='<canvas aria-label="Model önizleme"></canvas>'
    dispose();viewer=new CadView(q('canvas',host));viewer.grid=false;viewer.setModel(r.model);viewer.setMesh(r.mesh,true);return
   }
   if(k==='download')return download(new Blob([JSON.stringify(p)],{type:'application/json'}),'_'+cleanName(selectedRow.title)+'_v'+seq+'.eksen')
   let created=false
   try{
    if(usable())created=await Documents.newPart(p)
    if(!created)return
    if(token)keyring.set(target,{token,tab:Documents.tabId()})
    $('modal').close()
    if(token)msg('Teslim alındı. Düzenledikten sonra Proje kasası → Teslim et.')
   }finally{
    if(token&&!created)await req('cancel',{id:target,head,token})
   }
   return
  }
  if(k==='cancel'){
   if(!confirm('Düzenleme kilidi kaldırılacak. Açık sekme ve kayıtlı sürümler korunacak.'))return
   await req('cancel',{...identity(),recover:true});keyring.delete(choice)
  }else if(k.startsWith('stage-'))await req('stage',{...identity(),stage:k.slice(6)})
  else if(k==='task')await req('task',{...identity(),kind:$('vtKind').value,text:$('vtText').value})
  else if(k.startsWith('done-'))await req('done',{...identity(),task:+k.slice(5)})
  await load()
 }
 async function run(task){
  if(lock)return
  lock=true;root.inert=true;say('İşleniyor…')
  try{await task();if(status.textContent==='İşleniyor…')say('Yerel kayıt · Tek kullanıcı')}
  catch(e){say(errorText(e),true)}
  finally{root.inert=false;lock=false}
 }
 root.onclick=e=>{const b=e.target.closest('[data-v]');if(b)run(()=>act(b.dataset.v))}
 shelf.onchange=()=>{current=+shelf.value;filter.value=search.value='';tab='card';run(()=>focus(0))}
 const change=()=>{index();focus(choice).catch(e=>say(errorText(e),true))}
 search.oninput=change;filter.onchange=change
 await run(()=>load())
}
return {open}
})()
