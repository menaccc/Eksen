/* Data-only part recipes. No code from a file is ever evaluated. */
window.Automation=(()=>{
'use strict'
let recording=null,steps=[],title='İşlem dizisi'
const badge=()=>{const b=$('macroBadge');if(b)b.hidden=!recording}
function capture(){
 if(recording){
  const old=recording,current=model()
  const part=m=>{const {features,operations,...base}=m;return base}
  const next=(k)=>{const a=old[k]||[],b=current[k]||[]
   if(!same(a,b.slice(0,a.length)))throw Error('Kayıt sırasında önceki unsurlar değiştirildi.')
   return b.slice(a.length)}
  if(!same(part(old),part(current)))throw Error('Ana gövde değişti. Kayıt için yalnız delik, cep ve eskiz işlemleri ekle.')
  const extra=[...next('features'),...next('operations')]
  if(!extra.length)throw Error('Henüz yeni unsur eklemedin.')
  steps=check(extra);recording=null;badge()
  return edit()
 }
 if(mode!=='design'||componentSession)return msg('Önce bağımsız bir parça aç.',true)
 recording=clone(model());badge();$('modal').close();command('design')
 msg('Delik, cep veya eskiz ekle. Bitirmek için üstteki Kaydı bitir düğmesine bas.',false,6000)
}
function check(array){
 if(!Array.isArray(array)||!array.length||array.length>64)throw Error('1–64 işlem seç.')
 return array.map(item=>{
  const row=clone(item)
  if(!row||typeof row!=='object'||Array.isArray(row))throw Error('İşlem okunamadı.')
  if(['hole','pocket'].includes(row.type)){
   if(['x','y',...(row.type==='hole'?['d']:['w','h','r']),...(!row.through?['depth']:[])].some(k=>!Number.isFinite(row[k])))throw Error('Unsur ölçüsü eksik.')
   return {type:row.type,x:row.x,y:row.y,...(row.type==='hole'?{d:row.d}:{w:row.w,h:row.h,r:row.r}),through:!!row.through,...(!row.through?{depth:row.depth}:{})}
  }
  if(!['extrude','revolve','loft','sweep'].includes(row.kind)||!['add','cut'].includes(row.mode))throw Error('Eskiz işlemi desteklenmiyor.')
  delete row.node;delete row.finishCount
  return row
 })
}
function applySteps(p,items){
 if(!items.length)return p
 const m=p.model
 if(m.components)throw Error('Makro yalnız parçada çalışır.')
 for(const row of check(items)){
  if(row.type){
   if(!m.stock)throw Error('Delik ve cep için plaka veya disk seç.')
   ;(m.features??=[]).push({...row,id:newId()})
  }else (m.operations??=[]).push({...row,finishCount:m.finishing?.length||0})
 }
 return p
}
function edit(){
 if(recording){
  modal('Makro kaydı',`<div class="m7"><p>Ana gövdeyi değiştirmeden eklediğin delik, cep ve eskizler kaydedilir.</p><div class="err"></div><div class="actions"><button id="discardRec">Kaydı bırak</button><button id="endRec" class="primary">Kaydı bitir</button></div></div>`)
  $('discardRec').onclick=()=>{recording=null;badge();$('modal').close()}
  $('endRec').onclick=()=>{try{capture()}catch(e){q('#modal .err').textContent=errorText(e)}}
  return
 }
 modal('Parça makrosu',`<section class="m7" id="recipe7">
 <div class="actions"><button id="startRec">${I('point')}Kaydetmeye başla</button><button id="readRec">Makro aç</button><input type="file" hidden accept=".ekmakro,.json"><button id="writeRec">Dosyaya yaz</button></div>
 <input id="recipeName" aria-label="Makro adı" maxlength="64" value="${esc(title)}">
 <div class="actions"><button id="newHole">+ Delik</button><button id="newPocket">+ Cep</button><button id="emptyRec">Temizle</button></div>
 <form><div id="recipeRows"></div><p>Ölçüler mm. Yüz eskizleri kaydedilen konuma uygulanır. Sonuç yeni sekmede açılır.</p><div class="err"></div>
 <div class="actions">${btn('close','close','Kapat')}<button id="previewRec" type="button">Önizle</button><button id="playRec" type="submit" class="primary">Çalıştır</button></div></form></section>`)
 const root=$('recipe7'),list=$('recipeRows'),note=q('.err',root),form=q('form',root),file=q('input[type=file]',root)
 let serial=0
 function paint(){
  list.innerHTML=steps.map((v,i)=>{
   const label=v.type==='hole'?'Delik':v.type==='pocket'?'Cep':v.kind+' · '+(v.mode==='cut'?'Kes':'Ekle')
   const dims=v.type?['x','y',...(v.type==='hole'?['d']:['w','h','r']),...(v.through?[]:['depth'])]:v.kind==='revolve'?['angle']:v.kind==='extrude'&&v.end!=='through'?['length']:[]
   return `<section data-item="${i}"><div class="actions"><b>${i+1} · ${esc(label)}</b>
    ${v.type?`<label><input type="checkbox" name="through" ${v.through?'checked':''}> Boydan boya</label>`:''}
    <button type="button" data-edit="up" title="Yukarı taşı" ${i?'':'disabled'}>↑</button><button type="button" data-edit="copy" title="Kopyala">${I('copy')}</button><button type="button" data-edit="del" title="Sil">${I('trash')}</button></div>
    <div class="fields">${fields(dims.map(k=>[k,({x:'X',y:'Y',d:'Çap',w:'En',h:'Boy',r:'R',angle:'Açı',length:'Uzunluk',depth:'Derinlik'})[k],v[k],k==='angle'?'°':'mm']))}</div></section>`
  }).join('')||'<p>Bir kayıt başlat veya listeye delik ve cep ekle.</p>'
  for(const id of ['playRec','previewRec','writeRec','emptyRec'])$(id).disabled=!steps.length
  note.textContent='';serial++
 }
 const add=v=>{if(steps.length>=64){note.textContent='64 işlem sınırı.';return}steps.push(v);paint();list.scrollTop=list.scrollHeight}
 $('recipeName').oninput=e=>{title=e.target.value.slice(0,64)}
 $('startRec').onclick=capture
 $('newHole').onclick=()=>add({type:'hole',x:0,y:0,d:6,through:true})
 $('newPocket').onclick=()=>add({type:'pocket',x:0,y:0,w:20,h:10,r:3,through:false,depth:3})
 $('emptyRec').onclick=()=>{steps=[];paint()}
 $('readRec').onclick=()=>file.click()
 file.onchange=async()=>{
  try{
   const f=file.files[0];if(!f||f.size>1024*1024)throw Error('Makro sınırı 1 MB.')
   const obj=JSON.parse(await f.text())
   if(obj.eksenMacro!==1||typeof obj.title!=='string')throw Error('Geçerli bir .ekmakro seç.')
   steps=check(obj.steps);$('recipeName').value=title=obj.title.slice(0,64);paint()
  }catch(e){note.textContent=errorText(e)}finally{file.value=''}
 }
 $('writeRec').onclick=()=>{try{if(form.reportValidity())download(new Blob([JSON.stringify({eksenMacro:1,title,steps:check(steps)},null,2)],{type:'application/json'}),'_islemler.ekmakro')}catch(e){note.textContent=errorText(e)}}
 list.oninput=e=>{
  const el=e.target,v=steps[+el.closest('[data-item]').dataset.item]
  serial++;note.textContent=''
  if(el.name==='through'){v.through=el.checked;v.depth??=3;paint()}
  else if(el.type==='number')v[el.name]=el.valueAsNumber
 }
 list.onclick=e=>{
  const b=e.target.closest('button');if(!b)return
  const i=+b.closest('[data-item]').dataset.item
  if(b.dataset.edit==='up'&&i){const v=steps[i];steps[i]=steps[i-1];steps[i-1]=v}
  if(b.dataset.edit==='copy')return add(clone(steps[i]))
  if(b.dataset.edit==='del')steps.splice(i,1)
  paint()
 }
 async function run(preview){
  if(!form.reportValidity())return
  const id=++serial
  try{
   const p=applySteps(clone(project),steps)
   const r=await api('mesh',{model:p.model})
   if(id!==serial||!root.isConnected||!$('modal').open)return
   const delta=r.mesh.volume-mesh.volume
   if(preview){note.textContent='Hacim değişimi '+nice(delta)+' mm³ · '+r.mesh.edges.length+' kenar';return}
   p.name=cleanName(title||'Makro sonucu');p.model=r.model
   $('modal').close();await Documents.newPart(p)
  }catch(e){if(root.isConnected&&$('modal').open)note.textContent=errorText(e);else msg(errorText(e),true)}
 }
 $('previewRec').onclick=()=>run(true)
 form.onsubmit=e=>{e.preventDefault();run(false)}
 paint()
}
const csv=s=>'"'+String(s).replace(/^[=+@\-\t\r]/,"'$&").replaceAll('"','""')+'"'
async function read(f){
 if(!stepName(f)&&f.size>32*1024*1024)throw Error('Dosya sınırı 32 MB.')
 const ext=f.name.split('.').pop().toLowerCase()
 if(ext==='eksen'){
  const p=JSON.parse((await f.text()).replace(/^\uFEFF/,''))
  if(![1,2,3,4,5,6,7,8].includes(p?.version)||!p?.model)throw Error('Geçersiz Eksen dosyası.')
  return p
 }
 if(!['step','stp','igs','iges','brep','stl'].includes(ext))throw Error('Dosya türü desteklenmiyor.')
 const r=await fetch(ext==='stp'?'step':ext==='igs'?'iges':ext,{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:f})
 if(!r.ok)throw Error((await r.json()).error||'Katı okunamadı.')
 if(!r.headers.get('content-type').includes('json')){await r.body?.cancel();throw Error('Yalnız önizleme açılabilir.')}
 const model=(await r.json()).model
 return {version:8,name:cleanName(f.name.replace(/\.[^.]+$/,'')),model}
}
function batch(){
 modal('Toplu işlem',`<form class="m7" id="batch7">
 <label class="field">Eksen, STEP, IGES, BREP veya STL · en fazla 20 dosya<input type="file" multiple required accept=".eksen,.step,.stp,.igs,.iges,.brep,.stl"></label>
 <div class="fields"><label class="field">Çıktı<select name="fmt"><option value="eksen">Eksen projesi</option><option value="step">STEP</option><option value="stl">STL</option><option value="fcstd">FCStd</option><option value="brep">BREP</option><option value="iges">IGES</option><option value="dxf">DXF · üst kontur</option></select></label>
 <label class="field">Revizyon<input type="text" name="rev" maxlength="32" placeholder="Değiştirme"></label>
 <label class="field full">Açıklama<input type="text" name="desc" maxlength="256" placeholder="Değiştirme"></label></div>
 <label><input type="checkbox" name="macro" ${steps.length?'':'disabled'}> Etkin makroyu uygula · ${steps.length?esc(title):'Kayıt yok'}</label>
 <p>Orijinaller korunur. ZIP içinde çıktılar, işlem özeti ve bileşen listesi bulunur. Belge özellikleri Eksen projesine yazılır.</p>
 <div class="report7" id="batchResult">Dosyaları seç.</div>
 <div class="actions">${btn('close','close','Kapat')}<button class="primary" type="submit">İşle ve ZIP indir</button></div></form>`)
 const f=$('batch7'),file=q('[type=file]',f),out=$('batchResult'),fmt=f.elements.fmt
 fmt.onchange=()=>{f.elements.rev.disabled=f.elements.desc.disabled=fmt.value!=='eksen'}
 f.onsubmit=async e=>{
  e.preventDefault()
  const input=Array.from(file.files)
  if(!input.length||input.length>20){out.textContent='1–20 dosya seç.';return}
  const set=values(f),output=[],log=[['Dosya','Sonuç','Adet','Hacim (mm³)','Alan (mm²)']],bom=[['Belge','Bileşen','Kimlik']]
  let bytes=0
  f.inert=true
  try{
   for(const [i,src] of input.entries()){
    if(!f.isConnected||!$('modal').open)return
    out.textContent=(i+1)+' / '+input.length+' · '+src.name
    try{
     const p=applySteps(await read(src),set.macro?steps:[])
     if(set.rev||set.desc){p.metadata={...Documents.properties(p).metadata};if(set.rev)p.metadata.revision=set.rev;if(set.desc)p.metadata.description=set.desc}
     const r=await api('mesh',{model:p.model})
     const ext=fmt.value==='fcstd'?'FCStd':fmt.value
     const name=String(i+1).padStart(2,'0')+'_'+cleanName(src.name.replace(/\.[^.]+$/,'')).replace(/[^\p{L}0-9._ -]/gu,'_')+'.'+ext
     if(set.macro)p.version=8
     const data=fmt.value==='eksen'?new TextEncoder().encode(JSON.stringify(p)):new Uint8Array(await (await api('export',{model:p.model,fmt:fmt.value},true)).arrayBuffer())
     if(bytes+data.length>120*1024*1024)throw Error('Toplam 120 MB çıktı sınırı.')
     bytes+=data.length;output.push([name,data])
     log.push([src.name,name,r.model.components?.length||1,r.mesh.volume.toFixed(4),r.mesh.area.toFixed(4)])
     for(const row of r.model.components||[])bom.push([src.name,row.name,row.id])
    }catch(e){log.push([src.name,errorText(e),'','',''])}
   }
   if(!f.isConnected||!$('modal').open)return
   out.textContent=output.length+' / '+input.length+' dosya oluşturuldu. '+log.slice(1).filter(row=>!row[2]).map(row=>row[0]+' · '+row[1]).join(' ')
   const report=rows=>'\uFEFF'+rows.map(row=>row.map(csv).join(';')).join('\r\n')
   output.push(['Ozet.csv',report(log)],['Bilesenler.csv',report(bom)])
   download(Documents.zip(output),'_toplu.zip')
  }catch(e){out.textContent=errorText(e)}finally{f.inert=false}
 }
}
return {edit,batch}
})()
