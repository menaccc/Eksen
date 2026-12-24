window.DxfProfile=(()=>{
'use strict'
function preview(base){
 const loops=[base.profile,...(base.innerProfiles||[])],points=[]
 const path=loops.map(p=>{
  if(p.type==='circle'){
   const {x,y,r}=p
   points.push([x-r,y-r],[x+r,y+r])
   return 'M'+(x-r)+' '+y+'a'+r+' '+r+' 0 1 0 '+(2*r)+' 0a'+r+' '+r+' 0 1 0 '+(-2*r)+' 0Z'
  }
  points.push(...p.points)
  return 'M'+p.points.map(([x,y])=>x+' '+y).join('L')+'Z'
 }).join('')
 const x=points.map(p=>p[0]),y=points.map(p=>p[1]),w=Math.max(...x)-Math.min(...x),h=Math.max(...y)-Math.min(...y)
 const border=Math.max(w,h)*.08
 const box=[Math.min(...x)-border,-Math.max(...y)-border,w+2*border,h+2*border]
 return '<svg role="img" aria-label="DXF profili" viewBox="'+box.join(' ')+'"><path d="'+path+'" transform="scale(1 -1)" fill-rule="evenodd" fill="#bfdbf7" stroke="#175a99" vector-effect="non-scaling-stroke" stroke-width="1.6"/></svg>'
}
async function open(file,newTab=false,opened=null){
 if(waiting||(!project&&!$('empty9'))||q('.dxfDialog'))return
 if(componentSession)return msg('Önce montaja dön.')
 if(!file){
  const picker=document.createElement('input')
  picker.type='file';picker.accept='.dxf'
  picker.onchange=()=>{if(picker.files[0])open(picker.files[0])}
  picker.click();return
 }
 if(!/\.dxf$/i.test(file.name)||!file.size||file.size>1048576)return msg('En fazla 1 MB olan bir metin DXF dosyası seç.',true,5000)
 const name=cleanName(file.name.slice(0,-4))
 const d=document.createElement('dialog')
 d.className='dxfDialog'
 d.innerHTML='<h2>DXF profili<button type="button" title="Kapat">'+I('close')+'</button></h2>'+
 '<form><strong>'+esc(file.name)+'</strong><div class="dxfPreview"></div><div class="dxfInfo"></div>'+
 '<div class="fields"><label class="field">Kaynak birimi<select name="unit"><option value="auto">Dosyadan</option><option>mm</option><option>cm</option><option>m</option><option value="in">İnç</option><option value="ft">Fit</option></select></label>'+
 '<label class="field">Kalınlık<div class="num"><input type="number" name="depth" value="10" min=".01" max="2000" step="any" required><span>mm</span></div></label></div>'+
 '<label class="check"><input type="checkbox" name="center" checked>Profili XY merkezine taşı</label>'+
 '<label class="check"><input type="checkbox" name="reverse">Ters yönde uzat (+Z)</label>'+
 '<div class="err" role="alert"></div><div class="actions"><button type="button">Vazgeç</button><button type="submit" class="primary" disabled>Katı oluştur</button></div></form>'
 document.body.append(d);d.showModal()
 const f=d.querySelector('form'),el=f.elements,output=d.querySelector('.dxfPreview'),info=d.querySelector('.dxfInfo')
 const error=d.querySelector('.err'),submit=d.querySelector('[type=submit]')
 let result=null,version=0,pending=false
 const read=file.text()
 async function load(){
  const check=++version
  result=null;submit.disabled=true;output.textContent='Profil denetleniyor…';info.textContent=error.textContent=''
  try{
   const source=await read
   if(!d.open||version!==check)return
   const response=await api('dxf-profile',{source,unit:el.unit.value,center:el.center.checked})
   if(!d.open||version!==check)return
   const {model,bounds,unit,assumed}=response
   output.innerHTML=preview(model.base)
   const size=bounds[1].map((n,i)=>nice(n-bounds[0][i])).join(' × ')+' mm'
   info.textContent=size+' · '+(model.base.innerProfiles?.length||0)+' iç kontur · '+(assumed?'Birim belirtilmemiş, mm alındı':'Kaynak birimi '+unit)
   result=model;submit.disabled=false
  }catch(e){if(check===version){output.textContent='Profil alınamadı';error.textContent=errorText(e)}}
 }
 el.unit.onchange=el.center.onchange=load
 for(const b of d.querySelectorAll('[type=button]'))b.onclick=()=>d.close()
 f.onsubmit=async e=>{
  e.preventDefault()
  if(!result||pending||(!newTab&&!canReplace()))return
  pending=true;submit.disabled=true;error.textContent='';d.inert=true
  const p={name,model:clone(result),cam:{...baseCam,op:'profile'}}
  p.model.base.length=el.depth.valueAsNumber*(el.reverse.checked?-1:1)
  try{
   p.links9=[await PackLinks9.capture(file)]
   pause()
   if(newTab){
    if(!opened)p.name=cleanName(name.slice(0,55)+' kopya')
    if(await Documents.newPart(p)){d.close();if(opened)await opened({unit:el.unit.value,center:el.center.checked,depth:el.depth.valueAsNumber,reverse:el.reverse.checked})}
   }else if(await apply(p,'stock',true,'reset',true)){
    d.close();dirty=true;nameBar()
    Documents.opened(file,{unit:el.unit.value,center:el.center.checked,depth:el.depth.valueAsNumber,reverse:el.reverse.checked})
   }
  }catch(e){error.textContent=errorText(e)}
  finally{pending=false;d.inert=false;submit.disabled=false}
 }
 d.oncancel=e=>{if(pending)e.preventDefault()}
 d.onclose=()=>d.remove()
 await load()
}
return {open,preview}
})()
