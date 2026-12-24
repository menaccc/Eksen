/* Local, bounded language-to-CAD with an isolated preview. */
window.Chat26=(()=>{
'use strict'
function open(){
 if(waiting||componentSession)return msg('Önce açık parça düzenlemesini bitir.',true)
 const dlg=$('modal')
 modal('Sohbetle çiz',`<form class="pane chat26" id="chat26Form">
 <p class="detail">Türkçe tarifini yaz. Yerel komutlar: V6 fastback konsepti, ölçülü plaka ve flanş.</p>
 <div class="actions"><button type="button" data-example="car">V6 Fastback</button><button type="button" data-example="plate">Dört delikli plaka</button><button type="button" data-example="flange">Kademeli flanş</button></div>
 <div id="chat26History" aria-live="polite" aria-label="Sohbet"></div>
 <canvas id="chat26Canvas" width="620" height="245" hidden aria-label="Döndürülebilir CAD önizlemesi"></canvas>
 <details id="chat26Hint"><summary>Ölçü revizyonu örnekleri</summary><p>Boyu 4600 yap · Aks aralığını 2800 yap · Delikleri 6 yap · Kalınlığı 8 yap</p></details>
 <label class="field">Mesaj<textarea id="chat26Input" rows="2" maxlength="1200" placeholder="Bana V6 motorlu bir fastback araba yap" required></textarea></label>
 <div id="chat26Status" class="detail" aria-live="polite">Önizleme mevcut dosyayı değiştirmez.</div>
 <div class="actions">${btn('close','close','Kapat')}<button type="submit" id="chat26Send" class="primary">Çiz / düzenle</button><button type="button" id="chat26Adopt" disabled>Yeni sekmeye al</button></div>
 </form>`)
 const f=$('chat26Form'),input=$('chat26Input'),output=$('chat26History'),status=$('chat26Status'),canvas=$('chat26Canvas'),use=$('chat26Adopt'),send=$('chat26Send')
 if(window.Number42?.available()){
  const pick=document.createElement('button')
  pick.type='button';pick.textContent='Parçadaki delikleri numarala';pick.id='holes42'
  f.querySelector('.actions').prepend(pick)
  pick.onclick=()=>{if(!active){viewer?.destroy();viewer=null;Number42.open()}}
 }
 let ctx=null,current=null,examples=null,viewer=null,active=false
 const live=()=>f.isConnected&&dlg.open
 function say(who,content){
  const row=document.createElement('div');row.dataset.side=who
  const text=document.createElement('p');text.textContent=content;row.append(text);output.append(row)
  while(output.children.length>24)output.firstElementChild.remove()
  output.scrollTop=output.scrollHeight
 }
 function resetStatus(s){status.dataset.ms='';status.dataset.engine='';status.textContent=s}
 dlg.addEventListener('close',()=>{viewer?.destroy();viewer=null;current=null;ctx=null},{once:true})
 for(const button of f.querySelectorAll('[data-example]')){
  button.onclick=async()=>{
   try{
    examples??=await api('chat26',{op:'examples'})
    if(live()&&!active){input.value=examples[button.dataset.example];input.focus()}
   }catch(e){if(live())say('eksen',errorText(e))}
  }
 }
 input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();if(!active)f.requestSubmit()}})
 f.onsubmit=async e=>{
  e.preventDefault()
  const text=input.value.trim()
  if(active||!text)return
  active=send.disabled=true;use.disabled=true;input.value='';say('user',text);resetStatus('Geometri hazırlanıyor…')
  const start=performance.now()
  try{
   const r=await api('chat26',{text,context:ctx})
   if(!live())return
   if(r.requiresInput){
    say('eksen',r.reply);resetStatus(current?'Yeni istek uygulanmadı; son geçerli önizleme duruyor.':'Henüz model oluşturulmadı.')
    return
   }
   canvas.hidden=false
   if(!viewer){viewer=new CadView(canvas);viewer.setGrid(false)}
   viewer.paints=new Map((r.project.display?.look?.paints||[]).map(([k,v])=>[k,[1,3,5].map(i=>parseInt(v.slice(i,i+2),16))]))
   viewer.style=r.project.display?.look?.style||'edges'
   viewer.setModel(r.project.model);viewer.setMesh(r.mesh,true);viewer.setView('iso')
   await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
   if(!live())return
   ctx=r.context;current=r;say('eksen',r.reply)
   const ms=performance.now()-start
   status.dataset.ms=String(ms);status.dataset.engine=String(r.totalMs)
   status.textContent='Mesajdan önizlemeye: '+nice(ms/1000)+' sn · '+(r.context.family==='fastback'?'3B ve yan görünüm arasında geçebilirsin.':'Yeni sekmeye alabilirsin.')
  }catch(e){if(live()){say('eksen',errorText(e));resetStatus('İşlem tamamlanmadı.')}}
  finally{if(live()){active=send.disabled=false;use.disabled=!current;input.focus()}}
 }
 const iso=document.createElement('button');iso.type='button';iso.textContent='3B görünüm';iso.id='chat26Iso'
 iso.onclick=()=>viewer?.setView('iso')
 const side=document.createElement('button');side.type='button';side.textContent='Yan görünüm'
 side.onclick=()=>viewer?.setView('front')
 const viewButtons=document.createElement('div');viewButtons.className='actions';viewButtons.append(iso,side);canvas.after(viewButtons)
 use.onclick=async()=>{
  if(active||!current)return
  const r=current;f.inert=true
  try{
   if(await Documents.newPart(r.project,{model:r.project.model,mesh:r.mesh})){dlg.close();msg('CAD modeli yeni sekmede açıldı. Önceki dosya değişmedi.')}
  }catch(e){if(live())say('eksen',errorText(e))}
  finally{f.inert=false}
 }
 input.focus()
}
return {open}
})()
