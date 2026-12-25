"""Orca preset data and deterministic motion timing for the native slicer.

Units are mm, seconds and mm³/s. Only numeric limits are used by the
planner. Nothing from a preset is evaluated as G-code, Python or a path.
"""
from functools import lru_cache
from math import dist, floor, isfinite, sqrt, hypot
from pathlib import Path
import json

MODES = ('balanced', 'orca', 'classic', 'efficient')
SETUP = 140


@lru_cache(maxsize=1)
def table():
    try:
        profiles = json.loads(Path(__file__).with_name('orca48.json').read_text('utf8'))['profiles']
        if not isinstance(profiles, dict) or len(profiles) != 66:
            raise ValueError
        return profiles
    except (OSError, ValueError, TypeError, KeyError) as exc:
        raise ValueError('Orca hız profilleri eksik. Eksen arşivini tümüyle çıkarın.') from exc


def profile(o):
    key = f"{o['printer']}:{o['nozzle']:.1f}:{o['layer']:.2f}:{o['material']}"
    p = table().get(key)
    if not isinstance(p, dict):
        raise ValueError('Bu yazıcı, nozul ve malzeme için baskı profili yok.')
    mode = o.get('speedMode', 'balanced')
    classic, balanced = mode == 'classic', mode == 'balanced'
    def val(name, upper, default=None, low=.01):
        value = p.get(name, default)
        if type(value) not in (int, float) or not isfinite(value) or value < low:
            raise ValueError('Baskı profilinde geçersiz alan: '+name)
        return min(value, upper)

    def scaled(name, limit, factor=.85, **kw):
        return max(1, floor(val(name,limit,**kw) * (factor if balanced else 1)))

    flow = val('filament_max_volumetric_speed', 30)
    # Allow some spool-to-spool variation. The user cap can only lower the limit.
    if balanced:
        flow = floor(flow * 8.5) / 10
    accel = scaled('default_acceleration', val('machine_max_acceleration_extruding',12000), .7)
    maxxy = min(val('machine_max_speed_x',500,500), val('machine_max_speed_y',500,500))
    travel = scaled('travel_speed', maxxy, .8)
    speeds = dict(
        mode=mode, process=p['process'], filament=p['filament'], machine=p['machine'],
        sourceLayer=p['source_layer'], outer=scaled('outer_wall_speed',maxxy,.75),
        inner=scaled('inner_wall_speed',maxxy), infill=scaled('sparse_infill_speed',maxxy),
        solid=scaled('internal_solid_infill_speed',maxxy),
        top=scaled('top_surface_speed',maxxy,.75), first=scaled('initial_layer_speed',60,.85),
        firstFill=scaled('initial_layer_infill_speed',min(maxxy,105 if mode=='efficient' else 70),.85,default=p['initial_layer_speed']),
        travel=travel, support=scaled('support_speed',180,.8),
        accel=accel, outerAccel=scaled('outer_wall_acceleration',accel,.75),
        topAccel=scaled('top_surface_acceleration',accel,.8,default=accel),
        firstAccel=scaled('initial_layer_acceleration',1500,1),
        travelAccel=scaled('travel_acceleration',val('machine_max_acceleration_travel',12000),.75),
        firstTravelAccel=scaled('initial_layer_travel_acceleration',val('travel_acceleration',12000),.75),
        zAccel=val('machine_max_acceleration_z',500), eAccel=val('machine_max_acceleration_retracting',5000),
        fanLow=val('fan_min_speed',100,low=0), fanHigh=val('fan_max_speed',100,low=0),
        fanTime=val('fan_cooling_layer_time',180,low=0),
        fanOff=val('close_fan_the_first_x_layers',12,low=0),
        minLayer=val('slowdown_below_layer_time',30,low=0),
        minSpeed=val('slowdown_min_speed',50,low=0),
        retract=val('retraction_length',1.6), retractSpeed=val('retraction_speed',50),
        recoverSpeed=val('deretraction_speed',50), retractThreshold=val('retraction_minimum_travel',5,low=0),
        hop=val('z_hop',.5,low=0))
    if classic:
        flow = dict(PLA=7.5, PETG=5.5, ABS=6.)[o['material']]
        speeds.update(process='Eksen 0.47.1', filament=o['material'], sourceLayer=o['layer'],
                      outer=32, inner=42, infill=52, solid=37, top=37, first=22,
                      firstFill=22, travel=100, support=32, accel=1200, outerAccel=1200,
                      topAccel=1200, firstAccel=1200, travelAccel=1200, firstTravelAccel=1200, minLayer=0,
                      minSpeed=0, retract=.6, retractSpeed=30, recoverSpeed=30,
                      retractThreshold=3.5, hop=.35)
    speeds['flow'] = min(flow, o.get('maxFlow') or flow)
    return speeds


def fan(p, index, layer_time, bridge):
    if index < p['fanOff']:
        return 0
    mix = (p['fanTime'] - layer_time) / max(.1, p['fanTime']-p['minLayer'])
    percent = p['fanHigh'] if bridge else p['fanLow'] + (p['fanHigh']-p['fanLow'])*min(1,max(0,mix))
    return round(255*percent/100)


@lru_cache(maxsize=1)
def catalog():
    result = {}
    for key in table():
        printer, nozzle, layer, material = key.split(':')
        o = dict(printer=printer,nozzle=float(nozzle),layer=float(layer),material=material)
        result[key] = {m:profile(dict(o, speedMode=m)) for m in MODES}
    return result


def targets(p, category, original, layer, length, radius=None):
    """Return XY speed and acceleration with overrides for fragile paths."""
    if p['mode'] == 'classic':
        return (original if layer else 22), 1200
    if original <= 22 or category in ('Bridge','Support interface'):
        return min(original, p['first'] if not layer else original), (p['firstAccel'] if not layer else min(1600,p['topAccel']))
    if not layer:
        return (p['firstFill'] if category in ('Bottom surface','Internal solid infill') else p['first']), p['firstAccel']
    if category in ('Outer wall','Inner wall'):
        v, a = (p['outer'],p['outerAccel']) if category=='Outer wall' else (p['inner'],p['accel'])
        if length < 24:  # small holes and short loops
            if p['mode']=='efficient' and category=='Inner wall' and radius is not None:
                # a_c = v^2 / r. Leave 20% of the profile's acceleration
                # budget unused. The actual bore surface has its own limit.
                return min(v, sqrt(.8*a*radius)), a
            v,a = min(v,60), min(a,2000)
        return v,a
    if category in ('Top surface','Bottom surface'):
        return p['top'], p['topAccel']
    if category == 'Support':
        return p['support'], p['accel']
    if category == 'Sparse infill':
        return p['infill'], p['accel']
    return (min(45,p['solid']) if original==32 else p['solid']), p['accel']


def circular_radius(pts, length):
    """Lower radius estimate for a well-sampled, constant-radius closed contour."""
    if length>=24 or len(pts)<17 or pts[0]!=pts[-1]:
        return None
    x,y=zip(*pts)
    center=((max(x)+min(x))/2,(max(y)+min(y))/2)
    radii=[dist(pt,center) for pt in pts[:-1]]
    r=min(radii)
    if r<1.2 or max(radii)>1.015*r or not 6.20*r<length<6.40*r:
        return None
    # Reject arcs with an abrupt corner or a change of winding.
    vectors=[(b[0]-a[0],b[1]-a[1]) for a,b in zip(pts,pts[1:])]
    direction=None
    for i,(u,v) in enumerate(vectors):
        x,y=vectors[i-1]
        cross=x*v-y*u
        if abs(cross) < 1.e-7:
            continue
        if direction is not None and (cross>0)!=direction:
            return None
        direction=cross>0
        if x*u+y*v < 1.65*abs(cross):
            return None
        local=sqrt((x*x+y*y)*(u*u+v*v)*((x+u)**2+(y+v)**2))/(2*abs(cross))
        r=min(r,local)
    return r if r>=1.2 else None


def move_time(length, speed, accel):
    """Rest to rest linear move. Short moves have a triangular velocity profile."""
    if length <= 0:
        return 0.
    if speed * speed >= length * accel:
        return 2*sqrt(length/accel)
    return length/speed + speed/accel


def segment_limits(points, accel, moves=None):
    # Junction deviation model. Don't charge every microsegment a full stop.
    # Store squared speeds, which have linear reachability constraints.
    lengths, corners, caps = [], [0.], []
    last,prev_cap = None, float('inf')
    a=points[0]
    steps=moves or ((idx,0.,0.,0.,dist(points[idx-1],points[idx])) for idx in range(1,len(points)))
    for idx,i,j,sweep,length in steps:
        b=points[idx]
        if sweep:
            radius=hypot(i,j)
            sign=1 if sweep>0 else -1
            dx,dy=sign*j/radius,-sign*i/radius
            u,v=b[0]-a[0]-i,b[1]-a[1]-j
            r=hypot(u,v)
            end=(-sign*v/r,sign*u/r)
            cap=floor(60*sqrt(accel*radius))/60.
        else:
            dx,dy = (b[0]-a[0])/length, (b[1]-a[1])/length
            end=(dx,dy)
            cap=float('inf')
        if last is not None:
            c = sqrt(min(1.,max(0.,(1+last[0]*dx+last[1]*dy)*.5)))
            # A 5 mm/s reference at a square corner. Also bound corner
            # velocity by the available tangent length on either side.
            limit=(sqrt(2)-1)*25*c/max(1.e-10,1-c)
            tangent=.5*c*accel*min(length,lengths[-1])/sqrt(max(1.e-12,1-c*c))
            corners.append(min(limit,tangent,prev_cap*prev_cap,cap*cap))
        last,prev_cap,a = end,cap,b
        lengths.append(length)
        caps.append(cap)
    corners.append(0.)
    for j,d in enumerate(lengths):
        corners[j+1] = min(corners[j+1],corners[j]+2*accel*d)
    for j in range(len(lengths)-1,-1,-1):
        corners[j] = min(corners[j],corners[j+1]+2*accel*lengths[j])
    return lengths, [sqrt(n) for n in corners],caps,moves


def stroke_time(limits, v, a):
    lengths,joints,caps,_ = limits
    if len(lengths) == 1:
        return move_time(lengths[0],min(v,caps[0]),a)
    u = total = 0.
    for i,d in enumerate(lengths,1):
        w = min(v,joints[i])
        peak2 = a*d + .5*(u*u+w*w)
        speed=min(v,caps[i-1])
        if peak2 < speed*speed:
            total += (2*sqrt(peak2)-u-w)/a
        else:
            total += d/speed + ((speed-u)**2+(speed-w)**2)/(2*a*speed)
        u = w
    return total


def cooled(strokes, travel_time, p):
    """Apply the cooling target to commanded feeds, never dwell on the model."""
    floor_feed = max(1, int(p['minSpeed']*60))
    def simulate(scale):
        feeds, duration = [], 0.
        for feed, accel, limits in strokes:
            final = min(feed, max(floor_feed, int(feed*scale)))
            feeds.append(final)
            duration += stroke_time(limits,final/60,accel)
        return feeds, duration
    feeds, base = simulate(1.)
    needed = p['minLayer'] - travel_time
    if base >= needed or not strokes:
        return feeds, base, 0.
    best, duration = simulate(0.)
    if duration > needed:
        left, right = 0., 1.
        for _ in range(10):
            middle = (left+right)/2
            feeds, seconds = simulate(middle)
            if seconds >= needed:
                left, best, duration = middle, feeds, seconds
            else:
                right = middle
    return best, duration, duration-base


def group_walls(levels, pitch, start=None):
    """Print concentric rings of one bore together, preserving outer seams.

    Require stable topology, winding and nested bounds across every offset.
    For split webs, changing hole count or ambiguous assignments fall back
    to the original perimeter order. No path is merged or dropped.
    """
    if not levels:
        return
    def bounds(ring):
        x,y = zip(*ring)
        return (min(x),min(y),max(x),max(y))
    def winding(ring):
        return sum(a[0]*b[1]-a[1]*b[0] for a,b in zip(ring,ring[1:])) > 0
    n = len(levels[0])
    nested = n<=96 and all(len(level)==n for level in levels)
    families = [[ring] for ring in levels[0]]
    if nested:
        for level in levels[1:]:
            rings = [(bounds(r),winding(r),r) for r in level]
            for family in families:
                previous = family[-1]
                b = bounds(previous)
                sign = winding(previous)
                matches = [j for j,(bounds2,w,_) in enumerate(rings)
                           if sign==w and max(abs(x-y) for x,y in zip(b,bounds2)) < 2.2*pitch]
                if len(matches)!=1:
                    nested = False
                    break
                inner = rings.pop(matches[0])[2][:-1]
                k = min(range(len(inner)),key=lambda j:dist(previous[-1],inner[j]))
                family.append(inner[k:]+inner[:k+1])
            if not nested:
                break
    if nested:
        if start is not None and 1<n<=6:
            from itertools import permutations
            # Keep the same exit family so the next fill pass never pays
            # for a gain inside this set of walls.
            def distance(order):
                at = start
                total = 0.
                for j in order:
                    total += dist(at,families[j][0][0])
                    at = families[j][-1][-1]
                return total
            order=min((perm+(n-1,) for perm in permutations(range(n-1))),key=distance)
            families=[families[j] for j in order]
        for family in families:
            yield from enumerate(family)
    else:
        for k, level in enumerate(levels):
            for ring in level:
                yield k,ring


def ordered(paths, start, threshold):
    """Local nearest-endpoint search for infill only. Never join across a void.

    Preserve the original serpentine pass if either travel length or the
    count of long crossing moves would increase.
    """
    if len(paths)<2 or start is None:
        return paths
    def cost(lines):
        at = start
        length = long = 0
        for row in lines:
            d = dist(at,row[0])
            length += d
            long += d>threshold
            at = row[-1]
        return length,long
    def reverse(lines):
        return [line[::-1] for line in reversed(lines)]
    best, (length, long) = paths, cost(paths)
    def consider(lines):
        nonlocal best,length,long
        trial, count = cost(lines)
        if trial <= length and count <= long and (trial < length or count < long):
            best,length,long = lines,trial,count
    consider(reverse(paths))
    # Common case: a single block of full-width, alternating passes.
    if long <= 1 or len(paths)>8000:
        return best
    # Holes cut solid rows into many pieces. Discover connected runs from
    # either end, then move to the next run. Cost-check before adoption.
    if len(paths)<=1800 and all(len(line)==2 for line in paths):
        from collections import defaultdict
        cells = defaultdict(list)
        def cell(pt):
            return floor(pt[0]/threshold),floor(pt[1]/threshold)
        for j,line in enumerate(paths):
            for end in (0,-1):
                cells[cell(line[end])].append((j,end))
        unused = dict.fromkeys(range(len(paths)))
        runs,at = [],start
        while unused:
            x,y = cell(at)
            options = [(dist(at,paths[j][end]),j,end)
                       for i in range(x-1,x+2) for k in range(y-1,y+2)
                       for j,end in cells.get((i,k),()) if j in unused]
            if not options:
                options = [(dist(at,paths[j][end]),j,end) for j in unused for end in (0,-1)]
            _,j,end = min(options)
            del unused[j]
            row = paths[j] if not end else paths[j][::-1]
            runs.append(row)
            at = row[-1]
        consider(runs)
    pending = list(best[:12])
    result, at = [], start
    for i in range(len(best)):
        _, j, flip = min((dist(at, row[end]), j, end)
                         for j,row in enumerate(pending) for end in (0,-1))
        row = pending.pop(j)
        if flip:
            row = row[::-1]
        result.append(row)
        at = row[-1]
        if i+12 < len(best):
            pending.append(best[i+12])
    consider(result)
    return best
