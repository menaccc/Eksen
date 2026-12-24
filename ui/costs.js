/* FreeCAD-backed batch worksheet. No rates are assumed. */
window.Costs=(()=>{
'use strict'
const methods={mill:'Talaşlı imalat',sheet:'Sac levha',weld:'Kaynaklı imalat',mold:'Plastik enjeksiyon',cast:'Döküm',print:'3B baskı',assembly:'Montaj'}
const names={qty:'Adet',price:'Malzeme / kg',extra:'Ek malzeme (%)',markup:'Maliyete ek (%)',pad:'Yüz başına pay (mm)',cut:'Kesim / m',bend:'Büküm / adet',weldM:'Kaynak (m/parça)',weldRate:'Kaynak / m',grams:'Dilimleyici (g/parça)',cavities:'Kalıp göz sayısı',minutes:'Süre (dk/çevrim)',rate:'Tezgâh / saat',setup:'Hazırlık (dk/parti)',setupRate:'Hazırlık / saat',fixed:'Kalıp ve sabit gider / parti',kw:'Ortalama güç (kW)',tariff:'Elektrik / kWh',co2:'kg CO₂e / kWh',co2kg:'kg CO₂e / kg malzeme'}
const money=['TRY','EUR','USD']
const positive=v=>Number.isFinite(v)&&v>=0
function properties(p){
 const r=p?.costs
 if(!r||typeof r.method!=='string'||!Object.hasOwn(methods,r.method))return {costs:undefined}
 const c={method:r.method,auto:r.auto===true,currency:money.includes(r.currency)?r.currency:'TRY'}
 for(const k of Object.keys(names))if(positive(r[k]))c[k]=r[k]
 if(Array.isArray(r.extras))c.extras=r.extras.slice(0,12).filter(x=>typeof x?.name==='string'&&positive(x.value)).map(x=>({name:x.name.slice(0,60),value:x.value,basis:x.basis==='all'?'all':'one'}))
 if(Array.isArray(r.prices))c.prices=r.prices.slice(0,20).filter(x=>typeof x?.id==='string').map(x=>({id:x.id.slice(0,96),price:positive(x.price)?x.price:null}))
 return {costs:c}
}
const num=(n,d=3)=>n.toLocaleString('tr-TR',{maximumFractionDigits:d})
const options=(rows,item)=>Object.entries(rows).map(([k,v])=>'<option value="'+k+'" '+(k===item?'selected':'')+'>'+esc(v)+'</option>').join('')
const value=(k,n='',attr='')=>'<input type="number" min="0" step="any" name="'+k+'" value="'+n+'" '+attr+'>'
function open(){
 if(waiting||componentSession)return msg('Önce montaja dön.')
 if(mode==='cam')goDesign()
 const multi=mode==='assembly',m=model(),preset=properties(project).costs||{}
 const list=Object.fromEntries(Object.entries(methods).filter(([k])=>multi?['assembly','weld'].includes(k):k!=='assembly'&&(k!=='sheet'||m.sheet)))
 const method=list[preset.method]?preset.method:multi?'assembly':m.sheet?'sheet':'mill'
 const field=k=>'<label id="cost-'+k+'"><span>'+names[k]+'</span>'+value(k,preset[k]??(['qty','cavities'].includes(k)?1:''))+'</label>'
 const group=keys=>'<div class="cost-fields">'+keys.map(field).join('')+'</div>'
 const prices=multi?'<details><summary>Bileşen fiyatları / kg</summary><div class="cost-fields">'+components().map((c,i)=>'<label><span>'+esc(c.name)+' · '+num(Materials.density(i))+' kg/m³</span>'+value('part'+i,preset.prices?.find(r=>r.id===c.id)?.price??'','placeholder="Genel"')+'</label>').join('')+'</div></details>':''
 const cam=!multi&&project.jobs&&mesh.camModel
 modal('Üretim maliyeti','<form id="costForm"><div class="cost-body"><div class="cost-input">'+
  '<div class="cost-fields"><label>Yöntem<select name="method">'+options(list,method)+'</select></label><label>Para birimi<select name="currency">'+options(Object.fromEntries(money.map(k=>[k,k])),preset.currency)+'</select></label></div>'+
  group(['qty','price','extra','markup','pad','cut','bend','weldM','weldRate','grams','cavities'])+prices+
  '<h3>İşlem ve kurulum</h3>'+
  (cam?'<label class="cost-cam"><input type="checkbox" name="auto" '+(preset.auto?'checked':'')+'>CAM planı süresini ekle</label>':'')+
  group(['minutes','rate','setup','setupRate','fixed'])+
  '<details id="costExtra"><summary>Özel işlemler</summary><div id="costRows"></div><button type="button" id="costAdd">+ İşlem ekle</button></details>'+
  '<details id="costEnergy"><summary>Enerji ve emisyon</summary>'+group(['kw','tariff','co2','co2kg'])+'<small>Elektrik tezgâh bedeline dahilse tarife girme. Katsayılar olmadan emisyon tahmini yapılmaz.</small></details>'+
  '</div><aside id="costResult"></aside></div>'+
  '<div id="costError" role="alert"></div><div class="cost-bottom"><button type="submit" class="primary">Hesapla</button><button type="button" id="costSave">Projeye uygula</button><span></span><button type="button" id="costCSV">CSV indir</button><button type="button" id="costPDF">Yazdır / PDF</button></div></form>')
 const f=$('costForm'),el=f.elements,area=$('costResult'),error=$('costError')
 let rows,settings
 function reset(){
  rows=null;error.textContent=''
  area.innerHTML='<h3>'+esc(project.name)+'</h3><p>'+(!multi?'Yoğunluk '+num(project.density||7850)+' kg/m³. ':'')+'Birim fiyat ve süreleri gir. Boş bırakılan tutarlar sıfır kabul edilir.</p>'
  $('costSave').disabled=$('costCSV').disabled=$('costPDF').disabled=true
 }
 function methodChange(){
  const k=el.method.value
  for(const [key,m] of Object.entries({pad:'mill',cut:'sheet',bend:'sheet',weldM:'weld',weldRate:'weld',grams:'print',cavities:'mold'}))$('cost-'+key).hidden=m!==k
  if(cam)q('.cost-cam',f).hidden=k!=='mill'
  q('#cost-minutes span').textContent=k==='mill'&&el.auto?.checked?'Ek süre (dk/parça)':k==='mold'?'Süre (dk/çevrim)':'Süre (dk/parça)'
 }
 function extra(x={}){
  if($('costRows').children.length>=12)return
  const row=document.createElement('div')
  row.innerHTML='<input required type="text" maxlength="60" placeholder="İşlem adı" value="'+esc(x.name||'')+'"><select>'+options({one:'Parça',all:'Parti'},x.basis)+'</select>'+value('line',x.value??'','required')+'<button type="button" aria-label="Sil">×</button>'
  q('button',row).onclick=()=>{row.remove();reset()}
  $('costRows').append(row)
 }
 function show(r,s){
  const currency=s.currency,fmt=v=>v.toLocaleString('tr-TR',{minimumFractionDigits:2,maximumFractionDigits:2})+' '+currency
  const d=r.details
  rows=[['Parça',project.name],['İmalat',methods[s.method]],['Adet',r.qty],['Para birimi',currency]]
  const add=(name,value)=>rows.push([name,value])
  add('Net kütle (kg/adet)',num(r.netKg,6))
  if(d.stock)add(d.round?'Silindir Ø × boy (mm)':'Stok (mm)',(d.round?[d.stock[0],d.stock[2]]:d.stock).map(v=>num(v)).join(' × '))
  add('Malzeme (kg/parti)',num(r.kg,6))
  if(d.bends!=null)add('Kesim ve büküm / adet',num(d.cutM)+' m · '+d.bends+' büküm')
  if(d.camSeconds!=null)add('CAM (dk/adet)',num(d.camSeconds/60))
  if(s.method==='mold')add('Çevrim',r.cycles)
  add('Tezgâh (saat/parti)',num(r.hours,5))
  if(s.kw)add('Enerji (kWh/parti)',num(r.kwh))
  if(s.co2||s.co2kg)add('Kısmi emisyon (kg CO₂e/parti)',num(r.co2))
  const split=rows.length
  for(const [k,v] of [['Malzeme',r.material],['Tezgâh',r.machine],['Kurulum ve sabit gider',r.setup],['İşlem',r.operation],['Elektrik',r.tariff]])add(k,fmt(v))
  for(const item of r.extras)add(item.name,fmt(item.amount))
  add('Parti maliyeti',fmt(r.cost));add('Birim maliyet',fmt(r.unitCost));add('Birim teklif',fmt(r.unitQuote));add('Parti teklifi',fmt(r.quote))
  const summary=rows.map(([k,v],i)=>(i===split?'<h3>Parti maliyetleri</h3>':'')+kv(esc(k),esc(v))).join('')
  const details=(d.parts||[]).map(x=>kv(esc(x.name),num(x.kg,5)+' kg · '+fmt(x.amount))).join('')
  const note='Tahmini teklif, KDV hariç. Tutarlar girilen süre ve fiyatlara göre hesaplandı. Boş tutarlar sıfır sayıldı.'+(d.camSeconds!=null?' CAM süresi kurulum, ivmelenme ve takım değişimini içermez.':'')+(s.method==='sheet'?' Sacın brüt açınımı ve nominal kesim çevresi kullanıldı.':'')+(d.parts?' Montaj malzemesi parça kütlelerinden hesaplandı. Bileşen detayları ilave malzeme öncesidir.':'')+((s.co2||s.co2kg)?' Emisyon tahmini yalnızca girilen katsayıları kapsar.':'')
  area.innerHTML='<div class="cost-head"><div>Birim teklif<strong>'+fmt(r.unitQuote)+'</strong></div><div>Parti teklifi<strong>'+fmt(r.quote)+'</strong></div></div>'+summary+'<p>'+note+'</p>'+(details?'<h3>Bileşenler / adet</h3>'+details:'')+(d.warnings||[]).map(t=>'<p>'+esc(t)+'</p>').join('')
  rows.push(['Not',note])
  for(const item of d.parts||[])add(item.name,num(item.kg,5)+' kg · '+fmt(item.amount))
  for(const k of Object.keys(names))if(s[k])add(names[k],num(s[k],6))
  $('costSave').disabled=$('costCSV').disabled=$('costPDF').disabled=false
  area.scrollTop=0
 }
 for(const x of preset.extras||[])extra(x)
 if(preset.extras?.length)$('costExtra').open=true
 if(preset.kw||preset.tariff||preset.co2||preset.co2kg)$('costEnergy').open=true
 $('costAdd').onclick=()=>{extra();reset()}
 f.oninput=()=>{methodChange();reset()}
 f.onsubmit=async e=>{
  e.preventDefault();if(waiting)return
  const s={method:el.method.value,currency:el.currency.value,auto:el.method.value==='mill'&&!!el.auto?.checked}
  for(const k of Object.keys(names))if(!$('cost-'+k).hidden&&el[k].value!=='')s[k]=el[k].valueAsNumber
  if(multi)s.prices=components().map((c,i)=>({id:c.id,price:el['part'+i].value===''?null:el['part'+i].valueAsNumber}))
  s.extras=qa('#costRows>div',f).map(row=>({name:q('input',row).value.trim(),value:q('input[type=number]',row).valueAsNumber,basis:q('select',row).value}))
  try{
   reset();busy(true);f.inert=true
   const r=await api('costs',{model:m,costs:s,density:project.density||7850,densities:components().map((c,i)=>Materials.density(i)),jobs:s.auto?project.jobs:undefined})
   if(f.isConnected){settings=s;show(r,s)}
  }catch(e){error.textContent=errorText(e)}finally{busy(false);f.inert=false}
 }
 $('costSave').onclick=()=>{
  project.costs=clone(settings);dirty=true;nameBar();$('modal').close();msg('Maliyet ayarları eklendi. Dosya için Ctrl+S.')
 }
 $('costCSV').onclick=()=>{
  const cell=v=>'"'+String(v).replace(/^\s*([=+@-])/,"'$1").replaceAll('"','""')+'"'
  download(new Blob(['\uFEFF'+rows.map(row=>row.map(cell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'_teklif.csv')
 }
 $('costPDF').onclick=()=>{
  const report=document.createElement('section');report.id='costPrint';report.innerHTML=area.innerHTML
  const dialog=$('modal')
  const clear=()=>{
   report.remove()
   window.removeEventListener('afterprint',clear)
   dialog.removeEventListener('close',clear)
  }
  document.getElementById('costPrint')?.remove()
  document.body.append(report)
  window.addEventListener('afterprint',clear,{once:true})
  dialog.addEventListener('close',clear,{once:true})
  try{window.print()}catch(e){clear();error.textContent=errorText(e)}
 }
 methodChange();reset()
}
return {properties,open}
})()
