window.System9=(()=>{
'use strict'
const defaults={start:'sketch',w:120,h:80,t:12,d:100,style:'edges',grid:true,shadow:true,scene:'white',zoom:1,reverse:false,precision:2,view:'iso',template:'A3',projection:'1',notice:3300}
let value={...defaults}
async function load(){
 try{value=(await api('settings9',{op:'get'})).system;return true}
 catch{value={...defaults};return false}
}
function blank(disc=false){
 return {name:disc?'Yeni disk':'Yeni plaka',model:{stock:{type:disc?'disc':'rect',w:disc?value.d:value.w,h:disc?value.d:value.h,t:value.t,r:0},features:[]},cam:{...baseCam,op:'profile'}}
}
function edit(){
 const menu=(k,label,map)=>'<label>'+label+'<select name="'+k+'">'+Object.entries(map).map(([v,t])=>'<option value="'+v+'">'+t+'</option>').join('')+'</select></label>'
 const num=(k,label,min=1,max=2000,step='any')=>'<label>'+label+'<input name="'+k+'" type="number" min="'+min+'" max="'+max+'" step="'+step+'" required></label>'
 const check=(k,label)=>'<label class="ck9"><input type="checkbox" name="'+k+'">'+label+'</label>'
 modal('Sistem seçenekleri',`<form id="system9"><div class="sysGrid9"><fieldset><legend>Başlangıç</legend>
 ${menu('start','İlk ekran',{sketch:'Yeni parça · Eskiz',sample:'Yatak plakası',plate:'Yeni plaka',disc:'Yeni disk',empty:'Boş çalışma alanı'})}
 ${num('notice','Bildirim süresi · ms',1000,10000,1)}${num('precision','İmleç ondalık basamağı',0,6,1)}</fieldset>
 <fieldset><legend>Yeni parça · mm</legend><div>${num('w','Genişlik')}${num('h','Yükseklik')}${num('t','Kalınlık')}${num('d','Disk çapı')}</div></fieldset>
 <fieldset><legend>Görünüm</legend>
 ${menu('view','Kamera',{iso:'İzometrik',front:'Ön',top:'Üst',right:'Sağ'})}
 ${menu('style','Yüzey',{edges:'Kenarlı gölgeleme',shade:'Kenarsız gölgeleme',clean:'Gizli çizgileri kaldır',hidden:'Gizli çizgileri göster',wire:'Tel kafes',toon:'Karikatür'})}
 ${menu('scene','Arka plan',{white:'Beyaz',slate:'Buz mavisi',studio:'Stüdyo',sand:'Sıcak gri'})}
 <div>${check('grid','Izgara')}${check('shadow','Gölge')}</div></fieldset>
 <fieldset><legend>Fare ve yeni pafta</legend>
 ${num('zoom','Tekerlek hassasiyeti',0.25,4)}${check('reverse','Yakınlaştırma yönünü ters çevir')}
 <div>${menu('template','Boyut',{A4:'A4',A3:'A3',A2:'A2'})}${menu('projection','İzdüşüm',{'1':'Birinci açı','3':'Üçüncü açı'})}</div></fieldset></div>
 <p>Kayıtlı belge görünümleri korunur. Parça ve pafta ölçüleri yeni belgelerde kullanılır.</p><div class="err" id="systemError9" role="alert"></div>
 <div class="actions"><button type="button" id="sysDefaults9">Sıfırla</button><button type="button" id="sysIn9">İçe aktar</button><input id="sysFile9" type="file" hidden accept=".json">
 <button type="button" id="sysOut9">Dışa aktar</button><span></span>${btn('close','close','Vazgeç')}<button class="primary" type="submit">Uygula</button></div></form>`)
 const form=$('system9'),err=$('systemError9')
 const fill=settings=>{for(const k of Object.keys(defaults)){
  const el=form.elements[k]
  if(el.type==='checkbox')el.checked=settings[k];else el.value=settings[k]
 }err.textContent=''}
 fill(value)
 const exec=async fn=>{if(form.inert)return;form.inert=true;try{await fn()}catch(e){err.textContent=errorText(e)}finally{form.inert=false}}
 $('sysDefaults9').onclick=()=>fill(defaults)
 $('sysIn9').onclick=()=>$('sysFile9').click()
 $('sysFile9').onchange=e=>exec(async()=>{
  const f=e.target.files[0];e.target.value=''
  if(!f)return
  if(f.size>16384)throw Error('Ayar dosyası çok büyük.')
  const p=JSON.parse(await f.text())
  if(p?.format!=='eksen-options-1'||!p.system)throw Error('Geçerli bir Eksen ayar dosyası seç.')
  fill((await api('settings9',{op:'validate',group:'system',value:p.system})).system)
 })
 $('sysOut9').onclick=()=>{
  if(form.reportValidity())download(new Blob([JSON.stringify({format:'eksen-options-1',system:values(form)},null,2)],{type:'application/json'}),'_ayarlar.json')
 }
 form.onsubmit=e=>{
  e.preventDefault()
  exec(async()=>{
   value=(await api('settings9',{op:'put',group:'system',value:values(form)})).system
   if(!form.isConnected)return
   $('modal').close()
   if(project&&!project.display){Display.restore('reset');labelView(value.view)}
   msg('Sistem seçenekleri kaydedildi.')
  })
 }
}
return {load,edit,blank,get value(){return value}}
})()
