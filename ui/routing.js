/* Editable XYZ paths with exact tangent elbows and native solid sweeps. */
window.Routing=(()=>{
'use strict'
studioIcons.routeIcon='M3 6h7a4 4 0 0 1 4 4v4a4 4 0 0 0 4 4h3M3 11h6v3a9 9 0 0 0 9 9h3M3 4v9m18 3v7'
const kinds={pipe:'Rijit boru',hose:'Esnek hortum',conduit:'Elektrik borusu',cable:'Kablo',wire:'Tel',round:'Dairesel kesit',rect:'Dikdörtgen kesit',tray:'Kablo tavası',duct:'Kanal',ribbon:'Şerit kablo'}
const flexible=k=>['cable','wire','hose'].includes(k)
const rectangular=k=>['rect','tray','duct','ribbon'].includes(k)
const wall=k=>['pipe','hose','conduit','duct','tray'].includes(k)
const option=(value,label)=>'<option value="'+esc(value)+'">'+esc(label)+'</option>'
const btnR=(k,label,c='')=>'<button type="button" class="'+(c||'secondary')+'" data-route="'+k+'">'+label+'</button>'
const defaults={kind:'pipe',mode:'bend',points:[[0,0,0],[120,0,0],[120,90,0],[120,90,100]],d:16,w:20,h:12,t:2,extra:0,radius:26,roll:0}
const vec=a=>a.map(n=>+n.toFixed(4)).join(' / ')
function parse(s){
 const rows=s.trim().split(/\r?\n/).map(t=>t.trim()).filter(t=>t&&!/^x\s*[;,\s]\s*y\s*[;,\s]\s*z$/i.test(t)&&!t.startsWith('#'))
 if(rows.length<2||rows.length>32)throw Error('2–32 satırlı XYZ listesi seç.')
 return rows.map((t,i)=>{
  const col=t.includes(';')?t.split(';'):t.split(/\s+/).length===3?t.split(/\s+/):t.split(',')
  const p=col.map(x=>+x.trim().replace(',','.'))
  if(p.length!==3||p.some((n,j)=>!Number.isFinite(n)||Math.abs(n)>100000||!col[j].trim()))throw Error((i+1)+'. XYZ satırını kontrol et.')
  return p
 })
}
function open(){
 if(waiting||draft||edgeTool||$('editor')?.dataset.changed)return msg('Önce açık işlemi tamamla.')
 const edit=model().exchange?.route,assembly=mode==='assembly'
 const source=[]
 const name=id=>components().find(x=>x.id===id)?.name
 const add=(p,s)=>{if(Array.isArray(p)&&p.every(Number.isFinite))source.push([p,s+' · '+vec(p)])}
 if(getPlane())add(getPlane().origin,'Seçili yüz')
 for(const f of model().refs||[])add(f.plane?.origin,f.name)
 for(const c of mesh.components||[])add(c.position,name(c.id)||'Parça')
 for(const p of mesh.planes||[])add(p.origin,(name(p.component)||'')+' Yüz '+(p.face||p.id))
 modal('Güzergâh','<form id="routeForm"><div class="rt-editor">'+
  '<div class="fields"><label class="field">Hat türü<select name="kind">'+Object.entries(kinds).map(([k,v])=>option(k,v)).join('')+'</select></label>'+
  '<label class="field">Merkez hattı<select name="mode"><option value="bend">Teğet bükümler</option><option value="spline">Esnek eğri</option></select></label>'+
  fields([['d','Dış çap',16],['w','Genişlik',20],['h','Yükseklik',12],['t','Et kalınlığı',2],['roll','Kesit açısı',0,'°'],['radius','Büküm R',26],['extra','Toplam boy payı',0]])+'</div>'+
  '<h3>Noktalar · mm</h3><div class="rt-table"><table><thead><tr><th>No</th><th>X</th><th>Y</th><th>Z</th></tr></thead><tbody></tbody></table></div>'+
  '<div class="rt-actions">'+btnR('add','+ Ekle')+btnR('del','Sil')+btnR('up','Yukarı')+btnR('down','Aşağı')+btnR('reverse','Ters çevir')+'</div>'+
  '<label class="field">Seçili satıra modelden nokta aktar<select id="rtSource">'+option('','Yüz merkezi veya orijin seç…')+source.map(([p,s],i)=>option(i,s)).join('')+'</select></label>'+
  '<div class="rt-axis"><label class="field">Uçlar arası eksen sırası<select id="rtAxis">'+['XYZ','XZY','YXZ','YZX','ZXY','ZYX'].map(s=>option(s,s)).join('')+'</select></label>'+btnR('auto','Dik yol oluştur')+'</div>'+
  '<input id="rtFile" type="file" accept=".csv,.txt,.xyz,.json" hidden>'+
  '<div class="rt-actions">'+btnR('load','XYZ / Şablon aç')+btnR('points','XYZ indir')+btnR('template','Şablon indir')+'</div>'+
  '</div><div class="rt-result"><div class="rt-stage"><canvas id="rtView"></canvas>'+
  '<div class="rt-actions">'+btnR('iso','İzometrik')+btnR('top','Üst')+btnR('front','Ön')+btnR('fit','Sığdır')+'</div></div>'+
  '<div class="err" role="alert"></div><div id="rtStats"></div><div class="rt-breakdown"></div>'+
  '<div class="rt-actions">'+btnR('step','STEP')+btnR('csv','Malzeme CSV')+btnR('dxf','Boy resmi DXF')+
  btnR('insert',edit?'Hattı güncelle':assembly?'Montaja ekle':componentSession?'Bileşeni değiştir':'Yeni parça olarak aç','primary')+'</div></div></form>')
 const f=$('routeForm'),el=f.elements,error=q('.err',f),stats=$('rtStats'),dialog=$('modal')
 const stage=new CadView($('rtView')),table=q('tbody',f),list=q('.rt-breakdown',f)
 const button=k=>q('[data-route="'+k+'"]',f)
 let row=0,alive=true,timer,seq=0,result=null,pending=false,repeat=false,markers=[]
 dialog.addEventListener('close',()=>{alive=false;clearTimeout(timer);stage.destroy()},{once:true})
 const actionState=on=>{for(const k of ['csv','step','dxf','insert','template'])button(k).disabled=!on}
 const points=()=>qa('tr',table).map(tr=>qa('input',tr).map(z=>z.valueAsNumber))
 const select=i=>{
  row=i
  qa('tr',table).forEach((tr,j)=>tr.classList.toggle('rt-current',j===row))
  button('up').disabled=i<=0;button('down').disabled=i>=table.rows.length-1
  button('del').disabled=table.rows.length<=2;button('add').disabled=table.rows.length>=32
  stage.invalidate()
 }
 function rows(a,position=0){
  table.innerHTML=a.map((p,i)=>'<tr><td>'+(i+1)+'</td>'+p.map((n,j)=>'<td><input type="number" min="-100000" max="100000" step="any" aria-label="P'+(i+1)+' '+'XYZ'[j]+'" required value="'+esc(Number.isFinite(n)?n:'')+'"></td>').join('')+'</tr>').join('')
  select(position)
  table.rows[position]?.scrollIntoView({block:'nearest'})
 }
 function sync(){
  const kind=el.kind.value,rect=rectangular(kind)
  if(!flexible(kind))el.mode.value='bend'
  el.mode.disabled=!flexible(kind)
  for(const k of ['d','w','h','roll','t']){
   const hidden=k==='t'?!wall(kind):k==='d'?rect:!rect
   el[k].disabled=hidden;el[k].closest('label').hidden=hidden
  }
  el.radius.closest('label').firstChild.textContent=el.mode.value==='spline'?'En küçük R':'Büküm R'
 }
 function assign(route){
  const config={...defaults,...route}
  for(const k of Object.keys(defaults))if(k!=='points')el[k].value=config[k]
  sync();rows(config.points)
 }
 function overlay(ctx,v){
  if(!result)return
  markers=result.route.points.map(p=>v.project(p))
  ctx.save();ctx.strokeStyle='#2d749c99';ctx.setLineDash([5,4]);ctx.beginPath()
  markers.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();ctx.setLineDash([])
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='600 11px Arial'
  markers.forEach(([x,y],i)=>{
   ctx.fillStyle=i===row?'#ab5507':'#155799';ctx.strokeStyle='white';ctx.lineWidth=1.3
   ctx.beginPath();ctx.arc(x,y,9,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.fillStyle='white';ctx.fillText(i+1,x,y+.5)
  })
  ctx.restore()
 }
 $('rtView').addEventListener('click',e=>{
  const i=markers.findIndex(([x,y])=>Math.hypot(e.offsetX-x,e.offsetY-y)<12)
  if(i>=0)table.rows[i].querySelector('input').focus()
 })
 function data(){
  const r=values(f)
  return {...r,mode:el.mode.value,points:points()}
 }
 function mark(){
  clearTimeout(timer);seq++;result=null;actionState(false);error.textContent='';list.innerHTML='';stats.innerHTML='';markers=[];stage.setMesh(null)
  timer=setTimeout(preview,340)
 }
 async function preview(){
  clearTimeout(timer)
  if(!alive||!f.checkValidity())return
  if(pending){repeat=true;return}
  const index=seq
  pending=true;stats.textContent='Hat hesaplanıyor…'
  try{
   const out=await api('routing',{route:data()})
   if(index!==seq||!alive)return
   result=out
   stage.overlay=overlay;stage.setMesh(out.mesh)
   stats.innerHTML=kv('Merkez hattı',nice(out.length)+' mm')+kv('Paylı boy',nice(out.cut)+' mm')+kv('Malzeme hacmi',nice(out.volume/1000)+' cm³')
   const details=out.pieces.map(p=>'<tr><td>'+({line:'Düz',bend:'Büküm',spline:'Esnek eğri'})[p.kind]+'</td><td>'+nice(p.start)+'</td><td>'+nice(p.end)+'</td><td>'+nice(p.length)+'</td><td>'+(p.angle?nice(p.angle)+'°':p.minRadius?'R ≈ '+nice(p.minRadius):'—')+'</td></tr>')
   list.innerHTML='<table><thead><tr><th>Bölüm</th><th>Başlangıç</th><th>Bitiş</th><th>Boy (mm)</th><th>Açı / R</th></tr></thead><tbody>'+details.join('')+'</tbody></table>'
   actionState(true)
  }catch(e){if(index===seq&&alive){stats.textContent='';error.textContent=errorText(e)}}
  finally{pending=false;if(repeat&&alive){repeat=false;preview()}}
 }
 table.onfocusin=e=>select(e.target.closest('tr').sectionRowIndex)
 table.onclick=e=>{const tr=e.target.closest('tr');if(tr)select(tr.sectionRowIndex)}
 f.onsubmit=e=>{e.preventDefault();preview()}
 f.oninput=e=>{
  if(!e.target.name&&!table.contains(e.target))return
  if(e.target===el.kind||e.target===el.mode)sync()
  mark()
 }
 $('rtSource').onchange=e=>{
  if(e.target.value==='')return
  const a=points();a[row]=source[+e.target.value][0].map(n=>+n.toFixed(7));e.target.value=''
  rows(a,row);mark()
 }
 $('rtFile').onchange=async e=>{
  const file=e.target.files[0];e.target.value=''
  if(!file)return
  try{
   if(file.size>65536)throw Error('En fazla 64 kB dosya seç.')
   const s=(await file.text()).replace(/^\uFEFF/,'')
   if(file.name.toLowerCase().endsWith('.json')){
    const template=JSON.parse(s)
    if(template.version!==1||!template.route)throw Error('Geçerli bir hat şablonu seç.')
    const out=await api('routing',{route:template.route})
    assign(out.route)
   }else rows(parse(s))
   mark();preview()
  }catch(err){error.textContent=err instanceof SyntaxError?'Şablon bozuk.':errorText(err)}
 }
 function editPoint(k){
  const a=points()
  let next=row
  if(k==='add'){
   const p=a[row],b=a[row+1]
   a.splice(row+1,0,b?p.map((n,j)=>(n+b[j])/2):p.map((n,j)=>n+p[j]-a[row-1][j]));next++
  }else if(k==='del'){a.splice(row,1);next=Math.min(row,a.length-1)}
  else if(k==='up'||k==='down'){next+=k==='up'?-1:1;[a[next],a[row]]=[a[row],a[next]]}
  else if(k==='reverse'){a.reverse();next=a.length-1-row}
  else if(k==='auto'){
   const route=[a[0]],target=a.at(-1)
   for(const ch of $('rtAxis').value){
    const j='XYZ'.indexOf(ch)
    if(route.at(-1)[j]===target[j])continue
    const p=route.at(-1).slice();p[j]=target[j];route.push(p)
   }
   if(route.length<2)throw Error('Uç noktalar farklı olmalı.')
   a.splice(0,a.length,...route);next=0
  }
  rows(a,next);mark()
 }
 async function insert(){
  if(!edit&&!assembly&&!canReplace())return
  if(!edit&&componentSession&&!confirm('Düzenlenen bileşenin yerine hattı kullanmak istiyor musun?'))return
  const out=await api('routing',{route:result.route,insert:true})
  if(!alive)return
  const part={version:8,name:kinds[result.route.kind],model:out.model}
  let p=part,id='stock',how='reset'
  if(edit){p=clone(project);p.model.exchange=part.model.exchange;how='edit'}
  if(assembly){
   p=clone(project);const c=makeComponent(part,true);p.model.components.push(c);id=c.id;how='edit'
  }
  if(await apply(p,id,true,how,true)){
   dialog.close()
   if(how==='reset'){dirty=true;nameBar()}
   msg(assembly?'Hat sabit bileşen olarak eklendi.':'Güzergâh kaydedildi.')
  }
 }
 f.onclick=async e=>{
  const key=e.target.closest('[data-route]')?.dataset.route
  if(!key||waiting)return
  try{
   if(key==='load')return $('rtFile').click()
   if(['iso','top','front','fit'].includes(key))return stage.setView(key)
   if(['up','down','add','del','reverse','auto'].includes(key))return editPoint(key)
   if(!f.reportValidity())return
   if(key==='points'){
    const csv='X;Y;Z\r\n'+points().map(row=>row.join(';')).join('\r\n')+'\r\n'
    return download(new Blob([csv],{type:'text/csv'}),'_XYZ.csv')
   }
   if(!result)return
   if(key==='template')return download(new Blob([JSON.stringify({version:1,route:result.route},null,2)],{type:'application/json'}),'_hat.json')
   f.inert=true
   if(key==='insert')return await insert()
   const blob=await api('routing',{route:result.route,fmt:key},true)
   if(alive)download(blob,(key==='csv'?'_malzeme':key==='dxf'?'_boy':'_hat')+'.'+key)
  }catch(err){error.textContent=errorText(err)}
  finally{f.inert=false}
 }
 assign(edit||defaults);actionState(false);preview()
}
return {open}
})()
