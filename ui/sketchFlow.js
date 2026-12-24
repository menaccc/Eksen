/* Keep drawing and material operations separate, regardless of entry point. */
;window.SketchFlow=(()=>{
 'use strict'
 const shapes=[['polygon','line','Çizgi','L'],['rect','rect','Dikdörtgen','R'],['center','center','Merkezden','Shift+R'],['circle','circle','Daire','C']]
 const commands={extrude:['extrude','Ekstrüzyon'],revolve:['revolve','Döndürerek katı'],sheet:['layer','Sac levha'],'cut-extrude':['cut','Ekstrüzyonla kes'],'cut-revolve':['revolve','Döndürerek kes']}
 const consumed=id=>[model().base,model().sheet,...(model().operations||[])].some(s=>s?.sourceDraft===id||s?.pathDraft?.id===id)
 const cmd=(k,cl='')=>btn(k,...commands[k],cl)
 const shapeButtons=()=>shapes.map(([k,i,t,key])=>btn('draw-'+k,i,t,'',t+' ('+key+')')).join('')
 const edit=()=>Draft13.get()?btn('draft13-edit','edit','Eskizi düzenle'):''
 function ribbon(page){
  const draw=btn('sketch','sketch','Yeni eskiz')+edit()+'<b></b>'
  const row=Draft13.get()
  const features=row&&window.Context26?Context26.group(Context26.options(row,true)):cmd('extrude')+cmd('revolve')+cmd('sheet')
  const dimensions=row&&window.Constraints?.compatible(row.spec)?btn('constraints','sliders','İlişkiler'):''
  return draw+(page==='sketch'?shapeButtons()+dimensions+'<b></b>'+btn('ref-new','plane','Referans<br>düzlemi')+Draft13.tool():features+dimensions+'<b></b>'+shapeButtons())+
   '<span class="grow"></span>'+btn('samples','samples','Örnekler')
 }
 function show(icon,title,desc,content){
  $('right').innerHTML=rightTitle(icon,title,desc)+'<section class="pane flowPanel">'+content+'</section>'
  $('right').scrollTop=0
 }
 function blank(){
  const norm=getPlane()?.normal||[0,0,1],axis=norm.findIndex(n=>Math.abs(n)>.999999)
  const planes=[['top','XY',2],['front','XZ',1],['right','YZ',0]].map(([id,name,i])=>btn('plane-'+id,'plane',name,i===axis?'active':'')).join('')
  show('sketch',Draft13.rows().length?'Yeni eskiz':'İlk eskiz',axis<0?'Seçili düzlem':'Çizim düzlemi · '+['YZ','XZ','XY'][axis],
   '<div class="flowPlanes">'+planes+'</div>'+btn('sketch','sketch','Eskiz başlat','primary fullbtn')+
   '<h3>Doğrudan çiz</h3><div class="flowShapes">'+shapeButtons()+'</div>'+
   '<p class="detail">Bir şekil seçip çiz. Eskizi bitirince Unsurlar’dan devam edebilir veya yeni bir eskiz çizebilirsin.</p>')
 }
 function actions(row){
  const steps=[['stock',model().sheet||model().base],...(model().operations||[]).map((op,i)=>['@s'+i,op])]
  const used=steps.filter(([,s])=>s?.sourceDraft===row.id||s?.pathDraft?.id===row.id)
  const live=used.filter(([,s])=>s.linkedDraft)
  const source=([id,step])=>{
   const label=step===model().sheet?'Sac levha':step.node?.label||(step.kind==='sweep'?'Süpürme':labelSpec(step))
   const bound=step.pathDraft||SketchLinks.compatible(row,step)
   return btn('flow-source-'+id,bound?'link':'sketch',esc(label)+(id!=='stock'?' · '+(Number(id.slice(2))+1):'')+(bound?'':' · Ayrı kopya'),'secondary fullbtn')
  }
  const dims=window.Constraints?.compatible(row.spec)?btn('constraints','sliders','Ölçü ve ilişkiler','secondary fullbtn'):''
  const info=used.length?'<section class="sourceLinks"><h3>Kullanan unsurlar</h3>'+used.map(source).join('')+
    (live.length?btn('context-unlink','link','Bağlantıyı ayır'+(live.length>1?' ('+live.length+')':''),'unlink','Gövdeyi koruyup bu eskizi ayır · Geri alınabilir'):'')+'</section>':''
  return info+dims+Context26.panel(row)
 }
 function choose(a,rows){
  show(commands[a][0],commands[a][1],'Bir eskiz seç',rows.map(row=>btn('flow-use-'+a+'-'+Draft13.rows().indexOf(row),'sketch',esc(row.name),'fullbtn')).join('')+btn('cancel','close','İptal'))
 }
 function sheetStart(row){
  if(model().sheet&&!row)return select('stock')
  if(!model().sketchOnly){
   if(componentSession)return msg('Yeni sac için önce montaja dön ve ayrı bir parça aç.')
   if(row&&row.id!==selected)select(row.id)
   return show('layer','Sac levha','Yeni parça',row?'<p class="detail">Mevcut parçayı koruyarak '+esc(row.name)+' ile yeni bir sac başlat.</p>'+btn('flow-copy','layer','Eskizi yeni sekmede kullan','primary fullbtn')+btn('cancel','close','İptal'):
    '<p class="detail">Yeni sacın tabanını veya büküm kesitini ayrı bir sekmede çiz.</p>'+btn('doc-new','sketch','Yeni parça','primary fullbtn')+btn('cancel','close','İptal'))
  }
  if(row){
   try{if(!row.spec.open)SketchSheet.info(row)}catch(e){
    if(row.id!==selected)select(row.id)
    return show('layer','Sac levha',row.name,'<p class="detail">'+esc(errorText(e))+'</p>'+
      btn('draft13-edit','edit','Eskizi düzenle','primary fullbtn')+btn('cancel','close','İptal'))
   }
   return SketchFeature.open(row,'sheet','base')
  }
  show('layer','Sac levha','Taban eskizi','<p class="detail">Düz sac için kapalı bir kontur, bükümlü sac için L, U veya Z kesiti çiz.</p>'+
    btn('flow-rect','rect','Dikdörtgen çiz','primary fullbtn')+btn('flow-polygon','line','Kontur veya kesit çiz','fullbtn')+btn('flow-circle','circle','Daire çiz','fullbtn')+btn('cancel','close','İptal'))
 }
 function feature(a,row=Draft13.get()){
  if(!Object.hasOwn(commands,a)||!sketchReady())return
  const first=!!model().sketchOnly,cut=a.startsWith('cut-')
  const kind=cut?a.slice(4):a,action=first?'base':cut?'cut':'add'
  if(first&&cut)return msg('Kesmek için önce bir gövde oluştur.')
  if(!row&&!getPlane()&&!(model().sheet&&kind==='sheet')){
   const unused=Draft13.rows().filter(r=>!consumed(r.id))
   const eligible=unused.filter(r=>!window.Context26||Context26.options(r,first).some(([id])=>id===a)||(!first&&kind==='sheet'&&!r.spec.open))
   if(eligible.length>1)return choose(a,eligible)
   row=eligible[0]||(!eligible.length&&unused.length===1?unused[0]:null)
  }
  if(kind==='sheet')return sheetStart(row)
  if(!row)return requestSketch('',kind,action)
  if(Draft13.isSpline(row)&&(!Draft13.closedSpline(row)||kind==='revolve'))return msg('Açık spline için süpürme, kapalı spline için ekstrüzyon kullan.',true)
  return SketchFeature.open(row,kind,action)
 }
 async function command(a){
  if(a.startsWith('flow-source-'))return select(a.slice('flow-source-'.length))
  const match=/^flow-use-([a-z-]+)-(\d+)$/.exec(a)
  if(match)return feature(match[1],Draft13.rows()[Number(match[2])])
  if(/^flow-(rect|center|circle|polygon)$/.test(a))return requestSketch(a.slice(5),'sheet','base')
  if(a==='flow-copy'&&Draft13.get()&&!componentSession){
   const copy=clone(Draft13.get())
   if(copy.spec.plane){delete copy.spec.plane.stockFace;delete copy.spec.plane.baseFace;copy.spec.plane.id=0}
   try{if(!copy.spec.open)SketchSheet.info(copy)}catch(e){return msg(errorText(e),true)}
   if(await Documents.newPart({name:copy.name+' · Sac',model:{sketchOnly:true,draftSketches:[copy]}}))return feature('sheet',Draft13.get(copy.id))
  }
 }
 function pick(v,[x,y]){
  if(mode!=='design'||!v.mesh?.draftSketchPaths||v.section||v.components.size||pendingFace||pendingSketch||waiting||draft||activeTool||edgeTool||$('editor')?.dataset.changed)return false
  let best=36,hit=null
  for(const [id,lines] of Object.entries(v.mesh.draftSketchPaths)){
   if(id!==selected&&consumed(id))continue
   for(const line of lines){
    let prev=null
    for(const pt of line){
     const p=v.project(pt)
     if(prev){
      const dx=p[0]-prev[0],dy=p[1]-prev[1],rx=x-prev[0],ry=y-prev[1]
      const t=Math.max(0,Math.min(1,(rx*dx+ry*dy)/(dx*dx+dy*dy||1)))
      const dist=(rx-t*dx)**2+(ry-t*dy)**2
      if(dist<best){best=dist;hit=id}
     }
     prev=p
    }
   }
  }
  if(hit)select(hit)
  return !!hit
 }
 return {blank,actions,ribbon,feature,command,pick,consumed}
})()
