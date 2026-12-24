"""Concentric hole sections for XY CAM. The model tree stays unchanged.
The outer mouths are checked against the stock and each other, and the full
solid is rebuilt separately to reject offsets, inaccessible cuts and undercuts.
"""
import math
import FreeCAD as App
import Part
import cad

def sections(body,center,mouth,wall):
    rings=[]
    for face in body.Faces:
        s=face.Surface
        if not isinstance(s,Part.Cylinder) or abs(s.Axis.z)<1-1e-10:continue
        # An external shaft or disc wall can share the pilot axis. Only
        # cylinders within the measured mouth can be accessible shoulders.
        if 2*s.Radius>mouth+1e-6:continue
        if math.hypot(s.Center.x-center.x,s.Center.y-center.y)>1e-6:continue
        b=face.optimalBoundingBox(False,False)
        rings.append(tuple(round(v,6) for v in (-b.ZMax,-b.ZMin,s.Radius*2)))
    rings=sorted(set(rings))
    if not 1<=len(rings)<=6:raise ValueError('Silindirik delik kademeleri okunamadı.')
    start,bottom,diam=rings[0]
    extra={}
    if isinstance(wall.Surface,Part.Cone):
        if len(rings)!=1 or start<.01 or mouth-diam<.01:raise ValueError('Konik havşa tanınamadı.')
        angle=math.degrees(2*math.atan((mouth-diam)/(2*start)))
        if not 10<=angle<=170:raise ValueError('Havşa açısı desteklenmiyor.')
        extra['sink']=dict(d=round(mouth,6),depth=start,angle=round(angle,4))
    else:
        if start or abs(mouth-diam)>1e-6:raise ValueError('Delik başlangıcı desteklenmiyor.')
        for (a,b,d),(next_a,next_b,next_d) in zip(rings,rings[1:]):
            if abs(b-next_a)>1e-6 or d<=next_d or b<=a or next_b<=b:raise ValueError('Yalnız üstten daralan basamaklar desteklenir.')
        if len(rings)>1:extra['steps']=[dict(d=d,depth=b) for a,b,d in rings[:-1]]
    return rings[-1][2],rings[-1][1],extra

def validate(model):
    """Check the pilot plus the largest diameter for overlap, and preserve metadata."""
    normal=cad.validate(model)
    mouths=[]
    for candidate,f in zip(model['features'],normal['features']):
        top=dict(f)
        steps=candidate.get('steps')
        sink=candidate.get('sink')
        if steps is not None or sink is not None:
            if f['type']!='hole' or (steps is not None and sink is not None):
                raise ValueError('Geçersiz havşa kesiti.')
            data=steps if steps is not None else [sink]
            if not isinstance(data,list) or not 1<=len(data)<=5:raise ValueError('Kademe sayısını kontrol edin.')
            prev=0
            width=math.inf
            rows=[]
            for item in data:
                if not isinstance(item,dict):raise ValueError('Kademe ölçüleri eksik.')
                d=cad._num(item.get('d'),'Kademe çapı')
                h=cad._num(item.get('depth'),'Kademe derinliği',.01)
                if d>=width or d<=f['d'] or h<=prev or h>=f['depth']:raise ValueError('Delik kademeleri sıralı olmalı.')
                width,prev=d,h
                rows.append(dict(d=d,depth=h))
            top.update(rows[0],through=False)
            if sink is not None:
                angle=round(math.degrees(2*math.atan((width-f['d'])/(2*prev))),4)
                if not 10<=angle<=170:raise ValueError('Geçersiz havşa açısı.')
                f['sink']=dict(rows[0],angle=angle)
            else:f['steps']=rows
        mouths.append(top)
    cad.validate(dict(stock=normal['stock'],features=mouths))
    return normal

def rebuild(shape,features):
    for f in features:
        origin=App.Vector(f['x'],f['y'],0)
        axis=App.Vector(0,0,-1)
        for s in f.get('steps',[]):
            shape=shape.cut(Part.makeCylinder(s['d']/2,s['depth'],origin,axis))
        if f.get('sink'):
            s=f['sink']
            shape=shape.cut(Part.makeCone(s['d']/2,f['d']/2,s['depth'],origin,axis))
    return shape
