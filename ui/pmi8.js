/* PMI stays separate from model-driving dimensions. The geometry digest prevents
   old deviations or datums from migrating to an unrelated face or component. */
window.PMI8=(()=>{
'use strict'
const n=(x,d=6)=>x==null?'—':x.toLocaleString('tr-TR',{maximumFractionDigits:d,useGrouping:false})
const signed=x=>x==null?'—':(x>0?'+':'')+n(x)
const symbols={none:'Yok',flat:'▱ Düzlemsellik',round:'○ Dairesellik',cyl:'⌭ Silindiriklik',parallel:'∥ Paralellik',perp:'⟂ Diklik',location:'⌖ Konum',run:'↗ Salgı'}
const datumRequired=k=>['parallel','perp','location','run'].includes(k)
const cap=(v,k=64)=>typeof v==='string'?v.trim().slice(0,k):''
const num=x=>Number.isFinite(x)&&Math.abs(x)<=1e7?x:null
const idx=(x,max=4096)=>Number.isInteger(x)&&x>=0&&x<max?x:0
const mark=x=>['A','B','C','D','E','F'].includes(x)?x:''
const select=(key,label,active)=>'<option value="'+esc(key)+'" '+(key===active?'selected':'')+'>'+esc(label)+'</option>'
const opts=(labels,value)=>Object.entries(labels).map(([k,v])=>select(k,v,value)).join('')
const btn8=(id,title,cls='')=>'<button type="button" id="p8'+id+'" class="'+cls+'">'+title+'</button>'
const number=(id,v,extra='')=>'<input type="number" step="any" id="p8'+id+'" value="'+(num(v)??'')+'" '+extra+'>'
const labels={all:'Tümü',bore:'Delikler',shaft:'Silindirler',part:'Gövde / parça',incomplete:'Eksiği olan',marked:'Açıklamalı'}
const modes={X:'Merkez farkı · X',Y:'Merkez farkı · Y',Z:'Merkez farkı · Z',D:'Çap farkı',R:'Yarıçap farkı',edgeX:'Karşılıklı sınır · X',edgeY:'Karşılıklı sınır · Y',edgeZ:'Karşılıklı sınır · Z'}
function sanitizeView(v){
 const c=v?.camera
 if(!c||!['yaw','elevation','roll','zoom'].every(k=>num(c[k])!==null)||!Array.isArray(c.pan)||c.pan.length!==2||c.pan.some(x=>num(x)===null))return null
 return {name:cap(v.name,36),group:idx(v.group),focus:idx(v.focus),axis:['x','y','z'].includes(v.axis)?v.axis:'',reverse:!!v.reverse,offset:num(v.offset)??0,bom:!!v.bom,
  camera:{yaw:c.yaw,elevation:c.elevation,roll:c.roll,zoom:c.zoom,pan:c.pan.slice(),perspective:false,distance:2.5,target:null}}
}
function properties(p){
 const s=p?.pmi
 if(typeof s?.stamp!=='string'||!/^[a-f0-9]{64}$/.test(s.stamp)||!Array.isArray(s.rows)||!Array.isArray(s.features))return {}
 const rows=s.rows.slice(0,1000).map(v=>({lo:num(v?.lo),hi:num(v?.hi),coef:num(v?.coef)??0}))
 const features=s.features.slice(0,160).map(v=>({datum:mark(v?.datum),ref:mark(v?.ref),tol:num(v?.tol),note:cap(v?.note,80),symbol:typeof v?.symbol==='string'&&Object.hasOwn(symbols,v.symbol)?v.symbol:'none'}))
 const views=Array.isArray(s.views)?s.views.slice(0,16).map(sanitizeView).filter(Boolean):[]
 return {pmi:{rows,features,stamp:s.stamp,views,current:sanitizeView(s.current),title:cap(s.title),sub:cap(s.sub,96),limits:[num(s.limits?.[0]),num(s.limits?.[1])],
  chain:cap(s.chain),anchor:cap(s.anchor,128),order:Array.isArray(s.order)?s.order.slice(0,20).map(x=>cap(x,128)):[]}}
}
const styles={normal:'#145e99',critical:'#b24e09'}
function line(c,a,b,color,width=1.5){
 c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);c.stroke()
}
function dot(c,x,y,r,color){
 c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill()
}
function dimStroke(ctx,cad,a,b){
 const p=cad.project(a),q=cad.project(b)
 const len=Math.hypot(q[0]-p[0],q[1]-p[1])
 if(len<8)return
 const u=(q[0]-p[0])/len,v=(q[1]-p[1])/len
 line(ctx,p,q,'white',4);line(ctx,p,q,styles.critical,1.5)
 for(const [pt,sign] of [[p,1],[q,-1]])for(const k of [-1,1]){
  line(ctx,pt,[pt[0]+sign*u*7-v*3*k,pt[1]+sign*v*7+u*3*k],styles.critical,1.7)
 }
}
async function open(){
 if(waiting||!mesh?.vertices?.length)return
 let data
 busy(true)
 try{data=await api('pmi8',{action:'catalog',model:model()})}
 catch(e){msg(errorText(e),true);return}
 finally{busy(false)}
 const source=properties(project).pmi,{stamp,groups,chars,order}=data
 if(source&&(source.stamp!==stamp||source.rows.length!==chars.length||source.features.length!==groups.length)){
  modal('PMI · Model değişti','<div id="p8Renew"><p>Önceki toleranslar yeni geometriye taşınmadı. Yeni çalışma, yalnız Projeye uygula seçildiğinde öncekinin yerini alır.</p>'+btn('close','close','Vazgeç')+btn8('Restart','Yeni çalışma','primary')+'</div>')
  $('p8Restart').onclick=()=>editor(null)
 }else editor(source)
 function editor(saved){
  const rows=chars.map((c,i)=>({...c,id:i,lo:null,hi:null,coef:0,...saved?.rows[i]}))
  const features=groups.map((f,i)=>({...f,id:i,datum:'',symbol:'none',tol:null,ref:'',note:'',...saved?.features[i]}))
  const multi=order.length>1||!!model().components
  const orderByID=new Map(order.map(o=>[o.id,o]))
  let sequence=order.slice()
  const legal=seq=>seq.every((o,i)=>!o.parent||seq.slice(0,i).some(p=>p.id===o.parent))
  if(saved?.order.length===order.length&&new Set(saved.order).size===order.length&&saved.order.every(k=>orderByID.has(k))){
   const list=saved.order.map(k=>orderByID.get(k))
   if(legal(list))sequence=list
  }
  let views=saved?.views||[],chain=saved?.chain||'Özel zincir',group=0,focus=0,result=null,serial=0,tab='edit'
  const by=g=>rows.filter(r=>r.group===g)
  const str=f=>f.name+(multi&&f.kind!=='part'?' · '+orderByID.get(f.component).name:'')
  const fopt=(list,active)=>list.map(f=>select(f.id,str(f),active)).join('')
  const limits=saved?.limits||[null,null]
  const allViews={iso:'İzometrik',front:'Ön',top:'Üst',right:'Sağ',left:'Sol',bottom:'Alt',back:'Arka',fit:'Sığdır'}
  const defaultTitle=project.metadata?.number||project.name
  modal('Tolerans ve PMI · mm',`<section id="p8">
   <div class="p8-main"><section class="p8-left">
    <div class="p8-line p8-top"><select id="p8View" aria-label="Görünüş">${opts(allViews,'iso')}</select>
    <select id="p8Plane" aria-label="Kesit">${opts({'':'Kesit yok',x:'X kesiti',y:'Y kesiti',z:'Z kesiti'},'')}</select>
    ${number('Offset',0,'aria-label="Kesit konumu" disabled')}<label><input id="p8Reverse" type="checkbox" disabled>Ters</label>
    <label ${multi?'':'hidden'}><input type="checkbox" id="p8Bom">Liste</label></div>
    <div class="p8-scene"><canvas id="p8Canvas"></canvas></div>
    <div id="p8Pick"></div>
    <div class="p8-line p8-named"><select id="p8Views" aria-label="Kayıtlı görünüş"></select>
     <input type="text" id="p8ViewName" maxlength="36" placeholder="Görünüş adı">
     ${btn8('New','Yakala')+btn8('Update','Güncelle')+btn8('Drop','Sil')}</div>
   </section>
   <section class="p8-right"><div class="p8-line p8-tabs" role="group" aria-label="PMI işlemleri">${btn8('edit','Ölçüler','active')+btn8('chain','Tolerans zinciri')+btn8('report','Yayın')}</div>
   <section class="p8-page" id="p8Pageedit">
    <div class="p8-line"><select id="p8Filter" aria-label="Filtre">${opts(labels,'all')}</select><select id="p8Group" aria-label="Unsur"></select></div>
    <div id="p8Count"></div>
    <table id="p8Dims"><thead><tr><th>Ölçü</th><th>Anma</th><th>Alt sapma</th><th>Üst sapma</th><th>Σ</th></tr></thead><tbody></tbody></table>
    <div class="p8-line p8-auto"><select id="p8Scope" aria-label="Otomatik ölçüler">${opts({group:'Bu unsur',all:'Tüm unsurlar',size:'Boyutlar',position:'Konumlar'},'group')}</select><span>±</span>${number('Default',null,'min="0" aria-label="Genel sapma"')+btn8('Fill','Boşları doldur')}</div>
    <small>Sapmaları işaretli gir. Konumlar model orijinine göre ölçülür. Σ işareti ölçüyü zincire ekler.</small>
    <div class="p8-line p8-geo"><label>Datum<select id="p8Datum"></select></label><label>Kontrol<select id="p8Symbol"></select></label>
      <label>Değer${number('Tol',null,'min="0"')}</label><label>Referans<select id="p8Ref"></select></label>
    </div>
    <input id="p8Note" type="text" maxlength="80" placeholder="Unsura bağlı not" aria-label="Açıklama">
    <small>Geometrik tolerans çerçevesi açıklamadır. Sapma hesabı boyut ve konum ölçülerini kullanır.</small>
   </section>
   <section class="p8-page" id="p8Pagechain" hidden>
    <label>Başlangıç A<select id="p8A">${fopt(features,0)}</select></label>
    <label>Bitiş B<select id="p8B">${fopt(features,Math.min(1,features.length-1))}</select></label>
    <div class="p8-line"><select id="p8Mode" aria-label="Kritik ölçü">${opts(modes,'X')}</select>${btn8('Pair','B − A kur')+btn8('Clear','Temizle')}</div>
    <label ${multi?'':'hidden'}>Konum sapmalarını sıfır kabul et<select id="p8Anchor">${select('','Hiçbiri',saved?.anchor||'')+order.map(o=>select(o.id,o.name,saved?.anchor)).join('')}</select></label>
    <small id="p8ChainName"></small><div id="p8ChainList"></div>
    <div class="p8-line"><label>Kabul alt sınırı${number('Min',limits[0])}</label><label>Kabul üst sınırı${number('Max',limits[1])}</label>${btn8('Solve','Hesapla','primary')}</div>
    <div id="p8Result"></div>
    <small>Tek boyutlu bağımsız sınırlar kullanılır. Montaj temasları ve ortak sapmalar otomatik çözülmez. Sınır aralığı için A’nın artı ve B’nin eksi tarafı alınır.</small>
   </section>
   <section class="p8-page" id="p8Pagereport" hidden>
   <label>Yayın başlığı<input type="text" maxlength="64" id="p8Title" value="${esc(saved?.title||defaultTitle)}"></label>
   <label>Revizyon / açıklama<input type="text" maxlength="96" id="p8Sub" value="${esc(saved?.sub||project.metadata?.revision||'')}"></label>
   <div id="p8Summary"></div>
   <div ${multi?'':'hidden'}><h3>Montaj sırası</h3><div id="p8Order"></div><small>Rapor sırası düzenlenir. Etkin ilişkinin hedefi önce gelmelidir.</small></div>
   <p>Ölçü ve sapma listesi, geometrik toleranslar ve etkin zincirin sonucu rapora eklenir. Görüntü etkin açı ve kesiti kullanır.</p>
   </section></section></div>
   <div class="p8-line p8-bottom"><span role="status" id="p8Msg"></span>${btn8('Png','Görünüş PNG')+btn8('Csv','Kontrol CSV')+btn8('Html','Rapor HTML')+btn8('Save','Projeye uygula','primary')}</div>
  </section>`)
  const el=k=>$('p8'+k),warn=(v='')=>{el('Msg').textContent=v}
  const canvas=el('Canvas'),cad=new CadView(canvas)
  cad.setGrid(false);cad.setModel(model());cad.setMesh(mesh);cad.setView('iso')
  $('modal').addEventListener('close',()=>{serial++;cad.destroy()},{once:true})
  const active=()=>q('#p8')&&$('modal').open
  const setTab=k=>{
   tab=k;for(const key of ['edit','chain','report']){el('Page'+key).hidden=k!==key;el(key).classList.toggle('active',k===key)}
   if(k==='chain')chainUI()
   if(k==='report')reportUI()
   warn();cad.invalidate(false)
  }
  for(const k of ['edit','chain','report'])el(k).onclick=()=>setTab(k)
  const complete=r=>r.lo!==null&&r.hi!==null&&r.lo<=r.hi
  const activeFeature=f=>f.datum||f.note||f.symbol!=='none'||by(f.id).some(r=>complete(r)||r.coef)
  function listGroups(){
   const kind=el('Filter').value
   const list=features.filter(f=>kind==='all'||kind===f.kind||kind==='marked'&&activeFeature(f)||kind==='incomplete'&&by(f.id).some(r=>!complete(r)))
   el('Group').innerHTML=fopt(list,group)
   if(!list.length){el('Filter').value='all';listGroups();warn('Filtrede eşleşme yok.');return}
   if(!list.includes(features[group]))group=list[0].id
  }
  function pick(i,which){
   group=i;focus=by(i).some(r=>r.id===which)?which:by(i)[0].id
   el('Filter').value='all';listGroups();editUI()
  }
  const sumNote=r=>!complete(r)?'':n(r.value+r.lo)+' … '+n(r.value+r.hi)
  const dimNote=r=>!complete(r)?'':r.hi===-r.lo?' ±'+n(r.hi):' '+signed(r.lo)+' / '+signed(r.hi)
  const geo=f=>f.symbol==='none'?'':[symbols[f.symbol],f.symbol==='location'?'Ø'+n(f.tol):n(f.tol),f.ref].filter(Boolean).join(' | ')
  const datumOptions=s=>['','A','B','C','D','E','F'].map(d=>select(d,d||'—',s)).join('')
  const body=q('#p8Dims tbody')
  function summary(){
   const g=by(group),r=rows[focus],f=features[group]
   el('Count').textContent=g.filter(complete).length+' / '+g.length+' sınır tanımlı · '+rows.filter(complete).length+' / '+rows.length+' genel'
   el('Pick').textContent=str(f)+' · '+r.name+'   '+n(r.value)+dimNote(r)+(complete(r)?'   ['+sumNote(r)+']':'')
   for(const tr of body.rows){
    tr.classList.toggle('p8-selected',+tr.dataset.idx===focus)
    const item=rows[+tr.dataset.idx]
    tr.classList.toggle('p8-invalid',!complete(item)&&(item.lo!==null||item.hi!==null))
   }
   cad.highlight(multi?f.component:null);cad.invalidate(false)
  }
  function editUI(){
   const f=features[group],list=by(group)
   if(!list.some(r=>r.id===focus))focus=list[0].id
   body.innerHTML=list.map(r=>`<tr data-idx="${r.id}"><td>${r.name}</td><td>${n(r.value)}</td>${['lo','hi'].map((k,i)=>'<td><input type="number" step="any" data-field="'+k+'" value="'+(r[k]??'')+'" aria-label="'+r.name+(i?' üst':' alt')+'"></td>').join('')}<td><input type="checkbox" data-field="coef" ${r.coef?'checked':''} aria-label="Zincir"></td></tr>`).join('')
   el('Datum').innerHTML=datumOptions(f.datum)
   el('Ref').innerHTML=datumOptions(f.ref)
   const possible=f.kind==='part'?['none','flat','perp','parallel']:['none','round','cyl','parallel','perp','location','run']
   el('Symbol').innerHTML=possible.map(k=>select(k,symbols[k],f.symbol)).join('')
   el('Ref').disabled=!datumRequired(f.symbol)
   el('Tol').disabled=f.symbol==='none'
   el('Tol').value=f.tol??'';el('Note').value=f.note
   summary()
  }
  function reset(){result=null;serial++;el('Result').innerHTML='';warn();cad.invalidate(false)}
  el('Group').onchange=()=>{group=+el('Group').value;editUI()}
  el('Filter').onchange=()=>{warn();listGroups();editUI()}
  function selectRow(e){
   const tr=e.target.closest('tr');if(!tr)return
   focus=+tr.dataset.idx;summary()
  }
  body.onfocusin=selectRow;body.onclick=selectRow
  body.oninput=e=>{
   const t=e.target,r=rows[+t.closest('tr').dataset.idx],k=t.dataset.field
   if(k==='coef'){r.coef=t.checked?1:0;chain='Özel zincir'}
   else r[k]=num(t.valueAsNumber)
   reset();summary()
  }
  el('Fill').onclick=()=>{
   const tol=num(el('Default').valueAsNumber),scope=el('Scope').value
   if(tol===null||tol<0)return warn('Genel sapmayı gir.')
   for(const r of rows)if((scope==='all'||scope==='group'&&r.group===group||r.kind===scope)&&r.lo===null&&r.hi===null){r.lo=-tol;r.hi=tol}
   reset();editUI()
  }
  el('Datum').onchange=()=>{
   const id=el('Datum').value,f=features[group]
   if(id&&features.some(g=>g.id!==group&&g.datum===id)){warn(id+' başka bir unsura bağlı.');el('Datum').value=f.datum;return}
   if(f.datum&&features.some(g=>g.ref===f.datum)){warn('Önce bağlı referansları kaldır.');el('Datum').value=f.datum;return}
   f.datum=id;warn();summary()
  }
  el('Symbol').onchange=()=>{
   const f=features[group];f.symbol=el('Symbol').value
   if(!datumRequired(f.symbol))f.ref=''
   if(f.symbol==='none')f.tol=null
   warn();editUI()
  }
  el('Ref').onchange=()=>{
   const id=el('Ref').value,f=features[group]
   if(id&&!features.some(g=>g.id!==group&&g.datum===id)){el('Ref').value=f.ref;return warn('Başka bir unsura atanmış datum seç.')}
   f.ref=id;warn();summary()
  }
  el('Tol').oninput=()=>{features[group].tol=num(el('Tol').valueAsNumber);summary()}
  el('Note').oninput=()=>{features[group].note=cap(el('Note').value,80);summary()}
  const anchored=r=>multi&&r.kind==='position'&&features[r.group].component===el('Anchor').value
  el('Anchor').onchange=()=>{reset();chainUI()}
  function chainUI(){
   const chosen=rows.filter(r=>r.coef)
   el('ChainName').textContent=chain
   el('ChainList').innerHTML=chosen.map(r=>`<div class="p8-line" data-term="${r.id}"><button type="button" data-link>${esc(str(features[r.group]))} · ${r.name}<small>${n(r.value)} ${anchored(r)?'· konum sabit':complete(r)?dimNote(r):'· sapma gir'}</small></button><span>×</span>${number('Cf'+r.id,r.coef,'aria-label="Çarpan"')}<button type="button" data-remove aria-label="Çıkar">×</button></div>`).join('')||'<p>İki unsur seç veya Ölçüler bölümünde Σ ile zincir oluştur.</p>'
  }
  el('ChainList').onclick=e=>{
   const b=e.target.closest('button');if(!b)return
   const r=rows[+b.closest('[data-term]').dataset.term]
   if(b.hasAttribute('data-link')){setTab('edit');pick(r.group,r.id)}
   else{r.coef=0;chain='Özel zincir';reset();chainUI();editUI()}
  }
  el('ChainList').oninput=e=>{
   const row=rows[+e.target.closest('[data-term]').dataset.term]
   row.coef=num(e.target.valueAsNumber)??0;chain='Özel zincir';el('ChainName').textContent=chain;reset();editUI()
  }
  el('Min').oninput=el('Max').oninput=reset
  for(const k of ['A','B','Mode'])el(k).onchange=()=>{warn('Seçimi etkinleştirmek için B − A kur düğmesine bas.')}
  el('Clear').onclick=()=>{for(const r of rows)r.coef=0;chain='Özel zincir';reset();chainUI();editUI()}
  el('Pair').onclick=()=>{
   const a=+el('A').value,b=+el('B').value,kind=el('Mode').value,axis=kind.at(-1),terms=[]
   if(a===b)return warn('İki farklı unsur seç.')
   function push(i,k,c){
    const r=by(i).find(x=>x.key===k)
    if(!r)throw Error('Bu ölçü için iki silindirik unsur seç.')
    terms.push([r,c])
   }
   try{
    if(kind==='D'||kind==='R'){const scale=kind==='D'?1:.5;push(a,'D',-scale);push(b,'D',scale)}
    else{
     push(a,axis,-1);push(b,axis,1)
     if(kind.startsWith('edge'))for(const i of [a,b]){
      const f=features[i],k='XYZ'.indexOf(axis)
      if(f.kind==='part')push(i,'D'+axis,-.5)
      else if(Math.abs(f.axis[k])<1e-7)push(i,'D',-.5)
      else if(Math.abs(f.axis[k])>1-1e-7)push(i,'L',-.5)
      else throw Error('Eğik silindirin sınırı için özel zincir kur.')
     }
    }
   }catch(e){return warn(errorText(e))}
   for(const r of rows)r.coef=0
   for(const [r,c] of terms)r.coef=c
   chain=(modes[kind]+' · '+str(features[b])+' − '+str(features[a])).slice(0,64)
   reset();chainUI();editUI()
  }
  function checkedLimits(){
   const low=num(el('Min').valueAsNumber),high=num(el('Max').valueAsNumber)
   if(low===null&&high===null)return null
   if(low===null||high===null||low>high)throw Error('İki kabul sınırını kontrol et.')
   return [low,high]
  }
  function box(out){
   const status=out.valid===null?'':out.valid?' · Aralık içinde':' · Sınır aşıldı'
   return '<div class="p8-band"><b>'+n(out.low)+' … '+n(out.high)+' mm</b>'+status+'<small>Anma '+n(out.nominal)+' · Toplam aralık '+n(out.width)+'</small></div>'+
    out.terms.map(t=>{
     const r=rows[t.id]
     return '<div class="p8-term"><span>'+esc(str(features[r.group]))+' · '+r.name+'</span><strong>'+signed(t.minus)+' … '+signed(t.plus)+'</strong><b>%'+n(t.share,1)+'</b><progress max="100" value="'+t.share+'"></progress></div>'
    }).join('')
  }
  async function solve(){
   const id=++serial
   const list=rows.filter(r=>r.coef).map(r=>anchored(r)?{...r,lo:0,hi:0}:r)
   if(list.some(r=>r.kind==='size'&&r.lo!==null&&r.value+r.lo<0))throw Error('Alt boyut negatif olamaz.')
   if(!list.length)throw Error('Önce bir zincir kur.')
   if(list.some(r=>!complete(r)))throw Error('Her katkı için iki sapma gir. Sabit ölçü için 0 ve 0 kullan.')
   const result8=await api('pmi8',{action:'solve',rows:list,limits:checkedLimits()})
   if(id!==serial||!active())return false
   result=result8;el('Result').innerHTML=box(result);warn();cad.invalidate(false)
   return true
  }
  el('Solve').onclick=()=>solve().catch(e=>warn(errorText(e)))
  function reportUI(){
   el('Summary').textContent=features.length+' unsur · '+rows.filter(complete).length+' / '+rows.length+' sınır · '+views.length+' kayıtlı görünüş'
   el('Order').innerHTML=sequence.map((o,i)=>`<div class="p8-line"><span>${i+1} · ${esc(o.name)}<small>${o.parent?'Bağlı · '+esc(orderByID.get(o.parent).name):o.fixed?'Sabit':'Serbest'}</small></span><button data-up="${i}" type="button" ${i?'':'disabled'}>↑</button><button data-down="${i}" type="button" ${i<sequence.length-1?'':'disabled'}>↓</button></div>`).join('')
  }
  el('Order').onclick=e=>{
   const b=e.target.closest('button');if(!b)return
   const i=+(b.dataset.up??b.dataset.down),j=i+(b.dataset.up===undefined?1:-1)
   const seq=sequence.slice();[seq[i],seq[j]]=[seq[j],seq[i]]
   if(!legal(seq))return warn('Bağlı parçadan önce hedef parça gelmeli.')
   sequence=seq;warn();reportUI();cad.invalidate(false)
  }
  function viewState(name=''){
   return {name,camera:cad.camera(),group,focus,axis:el('Plane').value,offset:num(el('Offset').valueAsNumber)??0,reverse:el('Reverse').checked,bom:el('Bom').checked}
  }
  function section(){
   const axis=el('Plane').value
   el('Offset').disabled=el('Reverse').disabled=!axis
   cad.setSection(axis||null,num(el('Offset').valueAsNumber)??0,el('Reverse').checked)
  }
  function restore(v){
   if(!v)return
   el('Plane').value=v.axis;el('Offset').value=v.offset;el('Reverse').checked=v.reverse;el('Bom').checked=multi&&v.bom
   section();cad.restoreCamera(v.camera);pick(features[v.group]?v.group:0,v.focus)
   el('View').value='custom';el('ViewName').value=v.name
  }
  el('View').insertAdjacentHTML('beforeend','<option value="custom" disabled>Özel açı</option>')
  cad.onOrbit=()=>{el('View').value='custom'}
  el('View').onchange=()=>cad.setView(el('View').value)
  el('Plane').onchange=()=>{const k='xyz'.indexOf(el('Plane').value);el('Offset').value=cad.center[k]??0;section()}
  el('Reverse').onchange=section;el('Offset').oninput=section;el('Bom').onchange=()=>cad.invalidate(false)
  function updateViews(i=-1){
   el('Views').innerHTML=select(-1,'Kayıtlı görünüşler',i)+views.map((v,j)=>select(j,v.name,i)).join('')
   el('Drop').disabled=el('Update').disabled=i<0
  }
  el('Views').onchange=()=>{const i=+el('Views').value;restore(views[i]);updateViews(i)}
  el('New').onclick=el('Update').onclick=e=>{
   const i=e.currentTarget===el('New')?views.length:+el('Views').value
   if(i<0||i>=16)return warn('En fazla 16 görünüş saklanabilir.')
   const name=cap(el('ViewName').value,36)||views[i]?.name||'Görünüş '+(i+1)
   if(views.some((v,j)=>i!==j&&v.name===name))return warn('Görünüş adı kullanılıyor.')
   views[i]=viewState(name);el('ViewName').value='';warn();updateViews(i);reportUI()
  }
  el('Drop').onclick=()=>{views.splice(+el('Views').value,1);updateViews();warn();reportUI()}
  let hitboxes=[]
  cad.overlay=(ctx,view)=>{
   const activeDim=rows[focus],H=view.H,W=view.W
   hitboxes=[]
   if(W<60||H<60)return
   ctx.save();ctx.font='600 12px Arial';ctx.textBaseline='middle'
   const activeIds=tab==='chain'?new Set(rows.filter(r=>r.coef).map(r=>r.group)):new Set([group])
   const selected=features.filter(g=>activeIds.has(g.id))
   let list=[...selected,...features.filter(g=>!activeIds.has(g.id)&&activeFeature(g))]
   const max=Math.max(1,Math.floor((H-58)/68))
   const omitted=Math.max(0,list.length-max);list=list.slice(0,max)
   if(tab==='chain'&&selected.length===2)dimStroke(ctx,view,selected[0].center,selected[1].center)
   if(tab!=='chain')dimStroke(ctx,view,activeDim.a,activeDim.b)
   list.sort((a,b)=>view.project(a.center)[1]-view.project(b.center)[1])
   const textFit=(s,width)=>{
    if(ctx.measureText(s).width<=width)return s
    while(s.length>1&&ctx.measureText(s+'…').width>width)s=s.slice(0,-1)
    return s+'…'
   }
   list.forEach((g,i)=>{
    const is=activeIds.has(g.id),col=is?styles.critical:styles.normal
    const dim=tab!=='chain'&&g.id===group?activeDim:by(g.id).find(r=>tab==='chain'&&r.coef)||by(g.id).find(complete)||by(g.id)[0]
    const p=view.project(dim.b)
    const y=12+i*68,other=el('Bom').checked||p[0]>W/2
    const lines=[(g.datum?'['+g.datum+']   ':'')+g.name+' · '+dim.name,
      (dim.key==='D'?'Ø':'')+n(dim.value)+dimNote(dim),geo(g)||g.note].filter(Boolean)
    const width=Math.min(Math.max(94,...lines.map(t=>ctx.measureText(t).width+18)),W*.46),h=lines.length*16+8,x=other?10:W-width-10
    const end=[other?x+width:x,y+h/2]
    line(ctx,p,end,'#ffffff',3);line(ctx,p,end,col,1.2)
    dot(ctx,p[0],p[1],4.1,'#fff');dot(ctx,p[0],p[1],2.9,col)
    ctx.fillStyle=is?'#fff7e9':'#f1f8ff';ctx.fillRect(x,y,width,h)
    ctx.strokeStyle=col;ctx.lineWidth=1;ctx.strokeRect(x+.5,y+.5,width,h)
    ctx.fillStyle=col;lines.forEach((v,j)=>ctx.fillText(textFit(v,width-12),x+7,y+13+j*16))
    hitboxes.push({x,y,width,h,g:g.id,focus:dim.id})
   })
   if(el('Bom').checked){
    const w=Math.min(200,W*.4),lim=Math.max(1,Math.floor((H-75)/21)),len=Math.min(sequence.length,lim)
    ctx.fillStyle='#f4f8fc';ctx.fillRect(W-w-9,10,w,28+len*21)
    ctx.fillStyle='#1d3853';ctx.fillText('Parçalar · '+len+'/'+sequence.length,W-w,24)
    sequence.slice(0,len).forEach((r,i)=>ctx.fillText(textFit((i+1)+'. '+r.name,w-18),W-w,44+21*i))
   }
   if(omitted){ctx.fillStyle='#48617b';ctx.fillText('+'+omitted+' unsur listede',W-134,H-20)}
   ctx.restore()
  }
  const tagAt=([x,y])=>hitboxes.find(r=>x>=r.x&&y>=r.y&&x<=r.x+r.width&&y<=r.y+r.h)
  canvas.addEventListener('pointerup',e=>{
   if(cad.dragged||e.button!==0||e.shiftKey||!cad.start)return
   const tag=tagAt(cad.start)
   if(tag){setTab('edit');pick(tag.g,tag.focus)}
  })
  cad.onPick=(id)=>{
   if(tagAt(cad.start))return
   if(multi){
    const f=features.find(g=>g.kind==='part'&&g.component===id)
    if(f){setTab('edit');pick(f.id)}
   }
  }
  function collect(){
   const bad=rows.find(r=>!complete(r)&&(r.lo!==null||r.hi!==null)||complete(r)&&r.kind==='size'&&r.value+r.lo<0)
   if(bad){setTab('edit');pick(bad.group,bad.id);throw Error('İki sapmayı sırayla gir. Alt boyut negatif olamaz.')}
   const ids=features.map(f=>f.datum).filter(Boolean)
   if(new Set(ids).size!==ids.length)throw Error('Aynı datumu iki kez kullanamazsın.')
   const noRef=features.find(f=>f.symbol!=='none'&&(!(f.tol>0)||datumRequired(f.symbol)&&(!ids.includes(f.ref)||f.ref===f.datum)))
   if(noRef){setTab('edit');pick(noRef.id);throw Error('Pozitif geometrik tolerans ve gerekiyorsa başka bir datum seç.')}
   return {stamp,rows:rows.map(({lo,hi,coef})=>({lo,hi,coef})),features:features.map(({note,ref,tol,datum,symbol})=>({note,ref,tol,datum,symbol})),
    title:cap(el('Title').value),sub:cap(el('Sub').value,96),limits:checkedLimits()||[null,null],chain,anchor:multi?el('Anchor').value:'',order:sequence.map(o=>o.id),current:viewState(),views}
  }
  function photo(){
   cad.draw()
   const image=document.createElement('canvas')
   image.width=canvas.width;image.height=canvas.height
   const c=image.getContext('2d')
   c.fillStyle='white';c.fillRect(0,0,image.width,image.height);c.drawImage(canvas,0,0)
   return image
  }
  const table=()=>{
   const headings=['No','Unsur','Ölçü','Anma','Alt sapma','Üst sapma','Alt sınır','Üst sınır','Datum','Geometrik tolerans','Not','Zincir katsayısı','Zincirde konum sabit']
   const items=rows.map(r=>{
    const f=features[r.group]
    return [r.id+1,str(f),r.name,r.value,r.lo,r.hi,complete(r)?r.value+r.lo:null,complete(r)?r.value+r.hi:null,f.datum,geo(f),f.note,r.coef||null,r.coef&&anchored(r)?'Evet':'']
   })
   return [headings,...items]
  }
  async function export8(format){
   const p=collect()
   if(format==='Save'){
    if(!same(project.pmi,p)){project.pmi=p;dirty=true;nameBar()}
    $('modal').close();return
   }
   if(format==='Png'){
    photo().toBlob(b=>{if(b)download(b,'_PMI.png')})
    return
   }
   const show=x=>x==null?'':typeof x==='number'?n(x):String(x)
   if(format==='Csv'){
    const cell=x=>typeof x==='number'?n(x):'"'+show(x).replace(/^([\s]*[=+@-])/,"'$1").replaceAll('"','""')+'"'
    const csv=table().map(row=>row.map(cell).join(';')).join('\r\n')
    download(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8'}),'_PMI_kontrol.csv')
    return
   }
   if(rows.some(r=>r.coef)&&!await solve())return
   const angle=el('Plane').value
   const info=table().map((row,i)=>'<tr>'+row.map(x=>'<td>'+esc(show(x))+'</td>').join('')+'</tr>').join('')
   const stack=result?'<h2>'+esc(chain)+'</h2>'+(p.anchor?'<p>Konum sapmaları sıfır kabul edilen bileşen · '+esc(orderByID.get(p.anchor).name)+'</p>':'')+box(result)+(p.limits[0]===null?'':'<p>Kabul aralığı '+p.limits.map(x=>n(x)).join(' … ')+'</p>')+'<p>Bağımsız işaretli boyut ve konum sapmaları. Geometrik toleranslar ve temaslar hesaba katılmaz.</p>':''
   const doc='<!doctype html><html lang="tr"><meta charset="UTF-8"><title>'+esc(p.title)+'</title><style>body{font:14px Arial;max-width:1120px;margin:24px auto;color:#163957}h1{margin-bottom:5px}h2{font-size:18px}img{max-width:100%;max-height:460px}small{display:block}table{width:100%;border-collapse:collapse;font-size:12px}td{border:1px solid #b6c9db;padding:6px}tr:first-child{background:#eff6fb;font-weight:bold}tr{break-inside:avoid}.p8-term{display:grid;grid-template-columns:3fr 2fr 1fr 2fr;gap:8px;padding:4px}.p8-band{background:#edf6ff;padding:12px}@page{size:A4 landscape;margin:12mm}@media print{body{margin:0}td{font-size:8pt;padding:3px}img{max-height:102mm}}</style><body><h1>'+esc(p.title)+'</h1><p>'+esc(p.sub)+' · '+esc(project.name)+' · mm'+(angle?' · '+angle.toUpperCase()+' kesiti '+n(p.current.offset):'')+'</p><img alt="PMI" src="'+photo().toDataURL()+'">'+(multi?'<h2>Montaj sırası</h2><ol>'+sequence.map(o=>'<li>'+esc(o.name)+(o.parent?' · '+esc(orderByID.get(o.parent).name)+' üzerine':'')+'</li>').join('')+'</ol>':'')+stack+'<h2>Ölçüler · mm</h2><table>'+info+'</table></body></html>'
   download(new Blob([doc],{type:'text/html;charset=utf-8'}),'_PMI.html')
  }
  for(const k of ['Save','Html','Csv','Png'])el(k).onclick=()=>export8(k).catch(e=>warn(errorText(e)))
  listGroups();editUI();updateViews();restore(saved?.current)
  if(data.omitted)warn(data.omitted+' silindirik unsur sınır dışında.')
 }
}
return {open,properties}
})()
