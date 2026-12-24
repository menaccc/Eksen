window.Engrave8=(()=>{
 const defaults={mark:'EKSEN',cap:6,gap:2,turn:0,mx:0,my:0}
 function init(c){
  Object.assign(c,defaults,{tool:.6,stepdown:.2,skin:.3,allowance:0,target:'all'})
 }
 function read(c,src){
  if(c.op!=='engrave')return c
  for(const [k,v] of Object.entries(defaults))c[k]=typeof src[k]===typeof v?src[k]:v
  return c
 }
 const inputs=c=>c.op==='engrave'?`<label class="field full">Metin<input name="mark" maxlength="48" type="text" value="${esc(c.mark)}" required autocomplete="off"></label>`:''
 const metrics=c=>[['mx','Merkez X',c.mx],['my','Merkez Y',c.my],['cap','Harf boyu',c.cap],['gap','Harf aralığı',c.gap],['turn','Açı',c.turn,'°'],['skin','Kazıma derinliği',c.skin]]
 return {init,read,inputs,metrics,open:()=>goCam('engrave')}
})()
