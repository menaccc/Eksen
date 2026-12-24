/* Model clipboard keeps plain snapshots. A failed rebuild never consumes the cut. */
window.Edit10=(()=>{
 'use strict'
 let clipboard=null
 const steps=m=>HistoryTools.order(m)
 const get=(m,k)=>HistoryTools.at(m,k)
 function change(prev,next){
  const a=prev.model,b=next.model
  if(!!a.components!==!!b.components)return b.components?'Montaja geçiş':'Parçaya geçiş'
  if(b.components){
   const old=new Map(a.components.map(c=>[c.id,c]))
   const edit=b.components.find(c=>!same(c,old.get(c.id)))
   return edit?'Bileşen · '+edit.name:'Montaj · '+b.components.length+' bileşen'
  }
  if(!same(a.stock,b.stock)||!same(a.base,b.base))return 'Ana gövde ve ölçüler'
  const x=steps(a),y=steps(b)
  const label=f=>f.node?.label||(f.kind?labelSpec(f):f.id?(f.type==='hole'?'Delik':'Cep'):stepNames[f.type]||Extra.names[f.type]||f.type)
  const diff=y.filter(k=>!x.includes(k)||!same(get(a,k),get(b,k)))
  const omit=x.filter(k=>!y.includes(k))
  if(diff.length)return (x.length<y.length?'Ekle · ':'Düzenle · ')+label(get(b,diff[0]))+(diff.length>1?' +'+(diff.length-1):'')
  if(omit.length)return 'Kaldır · '+label(get(a,omit[0]))+(omit.length>1?' +'+(omit.length-1):'')
  if(!same(x,y))return 'İşlem sırası'
  if(!same(a.equations,b.equations))return 'Denklemler'
  if(!same(prev.selectionSets9,next.selectionSets9))return 'Seçim kümeleri'
  if(!same(prev.variant,next.variant))return 'Varyant · '+(next.variant||'Ana')
  return 'Belge düzenlemesi · '+next.name
 }
 function history(){
  if(mode==='cam'||draft||edgeTool||$('editor')?.dataset.changed)return msg('Önce etkin işlemi tamamla.',true)
  modal('Geri al ve yinele','<form id="undo10"><div class="toggle"><button type="button" data-side="undo">Geri al</button><button type="button" data-side="redo">Yinele</button></div><select aria-label="İşlem sayısı" size="9"></select><div role="alert" class="err"></div><div class="actions">'+btn('close','close','Vazgeç')+confirmBtn()+'</div></form>')
  const form=$('undo10'),list=q('select',form),go=q('[type=submit]',form)
  let dir
  function show(side){
   dir=side
   const back=dir==='undo',stack=back?historyBack:historyNext
   for(const b of qa('[data-side]',form))b.classList.toggle('active',b.dataset.side===side)
   let prior=project
   list.replaceChildren()
   for(const item of stack.slice().reverse()){
    const n=list.options.length+1
    list.add(new Option(n+' · '+(back?change(item,prior):change(prior,item)),n))
    prior=item
   }
   list.selectedIndex=0;go.disabled=!stack.length
   q('.err',form).textContent=stack.length?'':'Bu yönde işlem yok.'
   list.onchange=()=>{go.textContent=(list.value||0)+' adım '+(back?'geri al':'yinele')}
   list.onchange()
  }
  for(const b of qa('[data-side]',form))b.onclick=()=>show(b.dataset.side)
  show(historyBack.length?'undo':'redo')
  form.onsubmit=async e=>{
   e.preventDefault()
   const n=Number(list.value)
   if(n<1||waiting)return
   form.inert=true
   try{if(await jump(dir,n,true))$('modal').close()}
   catch(e){q('.err',form).textContent=errorText(e)}
   finally{form.inert=false}
  }
 }
 async function capture(cut){
  const m=model(),all=steps(m),chosen=Select9.kind()==='node'?Select9.items():[selected]
  const ids=all.filter(k=>chosen.includes(k))
  if(!ids.length||ids.length!==chosen.length)return msg('Ana gövde dışında bir veya daha fazla unsur seç.',true)
  const pack=ids.map(k=>({group:k.startsWith('@s')?'operations':k.startsWith('@f')?'finishing':'features',obj:clone(get(m,k)),title:HistoryTools.name(k)}))
  for(const r of pack)if(r.group==='features'){
   r.links=clone((m.equations?.links||[]).filter(link=>link.target.slice(0,link.target.lastIndexOf('.'))===r.obj.id))
   r.variables=clone(m.equations?.variables||[])
  }
  if(pack.length>1&&pack.some(x=>x.group==='finishing'&&!['offset','scale'].includes(x.obj.type)))return msg('Yüz ve kenar referanslı işlemleri tek tek aktar.',true)
  if(cut){
   const p=clone(project)
   for(const k of ids)if(!k.startsWith('@'))Equations.removeFeature(p.model,k)
   HistoryTools.reorder(p,all.filter(k=>!ids.includes(k)))
   if(!await apply(p,'stock',false,'edit',true))return
   switchSpecial('tab-history')
  }
  clipboard=pack
  if(ribbonPage==='history')renderSpecial()
  msg(ids.length+(cut?' unsur kesildi. Ctrl+V ile yapıştır.':' unsur kopyalandı.'))
 }
 function move(spec,delta){
  if(!delta.some(Boolean))return
  if(spec.start||spec.end?.face||spec.end?.vertex)throw Error('Yüz veya köşeye bağlı unsur için önce son koşulu düzenle.')
  if(!spec.plane){
   const rev=spec.kind==='revolve'
   spec.plane={id:0,origin:[0,0,spec.z||0],u:[1,0,0],v:rev?[0,0,1]:[0,1,0],normal:rev?[0,-1,0]:[0,0,1]}
   spec.z=0
  }
  spec.plane.origin=spec.plane.origin.map((v,i)=>v+delta[i])
 }
 function insert(pack,delta,ref){
  const p=clone(project),m=p.model
  let focus
  m.operations??=[];m.finishing??=[]
  for(const {group,obj,links,variables} of pack){
   const f=clone(obj)
   if(group==='features'){
    if(!m.stock)throw Error('Delik ve cep için bir plaka veya disk gerekiyor.')
    f.id=focus=newId();f.x+=delta[0];f.y+=delta[1];delete f.after9
    if(ref.link&&links?.length){
     const eq=m.equations??={variables:[],links:[]}
     for(const variable of variables){
      const old=eq.variables.find(v=>v.name===variable.name)
      if(old&&old.expr!==variable.expr)throw Error('Hedefte '+variable.name+' için farklı ifade var. Bağlantıyı kapat veya değişkeni eşitle.')
      if(!old)eq.variables.push(clone(variable))
     }
     for(const source of links){
      const key=source.target.slice(source.target.lastIndexOf('.')+1)
      const shift=key==='x'?delta[0]:key==='y'?delta[1]:0
      const expr=shift?'('+source.expr+') + ('+shift+')':source.expr
      eq.links.push({...source,target:f.id+'.'+key,expr})
     }
    }
    const slot=m.operations.length+m.finishing.length
    if(slot)f.after9=slot
    m.features??=[];m.features.push(f)
   }else if(group==='operations'){
    move(f,delta)
    f.finishCount=m.finishing.length
    focus='@s'+m.operations.length;m.operations.push(f)
   }else{
    if(f.face!=null){
     for(const [key,normal] of [['face','normal'],['neutral','neutralNormal']]){
      if(f[key]==null)continue
      const face=mesh.planes.find(r=>r.id===Number(ref[key]))
      if(!face)throw Error('Yeni hedef yüzü seç.')
      f[key]=face.id;f[normal]=face.normal
     }
    }
    if(f.value!=null&&ref.value!=null)f.value=ref.value
    focus='@f'+m.finishing.length;m.finishing.push(f)
   }
  }
  return [p,focus]
 }
 async function paste(){
  if(!clipboard)return msg('Önce bir veya daha fazla unsur kopyala.')
  const pack=clipboard,first=pack[0].obj,one=pack.length===1
  if(one&&first.type==='thread')return Threads8.open(-1,clone(first))
  if(one&&['fillet','chamfer'].includes(first.type)){
   await startFinish(first.type)
   if(edgeTool){edgeTool.value=first.value;finishForm();refreshEdges()}
   return
  }
  const spatial=pack.some(r=>r.group==='operations'),flat=pack.some(r=>r.group==='features')
  const targets=one?['face','neutral'].filter(k=>first[k]!=null):[]
  const data=flat||spatial?[['dx','X öteleme',0],['dy','Y öteleme',0]]:[]
  if(spatial&&!flat)data.push(['dz','Z öteleme',0])
  if(one&&pack[0].group==='finishing'&&!(first.type==='mirror'&&first.face))data.push(['value','Değer',first.value,first.type==='draft'?'°':first.type==='scale'?'×':'mm'])
  const targetHTML=targets.map(k=>'<label class="field full">'+(k==='face'?'Hedef yüz':'Nötr yüz')+'<select name="'+k+'" required><option value="">Yüz seç</option>'+mesh.planes.map(r=>'<option value="'+r.id+'" '+(k==='face'&&r.id===getPlane()?.id?'selected':'')+'>Yüz '+r.id+' · '+nice(r.area)+' mm²</option>').join('')+'</select></label>').join('')
  const edit=one&&(flat||['extrude','revolve'].includes(first.kind))
  modal('Unsur yapıştır','<form id="paste10"><div class="copyList10">'+pack.map(r=>esc(r.title)).join(' · ')+'</div><p>Ölçüler kopyalanır. Kaynak denklemleri bağlanmaz. İşlemler ağacın sonuna eklenir.</p><div class="fields">'+fields(data)+targetHTML+'</div><div role="alert" class="err"></div><div class="actions">'+btn('close','close','Vazgeç')+(edit?'<button type="button" id="editPaste10">Düzenleyerek ekle</button>':'')+confirmBtn('Yapıştır')+'</div></form>')
  const form=$('paste10')
  if(pack.some(r=>r.links?.length)){
   q('p',form).textContent='Bağlantıyı korursan değişkenler ve ifadeler de aktarılır. Öteleme, X ve Y ifadelerine eklenir.'
   q('.fields',form).insertAdjacentHTML('beforeend','<label class="check full"><input type="checkbox" name="link" checked>Denklemleri ve değişkenleri koru</label>')
   if(edit){
    const sync=()=>{$('editPaste10').disabled=form.elements.link.checked}
    form.elements.link.onchange=sync;sync()
   }
  }
  const build=()=>{
   const v=values(form)
   return insert(pack,[v.dx||0,v.dy||0,v.dz||0],v)
  }
  if(edit)$('editPaste10').onclick=()=>{
   if(!form.reportValidity())return
   try{
    const [p,id]=build(),f=get(p.model,id)
    $('modal').close()
    if(flat){delete f.id;return startCut(f.type,f)}
    if(getPlane()){f.plane=frameOf(getPlane());f.z=0}
    SketchPad.open({viewer:view,camera:view.camera(),spec:f,allowBoolean:true,mesh,onApply:async next=>{
     p.model.operations[p.model.operations.length-1]=next
     return apply(p,id,true,'edit',true)
    }})
   }catch(e){q('.err',form).textContent=errorText(e)}
  }
  form.onsubmit=async e=>{
   e.preventDefault();if(waiting)return
   form.inert=true
   try{
    const [p,id]=build()
    if(await apply(p,id,false,'edit',true)){$('modal').close();switchSpecial('tab-history')}
   }catch(e){q('.err',form).textContent=errorText(e)}
   finally{form.inert=false}
  }
 }
 let partsClip=null
 async function assembly(cmd){
  if(mode!=='assembly'||waiting||$('editor')?.dataset.changed||draft||activeTool)return msg('Önce etkin işlemi bitir.',true)
  if(cmd==='paste'){
   if(!partsClip)return msg('Önce bir veya daha fazla bileşen kopyala.')
   const sourceIds=new Set(partsClip.map(c=>c.id))
   const internal=partsClip.reduce((sum,c)=>sum+(c.mate?.mode==='set'?c.mate.constraints.filter(r=>sourceIds.has(r.target)).length:0),0)
   const note=internal?'<p>'+partsClip.length+' bileşen dünya konumundan kopyalanacak. Dış referanslar ve diğer bağlantılar taşınmaz.</p>'+
    '<label class="check"><input type="checkbox" name="keepMates" checked>Seçilen parçalar arasındaki yüz ilişkilerini koru ('+internal+')</label>':
    '<p>'+partsClip.length+' bileşen dünya konumu korunarak serbest eklenecek. İlişkiler taşınmaz.</p>'
   modal('Bileşen yapıştır','<form id="partsPaste10">'+note+'<div class="fields">'+fields([['x','X öteleme',0],['y','Y öteleme',0],['z','Z öteleme',0]])+'</div><div class="err" role="alert"></div><div class="actions">'+btn('close','close','Vazgeç')+confirmBtn('Ekle')+'</div></form>')
   const form=$('partsPaste10')
   form.onsubmit=async e=>{
    e.preventDefault();if(waiting)return
    const v=values(form),p=clone(project),added=[]
    const copies=partsClip.map(item=>makeComponent(item))
    const ids=new Map(partsClip.map((item,i)=>[item.id,copies[i].id]))
    for(const [i,item] of partsClip.entries()){
     const c=copies[i]
     if(v.keepMates&&item.mate?.mode==='set')c.mate=Groups7.remap(clone(item.mate),ids,true)
     c.name=cleanName(item.name+' kopya')
     c.rotation=item.rotation.slice()
     c.position=item.position.map((x,i)=>x+[v.x,v.y,v.z][i])
     p.model.components.push(c);added.push(c.id)
    }
    form.inert=true
    try{
     if(await apply(p,added[0],true,'edit',true)){
      $('modal').close()
      if(added.length>1)Select9.set('node',added)
     }
    }catch(e){q('.err',form).textContent=errorText(e)}
    finally{form.inert=false}
   }
   return
  }
  const ids=new Set(Select9.kind()==='node'?Select9.items():[selected])
  const pack=components().filter(c=>ids.has(c.id)).map(c=>{
   const actual=mesh.components.find(x=>x.id===c.id)
   if(!actual)throw Error('Gizli bileşeni önce göster.')
   return clone({...c,position:actual.position,rotation:actual.rotation})
  })
  if(!pack.length)return
  if(cmd==='cut'){
   if(pack.length>=components().length)return msg('Montajda en az bir bileşen kalmalı.',true)
   const p=clone(project)
   for(const c of pack)if(!Groups7.beforeDelete(p,c.id))return
   p.model.components=p.model.components.filter(c=>!ids.has(c.id))
   for(const c of p.model.components)if(ids.has(c.mate?.target)){
    const actual=mesh.components.find(x=>x.id===c.id)
    if(!actual)throw Error('Bağlı bileşen konumu çözülemedi.')
    Object.assign(c,{position:actual.position,rotation:actual.rotation,mate:null})
   }
   if(!await apply(p,p.model.components[0].id,true,'edit',true))return
  }
  partsClip=pack;msg(pack.length+(cmd==='cut'?' bileşen kesildi.':' bileşen kopyalandı.'))
 }
 return {history,capture,paste,assembly,has:()=>!!clipboard}
})()
