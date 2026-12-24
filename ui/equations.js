/* Equations are parsed only by the local Python driver. */
window.Equations=(()=>{
 'use strict'
 studioIcons.equations='M6 20h1c3 0 3-3 4-8l1-5c.5-2 1-3 3-3h2M6 10h10M15 15l5 5m0-5-5 5'
 const supported=(m=model())=>!!m?.stock&&['rect','disc'].includes(m.stock.type)&&!m.components
 const tools=()=>btn('equations','equations','Denklemler','','Genel değişkenler ve bağlı ölçüler',!supported())
 const variableLimit=32,linkLimit=128
 const belongs=(target,id)=>target.slice(0,target.lastIndexOf('.'))===id
 const fmt=n=>Number.isFinite(n)?Number(n.toPrecision(10)).toLocaleString('tr-TR',{maximumFractionDigits:8}):'—'
 const labels={w:'Genişlik',h:'Yükseklik',t:'Kalınlık',r:'Köşe yarıçapı',x:'Merkez X',y:'Merkez Y',d:'Çap',depth:'Derinlik'}
 function dimensions(m){
  const items=new Map()
  const add=(id,label,obj,keys)=>{
   for(const key of keys){
    const dimension=obj.type==='disc'&&key==='w'?'Çap':labels[key]
    items.set(id+'.'+key,{label:label+' · '+dimension,value:obj[key]})
   }
  }
  const disc=m.stock.type==='disc'
  add('stock',disc?'Disk':'Plaka',m.stock,disc?['w','t']:['w','h','t','r'])
  const counts={hole:0,pocket:0}
  for(const f of m.features||[]){
   const hole=f.type==='hole',keys=hole?['x','y','d']:['x','y','w','h','r']
   if(!f.through)keys.push('depth')
   add(f.id,(hole?'Delik ':'Cep ')+String(++counts[f.type]).padStart(2,'0'),f,keys)
  }
  return items
 }
 function decorate(form,id){
  const links=model().equations?.links
  if(!links||!id)return
  for(const {target,expr,off} of links){
   if(off)continue
   if(!belongs(target,id))continue
   const key=target.slice(target.lastIndexOf('.')+1),input=form.elements.namedItem(key)
   if(!input?.closest('.num'))continue
   input.readOnly=true;input.title='= '+expr
   const wrap=input.closest('.num')
   wrap.classList.add('eq-bound')
   const badge=document.createElement('button')
   badge.type='button';badge.className='eq-badge';badge.dataset.do='equations'
   badge.textContent='ƒx';badge.title='Denklemi düzenle · '+expr
   badge.setAttribute('aria-label',badge.title)
   wrap.append(badge)
   if(key==='depth'&&form.elements.through){
    form.elements.through.disabled=true
    form.elements.through.closest('label').title='Önce derinlik bağlantısını kaldırın.'
   }
  }
 }
 function removeFeature(m,id){
  const settings=m.equations
  if(!settings)return
  settings.links=settings.links.filter(link=>!belongs(link.target,id))
  if(!settings.links.length&&!settings.variables.length)delete m.equations
 }
 function open(){
  if(mode!=='design'||!supported())return msg('Denklemler plaka ve disk parçalarında kullanılabilir.')
  if(waiting||draft||edgeTool||$('editor')?.dataset.changed)return showError('Önce mevcut işlemi onayla veya Esc ile vazgeç.')
  const settings=model().equations||{variables:[],links:[]}
  const dims=dimensions(model())
  const group=(type,title,action,first)=>`<section class="eq-block">
   <header><h3>${title}</h3><button type="button" data-add="${type}">${I('plus')}${action}</button></header>
   <div class="eq-row eq-label"><span>${first}</span><span>İfade</span><span>${type==='links'?'mm':'Değer'}</span></div>
   <div id="eq-${type}"></div></section>`
  modal('Denklemler',`<form id="equationForm" autocomplete="off">
   <details class="eq-help"><summary>Birimler ve işlevler</summary>
   <p>Uzunluklar mm, cm, m veya in ile girilebilir. Sonuç mm cinsindendir. Trigonometri derecelerle çalışır. Radyan değeri için rad ekle.</p>
   <p>sqrt(25) · pow(3;2) · mutlak(-2) · sin(30) · cos(45) · tan(45) · round(2,4) · min(8;12) · max(8;12)</p>
   <p>Koşul örneği <code>eğer(boy &gt; 10 cm; 2 cm; 12 mm)</code></p>
   <p>Bağlantıyı bastırmak için ölçünün altındaki kutuyu işaretle. Son değer elle düzenlenebilir.</p></details>
   ${group('variables','Genel değişkenler','Değişken ekle','Ad')}
   ${group('links','Bağlı ölçüler','Ölçü bağla','Ölçü')}
   <div class="err" role="alert"></div>
   <div class="actions">${btn('close','close','Vazgeç')}<button type="button" id="eqCheck">Hesapla</button>${confirmBtn()}</div>
  </form>`)
  const form=$('equationForm'),error=q('.err',form)
  let preview=null
  function changed(){
   preview=null;error.textContent=''
   for(const out of qa('output',form))out.textContent='—'
  }
  function add(type,row={}){
   const root=$('eq-'+type),variable=type==='variables',limit=variable?variableLimit:linkLimit
   if(root.children.length>=limit){error.textContent='En fazla '+limit+' satır eklenebilir.';return}
   const box=document.createElement('div');box.className='eq-row'
   const target=variable?`<input aria-label="Değişken adı" name="name" type="text" maxlength="32" placeholder="boy" value="${esc(row.name||'')}" required>`:
    '<div><select aria-label="Bağlanacak ölçü" name="target" required><option value="">Ölçü seç…</option>'+
     Array.from(dims,([id,d])=>`<option value="${esc(id)}" ${row.target===id?'selected':''}>${esc(d.label)}</option>`).join('')+'</select><label class="eq-off"><input type="checkbox" name="off" '+(row.off?'checked':'')+'>Bastır</label></div>'
   const value=variable?row.value:dims.get(row.target)?.value
   box.innerHTML=target+`<input aria-label="İfade" name="expr" type="text" spellcheck="false" maxlength="192" required
     placeholder="${variable?'120':'boy / 2'}" value="${esc(row.expr??'')}">
     <output>${fmt(value)}</output><button type="button" title="Satırı sil" aria-label="Satırı sil">${I('trash')}</button>`
   q('button',box).onclick=()=>{box.remove();changed()}
   root.append(box)
   return box
  }
  for(const type of ['variables','links']){
   for(const row of settings[type])add(type,row)
   q('[data-add="'+type+'"]',form).onclick=()=>{
    const box=add(type)
    if(box){changed();q('input,select',box).focus()}
   }
  }
  form.oninput=changed
  const rows=type=>qa('#eq-'+type+' .eq-row')
  const read=(type,key)=>rows(type).map(box=>{
   const value=q('[name="'+key+'"]',box).value
   return {[key]:key==='name'?value.trim():value,expr:q('[name=expr]',box).value.trim(),...(q('[name=off]',box)?.checked?{off:true}:{})}
  })
  async function calculate(save){
   if(waiting||!form.reportValidity())return
   const p=clone(project),variables=read('variables','name'),links=read('links','target')
   if(variables.length||links.length)p.model.equations={variables,links}
   else delete p.model.equations
   form.inert=true;error.textContent=''
   try{
    if(save){
     if(await apply(p,selected,true,'edit',true,preview))$('modal').close()
    }else{
     busy(true)
     preview=await api('mesh',{model:p.model})
     const values=preview.model.equations?.variables||[],measures=dimensions(preview.model)
     rows('variables').forEach((box,i)=>q('output',box).textContent=fmt(values[i].value))
     rows('links').forEach((box,i)=>q('output',box).textContent=fmt(measures.get(links[i].target)?.value))
    }
   }catch(e){preview=null;error.textContent=errorText(e);error.scrollIntoView({block:'nearest'})}
   finally{form.inert=false;if(!save)busy(false)}
  }
  $('eqCheck').onclick=()=>calculate(false)
  form.onsubmit=e=>{e.preventDefault();calculate(true)}
 }
 return {supported,tools,open,decorate,removeFeature}
})()
