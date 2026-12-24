"""Z-level milling of top-accessible stock, with a cylindrical envelope for every swept line."""
import math
import numpy as np
from opencamlib import ocl
import raster37


def _planes(top, bottom, step, leave):
    """Descend from the raw top. Insert a complete pass just above the part."""
    heights=[]
    for end in (leave, bottom):
        if end>=top:continue
        n=max(1,math.ceil((top-end)/step-1e-9))
        if len(heights)+n>500:
            raise ValueError('Kaba işleme ağı çok yoğun. Paso adımını büyüt.')
        heights.extend(max(top-k*step,end) for k in range(1,n))
        heights.append(end)
        top=end
    return heights


def paths(shape, setup, blank=None):
    box=shape.optimalBoundingBox(False,False)
    along_x=setup['axis']=='x'
    t=box.ZLength
    d,step,tol=setup['tool'],setup['stepdown'],setup['tolerance']
    r=d/2
    guard=max(.012,tol*.3)
    spacing=min(d*.25,2*math.sqrt(r*tol))
    w,h=box.XLength,box.YLength
    x0=y0=top=0.
    if blank:
        w,h=blank['w'],blank['h']
        x0,y0,top=blank['x'],blank['y'],blank['top']
    a,b,origin,cross=(w,h,x0,y0) if along_x else (h,w,y0,x0)
    half_length,half_width=a/2,b/2
    radius=blank['w']/2 if blank and blank['type']=='disc' else None
    # Permit a cutter centre just outside a billet edge. Without this,
    # margins narrower than the tool radius could never be roughed away.
    if blank:
        a+=2*(r+spacing)
        b+=2*(r*.95)
    planes=_planes(top,-t,step,setup['allowance']+guard+.000002)
    # Every segment of length h lies between two tested tips. The union of
    # radius hypot(R,h/2) discs there covers the swept radius R capsule.
    nx=max(2,math.ceil(a/spacing))+1
    ny=max(1,math.ceil(b/(d*setup['stepover']/100)))+1
    if nx*ny>raster37.MAX_SAMPLES or nx*ny*len(planes)>15_000_000:
        raise ValueError('Kaba işleme ağı çok yoğun. Takım çapını, toleransı veya paso adımını büyüt.')
    h=a/(nx-1)
    inflated=math.hypot(r+guard+setup['allowance'],h/2)
    xs=np.linspace(origin-a/2,origin+a/2,nx)
    ys=np.linspace(cross-b/2,cross+b/2,ny)
    def coord(x,y):
        return (float(x),float(y)) if along_x else (float(y),float(x))
    tris=raster37.triangles(shape,guard/4)
    stl=raster37.surface(tris)
    floor=-t-d-setup['allowance']-1.
    cutter=ocl.CylCutter(2*inflated, -floor+d+1)
    grid=[coord(x,y) for y in ys for x in xs]
    levels=np.asarray(raster37.drop(stl,cutter,grid,floor)).reshape(ny,nx)
    if not np.isfinite(levels).all():raise ValueError('Kaba işleme yüksekliği doğrulanamadı.')
    levels+=guard+setup['allowance']
    # Clip circular billets to their true disk plus the tool's radial
    # reach and one sample of lead-in. Never bridge a part obstacle.
    if radius is not None:
        dist2=(ys[:,None]-cross)**2+(xs[None,:]-origin)**2
        levels[dist2>(radius+r+h)**2]=np.inf
    lines=[]
    for z in planes:
        # Runs are never connected through a raised feature or an uncut island.
        valid=levels<=z
        for j in np.flatnonzero(valid.any(axis=1)):
            turns=np.flatnonzero(np.diff(np.r_[False,valid[j],False]))
            for i,end in turns.reshape(-1,2):
                if end-i<2:continue
                if blank:
                    # Do not emit isolated runs fully outside the material.
                    dx=max(xs[i]-origin,origin-xs[end-1],0.)
                    dy=abs(ys[j]-cross)
                    if radius is not None:
                        if math.hypot(dx,dy)>=radius+r:continue
                    elif math.hypot(max(0,dx-half_length),max(0,dy-half_width))>=r:continue
                p,q=coord(xs[i],ys[j]),coord(xs[end-1],ys[j])
                if len(lines)%2:p,q=q,p
                lines.append([(*p,z),(*q,z)])
                if len(lines)*4>raster37.MAX_MOTIONS:
                    raise ValueError('Kaba işleme için adımı veya takım çapını büyüt.')
    if not lines:raise ValueError('Bu yönde kaba işleme alanı yok. Takımı küçült veya başka bir yön seç.')
    return dict(lines=lines,warnings=[
        ('Kütük kenarlarında takım merkezi dışarı taşabilir. ' if blank else
         'Dikdörtgen stok parça sınırları kadar kabul edildi. ')+'Merkezden kesen düz freze gerekir.',
        'Dar bölgelerde ve basamaklarda malzeme kalabilir. Finiş öncesi kalan stoğu kontrol et.'])
