/* Feature coordinate tables. Generators write editable rows in source-plane coordinates. */
window.Patterns6=(()=>{
'use strict'
const types={regular:'Dikdörtgen dolgu',stagger:'Şaşırtmalı dolgu',radial:'Çembersel',path:'Kırık yol boyunca',guides:'Eskiz noktaları',repeat:'Tabloyu çoğalt'}
const readable=n=>Number(n.toFixed(7))
const option=(k,s)=>'<option value="'+esc(k)+'">'+esc(s)+'</option>'
const bt=(k,t,primary=false)=>'<button type="button" data-pat="'+k+'" class="'+(primary?'primary':'secondary')+'">'+t+'</button>'
const blank=(x=15,y=0,a=0,s=1)=>[x,y,a,s,false]
function parse(text){
 const lines=text.trim().split(/\r?\n/).map(l=>l.trim()).filter(l=>l&&!l.startsWith('#')&&!/^d?x[;,\s]/i.test(l))
 if(!lines.length||lines.length>63)throw Error('CSV için 1–63 kopya satırı gir.')
 return lines.map((l,i)=>{
  const parts=l.includes(';')?l.split(';'):l.includes(',')?l.split(','):l.split(/\s+/)
  const p=parts.map(z=>z.trim()?Number(z.trim().replace(',','.')):NaN)
  if(p.length<2||p.length>5||p.some(z=>!Number.isFinite(z))||p.length===5&&![0,1].includes(p[4]))throw Error((i+1)+'. satırda ΔX, ΔY, açı, ölçek ve atlama değerlerini kontrol et.')
  return [p[0],p[1],p[2]??0,p[3]??1,!!p[4]]
 })
}
function pathPoints(text,total){
 const path=[[0,0],...parse(text).map(r=>r.slice(0,2))]
 const parts=[];let L=0
 for(let i=1;i<path.length;i++){
  const [x,y]=path[i-1],u=path[i][0]-x,v=path[i][1]-y,d=Math.hypot(u,v)
  if(d<.001)throw Error('Yol noktaları farklı olmalı. İlk nokta otomatik olarak 0,0 alınır.')
  parts.push({x,y,u,v,d,l:L});L+=d
 }
 return Array.from({length:total-1},(_,i)=>{
  const pos=L*(i+1)/(total-1),s=parts.find(p=>p.l+p.d>=pos-1.e-8)||parts.at(-1),t=(pos-s.l)/s.d
  return blank(s.x+t*s.u,s.y+t*s.v,Math.atan2(s.v,s.u)*180/Math.PI)
 })
}
function generate(type,v,op,rows){
 const out=[]
 if(!Number.isInteger(v.n)||v.n<1||v.n>64)throw Error('Adet 1–64 aralığında olmalı.')
 if(type==='repeat'){
  if(v.n<2||v.n*(rows.length+1)>64)throw Error('Kopyalar ve kaynak dahil en fazla 64 örnek olabilir.')
  out.push(...rows.map(r=>r.slice()))
  for(let i=1;i<v.n;i++)for(const [x,y,a,s,skip] of [blank(0),...rows])out.push([x+i*v.dx,y+i*v.dy,a,s,skip])
 }else if(type==='regular'||type==='stagger'){
  if(!Number.isInteger(v.m)||v.m<1||v.n*v.m>64)throw Error('Satır ve sütunların çarpımı en fazla 64 olmalı.')
  for(let j=0;j<v.m;j++)for(let i=0;i<v.n;i++){
   if(!i&&!j)continue
   out.push(blank((i+(type==='stagger'&&j%2 ? .5 : 0))*v.dx,j*v.dy))
  }
 }else if(type==='radial'){
  if(!v.dx&&!v.dy)throw Error('Çember merkezini kaynaktan uzağa yerleştir.')
  const div=Math.abs(v.span)===360?v.n:v.n-1
  for(let i=1;i<v.n;i++){
   const deg=i*v.span/div,k=deg*Math.PI/180,c=Math.cos(k),s=Math.sin(k)
   out.push(blank(v.dx*(1-c)+v.dy*s,v.dy*(1-c)-v.dx*s,deg))
  }
 }else if(type==='path')out.push(...pathPoints(v.path,v.n))
 else if(type==='guides'){
  const p=op.profile
  if(!['circle','ellipse','slot'].includes(p.type))throw Error('Eskiz noktaları için daire, elips veya yuva seç.')
  for(const item of op.guides||[])if(item.kind==='point'){
   const [x,y]=item.points[0]
   if(Math.hypot(x-p.x,y-p.y)>.001)out.push(blank(x-p.x,y-p.y))
  }
  if(!out.length)throw Error('Kaynak eskize yardımcı nokta ekle.')
 }
 if(!out.length||out.length>63)throw Error('Kaynağa ek olarak 1–63 kopya üret.')
 if(type!=='repeat')out.forEach((r,i)=>{if(!v.align)r[2]=0;r[3]=1+(i+1)*v.growth/100})
 return out.map(r=>r.map((n,i)=>i===4?n:readable(n)))
}
function open(){
 if(waiting||draft||edgeTool||$('editor')?.dataset.changed)return msg('Önce açık işlemi tamamla.')
 const candidates=steps().map((s,i)=>[s,i]).filter(([s])=>!s.node?.off&&['extrude','revolve'].includes(s.kind))
 if(!candidates.length)return msg('Önce bir ekleme veya kesme eskizi oluştur.',false,4800)
 const active=candidates.find(([s,i])=>selected==='@s'+i)||candidates.at(-1)
 modal('Dizi tablosu','<form id="patternTable"><div class="pt-left">'+
  '<label class="field">Kaynak işlem<select name="source">'+candidates.map(([s,i])=>option(i,(i+1)+' · '+(s.node?.label||labelSpec(s))+' · '+profileInfo(s.profile))).join('')+'</select></label>'+
  '<label class="field">Tablo oluştur<select name="type">'+Object.entries(types).map(([k,s])=>option(k,s)).join('')+'</select></label>'+
  '<div class="fields">'+fields([['n','Sütun',3,''],['m','Satır',2,''],['dx','X adımı',15],['dy','Y adımı',15],['span','Toplam açı',360,'°'],['growth','Ölçek artışı',0,'%']])+
  '<label class="field full">Yerel yol · ΔX, ΔY (mm)<textarea name="path" rows="3">25;0\n25;20</textarea></label>'+
  '<label class="check full"><input type="checkbox" name="align" checked>Yönle birlikte döndür</label></div>'+
  '<div class="pt-actions">'+bt('generate','Tabloyu oluştur')+bt('import','CSV aç')+bt('csv','CSV indir')+'</div>'+
  '<div class="pt-table"><table><thead><tr><th>No</th><th>ΔX</th><th>ΔY</th><th>Açı °</th><th>Ölçek</th><th>Atla</th><th></th></tr></thead><tbody></tbody></table></div>'+
  '<input type="file" id="ptFile" accept=".csv,.txt" hidden><div class="pt-actions">'+bt('add','Satır ekle')+bt('remove','Diziyi kaldır')+'</div>'+
  '<p>Kaynak sabit kalır. Ofsetler yerel düzlemde mm, ölçek tüm yönlerde uygulanır. CSV son sütunundaki 1 ilgili satırı atlar.</p></div>'+
  '<div class="pt-result"><div class="pt-view"><canvas id="ptCanvas"></canvas><div class="pt-actions">'+bt('top','Üst')+bt('iso','İzometrik')+bt('fit','Sığdır')+'</div></div>'+
  '<div id="ptStatus"></div><div class="err" role="alert"></div><div class="pt-actions">'+bt('preview','Önizle')+btn('close','close','Vazgeç')+bt('apply','Uygula',true)+'</div></div></form>')
 const f=$('patternTable'),el=f.elements,dialog=$('modal'),table=q('tbody',f),error=q('.err',f),status=$('ptStatus')
 const stage=new CadView($('ptCanvas')),button=k=>q('[data-pat="'+k+'"]',f)
 let timer,seq=0,alive=true,pending=false,again=false,loaded=null
 dialog.addEventListener('close',()=>{alive=false;clearTimeout(timer);stage.destroy()},{once:true})
 const index=()=>Number(el.source.value)
 const op=()=>steps()[index()]
 const collect=()=>qa('tr',table).map(tr=>qa('input',tr).map((c,i)=>i===4?c.checked:c.valueAsNumber))
 function stats(){
  button('add').disabled=table.rows.length>=63
  qa('[data-pat=del]',table).forEach(x=>x.disabled=table.rows.length===1)
  for(const tr of table.rows)tr.classList.toggle('skip',q('input[type=checkbox]',tr).checked)
 }
 function rows(a){
  table.innerHTML=a.map((r,i)=>'<tr><td>'+(i+1)+'</td>'+r.slice(0,4).map((z,j)=>'<td><input type="number" step="any" required aria-label="Kopya '+(i+1)+' '+['X','Y','Açı','Ölçek'][j]+'" value="'+esc(Number.isFinite(z)?z:'')+'"></td>').join('')+'<td><input type="checkbox" aria-label="Kopya '+(i+1)+' atla" '+(r[4]?'checked':'')+'></td><td>'+bt('del','×')+'</td></tr>').join('')
  stats()
 }
 function seed(){
  const old=op().pattern
  rows(old?.type==='table'?old.copies:[blank(15)])
  button('remove').disabled=!old
 }
 function sync(){
  const type=el.type.value
  const show=(key,on,label)=>{
   const input=el[key],container=input.closest('label')
   input.disabled=!on;container.hidden=!on
   if(label)container.firstChild.textContent=label
  }
  const regular=['regular','stagger'].includes(type),radial=type==='radial'
  show('m',regular);show('n',type!=='guides',regular?'Sütun':'Toplam adet')
  for(const k of ['dx','dy'])show(k,regular||radial||type==='repeat',(radial?'Merkez Δ':'')+k[1].toUpperCase()+(radial?'':' adımı'))
  show('span',radial);show('align',radial||type==='path');show('path',type==='path');show('growth',type!=='repeat')
 }
 function mark(){
  clearTimeout(timer);seq++;loaded=null;button('apply').disabled=true;stats();error.textContent='';status.textContent='';stage.setMesh(null)
  timer=setTimeout(preview,350)
 }
 function candidate(){
  const p=clone(project)
  p.model.operations[index()].pattern={type:'table',copies:collect()}
  return p
 }
 async function preview(){
  clearTimeout(timer)
  if(!alive||!table.querySelector('input')||table.querySelector('input:invalid'))return
  if(pending){again=true;return}
  pending=true;const token=seq
  error.textContent='';status.textContent='Dizi hesaplanıyor…'
  try{
   const p=candidate(),out=await api('mesh',{model:p.model})
   if(token!==seq||!alive)return
   loaded=out;stage.setModel(out.model);stage.setMesh(out.mesh);button('apply').disabled=false
   const count=collect().filter(r=>!r[4]).length
   status.innerHTML=kv('Kaynak dahil',String(count+1)+' örnek')+kv('Yeni hacim',nice(out.mesh.volume/1000)+' cm³')
  }catch(e){if(alive&&token===seq){status.textContent='';error.textContent=errorText(e)}}
  finally{pending=false;if(again&&alive){again=false;preview()}}
 }
 f.onsubmit=e=>{e.preventDefault();preview()}
 f.oninput=e=>{
  const target=e.target
  if(target===el.type)sync()
  if(target===el.source){seed();mark()}
  if(table.contains(target))mark()
 }
 $('ptFile').onchange=async e=>{
  const file=e.target.files[0];e.target.value=''
  if(!file)return
  try{
   if(file.size>64000)throw Error('En fazla 64 kB CSV seç.')
   rows(parse(await file.text()));mark()
  }catch(err){error.textContent=errorText(err)}
 }
 f.onclick=async e=>{
  const k=e.target.closest('[data-pat]')?.dataset.pat
  if(!k||waiting)return
  try{
   if(['fit','iso','top'].includes(k))return stage.setView(k)
   if(k==='preview')return preview()
   if(k==='import')return $('ptFile').click()
   if(k==='csv'){
    if(q('input:invalid',table))throw Error('Tablodaki sayıları kontrol et.')
    const data='DX;DY;Angle;Scale;Skip\r\n'+collect().map(r=>r.map(Number).join(';')).join('\r\n')
    return download(new Blob([data],{type:'text/csv'}),'_dizi.csv')
   }
   if(k==='apply'||k==='remove'){
    if(k==='apply'&&!loaded)return
    const p=candidate()
    if(k==='remove')delete p.model.operations[index()].pattern
    f.inert=true
    if(await apply(p,'@s'+index(),true,'edit',true,k==='apply'?loaded:null))dialog.close()
    return
   }
   const a=collect()
   if(k==='del')a.splice(e.target.closest('tr').sectionRowIndex,1)
   if(k==='add'){const end=a.at(-1);a.push(blank(end[0]+15,end[1]))}
   if(k==='generate'){
    if(qa('.fields input:invalid',f).length)throw Error('Üretim ölçülerini gir.')
    rows(generate(el.type.value,values(f),op(),a))
   }else rows(a)
   mark()
   if(k==='add')table.rows[table.rows.length-1].querySelector('input').select()
  }catch(err){error.textContent=errorText(err)}
  finally{f.inert=false}
 }
 el.source.value=active[1]
 sync();seed();mark();preview()
}
return {open}
})()
