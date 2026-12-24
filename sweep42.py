"""Continuous guards for rigid assembly edits.

Translate motion is clipped to each pair's possible overlap interval. A support
bound on relative speed then certifies clearance over intervals by exact OCCT
distance queries. Unknown motion, failed booleans or unresolved contact never
produce a successful clearance result. Final overlap is checked by the caller.
"""
import math

import assembly as A
from assembly import _P, _R, _V, App


class Path:
    """A world-space isometry common to one moving rigid group."""
    def __init__(self, translation, first=None, last=None):
        self.delta = translation
        self.rate = 0.
        self.orbit = None
        if first is not None:
            if 'turn' in first:
                turn = first['turn']
                self.pivot = _V(*turn['pivot'])
                self.orbit = (_V(*turn['axis']), turn['angle'])
                self.rate = abs(math.radians(turn['angle']))
            else:
                self.pivot = _V(*first['position'])
                self.angles = first['rotation']
                self.increments = [end-start for start, end in zip(self.angles, last['rotation'])]
                self.inverse = _R(*reversed(self.angles)).inverted()
                # Sum of rates about the three instantaneous axes is a
                # conservative bound, including unwrapped turns over 360°.
                self.rate = math.radians(sum(map(abs,self.increments)))

    def at(self, t):
        if not self.rate:
            return _P(self.delta*t, _R())
        if self.orbit:
            axis, degrees = self.orbit
            rot = _R(axis, degrees*t)
        else:
            angles = [a+t*b for a,b in zip(self.angles, self.increments)]
            rot = _R(*reversed(angles)).multiply(self.inverse)
        return _P(self.pivot+self.delta*t-rot.multVec(self.pivot), rot)

    def radius(self, box):
        if not self.rate:
            return 0.
        return math.hypot(*(max(abs(low-p),abs(high-p)) for low,high,p in
                            zip(*box,self.pivot)))


def _unsupported(row):
    raise ValueError(f"{row['name']} · Bağlı hareketin tamamında çakışma denetimi "
                     "doğrulanamadı. İlişkileri veya hareket eksenini kontrol edin.")


def _paths(rows, shapes, start):
    # Solve both ends including the projected start of a constrained slide.
    previous = [dict(row, position=start[row['id']]['position'],
                     rotation=start[row['id']]['rotation']) if row['id'] in start else row
                for row in rows]
    cache = {}
    for shape in shapes.values():
        if id(shape) not in cache:
            cache[id(shape)] = shape.optimalBoundingBox(False, False)
    bounds = {key:cache[id(shape)] for key,shape in shapes.items()}
    begin = A._placements(previous, shapes, bounds=bounds)
    end = A._placements(rows, shapes, bounds=bounds)
    stationary = Path(_V())
    paths = {}
    for row in A._order(rows):
        key, mate = row['id'], row['mate']
        first = start.get(key)
        if mate and mate.get('suppressed'):
            mate = None
        delta = end[key].Base - begin[key].Base
        if not mate:
            if not first:
                path = stationary
            else:
                path = Path(_V() if 'turn' in first else delta, first, row)
        elif mate['mode'] == 'set':
            # Direction constraints remain constant under a common translation
            # of their targets. Projecting a translating seed onto their affine
            # intersection therefore yields a straight line in world space.
            parents = [paths[link['target']] for link in mate['constraints']]
            if (any(p.rate or (p.delta-parents[0].delta).Length > 1.e-10 for p in parents)
                    or (first and ('turn' in first or first['rotation'] != row['rotation']))):
                _unsupported(row)
            path = Path(delta)
        else:
            parent = paths[mate['target']]
            if mate['mode'] in A._COUPLINGS or mate['mode'] in ('cam','symmetry'):
                # Nonlinear drives, moving rails and coupled spin need their
                # own bounds. Do not infer them from the endpoint chord.
                if parent.rate or (parent.delta.Length and mate['mode']=='cam'):
                    _unsupported(row)
                path = Path(delta)
            else:
                # Every other single-target mate has a fixed local frame.
                path = parent
        predicted = path.at(1.).multiply(begin[key])
        if ((predicted.Base-end[key].Base).Length > 1.e-7 or
                not predicted.Rotation.isSame(end[key].Rotation, 1.e-8)):
            _unsupported(row)
        paths[key] = path
    return paths, begin


def _bounds(s):
    b = s.optimalBoundingBox(False,False)
    return ((b.XMin,b.YMin,b.ZMin),(b.XMax,b.YMax,b.ZMax))


def _clip(first, second, velocity):
    """Times of positive AABB overlap in the second body's linear frame."""
    lo, hi = 0., 1.
    for i,v in enumerate(velocity):
        a, b = second[0][i]-first[1][i], second[1][i]-first[0][i]
        if not v:
            if a >= -A._EPS or b <= A._EPS:
                return None
            continue
        x,y = a/v,b/v
        lo, hi = max(lo, min(x,y)), min(hi,max(x,y))
        if hi <= lo:
            return None
    return lo,hi


def _shape(solid, placement):
    placed = solid.copy(False,False)
    placed.Placement = placement.multiply(solid.Placement)
    return placed


def check(rows, shapes, start):
    if not start:
        return
    if any(row['id'] in start and (row['fixed'] or
           (row['mate'] and row['mate']['mode']!='set' and not row['mate'].get('suppressed')))
           for row in rows):
        raise ValueError("Hareket için sabit veya bağlı parçayı serbest bırakın.")
    paths, initial = _paths(rows, shapes, start)
    boxes, envelopes, rates = {}, {}, {}
    for k, path in paths.items():
        box = boxes[k] = _bounds(_shape(shapes[k],initial[k]))
        radius = path.radius(box)
        rates[k] = radius * path.rate
        pad = min(2.*radius, rates[k])
        envelopes[k] = App.BoundBox(*(v+min(d,0.)-pad for v,d in zip(box[0],path.delta)),
                                     *(v+max(d,0.)+pad for v,d in zip(box[1],path.delta)))

    names = {r['id']:r['name'] for r in rows}
    budget = A.MAX_CLASH_CANDIDATES
    for a,b in A._candidate_pairs(envelopes):
        pa,pb = paths[a],paths[b]
        if pa is pb:
            continue
        relative = pa.delta-pb.delta
        speed = relative.Length + rates[a] + rates[b]
        if not speed:
            continue
        def uncertain():
            raise ValueError(f"Hareket reddedildi. {names[a]} ve {names[b]} arasındaki "
                             "çakışma olasılığı dışlanamadı. Hareketi küçük adımlara ayırın.")
        interval = (0.,1.)
        if not pa.rate and not pb.rate:
            interval = _clip(boxes[a],boxes[b],relative)
            if not interval:
                continue
        pending = [(*interval, 0)]
        while pending:
            lo,hi,depth = pending.pop()
            if budget <= 0:
                uncertain()
            budget -= 1
            t = (lo+hi)*.5
            first = _shape(shapes[a], pa.at(t).multiply(initial[a]))
            second = _shape(shapes[b], pb.at(t).multiply(initial[b]))
            volume = A._intersection42(first, second)
            if volume > A._EPS:
                A._guard(rows, [[a,b,volume]], t)
            # For any material point on either body, the relative travel
            # until an endpoint is bounded by rate times half interval.
            # A larger minimum separation certifies the entire interval.
            travel = speed*(hi-lo)*.5
            distance = first.distToShape(second)[0]
            if not math.isfinite(distance):
                uncertain()
            if distance > travel + A._EPS:
                continue
            if depth >= 22 or travel <= A._EPS:
                uncertain()
            pending.extend(((t,hi,depth+1),(lo,t,depth+1)))
