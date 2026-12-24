/* Bend dimensions are measured to the theoretical intersection of the outer faces. */
(()=>{
'use strict'
const initial={type:'U',w:100,h:40,t:2,r:3,k:.4,length:150}
const fmt=n=>n.toLocaleString('tr-TR',{maximumFractionDigits:3})
const labels={web:'Taban',left:'Sol kanat',right:'Sağ kanat'}
const titles={P:'Düz',L:'L',U:'U',Z:'Z'}
const corners={leftFront:'Sol ön',leftRear:'Sol arka',rightFront:'Sağ ön',rightRear:'Sağ arka'}
const kinds={circle:'Delik',slotX:'Yuva X',slotY:'Yuva Y',rect:'Dikdörtgen'}
const edgeKinds={none:'Keskin',chamfer:'45° pah',round:'Radyüs',clip:'İki boylu pah'}
const sides={none:'Yok',left:'Sol büküm',right:'Sağ büküm',both:'İki büküm'}
const ends={front:'Ön',rear:'Arka',both:'İki uçtan'}
const exact=s=>!!(s.outline||s.corner||s.relief||s.vmark||s.holes?.some(h=>h.kind==='rect'))
const jogOffset=s=>{
 const a=(s.angle??90)*Math.PI/180
 return (s.w-2*(s.r+s.t)*Math.tan(a/2))*Math.sin(a)+(2*s.r+s.t)*(1-Math.cos(a))
}
function jogWidth(s,offset){
 const a=(s.angle??90)*Math.PI/180
 const straight=(offset-(2*s.r+s.t)*(1-Math.cos(a)))/Math.sin(a)
 const w=straight+2*(s.r+s.t)*Math.tan(a/2)
 if(!(straight>=.01&&w<=2000&&a>=Math.PI/36&&a<=Math.PI*5/6))throw Error('Kademe için ofseti büyüt veya yarıçapı ve açıyı azalt.')
 return +w.toFixed(6)
}
const point=(s,b,z,f=1)=>{
 const r=b.direction>0?s.r+s.t-z:s.r+z
 return [b.x+b.sign*r*Math.sin(b.a*f),z+b.direction*r*(1-Math.cos(b.a*f))]
}
function tip(s,b,z){
 if(!b.a||b.open)return [b.x+b.sign*(b.ba+b.len),z]
 const [x,y]=point(s,b,z)
 return [x+b.sign*Math.cos(b.a)*b.len,y+b.direction*Math.sin(b.a)*b.len]
}
function develop(s){
 const ensure=(ok,msg)=>{if(!ok)throw Error(msg)}
 ensure([s.w,s.t,s.r,s.h,s.length].every(x=>x>=.01&&x<=2000),'Ölçüler 0,01 ile 2000 mm arasında olmalı.')
 ensure(s.k>=0&&s.k<=1,'K katsayısı 0 ile 1 arasında olmalı.')
 const bend=sign=>{
  const suffix=sign>0?'2':'',direction=s.type==='Z'&&sign>0?-1:1
  if(s.type==='P'||sign>0&&s.type==='L')return {sign,direction,a:0,x:sign*s.w/2,ba:0,len:0,inset:0}
  const angle=s['angle'+suffix]??90,h=s['h'+suffix]??s.h
  ensure(angle>=5&&angle<=150,'Açı 5° ile 150° arasında olmalı.')
  const a=angle*Math.PI/180,q=(s.r+s.t)*Math.tan(a/2),len=h-q
  ensure(len>=.01-1e-9&&h<=2000,(suffix?'Sağ':'Sol')+' kanat '+fmt(q+.01)+' ile 2000 mm arasında olmalı.')
  const ba=s['ba'+suffix]??(s['bd'+suffix]!=null?2*q-s['bd'+suffix]:a*(s.r+s.k*s.t))
  ensure(ba>=s.r*a-1e-6&&ba<=(s.r+s.t)*a+1e-6,'Büküm payı '+fmt(s.r*a)+'–'+fmt((s.r+s.t)*a)+' mm aralığında olmalı.')
  const open=s['open'+suffix]||false
  const inset=open?0:Math.max(0,-s.r*Math.sin(a)-len*Math.cos(a))
  return {sign,direction,a,angle,x:sign*(s.w/2-q),ba,len,inset,open,bd:2*q-ba}
 }
 const left=bend(-1),right=bend(1),web=right.x-left.x
 ensure(web>=.01-1e-9,'Taban genişliği büküm için yetersiz.')
 ensure(s.type!=='U'||left.inset+right.inset<web-1e-7,'Kanatlar çakışabilir. Tabanı genişlet veya açıları azalt.')
 const start=left.len+left.ba,width=start+web+right.ba+right.len
 const panels={web:{x:start,w:web}}
 if(left.a)panels.left={x:0,w:left.len}
 if(right.a)panels.right={x:start+web+right.ba,w:right.len}
 left.axis=left.len+left.ba/2
 right.axis=width-right.len-right.ba/2
 const cuts=[]
 for(const [i,h] of (s.holes||[]).entries()){
  const panel=panels[h.panel]
  ensure(panel,(i+1)+'. kesim yüzü yok.')
  const {x,y,d}=h,total=h.kind==='circle'?d:h.l
  ensure(d>=.05&&d<=2000&&(h.kind==='circle'||total>=(h.kind==='rect' ? .05 : d+.01-1e-9)&&total<=2000),(i+1)+'. kesim boyutlarını kontrol et.')
  const rect=h.kind==='rect',r=rect?(h.rv??0):d/2
  const dx=rect?d/2-r:h.kind==='slotX'?(total-d)/2:0,dy=rect?total/2-r:h.kind==='slotY'?(total-d)/2:0
  ensure(!rect||r>=0&&(!r||Math.min(r,dx,dy)>=.005-1e-9),(i+1)+'. dikdörtgenin radyüsünü kontrol et.')
  ensure(Math.min(x-dx,panel.w-x-dx,y-dy,s.length-y-dy)-r>=.01-1e-8,(i+1)+'. kesim düz yüzün dışında.')
  for(const c of cuts)ensure(Math.hypot(Math.max(0,Math.abs(c.x-x-panel.x)-dx-c.dx),Math.max(0,Math.abs(c.y-y)-dy-c.dy))>=c.radius+r+.01-1e-8,(i+1)+'. kesim başka bir kesimle çakışıyor.')
  cuts.push({x:x+panel.x,y,dx,dy,d,radius:r})
 }
 const bends=[left,right].filter(b=>b.a)
 for(const bend of bends){
  const r=s.relief
  const on=r&&(r.side==='both'||r.side===(bend.sign<0?'left':'right'))
  bend.front=on&&r.edge!=='rear'?r.depth:0
  bend.rear=on&&r.edge!=='front'?r.depth:0
  const m=s.vmark
  if(m&&(m.side==='both'||m.side===(bend.sign<0?'left':'right'))){
   if(m.edge!=='rear')bend.front+=m.depth
   if(m.edge!=='front')bend.rear+=m.depth
  }
 }
 const top=Math.max(s.t,...bends.flatMap(b=>[tip(s,b,0)[1],tip(s,b,s.t)[1]]))
 return {left,right,panels,width,cuts,bends,top}
}
function bendLines(s){
 const {bends,top}=develop({...s,vmark:null})
 const frame=s.sketchFrame
 const placed=(x,y,z)=>frame?frame.origin.map((n,i)=>n+frame.u[i]*x+frame.v[i]*y+frame.normal[i]*z):[x,y,z]
 return bends.map(b=>{
  const [x,z]=b.open?[b.x+b.sign*b.ba/2,s.t]:point(s,b,b.direction>0?0:s.t,.5)
  return [placed(x,b.front-s.length/2,z-top),placed(x,s.length/2-b.rear,z-top)]
 })
}
function flatPath(paths){
 const polar=(x,y,r,a)=>[x+r*Math.cos(a*Math.PI/180),y+r*Math.sin(a*Math.PI/180)].join(' ')
 return paths.map(([kind,x,y,r,a,b])=>{
  if(kind==='line')return 'M'+x+' '+y+'L'+r+' '+a
  if(kind==='circle')return 'M'+(x-r)+' '+y+'a'+r+' '+r+' 0 1 1 '+(2*r)+' 0a'+r+' '+r+' 0 1 1 '+(-2*r)+' 0'
  return 'M'+polar(x,y,r,a)+'A'+r+' '+r+' 0 '+((360+b-a)%360>180?1:0)+' 1 '+polar(x,y,r,b)
 }).join(' ')
}
function draw(s,d,result=null){
 const {left,right,width,cuts,bends}=d
 const side=(b,z)=>{
  const pts=[[b.x,z]]
  if(!b.a)return pts
  if(!b.open)for(let i=1;i<=50;i++)pts.push(point(s,b,z,i/50))
  pts.push(tip(s,b,z))
  return pts
 }
 const section=[...side(left,0).reverse(),...side(right,0),...side(right,s.t).reverse(),...side(left,s.t)]
 const xs=section.map(p=>p[0]),ys=section.map(p=>p[1])
 const minX=Math.min(...xs),maxY=Math.max(...ys),w=Math.max(...xs)-minX,h=maxY-Math.min(...ys)
 const k=Math.min(330/w,90/h),x=228-w*k/2,y=75-h*k/2
 const f=Math.min(330/width,148/s.length),a=f*width,b=f*s.length,u=228-a/2,v=283-b/2
 const dim=(x,y,w,h,across,rise)=>`<g class="sm-dim">
  <path d="M${x} ${y+h+3}v16m-3 -3h${w+6}m-3 3v-16M${x-3} ${y}h-16m3 -3v${h+6}m-3 -3h16"/>
  <text x="${x+w/2}" y="${y+h+31}">${fmt(across)}</text>
  <text transform="translate(${x-22} ${y+h/2}) rotate(-90)">${fmt(rise)}</text></g>`
 return `<svg class="sm-view" viewBox="0 0 435 405" role="img" aria-label="Sac kesiti ve delikli açınım">
  <text x="12" y="20">KESİT · ${titles[s.type]}</text>
  <text x="420" y="20" text-anchor="end">t ${fmt(s.t)} mm</text>
  <polygon points="${section.map(([a,b])=>[x+(a-minX)*k,y+(maxY-b)*k].join(',')).join(' ')}" fill="#92c2e8" stroke="#174a75" stroke-width="1.2"/>
  ${dim(x,y,w*k,h*k,w,h)}
  <path d="M0 166H435" stroke="#d5e0ea"/>
  <text x="12" y="190">AÇINIM</text>
  <text x="420" y="190" text-anchor="end">${bends.map(l=>fmt(l.direction*l.angle)+'°').join(' / ')}</text>
  ${result?`<path class="sm-actual" d="${flatPath(result.paths)}" transform="translate(${u} ${v+b}) scale(${f} ${-f})" stroke="#174a75" stroke-width="1.2" vector-effect="non-scaling-stroke" fill="none"/>`:
  `<rect x="${u}" y="${v}" width="${a}" height="${b}" fill="#e3f0fb" stroke="#174a75" stroke-width="1.2"/>`}
  ${bends.map(c=>`<rect fill="#f6dfc4" x="${u+(c.axis-c.ba/2)*f}" y="${v+c.rear*f}" width="${c.ba*f}" height="${b-(c.front+c.rear)*f}"/><path d="M${u+c.axis*f} ${v+c.rear*f}v${b-(c.front+c.rear)*f}" stroke="#ae4d09" stroke-width="1.3" stroke-dasharray="6 3"/>`).join('')}
  ${result?'':cuts.map((c,i)=>`<rect fill="white" stroke="#174a75" stroke-width="1.1" x="${u+(c.x-c.dx-c.radius)*f}" y="${v+b-(c.y+c.dy+c.radius)*f}" width="${2*(c.dx+c.radius)*f}" height="${2*(c.dy+c.radius)*f}" rx="${c.radius*f}"><title>${i+1} · ${fmt(c.d)} mm</title></rect>`).join('')}
  ${dim(u,v,a,b,width,s.length)}
 </svg>`
}
function summary(s,d=develop(s)){
 return kv('Açınım',fmt(d.width)+' × '+fmt(s.length)+' mm')+
  (s.type==='Z'&&(s.angle??90)===(s.angle2??90)?kv('Kademe · orta düzlemler',fmt(jogOffset(s))+' mm'):'')+
  d.bends.map((b,i)=>kv((i?'Sağ':'Sol')+' · Pay / Düşüm',fmt(b.ba)+' / '+fmt(b.bd)+' mm')).join('')+
  (d.bends.length?kv('Soldan büküm',d.bends.map(b=>fmt(b.axis)).join(' / ')+' mm'):'')+
  kv('Soldan düz boylar',Object.values(d.panels).sort((a,b)=>a.x-b.x).map(p=>fmt(p.w)).join(' / ')+' mm')
}
function dxf(s,rotate=false,axes=true,result=null){
 if(exact(s)&&!result)throw Error('Önce açınımı doğrula.')
 const {width,bends,cuts}=develop(s),w=result?.width??width,h=result?.length??s.length,rows=[]
 const put=(...args)=>rows.push(...args),num=n=>String(+n.toFixed(6))
 const p=(x,y)=>{
  if(rotate>=180){x=w-x;y=h-y}
  return rotate%180?[num(h-y),num(x)]:[num(x),num(y)]
 }
 put(0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1015',9,'$INSUNITS',70,4,9,'$MEASUREMENT',70,1,0,'ENDSEC')
 put(0,'SECTION',2,'TABLES',0,'TABLE',2,'LTYPE',70,1,0,'LTYPE',2,'CONTINUOUS',70,0,3,'Solid',72,65,73,0,40,0,0,'ENDTAB')
 put(0,'TABLE',2,'LAYER',70,3)
 for(const [name,color] of [['0',7],['CUT',7],['BEND',1]])put(0,'LAYER',2,name,70,0,62,color,6,'CONTINUOUS')
 put(0,'ENDTAB',0,'ENDSEC',0,'SECTION',2,'ENTITIES')
 let handle=32
 function entity(type,layer){put(0,type,5,(handle++).toString(16).toUpperCase(),100,'AcDbEntity',8,layer)}
 function line(layer,x,y,a,b){
  const [x1,y1]=p(x,y),[x2,y2]=p(a,b)
  entity('LINE',layer)
  put(100,'AcDbLine',10,x1,20,y1,30,0,11,x2,21,y2,31,0)
 }
 function circle(x,y,r,start=null,end=start+180){
  const [a,b]=p(x,y)
  entity(start==null?'CIRCLE':'ARC','CUT')
  put(100,'AcDbCircle',10,a,20,b,30,0,40,num(r))
  if(start!=null){const angle=a=>String(Number(((a+Number(rotate))%360).toFixed(8))%360);put(100,'AcDbArc',50,angle(start),51,angle(end))}
 }
 if(result){
  for(const [kind,...args] of result.paths){
   if(kind==='line')line('CUT',...args)
   else if(kind==='circle'||kind==='arc')circle(...args)
   else if(kind==='ellipse'){
    const [x,y,u,v,ratio]=args
    const [a,b]=p(x,y),angle=Number(rotate)*Math.PI/180
    entity('ELLIPSE','CUT')
    put(100,'AcDbEllipse',10,a,20,b,30,0,11,num(u*Math.cos(angle)-v*Math.sin(angle)),
     21,num(v*Math.cos(angle)+u*Math.sin(angle)),31,0,40,ratio,41,0,42,2*Math.PI)
   }else if(kind==='spline'){
    const [degree,knots,poles,weights,closed]=args
    entity('SPLINE','CUT')
    put(100,'AcDbSpline',210,0,220,0,230,1,70,8+(closed?1:0)+(weights.length?4:0),
     71,degree,72,knots.length,73,poles.length,74,0)
    for(const knot of knots)put(40,knot)
    for(const weight of weights)put(41,weight)
    for(const [x,y] of poles){const [a,b]=p(x,y);put(10,a,20,b,30,0)}
   }else throw Error('Açınım eğrisi DXF için desteklenmiyor.')
  }
 }else{
 line('CUT',0,0,w,0);line('CUT',w,0,w,h);line('CUT',w,h,0,h);line('CUT',0,h,0,0)
 for(const {x,y,dx,dy,d} of cuts){
  const r=d/2
  if(dx){
   line('CUT',x-dx,y-r,x+dx,y-r);line('CUT',x+dx,y+r,x-dx,y+r)
   circle(x-dx,y,r,90);circle(x+dx,y,r,270)
  }else if(dy){
   line('CUT',x-r,y+dy,x-r,y-dy);line('CUT',x+r,y-dy,x+r,y+dy)
   circle(x,y-dy,r,180);circle(x,y+dy,r,0)
  }else circle(x,y,r)
 }
 }
 if(axes)for(const b of bends)line('BEND',b.axis,b.front,b.axis,h-b.rear)
 put(0,'ENDSEC',0,'EOF')
 return rows.join('\r\n')+'\r\n'
}
// Workshop-specific limits are optional. Distances alone do not certify a process.
function warnings42(s,ops=[]){
 if(!s)return []
 const issues=[]
 for(const [i,op] of ops.entries()){
  if(!op||op.node?.off)continue
  const label=ops.length>1?(i+1)+'. işlem · ':''
  if(op.mode!=='cut'){issues.push(label+'Eklenen katı açınımı engeller. Açınım için bu unsuru bastırın.');continue}
  if(!s.outline){
   const loops=[op.profile,...(op.innerProfiles||[])]
   const idx=loops.findIndex((p,j)=>(!op.regions?.length||op.regions.includes(j))&&(p?.type==='ellipse'||p?.type?.includes('spline')))
   if(idx>=0)issues.push(label+(idx+1)+'. kontur · Panel açınımında doğru, daire ve dairesel yay kullanın. Elips ve spline için düz sacın kaynak eskizini düzenleyin.')
  }
  if(op.kind!=='extrude'||op.taper||op.stages?.length)
   issues.push(label+'Açınım için kesim düz panele dik, kademesiz ve boydan boya olmalı.')
  else if((!op.end||op.end==='blind')&&Math.abs(op.length)<s.t-1e-7)
   issues.push(label+'Kesim sac kalınlığından kısa. Boydan boya kesmek için derinliği veya bitiş koşulunu değiştirin.')
 }
 return issues
}
function advice42(s,ops){
 const list=warnings42(s,ops)
 return list.length?'<section class="pane" role="status"><strong>Açınımı kontrol edin</strong>'+list.map(x=>'<p class="detail">'+x+'</p>').join('')+'</section>':''
}
function gaps42(result,limits={}){
 const rows=[['bend','Kesim ile büküm',result.bendGaps32?.[0]?.gap],['edge','İç kesim ile dış kenar',result.walls42?.edge],['between','İki iç kesim',result.walls42?.between]]
 return rows.filter(([,label,value])=>Number.isFinite(value)).map(([key,label,value])=>{
  const limit=Number(limits[key])>0?Number(limits[key]):0
  return {key,label,value,limit,low:value+1e-7<limit}
 })
}
function packet32(s,result,limits={}){
 const d=develop(s)
 if(!result||!Array.isArray(result.paths)||!result.paths.length||!(result.width>0&&result.length>0&&result.area>0&&result.cutLength>0&&result.loops>=1))
  throw Error('Kesim geometrisi doğrulanamadı.')
 if(!s.outline&&(Math.abs(d.width-result.width)>1e-5||Math.abs(s.length-result.length)>1e-5))
  throw Error('Açınım ölçüleri modelle eşleşmiyor. Sacı yeniden hesapla.')
 const gaps=result.bendGaps32||[]
 const lines=['Eksen · Sac levha','Açınım '+fmt(result.width)+' × '+fmt(result.length)+' mm',
  'Kalınlık '+fmt(s.t)+' mm','Net alan '+fmt(result.area)+' mm²',
  'Kesim boyu '+fmt(result.cutLength)+' mm','İç kontur '+(result.loops-1),
  'Büküm '+d.bends.length,'Kesim.dxf yalnız CUT katmanında geometri içerir.',
  ...(d.bends.length?['Büküm yönü ve soldan eksen uzaklığı için Bukum.csv dosyasını kullan.']:[]),
  'Paylar ve kesim aralıkları için atölye ayarlarını kontrol et. Takım telafisi uygulanmamıştır.']
 for(const check of gaps42(result,limits))lines.push(check.label+' · '+fmt(check.value)+' mm'+(check.limit?' · Atölye sınırı '+fmt(check.limit)+' mm · '+(check.low?'SINIRIN ALTINDA':'Uygun'):''))
 if(gaps.length){
  lines.push('', 'Kapalı iç kesimlerin büküm bölgesine X yönündeki uzaklığı',
   'Konumlar açınımın sol alt köşesine göre sınır kutusu merkezleridir.')
  for(const g of gaps)lines.push((g.side==='left'?'Sol':'Sağ')+' · X '+fmt(g.x)+' · Y '+fmt(g.y)+' · Boşluk '+fmt(g.gap)+' mm')
 }
 const files=[['Kesim.dxf',dxf(s,0,false,result)],['Kontrol.txt','\uFEFF'+lines.join('\r\n')]]
 if(d.bends.length)files.push(['Bukum.csv',tableText(s)],['Bukum_Referansi.dxf',dxf(s,0,true,result)])
 return files
}
function exportFlat(s,rotate,axes,result){
 download(new Blob([dxf(s,rotate,axes,result)],{type:'application/dxf'}),'_'+s.type+'_sac_acilim.dxf')
}
const keyText=x=>x.trim().toLocaleLowerCase('tr-TR').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replaceAll('ı','i')
const tableKey='eksen.sheet.gauges.10'
const headers={malzeme:'material',material:'material',t:'t',kalinlik:'t',r:'r',yaricap:'r',aci:'angle',angle:'angle',k:'k','etkin k':'k',pay:'ba',ba:'ba',dusum:'bd',bd:'bd',bukum:'leg',soldan:'axis'}
function parseTable(text){
 if(typeof text!=='string'||text.length>262144||text.includes('\0'))throw Error('Tablo UTF-8 olmalı ve 256 KB sınırını aşmamalı.')
 const lines=text.trim().split(/\r\n?|\n/).filter(v=>v.trim())
 if(lines.length<2||lines.length>1001)throw Error('Tabloya başlık ve 1–1000 satır ekle.')
 const sep=lines[0].includes(';')?';':lines[0].includes('\t')?'\t':','
 function parseLine(line){
  const cells=[];let value='',quoted=false
  for(let i=0;i<line.length;i++){
   const c=line[i]
   if(c==='"'){
    if(quoted&&line[i+1]==='"'){value+='"';i++}else quoted=!quoted
   }else if(!quoted&&c===sep){cells.push(value.trim());value=''}
   else value+=c
  }
  if(quoted)throw Error('Tabloda kapanmayan tırnak var.')
  cells.push(value.trim())
  return cells
 }
 const names=parseLine(lines.shift()).map(v=>headers[keyText(v.replace(/\([^)]*\)/g,''))])
 if(names.some(n=>typeof n!=='string')||new Set(names).size!==names.length||!names.includes('t'))throw Error('Başlıkları kontrol et. Malzeme, t, R, Açı, K, Pay ve Düşüm kullanılabilir.')
 return lines.map((line,i)=>{
  const values=parseLine(line),row={material:''}
  const fail=msg=>{throw Error((i+2)+'. satır · '+msg)}
  if(values.length!==names.length)fail('Sütun sayısı farklı.')
  for(const [j,val] of values.entries()){
   if(!val)continue
   const name=names[j]
   if(name==='material'){
    if(val.length>64||/[\x00-\x1f]/.test(val))fail('Malzeme adı geçersiz.')
    row.material=val
    continue
   }
   if(!/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(val))fail('Sayısal hücre geçersiz.')
   const v=Number(val.replace(',','.'))
   if(!Number.isFinite(v)||Math.abs(v)>20000)fail('Değer aralık dışında.')
   row[name]=+v.toFixed(6)
  }
  if(!(row.t>=.01&&row.t<=2000)||(row.r!=null&&!(row.r>=.01&&row.r<=2000)))fail('Kalınlık ve iç yarıçap 0,01–2000 mm olmalı.')
  if(row.k!=null&&(row.k<0||row.k>1))fail('K değeri 0–1 aralığında olmalı.')
  if(row.angle!=null&&(Math.abs(row.angle)<5||Math.abs(row.angle)>150))fail('Büküm açısı 5–150° olmalı.')
  if(row.leg!=null&&![1,2].includes(row.leg))fail('Büküm sırası 1 veya 2 olmalı.')
  if(row.ba!=null||row.bd!=null){
   if(!row.angle||!row.r)fail('Pay ve düşüm için açı ve R gerekiyor.')
   const a=Math.abs(row.angle)*Math.PI/180,twice=2*(row.r+row.t)*Math.tan(a/2)
   const ba=row.ba??twice-row.bd
   if(ba<row.r*a-1e-6||ba>(row.r+row.t)*a+1e-6)fail('Pay nötr ekseni sacın dışına taşıyor.')
   if(row.bd!=null&&Math.abs(twice-row.bd-ba)>2e-6)fail('Büküm payı ile düşümü tutarsız.')
   if(row.k!=null&&Math.abs(ba-a*(row.r+row.t*row.k))>2e-6+a*row.t*5.1e-7)fail('K katsayısı ile büküm değeri tutarsız.')
  }
  return row
 })
}
function matchedRows(rows,material){
 const preferred=rows.filter(r=>r.material&&keyText(r.material)===keyText(material))
 return preferred.length?preferred:rows.filter(r=>!r.material)
}
function bendFromTable(rows,s){
 const next={...s}
 if(s.type==='P')throw Error('Önce L, U veya Z kesitini seç.')
 for(const key of s.type==='L'?['']:['','2']){
  const angle=s['angle'+key]??90
  const fits=rows.filter(row=>row.t===s.t&&(row.r==null||row.r===s.r)&&
    (row.angle==null||Math.abs(row.angle)===angle)&&(row.leg==null||row.leg===(key?2:1))&&
    (row.k!=null||row.ba!=null||row.bd!=null))
  const score=r=>4*('leg'in r)+2*('angle'in r)+('r'in r)
  fits.sort((a,b)=>score(b)-score(a))
  const name=(key?'Sağ':'Sol')+' büküm'
  if(!fits.length)throw Error(name+' için t, R ve açıyla eşleşen satır bulunamadı.')
  const best=fits[0],a=angle*Math.PI/180
  const amount=row=>row.ba??(row.bd!=null?2*(s.r+s.t)*Math.tan(a/2)-row.bd:a*(s.r+row.k*s.t))
  if(fits.some(row=>score(row)===score(best)&&Math.abs(amount(row)-amount(best))>1.e-6))
   throw Error(name+' için birden çok farklı reçete var. Tabloyu düzenle.')
  delete next['ba'+key];delete next['bd'+key]
  if(best.bd!=null&&best.ba==null)next['bd'+key]=best.bd
  else next['ba'+key]=+amount(best).toFixed(6)
 }
 develop(next)
 return next
}
function tableText(s){
 const lines=['Büküm;Soldan (mm);Açı (°);R (mm);t (mm);Pay (mm);Düşüm (mm);Etkin K']
 for(const [i,b] of develop(s).bends.entries())lines.push([i+1,b.axis,b.direction*b.angle,s.r,s.t,b.ba,b.bd,(b.ba/b.a-s.r)/s.t].map(n=>n.toFixed(6).replace(/\.?0+$/,'').replace('.',',')).join(';'))
 return '\uFEFF'+lines.join('\r\n')
}
function table(s){
 download(new Blob([tableText(s)],{type:'text/csv;charset=utf-8'}),'_bukum.csv')
}
function open(edit=false,converted=null){
 if(edit&&model().sheet?.outline)return form()
 if(!converted&&!edit&&!componentSession&&!canReplace())return
 const s=edit?model().sheet:converted?.sheet||initial
 if(!s)return
 const source=s.linkedDraft?window.Draft13?.get(s.sourceDraft):null
 let driven=s
 const modified=edit&&!!(rounds().length||steps().length)
 const toggle=spec=>modified&&['open','open2'].some(k=>!!spec[k]!==!!s[k])
 let timer,serial=0,verified=null
 const gauge=[.5,.6,.8,1,1.2,1.5,2,2.5,3,4,5,6,8,10,12,15,20]
 const material=window.Materials?.assigned?.()?.name||''
 let tableData=[],tableRaw=''
 const mark=s.vmark
 const oneCorner=(key,title)=>{
  const c=s.corner?.items?.[key]
  return `<div class="sm-legtitle"><strong>${title}</strong>${select('kind_'+key,edgeKinds,c?.kind||'none')}</div>
   <div class="fields">${fields([['size_'+key,'X / R',c?.size??3],['depth_'+key,'Y',c?.depth??4]])}</div>`
 }
 const select=(id,opts,val)=>`<select name="${id}">${Object.entries(opts).map(([k,t])=>`<option value="${k}" ${k===val?'selected':''}>${t}</option>`).join('')}</select>`
 const opt=(key,title,on)=>`<label class="sm-check"><input type="checkbox" name="${key}" ${on?'checked':''}>${title}</label>`
 function leg(key,title){
  const method=['ba','bd'].find(k=>s[k+key]!=null)||'k'
  return `<div class="sm-leg" id="smLeg${key}">
   <div class="sm-legtitle"><strong>${title} kanat</strong>${opt('open'+key,'Düzleştir',s['open'+key])}</div>
   <div class="fields">${fields([['h'+key,'Dış boy',s.type==='P'?Math.max(s.h,s.r+s.t+10):s['h'+key]??s.h],['angle'+key,'Büküm açısı',s['angle'+key]??90,'°']])}</div>
   <div class="sm-manual">${select('method'+key,{k:'K ile hesapla',ba:'Pay gir',bd:'Düşüm gir'},method)}
    <div class="num"><input aria-label="${title} büküm değeri" type="number" step="any" name="amount${key}" value="${method==='k'?'':s[method+key]}"><span>mm</span></div></div>
  </div>`
 }
 const dlg=InlineTools.open(edit?'Sac levhayı düzenle':'Yeni sac levha',`<form id="sheetEditor" novalidate>
  <section class="sm-preview"><div id="smImage"></div><div class="sm-summary"></div></section>
  <section class="sm-options">
   <div class="sm-tabs"><button type="button" id="smBase" class="active">Ölçüler</button><button type="button" id="smCut">Kesimler</button><button type="button" id="smSpecial">Köşe ve dizi</button><button type="button" id="smTable">Tablo</button></div>
   <div id="smTables" hidden>
    <strong>Malzemeye göre kalınlık ve büküm</strong>
    <small id="smMaterial"></small>
    <small>UTF-8 CSV veya sekmeli metin yükle. Yalnız t zorunludur. Boş malzeme genel satırdır. Açı derecedir. Tüm uzunluklar mm cinsindendir.</small>
    <div class="sm-manual">
     <button type="button" id="smTemplate" class="secondary">CSV örneği indir</button>
     <button type="button" id="smImport" class="secondary">Tablo yükle</button>
     <input type="file" id="smCsv" accept=".csv,.tsv,.txt" hidden>
    </div>
    <div class="sm-leg">
     <small id="smRowsInfo" role="status"></small>
     <label class="field">Tablo satırı<select name="tableRow" style="max-width:100%;width:100%"></select></label>
     <button type="button" class="secondary fullbtn" id="smUseRow">Satırdan t, R ve K al</button>
     <small>Malzeme adı belgeyle eşleşirse o malzemeye ait kalınlıklar Ölçüler sekmesinde görünür. Satır seçimi belge malzemesini değiştirmez.</small>
     <button type="button" class="primary fullbtn" id="smUseBends">Bükümleri tablodan hesapla</button>
     <small>Mevcut t, R ve açıya uyan pay, düşüm veya K kullanılır. K ile bulunan pay sabitlenir. Ölçüler değiştiğinde yeniden hesapla. Büküm CSV dosyası da geri yüklenebilir.</small>
    </div>
    <div class="sm-manual"><button type="button" id="smRemember" class="secondary">Tarayıcıda sakla</button><button type="button" id="smForget" class="secondary">Tabloyu kaldır</button></div>
    <small>Kayıt bu tarayıcı adresiyle sınırlıdır. Uygulanan ölçüler proje dosyasında saklanır.</small>
   </div>
   <div id="smSize">
    ${!edit&&!converted&&!model().components?`<button id="smConvert" type="button" class="secondary fullbtn">${I('layer')} Açık plakayı saca dönüştür</button>`:''}
    ${converted?`<small id="smConverted">XY merkezlendi. Uygula ile geçmişi bağımsız bir sac gövdesine dönüştürürsün. Ctrl+Z ile geri alabilirsin.</small>`:''}
    <div class="fields"><label class="field">Kesit${select('type',{P:'Düz',L:'L · Tek büküm',U:'U · İki büküm',Z:'Z · Kademe'},s.type)}</label>
    ${fields([['t','Kalınlık',s.t],['w','Taban genişliği',s.w],['length','Parça boyu',s.length],['r','İç yarıçap',s.r],['k','K katsayısı',s.k,'']])}</div>
    <div class="sm-gauge"><span>Kalınlık tablosu</span>${select('gauge',{'':'Ölçü seç',...Object.fromEntries(gauge.map(v=>['t'+v,fmt(v)+' mm']))},'')}</div>
    <button type="button" id="smFold" class="secondary fullbtn"></button>
    ${leg('','Sol')}${leg('2','Sağ')}
    <div class="sm-leg" id="smJogBox" hidden>
     <div class="fields">${fields([['jog','Kademe ofseti',s.type==='Z'?+jogOffset(s).toFixed(6):20]])}
     <button type="button" id="smJog" class="secondary">Kademeyi hesapla</button></div>
     <small>İki kanadın orta düzlemleri arasındaki dik mesafe. Sol açı iki büküme uygulanır, taban genişliği yeniden hesaplanır.</small>
    </div>
    <small>Dış boylar teorik kesişime kadar ölçülür. Açı, düz sacdan itibaren dönüş miktarıdır.</small>
   </div>
   <div id="smTools" hidden>
    <div class="fields"><label class="field">Dış köşeler${select('corner',{none:'Keskin',chamfer:'45° pah',round:'Radyüs',custom:'Ayrı düzenle'},s.corner?.kind||'none')}</label>
     ${fields([['cornerSize','Köşe ölçüsü',s.corner?.size??3]])}</div>
    <div id="smIndividual" hidden>
      <small>Açınımda alt kenar öndedir. İki boylu pahta X ve Y kenarlarını ayrı belirle.</small>
      ${Object.entries(corners).map(([k,t])=>`<div class="sm-leg">${oneCorner(k,t)}</div>`).join('')}
    </div>
    <div class="sm-leg" id="smRelief">
     <div class="fields">
      <label class="field">Büküm rahatlatma${select('reliefSide',{none:'Çentik yok',left:'Sol büküm',right:'Sağ büküm',both:'İki büküm'},s.relief?.side||'none')}</label>
      <label class="field">Kenardan${select('reliefEdge',{front:'Ön',rear:'Arka',both:'İki uçtan'},s.relief?.edge||'both')}</label>
      ${fields([['reliefMargin','Teğetten uzantı',s.relief?.margin??1],['reliefDepth','Çentik derinliği',s.relief?.depth??4]])}
     </div>
     <small>Çentik bükümün tümünü ve iki yandaki uzantıyı keser.</small>
     <div class="fields">
      <label class="field">Açınım V çentiği${select('markSide',sides,mark?.side||'none')}</label>
      <label class="field">Kenardan${select('markEdge',ends,mark?.edge||'both')}</label>
      ${fields([['markWidth','V eni',mark?.width??1],['markDepth','V derinliği',mark?.depth??1]])}
     </div>
     <small>V çentiği yalnız açınım DXF ve düz katı kopyasında kesilir. Bükülmüş modelde gösterilmez.</small>
    </div>
    <div class="sm-leg"><div class="sm-legtitle"><strong>Delik ve yuva dizisi</strong></div>
     <div class="fields">
      <label class="field">Düz yüz${select('gridPanel',labels,'web')}</label>
      <label class="field">Kesim${select('gridKind',kinds,'circle')}</label>
      ${fields([['cols','Sütun',4,'adet'],['rows','Satır',3,'adet'],['stepX','X aralığı',15],['stepY','Y aralığı',15],['gridD','Çap / X eni',5],['gridL','Boy / Y eni',10],['gridRadius','Köşe radyüsü',0]])}
     </div>
     <div class="sm-legtitle" style="margin-top:12px">${opt('stagger','Şaşırtmalı',false)}<button type="button" class="secondary" id="smGrid">${I('pattern')} Diziyi ekle</button></div>
     <small>Dizi seçilen yüzün ortasına yerleşir. Her kesimi Kesimler sekmesinde ayrı düzenleyebilirsin. En çok 64 kesim.</small>
    </div>
   </div>
   <div id="smPunch" hidden>
    <div class="sm-legtitle"><strong>Yüzeye dik kesim</strong><button type="button" class="secondary" id="smAdd">${I('plus')} Kesim ekle</button></div>
    <small>X, açınımda seçili düz yüzün solundan, Y ise alt kenardan ölçülür. Yuva boyu iki uç arasındaki toplam mesafedir.</small>
    <div id="smPanelSizes"></div>
    <div id="smList"></div>
   </div>
  </section>
  <small id="smLink" hidden></small>
  <div class="sm-exports">${opt('axes','Büküm çizgileri',true)}${opt('rotate','DXF 90°',false)}${opt('reverse','+180°',false)}
    <span id="smStatus" role="status"></span></div>
  <div class="err" role="alert"></div>
  <div class="sm-controls">
   <button type="button" class="secondary" id="sheetDxf">${I('out')} Açınım DXF</button>
   <button type="button" class="secondary" id="smBlank" title="Açınımı bağımsız .eksen gövdesi olarak indir. Asıl model değişmez.">${I('out')} Düz katı</button>
   <button type="button" class="secondary" id="smBends">${I('out')} Büküm CSV</button>
   <span></span>${btn('close','close','Vazgeç')}${confirmBtn(edit||converted?'Uygula':'Oluştur')}
  </div>
 </form>`,{wide:true})
 dlg.addEventListener('close',()=>{++serial;clearTimeout(timer)},{once:true})
 const f=$('sheetEditor'),el=k=>f.elements.namedItem(k),error=q('.err',f),submit=q('[type=submit]',f)
 const round=x=>Number(x.toFixed(6))
 const number=k=>round(el(k).valueAsNumber)
 const rows=()=>qa('.sm-cutrow',f)
 let id=0
 function add(h){
  if(rows().length>=64)return
  const key='sm'+id+++'_'
  const row=document.createElement('div')
  row.className='sm-cutrow';row.dataset.prefix=key
  row.innerHTML=`<div class="sm-rowhead">${select(key+'panel',labels,h.panel)}${select(key+'kind',kinds,h.kind)}<button type="button" title="Kesimi sil">${I('trash')}</button></div>
   <div class="fields">${fields([[key+'x','X',h.x],[key+'y','Y',h.y],[key+'d','Çap / X eni',h.d],[key+'l','Boy / Y eni',h.kind==='rect'||h.l>h.d?h.l:2*h.d],[key+'rv','Radyüs',h.rv??0]])}</div>`
  q('button',row).onclick=()=>{row.remove();update()}
  $('smList').append(row)
  return row
 }
 function read(){
  const type=el('type').value
  const spec={type,w:number('w'),length:number('length'),t:number('t'),r:number('r'),k:number('k'),h:type==='P'?s.h:1}
  if(s.sketchFrame)spec.sketchFrame=clone(s.sketchFrame)
  if(s.sourceDraft)spec.sourceDraft=s.sourceDraft
  if(type==='P'){
   if(!(spec.r>=.01&&spec.r<=2000))spec.r=s.r
   if(!(spec.k>=0&&spec.k<=1))spec.k=s.k
  }
  for(const key of ['','2']){
   const enabled=type!=='P'&&(!key||type!=='L')
   $('smLeg'+key).hidden=!enabled
   if(!enabled)continue
   spec['h'+key]=number('h'+key)
   spec['angle'+key]=number('angle'+key)
   if(el('open'+key).checked)spec['open'+key]=true
   const m=el('method'+key).value
   el('amount'+key).parentElement.hidden=m==='k'
   if(m!=='k')spec[m+key]=number('amount'+key)
  }
  for(const key of ['k','r'])el(key).closest('label').hidden=type==='P'
  $('smJogBox').hidden=type!=='Z'
  $('smRelief').hidden=type==='P'
  for(const option of el('reliefSide').options)option.disabled=type==='L'&&['both','right'].includes(option.value)
  const relieve=type!=='P'&&el('reliefSide').value!=='none'
  for(const key of ['reliefEdge','reliefMargin','reliefDepth'])el(key).disabled=!relieve
  if(relieve)spec.relief={side:el('reliefSide').value,edge:el('reliefEdge').value,margin:number('reliefMargin'),depth:number('reliefDepth')}
  for(const op of el('markSide').options)op.disabled=type==='L'&&['both','right'].includes(op.value)
  const mark=type!=='P'&&el('markSide').value!=='none'
  for(const key of ['markEdge','markWidth','markDepth'])el(key).disabled=!mark
  if(mark)spec.vmark={side:el('markSide').value,edge:el('markEdge').value,width:number('markWidth'),depth:number('markDepth')}
  const custom=el('corner').value==='custom'
  $('smIndividual').hidden=!custom
  el('cornerSize').disabled=custom||el('corner').value==='none'
  if(!el('cornerSize').disabled)spec.corner={kind:el('corner').value,size:number('cornerSize')}
  if(custom){
   const items={}
   for(const key of Object.keys(corners)){
    const kind=el('kind_'+key).value
    el('size_'+key).disabled=kind==='none'
    el('depth_'+key).disabled=kind!=='clip'
    if(kind!=='none')items[key]={kind,size:number('size_'+key),...(kind==='clip'?{depth:number('depth_'+key)}:{})}
   }
   if(Object.keys(items).length)spec.corner={kind:'custom',items}
  }
  el('gridL').disabled=el('gridKind').value==='circle'
  el('gridRadius').closest('label').hidden=el('gridKind').value!=='rect'
  for(const op of el('gridPanel').options)op.disabled=op.value!=='web'&&(type==='P'||op.value==='right'&&type==='L')
  if(el('gridPanel').selectedOptions[0]?.disabled)el('gridPanel').value='web'
  const holes=[]
  for(const row of rows()){
   const p=row.dataset.prefix,kind=el(p+'kind').value
   for(const opt of el(p+'panel').options)opt.disabled=opt.value!=='web'&&(type==='P'||opt.value==='right'&&type==='L')
   el(p+'l').disabled=kind==='circle'
   el(p+'rv').closest('label').hidden=kind!=='rect'
   holes.push({kind,panel:el(p+'panel').value,x:number(p+'x'),y:number(p+'y'),d:number(p+'d'),l:number(p+'l'),...(kind==='rect'?{rv:number(p+'rv')}:{})})
  }
  if(holes.length)spec.holes=holes
  if(source){
   // The retained source controls only its own dimensions. Neutral-axis
   // lengths also determine the frame when the bend radius or gauge changes.
   const open=source.spec.open
   const keys=open?['w',...(type!=='P'?['angle','h']:[]),...(['U','Z'].includes(type)?['angle2','h2']:[])]:['w','length']
   const digest=a=>JSON.stringify([Object.keys(corners).map(k=>{
    const c=a.corner?.kind==='custom'?a.corner.items[k]:a.corner
    return c?[c.kind,c.size,c.depth]:null
   }),(a.holes||[]).map(h=>[h.panel,h.kind,h.x,h.y,h.d,h.kind==='circle'?h.d:h.l,h.rv||0])])
   const linked=type===s.type&&keys.every(k=>driven[k]===spec[k])&&(open||digest(s)===digest(spec))
   if(linked){
    spec.linkedDraft=true
    if(open){
     const shape=window.SketchSheet.make(source,spec.t,spec)
     driven=shape
     for(const k of keys)if(el(k).valueAsNumber!==shape[k])el(k).value=shape[k]
     for(const k of ['w','h','h2','angle','angle2','sketchFrame'])if(shape[k]!=null)spec[k]=shape[k]
    }
   }
   $('smLink').hidden=false
   $('smLink').textContent=linked?'Kaynak eskiz · '+source.name:
    'Bu değişiklik uygulanırsa sacın '+source.name+' ile bağlantısı ayrılır. Eskiz model ağacında kalır.'
   $('smLink').classList.toggle('sm-detach',!linked)
  }
  return spec
 }
 function update(){
  clearTimeout(timer)
  verified=null
  const id=++serial
  let spec
  try{spec=read()}catch(e){
   error.textContent=errorText(e)
   submit.disabled=$('smBlank').disabled=$('sheetDxf').disabled=$('smBends').disabled=true
   q('.sm-summary',f).innerHTML=$('smImage').innerHTML=''
   return
  }
  $('smFold').hidden=spec.type==='P'
  $('smFold').textContent=spec.open&&(spec.open2||spec.type==='L')?'Tümünü yeniden katla':'Tümünü düzleştir'
  const status=$('smStatus')
  status.textContent='CUT · Kesim   /   BEND · Büküm'
  $('smGrid').disabled=rows().length>=64
  error.textContent=''
  $('smAdd').disabled=rows().length>=64
  $('smCut').textContent='Kesimler · '+rows().length
  try{
   const base=develop({...spec,holes:[]})
   $('smPanelSizes').textContent=Object.entries(base.panels).sort((a,b)=>a[1].x-b[1].x).map(([k,v])=>labels[k]+' '+fmt(v.w)).join('   /   ')+' mm'
   const d=develop(spec)
   const clearance=d.cuts.flatMap(c=>d.bends.map(b=>Math.abs(c.x-b.axis)-b.ba/2-c.dx-c.radius))
   q('.sm-summary',f).innerHTML=summary(spec,d)+(clearance.length?kv('Kesim ile büküm',fmt(Math.min(...clearance))+' mm'):'')
   $('smImage').innerHTML=draw(spec,d)
   submit.disabled=$('smBlank').disabled=$('sheetDxf').disabled=false
   $('smBends').disabled=spec.type==='P'
   if(modified||exact(spec)){
    const moving=toggle(spec)
    $('smBlank').disabled=$('sheetDxf').disabled=true
    submit.disabled=moving||exact(spec)
    status.textContent='Kesim geometrisi doğrulanıyor…'
    $('smImage').classList.add('sm-checking')
    timer=setTimeout(async()=>{
     if(id!==serial||!dlg.open)return
     try{
      const body=moving?{model:model(),action:'refold',revised:spec}:{model:{...(edit?model():{}),sheet:spec}}
      const r=await api('sheet-flat',body)
      if(id!==serial||!f.isConnected)return
      verified=r
      $('smImage').innerHTML=draw(spec,d,r)
      $('smImage').classList.remove('sm-checking')
      status.textContent='Net alan '+fmt(r.area)+' mm² · '+r.loops+' kapalı kontur'
      submit.disabled=$('smBlank').disabled=$('sheetDxf').disabled=false
     }catch(e){
      if(id!==serial||!f.isConnected)return
      $('smImage').innerHTML=''
      status.textContent='DXF kapalı'
      error.textContent=errorText(e)
     }
    },210)
   }else $('smImage').classList.remove('sm-checking')
   return spec
  }catch(e){
   error.textContent=errorText(e)
   submit.disabled=$('smBlank').disabled=$('sheetDxf').disabled=$('smBends').disabled=true
   q('.sm-summary',f).innerHTML=$('smImage').innerHTML=''
  }
 }
 function switchPane(mode){
  for(const [k,id] of Object.entries({smBase:'smSize',smCut:'smPunch',smSpecial:'smTools',smTable:'smTables'})){
   $(id).hidden=k!==mode;$(k).classList.toggle('active',k===mode)
  }
 }
 for(const k of ['smBase','smCut','smSpecial','smTable'])$(k).onclick=()=>switchPane(k)
 if($('smConvert'))$('smConvert').onclick=async e=>{
  const b=e.currentTarget
  b.disabled=true
  error.textContent=''
  try{
   const converted=await api('sheet-flat',{action:'convert',model:model()})
   if(dlg.open){dlg.close();open(false,converted)}
  }catch(e){error.textContent=errorText(e)}finally{b.disabled=false}
 }
 $('smFold').onclick=()=>{
  const active=el('open').checked&&(el('open2').checked||el('type').value==='L')
  for(const key of ['open','open2'])el(key).checked=!active
  update()
 }
 $('smGrid').onclick=()=>{
  try{
   const spec=read(),d=develop(spec)
   const panel=el('gridPanel').value,kind=el('gridKind').value
   const cols=number('cols'),count=number('rows'),sx=number('stepX'),sy=number('stepY')
   if(![cols,count].every(v=>Number.isInteger(v)&&v>0)||cols*count+rows().length>64)throw Error('Toplam kesim sayısı 1 ile 64 arasında olmalı.')
   if(!(sx>0&&sy>0))throw Error('Pozitif dizi aralığı girin.')
   const shift=el('stagger').checked&&count>1?sx/2:0
   const grid=[]
   for(let j=0;j<count;j++)for(let i=0;i<cols;i++){
    const x=round((d.panels[panel].w-(cols-1)*sx-shift)/2+i*sx+(j%2)*shift)
    const y=round((spec.length-(count-1)*sy)/2+j*sy)
    grid.push({panel,kind,x,y,d:number('gridD'),l:number('gridL'),...(kind==='rect'?{rv:number('gridRadius')}:{})})
   }
   develop({...spec,holes:[...(spec.holes||[]),...grid]})
   grid.forEach(add);switchPane('smCut');update()
  }catch(e){error.textContent=errorText(e)}
 }
 for(const h of s.holes||[])add(h)
 $('smAdd').onclick=()=>{
  let x=10,y=10
  try{const spec=read();x=round(develop({...spec,holes:[]}).panels.web.w/2);y=round(spec.length/2)}catch{}
  const row=add({kind:'circle',panel:'web',x,y,d:5,l:10})
  update();row?.scrollIntoView({block:'nearest'})
 }
 f.oninput=e=>{
  if(['rotate','reverse','axes','jog','tableRow'].includes(e.target.name)||e.target.id==='smCsv')return
  if(e.target===el('type')&&e.target.value==='L'){
   for(const key of ['markSide','reliefSide'])if(['right','both'].includes(el(key).value))el(key).value=el(key).value==='both'?'left':'none'
  }
  if(e.target===el('gauge')&&el('gauge').value)el('t').value=el('gauge').value.slice(1)
  if(e.target===el('t'))el('gauge').value=''
  update()
 }
 $('sheetDxf').onclick=async e=>{
  const spec=read()
  if((modified||exact(spec))&&!verified)return
  const tag=serial,b=e.currentTarget
  b.disabled=true
  try{
   const result=verified||await api('sheet-flat',{model:{...(edit?model():{}),sheet:spec}})
   if(tag===serial&&f.isConnected)exportFlat(spec,(el('rotate').checked?90:0)+(el('reverse').checked?180:0),el('axes').checked,result)
  }catch(err){if(tag===serial&&f.isConnected)error.textContent=errorText(err)}
  finally{if(tag===serial&&f.isConnected)b.disabled=false}
 }
 $('smBends').onclick=()=>{const spec=update();if(spec)table(spec)}
 $('smJog').onclick=()=>{
  try{
   const spec=read()
   const w=jogWidth(spec,number('jog'))
   develop({...spec,w,angle2:spec.angle})
   el('w').value=w;el('angle2').value=spec.angle
   update()
  }catch(e){error.textContent=errorText(e)}
 }
 $('smBlank').onclick=async e=>{
  const spec=read(),tag=serial
  if((modified||exact(spec))&&!verified)return
  const button=e.currentTarget
  button.disabled=true
  error.textContent=''
  try{
   const m={...(edit?model():{}),sheet:spec}
   if(toggle(spec))m.operations=verified.operations
   const result=await api('sheet-flat',{action:'blank',model:m})
   if(tag!==serial||!dlg.open)return
   const payload={version:8,name:project.name+' · Açınım',model:result.model,density:project.density,material:project.material}
   download(new Blob([JSON.stringify(payload)],{type:'application/json'}),'_acilim.eksen')
   $('smStatus').textContent='Ayrı düz katı · '+fmt(result.area)+' mm²'
  }catch(e){if(tag===serial)error.textContent=errorText(e)}
  finally{if(tag===serial)button.disabled=false}
 }
 $('smMaterial').textContent='Belge malzemesi · '+(material||'Tanımsız')
 const info=$('smRowsInfo')
 const match=()=>matchedRows(tableData,material)
 const controls=['smUseRow','smUseBends','smRemember','smForget']
 function refreshTables(){
  const subset=match()
  const widths=subset.length?[...new Set(subset.map(r=>r.t))].sort((a,b)=>a-b):gauge
  const list=el('gauge')
  list.replaceChildren(new Option(subset.length?'Tablodan seç':'Ölçü seç',''))
  for(const v of widths)list.add(new Option(v.toLocaleString('tr-TR',{maximumFractionDigits:6})+' mm','t'+v))
  el('tableRow').replaceChildren()
  for(const [i,r] of tableData.entries()){
   const caption=[r.material||'Genel','t '+r.t,r.r!=null?'R '+r.r:'',r.angle?r.angle+'°':'',r.k!=null?'K '+r.k:'',
     r.ba!=null?'Pay '+r.ba:'',r.bd!=null?'Düşüm '+r.bd:''].filter(Boolean).join(' · ')
   el('tableRow').add(new Option(caption,String(i)))
  }
  if(subset.length)el('tableRow').value=String(tableData.indexOf(subset[0]))
  for(const k of controls)$(k).disabled=!tableData.length
  $('smUseBends').disabled=!subset.length
  el('tableRow').disabled=!tableData.length
  info.textContent=tableData.length?tableData.length+' satır · '+(subset.length?subset.length+' uygun satır':'Malzeme eşleşmedi. Varsayılan kalınlık listesi etkin.'):'Varsayılan 17 kalınlık etkin.'
 }
 try{
  const stored=localStorage.getItem(tableKey)
  if(stored){tableData=parseTable(stored);tableRaw=stored}
 }catch{}
 refreshTables()
 $('smImport').onclick=()=>$('smCsv').click()
 $('smCsv').onchange=async e=>{
  const file=e.target.files[0]
  if(!file)return
  e.target.value=''
  error.textContent=''
  try{
   if(file.size>262144)throw Error('Tablo en fazla 256 KB olabilir.')
   const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
   if(!dlg.open)return
   tableData=parseTable(text);tableRaw=text
   refreshTables()
  }catch(e){error.textContent=errorText(e)}
 }
 $('smTemplate').onclick=()=>{
  const row=read()
  if(!(row.t>=.01&&row.r>=.01&&row.k>=0&&row.k<=1))return
  const csv='\uFEFFMalzeme;t;R;Açı;K;Pay;Düşüm\r\n;'+[row.t,row.r,'',row.k,'',''].map(n=>String(n).replace('.',',')).join(';')
  download(new Blob([csv],{type:'text/csv;charset=utf-8'}),'_sac_tablo.csv')
 }
 $('smRemember').onclick=()=>{
  try{localStorage.setItem(tableKey,tableRaw);info.textContent='Tablo bu tarayıcıda saklandı.'}
  catch{info.textContent='Tarayıcı kaydetmeye izin vermedi. CSV dosyanı sakla.'}
 }
 $('smForget').onclick=()=>{
  tableData=[];tableRaw='';refreshTables()
  try{localStorage.removeItem(tableKey)}
  catch{info.textContent='Yerel kayıt silinemedi.'}
 }
 $('smUseRow').onclick=()=>{
  const row=tableData[Number(el('tableRow').value)]
  if(!row)return
  for(const key of ['t','r','k'])if(row[key]!=null)el(key).value=row[key]
  if(row.k!=null)for(const key of ['','2'])el('method'+key).value='k'
  el('gauge').value=''
  switchPane('smBase')
  update()
 }
 $('smUseBends').onclick=()=>{
  try{
   const next=bendFromTable(match(),read())
   for(const key of next.type==='L'?['']:['','2']){
    const mode=next['ba'+key]==null?'bd':'ba'
    el('method'+key).value=mode
    el('amount'+key).value=next[mode+key]
   }
   switchPane('smBase');update()
  }catch(e){error.textContent=errorText(e)}
 }
 f.onsubmit=async e=>{
  e.preventDefault()
  if(waiting)return
  if(submit.disabled)return
  const spec=read()
  const p=clone(project)
  if(edit){
   p.model.sheet=spec
   if(toggle(spec)){
    if(!verified?.operations)return
    p.model.operations=verified.operations
   }
  }
  else{
   p.model={sheet:spec};p.cam={...baseCam,op:'profile'};p.setups={}
   delete p.jobs;delete p.drawings
   if(!componentSession&&!converted)p.name=titles[spec.type]+' sac levha'
  }
  const reset=!converted&&!edit&&!componentSession
  try{
   if(await apply(p,'stock',true,reset?'reset':'edit',true)){
    if(reset){dirty=true;nameBar()}
    dlg.close()
   }
  }catch(err){error.textContent=errorText(err)}
 }
 update()
}
function form(){
 const s=model().sheet
 if(!s)return false
 const d=develop(s)
 const source=s.linkedDraft?window.Draft13?.get(s.sourceDraft):null
 $('right').innerHTML=(s.outline?rightTitle('layer','Sac levha','Serbest kontur')+
  '<div class="pane">'+kv('Dış ölçüler',fmt(s.w)+' × '+fmt(s.length)+' mm')+
   kv('İç kesim',(s.outline.innerProfiles||[]).length)+
   (source?'<div class="actions"><button type="button" class="secondary fullbtn" id="smEditSource">'+I('sketch')+esc(source.name)+' · Düzenle</button></div>':'')+
  '</div><form id="editor" class="pane"><div class="fields">'+fields([['t','Sac kalınlığı',s.t,'mm','full']])+'</div>'+
  '<div class="err" id="formerr" role="alert"></div><div class="actions">'+confirmBtn('Uygula')+'</div></form>'+
  '<div class="pane"><h3>Açınım</h3><p class="detail">Bu kontur düz sac olarak işlenir. DXF gerçek dış hatları ve iç kesimleri içerir.</p>':
  rightTitle('layer',titles[s.type]+' · Sac levha',d.bends.map(b=>b.open?'Açık':fmt(b.direction*b.angle)+'°').join(' / ')||'Bükümsüz')+
  (d.bends.length&&window.Bend26?Bend26.controls():'')+
  `<div class="pane"><h3>Kesit</h3>${kv('Taban',fmt(s.w)+' mm')}${kv('Parça boyu',fmt(s.length)+' mm')}${kv('Kalınlık',fmt(s.t)+' mm')}
   ${s.type==='P'?'':kv('İç yarıçap',fmt(s.r)+' mm')+kv('K katsayısı',fmt(s.k))}
   ${kv('Sac aracındaki kesimler',d.cuts.length)}
   ${steps().length?kv('Ek eskizler',steps().filter(s=>!s.node?.off).length):''}
   <div class="actions">${btn('sheet-edit','edit','Sac levhayı düzenle','secondary fullbtn')}</div>
  </div><div class="pane"><h3>Açınım</h3>${summary(s,d)}`)+`<div id="smDirectError" class="err" role="alert"></div>
   ${s.vmark?'<small>V çentiği yalnız açınım DXF ve düz katı kopyasında kesilir.</small>':''}
   ${advice42(s,steps())}
   <div class="actions"><button class="secondary fullbtn" id="sheetFlat">${I('out')} Açınım DXF</button></div>
   <button class="secondary fullbtn" id="sheetQA32">Açınımı kontrol et</button>
   <section id="sheetReport32" aria-live="polite"></section></div>`
 if(d.bends.length&&window.Bend26)Bend26.bind(s,d)
 if(s.outline){
  const f=$('editor'),thickness=f.elements.namedItem('t')
  thickness.min='.01';thickness.max='2000'
  if(source)$('smEditSource').onclick=()=>{if(sketchReady()){select(source.id);Draft13.edit(source)}}
  f.oninput=e=>{
   if(e.target!==thickness)return
   f.dataset.changed='1'
   $('sheetFlat').disabled=$('sheetQA32').disabled=true
   $('sheetReport32').replaceChildren()
   $('formerr').textContent=''
  }
  Manager9.bind(f,()=>{
   const p=clone(project)
   p.model.sheet.t=thickness.valueAsNumber
   return [p,'stock',false]
  },{basic:true})
 }
 $('sheetQA32').onclick=async e=>{
  const b=e.currentTarget,origin=project,output=$('sheetReport32')
  b.disabled=true;output.textContent='Kesimler ve açınım hesaplanıyor…'
  try{
   const r=await api('sheet-flat',{model:model()})
   if(!output.isConnected||project!==origin||$('editor')?.dataset.changed)return
   const min=r.bendGaps32?.[0],gaps=gaps42(r)
   packet32(s,r)
   output.innerHTML=kv('Net alan',fmt(r.area)+' mm²')+kv('Kesim boyu',fmt(r.cutLength)+' mm')+kv('İç kontur',r.loops-1)+
    (min?kv('En yakın büküm',fmt(min.gap)+' mm')+'<p class="detail">'+(min.side==='left'?'Sol':'Sağ')+' büküm · X '+fmt(min.x)+' · Y '+fmt(min.y)+' mm</p>':'')+
    (gaps.length?'<h3>En dar boşluklar</h3><p class="detail">Atölyenizin alt sınırlarını mm olarak girin. Boş bırakılan değerler için uygunluk değerlendirilmez.</p>'+
      gaps.map(({key,label,value})=>'<label class="field">'+label+' · '+fmt(value)+' mm<input type="number" min="0" step="any" inputmode="decimal" placeholder="Alt sınır" name="'+key+'"></label>').join('')+
      '<p class="detail" role="status"></p>':'')+
    '<p class="detail">Kesim DXF ve kontrol özeti'+(d.bends.length?' · Büküm CSV ve referans DXF':'')+'</p>'+
    '<button class="primary fullbtn" type="button">'+I('out')+' Sac paketi ZIP</button>'
   const button=output.querySelector('button'),inputs=[...output.querySelectorAll('input')],status=output.querySelector('[role=status]')
   function inspect(){
    const limits=Object.fromEntries(inputs.map(e=>[e.name,e.valueAsNumber]))
    const failed=gaps42(r,limits).filter(row=>row.low)
    const invalid=inputs.some(e=>!e.checkValidity())
    button.disabled=invalid||failed.length>0
    if(status)status.textContent=invalid?'Sıfır veya pozitif bir sınır girin.':failed.length?'Sınırın altında · '+failed.map(row=>row.label).join(' / ')+'. Kesim konumunu kontrol edin.':''
    return limits
   }
   output.oninput=inspect
   button.onclick=()=>{
    const limits=inspect()
    if(!button.disabled&&project===origin&&output.isConnected)download(Documents.zip(packet32(s,r,limits)),'_sac.zip')
   }
  }catch(err){if(output.isConnected)output.textContent=errorText(err)}
  finally{if(b.isConnected&&!$('editor')?.dataset.changed)b.disabled=false}
 }
 $('sheetFlat').onclick=async e=>{
  const b=e.currentTarget
  b.disabled=true
  const message=$('smDirectError')
  message.textContent=''
  try{
   const result=await api('sheet-flat',{model:model()})
   if(b.isConnected)exportFlat(s,false,true,result)
  }catch(err){message.textContent=errorText(err)}
  finally{b.disabled=false}
 }
 return true
}
window.Sheet={warnings42,advice42,gaps42,packet32,open,form,bendLines,develop,dxf,parseTable,tableText,matchedRows,bendFromTable,jogOffset,jogWidth}
})()
