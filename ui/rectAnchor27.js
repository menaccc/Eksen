/* Both the inline dimensions and the side panel edit the same diagonal.
 * Corner rectangles retain the first pick. Center rectangles resize equally
 * on either side. A typed center coordinate always overrides that axis. */
;(() => {
 'use strict'
 const round=n=>Math.round(n*1e6)/1e6
 const midpoint=(a,b)=>round((a+b)/2)

 function resize(points,centered,{w,h,x,y}){
  const [first,last]=points
  const start=[],end=[]
  for(let k=0;k<2;k++){
   const a=first?.[k],b=last?.[k]
   const size=k?h:w,center=k?y:x
   const oldCenter=last?midpoint(a,b):a
   const move=center!==undefined&&round(center)!==oldCenter
   // Avoid half-micron drift when Enter or Apply re-reads rounded fields.
   if(last&&!move&&(size===undefined||round(size)===round(Math.abs(b-a)))){
    start.push(a);end.push(b)
    continue
   }
   const span=(last&&b<a?-1:1)*round(size??Math.abs(b-a))
   const pivot=move?center:last?(a+b)/2:a
   const origin=round(first&&!last&&!centered?(center??a):centered||move||!first?pivot-span/2:a)
   start.push(origin);end.push(round(origin+span))
  }
  return [start,end]
 }

 // Update the displayed center without recreating the form during typing.
 function sync([a,b],fields){
  for(const el of fields){
   const key=el.dataset.prop
   if((key!=='x'&&key!=='y')||el.ownerDocument?.activeElement===el)continue
   const k=key==='x'?0:1,value=midpoint(a[k],b[k])
   if(el.valueAsNumber!==value)el.value=String(value)
  }
 }
 const api={resize,sync}
 if(typeof window!=='undefined')window.RectAnchor27=api
 if(typeof module!=='undefined'&&module.exports)module.exports=api
})()
