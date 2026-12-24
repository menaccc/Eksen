/* Assembly, document and visibility glyphs for the 32-unit Eksen sprite.
   All surfaces share the same upper-left key light as the feature tools. */
;window.AssemblyIcons35=(()=>{
 'use strict'
 const blue='url(#e35-blue)',gold='url(#e35-gold)',teal='url(#e35-teal)'
 const metal='url(#e35-steel)',paper='url(#e35-paper)'
 const ink='#143e6c',slate='#405e79',bronze='#8a480d',light='#edfbff'
 const shape=(d,fill,stroke='none',width=1.2)=>
  '<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+width+'" stroke-linejoin="round" stroke-linecap="round"/>'
 const line=(d,stroke,width=1.2)=>shape(d,'none',stroke,width)
 const glint=d=>line(d,light,.9)
 const dot=(cx,cy,r,fill)=>'<circle cx="'+cx+'" cy="'+cy+'" r="'+r+'" fill="'+fill+'" stroke="none"/>'
 const at=(x,y,body)=>'<g transform="translate('+x+' '+y+')">'+body+'</g>'
 // Reuse the same machined cube with a thin lit arris and a shaded right face.
 function die(x,y,finish,edge){
  return at(x,y,
   shape('M-6.5 3.5 0 0 6.5 3.5V11L0 14.5-6.5 11Z',finish,edge)+
   shape('M0 7 6.5 3.5V11L0 14.5Z',edge)+
   shape('M-6.5 3.5 0 0 6.5 3.5 0 7Z',finish,edge,.95)+
   line('M-5.4 3.5 0 .7 5.4 3.5 0 6.3Z','#ffffff80',.8)+
   glint('M-5.9 4.1 0 7.2V13.5'))
 }
 const page=shape('M5 2.5H18L25 9.5V29H5Z',paper,slate,1.55)+
  shape('M18 2.5V10H25Z',metal,slate,1.2)+glint('M6.2 27.8V3.8H17')
 const key='M2 9.5 16 2.5 23 6 18 8.5 23 11 18 13.5 13 11 9 13Z'
 return {
  // The key is slightly proud of the mating face so both parts remain clear.
  assembly:
   shape('M2 9.5 9 13V25.5L2 22Z',blue,ink)+
   shape('M9 13 13 11 18 13.5 23 11V23.5L9 25.5Z','#073886',ink)+
   shape('M18 8.5 23 6V9L18 11.5Z','#0c4686',ink)+
   shape('M9 15 16 18.5V29L9 25.5Z',gold,bronze)+
   shape('M16 18.5 30 11.5V22L16 29Z','#c16910',bronze)+
   shape('M9 15 13 13 18 15.5 23 13 18 10.5 23 8 30 11.5 16 18.5Z',gold,bronze)+
   shape(key,blue,ink,1.25)+glint('M3 9.4 16 3.2 21.6 6M13 10.3 18 12.8 21.6 11')+
   glint('M2.8 10.7 8.2 13.4V24M9.8 16.1 16 19.3 29.3 12.5M16 19.3V27.5'),

  link:
   line('M12 12 18 6A5.65 5.65 0 0 1 26 14L20 20M12 12A5.65 5.65 0 0 0 20 20',ink,6)+
   line('M12 12 18 6A5.65 5.65 0 0 1 26 14L20 20M12 12A5.65 5.65 0 0 0 20 20',blue,3.8)+
   glint('M12 11 17.6 5.3Q21 2.1 24.9 3.8')+
   line('M12 12 6 18A5.65 5.65 0 0 0 14 26L20 20M12 12A5.65 5.65 0 0 1 20 20',bronze,6)+
   line('M12 12 6 18A5.65 5.65 0 0 0 14 26L20 20M12 12A5.65 5.65 0 0 1 20 20',gold,3.8)+
   glint('M4.8 25.4Q2.2 21.2 5.7 17.5L11.6 11.2Q15 8.4 18.8 9.9')+
   line('M14.5 21.5Q17.5 22.5 20 20L23 17',ink,6)+
   line('M14.5 21.5Q17.5 22.5 20 20L23 17','#146dbe',3.8)+glint('M15 20.9Q17.1 21.7 19.2 19.8L22.4 16.6'),

  lock:
   line('M8.5 15V11A7.5 7.5 0 0 1 23.5 11V15',slate,5.6)+
   line('M8.5 15V11A7.5 7.5 0 0 1 23.5 11V15',metal,3.3)+
   glint('M7.9 11A8 8 0 0 1 16 3')+
   shape('M6 13H26Q28 13 28 15V27L25.5 29H6Q4 29 4 27V15Q4 13 6 13Z',gold,bronze,1.45)+
   shape('M26.5 14.3V26.5L25 28.1H5.8V26.5H24.8V14.3Z','#ab520b')+
   glint('M5.5 25V14.5H25.5')+dot(15.5,19.3,2.9,'#4e310f')+shape('M14.4 20H16.6L17.4 25H13.6Z','#4e310f'),

  explode:
   line('M12 19H20',slate,2.2)+
   die(7.5,12,blue,ink)+die(24.5,12,gold,bronze)+
   shape('M14.5 7.5H8V4L1 9 8 14V10.5H14.5Z',metal,ink)+
   shape('M17.5 7.5H24V4L31 9 24 14V10.5H17.5Z',metal,ink)+
   glint('M3.6 8.6 7 6M25 6 28.4 8.6'),

  move:
   shape('M16 1 22 8H18.3V13.7H24V10L31 16 24 22V18.3H18.3V24H22L16 31 10 24H13.7V18.3H8V22L1 16 8 10V13.7H13.7V8H10Z',blue,ink,1.25)+
   glint('M3.4 15.8 7 12.7M9 14.7H14.7V7M12.5 7 16 2.8M19 14.7H25V12.5M14.7 20V25')+
   dot(16,16,2.4,light)+dot(16,16,1.5,'#2675bd'),

  copy:
   shape('M3 2.5H15L20 7.5V22H3Z',blue,ink,1.4)+glint('M4.2 20.6V3.7H14.4')+
   shape('M11 9H23L29 15V29.5H11Z',paper,slate,1.5)+
   shape('M23 9V15H29Z',metal,slate)+glint('M12.4 28V10.4H21.7')+
   line('M15 19H25M15 23H23','#2976ad',1.8),

  eye:
   shape('M1.5 16Q16-4 30.5 16 16 36 1.5 16Z',paper,ink,1.65)+
   line('M2 16Q16-4 30 16',ink,2.3)+
   dot(16,16,8,ink)+dot(16,16,6.8,blue)+dot(16,16,3.7,'#082447')+
   dot(13.7,13,2.2,'#ffffff')+dot(19.8,19.9,1,'#b9f2ff'),

  new:page+
   line('M9.5 10.5H14M9.5 15H16','#84a0b7',1.5)+
   shape('M19.5 14H24.5V19.5H30V24.5H24.5V30H19.5V24.5H14V19.5H19.5Z',teal,'#056049',1.35)+
   glint('M15 20.6H20.6V15.1H23M25 20.6H28.8'),

  open:
   shape('M2 25V5H12L15 8H26Q27 8 27 10V26H3Z',gold,bronze,1.4)+
   glint('M3.1 22V6.2H11.4L14.4 9.1H25.6')+
   shape('M5 23V10L24 6 26.5 20Z',paper,slate,1.15)+
   shape('M4 24 6 10H26V24Z',paper,slate,1.1)+
   shape('M2 26 7 14H31L26 27H3Z',gold,bronze,1.45)+
   line('M4.6 23.8 7.9 15.1H29.2','#fff5b7',1.15)+line('M5 25.5H25.1L29 16','#c37016',1),

  save:
   shape('M3 3H23L29 9V29H3Z',blue,ink,1.6)+glint('M4.4 27.5V4.4H7')+
   shape('M8 3H22V13H8Z',metal,ink,1.25)+shape('M16.5 4.2H20V11.5H16.5Z',ink)+
   shape('M7 29V17Q7 16 8 16H24Q25 16 25 17V29Z',paper,ink,1.3)+
   line('M11 20H21M11 24H19','#7092b1',1.45)+line('M27.5 11V27.4H26.5','#0a3467',1.25),

  out:
   shape('M3 18H10V22H22V18H29V28H3Z',blue,ink,1.35)+glint('M4.3 26.4V19.2H8.6M10 23H23V19.2H27.6')+
   shape('M6 12 16 2 26 12H19.5V20H12.5V12Z',gold,bronze,1.4)+
   glint('M9 11 16 4 22.9 11M13.7 12V18.8'),

  samples:die(16,1.4,blue,ink)+die(8,15.8,gold,bronze)+die(24,15.8,teal,'#085958'),

  wire:
   shape('M16 1.5 29 8.5V23L16 30.5 3 23V8.5Z','#cceeff55',ink,1.7)+
   '<g stroke-dasharray="2.2 2.8">'+line('M16 3V16L4 22.5M16 16 28 22.5','#5180a8',1.5)+'</g>'+
   line('M3 8.5 16 16 29 8.5M16 16V30',ink,1.9)+
   glint('M4.5 8 16 2.5 27.5 8')+dot(16,16,2.1,blue),

  tree:
   line('M7 7V25H19M7 14.5H19',slate,2.5)+
   shape('M2 2H13V10H2Z',blue,ink,1.25)+glint('M3 8V3H12')+
   shape('M17 10.5H29V18.5H17Z',gold,bronze,1.2)+glint('M18 17V11.5H28')+
   shape('M17 21.5H29V29.5H17Z',teal,'#085958',1.2)+glint('M18 28V22.5H28')
 }
})()
