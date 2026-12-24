/* Editable frame recipe. Generated assembly components remain standalone solids. */
window.FrameBuilder=(()=>{
'use strict'
const titles={rectTube:'Kutu profil',roundTube:'Boru',L:'L profil',U:'U profil',rect:'Dolu çubuk',round:'Dolu mil'}
const fmt=(v,d=3)=>v.toLocaleString('tr-TR',{useGrouping:false,maximumFractionDigits:d})
const n=(key,label,value)=>'<label>'+label+'<input type="number" step="any" required name="'+key+'" value="'+(Number.isFinite(value)?value:'')+'"></label>'
const t=(key,label,value)=>'<label>'+label+'<input type="text" maxlength="56" name="'+key+'" value="'+esc(value)+'"></label>'
function select(key,label,value,options){
 return '<label>'+label+'<select name="'+key+'">'+Object.entries(options).map(([k,v])=>'<option value="'+esc(k)+'" '+(k===value?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select></label>'
}
const button=(key,label)=>'<button type="button" data-frame="'+key+'">'+label+'</button>'
const row=(name,group,start,end,w=40,a=0,b=0)=>({name,group,start,end,w,h:w,type:'rectTube',t:2,angle:0,a,b,trimA:0,trimB:0,material:'Çelik',density:7850,plate:3,cap:'none'})
function preset(kind,W,D,H,w,joint){
 if(![W,D,w].every(x=>x>0)||w<=4||W<=2*w||D<=2*w||kind!=='ring'&&!(H>2*w))throw Error('Dış boyutlar profil genişliğinin iki katını aşmalı. Kesit genişliği 4 mm’den büyük olmalı.')
 const x=(W-w)/2,y=(D-w)/2,rows=[]
 function ring(z,group){
  const p=[[-x,-y,z],[x,-y,z],[x,y,z],[-x,y,z]]
  if(joint==='miter')p.forEach((a,i)=>rows.push(row(group+' '+(i+1),group,a,p[(i+1)%4],w,45,-45)))
  else for(const sign of [-1,1]){
   rows.push(row(group+(sign===1?' arka':' ön'),group,[-W/2,sign*y,z],[W/2,sign*y,z],w))
   rows.push(row(group+(sign===1?' sağ':' sol'),group,[sign*x,-y+w/2,z],[sign*x,y-w/2,z],w))
  }
 }
 ring(kind==='ring'?0:H-w/2,'Üst kuşak')
 if(kind==='box')ring(w/2,'Alt kuşak')
 if(kind!=='ring')for(const i of [-x,x])for(const j of [-y,y])rows.push(row('Dikme '+(rows.length%4+1),'Dikmeler',[i,j,kind==='box'?w:0],[i,j,H-w],w))
 return rows
}
function bridgeOffset(s,dir){
 const tangent=s.end.map((x,i)=>x-s.start[i]),L=Math.hypot(...tangent),v=tangent.map(x=>x/L)
 const dot=(a,b)=>a.reduce((n,d,i)=>n+d*b[i],0)
 if(Math.abs(dot(dir,v))>1e-6)return 0
 if(s.type.startsWith('round'))return s.d/2
 const q=Math.hypot(...v.slice(0,2))
 const x=q>1e-10?[-v[1]/q,v[0]/q,0]:[1,0,0],y=[-v[2]*x[1],v[2]*x[0],v[0]*x[1]-v[1]*x[0]]
 const a=s.angle*Math.PI/180,dx=dot(dir,x),dy=dot(dir,y)
 return +(Math.abs(dx*Math.cos(a)+dy*Math.sin(a))*s.w/2+Math.abs(dy*Math.cos(a)-dx*Math.sin(a))*s.h/2).toFixed(6)
}
function open(){
 if(componentSession||waiting)return
 const existing=model().frame
 const f=existing?clone(existing):{rows:preset('ring',800,500,600,40,'miter'),bar:6000,kerf:3}
 let index=0,result=null,timer,version=0,sort='no',grouped=false,dirty=false,alive=true
 modal('Profil şase · mm',`<form id="frameEditor">
 <div class="frTop">${select('template','Şablon','ring',{ring:'Çerçeve',legs:'Sehpa',box:'Kafes'})+n('outerX','Dış X',800)+n('outerY','Dış Y',500)+n('outerZ','Dış Z',600)+n('width','Kare kesit',40)+select('joint','Köşe','miter',{miter:'45° gönye',butt:'Alın'})+button('preset','Şablon kur')}</div>
 <div class="frMain"><section class="frPanel">
 <div class="frBar"><select id="frameRow" aria-label="Profil seç"></select>${button('add','Ekle')+button('copy','Kopyala')+button('delete','Sil')}</div>
 <div id="frInputs"></div>
 <details><summary>Profili aynala</summary><div class="frBar">${select('mirrorPlane','Düzlem','x',{x:'YZ',y:'XZ'})+n('mirrorOffset','Düzlem ofseti',0)+button('mirror','Simetri al')}</div></details>
 <details><summary>İki profil arasına eleman ekle</summary><div class="frBar"><select id="frameTarget" aria-label="İkinci profil"></select>${button('bridge','Orta noktaları bağla')}</div></details>
 </section><div class="frRight">
 <div class="frStage"><canvas id="frameView"></canvas><div class="frViewButtons">${button('iso','İzometrik')+button('top','Üst')+button('front','Ön')+button('fit','Sığdır')}</div></div>
 <div class="frListTop"><strong>Kesim listesi</strong><label><input type="checkbox" id="frGroup"> Eşleri grupla</label>
 <select id="frSort" aria-label="Sıralama"><option value="no">Numara</option><option value="length">Boy ↓</option><option value="group">Grup</option><option value="mass">Kütle ↓</option></select>
 ${button('csv','CSV indir')}</div>
 <div id="frList"></div>
 <div class="frStock">${n('bar','Çubuk boyu',f.bar)+n('kerf','Testere payı',f.kerf)}<div id="frTotals"></div>${button('cut','Çubuk planı')}</div>
 <div hidden id="frPlan"></div>
 </div></div>
 <div class="frFoot"><span id="frMsg" role="status"></span>${button('cancel','Vazgeç')}<button class="primary" type="submit" disabled>${existing?'Şaseyi güncelle':'Montaj oluştur'}</button></div>
 </form>`)
 const form=$('frameEditor'),inputs=$('frInputs'),picker=$('frameRow'),target=$('frameTarget'),label=$('frMsg'),list=$('frList'),plan=$('frPlan')
 const el=k=>form.elements.namedItem(k),action=k=>q('[data-frame="'+k+'"]',form)
 const read=k=>el(k).valueAsNumber,dialog=$('modal'),submit=q('[type=submit]',form),view=new CadView($('frameView'))
 dialog.addEventListener('close',()=>{alive=false;clearTimeout(timer);view.destroy()},{once:true})
 const say=(s,error=false)=>{label.textContent=s;label.classList.toggle('error',error)}
 const active=()=>f.rows[index],pick=i=>{index=i;editor();highlight()}
 function highlight(){view.highlight(result?.items.find(x=>x.source===index)?.id||null);for(const r of qa('tr[data-index]',list))r.classList.toggle('selected',+r.dataset.index===index)}
 view.onPick=id=>{const x=result?.items.find(v=>v.id===id);if(x)pick(x.source)}
 function editor(){
  const opts=f.rows.map((r,i)=>'<option value="'+i+'">'+(i+1)+' · '+esc(r.name)+'</option>')
  picker.innerHTML=opts.join('');picker.value=String(index)
  target.innerHTML=opts.filter((_,i)=>i!==index).join('')
  const across=f.rows.findIndex((s,i)=>i!==index&&s.start.every((_,j)=>Math.abs(s.end[j]-s.start[j]+active().end[j]-active().start[j])<1e-6))
  if(across>=0)target.value=String(across)
  action('bridge').disabled=target.disabled=!target.options.length
  action('delete').disabled=f.rows.length<2
  const r=active(),round=r.type.startsWith('round'),tube=r.type.endsWith('Tube')
  const xyz=k=>'<div class="frGrid g3">'+r[k].map((v,i)=>n(k+i,'XYZ'[i],v)).join('')+'</div>'
  inputs.innerHTML='<div class="frGrid">'+t('name','Ad',r.name)+t('group','Grup',r.group)+select('type','Kesit',r.type,titles)+n('angle','Döndürme °',r.angle)+'</div>'+
   '<div class="frGrid g3">'+(round?n('d','Dış çap',r.d??40):n('w','Genişlik',r.w??40)+n('h','Yükseklik',r.h??40))+(!['round','rect'].includes(r.type)?n('t','Et',r.t??2):'')+'</div>'+
   '<div class="frBar">'+button('group','Kesiti gruba uygula')+button('reverse','Uçları değiştir')+'</div>'+
   '<h3>Başlangıç A</h3>'+xyz('start')+'<h3>Bitiş B</h3>'+xyz('end')+
   '<div class="frGrid">'+n('trimA','A kırpma',r.trimA)+n('trimB','B kırpma',r.trimB)+n('a','A gönye °',r.a)+n('b','B gönye °',r.b)+'</div>'+
   '<small>Negatif kırpma uzatır. Gönye, kesitin yerel X yönünde ölçülür.</small>'+
   (tube?'<div class="frGrid">'+select('cap','Uç kapağı',r.cap,{none:'Yok',start:'A',end:'B',both:'İki uç'})+n('plate','Kapak kalınlığı',r.plate)+'</div>':'')+
   '<div class="frGrid">'+t('material','Malzeme',r.material)+n('density','Yoğunluk kg/m³',r.density)+'</div>'
 }
 function readRow(){
  const r=active()
  for(const input of qa('input,select',inputs)){
   const k=input.name,v=input.type==='number'?input.valueAsNumber:input.value
   if(/^(start|end)\d$/.test(k))r[k.slice(0,-1)][+k.at(-1)]=v
   else r[k]=v
  }
  if(!r.type.endsWith('Tube'))r.cap='none'
  picker.options[index].textContent=(index+1)+' · '+r.name
 }
 function clear(){
  result=null;submit.disabled=true;action('csv').disabled=true;action('cut').disabled=true
  list.replaceChildren();plan.replaceChildren();$('frTotals').textContent='';$('frameView').style.opacity='.42'
 }
 function schedule(delay=430){
  dirty=true;clearTimeout(timer);clear();const id=++version;say('Hesaplanıyor…')
  timer=setTimeout(async()=>{
   if(!alive||id!==version)return
   try{
    const r=await api('framebuilder',{frame:f})
    if(!alive||id!==version)return
    result=r;view.setModel(r.model);view.setMesh(r.mesh,true);$('frameView').style.opacity='1';table();highlight()
    submit.disabled=false;action('csv').disabled=false;action('cut').disabled=false
    const hits=r.mesh.clashes
    say(hits.length?hits.length+' çakışma · '+hits.slice(0,3).map(x=>x[0].slice(2)+' ve '+x[1].slice(2)).join(', '):'Çakışma yok · '+r.items.length+' parça · '+fmt(r.mass)+' kg',hits.length>0)
   }catch(e){if(alive&&id===version)say(errorText(e),true)}
  },delay)
 }
 function table(){
  if(!result)return
  const {items,groups,plan:p}=result
  const rows=(grouped?groups.map(g=>({...items[g[0]-1],count:g.length,ids:g.join(', ')})):items.map(x=>({...x,count:1,ids:x.no})))
  rows.sort((a,b)=>sort==='group'?a.group.localeCompare(b.group,'tr'):sort==='no'?a.no-b.no:b[sort]-a[sort])
  list.innerHTML='<table><thead><tr><th>No</th><th>Kesit</th><th>Adet</th><th>Boy</th><th>A°</th><th>B°</th><th>kg/ad.</th></tr></thead><tbody>'+
   rows.map(x=>'<tr data-index="'+x.source+'"><td>'+x.ids+'</td><td title="'+esc(x.group+' · '+x.name+' · '+x.material)+'">'+esc((x.plate?'Kapak · ':'')+x.section)+'</td><td>'+x.count+'</td><td>'+fmt(x.length)+'</td><td>'+fmt(x.a)+'</td><td>'+fmt(x.b)+'</td><td>'+fmt(x.mass)+'</td></tr>').join('')+'</tbody></table>'
  $('frTotals').textContent=p.tooLong.length?'Boyu aşan · '+p.tooLong.join(', '):p.bars.length+' çubuk · '+fmt(p.bars.reduce((s,x)=>s+x.free,0),1)+' mm kalan'
  plan.innerHTML='<small>Uzundan kısaya yerleştirme · kapaklar hariç · dik stok boyu, kesim başına tek testere payı</small>'+
   p.bars.map((b,i)=>'<div><b>'+(i+1)+'. '+esc(b.section+' · '+b.material)+'</b> '+b.items.map(j=>'#'+j+' ('+fmt(items[j-1].length)+')').join(' + ')+' · kalan '+fmt(b.free)+' mm</div>').join('')
  highlight()
 }
 function csv(){
  if(!result)return
  const rows=[['No','Grup','Ad','Kesit','Malzeme','Yoğunluk kg/m³','Boy mm','Eksen mm','A °','B °','Dönüş °','Kütle kg','X mm','Y mm','Z mm','Çubuk']]
  for(const item of result.items){
   const bar=result.plan.bars.findIndex(b=>b.items.includes(item.no))
   rows.push([item.no,item.group,item.name,item.section,item.material,item.density,item.length,item.center,item.a,item.b,item.roll,item.mass,...item.bounds,item.plate?'Kapak':bar<0?'Boyu aşıyor':bar+1])
  }
  const cell=v=>typeof v==='number'?fmt(v,6):'"'+String(v).replace(/^([\s]*[=+@-])/,"'$1").replaceAll('"','""')+'"'
  download(new Blob(['\uFEFF'+rows.map(line=>line.map(cell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'_kesim_listesi.csv')
 }
 picker.onchange=()=>pick(+picker.value)
 list.onclick=e=>{const tr=e.target.closest('tr[data-index]');if(tr)pick(+tr.dataset.index)}
 $('frGroup').onchange=e=>{grouped=e.target.checked;table()}
 $('frSort').onchange=e=>{sort=e.target.value;table()}
 inputs.oninput=e=>{readRow();if(e.target.name==='type'){editor();readRow()}schedule()}
 for(const k of ['bar','kerf'])el(k).oninput=()=>{f[k]=read(k);schedule()}
 form.onclick=e=>{
  const key=e.target.closest('[data-frame]')?.dataset.frame
  if(!key||waiting)return
  if(key==='cancel')return dialog.close()
  if(key==='csv')return csv()
  if(key==='cut'){plan.hidden=!plan.hidden;return}
  if(['iso','fit','front','top'].includes(key))return view.setView(key)
  const r=active(),i=f.rows.length
  if(key==='preset'){
   let rows
   try{rows=preset(el('template').value,read('outerX'),read('outerY'),read('outerZ'),read('width'),el('joint').value)}catch(e){return say(e.message,true)}
   if((dirty||existing)&&!confirm('Şablon, listedeki profillerin yerine geçsin mi?'))return
   f.rows=rows;index=0
  }else if(key==='group'){
   for(const x of f.rows)if(x.group===r.group){
    for(const k of ['type','w','h','t','d','angle','material','density'])x[k]=r[k]
    if(!x.type.endsWith('Tube'))x.cap='none'
   }
  }else if(key==='reverse'){
   if(r.type==='L'||r.type==='U')return say('Asimetrik kesitin yönünü uç koordinatlarıyla değiştir.',true)
   ;[r.start,r.end]=[r.end,r.start];[r.trimA,r.trimB]=[r.trimB,r.trimA]
   ;[r.a,r.b]=[r.b,r.a];r.angle=-r.angle
   if(r.start[0]===r.end[0]&&r.start[1]===r.end[1]){r.a=-r.a;r.b=-r.b}
   if(['start','end'].includes(r.cap))r.cap=r.cap==='start'?'end':'start'
  }else if(key==='delete'){f.rows.splice(index,1);index=Math.max(0,index-1)}
  else{
   const x=clone(r);x.name='Profil '+(i+1)
   if(key==='mirror'){
    if(x.type==='L')return say('L profil için ayna kullanılamaz.',true)
    const k=el('mirrorPlane').value==='x'?0:1,offset=read('mirrorOffset')
    if(!Number.isFinite(offset))return say('Düzlem ofsetini gir.',true)
    const vertical=x.start[0]===x.end[0]&&x.start[1]===x.end[1]
    for(const p of [x.start,x.end])p[k]=2*offset-p[k]
    x.a=-x.a;x.b=-x.b;x.angle=((vertical&&k===1?180:0)-x.angle)%360
   }
   if(key==='copy')for(const p of [x.start,x.end])p[2]+=1+(x.h||x.d||40)
   if(key==='add'||key==='bridge'){
    x.a=x.b=x.trimA=x.trimB=0;x.cap='none'
    const mid=m=>m.start.map((v,j)=>(v+m.end[j])/2)
    x.start=key==='bridge'?mid(r):r.end.slice()
    x.end=key==='bridge'?mid(f.rows[+target.value]):[x.start[0]+300,x.start[1],x.start[2]]
    if(key==='bridge'){
     const direction=x.end.map((v,j)=>v-x.start[j]),L=Math.hypot(...direction)
     if(!(L>0))return say('İki profilin orta noktası aynı.',true)
     const d=direction.map(v=>v/L)
     x.trimA=bridgeOffset(r,d);x.trimB=bridgeOffset(f.rows[+target.value],d)
    }
   }
   f.rows.push(x);index=i
  }
  editor();readRow();schedule(0)
 }
 form.onsubmit=async e=>{
  e.preventDefault()
  if(!result||waiting)return
  if(result.mesh.clashes.length)return say('Önce çakışan profilleri kırp veya taşı.',true)
  if(existing&&!confirm('Şase tarifinden montaj yeniden üretilecek. Bileşenlerdeki ayrı düzenlemeler ve ilişkiler sıfırlanacak. Devam edilsin mi?'))return
  if(!existing&&!canReplace())return
  const next=clone(result.model)
  next.components.forEach((c,i)=>{
   const v=result.items[i]
   c.density=v.density;c.material={name:v.material,density:v.density}
  })
  const p={version:8,name:existing?project.name:'Profil şase',model:next,massMode:'components',metadata:existing?project.metadata:undefined}
  try{
   if(await apply(p,'pf1',true,'edit',true)){dirty=true;nameBar();dialog.close()}
  }catch(err){say(errorText(err),true)}
 }
 editor();schedule(0);dirty=false
}
return {open}
})()
