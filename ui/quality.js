/* Local inspection records. A saved measurement never follows a modified model. */
window.Quality=(()=>{
'use strict'
const fmt=x=>x==null?'':x.toLocaleString('tr-TR',{maximumFractionDigits:6,useGrouping:false})
const text=x=>typeof x==='string'?x.trim().slice(0,64):''
const number=x=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<=1e8?x:null
const keys=['lo','hi','a','b'],heads=['Alt sapma','Üst sapma','A','B']
function properties(p){
 const s=p?.quality
 if(!s||!Array.isArray(s.rows)||s.rows.length>800||!(/^[a-f0-9]{64}$/.test(s.stamp)))return {quality:undefined}
 const rows=s.rows.map(r=>Object.fromEntries(keys.map(k=>[k,number(r?.[k])])))
 return {quality:{stamp:s.stamp,rows,first:Number.isInteger(s.first)&&s.first>=1&&s.first<=900?s.first:1,
  lot:text(s.lot),by:text(s.by),date:text(s.date)}}
}
async function signature(){
 const data=new TextEncoder().encode(JSON.stringify([model(),project.drawings?.sheets.map(s=>s.items),project.metadata?.revision]))
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),i=>i.toString(16).padStart(2,'0')).join('')
}
function collect(top){
 const groups=[],rows=[]
 let missing=0
 function group(name,point,items){
  const g=groups.length
  groups.push({name,point,g})
  items.forEach(([attr,value,lo=null,hi=null],i)=>rows.push({g,i,attr,name,value:+value.toFixed(6),lo,hi,a:null,b:null}))
 }
 const [x,y,r,t]=top.bounds,S=mesh.camModel,stock=S?.stock,z=mesh.bounds
 const base=stock?.type==='disc'?[['Çap',stock.w]]:[['Dış X',z[1][0]-z[0][0]],['Dış Y',z[1][1]-z[0][1]]]
 base.push(['Dış Z',z[1][2]-z[0][2]])
 if(stock?.type==='rect'&&stock.r)base.push(['Köşe R',stock.r])
 group('Gövde',[(x+r)/2,y],base)
 for(const f of S?.features||[]){
  const hole=f.type==='hole',data=[['Merkez X',f.x],['Merkez Y',f.y]]
  if(hole)data.push(['Çap',f.d])
  else{data.push(['Genişlik',f.w],['Yükseklik',f.h]);if(f.r)data.push(['Köşe R',f.r])}
  if(!f.through)data.push(['Derinlik',f.depth])
  group((hole?'Delik':'Cep')+(f.through?' · geçişli':''),[f.x,-f.y],data)
 }
 const same=(p,q)=>p.length===q.length&&p.every((n,i)=>Math.abs(n-q[i])<1e-5)
 const attrs={dia:'Çap',radius:'Yarıçap',hole:'Delik çapı',x:'Yatay',y:'Düşey',aligned:'Hizalı'}
 for(const [index,s] of (project.drawings?.sheets||[]).entries()){
  for(const e of s.items){
   if(e.view!=='top'||!Object.hasOwn(attrs,e.tool)||e.tol==='ref')continue
   const circle=['dia','radius','hole'].includes(e.tool),refs=circle?top.centers:top.anchors
   if(groups.length>=100||!e.points.every(p=>refs.some(v=>same(p,v)))){missing++;continue}
   const [a,b]=e.points,p=circle?a.slice(0,2):[(a[0]+b[0])/2,(a[1]+b[1])/2]
   const dim=circle?a[2]/(e.tool==='radius'?2:1):e.tool==='aligned'?Math.hypot(a[0]-b[0],a[1]-b[1]):Math.abs(a[e.tool==='x'?0:1]-b[e.tool==='x'?0:1])
   const tol=e.tol==='sym'?[-Math.abs(e.up),Math.abs(e.up)]:['pair','limits'].includes(e.tol)?[e.low,e.up]:[]
   group('Pafta '+(index+1),p,[[attrs[e.tool],dim,...tol]])
  }
 }
 return {groups,rows,missing}
}
function outcome(r,key){
 if(r.lo!=null&&r.hi!=null&&r.lo>r.hi)return 'Hatalı sınır'
 if(r[key]==null)return 'Bekliyor'
 if(r.lo==null||r.hi==null)return 'Limit yok'
 return r[key]<r.value+r.lo-1e-9||r[key]>r.value+r.hi+1e-9?'Ret':'Uygun'
}
function sheet(top,groups,start,first,current=-1){
 const [l,u,r,b]=top.bounds,s=Math.min(450/(r-l||1),310/(b-u||1)),dx=310-s*(l+r)/2,dy=196-s*(u+b)/2
 const dots=groups.slice(start,start+12).map(o=>({...o,x:o.point[0]*s+dx,y:o.point[1]*s+dy})).sort((a,b)=>a.x-b.x)
 const pins=[]
 for(const line of [dots.slice(0,Math.ceil(dots.length/2)),dots.slice(Math.ceil(dots.length/2))]){
  const left=pins.length===0
  line.sort((a,b)=>a.y-b.y).forEach(({x,y,g,name},i)=>{
   const a=left?32:588,h=196+(i-(line.length-1)/2)*57,c=g===current?'#a84308':'#1362a1'
   pins.push('<g data-qgroup="'+g+'"><title>'+esc(name)+'</title><path d="M'+x+' '+y+'L'+(left?68:552)+' '+h+'H'+a+'" stroke="'+c+'" stroke-width="1.5" fill="none"/><circle cx="'+x+'" cy="'+y+'" r="3.5" fill="'+c+'"/><circle cx="'+a+'" cy="'+h+'" r="19" stroke="'+c+'" stroke-width="2" fill="'+(g===current?'#ffebce':'white')+'"/><text x="'+a+'" y="'+(h+5)+'" fill="'+c+'" font-family="Arial" font-size="16" text-anchor="middle" font-weight="bold">'+(first+g)+'</text></g>')
  })
 }
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 620 392"><rect width="620" height="392" fill="white"/><g fill="none" stroke="#263e52" transform="translate('+dx+' '+dy+') scale('+s+')" stroke-width="'+(1.8/s)+'"><path d="'+esc(top.visible)+'"/><path stroke-dasharray="'+4/s+' '+5/s+'" opacity=".52" d="'+esc(top.hidden)+'"/></g>'+pins.join('')+'</svg>'
}
async function open(){
 if(waiting||mode==='assembly')return msg('Kalite kontrol için tek parça aç.',true)
 let top,stamp
 busy(true)
 try{[top,stamp]=await Promise.all([api('drawing',{model:model()}).then(d=>d.top),signature()])}
 catch(e){return msg(errorText(e),true)}
 finally{busy(false)}
 const {rows,groups,missing}=collect(top),prior=properties(project).quality
 let stale=!!prior&&(prior.stamp!==stamp||prior.rows.length!==rows.length)
 const current=stale?null:prior,meta=project.metadata||{}
 if(current)rows.forEach((r,i)=>Object.assign(r,current.rows[i]))
 let first=current?.first||1,page=0,focus=0
 const date=new Date(),today=new Date(+date-date.getTimezoneOffset()*60000).toISOString().slice(0,10)
 const warning=stale?'<div id="qcStale">Parça veya pafta değişti. Eski ölçümler bu parçaya uygulanmadı. <button type="button" id="qcReset">Yeni kontrol başlat</button></div>':''
 const header=['No','Özellik','Anma',...heads,'B − A']
 const input=(k,title,v)=>'<label>'+title+'<input type="text" maxlength="64" id="qc'+k+'" value="'+esc(v)+'"></label>'
 const table=rows.map((r,i)=>'<tr data-i="'+i+'"><td></td><td>'+esc(r.name)+'<span>'+esc(r.attr)+'</span></td><td>'+fmt(r.value)+'</td>'+keys.map((k,j)=>'<td><input aria-label="'+esc(r.attr+' '+heads[j])+'" data-field="'+k+'" type="number" min="-100000000" max="100000000" step="any" value="'+(r[k]??'')+'"></td>').join('')+'<td></td></tr>').join('')
 modal('Kalite kontrol · mm',`<form id="qcEditor">${warning}
 <div class="qcInfo">${input('Lot','Parti / numune',current?.lot||'')+input('Inspector','Kontrol eden',current?.by||'')}
 <label>Tarih<input type="date" id="qcDate" value="${esc(current?.date||today)}"></label>
 <label>İlk balon<input type="number" min="1" max="900" id="qcFirst" required value="${first}"></label></div>
 <div class="qcBody"><section><div id="qcSketch"></div>
 <div class="qcPager"><button type="button" id="qcPrev">Önceki</button><span></span><button type="button" id="qcNext">Sonraki</button></div>
 <div class="qcLimit"><label>Genel ±<input type="number" step="any" min="0" max="100000000" id="qcTol"></label>
 <button type="button" id="qcFill">Boş sınırlara uygula</button></div>
 <small>Alt ve üst sapmalar işaretlidir. A ilk numune, B karşılaştırma ölçüsüdür. X ve Y parça koordinatlarıdır.</small>
 <strong id="qcResult"></strong><div id="qcDetail"></div>
 ${missing?'<small>'+missing+' üst görünüş ölçüsü eşleşmedi veya sınırı aştı.</small>':''}
 </section><div class="qcTable"><table><thead><tr>${header.map(x=>'<th>'+x+'</th>').join('')}</tr></thead><tbody>${table}</tbody></table></div></div>
 <div class="qcButtons"><span id="qcFeedback" role="status"></span><button type="button" id="qcSVG">SVG</button><button type="button" id="qcCSV">CSV</button><button type="button" id="qcReport">İlk numune raporu</button><button class="primary" type="submit">Projeye uygula</button></div></form>`)
 const f=$('qcEditor'),sketch=$('qcSketch'),trs=qa('tbody tr',f),fb=$('qcFeedback'),pager=q('.qcPager span',f)
 const label=r=>(first+r.g)+'.'+(r.i+1),key=r=>r.g===rows[focus].g
 const lock=value=>{for(const el of qa('.qcButtons button,input',f))el.disabled=value}
 if(stale){
  lock(true)
  $('qcReset').onclick=()=>{stale=false;$('qcStale').remove();lock(false)}
 }
 function render(){
  sketch.innerHTML=sheet(top,groups,page,first,rows[focus].g)
  $('qcPrev').disabled=page===0;$('qcNext').disabled=page+12>=groups.length
  pager.textContent='Üst · '+(1+page/12)+' / '+Math.ceil(groups.length/12)
  trs.forEach((tr,i)=>{tr.cells[0].textContent=label(rows[i]);tr.classList.toggle('active',key(rows[i]))})
  detail()
 }
 function detail(){
  const r=rows[focus],s=r.lo==null||r.hi==null?'Sapma girilmedi':fmt(r.value+r.lo)+' … '+fmt(r.value+r.hi)+' mm'
  $('qcDetail').textContent=label(r)+' · '+r.attr+' · '+s+' / A '+outcome(r,'a')+' / B '+outcome(r,'b')
 }
 function pick(i,scroll){
  focus=i;page=Math.floor(rows[i].g/12)*12;render()
  if(scroll)trs[i].scrollIntoView({block:'nearest'})
 }
 function refresh(i){
  const r=rows[i],tr=trs[i]
  for(const k of ['a','b']){
   const el=q('[data-field='+k+']',tr)
   el.dataset.result=el.title=outcome(r,k)
  }
  tr.cells[7].textContent=r.b==null||r.a==null?'':fmt(r.b-r.a)
 }
 function summary(){
  const counts=k=>['Uygun','Ret'].map(v=>rows.filter(r=>outcome(r,k)===v).length)
  $('qcResult').textContent=rows.length+' ölçü · '+['a','b'].map(k=>{const [ok,no]=counts(k);return k.toUpperCase()+' '+ok+' uygun, '+no+' ret'}).join(' · ')
  detail()
 }
 const byGroup=g=>pick(rows.findIndex(r=>r.g===g),true)
 $('qcNext').onclick=()=>byGroup(page+12);$('qcPrev').onclick=()=>byGroup(page-12)
 sketch.onclick=e=>{const g=e.target.closest('[data-qgroup]');if(g)byGroup(+g.dataset.qgroup)}
 f.onfocusin=e=>{const tr=e.target.closest('tr[data-i]');if(tr)pick(+tr.dataset.i,false)}
 f.onclick=e=>{const tr=e.target.closest('tr[data-i]');if(tr)pick(+tr.dataset.i,false)}
 f.oninput=e=>{
  fb.textContent=''
  const x=e.target
  if(x.id==='qcFirst'&&x.checkValidity()){first=x.valueAsNumber;render()}
  const tr=x.closest('tr[data-i]')
  if(!tr)return
  const i=+tr.dataset.i
  rows[i][x.dataset.field]=number(x.valueAsNumber);refresh(i);summary()
 }
 $('qcFill').onclick=()=>{
  const t=number($('qcTol').valueAsNumber)
  if(t==null||t<0){$('qcTol').focus();return}
  rows.forEach((r,i)=>{
   if(r.lo!=null||r.hi!=null)return
   r.lo=-t;r.hi=t
   q('[data-field=lo]',trs[i]).value=-t;q('[data-field=hi]',trs[i]).value=t
   refresh(i)
  })
  summary()
 }
 function valid(){
  if(stale||!f.reportValidity())return false
  const i=rows.findIndex(r=>r.lo!=null&&r.hi!=null&&r.lo>r.hi)
  if(i>=0){pick(i,true);fb.textContent='Alt sapma üst sapmayı aşıyor.';return false}
  return true
 }
 const info=()=>({lot:text($('qcLot').value),date:$('qcDate').value,by:text($('qcInspector').value)})
 const cols=[...header,'A sonucu','B sonucu']
 const values=r=>[label(r),r.name+' · '+r.attr,fmt(r.value),...keys.map(k=>fmt(r[k])),r.a!=null&&r.b!=null?fmt(r.b-r.a):'',outcome(r,'a'),outcome(r,'b')]
 $('qcCSV').onclick=()=>{
  if(!valid())return
  const {lot,date,by}=info()
  const cell=s=>'"'+String(s).replace(/^([\s]*[=+@-])/,"'$1").replaceAll('"','""')+'"'
  const num=s=>/^-?\d+(,\d+)?$/.test(s)?s:cell(s)
  const head=[...cols,'Parça','Resim no','Revizyon','Parti','Tarih','Kontrol eden'].map(cell)
  const csv=rows.map(r=>[...values(r).map((v,i)=>i>=2&&i<=7?num(v):cell(v)),...[project.name,meta.number||'',meta.revision||'',lot,date,by].map(cell)])
  download(new Blob(['\uFEFF'+[head,...csv].map(r=>r.join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'_kontrol.csv')
 }
 $('qcSVG').onclick=()=>{if(valid())download(new Blob([sheet(top,groups,page,first)],{type:'image/svg+xml'}),'_balon_'+(1+page/12)+'.svg')}
 $('qcReport').onclick=()=>{
  if(!valid())return
  const {lot,by,date}=info()
  const title=[project.name,meta.number,meta.revision&&'Rev. '+meta.revision,date,lot,by].filter(Boolean).map(esc).join(' · ')
  const blocks=[]
  for(let i=0;i<groups.length;i+=12){
   const body=rows.filter(r=>r.g>=i&&r.g<i+12).map(r=>'<tr>'+values(r).map(v=>'<td class="'+(v==='Ret'?'no':'')+'">'+esc(v)+'</td>').join('')+'</tr>').join('')
   blocks.push('<section><h2>İlk numune kontrolü · mm</h2><p>'+title+'</p>'+sheet(top,groups,i,first)+'<table><thead><tr>'+cols.map(c=>'<th>'+esc(c)+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody></table></section>')
  }
  const doc='<!doctype html><html lang="tr"><meta charset="utf-8"><title>İlk numune kontrolü</title><style>body{max-width:980px;margin:auto;color:#243b55;font:14px Arial}table{width:100%;border-collapse:collapse;font-size:12px}td,th{padding:5px;border:1px solid #afc3d3;text-align:right}td:nth-child(2){text-align:left}th{background:#e4eef8}svg{display:block;max-width:570px;margin:auto}.no{color:#a31a0d;font-weight:bold}section+section{break-before:page}tr{break-inside:avoid}@media print{td,th{font-size:8pt;padding:3px}svg{max-width:115mm}}</style><body>'+blocks.join('')+'</body></html>'
  download(new Blob([doc],{type:'text/html;charset=utf-8'}),'_ilk_numune.html')
 }
 f.onsubmit=e=>{
  e.preventDefault();if(!valid())return
  project.quality={stamp,first,...info(),rows:rows.map(({lo,hi,a,b})=>({lo,hi,a,b}))}
  dirty=true;nameBar();$('modal').close();msg('Ölçümler projeye uygulandı. Ctrl+S ile kaydet.')
 }
 rows.forEach((r,i)=>refresh(i));render();summary()
}
return {properties,open}
})()
