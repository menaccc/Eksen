"""Compact single stroke capital alphabet for metric tool-centre lettering.
Each pair encodes X and Y on a 4 by 6 grid. Y=2 is the baseline.
Every stroke has its own clearance move, including dots and accents.
"""
import math
from audit import _touch

# X first, 2-unit descender and 2-unit accent area. Y=A means 10.
GLYPHS={
'A':'022842 1444','B':'02083847463505 3544423202','C':'4738180703123243',
'D':'02082847433202','E':'48080242 0535','F':'020848 0535',
'G':'47381807031232434525','H':'0208 0545 4248','I':'0848 2822 0242',
'J':'084843321203','K':'0208 480542','L':'080242','M':'0208254842',
'N':'02084248','O':'180703123243473818','P':'02083847463505',
'Q':'180703123243473818 2441','R':'02083847463505 2542',
'S':'473818070615354443321203','T':'0848 2822','U':'080312324348',
'V':'082248','W':'0812253248','X':'0842 0248','Y':'082548 2522','Z':'08480242',
'0':'180703123243473818 1347','1':'072822 0242','2':'0718384746350242',
'3':'083847463525 3544433202','4':'3832 380444','5':'4808053544433202',
'6':'473818070312324344351504','7':'08483612','8':'15060718384746351504031232434435',
'9':'031232434738180706153546','-':'0545','_':'0242','+':'0545 2723','/':'0248','.':'2223',':':'2223 2627',
'Ø':'180703123243473818 0248','(':'38171332',')':'18373312','=':'0646 0444','%':'0248 0806171808 4232334342'
}
GLYPHS.update({'Ç':GLYPHS['C']+' 223110','Ş':GLYPHS['S']+' 223110',
 'İ':GLYPHS['I']+' 292A','Ö':GLYPHS['O']+' 191A 393A','Ü':GLYPHS['U']+' 191A 393A',
 'Ğ':GLYPHS['G']+' 0A19394A'})
def text(value):
    if not isinstance(value,str) or not 1<=len(value)<=48 or not value.strip():
        raise ValueError('Kazıma metni 1–48 karakter olmalı.')
    raw=value.replace('i','İ').replace('ı','I').upper()
    if len(raw)>48 or any(c!=' ' and c not in GLYPHS for c in raw):
        raise ValueError('Yalnız harf, rakam, boşluk ve - + / . : _ Ø ( ) % = kullanın.')
    return raw

def strokes(model,config,stock,tool):
    from cam import _inside,_number
    label=text(config.get('mark'))
    height=_number(config,'cap','Harf boyu',.1,1000)
    spacing=_number(config,'gap','Harf aralığı',.01,500)
    x,y=[_number(config,k,'Yazı merkezi',-2000,2000) for k in ('mx','my')]
    phi=math.radians(_number(config,'turn','Metin açısı',-360,360))
    scale=height/6
    if tool>scale*1.01 or spacing<tool:raise ValueError('Takım çapı harf boyunun altıda birini ve harf aralığını aşamaz.')
    si,co=math.sin(phi),math.cos(phi)
    empty=[]
    for f in model['features']:
        if f['type']=='hole':
            r=f.get('sink',f.get('steps',[f])[0])['d']/2
            a=b=0
        else:
            r=f['r']
            a,b=f['w']/2-r,f['h']/2-r
        empty.append((dict(xmin=f['x']-a,xmax=f['x']+a,ymin=f['y']-b,ymax=f['y']+b),r))
    result=[]
    rad=tool/2+2e-6
    for i,char in enumerate(label):
        if char==' ':continue
        offset=(i-(len(label)-1)/2)*(4*scale+spacing)
        for path in GLYPHS[char].split():
            pts=[]
            for j in range(0,len(path),2):
                dx=(int(path[j])-2)*scale+offset
                dy=(int(path[j+1],16)-5)*scale
                p=(round(x+dx*co-dy*si,6),round(y+dx*si+dy*co,6))
                if not _inside(stock,(rad,rad,rad),*p):
                    raise ValueError(f'{i+1}. karakterde takım parça sınırını aşıyor.')
                if pts and any(_touch(*pts[-1],*p,area,r+rad) for area,r in empty):
                    raise ValueError(f'{i+1}. karakter delik veya cep ile kesişiyor.')
                pts.append(p)
            result.append(pts)
    return result
