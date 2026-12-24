/* CAM operations on the actual solid. No feature reconstruction, no rectangular proxy. */
;window.Complex37=(()=>{
 'use strict'
 const kinds={
  contour37:['Serbest dış kontur','profile','Dış sınırı izle','Tam derinlikte parça ayrılabilir. Bağlama köprüleri eklenmez.'],
  pocket37:['Serbest cep','pocket','Kapalı cepleri boşalt','Düz tabanlı cepleri ve adaların çevresini işler. Dar köşelerde malzeme kalabilir.'],
  surface37:['3B yüzey finişi','shade','Yüzeyi takip et','Üstten erişilen yüzeyi küre uçla tarar. Önceden kaba işlenmiş parça gerekir.'],
  rough37:['Katmanlı kaba işleme','layer','Z seviyelerinde tara','Kütüğü katman katman işler. Kütük eklemezsen parçanın sınır kutusunu kullanır.']
 }
 const directions={auto:'Otomatik','+z':'Üst (+Z)','-z':'Alt (−Z)','+y':'Arka (+Y)','-y':'Ön (−Y)','+x':'Sağ (+X)','-x':'Sol (−X)'}
 const placement=()=>AutoCam36.surface()?.camPlacement
 const active=()=>!!placement()?.complexOps
 const title=()=>kinds[camWork.op][0]
 const defaults=op=>({op,tool:6,safe:5,stepdown:2,stepover:op==='surface37'?25:40,
  feed:600,plunge:150,rpm:10000,allowance:op==='rough37'?.25:0,tolerance:.05,axis:'x'})
 const valid=p=>Object.hasOwn(directions,p.direction)&&Array.isArray(p.complexOps)&&p.complexOps.length>0&&
  p.complexOps.every(op=>typeof op==='string'&&Object.hasOwn(kinds,op))
 function properties(p){
  const source=p?.complex37
  if(!source||!Object.hasOwn(directions,source.direction)||!Object.hasOwn(kinds,source.op))return {}
  const setups={}
  for(const op of Object.keys(kinds)){
   const row=source.setups?.[op]
   if(row?.op!==op||!['x','y'].includes(row.axis))continue
   const clean=defaults(op)
   if(!Object.keys(clean).every(k=>typeof clean[k]!=='number'||Number.isFinite(row[k])))continue
   for(const k of Object.keys(clean))clean[k]=row[k]
   setups[op]=clean
  }
  return {complex37:{direction:source.direction,op:source.op,setups}}
 }
 let links=false
 function start(op,auto=false){
  const choices=placement().complexOps
  if(op&&!choices.includes(op))return
  const old=project.complex37
  const current=op||(choices.includes(old?.op)?old.op:choices[0])
  clearPlan()
  mode='cam'
  camWork=clone(old?.setups?.[current]||defaults(current))
  if(!op)links=false
  render()
  $('right').scrollTop=0
  return run(auto&&!old)
 }
 function update(){
  const calculating=$('calc')?.disabled
  $('tools').innerHTML=btn('design','cube','Tasarıma dön')+'<b></b>'+(window.Blank44?.button()||'')+
   btn('calc','cam','Takım yolu<br>hesapla','','Takım yolu hesapla',calculating)+
   btn('machines39','tree','Tezgâh<br>seç','','Tezgâh kütüphanesi',calculating)+
   btn('audit','sliders','Tezgâh ve<br>bağlama','','Tezgâh ve bağlama',calculating)+
   btn('links37','eye','Geçişleri<br>'+(links?'gizle':'göster'),links?'active':'','Hızlı hareket ve dalış çizgileri')+
   btn('reset','reset','Başa sar','','',!plan)+'<span class="grow"></span>'+
   btn('exp-path','save','FreeCAD + CAM','','',!plan)+btn('code','code','G-code','secondary','',!plan)+btn('cnc43','out','.cnc aktar','secondary','USB veya ağ klasörüne .cnc aktar',!plan)
  const el=$('summary37')
  if(!el)return
  const time=plan?Math.round(plan.seconds):0
  el.innerHTML=plan?'<div class="pass37">'+I('check')+'Geometri denetlendi</div>'+
   kv('Yol sayısı',plan.passes)+
   kv('NC satırı',String(plan.gcode?.trim().split(/\r?\n/).length||0))+
   (['fanuc_iso','sinumerik_iso'].includes(plan.post)?kv('Blok aralığı','N'+(plan.gcode.match(/^N(\d+)\s/m)?.[1]||'—')):'')+kv('Kesme yolu',nice(plan.length)+' mm')+
   kv('Tahmini süre',Math.floor(time/60)+' dk '+time%60+' sn')+
   (project.audit?.name?kv('Tezgâh',esc(project.audit.name)):'')+kv('NC taslağı',(project.audit&&window.Machines38?.profileLabel(project.audit))||Audit.label(plan.post??'generic'))+
   kv('Tezgâh denetimi',project.audit?'Açık':'Kapalı'):
   (calculating?'Yüzey ve takım hareketleri denetleniyor…':'Takım yolu bekleniyor.')
  const stock=$('showRest42')
  if(stock)stock.disabled=calculating||!plan
  const warn=$('warnings37')
  if(warn)warn.innerHTML=(plan?.warnings||[]).map(s=>'<p>'+esc(s)+'</p>').join('')
 }
 const option=(id,label,selected)=>'<option value="'+id+'" '+(id===selected?'selected':'')+'>'+label+'</option>'
 function renderPanel(){
  const p=placement(),c=camWork
  const sel=Object.entries(directions).map(([id,t])=>option(id,t,p.direction)).join('')
  const [lo,hi]=AutoCam36.surface().bounds
  $('left').innerHTML='<h2>'+I('layer')+' Operasyonlar</h2>'+(window.Blank44?.card()||'')+'<div class="ops">'+p.complexOps.map(k=>{
   const [t,i,h]=kinds[k]
   return btn('mill-'+k,i,'<span><b>'+t+'</b><small>'+h+'</small></span>',c.op===k?'active':'',t)
  }).join('')+'</div><section class="pane"><h3>İş parçası</h3>'+AutoCam36.status()+
    '<label class="field full">İşleme yönü<select id="side37">'+sel+'</select></label>'+
    kv('Sıfır','G54 · üst merkez')+'<div class="size37">'+hi.map((x,i)=>nice(x-lo[i])).join(' × ')+' mm</div></section>'+
    '<span class="grow"></span><div class="footblock"><h3>Takım yolu</h3><div id="summary37" role="status"></div></div>'
  $('side37').onchange=e=>AutoCam36.orient37(e.target.value)
  const ball=c.op==='surface37',contour=c.op==='contour37'
  const params=[['tool','Takım çapı',c.tool],['safe','Güvenli Z',c.safe],
   ...ball?[]:[['stepdown','Paso derinliği',c.stepdown]],
   ...contour?[]:[['stepover','Yanal adım',c.stepover,'%']],
   ['allowance',contour||c.op==='pocket37'?'Yan pay':'İşleme payı',c.allowance],
   ['tolerance','Tolerans',c.tolerance],['rpm','Devir',c.rpm,'d/dk'],['feed','İlerleme',c.feed,'mm/dk'],['plunge','Dalma',c.plunge,'mm/dk']]
  const axis=contour?'':'<label class="field">Tarama yönü<select name="axis">'+option('x','X ekseni',c.axis)+option('y','Y ekseni',c.axis)+'</select></label>'
  $('right').innerHTML='<h2>'+I('sliders')+' İşleme ayarları</h2><div class="topcard">'+I(kinds[c.op][1])+
   '<div><b>'+title()+'</b><small>'+(ball?'Küre uçlu freze':'Merkezden kesen düz freze')+'</small></div></div>'+
   '<form class="pane" id="mach"><div class="fields">'+fields(params)+axis+'</div>'+
   '<p class="detail">'+kinds[c.op][3]+'</p><div class="err" role="alert" id="formerr"></div>'+
   '<div class="actions"><button type="submit" class="primary" id="calc">'+I('cam')+'Hesapla</button></div>'+
   '<div id="warnings37" class="detail"></div></form>'+
   (['rough37','surface37'].includes(c.op)&&window.Rest42?
    '<div class="pane"><h3>Kaba işleme ve finiş</h3><p class="detail">İki adımı aynı bağlamada simüle et. Ayarı olmayan adım varsayılan takımla hesaplanır.</p><button id="showRest42" type="button" class="secondary" disabled>'+I('layer')+' Kalan stoku göster</button></div>':'')
  const show=$('showRest42')
  if(show)show.onclick=()=>{
   if(!plan||!active())return
   const setups=['rough37','surface37'].map(op=>clone(project.complex37?.setups?.[op]||defaults(op)))
   window.Rest42.open(setups)
  }
  const form=$('mach')
  form.oninput=()=>{
   form.dataset.changed='true';clearPlan();$('formerr').textContent=''
   $('calc').disabled=false;$('calc').textContent='Hesapla';update()
  }
  form.onsubmit=e=>{e.preventDefault();run()}
  update()
 }
 function toggle(){
  links=!links
  view.hideLinks37=!links
  view.invalidate(false);update()
 }
 async function run(first=false){
  const form=$('mach')
  if(!form||!form.reportValidity()||!active())return
  clearPlan()
  const seq=camSeq,current=project
  const c={...camWork,...values(form)}
  camWork=c
  $('formerr').textContent=''
  $('calc').disabled=true;$('calc').textContent='Hesaplanıyor…';update()
  try{
   const result=await api('cam',{model:model(),cam:c,audit:project.audit})
   if(seq!==camSeq||project!==current||!active())return
   if(!result.moves?.length||!result.geometryCheck||!result.gcode)throw Error('Takım yolu doğrulanamadı.')
   const state={direction:placement().direction,op:c.op,setups:{...project.complex37?.setups,[c.op]:clone(c)}}
   if(!same(project.complex37,state)){
    project.complex37=state
    if(!first){dirty=true;nameBar()}
   }
   form.dataset.changed=''
   plan=result
   view.setPath(plan.moves,c.tool,c.op)
   view.hideLinks37=!links
   transport()
  }catch(e){
   if(seq!==camSeq||project!==current||!active())return
   if(first&&c.op==='surface37'&&placement().complexOps.includes('rough37')&&
      errorText(e).includes('işlenecek derinlik bulunamadı')){
    msg('Üst yüz düz. Kaba işleme yolu hesaplanıyor.')
    return start('rough37')
   }
   showError(errorText(e))
  }finally{
   if(seq===camSeq&&project===current&&active()){
    $('calc').disabled=false;$('calc').innerHTML=I('cam')+'Hesapla';update()
   }
  }
 }
 return {start,active,valid,properties,title,run,renderPanel,toggle}
})()
