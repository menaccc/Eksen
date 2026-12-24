'use strict'
window.Inspect=(()=>{
const names={distance:'Hassas ölçüm',axes:'Asal eksenler',check:'Geometri kontrolü',section:'Kesit özellikleri',symmetry:'Simetri',compare:'Model karşılaştır'}
const fmt=(n,k=4)=>n.toLocaleString('tr-TR',{maximumFractionDigits:k})
const vec=x=>x.map(t=>fmt(t)).join(' / ')
const details=r=>r.length? r.slice(0,12).join(', ')+(r.length>12?' …':''):'Yok'
function tools(){
 return Object.keys(names).filter(a=>mode!=='assembly'||!['compare','symmetry'].includes(a)).map(a=>btn('test-'+a,{distance:'measure',axes:'origin',check:'check',section:'cut',symmetry:'center',compare:'copy'}[a],names[a].replace(' ','<br>'))).join('')
}
function content(op,out,v){
 const line=(a,b,u='',digits=4)=>kv(a,(typeof b==='number'?fmt(b,digits):b)+(u?' '+u:''))
 if(op==='check'){
  return line('Katı doğrulaması',out.valid?'Geçerli':'Geçersiz')+line('Açık kabuk sayısı',out.open)+line('Geçersiz yüzler',details(out.invalid))+
  line('Kısa kenarlar',details(out.short))+line('Küçük yüzler',details(out.tiny))+line('En büyük dış ölçü',out.span,'mm')+
  line('Hacim',out.volume/1000,'cm³')+line('Bulgu sayısı',out.issues)
 }
 if(op==='section')return line('Alan',out.area,'mm²')+line('Toplam çevre',out.perimeter,'mm')+line('Kontur sayısı',out.contours)+line('Alan merkezi',vec(out.center),'mm')+
 out.moments.map((x,i)=>line('I'+('xyz'[i])+' · merkezde',x,'mm⁴')).join('')
 if(op==='symmetry')return line('Sonuç',out.ok?'Simetrik':'Asimetrik')+line('Aynada örtüşmeyen hacim',out.volume,'mm³')
 if(op==='axes')return out.map((k,i)=>'<h3>Katı '+(i+1)+'</h3>'+k.axes.map((x,j)=>line('Eksen '+(j+1),vec(x))+line('Atalet yarıçapı',k.radii[j],'mm')+line('Asal atalet momenti',k.moments[j]*Materials.density(i)*1e-9,'kg·mm²')).join('')).join('')
 if(op==='compare')return line('Etkin model',out.before,'mm³')+line('Diğer model',out.after,'mm³')+line('Ortak hacim',out.shared,'mm³')+line('Eklenen hacim',out.added,'mm³')+line('Çıkarılan hacim',out.removed,'mm³')+line('Yüzey alanı farkı',out.area,'mm²')+
 line('Sonuç',out.added+out.removed<=Math.max(.000001,out.before*1e-8)?'Aynı hacimsel geometri':'Geometri farklı')
 let text=out.distance==null?'':line('Minimum mesafe',out.distance,'mm')
 if(out.centers!=null)text+=line('Merkezler arası',out.centers,'mm')
 if(out.pair)text+=line('En yakın A',vec(out.pair[0]),'mm')+line('En yakın B',vec(out.pair[1]),'mm')
 return text+out.objects.map((x,i)=>'<h3>'+('AB'[i])+'</h3>'+line(v.kind==='edge'?'Kenar uzunluğu':'Toplam kenar boyu',x.length,'mm')+(x.diameter?line('Çap',x.diameter,'mm'):'')+(x.area?line('Alan',x.area,'mm²'):'')+(x.center?line('Merkez',vec(x.center),'mm'):'')).join('')
}
function entityPicker(){
 const fields=$('inspectItems'),kind=$('geomKind').value
 const ids=kind==='solid'?components().map((x,i)=>i+1):kind==='edge'?mesh.edgeIds:[...new Set(mesh.faceSources||[])].sort((a,b)=>a-b)
 const label=i=>kind==='solid'?components()[i-1].name:(kind==='edge'?'Kenar ':'Yüz ')+i
 const opts=ids.map(i=>'<option value="'+i+'">'+esc(label(i))+'</option>').join('')
 fields.innerHTML=['A','B'].map((name,index)=>'<label class="field">'+name+'<select name="'+('ij'[index])+'">'+(index?'<option value="">Yalnız A</option>':'')+opts+'</select></label>').join('')
 if(ids.length>1)q('[name=j]',fields).value=String(ids[1])
 if(kind==='face'&&getPlane()?.id)q('[name=i]',fields).value=String(getPlane().id)
 if(kind==='solid')q('[name=i]',fields).value=String(components().findIndex(c=>c.id===selected)+1)
}
function open(a){
 const op=a.slice(5)
 let body='',note=''
 const axes=op==='section'||op==='symmetry'
 if(axes){
  body='<label class="field">Normal<select id="axisMeasure" name="axis"><option value="x">X</option><option value="y">Y</option><option value="z" selected>Z</option></select></label>'+fields([['coord','Düzlem konumu',0]])
  note=mode==='assembly'?'Her bileşen ayrı sayılır. Çakışan bölgeler iki kez hesaplanır.':'Düzlem konumu dünya koordinatlarındadır.'
 }else if(op==='check'){
  const s=project.checks||{}
  body=fields([['minEdge','En kısa kenar',s.minEdge??.5],['minFace','En küçük yüz',s.minFace??1,'mm²'],['maxSpan','En uzun boy',s.maxSpan??0],['maxVolume','En büyük hacim',s.maxVolume??0,'cm³']])+
  '<label class="check full"><input type="checkbox" id="keepCheck">Eşikleri bu projede sakla</label>'
  note='Sıfır girilen sınırlar denetlenmez. Listede yüz ve kenar numaraları gösterilir.'
 }else if(op==='distance'){
  body='<label class="field full">Öğe<select id="geomKind" name="kind">'+(mode==='assembly'?'<option value="solid">Bileşen</option>':'<option value="edge">Kenar</option><option value="face">Yüz</option>')+'</select></label><div id="inspectItems" class="fields full"></div><canvas class="inspectPreview full"></canvas>'
  note='Önizleme döndürülebilir. A veya B kutusunu seçip modelde ilgili yüz ya da kenara tıkla.'
 }else if(op==='axes')note=Materials.mixed()?'Eksenler dünya koordinatlarında. Her bileşenin kendi yoğunluğu kullanılır.':'Eksen yönleri dünya koordinatlarında. Yoğunluk '+fmt(project.density||7850)+' kg/m³.'
 else if(op==='compare'){
  body='<label class="field full">İkinci parça<input type="file" accept=".eksen,.json" id="inspectFile" required></label>'
  note='Aynı koordinat sisteminde iki .eksen parçası karşılaştırılır.'
 }
 modal(names[op],'<form id="inspectForm"><div class="fields">'+body+'</div><div class="detail">'+note+'</div><div class="err"></div><div id="inspectData"></div><div class="actions"><button type="button" class="secondary" id="inspectSave" hidden>Rapor indir</button>'+btn('close','close','Kapat')+confirmBtn('Hesapla')+'</div></form>')
 const f=$('inspectForm'),area=$('inspectData')
 let viewer,report=''
 if(axes){
  const update=()=>{const i=$('axisMeasure').selectedIndex;f.elements.coord.value=+((mesh.bounds[0][i]+mesh.bounds[1][i])/2).toFixed(6)}
  $('axisMeasure').onchange=update;update()
 }
 if(op==='distance'){
  const canvas=q('canvas',f)
  viewer=new CadView(canvas);viewer.setModel(model());viewer.setMesh(mesh,true)
  $('modal').addEventListener('close',()=>viewer.destroy(),{once:true})
  let target='i'
  const kind=$('geomKind')
  const mark=()=>{
   viewer.setEdges(kind.value==='edge'?[+f.elements.i.value,+f.elements.j.value].filter(Boolean):[])
   viewer.setFace(kind.value==='face'?+f.elements[target].value:null)
   viewer.highlight(kind.value==='solid'?components()[+f.elements[target].value-1]?.id:null)
  }
  const pick=id=>{
   if(!id)return
   f.elements[target].value=String(id);mark()
   area.innerHTML='';$('inspectSave').hidden=true
   target=target==='i'?'j':'i'
  }
  const refresh=()=>{
   entityPicker();target='i'
   viewer.onEdge=kind.value==='edge'?pick:null
   viewer.onFace=kind.value==='face'?((id,point,feature,source)=>pick(source||id)):null
   viewer.onPick=id=>pick(components().findIndex(x=>x.id===id)+1)
   for(const key of ['i','j']){f.elements[key].onfocus=()=>{target=key;mark()};f.elements[key].onchange=mark}
   mark()
  }
  kind.onchange=refresh;refresh()
 }
 f.oninput=()=>{area.innerHTML='';$('inspectSave').hidden=true}
 $('inspectSave').onclick=()=>download(new Blob(['\uFEFF'+report],{type:'text/plain;charset=utf-8'}),'_'+op+'.txt')
 f.onsubmit=async e=>{
  e.preventDefault();if(waiting)return
  const v=values(f)
  try{
   busy(true);q('.err',f).textContent='';area.textContent='Hesaplanıyor…'
   if(v.kind){v.i=+v.i;v.j=+v.j||null}
   const data={model:model(),op,...v}
   if(op==='check')data.maxVolume*=1000
   if(op==='compare'){
    const file=$('inspectFile').files[0]
    if(!file||file.size>32*1024*1024)throw Error('32 MB altında bir proje seç.')
    data.other=JSON.parse((await file.text()).replace(/^\uFEFF/,'')).model
   }
   const result=await api('inspect',data)
   if(!f.isConnected)return
   area.innerHTML=content(op,result,data)
   if(op==='check'&&$('keepCheck').checked){
    project.checks=v;dirty=true;nameBar()
   }
   report=project.name+' · '+names[op]+'\n'+Array.from(f.querySelectorAll('.field')).map(l=>{const x=q('input,select',l);return l.firstChild.textContent+' '+(x.tagName==='SELECT'?x.selectedOptions[0]?.text:x.type==='file'?x.files[0]?.name:x.value)}).join('\n')+'\n'+area.innerText
   $('inspectSave').hidden=false
  }catch(e){area.textContent='';q('.err',f).textContent=errorText(e)}finally{busy(false)}
 }
 if(!['compare','check'].includes(op))f.requestSubmit()
}
function settings(p){
 if(!p?.checks)return {}
 const result={}
 for(const k of ['minEdge','minFace','maxSpan','maxVolume'])if(Number.isFinite(p.checks[k])&&p.checks[k]>=0)result[k]=p.checks[k]
 return {checks:result}
}
return {open,tools,settings}
})()
