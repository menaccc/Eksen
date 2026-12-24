"""Recognise simple XY stock and top features. Never accept a partial reconstruction."""
import FreeCAD as App
import Part
import cad
import parts

def outline(wire):
    b=wire.optimalBoundingBox(False,False)
    x,y=b.XLength,b.YLength
    curves=[e.Curve for e in wire.Edges]
    arcs=[e for e in curves if isinstance(e,Part.Circle)]
    if not wire.isClosed() or len(curves)>16 or not all(isinstance(c,(Part.Circle,Part.Line)) for c in curves):
        raise ValueError('Yalnız daire veya XY eksenlerine paralel köşeli ya da radyüslü dikdörtgenler tanınabilir.')
    r=arcs[0].Radius if arcs else 0
    if any(abs(e.Radius-r)>1e-6 for e in arcs):
        raise ValueError('Aynı konturda farklı yarıçaplar var.')
    disk=len(arcs)==len(curves) and abs(x-y)<1e-6 and abs(x-2*r)<1e-6
    return (dict(type='disc',w=x) if disk else dict(type='rect',w=x,h=y,r=r)),b.Center

def read(shape,model):
    if 'exchange' not in model or any(model.get(k) for k in ('refs','operations','finishing','equations')):
        raise ValueError('Dosyayı açtıktan sonra, yeni işlemler eklemeden önce tanıma yapın.')
    return reconstruct(shape)

def reconstruct(shape,drilled=False):
    if len(shape.Faces)>650 or len(shape.Solids)!=1:
        raise ValueError('Yalnız tek katılı basit plaka veya disk seçin.')
    body=shape.copy()
    b=body.optimalBoundingBox(False,False)
    t=b.ZLength
    shift=App.Vector(-b.Center.x,-b.Center.y,-b.ZMax)
    body.translate(shift)
    tops=[f for f in body.Faces if isinstance(f.Surface,Part.Plane) and
          abs(f.normalAt(0,0).z)>1-1e-10 and abs(f.CenterOfMass.z)<1e-6]
    if len(tops)!=1:
        raise ValueError('XY düzlemine paralel tek bir üst yüz bulunamadı.')
    top=tops[0]
    stock,_=outline(top.OuterWire)
    stock['t']=t
    features=[]
    if len(top.Wires)>cad.MAX_FEATURES+1:
        raise ValueError('En fazla 64 delik veya cep tanınabilir.')
    for w in top.Wires:
        if w.isSame(top.OuterWire):continue
        contour,c=outline(w)
        if contour['type']=='disc':
            f=dict(type='hole',d=contour['w'])
        else:
            f=dict(contour,type='pocket')
        wall=[s for s in body.ancestorsOfType(w.Edges[0],Part.Face) if not s.isSame(top)]
        if len(wall)!=1:
            raise ValueError('Kesim derinliği belirlenemedi.')
        depth=-wall[0].optimalBoundingBox(False,False).ZMin
        if drilled and f['type']=='hole':
            import counterforms
            f['d'],depth,detail=counterforms.sections(body,c,f['d'],wall[0])
            f.update(detail)
        f.update(x=c.x,y=c.y,id='rf'+str(len(features)+1),depth=depth,through=abs(t-depth)<1e-6)
        features.append(f)
    result=parts.validate(dict(stock=stock,features=features))
    if drilled:
        import counterforms
        full=counterforms.validate(dict(stock=stock,features=features))
    doc,obj=parts.build(result)
    try:
        test=counterforms.rebuild(obj.Shape,full["features"]) if drilled else obj.Shape
        delta=body.Volume+test.Volume-2*body.common(test).Volume
        if abs(delta)>max(1e-6,body.Volume*1e-9) or abs(test.Volume-body.Volume)>max(1e-6,body.Volume*1e-9):
            raise ValueError('Yeniden oluşturulan parça özgün katıyla örtüşmüyor. İçe aktarılan model korundu.')
        return dict(model=full if drilled else result,shift=list(shift),difference=abs(delta))
    finally:
        App.closeDocument(doc.Name)
