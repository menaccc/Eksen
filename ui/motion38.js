window.Motion38=(()=>{
 'use strict'
 const operations={
  profile:'OUTSIDE PROFILE',pocket:'POCKET',drill:'PECK DRILL',face:'FACING',spot:'SPOT DRILL',
  millbore:'CIRCULAR POCKET',seat:'COUNTERBORE',sink:'COUNTERSINK',engrave:'TEXT ENGRAVING',
  surface37:'3D SURFACE FINISH',rough37:'Z LEVEL ROUGHING',contour37:'FREEFORM CONTOUR',pocket37:'FREEFORM POCKET'
 }
 const header='index,motion,x_center_mm,y_center_mm,z_tip_mm,feed_mm_min,spindle_rpm,tool_diameter_mm,operation,frame'
 const check=ok=>{if(!ok)throw Error('Takım yolu ve işlem ayarları uyuşmuyor. Yolu yeniden hesapla.')}
 const numeric=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max
 // cam.py emits up to six fractional digits for rates and coordinates.
 const rounded=(a,b)=>Math.abs(a-b)<=0.00000050002

 // Accept only Eksen's own single-operation blocks. The first coordinates
 // describe the starting point in G54, without assuming an approach path.
 function blocks(text,op,tool){
  check(typeof text==='string'&&text.length<=8000000)
  const lines=[]
  for(const raw of text.split(/\r?\n/)){
   const s=raw.trim().replace(/^N\d+ +/,'')
   if(!s||s==='%'||/^%_N_EKSEN[0-9]{4}_MPF$/.test(s))continue
   if(/^\([^()]*\)$/.test(s)){
    // Compare the cutter tag when present. Never export comment text.
    const tag=s.match(/^\(([A-Z0-9 ]+) - (\d+(?:\.\d+)?) MM\b/)
    if(tag)check(tag[1]===operations[op]&&rounded(Number(tag[2]),tool))
    continue
   }
   lines.push(s)
  }
  let i=0
  if(/^O\d+$/.test(lines[i]))i++
  for(const word of ['G21','G17','G90','G94','G40','G80','G54'])check(lines[i++]===word)
  if(lines[i]==='G61')i++
  return {
   read(command,axes){
    const words=lines[i++]?.split(/ +/)
    check(words?.[0]===command&&words.length===axes.length+1)
    return Array.from(axes,(axis,j)=>{
     const word=words[j+1]
     check(word[0]===axis&&/^-?\d{1,9}(?:\.\d{0,6})?$/.test(word.slice(1)))
     return Number(word.slice(1))
    })
   },
   end(){check(lines[i++]==='M5'&&['M2','M30'].includes(lines[i++])&&i===lines.length)}
  }
 }

 function csv(plan,setup){
  const moves=plan?.moves
  check(Array.isArray(moves)&&moves.length>=3&&moves.length<=50000)
  check(typeof setup?.op==='string'&&Object.hasOwn(operations,setup.op))
  const {op,tool=6,rpm=10000,safe=5,feed=600,plunge=150}=setup
  const solid=op.endsWith('37')
  const minimum=solid ? .1 : .01
  check(numeric(tool,minimum,1000)&&numeric(safe,minimum,1000))
  check(Number.isInteger(rpm)&&numeric(rpm,1,200000)&&numeric(feed,.01,100000)&&numeric(plunge,.01,100000))
  const catalog=['haas39','fanuc39','siemens39','tnc39'].includes(plan.post)
  if(catalog)check(plan.check39?.moves===moves.length&&plan.check39?.rpm===rpm&&!!plan.gcode)
  const tnc=plan.post==='heidenhain_tnc640'
  if(tnc)check(plan.postCheck==='linear-path-match'&&!!plan.gcode)
  const nc=blocks(catalog?plan.neutral39:tnc?plan.sourceGcode:plan.gcode,op,tool)
  const [startZ]=nc.read('G0','Z'),[startX,startY]=nc.read('G0','XY')
  check(startX===0&&startY===0&&rounded(startZ,safe)&&nc.read('M3','S')[0]===rpm)
  const rows=[header]
  let px=0,py=0,pz=startZ,entered=false
  for(let i=0;i<moves.length;i++){
   const point=moves[i]
   check(Array.isArray(point)&&point.length===4)
   const [x,y,z,mode]=point
   let rate=''
   if(!i){
    check(mode==='rapid'&&x===0&&y===0&&z===startZ)
   }else if(mode==='rapid'){
    check(z===startZ)
    if(pz===z){
     const [u,v]=nc.read('G0','XY')
     check(x===u&&y===v)
    }else check(x===px&&y===py&&nc.read('G0','Z')[0]===z)
   }else if(mode==='plunge'){
    const [w,f]=nc.read('G1','ZF')
    check(pz===startZ&&x===px&&y===py&&z===w&&z<pz&&rounded(f,plunge))
    entered=true
    rate=f
   }else{
    check(mode==='cut'&&pz<startZ&&z<startZ)
    const data=nc.read('G1',solid?'XYZF':'XYF')
    rate=data.pop()
    check(x===data[0]&&y===data[1]&&z===(solid?data[2]:pz))
    check(rounded(rate,z<pz?Math.min(feed,plunge):feed))
   }
   rows.push([i,i?mode:'origin',x,y,z,rate,rpm,tool,op,'G54_ABSOLUTE'].join(','))
   px=x;py=y;pz=z
  }
  check(entered&&pz===startZ)
  nc.end()
  return rows.join('\r\n')+'\r\n'
 }
 return {csv}
})()
