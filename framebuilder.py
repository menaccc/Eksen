"""Straight weldment members with independent end planes, cut lists and bar layouts."""
import math
import FreeCAD as App
import Part
import member
import assembly

V = App.Vector
num = member._number


def _text(v, default):
    if v is None or v == '':
        return default
    if not isinstance(v, str) or not v.isprintable() or len(v) > 56:
        raise ValueError('Metin en fazla 56 görünür karakter olabilir.')
    return v.strip() or default


def validate(frame):
    rows = frame.get('rows') if isinstance(frame, dict) else None
    if not isinstance(rows, list) or not rows:
        raise ValueError('Şase için en az bir profil girin.')
    result = dict(rows=[], bar=num(frame.get('bar', 6000), 'Çubuk boyu', 1, 200000),
                  kerf=num(frame.get('kerf', 3), 'Testere payı', 0, 100))
    for i, raw in enumerate(rows, 1):
        try:
            spec = member.validate(raw)
            spec.update(name=_text(raw.get('name'), f'Profil {i}'),
                        group=_text(raw.get('group'), 'Gövde'),
                        material=_text(raw.get('material'), 'Çelik'),
                        density=num(raw.get('density', 7850), 'Yoğunluk', 1, 100000),
                        a=num(raw.get('a', 0), 'A uç açısı', -80, 80),
                        b=num(raw.get('b', 0), 'B uç açısı', -80, 80),
                        trimA=num(raw.get('trimA', 0), 'A kırpma', -100000, 100000),
                        trimB=num(raw.get('trimB', 0), 'B kırpma', -100000, 100000),
                        cap=raw.get('cap', 'none'), plate=num(raw.get('plate', 3), 'Kapak kalınlığı', .01, 2000))
            if spec['cap'] not in ('none', 'start', 'end', 'both'):
                raise ValueError('Uç kapağı seçimi geçersiz.')
            if spec['cap'] != 'none':
                if spec['type'] not in ('rectTube', 'roundTube'):
                    raise ValueError('Uç kapağı yalnız kutu profil veya boruya eklenebilir.')
                if (spec['a'] and spec['cap'] != 'end') or (spec['b'] and spec['cap'] != 'start'):
                    raise ValueError('Kapak için düz kesilmiş uç seçin.')
            length = math.dist(spec['start'], spec['end']) - spec['trimA'] - spec['trimB']
            width = spec.get('w', spec.get('d'))
            if length - width/2*abs(_slope(spec['b']) - _slope(spec['a'])) < .01 - 1e-8:
                raise ValueError('Uçlar kesişiyor. Kesim boyu ve açıları kontrol edin.')
        except ValueError as e:
            raise ValueError(f'{i}. profil · {e}') from None
        result['rows'].append(spec)
    return result


def _slope(deg):
    return math.tan(math.radians(deg))


def _span(row):
    p, q = V(*row['start']), V(*row['end'])
    u = (q - p).normalize()
    return p + u*row['trimA'], q - u*row['trimB'], u


def _miter(spec, a, b):
    """Clip an overlength native member to z=x*tan(A), z=L+x*tan(B) in its section frame."""
    length = math.dist(spec['start'], spec['end'])
    width, height = spec.get('w', spec.get('d')), spec.get('h', spec.get('d'))
    # Restrict overrun so narrow viable members do not cross outside their section.
    x = width/2 + min(.01, .001/(1+abs(a-b)))
    y = height/2 + 1
    pad = max(abs(a), abs(b))*x + 1
    doc, obj = member.build(dict(spec, start=[0,0,-pad], end=[0,0,length+pad], angle=0))
    try:
        corners = [V(-x,-y,-a*x), V(x,-y,a*x), V(x,-y,length+b*x), V(-x,-y,length-b*x)]
        prism = Part.Face(Part.makePolygon(corners + corners[:1])).extrude(V(0, 2*y, 0))
        shape = obj.Shape.common(prism)
        if len(shape.Solids) != 1 or not shape.isValid() or shape.Volume <= 0:
            raise ValueError('Gönye kesimi tek bir katı bırakmadı.')
        solid = shape.Solids[0].copy()
        box = solid.optimalBoundingBox(False,False)
        solid.Placement = member._placement(spec).multiply(solid.Placement)
        return solid, box.ZLength
    finally:
        App.closeDocument(doc.Name)


def _size(spec):
    size = f"Ø{spec['d']:.12g}" if 'd' in spec else f"{spec['w']:.12g} × {spec['h']:.12g}"
    return member._NAMES[spec['type']] + ' ' + size + (f" × {spec['t']:.12g}" if 't' in spec else '')


def _geometry(spec):
    a,b = spec.get('a',0),spec.get('b',0)
    part = member.validate(spec)
    if not a and not b:
        return dict(member=part), math.dist(part['start'],part['end'])
    solid, blank = _miter(part, _slope(a), _slope(b))
    return dict(exchange=dict(source='brep', label=spec['name'],brep=solid.exportBrepToString())), blank


def _members(rows):
    for i, row in enumerate(rows):
        p, q, axis = _span(row)
        yield i, dict(row,start=list(p),end=list(q)),False
        for side, start, end in [('start', p-axis*row['plate'],p),('end',q,q+axis*row['plate'])]:
            if row['cap'] not in (side,'both'):
                continue
            cap = member.validate(dict(row, type='round' if 'd' in row else 'rect',
                                       start=list(start), end=list(end)))
            cap.update(name=row['name'] + (' / A kapak' if side=='start' else ' / B kapak'),
                       material=row['material'], density=row['density'],group=row['group'])
            yield i,cap,True


def _plan(items,bar,kerf):
    """First-fit decreasing per stock, one saw cut per loose workpiece."""
    bins = {}
    too_long = []
    for item in sorted(items, key=lambda r: -r['length']):
        if item['plate']:
            continue
        key=(item['section'], item['material'], item['density'], tuple(item['sizeKey']))
        choices=bins.setdefault(key,[])
        length=item['length']
        if length > bar+1e-6:
            too_long.append(item['no'])
            continue
        best=next((b for b in choices if b['free']+1e-6 >= length + kerf
                   or abs(b['free']-length) <= 1e-6),None)
        if not best:
            best=dict(section=key[0],material=key[1],free=bar,loss=0,items=[])
            choices.append(best)
        gap=best['free']-length
        used=min(kerf,max(0,gap))
        best['loss']+=used
        best['free']=max(0,gap-used)
        best['items'].append(item['no'])
    return dict(bars=[b for group in bins.values() for b in group],tooLong=too_long)


def run(data):
    import parts
    frame=validate(data.get('frame'))
    rows=[]
    line_items=[]
    for n,(source,s,plate) in enumerate(_members(frame['rows']),1):
        model, length = _geometry(s)
        name = f"{n:02} · {s['name']}"
        key = f'pf{n}'
        rows.append(dict(id=key,name=name,model=model,fixed=True))
        line_items.append(dict(id=key,source=source,no=n,plate=plate,name=s['name'],group=s['group'],
                              section=_size(s), material=s['material'], density=s['density'],
                              length=length, center=math.dist(s['start'],s['end']),
                              a=s.get('a',0), b=s.get('b',0), roll=s['angle']))
    model=assembly.validate(dict(components=rows,frame=frame),parts.validate)
    model['frame']=frame
    doc,obj,mesh=assembly.build(model,parts.build)
    try:
        groups={}
        solids=obj.Shape.Solids
        for i, (item, solid) in enumerate(zip(line_items, solids)):
            box=solid.optimalBoundingBox(False,False)
            item.update(mass=solid.Volume*item['density']*1e-9, bounds=[box.XLength,box.YLength,box.ZLength])
            section=frame['rows'][item['source']]
            # Physical stock dimensions must match beyond the rounded size label.
            dims=tuple(section.get(k) for k in ('type','w','h','d','t'))
            item['sizeKey']=list(dims)
            key=(dims,item['material'],item['density'],item['plate'],item['a'],item['b'],round(item['length'],6))
            groups.setdefault(key,[]).append(item['no'])
        plan=_plan(line_items,frame['bar'],frame['kerf'])
        mesh['camModel']=None
        box=obj.Shape.optimalBoundingBox(False,False)
        mesh['bounds']=[[box.XMin,box.YMin,box.ZMin],[box.XMax,box.YMax,box.ZMax]]
        return dict(model=model, mesh=mesh, items=line_items, groups=list(groups.values()),
                    plan=plan, mass=sum(x['mass'] for x in line_items))
    finally:
        App.closeDocument(doc.Name)
