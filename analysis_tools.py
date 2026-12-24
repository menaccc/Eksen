"""Geometric inspection in mm using native Open CASCADE shapes."""
import math
import FreeCAD as App
import Part

V=App.Vector
def number(data,key,default,lo=-1e7,hi=1e7):
    value=data.get(key,default)
    if type(value) not in (int,float) or not lo<=value<=hi:raise ValueError("Ölçü sınır dışında.")
    return value

def direction(data):
    axis=data.get("axis","z")
    if axis not in ('x','y','z'):raise ValueError('X, Y veya Z eksenini seçin.')
    return V(*[1 if a==axis else 0 for a in 'xyz'])

def inspect(shape,data):
    mode=data.get('op')
    if mode=='section':
        n=direction(data)
        coord=number(data,'coord',0,-1e9,1e9)
        # Compute the area of each independent component, subtracting inner wires.
        areas=[]
        for s in shape.Solids:
            loops=s.slice(n,coord)
            if loops:
                if not all(w.isClosed() for w in loops):raise ValueError('Kesit kenardan geçiyor. Ofseti değiştirin.')
                areas.extend(Part.makeFace(loops,'Part::FaceMakerBullseye').Faces)
        area=sum(x.Area for x in areas)
        if area<=1.e-10:raise ValueError('Düzlem katının içini kesmiyor.')
        center=[sum(x.Area*x.CenterOfMass[i] for x in areas)/area for i in range(3)]
        moments=[sum(getattr(x.MatrixOfInertia,'A%d%d'%(i+1,i+1))+x.Area*sum((x.CenterOfMass[j]-center[j])**2 for j in range(3) if j!=i) for x in areas) for i in range(3)]
        return dict(area=area,center=center,moments=moments,perimeter=sum(x.Length for x in areas),
                    contours=sum(len(x.Wires) for x in areas))
    if mode=='axes':
        props=[]
        for s in shape.Solids:
            p=s.PrincipalProperties
            props.append(dict(axes=[list(p[k+'AxisOfInertia']) for k in ['First','Second','Third']],
                              moments=list(p['Moments']),radii=list(p['RadiusOfGyration'])))
        return props
    if mode=='check':
        threshold=number(data,'minEdge',.5,0)
        limit=number(data,'minFace',1,0)
        maxvol=number(data,'maxVolume',0,0,1e16)
        maxdim=number(data,'maxSpan',0,0,1e10)
        tiny=[i for i,x in enumerate(shape.Faces,1) if x.Area<limit]
        short=[i for i,x in enumerate(shape.Edges,1) if x.Length<threshold]
        invalid=[i for i,x in enumerate(shape.Faces,1) if not x.isValid()]
        bounds=shape.optimalBoundingBox(False,False)
        span=max(bounds.XLength,bounds.YLength,bounds.ZLength)
        opened=sum(not shell.isClosed() for shell in shape.Shells)
        valid=shape.isValid()
        issues=len(tiny)+len(short)+len(invalid)+opened+int(not valid)+int(bool(maxvol and shape.Volume>maxvol))+int(bool(maxdim and span>maxdim))
        return dict(tiny=tiny,short=short,invalid=invalid,open=opened,valid=valid,volume=shape.Volume,span=span,issues=issues)
    if mode=='symmetry':
        if len(shape.Solids)!=1:raise ValueError('Önce tek bir katı seçin.')
        direction0=direction(data)
        offset=number(data,'coord',0,-1e9,1e9)
        source=shape.Solids[0]
        other=Part.Compound([source]).mirror(direction0*offset,direction0).Solids[0]
        diff=abs(source.Volume-source.common(other).Volume)
        return dict(volume=diff,ok=diff<=max(.000001,source.Volume*1.e-8))
    if mode=='distance':
        kind=data.get('kind')
        if kind not in ('face','edge','solid'):raise ValueError('Ölçüm öğesi tanınmadı.')
        source={'face':shape.Faces,'edge':shape.Edges,'solid':shape.Solids}[kind]
        items=[]
        for k in ('i','j'):
            idx=data.get(k)
            if k=='j' and idx is None:break
            if type(idx)!=int or not 1<=idx<=len(source):raise ValueError('Modelden geçerli bir öğe seçin.')
            items.append(source[idx-1])
        r=[]
        centers=[]
        for x in items:
            item=dict(length=x.Length,area=x.Area)
            if kind=='edge' and isinstance(x.Curve,Part.Circle):
                item.update(diameter=x.Curve.Radius*2,center=list(x.Curve.Center))
                centers.append(x.Curve.Center)
            if kind=='face' and isinstance(x.Surface,Part.Cylinder):
                item.update(diameter=x.Surface.Radius*2)
            r.append(item)
        out={'objects':r}
        if len(centers)==2:out['centers']=(centers[1]-centers[0]).Length
        if len(items)==2:
            d,points,_=items[0].distToShape(items[1])
            if not points:raise ValueError('En yakın noktalar bulunamadı.')
            if kind=='solid' and d>1e-8 and items[0].common(items[1]).Volume>1e-8:
                out['distance']=0
            else:
                out['distance']=d
                out['pair']=[list(p) for p in points[0]]
        return out
    if mode=='compare':
        import parts
        if len(shape.Solids)!=1:raise ValueError('İki tek katılı parça seçin.')
        other=parts.validate(data.get('other'))
        doc,obj=parts.build(other)
        try:
            a,b=shape.Solids[0],obj.Shape.Solids[0]
            common=a.common(b)
            overlap=common.Volume
            return dict(before=a.Volume,after=b.Volume,shared=overlap,added=max(0,b.Volume-overlap),removed=max(0,a.Volume-overlap),area=b.Area-a.Area)
        finally:App.closeDocument(doc.Name)
    raise ValueError('İnceleme seçeneği geçersiz.')
