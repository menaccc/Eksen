/* File viewer owns its canvas, event listeners and data. No editor state is borrowed. */
window.Files9=(()=>{
'use strict'
const ext=f=>f.name.toLowerCase().split('.').pop()
const kind=f=>({stp:'step',igs:'iges',brp:'brep',json:'eksen'})[ext(f)]||ext(f)
async function decode(f,settings=null,status){
 const k=kind(f),name=cleanName(f.name.replace(/\.[^.]+$/,''))
 if(!['step','iges','brep','stl','eksen','dxf'].includes(k))throw Error('Desteklenmeyen dosya biçimi.')
 const max=k==='eksen'?32:k==='dxf'?1:128
 if(!f.size)throw Error('Dosya boş.')
 if(k!=='step'&&f.size>max*1048576)throw Error('Dosya '+max+' MB sınırını aşıyor.')
 if(k==='dxf')return {profile:await api('dxf-profile',{source:await f.text(),unit:settings?.unit||'auto',center:settings?.center||false})}
 if(k==='eksen'){
  let p
  try{p=JSON.parse((await f.text()).replace(/^\uFEFF/,''))}catch{throw Error('Eksen dosyası okunamadı.')}
  if(![1,2,3,4,5,6,7,8].includes(p?.version)||!p.model)throw Error('Geçerli bir Eksen projesi seç.')
  const m=await api('mesh',{model:p.model})
  return {p,m}
 }
 const r=k==='step'?await Step45.request(f,{status}):await fetch(k,{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:f})
 if(!r.ok){let data;try{data=await r.json()}catch{}throw Error(data?.error||'Dosya açılamadı.')}
 if(r.headers.get('Content-Type')?.includes('application/octet-stream')){
  return {large:StepReader.decode(f,await r.arrayBuffer())}
 }
 const m=await r.json()
 if(m.model.exchange)m.model.exchange.label=name
 return {p:{version:8,name,model:m.model},m}
}
async function readonly(f){
 if(!f||waiting||componentSession||q('dialog[open]'))return
 const d=document.createElement('dialog')
 d.id='readonlyView9';d.setAttribute('aria-labelledby','ro9Name')
 d.innerHTML=`<h2><span>${I('lock')} Salt okunur</span><span id="ro9Name"></span><button id="ro9Close" title="Kapat" aria-label="Kapat">${I('close')}</button></h2>
 <div class="roBody"><section><canvas id="ro9Canvas"></canvas><div id="ro9Dxf" hidden></div>
 <div id="ro9Bar" hidden><select id="ro9View" aria-label="Görünüş">${Object.entries(views).map(([k,t])=>'<option value="'+k+'">'+t+'</option>').join('')}<option value="" disabled>Serbest</option></select>
 <button id="ro9Fit" disabled title="Ekrana sığdır (F)">${I('fit')}</button><button id="ro9Wire" title="Tel kafes" aria-pressed="false">${I('wire')}</button></div></section>
 <aside><div id="ro9Info"></div><div id="ro9Nodes"></div></aside></div>
 <footer><span role="status" id="ro9Status">Dosya okunuyor…</span><span role="alert" id="ro9Error"></span><button class="primary" id="ro9Copy" disabled>Kopyasını düzenle</button></footer>`
 const by=id=>d.querySelector('#ro9'+id)
 by('Name').textContent=f.name
 document.body.append(d);d.showModal()
 let v=null,pending=false
 const exit=()=>{if(!pending)d.close()}
 d.oncancel=e=>{if(pending)e.preventDefault()}
 d.onclose=()=>{v?.destroy();d.remove()}
 by('Close').onclick=exit
 d.onkeydown=e=>{
  if(e.ctrlKey||e.metaKey){if(['s','o','z','y','p','n'].includes(e.key.toLowerCase()))e.preventDefault();return}
  if(e.key.toLowerCase()==='f')v?.setView('fit')
 }
 const error=e=>{by('Status').textContent='';by('Error').textContent=errorText(e)}
 try{
  const {p,m,profile,large}=await decode(f,null,by('Status'))
  if(!d.open)return
  if(large){exit();StepReader.open(large);return}
  const dims=b=>b[1].map((n,i)=>nice(n-b[0][i])).join(' × ')+' mm'
  if(profile){
   by('Canvas').hidden=true;by('Dxf').hidden=false;by('Dxf').innerHTML=DxfProfile.preview(profile.model.base)
   by('Info').innerHTML='<h3>DXF profili</h3>'+kv('Boyut',dims(profile.bounds))+kv('İç kontur',profile.model.base.innerProfiles?.length||0)
   by('Status').textContent=profile.assumed?'Birim belirtilmemiş, mm alındı':'Kaynak birimi '+profile.unit
  }else{
   const {model,mesh}=m
   v=new CadView(by('Canvas'));v.grid=false;v.setModel(model);v.setMesh(mesh,true);v.setView('iso')
   by('View').value='iso';by('Bar').hidden=false;by('Fit').disabled=false
   by('View').onchange=()=>v.setView(by('View').value)
   v.onOrbit=()=>by('View').value=''
   by('Fit').onclick=()=>v.setView('fit')
   by('Wire').onclick=()=>{v.setWire(!v.wire);by('Wire').setAttribute('aria-pressed',String(v.wire))}
   const items=model.components||[...(model.features||[]),...(model.operations||[]),...(model.finishing||[])]
   const type=model.components?'Montaj':'Parça'
   by('Info').innerHTML='<h3>'+type+'</h3><p>'+esc(dims(mesh.bounds))+'</p>'+kv('Hacim',nice(mesh.volume/1000)+' cm³')+kv(model.components?'Bileşen':'İşlem',items.length)
   const props=Documents.properties(p).metadata
   if(props)for(const [k,t] of [['number','Parça kodu'],['revision','Revizyon'],['author','Hazırlayan'],['description','Açıklama']])if(props[k])by('Info').innerHTML+=kv(t,esc(props[k]))
   for(const [i,item] of items.entries()){
    const row=document.createElement(item.id?'button':'div')
    row.textContent=(i+1)+'. '+(item.node?.name||item.name||stepNames[item.kind]||stepNames[item.type]||item.type||item.kind||'Unsur')
    if(item.id)row.onclick=()=>{v.highlight(v.selected===item.id?null:item.id);for(const b of by('Nodes').children)b.classList.toggle('active',row===b&&!!v.selected)}
    by('Nodes').append(row)
   }
   by('Status').textContent=kind(f).toUpperCase()+' · '+(model.components?'Bileşenleri listeden seçebilirsin.':'Orta tuşla döndür, tekerlekle yakınlaştır.')
  }
  by('Copy').disabled=false
  by('Copy').onclick=async()=>{
   if(pending)return
   if(draft||edgeTool||$('editor')?.dataset.changed||$('mach')?.dataset.changed)return error(Error('Önce açık projedeki işlemi onayla veya iptal et.'))
   if(profile){exit();return DxfProfile.open(f,true)}
   pending=true;by('Copy').disabled=true
   try{
    const copy=clone(p),record=await Step45.capture(f)
    if(record)copy.links9=[record]
    copy.name=cleanName(String(copy.name||f.name).slice(0,55)+' kopya')
    if(await Documents.newPart(copy)){
     d.close()
     if(Step45.large(f))msg('Kopya açıldı.'+Step45.note(f),false,7500)
    }
   }catch(e){error(e)}
   finally{pending=false;by('Copy').disabled=false}
  }
 }catch(e){if(d.open)error(e)}
}
document.getElementById('readonlyFile9').onchange=e=>{const file=e.target.files[0];e.target.value='';readonly(file)}
return {readonly,decode,kind}
})()
