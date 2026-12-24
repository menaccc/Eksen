
'use strict'
window.Materials=(()=>{
 const MAX=80
 const clean=(s,n)=>typeof s==='string'?s.trim().replace(/[\u0000-\u001F]/g,' ').slice(0,n):''
 const valid=d=>Number.isFinite(d)&&d>=.001&&d<=1e6
 const key=s=>s.trim().toLocaleLowerCase('tr-TR')
 const stock=()=>media.map(([name,density],i)=>({name,density,group:i<4?'Metal':'Polimer',note:''}))
 function item(v){
  const name=clean(v?.name,64)
  return name&&valid(v?.density)?{name,density:v.density,group:clean(v.group,40),note:clean(v.note,200)}:undefined
 }
 function properties(p){
  const current=item(p?.material),set=new Map()
  if(Array.isArray(p?.materials))for(const raw of p.materials.slice(0,MAX)){
   const value=item(raw)
   if(value)set.set(key(value.name),value)
  }
  const massMode=['uniform','components'].includes(p?.massMode)?p.massMode:undefined
  return {material:current?.density===p?.density?current:undefined,materials:set.size?[...set.values()]:undefined,massMode}
 }
 function mixed(){
  const parts=model().components
  return !!parts&&(project.massMode==='components'||project.massMode!=='uniform'&&parts.some(c=>valid(c.density)))
 }
 function density(i,byPart=mixed(),fallback=project.density||7850){
  const d=byPart&&model().components?.[i]?.density
  return valid(d)?d:fallback
 }
 function centroid(data){
  const solids=data.massParts
  if(!solids?.length||!project||!mixed()||solids.length!==model().components.length)return data.centroid
  const sum=[0,0,0]
  let mass=0
  solids.forEach((s,i)=>{
   const m=s.volume*density(i,true)
   mass+=m
   for(let a=0;a<3;a++)sum[a]+=s.center[a]*m
  })
  return mass>0?sum.map(v=>v/mass):data.centroid
 }
 function assigned(c=project){
  if(!valid(c.density))c=project
  return properties(c).material||stock().find(x=>x.density===(c.density||7850))||
    {name:'Özel',density:c.density,group:'',note:''}
 }
 function weighted(out,byPart=mixed(),fallback=project.density||7850,previewIndex=-1){
  if(model().components&&model().components.length!==out.solids.length)throw Error('Bileşen ve katı sayısı uyuşmuyor.')
  const rows=out.solids.map((s,i)=>{
   const rho=previewIndex<0?density(i,byPart,fallback):previewIndex===i?fallback:density(i,true)
   return {...s,rho,mass:s.volume*rho*1e-9}
  })
  const sum=fn=>rows.reduce((a,s)=>a+fn(s),0)
  const mass=sum(s=>s.mass)
  const center=[0,1,2].map(i=>sum(s=>s.mass*s.center[i])/mass)
  const inertia=Array.from({length:3},()=>[0,0,0])
  for(const s of rows){
   const d=s.center.map((x,i)=>x-center[i]),r2=d.reduce((s,x)=>s+x*x,0)
   for(let i=0;i<3;i++)for(let j=0;j<3;j++)
    inertia[i][j]+=s.inertia[i][j]*s.rho*1e-9+s.mass*((i===j?r2:0)-d[i]*d[j])
  }
  return {mass,center,inertia,rows}
 }
 const fmt=(v,d=4)=>v.toLocaleString('tr-TR',{maximumFractionDigits:d})
 const persist=()=>{dirty=true;nameBar()}
 async function open(){
  let library=properties(project).materials||[]
  let original=assigned(),out
  const parts=model().components
  if(parts){
   try{busy(true);out=await api('properties',{model:model()})}
   catch(e){msg(errorText(e),true);return}
   finally{busy(false)}
  }
  const target=model().components?'Montaj':'Parça'
  const button=(k,t)=>`<button type="button" data-mat="${k}">${t}</button>`
  modal('Malzeme',`<form id="matEditor">
    <div class="matHead"><div><small>${target}</small><strong>${esc(project.name)}</strong></div><div><small>Hacim</small><strong>${fmt(mesh.volume/1000)} cm³</strong></div><div><small>Kütle</small><strong id="matMass"></strong></div></div>
    ${parts?'<label class="field">Atama hedefi<select name="destination"><option value="-1">Tüm montaj · tek yoğunluk</option>'+parts.map((c,i)=>'<option value="'+i+'">'+(i+1)+' · '+esc(c.name)+'</option>').join('')+'</select></label><div id="matPartial" class="detail"></div>':''}
    <label class="field">Malzeme seç<select name="preset"></select></label>
    <div class="fields">
     <label class="field">Malzeme adı<input type="text" name="title" maxlength="64" required></label>
     <label class="field">Yoğunluk<div class="num"><input type="number" min=".001" max="1000000" step="any" name="density" required><span>kg/m³</span></div></label>
     <label class="field">Grup<input type="text" name="group" maxlength="40"></label>
     <label class="field">Not<input type="text" name="note" maxlength="200"></label>
    </div>
    <div class="matLibrary"><b>Proje kütüphanesi</b>
     <div class="matRow">${button('new','Yeni')+button('add','Ekle')+button('update','Güncelle')+button('remove','Sil')}</div>
     <div class="matRow">${button('import','JSON al')+button('export','JSON indir')}<small id="matCount"></small></div>
     <input type="file" accept=".json,application/json" hidden id="matFile">
    </div>
    <div class="detail">${parts?'Bileşen ataması ayrı yoğunluk hesabını açar. Atama yapılmayan parçalarda montaj yoğunluğu kullanılır.':'Hazır yoğunluklar yaklaşıktır.'}</div>
    <div id="matStatus" role="status"></div>
    <div class="actions">${btn('close','close','Kapat')+confirmBtn(target==='Montaj'?'Montaja ata':'Parçaya ata')}</div>
   </form>`)
  const f=$('matEditor'),el=f.elements,pick=el.preset,b=k=>f.querySelector(`[data-mat="${k}"]`),status=$('matStatus')
  const info=(text,error=false)=>{status.textContent=text;status.className=error?'err':''}
  const index=()=>pick.value.startsWith('u')?+pick.value.slice(1):-1
  const destination=()=>parts?Number(el.destination.value):-1
  function update(){
   const d=el.density.valueAsNumber
   const i=destination()
   const mass=parts&&valid(d)?weighted(out,i>=0,d,i):null
   $('matMass').textContent=valid(d)?fmt(mass?mass.mass:mesh.volume*d*1e-9,6)+' kg':'—'
   if(parts){
    $('matPartial').textContent=i<0?'Tek yoğunluk önizlemesi':mass?'Bileşen kütlesi · '+fmt(mass.rows[i].mass,6)+' kg':''
    f.querySelector('button[type=submit]').textContent=i<0?'Montaja ata':'Bileşene ata'
   }
   b('remove').disabled=b('update').disabled=index()<0
   b('add').disabled=library.length>=MAX
   b('export').disabled=!library.length
   $('matCount').textContent=library.length+' / '+MAX
  }
  function fill(v){
   el.title.value=v?.name||''
   el.density.value=v?.density||''
   el.group.value=v?.group||''
   el.note.value=v?.note||''
   update()
  }
  function list(value){
   const options=(rows,prefix)=>rows.map((m,i)=>`<option value="${prefix}${i}">${esc(m.name)} · ${fmt(m.density)} kg/m³</option>`).join('')
   pick.innerHTML=`<option value="current">Mevcut · ${esc(original.name)}</option><optgroup label="Hazır">${options(stock(),'s')}</optgroup>`+
    (library.length?`<optgroup label="Proje kütüphanesi">${options(library,'u')}</optgroup>`:'')+'<option value="new">Yeni malzeme</option>'
   pick.value=value
   pick.onchange()
  }
  pick.onchange=()=>{
   info('')
   const id=pick.value
   fill(id==='current'?original:id==='new'?null:id[0]==='s'?stock()[+id.slice(1)]:library[index()])
  }
  if(parts){
   el.destination.onchange=()=>{
    original=assigned(parts[destination()]||project)
    list('current')
   }
   if(mixed())el.destination.value=String(Math.max(0,parts.findIndex(c=>c.id===selected)))
   el.destination.onchange()
  }else list('current')
  f.oninput=()=>{info('');update()}
  function read(){
   if(!f.reportValidity())return
   const raw=item({name:el.title.value,density:el.density.valueAsNumber,group:el.group.value,note:el.note.value})
   if(!raw)info('Malzeme adı ve geçerli bir yoğunluk girin.',true)
   return raw
  }
  function keep(i,message){
   project.materials=library.length?clone(library):undefined
   persist()
   list(i>=0?'u'+i:'current');info(message)
  }
  for(const action of ['add','update'])b(action).onclick=()=>{
   const raw=read()
   if(!raw)return
   const i=action==='add'?library.length:index()
   if(i<0||i>=MAX)return
   if(library.some((v,j)=>j!==i&&key(v.name)===key(raw.name)))return info('Bu ad zaten var. Kayıtlı malzemeyi seçip güncelleyin.',true)
   library[i]=raw
   keep(i,'Kütüphane güncellendi.')
  }
  b('new').onclick=()=>{list('new');el.title.focus()}
  b('remove').onclick=()=>{
   const i=index()
   if(i<0||!confirm(library[i].name+' proje kütüphanesinden silinsin mi?'))return
   library.splice(i,1);keep(-1,'Kütüphane kaydı silindi. Atanan malzeme korunuyor.')
  }
  b('export').onclick=()=>download(new Blob([JSON.stringify({version:1,materials:library},null,2)],{type:'application/json'}),'-malzemeler.json')
  const input=$('matFile')
  b('import').onclick=()=>input.click()
  input.onchange=async()=>{
   const file=input.files[0]
   if(!file)return
   try{
    if(file.size>300000)throw Error('Dosya 300 KB sınırını aşıyor.')
    const raw=JSON.parse((await file.text()).replace(/^\ufeff/,'')).materials
    if(!f.isConnected)return
    if(!Array.isArray(raw)||!raw.length||raw.length>MAX)throw Error('1–80 kayıt içeren malzeme listesi bekleniyor.')
    const merged=library.slice()
    for(const value of raw){
     const row=item(value)
     if(!row)throw Error('Geçersiz kayıt. Ad ve yoğunluk alanlarını kontrol edin.')
     let i=merged.findIndex(v=>key(v.name)===key(row.name))
     if(i>=0&&!same(row,merged[i]))throw Error(row.name+' adlı farklı bir kayıt var. Önce adını değiştirin.')
     if(i<0)merged.push(row)
    }
    if(merged.length>MAX)throw Error('Kütüphaneye en çok 80 malzeme eklenebilir.')
    const count=merged.length-library.length
    library=merged
    keep(library.length-1,count+' kayıt eklendi.')
   }catch(e){if(f.isConnected)info(e instanceof SyntaxError?'Geçersiz JSON dosyası.':errorText(e),true)}
   finally{input.value=''}
  }
  f.onsubmit=e=>{
   e.preventDefault()
   const raw=read()
   if(!raw)return
   const i=destination(),obj=i>=0?parts[i]:project
   obj.material=raw;obj.density=raw.density
   if(parts)project.massMode=i<0?'uniform':'components'
   persist();view.invalidate();$('modal').close();msg(raw.name+' · '+$('matMass').textContent)
  }
 }
 function connect(f){
  const sel=f.querySelector('#material'),rho=f.elements.density
  const rows=[assigned(),...(properties(project).materials||[])]
  const option=(m,i)=>`<option value="m${i}">${i?'':'Mevcut · '}${esc(m.name)}</option>`
  sel.insertAdjacentHTML('afterbegin',rows.map(option).join(''))
  sel.value='m0'
  const change=sel.onchange
  sel.onchange=e=>{
   const id=sel.value
   if(!id.startsWith('m'))return change(e)
   rho.value=rows[+id.slice(1)].density
   rho.dispatchEvent(new Event('input',{bubbles:true}))
   sel.value=id
  }
  const submit=f.onsubmit
  f.onsubmit=e=>{
   const raw=sel.value.startsWith('m')?rows[+sel.value.slice(1)]:stock().find(v=>v.density===+sel.value)
   project.material=raw?clone(raw):{name:'Özel',density:rho.valueAsNumber,group:'',note:''}
   submit(e);view.invalidate()
  }
  const link=document.createElement('button')
  link.type='button';link.id='matOpen';link.textContent='Malzeme kütüphanesi';link.onclick=open
  f.querySelector('.detail').after(link)
 }
 return {properties,open,connect,mixed,density,weighted,assigned,centroid}
})()

