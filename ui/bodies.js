window.Bodies=(()=>{
'use strict'
const operations={fuse:'Birleştir',cut:'Çıkar',common:'Ortak hacim',split:'Düzlemle böl',mirror:'Karşı el parçası',move:'Taşı ve döndür',copy:'Kopyala',scale:'Eksenlere göre ölçekle',keep:'Seçilenleri koru',delete:'Seçilenleri kaldır'}
function open(){
 if(componentSession||waiting||mode==='cam')return
 const items=components().map(c=>c.name)
 if(!items.length)items.push(project.name)
 const compound=items.length>1
 const choices=Object.keys(operations).filter(k=>compound||!['fuse','cut','common','keep','delete'].includes(k))
 const initial=Math.max(0,components().findIndex(x=>x.id===selected))
 modal('Gövde işlemleri',`<form id="bodyForm">
 <div class="bodyGrid"><div>
 <label class="field full">İşlem<select name="op">${choices.map(k=>'<option value="'+k+'">'+operations[k]+'</option>').join('')}</select></label>
 <div id="bodyChecks" class="asm-check">${items.map((name,i)=>'<label><input type="checkbox" value="'+i+'" checked>'+esc(name)+'</label>').join('')}</div>
 <div id="bodySettings"></div><div id="bodyNote" class="detail"></div>
 </div><div><canvas id="bodyCanvas"></canvas><div id="bodyTotals"></div></div></div>
 <p>Sonuç bağımsız katılardan oluşur. Kaynak modelin işlem ağacı ve montaj ilişkileri sonuçta yer almaz. Geri almak için Ctrl+Z kullan.</p>
 <div class="err" role="alert"></div><div class="actions">${btn('close','close','Vazgeç')}
 <button type="submit" class="secondary">Önizle</button><button type="button" id="deriveBody" class="primary" disabled>Sonucu aç</button></div></form>`)
 const f=$('bodyForm'),operation=f.elements.op,canvas=$('bodyCanvas'),viewer=new CadView(canvas)
 const confirm=$('deriveBody'),message=q('.err',f)
 let gen=0,out=null
 const closed=()=>!f.isConnected||!$('modal').open
 $('modal').addEventListener('close',()=>{gen++;viewer.destroy()},{once:true})
 function reset(){
  ++gen;out=null;confirm.disabled=true;message.textContent=''
  $('bodyTotals').textContent='Başlangıç modeli'
  viewer.setModel(model());viewer.setMesh(mesh,true)
 }
 function settings(){
  const op=operation.value,move=['move','copy'].includes(op),plane=['mirror','split'].includes(op)
  const vector=op==='scale'?[1,1,1]:[op==='copy'?mesh.bounds[1][0]-mesh.bounds[0][0]+5:0,0,0]
  $('bodySettings').innerHTML=(op==='cut'?'<label class="field full">Ana gövde<select name="main">'+items.map((n,i)=>'<option value="'+i+'" '+(i===initial?'selected':'')+'>'+esc(n)+'</option>').join('')+'</select></label>':'')+
    (move||plane?'<label class="field full">'+(plane?'Düzlem':'Dönme ekseni')+'<select name="axis"><option value="x">'+(plane?'YZ':'X')+'</option><option value="y">'+(plane?'XZ':'Y')+'</option><option selected value="z">'+(plane?'XY':'Z')+'</option></select></label>':'')+
    (plane?fields([['coord','Düzlem konumu',op==='split'?+((mesh.bounds[0][2]+mesh.bounds[1][2])/2).toFixed(6):0]]):'')+
    (move?fields([['angle','Dönüş',0,'°']]):'')+
    (move||op==='scale'?'<div class="bodyXYZ">'+fields(vector.map((x,i)=>['v'+i,'XYZ'[i],+x.toFixed(6),move?'mm':'×']))+'</div>':'')
  $('bodyNote').textContent=({cut:'Ana gövdeyi ve çıkarılacak gövdeleri işaretle.',fuse:'Temas etmeyen gövdeler ayrı kalır.',common:'İşaretlenen gövdelerin ortak hacmi alınır.',copy:'İşaretli gövdeler ve kopyaları korunur.',scale:'Ölçek merkezi dünya orijinidir.',move:'Önce orijin çevresinde döner, sonra ötelenir.',delete:'İşaretlenmeyen gövdeler sonuçta kalır.'})[op]||'Yalnız işaretlenen gövdeler işlenir.'
  if(op==='split')f.elements.axis.onchange=()=>{const k='xyz'.indexOf(f.elements.axis.value);f.elements.coord.value=+((mesh.bounds[0][k]+mesh.bounds[1][k])/2).toFixed(6)}
  $('bodyChecks').hidden=!compound
  reset()
 }
 f.oninput=reset
 operation.onchange=settings
 f.onsubmit=async e=>{
  e.preventDefault()
  const seq=++gen,v=values(f),ids=qa('#bodyChecks input:checked').map(x=>+x.value)
  confirm.disabled=true;message.textContent=''
  if(v.op==='cut'){
   if(!ids.includes(+v.main)){message.textContent='Ana gövdeyi de işaretle.';return}
   ids.unshift(...ids.splice(ids.indexOf(+v.main),1))
  }
  try{
   $('bodyTotals').textContent='Hesaplanıyor…'
   const data=await api('bodies',{model:model(),ids,op:v.op,axis:v.axis,angle:v.angle,coord:v.coord,vector:[v.v0,v.v1,v.v2]})
   if(seq!==gen||closed())return
   const res=await api('mesh',{model:data.model})
   if(seq!==gen||closed())return
   viewer.setModel(res.model);viewer.setMesh(res.mesh,true)
   $('bodyTotals').textContent=data.count+' katı · '+nice(data.volume/1000)+' cm³'
   out=res;confirm.disabled=false
  }catch(e){if(seq===gen&&!closed()){message.textContent=errorText(e);$('bodyTotals').textContent='İşlem tamamlanamadı.'}}
 }
 confirm.onclick=async()=>{
  if(!out)return
  const next=out
  $('modal').close()
  await apply({version:8,name:project.name,model:next.model},'stock',true,'edit',true,next)
 }
 settings()
}
return {open}
})()
