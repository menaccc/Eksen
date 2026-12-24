"""Native Sketcher dimensions for closed linear and circular profiles.

Row indices enumerate each edge and circle, outer contour then holes.
A point is the start of its edge or the centre of its circle. The cyclic
coincidences are part of the contour, never deletable user rows.
"""
import math
import FreeCAD as App
import Part
import Sketcher
import profiles
import profiletools

LIMIT = 64
MAX_ROWS = 200
# L = line, C = circle, P = vertex or circle centre, E = either geometry.
TYPES = {
    'Horizontal':'L', 'Vertical':'L', 'Distance':'L', 'Angle':'L',
    'Radius':'C', 'Diameter':'C', 'X':'P', 'Y':'P',
    'Parallel':'LL', 'Perpendicular':'LL', 'Angle2':'LL', 'Equal':'LL',
    'Collinear':'LL', 'EqualRadius':'CC', 'Concentric':'CC',
    'Tangent':'LC', 'PointOnLine':'PL', 'Midpoint':'PPP',
    'AlignX':'PP', 'AlignY':'PP', 'DX':'PP', 'DY':'PP', 'Length':'PP',
    'SymX':'PP', 'SymY':'PP', 'SymOrigin':'PP', 'SymLine':'PPL',
    'Intersection':'PLL',
}
DIMS = {'Distance','Angle','Angle2','Radius','Diameter','X','Y','DX','DY','Length'}


def _layout(spec):
    contours = [spec['profile'], *spec.get('innerProfiles', [])]
    kinds = []
    for p in contours:
        if p['type'] == 'circle':
            kinds.append('C')
        elif (p['type']=='polygon' and not spec.get('open') and
              not any(p.get(k) for k in ('r','radii','bulges'))):
            kinds.extend('L' for pt in p['points'])
        else:
            raise ValueError('İlişkiler düz kenarlı kapalı çokgen ve dairelere uygulanır.')
    if len(kinds)>LIMIT:
        raise ValueError('Bu araçta en fazla 64 çizgi ve daire kullanılabilir.')
    return contours, kinds


def validate(rows, spec):
    _, kinds = _layout(spec)
    if not isinstance(rows,list) or len(rows)>MAX_ROWS:
        raise ValueError('En fazla 200 ilişki veya ölçü tanımlanabilir.')
    out=[]
    for i,r in enumerate(rows,1):
        if not isinstance(r,dict) or not isinstance(r.get('t'),str) or r['t'] not in TYPES:
            raise ValueError(f'{i}. ilişki türü geçersiz.')
        t=r['t']
        v=dict(t=t)
        for key,kind in zip(('a','b','c'),TYPES[t]):
            j=r.get(key)
            if (type(j) is not int or not 0<=j<len(kinds) or
                (kind!='P' and kind!=kinds[j]) or v.get('a')==j or v.get('b')==j):
                raise ValueError(f'{i}. ilişki için uygun öğeleri seçin.')
            v[key]=j
        if t in DIMS:
            lo,hi=(-4000.,4000.)
            if t in ('Distance','Radius','Diameter','Length'):lo,hi=.001,6000.
            if t in ('Angle','Angle2'):lo,hi=-360.,360.
            if type(r.get('ref',False)) is not bool:
                raise ValueError('Referans ölçüsü seçimi geçersiz.')
            if r.get('ref'):v['ref']=True
            n=r.get('v')
            if type(n) not in (float,int) or not lo<=n<=hi:
                raise ValueError(f'{i}. ölçü için {lo:g} ile {hi:g} arasında değer girin.')
            v['v']=round(n,9)
        out.append(v)
    return out


def _native(row, kinds):
    a,b,t,v=row['a'],row.get('b'),row['t'],row.get('v')
    pa=(a,3 if kinds[a]=='C' else 1)
    pb=(b,3 if b is not None and kinds[b]=='C' else 1)
    c=Sketcher.Constraint
    if t in ('Horizontal','Vertical'):return [c(t,a)]
    if t in ('Distance','Radius','Diameter'):return [c(t,a,float(v))]
    if t=='Angle':return [c(t,a,math.radians(v))]
    if t=='Angle2':return [c('Angle',a,b,math.radians(v))]
    if t in ('X','Y'):return [c('Distance'+t,*pa,float(v))]
    if t in ('DX','DY','Length'):
        return [c('Distance'+(t[-1] if t!='Length' else ''),*pa,*pb,float(v))]
    if t in ('AlignX','AlignY'):
        return [c('Horizontal' if t=='AlignX' else 'Vertical',*pa,*pb)]
    if t=='EqualRadius':return [c('Equal',a,b)]
    if t=='Concentric':return [c('Coincident',*pa,*pb)]
    if t=='PointOnLine':return [c('PointOnObject',*pa,b)]
    if t=='Intersection':return [c('PointOnObject',*pa,j) for j in (b,row['c'])]
    if t=='SymLine':return [c('Symmetric',*pa,*pb,row['c'])]
    if t=='Collinear':return [c('Parallel',a,b),c('PointOnObject',*pa,b)]
    if t=='Midpoint':
        j=row['c']
        return [c('Symmetric',*pa,*pb,j,3 if kinds[j]=='C' else 1)]
    if t=='SymOrigin':return [c('Symmetric',*pa,*pb,-1,1)]
    if t in ('SymX','SymY'):return [c('Symmetric',*pa,*pb,-1 if t=='SymX' else -2)]
    return [c(t,a,b)]


def _measured(row,geo):
    """addConstraint solves immediately, even before a setDriving(False).
    Seed a reference from solved geometry so it cannot move that geometry.
    """
    def point(g):
        return g.Center if isinstance(g,Part.Circle) else g.StartPoint
    def angle(g):
        d=g.EndPoint-g.StartPoint
        return math.degrees(math.atan2(d.y,d.x))
    t=row['t']
    a=geo[row['a']]
    if t=='Radius':return a.Radius
    if t=='Diameter':return a.Radius*2
    if t=='Distance':return (a.EndPoint-a.StartPoint).Length
    if t=='X':return point(a).x
    if t=='Y':return point(a).y
    if t=='Angle':return angle(a)
    b=geo[row['b']]
    if t=='Angle2':return (angle(b)-angle(a)+180)%360-180
    diff=point(b)-point(a)
    return dict(DX=diff.x,DY=diff.y,Length=diff.Length)[t]


def _check(sketch, owners):
    status=sketch.solve()
    for field,message in [('ConflictingConstraints','Çakışan ilişkiler'),
                          ('MalformedConstraints','Geçersiz ilişkiler'),
                          ('RedundantConstraints','Fazladan ilişkiler'),
                          ('PartiallyRedundantConstraints','Kısmen yinelenen ilişkiler')]:
        refs=getattr(sketch,field,[])
        if refs:
            bad=sorted({owners[i-1] for i in refs if 0<i<=len(owners) and owners[i-1]})
            label=', '.join(str(i) for i in bad)
            raise ValueError(message+(' ('+label+')' if label else '')+'. Son ilişkiyi veya ölçüyü kontrol edin.')
    if status!=0:
        raise ValueError('Eskiz çözülemedi. Fazladan veya uyumsuz bir ilişki olabilir.')


def _solve(sketch,spec,action='solve',target=None):
    contours, kinds=_layout(spec)
    rows=validate(spec.get('relations',[]),spec)
    geo=[]
    joins=[]
    for p in contours:
        if p['type']=='circle':
            geo.append(Part.Circle(App.Vector(p['x'],p['y'],0),App.Vector(0,0,1),p['r']))
        else:
            k=len(geo)
            pts=[App.Vector(x,y,0) for x,y in p['points']]
            for i,pt in enumerate(pts):
                j=(i+1)%len(pts)
                geo.append(Part.LineSegment(pt,pts[j]))
                joins.append(Sketcher.Constraint('Coincident',k+i,2,k+j,1))
    sketch.addGeometry(geo,False)
    owners=[0]*len(joins)
    refs=[]
    for i,row in enumerate(rows,1):
        native=_native(row,kinds)
        if row['t']=='Collinear' and any({row['a'],row['b']}=={c.First,c.Second} for c in joins if c.Type=='Coincident'):
            native=native[:1]
        if row.get('ref'):
            refs.append((row,i))
        else:
            joins.extend(native)
            owners.extend([i]*len(native))
    if joins:sketch.addConstraint(joins)
    _check(sketch,owners)
    def attempt(r):
        if len(rows)>=MAX_ROWS:return
        dof=sketch.DoF
        if dof<=0:return
        index=sketch.addConstraint(_native(r,kinds)[0])
        try:
            _check(sketch,owners+[len(rows)+1])
            if dof==sketch.DoF:raise ValueError()
        except ValueError:
            sketch.delConstraint(index)
            _check(sketch,owners)
            return
        rows.append(r)
        owners.append(len(rows))
    if action=='auto':
        for i,g in enumerate(sketch.Geometry):
            if kinds[i]=='L':
                d=g.EndPoint-g.StartPoint
                if abs(d.y)<1.e-7:attempt(dict(t='Horizontal',a=i))
                elif abs(d.x)<1.e-7:attempt(dict(t='Vertical',a=i))
    if action in ('fully','fix','pin'):
        target_ids=set(range(len(kinds)))
        if action!='fully':
            if type(target) is not int or not 0<=target<len(kinds):
                raise ValueError('Sabitlemek için bir öğe seçin.')
            target_ids={target}
            if action=='fix' and kinds[target]=='L':
                start=0
                for p in contours:
                    n=1 if p['type']=='circle' else len(p['points'])
                    if start<=target<start+n:
                        target_ids.add(start+(target-start+1)%n)
                        break
                    start+=n
        for i,g in enumerate(sketch.Geometry):
            if i not in target_ids:continue
            if sketch.DoF==0:break
            if kinds[i]=='C':
                if action!='pin':attempt(dict(t='Radius',a=i,v=g.Radius))
                point=g.Center
            else:point=g.StartPoint
            for t,v in [('X',point.x),('Y',point.y)]:
                if len(rows)>=MAX_ROWS and sketch.DoF:raise ValueError('200 ilişki sınırı aşıldı.')
                attempt(dict(t=t,a=i,v=v))
        if action=='fully' and sketch.DoF!=0:raise ValueError('Otomatik tanım tamamlanamadı. Ek ölçüler girin.')
    for row,i in refs:
        row['v']=_measured(row,sketch.Geometry)
        c=_native(row,kinds)[0]
        index=sketch.addConstraint(c)
        sketch.setDriving(index,False)
        owners.append(i)
        row['refIndex']=index
    _check(sketch,owners)
    for row,_ in refs:
        val=sketch.Constraints[row.pop('refIndex')].Value
        row['v']=math.degrees(val) if row['t'] in ('Angle','Angle2') else val
    solved=[]
    geometry=sketch.Geometry
    for row in rows:
        if row['t']=='Intersection':
            g,h=(geometry[row[k]] for k in ('b','c'))
            u,v=g.EndPoint-g.StartPoint,h.EndPoint-h.StartPoint
            if abs(u.x*v.y-u.y*v.x)<=1e-8*u.Length*v.Length:
                raise ValueError('Kesişim için paralel olmayan iki doğru seçin.')
    i=0
    drift=0.
    for p in contours:
        if p['type']=='circle':
            g=geometry[i]
            drift=max(drift,abs(g.Radius-p['r']),abs(g.Center.x-p['x']),abs(g.Center.y-p['y']))
            solved.append(dict(type='circle',x=g.Center.x,y=g.Center.y,r=g.Radius))
            i+=1
        else:
            pts=[]
            for x,y in p['points']:
                a=geometry[i].StartPoint
                drift=max(drift,abs(x-a.x),abs(y-a.y))
                pts.append([a.x,a.y])
                i+=1
            solved.append(dict(type='polygon',points=pts))
    return solved,validate(rows,spec),drift


def draw(sketch,spec):
    """Populate the actual document, including native constraints in FCStd."""
    _,_,drift=_solve(sketch,spec)
    if drift>2.e-5:
        raise ValueError('Ölçülerle profil uyuşmuyor. Çizim → İlişkiler üzerinden eskizi çözün.')


def run(data):
    action=data.get('action','solve')
    if action not in ('solve','auto','fully','fix','pin'):
        raise ValueError('Geçersiz çözüm yöntemi.')
    raw=data.get('spec')
    if not isinstance(raw,dict) or raw.get('kind') not in ('extrude','revolve'):
        raise ValueError('Ekstrüzyon veya döndürme eskizi seçin.')
    spec=profiles.validate(raw)
    # Rows are validated before any geometry indices reach Sketcher.
    spec['relations']=validate(raw.get('relations',[]),spec)
    doc=App.newDocument('EksenSolve')
    try:
        sketch=doc.addObject('Sketcher::SketchObject','Profile')
        loops,rows,_=_solve(sketch,spec,action,data.get('target'))
        out=dict(spec,profile=loops[0],relations=rows)
        if len(loops)>1:out['innerProfiles']=loops[1:]
        clean=profiles.validate(out)
        doc.recompute()
        profiletools.check_loops(sketch,len(loops),face_sketch=bool((spec.get('plane') or {}).get('id')))
        return dict(profile=clean['profile'],innerProfiles=clean.get('innerProfiles',[]),
                    relations=rows,dof=sketch.DoF)
    except ValueError:
        raise
    except Exception as e:
        raise ValueError('Çözüm geçerli bir kapalı profil vermedi. Ölçüleri kontrol edin.') from e
    finally:
        App.closeDocument(doc.Name)
