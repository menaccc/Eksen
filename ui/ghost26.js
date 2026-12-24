/* Temporary assembly visibility. No material, model, camera or history edits. */
;window.Ghost26=(()=>{
 'use strict'
 const manual=new Set()
 let owner=null,mate=null
 const target=()=>mate?.a?.component??mate?.b?.component
 const has=id=>!!view?.ghost26?.has(id)
 const enabled=s=>s.a&&s.b?s.ghostPreview26??manual.has(s.a.component):s.ghostPick26!==false
 const label=on=>on?'Şeffaflığı kaldır':'Şeffaflaştır'
 const hint=on=>on?'Parçayı önceki görünümüne döndür':'Parçayı şeffaflaştır ve arkasındaki yüzleri seç'
 function tools(){
  const on=has(target()??selected)
  return '<button type="button" data-do="ghost26-toggle" class="ghost26Toggle" aria-pressed="'+on+'" title="'+hint(on)+'">'+
   I('eye')+'<span>'+label(on)+'</span></button>'+
   '<button type="button" data-do="ghost26-clear" class="ghost26Clear" title="Tüm parçaları önceki görünümüne döndür"'+(manual.size&&!mate?'':' hidden')+'>'+
   I('reset')+'Tümünü<br>geri getir</button>'
 }
 function control(s){
  const pair=s.a&&s.b
  return '<label class="ghost26Field" title="'+(pair?'Sadece önizleme sırasında geçerlidir':'İlk parçanın arkasındaki yüzü tek tıkla seç')+'">'+
   '<input type="checkbox" name="'+(pair?'ghostPreview26':'ghostPick26')+'" '+(enabled(s)?'checked':'')+'>'+
   (pair?'Hareketli parçayı şeffaf göster':'İlk seçimde parçayı şeffaflaştır')+'</label>'
 }
 function publish(){
  const next=new Set(manual),id=target()
  let skip=null
  if(id!=null){
   if(enabled(mate)){
    next.add(id)
    if(!mate.a||!mate.b)skip=id
   }else next.delete(id)
  }
  if(view){
   // These are display and picking overrides on the main viewport only.
   // The projected triangle cache is independent of both.
   view.ghost26=next.size?next:null
   view.ghostSkip26=skip
   view.hoverFace=null
   view.changed=true
   view.invalidate(false)
  }
  const button=document.querySelector('#tools .ghost26Toggle')
  if(button){
   const on=has(id??selected)
   button.setAttribute('aria-pressed',String(on))
   button.title=hint(on)
   button.querySelector('span').textContent=label(on)
  }
  const reset=document.querySelector('#tools .ghost26Clear')
  if(reset)reset.hidden=!manual.size||!!mate
  document.dispatchEvent(new Event('ghost26change'))
 }
 function clear(){
  owner=null
  if(!mate&&!manual.size)return
  manual.clear()
  mate=null
  publish()
 }
 function sync(){
  const current=mode==='assembly'?project:null
  if(owner===current)return
  clear()
  owner=current
 }
 function toggle(id=selected){
  sync()
  if(!owner||!components().some(c=>c.id===id))return false
  if(manual.has(id))manual.delete(id)
  else manual.add(id)
  publish()
  return has(id)
 }
 function session(s){
  sync()
  if(!owner||!s&&!mate)return
  mate=s
  publish()
 }
 return {tools,control,has,toggle,clear,sync,session}
})()
