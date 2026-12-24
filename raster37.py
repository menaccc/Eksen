"""Upper-surface, three-axis finishing paths for a ball end mill in the local CAM frame.

The cutter's centre is offset against the model, not the unmachined stock. The
caller handles the lead-ins and links between the independently plungable lines.
"""
import math

import numpy as np
import shapely
from opencamlib import ocl

MAX_TRIANGLES = 150_000
MAX_SAMPLES = 300_000
MAX_ROWS = 4000
MAX_MOTIONS = 44_500


def triangles(shape, deflection):
    """Get a fresh, closed triangulation without touching display tessellations."""
    import MeshPart
    if not math.isfinite(deflection) or deflection < 0.0005:
        raise ValueError("Yüzey toleransı çok küçük.")
    if (shape is None or shape.isNull() or len(shape.Solids) != 1 or
            not shape.isValid() or not shape.Volume > 0):
        raise ValueError("Yüzey işleme için tek bir geçerli katı parça gerekiyor.")
    mesh = MeshPart.meshFromShape(Shape=shape.copy(True, False), LinearDeflection=deflection,
                                  AngularDeflection=0.2, Relative=False)
    if mesh.CountFacets > MAX_TRIANGLES:
        raise ValueError("Yüzey ağı çok yoğun. Toleransı artır veya geometriyi sadeleştir.")
    if not mesh.CountFacets or not mesh.isSolid():
        raise ValueError("Katının kapalı yüzey ağı doğrulanamadı.")
    points, faces = mesh.Topology
    tris = np.asarray(points, dtype=np.float64)[np.asarray(faces, dtype=np.intp)]
    if tris.shape[1:] != (3, 3) or not np.isfinite(tris).all():
        raise ValueError("Yüzey ağında geçersiz noktalar var.")
    return tris


def footprint(tris):
    """Orthographic footprint, excluding through voids but including pocket floors."""
    # A closed, coherently oriented surface has an up-facing triangle at
    # every XY position in the interior of its projection. Overhangs may
    # overlap, hence a true union rather than a coverage-only shortcut.
    normals = np.cross(tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0])
    above = tris[normals[:, 2] > 1.e-12, :, :2]
    outline = shapely.union_all(shapely.polygons(above))
    if outline.is_empty or not outline.is_valid or outline.area < 1.e-6:
        raise ValueError("Üst görünüşten kapalı bir işleme sınırı çıkarılamadı.")
    return outline


def surface(tris):
    """OpenCAMLib's surface is shared by all drop batches within one operation."""
    stl = ocl.STLSurf()
    for triangle in tris:
        stl.addTriangle(ocl.Triangle(*(ocl.Point(*p) for p in triangle)))
    return stl


def drop(stl, cutter, xy, floor):
    """Tip heights for XY pairs in input order. No contact leaves z at floor."""
    # Boost.Python stores raw references. Keep both cutter and surface alive
    # until after run() and result extraction, including small retry batches.
    batch = ocl.BatchDropCutter()
    batch.setCutter(cutter)
    batch.setSTL(stl)
    batch.setThreads(2)
    count = 0
    for x, y in xy:
        count += 1
        if count > MAX_SAMPLES:
            raise ValueError("Fazla yüzey örneği gerekiyor. Yanal adımı veya toleransı artır.")
        batch.appendPoint(ocl.CLPoint(x, y, floor))
    if not count:
        return []
    batch.run()
    result = [p.z for p in batch.getCLPoints()]
    if len(result) != count or not all(map(math.isfinite, result)):
        raise ValueError("Takımın yüzey temasları doğrulanamadı.")
    return result


def _line_parts(geom):
    if geom.is_empty:
        return
    if geom.geom_type == "LineString":
        yield geom
    elif geom.geom_type in ("MultiLineString", "GeometryCollection"):
        for g in geom.geoms:
            yield from _line_parts(g)


def _rows(tris, inset, pitch, axis):
    mask = footprint(tris).buffer(-inset)
    if mask.is_empty:
        raise ValueError("Üst sınır tarama için çok dar. Toleransı azalt.")
    x0, y0, x1, y1 = mask.bounds
    lo, hi = (y0, y1) if axis == 0 else (x0, x1)
    n = max(1, math.ceil((hi-lo) / pitch))
    if n >= MAX_ROWS:
        raise ValueError("Çok fazla tarama sırası gerekiyor. Yanal adımı artır.")
    count = 0
    for j in range(n+1):
        value = lo + (hi-lo) * j/n
        xy = [(x0-1, value), (x1+1, value)] if not axis else [(value, y0-1), (value, y1+1)]
        cuts = mask.intersection(shapely.LineString(xy))
        spans = sorted(_line_parts(cuts), key=lambda line: line.bounds[axis], reverse=bool(j%2))
        for span in spans:
            if span.length < .005:
                continue
            p, q = span.coords[0], span.coords[-1]
            if (q[axis] < p[axis]) != bool(j%2):
                p, q = q, p
            count += 1
            if count > MAX_ROWS:
                raise ValueError("Tarama çok fazla kesime ayrılıyor. Yanal adımı artır.")
            yield p, q


def _sample(stl, cutter, spans, max_step, floor, lift):
    """Batch a regular grid, then subdivide steep portions in three dimensions."""
    rows, xy = [], []
    for p, q in spans:
        count = max(1, math.ceil(math.dist(p, q) / max_step))
        if count + len(xy) + 1 > MAX_SAMPLES:
            raise ValueError("Tarama çok yoğun. Yanal adımı veya toleransı artır.")
        rows.append(count+1)
        xy.extend((p[0] + (q[0]-p[0])*i/count, p[1] + (q[1]-p[1])*i/count)
                  for i in range(count+1))

    def probe(coords):
        heights = drop(stl, cutter, coords, floor)
        if any(z <= floor + .001 or z > .001 for z in heights):
            raise ValueError("Tarama sırasında yüzey teması kayboldu. İşleme yönünü değiştir.")
        return [(x, y, z + lift) for (x, y), z in zip(coords, heights)]

    points = probe(xy)
    samples, lines, idx = len(points), [], 0
    for length in rows:
        lines.append(points[idx:idx+length])
        idx += length
    for _ in range(9):
        pending = []
        for i, row in enumerate(lines):
            for j, (a, b) in enumerate(zip(row, row[1:])):
                if math.dist(a, b) > max_step and math.hypot(a[0]-b[0], a[1]-b[1]) > .006:
                    pending.append((i, j, ((a[0]+b[0])/2, (a[1]+b[1])/2)))
        if not pending:
            break
        samples += len(pending)
        if samples > MAX_SAMPLES:
            raise ValueError("Dik yüzeyler için çok fazla nokta gerekiyor. Toleransı artır.")
        new_points = probe([p[2] for p in pending])
        extras = {}
        for (i, j, _), p in zip(pending, new_points):
            extras.setdefault(i, {})[j] = p
        for i, insertions in extras.items():
            revised = []
            for j, p in enumerate(lines[i]):
                revised.append(p)
                if j in insertions:
                    revised.append(insertions[j])
            lines[i] = revised
    return lines, samples


def _simplify(points, axis, budget):
    # Every point lies on this scanline. A line joining two retained points
    # must be within the Z budget at *all* intervening vertices. Linear
    # interpolation then gives the same bound over every intervening span.
    stack = [(0, len(points)-1)]
    keep = [points[0]]
    while stack:
        a, b = stack.pop()
        if b-a > 512:
            split = (a+b)//2
        else:
            start, end = points[a], points[b]
            slope = (end[2]-start[2]) / (end[axis]-start[axis])
            worst, split = budget, None
            for k in range(a+1, b):
                p = points[k]
                dz = abs(p[2]-start[2] - slope * (p[axis]-start[axis]))
                if dz > worst:
                    worst, split = dz, k
            if split is None:
                keep.append(end)
                continue
        stack.extend(((split, b), (a, split)))
    return keep


def paths(shape, setup):
    """Return independent ball-tip cutting lines in local G54, no interline links."""
    diameter = setup["tool"]
    fraction = setup.get("stepover", 25)
    tol = setup.get("tolerance", .05)
    allowance = setup.get("allowance", 0)
    direction = setup.get("axis", "x")
    if (not all(math.isfinite(v) for v in (diameter, fraction, tol, allowance)) or
            diameter <= 0 or allowance < 0 or not 5 <= fraction <= 80 or
            not .02 <= tol <= .25 or direction not in ("x", "y")):
        raise ValueError("Küre uçlu takım, yön veya tarama adımı geçersiz.")
    axis = 0 if direction == "x" else 1
    box = shape.optimalBoundingBox(False, False)
    if abs(box.ZMax) > 1.e-5 or box.ZLength <= 1.e-5:
        raise ValueError("CAM üst düzlemi katının en üst seviyesinde olmalı.")
    # If a sphere of radius r at an interpolated centre C(t) hits a point P,
    # at least one endpoint centre lies within sqrt(r² + L²/4) of P. This
    # follows from the weighted average of the two squared distances to P.
    # It holds for every upward vertical translation too (the cylinder).
    # Inflate for that chord deviation, surface tessellation and NC rounding.
    mesh_tol = tol * .2
    r = diameter/2 + allowance + 2*mesh_tol + .012
    inflated = r + .45*tol
    step = .95 * 2 * math.sqrt(inflated**2 - r**2)
    budget = .1*tol
    lift = inflated - diameter/2 + budget + .002
    tris = triangles(shape, mesh_tol)
    stl = surface(tris)
    cutter = ocl.BallCutter(2*inflated, box.ZLength + 4*inflated + 2)
    spans = _rows(tris, 2*mesh_tol+.002, diameter*fraction/100, axis)
    rows, count = _sample(stl, cutter, spans, step, box.ZMin - 2*inflated - 1, lift)
    motions, splits, lines = 0, 0, []
    for row in rows:
        start = 0
        for end in range(1, len(row)+1):
            if end < len(row):
                if math.dist(row[end-1], row[end]) <= step:
                    continue
                # A nearly vertical discontinuity is not a ramp. The caller
                # must retract and approach the next run from clearance Z.
                splits += 1
            if end-start >= 2:
                path = _simplify(row[start:end], axis, budget)
                if any(p[2] < -.001 for p in path):
                    lines.append(path)
                    motions += len(path) + 4
                    if motions > MAX_MOTIONS or len(lines) > MAX_ROWS:
                        raise ValueError("Takım yolu çok uzun. Yanal adımı veya toleransı artır.")
            start = end
    if not lines:
        raise ValueError("Bu yönde üst yüzeyde işlenecek derinlik bulunamadı. Parçayı çevir veya başka bir işlem seç.")
    warnings = ["Küre uçlu finiş yalnızca üstten erişilen yüzeyleri tarar. Önceden kaba işlenmiş stok gerekir."]
    if splits:
        warnings.append("Dik geçişlerde yollar ayrıldı. Dar cepler ve duvar diplerinde talaş kalabilir.")
    return dict(lines=lines, warnings=warnings, samples=count, triangles=len(tris), splits=splits)
