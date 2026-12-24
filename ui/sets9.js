window.Sets9=(()=>{
 'use strict'
 const norm=s=>s.trim().normalize('NFC').toLocaleLowerCase('tr-TR')
 const labels={vertex:'Köşe',node:'Unsur',part:'Bileşen',face:'Yüz',edge:'Kenar'}
 function properties(p){
  if(!Array.isArray(p?.selectionSets9))return {}
  const rows=[],names=new Set()
  for(const s of p.selectionSets9.slice(0,100)){
   if(!s||!Object.hasOwn(labels,s.kind)||typeof s.kind!=='string'||typeof s.name!=='string'||!s.name.trim()||s.name.length>64||names.has(norm(s.name))||!Array.isArray(s.keys)||!s.keys.length||s.keys.length>10000)continue
   if(s.keys.some(v=>typeof v!=='string'||!/^[a-f0-9]{64}$/.test(v)))continue
   names.add(norm(s.name))
   rows.push({kind:s.kind,name:s.name.trim(),keys:s.keys.slice()})
  }
  return rows.length?{selectionSets9:rows}:{}
 }
 async function hash(data){
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(data))
  return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')
 }
 function token(k,id,polys){
  if(k==='part')return 'part '+id
  if(k==='node'){
   if(id==='stock'||!id.startsWith('@'))return 'node '+id
   const raw=HistoryTools.at(model(),id)
   const {node,finishCount,...other}=raw
   return 'op '+JSON.stringify(other)
  }
  // Face and edge numbers can change after a recompute. Match geometry, never ordinal alone.
  const coords=p=>p.map(x=>Math.round(x*1e6)).join(',')
  return k+' '+polys.map(poly=>poly.map(coords).sort().join(';')).sort().join('|')
 }
 async function index(k){
  const pairs=k==='node'?['stock',...HistoryTools.order(model())].map(id=>[id,null]):k==='part'?components().map(c=>[c.id,null]):[...Area9.geometry(k)]
  const hashes=new Map(),ids=new Map()
  for(const [id,p] of pairs){
   const key=await hash(token(k,id,p))
   hashes.set(id,key)
   ids.set(key,ids.has(key)?null:id)
  }
  return {hashes,ids}
 }
 function commit(rows){
  if(same(project.selectionSets9||[],rows))return
  historyBack.push(clone(project));if(historyBack.length>60)historyBack.shift()
  historyNext=[];dirty=true
  if(rows.length)project.selectionSets9=rows
  else delete project.selectionSets9
  nameBar();syncDesktop()
 }
 function open(){
  if(HistoryTools.rolling())return msg('Önce geçmiş düzenlemesini bitir.')
  if(!Select9.safe())return msg('Önce açık işlemi tamamla.')
  const rows=clone(project.selectionSets9||[])
  const selection=Select9.items(),k=mode==='assembly'?'part':Select9.kind()
  let editing=-1
  modal('Seçim kümeleri','<form id="sets9"><div id="setEdit9"><input type="text" id="setName9" placeholder="Küme adı" maxlength="64" required><button class="primary" id="setSave9" type="submit">Kaydet</button></div><div role="alert" id="setError9" class="err"></div><div id="setRows9"></div></form>')
  const f=$('sets9'),input=$('setName9'),err=$('setError9'),modal9=$('modal')
  const live=()=>f.isConnected&&modal9.open
  $('setEdit9').hidden=!selection.length
  $('setRows9').innerHTML=rows.map((s,i)=>'<div><button type="button" title="Seçimi geri çağır" data-recall9="'+i+'">'+esc(s.name)+'</button><small>'+labels[s.kind]+' · '+s.keys.length+'</small><button type="button" data-rename9="'+i+'">Adı değiştir</button><button class="danger" type="button" data-delete9="'+i+'">Sil</button></div>').join('')||'Kayıtlı küme yok.'
  async function work(run){
   if(f.inert)return
   err.textContent='';f.inert=true
   try{await run()}catch(e){err.textContent=errorText(e)}finally{f.inert=false}
  }
  f.onclick=e=>{
   const b=e.target.closest('button')
   if(!b)return
   if(b.hasAttribute('data-rename9')){
    editing=+b.dataset.rename9
    $('setEdit9').hidden=false;input.value=rows[editing].name;input.select();err.textContent=''
   }
   if(b.hasAttribute('data-delete9')){
    rows.splice(+b.dataset.delete9,1);commit(rows);modal9.close()
   }
   if(b.hasAttribute('data-recall9'))work(async()=>{
    const s=rows[+b.dataset.recall9]
    if((mode==='assembly')!==(s.kind==='part'))throw Error('Küme farklı bir model türüne ait.')
    const {ids}=await index(s.kind),items=s.keys.map(key=>ids.get(key))
    if(!live())return
    const missing=items.filter(id=>id==null).length
    if(missing)throw Error(missing+' öğe değişmiş veya tekil olarak bulunamadı. Seçim korunuyor.')
    modal9.close()
    Select9.set(s.kind==='part'?'node':s.kind,items)
   })
  }
  f.onsubmit=e=>{
   e.preventDefault()
   work(async()=>{
    const name=input.value.trim()
    if(!name||rows.some((s,i)=>i!==editing&&norm(s.name)===norm(name)))throw Error('Benzersiz bir küme adı gir.')
    if(editing>=0)rows[editing].name=name
    else{
     if(!selection.length)throw Error('Önce seçim yap.')
     if(rows.length>=100||selection.length>10000)throw Error('En fazla 100 küme ve küme başına 10.000 öğe kaydet.')
     const {hashes,ids}=await index(k)
     if(!live())return
     const keys=selection.map(i=>hashes.get(i))
     if(keys.some(key=>ids.get(key)==null))throw Error('Seçimde ayırt edilemeyen öğeler var.')
     rows.push({name,kind:k,keys})
    }
    commit(rows);modal9.close()
   })
  }
  if(selection.length)input.focus()
 }
 return {open,properties}
})()
