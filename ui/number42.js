/* Temporary hole numbers live only in this preview. No project IDs are rewritten. */
;window.Number42=(()=>{
 'use strict'
 function holes(m){
  return (m.features||[]).filter(f=>f.type==='hole'&&!f.node?.off&&[f.x,f.y,f.d].every(Number.isFinite))
 }
 function available(){
  return mode==='design'&&!waiting&&!componentSession&&!draft&&!edgeTool&&!!project?.model?.stock&&!$('editor')?.dataset.changed&&holes(project.model).length>0
 }
 function parse(s,n){
  const word=s.trim().toLocaleLowerCase('tr-TR')
  if(!/^\d+(?:(?:\s*(?:,|;|\+|&|\bve\b)\s*|\s+)\d+)*$/.test(word))throw Error('Numaraları “2 ve 4” şeklinde yaz.')
  const ids=[...new Set(word.match(/\d+/g).map(Number))]
  if(ids.some(x=>!Number.isInteger(x)||x<1||x>n))throw Error('1 ile '+n+' arasında bir delik seç.')
  return ids
 }
 function change(model,text,d){
  const next=clone(model),list=holes(next),ids=parse(text,list.length)
  if(!Number.isFinite(d)||d<=0)throw Error('Pozitif bir çap gir.')
  for(const i of ids)list[i-1].d=d
  return {next,ids}
 }
 function marks(v,ctx,list,chosen){
  const used=[]
  ctx.save();ctx.font='bold 12px Segoe UI';ctx.textAlign='center';ctx.textBaseline='middle'
  list.forEach(({x,y},k)=>{
   const p=v.project([x,y,0]),i=k+1
   if(p[0]<0||p[0]>v.W||p[1]<0||p[1]>v.H)return
   let u=p[0],w=p[1]
   for(let j=0;j<90;j++){
    const a=(j%8)*Math.PI/4-Math.PI/4,r=19+Math.floor(j/8)*23
    u=Math.max(14,Math.min(v.W-14,p[0]+r*Math.cos(a)))
    w=Math.max(14,Math.min(v.H-14,p[1]+r*Math.sin(a)))
    if(used.every(([x,y])=>Math.hypot(x-u,y-w)>24))break
   }
   used.push([u,w])
   const color=chosen.includes(i)?'#098052':'#105285'
   ctx.lineWidth=1.6;ctx.strokeStyle=color;ctx.beginPath();ctx.moveTo(p[0],p[1]);ctx.lineTo(u,w);ctx.stroke()
   ctx.fillStyle=color;ctx.beginPath();ctx.arc(u,w,11.5,0,Math.PI*2);ctx.fill()
   ctx.strokeStyle='white';ctx.stroke();ctx.fillStyle='white';ctx.fillText(String(i),u,w)
  })
  ctx.restore()
 }
 function open(){
  if(!available())return
  const origin=project,base=mesh,list=holes(origin.model)
  modal('Delikleri seç','<form id="numbers42" class="pane chat26">'+
   '<p>Hangi delikler değişsin? Numaraları seç veya “2 ve 4” yaz. Yalnız bağımsız üst yüz delikleri listelenir.</p>'+
   '<canvas style="display:block;width:100%;height:270px;touch-action:none;background:white" width="620" height="270" aria-label="Numaralı delikler"></canvas>'+
   '<div id="keys42" style="display:flex;gap:5px;flex-wrap:wrap;max-height:94px;overflow:auto;margin:8px 0"></div>'+
   '<div class="fields"><label class="field">Delik numaraları<input name="picked" placeholder="2 ve 4" required></label>'+
   '<label class="field">Yeni çap (mm)<input name="diameter" type="number" min="0.001" step="any" required></label></div>'+
   '<p role="status" class="detail"></p><div class="actions">'+btn('close','close','Vazgeç')+
   '<button type="submit">Önizle</button><button id="commit42" class="primary" type="button" disabled>Uygula</button></div></form>')
  const f=$('numbers42'),input=f.elements.picked,d=f.elements.diameter,status=f.querySelector('[role=status]'),save=$('commit42'),dlg=$('modal')
  const viewer=new CadView(f.querySelector('canvas')),buttons=[]
  let store=null,chosen=[],rev=0
  const live=()=>dlg.open&&f.isConnected&&project===origin
  const show=(m,data,fit=false)=>{viewer.setModel(m,true);viewer.setMesh(data,fit);if(fit)viewer.setView('top')}
  viewer.overlay=(ctx,v)=>marks(v,ctx,list,chosen)
  viewer.setGrid(false);show(origin.model,base,true)
  dlg.addEventListener('close',()=>{rev++;viewer.destroy()},{once:true})
  function reset(){
   rev++;save.disabled=true
   if(store){store=null;show(origin.model,base)}
   try{chosen=parse(input.value,list.length)}catch{chosen=[]}
   for(const [i,b] of buttons.entries()){
    b.className=chosen.includes(i+1)?'primary':'secondary'
    b.setAttribute('aria-pressed',String(chosen.includes(i+1)))
   }
   status.textContent=chosen.length?chosen.length+' delik seçildi. Çapı girip önizle.':'Numara seç.'
   viewer.invalidate(false)
  }
  list.forEach((h,i)=>{
   const b=document.createElement('button')
   b.type='button';b.textContent=(i+1)+' · Ø'+nice(h.d)
   b.onclick=()=>{
    input.value=(chosen.includes(i+1)?chosen.filter(n=>n!==i+1):[...chosen,i+1]).join(' ve ')
    reset()
   }
   $('keys42').append(b);buttons.push(b)
  })
  f.oninput=reset
  f.onsubmit=async e=>{
   e.preventDefault();reset()
   const token=rev
   try{
    const {next,ids}=change(origin.model,input.value,d.valueAsNumber)
    status.textContent='Geometri denetleniyor…'
    const data=await api('mesh',{model:next})
    if(!live()||token!==rev)return
    const after=holes(data.model)
    if(after.length!==list.length||after.some((h,i)=>h.id!==list[i].id||Math.abs(h.d-(ids.includes(i+1)?d.valueAsNumber:list[i].d))>1e-6))throw Error('Ölçü bir bağıntıyla yönetiliyor. Bağıntıyı kontrol et.')
    show(data.model,data.mesh);store={data,next};save.disabled=false
    status.textContent=ids.join(', ')+' numaralı delikler · Ø'+nice(d.valueAsNumber)+' mm. Onay bekleniyor.'
   }catch(e){if(live()&&token===rev)status.textContent=errorText(e)}
  }
  save.onclick=async()=>{
   if(!store||!live()||waiting)return
   const p=clone(origin);p.model=store.next
   if(await apply(p,selected,false,'edit',false,store.data)){dlg.close();msg('Seçili deliklerin çapı güncellendi.')}
  }
  reset();input.focus()
 }
 return {holes,available,parse,change,open}
})()
