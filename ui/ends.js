/* Extrusion limits use the state immediately preceding the selected feature. */
;(()=>{
'use strict'
const XY={id:0,origin:[0,0,0],normal:[0,0,1],u:[1,0,0],v:[0,1,0]}
Object.assign(studioIcons,{ends:'M3 4h18M3 20h18M12 4v16M8 8l4-4 4 4m-8 8 4 4 4-4M3 12h3m12 0h3'})
function tools(){
 return btn('end-options','ends','Başlangıç<br>ve bitiş','','Ekstrüzyon, döndürme, eğim ve cidar seçenekleri')
}
const compatible=s=>['extrude','revolve'].includes(s?.kind)
const coords=p=>p.map(x=>nice(x)).join(' / ')
function choose(key,label,rows,active,cl=''){
 const options=rows.map(([id,name])=>'<option value="'+esc(id)+'" '+(String(active)===String(id)?'selected':'')+'>'+esc(name)+'</option>').join('')
 return '<label class="field '+cl+'">'+label+'<select name="'+key+'">'+options+'</select></label>'
}
async function command(action){
 if(action!=='end-options'||waiting||mode!=='design')return
 if(draft||edgeTool||$('editor')?.dataset.changed)return showError('Önce mevcut işlemi onayla veya Esc ile vazgeç.')
 const ids=['stock',...steps().map((_,i)=>'@s'+i)].filter(id=>compatible(specAt(id)))
 if(!ids.length)return InlineTools.open('Başlangıç ve bitiş',
  '<div class="pane"><p class="detail">Önce bir ekleme, kesim veya döndürme unsuru oluştur.</p>'+
  '<div class="actions">'+btn('extrude','extrude','Ekstrüzyon')+btn('revolve','revolve','Döndürme')+'</div></div>')
 const id=ids.includes(selected)?selected:ids.at(-1)
 await open(id,ids)
}
async function open(id,ids){
 const st=specAt(id),revolve=st.kind==='revolve',base=id==='stock',plane=st.plane||XY
 const origin=project,linked=window.SketchLinks?.source(st)
 let before={}
 if(!base&&!revolve){
  const part=HistoryTools.before(model(),id)
  busy(true)
  try{before=(await api('mesh',{model:part})).mesh}
  catch(e){return showError(errorText(e))}
  finally{busy(false)}
 }
 if(origin!==project||mode!=='design'||InlineTools.active())return
 const refs=[],starts=[['','Eskiz düzlemi']],ends=[]
 function reference(title,p){
  const alignment=Math.abs(dot3(plane.normal,p.normal)),i=refs.length
  const frame=frameOf(p)
  if(p.association)frame.association=p.association
  refs.push(frame)
  if(alignment>1e-6)starts.push([i,title+(alignment<.999999999?' · Eğik':'')])
  if(alignment>1e-6)ends.push([i,title])
  return i
 }
 const corners=before.brepCorners||[]
 const link=(kind,index)=>({kind,index,faces:before.brepFaceCount,vertices:corners.length})
 function stored(p,role){
  const a=p.association
  if(!a)return reference('Kayıtlı '+role+' · '+coords(p.origin),p)
  const face=a.kind==='face',point=face?before.planes?.find(f=>f.id===a.index)?.origin:corners[a.index-1]
  return reference('Bağlı '+role+' · '+(face?'Yüz ':'Köşe ')+a.index+' · '+coords(point||p.origin),p)
 }
 const startId=st.start?stored(st.start,'başlangıç'):''
 const endId=st.endPlane?stored(st.endPlane,'bitiş'):null
 for(const item of model().refs||[])reference(item.name,item.plane)
 for(const f of before.planes||[])reference('Yüz '+f.id+' · '+coords(f.origin),corners.length?{...f,association:link('face',f.id)}:f)
 if(corners.length){
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity]
  for(const p of corners)p.forEach((v,i)=>{min[i]=Math.min(min[i],v);max[i]=Math.max(max[i],v)})
  corners.forEach((point,i)=>{
   const sides=point.map((v,j)=>v-min[j]<1e-5?-1:max[j]-v<1e-5?1:0)
   reference('Köşe '+(i+1)+' · '+coords(point),{...plane,id:0,origin:point,association:{...link('vertex',i+1),sides}})
  })
 }
 // Ends of analytic edges are real topological points, unlike mesh samples.
 const unique=new Set()
 for(const edge of corners.length?[]:before.edges||[]){
  if(!edge.length)continue
  for(const point of [edge[0],edge.at(-1)]){
   const key=point.join('/')
   if(unique.has(key))continue
   unique.add(key)
   reference('Köşe '+unique.size+' · '+coords(point),{...plane,id:0,origin:point})
  }
 }
 const modes=[['blind','Sabit mesafe'],['two','İki yön'],['mid','Orta düzlem']]
 if(st.mode==='cut')modes.push(['through','Tümünden geç'],['both','İki yönde tümünden geç'])
 if(!base)modes.push(['next','Sonraki düz yüz'])
 if(ends.length)modes.push(['face','Yüze veya köşeye kadar'],['offset','Yüzeyden ofsetli'])
 const target=endId??ends.find(([idx])=>{
  const along=dot3(minus3(refs[idx].origin,plane.origin),plane.normal)-st.z
  return along*Math.sign(st.length)<-.0001
 })?.[0]??ends[0]?.[0]
 const list=ids.map(key=>[key,(key==='stock'?'Gövde':(Number(key.slice(2))+1)+'. işlem')+' · '+labelSpec(specAt(key))])
 const loops=!revolve&&st.innerProfiles?.length?[st.profile,...st.innerProfiles]:[]
 let content=choose('operation','Unsur',list,id,'full')
 if(revolve){
  content+=choose('angleMode','Açı yönü',[['one','Tek yön'],['two','İki yön'],['mid','Simetrik']],st.angleMode||'one')+
   fields([['angle','Dönüş açısı',st.angle,'°'],['reverseAngle','İkinci açı',st.reverseAngle||30,'°'],['z','Ofset',st.z]])
 }else{
  content+=choose('start','Başlangıç',starts,startId)+fields([['z','Ofset',st.z]])+
   choose('end','Bitiş',modes,st.end||'blind')+
   choose('direction','Yön',[[1,'İçe (−Z)'],[-1,'Dışa (+Z)']],Math.sign(st.length))+
   choose('target','Hedef · yerel düzlem veya X / Y / Z',ends,target,'full')+
   fields([['distance','Mesafe',Math.abs(st.length)],['reverseLength','İkinci mesafe',st.reverseLength||5],
    ['endOffset','Yüzeyden önce',st.endOffset??2],['taper','Eğim',st.taper||0,'°']])
  if(corners.length)content+='<label class="full end-check" id="assocNote"><input type="checkbox" name="bind" checked>Seçilen yüz ve köşeleri modele bağla</label>'
  content+='<small class="full" id="slopeNote" hidden>Eğik başlangıçta ofset eskiz normalindedir. Sabit mesafe, başlangıcın eskiz merkezine izdüşümünden ölçülür.</small>'
  if(loops.length)content+='<details open class="end-loops full"><summary>Kontur seç</summary>'+loops.map((p,i)=>{
   const type=({polygon:'Çokgen',circle:'Daire',slot:'Yuva',ellipse:'Elips'})[p.type]
   const pos=p.points?p.points[0]:[p.x,p.y]
   return '<label class="end-check"><input type="checkbox" name="region'+i+'" '+(!st.regions||st.regions.includes(i)?'checked':'')+'>'+(i+1)+' · '+type+' · '+coords(pos)+(p.type==='circle'?' · Ø'+nice(2*p.r):'')+'</label>'
  }).join('')+'</details>'
 }
 if(st.stages){
  content+=fields(st.stages.flatMap((stage,i)=>[['seatD'+i,(i+1)+'. çap',stage.d],['seatZ'+i,(i+1)+'. derinlik',stage.depth]]))
  content+='<label class="full end-check"><input type="checkbox" name="removeSeats">Kademeleri kaldır ve ana deliği koru</label>'
 }
 const canWall=!st.innerProfiles?.length&&!st.pattern&&!st.stages
 const canOpen=!linked&&canWall&&st.profile.type==='polygon'&&!st.profile.r&&!st.profile.radii&&!st.profile.bulges
 if(canWall)content+=fields([['thin','Cidar kalınlığı',st.thin||0]])+
  '<small class="full" id="endWallNote">Sıfır dolu katı, pozitif içeri, negatif dışarı.</small>'
 if(canOpen)content+='<label class="full end-check"><input type="checkbox" name="open" '+(st.open?'checked':'')+'>Son kenarı aç ve ince duvar oluştur</label>'
 if(linked)content+='<small class="full detail">Ofset ve profil, '+esc(linked.name)+' üzerinden düzenlenir.</small>'
 const dlg=InlineTools.open('Başlangıç ve bitiş','<form id="endEditor"><output id="endInfo" aria-live="polite"></output>'+
  '<div class="fields">'+content+'</div><div class="err" role="alert"></div>'+
  '<div class="actions">'+btn('close','close','Vazgeç')+confirmBtn()+'</div></form>',{wide:true})
 const editor=$('endEditor'),el=editor.elements,info=$('endInfo'),error=q('.err',editor)
 if(linked)el.z.disabled=true
 const scene=InlineSolid.preview(dlg,editor,()=>({p:input(),chosen:id,creating:false}),info,error)
 function visible(k,on){
  if(!el[k])return
  el[k].disabled=!on;el[k].closest('label').hidden=!on
 }
 function sync(){
  if(revolve)visible('reverseAngle',el.angleMode.value==='two')
  else{
   const end=el.end.value
   visible('target',end==='face'||end==='offset')
   visible('distance',['blind','mid','two'].includes(end))
   visible('reverseLength',end==='two')
   visible('endOffset',end==='offset')
   visible('direction',!['mid','both'].includes(end))
   const start=el.start.value===''?null:refs[Number(el.start.value)]
   const tilted=start&&Math.abs(dot3(plane.normal,start.normal))<.999999999
   $('slopeNote').hidden=!tilted
   visible('taper',!Number(el.thin?.value)&&!tilted)
   visible('bind',!!start?.association||(!el.target.disabled&&!!refs[Number(el.target.value)]?.association))
  }
  if(canWall)$('endWallNote').textContent=(el.open?.checked||linked&&st.open)?'Açık çizgide toplam kalınlık iki yana eşit dağılır.':'Sıfır dolu katı, pozitif içeri, negatif dışarı.'
 }
 function input(){
  const p=clone(project),target=base?p.model.base:p.model.operations[Number(id.slice(2))],fields=values(editor)
  for(const k of ['end','endPlane','endOffset','start','taper','thin','open','reverseLength','reverseAngle','angleMode','slopingStart','regions'])delete target[k]
  if(linked){
   target.linkedDraft=true
   if(st.open)target.open=true
  }else target.z=fields.z
  if(revolve){
   target.angle=fields.angle;target.angleMode=fields.angleMode
   if(fields.angleMode==='two')target.reverseAngle=fields.reverseAngle
  }else{
   target.end=fields.end
   if(st.stages){
    if(fields.removeSeats)delete target.stages
    else target.stages=st.stages.map((_,i)=>({d:fields['seatD'+i],depth:fields['seatZ'+i]}))
   }
   target.length=(Number(fields.direction)||Math.sign(st.length))*(fields.distance??Math.abs(st.length))
   const limit=k=>{
    const f=clone(refs[Number(k)])
    if(!fields.bind&&f.association){
     const a=f.association
     const pt=a.kind==='face'?before.planes?.find(p=>p.id===a.index)?.origin:corners[a.index-1]
     if(pt)f.origin=pt
     delete f.association
    }
    return f
   }
   if(fields.start!==''){
    target.start=limit(fields.start)
    target.slopingStart=true
   }
   if(fields.target!=null)target.endPlane=limit(fields.target)
   if(loops.length){
    const enabled=loops.map((_,i)=>i).filter(i=>fields['region'+i])
    if(!enabled.length)throw Error('En az bir kontur seç.')
    if(enabled.length<loops.length)target.regions=enabled
   }
   if(fields.end==='offset')target.endOffset=fields.endOffset
   if(fields.end==='two')target.reverseLength=fields.reverseLength
   if(fields.taper)target.taper=fields.taper
  }
  if(fields.thin)target.thin=fields.thin
  if(fields.open)target.open=true
  return p
 }
 function changed(event){
  if(event?.target===el.operation){
   const next=el.operation.value
   if(next===id)return
   dlg.close()
   if(origin===project)open(next,ids).catch(e=>showError(errorText(e)))
   return
  }
  if(event){
   // Changing the target discards pending parameters. Keep the selection stable.
   el.operation.disabled=true
   el.operation.title='Unsur değiştirmek için düzenlemeyi bitir veya Esc ile iptal et.'
  }
  error.textContent=''
  if(event&&event.target===el.open&&el.open.checked&&Number(el.thin.value)<=0)el.thin.value=1
  sync()
  scene.refresh()
 }
 editor.oninput=changed
 editor.onsubmit=scene.submit
 changed()
}
window.Ends={tools,command}
})()
