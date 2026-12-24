window.Loops9=(()=>{
 'use strict'
 async function open(){
  if(mode!=='design'||!Select9.safe())return msg('Önce parçayı düzenleme moduna geç.')
  const restore=Select9.kind()==='edge'?Select9.items():[]
  const initial=getPlane()?.id||Math.abs(Select9.kind()==='face'?Select9.items()[0]||0:0)
  modal('Döngü seç','<form id="loops9"><div class="fields"><label class="field">Yüz<select id="loopFace9"></select></label><label class="field">Döngü<select id="loopPath9"></select></label></div><canvas id="loopCanvas9"></canvas><div id="loopInfo9" role="status">Kapalı çevrimler hesaplanıyor…</div><label class="check"><input type="checkbox" id="loopAdd9" '+(restore.length?'':'disabled')+'>Mevcut kenarlara ekle</label><div class="actions">'+btn('close','close','Vazgeç')+confirmBtn('Seç')+'</div></form>')
  const d=$('modal'),f=$('loops9'),face=$('loopFace9'),path=$('loopPath9'),info=$('loopInfo9'),ok=q('button[type=submit]',f)
  const preview=new CadView($('loopCanvas9'))
  preview.setModel(model());preview.setMesh(mesh,true)
  d.addEventListener('close',()=>preview.destroy(),{once:true})
  ok.disabled=true;f.onsubmit=e=>e.preventDefault()
  try{
   const {loops}=await api('loops9',{model:model()})
   if(!d.open||!f.isConnected)return
   if(!loops.length)throw Error('Kapalı bir kenar döngüsü bulunamadı.')
   const numbers=[...new Set(loops.map(r=>r.face))],ids=new Set(mesh.edgeIds)
   const picked=restore.length?loops.find(l=>l.edges.includes(restore[0])):null
   face.innerHTML=numbers.map(id=>'<option value="'+id+'">Yüz '+id+' · '+loops.filter(l=>l.face===id).length+' döngü</option>').join('')
   if(numbers.includes(initial))face.value=initial
   else if(picked)face.value=picked.face
   let selected
   function show(){
    selected=loops[+path.value]
    if(!selected||selected.edges.some(i=>!ids.has(i))){ok.disabled=true;info.textContent='Kenarlar eşleşmedi.';return}
    ok.disabled=false
    preview.setEdges(selected.edges)
    info.textContent=selected.edges.length+' kenar · '+nice(selected.length)+' mm'
   }
   function populate(){
    const items=loops.map((r,i)=>[r,i]).filter(([r])=>r.face===+face.value)
    path.innerHTML=items.map(([r,i],n)=>'<option value="'+i+'" data-outer="'+r.outer+'" data-length="'+r.length+'">'+(r.outer?'Dış':'İç')+' · '+(n+1)+' · '+nice(r.length)+' mm</option>').join('')
    const plane=mesh.planes.find(p=>p.id===+face.value)
    if(plane)preview.faceNormal(plane)
    else preview.setView('iso')
    if(picked&&picked.face===+face.value)path.value=loops.indexOf(picked)
    show()
   }
   face.onchange=populate;path.onchange=show;populate()
   f.onsubmit=e=>{
    e.preventDefault()
    if(ok.disabled)return
    const old=$('loopAdd9').checked?restore:[]
    d.close();if(getPlane())resetTool()
    Select9.set('edge',[...old,...selected.edges])
   }
  }catch(e){info.textContent=errorText(e);ok.disabled=true}
 }
 return {open}
})()
