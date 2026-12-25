"""Single-material perimeter, skin, support and travel planning for Eksen."""
from io import BytesIO
from math import ceil, dist, pi, isfinite
import time

import shapely as geo
from shapely.geometry import box, Polygon

from section47 import sections
from fill47 import fill, supports, interface_layers
import printprofiles47 as profiles
import motion48 as motion

AREA = pi*(1.75/2)**2
LIMIT = 120*1024*1024
VERSION = '0.48.1'
BRIDGE_SPEED = 22


def support_phase(scaffold):
    """Alternate from the plate up. Run the largest roof along its long axis.

    A tie goes to the top layer, so the first skin above a flat roof can
    span its short axis. A single phase keeps successive support layers
    perpendicular even where roofs merge or change shape.
    """
    _, k = max((top.area, i) for i, (_, top) in enumerate(scaffold))
    roof = scaffold[k][1]
    if roof.is_empty:
        return 0
    x0, y0, x1, y1 = roof.bounds
    return (k + int(y1-y0 >= x1-x0)) % 2


def anchored_ring(points, previous):
    """Move a closed loop's seam onto existing material when possible."""
    if geo.intersects_xy(previous, *points[0]):
        return points
    line = geo.LineString(points)
    anchor = line.intersection(previous)
    if anchor.is_empty:
        return points
    from shapely.ops import substring
    offset = line.project(anchor.representative_point())
    return (list(substring(line, offset, line.length).coords) +
            list(substring(line, 0, offset).coords)[1:])


def bridge_skin(core, cap, contact, width):
    """Extend the bottom skin into the supported side for a firm start.

    Limit the extension to 6 mm and to the same island. In particular, do
    not turn an unrelated part on a multi-model plate into solid infill.
    """
    anchor = contact.buffer(6)
    bridges, ordinary = [], []
    for island in polygons(core):
        skin_here = island.intersection(cap)
        if not island.intersects(contact):
            ordinary.append(skin_here)
            continue
        sparse = island.difference(skin_here.union(anchor))
        # Remove slivers between the anchor and the innermost wall.
        keep = [p for p in polygons(sparse) if not inset(p, width/2).is_empty]
        for patch in polygons(island.difference(geo.union_all(keep))):
            (bridges if patch.intersects(contact) else ordinary).append(patch)
    return geo.union_all(bridges), geo.union_all(ordinary)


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
    """Keep only the current layer's motion plan until the cooling pass."""
    def __init__(self, o, count, width, pitch, check):
        self.data = BytesIO()
        self.o = o
        self.count, self.width, self.pitch = count, width, pitch
        self.p = motion.profile(o)
        self.classic = self.p['mode']=='classic'
        self.efficient = self.p['mode']=='efficient'
        self.z = 0.
        self.xy = None
        self.check = check
        self.used = self.travel = self.printing = self.cooling = self.travel_mm = 0.
        self.retracts = self.hops = self.layer_no = 0
        self.arcs = 0
        self.accel = 1200
        self.has_path = False
        self.paths = []
        self.clearance = 256 if o['printer']=='cc' else 250
        self.forbidden = box(246, 0, 256, 20) if o['printer']=='cc' else box(0, 0, 18, 28)
        self.cross = pitch*o['layer']
        prime = (.3 if o['nozzle']==.6 else .24)*(width+.08)
        self.setup = motion.SETUP + max(0, 210*60/max(1, int(60*self.p['flow']/prime))-10.5)

    def put(self, line):
        self.data.write((line.rstrip()+'\n').encode('ascii'))
        if self.data.tell() > LIMIT:
            raise ValueError('G-code 120 MiB sınırını aşıyor. Kopya sayısını veya dolgu oranını azaltın.')

    def acceleration(self, a):
        if self.accel != a:
            self.put(f'M204 S{a:g}')
            self.accel = a

    def begin(self, i, region, previous, scaffold, above):
        self.finish()
        self.layer_no = i
        self.z = round((i+1)*self.o['layer'], 5)
        self.has_path = False
        self.layer_travel = self.segments = 0
        self.region = region
        self.scaffold = scaffold
        self.above = above if self.efficient and i and i<self.count-1 else None
        if self.above is not None:
            geo.prepare(self.above)
        self.travel_acc = self.p['travelAccel' if i else 'firstTravelAccel']
        self.backing = None
        if not self.classic:
            geo.prepare(region)
            for part in scaffold:
                geo.prepare(part)
            if i and not previous.covers(region):
                self.backing = previous.buffer(self.width*.25)
                geo.prepare(self.backing)

    def batch(self, rows, tag, speed):
        # Keep the anchored bridge passes and the dense support roof as planned.
        if not self.classic and tag not in ('Bridge','Support interface'):
            rows = motion.ordered(rows,self.xy,3.5)
        for row in rows:
            self.path(row,tag,speed)

    def path(self, points, category, speed, bead_pitch=None):
        self.check()
        pts = []
        for x,y in points:
            q = (round(x,4),round(y,4))
            if not pts or dist(pts[-1],q) >= .002:
                pts.append(q)
        if len(pts)<2:
            return
        line = geo.LineString(pts)
        length = line.length
        if length < .015:
            return
        x0,y0,x1,y1 = line.bounds
        bead = self.width if bead_pitch is None else bead_pitch+self.width-self.pitch
        cross = self.cross if bead_pitch is None else bead_pitch*self.o['layer']
        r = bead/2
        if (min(x0,y0,256-x1,256-y1) < r-.0002 or
                line.distance(self.forbidden)<r-.0002):
            raise ValueError('Bir baskı yolu tabla sınırını veya ayrılmış köşeyi aşıyor.')
        self.segments += len(pts)-1
        if self.segments > 650000:
            raise ValueError('Tek katmanda çok fazla hareket var. STL ağını sadeleştirin.')
        p = self.p
        first = pts[0]
        gap = dist(first,self.xy) if self.xy is not None else 0.
        lift = not self.has_path or gap>3.5
        if not self.classic and self.has_path:
            # A short move entirely on the same island does not require
            # lifting through an air gap. Always protect inter-island moves.
            envelope = (self.scaffold[0] if category=='Support' else
                        self.scaffold[1] if category=='Support interface' else self.region)
            short = max(6,12*self.width) if self.o['material']=='PLA' else max(4,8*self.width)
            if (self.efficient and self.layer_no and self.o['material']=='PLA' and
                    category in ('Sparse infill','Internal solid infill','Support')):
                short = max(short, min(12, p['travel']*.025))
            inside = gap <= short and (gap < .0001 or
                envelope.covers(geo.LineString([self.xy,first])))
            if category=='Brim':
                inside = gap <= self.width*1.15
            lift = not inside and gap > min(p['retractThreshold'],self.width*.85)
        hop = 1.0 if self.xy is None else min(self.clearance,self.z+p['hop'])
        # Startup has primed and retracted exactly 0.6 mm. Each subsequent
        # recovery matches the actual length of its own retraction.
        recover = .6 if self.xy is None else p['retract']
        if lift:
            if self.xy is not None:
                self.retracts += 1
                self.hops += hop > self.z
                prior = self.z if self.has_path else self.z-self.o['layer']
                self.layer_travel += motion.move_time(p['retract'],p['retractSpeed'],p['eAccel'])
                self.layer_travel += motion.move_time(hop-prior,10,p['zAccel'])
            self.layer_travel += motion.move_time(hop-self.z,10,p['zAccel'])
            self.layer_travel += motion.move_time(recover,p['recoverSpeed'],p['eAccel'])
        self.layer_travel += motion.move_time(gap,p['travel'],self.travel_acc)
        self.travel_mm += gap
        backed = self.backing is None or self.backing.covers(line)
        radius = (motion.circular_radius(pts,length) if self.efficient and
                  category=='Inner wall' and self.layer_no and backed else None)
        # The lower face of the first roof on top of sparse material is
        # printed at ordinary surface speed. Its next buried passes can use
        # the material's solid-infill profile. No top or bottom skin is lost.
        buried = (self.above is not None and backed and
                  (category=='Bottom surface' or
                   (category=='Top surface' and self.layer_no>self.count-max(3,ceil(.75/self.o['layer']))))
                  and self.above.covers(line))
        target, accel = motion.targets(p,'Internal solid infill' if buried else category,
                                       speed,self.layer_no,length,radius)
        if not backed and category in ('Outer wall','Inner wall','Internal solid infill','Top surface','Bottom surface'):
            # Preserve the surface at free edges and over unsupported spans.
            target, accel = min(target,BRIDGE_SPEED), min(accel,1600)
        feed = max(1, int(60*min(target, p['flow']/cross)))
        moves = None
        if self.efficient and self.o['printer']=='cc' and self.layer_no and backed and speed>22:
            tol = (.025 if category=='Sparse infill' and self.o['pattern']=='gyroid'
                   else .010 if category=='Inner wall' and radius else 0)
            if (tol and len(pts)>=3 and min(x0,y0,256-x1,256-y1)>r+tol and
                    line.distance(self.forbidden)>r+tol and self.region.covers(line)
                    and line.distance(self.region.boundary)>r+tol):
                import arcs48
                trial = arcs48.fit(pts,tol)
                if len(trial)<len(pts)-1 and abs(sum(a[4] for a in trial)-length)<=length*.008:
                    moves = trial
                    self.arcs += sum(int(bool(a[3])) for a in moves)
        limits = motion.segment_limits(pts,accel,moves)
        self.paths.append((category,pts,lift,hop,recover,gap,self.xy is not None,bead,cross,(feed,accel,limits)))
        self.xy = pts[-1]
        self.has_path = True

    def finish(self):
        if not self.paths:
            return
        p,i = self.p,self.layer_no
        feeds, seconds, extra = motion.cooled([row[-1] for row in self.paths],self.layer_travel,p)
        self.printing += seconds
        self.cooling += extra
        self.travel += self.layer_travel
        bridge = any(x[0] in ('Bridge','Support interface') for x in self.paths)
        fan = None if self.classic else motion.fan(p,i,seconds+self.layer_travel,bridge)
        self.put(f";LAYER_CHANGE\n;Z:{self.z:g}\n;HEIGHT:{self.o['layer']:g}\n;LAYER:{i}")
        self.put(profiles.layer(self.o,i,self.count,fan=fan))
        self.put(f';WIDTH:{self.width:g}')
        last = None
        current_width = self.width
        for (tag,pts,lift,hop,recover,gap,prior,bead,cross,(_,acc,limits)),feed in zip(self.paths,feeds):
            if bead!=current_width:
                current_width=bead
                self.put(f';WIDTH:{bead:.5f}')
            if tag != last:
                self.put(';TYPE:'+tag)
                last = tag
            if lift or gap>.0001:
                self.acceleration(self.travel_acc)
                if lift:
                    if prior:
                        self.put(f"G1 E-{p['retract']:g} F{int(60*p['retractSpeed'])}")
                    self.put(f'G1 Z{hop:.4f} F600')
                self.put(f"G1 X{pts[0][0]:.4f} Y{pts[0][1]:.4f} F{int(p['travel']*60)}")
                if lift:
                    self.put(f"G1 Z{self.z:.4f} F600\nG1 E{recover:g} F{int(60*p['recoverSpeed'])}")
            self.acceleration(acc)
            for num,length in enumerate(limits[0]):
                command,offset = 'G1',''
                if limits[3]:
                    idx,di,dj,angle,_=limits[3][num]
                    pt=pts[idx]
                    if angle:
                        command='G3' if angle>0 else 'G2'
                        offset=f' I{di:.5f} J{dj:.5f}'
                else:
                    pt=pts[num+1]
                e = length*cross/AREA
                if not isfinite(e):
                    raise ValueError('Baskı yolu geçersiz.')
                # Bound flow using the rounded relative-E value as emitted.
                written = round(e,7)
                f = max(1,min(feed, int(60*p['flow']*length/(written*AREA)),int(60*min(500.,limits[2][num]))))
                self.put(f'{command} X{pt[0]:.4f} Y{pt[1]:.4f}{offset} E{written:.7f} F{f}')
                self.used += e
        self.paths.clear()

    def stats(self):
        return dict(self.p, retracts=self.retracts, hops=self.hops, arcs=self.arcs,
                    travelMm=round(self.travel_mm,2), travelSeconds=round(self.travel,3),
                    printSeconds=round(self.printing,3), coolingSeconds=round(self.cooling,3),
                    setupSeconds=round(self.setup,3))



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
    smooth = o['support'] != 'none' and o['material'] == 'PLA'
    gap, roof_depth = interface_layers(h, smooth)
    density = 100 if smooth else 85
    roof_speed = BRIDGE_SPEED if smooth else 32
    roof_layers = consecutive = 0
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
        scaffold = supports(regions, h, width, o['support'], check=check, smooth=smooth)
        warnings.append('Destekler yalnızca tabladan başlar. Başka yüzeylerin üstündeki çıkıntıları kontrol edin.')
    phase = support_phase(scaffold) if smooth else 0
    check()
    depth = max(3,ceil(.75/h))
    writer = Writer(o,count,width,pitch,check)
    first = geo.union_all([regions[0],*scaffold[0]])
    bounds = first.buffer(o['brim']).bounds
    header = profiles.start(o, count, bounds)
    writer.put(header)
    writer.put(f";LAYER_COUNT:{count}\n; Eksen speed mode: {writer.p['mode']}\n; Eksen volumetric limit: {writer.p['flow']:g} mm3/s")
    prime_height = .3 if o['nozzle']==.6 else .24
    writer.used += (120*(width+.08)+90*width)*prime_height/AREA
    narrow = False
    for i, region in enumerate(regions):
        check()
        writer.begin(i,region,regions[i-1],scaffold[i],regions[min(i+1,count-1)])
        if not i and o['brim']>0:
            # Outer-only brim. Keep all material inside the specified allowance.
            shells = geo.union_all([Polygon(p.exterior) for p in polygons(first)])
            loops = int((o['brim']+.0001)/pitch)
            for k in reversed(range(loops)):
                ribbon = shells.buffer((k+.5)*pitch, quad_segs=6)
                for points in contours(ribbon):
                    writer.path(points,'Brim',20)
        bulk,contact = scaffold[i]
        has_roof = False
        for shape,rate,tag in [(bulk,22,'Support'),(contact,density,'Support interface')]:
            if shape.is_empty:
                continue
            centre = inset(shape,width/2)
            if rate<50:
                for points in contours(centre):
                    writer.path(points,tag,30)
                centre = inset(centre,pitch*.75)
            rows = fill(centre,pitch,rate,'rectilinear',i+phase,writer.z,edge_rows=rate==100)
            if tag == 'Support interface' and rows:
                has_roof = True
            writer.batch(rows,tag,roof_speed if tag == 'Support interface' else 32)
        consecutive = consecutive+1 if has_roof else 0
        roof_layers = max(roof_layers, min(roof_depth, consecutive))
        # Look back past the empty Z layers, not merely one layer down.
        # A roof may also belong to another part or a higher overhang.
        roof_index = i-gap-1
        overhang = Polygon()
        if smooth and roof_index >= 0:
            roof = scaffold[roof_index][1]
            if not roof.is_empty and not regions[i-1].covers(region):
                overhang = region.difference(regions[i-1]).intersection(roof)
        bridge = overhang.area > .1*width**2
        direction = roof_index+phase+1
        deferred = []
        wall = inset(region,width/2)
        if not region.is_empty:
            if wall.is_empty:
                raise ValueError(f'{i+1}. katman nozul için çok ince. Daha küçük nozul veya daha büyük ölçek seçin.')
            if any(not wall.intersects(p) for p in polygons(region)):
                raise ValueError(f'{i+1}. katmanda basılamayacak kadar ince bir parça var.')
            if not narrow and region.difference(wall.buffer(width*.74)).area > width**2:
                narrow = True
                warnings.append('Nozuldan dar ayrıntılar kaybolabilir. İnce duvarları önizlemede kontrol edin.')
        local_walls = []
        for k in range(int(o['walls'])):
            if k:
                wall=inset(region,width/2+k*pitch)
            if wall.is_empty:
                break
            tag = 'Inner wall' if k else 'Outer wall'
            speed = 42 if k else 32
            if not bridge and not writer.classic:
                local_walls.append(list(contours(wall)))
                continue
            for p in polygons(wall):
                if not bridge or not p.intersects(overhang):
                    for ring in (*p.interiors, p.exterior):
                        writer.path(ring.coords, tag, speed)
                    continue
                writer.path(anchored_ring(list(p.exterior.coords), regions[i-1]), tag, BRIDGE_SPEED)
                for hole in p.interiors:
                    if hole.intersects(overhang):
                        # Lay down the adjacent skin before freestanding hole loops.
                        deferred.append((list(hole.coords), tag))
                    else:
                        writer.path(hole.coords, tag, speed)
        for k,ring in motion.group_walls(local_walls,pitch,writer.xy if writer.efficient else None):
            writer.path(ring,'Inner wall' if k else 'Outer wall',42 if k else 32)
        # A last pair of perimeters sometimes cannot fit a rectangular web.
        # Fill the central strip with one measured-width bead rather than
        # counting a void as saved print time.
        if (local_walls and len(local_walls)<o['walls']
                and region.geom_type=='Polygon' and region.equals(region.envelope)):
            ax,ay,bx,by=region.bounds
            used=len(local_walls)*pitch
            gap_pitch=min(bx-ax,by-ay)-2*used
            if .74*pitch<=gap_pitch<=1.07*pitch and max(bx-ax,by-ay)>2*used+width:
                line=([(ax+used,(ay+by)/2),(bx-used,(ay+by)/2)] if bx-ax>by-ay else
                      [((ax+bx)/2,ay+used),((ax+bx)/2,by-used)])
                if writer.xy is not None and dist(writer.xy,line[1])<dist(writer.xy,line[0]):
                    line.reverse()
                writer.path(line,'Internal solid infill',32,bead_pitch=gap_pitch)
        core = inset(region,width/2+(o['walls']-1+.85)*pitch)
        if not core.is_empty:
            # Fill a narrow rectangular web with a centered strand in its long
            # direction. Short transverse strokes do not anchor well here.
            if not bridge and core.geom_type=='Polygon' and core.equals(core.envelope):
                x0,y0,x1,y1=core.bounds
                short=min(x1-x0,y1-y0)
                if short < .65*pitch:
                    middle = [(x0,(y0+y1)/2),(x1,(y0+y1)/2)] if x1-x0>=y1-y0 else [((x0+x1)/2,y0),((x0+x1)/2,y1)]
                    writer.path(middle,'Internal solid infill',32)
                    continue
            cap = core if o['infill']==100 else skin(core, regions, i, depth, pitch)
            solid = 'Bottom surface' if i < depth else 'Top surface' if i>=count-depth else 'Internal solid infill'
            ordinary = cap
            if bridge:
                bottom,ordinary = bridge_skin(core, cap, overhang, width)
                cap = bottom.union(ordinary)
                for points in fill(bottom,pitch,100,'rectilinear',direction,writer.z):
                    if (not geo.intersects_xy(regions[i-1], *points[0]) and
                            geo.intersects_xy(regions[i-1], *points[-1])):
                        points.reverse()
                    writer.path(points,'Bridge',BRIDGE_SPEED)
            writer.batch(fill(ordinary,pitch,100,'rectilinear',i,writer.z),solid,37)
            if o['infill'] and o['infill']<100 and not core.equals(cap):
                sparse = core.difference(cap)
                writer.batch(fill(sparse,pitch,o['infill'],o['pattern'],i,writer.z),'Sparse infill',52)
        for points,tag in reversed(deferred):
            writer.path(points,tag,BRIDGE_SPEED)
        if not writer.has_path:
            raise ValueError(f'{i+1}. katmanda basılabilir yol yok. Yerleşimi ve desteği kontrol edin.')
    writer.finish()
    writer.put(';TYPE:Custom')
    writer.acceleration(1200)
    writer.put(profiles.end(o,writer.z))
    writer.put('; EXECUTABLE_BLOCK_END')
    seconds = ceil(writer.printing+writer.travel+writer.setup)
    dur = ' '.join(f'{v} {u}' for v,u in [(seconds//3600,'sa'),(seconds//60%60,'dk'),(seconds%60,'sn')] if v)
    grams = writer.used*AREA*dict(PLA=1.24, PETG=1.27, ABS=1.04)[o['material']]/1000
    hot,_,plate = profiles.temps(o)
    stats = dict(time=dur, seconds=seconds, grams=round(grams,5), meters=round(writer.used/1000,6),
                 layers=count, printer=f"{machine[1]} {o['nozzle']} mm", filament=o['material'],
                 process=f"{h:g} mm · {int(o['walls'])} duvar · %{o['infill']:g} dolgu",
                 warnings=warnings, motion=writer.stats(), bed=bed, bedTemp=plate, nozzleTemp=hot, version=VERSION)
    if roof_layers:
        stats['supportInterface'] = dict(gap=round(gap*h, 5), layers=roof_layers,
                                         density=density, speed=roof_speed)
    if writer.p['mode']!='classic' and abs(writer.p['sourceLayer']-h)>1.e-6:
        warnings.append('Orca hızları en yakın katman profilinden alındı. Seçtiğin katman yüksekliği korundu.')
    if writer.arcs:
        warnings.append('Verimli modda G2/G3 yayları var. Yazıcında yay desteği kapalıysa Orca Standart ile tekrar dilimle.')
    prefix = (f"; HEADER_BLOCK_START\n; generated by Eksen {VERSION}\n; total layer number: {count}\n"
              f"; max_z_height: {writer.z:g}\n; filament_diameter: 1.75\n; filament: 1\n; filament used [mm] = {writer.used:.3f}\n"
              f"; filament used [g] = {grams:.4f}\n; estimated printing time (normal mode) = {seconds//60}m {seconds%60}s\n"
              f"; nozzle_diameter = {o['nozzle']}\n; filament_type = {o['material']}\n"
              f"; layer_height = {h}\n; HEADER_BLOCK_END\n; EXECUTABLE_BLOCK_START\n")
    return prefix.encode('ascii')+writer.data.getvalue(), stats
