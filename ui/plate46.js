/* Print coordinates in mm. Preview and STL use the very same transformed mesh. */
;window.Plate46=(()=>{
 'use strict'
 // CadView builds adjacency and normals per corner. Limit the combined mesh, not just the file.
 const MAX_FACES=200000,MAX_BYTES=64*1024*1024,EPS=1e-5
 const axes={
  top:(x,y,z)=>[x,y,z], bottom:(x,y,z)=>[x,-y,-z],
  front:(x,y,z)=>[x,z,-y], back:(x,y,z)=>[x,-z,y],
  right:(x,y,z)=>[-z,y,x], left:(x,y,z)=>[z,y,-x]
 }
 function normal(a,b,c){
  const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],u=c[0]-a[0],v=c[1]-a[1],w=c[2]-a[2]
  return [y*w-z*v,z*u-x*w,x*v-y*u]
 }
 function expand(lo,hi,p){
  for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],p[k]);hi[k]=Math.max(hi[k],p[k])}
 }
 function checkCount(count){
  if(count>MAX_FACES)throw Error('Tabla en fazla 200.000 üçgen alıyor. Kopya sayısını veya modelin üçgen sayısını azalt.')
 }
 function ascii(text,add){
  // Sticky patterns catch truncated facets instead of silently skipping bad records.
  const scalar='([+\\-.eE0-9]{1,64})',vec=scalar+'\\s+'+scalar+'\\s+'+scalar
  const facet=new RegExp('facet\\s+normal\\s+'+vec+'\\s+outer\\s+loop'+
   ('\\s+vertex\\s+'+vec).repeat(3)+'\\s+endloop\\s+endfacet\\b','iy')
  const start=/solid\b[^\r\n\0]{0,1024}?(?=[\r\n]|\bfacet\b|$)/iy
  const end=/endsolid\b[^\r\n\0]{0,1024}(?=[\r\n]|$)/iy,space=/\s*/y
  let pos=0
  function take(pattern){
   pattern.lastIndex=pos
   const match=pattern.exec(text)
   if(match)pos=pattern.lastIndex
   return match
  }
  take(space)
  while(pos<text.length){
   if(!take(start))throw Error('STL başlığı veya dosya boyutu geçersiz.')
   take(space)
   let f
   while((f=take(facet))){
    if(!Number.isFinite(+f[1])||!Number.isFinite(+f[2])||!Number.isFinite(+f[3]))throw Error('STL yüzey normali geçersiz.')
    add([+f[4],+f[5],+f[6]],[+f[7],+f[8],+f[9]],[+f[10],+f[11],+f[12]])
    take(space)
   }
   if(!take(end))throw Error('STL üçgeni veya dosya sonu eksik.')
   take(space)
  }
 }
 function read(buffer){
  if(!buffer?.byteLength||buffer.byteLength>MAX_BYTES)throw Error('STL dosyası boş veya 64 MiB sınırını aşıyor.')
  const data=ArrayBuffer.isView(buffer)?new DataView(buffer.buffer,buffer.byteOffset,buffer.byteLength):new DataView(buffer)
  const vertices=[],faces=[],index=new Map(),lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity]
  let count=0
  function id(p){
   const key=p.join(',')
   let i=index.get(key)
   if(i===undefined){
    i=vertices.length
    index.set(key,i);vertices.push(p);expand(lo,hi,p)
   }
   return i
  }
  function add(a,b,c){
   checkCount(++count)
   for(const p of [a,b,c])for(const n of p)if(!(Math.abs(n)<=1e9))throw Error('STL köşe koordinatları geçersiz.')
   if(normal(a,b,c).some(n=>n!==0))faces.push([id(a),id(b),id(c)])
  }
  // A binary STL may have a header starting with "solid".
  const n=data.byteLength>=84?data.getUint32(80,true):-1
  if(n>=0&&data.byteLength===84+50*n){
   checkCount(n)
   const point=i=>[data.getFloat32(i,true),data.getFloat32(i+4,true),data.getFloat32(i+8,true)]
   for(let i=96;i<data.byteLength;i+=50)add(point(i),point(i+12),point(i+24))
  }else ascii(new TextDecoder().decode(data),add)
  if(!faces.length)throw Error('STL içinde kullanılabilir üçgen yok.')
  return {vertices,faces,bounds:[lo,hi],skipped:count-faces.length}
 }
 function layout(dims,x,y,copies,gap,printer,brim){
  const [w,h,d]=dims,cc=printer==='cc',maxZ=cc?256:250
  let best
  // Try all rectangular layouts. The incomplete last row stays centered.
  for(let cols=1;cols<=copies;cols++){
   const rows=Math.ceil(copies/cols),width=w+(cols-1)*(w+gap),height=h+(rows-1)*(h+gap)
   const l=x-width/2-brim,r=x+width/2+brim,b=y-height/2-brim,t=y+height/2+brim
   const spill=Math.max(0,-l,r-256,-b,t-256)
   // Use the same conservative XY envelope as the local slicer, including the brim.
   const corner=cc?r>246+EPS&&b<20-EPS:l<18-EPS&&b<28-EPS
   const score=(spill>EPS?1e8+spill:0)+(corner?1e6:0)+Math.max(width,height)+Math.min(width,height)*.01
   if(best&&best.score<score)continue
   let message=''
   if(Math.min(w,h,d)<EPS)message='Modelin üç boyutu da sıfırdan büyük olmalı.'
   else if(d>maxZ+EPS)message='Yükseklik '+maxZ+' mm sınırını aşıyor.'
   else if(spill>EPS)message='Model veya kenar şeridi tablanın dışına taşıyor.'
   else if(corner)message='Model veya kenar şeridi '+(cc?'sağ':'sol')+' ön köşedeki ayrılmış alana giriyor.'
   best={score,rows,cols,gap,copies,dims:[width,height,d],partDims:dims,
    bounds:[[x-width/2,y-height/2,0],[x+width/2,y+height/2,d]],
    fits:!message,message:message||'Baskı alanına sığıyor.'}
  }
  return best
 }
 function place(source,{axis='top',angle=0,scale=1,x=128,y=128,printer='cc',brim=0,copies=1,gap=6}={}){
  if(!source?.faces?.length)throw Error('Önce bir model aç.')
  if(!Object.hasOwn(axes,axis)||!['cc','p1s'].includes(printer))throw Error('Yazıcı veya yön seçimi geçersiz.')
  if(![angle,scale,x,y,brim,gap].every(Number.isFinite)||scale<=0||scale>1000||
     Math.max(Math.abs(x),Math.abs(y))>1e6||brim<0||brim>20||gap<0||gap>256||
     !Number.isInteger(copies)||copies<1||copies>16)throw Error('Ölçek, konum, kenar şeridi veya kopya ayarını kontrol et.')
  checkCount(copies*source.faces.length)
  const turn=axes[axis],rad=(angle%360)*Math.PI/180
  const snap=n=>Math.abs(n)<1e-14?0:n,cs=snap(Math.cos(rad))*scale,sn=snap(Math.sin(rad))*scale
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity],ref=source.bounds[0]
  // Rotate local coordinates before calculating the final footprint and resting Z.
  const local=source.vertices.map(p=>{
   const [u,v,w]=turn(p[0]-ref[0],p[1]-ref[1],p[2]-ref[2])
   const q=[u*cs-v*sn,u*sn+v*cs,w*scale]
   expand(lo,hi,q)
   return q
  })
  const dims=hi.map((v,i)=>v-lo[i]),[w,h]=dims
  gap=Math.max(gap,2*brim+1)
  const plan=layout(dims,x,y,copies,gap,printer,brim)
  const {cols,rows}=plan,facePlanes=new Uint8Array(source.faces.length*copies)
  const tol=Math.max(1e-9,Math.max(...dims)*1e-8)
  let touch=0,risky=0
  for(let i=0;i<source.faces.length;i++){
   const [a,b,c]=source.faces[i],A=local[a],B=local[b],C=local[c]
   const n=normal(A,B,C),len=Math.hypot(...n)
   if(!len)continue
   if(n[2]<-.999999*len&&Math.max(A[2],B[2],C[2])<=lo[2]+tol){
    facePlanes[i]=2;touch+=len/2
   }else if(n[2]<(-Math.SQRT1_2-1e-10)*len){
    facePlanes[i]=1;risky+=len/2
   }
  }
  const vertices=[],faces=copies===1?source.faces:[]
  for(let i=0;i<copies;i++){
   const row=Math.floor(i/cols),len=Math.min(cols,copies-row*cols)
   const dx=x+(i%cols-(len-1)/2)*(w+gap)-(lo[0]+hi[0])/2
   const dy=y+(row-(rows-1)/2)*(h+gap)-(lo[1]+hi[1])/2
   const base=vertices.length
   for(const p of local)vertices.push([p[0]+dx,p[1]+dy,p[2]-lo[2]])
   if(copies>1)for(const f of source.faces)faces.push([base+f[0],base+f[1],base+f[2]])
   if(i)facePlanes.copyWithin(i*source.faces.length,0,source.faces.length)
  }
  return {...plan,vertices,faces,facePlanes,risky:risky*copies,touch:touch*copies}
 }
 function stl(plate){
  if(!plate?.fits||!plate.faces?.length)throw Error(plate?.message||'Geçerli bir tabla hazırla.')
  const {faces,vertices}=plate,buffer=new ArrayBuffer(84+50*faces.length),dv=new DataView(buffer)
  new Uint8Array(buffer).set(new TextEncoder().encode('Eksen 0.47.1 mm'))
  dv.setUint32(80,faces.length,true)
  let offset=84
  function write(p,factor=1){
   for(let k=0;k<3;k++){dv.setFloat32(offset,p[k]*factor,true);offset+=4}
  }
  for(const f of faces){
   const a=vertices[f[0]],b=vertices[f[1]],c=vertices[f[2]],n=normal(a,b,c)
   write(n,1/(Math.hypot(...n)||1));write(a);write(b);write(c);offset+=2
  }
  return buffer
 }
 return {read,place,stl,MAX_BYTES,MAX_FACES}
})()
