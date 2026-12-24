"""Constant-gauge press-brake sections. Lengths refer to the intersection
of the outside faces. Cut coordinates run along the developed panel from
its left tangent (X) and the front edge of the blank (Y), in millimetres.
"""
import math

import FreeCAD as App
import Part
import Sketcher


def _number(raw, key, label, lo=.01, hi=2000, default=None):
    val = raw.get(key, default)
    if type(val) not in (int, float) or not lo <= val <= hi:
        raise ValueError(f"{label} {lo:g} ile {hi:g} arasında olmalı.")
    return round(val, 6)


def _bend(s, side):
    right = side > 0
    suffix = '2' if right else ''
    if s['type']=='P' or right and s['type']=='L':
        return dict(sign=side, direction=1, arc=0, setback=0, straight=0,
                    ba=0, open=False, angle=0, intrude=0)
    angle = s.get('angle'+suffix, 90)
    arc = math.radians(angle)
    outer = s['r'] + s['t']
    setback = outer*math.tan(arc/2)
    straight = s.get('h'+suffix, s['h']) - setback
    if straight < .01-1.e-9:
        msg = 'Sağ' if right else 'Sol'
        raise ValueError(f'{msg} kanat boyu en az {setback+.01:.4f} mm olmalı.')
    ba = arc*(s['r']+s['k']*s['t'])
    if 'ba'+suffix in s:
        ba = s['ba'+suffix]
    elif 'bd'+suffix in s:
        ba = 2*setback - s['bd'+suffix]
    if not s['r']*arc-1e-6 <= ba <= outer*arc+1e-6:
        raise ValueError('Büküm payı için nötr eksen sacın içinde kalmalı.')
    opened = s.get('open'+suffix, False)
    intrude = 0 if opened else max(0,-s['r']*math.sin(arc)-straight*math.cos(arc))
    return dict(sign=side, direction=-1 if right and s['type']=='Z' else 1,
                arc=arc, setback=setback, straight=straight, ba=ba, open=opened,
                angle=angle, intrude=intrude)


def layout(s):
    left,right = _bend(s,-1),_bend(s,1)
    web = s['w'] - left['setback'] - right['setback']
    if web < .01-1.e-9:
        raise ValueError(f"Taban genişliği en az {s['w']-web+.01:.4f} mm olmalı.")
    if s['type']=='U' and left['intrude']+right['intrude']>=web-1.e-7:
        raise ValueError("Kanatlar üst üste gelebilir. Tabanı genişletin veya büküm açılarını azaltın.")
    left['tangent'] = -s['w']/2 + left['setback']
    right['tangent'] = s['w']/2 - right['setback']
    start = left['straight'] + left['ba']
    width = start + web + right['ba'] + right['straight']
    panels = dict(web=(start,web))
    if left['arc']:
        panels['left'] = (0,left['straight'])
    if right['arc']:
        panels['right'] = (start+web+right['ba'],right['straight'])
    # Translate the complete section so that its highest edge remains Z0.
    ztop = s['t']
    for b in (left,right):
        if b['arc'] and not b['open']:
            ztop = max(ztop, max(_tip(s,b,z)[1] for z in (0,s['t'])))
    return dict(left=left,right=right,web=web,width=width,panels=panels,ztop=ztop)


def _arc(s,b,level,fraction=1):
    a = b['arc']*fraction
    direction = b['direction']
    radius = s['r']+s['t']-level if direction==1 else s['r']+level
    return b['tangent']+b['sign']*radius*math.sin(a),level+direction*radius*(1-math.cos(a))


def _tip(s,b,level):
    if not b['arc'] or b['open']:
        return b['tangent'] + b['sign']*(b['ba']+b['straight']), level
    x,z=_arc(s,b,level)
    return (x+b['sign']*math.cos(b['arc'])*b['straight'],
            z+b['direction']*math.sin(b['arc'])*b['straight'])


def _holes(raw,s,d):
    items = raw.get('holes',[])
    if not isinstance(items,list) or len(items)>64:
        raise ValueError("En çok 64 sac kesimi yapılabilir.")
    cuts, bounds = [], []
    for i,h in enumerate(items,1):
        if not isinstance(h,dict) or h.get('panel') not in tuple(d['panels']):
            raise ValueError(f"{i}. kesimin ait olduğu yüz yok.")
        kind=h.get('kind')
        if kind not in ('circle','slotX','slotY','rect'):
            raise ValueError('Kesim için delik, yuva veya dikdörtgen seçin.')
        panel=h['panel']
        x,y=(_number(h,key,'Kesim konumu') for key in ('x','y'))
        dia=_number(h,'d','Kesim çapı',.05)
        if kind=='rect':
            length=_number(h,'l','Kesim Y boyu',.05)
            radius=_number(h,'rv','Kesim radyüsü',0,min(dia,length)/2,0)
            dx,dy=dia/2-radius,length/2-radius
            if radius and min(radius,dx,dy)<.005-1e-9:
                raise ValueError('Dikdörtgen kesimde küçük radyüs veya kısa kenar var. Gerekirse yuva seçin.')
        else:
            length=dia if kind=='circle' else _number(h,'l','Yuva toplam boyu',dia+.01-1e-9)
            radius=dia/2
            dx=(length-dia)/2 if kind=='slotX' else 0
            dy=(length-dia)/2 if kind=='slotY' else 0
        start,w=d['panels'][panel]
        if min(x-dx,w-x-dx,y-dy,s['length']-y-dy)-radius < .01-1.e-8:
            raise ValueError(f"{i}. kesim düz panelin sınırında veya dışında.")
        for ox,oy,ax,ay,r in bounds:
            gap=math.hypot(max(0,abs(x+start-ox)-ax-dx),max(0,abs(y-oy)-ay-dy))
            if gap < r+radius+.01-1.e-8:
                raise ValueError(f"{i}. kesim başka bir kesimle çakışıyor.")
        bounds.append((x+start,y,dx,dy,radius))
        cuts.append(dict(panel=panel,kind=kind,x=x,y=y,d=dia,l=length))
        if kind=='rect':
            cuts[-1]['rv']=radius
    return cuts


_KEYS=('leftFront','leftRear','rightFront','rightRear')


def _corner_map(s):
    corner=s.get('corner',{})
    if not corner:
        return {}
    if corner.get('kind')=='custom':
        return corner['items']
    return {k:corner for k in _KEYS}


def _validate_corners(raw,s,d):
    if not isinstance(raw,dict):
        raise ValueError('Köşe bilgisi geçersiz.')
    custom=raw.get('kind')=='custom'
    items=raw.get('items') if custom else {k:raw for k in _KEYS}
    if not isinstance(items,dict) or not items or any(k not in _KEYS for k in items):
        raise ValueError('En az bir serbest köşe seçin.')
    specs={}
    for key,v in items.items():
        if not isinstance(v,dict) or v.get('kind') not in ('round','chamfer','clip'):
            raise ValueError('Köşe tipi geçersiz.')
        size=_number(v,'size','Köşe ölçüsü')
        cut=specs[key]=dict(kind=v['kind'],size=size)
        if v['kind']=='clip':
            cut['depth']=_number(v,'depth','Kırpma Y boyu')
        side='left' if key.startswith('left') else 'right'
        w=d['panels'].get(side,d['panels']['web'])[1]
        if size>w-.01+1.e-8:
            raise ValueError('Köşe ölçüsü düz kenara sığmıyor.')
    left,right=(_KEYS[:2],_KEYS[2:])
    for pair in (left,right):
        if sum(c.get('depth',c['size']) for k,c in specs.items() if k in pair)>s['length']-.01+1.e-8:
            raise ValueError('Ön ve arka köşeler arasında boşluk kalmıyor.')
    for end in ('Front','Rear'):
        if sum(c['size'] for k,c in specs.items() if k.endswith(end))>d['width']-.01+1.e-8:
            raise ValueError('Karşı köşeler arasında boşluk kalmıyor.')
    return dict(kind='custom',items=specs) if custom else specs[_KEYS[0]]


def _outline_data(raw):
    """Validate the sketch itself. Width and length describe its envelope only."""
    import profiles
    if raw['type']!='P' or any(raw.get(k) for k in ('holes','corner','relief','vmark','open','open2')):
        raise ValueError('Serbest dış konturu düz sac olarak kullanın. Kesimleri kaynak eskize ekleyin.')
    src=raw.get('outline')
    if not isinstance(src,dict) or set(src)-{'profile','innerProfiles'}:
        raise ValueError('Sac için kapalı bir dış kontur seçin.')
    spec=profiles.validate(dict(kind='extrude',mode='base',length=1,**src))
    outline={key:spec[key] for key in ('profile','innerProfiles') if key in spec}
    p=spec['profile']
    if p['type']=='circle':
        w=h=2*p['r']
    elif p['type'] in ('ellipse','slot'):
        a=math.radians(p['angle'])
        c,s=abs(math.cos(a)),abs(math.sin(a))
        if p['type']=='ellipse':
            w=2*math.hypot(p['rx']*c,p['ry']*s)
            h=2*math.hypot(p['rx']*s,p['ry']*c)
        else:
            w=p['h']+(p['w']-p['h'])*c
            h=p['h']+(p['w']-p['h'])*s
    elif p['type']=='polygon' and not any(p.get(k) for k in ('bulges','radii','r')):
        x,y=zip(*p['points'])
        w,h=max(x)-min(x),max(y)-min(y)
    else:
        # Do not use the polygon control points for rounded corners, arcs or splines.
        # Let the same Sketcher primitives as the finished sheet set the exact bounds.
        temp=App.newDocument("SheetOutlineBounds")
        try:
            sk=temp.addObject("Sketcher::SketchObject","SheetOutline")
            profiles._add_contour(sk,p)
            temp.recompute()
            if sk.Shape.isNull() or not sk.Shape.isValid():
                raise ValueError('Sac dış konturu oluşturulamadı.')
            box=sk.Shape.optimalBoundingBox(False,False)
            w,h=box.XLength,box.YLength
        finally:
            App.closeDocument(temp.Name)
    return dict(raw,outline=outline,w=round(w,6),length=round(h,6))


def validate(raw):
    if not isinstance(raw,dict) or raw.get("type") not in ("L","U","Z","P"):
        raise ValueError("Sac kesiti için düz, L, U veya Z seçin.")
    s = {"type": raw["type"]}
    if 'outline' in raw:
        raw=_outline_data(raw)
        s['outline']=raw['outline']
    if 'sketchFrame' in raw:
        import planes
        s['sketchFrame']=planes.validate(raw['sketchFrame'])
    for key,label in (("w","Taban genişliği"),("length","Boy"),("t","Kalınlık")):
        s[key]=_number(raw,key,label)
    s['h']=_number(raw,'h','Kanat boyu',default=s['t'] if s['type']=='P' else None)
    s['r']=_number(raw,'r','İç yarıçap',default=s['t'] if s['type']=='P' else None)
    s['k']=_number(raw,'k','K katsayısı',0,1,.4 if s['type']=='P' else None)
    for suffix in ([] if s['type']=='P' else [''] if s['type']=='L' else ['','2']):
        if 'angle'+suffix in raw:
            s['angle'+suffix]=_number(raw,'angle'+suffix,'Büküm açısı',5,150)
        if suffix and 'h2' in raw:
            s['h2']=_number(raw,'h2','Sağ kanat boyu')
        if 'ba'+suffix in raw and 'bd'+suffix in raw:
            raise ValueError("Yalnız büküm payını veya düşümünü girin.")
        for key in ['ba'+suffix,'bd'+suffix]:
            if key in raw:
                s[key]=_number(raw,key,'Büküm değeri',-20000,20000)
        if 'open'+suffix in raw:
            if type(raw['open'+suffix]) is not bool:
                raise ValueError('Büküm durumu geçersiz.')
            if raw['open'+suffix]:
                s['open'+suffix]=True
    d=layout(s)
    if raw.get('corner') is not None:
        s['corner']=_validate_corners(raw['corner'],s,d)
    if raw.get('relief') is not None:
        cut=raw['relief']
        if not isinstance(cut,dict) or s['type']=='P':
            raise ValueError('Rahatlatma için bükümlü kesit seçin.')
        side=cut.get('side')
        edge=cut.get('edge')
        if side not in ('left','right','both') or edge not in ('front','rear','both') or (s['type']=='L' and side!='left'):
            raise ValueError('Bükümü ve rahatlatma kenarını seçin.')
        depth=_number(cut,'depth','Çentik derinliği')
        margin=_number(cut,'margin','Çentik uzantısı')
        if s['length']-depth*(2 if edge=='both' else 1)<.01-1.e-8:
            raise ValueError('Rahatlatma kenarları kesişiyor.')
        active=[k for k in ('left','right') if side in (k,'both')]
        if d['web']-len(active)*margin<.01-1.e-8:
            raise ValueError('Çentik düz kenara sığmıyor.')
        for key,c in _corner_map(s).items():
            which='left' if key.startswith('left') else 'right'
            if which not in active and s['type']!='L':
                continue
            if (edge!='both' and not key.endswith(edge.title()) and
                    depth+c.get('depth',c['size'])<=s['length']-.01):
                continue
            if d['panels'].get(which,d['panels']['web'])[1]-margin-c['size']<.01-1.e-8:
                raise ValueError('Çentik ile köşe kesimi arasında boşluk kalmıyor.')
        s['relief']=dict(side=side,edge=edge,margin=margin,depth=depth)
    if raw.get('vmark') is not None:
        mark=raw['vmark']
        if not isinstance(mark,dict) or s['type']=='P':
            raise ValueError('Açınım çentiği için büküm seçin.')
        side,edge=mark.get('side'),mark.get('edge')
        if (side not in ('left','right','both') or edge not in ('front','rear','both') or
                (s['type']=='L' and side!='left')):
            raise ValueError('Açınım çentiğinin bükümünü ve ucunu seçin.')
        width=_number(mark,'width','V çentiği eni')
        depth=_number(mark,'depth','V çentiği derinliği')
        for k in ('left','right'):
            if side not in ('both',k):
                continue
            r=s.get('relief',{})
            used=0 if r.get('side') not in (k,'both') else r['depth']*(2 if r['edge']=='both' else 1)
            if (d[k]['ba']-width<.02-1.e-8 or
                    s['length']-used-depth*(2 if edge=='both' else 1)<.01-1.e-8):
                raise ValueError('V çentiği büküm payına veya kalan büküm boyuna sığmıyor.')
        s['vmark']=dict(side=side,edge=edge,width=width,depth=depth)
    holes=_holes(raw,s,d)
    if holes:
        s['holes']=holes
    return s


def flat(spec):
    """Legacy tuple returns the first allowance. layout provides both."""
    d = layout(spec)
    l,r = d['left'],d['right']
    axes = [l['straight']+l['ba']/2] if l['arc'] else []
    if r['arc']:
        axes.append(d['width']-r['straight']-r['ba']/2)
    return d['width'],l['ba'],axes


def _section(s,d):
    """Sketch x maps to X, y to Z. Walk counterclockwise around the section."""
    l,r=d['left'],d['right']
    t=s['t']
    def pt(pair):
        return App.Vector(pair[0],pair[1]-d['ztop'],0)
    curves=[]
    current=pt(_tip(s,l,0))
    def line(pair):
        nonlocal current
        end=pt(pair)
        curves.append(Part.LineSegment(current,end))
        current=end
    def bend(b,level,outward):
        nonlocal current
        if not b['arc']:return
        start=(b['tangent'],level)
        if b['open']:
            line(_tip(s,b,level) if outward else start)
            return
        far=_arc(s,b,level)
        if not outward:line(far)
        end=pt(far if outward else start)
        curves.append(Part.Arc(current,pt(_arc(s,b,level,.5)),end))
        current=end
        if outward:line(_tip(s,b,level))
    bend(l,0,False)
    line((r['tangent'],0))
    bend(r,0,True)
    line(_tip(s,r,t))
    bend(r,t,False)
    line((l['tangent'],t))
    bend(l,t,True)
    line(_tip(s,l,0))
    return curves


def _frame(s,d,h):
    """Mid-thickness world point and flat X direction of the selected panel."""
    panel=h['panel']
    if panel=='web':
        x,z,angle=d['left']['tangent']+h['x'],s['t']/2,0
    else:
        b=d[panel]
        angle=0 if b['open'] else b['sign']*b['direction']*b['arc']
        start=_tip(s,b,s['t']/2)
        u=h['x'] if panel=='left' else h['x']-b['straight']
        x,z=start[0]+u*math.cos(angle),start[1]+u*math.sin(angle)
    return (App.Vector(x,h['y']-s['length']/2,z-d['ztop']),
            App.Vector(math.cos(angle),0,math.sin(angle)))


def _tool(s,d,h):
    center,xdir=_frame(s,d,h)
    ydir=App.Vector(0,1,0)
    normal=xdir.cross(ydir)
    height=s['t']+.004
    base=center-normal*(height/2)
    radius=h['d']/2
    if h['kind']=='circle':
        return Part.makeCylinder(radius,height,base,normal)
    if h['kind']=='rect':
        a,b=radius,h['l']/2
        r=h['rv']
        def at(x,y):
            return base+xdir*x+ydir*y
        if not r:
            pts=[at(-a,-b),at(a,-b),at(a,b),at(-a,b),at(-a,-b)]
            return Part.Face(Part.makePolygon(pts)).extrude(normal*height)
        edges=[]
        p=at(-a+r,-b)
        for i,j in ((1,-1),(1,1),(-1,1),(-1,-1)):
            u,v=at(i*(a-r),j*b),at(i*a,j*(b-r))
            if i==j:
                u,v=v,u
            x,y=a-r+r*math.sqrt(.5),b-r+r*math.sqrt(.5)
            edges.extend((Part.makeLine(p,u),Part.Arc(u,at(i*x,j*y),v).toShape()))
            p=v
        return Part.Face(Part.Wire(edges)).extrude(normal*height)
    a=(h['l']-h['d'])/2
    if h['kind']=='slotY':xdir,ydir=ydir,-xdir
    p,q=base-xdir*a,base+xdir*a
    v=ydir*radius
    edges=[Part.makeLine(p-v,q-v),Part.Arc(q-v,q+xdir*radius,q+v).toShape(),
           Part.makeLine(q+v,p+v),Part.Arc(p+v,p-xdir*radius,p-v).toShape()]
    return Part.Face(Part.Wire(edges)).extrude(normal*height)


def _corners(s,d):
    """Trim only the four free corners. Bends remain full length."""
    if 'corner' not in s:
        return
    items=_corner_map(s)
    for side in ('left','right'):
        name=side if side in d['panels'] else 'web'
        for rear in (False,True):
            c=items.get(side+('Rear' if rear else 'Front'))
            if not c:
                continue
            size=c['size']
            p,ux=_frame(s,d,dict(panel=name,x=0 if side=='left' else d['panels'][name][1],
                                y=s['length'] if rear else 0))
            uy=App.Vector(0,1,0)
            n=ux.cross(uy)
            p=p-n*(s['t']/2+.002)
            if side=='right':
                ux=-ux
            if rear:
                uy=-uy
            a,b=p+ux*size,p+uy*c.get('depth',size)
            mid=p+(ux+uy)*((1-math.sqrt(.5))*size)
            edge=(Part.Arc(a,mid,b).toShape() if c['kind']=='round' else Part.makeLine(a,b))
            wire=Part.Wire([Part.makeLine(p,a),edge,Part.makeLine(b,p)])
            yield Part.Face(wire).extrude(n*(s['t']+.004))


def _notches(s,d):
    """Clip the whole bend and straight lead-ins back from a free end."""
    slot=s.get('relief')
    if not slot:
        return
    m=slot['margin']
    depth=slot['depth']
    for name in ('left','right'):
        if slot['side'] not in ('both',name):
            continue
        b=d[name]
        sign=b['sign']
        cut=dict(b,straight=m)
        start=d['panels']['web'][0]-(b['ba'] if name=='left' else -d['web'])-m
        for side in ['front','rear']:
            if slot['edge'] not in ('both',side):
                continue
            y=0 if side=='front' else s['length']-depth
            # Leave a small overrun so the cutter is not tangent to either skin.
            # Keep the inner cutting arc positive on small bend radii.
            overrun=min(.01,s['r']/4)
            a=-overrun
            z=s['t']+overrun
            def at(xz):
                return App.Vector(xz[0],y-s['length']/2,xz[1]-d['ztop'])
            def outer(level,reverse):
                p=at((b['tangent']-sign*m,level))
                q=at(_tip(s,cut,level))
                if b['open']:
                    return [Part.makeLine(q,p) if reverse else Part.makeLine(p,q)]
                u=at((b['tangent'],level))
                v=at(_arc(s,b,level))
                mid=at(_arc(s,b,level,.5))
                if reverse:
                    p,u,v,q=q,v,u,p
                return [Part.makeLine(p,u),Part.Arc(u,mid,v).toShape(),Part.makeLine(v,q)]
            lo,hi=outer(a,False),outer(z,True)
            def connect(p,q):
                return Part.makeLine(p.valueAt(p.LastParameter),q.valueAt(q.FirstParameter))
            wire=Part.Wire(lo+[connect(lo[-1],hi[0])]+hi+[connect(hi[-1],lo[0])])
            tool=Part.Face(wire).extrude(App.Vector(0,depth,0))
            actual=b['ba'] if b['open'] else b['arc']*(s['r']+s['t']/2)
            yield tool,(start,y,b['ba']+m*2,depth),(actual+m*2)*depth


def _part_frame(s):
    """Developed dimensions stay local. A picked sketch positions the actual sheet."""
    if 'sketchFrame' not in s:
        return App.Placement()
    import planes
    return planes.placement(s['sketchFrame'],0)


def top_holes(s, finished_shape=None):
    """Native round punches normal to the drawing's top view, in model XY."""
    frame = _part_frame(s)
    d = layout(s)
    holes = []

    def add(center, normal, diameter):
        axis = frame.Rotation.multVec(normal)
        if math.hypot(axis.x, axis.y) > 1.e-7:
            return
        p = frame.multVec(center)
        holes.append([round(p.x, 6), round(p.y, 6), diameter])

    for h in s.get('holes', []):
        if h['kind'] == 'circle':
            center, u = _frame(s, d, h)
            add(center, u.cross(App.Vector(0, 1, 0)), h['d'])
    # A free-form sheet keeps cutouts in sketch coordinates. Its outer
    # contour, even if circular, is never a hole.
    for p in s.get('outline', {}).get('innerProfiles', []):
        if p['type'] == 'circle':
            add(App.Vector(p['x'], p['y'], 0), App.Vector(0, 0, 1), 2*p['r'])

    if holes and finished_shape is not None:
        # A later operation can fill or trim an original punch. Only retain
        # complete inward-facing cylindrical walls through the sheet gauge.
        walls = []
        for face in finished_shape.Faces:
            surf = face.Surface
            if not isinstance(surf, Part.Cylinder) or math.hypot(surf.Axis.x, surf.Axis.y) > 1.e-7:
                continue
            a, b, lo, hi = face.ParameterRange
            if abs(b-a-2*math.pi) > 1.e-6 or abs(hi-lo-s['t']) > 1.e-5:
                continue
            if face.normalAt(a, lo).dot(face.valueAt(a, lo)-surf.Center) < 0:
                walls.append((surf.Center.x, surf.Center.y, 2*surf.Radius))
        holes = [h for h in holes if any(math.dist(h, w) < 1.e-5 for w in walls)]
    return holes


def build(spec):
    """Create a native sketch and extrusion. Caller owns the returned document."""
    s=validate(spec)
    d=layout(s)
    frame=_part_frame(s)
    doc=App.newDocument("Eksen")
    try:
        if 'outline' in s:
            import profiles
            op=dict(s['outline'],kind='extrude',mode='base',length=s['t'])
            if 'sketchFrame' in s:
                op['plane']=s['sketchFrame']
            body=profiles.make(doc,op)
            body.Label='Sac levha · Serbest kontur'
            for name,value in [('KFactor',s['k']),('BendAllowance',0),('BendAllowanceRight',0),
                               ('DevelopedWidth',s['w']),('SheetThickness',s['t'])]:
                body.addProperty('App::Property'+('Float' if name=='KFactor' else 'Length'),name,'Eksen')
                setattr(body,name,value)
                body.setEditorMode(name,1)
            doc.recompute()
            return doc,body
        sketch=doc.addObject("Sketcher::SketchObject","SheetSection")
        sketch.Label=s['type']+" · Sac kesiti"
        sketch.Placement=frame.multiply(App.Placement(App.Vector(0,-s["length"]/2,0),
                                                       App.Rotation(App.Vector(1,0,0),90)))
        sketch.addGeometry(_section(s,d),False)
        doc.recompute()
        body=doc.addObject("Part::Extrusion","SheetMetal")
        body.Label=s['type']+" · Sac"
        body.Base=sketch
        body.Dir=frame.Rotation.multVec(App.Vector(0,1,0))
        body.LengthFwd=s['length']
        body.Solid=True
        sketch.Visibility=False
        doc.recompute()
        if s.get('holes') or 'corner' in s or 'relief' in s:
            tools=[]
            notches=list(_notches(s,d))
            relief=list(_corners(s,d))+[c[0] for c in notches]
            for shape in relief:
                tool=doc.addObject('Part::Feature','SheetCorner')
                shape.Placement=frame.multiply(shape.Placement)
                tool.Shape=shape
                tool.Visibility=False
                tools.append(tool)
            for h in s.get('holes',[]):
                tool=doc.addObject('Part::Feature','SheetPunch')
                shape=_tool(s,d,h)
                shape.Placement=frame.multiply(shape.Placement)
                tool.Shape=shape
                for cr in relief:
                    if cr.distToShape(tool.Shape)[0]<.01-1.e-8 or (cr.BoundBox.intersect(tool.Shape.BoundBox) and cr.common(tool.Shape).Volume>1.e-9):
                        raise ValueError('Köşe veya çentik ile kesim arasında en az 0,01 mm boşluk bırakın.')
                tool.Visibility=False
                tools.append(tool)
            if len(tools)==1:
                cutters=tools[0]
            else:
                cutters=doc.addObject('Part::Compound','SheetPunches')
                cutters.Links=tools
                doc.recompute()
            cutters.Label='Köşeler, yuvalar ve delikler'
            cut=doc.addObject('Part::Cut','PunchedSheet')
            cut.Base=body
            cut.Tool=cutters
            cut.Label='Sac kesimleri'
            body.Visibility=False
            cutters.Visibility=False
            body=cut
            doc.recompute()
        for name,value in (("KFactor",s["k"]),("BendAllowance",d['left']['ba']),
                           ("BendAllowanceRight",d['right']['ba']),("DevelopedWidth",d['width'])):
            prop="Float" if name=="KFactor" else "Length"
            body.addProperty("App::Property"+prop,name,"Eksen")
            setattr(body,name,value)
            body.setEditorMode(name,1)
        shape=body.Shape
        if shape.isNull() or len(shape.Solids)!=1 or not shape.isValid() or shape.Volume<=0:
            raise ValueError("Sac gövdesi oluşturulamadı. Ölçüleri kontrol edin.")
        extent=d['web']
        for b in [d['left'],d['right']]:
            extent+=b['straight']+(b['ba'] if b['open'] else b['arc']*(s['r']+s['t']/2))
        area=sum(h['d']*h['l']-(4-math.pi)*(h['rv'] if h['kind']=='rect' else h['d']/2)**2
                 for h in s.get('holes',[]))
        if 'relief' in s:
            area+=sum(a for _,_,a in notches)
        for c in _corner_map(s).values():
            area+=c['size']*c.get('depth',c['size'])*(1-math.pi/4 if c['kind']=='round' else .5)
        volume=s['t']*(s['length']*extent-area)
        if abs(shape.Volume-volume)>max(1.e-5,1.e-8*volume):
            raise ValueError("Kesim hacmi hatalı. Kanat ve delik konumlarını kontrol edin.")
        return doc,body
    except Exception:
        App.closeDocument(doc.Name)
        raise


def _solid(model):
    """Detach a clean B-rep before disposing of the native document."""
    import parts
    doc,obj=parts.build(model)
    try:
        return obj.Shape.copy(False,False)
    finally:
        App.closeDocument(doc.Name)


def _entities(face,freeform=False):
    """Preserve analytic curves. DXF ARC is always counterclockwise."""
    result=[]
    for w in face.Wires:
        if not w.isClosed():
            raise ValueError('Açınımda açık kontur saptandı.')
        for e in w.OrderedEdges:
            if e.Length < 1e-5:
                raise ValueError('Açınımda çok kısa bir kenar var.')
            a,b=[e.valueAt(k) for k in e.ParameterRange]
            if isinstance(e.Curve,Part.Line):
                result.append(['line',a.x,a.y,b.x,b.y])
            elif isinstance(e.Curve,Part.Circle):
                c=e.Curve.Location if hasattr(e.Curve,'Location') else e.Curve.Center
                r=e.Curve.Radius
                if e.isClosed():
                    result.append(['circle',c.x,c.y,r])
                else:
                    if e.Curve.Axis.z<0:
                        a,b=b,a
                    start,end=[math.degrees(math.atan2(v.y-c.y,v.x-c.x))%360 for v in (a,b)]
                    if abs(r*math.radians((end-start)%360)-e.Length)>1.e-6:
                        raise ValueError('Yay açısı doğrulanamadı.')
                    result.append(['arc',c.x,c.y,r,start,end])
            elif freeform and isinstance(e.Curve,Part.Ellipse) and e.isClosed():
                curve=e.Curve
                center=curve.Location if hasattr(curve,'Location') else curve.Center
                major=curve.value(0)-center
                result.append(['ellipse',center.x,center.y,major.x,major.y,
                               curve.MinorRadius/curve.MajorRadius])
            elif freeform and isinstance(e.Curve,Part.BSplineCurve):
                # The kernel can split a periodic seam into multiple trimmed edges.
                curve=e.Curve.copy()
                if not e.isClosed():
                    curve.segment(*e.ParameterRange)
                elif curve.isPeriodic():
                    curve.setNotPeriodic()
                knots=[k for k,m in zip(curve.getKnots(),curve.getMultiplicities()) for _ in range(m)]
                poles=[[v.x,v.y] for v in curve.getPoles()]
                if len(knots)!=len(poles)+curve.Degree+1:
                    raise ValueError('Kapalı eğrinin DXF düğümleri doğrulanamadı.')
                # The drawing uses exact polynomial segments. DXF keeps the
                # original spline degree, knots, poles and optional weights.
                spans=[] if curve.isRational() or curve.Degree>3 else [
                    [[p.x,p.y] for p in segment.getPoles()] for segment in curve.toBezier()]
                result.append(['spline',curve.Degree,knots,poles,curve.getWeights() if curve.isRational() else [],e.isClosed(),spans])
            else:
                raise ValueError('Açınım yalnız doğru, daire ve dairesel yayları destekliyor.')
    return result


def _flat_cut(s,d,removed):
    """Match an entire removed solid to exactly one constant-gauge panel.

    A planar cut cap alone is inconclusive. Compare the full 3D material
    against a straight prism before moving it into the developed plane.
    """
    t=s['t']
    tol=1.e-6
    for name,(start,w) in d['panels'].items():
        center,ux=_frame(s,d,dict(panel=name,x=0,y=0))
        uy=App.Vector(0,1,0)
        n=ux.cross(uy)
        to_panel=App.Placement(center-n*(t/2),App.Rotation(ux,uy,n,'ZXY')).inverse()
        to_panel=to_panel.multiply(_part_frame(s).inverse())
        local=removed.copy(False,False)
        local.Placement=to_panel.multiply(local.Placement)
        b=local.optimalBoundingBox(False,False)
        if (min(b.XMin,b.YMin,w-b.XMax,s['length']-b.YMax)<-tol or
                max(abs(b.ZMin),abs(t-b.ZMax))>tol):
            continue
        caps=[f for f in local.Faces if isinstance(f.Surface,Part.Plane) and
              abs(f.normalAt(0,0).z)>1-1.e-12 and abs(f.CenterOfMass.z)<1.e-7]
        if len(caps)!=1:
            continue
        cap=caps[0]
        eps=max(1.e-7,local.Volume*1.e-9)
        prism=cap.extrude(App.Vector(0,0,t))
        if abs(prism.Volume-local.Volume)>eps or abs(prism.common(local).Volume-local.Volume)>eps:
            continue
        cap.translate(App.Vector(start,0,-.01))
        return cap.extrude(App.Vector(0,0,t+.02)),name
    raise ValueError('Açınım oluşturulamadı. Kesimler düz panelde, yüzeye dik ve sac boyunca olmalı. Bükümden geçen, kademeli veya kör kesimleri bastırın.')


def _mark_blank(s,d,blank):
    """V cuts are blank-only. Each stays inside its own bend allowance."""
    mark=s['vmark']
    w,h=mark['width'],mark['depth']
    for k in ('left','right'):
        if mark['side'] not in ('both',k):
            continue
        b=d[k]
        x=b['straight']+b['ba']/2
        if k=='right':
            x=d['width']-x
        for edge in ('front','rear'):
            if mark['edge'] not in ('both',edge):
                continue
            relief=s.get('relief',{})
            offset=relief.get('depth',0) if (relief.get('side') in (k,'both') and
                                               relief.get('edge') in (edge,'both')) else 0
            y,dy=(offset,h) if edge=='front' else (s['length']-offset,-h)
            a=App.Vector(x-w/2,y,-.01)
            b1=App.Vector(x+w/2,y,-.01)
            c=App.Vector(x,y+dy,-.01)
            tool=Part.Face(Part.makePolygon([a,b1,c,a])).extrude(App.Vector(0,0,s['t']+.02))
            old=blank.Volume
            blank=blank.cut(tool).removeSplitter()
            if (not blank.isValid() or len(blank.Solids)!=1 or
                    abs(old-blank.Volume-w*h*s['t']/2)>max(1.e-6,old*1.e-10)):
                raise ValueError('Açınım çentiği kesim hacmi doğrulanamadı.')
    return blank


def _walls42(face):
    # Use trimmed B-rep wires including slots and radii, not centre distances.
    outer=face.OuterWire
    rings=[w for w in face.Wires if not w.isSame(outer)]
    if not rings:
        return {}
    def gap(a,b):
        value=a.distToShape(b)[0]
        if not math.isfinite(value) or value<0:
            raise ValueError('Konturlar arasındaki mesafe hesaplanamadı.')
        return value
    limits={'edge':min(gap(w,outer) for w in rings)}
    if len(rings)>1:
        boxes=[w.optimalBoundingBox(False,False) for w in rings]
        best=math.inf
        for i,a in enumerate(boxes):
            for j in range(i):
                b=boxes[j]
                # The bounding-box distance is a lower bound only.
                if max(a.XMin-b.XMax,b.XMin-a.XMax,a.YMin-b.YMax,b.YMin-a.YMax)>=best:
                    continue
                best=min(best,gap(rings[i],rings[j]))
        limits['between']=best
    return limits


def _develop_outline(active,with_solid):
    """Unplace the finished solid, never its bounding rectangle. Refuse partial cuts."""
    s=active['sheet']
    t=s['t']
    blank=_solid(active)
    blank.Placement=_part_frame(s).inverse().multiply(blank.Placement)
    blank=blank.removeSplitter()
    box=blank.optimalBoundingBox(False,False)
    if max(abs(box.ZMin+t),abs(box.ZMax))>1.e-5:
        raise ValueError('Açınım için bitmiş sacın kalınlığı sabit kalmalı.')
    blank.translate(App.Vector(-box.XMin,-box.YMin,t))
    tops=[f for f in blank.Faces if isinstance(f.Surface,Part.Plane) and
          abs(f.normalAt(0,0).z)>1-1.e-12 and abs(f.CenterOfMass.z-t)<1.e-6]
    if len(tops)!=1:
        raise ValueError('Açınım için tek ve kesintisiz bir üst yüz gerekli.')
    face=tops[0]
    if active.get('operations') or active.get('finishing'):
        # Comparing volumes alone misses inclined cuts that preserve net area.
        prism=face.extrude(App.Vector(0,0,-t))
        eps=max(1.e-6,blank.Volume*1.e-8)
        if abs(prism.Volume-blank.Volume)>eps or abs(prism.common(blank).Volume-blank.Volume)>eps:
            raise ValueError('Açınım için yalnız saca dik ve boydan boya kesimler kullanın.')
    info=dict(walls42=_walls42(face),paths=_entities(face,freeform=True),counts={'web':len(face.Wires)-1},area=face.Area,
              cutLength=sum(e.Length for e in face.Edges),
              width=box.XLength,length=box.YLength,loops=len(face.Wires))
    return (info,blank) if with_solid else info


def _develop_shape(m,with_solid=False):
    import treeops
    active=treeops.active(m)
    s=active['sheet']
    d=layout(s)
    if any(op['mode']!='cut' for op in active.get('operations',[])):
        raise ValueError('Açınım için saca eklenen katı unsurları bastırın.')
    if 'outline' in s:
        return _develop_outline(active,with_solid)
    for i,op in enumerate(active.get('operations',[]),1):
        loops=[op.get('profile',{})]+op.get('innerProfiles',[])
        selected=op.get('regions')
        for j,loop in enumerate(loops):
            if selected and j not in selected:
                continue
            kind=loop.get('type','')
            if kind=='ellipse' or 'spline' in kind:
                raise ValueError(f'{i}. etkin işlemdeki {j+1}. kontur açınımla uyumsuz. '
                                 'Panelde doğru, daire veya dairesel yay kullanın. '
                                 'Elips ve spline için düz sacın kaynak eskizini düzenleyin.')
    t=s['t']
    blank=Part.makeBox(d['width'],s['length'],t)
    count={k:0 for k in d['panels']}
    if s.get('relief'):
        for _,(x,y,w,l),_ in _notches(s,d):
            blank=blank.cut(Part.makeBox(w,l,t+.02,App.Vector(x,y,-.01)))
        if not blank.isValid() or len(blank.Solids)!=1:
            raise ValueError('Büküm çentiği doğrulanamadı.')
        if not (s.get('holes') or s.get('corner') or active.get('operations') or active.get('finishing')):
            _solid(active)
    if s.get('holes') or s.get('corner') or active.get('operations') or active.get('finishing'):
        pristine={k:v for k,v in s.items() if k not in ('corner','holes','sourceDraft','linkedDraft')}
        base=_solid(dict(sheet=pristine))
        part=_solid(active)
        delta=base.cut(part).removeSplitter()
        pieces=delta.Solids
        if not 1<=len(pieces)<=256 or len(delta.Edges)>4096:
            raise ValueError('Açınım için 1–256 ayrı kesim bölgesi gerekli.')
        change=base.Volume-part.Volume
        eps=max(1.e-6,abs(change)*1.e-8)
        if abs(sum(p.Volume for p in pieces)-change)>eps:
            raise ValueError('Sac dışına taşan malzeme saptandı. Açınım oluşturulamadı.')
        tools=[]
        for p in pieces:
            tool,name=_flat_cut(s,d,p)
            count[name]+=1
            tools.append(tool)
        # Use Compound directly. makeCompound([one solid]) is unsafe on some OCC versions.
        tool=tools[0] if len(tools)==1 else Part.Compound(tools)
        old=blank.Volume
        blank=blank.cut(tool).removeSplitter()
        if len(blank.Solids)!=1 or not blank.isValid() or abs(old-blank.Volume-change)>eps:
            raise ValueError('Açınımın kesim hacmi modelle örtüşmüyor.')
    if s.get('vmark'):
        blank=_mark_blank(s,d,blank)
    faces=[f for f in blank.Faces if isinstance(f.Surface,Part.Plane) and
           abs(f.normalAt(0,0).z)>1-1.e-12 and abs(f.CenterOfMass.z-t)<1.e-7]
    if len(faces)!=1 or abs(faces[0].Area*t-blank.Volume)>max(1.e-6,blank.Volume*1.e-9):
        raise ValueError('Açınım dış sınırı doğrulanamadı.')
    # Use actual cut wires after downstream operations, in blank coordinates.
    spans=[]
    for side in ('left','right'):
        b=d[side]
        if not b['arc']:continue
        edge=b['straight'] if side=='left' else d['width']-b['straight']-b['ba']
        spans.append((side,edge,edge+b['ba']))
    clearances=[]
    if spans:
        for wire in faces[0].Wires:
            if wire.isSame(faces[0].OuterWire):continue
            bb=wire.optimalBoundingBox(False,False)
            gap,side=min((max(0.,lo-bb.XMax,bb.XMin-hi),name) for name,lo,hi in spans)
            clearances.append(dict(side=side,gap=gap,x=bb.Center.x,y=bb.Center.y))
        clearances.sort(key=lambda c:(c['gap'],c['x'],c['y']))
    info=dict(walls42=_walls42(faces[0]),paths=_entities(faces[0]),counts=count,area=faces[0].Area,bendGaps32=clearances,
                cutLength=sum(e.Length for e in faces[0].Edges),
                width=d['width'],length=s['length'],loops=len(faces[0].Wires))
    return (info,blank) if with_solid else info


def request(data):
    import parts
    if not isinstance(data,dict):
        raise ValueError('Sac modeli eksik.')
    m=parts.validate(data.get('model'))
    try:
        if data.get('action','flat')=='convert':
            return _convert(m)
        if data.get('action')=='refold' and 'sheet' in m:
            return _rebase(m,data.get('revised'))
        if data.get('action')=='blank' and 'sheet' in m:
            import exchange
            preview,blank=_develop_shape(m,True)
            # The exchange importer expects exactly one solid with the top at Z0.
            body=blank.Solids[0].copy()
            body.translate(App.Vector(-preview['width']/2,-preview['length']/2,-m['sheet']['t']))
            data=exchange.validate(dict(label='Sac açınımı',source='brep',brep=body.exportBrepToString()))
            result=dict(exchange=data,features=[])
            test=_solid(result)
            if abs(test.Volume-blank.Volume)>max(1.e-6,blank.Volume*1.e-9):
                raise ValueError('Düz katı kaydedilirken kesim hacmi değişti.')
            return dict(model=result,area=preview['area'])
        if 'sheet' not in m or data.get('action','flat')!='flat':
            raise ValueError('Açınım için bir sac levha seçin.')
        return _develop_shape(m)
    except (RuntimeError,ArithmeticError,Part.OCCError) as exc:
        raise ValueError('Katı doğrulanamadı. Kesimleri ve büküm sınırlarını kontrol edin.') from exc


def _convert(m):
    """Convert recognized XY stock. Compare the result to every face of
    the source volume before returning editable sheet parameters."""
    import recognize
    if m.get('sheet'):
        raise ValueError('Parça zaten sac levha.')
    original=_solid(m)
    result=recognize.reconstruct(original)
    stock=result['model']['stock']
    if stock['type']!='rect':
        raise ValueError('XY yönünde dikdörtgen bir plaka seçin.')
    raw=dict(type='P',w=stock['w'],length=stock['h'],t=stock['t'],
             r=stock['t'],h=min(2000,max(20,4*stock['t'])),k=.4,holes=[])
    if stock['r']:
        raw['corner']=dict(kind='round',size=stock['r'])
    for f in result['model']['features']:
        if not f.get('through'):
            raise ValueError('Kör kesim bulunan plaka dönüştürülemez.')
        h=dict(panel='web',x=f['x']+stock['w']/2,y=f['y']+stock['h']/2)
        if f['type']=='hole':
            h.update(kind='circle',d=f['d'])
        elif abs(min(f['w'],f['h'])-2*f['r'])<1.e-6:
            h.update(kind='slotX' if f['w']>f['h'] else 'slotY',
                     d=2*f['r'],l=max(f['w'],f['h']))
        else:
            h.update(kind='rect',d=f['w'],l=f['h'],rv=f['r'])
        raw['holes'].append(h)
    s=validate(raw)
    rebuilt=_solid(dict(sheet=s))
    original.translate(App.Vector(*result['shift']))
    common=original.common(rebuilt)
    diff=abs(original.Volume+rebuilt.Volume-2*common.Volume)
    if not common.isValid() or diff>max(original.Volume*1.e-9,1.e-6):
        raise ValueError('Sac ile kaynak katı eşleşmedi.')
    return dict(sheet=s,shift=result['shift'],difference=diff)


def _plane_on_panel(s,d,name):
    center,u=_frame(s,d,dict(panel=name,x=0,y=0))
    v=App.Vector(0,1,0)
    return _part_frame(s).multiply(App.Placement(center,App.Rotation(u,v,u.cross(v),'ZXY')))


def _follow(s,d,new,d2,op):
    """Move a face sketch with its panel using the sketch's own axes."""
    if op.get('node',{}).get('off') and op['kind']!='extrude':
        return op
    if op['kind']!='extrude' or op['mode']!='cut' or op.get('end') in ('face','offset'):
        raise ValueError('Büküm değişimi için yalnız yüze dik kesim eskizleri kullanılabilir.')
    import planes
    if 'plane' not in op:
        # Global XY cuts are world-fixed. Compare both developed shapes below.
        return op
    source=planes.placement(op['plane'],0)
    p=op['profile']
    if 'points' in p:
        pts=p['points']
        x,y=(sum(a)/len(pts) for a in zip(*pts))
    else:
        x,y=p['x'],p['y']
    for name,(_,w) in d['panels'].items():
        local=_plane_on_panel(s,d,name).inverse().multiply(source)
        center=local.multVec(App.Vector(x,y,0))
        if (abs(abs(local.Rotation.multVec(planes.Z).z)-1)>1.e-10 or
                abs(abs(center.z)-s['t']/2)>1.e-5 or
                not -1.e-6<=center.x<=w+1.e-6):
            continue
        frame=_plane_on_panel(new,d2,name).multiply(local)
        u,v,n=(list(frame.Rotation.multVec(App.Vector(*a))) for a in ((1,0,0),(0,1,0),(0,0,1)))
        return dict(op,plane=dict(origin=list(frame.Base),u=u,v=v,normal=n,id=0))
    raise ValueError('Eskizin bağlı olduğu düz panel belirlenemedi. Düzleştirmeden açınım DXF alabilirsiniz.')


def _rebase(m,revised):
    """Changing fold state alone must leave the entire blank invariant."""
    import parts
    s=m['sheet']
    new=validate(revised)
    if 'outline' in s or 'outline' in new:
        raise ValueError('Serbest dış kontur için büküm seçilemez.')
    d,d2=layout(s),layout(new)
    def signature(s):
        a,b=layout(s)['left'],layout(s)['right']
        return (s['type'],s['t'],s['w'],s['length'],s['r'],s['k'],s.get('sketchFrame'),
                s.get('holes'),s.get('corner'),s.get('relief'),s.get('vmark'),a['angle'],b['angle'],
                a['straight'],b['straight'],a['ba'],b['ba'])
    if signature(s)!=signature(new):
        raise ValueError('Ölçüleri ayrı bir adımda uygulayın, sonra büküm durumunu değiştirin.')
    changed=dict(m,sheet=new,operations=[_follow(s,d,new,d2,op) for op in m.get('operations',[])])
    changed=parts.validate(changed)
    _,original=_develop_shape(m,True)
    preview,test=_develop_shape(changed,True)
    eps=max(1.e-6,s['t']*1.e-6)
    if (abs(original.Volume-test.Volume)>eps or
            abs(original.common(test).Volume-test.Volume)>eps):
        raise ValueError('Katlama kesimlerin yerini değiştiriyor. Büküm durumunu koruyup açınım DXF alın.')
    return dict(preview,operations=changed.get('operations',[]))
