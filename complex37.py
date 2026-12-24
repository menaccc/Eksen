"""Single-setup 3-axis drafts from a verified solid, independent of the feature tree."""
import math
import FreeCAD as App
import Part
import audit
import cam
import blank44
import autopreview36
import autocam36
import treeops

V = App.Vector
OPS = {'surface37': '3B yüzey finişi', 'rough37': 'Katmanlı kaba işleme',
       'contour37': 'Serbest dış kontur', 'pocket37': 'Serbest cep'}
NAMES = {'surface37':'3D SURFACE FINISH','rough37':'Z LEVEL ROUGHING',
         'contour37':'FREEFORM CONTOUR','pocket37':'FREEFORM POCKET'}
AXES = {'+z':(0,0,1), '-z':(0,0,-1), '+y':(0,1,0), '-y':(0,-1,0),
        '+x':(1,0,0), '-x':(-1,0,0)}


def placement(model, shape, side):
    """Only a machine frame is changed. Manual choices are expressed in CAD axes."""
    if not isinstance(side,str) or side not in ('auto', *AXES):
        raise ValueError('İşleme yönünü kontrol et.')
    if shape.isNull() or len(shape.Solids)!=1 or not shape.isValid() or not shape.Volume>0:
        raise ValueError('Takım yolu için tek bir geçerli katı gerekiyor.')
    n, u = None, None
    if side == 'auto':
        active=treeops.active(model)
        datum,entries=autocam36._directions(active)
        if entries:
            n=max(entries,key=lambda d:sum(d.dot(other)>.999999 for other in entries))
        elif datum:
            n=datum[0]
        elif active.get('base',{}).get('kind') in ('revolve','loft','sweep'):
            n=V(0,0,1)
        else:
            # A broad support without openings is often the base of a sculpted part.
            fit=autopreview36.placement(model,shape)
            if not fit['face']:return fit
            f=shape.Faces[fit['face']-1]
            if len(f.Wires)>1:return fit
            n=-V(*fit['axes'][2])
            u=V(*fit['axes'][0])
        n=n.normalize()
        if datum and abs(n.dot(datum[0]))>1-1e-8:u=datum[1]
    else:n=V(*AXES[side])
    if u is None or abs(u.dot(n))>.999999:
        u=V(1,0,0) if abs(n.x)<.98 else V(0,1,0)
    u=(u-n*n.dot(u)).normalize()
    rotation=App.Rotation(u,n.cross(u),n,'ZXY')
    body=shape.copy()
    body.Placement=App.Placement(V(),rotation.inverted()).multiply(shape.Placement)
    box=body.optimalBoundingBox(False,False)
    faces=[(f.Area,i) for i,f in enumerate(body.Faces,1)
           if isinstance(f.Surface,Part.Plane) and f.normalAt(0,0).z>1-1e-9
           and abs(f.CenterOfMass.z-box.ZMax)<1e-6]
    return autopreview36._result(max(faces,default=(0,0))[1],rotation,box)


def operations(shape):
    try:
        import prism37
        options=prism37.eligible(shape)
    except (ImportError,RuntimeError,ValueError,Part.OCCError):
        options=[]
    return [k for k in ('pocket37','contour37') if k in options]+['surface37','rough37']


def settings(raw):
    if not isinstance(raw,dict) or not isinstance(raw.get('op'),str) or raw['op'] not in OPS:
        raise ValueError('Geçerli bir katı işleme yöntemi seç.')
    c=dict(op=raw['op'],axis=raw.get('axis','x'))
    if c['axis'] not in ('x','y'):raise ValueError('Tarama yönü X veya Y olmalı.')
    for key,label,lo,hi,default in (
        ('tool','Takım çapı',.1,1000,6),('stepover','Yanal adım (%)',5,80,25),
        ('stepdown','Paso derinliği',.01,1000,2),('allowance','İşleme payı',0,100,0),
        ('tolerance','Yüzey toleransı',.02,.25,.05),('safe','Güvenli Z',.1,1000,5),
        ('feed','İlerleme',.01,100000,600),('plunge','Dalma',.01,100000,150),
        ('rpm','Devir',1,200000,10000)):
        c[key]=cam._number(raw,key,label,lo,hi,default)
    if not c['rpm'].is_integer():raise ValueError('Devir tam sayı olmalı.')
    if c['safe']<=c['allowance']+c['tolerance']+.01:
        raise ValueError('Güvenli Z değerini pay ve toleransın üzerine çıkar.')
    return c


def stock(shape):
    b=shape.optimalBoundingBox(False,False)
    if not all(.001<=t<=100000 for t in (b.XLength,b.YLength,b.ZLength)):
        raise ValueError('Geçersiz iş parçası boyutları.')
    if max(abs(b.ZMax),abs(b.Center.x),abs(b.Center.y))>1e-5:
        raise ValueError('İş parçası G54 sıfırına hizalanamadı.')
    return dict(type='rect',w=b.XLength,h=b.YLength,t=b.ZLength,r=0)


def _link(paths,c,s,blank=None):
    safe=cam._rounded(c['safe'])
    moves=[[0.,0.,safe,'rapid']]
    envelope=blank or s
    x0,y0=envelope.get('x',0),envelope.get('y',0)
    pad=c['tool']+c['allowance']+1
    top=envelope.get('top',0) if c['op']=='rough37' else 0
    passes=0
    def add(p,kind):
        if len(p)!=3 or not all(math.isfinite(x) for x in p):raise ValueError('Geçersiz takım konumu.')
        x,y,z=(cam._rounded(float(a)) for a in p)
        # An offset raw blank may extend well beyond the finished bounds.
        # Its lower allowance is retained for the reverse-side setup.
        if (abs(x-x0)>envelope['w']/2+pad or abs(y-y0)>envelope['h']/2+pad or
                z < -s['t']-1e-6 or z>safe):
            raise ValueError('Takım yolu işleme sınırlarının dışında.')
        if kind!='rapid' and z>=safe:raise ValueError('Güvenli Z değerini yükselt.')
        if [x,y,z]==moves[-1][:3]:return
        if len(moves)>=cam.MAX_MOVES:
            raise ValueError('50.000 hareket sınırı aşıldı. Adımı veya toleransı büyüt.')
        moves.append([x,y,z,kind])
    for line in paths:
        if len(line)<2:continue
        first=line[0]
        add((first[0],first[1],safe),'rapid')
        add(first,'plunge')
        for point in line[1:]:add(point,'cut')
        if moves[-1][3]!='cut':raise ValueError('Boş kesme hareketi bulundu.')
        add((*moves[-1][:2],safe),'rapid')
        passes+=1
    if not passes or min(p[2] for p in moves)>=top-1e-6:
        raise ValueError('Bu yönden talaş kaldırılacak bölge yok. Yönü veya işlemi değiştir.')
    return moves,passes


def _draft(c,s,moves,passes,blank=None):
    op=c['op']
    fmt=cam._fmt
    cutter='BALL END MILL' if op=='surface37' else 'CENTER CUT END MILL'
    lines=['%','(EKSEN - GENERIC METRIC PREVIEW - NOT MACHINE READY)',
           f"({NAMES[op]} - {fmt(c['tool'])} MM {cutter})",
           f"(PART BOUNDS {fmt(s['w'])} X {fmt(s['h'])} X {fmt(s['t'])} MM)",
           ('(G54 XY PART CENTER - Z0 FINISHED PART TOP - VERIFY OFFSETS)' if blank else
            '(G54 XY CENTER - Z0 TOP OF BOUNDS - VERIFY WORK AND TOOL OFFSETS)'),
           '(VERIFY APPROACH, FIXTURES, REACH, STOCK AND MACHINE TRAVEL)',
           '(TOOL TIP COORDINATES - ABSOLUTE - SINGLE SIDE ONLY - NO TABS)',
           f"(ALLOWANCE {fmt(c['allowance'])} MM - TOLERANCE {fmt(c['tolerance'])} MM)"]
    if blank:
        lines.extend(blank44.comments(blank))
        if blank['top']>0 and op!='rough37':lines.append('(FACE RAW TOP TO PART Z0 BEFORE THIS OPERATION)')
        if blank['t']-blank['top']>s['t']+1e-6:lines.append('(BOTTOM STOCK REMAINS - SECOND SETUP REQUIRED)')
    if op=='surface37':lines.append('(FINISH ONLY - PRE-ROUGH STOCK BEFORE FINISHING)')
    if op=='rough37':
        lines.append('(Z LEVEL - CHECK REMAINING STOCK BEFORE FINISHING)' if blank else
                     '(Z LEVEL - STOCK EQUAL TO PART BOUNDS - REMAINING STOCK EXPECTED)')
    if op in ('contour37','pocket37'):lines.append('(VERIFY WORKHOLDING AND DEPTH - NO BREAKTHROUGH ALLOWANCE)')
    lines+=['G21','G17','G90','G94','G40','G80','G54',f'G0 Z{fmt(moves[0][2])}','G0 X0 Y0',f"M3 S{int(c['rpm'])}"]
    length=seconds=0.
    for a,b in zip(moves,moves[1:]):
        x,y,z,kind=b
        if kind=='rapid':
            if z!=moves[0][2] or (z!=a[2] and [x,y]!=a[:2]):raise ValueError('Geçersiz hızlı hareket.')
            lines.append(f'G0 Z{fmt(z)}' if z!=a[2] else f'G0 X{fmt(x)} Y{fmt(y)}')
            rate=cam.RAPID_RATE
        elif kind=='plunge':
            rate=c['plunge']
            lines.append(f'G1 Z{fmt(z)} F{fmt(rate)}')
            length+=max(0,(blank['top'] if blank and op=='rough37' else 0)-z)
        else:
            # Slow down descending feeds, including near-vertical transitions.
            rate=min(c['feed'],c['plunge']) if z<a[2] else c['feed']
            lines.append(f'G1 X{fmt(x)} Y{fmt(y)} Z{fmt(z)} F{fmt(rate)}')
            length+=math.dist(a[:3],b[:3])
        seconds+=60*math.dist(a[:3],b[:3])/rate
    lines+=['M5','M30','%']
    return dict(moves=moves,gcode='\n'.join(lines)+'\n',length=round(length,4),
                seconds=round(seconds,4),passes=passes)


def checked(shape,raw,cfg,inspect=False,blank=None):
    c=settings(raw)
    s=stock(shape)
    blank=blank44.validate(blank,s)
    if blank and cam._rounded(c['safe'])<=blank['top']:
        raise ValueError('Güvenli Z, kütüğün üst yüzeyinden yüksek olmalı.')
    audit.profile(cfg)
    try:
        import verify37
        if c['op']=='surface37':import raster37 as engine
        elif c['op']=='rough37':import rough37 as engine
        else:import prism37 as engine
        result=engine.paths(shape,c,blank) if c['op']=='rough37' and blank else engine.paths(shape,c)
        moves,count=_link(result['lines'],c,s,blank)
        check=verify37.check(shape,c,moves)
    except (ImportError,OSError) as err:
        raise ValueError('Katı işleme için FreeCAD ortamındaki OpenCAMLib, NumPy ve Shapely bileşenlerini kontrol et.') from err
    plan=_draft(c,s,moves,count,blank)
    plan.update(warnings=result.get('warnings',[]),geometryCheck=check)
    if blank:
        plan['blank44']=blank
        if blank['top']>0 and c['op']!='rough37':
            plan['warnings'].append('Bu işlemden önce kütüğün üst payını bitmiş parçanın Z0 düzlemine kadar al.')
        if blank['t']-blank['top']>s['t']+1e-6:
            plan['warnings'].append('Kütüğün alt payı kalır. Alt yüz için ikinci bağlama gerekir.')
    if inspect:return audit.check(cfg,c,plan,blank or s)
    return cam.postprocess(plan,c,cfg,blank or s)
