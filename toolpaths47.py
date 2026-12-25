"""Single-material perimeter, skin, support and travel planning for Eksen."""
from io import BytesIO
from math import ceil, dist, pi, isfinite
import time

import shapely as geo
from shapely.geometry import box, Polygon

from section47 import sections
from fill47 import fill, supports
import printprofiles47 as profiles

AREA = pi*(1.75/2)**2
LIMIT = 120*1024*1024


def polygons(s):
    if s.is_empty:
        return
    if s.geom_type == 'Polygon':
        yield s
    elif hasattr(s, 'geoms'):
        for item in s.geoms:
            yield from polygons(item)


def inset(s, amount):
    return s.buffer(-amount, quad_segs=5, join_style='mitre', mitre_limit=2)


def contours(s):
    for p in polygons(s):
        for ring in (*p.interiors, p.exterior):
            yield list(ring.coords)


def skin(core, regions, k, thickness, pitch):
    """Cover material exposed above or below in the selected skin depth."""
    if k < thickness or k + thickness >= len(regions):
        return core
    hidden = core
    for delta in range(1, thickness+1):
        for idx in (k-delta, k+delta):
            plane = regions[idx]
            if not plane.covers(hidden):
                hidden = hidden.intersection(plane)
                if hidden.is_empty:
                    return core
    return core.difference(inset(hidden, pitch*.8)) if not hidden.equals(core) else Polygon()


class Writer:
    def __init__(self, o, count, width, pitch, check):
        self.data = BytesIO()
        self.o = o
        self.count, self.width, self.pitch = count, width, pitch
        self.z = 0
        self.xy = None
        self.check = check
        self.used = self.seconds = 0.
        self.cap = dict(PLA=7.5, PETG=5.5, ABS=6.)[o['material']]
        self.category = None
        self.has_path = False
        self.clearance = 256 if o['printer']=='cc' else 250
        self.forbidden = box(246, 0, 256, 20) if o['printer']=='cc' else box(0, 0, 18, 28)

    def put(self, line):
        self.data.write((line.rstrip()+'\n').encode('ascii'))
        if self.data.tell() > LIMIT:
            raise ValueError('G-code 120 MiB sınırını aşıyor. Kopya sayısını veya dolgu oranını azaltın.')

    def begin(self, i):
        self.z = round((i+1)*self.o['layer'], 5)
        self.category = None
        self.has_path = False
        self.put(f";LAYER_CHANGE\n;Z:{self.z:g}\n;HEIGHT:{self.o['layer']:g}\n;LAYER:{i}")
        self.put(profiles.layer(self.o, i, self.count))
        self.put(f';WIDTH:{self.width:g}')

    def path(self, points, category, speed):
        pts = [(round(x, 4), round(y, 4)) for x,y in points]
        if len(pts)<2:
            return
        self.check()
        # Check deposited segments, not a travel envelope. An edge may
        # cross an excluded corner even though both endpoints are clear.
        line = geo.LineString(pts)
        if line.length < .015:
            return
        x0,y0,x1,y1 = line.bounds
        r = self.width/2
        if (min(x0,y0,256-x1,256-y1) < r-.0002 or
                line.distance(self.forbidden)<r-.0002):
            raise ValueError('Bir baskı yolu tabla sınırını veya ayrılmış köşeyi aşıyor.')
        if category!=self.category:
            self.put(';TYPE:'+category)
            self.category = category
        first=pts[0]
        gap = dist(first,self.xy) if self.xy is not None else 0.
        lift = not self.has_path or gap>3.5
        if lift:
            if self.xy is not None:
                self.put('G1 E-0.6 F1800')
            hop = 1.0 if self.xy is None else min(self.clearance,self.z+.35)
            self.put(f'G1 Z{hop:.4f} F600')
        if gap>.0001 or lift:
            self.put(f'G1 X{first[0]:.4f} Y{first[1]:.4f} F6000')
        if lift:
            self.put(f'G1 Z{self.z:.4f} F600\nG1 E0.6 F1800')
        self.seconds += gap/100 + (.12 if lift else .01)
        self.xy = first
        cross = self.pitch*self.o['layer']
        feed = int(60*min(speed if self.z>self.o['layer'] else 22, self.cap/cross))
        for pt in pts[1:]:
            length = dist(self.xy,pt)
            if length < .002:
                continue
            e = length*cross/AREA
            if not isfinite(e):
                raise ValueError('Baskı yolu geçersiz.')
            self.put(f'G1 X{pt[0]:.4f} Y{pt[1]:.4f} E{e:.5f} F{feed}')
            self.used += e
            self.seconds += length*60/feed
            self.xy = pt
            self.has_path = True


def plan(raw, o, machine, bed):
    deadline = time.monotonic()+180
    def check():
        if time.monotonic()>deadline:
            raise RuntimeError('Dilimleme süresi aşıldı. Modeli sadeleştirin veya katman yüksekliğini artırın.')
    h = o['layer']
    width = o['nozzle']+.05
    pitch = width-h*(1-pi/4)
    regions = sections(raw, h, machine[2], check)
    count = len(regions)
    warnings = []
    if o['printer']=='p1s':
        warnings.append('P1S profili deneyseldir. AMS desteklenmez. Harici makara, temiz nozul ve hazır tabla gerektirir. Makinede doğrulanmadı.')
    if o['support']=='none':
        empty = Polygon()
        scaffold = [(empty,empty)]*count
        for a,b in zip(regions,regions[1:]):
            if not a.covers(b) and b.difference(a.buffer(h+.1)).area>width**2:
                warnings.append('Destek kapalı. Çıkıntıları ve köprüleri katman önizlemesinde inceleyin.')
                break
    else:
        scaffold = supports(regions, h, width, o['support'], check=check)
        warnings.append('Destekler yalnızca tabladan başlar. Başka yüzeylerin üstündeki çıkıntıları kontrol edin.')
    check()
    depth = max(3,ceil(.75/h))
    writer = Writer(o,count,width,pitch,check)
    first = geo.union_all([regions[0],*scaffold[0]])
    bounds = first.buffer(o['brim']).bounds
    header = profiles.start(o, count, bounds)
    writer.put(header)
    writer.put(f';LAYER_COUNT:{count}')
    prime_height = .3 if o['nozzle']==.6 else .24
    writer.used += (120*(width+.08)+90*width)*prime_height/AREA
    narrow = False
    for i, region in enumerate(regions):
        check()
        writer.begin(i)
        if not i and o['brim']>0:
            # Outer-only brim. Keep all material inside the specified allowance.
            shells = geo.union_all([Polygon(p.exterior) for p in polygons(first)])
            loops = int((o['brim']+.0001)/pitch)
            for k in reversed(range(loops)):
                ribbon = shells.buffer((k+.5)*pitch, quad_segs=6)
                for points in contours(ribbon):
                    writer.path(points,'Brim',20)
        bulk,contact = scaffold[i]
        for shape,density,tag in [(bulk,22,'Support'),(contact,85,'Support interface')]:
            if shape.is_empty:
                continue
            centre = inset(shape,width/2)
            if density<50:
                for points in contours(centre):
                    writer.path(points,tag,30)
                centre = inset(centre,pitch*.75)
            for path in fill(centre,pitch,density,'rectilinear',i,writer.z):
                writer.path(path,tag,32)
        wall = inset(region,width/2)
        if not region.is_empty:
            if wall.is_empty:
                raise ValueError(f'{i+1}. katman nozul için çok ince. Daha küçük nozul veya daha büyük ölçek seçin.')
            if any(not wall.intersects(p) for p in polygons(region)):
                raise ValueError(f'{i+1}. katmanda basılamayacak kadar ince bir parça var.')
            if not narrow and region.difference(wall.buffer(width*.74)).area > width**2:
                narrow = True
                warnings.append('Nozuldan dar ayrıntılar kaybolabilir. İnce duvarları önizlemede kontrol edin.')
        for k in range(int(o['walls'])):
            if k:
                wall=inset(region,width/2+k*pitch)
            if wall.is_empty:
                break
            for points in contours(wall):
                writer.path(points,'Inner wall' if k else 'Outer wall',42 if k else 32)
        core = inset(region,width/2+(o['walls']-1+.85)*pitch)
        if not core.is_empty:
            # Fill a narrow rectangular web with a centered strand in its long
            # direction. Short transverse strokes do not anchor well here.
            if core.geom_type=='Polygon' and core.equals(core.envelope):
                x0,y0,x1,y1=core.bounds
                short=min(x1-x0,y1-y0)
                if short < .65*pitch:
                    middle = [(x0,(y0+y1)/2),(x1,(y0+y1)/2)] if x1-x0>=y1-y0 else [((x0+x1)/2,y0),((x0+x1)/2,y1)]
                    writer.path(middle,'Internal solid infill',32)
                    continue
            cap = core if o['infill']==100 else skin(core, regions, i, depth, pitch)
            solid = 'Bottom surface' if i < depth else 'Top surface' if i>=count-depth else 'Internal solid infill'
            for points in fill(cap,pitch,100,'rectilinear',i,writer.z):
                writer.path(points,solid,37)
            if o['infill'] and o['infill']<100 and not core.equals(cap):
                sparse = core.difference(cap)
                for points in fill(sparse,pitch,o['infill'],o['pattern'],i,writer.z):
                    writer.path(points,'Sparse infill',52)
        if not writer.has_path:
            raise ValueError(f'{i+1}. katmanda basılabilir yol yok. Yerleşimi ve desteği kontrol edin.')
    writer.put(';TYPE:Custom')
    writer.put(profiles.end(o,writer.z))
    writer.put('; EXECUTABLE_BLOCK_END')
    seconds = ceil(writer.seconds+140)
    dur = ' '.join(f'{v} {u}' for v,u in [(seconds//3600,'sa'),(seconds//60%60,'dk'),(seconds%60,'sn')] if v)
    grams = writer.used*AREA*dict(PLA=1.24, PETG=1.27, ABS=1.04)[o['material']]/1000
    hot,_,plate = profiles.temps(o)
    stats = dict(time=dur, seconds=seconds, grams=round(grams,5), meters=round(writer.used/1000,6),
                 layers=count, printer=f"{machine[1]} {o['nozzle']} mm", filament=o['material'],
                 process=f"{h:g} mm · {int(o['walls'])} duvar · %{o['infill']:g} dolgu",
                 warnings=warnings, bed=bed, bedTemp=plate, nozzleTemp=hot, version='0.47')
    prefix = (f"; HEADER_BLOCK_START\n; generated by Eksen 0.47\n; total layer number: {count}\n"
              f"; max_z_height: {writer.z:g}\n; filament_diameter: 1.75\n; filament: 1\n; filament used [mm] = {writer.used:.3f}\n"
              f"; filament used [g] = {grams:.4f}\n; estimated printing time (normal mode) = {seconds//60}m {seconds%60}s\n"
              f"; nozzle_diameter = {o['nozzle']}\n; filament_type = {o['material']}\n"
              f"; layer_height = {h}\n; HEADER_BLOCK_END\n; EXECUTABLE_BLOCK_START\n")
    return prefix.encode('ascii')+writer.data.getvalue(), stats
