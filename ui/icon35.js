/* Eksen 0.35. Shared paint servers and object silhouettes, authored on a
   32-unit grid. All geometry is static. A tool instance is just one <use>. */
;window.Icon35=(()=>{
 'use strict'
 const colors={
  blue:['#83e1ff','#248ee9','#0e62c5','#073779'],
  glass:['#e4fbff','#75daff','#3899eb','#175fa6'],
  gold:['#fff4ac','#ffc431','#fa8b0d','#b54409'],
  teal:['#8df8eb','#22c4bc','#0c9699','#045668'],
  paper:['#ffffff','#f9fcff','#e1efff','#a8c6e5'],
  steel:['#edfaff','#a1b9d5','#fbfdff','#a4bad3','#597695'],
  top:['#d4f6ff','#9ad9ff','#52b9ff','#94dcff','#439eeb'],
  nickel:['#9cbbd4','#547495','#7998b7','#314b69'],
  side:['#217dd1','#0c5aae','#104c98','#083472'],
  slot:['#072e57','#134881','#3979b9','#76b9ee'],
  lathe:['#123c72','#2787dc','#b2eaff','#50b7ff','#0f68bd','#0a3975','#3b82c7'],
  bore:['#6d290d','#a6460a','#fd9614','#ffcc52','#ae4e0b'],
  brushed:['#5e7d99','#b7cad7','#f1f6ff','#9eb8d1','#476482','#26415c','#69839b'],
  edge:['#fff4bd','#ffb914','#f37707','#ffbf46'],
  emerald:['#73e996','#30c77a','#0a8943','#00552f']
 }
 const def=(name,stops)=>'<linearGradient id="e35-'+name+'" x1="0" x2="100%" y1="0" y2="'+(['brushed','bore','lathe'].includes(name)?'0':'100%')+'">'+stops.map((c,i)=>'<stop offset="'+(i/(stops.length-1))+'" stop-color="'+c+'"/>').join('')+'</linearGradient>'
 const ink='#133f71',dark='#273f5b',amber='#8e3d0d'
 const paint=c=>colors[c]?'url(#e35-'+c+')':c
 const path=(d,c='none',stroke='none',w=1.1)=>'<path d="'+d+'" fill="'+paint(c)+'" stroke="'+paint(stroke)+'" stroke-width="'+w+'"/>'
 const line=(d,c='#f8ffff',w=1.05)=>path(d,'none',c,w)
 const ellipse=(x,y,w,h,c,s='none',t=1.1)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+w+'" ry="'+h+'" fill="'+paint(c)+'" stroke="'+paint(s)+'" stroke-width="'+t+'"/>'
 const group=(t,s)=>'<g transform="'+t+'">'+s+'</g>'
 const cylinder=(r,y,h,b=5,material='lathe',lid='top',border=ink)=>
  path('M'+(16-r)+' '+y+'v'+h+'a'+r+' '+b+' 0 0 0 '+(r*2)+' 0v-'+h+'Z',material,border,1.25)+
  ellipse(16,y,r,b,lid,border,1.25)+
  line('M'+(17-r)+' '+(y+.45)+'a'+(r-1)+' '+(b-.4)+' 0 0 0 '+(r*2-2)+' 0','#eafaff',1)
 const node=(x,y,c='gold')=>ellipse(x,y,2.55,2.55,c,amber)+line('M'+(x-1.3)+' '+(y-.4)+'l.8-.9','#fff7cf',1)
 const up=path('M12.6 17V9H8.4L16 1l7.6 8h-4.2v8L16 19Z','gold',amber,1.35)+line('M11.4 7.9 16 3 20.6 7.9M14 10v6','#fff6bc')
 const down=group('translate(0 20) translate(0 -1) scale(1 -1)',up)
 const cube=path('M2 9 16 2 30 9V22L16 30 2 22Z','blue',ink,1.35)+
  path('M16 16 30 9V22L16 30Z','side',ink)+
  path('M2 9 16 2 30 9 16 16Z','top',ink)+line('M3 9.8 16 16.5 29 9.8M16 16.5V29','#d3f8ff')+
  line('M4 8.9 16 3 25 7.6','#ffffffb0')
 const plate=(upper='top',left='blue',right='side',border=ink)=>
  path('M1.5 14 16 6l14.5 8v8L16 30 1.5 22Z',left,border,1.35)+
  path('M16 22 30.5 14v8L16 30Z',right,border)+
  path('M1.5 14 16 6l14.5 8L16 22Z',upper,border)+
  line('M2.5 14.7 16 22.2l13.5-7.5M16 22.2v6.7','#e3f7ff')
 const steel=plate('paper','steel','nickel',dark)
 const bore=(x,y,rx,ry)=>ellipse(x,y+.9,rx,ry,'#f2fcff')+ellipse(x,y,rx,ry,'slot',ink,1.1)
 const tool=path('M11 1.8h10v8L18 13h-4l-3-3.2Z','brushed',dark,1.25)+
  path('M13.5 12h5v10L16 25l-2.5-3Z','gold',amber,1.2)+
  line('M14 16.5l4-2m-4 6 4-2','#92420b',1.4)+line('M12 4h8','#fff')
 const boss=path('M7 11 16 6l9 5v8l-9 5-9-5Z','blue',ink)+
  path('M16 16 25 11v8l-9 5Z','side',ink)+
  path('M7 11 16 6l9 5-9 5Z','top',ink)+line('M8 11.9 16 16.4l8-4.5M16 17v6','#b7efff')
 const turn=path('M25 5C13-3 1 3 2 12c.3 3 2 5 5 6L4 21l10-1-4-9-1.6 3.1C4 12 5.7 7 9 5.5c4.1-2.3 11-2 16-.5Z','gold',amber,1.15)+line('M4 11Q4 4 13 3','#fff9c2')
 const cutSlot=path('M5 14 16 8l11 6-11 6Z','bore',amber,1.1)+path('M5 14 16 8v6l-5 3Z','#773207')+
  line('M6 15 16 20.4 26 15','#fffce3')
 const folded=path('M2 9 13 3l6 3v10l10 5v3l-11 6L4 23V12L2 11Z','steel',dark,1.4)+
  path('M2 9 13 3l6 3-11 6Z','top',ink)+path('M8 12 19 6v10L8 22Z','side',ink)+
  path('M8 22 19 16l10 5-11 6Z','glass',ink)+path('M18 27 29 21v3l-11 6Z','blue',ink)+
  line('M2.8 9.8 7 12v9.6q0 .9 1 1.4l10 5 10-5.9','#fff',1.25)+line('M9 20.7 18.2 15.8','#64defd',1.2)
 function corner(round){
  return path('M2.5 11 14 4h15v18l-11 7H2.5Z','blue',ink,1.25)+
   path('M18 22 29 15v7l-11 7Z','side',ink)+
   path('M2.5 11 14 4h5L8 11Z','top',ink)+
   path('M18 21 29 14v8l-11 7Z','side',ink)+
   path(round?'M8 11 19 4Q29 4 29 14L18 21Q18 11 8 11Z':'M8 11 19 4 29 14 18 21Z',round?'edge':'gold',amber,1.25)+
   path(round?'M2.5 11H8Q18 11 18 21v8H2.5Z':'M2.5 11H8l10 10v8H2.5Z','blue',ink,1.2)+
   line(round?'M3.4 12H8Q17 12 17 21v7':'M3.4 12H8l9 9v7')+
   line(round?'M14 11.3 24.5 5.2M17 15 27.6 8.4':'M10 11 19 5.6 27.5 14','#fff6c3',1.1)
 }
 const spline=(d,nodes)=>line(d,ink,3.8)+line(d,'#309afa',2.45)+line(d,'#97edff',.75)+nodes.map(p=>node(...p)).join('')
 const assets={...window.SketchIcons35,...window.AssemblyIcons35,
  cube,box:plate(),disc:cylinder(13,8,15,5.8),layer:group('translate(0 -3)',plate())+group('translate(0 -1) scale(1 .78)',steel),
  sheet35:folded,fillet:corner(true),chamfer:corner(false),
  extrude:group('translate(0 7) scale(1 .79)',steel)+boss+up,
  revolve:cylinder(12,19,6,4.7)+cylinder(7,9,9,3.25)+bore(16,9,3.25,1.6)+turn,
  hole:plate()+bore(16,14,7,4)+ellipse(16,14,6,3,'brushed',dark,.8)+ellipse(16,15.3,4.8,2,'#102e54'),
  pocket:steel+path('M5.8 14 16 8.7 26.2 14 16 19.4Z','slot',ink,1.2)+path('M10 16.2 16 13l6 3.2L16 19.5Z','glass',ink,.9),
  cut:group('translate(0 6) scale(1 .8)',steel+cutSlot)+down,
  turnCut35:cylinder(13,14,10,5,'brushed','paper',dark)+ellipse(16,14,8,3.2,'bore',amber,1.2)+ellipse(16,15,6,2,'#632e1d')+turn,
  drill35:group('translate(0 9) scale(1 .72)',steel+bore(16,14,5,3))+group('scale(1 .83)',tool),
  cam:group('translate(0 9) scale(1 .72)',plate()+cutSlot)+tool,
  pattern:cylinder(14,13,7,8)+bore(16,13,4.5,2.65)+
    Array.from({length:6},(_,k)=>{const a=Math.PI*k/3;return ellipse(16+10*Math.cos(a),13+5.5*Math.sin(a),2.25,1.65,'gold',amber,.95)}).join(''),
  sketchSpline35:spline('M3 22C8-15 23 47 29 8',[[3,22],[16,16],[29,8]]),
  controlSpline35:line('M3 26 8 4 25 6 29 26','#7193b0',1.5)+spline('M3 26C8 4 25 6 29 26',[[3,26],[8,4],[25,6],[29,26]]),
  loopSpline35:spline('M6 12C9 4 13 3 17 5S35 17 24 24 0 29 6 12Z',[[6,12],[17,5],[24,24]]),
  shell:group('translate(0 -4) scale(1 1.18)',plate()+path('M6 14 16 8.6 26 14 16 19.5Z','slot',ink)+line('M7 14 16 19 25 14','#dbf9ff')),
  draft:path('M3 25 8 6H24L29 25Q16 34 3 25Z','lathe',ink,1.3)+ellipse(16,6,8,3.5,'top',ink)+line('M4 25 9 7','#edffff')+line('M3 3V18L7 4Z','#cb6a0d',1.65),
  moveface:group('translate(0 10) scale(1 .65)',plate('gold','steel','nickel',dark))+up,
  scale:group('translate(0 13) scale(.6)',cube)+line('M11 20 28 3M17 3H28V14',ink,4)+line('M11 20 28 3M17 3H28V14','#4cbdff',2),
  offset:line('M4 27V12Q4 4 12 4H27',ink,4.6)+line('M4 27V12Q4 4 12 4H27','#7ec9ff',2.5)+line('M13 28V17Q13 13 17 13H28',amber,4)+line('M13 28V17Q13 13 17 13H28','#ffc340',1.9),
  loft:path('M2 20Q9 18 9 6H23Q23 18 30 20V23L16 30 2 23Z','lathe',ink,1.3)+ellipse(16,6,7,3,'gold',amber)+line('M3 20 16 27 29 20','#c7f7ff'),
  sweep:line('M7 26V16Q7 7 16 7H25',ink,11)+line('M7 26V16Q7 7 16 7H25','#2782cb',9)+line('M5 25V16Q5 5 16 5H24','#abebff',2.2)+ellipse(25,7,3.5,5,'gold',amber)+ellipse(7,26,5,3.3,'glass',ink),
  thread8:cylinder(8.5,6,20,3.2,'brushed','paper',dark)+[9,13,17,21,25].map(y=>line('M6 '+y+'l20 -4',dark,3.25)+line('M6 '+(y-.65)+'l20 -4','#e8f4ff',1.4)).join(''),
  shade:ellipse(16,16.5,13.6,13.6,'url(#e35-ball)',ink,1.25)+ellipse(11,9,3.6,1.45,'#fff'),
  light:path('M11 22Q10 19 7.5 16A10 10 0 1 1 24.5 16Q22 19 21 22Z','gold',amber,1.35)+
    line('M9.5 11A6 6 0 0 1 16 5','#fff',2.2)+path('M10.5 22H21.5V27L18 30H14L10.5 27Z','brushed',dark)+line('M11 24.6H21M12 27H20',dark),
  palette:ellipse(16,16,14,12,'paper',dark)+ellipse(9,14,3.6,3.6,'blue')+ellipse(17,10,3.6,3.6,'gold')+ellipse(24,16,3.6,3.6,'teal')+ellipse(14,21,2.6,2.35,'#fff',dark),
  camera:path('M2 9H9L12 5H21L24 9H30V27H2Z','steel',dark,1.3)+ellipse(16,18,8,8,'brushed',dark)+ellipse(16,18,5.7,5.7,'slot',ink)+ellipse(14,15.7,1.9,1.9,'#c2faff')+line('M24 12h3','#ec7700',2),
  grid:group('translate(16 16) scale(1 .8) rotate(30) translate(-16 -16)',path('M5 5H27V27H5Z','paper',ink,1.65)+line('M12 5V27M20 5V27M5 12H27M5 20H27','#2c7bbb',1.8))
 }
 assets.thread=assets.thread8
 const actionIcon={'cut-revolve':'turnCut35','sheet':'sheet35','draft13-spline':'sketchSpline35',
  'draft13-control-spline':'controlSpline35','draft13-periodic':'loopSpline35','space-new-drawing':'drawing35',
  'surface-hole':'drill35','step-hole':'drill35','context-bore':'drill35','surface-add':'extrude',
  'op-drill':'drill35','op-spot':'drill35','op-pocket':'pocket','space-new-assembly':'assembly',
  'add-part':'assembly','vis-style':'shade','vis-light':'light','drawing':'drawing35','doc-tabs':'viewList'}
 const keys=new Set(Object.keys(assets))
 function install(legacy){
  const host=document.createElementNS('http://www.w3.org/2000/svg','svg')
  host.id='eksenPaint35';host.setAttribute('aria-hidden','true')
  host.setAttribute('width','0');host.setAttribute('height','0')
  const defs=Object.entries(colors).map(([k,v])=>def(k,v)).join('')+
   '<radialGradient id="e35-ball" cx=".33" cy=".23" r=".77"><stop stop-color="#f7ffff"/><stop offset=".28" stop-color="#8ad8ff"/><stop offset=".73" stop-color="#145295"/><stop offset=".93" stop-color="#0c2858"/><stop offset="1" stop-color="#4485b9"/></radialGradient>'
  // Preserve minimal monochrome glyphs for small confirm/cancel and zoom controls.
  // Other legacy profiles receive a shallow bevel without changing their meaning.
  for(const [k,d] of Object.entries(legacy)){
   if(keys.has(k)||['plus','minus','down','close','arrow','check','more','fit','search','info'].includes(k))continue
   if(!/^[A-Za-z][A-Za-z0-9]*$/.test(k)||typeof d!=='string'||!/^M[0-9 ,A-Za-z.-]+$/.test(d))continue
   assets[k]=group('translate(1 .7) scale(1.25)',group('translate(0 1.25)',line(d,'#103462',2.25))+line(d,'#1a73be',2.2)+group('translate(0 -.6)',line(d,'#80c4f5',.7)))
   keys.add(k)
  }
  const items=Object.entries(assets).map(([k,v])=>'<g id="tool35-'+k+'" fill="none" stroke="none" stroke-width="1" stroke-linecap="round" stroke-linejoin="round">'+v+'</g>').join('')
  host.innerHTML='<defs>'+defs+items+'</defs>'
  document.body.append(host)
 }
 const resolve=(k,action)=>Object.hasOwn(actionIcon,action)?actionIcon[action]:k
 function render(name,action){
  const k=resolve(name,action)
  return keys.has(k)?'<svg class="solidIcon35" viewBox="0 0 32 32" focusable="false" aria-hidden="true"><use href="#tool35-'+k+'"/></svg>':''
 }
 return {install,render,has:k=>keys.has(k)}
})()
