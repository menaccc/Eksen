"""Repeat a sketch tool in its own work plane, before the final boolean."""
import math
import FreeCAD as App
import Part

V=App.Vector
def validate(raw):
    if not isinstance(raw,dict) or raw.get('type') not in ('linear','circular','mirror','table'):
        raise ValueError('Doğrusal, dairesel veya ayna dizisi seçin.')
    def num(k,default,limit=4000):
        n=raw.get(k,default)
        if type(n) not in (int,float) or not -limit<=n<=limit:
            raise ValueError('Dizi ölçüsü sınır dışında.')
        return float(n)
    def count(k,default):
        n=raw.get(k,default)
        if type(n)!=int or n<1 or n>64:raise ValueError('Adet 1 ile 64 arasında olmalı.')
        return n
    kind=raw['type']
    if kind=='table':
        rows=raw.get('copies')
        if not isinstance(rows,list) or not 1<=len(rows)<=63:
            raise ValueError('Kaynaktan ayrı olarak 1–63 dizi satırı girin.')
        copies=[]
        for i,row in enumerate(rows,1):
            if not isinstance(row,list) or len(row)!=5 or type(row[4]) is not bool:
                raise ValueError(f'{i}. dizi satırı hatalı.')
            for value,(low,high) in zip(row,((-4000,4000),(-4000,4000),(-360,360),(.01,20))):
                if type(value) not in (float,int) or not low<=value<=high:
                    raise ValueError(f'{i}. satırda ofset, açı veya ölçek sınır dışında.')
            copies.append([*map(float,row[:4]),row[4]])
        if all(c[-1] for c in copies):
            raise ValueError('En az bir kopya etkin olmalı.')
        return dict(type=kind,copies=copies)
    if kind=='mirror':
        if raw.get('axis') not in ('x','y'):raise ValueError('Ayna ekseni seçin.')
        return dict(type=kind,axis=raw['axis'],offset=num('offset',0))
    nx=count('count',2)
    if kind=='circular':
        angle=num('angle',360,360)
        if nx<2 or abs(angle)<.01:raise ValueError('Adet en az 2, açı sıfırdan farklı olmalı.')
        return dict(type=kind,count=nx,angle=angle,x=num('x',0),y=num('y',0))
    ny=count('rows',1)
    dx,dy=num('dx',20),num('dy',20)
    if not 2<=nx*ny<=64 or (nx>1 and abs(dx)<.01) or (ny>1 and abs(dy)<.01):
        raise ValueError('Toplam 2–64 eleman seçin. Tekrarlanan yönde aralık sıfır olamaz.')
    return dict(type=kind,count=nx,rows=ny,dx=dx,dy=dy)

def make(doc,tool,spec,previous,frame=None):
    a=spec['pattern']
    if frame is None:frame=(tool.Base if spec['kind']=='extrude' else tool.Source).Placement
    u,v,n=[frame.Rotation.multVec(V(*p)) for p in ((1,0,0),(0,1,0),(0,0,1))]
    src=tool.Shape.copy()
    tools=[src]
    numbers=[0]
    if a['type']=='table':
        center=src.CenterOfMass
        pivot=center-n*((center-frame.Base).dot(n))
        for j,(x,y,angle,scale,skip) in enumerate(a['copies'],1):
            if skip:continue
            s=src.copy()
            if scale!=1:
                if spec.get('end','blind') not in ('blind','mid') or spec.get('start'):
                    raise ValueError('Farklı ölçekler için başlangıç ofsetsiz sabit mesafe veya orta düzlem kullanın.')
                s.scale(scale,pivot)
            if angle:s.rotate(pivot,n,angle)
            s.translate(u*x+v*y)
            tools.append(s)
            numbers.append(j)
    elif a['type']=='linear':
        for j in range(a['rows']):
            for i in range(a['count']):
                if i or j:
                    s=src.copy()
                    s.translate(u*(i*a['dx'])+v*(j*a['dy']))
                    tools.append(s)
    elif a['type']=='circular':
        step=a['angle']/(a['count'] if abs(a['angle'])==360 else a['count']-1)
        origin=frame.Base+u*a['x']+v*a['y']
        for i in range(1,a['count']):
            s=src.copy()
            s.rotate(origin,n,i*step)
            tools.append(s)
    else:
        direction=v if a['axis']=='x' else u
        tools.append(Part.Compound([src]).mirror(frame.Base+direction*a['offset'],direction).Solids[0])
    # Disallow overlapping tools instead of leaving duplicate hidden geometry.
    for i,s in enumerate(tools):
        num=numbers[i] if a['type']=='table' else i+1
        if spec['mode']=='cut':
            common=previous.Shape.common(s)
            if common.isNull() or common.Volume<=1e-8:
                raise ValueError(f'{num}. dizi elemanı malzeme kesmiyor. Aralığı veya merkezi değiştirin.')
        for other in tools[:i]:
            if s.BoundBox.intersect(other.BoundBox) and s.distToShape(other)[0]<1.e-6:
                raise ValueError('Dizi elemanları temas ediyor. Aralığı veya merkezi değiştirin.')
            if s.BoundBox.intersect(other.BoundBox) and other.isInside(s.CenterOfMass,1.e-7,True) and s.isInside(s.CenterOfMass,1.e-7,True):
                raise ValueError('Dizi elemanları iç içe geçiyor.')
    copies=[tool]
    for shape in tools[1:]:
        inst=doc.addObject("Part::Feature","PatternCopy")
        inst.Label="Dizi elemanı"
        inst.Shape=shape
        inst.Visibility=False
        copies.append(inst)
    out=doc.addObject('Part::Compound','SketchPattern')
    out.Label={'table':'Dizi tablosu','linear':'Doğrusal dizi','circular':'Dairesel dizi','mirror':'Ayna'}[a['type']]
    out.Links=copies
    tool.Visibility=False
    doc.recompute()
    return out
