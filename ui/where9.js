/* Local where-used query. File identity is length plus digest. Structural matches are only candidates. */
window.Where9=(()=>{
'use strict'
function canonical(v){
 if(!v?.stock)return v
 const stock={...v.stock}
 if(stock.type==='disc'){stock.r=stock.w/2;stock.h=stock.w}
 else if(stock.r==null)stock.r=0
 return {...v,stock,features:v.features||[]}
}
const key=v=>JSON.stringify(canonical(v),(_,row)=>row&&typeof row==='object'&&!Array.isArray(row)?
 Object.fromEntries(Object.keys(row).filter(k=>k!=='folders9'&&(k!=='node'||row.node?.off)).sort().map(k=>[k,k==='node'?{off:true}:row[k]])):row)
const sourceKey=x=>x?.sha256&&x.size?x.sha256+'-'+x.size:null
const buildKeys=async model=>[...new Set([key(model),key((await api('mesh',{model})).model)])]
function inspect(p,source,hashes,models){
 if(!p?.model||typeof p.model!=='object'||Array.isArray(p.model))throw Error('Belge verisi geçersiz.')
 const rows=[]
 const visit=(node,name)=>{
  const exact=[],potential=[]
  const linked=a=>(a?.links9||[]).some(r=>hashes.has(sourceKey(r)))
  if(linked(node))exact.push('Belge eki')
  for(const [i,c] of (node.model.components||[]).entries()){
   const label=String(c.name||('Bileşen '+(i+1)))
   if(linked(c))exact.push(label)
   else if(c.model&&models.includes(key(c.model)))potential.push(label)
  }
  for(const [type,items] of [['Dosya',exact],['Geometri',potential]])if(items.length){
   rows.push({source,variant:name,type,items})
  }
 }
 visit(p,String(p.variant||'Ana'))
 for(const v of (p.variants||[]))visit(v,String(v.name||'Varyant'))
 return rows
}
function open(tabs,origin){
 modal('Kullanım yerleri',`<div id="where9">
 <div class="w9tools"><b id="where9Name"></b><button id="w9Reset">Etkin belge</button><button id="w9Choose" class="secondary">Kaynak seç</button>
 <button id="w9Dir" class="primary">Klasör tara</button><button id="w9Vault">Kasaları tara</button>
 <input type="file" id="where9Folder" webkitdirectory multiple hidden><input type="file" hidden id="where9Target" accept=".eksen,.json,.step,.stp,.brep,.brp,.iges,.igs,.stl,.pdf,.dxf,.csv,.png"></div>
 <div class="w9tools"><input type="search" id="where9Query" placeholder="Dosya, bileşen veya varyant ara">
 <select id="w9Kind"><option value="">Tüm eşleşmeler</option><option>Dosya</option><option>Geometri</option></select>
 <span id="where9Summary" role="status"></span><button class="secondary" id="w9Out" disabled>CSV</button></div>
 <div id="where9Rows"></div><p>Dosya eşleşmesi aynı içeriği gösterir. Geometri, kaynak dosyası doğrulanmamış aynı model verisidir. Açık sekmeler ve seçilen klasör ya da kasaların sürümleri ayrı listelenir.</p>
 <details hidden id="w9Issues"><summary>Atlanan belgeler</summary><div></div></details>
 </div>`)
 const root=$('where9'),out=$('where9Rows'),line=$('where9Summary')
 let serial=0,target=null,files=[],vault=false,rows=[],skip=[],visible=[]
 const alive=i=>i===serial&&root.isConnected&&$('modal').open
 const show=()=>{
  const filter=$('where9Query').value.trim().toLocaleLowerCase('tr-TR'),kind=$('w9Kind').value
  visible=rows.filter(x=>(!kind||x.type===kind)&&[x.source,x.variant,...x.items].join(' ').toLocaleLowerCase('tr-TR').includes(filter))
  out.innerHTML=visible.map(x=>'<div class="use9"><span><b>'+esc(x.source)+'</b><small>'+esc(x.variant)+' · '+esc(x.items.join(', '))+'</small></span><span class="'+(x.type==='Dosya'?'ok9':'geom9')+'">'+x.type+'</span><strong class="use9Count">'+x.items.length+'</strong></div>').join('')||'<div class="docEmpty">Eşleşme yok.</div>'
  $('w9Out').disabled=!visible.length
  line.textContent=visible.reduce((n,x)=>n+x.items.length,0)+' kullanım · '+skip.length+' atlandı'
  $('w9Issues').hidden=!skip.length;q('div',$('w9Issues')).textContent=skip.join('\n')
 }
 async function scan(){
  const run=++serial
  rows=[];skip=[];visible=[];out.replaceChildren()
  const t=target
  $('w9Out').disabled=true;$('w9Issues').hidden=true
  line.textContent='Taranıyor…';$('where9Name').textContent=t?.name||origin?.name||project.name
  const found=[],ignored=[],hashes=new Set()
  let models=[]
  const accept=(p,name)=>{try{found.push(...inspect(p,name,hashes,models))}catch{ignored.push(name)}}
  try{
   if(t){
    const record=await PackLinks9.capture(t)
    hashes.add(sourceKey(record))
    if(/\.(eksen|json)$/i.test(t.name)){
     const p=JSON.parse((await t.text()).replace(/^\uFEFF/,''))
     if(p?.model)models=await buildKeys(p.model)
    }
   }else{
    if(origin)hashes.add(sourceKey(origin))
    const m=project.model
    if(!origin&&m.exchange)for(const r of (project.links9||[]))if(/\.(?:step|stp|brep|brp|iges|igs|stl)$/i.test(r.name))hashes.add(sourceKey(r))
    models=[key(m)]
   }
   if(!alive(run))return
   for(const x of tabs)if(x.text)accept(JSON.parse(x.text),'Sekme · '+x.name)
   if(vault){
    const {items}=await api('vault8',{op:'uses9'})
    for(const [i,item] of items.entries()){
     if(!alive(run))return
     line.textContent='Kasa · '+(i+1)+' / '+items.length
     const name=item.name+' / '+item.title+' · '+item.rev
     try{const value=await api('vault8',{op:'get',id:item.id,seq:item.seq});accept(value.project,name)}
     catch{ignored.push(name)}
    }
   }else{
    const refs=files.filter(f=>/\.(eksen|json)$/i.test(f.name)&&!/(^|\/)icerik\.json$/i.test(f.webkitRelativePath))
    for(const [i,file] of refs.entries()){
     if(!alive(run))return
     line.textContent='Klasör · '+(i+1)+' / '+refs.length
     const name=file.webkitRelativePath||file.name
     try{
      if(file.size>32*1024**2)throw Error()
      const p=JSON.parse((await file.text()).replace(/^\uFEFF/,''))
      if(/\.json$/i.test(file.name)&&!p?.model)continue
      accept(p,name)
     }catch{ignored.push(name)}
    }
   }
   if(alive(run)){rows=found;skip=ignored;show()}
  }catch(e){if(alive(run))line.textContent=errorText(e)}
 }
 $('where9Target').onchange=e=>{if(e.target.files.length){target=e.target.files[0];e.target.value='';scan()}}
 $('where9Folder').onchange=e=>{if(e.target.files.length){files=Array.from(e.target.files);vault=false;e.target.value='';scan()}}
 $('w9Choose').onclick=()=>$('where9Target').click()
 $('w9Dir').onclick=()=>$('where9Folder').click()
 $('w9Reset').onclick=()=>{target=null;scan()}
 $('w9Vault').onclick=()=>{vault=true;scan()}
 $('where9Query').oninput=$('w9Kind').onchange=show
 $('w9Out').onclick=()=>{
  const cell=x=>'"'+String(x).replace(/^(\s*[+=@-])/,"'$1").replaceAll('"','""')+'"'
  const data=[['Belge','Varyant','Eşleşme','Adet','Bileşenler'],...visible.map(r=>[r.source,r.variant,r.type,r.items.length,r.items.join(', ')])]
  download(new Blob(['\uFEFF'+data.map(r=>r.map(cell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'_kullanim.csv')
 }
 return scan()
}
return {open,inspect}
})()
