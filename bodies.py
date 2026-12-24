"""Produce checked, static solids from the actual world-space OCC shapes."""
import math
import FreeCAD as App
import Part
import assembly, parts, exchange

V=App.Vector
def number(v,limit=10000,minimum=None):
    if type(v) not in (float,int) or not (minimum if minimum is not None else -limit)<=v<=limit:
        raise ValueError('Geçerli bir ölçü girin.')
    return v

def plane(axis,coord):
    if axis not in ('x','y','z'):raise ValueError('Düzlem yönü eksik.')
    k='xyz'.index(axis)
    n=V(*(1 if j==k else 0 for j in range(3)))
    return k,n,n*coord

def split(s,axis,coord):
    k,n,o=plane(axis,coord)
    b=s.optimalBoundingBox(False,False)
    low=[b.XMin-1,b.YMin-1,b.ZMin-1]
    high=[b.XMax+1,b.YMax+1,b.ZMax+1]
    if not low[k]+1.00001<coord<high[k]-1.00001:
        raise ValueError('Bölme düzlemi katıyı kesmiyor.')
    high[k]=coord
    box=Part.makeBox(*(x-y for x,y in zip(high,low)),V(*low))
    a,b=s.common(box),s.cut(box)
    if not a.Solids or not b.Solids or abs(a.Volume+b.Volume-s.Volume)>max(1e-6,s.Volume*1e-8):
        raise ValueError('Bölme sırasında iki dolu bölge oluşmadı.')
    return a.Solids+b.Solids

def sources(raw):
    if isinstance(raw,dict) and 'components' in raw:
        model=assembly.validate(raw,parts.validate)
        doc,obj,_=assembly.build(model,parts.build)
        try:return [o.Shape.copy() for o in obj.Links]
        finally:App.closeDocument(doc.Name)
    doc,obj=parts.build(parts.validate(raw))
    try:return [obj.Shape.Solids[0].copy()]
    finally:App.closeDocument(doc.Name)

def run(data):
    shapes=sources(data.get('model'))
    op=data.get('op')
    indices=data.get('ids')
    if (not isinstance(indices,list) or not indices or
        any(type(i) is not int or not 0<=i<len(shapes) for i in indices) or len(set(indices))!=len(indices)):
        raise ValueError('Geçerli gövdeleri seçin.')
    inputs=[shapes[i] for i in indices]
    axis=data.get('axis','z')
    coord=number(data.get('coord',0))
    if op in ('fuse','cut','common'):
        if len(inputs)<2:raise ValueError('En az iki gövde seçin.')
        value=inputs[0]
        for other in inputs[1:]:
            value=getattr(value,op)(other)
            if value.isNull() or not value.Solids:raise ValueError('İşlem sonucu katı kalmıyor.')
        if op=='cut' and abs(value.Volume-inputs[0].Volume)<1e-7:raise ValueError('Seçili gövdeler kesişmiyor.')
        output=value.removeSplitter().Solids
    elif op=='keep':output=inputs
    elif op=='delete':output=[s for i,s in enumerate(shapes) if i not in indices]
    elif op=='split':output=[part for s in inputs for part in split(s,axis,coord)]
    elif op in ('mirror','scale','move','copy'):
        k,n,o=plane(axis,coord)
        a=data.get('vector',[0,0,0])
        if not isinstance(a,list) or len(a)!=3:raise ValueError('X, Y ve Z değerlerini girin.')
        output=[]
        for original in inputs:
            s=original.copy()
            if op=='mirror':s=Part.Compound([s]).mirror(o,n).Solids[0]
            elif op=='scale':
                m=App.Matrix()
                m.A11,m.A22,m.A33=[number(x,100,.001) for x in a]
                s=s.transformGeometry(m)
            else:
                if op=='copy':output.append(original)
                angle=number(data.get('angle',0),3600)
                v=V(*[number(x) for x in a])
                if op=='copy' and v.Length<1e-7 and not angle:raise ValueError('Kopya için öteleme veya dönüş girin.')
                if angle:s.rotate(V(),n,angle)
                s.translate(v)
            output.extend(s.Solids)
    else:raise ValueError('Gövde işlemi tanınmadı.')
    if not 1<=len(output)<=20:raise ValueError('Sonuçta 1–20 katı kalmalı.')
    vol,total,rows=0.,0,[]
    for j,s in enumerate(output,1):
        if not s.isValid() or not math.isfinite(s.Volume) or s.Volume<=1e-8:
            raise ValueError('Geçersiz gövde oluştu. Seçimi değiştirin.')
        b=s.exportBrepToString()
        total+=len(b)
        if total>exchange.MAX_BREP:raise ValueError('Gövde boyutu 8 MB sınırını geçiyor.')
        name='Gövde '+str(j)
        vol+=s.Volume
        rows.append(dict(id=f'body{j}',name=name,fixed=j==1,model={'exchange':dict(label=name,source='brep',brep=b)}))
    out=rows[0]['model'] if len(rows)==1 else dict(components=rows)
    return dict(model=out,volume=vol,count=len(rows))
