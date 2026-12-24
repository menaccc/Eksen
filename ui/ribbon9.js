window.Ribbon9=(()=>{
'use strict'
const core=Array.from(document.querySelectorAll('#modes button:not([data-do=tab-relations26]):not([data-do=tab-motion26])'),b=>({id:b.dataset.do,show:true}))
const custom=k=>k.startsWith('custom9-')
const list=()=>commandRows().filter(([id])=>!custom(id)&&!id.startsWith('tab-')&&!['discard-part','assembly','cam','design','customize'].includes(id))
const labels=new Map(Array.from(document.querySelectorAll('#modes button'),b=>[b.dataset.do,b.textContent]))
let state=core
const barLabels={quick:'Hızlı erişim',tools:'Komut şeridi',modes:'Sekme çubuğu',view:'Görünüm araçları',status:'Durum çubuğu'}
const bars=Object.keys(barLabels)
function applyBars(prefs){
 for(const id of bars)document.body.classList.toggle('hide9-'+id,!prefs[id])
}
function editBars(form){
 const wrap=document.createElement('section')
 wrap.id='bars9'
 wrap.innerHTML='<h3>Araç çubukları</h3>'+bars.map(id=>'<label><input type="checkbox" value="'+id+'"> '+barLabels[id]+'</label>').join('')+'<button type="button" id="resetBars9">Tümünü göster</button>'
 form.prepend(wrap)
 const fields=qa('input',wrap)
 fields.forEach(b=>b.checked=!document.body.classList.contains('hide9-'+b.value))
 const reset=()=>fields.forEach(b=>b.checked=true)
 $('resetBars9').onclick=reset
 return {reset,read:()=>Object.fromEntries(fields.map(b=>[b.value,b.checked]))}
}
function applyTabs(rows){
 state=rows
 const nav=$('modes')
 qa('[data-do^="custom9-"]',nav).forEach(x=>x.remove())
 for(const r of rows){
  let b=q('[data-do="'+r.id+'"]',nav)
  if(custom(r.id)){b=document.createElement('button');b.textContent=r.title;b.dataset.do=r.id}
  if(!b)continue
  b.hidden=!r.show;nav.appendChild(b)
  if(r.id==='assembly')for(const id of ['tab-relations26','tab-motion26']){
   const extra=q('[data-do="'+id+'"]',nav)
   if(extra)nav.appendChild(extra)
  }
 }
}
async function load(){
 try{applyBars((await api('prefs9',{op:'get',group:'bars'})).value)}
 catch{msg('Araç çubukları okunamadı.',true)}
 try{applyTabs((await api('prefs9',{op:'get',group:'tabs'})).value)}
 catch{applyTabs(core);msg('Sekme tercihleri okunamadı.',true)}
}
function show(){
 const r=state.find(x=>x.id===ribbonPage)
 if(!r||!custom(r.id))return false
 $('tools').innerHTML=startBar()
 const choices=new Map(list().map(x=>[x[0],x]))
 $('tools').innerHTML+=r.cmds.map(id=>{
  const found=choices.get(id)
  return found?btn(id,found[1]||'layer',esc(found[2]),'',found[2]):btn('','lock',esc(id),'','Bu seçimde kullanılamıyor',true)
 }).join('')+btn('customize','sliders','Düzenle')
 return true
}
function select(id){
 if(!state.some(r=>r.id===id&&r.show))return
 if(mode==='cam')goDesign()
 ribbonPage=id;syncDesktop();show();$('tools').scrollLeft=0
}
function editor(form){
 const barEditor=editBars(form)
 const commands=list().sort((a,b)=>a[2].localeCompare(b[2],'tr'))
 const names=new Map(commands.map(x=>[x[0],x[2]]))
 let rows=clone(state),selected=rows.find(r=>custom(r.id)&&r.id===ribbonPage)||rows.find(r=>custom(r.id))
 const box=q('.tabChoices',form)
 box.insertAdjacentHTML('afterend',`<div class="tab9edit"><div><input id="newTab9" type="text" placeholder="Özel sekme adı" maxlength="40"><button type="button" id="addTab9" class="secondary">Sekme ekle</button></div><div id="tab9Commands"><select id="tabCmd9" aria-label="Komut">${commands.map(c=>'<option value="'+esc(c[0])+'">'+esc(c[2])+'</option>').join('')}</select><button id="addCmd9" type="button">Komut ekle</button></div><section id="tabCmdList9"></section></div><div id="tabError9" role="alert" class="err"></div>`)
 const err=$('tabError9')
 const ctl=(id,t,hint)=>'<button type="button" data-tab9="'+id+'" title="'+hint+'">'+t+'</button>'
 function draw(){
  box.innerHTML=rows.map(r=>'<div class="tab9row '+(r===selected?'pick9':'')+'"><label><input type="checkbox" value="'+r.id+'" '+(r.show?'checked':'')+'>'+esc(labels.get(r.id)||'')+'</label>'+
   (custom(r.id)?'<input class="tabName9" type="text" maxlength="40" value="'+esc(r.title)+'">'+ctl('select','Komutlar','Komutları düzenle'):'')+
   ctl('up','↑','Öne al')+ctl('down','↓','Arkaya al')+(custom(r.id)?ctl('remove','×','Sekmeyi kaldır'):'')+'</div>').join('')
  $('tab9Commands').hidden=!selected
  $('tabCmdList9').innerHTML=(selected?.cmds||[]).map(k=>'<div>'+esc(names.get(k)||k)+ctl('cmd-up','←','Öne al')+ctl('cmd-down','→','Arkaya al')+ctl('cmd-drop','×','Kaldır')+'</div>').join('')
 }
 function swap(arr,i,d){
  const j=i+d
  if(j>=0&&j<arr.length)[arr[i],arr[j]]=[arr[j],arr[i]]
 }
 form.addEventListener('click',e=>{
  const b=e.target.closest('[data-tab9]')
  if(!b)return
  const action=b.dataset.tab9
  if(action.startsWith('cmd-')){
   const i=Array.from($('tabCmdList9').children).indexOf(b.parentNode)
   if(action==='cmd-drop')selected.cmds.splice(i,1)
   else swap(selected.cmds,i,action==='cmd-up'?-1:1)
  }else{
   const i=Array.from(box.children).indexOf(b.parentNode)
   if(action==='select')selected=rows[i]
   else if(action==='remove'){
    const old=rows.splice(i,1)[0]
    if(old===selected)selected=rows.find(x=>custom(x.id))
   }else swap(rows,i,action==='up'?-1:1)
  }
  err.textContent='';draw()
 })
 box.oninput=e=>{
  const i=Array.from(box.children).indexOf(e.target.closest('.tab9row'))
  if(e.target.type==='checkbox')rows[i].show=e.target.checked
  else rows[i].title=e.target.value.trim()
  err.textContent=''
 }
 $('addTab9').onclick=()=>{
  const title=$('newTab9').value.trim()
  if(!title||rows.some(x=>(labels.get(x.id)||x.title).toLocaleLowerCase('tr-TR')===title.toLocaleLowerCase('tr-TR'))){err.textContent='Benzersiz bir sekme adı gir.';return}
  if(rows.length>=core.length+16){err.textContent='En fazla 16 özel sekme oluşturabilirsin.';return}
  selected={id:'custom9-'+crypto.randomUUID().replaceAll('-','').slice(0,12),show:true,title,cmds:[]}
  rows.push(selected);$('newTab9').value='';err.textContent='';draw();box.scrollTop=box.scrollHeight
 }
 $('addCmd9').onclick=()=>{
  const id=$('tabCmd9').value
  if(!selected||selected.cmds.includes(id))return
  if(selected.cmds.length>=40){err.textContent='Bir sekmeye en fazla 40 komut eklenebilir.';return}
  selected.cmds.push(id);err.textContent='';draw()
 }
 draw()
 return {reset(){barEditor.reset();rows=clone(core);selected=null;err.textContent='';draw()},
 async save(other={}){
  const all=rows.map(x=>(labels.get(x.id)||x.title).trim().toLocaleLowerCase('tr-TR'))
  if(all.includes('')||new Set(all).size!==rows.length)throw Error('Benzersiz bir sekme adı gir.')
  const result=await api('prefs9',{op:'put',group:'workspace',value:{...other,tabs:rows,bars:barEditor.read()}})
  applyTabs(result.value.tabs)
  applyBars(result.value.bars)
  if(mode!=='cam'){
   if(custom(ribbonPage)&&!state.some(r=>r.show&&r.id===ribbonPage))ribbonPage='design'
   if(custom(ribbonPage))show()
   syncDesktop()
  }
 }}
}
return {editor,load,show,select,custom}
})()
