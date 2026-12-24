/* Only prioritize commands for the current geometry. No model changes until
   the user chooses and confirms an operation. */
;window.Context26=(()=>{
 'use strict'
 function options(row,first){
  const spec=row.spec,p=spec.profile,open=!!spec.open
  const path=['spline','control-spline'].includes(p.type),periodic=p.type==='periodic-spline'
  const folded=open&&p.type==='polygon'&&p.points?.length>=2&&p.points.length<=4&&!p.bulges?.some(Boolean)&&!p.r&&!p.radii?.some(Boolean)&&!spec.innerProfiles?.length
  const sheet=first&&(!open&&!path||folded)
  const loops=[p,...(spec.innerProfiles||[])]
  const bore=!first&&!open&&!!spec.plane?.id&&loops.every((h,i)=>h.type==='circle'&&
   loops.slice(0,i).every(a=>Math.hypot(a.x-h.x,a.y-h.y)>a.r+h.r+1e-6))
  const surface=!first&&!!spec.plane?.id
  const actions=[]
  if(bore)actions.push(['context-bore','hole',loops.length===1?'Boydan boya del':loops.length+' deliği boydan boya aç'])
  if(surface&&!path)actions.push(['cut-extrude','cut',open?'İnce kanal':'Ekstrüzyonla kes'])
  if(folded&&sheet)actions.push(['sheet','layer',p.points.length===2?'Sac levha':'Bükümlü sac'])
  if(open&&!spec.plane?.stockFace)actions.push(['draft13-sweep','sweep','Yol boyunca süpür'])
  if(!path)actions.push(['extrude','extrude',open?'İnce cidar':first?'Ekstrüzyon':'Ekstrüzyonla ekle'])
  if(!first&&!surface&&!path)actions.push(['cut-extrude','cut',open?'İnce kanal':'Ekstrüzyonla kes'])
  if(!path&&!periodic){
   actions.push(['revolve','revolve','Döndürerek katı'])
   if(!first)actions.push(['cut-revolve','revolve','Döndürerek kes'])
  }
  if(sheet&&!folded)actions.push(['sheet','layer','Sac levha'])
  return actions
 }
 function used(row){
  return !!window.SketchLinks?.related?.(model(),row)?.some(s=>s.pathDraft?.id===row.id||SketchLinks.compatible(row,s))
 }
 function panel(row){
  const items=options(row,!!model().sketchOnly).filter(([a])=>a!=='draft13-sweep')
  if(!items.length)return ''
  const linked=used(row)
  return '<section class="flowActions"><h3>Unsurlar</h3>'+items.map(([a,icon,t],i)=>btn(a,icon,t,i||linked?'':'contextPrimary')).join('')+'</section>'
 }
 function group(actions,prioritize=true){
  return actions.map(([a,icon,t],i)=>btn(a,icon,'<span>'+t+'</span>',i||!prioritize?'':'contextPrimary',t)).join('')
 }
 function ribbon(original){
  const row=Draft13.get()
  const linked=row&&used(row)
  if(row)return btn('draft13-edit','edit','Eskizi düzenle',linked?'contextPrimary':'')+'<b></b>'+group(options(row,false),!linked)+'<b></b>'+
   btn('sketch','sketch','Yeni eskiz')+btn('sheet','layer','Sac levha','','Eskizi ayrı bir sac parçada kullan')+
   (window.Constraints?.compatible?.(row.spec)?btn('constraints','sliders','İlişkiler'):'')
  if(!getPlane()||draft||edgeTool)return original
  return group([['surface-sketch','sketch','Yüzde eskiz'],['draw-circle','circle','Daire'],['draw-rect','rect','Dikdörtgen'],['draw-polygon','line','Çizgi']])+
   '<b></b>'+btn('surface-cut','cut','Malzeme kes')+btn('surface-add','extrude','Malzeme ekle')+
   btn('surface-hole','hole','Delik')+'<b></b>'+btn('surface-normal','plane','Dik bak')+btn('cancel','close','Seçimi kaldır')
 }
 function edge(v,pt,e){
  if(mode!=='design'||v!==view||v.mesh!==mesh||v.section||model().sketchOnly||v.components.size||pendingFace||pendingSketch||!window.Select9?.safe()||window.HistoryTools?.rolling())return false
  if(!v.mesh?.edgeIds?.length||Draft13.get()&&!e.ctrlKey&&!e.metaKey)return false
  const hit={},id=v.edgeAt(...pt,e.pointerType==='touch'?7:5,hit)
  if(id==null||!mesh.edgeIds.includes(id))return false
  if(mesh.measure34&&window.Measure34&&!Measure34.edge(mesh,id))return false
  const multi=e.ctrlKey||e.metaKey||e.shiftKey
  const old=multi&&Select9.kind()==='edge'?Select9.items():[]
  if(getPlane())select('stock')
  Select9.set('edge',old.includes(id)?old.filter(value=>value!==id):[...old,id],old.includes(id)?null:hit.point)
  return true
 }
 function command(a){
  const row=Draft13.get()
  if(a==='context-bore'&&row&&options(row,!!model().sketchOnly).some(([id])=>id===a)){
   return SketchFeature.open(row,'extrude','cut',{end:'through'})
  }
  if(a==='context-unlink'&&row){
   const p=clone(project),used=SketchLinks.related(p.model,row).filter(op=>op.linkedDraft)
   if(!used.length)return
   for(const op of used){delete op.linkedDraft;delete op.sourceDraft;delete op.axisSource}
   const own=p.model.draftSketches.find(r=>r.id===row.id)
   if(own?.spec.plane){
    delete own.spec.plane.stockFace
    delete own.spec.plane.baseFace
    own.spec.plane.id=0
   }
   return apply(p,row.id,false,'edit')
  }
  if(a==='context-resize'){
   const info=window.DirectDrag?.info(getPlane(),clickedPoint)
   if(!info)return
   select(info.id)
   const field=q('#editor [name="'+info.key+'"]')
   field?.focus();field?.select()
  }
 }
 return {options,panel,group,ribbon,edge,command}
})()
