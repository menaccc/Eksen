"""G54 travel, cutter and optional cylindrical holder checks on generated moves.

Holder input is a conservative envelope for all tools in a plan: the smallest
tip-to-holder distance and largest holder diameter. Stock is tested intact.
No approach outside the generated moves or machine kinematics are assumed.
"""
import controllers39
import library39

POSTS = {'generic':'Genel', 'grbl':'GRBL', 'linuxcnc':'LinuxCNC', 'mach3':'Mach3 Mill', 'edingcnc':'EdingCNC', 'iso':'Özel ISO', **library39.POSTS, **{k:v['label'] for k,v in controllers39.FAMILIES.items()}}
# ISO already owns format.extension. Controller-specific .mpf and .H names stay fixed.
CNC_OVERRIDE_POSTS = frozenset(('grbl','linuxcnc','mach3','haas_ngc','fanuc_iso','haas39','fanuc39'))

def profile(cfg):
    if cfg is None:return 'generic'
    if not isinstance(cfg,dict):raise ValueError('Tezgâh sınırları eksik.')
    value=cfg.get('post','generic')
    if not isinstance(value,str) or value not in POSTS:
        raise ValueError('Tezgâh ve bağlama bölümünden bir NC taslak biçimi seçin.')
    if 'extension43' in cfg and (value not in CNC_OVERRIDE_POSTS or cfg['extension43'] != 'cnc'):
        raise ValueError('Dosya uzantısı seçilen NC biçimiyle uyuşmuyor. Özel ISO için kendi uzantı ayarını kullan.')
    if value=='iso':
        from posts38 import settings
        settings(cfg.get('format'))
    elif 'format' in cfg:
        raise ValueError('Özel biçim yalnızca Özel ISO seçeneğiyle kullanılabilir.')
    controllers39.check_options(value,cfg)
    library39.model(cfg)
    return value

def _holder(cfg):
    if 'holder' not in cfg and profile(cfg)=='generic':return None
    spec=cfg.get('holder')
    if not isinstance(spec,dict):
        raise ValueError('Tezgâh ve bağlama bölümünde tutucu çapını ve takım çıkıntısını girin.')
    for key in ('diameter','stickout'):
        value=spec.get(key)
        if type(value) not in (int,float) or not 0 < value <= 10000:
            raise ValueError('Tutucu çapı ve takım çıkıntısı 0’dan büyük, en çok 10000 mm olmalı.')
    return spec

def _number(v):
    if type(v) not in (int,float) or not -1e7<=v<=1e7:
        raise ValueError('Tezgâh sınırları sayısal olmalı.')
    return float(v)

def machine_limits(cfg):
    """One numeric contract for stored machines, CAM checks and exports."""
    if not isinstance(cfg,dict):raise ValueError('Tezgâh sınırları eksik.')
    required=('xmin','xmax','ymin','ymax','zmin','zmax','rpm','feed','gap')
    limits={k:_number(cfg.get(k)) for k in required}
    if limits['rpm']<=0 or limits['feed']<=0 or limits['gap']<0:
        raise ValueError('İzin verilen devir, ilerleme ve boşluğu kontrol edin.')
    for d in 'xyz':
        if limits[d+'min']>=limits[d+'max']:
            raise ValueError(d.upper()+' alt sınırı üst sınırdan küçük olmalı.')
    # Omission keeps old projects compatible. Invalid supplied limits must
    # never disable a check, even when loading from a saved project.
    for key in ('minRpm','maxTool','plungeMax'):
        if key in cfg:limits[key]=_number(cfg[key])
    if not 0<=limits.get('minRpm',0)<=limits['rpm']:
        raise ValueError('En düşük devir 0 ile en yüksek devir arasında olmalı.')
    if not 0<limits.get('maxTool',10000)<=10000:
        raise ValueError('Takım çapı sınırı 0’dan büyük, en çok 10000 mm olmalı.')
    if not 0<limits.get('plungeMax',limits['feed'])<=limits['feed']:
        raise ValueError('Dalma sınırı 0’dan büyük olmalı ve ilerleme sınırını aşmamalı.')
    if 'catalogId' in cfg or cfg.get('post')=='edingcnc':library39.validate_limits(cfg,limits)
    return limits

def _value(v):
    # Avoid rounding away a small limit violation in the displayed values.
    return (str(int(v)) if v==int(v) else str(v)).replace('.',',')

def _touch(x,y,u,v,b,r):
    # Exact closest distance over the intervals between crossings of the four
    # support lines. Squared distance is quadratic on each of these intervals.
    lo,hi,bot,top=b['xmin'],b['xmax'],b['ymin'],b['ymax']
    if max(x,u)+r<lo or min(x,u)-r>hi or max(y,v)+r<bot or min(y,v)-r>top:return False
    dx,dy=u-x,v-y
    ts=[0.,1.]
    for a,d,m,M in ((x,dx,lo,hi),(y,dy,bot,top)):
        if d:ts.extend(t for t in ((m-a)/d,(M-a)/d) if 0<t<1)
    ts.sort()
    for p,q in zip(ts,ts[1:]):
        mid=(p+q)/2
        c,h=0.,0.
        for a,d,m,M in ((x,dx,lo,hi),(y,dy,bot,top)):
            t=a+d*mid
            if t<m or t>M:
                c+=d*(a-(m if t<m else M))
                h+=d*d
        t=max(p,min(q,-c/h)) if h else mid
        X,Y=x+dx*t,y+dy*t
        if max(lo-X,X-hi,0)**2+max(bot-Y,Y-top,0)**2<=r*r+1e-10:return True
    return False

def _first_hit(moves, bar, radius, clearance, lift=0):
    # CAM moves are horizontal or vertical. Restrict any sloped span to the
    # portion at or below the top of this fixture before the planar test.
    z=bar['z']+clearance-lift
    for j,(a,b) in enumerate(zip(moves,moves[1:]),1):
        if min(a[2],b[2])>z+1e-9:continue
        x,y,u,v=a[0],a[1],b[0],b[1]
        if max(a[2],b[2])>z+1e-9:
            t=max(0,min(1,(z-a[2])/(b[2]-a[2])))
            hit=(x+t*(u-x),y+t*(v-y))
            if a[2]>z:x,y=hit
            else:u,v=hit
        if _touch(x,y,u,v,bar,radius+clearance):return j
    return None

def _fixture_hit(moves,bar,radius,gap,lift=0):
    """Do not infer a straight-line rapid from a list of endpoint coordinates."""
    linear=_first_hit(moves,bar,radius,gap,lift)
    swept=library39.rapid_hit(moves,bar,radius,gap,lift)
    if swept is not None and (linear is None or swept<linear):
        return swept,True
    return linear,False

def check(cfg,setup,plan,stock=None):
    if not isinstance(cfg,dict):raise ValueError('Tezgâh sınırları eksik.')
    post=profile(cfg)
    holder=_holder(cfg)
    axis=machine_limits(cfg)
    bars=cfg.get('bars',[])
    if not isinstance(bars,list) or len(bars)>8 or any(not isinstance(b,dict) for b in bars):
        raise ValueError('En fazla sekiz bağlama bölgesi kullanılabilir.')
    bars=[{k:_number(b.get(k)) for k in ('xmin','xmax','ymin','ymax','z')} for b in bars]
    for item in bars:
        if any(item[d+'min']>=item[d+'max'] for d in 'xy'):
            raise ValueError('Alt sınır üst sınırdan küçük olmalı.')
    moves=plan['moves']
    limits=[]
    issues=[]
    for j,d in enumerate('xyz'):
        a,b=min(p[j] for p in moves),max(p[j] for p in moves)
        limits.append([a,b])
        lo,hi=axis[d+'min'],axis[d+'max']
        if a<lo or b>hi:
            issues.append(f'{d.upper()} hareket sınırı aşıldı. Yol {_value(a)} … {_value(b)} mm, izin verilen {_value(lo)} … {_value(hi)} mm.')
    rpm=setup.get('rpm',10000)
    if rpm>axis['rpm']:
        issues.append(f"Devir sınırı aşıldı. {_value(rpm)} > {_value(axis['rpm'])} d/dk.")
    if rpm<axis.get('minRpm',0):
        issues.append(f"Devir çok düşük. {_value(rpm)} < {_value(axis['minRpm'])} d/dk.")
    # Both planners emit six decimal feed words. Check the requested value
    # as well as any upward rounding in the draft. Downhill 3D cuts use at
    # most the plunge rate. Drills, spots and countersinks use no XY feed.
    plunge=setup.get('plunge',150)
    plunge=max(plunge,round(plunge,6))
    feed=plunge
    if setup['op'] not in ('spot','drill','sink'):
        cut=setup.get('feed',600)
        feed=max(feed,cut,round(cut,6))
    if feed>axis['feed']:
        issues.append(f"İlerleme sınırı aşıldı. {_value(feed)} > {_value(axis['feed'])} mm/dk.")
    if 'plungeMax' in axis and plunge>axis['plungeMax']:
        issues.append(f"Dalma sınırı aşıldı. {_value(plunge)} > {_value(axis['plungeMax'])} mm/dk.")
    tool=setup.get('tool',6)
    if 'maxTool' in axis and tool>axis['maxTool']:
        issues.append(f"Takım çapı sınırı aşıldı. Ø{_value(tool)} > Ø{_value(axis['maxTool'])} mm.")
    radius=tool/2
    gap=axis['gap']
    # The raw blank is already validated against the finished envelope. Use
    # its original top for all holder checks, including later operations.
    top=stock['top'] if stock and 'top' in stock else (setup.get('skin',.5) if setup['op']=='face' else 0.)
    if moves[0][2]<=top+gap:
        issues.append(f'Güvenli Z ({_value(moves[0][2])} mm), üst stok ve ek boşluk toplamını ({_value(top+gap)} mm) aşmalı.')
    hits=[]
    holder_hits=[]
    for i,bar in enumerate(bars,1):
        j,uncertain=_fixture_hit(moves,bar,radius,gap)
        if j is not None:
            hits.append([i,j])
            if uncertain:
                issues.append(f'Bağlama {i} · {j}. hızlı hareketin olası XY alanında. Güvenli Z değerini ve bağlamayı kontrol et.')
            else:
                issues.append(f'Bağlama {i} · {j}. harekette takım veya boşluk sınırı kesişiyor.')
        if holder:
            j,uncertain=_fixture_hit(moves,bar,holder['diameter']/2,gap,holder['stickout'])
            if j is not None:
                holder_hits.append([i,j])
                if uncertain:
                    issues.append(f'Bağlama {i} · {j}. hızlı harekette tutucunun olası XY alanında. Çıkıntıyı ve bağlamayı kontrol et.')
                else:
                    issues.append(f'Bağlama {i} · {j}. harekette tutucu çakışıyor. Çıkıntıyı ve bağlama yerini kontrol edin.')
    if holder:
        if not stock or stock.get('type') not in ('rect','disc'):
            raise ValueError('Tutucu denetimi için stok geometrisi gerekli.')
        a,b=stock['w']/2,stock.get('h',stock['w'])/2
        r=holder['diameter']/2
        if stock['type']=='disc':
            r+=a
            a=b=0.
        x,y=stock.get('x',0),stock.get('y',0)
        box=dict(xmin=x-a,xmax=x+a,ymin=y-b,ymax=y+b,z=top)
        j,uncertain=_fixture_hit(moves,box,r,gap,holder['stickout'])
        if j is not None:
            holder_hits.append([0,j])
            issues.append(f'Stok · {j}. harekette tutucu stok sınırına giriyor. Takım çıkıntısını ve derinliği kontrol edin.')
    return dict(issues=issues,limits=limits,hits=hits,holderHits=holder_hits,post=post)

def enforce(cfg,setup,plan,stock=None):
    if cfg is None:return
    report=check(cfg,setup,plan,stock)
    if report['issues']:raise ValueError(' '.join(report['issues'][:2]))
