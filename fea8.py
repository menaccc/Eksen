"""One-plane Euler–Bernoulli FE studies for straight Eksen sections.

N, mm, s. Each node has displacement in the selected downward direction
and its slope. Section axes are local to the profile, including its twist.
The solver uses a banded Cholesky factor and consistent transverse inertia.
There is deliberately no inferred strength, safety verdict or contact model.
"""
from math import dist, pi, sqrt, isfinite, sin, cos, fsum, ceil
import parts, treeops


def number(value, name, low, high):
    if type(value) not in (int,float) or not low<=value<=high:
        raise ValueError(f'{name} için {low:g} ile {high:g} arasında bir değer girin.')
    return float(value)


def section(model, axis):
    p=treeops.active(parts.validate(model))
    if any(p.get(k) for k in ('operations','features','finishing')):
        raise ValueError('Kesit boyunca delik, cep veya ek işlem var. İşlenmemiş bir profil seçin.')
    if 'member' in p:
        m=p['member']
        length=dist(m['start'],m['end'])
        kind=m['type']
        if kind=='L':
            raise ValueError('L profilde iki eksenli eğilme gerekir. Simetrik kesit seçin.')
        w,h=(m['d'],m['d']) if 'd' in m else (m['w'],m['h'])
        t=m.get('t',0)
        axisName='A → B'
    elif 'stock' in p and p['stock']['type']=='rect' and not p['stock']['r']:
        stock=p['stock']
        length,w=sorted([stock['w'],stock['h']],reverse=True)
        h,t=stock['t'],0
        kind='rect'
        axisName='X' if stock['w']>=stock['h'] else 'Y'
    elif 'stock' in p and p['stock']['type']=='disc':
        length=p['stock']['t']
        w=h=p['stock']['w']
        t=0
        kind='round'
        axisName='Z'
    else:
        raise ValueError('Düz profil veya köşeleri yuvarlatılmamış, sabit kesitli bir parça seçin.')
    if length<1:
        raise ValueError('Kiriş boyu en az 1 mm olmalı.')
    b,d=(w,h) if axis=='h' else (h,w)
    c=d/2
    if kind in ('round','roundTube'):
        inner=b-2*t if t else 0
        area=pi/4*(b**2-inner**2)
        inertia=pi/64*(b**4-inner**4)
    elif kind=='U':
        # Subtract the off-centre void and shift to the actual centroid.
        inner=(w-2*t)*(h-t)
        area=w*h-inner
        y=-inner*(t/2)/area
        if axis=='h':
            c=h/2+abs(y)
            inertia=(w*h**3-(w-2*t)*(h-t)**3)/12-inner*(t/2)**2-area*y*y
        else:
            inertia=(h*w**3-(h-t)*(w-2*t)**3)/12
    else:
        a,i=b*d,b*d**3/12
        if t:
            a-=(b-2*t)*(d-2*t)
            i-=(b-2*t)*(d-2*t)**3/12
        area,inertia=a,i
    return dict(kind=kind,axisName=axisName,length=length,width=b,depth=d,area=area,inertia=inertia,c=c,t=t)


def validate(raw):
    if not isinstance(raw,dict):
        raise ValueError('Etüt eksik.')
    out={}
    for k,choices in [('support',('cantilever','simple','prop','fixed')),('axis',('h','w'))]:
        value=raw.get(k,choices[0])
        if value not in choices:raise ValueError('Mesnet veya yön seçimi geçersiz.')
        out[k]=value
    n=raw.get('n',24)
    if type(n)!=int or not 4<=n<=80:
        raise ValueError('Ana eleman sayısı 4–80 arasında bir tam sayı olmalı.')
    out['n']=n
    for k,name,default,lo,hi in [
        ('E','Elastisite modülü',210000,.01,2e6),('rho','Yoğunluk',7850,.01,1e6),
        ('fy','Akma dayanımı',0,0,1e6),('g','Enine ivme',0,-1e4,1e4)]:
        out[k]=number(raw.get(k,default),name,lo,hi)
    loads=raw.get('loads',[])
    if not isinstance(loads,list) or len(loads)>16:
        raise ValueError('En çok 16 yük veya yay tanımlanabilir.')
    rows=[]
    for l in loads:
        if not isinstance(l,dict) or l.get('kind') not in ('force','moment','spring','line','pressure','mesh'):
            raise ValueError('Yük türünü seçin.')
        kind=l['kind']
        x=round(number(l.get('x'),'Konum (%)',0,100),6)
        s=dict(kind=kind,x=x)
        if kind!='mesh':
            value=number(l.get('value'),'Yük',-1e9,1e9)
            if kind=='spring' and value<=0:raise ValueError('Yay katsayısı pozitif olmalı.')
            s['value']=value
        if kind in ('line','pressure'):
            end=round(number(l.get('end'),'Bitiş (%)',0,100),6)
            if end<=x:raise ValueError('Yayılı yükün bitiş konumu başlangıcı geçmeli.')
            s['end']=end
        rows.append(s)
    out['loads']=rows
    return out


def mesh(study):
    n=study['n']
    pts={0.,100.}
    for item in study['loads']:pts.update((item['x'],item.get('end',100.)))
    if 'harmonic' in study:pts.add(round(study['harmonic']['x'],6))
    nodes=sorted(pts)
    if any(b-a<.05-1e-9 for a,b in zip(nodes,nodes[1:])):
        raise ValueError('Yük ve ağ noktaları arasında en az %0,05 aralık bırakın.')
    # Insert exact load coordinates. Drop nearly coinciding background nodes.
    for i in range(1,n):
        p=100*i/n
        if all(abs(p-x)>.1*100/n for x in nodes):pts.add(p)
    return sorted(pts)


def dot(a,b):return fsum(u*v for u,v in zip(a,b))


def band(n):return [[0.]*4 for _ in range(n)]


def accumulate(mat,i,element):
    # Lower triangle with diagonal at index 0. Adjacent nodes couple at
    # most four variables and the factorization retains this bandwidth.
    for a,row in enumerate(element):
        for b in range(a+1):mat[i+a][a-b]+=row[b]


def product(mat,x):
    y=[0.]*len(x)
    for i,row in enumerate(mat):
        y[i]+=row[0]*x[i]
        for j in range(1,min(i,3)+1):
            y[i]+=row[j]*x[i-j]
            y[i-j]+=row[j]*x[i]
    return y


def factor(mat,fixed):
    L=band(len(mat))
    for i,row in enumerate(mat):
        if i in fixed:
            L[i][0]=1.
            continue
        for j in range(max(i-3,0),i):
            if j in fixed:continue
            a=row[i-j]
            for k in range(max(0,i-3),j):
                a-=L[i][i-k]*L[j][j-k]
            L[i][i-j]=a/L[j][0]
        a=row[0]-dot(L[i][1:],L[i][1:])
        if a<=row[0]*1e-13:
            raise ValueError('Ağ veya yay katsayısı sayısal çözüm için uygun değil.')
        L[i][0]=sqrt(a)
    def solve(f):
        y=list(f)
        for i,row in enumerate(L):
            if i in fixed:y[i]=0.
            else:
                for j in range(1,min(i,3)+1):y[i]-=row[j]*y[i-j]
                y[i]/=row[0]
        for i in range(len(y)-1,-1,-1):
            for j in range(i+1,min(i+4,len(y))):y[i]-=L[j][j-i]*y[j]
            y[i]/=L[i][0]
        return y
    return solve


def eigen(solve,mat,fixed,count):
    """Smallest positive generalized eigenpairs K v = lambda M v.
    Inverse iteration with M-orthogonal deflation. Clamp constrained DOFs
    before forming the initial mass product or residual.
    """
    modes=[]
    n=len(mat)
    for mode in range(count):
        u=[sin(.713*i+.28*mode)+cos((mode+1.3)*i/n*pi) if i not in fixed else 0. for i in range(n)]
        prev=None
        for it in range(120):
            y=solve(product(mat,u))
            for _,basis,mass_basis in modes:
                alpha=dot(y,mass_basis)
                y=[a-alpha*b for a,b in zip(y,basis)]
            my=product(mat,y)
            size=dot(y,my)
            if size<=0:break
            scale=sqrt(size)
            y=[v/scale for v in y]
            if prev and abs(scale-prev)<1e-10*scale and abs(1.-dot(u,my)/scale)<1e-12:
                modes.append((1/scale,y,[s/scale for s in my]))
                break
            u,prev=y,scale
        if len(modes)<=mode:
            raise ValueError('Özdeğer yakınsamadı. Ağı veya yay katsayısını değiştirin.')
    return modes


def local(l,EI,m,q):
    l2=l*l
    def lower(rows,scale):return [[v*scale for v in r] for r in rows]
    K=lower([[12],[6*l,4*l2],[-12,-6*l,12],[6*l,2*l2,-6*l,4*l2]],EI/l**3)
    M=lower([[156],[22*l,4*l2],[54,13*l,156],[-13*l,-3*l2,-22*l,4*l2]],m*l/420)
    G=lower([[36],[3*l,4*l2],[-36,-3*l,36],[3*l,-l2,-3*l,4*l2]],1/(30*l))
    f=[q*l/2,q*l2/12,q*l/2,-q*l2/12]
    return K,M,G,f


def extrema(length,F,H,q,slopeEI):
    """Split at moment roots so each interval has monotone rotation.
    Include zero-slope stations for exact static deflection maxima even
    when asymmetric loading moves the peak off the plotting grid.
    """
    def slope(x):return slopeEI+x*(-H+x*(F/2+x*q/6))
    cuts=[0.,length]
    if q:
        disc=F*F+2*q*H
        if disc>0:
            a=-F-(1 if F>=0 else -1)*sqrt(disc)
            cuts.extend(x for x in (a/q,-2*H/a) if 0<x<length)
    elif F and 0<H/F<length:cuts.append(H/F)
    cuts.sort()
    for a,b in zip(cuts,cuts[1:]):
        sign=slope(a)
        if sign*slope(b)>=0:continue
        for _ in range(50):
            mid=(a+b)/2
            if sign*slope(mid)>0:a=mid
            else:b=mid
        if 1e-9*length<mid<length*(1-1e-9):yield mid


def run(data):
    if not isinstance(data,dict):raise ValueError('Etüt eksik.')
    study=validate(data.get('study'))
    sec=section(data.get('model'),study['axis'])
    L,A,I=sec['length'],sec['area'],sec['inertia']
    EI=study['E']*I
    if EI<=0:raise ValueError('Kesit atalet momenti pozitif olmalı.')
    extra={}
    cfg=data.get('study')
    if cfg.get('harmonic') is not None:
        study['harmonic']=group(cfg['harmonic'],[('x','Konum',50,0,100)])
    pos=mesh(study)
    xs=[t*L/100 for t in pos]
    n=2*len(pos)
    support=study['support']
    fixed={'cantilever':{0,1},'simple':{0,n-2},'fixed':{0,1,n-2,n-1},'prop':{0,1,n-2}}[support]
    k,m,g=band(n),band(n),band(n)
    rhs=[0.]*n
    density=study['rho']*A*1e-9   # kg/mm
    Q=[density*study['g']]*(len(pos)-1)
    springs=[]
    for load in study['loads']:
        kind=load['kind']
        i=pos.index(load['x'])
        v=load.get('value',0.)
        if kind=='force':rhs[2*i]+=v
        elif kind=='moment':rhs[2*i+1]+=v*1000
        elif kind=='spring':
            springs.append((2*i,v))
            k[2*i][0]+=v
        elif kind in ('pressure','line'):
            if kind=='pressure':
                if sec['kind'] not in ('rect','rectTube'):
                    raise ValueError('Basınç için düz bir dikdörtgen kesit yüzü seçin.')
                v*=sec['width']
            for j in range(i,pos.index(load['end'])):Q[j]+=v
    elements=[]
    for i,q in enumerate(Q):
        length=xs[i+1]-xs[i]
        K,M,G,f=local(length,EI,density*.001,q)
        for matrix,element in ((k,K),(m,M),(g,G)):accumulate(matrix,2*i,element)
        for j,v in enumerate(f):rhs[2*i+j]+=v
        elements.append((length,K,f,q))
    solve=factor(k,fixed)
    u=solve(rhs)
    residual=[a-b for a,b in zip(product(k,u),rhs)]
    reactions=[]
    for j,label in [(0,'A'),(n-2,'B')]:
        if j in fixed:
            reactions.append(dict(label=label,x=xs[j//2],force=residual[j],moment=residual[j+1]/1000 if j+1 in fixed else 0.))
    for j,s in springs:reactions.append(dict(label='Yay',x=xs[j//2],force=-s*u[j],moment=0.))
    # Numerical balance gates. Never show reactions from a failed solve.
    for lev in (False,True):
        ex=[v*(xs[i//2] if lev else 1) for i,v in enumerate(rhs) if i%2==0]
        if lev:ex.extend(rhs[1::2])
        ex.extend(r['force']*r['x']+r['moment']*1000 if lev else r['force'] for r in reactions)
        if abs(fsum(ex))>max(1e-6,sum(map(abs,ex))*1e-5):
            raise ValueError('Kuvvet veya moment dengesi sağlanamadı. Ağ yoğunluğunu azaltın.')
    frequencies=eigen(solve,m,fixed,3)
    critical=eigen(solve,g,fixed,1)[0]
    vectors=[v for _,v,_ in [*frequencies,critical]]
    rows=[]
    for i,(length,K,f,q) in enumerate(elements):
        start=2*i
        # Recover the end actions and integrate the piecewise-constant
        # distributed load for exact within-element moments and deflections.
        v=u[start:start+4]
        F=dot([line[0] for line in K],v)-f[0]
        H=dot([line[1] for line in K[1:]],v[1:])+K[1][0]*v[0]-f[1]
        steps=max(3,ceil(160*length/L))
        points={length*j/steps for j in range(steps+1)}
        if q and 0<-F/q<length:points.add(-F/q)
        for x in extrema(length,F,H,q,v[1]*EI):
            if all(abs(x-y)>1e-9*length for y in points):points.add(x)
        for t in sorted(points):
            M=-H+F*t+q*t*t/2
            V=-F-q*t
            d=v[0]+v[1]*t+(-H*t*t/2+F*t**3/6+q*t**4/24)/EI
            z=t/length
            phi=[1-3*z*z+2*z**3,length*z*(1-z)**2,3*z*z-2*z**3,length*(z**3-z*z)]
            shapes=[dot(vec[start:start+4],phi) for vec in vectors]
            stress=abs(M)*sec['c']/I
            rows.append(dict(x=xs[i]+t,element=i+1,displacement=d,stress=stress,
                strain=stress*1e6/study['E'],moment=M/1000,shear=V,shapes=shapes))
    if cfg.get('thermal') is not None:extra['thermal']=heat(cfg['thermal'],sec,xs,study,rows)
    if cfg.get('torsion') is not None:extra['torsion']=torsion(cfg['torsion'],sec,study,rows)
    if cfg.get('harmonic') is not None:extra['amplitude']=harmonic(cfg['harmonic'],pos,frequencies,study,rows)
    scales=[max(abs(r['shapes'][j]) for r in rows) for j in range(4)]
    for row in rows:row['shapes']=[v/s for v,s in zip(row['shapes'],scales)]
    peak={k:max(abs(r[k]) for r in rows) for k in ('stress','strain','moment','shear','displacement')}
    if not all(isfinite(x) for x in peak.values()):raise ValueError('Etüt çözülemedi.')
    ratio=study['fy']/peak['stress'] if study['fy'] and peak['stress']>1e-10 else None
    notes=[]
    if L/max(sec['width'],sec['depth'])<10:notes.append('Kesit boya göre büyük. Kesme deformasyonu önemli olabilir.')
    if peak['displacement']>.05*L:notes.append('Sehim büyük. Küçük yer değiştirme varsayımını kontrol edin.')
    if ratio is not None and ratio<1:notes.append('Nominal gerilme girilen akma değerini aşıyor.')
    if sec['kind']=='U':notes.append('U kesitte kuvvet kayma merkezinden geçer. Burulma hesaba katılmaz.')
    return dict(study=study,section=sec,mass=density*L,nodes=xs,peak=peak,rows=rows,
                reactions=reactions,hz=[sqrt(v)/(2*pi) for v,_,_ in frequencies],
                buckling=critical[0],ratio=ratio,notes=notes,**extra)


def group(raw,fields):
    if not isinstance(raw,dict):raise ValueError('Etüt parametreleri eksik.')
    return {k:number(raw.get(k,default),label,lo,hi) for k,label,default,lo,hi in fields}


def heat(raw,sec,xs,study,rows):
    """Insulated bar, constant k and cp. Prescribed ends, uniform total power.
    Finite elements with lumped heat capacity, backward Euler stepping."""
    th=group(raw,[('k','Isıl iletkenlik',45,.001,5000),
                  ('cp','Özgül ısı',460,.01,1e6),
                  ('left','A sıcaklığı',80,-273.15,1e5),
                  ('right','B sıcaklığı',20,-273.15,1e5),
                  ('T0','Başlangıç sıcaklığı',20,-273.15,1e5),
                  ('power','Isı kaynağı',0,0,1e7),
                  ('alpha','Genleşme katsayısı',12,-1000,1000),
                  ('seconds','Süre',0,0,1e9)])
    steps=raw.get('steps',80)
    if type(steps)!=int or not 1<=steps<=500:
        raise ValueError('Zaman adımı sayısı 1–500 arasında bir tam sayı olmalı.')
    if 0<th['seconds']<.001:raise ValueError('Süre 0 veya en az 0,001 s olmalı.')
    th['steps']=steps
    n=len(xs)
    lengths=[b-a for a,b in zip(xs,xs[1:])]
    A,L=sec['area'],sec['length']
    K=band(n)
    rhs=[0.]*n
    c=[0.]*n
    for i,l in enumerate(lengths):
        a=th['k']*A*.001/l
        K[i][0]+=a
        K[i+1][0]+=a
        K[i+1][1]-=a
        for j in (i,i+1):
            rhs[j]+=th['power']*l/(2*L)
            c[j]+=study['rho']*A*l*.5e-9*th['cp']
    start=[th['left']]+[0.]*(n-2)+[th['right']]
    source=[r-b for r,b in zip(rhs,product(K,start))]
    time=th['seconds']
    if time:
        c=[v*(steps/time) for v in c]
        for i,v in enumerate(c):K[i][0]+=v
    else:
        c=[0.]*n
    solve=factor(K,{0,n-1})
    T=[th['T0']]*n
    for _ in range(steps if time else 1):
        T=solve([a+b*t for a,b,t in zip(source,c,T)])
    T[0],T[-1]=th['left'],th['right']
    integral=0.
    for i,l in enumerate(lengths):
        integral+=l*(.5*(T[i]+T[i+1])-th['T0'])
    for row in rows:
        i=row['element']-1
        row['temp']=T[i]+(T[i+1]-T[i])*(row['x']-xs[i])/lengths[i]
    expansion=integral*th['alpha']*1e-6
    study['thermal']=th
    return dict(minimum=min(T),maximum=max(T),expansion=expansion,stress=-expansion*study['E']/L)


def harmonic(raw,pos,freq,study,rows):
    """Steady-state displacement amplitude from a separate sinusoidal point load.
    Only the lowest 3 flexural modes are retained. Damping is modal."""
    h=group(raw,[('x','Konum',50,0,100),('force','Genlik',100,0,1e9),
                 ('hz','Uyarım frekansı',25,.001,1e7),
                 ('damping','Sönüm oranı (%)',2,.001,100)])
    study['harmonic']=h
    p=round(h['x'],6)
    if p in pos:
        # FE modal vectors are mass normalized for force projection.
        i=pos.index(p)
        shape=[v[2*i] for _,v,_ in freq]
    else:
        raise ValueError('Harmonik yük düğümü bulunamadı.')
    omega=2*pi*h['hz']
    coeff=[]
    for j,(w2,v,_) in enumerate(freq):
        coeff.append(shape[j]*h['force']/complex(w2-omega*omega,2*sqrt(w2)*omega*h['damping']/100))
    for row in rows:
        row['amplitude']=abs(sum(v*b for v,b in zip(row['shapes'],coeff)))
    return max(r['amplitude'] for r in rows)


def torsion(raw,sec,study,rows):
    if sec['kind'] not in ('round','roundTube'):
        raise ValueError('Tork için yuvarlak çubuk veya boru seçin.')
    v=group(raw,[('G','Kayma modülü',80000,.01,2e6),('torque','Tork',10,-1e9,1e9)])
    study['torsion']=v
    polar=2*sec['inertia']
    rate=v['torque']*1000/(v['G']*polar)
    for r in rows:r['twist']=r['x']*rate*180/pi
    return dict(tau=abs(v['torque'])*1000*sec['c']/polar,twist=rows[-1]['twist'])
