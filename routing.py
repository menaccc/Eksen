"""Dimensioned, single-run routes in model coordinates. All dimensions in mm."""
import math
import FreeCAD as App
import Part
import curves
import exchange

V = App.Vector
NAMES = {'pipe':'Rijit boru', 'hose':'Esnek hortum', 'conduit':'Elektrik borusu',
         'cable':'Kablo', 'wire':'Tel', 'round':'Dairesel kesit', 'rect':'Dikdörtgen kesit',
         'tray':'Kablo tavası', 'duct':'Kanal', 'ribbon':'Şerit kablo'}
ANGULAR = {'rect','tray','duct','ribbon'}
WALLED = {'pipe','hose','conduit','tray','duct'}


def _num(v, label, lo=.05, hi=2000):
    if type(v) not in (int,float) or not lo <= v <= hi:
        raise ValueError(f'{label} {lo:g} ile {hi:g} arasında olmalı.')
    return float(v)


def validate(raw):
    if not isinstance(raw,dict) or not isinstance(raw.get('kind'),str) or raw['kind'] not in NAMES:
        raise ValueError('Hat türü seçin.')
    kind = raw['kind']
    rows = raw.get('points')
    if not isinstance(rows,list) or not 2<=len(rows)<=32:
        raise ValueError('2 ile 32 arasında güzergâh noktası girin.')
    points = []
    for i,row in enumerate(rows):
        if not isinstance(row,list) or len(row)!=3:
            raise ValueError(f'{i+1}. noktanın XYZ koordinatlarını girin.')
        points.append([_num(x, 'Koordinat', -100000,100000) for x in row])
    d = dict(kind=kind, points=points, radius=_num(raw.get('radius'), 'Büküm yarıçapı',.01,10000),
             extra=_num(raw.get('extra',0),'Boy payı',0,10000))
    if kind in ANGULAR:
        d.update(w=_num(raw.get('w'),'Genişlik'), h=_num(raw.get('h'),'Yükseklik'),
                 roll=_num(raw.get('roll',0),'Kesit açısı',-360,360))
        limit = min(d['w']/2, d['h'] if kind=='tray' else d['h']/2)
    else:
        d['d'] = _num(raw.get('d'),'Çap')
        limit = d['d']/2
    if kind in WALLED:
        d['t'] = _num(raw.get('t'),'Et kalınlığı',.01)
        if d['t']>=limit-1.e-5:
            raise ValueError('Et kalınlığı kesite göre fazla.')
    mode = raw.get('mode','bend')
    if mode not in ('bend','spline') or mode=='spline' and kind not in ('cable','wire','hose'):
        raise ValueError('Esnek yol için kablo, tel veya hortum seçin.')
    d['mode'] = mode
    return d


def _rounded(d, points, extent):
    direction, distances = [], []
    for i,(a,b) in enumerate(zip(points,points[1:])):
        gap = (b-a).Length
        if gap<.01:
            raise ValueError(f'{i+1} ve {i+2}. noktalar çok yakın.')
        direction.append((b-a)/gap)
        distances.append(gap)
    offsets = [0.]*len(points)
    arcs = {}
    radius = d['radius']
    for i,(u,v) in enumerate(zip(direction,direction[1:]),1):
        angle = math.atan2(u.cross(v).Length,u.dot(v))
        if angle < 1e-8:
            continue
        if angle >= math.pi-1e-6:
            raise ValueError(f'{i+1}. noktada geri dönüş yerine ara nokta ekleyin.')
        if radius<=extent+.0001:
            raise ValueError(f'Büküm yarıçapı {extent:.3f} mm değerinden büyük olmalı.')
        offsets[i] = radius*math.tan(angle/2)
        arcs[i] = angle
    parts, pieces, length = [], [], 0.
    def append(piece,kind,index,angle=0.):
        nonlocal length
        parts.append(piece)
        pieces.append(dict(kind=kind, index=index, start=length, end=length+piece.Length,
                           length=piece.Length, angle=math.degrees(angle)))
        length += piece.Length
    for i,(a,b) in enumerate(zip(points,points[1:])):
        cut = offsets[i]+offsets[i+1]
        if distances[i]-cut<.001:
            raise ValueError(f'{i+1}–{i+2} aralığı kısa. Bükümler için {cut:.3f} mm üzerinde düz mesafe gerekli.')
        u = direction[i]
        start, end = a+u*offsets[i], b-u*offsets[i+1]
        append(Part.makeLine(start,end),'line',i+1)
        if i+1 in arcs:
            v, angle = direction[i+1], arcs[i+1]
            chord = (v-u).normalize()
            mid = b + chord*(radius*(1/math.cos(angle/2)-1))
            append(Part.Arc(end,mid,b+v*offsets[i+1]).toShape(),'bend',i+2,angle)
    return Part.Wire(parts), pieces


def _spline(d, points, extent):
    if any((a-b).Length<.01 for a,b in zip(points,points[1:])):
        raise ValueError('Aynı noktayı art arda girmeyin.')
    if len(points)==2:
        return _rounded(d,points,extent)
    curve=Part.BSplineCurve()
    curve.interpolate(points)
    edge=curve.toShape()
    # Curvature is sampled over each knot span, including the endpoints.
    knots=curve.getKnots()
    peak=max(edge.curvatureAt(lo+(hi-lo)*i/40) for lo,hi in zip(knots,knots[1:]) for i in range(41))
    if peak>1.e-8 and 1/peak<max(d['radius'],extent+.0001):
        raise ValueError(f'Örneklenen en dar yarıçap {1/peak:.3f} mm. Noktaları açın veya sınırı düşürün.')
    return Part.Wire([edge]),[dict(kind='spline',index=1,start=0.,end=edge.Length,length=edge.Length,angle=0.,
                                  minRadius=1/peak if peak>1e-8 else None)]


def _sweep(wire,d):
    start, axis = curves._station(wire.OrderedEdges,0)
    kind = d['kind']
    rect = kind in ANGULAR
    if rect:
        up = V(0,0,1) if abs(axis.z)<.9999 else V(0,1,0)
        x = App.Rotation(axis,d['roll']).multVec(up.cross(axis).normalize())
        y = axis.cross(x).normalize()
    def shell(t):
        if rect:
            w,h = d['w']/2-t,d['h']/2-t
            corners=[(-w,-h),(w,-h),(w,h),(-w,h)]
            if kind=='tray':
                wall=d['t']
                corners=[(-w,-h),(w,-h),(w,h),(w-wall,h),(w-wall,-h+wall),(-w+wall,-h+wall),(-w+wall,h),(-w,h)]
            profile=Part.makePolygon([start+x*a+y*b for a,b in corners+[corners[0]]])
        else:
            profile=Part.Wire([Part.makeCircle(d['d']/2-t,start,axis)])
        return wire.makePipeShell([profile],True,False)
    outer=shell(0)
    body=outer.cut(shell(d['t'])) if kind in WALLED and kind!='tray' else outer
    if body.isNull() or len(body.Solids)!=1 or not body.isValid() or not math.isfinite(body.Volume) or body.Volume<=1.e-8:
        raise ValueError('Tek katı oluşmadı. Kesit ve yol kesişimlerini kontrol edin.')
    if kind!='tray':
        wall=d.get('t',0)
        if rect:
            area=d['w']*d['h']-((d['w']-2*wall)*(d['h']-2*wall) if wall else 0)
        else:
            area=math.pi*((d['d']/2)**2-((d['d']/2-wall)**2 if wall else 0))
        if not math.isclose(wire.Length*area,body.Volume,rel_tol=.002,abs_tol=.0001):
            raise ValueError('Hat hacmi kesit ve uzunlukla uyuşmadı. Dönüşleri kontrol edin.')
    return body.Solids[0]


def run(data):
    d=validate(data.get('route'))
    xyz=[V(*p) for p in d['points']]
    extent=(math.hypot(d['w'],d['h']) if d['kind'] in ANGULAR else d['d'])/2
    try:
        if sum((a-b).Length for a,b in zip(xyz,xyz[1:]))>100000:
            raise ValueError('En fazla 100 m uzunluk kullanın.')
        wire,pieces=(_spline if d['mode']=='spline' else _rounded)(d,xyz,extent)
        if wire.isClosed() or not wire.isValid() or wire.Length>100000:
            raise ValueError('Geçerli, açık bir yol seçin.')
        body=_sweep(wire,d)
        try:
            body.check(True)
        except ValueError:
            raise ValueError('Süpürülmüş hat kendiyle kesişiyor veya birleşim hatası içeriyor.') from None
        fmt=data.get('fmt')
        if fmt=='csv':
            return _csv(d,wire,pieces,body)
        if fmt=='dxf':
            return _flat(d,wire,pieces)
        if fmt=='step':
            return curves._export(fmt,body,[],[])
        if fmt:
            raise ValueError('Çıktı türü geçersiz.')
        result=dict(length=wire.Length,cut=wire.Length+d['extra'],volume=body.Volume,pieces=pieces,route=d)
        if data.get('insert'):
            record=exchange.validate(dict(label=NAMES[d['kind']],brep=body.exportBrepToString(),
                                          source='brep',route=d))
            result['model']=dict(exchange=record,features=[])
        else:
            result['mesh']=curves._preview(body,extent*2)
        return result
    except (RuntimeError,ArithmeticError,Part.OCCError):
        raise ValueError('Hat süpürülemedi. Yarıçapı, bükümleri ve kesit ölçülerini kontrol edin.') from None


def _section(d):
    s=f"{d['w']:g} x {d['h']:g}" if d['kind'] in ANGULAR else f"Ø{d['d']:g}"
    return s+(f" x {d['t']:g}" if 't' in d else '')


def _csv(d,wire,pieces,body):
    rows=[['Tür','Adet','Kesit (mm)','Merkez hattı (mm)','Pay (mm)','Kesim boyu (mm)','Katı hacmi (mm³)'],
          [NAMES[d['kind']],1,_section(d),wire.Length,d['extra'],wire.Length+d['extra'],body.Volume],
          [],['Bölüm','Başlangıç (mm)','Bitiş (mm)','Boy (mm)','Dönüş (°)','R (mm)']]
    for p in pieces:
        bend=p['kind']=='bend'
        rows.append([dict(bend='Büküm',line='Düz',spline='Esnek')[p['kind']],p['start'],p['end'],p['length'],
                     p['angle'] if bend else '',d['radius'] if bend else ''])
    rows.extend([[],['Nokta','X (mm)','Y (mm)','Z (mm)']])
    rows.extend([[i,*p] for i,p in enumerate(d['points'],1)])
    return ('\r\n'.join(';'.join(f'{v:.6f}'.replace('.',',') if isinstance(v,float) else str(v) for v in row)
                       for row in rows)+'\r\n').encode('utf-8-sig')


def _flat(d,wire,pieces):
    # Dimensioned centerline only, not a sheet-metal development or cutting outline.
    values=[]
    def put(*a):
        values.extend(str(v) for v in a)
    def line(layer,x0,y0,x1,y1):
        put(0,'LINE',8,layer,10,x0,20,y0,30,0,11,x1,21,y1,31,0)
    def label(x,y,s):
        put(0,'TEXT',8,'NOTES',10,x,20,y,30,0,40,h,1,s)
    L=wire.Length
    h=max(L*.012,.25)
    put(0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1009',9,'$INSUNITS',70,4,0,'ENDSEC',0,'SECTION',2,'ENTITIES')
    line('CENTER',0,0,L,0)
    line('END',0,-h,0,h)
    line('END',L,-h,L,h)
    label(0,4*h,f'CENTER {L:.4f} mm   CUT {L+d["extra"]:.4f} mm   EXTRA {d["extra"]:.4f} mm')
    label(0,6*h,f'{d["kind"].upper()}   {_section(d).replace("Ø","D")} mm')
    if d['extra']:
        line('EXTRA',L,0,L+d['extra'],0)
        line('END',L+d['extra'],-h,L+d['extra'],h)
    j=0
    for p in pieces:
        if p['kind']!='bend':
            continue
        j+=1
        u,v=p['start'],p['end']
        line('BEND_START',u,-h,u,h)
        line('BEND_END',v,-h,v,h)
        label(0,-(j*1.8+1.5)*h,f'P{p["index"]}   {u:.4f} - {v:.4f} mm   R{d["radius"]:g}   {p["angle"]:.4f} deg')
    put(0,'ENDSEC',0,'EOF')
    return ('\n'.join(values)+'\n').encode('ascii')
