"""Two-block rectangular tooling, parting contours and facet draft diagnostics."""
import math
import FreeCAD as App
import Part
import exchange
import parts
import surfacing


def number(d,k,default,lo,hi):
    value=d.get(k,default)
    if type(value) not in (float,int) or not lo<=value<=hi:
        raise ValueError(f'Ölçü {lo:g} ile {hi:g} arasında olmalı.')
    return value


def solid(s):
    if s.isNull() or len(s.Solids)!=1 or not s.isValid() or s.Volume<=1e-8:
        raise ValueError('Sonuç tek geçerli katı olmalı. Ayırma düzlemini veya payı değiştirin.')
    return s.Solids[0]


def output(s,label):
    brep=s.exportBrepToString()
    if len(brep)>exchange.MAX_BREP:
        raise ValueError('Kalıp bloğu kayıt sınırını aşıyor.')
    return dict(label=label,model=dict(exchange=dict(label=label,source='brep',brep=brep),features=[]),
                mesh=surfacing._mesh(s,s.Volume))


def draft(s,axis,sign,coordinate,angle):
    # A facet normal projected on the pull axis gives sin(draft). A face directed
    # into the opposite half is a candidate only, not a visibility calculation.
    mesh=surfacing._mesh(s,s.Volume)
    vectors=[App.Vector(*p) for p in mesh['vertices']]
    areas=[0.,0.,0.,0.]
    classes=[]
    threshold=math.sin(math.radians(angle))
    for i,j,k in mesh['faces']:
        p,q,r=vectors[i],vectors[j],vectors[k]
        normal=(q-p).cross(r-p)
        area=normal.Length/2
        dot=normal[axis]*sign/(2*area) if area>1.e-12 else 0
        side=((p[axis]+q[axis]+r[axis])/3-coordinate)*sign
        if abs(dot)<threshold:
            group=2
        elif side*dot < -1.e-7:
            group=3
        else:
            group=0 if dot>0 else 1
        areas[group]+=area
        classes.append(group+1)
    mesh['facePlanes']=classes
    return dict(mesh=mesh,areas=areas)


def bounds(s):
    b=s.optimalBoundingBox(False,False)
    return [b.XMin,b.YMin,b.ZMin],[b.XMax,b.YMax,b.ZMax]


def run(data):
    if not isinstance(data,dict) or data.get('axis','Z') not in ('X','Y','Z'):
        raise ValueError('X, Y veya Z eksenini seçin.')
    axis='XYZ'.index(data.get('axis','Z'))
    action=data.get('action','split')
    if action not in ('split','block','scaled','draft','parting'):
        raise ValueError('Kalıp yöntemi geçersiz.')
    if type(data.get('reverse',False)) is not bool:
        raise ValueError('Çıkış yönünü kontrol edin.')
    sign=-1 if data.get('reverse') else 1
    shrink=number(data,'shrink',0,0,25)
    scale=1/(1-shrink/100)
    offset=number(data,'allowance',0,0,100)
    wall=number(data,'wall',15,.05,2000)
    cover=number(data,'cover',12,.05,2000)
    ratio=number(data,'ratio',50,.01,99.99)
    angle=number(data,'angle',1,.01,45)
    model=parts.validate(data.get('model'))
    doc,obj=parts.build(model)
    try:
        s=solid(obj.Shape).copy()
        if len(s.Faces)>1500:
            raise ValueError('Kalıp için en fazla 1.500 yüz desteklenir.')
        lo,hi=bounds(s)
        center=App.Vector(*[(x+y)/2 for x,y in zip(lo,hi)])
        if action=='draft':
            split=lo[axis]+(hi[axis]-lo[axis])*ratio/100
            return dict(coordinate=split,**draft(s,axis,sign,split,angle))
        if shrink:
            before=s.Volume
            s.scale(scale,center)
            s=solid(s)
            if abs(s.Volume-before*scale**3)>max(.00001,before*1e-6):
                raise ValueError('Çekme payı doğrulanamadı.')
        if offset:
            before=s.Volume
            s=solid(s.makeOffsetShape(offset,.00001,join=2))
            if s.Volume<=before:
                raise ValueError('Boşluk payı doğrulanamadı.')
        lo,hi=bounds(s)
        split=lo[axis]+(hi[axis]-lo[axis])*ratio/100
        result=dict(coordinate=split,scale=scale,volume=s.Volume,rows=[])
        if action=='scaled':
            result['rows']=[output(s,'Kalıp modeli')]
            return result
        if action=='parting':
            normal=App.Vector(*[int(i==axis) for i in range(3)])
            wires=s.slice(normal,split)
            if not wires or not all(w.isClosed() for w in wires):
                raise ValueError('Kapalı ayırma çizgisi bulunamadı.')
            loops=[]
            for w in wires:
                pts=w.discretize(Deflection=.025)
                if len(pts)<3 or len(pts)>50000:
                    raise ValueError('Kontur örneklenemedi.')
                loops.append([[p[(axis+1)%3],p[(axis+2)%3]] for p in pts])
            result.update(loops=loops,perimeter=sum(w.Length for w in wires),
                          area=Part.makeFace(wires,'Part::FaceMakerBullseye').Area)
            return result
        margin=[cover if i==axis else wall for i in range(3)]
        origin=[a-m for a,m in zip(lo,margin)]
        size=[hi[i]-lo[i]+2*margin[i] for i in range(3)]
        result.update(size=size,blankVolume=math.prod(size))
        cores=[]
        for side,label in ([(0,'Kalıp boşluğu')] if action=='block' else
                           [(-sign,'Sabit blok'),(sign,'Hareketli blok')]):
            dims=size[:]
            start=origin[:]
            if side<0:dims[axis]=split-origin[axis]
            if side>0:
                dims[axis]-=split-origin[axis]
                start[axis]=split
            blank=Part.makeBox(*dims,App.Vector(*start))
            raw=blank.cut(s)
            if raw.isNull() or not raw.isValid() or raw.Volume>=blank.Volume-1.e-8:
                raise ValueError('Boşluk kesimi gerçekleşmedi.')
            # Identify the main block by its outside corner. Detached islands
            # in a blind pocket are exported as separate core solids.
            if not side:
                shape=solid(raw)
            else:
                outer=App.Vector(*[start[i]+.01 for i in range(3)])
                owner=[piece for piece in raw.Solids if piece.isInside(outer,1e-7,False)]
                if len(owner)!=1:
                    raise ValueError('Ana blok ayrılamadı.')
                shape=solid(owner[0])
                for piece in raw.Solids:
                    if piece.isSame(shape):continue
                    if len(cores)>=18:raise ValueError('En çok 18 bağımsız maça desteklenir.')
                    cores.append(output(solid(piece),'Maça '+str(len(cores)+1)))
            result['rows'].append(output(shape,label))
        result['rows'].extend(cores)
        if sum(len(r['model']['exchange']['brep']) for r in result['rows'])>exchange.MAX_PROJECT*.8:
            raise ValueError('Kalıp montajı dosya sınırını aşıyor.')
        delta=result['blankVolume']-s.Volume-sum(r['mesh']['volume'] for r in result['rows'])
        if abs(delta)>max(.00001,1.e-7*s.Volume):
            raise ValueError('Kalıp hacmi doğrulanamadı. Ayırma düzlemini değiştirin.')
        return result
    except ValueError:
        raise
    except Exception as e:
        raise ValueError('Kalıp üretilemedi. Parçayı, boşluk payını ve ayırma düzlemini kontrol edin.') from e
    finally:
        App.closeDocument(doc.Name)
