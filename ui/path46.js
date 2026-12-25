/* XY extrusion paths from Eksen 0.48.1, millimetres. */
;(() => {
 'use strict'
 const legend = [
  {label:'Dış duvar',color:'#135da6'}, {label:'İç duvar',color:'#088f8a'},
  {label:'Dolgu',color:'#d88a1a'}, {label:'Yüzey',color:'#8060bc'},
  {label:'Destek',color:'#d25568'}, {label:'Etek / kenar',color:'#647b90'}
 ]
 const N = legend.length, tau = 2 * Math.PI
 function feature(name) {
  if (/custom|wipe|prime tower|purge|tool change/i.test(name)) return -1
  if (/support|raft/i.test(name)) return 4
  if (/brim|skirt/i.test(name)) return 5
  if (/outer wall|external perimeter|overhang/i.test(name)) return 0
  if (/wall|perimeter/i.test(name)) return 1
  if (/surface|top|bottom|iron|bridge|solid/i.test(name)) return 3
  return 2
 }
 // Read bounded chunks, so large input does not require one string per line in memory.
 function readLines(data, visit) {
  const decoder = new TextDecoder(), bytes = typeof data !== 'string'
  if (bytes && !(data instanceof Uint8Array)) data = new Uint8Array(data)
  const size = 512 * 1024
  let tail = ''
  for (let i = 0; i < data.length; i += size) {
   const text = tail + (bytes ? decoder.decode(data.subarray(i,i+size),{stream:i+size<data.length}) : data.slice(i,i+size))
   let pos = 0, end
   while ((end = text.indexOf('\n',pos)) >= 0) {
    if (end > pos) visit(text.slice(pos,end).trim())
    pos = end + 1
   }
   tail = text.slice(pos)
  }
  if (tail) visit(tail.trim())
 }
 function parse(data) {
  // [class, width, from X, from Y, to X, to Y] with two extra center
  // coordinates for clockwise (class+N) and counterclockwise (+2N) arcs.
  const layers = [], buf = []
  let xmin = Infinity, ymin = Infinity, xmax = -Infinity, ymax = -Infinity
  let x=0, y=0, z=0, e=0, relative=false, relativeE=null
  let active=false, kind=2, layerZ=null, width=.42, count=0, support=false
  function include(a,b) {
   xmin=Math.min(xmin,a); ymin=Math.min(ymin,b)
   xmax=Math.max(xmax,a); ymax=Math.max(ymax,b)
  }
  function flush() {
   if (buf.length) layers.push({z:layerZ, paths:new Float32Array(buf), count, support})
   support=false
   count=0; buf.length=0; layerZ=null
  }
  function comment(line) {
   const marker=line.slice(1).trim()
   if (marker==='CHANGE_LAYER' || marker==='LAYER_CHANGE') {
    flush(); active=true; kind=2
   } else if (marker==='EXECUTABLE_BLOCK_END' || marker==='CONFIG_BLOCK_START') {
    flush(); active=false
   } else if (active) {
    const i=marker.indexOf(':')
    if (i<0) return
    const key=marker.slice(0,i).trim(), value=marker.slice(i+1).trim()
    if (key==='TYPE'||key==='FEATURE') kind=feature(value)
    if (key==='Z'||key==='Z_HEIGHT') {
     const n=parseFloat(value)
     if (Number.isFinite(n)) layerZ=n
    }
    if (key==='WIDTH'||key==='LINE_WIDTH') {
     const n=parseFloat(value)
     if (n>0 && n<=5) width=n
    }
   }
  }
  function arc(code,ax,ay,i,j,r) {
   const cw=code===2, dx=x-ax, dy=y-ay
   if (r) {
    // R<0 selects the longer arc. I/J offsets are relative.
    const d2=dx*dx+dy*dy
    if (!d2 || d2>4*r*r+.001) return false
    const k=Math.sqrt(Math.max(0,r*r/d2-.25)) * (cw?-1:1) * (r<0?-1:1)
    i=dx/2-dy*k; j=dy/2+dx*k
   }
   const cx=ax+i, cy=ay+j, radius=Math.hypot(i,j)
   if (!(radius>0 && radius<1e6) || Math.abs(Math.hypot(x-cx,y-cy)-radius)>.1) return false
   const start=Math.atan2(ay-cy,ax-cx), end=Math.atan2(y-cy,x-cx)
   const delta=a=>(((cw?start-a:a-start)%tau)+tau)%tau
   const sweep=delta(end)||tau
   if (delta(0)<=sweep) include(cx+radius,cy)
   if (delta(Math.PI/2)<=sweep) include(cx,cy+radius)
   if (delta(Math.PI)<=sweep) include(cx-radius,cy)
   if (delta(-Math.PI/2)<=sweep) include(cx,cy-radius)
   buf.push(kind+(cw?N:2*N),width,ax,ay,x,y,cx,cy)
   return true
  }
  const move=/^G(\d+)(?=\s|[A-Z]|$)/, param=/([XYZEIJR])([+-]?(?:\d+(?:\.\d*)?|\.\d+))/g
  readLines(data,line=>{
   if (line[0]===';') return comment(line)
   if (line[0]==='M') {
    if (/^M8[23]\b/.test(line)) relativeE=line[2]==='3'
    return
   }
   if (line[0]!=='G') return
   const c=line.indexOf(';')
   if (c>=0) line=line.slice(0,c)
   const m=move.exec(line)
   if (!m) return
   const code=+m[1]
   if (code===90||code===91) {relative=code===91;return}
   const reset=code===92
   if (code>3 && !reset) return
   const ax=x, ay=y, local=relative && !reset
   let i=0, j=0, r=0, de=0, p
   while ((p=param.exec(line))) {
    const n=+p[2]
    if (!Number.isFinite(n)) continue
    switch(p[1]) {
     case 'X': x=local?x+n:n;break
     case 'Y': y=local?y+n:n;break
     case 'Z': z=local?z+n:n;break
     case 'E': de=(!reset && (relativeE??relative))?n:n-e;e=reset?n:e+de;break
     case 'I': i=n;break
     case 'J': j=n;break
     case 'R': r=n;break
    }
   }
   if (!active || reset || kind<0 || de<=1e-8) return
   if (!(code>=2 && arc(code,ax,ay,i,j,r))) {
    if (ax===x && ay===y) return
    buf.push(kind,width,ax,ay,x,y)
   }
   include(ax,ay); include(x,y); count++
   if(kind===4)support=true
   if (layerZ==null) layerZ=z
  })
  flush()
  layers.bounds=layers.length?[xmin,ymin,xmax,ymax]:null
  return layers
 }
 function draw(canvas,layers,index,opts={}) {
  const ctx=canvas.getContext('2d'), w=canvas.clientWidth, h=canvas.clientHeight
  if (!ctx || !w || !h) return
  const dpr=Math.min(globalThis.devicePixelRatio||1,3)
  if (canvas.width!==Math.round(w*dpr)) canvas.width=Math.round(w*dpr)
  if (canvas.height!==Math.round(h*dpr)) canvas.height=Math.round(h*dpr)
  ctx.save()
  ctx.setTransform(dpr,0,0,dpr,0,0)
  ctx.fillStyle='#f7f9fc'; ctx.fillRect(0,0,w,h)
  const layer=layers?.[index]
  if (!layer || !layers.bounds) {ctx.restore();return}
  const [x0,y0,x1,y1]=layers.bounds, zoom=Math.max(.05,Math.min(64,opts.zoom||1))
  const pad=Math.min(52,w*.105,h*.105)
  const scale=zoom*Math.min((w-2*pad)/Math.max(2,x1-x0+1),(h-2*pad)/Math.max(2,y1-y0+1))
  const tx=(w-(x1+x0)*scale)/2+(opts.panX||0), ty=(h+(y1+y0)*scale)/2+(opts.panY||0)
  const base=10**Math.floor(Math.log10(58/scale))
  const mm=[1,2,5,10].find(n=>n*base*scale>=58)*base, pitch=mm*scale
  function grid(step,color) {
   ctx.strokeStyle=color; ctx.lineWidth=1; ctx.beginPath()
   for(let x=(tx%step+step)%step;x<w;x+=step) {
    const px=Math.floor(x)+.5
    ctx.moveTo(px,0);ctx.lineTo(px,h)
   }
   for(let y=(ty%step+step)%step;y<h;y+=step) {
    const py=Math.floor(y)+.5
    ctx.moveTo(0,py);ctx.lineTo(w,py)
   }
   ctx.stroke()
  }
  if (opts.grid!==false) {grid(pitch/5,'#edf1f6');grid(pitch,'#dce5ee')}
  ctx.save()
  ctx.translate(tx,ty);ctx.scale(scale,-scale)
  ctx.lineCap='round';ctx.lineJoin='round'
  const p=layer.paths
  let batch=0, last=-1, width=0
  for(let i=0;i<p.length;) {
   const type=p[i++], kind=type%N, line=p[i++]
   const ax=p[i++],ay=p[i++],bx=p[i++],by=p[i++]
   if(opts.supportOnly && kind!==4) {
    if(type>=N)i+=2
    continue
   }
   if (kind!==last || Math.abs(line-width)>.012 || batch>=512) {
    if(batch) ctx.stroke()
    last=kind; width=line; batch=0
    ctx.strokeStyle=legend[kind].color
    ctx.lineWidth=Math.max(.68/scale,width*.81)
    ctx.beginPath()
   }
   ctx.moveTo(ax,ay)
   if (type<N) ctx.lineTo(bx,by)
   else {
    const cx=p[i++],cy=p[i++],cw=type<2*N
    const start=Math.atan2(ay-cy,ax-cx)
    const end=ax===bx&&ay===by?start+(cw?-tau:tau):Math.atan2(by-cy,bx-cx)
    ctx.arc(cx,cy,Math.hypot(ax-cx,ay-cy),start,end,cw)
   }
   batch++
  }
  if (batch) ctx.stroke()
  ctx.restore()
  if(opts.supportOnly && !layer.support){
   ctx.fillStyle='#455c73';ctx.font='500 14px "Segoe UI",sans-serif';ctx.textAlign='center'
   ctx.fillText('Bu katmanda destek yok.',w/2,h/2)
  }
  if(opts.scaleBar!==false && w>pitch+44 && h>90) {
   ctx.fillStyle='rgba(247,249,252,.94)';ctx.fillRect(11,h-47,pitch+20,39)
   ctx.fillStyle=ctx.strokeStyle='#455c73'
   ctx.lineWidth=1.5;ctx.beginPath()
   ctx.moveTo(21,h-24);ctx.lineTo(21,h-18);ctx.lineTo(21+pitch,h-18);ctx.lineTo(21+pitch,h-24)
   ctx.stroke();ctx.font='500 11px "Segoe UI",sans-serif';ctx.textAlign='center'
   ctx.fillText(mm.toLocaleString('tr-TR',{maximumFractionDigits:5})+' mm',21+pitch/2,h-27)
  }
  ctx.restore()
 }
 const api={parse,draw,legend}
 if(typeof window!=='undefined') window.Paths46=api
 if(typeof module!=='undefined' && module.exports) module.exports=api
})()
