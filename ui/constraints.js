/* Local sketch coordinates. Every point is the start of an edge or centre of a circle. */
;(()=>{
'use strict'
const defs={
 Distance:['Kenar uzunluğu','L','mm'],Diameter:['Çap','C','mm'],Radius:['Yarıçap','C','mm'],
 X:['Noktanın X konumu','P','mm'],Y:['Noktanın Y konumu','P','mm'],
 DX:['Yatay mesafe · B − A','PP','mm'],DY:['Düşey mesafe · B − A','PP','mm'],Length:['İki nokta arası','PP','mm'],
 Angle:['X eksenine açı','L','°'],Angle2:['İki kenar arası açı','LL','°'],
 Horizontal:['Yatay','L'],Vertical:['Düşey','L'],Parallel:['Paralel','LL'],Perpendicular:['Dik','LL'],
 Equal:['Eşit uzunluk','LL'],Collinear:['Eşdoğrusal','LL'],Concentric:['Eşmerkezli','CC'],EqualRadius:['Eşit yarıçap','CC'],
 AlignX:['Yatay hizala','PP'],AlignY:['Düşey hizala','PP'],SymX:['X eksenine simetrik','PP'],
 SymY:['Y eksenine simetrik','PP'],SymOrigin:['Orijine simetrik','PP'],
 PointOnLine:['Nokta doğru üzerinde','PL'],Midpoint:['C, A ile B’nin ortası','PPP'],Tangent:['Doğruya teğet daire','LC'],
 SymLine:['C doğrusuna simetrik','PPL'],Intersection:['A, B ve C doğrularının kesişiminde','PLL'],
 Lock:['Noktayı sabitle','P'],Unlock:['Noktayı serbest bırak','P'],
 FixEntity:['Öğeyi sabitle','P'],FreeEntity:['Öğeyi serbest bırak','P']
}
const num=v=>Number(v.toFixed(6))
const row=(v,t)=>'<option value="'+v+'">'+esc(t)+'</option>'
function entities(spec){
 const out=[]
 for(const p of [spec.profile,...(spec.innerProfiles||[])]){
   if(p.type==='circle')out.push({k:'C',x:p.x,y:p.y,r:p.r})
   else {
    const start=out.length
    p.points.forEach(([x,y],i)=>{
    const [u,v]=p.points[(i+1)%p.points.length]
    out.push({k:'L',x,y,u,v,end:start+(i+1)%p.points.length,angle:Math.atan2(v-y,u-x)*180/Math.PI})
    })
   }
 }
 return out
}
function value(t,a,b){
 switch(t){
  case 'Distance':return Math.hypot(a.u-a.x,a.v-a.y)
  case 'X':return a.x
  case 'Y':return a.y
  case 'DX':return b.x-a.x
  case 'DY':return b.y-a.y
  case 'Length':return Math.hypot(b.x-a.x,b.y-a.y)
  case 'Angle':return a.angle
  case 'Angle2':return ((b.angle-a.angle+540)%360)-180
  case 'Diameter':return 2*a.r
  case 'Radius':return a.r
  default:return 0
 }
}
function draw(svg,list,active,kinds,relations,chosen){
 const limits=(side,other)=>{
  const v=list.flatMap(p=>p.k==='C'?[p[side]-p.r,p[side]+p.r]:[p[side],p[other]])
  return [Math.min(...v),Math.max(...v)]
 }
 const [l,r]=limits('x','u'),[b,t]=limits('y','v')
 const scale=Math.min(389/(r-l),224/(t-b))
 const x=v=>246+(v-(l+r)/2)*scale,y=v=>154-(v-(b+t)/2)*scale
 const line=(a,b,c,d,attr='')=>'<line x1="'+a+'" y1="'+b+'" x2="'+c+'" y2="'+d+'" '+attr+'/>'
 let s='<g stroke="#d4dce6" stroke-dasharray="4,5">'+line(0,y(0),492,y(0))+line(x(0),0,x(0),308)+'</g>'
 let labels=''
 list.forEach((p,i)=>{
  const code=active.includes(i)?active[0]===i?'activeA':'activeB':''
  const circle=p.k==='C'
  const shape=attr=>circle?'<circle cx="'+x(p.x)+'" cy="'+y(p.y)+'" r="'+p.r*scale+'" '+attr+'/>':line(x(p.x),y(p.y),x(p.u),y(p.v),attr)
  s+='<g class="ce '+code+'" data-el="'+i+'">'+shape('class="hit"')+shape('')+'</g>'
  const isPt=kinds.includes('P')
  const X=circle||isPt?x(p.x):x((p.x+p.u)/2)
  const Y=circle||isPt?y(p.y):y((p.y+p.v)/2)
  labels+='<g class="ce '+code+'" data-el="'+i+'"><circle class="dot" cx="'+x(p.x)+'" cy="'+y(p.y)+'" r="'+(isPt?4:2)+'"/>'+
   '<text x="'+(X+7)+'" y="'+(Y-7)+'">'+(i+1)+'</text></g>'
 })
 let dims=''
 const marker=(i,px,py,text,lines)=>{
  const index=chosen===i?' selected':''
  dims+='<g data-link="'+i+'" class="con-annot'+index+'">'+lines+'<text x="'+Math.max(31,Math.min(460,px))+'" y="'+Math.max(15,Math.min(298,py))+'">'+esc(text)+'</text></g>'
 }
 relations.forEach((row,i)=>{
  if(!['Distance','Diameter','Radius','DX','DY','Length'].includes(row.t))return
  if(relations.length>18&&chosen!==i)return
  const a=list[row.a],b=list[row.b],ax=x(a.x),ay=y(a.y)
  const label=(row.ref?'(':'')+nice(row.v)+(row.ref?')':'')
  if(row.t==='Diameter'||row.t==='Radius'){
   const dx=a.r*scale*.707,dy=-dx
   marker(i,ax+dx+17,ay+dy-12,(row.t==='Diameter'?'Ø':'R')+label,line(ax,ay,ax+dx+8,ay+dy-8));return
  }
  const bx=b?x(b.x):x(a.u),by=b?y(b.y):y(a.v)
  let u=ax,v=ay,w=bx,z=by
  if(row.t==='DX')v=z=Math.min(ay,by)-30
  else if(row.t==='DY')u=w=Math.max(ax,bx)+30
  else{
   const d=Math.hypot(ax-bx,ay-by)||1,h=-(by-ay)/d,k=(bx-ax)/d
   const shift=(ax+bx-492)*h+(ay+by-308)*k>0?22:-22
   u+=shift*h;w+=shift*h;v+=shift*k;z+=shift*k
  }
  if(Math.hypot(u-w,v-z)<25&&i!==chosen)return
  marker(i,(u+w)/2,(v+z)/2+4,label,line(ax,ay,u,v)+line(u,v,w,z)+line(bx,by,w,z))
 })
 svg.innerHTML=s+labels+dims
}
function compatible(s){
 return ['extrude','revolve'].includes(s?.kind)&&!s.open&&[s.profile,...(s.innerProfiles||[])].every(p=>p.type==='circle'||p.type==='polygon'&&!p.r&&!p.radii&&!p.bulges)
}
function seedFor(id){
 const row=window.Draft13?.get(id)
 return row?Draft13.seed(row):specAt(id)
}
function open(){
 if(mode!=='design')return msg('Önce tek bir parça seç.')
 const ids=['stock',...steps().map((_,i)=>'@s'+i),...(window.Draft13?.rows()||[]).map(r=>r.id)]
   .filter(k=>compatible(seedFor(k))&&!window.SketchLinks?.source(specAt(k)))
 const target=window.SketchLinks?.source(specAt(selected))?.id||selected
 if(!ids.length||window.Draft13?.get(target)&&!ids.includes(target))return msg('İlişkiler için kapalı bir daire veya düz kenarlı çokgen seç.')
 editor(ids,ids.includes(target)?target:ids.at(-1))
}
function editor(ids,id){
 const title=k=>window.Draft13?.get(k)?.name||((k==='stock'?'Gövde':(Number(k.slice(2))+1)+'. işlem')+' · '+labelSpec(specAt(k)))
 let spec=clone(seedFor(id)),list=entities(spec),editing=-1,next='a',pending=false,ready=false
 spec.relations??=[]
 if(list.length>64)return msg('İlişkiler için en fazla 64 çizgi ve daire seç.',true)
 const opts=Object.entries(defs).filter(([k,[name,shape]])=>list.length>=shape.length&&[...'LCP'].every(c=>{
  const need=shape.split(c).length-1
  return list.filter(g=>c==='P'||g.k===c).length>=need
 })).map(([k,[name]])=>row(k,name)).join('')
 const undo=[]
 const dlg=InlineTools.open('Eskiz ilişkileri','<form id="conEditor"><div class="con-main"><div class="con-left"><div class="con-head"><select id="conSource" aria-label="Unsur">'+ids.map(k=>row(k,title(k))).join('')+'</select><strong id="conDof" role="status">Çözülüyor…</strong></div>'+
  '<svg id="conSvg" viewBox="0 0 492 308" aria-label="Eskiz öğeleri"></svg>'+
  '<div class="con-actions"><button type="button" id="conAuto" title="Tam yatay ve düşey kenarları kısıtla">Otomatik ilişki</button><button type="button" id="conFull" title="Kalan konum ve yarıçapları mevcut değerleriyle kilitle">Tam tanımla</button><button type="button" id="conUndo">Geri al</button></div>'+
  '<div class="con-actions"><button type="button" id="conSmart" aria-pressed="false" title="Kenara, daireye ya da iki noktaya tıkla">Akıllı ölçü</button><button type="button" id="conMissing">Eksik tanımı bul</button></div><div id="conReport" role="status" hidden></div></div>'+
  '<div class="con-right"><div class="fields"><label class="field full">İlişki veya ölçü<select id="conKind">'+opts+'</select></label>'+
  '<label class="field">A<select id="conA"></select></label><label class="field" id="conBbox">B<select id="conB"></select></label>'+
  '<label class="field full" id="conCbox"><span id="conCtext">C · Orta nokta</span><select id="conC"></select></label>'+
  '<label class="field" id="conDim">Ölçü<div class="num"><input type="number" step="any" id="conValue"><span id="conUnit"></span></div></label>'+
  '<label id="conRefBox"><input type="checkbox" id="conRef"> Referans</label></div>'+
  '<div class="con-actions"><button type="button" id="conAdd">Ekle</button><button type="button" id="conNew">Vazgeç</button><button type="button" id="conDelete">Sil</button></div>'+
  '<div id="conRows"></div></div></div><div class="err" role="alert"></div>'+
  '<div class="actions"><button type="button" id="conClear">Tümünü kaldır</button>'+btn('close','close','Kapat','secondary')+confirmBtn()+'</div></form>',{wide:true})
 const f=$('conEditor'),err=q('.err',f),A=$('conA'),B=$('conB'),C=$('conC'),kind=$('conKind'),dim=$('conValue'),ref=$('conRef')
 const save=q('[type=submit]',f)
 const report=$('conReport')
 let smart=false,pointA=null
 function clearReport(){
  smart=false;pointA=null
  $('conSmart').setAttribute('aria-pressed','false')
  report.replaceChildren();report.hidden=true
 }
 function reportText(text){
  report.textContent=text;report.hidden=false
 }
 function offer(text,fn){
  const b=document.createElement('button')
  b.type='button';b.textContent=text;b.onclick=fn
  report.append(b)
 }
 $('conSource').value=id
 const show=(k,on)=>$(k).hidden=!on
 const desc=i=>{const p=list[i];return (i+1)+' · '+(p.k==='C'?'Daire': 'Kenar')+' ('+nice(p.x)+', '+nice(p.y)+')'}
 const can=(j,c)=>c==='P'||list[j].k===c
 function highlight(reset){
  const t=kind.value,[label,shape,unit]=defs[t],a=+A.value,b=+B.value
  if(reset&&unit)dim.value=num(value(t,list[a],list[b]))
  dim.disabled=ref.checked||!unit
  draw($('conSvg'),list,[a,b,+C.value].slice(0,shape.length),shape,spec.relations,editing)
 }
 function select(r){
  const [title,shape,unit]=defs[kind.value]
  $('conCtext').textContent=kind.value==='SymLine'?'C · Simetri ekseni':kind.value==='Intersection'?'C · İkinci doğru':'C · Orta nokta'
  const active=r||{a:+A.value,b:+B.value,c:+C.value}
  for(const [el,key,c] of [[A,'a',shape[0]],[B,'b',shape[1]],[C,'c',shape[2]]]){
   if(!c)continue
   el.innerHTML=list.map((p,i)=>can(i,c)?row(i,c==='P'?desc(i).replace('Kenar','Köşe').replace('Daire','Merkez'):desc(i)):'').join('')
   if(Array.from(el.options).some(o=>+o.value===active[key]))el.value=active[key]
   if(el===B&&A.value===B.value)el.value=Array.from(el.options).find(o=>o.value!==A.value).value
  }
  if(shape.length===3&&[A.value,B.value].includes(C.value))C.value=Array.from(C.options).find(o=>![A.value,B.value].includes(o.value)).value
  show('conCbox',shape.length===3);show('conBbox',shape.length>1);show('conDim',!!unit);show('conRefBox',!!unit)
  ref.checked=!!r?.ref
  $('conUnit').textContent=unit||''
  highlight(true)
  if(r?.v!=null)dim.value=r.v
  next='a'
 }
 function render(index=-1){
  clearReport()
  editing=index
  const selected=spec.relations[index]
  if(selected)kind.value=selected.t
  $('conRows').innerHTML=spec.relations.map((r,i)=>{
   const [name,shape,unit]=defs[r.t],refs=[r.a,r.b,r.c].filter(v=>v!=null).map(v=>v+1).join(' / ')
   return '<button type="button" class="'+(i===index?'chosen':'')+'" data-rel="'+i+'"><span>'+(i+1)+'. '+name+' <small>['+refs+']</small></span><b>'+
    (unit?(r.ref?'(':'')+num(r.v)+' '+unit+(r.ref?')':''):'')+'</b></button>'
  }).join('')||'<small>İlişki seçip eskizdeki numaralara tıkla.</small>'
  show('conNew',!!selected);show('conDelete',!!selected)
  $('conAdd').textContent=selected?'Güncelle':'Ekle'
  $('conUndo').disabled=!undo.length
  $('conClear').disabled=!spec.relations.length
  save.disabled=!ready
  select(selected)
 }
 async function solve(rows,action='solve',initial=false,back=false){
  if(pending)return
  clearReport()
  pending=true;f.inert=true;err.textContent=''
  try{
   const result=await api('constraints',{spec:back?undo.at(-1):{...spec,relations:rows},action,target:+A.value})
   if(!f.isConnected)return
   if(['fix','pin'].includes(action)&&result.relations.length===spec.relations.length){
    reportText('Mevcut ilişkiler bu seçimi zaten sabitliyor.');return
   }
   if(back)undo.pop()
   else if(!initial){undo.push(spec);if(undo.length>40)undo.shift()}
   spec={...spec,...result};delete spec.dof
   list=entities(spec)
   $('conDof').textContent=result.dof===0?'Tam tanımlı':result.dof+' serbestlik derecesi'
   $('conDof').className=result.dof===0?'defined':''
   ready=true
   render()
   $('conRows').scrollTop=$('conRows').scrollHeight
  }catch(e){
   err.textContent=errorText(e)
   if(initial)$('conDof').textContent='Çözülemedi'
   else if(!back&&action==='solve'&&rows.length>=spec.relations.length){
    const index=editing>=0?editing:rows.length-1,candidate=rows[index]
    if(!candidate)return
    const indexes=(err.textContent.match(/\(([\d ,]+)\)/)?.[1]||'').split(',').map(n=>Number(n)-1).filter(n=>n>=0&&n<rows.length&&n!==index)
    const sameKey=r=>r.t===candidate.t&&r.a===candidate.a&&r.b===candidate.b&&r.c===candidate.c
    rows.forEach((r,i)=>{if(i!==index&&sameKey(r))indexes.push(i)})
    if(!candidate.ref&&defs[candidate.t][2]||indexes.length){
     reportText('Son değişiklik uygulanmadı. Çözüm seçenekleri')
     if(!candidate.ref&&defs[candidate.t][2])offer('Ölçüyü referansa çevir',()=>{
      const proposal=clone(rows)
      proposal[index].ref=true
      proposal[index].v=value(candidate.t,list[candidate.a],list[candidate.b])
      solve(proposal)
     })
     for(const i of new Set(indexes)){
      const r=rows[i]
      offer((i+1)+'. '+defs[r.t][0]+' satırını kaldırıp çöz',()=>solve(rows.filter((_,j)=>j!==i)))
     }
    }
   }
  }
  finally{pending=false;f.inert=false}
 }
 $('conSource').onchange=e=>{
  if(undo.length&&!confirm('Bu eskizdeki değişikliklerden vazgeçilsin mi?')){e.target.value=id;return}
  const next=e.target.value
  dlg.close();editor(ids,next)
 }
 kind.onchange=()=>{clearReport();select()}
 for(const el of [A,B,C])el.onchange=()=>{
  const active=[A,B,C].slice(0,defs[kind.value][1].length)
  const used=new Set([el.value])
  for(const other of active.filter(n=>n!==el).sort((a,b)=>a.options.length-b.options.length)){
   if(used.has(other.value)){
    const opt=Array.from(other.options).find(o=>!used.has(o.value))
    if(opt)other.value=opt.value
   }
   used.add(other.value)
  }
  next=el===A?'b':el===B&&defs[kind.value][1].length===3?'c':'a';highlight(true)
 }
 ref.onchange=()=>highlight(ref.checked)
 $('conSmart').onclick=()=>{
  if(smart){clearReport();return}
  render();err.textContent=''
  smart=true;$('conSmart').setAttribute('aria-pressed','true')
  reportText('Uzunluk için bir kenara, çap için daireye, mesafe için iki uç veya merkez noktasına tıkla.')
 }
 $('conMissing').onclick=async()=>{
  if(pending)return
  clearReport();err.textContent='';pending=true;f.inert=true
  try{
   const proposal=await api('constraints',{spec,action:'fully'})
   if(!f.isConnected)return
   const missing=proposal.relations.slice(spec.relations.length)
   reportText(missing.length?'Serbestlikleri gidermek için önerilen ölçüler. Tek tek eklemek için tıkla.':'Eskiz tam tanımlı.')
   for(const r of missing){
    const el=$('conSvg').querySelector('[data-el="'+r.a+'"] .dot')
    if(el)el.classList.add('free-dof')
    offer((r.a+1)+' · '+(r.t==='Radius'?'R':r.t)+' '+nice(r.v)+' mm',()=>solve([...spec.relations,r]))
   }
  }catch(e){err.textContent=errorText(e)}
  finally{pending=false;f.inert=false}
 }
 $('conSvg').onclick=e=>{
  const link=e.target.closest('[data-link]')
  if(link){render(+link.dataset.link);q('.chosen',$('conRows'))?.scrollIntoView({block:'nearest'});return}
  const target=e.target.closest('[data-el]')
  if(!target)return
  const i=+target.dataset.el,shape=defs[kind.value][1]
  if(smart){
   const pt=e.target.classList.contains('dot')||e.target.tagName.toLowerCase()==='text'
   if(pt&&pointA===null){pointA=i;reportText((i+1)+'. noktadan ölçü alınıyor. İkinci noktayı seç.');return}
   if(pointA!==null&&(!pt||i===pointA)){reportText('Başka bir uç veya merkez noktası seç.');return}
   const a=pointA
   clearReport()
   kind.value=a!==null?'Length':list[i].k==='C'?'Diameter':'Distance'
   select(a!==null?{a,b:i}:{a:i})
   dim.focus();dim.select();return
  }
  if(next==='c'&&shape.length===3){if(!can(i,shape[2]))return;C.value=i;C.onchange();return}
  let el=next==='b'&&shape.length>1?B:A
  if(!can(i,shape[el===A?0:1]))el=el===A?B:A
  if(!can(i,shape[el===A?0:1]))return
  el.value=i;el.onchange()
 }
 $('conRows').onclick=e=>{
  const item=e.target.closest('[data-rel]')
  if(item){render(+item.dataset.rel);err.textContent=''}
 }
 $('conAdd').onclick=()=>{
  const t=kind.value,a=+A.value,[label,shape,unit]=defs[t]
  const r={t,a},rows=clone(spec.relations)
  if(shape.length>1)r.b=+B.value
  if(shape.length>2)r.c=+C.value
  if(unit){
   r.v=dim.valueAsNumber
   if(!Number.isFinite(r.v)){err.textContent='Ölçü değerini gir.';return}
   if(ref.checked)r.ref=true
  }
  if(['Lock','Unlock','FixEntity','FreeEntity'].includes(t)){
   const entire=t==='FixEntity'||t==='FreeEntity',point=list[a]
   const ids=entire&&point.k==='L'?[a,point.end]:[a]
   const types=entire&&point.k==='C'?['X','Y','Radius','Diameter']:['X','Y']
   const anchors=rows.filter(row=>!row.ref&&ids.includes(row.a)&&types.includes(row.t))
   if(t==='Unlock'||t==='FreeEntity'){
    if(!anchors.length){err.textContent='Bu seçimde doğrudan konum veya boyut kilidi yok.';return}
    if(!confirm('Kaldırılacak sürücü ölçüleri\n'+anchors.map(r=>(rows.indexOf(r)+1)+'. '+defs[r.t][0]).join('\n')+'\nDiğer ilişkiler korunur. Devam edilsin mi?'))return
    return solve(rows.filter(row=>!anchors.includes(row)))
   }
   return solve(rows,entire?'fix':'pin')
  }
  const add=[r]
  rows.splice(editing<0?rows.length:editing,editing<0?0:1,...add)
  solve(rows)
 }
 dim.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('conAdd').click()}}
 $('conUndo').onclick=()=>solve([],'solve',false,true)
 $('conNew').onclick=()=>{render();err.textContent=''}
 $('conDelete').onclick=()=>solve(spec.relations.filter((r,i)=>i!==editing))
 $('conClear').onclick=()=>solve([])
 $('conAuto').onclick=()=>solve(spec.relations,'auto')
 $('conFull').onclick=()=>solve(spec.relations,'fully')
 f.onsubmit=async e=>{
  e.preventDefault()
  if(pending||waiting||!ready)return
  const p=clone(project)
  f.inert=true
  try{
   const prev=window.Draft13?.get(id)
   if(prev){
    const saved=clone(prev)
    saved.spec.profile=clone(spec.profile)
    for(const key of ['relations','innerProfiles']){
     if(spec[key]?.length)saved.spec[key]=clone(spec[key])
     else delete saved.spec[key]
    }
    SketchLinks.update(p,prev,saved)
    p.model.draftSketches[p.model.draftSketches.findIndex(r=>r.id===id)]=saved
   }else{
    const target=id==='stock'?p.model.base:p.model.operations[Number(id.slice(2))]
    Object.assign(target,spec)
    if(!target.innerProfiles?.length)delete target.innerProfiles
    if(!target.relations?.length)delete target.relations
   }
   if(await apply(p,id,true,'edit',true))dlg.close()
  }
  catch(e){err.textContent=errorText(e)}
  finally{f.inert=false}
 }
 render()
 solve(spec.relations,'solve',true)
}
window.Constraints={open,compatible:spec=>compatible({...spec,kind:'extrude'})}
})()
