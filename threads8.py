"""Screw features for a complete cylindrical wall, all quantities in mm.
The swept profile is a truncated, symmetric V in an axial section. There is
no implicit tap allowance, tolerance class, thread standard or lead-in.
"""
import json
import math
import FreeCAD as App
import Part

V = App.Vector
Z = V(0, 0, 1)


def _num(value, name, lo, hi):
    if type(value) not in (int, float) or not lo <= value <= hi:
        raise ValueError(f'{name} {lo:g} ile {hi:g} arasında olmalı.')
    return round(float(value), 7)


def _face(face, index):
    s = face.Surface
    if not isinstance(s, Part.Cylinder) or not .25 <= s.Radius <= 1000:
        return None
    u0, u1, v0, v1 = face.ParameterRange
    if abs(u1 - u0 - 2*math.pi) > 1e-6 or v1-v0 < .1 or len(face.Wires) != 1:
        return None
    # Trimmed or pierced walls must not be classified from a bounding box alone.
    if abs(face.Area - 2*math.pi*s.Radius*(v1-v0)) > max(1e-7, face.Area*1e-7):
        return None
    a = s.Axis
    if a[max(range(3), key=lambda i: abs(a[i]))] < 0:
        a = -a
    u, v = (u0+u1)/2, (v0+v1)/2
    p = face.valueAt(u, v)
    center = s.Center + a * (p - s.Center).dot(a)
    inside = (p - center).dot(face.normalAt(u,v)) < 0
    h = v1-v0
    xyz = lambda point: [round(k, 7) for k in point]
    return dict(face=index, inside=inside, radius=round(s.Radius,7),
                axis=xyz(a), origin=xyz(center-a*(h/2)), length=round(h,7))


def walls(shape):
    if len(shape.Faces)>3000:
        raise ValueError('En fazla 3.000 yüz içeren bir parça seçin.')
    found=[]
    for index, face in enumerate(shape.Faces,1):
        try:
            row=_face(face,index)
        except (RuntimeError, ValueError, TypeError, Part.OCCError):
            continue
        if row:
            found.append(row)
    return found


def _signature(obj):
    if not isinstance(obj,dict) or type(obj.get('face')) is not int or not 1<=obj['face']<=3000 or type(obj.get('inside')) is not bool:
        raise ValueError('Dairesel bir silindir yüzü seçin.')
    sig=dict(face=obj['face'],inside=obj['inside'],
             radius=_num(obj.get('radius'),'Yarıçap',.25,1000),
             length=_num(obj.get('length'),'Yüz boyu',.1,20000))
    for key in ('axis','origin'):
        arr=obj.get(key)
        if not isinstance(arr,list) or len(arr)!=3:
            raise ValueError('Diş ekseni eksik.')
        sig[key]=[_num(x,'Eksen',-1e6,1e6) for x in arr]
    if abs(math.hypot(*sig['axis'])-1)>.00001:
        raise ValueError('Diş ekseni geçersiz.')
    return sig


def _match(shape, sig):
    def close(row):
        return (row['inside']==sig['inside'] and abs(row['radius']-sig['radius'])<.00001
                and abs(row['length']-sig['length'])<.00001
                and math.dist(row['origin'],sig['origin'])<.00001
                and math.dist(row['axis'],sig['axis'])<.000001)
    matches=[row for row in walls(shape) if close(row)]
    if len(matches)!=1:
        raise ValueError('Silindir yüzü değişti. İşlemi düzenleyip yüzü yeniden seçin.')
    return matches[0]


def validate(row):
    side=_signature(row.get('wall'))
    pitch=_num(row.get('pitch'),'Hatve',.1,100)
    depth=_num(row.get('value'),'Diş yüksekliği',.01,100)
    height=_num(row.get('length'),'Diş boyu',.1,500)
    gap=_num(row.get('offset',0),'Başlangıç mesafesi',0,20000)
    angle=_num(row.get('angle',0),'Başlangıç açısı',-360,360)
    flank=_num(row.get('flank',60),'Profil açısı',15,120)
    tip=_num(row.get('flat',.125*pitch),'Uç düzlüğü',.005,pitch)
    n=row.get('starts',1)
    if type(n) is not int or not 1<=n<=4:
        raise ValueError('Ağız sayısı 1 ile 4 arasında bir tam sayı olmalı.')
    end=row.get('end','max')
    hand=row.get('hand','right')
    mode=row.get('mode','cut')
    if end not in ('min','max') or hand not in ('right','left') or mode not in ('cut','add','cosmetic'):
        raise ValueError('Diş işlem türü, başlangıç veya yön seçimini kontrol edin.')
    if height+gap>side['length']+1e-7:
        raise ValueError('Başlangıç mesafesi ile diş boyu toplamı yüz boyunu aşamaz.')
    if height/pitch> (120 if mode=='cosmetic' else 32) or height<pitch*.5:
        raise ValueError('Diş boyu en az yarım hatve, katı için en çok 32 hatve ve gösterim için 120 hatve olabilir.')
    if depth>=.8*side['radius'] or pitch>side['radius']*2:
        raise ValueError('Diş yüksekliği veya hatve seçilen silindire göre fazla büyük.')
    if tip+2*(depth+.025*pitch)*math.tan(math.radians(flank/2))>.975*pitch:
        raise ValueError('Komşu dişler kesişiyor. Yüksekliği, profil açısını veya düzlüğü küçültün.')
    return dict(type='thread',wall=side,pitch=pitch,value=depth,length=height,offset=gap,
                angle=angle,flank=flank,flat=tip,starts=n,end=end,hand=hand,mode=mode)


def _sweep(profile, lead, height, left):
    """A ruled helicoid between true helical edges, not rotated mesh triangles.

    Keep the span of each face below one turn. Long periodic faces can be
    paired backwards by the ruled-surface builder near the seam.
    """
    count=math.ceil(height/(lead*.637))
    h=height/count
    outlines=[]
    for r,z in profile:
        wire=Part.makeHelix(lead,h,r,0,left)
        wire.translate(V(0,0,z))
        outlines.append(wire)
    unit=[]
    for a,b in zip(outlines,outlines[1:]+outlines[:1]):
        unit.append(Part.makeRuledSurface(a.Edges[0],b.Edges[0]))
    surfaces=[]
    for i in range(count):
        phi=360*i*h/lead*(-1 if left else 1)
        pose=App.Placement(V(0,0,i*h),App.Rotation(Z,phi))
        for face in unit:
            f=face.copy()
            f.Placement=pose.multiply(f.Placement)
            surfaces.append(f)
    for end in (0,-1):
        points=[w.Vertexes[end].Point for w in outlines]
        if end:
            points=[pose.multVec(v) for v in points]
        surfaces.append(Part.Face(Part.makePolygon(points+[points[0]])))
    shell=Part.makeShell(surfaces)
    if not shell.isClosed():
        raise ValueError('Diş kesiti kapatılamadı.')
    tool=Part.makeSolid(shell)
    if tool.Volume<0:tool.reverse()
    if not tool.isValid() or tool.Volume<=0:
        raise ValueError('Diş hacmi oluşturulamadı. Hatveyi kontrol edin.')
    return tool


def _frame(step):
    face=step['wall']
    origin=V(*face['origin'])
    axis=V(*face['axis']).normalize()
    end=step['end']=='max'
    lead=step['pitch']*step['starts']
    # Positive direction is toward the high end of the canonical cylinder axis.
    # Reversing the start does not change the hand of the screw.
    offset=face['length']-step['offset']-step['length'] if end else step['offset']
    origin=origin+axis*offset
    reference=V(1,0,0) if abs(axis.x)<.95 else V(0,1,0)
    rotation=App.Rotation(reference,axis.cross(reference),axis,'ZXY')
    omega=360/lead*(-1 if step['hand']=='left' else 1)
    phi=step['angle']-(omega*step['length'] if end else 0)
    return origin, rotation, omega, phi


def _cosmetic(step):
    origin,rot,omega,start=_frame(step)
    n=step['starts']
    r=step['wall']['radius']
    height=step['length']
    count=max(16,math.ceil(height/step['pitch']*90/n))
    wires=[]
    for i in range(n):
        points=[]
        for j in range(count+1):
            z=height*j/count
            angle=math.radians(start+omega*z+i*360/n)
            p=origin+rot.multVec(V(r*math.cos(angle),r*math.sin(angle),z))
            points.append([round(c,6) for c in p])
        wires.append(points)
    return wires


def _solid(shape, step):
    origin,rotation,omega,phi=_frame(step)
    h=step['length']
    radius=step['wall']['radius']
    p,n=step['pitch'],step['starts']
    d=step['value']
    add=step['mode']=='add'
    sign=(1 if add else -1)*(-1 if step['wall']['inside'] else 1)
    skew=math.tan(math.radians(step['flank']/2))
    flat=step['flat']
    overlap=.025*p
    width=flat+2*(overlap+d)*skew
    inner=radius-sign*overlap
    outer=radius+sign*d
    profile=[(inner,-width/2),(outer,-flat/2),(outer,flat/2),(inner,width/2)]
    buffer=.821*p
    tool=_sweep(profile,p*n,h+2*buffer,omega<0)
    tool.translate(V(0,0,-buffer))
    # Trim to the requested axial interval even for a short blind thread.
    limit=Part.makeCylinder(max(inner,outer)+1.,h)
    tool=tool.common(limit)
    if len(tool.Solids)!=1 or not tool.isValid() or tool.Volume<=0:
        raise ValueError('Diş boyu yüz sınırlarına sığmıyor.')
    # Integral of r dr dz over the nominal profile, times turns and 2π.
    expected=2*math.pi*h/p*(radius*(d*flat+d*d*skew)+sign*(d*d*flat/2+d**3*skew/3))
    tools=[]
    for k in range(n):
        cut=tool.copy()
        rot=rotation.multiply(App.Rotation(Z,phi-omega*buffer+360*k/n))
        cut.Placement=App.Placement(origin,rot).multiply(cut.Placement)
        tools.append(cut)
    result=shape.fuse(tuple(tools)) if add else shape.cut(tuple(tools))
    if result.isNull() or len(result.Solids)!=1 or not result.isValid():
        raise ValueError('Tek bir geçerli katı elde edilemedi. Diş boyunu veya yüksekliğini azaltın.')
    actual=(result.Volume-shape.Volume)*(1 if add else -1)
    if not math.isfinite(actual) or actual<=0 or abs(actual-expected)>max(1.e-6,.003*expected):
        raise ValueError('Diş hacmi doğrulanamadı. Komşu kesimleri, et kalınlığını ve boyu kontrol edin.')
    return result


def attach(feature,base,step,number):
    _match(base.Shape,step['wall'])
    result=base.Shape.copy() if step['mode']=='cosmetic' else _solid(base.Shape,step)
    feature.Shape=result
    label='İç' if step['wall']['inside'] else 'Dış'
    feature.Label=f"{number:02d} · {label} diş · P{step['pitch']:g} × {step['length']:g} mm"
    feature.addProperty('App::PropertyString','ThreadSpec','Eksen')
    feature.ThreadSpec=json.dumps(step,ensure_ascii=False)
    feature.addProperty('App::PropertyLink','ThreadBase','Eksen')
    feature.ThreadBase=base
    feature.addProperty('App::PropertyString','Note','Eksen')
    feature.Note='Static thread snapshot. Edit the feature in Eksen to regenerate the thread.'


def lines(obj):
    paths=[]
    while hasattr(obj,'ThreadSpec'):
        step=json.loads(obj.ThreadSpec)
        if step['mode']=='cosmetic':
            paths+=_cosmetic(step)
        obj=obj.ThreadBase
    return paths


def run(data):
    import parts
    m=parts.validate(data.get('model'))
    doc,obj=parts.build(m)
    try:
        return dict(walls=walls(obj.Shape))
    finally:
        App.closeDocument(doc.Name)
