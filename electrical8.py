"""Eksen electrical workbench. Panel/board mm coordinates start at lower left, +Y up.
This produces labelled mechanical envelopes, not vendor solids or circuit models.
"""
import io, csv, math
import assembly, parts, routing
import FreeCAD as App
import Part

def _num(n, key, lo=.1, hi=2000):
    if type(n) not in (float,int) or not lo<=n<=hi:
        raise ValueError(f'{key} için {lo:g} ile {hi:g} arasında sayı girin.')
    return float(n)

def _text(s):
    if not isinstance(s,str) or not s.strip() or len(s)>64 or not s.isprintable():
        raise ValueError('Bileşen adını kontrol edin.')
    return s.strip()

def _place(rows):
    if not isinstance(rows,list) or not 1<=len(rows)<=1000:
        raise ValueError('1–1000 kart bileşeni seçin.')
    names=set()
    out=[]
    for r in rows:
        if not isinstance(r,dict):raise ValueError('Bileşen bilgileri eksik.')
        name=_text(r.get('ref'))
        if name.casefold() in names:raise ValueError(f'{name} etiketi yineleniyor.')
        names.add(name.casefold())
        side=r.get('side','top')
        if side not in ('top','bottom'):raise ValueError(f'{name} için yüz geçersiz.')
        obj=dict(ref=name,side=side,part=_text(r['part']) if r.get('part') else '')
        for key in ['x','y','w','h','d','angle']:
            obj[key]=_num(r.get(key,0 if key=='angle' else None),name+' / '+key,-10000 if key in ('x','y','angle') else .1,10000 if key in ('x','y','angle') else 2000)
        out.append(obj)
    return out

def _csv(raw):
    if not isinstance(raw,str) or len(raw)>512000:raise ValueError('Yerleşim CSV sınırı 512 kB.')
    raw=raw.lstrip('\ufeff').strip()
    if not raw:raise ValueError('Yerleşim tablosu boş.')
    sep=max(';,\t',key=lambda key:raw.splitlines()[0].count(key))
    reader=csv.reader(io.StringIO(raw),delimiter=sep)
    fields=[s.strip().lower() for s in next(reader)]
    names={'x':['x','posx'],'y':['y','posy'],'ref':['ref','reference','designator'],'part':['part','package','val','footprint'],
           'angle':['angle','rotation','rot'],'side':['side','layer'],'w':['width','w'],'h':['length','h'],'d':['height','d']}
    indexes={key:next((fields.index(k) for k in candidates if k in fields),-1) for key,candidates in names.items()}
    if any(indexes[k]<0 for k in ['ref','x','y']):raise ValueError('CSV sütunları Ref, X ve Y içermeli.')
    defaults=dict(w=4,h=3,d=2,angle=0,part='',side='top')
    result=[]
    for line,row in enumerate(reader,2):
        if not row or not any(t.strip() for t in row):continue
        if len(row)!=len(fields):raise ValueError(f'{line}. satırda sütun sayısı farklı.')
        data=defaults.copy()
        for key,i in indexes.items():
            if i<0:continue
            val=row[i].strip()
            if key=='side':
                side=val.lower()
                data[key]={'front':'top','f.cu':'top','back':'bottom','b.cu':'bottom'}.get(side,side)
            elif key in ('ref','part'):data[key]=val
            else:
                try:data[key]=float(val.replace(',','.'))
                except ValueError:raise ValueError(f'{line}. satırda {key} sayısal olmalı.') from None
        result.append(data)
    return dict(items=_place(result),estimated=[k for k in 'whd' if indexes[k]<0])

def _model(source,board):
    if not isinstance(source,dict):raise ValueError('Pano veya kart ölçüleri eksik.')
    w,h,t=[_num(source.get(k),k) for k in ['w','h','t']]
    rows=_place(source.get('items'))
    def block(i,name,width,height,depth,x,y,z,angle=0):
        return dict(id='ec'+str(i),name=name,position=[x,y,z],rotation=[0,0,angle],fixed=i==0,
                    model=dict(stock=dict(type='rect',w=width,h=height,t=depth,r=0)))
    components=[block(0,'Devre kartı' if board else 'Pano plakası',w,h,t,w/2,h/2,0)]
    for i,r in enumerate(rows,1):
        a=math.radians(r['angle'])
        u,v=abs(math.cos(a)),abs(math.sin(a))
        dx,dy=(r['w']*u+r['h']*v)/2,(r['h']*u+r['w']*v)/2
        if min(r['x']-dx,w-r['x']-dx,r['y']-dy,h-r['y']-dy)<-1e-6:
            raise ValueError(f"{r['ref']} sınırın dışında.")
        z=r['d'] if r['side']=='top' else -t
        components.append(block(i,r['ref'],r['w'],r['h'],r['d'],r['x'],r['y'],z,r['angle']))
    model=assembly.validate(dict(components=components),parts.validate)
    return dict(model=model)

def _lengths(routes):
    if not isinstance(routes,list) or len(routes)>128:raise ValueError('En fazla 128 hat desteklenir.')
    lengths=[]
    for row in routes:
        try:
            route=routing.validate(row)
            if route['kind'] not in ('wire','cable') or route['mode']!='bend':raise ValueError('Tel veya kablo seçin.')
            vec=[App.Vector(*p) for p in route['points']]
            if sum((b-a).Length for a,b in zip(vec,vec[1:]))>100000:raise ValueError('Hat en çok 100 m olabilir.')
            path,_=routing._rounded(route,vec,route['d']/2)
            if path.isClosed() or not path.isValid():raise ValueError('Hat için uçlar farklı olmalı.')
            lengths.append(dict(length=path.Length,cut=path.Length+route['extra']))
        except (RuntimeError,ArithmeticError,ValueError,Part.OCCError) as e:
            lengths.append(dict(error=str(e)[:160]))
    return dict(lengths=lengths)

def run(data):
    kind=data.get('action')
    if kind=='read':
        try:return _csv(data.get('text'))
        except csv.Error:raise ValueError('Yerleşim tablosu okunamadı.') from None
    if kind in ('panel','board'):return _model(data.get('layout'),kind=='board')
    if kind=='measure':return _lengths(data.get('routes'))
    raise ValueError('Elektrik işlemi geçersiz.')
