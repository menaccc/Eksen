"""FreeCAD-linked product characteristics and one-dimensional tolerance chains.
All characteristics use millimetres in world axes. Intervals are independent;
a repeated characteristic is merged before propagating the bounds.
"""
import hashlib
import json
import math

LIMIT=160

def _number(x,label):
    if type(x) not in (int,float) or not -1.e7 <= x <= 1.e7:
        raise ValueError(label+' için geçerli sayı girin.')
    return float(x)

def solve(data):
    rows=data.get('rows')
    if not isinstance(rows,list) or not 1<=len(rows)<=128:
        raise ValueError('Zincir için 1–128 ölçü seçin.')
    combined={}
    for item in rows:
        if not isinstance(item,dict) or type(item.get('id'))!=int or not 0<=item['id']<4096:
            raise ValueError('Ölçü kimliğini kontrol edin.')
        k=item['id']
        v=_number(item.get('value'),'Anma')
        lo=_number(item.get('lo'),'Alt sapma')
        hi=_number(item.get('hi'),'Üst sapma')
        c=_number(item.get('coef'),'Çarpan')
        if abs(c)>1000 or c==0:raise ValueError('Çarpan sıfır olamaz ve ±1000 aralığında olmalı.')
        if hi<lo:raise ValueError('Üst sapma alt sapmadan küçük olamaz.')
        if k not in combined:combined[k]=[v,lo,hi,0.]
        if combined[k][:3]!=[v,lo,hi]:raise ValueError('Aynı ölçünün değerleri tutarsız.')
        combined[k][3]+=c
    terms=[]
    for k,(v,lo,hi,c) in combined.items():
        if not c:continue
        low,high=sorted((c*lo,c*hi))
        terms.append(dict(id=k,coef=c,nominal=c*v,minus=low,plus=high,width=high-low))
    nominal=math.fsum(t['nominal'] for t in terms)
    low=nominal+math.fsum(t['minus'] for t in terms)
    high=nominal+math.fsum(t['plus'] for t in terms)
    width=math.fsum(t['width'] for t in terms)
    for t in terms:t['share']=100*t['width']/width if width else 0.
    terms.sort(key=lambda t:-t['width'])
    bounds=data.get('limits')
    valid=None
    if bounds is not None:
        if not isinstance(bounds,list) or len(bounds)!=2:raise ValueError('İki kabul sınırı girin.')
        a,b=[_number(x,'Kabul sınırı') for x in bounds]
        if a>b:raise ValueError('Kabul sınırları ters.')
        valid=low>=a-1.e-10 and high<=b+1.e-10
    return dict(nominal=nominal,low=low,high=high,width=width,valid=valid,terms=terms)

def _round(p):
    return [round(x,7) for x in p]

def extract(model):
    import FreeCAD as App
    import assembly,parts,Part
    V=App.Vector
    multi='components' in model
    if multi:
        clean=assembly.validate(model,parts.validate)
        rows=clean['components']
        shapes={r['id']:assembly._copy_solid(r['model'],parts.build) for r in rows}
        places=assembly._placements(rows,shapes)
        for k,shape in shapes.items():shape.Placement=places[k].multiply(shape.Placement)
    else:
        clean=parts.validate(model)
        rows=[dict(id='part',name='Ana gövde',mate=None,fixed=True)]
        shapes={'part':assembly._copy_solid(clean,parts.build)}
    groups=[]
    chars=[]
    def group(kind,name,center,component,**extra):
        g=dict(kind=kind,name=name,center=_round(center),component=component,**extra)
        groups.append(g)
        return len(groups)-1
    def dim(g,k,name,value,a,b,kind):
        chars.append(dict(group=g,key=k,name=name,value=round(value,7),a=_round(a),b=_round(b),kind=kind))
    units=[V(1,0,0),V(0,1,0),V(0,0,1)]
    def locations(g,c):
        for axis,e in zip('XYZ',units):
            dim(g,axis,'Merkez '+axis,c.dot(e),c-e*c.dot(e),c,'position')
    cyls=[]
    for r in rows:
        key=r['id']
        shape=shapes[key]
        box=shape.optimalBoundingBox(False,False)
        low=V(box.XMin,box.YMin,box.ZMin)
        high=V(box.XMax,box.YMax,box.ZMax)
        mid=box.Center
        size=high-low
        g=group('part',r['name'],mid,key,extent=_round(size))
        for axis,e in zip('XYZ',units):
            dim(g,'D'+axis,'Dış '+axis,size.dot(e),low,low+e*size.dot(e),'size')
        locations(g,mid)
        for idx,f in enumerate(shape.Faces,1):
            # A fillet or part of a slot is not a bore.
            if not isinstance(f.Surface,Part.Cylinder):continue
            u0,u1,v0,v1=f.ParameterRange
            if abs(u1-u0-2*math.pi)>1.e-6 or abs(v1-v0)<1.e-6:continue
            local,radius=assembly._cylinder_frame(f)
            center=local.Base
            normal=local.Rotation.multVec(units[2])
            u,v=(u0+u1)/2,(v0+v1)/2
            internal=f.normalAt(u,v).dot(f.valueAt(u,v)-center)<0
            cyls.append((key,idx,center,normal,internal,radius,abs(v1-v0)))
    # Stable grouping by owner, feature type and world coordinates, not transient face numbers.
    cyls.sort(key=lambda s:(s[0],not s[4],_round(s[2]),round(s[5],7),_round(s[3])))
    counts={}
    for owner,idx,c,n,internal,rad,length in cyls[:LIMIT-len(rows)]:
        kind='bore' if internal else 'shaft'
        counts[kind]=counts.get(kind,0)+1
        name=('Delik ' if internal else 'Silindir ')+str(counts[kind])
        g=group(kind,name,c,owner,axis=_round(n),diameter=round(2*rad,7),face=idx)
        u=min(units,key=lambda a:abs(a.dot(n)))
        v=(u-n*n.dot(u)).normalize()
        end=c+n*(length/2)
        dim(g,'D','Çap',2*rad,end-v*rad,end+v*rad,'size')
        dim(g,'L','Eksen boyu',length,c-n*(length/2),end,'size')
        locations(g,c)
    order=[]
    for r in assembly._order(rows):
        mate=r.get('mate')
        if mate and mate.get('suppressed'):mate=None
        order.append(dict(id=r['id'],name=r['name'],fixed=bool(r.get('fixed')),
                         parent=mate['target'] if mate else '',mode=mate['mode'] if mate else ''))
    payload=dict(groups=groups,chars=chars,order=order,omitted=max(0,len(cyls)+len(rows)-LIMIT))
    geom=[{k:v for k,v in g.items() if k!='face'} for g in groups]
    stamp=json.dumps([clean,geom,chars],sort_keys=True,separators=(',',':'),allow_nan=False)
    payload['stamp']=hashlib.sha256(stamp.encode()).hexdigest()
    return payload

def run(data):
    if not isinstance(data,dict):raise ValueError('PMI isteğini kontrol edin.')
    if data.get('action')=='solve':return solve(data)
    if data.get('action')=='catalog' and isinstance(data.get('model'),dict):return extract(data['model'])
    raise ValueError('Geçersiz tolerans işlemi.')
