/* Precision sketch glyphs on the shared 32-unit tool grid. Keep the profiles
   face-on: the lower lip shows depth without distorting the geometry. */
;window.SketchIcons35=(()=>{
 'use strict'
 const blue='url(#e35-blue)',gold='url(#e35-gold)',steel='url(#e35-steel)'
 const glass='url(#e35-glass)',paper='url(#e35-paper)',navy='#103f73',ink='#125898'
 const path=(d,fill,stroke='none',w=1)=>'<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+w+'"/>'
 const line=(d,stroke=ink,w=1.5)=>path(d,'none',stroke,w)
 const group=(transform,content)=>'<g transform="'+transform+'">'+content+'</g>'
 const shift=(y,content)=>group('translate(0 '+y+')',content)
 const dot=(x,y,r=2.65,fill=gold,stroke='#914212')=>
  '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="1.1"/>'
 const node=(x,y,r=2.65)=>dot(x,y,r)+line('M'+(x-1.2)+' '+(y-.9)+'l.8-.5','#fff1ad',1.2)
 const circle=(x,y,r)=>'M'+(x-r)+' '+y+'a'+r+' '+r+' 0 1 0 '+(2*r)+' 0a'+r+' '+r+' 0 1 0 '+(-2*r)+' 0Z'
 const outline=(d,closed=true)=>
  shift(1.3,line(d,navy,3))+
  path(d,closed?paper:'none',ink,3)+
  line(d,blue,2.2)+shift(-.75,line(d,'#80d9ff',.85))
 const stroke=(d)=>shift(1.25,line(d,navy,3.7))+line(d,'#1282d4',3.3)+shift(-.65,line(d,'#71dcff',1))
 const sheet=path('M3 4H22V30H3Z','#284967','#284967',1.8)+
  path('M3 2.5H22V28H3Z',paper,'#416986',1.5)+line('M4 26V3.5H21','#fff',1.4)
 function pencil(x,y,s){
  // Local +Y is the long axis from the ferrule to the graphite point.
  return group('translate('+x+' '+y+') rotate(45) scale('+s+')',
   path('M-4 0H4V21L0 28L-4 21Z','#ffe3a2','#763907',1.5)+
   path('M-4 4H4V21L1.5 20L0 21L-2 20L-4 21Z',gold,'#8b460d',1)+
   path('M1.6 5H3.6V20L1.6 19.5Z','#c05b0e')+
   line('M-2.5 6V18.8','#fff1a2',1.5)+
   path('M-4 0H4V5H-4Z',steel,'#274d6c',1.3)+
   line('M-3 1.2H2.5','#fff',1.1)+
   path('M-1.9 25H1.9L0 28.5Z','#182f48','#182f48',1))
 }
 const frame='M4 6H28V24.5H4Z'
 const segment=stroke('M5 25L27 5')+node(5,25)+node(27,5)
 const axisArrow=path('M15 16H18V9H22L16.5 1L11 9H15Z',blue,navy,1.2)
 const icons={
  sketch:sheet+line('M6 8H17M6 12H13M6 16H9','#5085b1',1.65)+
   line('M5.5 24H12','#1373c4',2.2)+pencil(27,6,.9),
  edit:line('M2.5 28H25',navy,1.6)+pencil(26,5.5,1.09),
  line:segment,
  // The sketch editor calls its straight line / polyline command "polygon".
  polygon:segment,
  rect:outline(frame)+node(4,6)+node(28,24.5),
  center:outline(frame)+line('M5 7L27 23.5M5 23.5L27 7','#3679ac',1.45)+node(16,15.25,3),
  circle:outline(circle(16,15.5,11.85))+line('M16 15.5L24.38 7.12',ink,2)+node(16,15.5),
  ellipse:outline('M2.75 15.5a13.25 8.8 0 1 0 26.5 0a13.25 8.8 0 1 0-26.5 0Z')+node(16,15.5),
  slot:outline('M10 8H22a7.5 7.5 0 0 1 0 15H10a7.5 7.5 0 0 1 0-15Z')+
   line('M10 15.5H22')+node(10,15.5)+node(22,15.5),
  regular:outline('M16 2.5L27.3 9V22L16 28.5L4.7 22V9Z')+node(16,15.5),
  arc:outline('M4 23a12 14 0 0 1 24 0',false)+node(4,23)+node(16,9)+node(28,23),
  point:line('M16 1.5V8M16 23V30M1.5 15.5H8M24 15.5H30.5',navy,2)+
   outline(circle(16,15.5,9),false)+node(16,15.5),
  plane:path('M2 24L8.5 5H30V8L23.5 27H2Z',blue,navy,1.4)+
   path('M2 24L8.5 5H30L23.5 24Z',glass,ink,1.5)+
   path('M4 22L9.4 6.2H25L15 14Z','#defaff88')+
   line('M4 22L9.4 6.2H28','#f1feff',1.35)+
   line('M5.3 14.5H26.7M19.3 5L12.8 24','#0b6299',1.4)+
   line('M3.5 23.2H22.8L28.5 6.8','#7fe6ff',1.1),
  origin:path('M8 23V9H4L9 2L14 9H10V23Z',blue,navy,1.15)+
   path('M9 22L21 10L18 7L27 6L26 15L23 12L11 24Z','#34b592','#12634f',1.2)+
   path('M9 22H23V18L30 23.5L23 29V25H9Z',gold,'#984107',1.2)+node(9,23.5),
  leader:path('M4 26L15.5 6.5H29V10H17.5L7 28Z',blue,navy,1.2)+
   path('M2.5 29L5 17L12 21Z',gold,'#954711',1.1)+line('M18 7.5H28','#bceaff',1.1),
  guide:stroke('M4 26L9 21M13.5 16.5L18.5 11.5M23 7L27 3'),
  axis:line('M2 16H10M13.5 16H18.5M22 16H30',ink,2.7)+
   line('M6 7V25M26 7V25','#ba5b10',2.5),
  transform:[0,90,180,270].map(a=>group('rotate('+a+' 16 16)',axisArrow)).join('')+node(16,16),
  mirror:path('M2 25V5L12 25Z',blue,navy,1.6)+
   path('M30 25V5L20 25Z',glass,ink,1.6)+line('M16 3V9M16 13V19M16 23V29','#df7911',2.6),
  trim:path('M10 22L26 4L29 3L28 7L13 24Z',steel,'#355674',1.5)+
   path('M10 10L26 28L29 29L28 25L13 8Z',steel,'#355674',1.5)+
   [8,24].map(y=>dot(7,y,5,blue,navy)+dot(7,y,2.15,'#fff',navy)).join('')+node(17.5,16),
  pickLoops:line('M5 24H3V18M3 12V5H10M16 5H23V9M10 24H12',ink,2.6)+
   path('M12 10L29 17L22 19L26 27L21.5 29L18 21L13 26Z',gold,'#763907',1.6)+
   line('M14 21L13.5 12.5L22 16','#fff1a2',1.4),
  closeLoop:outline('M4 16V25H27V5H10',false)+
   path('M3 9L9 2L9 6L17 6V10H9V14Z',gold,'#87430e',1.1),
  measure:
   // Vernier beam, jaws, thumb slide and the measured span.
   path('M2 5H30V11H2Z',steel,'#264664',1.3)+
   line('M3 6H29','#fff',1.2)+line('M10 6V9M13 6V8M16 6V9M26 6V8','#395670',1.2)+
   path('M2 4H7V21L2 16Z',steel,'#1e4569',1.45)+
   path('M22 11H27V16L22 21Z',steel,'#1e4569',1.4)+
   path('M18 3H25V13H18Z',blue,navy,1.25)+
   line('M19 11V4.5H24','#7edaef',1.1)+dot(21.5,8,1.6,steel,navy)+
   line('M7 23V30M22 23V30','#324f6b',1.6)+
   path('M7 26L12 22.5V25H17V22.5L22 26L17 29.5V27H12V29.5Z',gold,'#89410a',1),
  sliders:[7,16,25].map((y,i)=>shift(y,
   path('M3 -1.6H29V1.6H3Z',steel,navy,1)+
   dot([10,22,14][i],0,4,i===1?gold:blue,i===1?'#94500e':navy)+
   line('M'+[8,20,12][i]+' -1.7l2-.7','#e2f9ff',1.4))).join(''),
  profile:path('M4 6H26V24H4Z',steel,navy,1.5)+
   path('M9 10H21V20H9Z',paper,ink,1.5)+
   line('M3 27H24Q29 27 29 22V7Q29 3 25 3H3','#b96214',2.6)+
   path('M2 27L8 23V31Z',gold,'#914212',1),
  drawing35:path('M2 5H30V27H2Z','#315578','#315578',1.4)+
   path('M2 4H30V25H2Z',paper,'#386187',1.45)+
   line('M3 24V5H29','#fff',1.3)+
   path('M5 8H16V18H5Z','#b9e3fc',ink,1.5)+
   dot(10.5,13,2.5,'#fff',ink)+path('M20 8H26V18H20Z','#b9e3fc',ink,1.5)+
   line('M5 20V23M16 20V23M5 21.5H16','#476283',1.3)+
   path('M19 21H29V25H19Z',gold,'#944d0e',1)
 }
 return Object.fromEntries(Object.entries(icons).map(([key,body])=>[key,
  '<g fill="none" stroke="none" stroke-linecap="round" stroke-linejoin="round">'+body+'</g>']))
})()
