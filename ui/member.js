/* Straight structural profiles. The two end points locate section-box centers. */
(() => {
'use strict'
const names={rectTube:'Kutu profil',roundTube:'Boru',L:'L profil',U:'U profil',rect:'Dikdörtgen çubuk',round:'Yuvarlak çubuk'}
const label=spec=>names[spec.type]
const length=spec=>Math.hypot(...spec.end.map((x,i)=>x-spec.start[i]))
const num=n=>n.toLocaleString('tr-TR',{useGrouping:false,maximumFractionDigits:4})
const point=p=>p.map(num).join(' / ')
const circular=type=>type==='round'||type==='roundTube'
const wall=type=>type!=='round'&&type!=='rect'
const size=s=>(circular(s.type)?'Ø'+num(s.d):num(s.w)+' × '+num(s.h))+(wall(s.type)?' × '+num(s.t):'')+' mm'
function drawing(s){
 const kind=s.type,circle=circular(kind),w=circle?s.d:s.w,h=circle?s.d:s.h,t=wall(kind)?s.t:0
 const k=Math.min(167/w,138/h),a=k*w/2,b=k*h/2,e=t*k,L=length(s)
 const frame=(x,y)=>'M'+(-x)+' '+(-y)+'H'+x+'V'+y+'H'+(-x)+'Z'
 const disc=r=>'M'+(-r)+' 0a'+r+' '+r+' 0 1 0 '+(2*r)+' 0a'+r+' '+r+' 0 1 0 '+(-2*r)+' 0Z'
 let profile=frame(a,b)
 if(circle)profile=disc(a)+(e?disc(a-e):'')
 if(kind==='rectTube')profile+=frame(a-e,b-e)
 if(kind==='L')profile='M'+(-a)+' '+(-b)+'h'+e+'V'+(b-e)+'H'+a+'V'+b+'H'+(-a)+'Z'
 if(kind==='U')profile='M'+(-a)+' '+(-b)+'h'+e+'V'+(b-e)+'H'+(a-e)+'V'+(-b)+'H'+a+'V'+b+'H'+(-a)+'Z'
 const text=(x,y,t,sz=13)=>'<text x="'+x+'" y="'+y+'" fill="#21466c" stroke="none" font-size="'+sz+'" text-anchor="middle">'+t+'</text>'
 const dim=(x,y,span,caption,rot=0)=>'<g transform="translate('+x+' '+y+') rotate('+rot+')" stroke="#40678c" stroke-width="1"><path d="M'+(-span/2)+' -6v12m0 -6h'+span+'m0 -6v12"/>'+text(0,-8,caption)+'</g>'
 const sideScale=Math.min(240/L,55/h),half=L*sideScale/2,sideH=h*sideScale/2
 const lower='M'+(-half)+' '+(sideH-t*sideScale)+'h'+2*half
 const upper='M'+(-half)+' '+(-sideH+t*sideScale)+'h'+2*half
 const wallLine=t?'<path d="'+lower+(kind.endsWith('Tube')?upper:'')+'" stroke-dasharray="'+(kind==='L'?'none':'4 3')+'" fill="none"/>':''
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 448" font-family="Arial,sans-serif" aria-label="Profil kesiti ve kesim boyu" role="img">'+
 '<rect width="320" height="448" fill="white"/>'+text(160,26,label(s)+' · '+size(s),14)+
 '<g transform="translate(165 139)" stroke="#275377"><path d="'+profile+'" fill-rule="evenodd" fill="#c5dff5" stroke-width="1.4"/>'+
 '<path d="M-98 0h196M0 -79v158" stroke="#7999b7" stroke-width=".7" stroke-dasharray="6 3 1 3"/>'+
 dim(0,b+24,2*a,(circle?'Ø':'')+num(w))+(circle?'':dim(-a-18,0,2*b,num(h),-90))+'</g>'+
 text(160,259,'Kesit açısı '+num(s.angle)+'°'+(t?'  ·  Et '+num(t)+' mm':''),12)+
 '<path d="M19 276H301" stroke="#d2dfeb"/>'+
 '<g transform="translate(160 322)" stroke="#275377"><path d="'+frame(half,sideH)+'" fill="#edf4fb"/>'+wallLine+
 dim(0,sideH+27,2*half,'Kesim boyu '+num(L)+' mm')+'</g>'+
 text(160,404,'A   ('+point(s.start)+') mm',12)+text(160,426,'B   ('+point(s.end)+') mm',12)+'</svg>'
}
function form(){
 const spec=model().member
 $('right').innerHTML=rightTitle('box',label(spec),size(spec))+
  '<div class="pane member-info">'+kv('Kesim boyu',num(length(spec))+' mm')+kv('Kesit açısı',num(spec.angle)+'°')+
  kv('Başlangıç',point(spec.start))+kv('Bitiş',point(spec.end))+
  '<div class="actions">'+btn('member-edit','edit','Profili düzenle','secondary fullbtn')+'</div>'+errorBox+'</div>'+
  '<div class="pane member-sheet">'+drawing(spec)+'<button type="button" class="secondary fullbtn" id="member-svg">'+I('out')+'Kesim resmi · SVG</button></div>'
 $('member-svg').onclick=()=>download(new Blob([drawing(spec)],{type:'image/svg+xml;charset=utf-8'}),'_kesim.svg')
 return true
}
function open(edit=false){
 if(mode!=='design'||!sketchReady())return
 if(edit&&!model().member)return
 resetTool()
 const spec={type:'rectTube',w:40,h:30,d:40,t:2,angle:0,start:[0,0,0],end:[350,0,0],...(edit?model().member:{})}
 const coords=(prefix,values)=>'<div class="member-xyz">'+fields(values.map((v,i)=>[prefix+i,'XYZ'[i],v]))+'</div>'
 const opts=Object.entries(names).map(([k,n])=>'<option value="'+k+'" '+(k===spec.type?'selected':'')+'>'+n+'</option>').join('')
 const data='<div class="member-input"><label class="field">Kesit<select name="section">'+opts+'</select></label>'+
  '<div class="fields">'+fields([['w','Genişlik',spec.w],['h','Yükseklik',spec.h],['d','Çap',spec.d],['t','Et kalınlığı',spec.t],['angle','Kesit açısı',spec.angle,'°']])+'</div>'+
  '<h3>Başlangıç noktası A</h3>'+coords('a',spec.start)+'<h3>Bitiş noktası B</h3>'+coords('b',spec.end)+
  '<div class="member-length"><label class="field">Kesim boyu<div class="num"><input type="number" name="cut" aria-label="Kesim boyu" min="0.01" step="any" required><span>mm</span></div></label>'+
  '<div class="member-dir">'+['X','Y','Z'].map(axis=>'<button type="button" class="secondary" data-axis="'+axis+'" title="Pozitif '+axis+' yönü">'+axis+'</button>').join('')+'</div></div></div>'
 const dlg=InlineTools.open(edit?'Profili düzenle':'Yapısal profil','<form id="member-form">'+
  '<output class="member-status" aria-live="polite"></output><div class="member-columns">'+data+
  '<details><summary>Kesit ve kesim resmi</summary><div class="member-preview"></div></details></div><div class="err" role="alert"></div><div class="actions">'+
  btn('close','close','Vazgeç')+confirmBtn(edit?'Güncelle':!componentSession&&!model().sketchOnly?'Yeni sekmede oluştur':'Profili oluştur')+'</div></form>',{wide:true})
 const editor=$('member-form'),el=editor.elements,err=q('.err',editor),preview=q('.member-preview',editor)
 const scene=InlineSolid.preview(dlg,editor,()=>{
  const member=read(),p=edit?clone(project):InlineSolid.base({member},label(member))
  if(edit)p.model.member=member
  return {p,chosen:'stock',creating:!edit}
 },q('.member-status',editor),err)
 const coord=prefix=>[0,1,2].map(i=>el[prefix+i].valueAsNumber)
 function read(){
  const s={type:el.section.value,start:coord('a'),end:coord('b'),angle:el.angle.valueAsNumber}
  for(const key of ['w','h','t','d'])if(!el[key].disabled)s[key]=el[key].valueAsNumber
  return s
 }
 function sync(){
  const type=el.section.value
  for(const key of ['w','h','d','t']){
   const hidden=key==='t'?!wall(type):key==='d'?!circular(type):circular(type)
   el[key].disabled=hidden;el[key].closest('label').hidden=hidden
   el[key].min=.01;el[key].max=2000
  }
  el.angle.min=-360;el.angle.max=360
  const s=read(),L=length(s),w=s.w??s.d,h=s.h??s.d,t=s.t||0
  el.cut.value=Number.isFinite(L)?+L.toFixed(6):''
  const interior=Math.min(w-(type==='L'?1:2)*t,h-(['L','U'].includes(type)?1:2)*t)
  const valid=Number.isFinite(L)&&L>=.01&&Number.isFinite(s.angle)&&interior>=.01-1e-8&&(!wall(type)||t>0)
  err.textContent=''
  if(t>0&&interior<.01-1e-8)err.textContent='Et kalınlığı bu kesit için fazla.'
  if(!valid&&!err.textContent)err.textContent='İki farklı uç noktası ve geçerli kesit ölçüleri gir.'
  preview.innerHTML=valid?drawing(s):''
  scene.refresh()
 }
 function setLength(axis=null){
  const L=el.cut.valueAsNumber
  if(!Number.isFinite(L)||L<.01)return
  const s=read(),old=length(s)
  s.start.forEach((a,i)=>{
   const unit=axis!==null?Number(axis===i):old>0?(s.end[i]-a)/old:Number(i===0)
   el['b'+i].value=+(a+L*unit).toFixed(6)
  })
  sync()
 }
 editor.oninput=e=>{if(e.target!==el.cut)sync();else if(!el.cut.checkValidity())scene.refresh()}
 el.cut.onchange=()=>setLength()
 for(const b of qa('[data-axis]',editor))b.onclick=()=>setLength('XYZ'.indexOf(b.dataset.axis))
 editor.onsubmit=e=>{
  if(Math.abs(el.cut.valueAsNumber-length(read()))>1e-6)setLength()
  return scene.submit(e)
 }
 sync()
}
window.Member={open,form,label,length}
})()
