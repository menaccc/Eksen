/* Electrical documents are stored in each .eksen. Names may change; edges use stable IDs. */
window.Electrical8=(()=>{
'use strict'
const types={
 supply:['Kaynak','G','+,−','M-15 0H-10 M10 0H15 M0-10a10 10 0 1 0 .01 0 M-6 0H-1 M-3.5-2.5V2.5 M2 0H6'],
 terminal:['Klemens','X','1,2,3,4','M-15 0H15 M-7-7H7V7H-7Z M-5 5L5-5'],
 fuse:['Sigorta','F','1,2','M-15 0H15 M-9-5H9V5H-9Z'],
 switch:['Anahtar','S','1,2','M-15 0H-8L7-9 M7 0H15 M5 0h2'],
 relay:['Röle','K','A1,A2,11,14','M-15 0H-10 M10 0H15 M-10-7H10V7H-10Z M-7 7L7-7'],
 motor:['Motor','M','U,V,W','M0-11a11 11 0 1 0 .01 0 M-5 5V-5L0 0L5-5V5'],
 sensor:['Sensör','B','1,2,3','M0-10L10 0 0 10-10 0Z M0 0H13 M-5-3V3'],
 connector:['Soket','J','1,2,3','M-13-6H-3V6H-13 M-3-3H5 M-3 3H5 M7-7H13V7H7'],
 drive:['Sürücü','A','1,2,3,4','M-12-8H12V8H-12Z M-12 8L12-8 M-8-4H-2 M2 4H8'],
 lamp:['Lamba','H','1,2','M0-10a10 10 0 1 0 .01 0 M-7-7L7 7 M-7 7L7-7']
}
const shades={blue:['Mavi','#1364af'],red:['Kırmızı','#bb3545'],black:['Siyah','#303b4e'],green:['Yeşil','#208363'],purple:['Mor','#7854af'],orange:['Turuncu','#bd5a14']}
const views={scheme:'Şema',panel:'Pano',term:'Klemensler',route:'3B hatlar',board:'Kart',check:'Denetim'}
const uid=()=>crypto.randomUUID().replaceAll('-','').slice(0,16)
const text=(v,n=64)=>typeof v==='string'?v.slice(0,n).trim():''
const pins=d=>d.pins.split(',').map(s=>s.trim()).filter(Boolean)
const safe=(o,k)=>typeof k==='string'&&Object.hasOwn(o,k)
const num=(v,b=0)=>Number.isFinite(v)&&Math.abs(v)<=1e5?v:b
const devDefault={id:'',tag:'',type:'terminal',pins:'1,2',title:'',maker:'',code:'',match:'',x:20,y:30,w:40,h:50,d:35,px:50,py:50,ox:0,oy:0,oz:0,spacing:0}
const wireDefault={id:'',name:'',a:'',b:'',pa:'',pb:'',cable:'',core:'',colour:'blue',area:1,dia:2,extra:0,radius:5,points:'',method:'direct'}
const boardDefault={ref:'',part:'',side:'top',x:0,y:0,w:4,h:3,d:2,angle:0}
const clean=(a,p)=>Object.fromEntries(Object.keys(p).map(k=>[k,typeof p[k]==='number'?num(a?.[k],p[k]):text(a?.[k],k==='points'?2400:k==='pins'?180:64)]))
const blank=()=>({v:1,devices:[],wires:[],mode:'multi',panel:{w:400,h:300,t:3},board:{w:100,h:80,t:1.6,estimated:false,items:[]}})
function properties(p){
 const s=p?.electrical
 if(s?.v!==1||!Array.isArray(s.devices)||s.devices.length>64||!Array.isArray(s.wires)||s.wires.length>128)return {}
 const c=blank()
 if(['multi','single','mixed'].includes(s.mode))c.mode=s.mode
 for(const v of s.devices){
  const item=clean(v,devDefault)
  if(!/^[a-zA-Z0-9_-]+$/.test(item.id)||!safe(types,item.type)||pins(item).length>24)return {}
  c.devices.push(item)
 }
 for(const v of s.wires){
  const wire=clean(v,wireDefault)
  if(!/^[a-zA-Z0-9_-]+$/.test(wire.id)||!safe(shades,wire.colour)||!['direct','XYZ','ZXY','YZX','manual'].includes(wire.method))return {}
  c.wires.push(wire)
 }
 if(new Set([...c.devices,...c.wires].map(a=>a.id)).size!==c.devices.length+c.wires.length)return {}
 c.panel=clean(s.panel,c.panel)
 if(Array.isArray(s.board?.items)&&s.board.items.length<=1000){
  c.board={...clean(s.board,{w:100,h:80,t:1.6}),items:s.board.items.map(v=>clean(v,boardDefault)),estimated:!!s.board.estimated}
 }
 return {electrical:c}
}
const inp=(k,l,v,kind='text',wide=false)=>`<label class="e8field ${wide?'wide':''}">${l}<input name="${k}" type="${kind}" value="${esc(v??'')}" ${kind==='number'?'step="any" required':'maxlength="'+(k==='pins'?180:64)+'"'}></label>`
const met=(src,k,l)=>inp(k,l,src[k],'number')
const opt=(v,label,sel)=>`<option value="${esc(v)}" ${v===sel?'selected':''}>${esc(label)}</option>`
const choose=(k,l,v,pairs,full=false)=>`<label class="e8field ${full?'wide':''}">${l}<select name="${k}">${pairs.map(([key,t])=>opt(key,t,v)).join('')}</select></label>`
const button=(k,l,cl='')=>`<button type="button" data-e8="${k}" class="${cl}">${l}</button>`
const block=(title,...fields)=>'<h3>'+title+'</h3><div class="e8fields">'+fields.join('')+'</div>'
const table=rows=>'<table><thead><tr>'+rows[0].map(t=>'<th>'+esc(t)+'</th>').join('')+'</tr></thead><tbody>'+rows.slice(1).map(row=>'<tr>'+row.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
const csv=arr=>'\uFEFF'+arr.map(row=>row.map(x=>'"'+(typeof x==='string'?x.replace(/^[\s]*[=+@-]/,"'$&"):String(x)).replaceAll('"','""')+'"').join(';')).join('\r\n')
const blob=(s,type)=>new Blob([s],{type})
const icon=t=>`<svg width="32" height="24" viewBox="-16 -12 32 24"><path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" d="${types[t][3]}"/></svg>`
const attr=(x,y,str,size=13,weight=400,fill='#1c405f',align='start')=>`<text x="${x}" y="${y}" fill="${fill}" font-weight="${weight}" text-anchor="${align}" font-size="${size}">${esc(str)}</text>`
const rect=(x,y,w,h,c,stroke='#a9bdcf',rad=4)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rad}" fill="${c}" stroke="${stroke}" stroke-width="1.4"/>`
const svg=(w,h,inside,cls='')=>`<svg xmlns="http://www.w3.org/2000/svg" class="${cls}" viewBox="0 0 ${w} ${h}" font-family="Segoe UI,Arial,sans-serif" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#fff"/>${inside}</svg>`
const tidy=(v,n)=>v.length<=n?v:v.slice(0,n-1)+'…'
function transform(point,c){
 let p=point.slice()
 for(let i=0;i<3;i++){
  const j=(i+1)%3,k=(i+2)%3,t=c.rotation[i]*Math.PI/180,u=Math.sin(t),v=Math.cos(t)
  ;[p[j],p[k]]=[p[j]*v-p[k]*u,p[j]*u+p[k]*v]
 }
 return p.map((n,i)=>n+c.position[i])
}
function open(){
 const layout=properties(project).electrical||blank(),ds=layout.devices,ws=layout.wires,P=layout.panel,B=layout.board
 let tab='scheme',sel=ds[0]?.id,one=null,drag=null,boardIndex=0,delta=[],viewer=null,gen=0,report=null,live=true
 const by=id=>ds.find(d=>d.id===id), wire=id=>ws.find(w=>w.id===id)
 const ref=(id,pin)=>(by(id)?.tag||'?')+' / '+pin
 const comp=id=>mesh.components?.find(x=>x.id===id)
 const used=(d,pin)=>ws.filter(w=>w.a===d.id&&w.pa===pin||w.b===d.id&&w.pb===pin)
 const pinIndex=(d,pin)=>pins(d).indexOf(pin)
 const symbolHeight=d=>Math.max(72,48+20*pins(d).length)
 const combo=()=>ds.map(d=>[d.id,d.tag])
 const replace=(label,series,key)=>{let i=1;while(series.some(s=>s[key]===label+i))i++;return label+i}
 function addDevice(type){
  if(ds.length>=64)throw Error('En fazla 64 sembol.')
  const i=ds.length
  const d={...devDefault,type,id:uid(),tag:replace(types[type][1],ds,'tag'),pins:types[type][2],
    x:40+260*(i%4),y:40+165*Math.floor(i/4),px:45+i%5*75,py:45+Math.floor(i/5)*80}
  ds.push(d);sel=d.id;one=null
 }
 function addWire(a,b,pa,pb){
  if(!a||!b)throw Error('Önce iki sembol yerleştir.')
  if(ws.length>=128)throw Error('En fazla 128 tel.')
  if(a===b&&pa===pb)throw Error('Farklı uçları seç.')
  const w={...wireDefault,id:uid(),name:replace('W',ws,'name'),a,b,pa:pa||pins(by(a))[0],pb:pb||pins(by(b))[0]}
  ws.push(w);sel=w.id;one=null
 }
 function anchor(id,pin){
  const d=by(id)
  if(!d||pinIndex(d,pin)<0)throw Error('Uç veya cihaz bulunamadı.')
  const face=[d.ox+pinIndex(d,pin)*d.spacing,d.oy,d.oz]
  if(!d.match)return [d.px+face[0],d.py+face[1],d.d+face[2]]
  const c=comp(d.match)
  if(!c)throw Error('Montaj eşlemesi kayıp.')
  return transform(face,c)
 }
 function route(w){
  const a=anchor(w.a,w.pa),b=anchor(w.b,w.pb),points=[a]
  if(w.method==='manual'){
   for(const row of w.points.split('\n').filter(r=>r.trim())){
    const col=row.trim().split(/[;\s]+/).map(x=>+x.replace(',','.'))
    if(col.length!==3||!col.every(Number.isFinite))throw Error('Ara noktada X Y Z gir.')
    points.push(col)
   }
   points.push(b)
  }else if(w.method==='direct')points.push(b)
  else for(const ch of w.method){
   const i='XYZ'.indexOf(ch),p=points.at(-1).slice()
   if(Math.abs(b[i]-p[i])<1e-7)continue
   p[i]=b[i];points.push(p)
  }
  return {points,d:w.dia,kind:w.cable?'cable':'wire',radius:w.radius,extra:w.extra,mode:'bend'}
 }
 function originLabel(d){
  if(d.match)return components().find(c=>c.id===d.match)?.name||'Eşleşme kayıp'
  return 'Pano'
 }
 function issues(){
  const arr=[],tags=new Set(),assigned=new Map(),numbers=new Set(),edges=new Set(),cores=new Set()
  const alert=(o,m)=>arr.push([o.tag||o.name||'—',m,o.id])
  for(const d of ds){
   const key=d.tag.trim().toUpperCase()
   if(!key||tags.has(key))alert(d,'Cihaz etiketi boş veya yinelenmiş.')
   tags.add(key)
   const pp=pins(d)
   if(!pp.length||pp.length>24||new Set(pp).size!==pp.length)alert(d,'1–24 farklı uç tanımla.')
   if(d.match){
    if(!comp(d.match))alert(d,'3B bileşen bulunamadı.')
    if(assigned.has(d.match))alert(d,'3B bileşen '+assigned.get(d.match)+' ile de eşlendi.')
    assigned.set(d.match,d.tag)
   }
   if(Math.min(d.w,d.h,d.d)<=0||Math.min(d.px-d.w/2,P.w-d.px-d.w/2,d.py-d.h/2,P.h-d.py-d.h/2)<0)alert(d,'Cihaz ölçüsü geçersiz veya pano dışında.')
   for(const other of ds.slice(0,ds.indexOf(d))){
    if(Math.abs(d.px-other.px)<(d.w+other.w)/2&&Math.abs(d.py-other.py)<(d.h+other.h)/2)alert(d,'Panoda '+other.tag+' ile çakışma.')
   }
   for(const p of pp)if(!used(d,p).length)alert(d,p+' ucu boşta.')
  }
  for(const w of ws){
   if(!w.name.trim()||numbers.has(w.name))alert(w,'Tel numarası boş veya yinelenmiş.')
   numbers.add(w.name)
   if(!by(w.a)||!by(w.b)||!pins(by(w.a)).includes(w.pa)||!pins(by(w.b)).includes(w.pb))alert(w,'Cihaz veya uç kayıp.')
   const pair=[w.a+'-'+w.pa,w.b+'-'+w.pb].sort()
   if(pair[0]===pair[1])alert(w,'İki uç aynı.')
   const key=JSON.stringify(pair)
   if(edges.has(key))alert(w,'Bağlantı yinelenmiş.')
   edges.add(key)
   if(Boolean(w.cable)!==Boolean(w.core))alert(w,'Kablo ve damar birlikte girilmeli.')
   if(w.cable&&w.core){
    const core=JSON.stringify([w.cable,w.core])
    if(cores.has(core))alert(w,'Bu kablo damarı başka bir tele atanmış.')
    cores.add(core)
   }
   if(w.area<=0||w.dia<=0||w.radius<=0||w.extra<0)alert(w,'Kesit, çap, büküm veya boy payı geçersiz.')
  }
  return arr
 }
 function scheme(){
  let width=Math.max(1040,...ds.map(d=>d.x+195)),height=Math.max(570,...ds.map(d=>d.y+symbolHeight(d)+35))
  let s='<defs><pattern id="e8dot" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1.1" fill="#d8e3ec"/></pattern></defs><rect width="100%" height="100%" fill="url(#e8dot)"/>'
  const bundles=new Map()
  for(const w of ws){
   const ids=[w.a,w.b].sort().join('/')
   const key=layout.mode==='single'?ids:layout.mode==='mixed'&&w.cable?ids+'/'+w.cable:w.id
   if(!bundles.has(key))bundles.set(key,[])
   bundles.get(key).push(w)
  }
  let seq=0
  for(const group of bundles.values()){
   const w=group[0],d=by(w.a),e=by(w.b)
   if(!d||!e)continue
   const right=e.x>=d.x,offset=(seq++%5-2)*8
   const start=d.x+(right?152:0),end=e.x+(right?0:152)
   const y=d.y+57+20*Math.max(0,pinIndex(d,w.pa)),v=e.y+57+20*Math.max(0,pinIndex(e,w.pb))
   const ahead=Math.abs(d.x-e.x)>175
   const mid=ahead?(start+end)/2+offset:Math.max(d.x,e.x)+169+offset
   const label=group.length===1?w.name:(layout.mode==='single'?'':w.cable+' · ')+group.length+' hat'
   const colour=group.some(t=>t.id===sel)?'#007bba':shades[w.colour][1]
   const a=ahead?start:d.x+152,b=ahead?end:e.x+152
   const line=`M${a} ${y} H${mid} V${v} H${b}`,tx=mid,ty=y===v?y-7:(y+v)/2-3
   s+=`<g data-pick="${w.id}" style="cursor:pointer"><path d="${line}" stroke="transparent" stroke-width="14" fill="none"/><path d="${line}" stroke="${colour}" fill="none" stroke-width="${group.length>1||w.id===sel?3.4:1.8}"/>`+attr(tx,ty,tidy(label,16),12,650,colour,'middle')+'</g>'
  }
  for(const d of ds){
   const p=pins(d),t=types[d.type],act=sel===d.id
   s+=`<g transform="translate(${d.x} ${d.y})" data-pick="${d.id}" style="cursor:move">`
   s+=rect(0,0,152,symbolHeight(d),act?'#ecf7ff':'#f9fcff',act?'#1789bc':'#6f95b1',6)+attr(10,18,tidy(d.tag,12),15,700)+attr(10,35,tidy(d.title||t[0],21),12,400,'#526f89')
   s+=`<path d="${t[3]}" transform="translate(127 18)" stroke="#155880" stroke-width="1.8" stroke-linejoin="round" fill="none"/>`
   p.forEach((pin,i)=>{
    const y=57+i*20,on=one?.id===d.id&&one.i===i,colour=on?'#de7917':used(d,pin).length?'#067768':'#68879e'
    s+=attr(76,y+4,tidy(pin,16),12,500,colour,'middle')+`<path stroke="#c6d9e7" d="M0 ${y}h35 M117 ${y}h35"/>`
    for(const x of [0,152])s+=`<circle data-pin="${i}" cx="${x}" cy="${y}" r="5" fill="${on?colour:'#fff'}" stroke="${colour}" stroke-width="2" style="cursor:crosshair"/>`
   })
   s+='</g>'
  }
  if(!ds.length)s+=attr(width/2,height/2-6,'Soldan bir sembol seç',22,600,'#466b88','middle')+attr(width/2,height/2+24,'Uçları sırayla tıklayarak bağlantı oluştur.',16,400,'#65839a','middle')
  return svg(width,height,s,'e8sheet')
 }
 function panel(){
  const w=Math.max(P.w,1),h=Math.max(P.h,1),k=Math.min(w,h)/45
  let s=rect(0,0,w,h,'#f0f5f9','#6990ad',0)
  for(const d of ds){
   const act=d.id===sel
   s+=`<g data-pick="${d.id}" style="cursor:move">`+rect(d.px-d.w/2,h-d.py-d.h/2,Math.max(d.w,1),Math.max(d.h,1),act?'#c4e6fa':'white',act?'#0c82b7':'#769bb3',1)+attr(d.px,h-d.py+k/3,tidy(d.tag,10),k,600,'#114668','middle')+'</g>'
  }
  return svg(w,h,s,'e8sheet')
 }
 function terminalRows(){
  const items=[['Klemens','Sıra','Uç','Tel','Karşı uç','Kablo','Damar']]
  for(const d of ds.filter(d=>d.type==='terminal')){
   for(const [index,p] of pins(d).entries()){
    const list=used(d,p)
    if(!list.length)items.push([d.tag,index+1,p,'—','','',''])
    for(const w of list)items.push([d.tag,index+1,p,w.name,w.a===d.id&&w.pa===p?ref(w.b,w.pb):ref(w.a,w.pa),w.cable,w.core])
   }
  }
  return items
 }
 function terminals(){
  const rows=terminalRows(),W=850,H=Math.max(250,100+38*rows.length)
  let s=attr(25,38,'Klemens planı',22,600)+attr(825,38,tidy(project.name,45),16,400,'#4c7191','end')
  if(rows.length===1)s+=attr(25,112,'Önce şemaya klemens ekle.',16)
  rows.slice(1).forEach(([tag,index,p,no,target,cable,core],i)=>{
   const y=88+i*38
   s+=attr(24,y+5,tidy(tag,18),14,600)+attr(190,y+5,index,13)+rect(250,y-16,128,32,'#eff6fb')+attr(314,y+5,tidy(p,12),14,600,'#204464','middle')
   if(target)s+=`<path d="M378 ${y}h226" stroke="#375778" stroke-width="1.5"/>`+attr(490,y-4,tidy(no+' '+cable+' '+core,26),12,500,'#385878','middle')+attr(616,y+5,tidy(target,23),14)
  })
  return svg(W,H,s,'e8terminal')
 }
 function terminalSetup(){
  const strips=ds.filter(d=>d.type==='terminal')
  if(!strips.some(d=>d.id===sel))sel=strips[0]?.id
  const d=by(sel)
  return !d?button('terminal','+ Klemens ekle'):choose('strip','Klemens',sel,strips.map(s=>[s.id,s.tag]))+pins(d).map((p,i)=>`<div class="e8row"><span>${i+1} · ${esc(p)}</span>${i?button('pinup-'+i,'↑'):''}</div>`).join('')+'<p>Uçları adını değiştirmeden yeniden sırala.</p>'
 }
 function deviceFields(d){
  if(!d)return '<p>Şemadan cihaz veya tel seç.</p>'
  const links=[['','Pano konumu'],...components().map(c=>[c.id,c.name])]
  if(d.match&&!comp(d.match))links.push([d.match,'Eşleşme kayıp'])
  const part=block('Cihaz',inp('tag','Etiket',d.tag),inp('title','Tanım',d.title),inp('pins','Uçlar · virgülle ayır',d.pins,'text',true),inp('maker','Üretici',d.maker),inp('code','Parça kodu',d.code))
  const bind=block('3B bağlantı',choose('match','Montaj bileşeni',d.match,links,true),met(d,'ox','X ofseti'),met(d,'oy','Y ofseti'),met(d,'oz','Z ofseti'),met(d,'spacing','Uç aralığı X'))
  const layout=block('Pano · mm',met(d,'px','Merkez X'),met(d,'py','Merkez Y'),met(d,'w','En'),met(d,'h','Boy'),met(d,'d','Derinlik'))
  return (tab==='panel'?layout+bind+part:part+bind)+
   '<div class="e8actions">'+button('linkStart','Tel bağla')+button('copy','Kopyala')+button('remove','Sil')+'</div>'+
   '<h3>Bağlantılar</h3>'+ws.filter(w=>w.a===d.id||w.b===d.id).map(w=>button('pick-'+w.id,esc(w.name+' · '+(w.a===d.id?ref(w.b,w.pb):ref(w.a,w.pa))))).join(' ')
 }
 function wireFields(w){
  if(!w)return '<p>Önce şemada iki ucu birbirine bağla.</p>'
  const end=(k,pin,label)=>{
   const options=pins(by(w[k])||{pins:''}).map(s=>[s,s])
   if(!options.some(a=>a[0]===w[pin]))options.unshift([w[pin],'Uç kayıp'])
   return choose(k,label,w[k],combo())+choose(pin,'Uç',w[pin],options)
  }
  const track=block('Hat · mm',choose('method','Yol',w.method,[['direct','Doğrudan'],['XYZ','X → Y → Z'],['ZXY','Z → X → Y'],['YZX','Y → Z → X'],['manual','Ara noktalar']],true),
   w.method==='manual'?'<label class="e8field wide">Her satırda X Y Z<textarea name="points" rows="4" maxlength="2400">'+esc(w.points)+'</textarea></label>':'',
   met(w,'radius','Büküm R'),met(w,'extra','Toplam pay'),met(w,'dia','Dış çap'))
  const data=block('Bağlantı',inp('name','Tel no.',w.name),choose('colour','Renk',w.colour,Object.entries(shades).map(([k,t])=>[k,t[0]])),end('a','pa','Başlangıç'),end('b','pb','Bitiş'),
   inp('cable','Kablo etiketi',w.cable),inp('core','Damar',w.core),met(w,'area','Kesit · mm²'))
  return (tab==='route'?track+data:data+track)+'<div class="e8actions">'+button('remove','Teli sil')+button('copy','Kopyala')+'</div>'
 }
 const boardRows=()=>[['Ref','Part','X','Y','Rotation','Side','Width','Length','Height'],...B.items.map(c=>[c.ref,c.part,c.x,c.y,c.angle,c.side,c.w,c.h,c.d])]
 function boardView(){
  const w=Math.max(B.w,1),h=Math.max(B.h,1),k=Math.min(w,h)/38
  let s=rect(0,0,w,h,'#1e6558','#103c32',0)
  for(const [i,c] of B.items.entries()){
   const t=i===boardIndex
   s+=`<g data-board="${i}" transform="translate(${c.x} ${h-c.y}) rotate(${-c.angle})" style="cursor:pointer"><rect x="${-c.w/2}" y="${-c.h/2}" width="${Math.max(.1,c.w)}" height="${Math.max(.1,c.h)}" fill="${t?'#fff0c6':c.side==='bottom'?'#89c4de':'#f1f2ed'}" stroke="${t?'#f5b734':'#153e35'}" stroke-width="${k/7}"/>${attr(0,k*.28,tidy(c.ref,12),Math.min(k,Math.max(.4,c.w*.38)),650,'#172e3d','middle')}</g>`
  }
  if(!B.items.length)s+=attr(w/2,h/2,'Yerleşim CSV dosyası al',k*1.4,550,'#fff','middle')
  return svg(w,h,s,'e8sheet')
 }
 function boardFields(){
  const d=B.items[boardIndex]
  return block('Kart · mm',met(B,'w','En'),met(B,'h','Boy'),met(B,'t','Kalınlık'))+
   '<p>Ref, X ve Y zorunlu. İsteğe bağlı Part, Rotation, Side, Width, Length, Height. Sol alt orijin, +Y yukarı. Ölçüler mm, açı derece.</p>'+
   (B.estimated?'<p class="e8warn">Eksik zarf ölçülerinde 4 × 3 × 2 mm varsayıldı. Gerçek boyutları gir.</p>':'')+
   (!d?'':block('Zarf · mm',choose('boardIndex','Parça',String(boardIndex),B.items.map((c,i)=>[String(i),c.ref]),true),
    inp('br_part','Paket',d.part),choose('br_side','Yüz',d.side,[['top','Üst'],['bottom','Alt']]),
    ...['x','y','w','h','d','angle'].map((k,i)=>inp('br_'+k,['X','Y','En','Boy','Yükseklik','Açı'][i],d[k],'number')))+button('samePack','Aynı pakete ölçüleri uygula'))+
    '<p>Altlık ve dikdörtgen zarflar. İzler, lehim adaları ve delikler aktarılmaz.</p>'
 }
 function changes(a,b){
  const m=new Map(a.map(r=>[r.ref,r])),n=new Map(b.map(r=>[r.ref,r]))
  const out=[]
  for(const [key,v] of m){
   if(!n.has(key)){out.push([key,'Çıkarılan']);continue}
   const c=n.get(key)
   const diff=['part','x','y','angle','side','w','h','d'].filter(k=>v[k]!==c[k])
   if(diff.length)out.push([key,diff.map(k=>k+' '+v[k]+' → '+c[k]).join(' · ')])
  }
  for(const key of n.keys())if(!m.has(key))out.push([key,'Eklenen'])
  return out
 }
 function measure(){
  const routes=[],indexes=[],lengths=[]
  ws.forEach((w,i)=>{
   try{routes.push(route(w));indexes.push(i)}
   catch(e){lengths[i]={error:errorText(e)}}
  })
  return api('electrical8',{action:'measure',routes}).then(r=>{
   r.lengths.forEach((row,i)=>{lengths[indexes[i]]=row})
   return lengths
  })
 }
 function lists(lengths){
  const tally=[['Etiket','Sembol','Açıklama','Üretici','Parça kodu','Uçlar','Konum','Pano X','Pano Y','En','Boy','Derinlik']]
  for(const d of ds)tally.push([d.tag,types[d.type][0],d.title,d.maker,d.code,d.pins,originLabel(d),d.px,d.py,d.w,d.h,d.d])
  const marks=[['Tel','Kaynak','Hedef','Kablo','Damar','Renk','Kesit (mm²)','Çap (mm)','Hat (mm)','Pay (mm)','Kesim (mm)','Güzergâh']]
  const group=new Map()
  const problems=issues().map(([a,b])=>[a,b])
  ws.forEach((w,i)=>{
   const r=lengths[i]
   if(r.error)problems.push([w.name,r.error])
   marks.push([w.name,ref(w.a,w.pa),ref(w.b,w.pb),w.cable,w.core,shades[w.colour][0],w.area,w.dia,r.error?'':+r.length.toFixed(4),w.extra,r.error?'':+r.cut.toFixed(4),r.error||'Geçerli'])
   if(w.cable){if(!group.has(w.cable))group.set(w.cable,[]);group.get(w.cable).push(w.core+' · '+w.name)}
  })
  const bundles=[['Kablo','Damar sayısı','Damar / tel'],...Array.from(group,([k,v])=>[k,v.length,v.join(' | ')])]
  return {Cihazlar:tally,Teller:marks,Kablolar:bundles,Klemensler:terminalRows(),Denetim:[['Öğe','Bulgu'],...problems],Kart:boardRows()}
 }
 modal('Elektrik · '+project.name,`<section id="electrical8"><div class="e8nav">${Object.entries(views).map(([k,t])=>button('tab-'+k,t)).join('')}<span></span><b id="e8stats"></b></div>
 <div class="e8main"><aside id="e8left"></aside><div class="e8center"><div id="e8tools"></div><div id="e8stage"></div><div id="e8caption"></div></div><aside id="e8right"></aside></div>
 <div class="e8foot"><div id="e8status" role="status"></div>
 ${button('report','Rapor ZIP')}${button('cancel','Kapat')}${button('save','Projeye uygula','primary')}</div>
 <input type="file" id="e8file" accept=".csv,.txt" hidden></section>`)
 const root=$('electrical8'),left=$('e8left'),right=$('e8right'),stage=$('e8stage'),stats=$('e8stats'),caption=$('e8caption'),bar=$('e8tools'),status=$('e8status'),upload=$('e8file')
 const pick=id=>{sel=id;one=null}
 const feedback=(s='',bad=false)=>{status.textContent=s;status.classList.toggle('e8bad',bad)}
 const fail=e=>feedback(errorText(e),true)
 const list=(items,active=sel)=>'<div class="e8list">'+items.map(([id,t,hue])=>`<button type="button" data-e8="pick-${id}" class="${id===active?'sel':''}"><i style="background:${hue||'#638bad'}"></i>${esc(t)}</button>`).join('')+'</div>'
 function draw(){
  if(tab==='scheme')stage.innerHTML=scheme()
  if(tab==='panel')stage.innerHTML=panel()
  if(tab==='term')stage.innerHTML=terminals()
  if(tab==='board')stage.innerHTML=boardView()
  stats.textContent=ds.length+' cihaz · '+ws.length+' tel'
 }
 const waitMessage='Veriler hesaplanıyor…'
 async function routeView(){
  const index=++gen,w=wire(sel)
  if(viewer){viewer.destroy();viewer=null}
  if(!w){stage.innerHTML='<p>Şemaya tel ekle.</p>';return}
  stage.textContent=waitMessage
  try{
   const input=route(w)
   const r=await api('routing',{route:input})
   if(index!==gen||!live)return
   stage.innerHTML='<canvas id="e8route"></canvas>'
   viewer=new CadView($('e8route'));viewer.setMesh(r.mesh);viewer.grid=false
   const pts=input.points
   viewer.overlay=(ctx,v)=>{
    ctx.font='600 12px Arial';ctx.textBaseline='middle';ctx.textAlign='center'
    for(const [i,p] of [[0,pts[0]],[1,pts.at(-1)]]){
     const [x,y]=v.project(p)
     ctx.beginPath();ctx.arc(x,y,5,0,2*Math.PI);ctx.fillStyle=i?'#d16d22':'#11679b';ctx.fill()
     const str=i?ref(w.b,w.pb):ref(w.a,w.pa)
     const u=Math.max(50,Math.min(v.W-50,x))
     ctx.fillText(tidy(str,15),u,y>35?y-16:y+16)
    }
   }
   caption.textContent='Merkez hattı '+nice(r.length)+' mm   ·   Paylı boy '+nice(r.cut)+' mm   ·   '+pts.length+' nokta'
  }catch(e){if(index===gen&&live){stage.textContent=errorText(e);caption.textContent='Bağlantı uçlarını ve büküm yarıçapını kontrol et.'}}
 }
 async function inspection(){
  const index=++gen
  stage.textContent=waitMessage
  try{
   const rows=lists(await measure())
   if(index!==gen||!live)return
   const count=rows.Denetim.length-1
   stage.innerHTML='<div class="e8report"><h3>'+count+' bulgu</h3>'+table(rows.Denetim)+'<h3>Tel listesi</h3>'+table(rows.Teller)+'<h3>Kablolar</h3>'+table(rows.Kablolar)+'<h3>Cihazlar</h3>'+table(rows.Cihazlar)+'</div>'
   caption.textContent='Şema, pano ve yol kontrolleri. Akım, koruma, izolasyon ve fiziksel çarpışma incelenmez.'
  }catch(e){if(index===gen)fail(e)}
 }
 function renderAll(){
  ++gen;report=null;drag=null
  if(viewer){viewer.destroy();viewer=null}
  qa('.e8nav button',root).forEach(b=>b.classList.toggle('active',b.dataset.e8==='tab-'+tab))
  const drawButton=button('svg','SVG')
  const deviceRows=()=>list(ds.map(d=>[d.id,d.tag+' · '+(d.title||types[d.type][0])]))
  const wireRows=()=>list(ws.map(w=>[w.id,w.name+' · '+ref(w.a,w.pa)+' → '+ref(w.b,w.pb),shades[w.colour][1]]))
  left.innerHTML=right.innerHTML=bar.innerHTML=caption.textContent=''
  stage.className='mode-'+tab
  if(tab==='scheme'){
   left.innerHTML='<h3>Semboller</h3><div class="e8palette">'+Object.entries(types).map(([id,t])=>button('add-'+id,icon(id)+t[0])).join('')+'</div><h3>Cihazlar</h3>'+deviceRows()+'<h3>Bağlantılar</h3>'+wireRows()
   right.innerHTML=wire(sel)?wireFields(wire(sel)):deviceFields(by(sel))
   bar.innerHTML=choose('mode','',layout.mode,[['multi','Çok hat'],['single','Tek hat'],['mixed','Kablo gruplu']])+button('wire','+ Tel')+button('number','Numarala')+button('spread','Diz')+drawButton
   caption.textContent=one?'İlk uç '+ref(one.id,pins(by(one.id))[one.i])+' · diğer ucu seç':'Sembolü sürükle veya bağlantı uçlarını sırayla tıkla. İki yandaki aynı sıra ortak uçtur.'
  }else if(tab==='panel'){
   if(!by(sel))sel=ds[0]?.id
   left.innerHTML=block('Pano · mm',met(P,'w','En'),met(P,'h','Boy'),met(P,'t','Kalınlık'))+'<h3>Cihazlar</h3>'+deviceRows()
   right.innerHTML=deviceFields(by(sel))
   bar.innerHTML=button('panel3','3B pano aç')+drawButton
   caption.textContent='Sol alttan mm. Sürükleyerek cihazı taşı. 3B montajda her cihaz bir dikdörtgen zarfla gösterilir.'
  }else if(tab==='term'){
   left.innerHTML=terminalSetup()
   bar.innerHTML=button('stripcsv','Klemens CSV')+drawButton
   right.innerHTML='<h3>Atamalar</h3>'+wireRows()
   caption.textContent='Klemens sırası ve karşı uçlar tel tablosundan güncellenir.'
  }else if(tab==='route'){
   if(!wire(sel))sel=ws[0]?.id
   left.innerHTML='<h3>Tel ve kablolar</h3>'+wireRows()+'<p>Uçlar pano cihazının üst merkezini veya bağlı bileşenin yerel orijinini izler. Ara noktalar dünya koordinatındadır.</p>'
   right.innerHTML=wireFields(wire(sel))
   bar.innerHTML=button('route3','Katıyı aç')+button('step','STEP')+button('straight','Yeniden hesapla')
   if(components().length)bar.innerHTML+=button('inAssembly','Montaj kopyasına ekle')
   routeView()
  }else if(tab==='board'){
   left.innerHTML=boardFields()
   bar.innerHTML=button('csvIn','CSV al')+button('compare','Karşılaştır')+button('board3','3B kart aç')+button('boardOut','Yerleşim CSV')+drawButton
   right.innerHTML='<h3>'+B.items.length+' yerleşim</h3><p>Üst yüz beyaz, alt yüz mavi.</p>'+(delta.length?table([['Etiket','Fark'],...delta]):'')+'<div class="e8list">'+B.items.map((r,i)=>button('br-'+i,esc(tidy(r.ref+' · '+r.part,25)),i===boardIndex?'sel':'')).join('')+'</div>'
   caption.textContent='Bileşeni seç, ölçülerini ve koordinatlarını düzenle. 3B kart, parçaları zarf olarak gösterir.'
  }else{
   left.innerHTML='<h3>Denetim</h3><p>Çift etiket, boş uç, tekrarlanan damar, eksik eşleme, pano çakışması ve güzergâh geometrisi.</p>'+button('refresh','Yenile')
   right.innerHTML='<h3>Bağlantıya git</h3>'+wireRows()+'<h3>Cihazlar</h3>'+deviceRows()
   bar.innerHTML=button('wirecsv','Tel listesi CSV')+button('bom','Cihaz listesi CSV')
   inspection()
  }
  draw()
 }
 function change(e){
  const field=e.target,k=field.name
  if(!k||!live)return
  const value=field.type==='number'?field.valueAsNumber:field.value
  if(field.type==='number'&&(!Number.isFinite(value)||Math.abs(value)>100000)){
   field.value=field.defaultValue;feedback('Sayısal değeri kontrol et.',true);return
  }
  feedback();delta=[]
  if(tab==='board'){
   if(k==='boardIndex')boardIndex=+value
   else if(k.startsWith('br_'))B.items[boardIndex][k.slice(3)]=value
   else B[k]=value
  }else if(k==='mode')layout.mode=value
  else if(k==='strip')pick(value)
  else if(tab==='panel'&&left.contains(field))P[k]=value
  else if(wire(sel)){
   const w=wire(sel);w[k]=value
   if(k==='a'||k==='b'){w['p'+k]=pins(by(value))[0]||''}
  }else if(by(sel)){
   const d=by(sel)
   if(k==='pins'&&(value.split(',').length>24||!value.trim())){
    field.value=d.pins;feedback('1–24 uç gir.',true);return
   }
   d[k]=value
  }
  if(field.tagName==='SELECT')renderAll()
  else{
   draw()
   if(tab==='route')routeView()
  }
 }
 // A change should not replace the button about to receive the next click.
 root.addEventListener('change',change)
 const xy=e=>{
  const node=q('svg',stage),p=new DOMPoint(e.clientX,e.clientY).matrixTransform(node.getScreenCTM().inverse())
  return [p.x,p.y]
 }
 stage.onpointerdown=e=>{
  const item=e.target.closest('[data-pick]')
  if(e.target.closest('[data-board]')){boardIndex=+e.target.closest('[data-board]').dataset.board;renderAll();return}
  if(!item||e.button!==0)return
  const id=item.dataset.pick,d=by(id)
  if(!d){pick(id);renderAll();return}
  if(e.target.hasAttribute('data-pin')){
   const i=+e.target.dataset.pin
   if(!one){sel=id;one={id,i}}
   else if(one.id===id&&one.i===i)one=null
   else try{addWire(one.id,id,pins(by(one.id))[one.i],pins(d)[i])}catch(err){fail(err)}
   renderAll();return
  }
  const [x,y]=xy(e)
  drag={d,x,y,px:d.px,py:d.py,sx:d.x,sy:d.y}
  stage.setPointerCapture(e.pointerId);e.preventDefault()
 }
 stage.onpointermove=e=>{
  if(!drag)return
  const {d,x,y,px,py,sx,sy}=drag
  const [u,v]=xy(e)
  if(tab==='panel'){
   d.px=Math.round(Math.max(0,Math.min(P.w,px+u-x)));d.py=Math.round(Math.max(0,Math.min(P.h,py-v+y)))
  }else{
   d.x=10*Math.round(Math.max(20,sx+u-x)/10);d.y=10*Math.round(Math.max(20,sy+v-y)/10)
  }
  draw()
 }
 stage.onpointerup=stage.onpointercancel=()=>{if(drag){pick(drag.d.id);renderAll()}}
 function persist(){
  const checked=properties({electrical:layout}).electrical
  if(!checked)throw Error('Şema alanlarını kontrol et.')
  if(!same(project.electrical,checked)){
   historyBack.push(clone(project));if(historyBack.length>60)historyBack.shift();historyNext=[]
   project.electrical=checked;dirty=true;render()
  }
 }
 async function make(which){
  const board=which==='board3',routeTask=['route3','inAssembly'].includes(which)
  const w=wire(sel)
  const p={name:cleanName(project.name.slice(0,40)+' · '+(board?'Kart':routeTask?(w?.name||'Hat'):'Pano')),electrical:clone(layout)}
  if(routeTask){
   if(!w)throw Error('Bir bağlantı seç.')
   const out=await api('routing',{route:route(w),insert:true})
   if(which==='inAssembly'){
    if(!components().length)throw Error('Önce montajı açın.')
    p.model=clone(model())
    p.model.components.push({id:'e'+uid(),name:w.name||'Hat',model:out.model,position:[0,0,0],rotation:[0,0,0],fixed:true})
   }else{p.model=out.model;delete p.electrical}
  }else{
   const rec=board?B:{...P,items:ds.map(d=>({ref:d.tag,x:d.px,y:d.py,d:d.d,w:d.w,h:d.h}))}
   const out=await api('electrical8',{action:board?'board':'panel',layout:rec})
   p.model=out.model
   for(const [i,d] of p.electrical.devices.entries()){
    if(board)d.match=''
    else{d.match='ec'+(i+1)}
   }
  }
  if(!live)return
  persist();$('modal').close()
  if(!await Documents.newPart(p))throw Error('Yeni sekme açılamadı.')
 }
 let compare=false
 upload.onchange=async()=>{
  const f=upload.files[0];upload.value=''
  if(!f)return
  try{
   if(f.size>512000)throw Error('CSV sınırı 512 kB.')
   const data=await api('electrical8',{action:'read',text:await f.text()})
   if(!live)return
   if(compare){
    delta=changes(B.items,data.items);feedback(delta.length+' fark bulundu. Etkin kart korunuyor.')
   }else{
    B.items=data.items;B.estimated=Boolean(data.estimated.length);delta=[];boardIndex=0;feedback(B.items.length+' yerleşim alındı.')
   }
   renderAll()
  }catch(e){fail(e)}
 }
 async function action(id){
  feedback()
  const d=by(sel),w=wire(sel)
  if(id==='cancel'){$('modal').close();return}
  if(id==='save'){persist();$('modal').close();msg('Elektrik verileri projeye eklendi.');return}
  if(id.startsWith('tab-')){tab=id.slice(4);one=null}
  if(id==='terminal'){addDevice('terminal');tab='scheme'}
  if(id.startsWith('add-'))addDevice(id.slice(4))
  if(id.startsWith('pick-')){
   pick(id.slice(5))
   if(tab==='check'||tab==='term')tab='scheme'
  }
  if(id==='linkStart'){one={id:d.id,i:0};tab='scheme'}
  if(id==='wire'){
   if(ds.length<2)throw Error('Önce iki farklı cihaz ekle.')
   const a=d||ds[0],b=ds.find(v=>v!==a)
   const free=o=>pins(o).find(p=>!used(o,p).length)||pins(o)[0]
   addWire(a.id,b.id,free(a),free(b))
  }
  if(id==='copy'){
   if(d){addDevice(d.type);const row=by(sel);Object.assign(row,d,{id:sel,tag:row.tag,match:'',x:row.x,y:row.y,px:row.px,py:row.py})}
   else if(w){addWire(w.a,w.b,w.pa,w.pb);const row=wire(sel);Object.assign(row,w,{id:sel,name:row.name,core:''})}
  }
  if(id==='remove'){
   if(w){ws.splice(ws.indexOf(w),1);sel=ws[0]?.id}
   else if(d){
    const related=ws.filter(v=>v.a===sel||v.b===sel)
    if(related.length&&!confirm('Cihazla birlikte '+related.length+' tel silinsin mi?'))return
    for(const row of related)ws.splice(ws.indexOf(row),1)
    ds.splice(ds.indexOf(d),1);sel=ds[0]?.id
   }
   one=null
  }
  if(id==='number')ws.forEach((v,i)=>v.name='W'+String(i+1).padStart(3,'0'))
  if(id==='spread'){
   let y=40
   for(let i=0;i<ds.length;i+=4){
    const row=ds.slice(i,i+4)
    row.forEach((d,j)=>{d.x=40+260*j;d.y=y})
    y+=Math.max(...row.map(symbolHeight))+60
   }
  }
  if(id.startsWith('pinup-')&&d){
   const i=+id.slice(6),a=pins(d);[a[i-1],a[i]]=[a[i],a[i-1]];d.pins=a.join(',')
  }
  if(id==='board3'||id==='panel3'||id==='route3'||id==='inAssembly')return make(id)
  if(id==='step'){
   if(!w)throw Error('Bir bağlantı seç.')
   download(await api('routing',{route:route(w),fmt:'step'},true),'_hat.step');return
  }
  if(id==='svg'){
   const pic={scheme,panel,term:terminals,board:boardView}[tab]()
   download(blob(pic,'image/svg+xml;charset=utf-8'),'_'+tab+'.svg');return
  }
  if(id==='report'){
   const list=lists(await measure())
   if(!live)return
   const files=Object.entries(list).map(([k,v])=>[k+'.csv',csv(v)])
   files.push(['Sema.svg',scheme()],['Pano.svg',panel()],['Klemensler.svg',terminals()])
   if(B.items.length)files.push(['Kart.svg',boardView()])
   download(Documents.zip(files),'_elektrik.zip');return
  }
  if(['wirecsv','bom','stripcsv','boardOut'].includes(id)){
   const data=id==='stripcsv'?terminalRows():id==='boardOut'?boardRows():lists(await measure())[id==='bom'?'Cihazlar':'Teller']
   download(blob(csv(data),'text/csv;charset=utf-8'),'_'+({wirecsv:'Teller',bom:'Cihazlar',stripcsv:'Klemensler',boardOut:'Kart'})[id]+'.csv');return
  }
  if(id==='csvIn'||id==='compare'){compare=id==='compare';upload.click();return}
  if(id.startsWith('br-'))boardIndex=+id.slice(3)
  if(id==='samePack'){
   const row=B.items[boardIndex]
   if(!row?.part)throw Error('Paket adı gerekli.')
   for(const item of B.items)if(item.part===row.part)Object.assign(item,{w:row.w,h:row.h,d:row.d})
   delta=[]
  }
  renderAll()
 }
 root.onclick=async e=>{
  const target=e.target.closest('button[data-e8]')
  if(!target||root.inert)return
  const id=target.dataset.e8
  try{
   if(['report','board3','panel3','route3','inAssembly','wirecsv','bom','step'].includes(id)){root.inert=true;feedback(waitMessage)}
   await action(id)
  }catch(e){fail(e)}finally{root.inert=false}
 }
 $('modal').addEventListener('close',()=>{live=false;++gen;viewer?.destroy()},{once:true})
 renderAll()
}
return {open,properties}
})()
