
;(() => {
'use strict'
const names={flat:'AÇINIM',front:'ÖN',top:'ÜST',right:'SAĞ',iso:'İZOMETRİK',section:'KESİT A–A',aux:'YARDIMCI',explode:'PATLATILMIŞ',detail:'DETAY A'}
const standards=[10,5,2,1,.5,.4,.25,.2,.1,.05,.02,.01,.005,.002,.001]
const label=s=>s>=1?s+':1':'1:'+Number((1/s).toFixed(4))
const n=v=>Number(v.toFixed(5)),mm=v=>Number(v.toFixed(3)).toLocaleString('tr-TR',{useGrouping:false,maximumFractionDigits:3})
const dims=(v)=>[v.bounds[2]-v.bounds[0],v.bounds[3]-v.bounds[1]]
const text=(x,y,value,h=3,align='middle',bold=false,more='')=>`<text x="${n(x)}" y="${n(y)}" text-anchor="${align}" font-size="${h}" ${bold?'font-weight="bold"':''} ${more}>${esc(value)}</text>`
const line=(d,w=.22,color='#233849',extra='')=>`<path d="${d}" stroke="${color}" stroke-width="${w}" fill="none" ${extra}/>`
function dimension(p,q,horizontal,at,s,side,value='',tol='none'){
 const x=horizontal?0:1,y=1-x
 if(p[x]>q[x])[p,q]=[q,p]
 const l=p[x],r=q[x],size=(r-l)/s
 if(size<.0005)return ''
 const label=value||mm(size),inner=r-l>label.length*2.1+7,c=inner?(l+r)/2:r+5+label.length*.95
 const xy=(x,y)=>horizontal?n(x)+' '+n(y):n(y)+' '+n(x)
 const tx=horizontal?c:at-1.25,ty=horizontal?at-1.25:c
 const ext=a=>`M${xy(a[x],a[y]+side)} L${xy(a[x],at+side*1.8)}`
 let str=line(ext(p)+' '+ext(q)+` M${xy(l-(inner?0:4),at)} L${xy(r+(inner?0:6+label.length*1.85),at)}`,.18)
 for(const [a,b] of [[l,1],[r,-1]]){
  const end=a+b*(inner?2.6:-2.6)
  str+=`<path d="M${xy(a,at)} L${xy(end,at-.49)} L${xy(end,at+.49)}Z"/>`
 }
 return str+basicText(tx,ty,label,3,'middle',tol,horizontal?'':`transform="rotate(-90 ${n(tx)} ${n(ty)})"`)
}
const titleDefault='Parça / montaj={ad}|Resim no={no}|Ölçek={ölçek}|Pafta={pafta}\nÇizen={çizen}|Malzeme={malzeme}|İzdüşüm={açı}|Birim=mm'
const titleRows=o=>o.blockText.trim().split(/\r?\n/).filter(Boolean).map(row=>row.split('|'))
const bottom=(h,o)=>h-o.bottomMargin
const titleY=(h,o)=>bottom(h,o)-(o.blockStyle==='none'?0:o.blockStyle==='grid'?11.5*titleRows(o).length:23)
function gridSize(o,w,h){
 return [o.zonesX||(w>h?6:4),o.zonesY||(w>h?4:6)]
}
function titleBlock(w,h,s,o){
 if(o.blockStyle==='none')return ''
 const x=o.margin,y=titleY(h,o),r=w-o.margin
 const c=x+32,b=r-32,a=r-66,e=c+(a-c)*.56
 const f=(x0,x1,y0,title,value,font=3.3)=>{
  value=String(value||'—')
  const max=x1-x0-5,more=value.length*font*.59>max?`textLength="${max}" lengthAdjust="spacingAndGlyphs"`:''
  return text(x0+2,y0+3.1,title,2.1,'start',false,'fill="#45617a"'+(title.length*1.35>max?' textLength="'+max+'" lengthAdjust="spacingAndGlyphs"':''))+text(x0+2,y0+8.6,value,font,'start',true,more)
 }
 if(o.blockStyle==='grid'){
  const props=Documents.effective()
  const tokens={ad:o.link?project.name:o.title,no:o.no,ölçek:label(s),pafta:o.sheet+' · '+o.index+' / '+o.total,çizen:o.by,malzeme:o.mat,açı:o.projection+'. açı',sayfa:o.name}
  const rows=titleRows(o)
  let str='<g id="antet'+o.index+'">'
  for(const [i,row] of rows.entries()){
   if(row.length>6||rows.length>4)throw Error('Antet en çok 4 satır ve satır başına 6 hücre olabilir.')
   const width=(r-x)/row.length,top=y+i*11.5
   str+=line('M'+x+' '+top+'H'+r,.3)
   for(const [j,cell] of row.entries()){
    const split=cell.indexOf('='),a=x+j*width
    const header=split<0?'':cell.slice(0,split).trim()
    const value=cell.slice(split+1).trim().replace(/\{([^{}]+)\}/g,(_,k)=>Object.hasOwn(tokens,k)?tokens[k]:Object.hasOwn(props,k)?String(props[k]):'—')
    if(j)str+=line('M'+a+' '+top+'v11.5',.3)
    str+=f(a,a+width,top,header,value)
   }
  }
  return str+'</g>'
 }
 return `<g id="antet${o.index}">`+line(`M${x} ${y}H${r} M${c} ${y}v23 M${a} ${y}v23 M${b} ${y}v23 M${c} ${y+11.5}H${r} M${e} ${y}v23`,.3)+
 text(x+16,y+11,'eksen',6.3,'middle',true)+text(x+16,y+16.8,'TEKNİK RESİM',2.35)+
 f(c,e,y,'PARÇA / MONTAJ',o.link?project.name:o.title,4.2)+f(e,a,y,'RESİM NO',o.no)+
 f(a,b,y,'ÖLÇEK',label(s))+f(b,r,y,'PAFTA',o.sheet+' · '+o.index+' / '+o.total)+
 f(c,e,y+11.5,'ÇİZEN',o.by)+f(e,a,y+11.5,'MALZEME',o.mat)+
 f(a,b,y+11.5,'İZDÜŞÜM',o.projection+'. açı')+f(b,r,y+11.5,'BİRİM','mm')+'</g>'
}

const presets={flat:'Sac açınımı',four:'Dört görünüş',three:'Üç görünüş',single:'Tek görünüş',section:'Kesit',detail:'Detay ve kırpma',aux:'Yardımcı görünüş',explode:'Patlatılmış montaj',blank:'Boş pafta'}
const dirs={top:'Üst',front:'Ön',right:'Sağ',iso:'İzometrik'}
const symbols={multiLeader:'Çok kırıklı kılavuz',polyHatch:'Çokgen alan taraması',polyFill:'Çokgen alan dolgusu',cloud:'Revizyon bulutu',zone:'Konum etiketi',target:'Referans hedefi',pin:'Pim simgesi',bent:'Kırıklı kılavuz',stack:'Yığılmış balon',linear:'Doğrusal not dizisi',polar:'Dairesel not dizisi',hatch:'Alan taraması',fill:'Alan dolgusu',text:'Not',leader:'Kılavuzlu not',balloon:'Balon',datum:'Referans elemanı',finish:'Yüzey pürüzlülüğü',weld:'Kaynak simgesi',revision:'Revizyon üçgeni',gdt:'Tolerans çerçevesi'}
const tools={'':'İncele',x:'Yatay ölçü',y:'Düşey ölçü',aligned:'Hizalı ölçü',smart:'Akıllı ölçü',centerline:'Merkez çizgisi',ox:'Yatay ordinat',oy:'Düşey ordinat',chain:'Zincir ölçü',baseline:'Taban çizgisinden ölçü',arc:'Yay boyu',thread:'Kozmetik diş',angle:'Açı · üç nokta',dia:'Çap',radius:'Yarıçap',hole:'Delik çağrısı',...symbols}
const tolerances={none:'Yok',basic:'Temel ölçü',sym:'Simetrik ±',pair:'İki yönlü',limits:'Sınır ölçüleri',min:'Minimum',max:'Maksimum',fit:'Geçme sınıfı',ref:'Referans'}
const tables={none:'Yok',bom:'Parça listesi',hole:'Delik tablosu',revision:'Revizyon',general:'Genel tablo',bend:'Büküm tablosu',variant:'Varyant adetleri',design:'Tasarım ölçüleri',cut:'Kesim listesi',weld:'Kaynak',punch:'Zımba',tol:'Genel tolerans'}
const weldKinds={fillet:'Köşe',vee:'V alın',square:'Küt alın',bevel:'Yarım V',spot:'Nokta',plug:'Dolgu'}
const weldProcesses={manual:'Elle',MAG:'MAG',MIG:'MIG',TIG:'TIG',electrode:'Örtülü elektrot',resistance:'Direnç'}
const scales=Object.fromEntries(standards.map(s=>[s,label(s)]))
const limit=(x,a,b)=>Math.max(a,Math.min(b,x))
const choice=(v,set,alt)=>typeof v==='string'&&Object.hasOwn(set,v)?v:alt
const number=(v,low,high,def=0)=>Number.isFinite(v)&&v>=low&&v<=high?v:def
const short=(v,max=100)=>typeof v==='string'?v.slice(0,max).replace(/[\x00-\x09\x0b-\x1f]/g,''):''
const point=v=>Array.isArray(v)&&[2,3].includes(v.length)&&v.every(x=>Number.isFinite(x)&&Math.abs(x)<=1e10)
const blank=()=>({name:'Pafta 1',layout:'four',view:'front',sheet:System9.value.template,portrait:false,projection:System9.value.projection,scale:0,
 hidden:true,tangent:true,axes:true,dims:true,names:true,link:true,show:true,grid:false,margin:8,
 bottomMargin:8,frameWidth:.4,zonesX:0,zonesY:0,reverseX:false,reverseY:false,blockStyle:'standard',blockText:titleDefault,
 magnetic:false,magX:25,magY:25,magEndX:175,magEndY:25,
 weldLinked:false,customExplode:false,displacements:[],cropRect:false,cropW:50,cropH:30,merges:'',
 title:'',mat:'',by:'',no:'',axis:'y',position:50,az:30,el:30,spacing:30,
 detailX:0,detailY:0,radius:20,table:'none',tabpos:'br',content:'',sort:false,start:1,exclude:'',
 cols:[],codes:[],indent:false,separate:false,autoBalloon:false,pinEach:false,pinView:'iso',pinSide:'both',pinGap:17,pinStep:13,pinOffset:0,
 dimStep:8,merge:false,breakAt:0,tabX:0,tabY:0,zeroX:0,zeroY:0,tagHoles:false,holeOrder:'tree',scope:[],hideParts:{},
 transforms:{},items:[]})
const poly=t=>['multiLeader','polyHatch','polyFill'].includes(t)
const defaults=()=>({dx:0,dy:0,degree:0,factor:0,locked:false,hide:false,style:'inherit'})
const ids=v=>Array.isArray(v)?v.map(x=>short(x,96)).filter(Boolean):[]
function annotation(v){
 if(!v||!choice(v.tool,tools,'')||!point(v.xy)||!Array.isArray(v.points)||!v.points.every(point))return null
 const kind=v.tool
 if(v.points.length!==required(kind)||isCircle(kind)&&v.points[0].length!==3)return null
 return {...(v.auto30===true&&['x','y','hole'].includes(kind)?{auto30:true}:{}),tool:kind,view:choice(v.view,names,'front'),xy:[...v.xy],tail:point(v.tail)?v.tail.slice(0,2):null,points:v.points.map(p=>p.slice()),note:short(v.note,150),id:short(v.id,96),tol:choice(v.tol,tolerances,'none'),
  ...(poly(kind)?{knots:Array.isArray(v.knots)?v.knots.filter(point).slice(0,30).map(p=>p.slice(0,2)):[]}:{}),
  ...(['hatch','fill','polyHatch','polyFill'].includes(kind)?{spacingMark:number(v.spacingMark,1,20,3),incline:number(v.incline,-180,180,45),tone:number(v.tone,5,100,25)}:{}),
  ...(kind==='weld'?{weldKind:choice(v.weldKind,weldKinds,'fillet'),method:choice(v.method,weldProcesses,'manual'),bead:number(v.bead,0,1e6),otherSide:v.otherSide===true,allAround:v.allAround===true}:{}),
  ...(kind==='finish'?{process:choice(v.process,{free:1,cut:1,uncut:1},'cut')}:{}),
  ...(kind==='stack'?{stack:ids(v.stack)}:{}),
  ...(['linear','polar'].includes(kind)?{count:Math.round(number(v.count,2,40,4))}:{}),
  ...(kind==='bent'?{elbow:point(v.elbow)?v.elbow.slice(0,2):null}:{}),
  up:number(v.up,-10000,10000),low:number(v.low,-10000,10000),dual:v.dual===true}
}
function normalize(raw){
 if(!Array.isArray(raw?.sheets)||!raw.sheets.length)return undefined
 const sheets=raw.sheets.slice(0,16).filter(v=>v&&typeof v==='object').map((v,i)=>{
  const o=blank()
  for(const k of Object.keys(o))if(typeof o[k]==='boolean'&&typeof v[k]==='boolean')o[k]=v[k]
  for(const k of ['name','title','mat','by','no','exclude','content'])o[k]=short(v[k],k==='content'?2200:60)
  o.name=o.name.trim()||'Pafta '+(i+1)
  for(const [k,set] of Object.entries({layout:presets,view:dirs,sheet:{A4:1,A3:1,A2:1},projection:{1:1,3:1},table:tables,tabpos:{tl:1,tr:1,bl:1,br:1},axis:{x:1,y:1,z:1}}))o[k]=choice(v[k],set,o[k])
  for(const [key,[lo,hi]] of Object.entries({scale:[0,10],position:[.01,99.99],az:[-360,360],el:[-90,90],spacing:[-10000,10000],detailX:[-1e9,1e9],detailY:[-1e9,1e9],radius:[.001,1e8],start:[1,999],margin:[5,16]}))o[key]=number(v[key],lo,hi,o[key])
  o.start=Math.round(o.start)
  o.blockStyle=choice(v.blockStyle,{standard:1,grid:1,none:1},'standard')
  o.blockText=short(v.blockText,900).trim()||titleDefault
  o.merges=short(v.merges,180)
  for(const k of ['magX','magY','magEndX','magEndY'])o[k]=number(v[k],0,600,o[k])
  for(const k of ['zonesX','zonesY'])o[k]=Math.floor(number(v[k],0,20))
  for(const [k,min,max] of [['frameWidth',.1,2],['bottomMargin',5,20],['cropW',.001,1e8],['cropH',.001,1e8]])o[k]=number(v[k],min,max,o[k])
  if(Array.isArray(v.displacements))o.displacements=v.displacements.filter(d=>typeof d?.id==='string').map(d=>({id:short(d.id,96),offset:[0,1,2].map(i=>number(d.offset?.[i],-1e5,1e5))}))
  for(const [k,a,b] of [['dimStep',5,30],['tabX',-600,600],['tabY',-600,600],['zeroX',-1e6,1e6],['zeroY',-1e6,1e6],['breakAt',0,600],['pinStep',10,50],['pinGap',6,160],['pinOffset',-400,400]])o[k]=number(v[k],a,b,o[k])
  o.breakAt=Math.floor(o.breakAt)
  o.cols=Array.from(new Set(ids(v.cols).filter(k=>Object.hasOwn(extras,k))))
  o.scope=ids(v.scope)
  for(const k of Object.keys(names))if(Array.isArray(v.hideParts?.[k]))o.hideParts[k]=ids(v.hideParts[k])
  o.pinView=choice(v.pinView,names,'iso')
  o.pinSide=choice(v.pinSide,{both:1,left:1,right:1},'both')
  o.holeOrder=choice(v.holeOrder,{size:1,tree:1,pos:1},'tree')
  if(Array.isArray(v.codes))o.codes=v.codes.filter(r=>typeof r?.id==='string').map(r=>({id:short(r.id,96),no:Math.round(number(r.no,0,9999)),desc:short(r.desc,60)}))
  for(const key of Object.keys(names)){
   const t=v.transforms?.[key]
   if(!t)continue
   o.transforms[key]={dx:number(t.dx,-1000,1000),dy:number(t.dy,-1000,1000),factor:number(t.factor,0,10),degree:number(t.degree,-360,360),
    locked:t.locked===true,hide:t.hide===true,style:choice(t.style,{inherit:1,hidden:1,visible:1},'inherit')}
  }
  if(typeof v.top30==='string'&&v.top30.length<=64000)o.top30=v.top30
  if(Array.isArray(v.items))o.items=v.items.slice(0,150).map(annotation).filter(Boolean)
  return o
 })
 if(sheets.length)return {sheets,active:limit(Number.isInteger(raw.active)?raw.active:0,0,sheets.length-1)}
}
function request(o){
 const options=viewOptions(o)
 if(!model().components)return options
 const partIndices=a=>model().components.map((c,i)=>a?.includes(c.id)?i:-1).filter(i=>i>=0)
 const hidden={}
 const show=o.layout==='detail'?[['detail',o.view]]:['four','three'].includes(o.layout)?Object.keys(dirs).map(k=>[k,k]):[o.layout==='single'?[o.view,o.view]:[o.layout,o.layout]]
 for(const [key,id] of show)hidden[id]=partIndices(o.hideParts[key])
 if(o.layout==='explode'&&o.customExplode)options.offsets=model().components.map(c=>o.displacements.find(row=>row.id===c.id)?.offset||[0,0,0])
 if(o.scope.length&&o.layout==='section')options.scope=partIndices(o.scope)
 return {...options,hidden}
}
function viewOptions(o){
 if(o.layout==='flat')return {kind:'flat'}
 if(o.layout==='section')return {kind:'section',axis:o.axis,position:o.position}
 if(o.layout==='aux')return {kind:'aux',az:o.az,el:o.el}
 if(o.layout==='explode')return {kind:'explode',axis:o.axis,spacing:o.spacing}
 return {kind:'standard'}
}
function selectedViews(data,o){
 if(o.layout==='single')return {[o.view]:data[o.view]}
 if(o.layout==='three')return {front:data.front,top:data.top,right:data.right}
 if(o.layout==='blank')return {}
 if(o.layout==='detail'){
  const x=o.detailX,y=-o.detailY,v=data[o.view],a=o.cropRect?o.cropW/2:o.radius,b=o.cropRect?o.cropH/2:o.radius
  const inc=p=>o.cropRect?Math.abs(x-p[0])<=a&&Math.abs(y-p[1])<=b:Math.hypot(x-p[0],y-p[1])<=o.radius
  return {detail:{...v,bounds:[x-a,y-b,x+a,y+b],arcs:v.arcs.filter(inc),radii:(v.radii||[]).filter(inc),anchors:v.anchors.filter(inc),centers:v.centers.filter(inc)}}
 }
 return data
}
function sheetSize(o){
 let [w,h]=o.sheet==='A4'?[297,210]:o.sheet==='A2'?[594,420]:[420,297]
 return o.portrait?[h,w]:[w,h]
}
function plan(views,o){
 const [w,h]=sheetSize(o)
 const aw=w-60,ah=titleY(h,o)-52,multi=Object.keys(views).length>1
 const [x,z]=multi?dims(views.front):dims(Object.values(views)[0]||{bounds:[0,0,aw,ah]})
 const [,y]=multi?dims(views.top):[0,0],[u,v]=views.iso&&multi?dims(views.iso):[0,0]
 const max=Math.min(aw/(x+Math.max(y,u)),ah/(z+Math.max(y,v)))
 const s=o.scale||standards.find(t=>t<=max+1e-9)||max*.99
 const left=x*s,right=Math.max(y,u)*s,top=Math.max(y,v)*s,bottom=z*s
 const sx=o.projection==='1'?-1:1,sy=-sx
 const gx=21+(aw-left-right)*.36,gy=19+(ah-top-bottom)*.35
 const cy=(titleY(h,o)+7)/2
 const ax=w/2-sx*(gx+right)/2,bx=w/2+sx*(gx+left)/2
 const ay=cy-sy*(gy+top)/2,by=cy+sy*(gy+bottom)/2
 const areas={front:[ax,ay],right:[bx,ay],top:[ax,by],iso:[bx,by]}
 const cells={},issues=[]
 for(const [key,modelView] of Object.entries(views)){
  const t=o.transforms[key]||defaults(),factor=t.factor||s
  const [x0,y0]=multi?areas[key]:[w/2,cy]
  const cx=x0+t.dx,vy=y0+t.dy,[a,b]=dims(modelView),r=t.degree*Math.PI/180
  const cw=Math.cos(r),sw=Math.sin(r),mx=modelView.bounds[0]+a/2,my=modelView.bounds[1]+b/2
  const point=([x,y])=>[cx+factor*((x-mx)*cw-(y-my)*sw),vy+factor*((x-mx)*sw+(y-my)*cw)]
  const hw=factor*(Math.abs(a*cw)+Math.abs(b*sw))/2,hh=factor*(Math.abs(b*cw)+Math.abs(a*sw))/2
  if(!t.hide&&(cx-hw<o.margin||cx+hw>w-o.margin||vy-hh<o.margin||vy+hh>titleY(h,o)-1))issues.push('Görünüş çerçevenin dışında')
  const transform=`translate(${n(cx)} ${n(vy)}) rotate(${t.degree}) scale(${factor}) translate(${-mx} ${-my})`
  cells[key]={...t,cx,cy:vy,x0,y0,s:factor,transform,point,dx:cx-hw,dy:vy-hh,ex:cx+hw,ey:vy+hh}
 }
 return {w,h,s,cells,multi,issues}
}

const extras={mat:'Malzeme',rho:'kg/m³',mass:'kg / parça',total:'Toplam kg',type:'Tür',desc:'Açıklama'}
function bom(o){
 const list=model().components||[{name:project.name,id:'single',model:model()}]
 const groups=o.indent?model().groups||[]:[]
 const rows=[],by=new Map()
 const describe=(c,i)=>{
  const use=Materials.mixed()&&c.density?c:project
  const mat=Materials.assigned(use),rho=Materials.density(i)
  const m=c.model,type=m.stock?.type==='disc'?'Disk':m.stock?'Plaka':m.sheet?'Sac':m.member?'Profil':m.exchange?'Dış katı':'Parça'
  const mass=(mesh.massParts?.[i]?.volume??mesh.volume)*rho/1e9
  return {type,mat:mat.name,rho,mass}
 }
 for(const [i,c] of list.entries()){
  const value=describe(c,i)
  const group=groups.find(g=>g.members.includes(c.id))
  const key=o.separate?c.id:JSON.stringify([group?.id,c.model,value.mat,value.rho])
  if(!by.has(key)){
   const row={...value,name:c.name,ids:[],group,index:rows.length+1}
   by.set(key,row);rows.push(row)
  }
  by.get(key).ids.push(c.id)
 }
 const hide=o.exclude.split(/[ ,]+/).map(Number)
 const visible=rows.filter(r=>!hide.includes(r.index))
 if(o.sort)visible.sort((a,b)=>a.name.localeCompare(b.name,'tr'))
 const ordered=[]
 for(const group of [...groups,undefined]){
  const block=visible.filter(r=>r.group===group)
  if(!block.length)continue
  if(group)ordered.push({heading:true,name:group.name,ids:[]})
  ordered.push(...block)
 }
 const result=[]
 let running=o.start
 for(const row of ordered){
  if(row.heading){result.push(row);continue}
  const key=row.ids.find(id=>o.codes.some(r=>r.id===id))
  const user=o.codes.find(r=>r.id===key)
  const no=user?.no||running
  running++
  const total=row.mass*row.ids.length
  result.push({...row,no,mass:mm(row.mass),total:mm(total),desc:user?.desc||''})
 }
 return result
}
function holeSpec(f){
 if(f.sink)return '⌵ Ø'+mm(f.sink.d)+' × '+mm(f.sink.angle)+'°'
 return (f.steps||[]).map(s=>'⌴ Ø'+mm(s.d)+' ↧'+mm(s.depth)).join(' / ')
}
function holeList(){
 const m=model(),verified=mesh.camModel
 const holes=(verified?.features||m.features||[]).filter(f=>f.type==='hole'&&!f.node?.off).map(f=>[f.x,-f.y,f.d,f.through?'Tümü':mm(f.depth),holeSpec(f),(f.steps||[]).map(s=>s.d).concat(f.sink?[f.sink.d]:[])])
 if(verified)return holes
 // Native punches carry model coordinates. Drawing projections invert Y.
 if(m.sheet)for(const [x,y,d] of mesh.sheetTopHoles||[])holes.push([x,-y,d,'Tümü'])
 if(m.base?.kind==='extrude'&&!m.base.plane)for(const p of m.base.innerProfiles||[])
  if(p.type==='circle')holes.push([p.x,-p.y,2*p.r,'Tümü'])
 for(const step of (m.operations||[])){
  const p=step.profile,f=step.plane
  if(step.node?.off||step.mode!=='cut'||step.kind!=='extrude'||p?.type!=='circle'||step.pattern||step.taper)continue
  if(f&&(f.normal[2]<1-1e-7||Math.abs(f.origin[2]-mesh.bounds[1][2])>1e-5))continue
  const [x,y]=f?[0,1].map(i=>f.origin[i]+p.x*f.u[i]+p.y*f.v[i]):[p.x,p.y]
  holes.push([x,-y,2*p.r,step.end==='through'?'Tümü':mm(Math.abs(step.length))])
 }
 return holes
}
function holes(o){
 const list=holeList()
 if(o.holeOrder==='size')list.sort((a,b)=>a[2]-b[2])
 if(o.holeOrder==='pos')list.sort((a,b)=>a[1]-b[1]||a[0]-b[0])
 return list
}
function flatView(s,{paths,width,length}){
 const d=Sheet.develop(s),h=length??s.length,w=width??d.width,centers=[],arcs=[],radii=[],anchors=[],edges=[]
 for(const [kind,x,y,a,b,start,end] of paths){
  if(kind==='line'){
   edges.push('M'+x+' '+(-y)+'L'+a+' '+(-b))
   anchors.push([x,-y],[a,-b])
  }else if(kind==='circle'){
   edges.push('M'+(x+a)+' '+(-y)+'a'+a+' '+a+' 0 1 0 '+(-a*2)+' 0a'+a+' '+a+' 0 1 0 '+(a*2)+' 0Z')
   anchors.push([x,-y]);centers.push([x,-y,2*a])
  }else if(kind==='arc'){
   const span=((start-b)%360+360)%360
   const pt=ang=>[x+a*Math.cos(ang*Math.PI/180),-y-a*Math.sin(ang*Math.PI/180)]
   edges.push('M'+pt(b).join(' ')+'A'+a+' '+a+' 0 '+(span>180?1:0)+' 0 '+pt(start).join(' '))
   radii.push([...pt(b+span/2),a*2]);arcs.push([...pt(b+span/2),a*span*Math.PI/180]);anchors.push(pt(b),pt(start),[x,-y])
  }else if(kind==='ellipse'){
   const major=Math.hypot(a,b),minor=major*start,angle=-Math.atan2(b,a)*180/Math.PI
   const first=[x+a,-y-b],opposite=[x-a,-y+b]
   const arc='A'+[major,minor,angle,0,0].join(' ')+' '
   edges.push('M'+first.join(' ')+arc+opposite.join(' ')+arc+first.join(' ')+'Z')
   anchors.push(first,opposite,[x,-y],[x-b*start,-y-a*start],[x+b*start,-y+a*start])
  }else if(kind==='spline'){
   const spans=end
   if(!spans?.length)throw Error('Bu eğri için Açınım DXF kullan.')
   for(const segment of spans){
    const points=segment.map(([x,y])=>[x,-y])
    const command=['','','L','Q','C'][points.length]
    if(!command)throw Error('Açınımın eğri derecesi desteklenmiyor.')
    edges.push('M'+points[0].join(' ')+command+points.slice(1).map(pt=>pt.join(' ')).join(' '))
    anchors.push(points[0],points.at(-1))
   }
  }else throw Error('Tanımsız açınım öğesi')
 }
 const unique=Array.from(new Map(anchors.map(p=>[p.map(n).join(','),p])).values())
 return {flat:{bounds:[0,-h,w,0],visible:edges.join(' '),anchors:unique,arcs,radii,centers,bends:d.bends}}
}
const manualTables={revision:['Rev.','Tarih','Açıklama'],weld:['No','Dikiş','Boy mm','Yöntem','Not'],tol:['Aralık mm','Alt sapma','Üst sapma'],punch:['No','Zımba','X','Y','Adet']}
// A1:F45 evaluator. Preserve exact intermediate values and format only on output.
// No arbitrary expressions enter JS. Cached failures and successes keep repeated
// range references linear in the number of references, including cyclic inputs.
function calculated(rows){
 const memo=new Map(),pending=new Set(),failure=message=>{throw Error(message||'#DEĞER')}
 const numeric=v=>/^[+-]?(?:\d+(?:[,.]\d*)?|[.,]\d+)$/.test(v)?Number(v.replace(',','.')):failure()
 const address=ref=>[+ref.slice(1)-1,ref.charCodeAt(0)-65]
 function cell(row,col){
  const at=row*6+col
  if(!rows[row]||col>=rows[row].length)failure('#ADRES')
  if(pending.has(at))failure('#DÖNGÜ')
  if(memo.has(at)){
   const n=memo.get(at)
   if(typeof n==='string')failure(n)
   return n
  }
  pending.add(at)
  try{
   const value=rows[row][col].trim()
   const result=value.startsWith('=')?evaluate(value.slice(1).toUpperCase()):numeric(value)
   if(!Number.isFinite(result))failure()
   memo.set(at,result)
   return result
  }catch(e){
   const code=['#ADRES','#DÖNGÜ','#FORMÜL','#DEĞER'].includes(e.message)?e.message:'#FORMÜL'
   memo.set(at,code);failure(code)
  }finally{pending.delete(at)}
 }
 function evaluate(src){
  if(src.length>260)failure('#FORMÜL')
  let i=0
  const take=re=>{
   while(i<src.length&&/\s/.test(src[i]))i++
   const m=re.exec(src.slice(i))
   if(!m)return ''
   i+=m[0].length
   return m[0]
  }
  const need=re=>take(re)||failure('#FORMÜL')
  function atom(){
   if(take(/^\+/))return atom()
   if(take(/^-/))return -atom()
   if(take(/^\(/)){
    const r=expr()
    need(/^\)/);return r
   }
   const fn=take(/^(SUM|TOPLA|AVERAGE|ORTALAMA|MAX|MAK|MIN|MİN)\s*(?=\()/)
   if(fn){
    need(/^\(/)
    const args=[]
    do{
     const mark=i,ref=take(/^[A-F]\d{1,2}/)
     if(ref&&take(/^:/)){
      const [r,c]=address(ref),[s,d]=address(need(/^[A-F]\d{1,2}/))
      if(Math.max(r,s)>=rows.length||Math.min(r,s)<0)failure('#ADRES')
      for(let k=Math.min(r,s);k<=Math.max(r,s);k++)for(let j=Math.min(c,d);j<=Math.max(c,d);j++)args.push(cell(k,j))
     }else{i=mark;args.push(expr())}
    }while(take(/^;/))
    need(/^\)/)
    switch(fn.trim()){
     case 'MIN':case 'MİN':return Math.min(...args)
     case 'MAX':case 'MAK':return Math.max(...args)
     case 'AVERAGE':case 'ORTALAMA':return args.reduce((a,b)=>a+b,0)/args.length
     default:return args.reduce((a,b)=>a+b,0)
    }
   }
   const ref=take(/^[A-F]\d{1,2}/)
   if(ref)return cell(...address(ref))
   return numeric(need(/^(?:\d+(?:[.,]\d*)?|[.,]\d+)/))
  }
  function term(){
   let value=atom(),op
   while((op=take(/^[*/]/))){
    const b=atom()
    if(op==='/'&&b===0)failure()
    value=op==='*'?value*b:value/b
   }
   return value
  }
  function expr(){
   let value=term(),op
   while((op=take(/^[+-]/))){
    const b=term()
    value=op==='+'?value+b:value-b
   }
   return value
  }
  const result=expr()
  if(src.slice(i).trim())failure('#FORMÜL')
  return result
 }
 return rows.map((row,r)=>row.map((raw,c)=>{
  if(!raw.trim().startsWith('='))return raw
  try{return mm(cell(r,c))}catch(e){return e.message}
 }))
}
function mergeRanges(o,rows,ncol){
 if(o.table!=='general')return []
 const ranges=[]
 if(o.merge&&ncol>1)ranges.push({a:0,b:ncol-1,top:0,end:0})
 for(const entry of o.merges.trim().toUpperCase().split(/[\s,;]+/).filter(Boolean)){
  const m=/^([A-F])(\d{1,2}):([A-F])(\d{1,2})$/.exec(entry)
  if(!m)throw Error('Birleştirme alanı A2:B3 biçiminde olmalı.')
  const a=m[1].charCodeAt(0)-65,b=m[3].charCodeAt(0)-65,top=+m[2]-1,end=+m[4]-1
  if(top<0||end>=rows.length||b>=ncol||a>b||top>end||a===b&&top===end)throw Error('Geçersiz birleştirme aralığı '+entry)
  if((!top&&end)||(o.breakAt&&top<=o.breakAt&&end>o.breakAt))throw Error('Aralık tablo başlığını veya bölme çizgisini geçemez.')
  if(ranges.some(r=>r.a<=b&&r.b>=a&&r.top<=end&&r.end>=top))throw Error('Birleştirme aralıkları kesişiyor.')
  ranges.push({a,b,top,end})
 }
 return ranges
}
function tabulate(o){
 if(o.table==='none')return []
 if(o.table==='bom'){
  return [['No','Parça','Adet',...o.cols.map(x=>extras[x])],...bom(o).map(r=>r.heading?['',r.name,'']:[r.no,(r.group?'↳ ':'')+r.name,r.ids.length,...o.cols.map(x=>r[x])])]
 }
 if(o.table==='hole'){
  const list=holes(o),wide=list.some(h=>h[4])
  return [['No','X','Y','Ø','Derinlik',...(wide?['Havşa / kademe']:[])],...list.map(([x,y,d,h,desc],i)=>[i+1,mm(x-o.zeroX),mm(-y-o.zeroY),mm(d),h,...(wide?[desc||'—']:[])])]
 }
 if(o.table==='bend'){
  const s=model().sheet
  return [['No','Soldan','Açı °','İç R','Pay','Düşüm'],...(!s?[]:Sheet.develop(s).bends.map((b,i)=>[i+1,...[b.axis,b.direction*b.angle,s.r,b.ba,b.bd].map(mm)]))]
 }
 if(o.table==='weld'&&o.weldLinked)return [manualTables.weld,...o.items.filter(e=>e.tool==='weld').map((e,i)=>[i+1,weldKinds[e.weldKind],e.bead?mm(e.bead):'—',weldProcesses[e.method],e.note])]
 if(o.table==='cut')return [['No','Kesit','Boy mm','A °','B °','Adet'],...(o.frameRows||[])]
 if(o.table==='variant'){
  const vs=[{name:project.variant||'Ana',model:model()},...(project.variants||[])]
  const data=[]
  for(const v of vs){
   const by=new Map()
   for(const c of v.model.components||[{name:project.name}]){
    if(typeof c?.name!=='string')continue
    const key=JSON.stringify([c.name,c.model])
    if(!by.has(key))by.set(key,{name:c.name,count:0})
    by.get(key).count++
   }
   for(const row of by.values())data.push([v.name,row.name,row.count])
  }
  return [['Varyant','Parça','Adet'],...data]
 }
 if(o.table==='design'){
  const vs=[{name:project.variant||'Ana',model:model()},...(project.variants||[])]
  return [['Varyant','X','Y','Kalınlık','R'],...vs.filter(v=>v.model.stock).map(v=>[v.name,...['w','h','t','r'].map(k=>Number.isFinite(v.model.stock[k])?mm(v.model.stock[k]):'—')])]
 }
 const rows=manualRows(o)
 if(o.table==='general')return calculated(rows)
 return [manualTables[o.table],...rows]
}
function manualRows(o){
 return o.content.split('\n').filter(Boolean).slice(0,45).map(s=>s.split('|').slice(0,manualTables[o.table]?.length||6))
}
function table(o,p){
 const rows=tabulate(o)
 if(!rows.length)return ''
 if(o.table==='bom'){
  const codes=rows.slice(1).map(x=>x[0]).filter(Boolean)
  if(codes.length!==new Set(codes).size)p.issues.push('Aynı kalem numarası tekrarlandı')
 }
 const ncol=Math.max(...rows.map(t=>t.length))
 const units=o.table==='bom'?[14,52,15,...o.cols.map(k=>['mat','desc'].includes(k)?38:24)]:o.table==='revision'?[18,30,52]:o.table==='hole'&&ncol===6?[12,22,22,16,23,54]:Array(ncol).fill(24)
 const total=units.reduce((a,b)=>a+b,0),size=units.map(k=>k/total)
 let merged=[]
 try{merged=mergeRanges(o,rows,ncol)}catch(e){p.issues.push(e.message)}
 if(o.table==='general'&&rows.some(r=>r.some(v=>/^#(ADRES|DÖNGÜ|FORMÜL|DEĞER)$/.test(v))))p.issues.push('Tablodaki hatalı formülleri düzeltin.')
 const segments=[rows]
 if(o.breakAt&&rows.length>o.breakAt+1){
  segments.push([rows[0],...rows.slice(o.breakAt+1)]);segments[0]=rows.slice(0,o.breakAt+1)
 }
 const width=Math.min((p.w-34)/segments.length,Math.max(72,total))
 return segments.map((rows,index)=>{
  const ht=rows.length*6,left=o.tabpos[1]==='l',top=o.tabpos[0]==='t'
  const x=(left?o.margin+5:p.w-width-o.margin-5)+index*(left?1:-1)*(width+4)+o.tabX
  const y=(top?o.margin+5:titleY(p.h,o)-3-ht)+o.tabY
  if(y<o.margin||y+ht>titleY(p.h,o)||x<o.margin||x+width>p.w-o.margin)p.issues.push('Tablo paftaya sığmıyor')
  if(Object.values(p.cells).some(c=>!c.hide&&c.dx<x+width&&c.ex>x&&c.dy<y+ht&&c.ey>y))p.issues.push('Tablo ile görünüş çakışabilir. Köşeyi değiştirin.')
  let str=`<g data-table="${o.table}" transform="translate(${x} ${y})"><rect width="${width}" height="${ht}" fill="white" stroke="#1a3652" stroke-width=".25"/><rect width="${width}" height="6" fill="#e5edf6"/>`
  rows.forEach((row,i)=>{
   let t=0
   const absolute=i&&index?o.breakAt+i:i
   for(const [j,ratio] of size.entries()){
    const area=merged.find(r=>r.top<=absolute&&r.end>=absolute&&r.a<=j&&r.b>=j)
    if(area&&(area.a!==j||area.top!==absolute)){t+=width*ratio;continue}
    const wide=area?area.b-j+1:1,high=area?area.end-absolute+1:1
    const cell=area?rows.slice(i,i+high).flatMap(r=>r.slice(j,j+wide)).filter(v=>v!==''&&v!=null).join('   '):String(row[j]??'')
    const span=width*ratio*wide,space=span-2.4
    const fit=cell.length*1.7>space?`textLength="${space}" lengthAdjust="spacingAndGlyphs"`:''
    str+=line(`M${t} ${i*6}v${high*6}h${span}`,.16)+text(t+1.1,i*6+high*3+1,cell,2.75,'start',!i,fit)
    t+=width*ratio
   }
  })
  return str+'</g>'
 }).join('')
}

const circleTools=['dia','radius','hole','thread','arc'],isCircle=t=>circleTools.includes(t)
const required=t=>isCircle(t)?1:t==='angle'?3:['centerline','x','y','aligned','smart','ox','oy','chain','baseline'].includes(t)?2:0
function notation(value,entry,deg=false){
 const {tol,up,low}=entry,num=mm(value),base=num+(deg?'°':'')
 let str={none:base,sym:base+' ±'+mm(Math.abs(up)),pair:base+' '+(up>=0?'+':'')+mm(up)+' / '+(low>=0?'+':'')+mm(low),limits:mm(value+low)+'…'+mm(value+up),
  min:base+' MIN',max:base+' MAX',fit:base+' '+entry.note,ref:'('+base+')'}[tol]||base
 if(entry.dual&&!deg)str+=' ['+mm(value/25.4)+' in]'
 return str
}

function autoSymbols(o,p,views){
 if(!o.show)return ''
 let svg=''
 if(o.table==='hole'&&o.tagHoles){
  const c=p.cells.top,v=views.top
  if(!c||c.hide){p.issues.push('Delik numaraları için üst görünüşü açın');return ''}
  const [x0,y0]=c.point([o.zeroX,-o.zeroY])
  svg+=`<g data-zero="true">`+line(`M${x0-3} ${y0}h6 M${x0} ${y0-3}v6`,.32)+text(x0-1,y0+4,'0',2.6,'end')+'</g>'
  for(const [i,h] of holes(o).entries()){
   if(!v.centers.some(t=>samePoint(h.slice(0,3),t))){p.issues.push('Eşleşmeyen delik. Tabloyu kontrol edin.');continue}
   const [x,y]=c.point(h),off=Math.max(h[2],...(h[5]||[]))*c.s/2+3
   svg+=`<g data-hole="${i+1}">`+line(`M${x} ${y}l${off} ${-off}`,.18)+
    `<rect x="${x+off-3}" y="${y-off-2.4}" width="6" height="5" stroke="#203b52" fill="white" stroke-width=".18"/>`+text(x+off,y-off+1,i+1,2.75)+'</g>'
  }
 }
 if(o.autoBalloon&&o.table==='bom'){
  const key=o.pinView,c=p.cells[key],v=views[key]
  if(!c||c.hide||!v?.parts){p.issues.push('Balonlar için açık bir görünüş seçin');return svg}
  const parts=model().components||[{id:'single'}]
  const entries=[]
  for(const r of bom(o)){
   if(r.heading)continue
   const ids=r.ids.map(id=>parts.findIndex(part=>part.id===id)).filter(i=>v.parts[i])
   for(const i of (o.pinEach?ids:ids.slice(0,1))){
    const [x,y]=c.point(v.parts[i])
    entries.push({x,y,no:r.no})
   }
  }
  entries.sort((a,b)=>a.x-b.x)
  const sides=o.pinSide==='both'?[-1,1]:[o.pinSide==='left'?-1:1]
  const mid=Math.ceil(entries.length/2)
  for(const side of sides){
   const group=(sides.length===1?entries:side<0?entries.slice(0,mid):entries.slice(mid)).sort((a,b)=>a.y-b.y)
   const x=limit((side<0?c.dx:c.ex)+side*o.pinGap,o.margin+5,p.w-o.margin-5)
   const low=o.margin+6,high=titleY(p.h,o)-6,dy=Math.min(o.pinStep,(high-low)/Math.max(1,group.length-1))
   const y=limit(c.cy+o.pinOffset-(group.length-1)*dy/2,low,high-(group.length-1)*dy)
   if(dy<10)p.issues.push('Balonlar sığmıyor. İki sıra veya büyük pafta seçin.')
   for(const [i,item] of group.entries()){
    const t=y+i*dy
    svg+=`<g data-auto="${item.no}">`+line(`M${item.x} ${item.y} L${x-side*8} ${t} H${x}`)+
     `<circle cx="${item.x}" cy="${item.y}" r=".65"/>`+bubble(x,t,item.no)+'</g>'
   }
  }
 }
 return svg
}
function bubble(x,y,no){
 return `<circle cx="${x}" cy="${y}" r="4.7" fill="white" stroke="#14304a" stroke-width=".3"/>`+text(x,y+1.1,no,String(no).length>3?2.5:3.4,'middle',true)
}
function cloud(x,y,u,v){
 const l=Math.min(x,u),t=Math.min(y,v),w=Math.abs(x-u),h=Math.abs(y-v)
 if(w<1||h<1)return ''
 let path=`M${l} ${t}`
 for(const [dx,dy] of [[w,0],[0,h],[-w,0],[0,-h]]){
  const n=Math.min(120,Math.ceil(Math.hypot(dx,dy)/6))
  path+=`q${(dx/2+dy*.6)/n} ${(dy/2-dx*.6)/n} ${dx/n} ${dy/n} `.repeat(n)
 }
 return line(path+'Z',.27,'#8a3321')
}
function extraMark(entry,pt,pos,note,lead,o,p){
 const [x,y]=pt,[u,v]=pos,t=entry.tool
 if(t==='stack'){
  const rows=bom(o).filter(r=>!r.heading&&entry.stack.some(id=>r.ids.includes(id)))
  if(!rows.length){p.issues.push('Parça listesinde bulunmayan balonlar');return ''}
  return lead+rows.map((r,i)=>bubble(u+9.4*i,v,r.no)).join('')
 }
 if(t==='cloud')return cloud(x,y,u,v)
 if(t==='pin')return lead+`<circle cx="${u}" cy="${v}" r="3" fill="white" stroke="#142f46" stroke-width=".3"/><path d="M${u} ${v}h3a3 3 0 0 0 -3 -3Z M${u} ${v}h-3a3 3 0 0 0 3 3Z"/>`
 if(t==='target')return lead+`<circle cx="${u}" cy="${v}" r="6" fill="white" stroke="#142f46" stroke-width=".25"/>`+
  line(`M${u-6} ${v}h12 M${x-1} ${y-1}l2 2 M${x-1} ${y+1}l2 -2`)+text(u,v-1,note.split('|')[0].slice(0,5),2.7)+text(u,v+3.4,(note.split('|')[1]||'').slice(0,5),2.7)
 if(t==='zone'){
  const [nx,ny]=gridSize(o,p.w,p.h),m=o.margin
  const col=limit(Math.floor((x-m)*nx/(p.w-2*m)),0,nx-1)
  const row=limit(Math.floor((y-m)*ny/(bottom(p.h,o)-m)),0,ny-1)
  return lead+text(u,v-1,String.fromCharCode(65+(o.reverseY?ny-1-row:row))+(o.reverseX?nx-col:col+1),3.2,'middle',true)
 }
 if(t==='multiLeader'){
  const points=[pt,...entry.knots,pos]
  const left=u<points.at(-2)[0]
  return line('M'+points.map(p=>p.join(' ')).join(' L')+'h'+(left?-4:4))+`<circle cx="${x}" cy="${y}" r=".55"/>`+text(u+(left?-5:5),v+1,note,3.1,left?'end':'start')
 }
 if(['hatch','fill','polyHatch','polyFill'].includes(t)){
  const id='shade'+o.index+'_'+o.items.indexOf(entry)
  const gap=entry.spacingMark,hatch=t==='hatch'||t==='polyHatch'
  const pat=`<defs><pattern id="${id}" width="${gap}" height="${gap}" patternUnits="userSpaceOnUse" patternTransform="rotate(${entry.incline})"><path stroke="#395470" stroke-width=".35" d="M0 0v${gap}"/></pattern></defs>`
  const points=poly(t)?[pt,...entry.knots,pos]:[pt,[u,y],pos,[x,v]]
  return (hatch?pat:'')+`<polygon points="${points.map(p=>p.join(',')).join(' ')}" fill="${hatch?'url(#'+id+')':'#577898'}" opacity="${hatch?1:entry.tone/100}" fill-rule="evenodd"/>`
 }
 if(t==='bent'){
  const [bx,by]=entry.elbow||[(x+u)/2,v]
  return line(`M${x} ${y}L${bx} ${by} V${v} H${u}`)+`<circle cx="${x}" cy="${y}" r=".55"/>`+text(u,v-1,note,3.1,u<bx?'end':'start')
 }
 if(t==='linear'||t==='polar'){
  const count=entry.count
  return Array.from({length:count},(_,i)=>{
   const a=i*2*Math.PI/count,r=Math.hypot(x-u,y-v),start=Math.atan2(v-y,u-x),f=i/(count-1)
   const [h,k]=t==='linear'?[x+(u-x)*f,y+(v-y)*f]:[x+r*Math.cos(a+start),y+r*Math.sin(a+start)]
   return text(h,k,note.replaceAll('{i}',i+1),3.2)
  }).join('')
 }
 return null
}
function basicText(x,y,value,h=3,align='middle',tol='none',attrs=''){
 const w=[...String(value)].length*h*.6+2.5,dx=x-(align==='middle'?w/2:align==='end'?w:0)
 const out=text(x,y,value,h,align)
 if(tol!=='basic')return text(x,y,value,h,align,false,attrs)
 return `<g data-basic="true" ${attrs}><rect x="${dx}" y="${y-h-.55}" width="${w}" height="${h+1.4}" fill="white" stroke="#142f46" stroke-width=".22"/>${out}</g>`
}


function symbol(entry,pt,pos,o,p){
 const [x,y]=pt,[u,v]=pos,t=entry.tool
 const note=entry.note.replaceAll('{ad}',project.name).replaceAll('{no}',o.no).replaceAll('{malzeme}',o.mat).replaceAll('{ölçek}',label(p.s))
 if(t==='text')return text(u,v,note,3.6,'start')
 const lead=line(`M${x} ${y} L${u} ${v}`)+`<circle cx="${x}" cy="${y}" r=".55"/>`
 const other=extraMark(entry,pt,pos,note,lead,o,p)
 if(other!==null)return other
 if(t==='balloon'){
  const no=bom(o).find(row=>row.ids.includes(entry.id))?.no
  if(!no){p.issues.push('Listede bulunmayan balon');return ''}
  return lead+`<circle cx="${u}" cy="${v}" r="4.7" fill="white" stroke="#14304a" stroke-width=".3"/>`+text(u,v+1.1,no,3.4,'middle',true)
 }
 if(t==='revision')return `<path d="M${u} ${v-5}l5.5 9h-11Z" fill="white" stroke="#173651" stroke-width=".3"/>`+text(u,v+1.9,note.slice(0,3))
 if(t==='datum'||t==='gdt'){
  const cells=note.split('|').slice(0,5)
  let dx=0,box=''
  for(const item of cells){
   const w=Math.max(8,item.length*2.2+3)
   box+=`<rect width="${w}" height="7" x="${u+dx}" y="${v-3.5}" fill="white" stroke="#102336" stroke-width=".25"/>`+text(u+dx+w/2,v+1.1,item)
   dx+=w
  }
  return lead+box
 }
 if(t==='weld'){
  const shape={fillet:'v-4l5 4',vee:'l2.5 -4 2.5 4',square:'v-4m3 0v4',bevel:'v-4l4 4',spot:'m2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0',plug:'v-3h5v3'}[entry.weldKind]
  const caption=entry.note+(entry.bead?' · '+mm(entry.bead)+' mm':'')
  const index=o.items.filter(e=>e.tool==='weld').indexOf(entry)+1
  const tag=o.table==='weld'&&o.weldLinked?'W'+index+'  ':''
  return lead+line(`M${u} ${v}h${Math.max(22,12+(tag+caption).length*1.85)}`,.28)+
   `<g transform="translate(${u+3} ${v}) scale(1 ${entry.otherSide?-1:1})">`+line('M0 0'+shape,.3)+'</g>'+
   (entry.allAround?`<circle cx="${u}" cy="${v}" r="1.55" fill="white" stroke="#142f46" stroke-width=".25"/>`:'')+
   text(u+11,v+(entry.otherSide?3.8:-1.2),tag+caption,3,'start')
 }
 if(t==='finish'){
  let out=lead+line(`M${u} ${v}l2 3.5 5-9`+(entry.process==='cut'?'h'+Math.max(15,note.length*2):''),.28)
  if(entry.process==='uncut')out+=`<circle cx="${u+2}" cy="${v+.6}" r="1.35" fill="none" stroke="#142f46" stroke-width=".25"/>`
  return out+text(u+7,v-6.6,note,3,'start')
 }
 return lead+line(`M${u} ${v}h3`,.28)+text(u+4,v-1.5,note,3,'start')
}


function length(p,q){return Math.hypot(p[0]-q[0],p[1]-q[1])}
function refs(v,tool){
 if(tool==='radius')return [...v.centers,...(v.radii||[])]
 return tool==='arc'?v.arcs:isCircle(tool)?v.centers:v.anchors
}
function samePoint(a,b){return a.length===b.length&&a.every((x,i)=>Math.abs(x-b[i])<1e-5)}
function blocked42(issues){
 return issues.some(t=>t.includes('Eşleşmeyen ölçü')||t.includes('Delik ölçüleri yenilenemedi')||t.includes('Eşleşmeyen delik')||t.includes('hatalı formülleri'))
}
function repairIndex42(message){
 const match=/^İşaret (\d+) · .*Eşleşmeyen ölçü/.exec(message)
 return match?+match[1]-1:-1
}
function markup(e,views,p,o){
 const [x,y]=e.xy,c=p.cells[e.view],v=views[e.view]
 if(x<o.margin||x>p.w-o.margin||y<o.margin||y>titleY(p.h,o))p.issues.push('İşaret çerçevenin dışında')
 if(!required(e.tool))return symbol(e,e.tail||e.xy,e.xy,o,p)
 if(c?.hide)return ''
 if(!c||!v||!e.points.every(pt=>refs(v,e.tool).some(a=>samePoint(a,pt)))){
  const idx=o.items.findIndex(i=>i===e||i.points===e.points)
  p.issues.push((idx>=0?'İşaret '+(idx+1)+' · '+tools[e.tool]+' · ':'')+'Eşleşmeyen ölçü. Referansları yeniden seçin.')
  return ''
 }
 const [a,b,d]=e.points.map(c.point)
 if(e.tool==='centerline'){
  const l=length(a,b)
  if(l<1e-7)return ''
  const dx=(b[0]-a[0])/l*3,dy=(b[1]-a[1])/l*3
  return line('M'+(a[0]-dx)+' '+(a[1]-dy)+' L'+(b[0]+dx)+' '+(b[1]+dy),.2,'#2d5e7d','stroke-dasharray="8 1.5 1.5 1.5"')
 }
 if(e.tool==='arc'){
  return line(`M${a[0]} ${a[1]}L${x} ${y}`)+basicText(x,y-1,'⌒ '+notation(e.points[0][2],e),3,'middle',e.tol)
 }
 if(isCircle(e.tool)){
  const [mx,my,diam]=e.points[0],ra=diam*c.s/2,ang=Math.atan2(y-a[1],x-a[0])
  let msg=(e.tool==='radius'?'R':'Ø')+notation(e.tool==='radius'?diam/2:diam,e)
  if(e.tool==='hole'){
   const list=holeList(),found=(e.view==='top'||e.view==='detail'&&o.view==='top')&&list.find(it=>samePoint(it.slice(0,2),[mx,my])&&[it[2],...(it[5]||[])].some(d=>Math.abs(d-diam)<1e-5))
   if(found){
    const count=list.filter(it=>it[2]===found[2]&&it[3]===found[3]&&(it[4]||'')===(found[4]||'')).length
    msg=(count>1?count+' × ':'')+'Ø'+notation(found[2],e)+(found[3]==='Tümü'?' BOYDAN BOYA':' ↧'+found[3])+(found[4]?' '+found[4]:'')
   }
   if(e.note&&e.tol!=='fit')msg+=' '+e.note
  }
  const arc=e.tool==='radius'&&!v.centers.some(item=>samePoint(item,e.points[0]))
  const u=arc?a[0]:a[0]+ra*Math.cos(ang),w=arc?a[1]:a[1]+ra*Math.sin(ang),side=x>=a[0]?1:-1
  let extra=''
  if(e.tool==='thread'){
   const r=ra+Math.max(.5,ra*.12)
   extra=line(`M${a[0]+r} ${a[1]}a${r} ${r} 0 1 0 ${-r} ${r}`,.18)
   msg=e.note
  }
  return extra+line(`M${u} ${w}L${x} ${y}h${side*4}`)+`<circle cx="${u}" cy="${w}" r=".5"/>`+basicText(x+side*5,y+1,msg,3,side>0?'start':'end',e.tol)
 }
 if(e.tool==='angle'){
  const t=Math.atan2(a[1]-b[1],a[0]-b[0]),u=Math.atan2(d[1]-b[1],d[0]-b[0]),arc=Math.atan2(Math.sin(u-t),Math.cos(u-t))
  const r=limit(length(b,e.xy),4,Math.max(5,Math.min(length(a,b),length(d,b))*.8))
  const polar=k=>`${b[0]+r*Math.cos(k)} ${b[1]+r*Math.sin(k)}`
  return line(`M${a.join(' ')}L${b.join(' ')}L${d.join(' ')} M${polar(t)}A${r} ${r} 0 0 ${arc>0?1:0} ${polar(u)} M${polar(t+arc/2)}L${x} ${y}`)+basicText(x,y-1.1,notation(Math.abs(arc)*180/Math.PI,e,true),3,'middle',e.tol)
 }
 if(e.tool==='ox'||e.tool==='oy'){
  const horizontal=e.tool==='ox',ix=horizontal?0:1
  const sign=horizontal?1:-1,value=(b[ix]-a[ix])*sign/c.s
  const pt=t=>horizontal?[t[0],y]:[x,t[1]]
  const p0=pt(a),p1=pt(b)
  const txt=(pt,msg)=>basicText(pt[0],pt[1]-1,msg,3,'middle',e.tol,horizontal?'':`transform="rotate(-90 ${pt[0]} ${pt[1]})"`)
  return line(`M${a.join(' ')}L${p0.join(' ')} M${b.join(' ')}L${p1.join(' ')}`)+txt(p0,'0')+txt(p1,notation(value,e))
 }
 if(e.tool==='aligned'){
  const l=length(a,b),ang=Math.atan2(b[1]-a[1],b[0]-a[0]),h=(y-a[1])*Math.cos(ang)-(x-a[0])*Math.sin(ang)
  return `<g transform="translate(${a.join(' ')}) rotate(${ang*180/Math.PI})">`+dimension([0,0],[l,0],true,h,c.s,Math.sign(h)||1,notation(l/c.s,e),e.tol)+'</g>'
 }
 const horizontal=e.tool==='x',ix=horizontal?0:1,at=horizontal?y:x
 return dimension(a,b,horizontal,at,c.s,Math.sign(at-(a[1-ix]+b[1-ix])/2)||1,notation(Math.abs(b[ix]-a[ix])/c.s,e),e.tol)
}
function axes(v,s){
 const marks=new Map()
 for(const [x,y,d] of v.centers)marks.set(`${x} ${y}`,Math.max(d/2+1.5/s,marks.get(`${x} ${y}`)||0))
 let str=''
 for(const [pt,r] of marks)str+=`M${pt}m${-r} 0h${2*r} M${pt}m0 ${-r}v${2*r} `
 return str?line(str,.14/s,'#405b77',`stroke-dasharray="${4/s} ${.8/s} ${.65/s} ${.8/s}"`):''
}
function renderView(key,v,c,o,p){
 if(c.hide)return ''
 const s=c.s,hidden=c.style==='inherit'?o.hidden:c.style==='hidden'
 const id='ed'+o.index+'_'+key
 const clip=o.cropRect?'<rect x="'+(-o.cropW*s/2)+'" y="'+(-o.cropH*s/2)+'" width="'+o.cropW*s+'" height="'+o.cropH*s+'" transform="translate('+c.cx+' '+c.cy+') rotate('+c.degree+')"/>':`<circle cx="${c.cx}" cy="${c.cy}" r="${o.radius*s}"/>`
 const detail=key==='detail'
 let str=`<g data-view="${key}">`
 if(detail)str+=`<defs><clipPath id="${id}">${clip}</clipPath></defs><g clip-path="url(#${id})">`
 str+=`<g transform="${c.transform}">`
 if(v.hatch){
  const gap=2.7/s
  for(const i of [0,1])str+=`<defs><pattern id="${id}_${i}" width="${gap}" height="${gap}" patternUnits="userSpaceOnUse" patternTransform="rotate(${i?135:45})">${line(`M0 0v${gap}`,.38/s)}</pattern></defs>`
  for(const item of v.hatch)str+=`<path fill="url(#${id}_${item.part%2})" fill-rule="evenodd" d="${item.path}"/>`
 }
 if(v.wire)p.issues.push('TechDraw yok. Tel görünüş.')
 if(hidden&&v.hidden)str+=line(v.hidden,.19/s,'#4c5b6b',`stroke-dasharray="${2.5/s} ${1.2/s}"`)
 if(o.tangent&&v.tangent)str+=line(v.tangent,.16/s,'#526b7d')
 str+=line(v.visible,.35/s,'#152a3b')
 if(v.bends)for(const [i,b] of v.bends.entries()){
  str+=line(`M${b.axis} ${-(b.front||0)}V${v.bounds[1]+(b.rear||0)}`,.22/s,'#a65321',`stroke-dasharray="${4/s} ${1/s} ${.6/s} ${1/s}"`)
  str+=text(b.axis+4/s,v.bounds[1]+6/s,'B'+(i+1),3/s)
 }
 if(o.axes)str+=axes(v,s)
 str+='</g>'
 if(detail)str+=`</g><g fill="none" stroke="#31475c" stroke-width=".3">${clip}</g>`
 if(o.dims&&!c.degree&&!['iso','aux','explode','detail'].includes(key)){
  if(!p.multi||key==='top'){
   const upper=p.multi&&o.projection==='3',y=upper?c.dy:c.ey
   str+=dimension([c.dx,y],[c.ex,y],true,y+(upper?-8:8),s,upper?-1:1)
  }
  if(!p.multi||key==='top'||key==='front'){
   const left=p.multi&&o.projection==='3',x=left?c.dx:c.ex
   str+=dimension([x,c.dy],[x,c.ey],false,x+(left?-8:8),s,left?-1:1)
  }
 }
 if(o.names){
  let tag=names[key]+(s!==p.s?'  '+label(s):'')
  if(key==='section')tag+=`  ·  ${v.axis.toUpperCase()} = ${mm(v.at)} mm`
  if(key==='aux')tag+=`  ·  ${mm(o.az)}° / ${mm(o.el)}°`
  if(detail)tag+='  ·  '+dirs[o.view]+' / '+(o.cropRect?mm(o.cropW)+' × '+mm(o.cropH):'Ø'+mm(o.radius*2))
  const lower=p.multi&&((o.projection==='1')===['top','iso'].includes(key))
  const y=lower?c.dy-4:p.multi?c.ey+7:c.dy-6
  str+=text(c.cx,y,tag,2.95,'middle',true,'fill="#3b556b"')
 }
 return str+'</g>'
}
function borders(p,o){
 const {w,h}=p,m=o.margin,b=bottom(h,o)
 let str=line(`M${m} ${m}H${w-m}V${b}H${m}Z`,o.frameWidth)
 if(o.grid){
  const [nx,ny]=gridSize(o,w,h)
  for(let i=0;i<nx;i++){
   const x=m+(i+.5)*(w-2*m)/nx
   for(const y of [m-1.5,b+3.8])str+=text(x,y,o.reverseX?nx-i:i+1,2.6)
   if(i){const a=m+i*(w-2*m)/nx;str+=line(`M${a} ${m}v-3 M${a} ${b}v3`)}
  }
  for(let i=0;i<ny;i++){
   const y=m+(i+.5)*(b-m)/ny
   for(const x of [m-2.5,w-m+2.5])str+=text(x,y+1,String.fromCharCode((o.reverseY?ny-1-i:i)+65),2.6)
   if(i){const a=m+i*(b-m)/ny;str+=line(`M${m} ${a}h-3 M${w-m} ${a}h3`)}
  }
 }
 return str
}
// Positions remain editable when the magnetic guide is disabled.
function magneticPositions(o,p){
 const positions=new Map()
 if(!o.magnetic)return positions
 const dx=o.magEndX-o.magX,dy=o.magEndY-o.magY
 const length=Math.hypot(dx,dy)
 const items=o.items.filter(e=>e.tool==='balloon')
 if(!items.length)return positions
 if(length<Math.max(1,(items.length-1)*10)){
  p.issues.push('Manyetik çizgi kısa. Balon başına en az 10 mm aralık bırakın.')
  return positions
 }
 const projected=e=>(e.tail||e.xy)[0]*dx+(e.tail||e.xy)[1]*dy
 items.sort((a,b)=>projected(a)-projected(b))
 for(const [i,e] of items.entries()){
  const f=items.length===1?.5:i/(items.length-1)
  positions.set(e,[o.magX+f*dx,o.magY+f*dy])
 }
 return positions
}
function render(views,p,o,pick){
 const {w,h}=p
 let str=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}mm" height="${h}mm" font-family="Arial, sans-serif" fill="#142f46" stroke-linejoin="round"><rect fill="white" width="100%" height="100%"/>`
 str+=borders(p,o)+titleBlock(w,h,p.s,o)
 for(const key of Object.keys(views))str+=renderView(key,views[key],p.cells[key],o,p)
 str+=table(o,p)+autoSymbols(o,p,views)
 if(o.show){
  const guide=magneticPositions(o,p)
  if(o.magnetic&&pick)str+=line('M'+o.magX+' '+o.magY+'L'+o.magEndX+' '+o.magEndY,.2,'#1274b4','stroke-dasharray="3 1" pointer-events="none"')
  for(const [i,item] of o.items.entries()){
   const placed=guide.has(item)?{...item,xy:guide.get(item)}:item
   str+=`<g data-mark="${i}">`+markup(placed,views,p,o)+'</g>'
  }
 }
 if(pick&&required(pick.tool)>pick.points.length){
  for(const [key,v] of Object.entries(views)){
   const c=p.cells[key]
   if(c.hide||pick.view&&pick.view!==key)continue
   refs(v,pick.tool).forEach((pt,i)=>{
    let [x,y]=c.point(pt)
    const active=pick.points.some(q=>samePoint(pt,q))
    if(isCircle(pick.tool)&&pick.tool!=='arc'&&i<v.centers.length){
     const group=v.centers.filter(a=>length(a,pt)<1e-6)
     if(group.length>1){
      const angle=2*Math.PI*group.indexOf(pt)/group.length
      x+=Math.cos(angle)*pt[2]*c.s/2
      y+=Math.sin(angle)*pt[2]*c.s/2
     }
    }
    const r=isCircle(pick.tool)?Math.min(pt[2]*c.s/2,2):1.25
    str+=`<circle data-ref="${key}" data-idx="${i}" class="edTarget${active?' selected':''}" cx="${x}" cy="${y}" r="${Math.max(.85,r)}"/>`
   })
  }
 }
 if(pick?.tail&&pick.knots?.length){
  str+=line('M'+[pick.tail,...pick.knots].map(p=>p.join(' ')).join('L'),.32,'#005dac','stroke-dasharray="2 1"')
  for(const [x,y] of pick.knots)str+=`<circle cx="${x}" cy="${y}" r=".8" fill="#005dac"/>`
 }
 if(pick?.elbow)str+=line(`M${pick.tail.join(' ')}L${pick.elbow.join(' ')}`)
 if(pick?.tail)str+=`<circle cx="${pick.tail[0]}" cy="${pick.tail[1]}" r="1.25" fill="#cd5316"/>`
 return str+'</svg>'
}


const control=(action,caption,icon='',kind='',off=false)=>`<button type="button" data-d="${action}" class="${kind}" title="${esc(caption)}" aria-label="${esc(caption)}" ${off?'disabled':''}>${icon?I(icon):''}${kind==='edIcon'?'':esc(caption)}</button>`
const pair=(a,b)=>`<div class="edPair">${a+b}</div>`
const select=(k,title,value,options)=>`<label>${title}<select name="${k}">${Object.entries(options).map(([id,t])=>`<option value="${esc(id)}" ${id===String(value)?'selected':''}>${esc(t)}</option>`).join('')}</select></label>`
const input=(k,title,value,range)=>`<label>${title}<input name="${k}" ${range?`type="number" required min="${range[0]}" max="${range[1]}" step="${range[2]||'any'}"`:`type="text" maxlength="${k==='note'?150:60}"`} value="${esc(value)}"></label>`
const check=(k,title,value)=>`<label class="edCheck"><input type="checkbox" name="${k}" ${value?'checked':''}>${title}</label>`
const scaleOptions=t=>({'0':t,...scales})
const leader=t=>Object.hasOwn(symbols,t)&&!['text','revision'].includes(t)

// The top layer owns keyboard and pointer input while the 3D camera stays intact.
let workspace=null
function open(){
 if(!project||workspace)return
 const source=project
 let book=normalize(project.drawings)||{sheets:[blank()],active:0},saved=JSON.stringify(book)
 let zoom=1,current=null,version=0,key='front',cache=new Map(),back=[],forward=[]
 let rowNo=0,colNo=0,editing=-1,alignTo='front'
 const tool={tool:'',weldKind:'fillet',method:'manual',bead:0,allAround:false,otherSide:false,stack:[],spacingMark:3,incline:45,tone:25,process:'cut',count:4,note:'',id:'',up:.1,low:-.1,dual:false,tol:'none'}
 let pick={}
 function reset(){pick={tool:tool.tool,knots:[],points:[],view:'',tail:null,elbow:null}}
 reset()
 const dialog=document.createElement('dialog')
 dialog.className='ek-draw'
 dialog.setAttribute('aria-label','Teknik Resim')
 const sourceName=[source.name,source.variant].filter(Boolean).join(' · ')
 const switchSource=!!window.Workspace26?.choose&&(typeof componentSession==='undefined'||!componentSession)
 dialog.innerHTML=`<div class="ed-header">
  <div class="brand"><img src="mark35.png" alt=""><strong>eksen</strong></div>
  ${window.Workspace26?.header('drawing')||'<b>Teknik Resim</b>'}
  <button type="button" class="ed-source" data-d="source" title="${switchSource?'Kaynağı değiştir':'Kaynağı değiştirmek için montaja dön'} · ${esc(sourceName)}" ${switchSource?'':'disabled'}><small>${model().components?'Montaj':'Parça'}</small><strong>${esc(sourceName)}</strong>${I('down')}</button>
  <div class="ed-actions">${control('save','Projeye uygula','check','primary')+control('svg','SVG','out')+control('print','Yazdır / PDF')+control('close','Modele dön','cube')}</div>
 </div>
 <div class="ed-toolbar" role="group" aria-label="Pafta araçları">
  <div>${control('panel','Özellik paneli','sliders','edIcon')+control('undo','Geri al','undo','edIcon')+control('redo','Yinele','redo','edIcon')}</div>
  <div>${control('open-sheet','Pafta','layer')+control('open-view','Görünüş','eye')+control('smart','Akıllı ölçü','measure')+control('text','Not','edit')+control('open-table','Tablo','grid')+control('open-title','Antet','mark8')}</div>
  <div class="edZoom">${control('out','Uzaklaştır','minus','edIcon')}<span>100%</span>${control('in','Yaklaştır','plus','edIcon')+control('fit','Paftaya sığdır','fit','edIcon')}</div>
 </div>
 <div class="ed-opts"></div><div class="ed-preview" tabindex="0" autofocus aria-label="Pafta önizlemesi"><div class="ed-page"></div></div>
 <div class="ed-strip" role="group" aria-label="Paftalar"></div>
 <div class="ed-footer"><details class="ed-check32"><summary>Pafta kontrolü</summary><div></div></details><div class="ed-message" role="status"></div><span>Tekerlek · Yakınlaştır &nbsp; Orta tuş · Kaydır</span></div>`
 document.body.append(dialog)
 const q=s=>dialog.querySelector(s),opts=q('.ed-opts'),preview=q('.ed-preview'),page=q('.ed-page'),status=q('.ed-message')
 const active=()=>book.sheets[book.active]
 const info=(str,warn=false)=>{status.textContent=str;status.classList.toggle('warn',warn)}
 const panel=(id,title,content,expand=false)=>`<details data-section="${id}" ${expand?'open':''}><summary>${title}</summary>${content}</details>`
 function sidebar(){
  const o=active(),s=book.sheets
  const scroll=opts.scrollTop,prior=[...opts.querySelectorAll('details')].map(e=>[e.dataset.section,e.open])
  const pickSel=(k,t,options)=>select(k,t,o[k],options),field=(k,t,range)=>input(k,t,o[k],range),box=(k,t)=>check(k,t,o[k])
  const sheets=s.map((v,i)=>`<button class="${i===book.active?'edSelected':''}" aria-current="${i===book.active}" data-d="select-${i}">${i+1} · ${esc(v.name)}</button>`).join('')
  q('.ed-strip').innerHTML=control('new','Yeni pafta','plus','edIcon',s.length>=16)+sheets
  q('.ed-strip .edSelected').scrollIntoView({block:'nearest',inline:'nearest'})
  const template={...presets}
  if(!model().components&&o.layout!=='explode')delete template.explode
  if(!model().sheet&&o.layout!=='flat')delete template.flat
  const parts=model().components||[]
  let pageBox=`<div class="ed-row">${control('copy','Kopyala','copy','',s.length>=16)+control('prev','Sola','','',!book.active)+control('next','Sağa','','',book.active===s.length-1)+control('delete','Sil','trash','edIcon',s.length===1)}</div>`
  pageBox+=field('name','Pafta adı')+pickSel('layout','Şablon',template)
  if(['single','detail'].includes(o.layout))pageBox+=pickSel('view','Kaynak görünüş',dirs)
  if(o.layout==='explode'){
   pageBox+=box('customExplode','Parça başına öteleme')
   if(o.customExplode)pageBox+='<small>Model konumuna göre X, Y ve Z ötelemesi (mm). Montaj değişmez.</small>'+parts.map((c,i)=>{
    const pos=o.displacements.find(r=>r.id===c.id)?.offset||[0,0,0]
    return panel('explode'+i,esc(c.name),['X','Y','Z'].map((axis,j)=>input('offset-'+i+'-'+j,axis,pos[j],[-1e5,1e5])).join(''))
   }).join('')
  }
  if(o.layout==='section'||o.layout==='explode'&&!o.customExplode)pageBox+=pair(pickSel('axis','Eksen',{x:'X',y:'Y',z:'Z'}),o.layout==='section'?field('position','Konum (%)',[.01,99.99]):field('spacing','Aralık (mm)',[-10000,10000]))
  if(o.layout==='aux')pageBox+=pair(field('az','Azimut (°)',[-360,360]),field('el','Yükseklik (°)',[-90,90]))
  if(o.layout==='detail')pageBox+=pair(field('detailX','Merkez X',[-1e9,1e9]),field('detailY','Merkez Y',[-1e9,1e9]))+box('cropRect','Dikdörtgen kırp')+(o.cropRect?pair(field('cropW','En (mm)',[.001,1e8]),field('cropH','Boy (mm)',[.001,1e8])):field('radius','Detay yarıçapı (mm)',[.001,1e8]))
  if(parts.length&&o.layout==='section')pageBox+=panel('scope','Kesit kapsamı','<small>Seçim yoksa tümü kesilir.</small>'+parts.map((c,i)=>check('scope-'+i,esc(c.name),o.scope.includes(c.id))).join(''))
  pageBox+=pair(pickSel('sheet','Boyut',{A4:'A4',A3:'A3',A2:'A2'}),pickSel('portrait','Yön',{false:'Yatay',true:'Dikey'}))
  pageBox+=pair(pickSel('scale','Ölçek',scaleOptions('Otomatik')),pickSel('projection','İzdüşüm',{'1':'1. açı','3':'3. açı'}))
  pageBox+=panel('sheetTemplate','Pafta şablonları','<small>Görünüşler, konumlar, ölçekler, çerçeve ve antet kaydedilir. İşaretler, parça verileri ve tablolar eklenmez. Açılan şablon yeni pafta oluşturur.</small>'+pair(control('sheetOut','İndir'),control('sheetIn','Şablon aç','','',s.length>=16)))
  const keys=o.layout==='four'?['front','top','right','iso']:o.layout==='three'?['front','top','right']:o.layout==='blank'?[]:[o.layout==='single'?o.view:o.layout]
  if(!keys.includes(key))key=keys[0]||'front'
  const t=o.transforms[key]||defaults()
  let viewBox=select('key','Görünüş',key,Object.fromEntries(keys.map(k=>[k,names[k]])))
  let move=pair(input('dx','X kaydır (mm)',t.dx,[-1000,1000]),input('dy','Y kaydır (mm)',t.dy,[-1000,1000]))+pair(input('degree','Döndür (°)',t.degree,[-360,360]),select('factor','Ölçek',t.factor,scaleOptions('Pafta')))
  if(keys.length>1){
   const targets=keys.filter(k=>k!==key&&!o.transforms[k]?.hide)
   if(!targets.includes(alignTo))alignTo=targets[0]||''
   if(alignTo)move+=panel('alignTo','Başka görünüşe hizala',select('alignTo','Hedef görünüş',alignTo,Object.fromEntries(targets.map(k=>[k,names[k]])))+
    pair(control('match-cx','Aynı X'),control('match-cy','Aynı Y'))+
    pair(control('match-dx','Sol kenar'),control('match-ex','Sağ kenar'))+
    pair(control('match-dy','Üst kenar'),control('match-ey','Alt kenar'))+'<small>Tek seferlik hizalama. Ölçek ve açı değişmez.</small>')
  }
  viewBox+=`<fieldset ${t.locked?'disabled':''}>${move+control('align','Hizayı geri yükle')}</fieldset>`
  viewBox+=pair(check('locked','Kilitle',t.locked),check('hide','Gizle',t.hide))+select('style','Kenar biçimi',t.style,{inherit:'Pafta',visible:'Görünenler',hidden:'Gizli çizgilerle'})
  if(parts.length)viewBox+=panel('omit','Görünüşte gizle',parts.map((c,i)=>check('omit-'+i,esc(c.name),o.hideParts[key]?.includes(c.id))).join(''))
  let style=pair(box('dims','Dış ölçüler'),box('names','Başlıklar'))+pair(box('hidden','Gizli kenar'),box('tangent','Teğet kenar'))+pair(box('axes','Merkezler'),box('grid','Bölgeler'))+field('margin','Üst ve yan boşluk (mm)',[5,16])
  style+=pair(field('bottomMargin','Alt boşluk',[5,20]),field('frameWidth','Çizgi (mm)',[.1,2]))
  if(o.grid)style+=pair(field('zonesX','Sütun',[0,20,1]),field('zonesY','Satır',[0,20,1]))+'<small>0 otomatik bölge sayısı seçer.</small>'+pair(box('reverseX','Sağdan'),box('reverseY','Alttan'))
  const t0=tool.tool
  let annot=select('tool','Araç',t0,tools)
  annot+=control('modelDims','Delik çağrılarını getir')
  annot+=control('holePositions','Delik merkezlerini ölç')+'<small>Üst görünüşte her X ve Y için alt ve sol sınırdan bir ölçü ekler.</small>'
  if(poly(t0)&&editing<0)annot+=pair(control('finishPath','Bitir'),control('backPath','Sonu sil'))+'<small>Köşeleri seçin. Son noktadan sonra Enter veya Bitir ile tamamlayın.</small>'
  if(['polyHatch','hatch'].includes(t0))annot+=pair(input('spacingMark','Aralık (mm)',tool.spacingMark,[1,20]),input('incline','Açı (°)',tool.incline,[-180,180]))
  if(['polyFill','fill'].includes(t0))annot+=input('tone','Opaklık (%)',tool.tone,[5,100])
  if(t0==='weld')annot+=select('weldKind','Dikiş',tool.weldKind,weldKinds)+pair(select('method','Yöntem',tool.method,weldProcesses),input('bead','Boy (mm)',tool.bead,[0,1e6]))+pair(check('otherSide','Alt taraf',tool.otherSide),check('allAround','Çevresel',tool.allAround))
  if(t0==='finish')annot+=select('process','Talaş kaldırma',tool.process,{free:'Serbest',cut:'Gerekli',uncut:'Yasak'})
  if(required(t0)&&!['centerline','thread'].includes(t0)){
   annot+=select('tol','Tolerans',tool.tol,tolerances)
   if(['sym','pair','limits'].includes(tool.tol))annot+=pair(input('up','Üst sapma',tool.up,[-10000,10000]),tool.tol==='sym'?'':input('low','Alt sapma',tool.low,[-10000,10000]))
   if(t0!=='angle')annot+=check('dual','İnç karşılığını göster',tool.dual)
  }
  if(t0==='balloon'){
   const rows=bom(o).filter(r=>!r.heading)
   if(!rows.some(r=>r.ids.includes(tool.id)))tool.id=rows[0]?.ids[0]||''
   annot+=select('id','Parça',tool.id,Object.fromEntries(rows.map(r=>[r.ids[0],r.no+' · '+r.name])))
  }else if(t0==='stack'){
   annot+=bom(o).filter(r=>!r.heading).map((r,i)=>check('stack-'+i,r.no+' · '+esc(r.name),tool.stack.some(id=>r.ids.includes(id)))).join('')
  }else if((t0&&!required(t0)&&!['pin','hatch','fill','polyHatch','polyFill','cloud','zone'].includes(t0))||t0==='thread'||t0==='hole'||tool.tol==='fit'){
   annot+=input('note',t0==='gdt'?'Hücreler ( | ile ayırın)':required(t0)&&tool.tol==='fit'?'Geçme sınıfı':t0==='hole'?'Ek bilgi':'Metin',tool.note)
   if(['text','leader'].includes(t0))annot+='<small>{ad} · {no} · {malzeme} · {ölçek}</small>'
  }
  if(t0==='polar'||t0==='linear')annot+=input('count','Adet',tool.count,[2,40,1])+'<small>{i} sıra numarasıdır.</small>'
  if(t0==='balloon'||o.magnetic||o.items.some(e=>e.tool==='balloon')){
   annot+=box('magnetic','Manyetik çizgi')
   if(o.magnetic)annot+=pair(field('magX','Başlangıç X',[0,600]),field('magY','Başlangıç Y',[0,600]))+
    pair(field('magEndX','Bitiş X',[0,600]),field('magEndY','Bitiş Y',[0,600]))+
    '<small>Sol üstten mm olarak ölçülür. Elle eklenen tekli balonlar bu çizgiye eşit aralıkla dizilir. Çizgi çıktı alınırken gizlenir.</small>'
  }
  if(editing>=0){
   const count=required(pick.tool),pending=pick.points.length<count
   if(count)annot+=control('relink-'+editing,pending?'Seçimi baştan al':'Referansları yeniden seç')
   annot+='<small>'+(pending?'Mavi işaretlerden '+count+' referans seçin.':'Yeni konumu tıklayın veya mevcut konumda uygulayın.')+'</small>'+
    pair(control('applyEdit','Uygula','','',pending),control('cancel','Vazgeç'))
  }
  else if(t0)annot+=control('cancel','Seçimi temizle')
  if(o.items.length){
   annot+=box('show','İşaretleri göster')
   if(o.items.filter(e=>e.tool==='x'||e.tool==='y').length>1)
    annot+=panel('dimAlign','Ölçüleri hizala',field('dimStep','Ölçü aralığı (mm)',[5,30])+
     pair(control('dimTop','Üste'),control('dimBottom','Alta'))+
     pair(control('dimLeft','Sola'),control('dimRight','Sağa'))+
     '<small>Her görünüşte kısa ölçü içeride kalır. Üst ve alt yatay ölçüleri, sol ve sağ düşey ölçüleri düzenler.</small>')
   annot+='<div class="ed-items">'+o.items.map((v,i)=>`<div><span>${i+1} · ${esc(tools[v.tool])}</span>${control('edit-'+i,'Düzenle')+control('remove-'+i,'Kaldır','trash','edIcon')}</div>`).join('')+'</div>'
  }
  let titleBox=pickSel('blockStyle','Antet düzeni',{standard:'Standart',grid:'Özel tablo',none:'Antet yok'})+box('link','Model adıyla bağla')+(o.link?'':field('title','Parça / montaj'))+field('no','Resim no')+pair(field('by','Çizen'),field('mat','Malzeme'))

  if(o.blockStyle==='grid')titleBox+=`<label>Başlık=Değer · ayraç |<textarea name="blockText" rows="6" maxlength="900">${esc(o.blockText)}</textarea></label>`+
   '<small>En çok 4 satır. Her satırda 1–6 hücre. {ad}, {no}, {ölçek}, {pafta}, {çizen}, {malzeme}, {açı}, {sayfa} ve {özellik adı} güncel veriye bağlanır.</small>'+control('titleDefault','Örnek anteti geri yükle')
  const options={...tables}
  for(const [kind,flag] of [['bend',model().sheet],['cut',model().frame],['design',model().stock]])if(!flag&&o.table!==kind)delete options[kind]
  let tbl=pickSel('table','Tablo türü',options)
  if(o.table!=='none'){
   tbl+=pickSel('tabpos','Köşe',{tl:'Sol üst',tr:'Sağ üst',bl:'Sol alt',br:'Sağ alt'})
   tbl+=pair(field('tabX','Kaydır X (mm)',[-600,600]),field('tabY','Kaydır Y (mm)',[-600,600]))
   tbl+=field('breakAt','İlk bölümdeki satır · 0 tek tablo',[0,600,1])
   if(o.table==='bom'){
    tbl+=field('start','İlk kalem numarası',[1,999,1])+pair(box('sort','Ada göre'),box('separate','Gruplama yok'))
    if(model().groups?.length)tbl+=box('indent','Alt montajları ayır')
    tbl+=field('exclude','Hariç tutulan sıralar (1, 3, …)')
    const entries=bom({...o,sort:false,exclude:''}).filter(r=>!r.heading)
    const list=entries.map((r,i)=>{
     const user=o.codes.find(x=>r.ids.includes(x.id))
     return '<div class="edRowProp">'+input('code-'+i,r.index+' · '+esc(r.name),user?.no||0,[0,9999,1])+(o.cols.includes('desc')?input('desc-'+i,'Açıklama',user?.desc||''):'')+'</div>'
    }).join('')
    tbl+='<h3>Kalem numaraları</h3><small>Otomatik sıra için 0 girin.</small><div class="edBomProps">'+list+'</div>'
    tbl+='<h3>Model sütunları</h3><div class="edPair">'+Object.entries(extras).map(([k,title])=>check('col-'+k,title,o.cols.includes(k))).join('')+'</div>'
    tbl+=box('autoBalloon','Otomatik balon')
    if(o.autoBalloon){
     const vis=keys.filter(k=>!['flat','detail','section'].includes(k))
     if(vis.length){
      tbl+=pickSel('pinView','Balon görünüşü',Object.fromEntries(vis.map(k=>[k,names[k]])))+pickSel('pinSide','Balon konumu',{both:'İki yanda',left:'Sol',right:'Sağ'})
      tbl+=pair(field('pinGap','Yana (mm)',[6,160]),field('pinOffset','Aşağı (mm)',[-400,400]))+field('pinStep','Aralık (mm)',[10,50])+box('pinEach','Her örneğe balon')
      tbl+='<small>Üst üste gelen parçalarda kılavuz uçlarını kontrol edin.</small>'
     }else tbl+='<small>İzdüşüm veya patlatılmış görünüş seçin.</small>'
    }
   }
   if(o.table==='hole')tbl+=pickSel('holeOrder','Sıralama',{tree:'İşlem sırası',size:'Çap',pos:'Üstten alta'})+pair(field('zeroX','Sıfır X (mm)',[-1e6,1e6]),field('zeroY','Sıfır Y (mm)',[-1e6,1e6]))+box('tagHoles','Üst görünüşte numarala')+'<small>Üst düzlemdeki dairesel delikler ve doğrulanmış havşalar. Y pozitif yönü yukarı.</small>'
   if(o.table==='bend')tbl+='<small>Soldan uzaklık, yarıçap, pay ve düşüm mm cinsindendir.</small>'
   if(o.table==='cut')tbl+='<small>Profil şase tanımından alınır. Sonradan eklenen kesimler hariç.</small>'
   if(o.table==='weld')tbl+=box('weldLinked','Kaynak işaretlerine bağla')
   if(o.table==='general'||Object.hasOwn(manualTables,o.table)&&!(o.table==='weld'&&o.weldLinked)){
    const rows=manualRows(o),head=manualTables[o.table],ncol=head?.length||Math.max(1,...rows.map(r=>r.length))
    rowNo=limit(rowNo,0,Math.max(0,rows.length-1));colNo=limit(colNo,0,ncol-1)
    const nums=n=>Object.fromEntries(Array.from({length:n},(_,i)=>[i,i+1]))
    tbl+=`<label>${head?head.join(' | '):'İlk satır başlık · sütunları | ile ayırın'}<textarea name="content" rows="5" maxlength="2200">${esc(o.content)}</textarea></label>`
    tbl+=pair(select('rowNo','Satır',rowNo,nums(rows.length)),select('colNo','Sütun',colNo,nums(ncol)))
    const ops=(k,a,b)=>'<div class="ed-row">'+control(k+'+','Ekle')+control(k+'-', 'Sil')+control(k+'prev',a)+control(k+'next',b)+'</div>'
    tbl+='<small>Satır</small>'+ops('row','Yukarı','Aşağı')
    if(!head)tbl+='<small>Sütun</small>'+ops('col','Sola','Sağa')+box('merge','Başlık hücrelerini birleştir')+`<label>Birleştirilecek hücreler<input name="merges" type="text" maxlength="180" value="${esc(o.merges)}" placeholder="A2:B3 D2:F2"></label>`+
      '<small>Paftada hücre içerikleri birleşir. CSV ayrı kalır. Başlık 1. satırdır. Formüller ve birleşimler sabit adres kullanır. Sıralama sonrası kontrol edin.</small>'+
      '<small>=A2*(B2+1) · =TOPLA(C2:C4) · =ORTALAMA(A2;B3) · =MIN(C2:C5) · =MAX(A2;B2)</small>'
    tbl+=pair(control('ascending','Artan'),control('descending','Azalan'))
   }
   tbl+=control('csv','Tabloyu indir · CSV','out')
  }
  tbl+=pair(control('template','Şablon indir','','',o.table==='none'),control('load','Şablon aç'))

  q('[data-d=open-view]').disabled=!keys.length
  for(const action of ['smart','text'])q('[data-d='+action+']').setAttribute('aria-pressed',String(t0===action))
  opts.innerHTML=panel('sheet','Pafta',pageBox,true)+(keys.length?panel('view','Görünüş düzenle',viewBox):'')+panel('annot','Ölçü ve işaretler',annot)+panel('style','Çizgiler ve çerçeve',style)+panel('table','Tablolar',tbl)+panel('title','Antet',titleBox)+control('update','İzdüşümleri yenile')
  for(const [section,open] of prior){const node=opts.querySelector(`[data-section="${section}"]`);if(node)node.open=open}
  opts.scrollTop=scroll
 }

 function showPanel(visible){
  opts.hidden=!visible
  dialog.classList.toggle('ed-wide',!visible)
  q('[data-d=panel]').setAttribute('aria-pressed',String(visible))
 }
 function showSection(id){
  const section=opts.querySelector('[data-section="'+id+'"]')
  if(!section)return
  showPanel(true)
  section.open=true
  section.scrollIntoView({block:'start'})
 }
 function quickTool(kind){
  const chooser=opts.querySelector('[name=tool]')
  chooser.value=tool.tool===kind?'':kind
  change({target:chooser})
  showSection('annot')
  if(tool.tool==='text')opts.querySelector('[name=note]')?.select()
  else preview.focus({preventScroll:true})
 }

 function size(){
  if(!current)return
  const {w,h}=current.p,ratio=Math.max(.05,Math.min((preview.clientWidth-30)/w,(preview.clientHeight-30)/h))*zoom
  page.style.width=w*ratio+'px';page.style.height=h*ratio+'px'
 }
 function zoomAt(next,e){
  if(!current)return
  const frame=preview.getBoundingClientRect(),before=page.getBoundingClientRect()
  const x=e?.clientX??frame.left+preview.clientWidth/2,y=e?.clientY??frame.top+preview.clientHeight/2
  const u=(x-before.left)/before.width,v=(y-before.top)/before.height
  zoom=limit(next,.3,8)
  q('.edZoom span').textContent=Math.round(zoom*100)+'%'
  size()
  const after=page.getBoundingClientRect()
  preview.scrollLeft+=after.left+u*after.width-x
  preview.scrollTop+=after.top+v*after.height-y
 }
 preview.addEventListener('wheel',e=>{
  if(!e.deltaY||!current)return
  e.preventDefault()
  zoomAt(zoom*(e.deltaY<0?1.12:1/1.12),e)
 },{passive:false})
 let pan=null
 preview.addEventListener('pointerdown',e=>{
  if(e.button!==1)return
  e.preventDefault()
  preview.setPointerCapture(e.pointerId)
  pan={id:e.pointerId,x:e.clientX+preview.scrollLeft,y:e.clientY+preview.scrollTop}
  preview.classList.add('ed-panning')
 })
 preview.addEventListener('pointermove',e=>{
  if(pan?.id!==e.pointerId)return
  preview.scrollLeft=pan.x-e.clientX;preview.scrollTop=pan.y-e.clientY
 })
 preview.addEventListener('lostpointercapture',e=>{
  if(pan?.id!==e.pointerId)return
  pan=null;preview.classList.remove('ed-panning')
 })
 function hint(){
  if(editing>=0&&pick.points.length>=required(pick.tool))return 'İşaret '+(editing+1)+' · Yeni konumu seçin veya Uygula'
  if(!pick.tool)return ''
  if(poly(pick.tool))return pick.tail?(1+pick.knots.length)+' nokta · Tıklayarak devam edin. Enter ile bitirin.':'İlk noktayı seçin'
  if(pick.tool==='radius'&&!pick.points.length)return 'Daire merkezini veya yayın mavi orta noktasını seçin.'
  if(pick.tool==='bent'&&pick.tail&&!pick.elbow)return 'Kırılma noktasını seçin'
  if(pick.tool==='arc'&&!pick.points.length)return 'Yayın mavi orta noktasını seçin'
  if(['cloud','fill','hatch'].includes(pick.tool))return pick.tail?'Karşı köşeyi seçin':'İlk köşeyi seçin'
  if(pick.tool==='linear')return pick.tail?'Son not konumu':'İlk not konumu'
  if(pick.tool==='polar')return pick.tail?'İlk not konumu':'Dizi merkezi'
  const count=required(pick.tool)
  if(pick.points.length<count){
   if(isCircle(pick.tool))return 'Dairenin mavi işaretini seçin'
   if(pick.tool==='angle')return ['İlk kolu seçin','Köşeyi seçin','İkinci kolu seçin'][pick.points.length]
   return pick.points.length?'İkinci noktayı seçin':'İlk noktayı seçin'
  }
  return leader(pick.tool)&&!pick.tail?'Kılavuzun ucunu seçin':'Paftada konumu seçin'
 }
 async function projectSheet(o,index,total){
  const parameters=request(o),k=JSON.stringify(parameters)
  if(o.layout!=='blank'&&!cache.has(k)){
   if(cache.size>=20)cache.delete(cache.keys().next().value)
   const m=model()
   const proj=parameters.kind==='flat'?api('sheet-flat',{model:m}).then(r=>flatView(m.sheet,r)):api('drawing',{model:m,options:parameters})
   cache.set(k,proj.catch(err=>{cache.delete(k);throw err}))
  }
  const views=o.layout==='blank'?{}:selectedViews(await cache.get(k),o)
  if(!dialog.open)return
  let frameRows
  if(o.table==='cut'&&model().frame){
   if(!cache.has('cut'))cache.set('cut',api('framebuilder',{frame:model().frame}).catch(e=>{cache.delete('cut');throw e}))
   const data=await cache.get('cut')
   frameRows=data.groups.map(g=>{
    const v=data.items[g[0]-1]
    return [g.join(', '),v.section,mm(v.length),mm(v.a),mm(v.b),g.length]
   })
  }
  const projection=plan(views,o)
  // Only write to the active drawing after the caller's version check. Print
  // uses a private snapshot and may process pages that were never opened.
  const revision=refreshHoles30(o,views,projection)
  if(revision)o={...o,...revision}
  const meta=o.link&&project.metadata||{}
  if(o.link){
   const props=Documents.effective()
   o={...o,no:o.no||props['Parça kodu']||'',by:o.by||props['Hazırlayan']||'',mat:o.mat||props['Malzeme']||''}
  }
  return {views,o:{...o,frameRows,mat:o.mat||project.material?.name||'',no:o.no||meta.number||'',by:o.by||meta.author||'',index:index+1,total},p:projection,revision}
 }
 function checkPanel32(issues){
  const el=q('.ed-check32'),list=[...new Set(issues||[])]
  el.dataset.warn=list.length?'yes':'no'
  el.querySelector('summary').textContent=!issues?'Kontrol ediliyor…':list.length?'Pafta · '+list.length+' uyarı':'Pafta kontrolü ✓'
  el.querySelector('div').innerHTML=!issues?'İzdüşümler hesaplanıyor…':list.length?
   list.map(x=>{
    const i=repairIndex42(x)
    return '<p>'+esc(x)+(i>=0?' '+control('relink-'+i,'Yeniden bağla'):'')+'</p>'
   }).join(''):'Ölçü eşleşmesi ve yerleşim kontrollerinde uyarı yok. Genel ölçüleri ve toleransları ayrıca incele.'
 }
 async function draw(){
  const task=++version
  current=null
  checkPanel32(null)
  q('[data-d=undo]').disabled=!back.length
  q('[data-d=redo]').disabled=!forward.length
  q('[data-d=svg]').disabled=true
  page.textContent='İzdüşümler hazırlanıyor…'
  try{
   const result=await projectSheet(active(),book.active,book.sheets.length)
   if(task!==version||!dialog.open)return
   current=result
   const {views,o,p}=result
   if(result.revision){
    Object.assign(active(),result.revision)
    editing=-1;reset();sidebar()
   }
   page.dataset.active=!!pick.tool
   page.innerHTML=render(views,p,o,pick)
   size()
   const summary=[o.name,o.sheet+(o.portrait?' dikey':' yatay'),label(p.s)]
   if(result.revision)summary.push('Delik ölçüleri modelden yenilendi')
   if(views.section)summary.push('Kesit alanı '+mm(views.section.area)+' mm²')
   if(o.items.length)summary.push(o.items.length+' işaret')
   if(o.table==='hole'&&!holeList().length)p.issues.push('Uygun delik yok')
   checkPanel32(p.issues)
   info([hint(),...new Set(p.issues),...summary].filter(Boolean).join('   ·   '),p.issues.length)
   q('[data-d=svg]').disabled=false
  }catch(e){
   if(task!==version)return
   checkPanel32([errorText(e)]);page.textContent='Görünüş oluşturulamadı';info(errorText(e),true)
  }
 }
 function stash(){
  if(back.length>=35)back.shift()
  back.push(JSON.stringify(book));forward.length=0
 }
 function refresh(){
  if(editing>=0){editing=-1;tool.tool=''}
  reset();sidebar();draw()
 }
 function change(e){
  const el=e.target,k=el.name,o=active()
  if(!k)return
  if(!el.checkValidity()){el.reportValidity();return}
  const value=el.type==='checkbox'?el.checked:el.type==='number'||['scale','factor'].includes(k)?+el.value:k==='portrait'?el.value==='true':el.value
  if(k==='key'){key=value;sidebar();return}
  if(k==='content'&&value&&(value.split('\n').filter(Boolean).length>45||value.split('\n').some(r=>r.split('|').length>(manualTables[o.table]?.length||6)))){
   el.value=o.content;return info('En çok 45 satır ve '+(manualTables[o.table]?.length||6)+' sütun kullanılabilir. Önceki tablo korundu.',true)
  }
  if(k==='blockText'&&(!value.trim()||titleRows({...o,blockText:value}).length>4||titleRows({...o,blockText:value}).some(r=>r.length>6))){
   el.value=o.blockText;return info('Antet en az 1, en çok 4 satır olmalı. Her satırda en çok 6 hücre kullanın.',true)
  }
  if(k==='alignTo'){alignTo=value;return}
  if(k==='rowNo'||k==='colNo'){if(k==='rowNo')rowNo=+value;else colNo=+value;return}
  const [kind,sub]=k.split('-')
  const toggle=(a,id)=>value?[...new Set([...a,id])]:a.filter(v=>v!==id)
  if(kind==='offset'){
   const id=model().components[+sub].id
   let d=o.displacements.find(row=>row.id===id)
   stash()
   if(!d){
    const live=new Set(model().components.map(c=>c.id))
    o.displacements=o.displacements.filter(row=>live.has(row.id))
    d={id,offset:[0,0,0]};o.displacements.push(d)
   }
   d.offset[+k.split('-')[2]]=value
   draw();return
  }
  if(kind==='stack'){
   const row=bom(o).filter(r=>!r.heading)[+sub]
   if(row)tool.stack=value?[...tool.stack,row.ids[0]]:tool.stack.filter(id=>!row.ids.includes(id))
   return
  }
  if(['scope','omit','col','code','desc'].includes(kind)){
   stash()
   if(kind==='scope')o.scope=toggle(o.scope,model().components[+sub].id)
   if(kind==='omit')o.hideParts[key]=toggle(o.hideParts[key]||[],model().components[+sub].id)
   if(kind==='col')o.cols=toggle(o.cols,sub)
   if(['code','desc'].includes(kind)){
    const row=bom({...o,sort:false,exclude:''}).filter(r=>!r.heading)[+sub]
    let code=o.codes.find(c=>row.ids.includes(c.id))
    if(!code){code={id:row.ids[0],no:0,desc:''};o.codes.push(code)}
    code[kind==='code'?'no':'desc']=value
   }
   if(kind!=='desc')sidebar()
   draw();return
  }
  if(Object.hasOwn(tool,k)){
   tool[k]=value
   if(k==='tool'){
    editing=-1
    const defaults={multiLeader:'Not',bent:'Not',target:'Ø5|A1',thread:'M6',linear:'N{i}',polar:'N{i}',gdt:'⊥ | 0,1 | A',datum:'A',revision:'A',finish:'Ra 3,2',weld:'a 3',leader:'Not',text:'{ad}'}
    tool.note=defaults[value]||''
    tool.tol='none'
    reset()
   }
   if(k==='tol'&&value==='fit'&&!tool.note)tool.note='H7'
   if(k==='tool'||k==='tol')sidebar()
   draw();return
  }
  const [w,h]=sheetSize(o)
  stash()
  if(Object.hasOwn(defaults(),k)){
   if(!o.transforms[key])o.transforms[key]=defaults()
   o.transforms[key][k]=value
  }else if(Object.hasOwn(o,k))o[k]=value
  if(k==='customExplode'&&value&&!o.displacements.length){
   o.displacements=model().components.map((c,i)=>({id:c.id,offset:['x','y','z'].map(axis=>axis===o.axis?limit(i*o.spacing,-1e5,1e5):0)}))
  }
  if(k==='sheet'||k==='portrait'){
   const [nw,nh]=sheetSize(o)
   for(const item of o.items)for(const pt of [item.xy,item.tail,item.elbow,...(item.knots||[])])if(pt){
    pt[0]=n(pt[0]*nw/w)
    pt[1]=n(pt[1]*titleY(nh,o)/titleY(h,o))
   }
   reset()
  }
  if(['layout','view','axis','position','az','el','spacing'].includes(k))reset()
  if(['layout','view'].includes(k)){
   const visible=o.layout==='four'?['iso','top','front','right']:o.layout==='three'?['front','top','right']:o.layout==='single'?[o.view]:[o.layout]
   if(!visible.includes(o.pinView))o.pinView=visible[0]
  }
  if(el.tagName==='SELECT'||['locked','link','magnetic','weldLinked','customExplode','cropRect','grid','autoBalloon','separate','indent','exclude','content','sort','start'].includes(k))sidebar()
  if(k==='name')q('.ed-strip .edSelected').textContent=(book.active+1)+' · '+o.name
  draw()
 }
 opts.addEventListener('change',change)
 page.addEventListener('click',e=>{
  const t=tool.tool
  if(!current)return
  if(!t){
   const mark=e.target.closest('[data-mark]')
   if(mark)return editItem(+mark.dataset.mark)
   const hit=e.target.closest('[data-view]')
   if(hit){key=hit.dataset.view;sidebar();showSection('view')}
   return
  }
  const {views,p}=current
  if(pick.points.length<required(t)){
   const marker=e.target.closest('[data-ref]')
   if(!marker)return info(hint(),true)
   const k=marker.dataset.ref
   if(pick.view&&pick.view!==k)return info('Aynı görünüşte bir referans seçin.',true)
   const pt=refs(views[k],t)[+marker.dataset.idx]
   if(pick.points.some(a=>samePoint(a,pt)))return info('Farklı bir nokta seçin.',true)
   if(pick.points.length&&['x','y','ox','oy'].includes(t)){
    const i=t.endsWith('x')?0:1,map=p.cells[k].point
    if(Math.abs(map(pt)[i]-map(pick.points[0])[i])<1e-6)return info('Ölçü sıfır. Farklı bir nokta seçin.',true)
   }
   pick.view=k;pick.points.push(pt)
   if(editing>=0)sidebar()
   else if(t==='centerline'&&pick.points.length===2)return place(p.cells[k].point(pt).map(n))
   draw();return
  }
  const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(q('.ed-page svg').getScreenCTM().inverse())
  const xy=[n(point.x),n(point.y)]
  if(leader(t)&&!pick.tail){pick.tail=xy;draw();return}
  if(poly(t)&&editing<0){
   if(pick.knots.length>=31)return info('En fazla 32 nokta. Bitir ile tamamlayın.',true)
   if(length(xy,pick.knots.at(-1)||pick.tail)<.01)return info('Farklı bir nokta seçin.',true)
   pick.knots.push(xy);draw();return
  }
  if(t==='bent'&&!pick.elbow){pick.elbow=xy;draw();return}
  place(xy)
 })

 function alignDims(cmd){
  if(!current)return
  const horizontal=['dimTop','dimBottom'].includes(cmd),side=['dimTop','dimLeft'].includes(cmd)?-1:1
  const a=horizontal?0:1,b=1-a,changes=[]
  for(const [key,c] of Object.entries(current.p.cells)){
   if(c.hide)continue
   const span=e=>Math.abs(c.point(e.points[1])[a]-c.point(e.points[0])[a])
   const visible=active().items.filter(e=>e.view===key&&e.tool===(horizontal?'x':'y')).sort((x,y)=>span(x)-span(y))
   const origin=horizontal?(side>0?c.ey:c.dy):(side>0?c.ex:c.dx)
   let level=0,edge=-Infinity
   for(const e of visible){
    const lo=Math.min(...e.points.map(pt=>c.point(pt)[a])),hi=lo+span(e)
    if(lo<edge-1e-6){level++;edge=-Infinity}
    edge=Math.max(edge,hi)
    const at=origin+side*(8+level*active().dimStep)
    if(at<active().margin+3||at>(horizontal?titleY(current.p.h,active())-4:current.p.w-active().margin-3))return info('Ölçüler sığmıyor. Aralığı veya görünüş ölçeğini küçültün.',true)
    changes.push([e,at])
   }
  }
  if(!changes.length)return info('Bu yönde ölçü yok.',true)
  stash()
  for(const [e,at] of changes)e.xy[b]=at
  refresh()
 }
 function editGrid(cmd){
  const o=active(),rows=manualRows(o),general=o.table==='general'
  let ncol=Math.max(1,...rows.map(r=>r.length))
  for(const r of rows)while(r.length<ncol)r.push('')
  function swap(a,i,d){
   if(i+d<0||i+d>=a.length)return i
   ;[a[i],a[i+d]]=[a[i+d],a[i]]
   return i+d
  }
  if(cmd==='ascending'||cmd==='descending'){
   const head=general&&rows.length?rows.shift():null
   const collator=new Intl.Collator('tr',{numeric:true})
   rows.sort((a,b)=>{
    const x=a[colNo]||'',y=b[colNo]||''
    const numeric=s=>/^[+-]?\d+([,.]\d+)?$/.test(s.trim())
    const order=numeric(x)&&numeric(y)?Number(x.replace(',','.'))-Number(y.replace(',','.')):collator.compare(x,y)
    return (cmd==='ascending'?1:-1)*order
   })
   if(head)rows.unshift(head)
  }else if(cmd==='row+'){
   if(rows.length>=45)return info('En çok 45 satır.',true)
   rowNo=rows.length?rowNo+1:0
   rows.splice(rowNo,0,['Yeni satır',...Array(ncol-1).fill('')])
  }else if(cmd==='row-')rows.splice(rowNo,1)
  else if(cmd==='rowprev'||cmd==='rownext')rowNo=swap(rows,rowNo,cmd==='rowprev'?-1:1)
  else{
   if(!rows.length)return info('Önce bir satır ekleyin.',true)
   if(cmd==='col+'&&ncol>=6)return info('En çok 6 sütun.',true)
   if(cmd==='col-'&&ncol<2)return info('Bir sütun kalmalı.',true)
   let newCol=colNo
   for(const [i,r] of rows.entries()){
    if(cmd==='col+'){r.splice(colNo+1,0,i?'':'Yeni');newCol=colNo+1}
    else if(cmd==='col-')r.splice(colNo,1)
    else newCol=swap(r,colNo,cmd==='colprev'?-1:1)
   }
   colNo=newCol
  }
  const content=rows.map(r=>r.join('|')).join('\n')
  if(content.length>2200)return info('Tablo 2200 karakteri aşıyor.',true)
  stash();o.content=content;refresh()
 }
 function sheetTemplate(o){
  const keys='layout view sheet portrait projection scale hidden tangent axes dims names grid margin bottomMargin frameWidth zonesX zonesY reverseX reverseY blockStyle blockText axis position az el spacing detailX detailY radius cropRect cropW cropH transforms'.split(' ')
  return Object.fromEntries(keys.map(k=>[k,o[k]]))
 }
 function loadTemplate(sheet=false){
  const file=document.createElement('input')
  file.type='file';file.accept='.json'
  file.onchange=async()=>{
   try{
    const f=file.files[0]
    if(!f)return
    if(f.size>65536)throw Error('Şablon en fazla 64 kB olabilir.')
    const data=JSON.parse((await f.text()).replace(/^\uFEFF/,''))
    if(sheet){
     if(data?.format!=='EksenPafta1'||!Object.hasOwn(presets,data.options?.layout))throw Error('Geçerli bir Eksen pafta şablonu seçin.')
     if(!dialog.open)return
     if(book.sheets.length>=16)throw Error('En fazla 16 pafta eklenebilir.')
     const norm=normalize({sheets:[data.options]}).sheets[0]
     if(norm.layout==='flat'&&!model().sheet||norm.layout==='explode'&&!model().components)throw Error('Şablon sac veya montaj belgesi gerektiriyor.')
     const added={...blank(),...sheetTemplate(norm),name:'Pafta '+(book.sheets.length+1)}
     stash();book.sheets.splice(++book.active,0,added);refresh();return
    }
    if(data?.format!=='EksenTablo1'||!Object.hasOwn(tables,data.options?.table))throw Error('Geçerli bir Eksen tablo şablonu seçin.')
    const norm=normalize({sheets:[data.options]}).sheets[0]
    if(!dialog.open)return
    stash();Object.assign(active(),templateData(norm));refresh()
   }catch(e){info(errorText(e),true)}
  }
  file.click()
 }
 function templateData(o){
  return Object.fromEntries('table tabpos tabX tabY breakAt merge merges weldLinked content cols sort separate start indent pinView pinStep pinSide pinGap pinEach pinOffset autoBalloon tagHoles holeOrder'.split(' ').map(k=>[k,o[k]]))
 }
 function holePositions(){return addAuto30('position')}
 function placeDimensions(){return addAuto30('callout')}
 function topKey30(v){
  return JSON.stringify([v.bounds,holeList(),v.centers.map(a=>a.map(n))])
 }
 function addAuto30(kind){
  const o=active()
  const items=kind==='position'?positions30(current,o,info):labels30(current,o,info)
  if(!items?.length)return
  stash();o.items.push(...items);o.top30=topKey30(current.views.top);o.show=true;refresh()
 }
 function refreshHoles30(o,views,p){
  // A group is bound to the set of projected holes, never to the nearest
  // surviving edge. This also handles changed multiplicities and split groups.
  const own=e=>e.auto30&&e.view==='top'
  if(!views.top||!p.cells.top||p.cells.top.hide||!o.items.some(own))return
  const key=topKey30(views.top)
  if(key===o.top30)return
  const generated=o.items.filter(own)
  const kept=o.items.filter(e=>!own(e))
  const draft={...o,items:kept.slice()},ctx={views,p}
  const issue=(msg,error)=>{if(error)p.issues.push(msg)}
  for(const kind of ['hole','position']){
   if(!generated.some(e=>kind==='hole'?e.tool==='hole':e.tool!=='hole'))continue
   const rows=kind==='hole'?labels30(ctx,draft,issue):positions30(ctx,draft,issue)
   if(!rows?.length){
    p.issues.push('Delik ölçüleri yenilenemedi. Üst görünüşü ve delikleri kontrol et.')
    return
   }
   draft.items.push(...rows)
  }
  return {items:draft.items,top30:key}
 }
 function positions30(current,o,info){
  if(!current?.views.top||current.p.cells.top.hide)return void info('Üst görünüşü açın.',true)
  const {p,views}=current,v=views.top,c=p.cells.top,items=[]
  if(c.degree)return void info('Üst görünüş açısını önce sıfırlayın.',true)
  const centers=holeList().map(h=>v.anchors.find(pt=>samePoint(pt,h.slice(0,2))&&v.centers.some(a=>samePoint(a,h.slice(0,3))))).filter(Boolean)
  if(!centers.length)return void info('Üst görünüşte uygun delik merkezi yok.',true)
  for(const axis of [0,1]){
   const kind=axis?'y':'x',base=axis?v.bounds[3]:v.bounds[0]
   const start=v.anchors.filter(pt=>Math.abs(pt[axis]-base)<1e-5).sort((a,b)=>axis?a[0]-b[0]:b[1]-a[1])[0]
   if(!start)return void info('Dış sınıra bağlı ölçü başlangıcı bulunamadı. Merkezleri elle ölçün.',true)
   const side=axis?-1:1,origin=axis?c.dx:c.ey
   const used=o.dims&&(!p.multi?!axis:o.projection===(axis?'3':'1'))?1:0
   const seen=new Set()
   let level=used
   for(const pt of [...centers].sort((a,b)=>Math.abs(a[axis]-base)-Math.abs(b[axis]-base))){
    const distance=n(Math.abs(pt[axis]-base))
    if(distance<.00001||seen.has(distance))continue
    seen.add(distance)
    const duplicate=o.items.some(e=>e.view==='top'&&e.tool===kind&&e.points.some(p=>Math.abs(p[axis]-base)<1e-5)&&e.points.some(p=>Math.abs(p[axis]-pt[axis])<1e-5))
    if(duplicate)continue
    const pos=origin+side*(8+level++*o.dimStep)
    if(pos<o.margin+3||pos>titleY(p.h,o)-3&&!axis)return void info('Merkez ölçüleri taşacak. Daha küçük görünüş ölçeği veya daha büyük pafta seçin.',true)
    const xy=c.point(pt)
    xy[1-axis]=pos
    items.push(annotation({auto30:true,tool:kind,view:'top',points:[start,pt],xy:xy.map(n)}))
   }
  }
  if(!items.length)return void info('Delik konumları zaten ölçüldü.')
  if(items.length+o.items.length>150)return void info('Bir paftada en çok 150 işaret olabilir.',true)
  return items
 }
 function labels30(current,o,info){
  if(!current?.views.top||current.p.cells.top.hide)return void info('Üst görünüşü açın.',true)
  const {p,views}=current,v=views.top,c=p.cells.top,entries=[]
  const seen=new Set()
  for(const [x,y,d,h,spec] of holeList()){
   const target=v.centers.find(a=>samePoint(a,[x,y,d])),sig=n(d)+'/'+h+'/'+(spec||'')
   if(!target||seen.has(sig))continue
   seen.add(sig)
   entries.push({target,p:c.point(target)})
  }
  if(!entries.length)return void info('Üst görünüşte uygun dairesel delik yok.',true)
  const items=entries.sort((a,b)=>a.p[1]-b.p[1]).map(({target,p:pt},i)=>{
   const left=pt[0]<c.cx,dy=i-(entries.length-1)/2
   const xy=[left?Math.max(c.dx-9,o.margin+59):Math.min(c.ex+9,p.w-o.margin-59),limit(c.cy+dy*9,o.margin+5,titleY(p.h,o)-6)]
   return annotation({auto30:true,tool:'hole',view:'top',points:[target],xy})
  }).filter(a=>!o.items.some(e=>e.tool==='hole'&&e.view==='top'&&samePoint(e.points[0],a.points[0])))
  if(!items.length)return void info('Delik çağrıları zaten eklendi.')
  if(items.length+o.items.length>150)return void info('Bir paftada en çok 150 işaret olabilir.',true)
  return items
 }
 function editItem(i){editReferences42(i,false)}
 function editReferences42(i,relink){
  const e=active().items[i]
  if(!e)return
  editing=i
  const fallback={weldKind:'fillet',method:'manual',bead:0,allAround:false,otherSide:false,count:4,spacingMark:3,incline:45,tone:25,process:'cut'}
  for(const key of Object.keys(tool))tool[key]=clone(e[key]??fallback[key]??[])
  reset();pick={tool:e.tool,knots:clone(e.knots||[]),points:clone(e.points),view:e.view,tail:e.tail,elbow:e.elbow}
  if(relink&&required(e.tool)){
   pick.points=[]
   // The previous view may no longer exist after a layout change.
   pick.view=''
   q('.ed-check32').open=false
  }
  sidebar();draw()
  showSection('annot')
  q('[data-d=applyEdit]').scrollIntoView({block:'nearest'})
 }
 function place(xy){
  const t=tool.tool
  if(pick.points.length<required(t))return info(hint(),true)
  if((['text','leader','multiLeader','bent','datum','gdt','revision','thread','polar','linear','target'].includes(t)||tool.tol==='fit')&&!tool.note.trim())return info('Metin alanını doldurun.',true)
  if(t==='balloon'&&!tool.id)return info('Listeden bir parça seçin.',true)
  if(t==='stack'&&!tool.stack.length)return info('En az bir parça seçin.',true)
  if(['pair','limits'].includes(tool.tol)&&tool.up<tool.low)return info('Üst sapma alt sapmadan küçük olamaz.',true)
  if(editing<0&&active().items.length>=150)return info('Bir paftaya en fazla 150 işaret eklenebilir.',true)
  const entry=annotation({...tool,...pick,xy,knots:poly(t)&&editing<0?pick.knots.slice(0,-1):pick.knots})
  if(entry&&['polyHatch','polyFill'].includes(t)){
   const pts=[entry.tail,...entry.knots,entry.xy]
   const area=pts.reduce((s,p,i)=>{const q=pts[(i+1)%pts.length];return s+p[0]*q[1]-p[1]*q[0]},0)
   if(Math.abs(area)<1e-4)return info('Sıfır alan. Köşeleri kontrol edin.',true)
  }
  if(!entry)return
  const series=['chain','baseline'].includes(t)
  if(t==='smart'||series){
   const pts=entry.points.map(current.p.cells[entry.view].point),[a,b]=pts
   const dx=Math.abs(b[0]-a[0]),dy=Math.abs(b[1]-a[1])
   const outside=i=>(xy[i]-a[i])*(xy[i]-b[i])>0
   entry.tool=dx<1e-6?'y':dy<1e-6?'x':outside(1)&&!outside(0)?'x':outside(0)&&!outside(1)?'y':'aligned'
  }
  stash()
  if(editing>=0){active().items[editing]=entry;editing=-1;tool.tool=''}
  else active().items.push(entry)
  active().show=true
  if(series){pick.points=[pick.points[t==='chain'?1:0]];sidebar();draw()}
  else refresh()
 }

 function flushField(){
  const field=document.activeElement
  if(!opts.contains(field))return
  field.blur()
 }
 function commit(addDefault=false){
  flushField()
  const serial=JSON.stringify(book)
  if(saved===serial&&(!addDefault||source.drawings))return true
  if(project!==source){
   info('Kaynak belge değişti. Paftalar başka bir projeye aktarılamadı.',true)
   return false
  }
  const updated=normalize(book)
  historyBack.push(clone(source))
  if(historyBack.length>60)historyBack.shift()
  historyNext=[]
  source.drawings=updated
  saved=serial
  dirty=true;nameBar();syncDesktop()
  return true
 }
 function pending(e){
  flushField()
  if(saved!==JSON.stringify(book)){e.preventDefault();e.returnValue=''}
 }
 function cleanup(){
  version++
  observer.disconnect()
  window.removeEventListener('beforeunload',pending)
  dialog.remove()
  if(workspace===leave)workspace=null
 }
 function leave(){
  if(!commit())return false
  dialog.close()
  cleanup()
  window.Workspace26?.sync?.()
  return true
 }
 async function print(){
  const snapshot=clone(book.sheets),container=document.createElement('div'),style=document.createElement('style')
  const warnings=[]
  container.className='ed-print'
  for(const [i,sheet] of snapshot.entries()){
   info(`Paftalar hazırlanıyor   ·   ${i+1} / ${snapshot.length}`)
   const result=await projectSheet(sheet,i,snapshot.length)
   if(!dialog.open)return
   const {views,p,o}=result
   const block=document.createElement('div')
   style.textContent+=`@page eksen${i}{size:${p.w}mm ${p.h}mm;margin:0}`
   block.style.page='eksen'+i
   block.style.breakAfter=i+1<snapshot.length?'page':'auto'
   block.innerHTML=render(views,p,o)
   if(blocked42(p.issues)){
    book.active=i;refresh()
    q('.ed-check32').open=true
    return
   }
   if(p.issues.length)warnings.push((i+1)+'. pafta · '+[...new Set(p.issues)].join(' · '))
   container.append(block)
  }
  if(!dialog.open)return
  if(warnings.length&&!window.confirm('Baskı öncesi kontrol\\n'+warnings.join('\\n')+'\\nUyarılara rağmen yazdırılsın mı?')){
   q('.ed-check32').open=true
   return
  }
  const clear=()=>{
   document.body.classList.remove('ek-draw-print')
   container.remove();style.remove()
   window.removeEventListener('afterprint',clear)
  }
  window.addEventListener('afterprint',clear)
  dialog.addEventListener('close',clear,{once:true})
  document.body.append(container);document.head.append(style)
  document.body.classList.add('ek-draw-print')
  try{window.print();info('Yazdırırken gerçek boyutu veya %100 ölçeği seçin.')}catch(e){clear();throw e}
 }
 const act=async a=>{
  const o=active(),s=book.sheets,i=book.active
  switch(a){
   case 'close':return leave()
   case 'source':if(leave())return window.Workspace26?.choose('drawing',true);return
   case 'panel':return showPanel(opts.hidden)
   case 'smart':case 'text':return quickTool(a)
   case 'in':case 'out':case 'fit':return zoomAt(a==='fit'?1:zoom*(a==='in'?1.3:1/1.3))
   case 'save':
    if(commit(true))info('Paftalar projeye eklendi. Proje dosyasını kaydetmek için Ctrl+S kullanın.')
    return
   case 'file':
    if(commit(true)){
     await command('save')
     if(!dirty)info('Paftalar proje dosyasına eklendi.')
    }
    return
   case 'cancel':refresh();return
   case 'backPath':if(!pick.knots.pop())pick.tail=null;draw();return
   case 'finishPath':{
    if(!poly(tool.tool)||editing>=0)return
    if(!pick.tail||pick.knots.length<2)return info('En az üç nokta seçin.',true)
    place(pick.knots.at(-1));return
   }
   case 'applyEdit':if(editing>=0)place(o.items[editing].xy);return
   case 'dimTop':case 'dimBottom':case 'dimLeft':case 'dimRight':alignDims(a);return
   case 'modelDims':placeDimensions();return
   case 'holePositions':holePositions();return
   case 'titleDefault':stash();o.blockText=titleDefault;break
   case 'sheetOut':download(new Blob([JSON.stringify({format:'EksenPafta1',options:sheetTemplate(o)},null,2)],{type:'application/json'}),'-pafta.json');return
   case 'sheetIn':loadTemplate(true);return
   case 'template':download(new Blob([JSON.stringify({format:'EksenTablo1',options:templateData(o)},null,2)],{type:'application/json'}),'-tablo.json');return
   case 'load':loadTemplate();return
   case 'ascending':case 'descending':case 'row+':case 'row-':case 'rowprev':case 'rownext':case 'col+':case 'col-':case 'colprev':case 'colnext':editGrid(a);return
   case 'update':cache.clear();draw();return
   case 'undo':case 'redo':{
    const [src,dst]=a==='undo'?[back,forward]:[forward,back]
    if(!src.length)return
    dst.push(JSON.stringify(book));book=JSON.parse(src.pop());break
   }
   case 'svg':
    if(current&&blocked42(current.p.issues)){
     q('.ed-check32').open=true
     return info('SVG için pafta kontrolündeki ölçü ve tablo hatalarını düzeltin.',true)
    }
    if(current)download(new Blob([render(current.views,current.p,current.o)],{type:'image/svg+xml;charset=utf-8'}),'-pafta-'+(i+1)+'.svg')
    return
   case 'csv':{
    const cell=value=>{
     let s=String(value)
     if(typeof value==='string'&&/^\s*[=@+\-]/.test(s)&&!/^-?\d+(,\d+)?$/.test(s))s="'"+s
     return '"'+s.replaceAll('"','""')+'"'
    }
    const csv=tabulate(current?.o||o).map(row=>row.map(cell).join(';')).join('\r\n')
    if(csv)download(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}),'-tablo-'+(i+1)+'.csv')
    else info('Tabloya bir satır ekleyin.',true)
    return
   }
   case 'print':{
    const b=q('[data-d=print]');b.disabled=true
    try{await print()}finally{b.disabled=false}
    return
   }
   case 'new':case 'copy':{
    if(s.length>=16)return
    stash()
    const added=a==='new'?blank():clone(o)
    added.name='Pafta '+(s.length+1)
    s.splice(i+1,0,added);book.active=i+1
    break
   }
   case 'prev':case 'next':{
    const j=i+(a==='prev'?-1:1)
    if(!s[j])return
    stash();s.splice(i,1);s.splice(j,0,o);book.active=j;break
   }
   case 'delete':
    if(s.length<=1)return
    stash();s.splice(i,1);book.active=Math.min(i,s.length-1);break
   case 'align':
    stash();o.transforms[key]={...(o.transforms[key]||defaults()),dx:0,dy:0,degree:0,factor:0};break
   default:
    if(a.startsWith('open-'))return showSection(a.slice(5))
    if(a.startsWith('match-')){
     const source=current?.p.cells[key],target=current?.p.cells[alignTo],prop=a.slice(6)
     if(!source||!target||source.locked||target.hide||source.hide)return info('İki görünür görünüş seçin ve konum kilidini açın.',true)
     const t={...(o.transforms[key]||defaults())},axis=prop.endsWith('x')?'dx':'dy'
     t[axis]=n(t[axis]+target[prop]-source[prop])
     if(Math.abs(t[axis])>1000)return info('Görünüş kaydırma sınırı 1000 mm.',true)
     stash();o.transforms[key]=t;refresh();return
    }
    if(a.startsWith('relink-'))return editReferences42(+a.slice(7),true)
    if(a.startsWith('edit-'))return editItem(+a.slice(5))
    if(a.startsWith('remove-')){stash();o.items.splice(+a.slice(7),1)}
    else if(a.startsWith('select-'))book.active=+a.slice(7)
    else return
  }
  refresh()
 }
 dialog.addEventListener('click',e=>{
  const tab=e.target.closest('[data-space26]')
  if(tab){
   e.stopPropagation()
   const target=tab.dataset.space26
   if(['part','assembly','slice'].includes(target)&&leave())window.Workspace26?.go(target)
   return
  }
  const b=e.target.closest('button[data-d]')
  if(b&&!b.disabled)act(b.dataset.d).catch(e=>info(errorText(e),true))
 })
 dialog.addEventListener('cancel',e=>{e.preventDefault();if(tool.tool){tool.tool='';refresh()}else act('close')})
 dialog.addEventListener('keydown',e=>{
  e.stopPropagation()
  if(e.key==='Enter'&&poly(tool.tool)&&!e.target.matches('input,textarea,select,button')){
   e.preventDefault();act('finishPath');return
  }
  if(!e.ctrlKey&&!e.metaKey)return
  const cmd={s:'file',z:e.shiftKey?'redo':'undo',y:'redo',p:'print'}[e.key.toLowerCase()]
  if(!cmd||['undo','redo'].includes(cmd)&&e.target.matches('input,textarea'))return
  e.preventDefault()
  if(cmd==='file'||cmd==='print')flushField()
  act(cmd).catch(e=>info(errorText(e),true))
 })
 const observer=new ResizeObserver(size)
 dialog.addEventListener('close',()=>{if(workspace===leave)cleanup()},{once:true})
 dialog.showModal()
 workspace=leave
 window.addEventListener('beforeunload',pending)
 observer.observe(preview)
 showPanel(true)
 refresh()

}
window.Drawing={open,normalize}
if(window.Drawing)Object.assign(window.Drawing,{flatView,active:()=>!!workspace,leave:()=>workspace?workspace():true})
})()
