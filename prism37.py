"""Flat end-mill operations for one upright, Z-monotone solid in G54.

Every polyline starts with a vertical feed from safe Z. Distinct islands,
raster intervals and depths are never joined at cutting height.
"""
import math

import FreeCAD as App
import Part

try:
    from shapely import build_area
    from shapely.geometry import LineString, MultiLineString, Polygon
    from shapely.errors import GEOSException
except ImportError:
    build_area = None
    GEOSException = RuntimeError

V = App.Vector
Z = V(0, 0, 1)
EPS = 1e-6
MAX_POINTS = 44_000
MAX_LINES = 4_900
MANY = 'Kontur çok yoğun. Yanal adımı, paso derinliğini veya toleransı büyütün.'
UNSUPPORTED = 'Bu işlem tek yönden erişilen dik duvarlar ve yatay tabanlar gerektirir.'
SMALL = 'Freze çapı ve yan pay bu cebe sığmıyor. Daha küçük freze veya daha az yan pay seçin.'
GEOMETRY_ERRORS = (Part.OCCError, RuntimeError, TypeError, ArithmeticError, GEOSException)


def _geometry(shape):
    if build_area is None:
        raise ValueError('Serbest konturlar için Shapely 2 gereklidir.')
    if (shape is None or shape.isNull() or len(shape.Solids) != 1
            or not shape.isValid() or not shape.Volume > 0):
        raise ValueError('Tek bir geçerli katı seçin.')
    box = shape.optimalBoundingBox(False, False)
    if abs(box.ZMax) > EPS or -box.ZMin < .001:
        raise ValueError('Parça üst düzlemi G54 Z0 konumunda olmalı.')
    faces = shape.Faces
    if len(faces) > 1800:
        raise ValueError(MANY)
    tops, bottom = [], []
    # No downward-facing horizontal surface above the bottom, no slopes.
    # Consequently every column of material spans from the bottom to its
    # first contact from above. There are no hidden voids or undercuts.
    for face in faces:
        s = face.Surface
        if isinstance(s, Part.Plane):
            n = face.normalAt(0, 0)
            if abs(n.z) <= 1e-10:
                continue
            if math.hypot(n.x, n.y) <= 1e-10:
                depth = -face.CenterOfMass.z
                if n.z > 0:
                    tops.append((max(0., round(depth, 7)), face))
                    continue
                if abs(depth + box.ZMin) <= EPS:
                    bottom.append(face)
                    continue
        elif isinstance(s, (Part.Cylinder, Part.SurfaceOfExtrusion)):
            axis = s.Axis if isinstance(s, Part.Cylinder) else s.Direction
            if math.hypot(axis.x, axis.y) <= 1e-10:
                continue
        raise ValueError(UNSUPPORTED)
    if len(bottom) != 1 or not tops:
        raise ValueError(UNSUPPORTED)
    underside = bottom[0].OuterWire
    depth = -bottom[0].CenterOfMass.z
    # Only closed cuts from the top. An exterior step must not be treated
    # as an internal pocket or bridged by a raster through stock.
    level0 = [f for z, f in tops if z <= EPS]
    full = next((f for f in level0 if len(f.Wires) > 1 and
                 abs(f.OuterWire.Length - underside.Length) < .0001), None)
    levels = sorted({0., depth} | {z for z, _ in tops if EPS < z < depth - EPS})
    if len(levels) > 80:
        raise ValueError(MANY)
    return underside, levels, full


def eligible(shape):
    """Geometric candidates. Actual clearance still depends on the chosen tool."""
    try:
        _, _, first = _geometry(shape)
        return ['contour37', 'pocket37'] if first is not None else ['contour37']
    except (ValueError,) + GEOMETRY_ERRORS:
        return []


def _polygon(wire, error):
    if not wire.isClosed() or wire.Length > 200000 or len(wire.Edges) > 4000:
        raise ValueError('Kapalı ve işlenebilir bir kontur bulunamadı.')
    # OCC samples each original edge and includes line/arc junctions.
    pts = wire.discretize(Deflection=error)
    if len(pts) > MAX_POINTS:
        raise ValueError(MANY)
    if len(pts) < 4 or (pts[-1] - pts[0]).Length > EPS:
        raise ValueError('Kesit sınırı kapanmıyor.')
    p = Polygon([(v.x, v.y) for v in pts[:-1]])
    if not p.is_valid or p.area <= EPS:
        raise ValueError('Kesit sınırı kendiyle kesişiyor veya çok küçük.')
    return p


def _rooms(shape, outline, depth, error):
    """Nested cross sections alternate between cavities and solid islands."""
    wires = shape.slice(Z, -depth)
    if not wires or len(wires) > 256:
        raise ValueError('Cep kesitleri ayrılamadı.')
    rings = sorted((_polygon(w, error) for w in wires), key=lambda p: -p.area)
    outer = rings[0]
    if (outer.boundary.hausdorff_distance(outline.boundary) > 3*error or
            any(not outer.contains_properly(h) for h in rings[1:])):
        raise ValueError('Açık veya kademeli dış duvar bu cep işlemine uygun değil.')
    if len(rings) == 1:
        return []
    if sum(len(r.exterior.coords) for r in rings) > MAX_POINTS:
        raise ValueError(MANY)
    cavities = build_area(MultiLineString([p.exterior for p in rings[1:]]))
    if not cavities.is_valid or cavities.is_empty:
        raise ValueError('Cep ve ada sınırları doğrulanamadı.')
    rooms = [cavities] if cavities.geom_type == 'Polygon' else list(cavities.geoms)
    if sum(1 + len(p.interiors) for p in rooms) != len(rings) - 1:
        raise ValueError('Bir cep sınırı kesitte kayboldu.')
    return sorted(rooms, key=lambda p: p.bounds)


def _offset(poly, radius, tolerance, pocket):
    # Reserve a margin for both the CAD tessellation and GEOS arc chords.
    guard = max(.012, min(.04, .60*tolerance))
    dist = radius + guard
    sag = min(guard / 9, dist / 20)
    count = max(8, math.ceil(math.pi / (4 * math.acos(1 - sag / dist))))
    if count > 1400:
        raise ValueError(MANY)
    offset = poly.buffer(-dist if pocket else dist, quad_segs=count)
    if (offset.geom_type != 'Polygon' or offset.is_empty or not offset.is_valid
            or len(offset.interiors) != len(poly.interiors)):
        raise ValueError(SMALL if pocket else 'Freze bu dış konturun dar girintilerine erişemiyor.')
    if sum(len(w.coords) for w in [offset.exterior, *offset.interiors]) > MAX_POINTS:
        raise ValueError(MANY)
    # A square inside corner leaves a radius-sized fillet (sqrt(2) times
    # the offset to its vertex). Do not silently bridge deeper narrow slots.
    if poly.boundary.hausdorff_distance(offset.boundary) > 1.5 * dist:
        raise ValueError('Dar girintiye erişilemiyor. Freze çapını veya yan payı azaltın.')
    return offset


def _raster(poly, pitch, axis):
    x0, y0, x1, y1 = poly.bounds
    across = axis == 'x'
    a, b = (y0, y1) if across else (x0, x1)
    count = max(1, math.ceil((b-a) / pitch))
    if count > MAX_LINES or count * (len(poly.exterior.coords)+sum(len(r.coords) for r in poly.interiors)) > 12000000:
        raise ValueError(MANY)
    for i in range(count):
        row = a + (i+.5) * (b-a) / count
        endpoints = [(x0-1, row), (x1+1, row)] if across else [(row, y0-1), (row, y1+1)]
        clipped = LineString(endpoints).intersection(poly)
        pieces = [clipped] if not hasattr(clipped, 'geoms') else list(clipped.geoms)
        pieces.sort(key=lambda p: p.bounds[0 if across else 1], reverse=bool(i%2))
        for segment in pieces:
            if segment.length <= 1e-6:
                continue
            if segment.geom_type != 'LineString':
                raise ValueError('Cep tarama aralığı hesaplanamadı.')
            xy = list(segment.coords)
            if (xy[-1] < xy[0]) != bool(i%2):
                xy.reverse()
            yield xy
    for ring in [*poly.interiors, poly.exterior]:
        yield list(ring.coords)


def _cuts(poly, radius, tolerance, pitch, pocket, axis):
    offset = _offset(poly, radius, tolerance, pocket)
    raw = _raster(offset, pitch, axis) if pocket else [list(offset.exterior.coords)]
    curves, cost = [], 0
    for row in raw:
        line = [(round(x, 6), round(y, 6)) for x, y in row]
        cost += len(line)+3
        if cost > MAX_POINTS or len(curves) >= MAX_LINES:
            raise ValueError(MANY)
        curves.append(line)
    # Check the complete rounded segments, not just the CL vertices.
    sweep = MultiLineString(curves)
    if (sweep.distance(poly.boundary) < radius+.008 or
            (pocket and not poly.covers(sweep)) or
            (not pocket and not poly.disjoint(sweep))):
        raise ValueError('Takım ile parça arasında gerekli boşluk doğrulanamadı.')
    return curves, cost


def _paths(shape, setup):
    op = setup.get('op')
    if op not in ('contour37', 'pocket37'):
        raise ValueError('Dış kontur veya serbest cep seçin.')
    pocket = op == 'pocket37'
    size, step = setup['tool'], setup['stepdown']
    allowance, tol, pct = setup['allowance'], setup['tolerance'], setup['stepover']
    if not (0 < size <= 1000 and .001 <= step <= 10000 and
            0 <= allowance <= 10000 and 5 <= pct <= 80 and .02 <= tol <= .25):
        raise ValueError('Takım, tolerans ve paso ayarlarını kontrol edin.')
    axis = setup.get('axis', 'x')
    if axis not in ('x','y'):
        raise ValueError('Tarama yönü X veya Y olmalı.')
    base, levels, top = _geometry(shape)
    requested_step = step
    step = min(step, size / 2)
    error = min(.003, tol / 12)
    outline = _polygon(base, error)
    radius, pitch = size/2 + allowance, size*pct/100
    if pocket and top is None:
        raise ValueError('Üstten açılan kapalı cep bulunamadı.')
    intervals = zip(levels, levels[1:]) if pocket else [(0., levels[-1])]
    lines, cost, intervals_used = [], 0, []
    for start, end in intervals:
        regions = _rooms(shape, outline, (start+end)/2, error) if pocket else [outline]
        if not regions:
            break
        intervals_used.append((start,end))
        n = math.ceil((end-start)/step - 1e-10)
        if n < 1 or n > MAX_LINES:
            raise ValueError(MANY)
        layer = []
        for poly in regions:
            rows, points = _cuts(poly, radius, tol, pitch, pocket, axis)
            cost += points * n
            if cost > MAX_POINTS or len(lines) + n*(len(layer)+len(rows)) > MAX_LINES:
                raise ValueError(MANY)
            layer.extend(rows)
        for i in range(1,n+1):
            # Round toward the stock surface to avoid cutting below a flat floor.
            z = -math.floor((start + (end-start)*i/n) * 1e6 + 1e-7) / 1e6
            lines.extend([[(x,y,z) for x,y in curve] for curve in layer])
    if not lines:
        raise ValueError('Takımın erişebildiği kapalı cep bulunamadı.')
    warnings = ['Dik dalış için merkezden kesen düz uçlu freze gerekir.',
                'İç köşelerde takım yarıçapı ve tolerans nedeniyle malzeme kalabilir.']
    if any(min(requested_step, b-a) > step+EPS for a,b in intervals_used):
        warnings.append('Dik dalışta paso derinliği takım yarıçapıyla sınırlandı.')
    if not pocket:
        warnings.append('Yalnız dış sınır işlenir. Tam derinlikte parça ayrılabilir. Bağlama köprüleri eklenmedi.')
    return dict(lines=lines, warnings=warnings)


def paths(shape, setup):
    try:
        return _paths(shape, setup)
    except (KeyError,) + GEOMETRY_ERRORS as exc:
        raise ValueError('Serbest kontur hesaplanamadı. Kesitleri ve takım ayarlarını kontrol edin.') from exc

