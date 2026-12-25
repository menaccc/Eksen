"""Planar infill and build-plate supports. Coordinates are in millimetres."""
import math

import numpy as np
import shapely as sh

_EMPTY = sh.Polygon()
_MAX_VERTICES = 450_000
_MAX_BRANCHES = 640
_MAX_SUPPORT_VERTICES = 5_000_000


def _parallel(bounds, step, angle, phase=0., solid=False, edge_rows=False):
    """Parallel lines in plate coordinates. A partial solid band gets a centered line."""
    x0, y0, x1, y1 = bounds
    u = np.array([math.cos(angle), math.sin(angle)])
    u[np.abs(u) < 1e-12] = 0
    v = np.array([-u[1], u[0]])
    center = np.array([x0+x1, y0+y1]) * .5
    half = np.array([x1-x0, y1-y0]) * .5
    reach = np.abs(u) @ half + 1.
    radius = np.abs(v) @ half
    if solid and edge_rows and 2*radius >= .8*step:
        # A roof has no perimeter. Its region is already inset half a bead.
        # Place the first and last lines there, without another half-band.
        # Allow for slight corner protrusions and rounding at the clipping edge.
        edge = radius - .05*step
        offsets = np.linspace(-edge, edge, round(2*edge/step)+1)
    elif solid:
        # The planner places this region just inside the innermost wall.
        # Allocate a half-band on each side instead of doubling those edges.
        n = max(1, round(2*radius / step))
        offsets = (np.arange(n) - (n-1)*.5)*(2*radius/n)
    else:
        offset = (phase - center @ v) % step
        offsets = np.arange(math.ceil((-radius-offset)/step),
                            math.floor((radius-offset)/step)+1)*step + offset
    mid = center + offsets[:, None] * v
    return np.stack([mid - reach*u, mid + reach*u], axis=1)


def _gyroid(bounds, spacing, z):
    """Intersect sin(x)cos(y)+sin(y)cos(z)+sin(z)cos(x)=0 with a horizontal plane.

    Solve for the coordinate whose sinusoid has nonzero amplitude everywhere.
    A period contains two strands with combined mean length ~2.45 periods.
    """
    period = 2.45*spacing
    unit = period / math.tau
    sz, cz = math.sin(z/unit), math.cos(z/unit)
    solve_x = abs(sz) > abs(cz)
    x0, y0, x1, y1 = bounds
    u0, u1, v0, v1 = (y0, y1, x0, x1) if solve_x else (x0, x1, y0, y1)
    step = min(2., period/10, max(.28, period/24))
    n = max(2, math.ceil((u1-u0) / step) + 1)
    u = np.linspace(u0, u1, n)
    s, c = np.sin(u/unit), np.cos(u/unit)
    a, b, rhs = (c, sz, -s*cz) if solve_x else (cz, s, -sz*c)
    phi = np.unwrap(np.arctan2(b, a))
    alpha = np.arcsin(np.clip(rhs/np.hypot(a, b), -1, 1))
    waves = []
    for branch in (alpha-phi, math.pi-alpha-phi):
        base = unit*branch
        first = math.ceil((v0-base.max()) / period)
        last = math.floor((v1-base.min()) / period)
        if (len(waves) + last-first+1)*n > _MAX_VERTICES:
            raise ValueError('Gyroid deseni çok yoğun. Dolguyu azaltın veya düz dolgu seçin.')
        waves.extend(base + k*period for k in range(first, last+1))
    if not waves:
        return np.empty((0, 2, 2))
    waves.sort(key=lambda w: w[n//2])
    v = np.stack(waves)
    u = np.broadcast_to(u, v.shape)
    return np.stack((v, u) if solve_x else (u, v), axis=-1)


def _clip(region, rows, min_length):
    # Keep the order and direction of each pass. Clipping each row independently
    # avoids splitting grid intersections and avoids extruding across holes.
    if not len(rows):
        return []
    if len(rows)*rows.shape[1] > _MAX_VERTICES:
        raise ValueError('Dolgu deseni sınırı aşıyor.')
    rows[1::2] = rows[1::2, ::-1].copy()
    # Bound memory for models with a large number of holes and short segments.
    batch = max(1, min(len(rows), _MAX_VERTICES//max(1, sh.get_num_coordinates(region))))
    chunks, count = [], 0
    for start in range(0, len(rows), batch):
        paths = sh.intersection(sh.linestrings(rows[start:start+batch]), region)
        parts = sh.get_parts(paths)
        pieces = parts[(sh.get_type_id(parts) == sh.GeometryType.LINESTRING) &
                       (sh.length(parts) >= min_length)]
        if not len(pieces):
            continue
        count += sh.get_num_coordinates(pieces).sum()
        if count > _MAX_VERTICES:
            raise ValueError('Katman çok karmaşık. Modeli sadeleştirin.')
        chunks.append(pieces)
    if not chunks:
        return []
    pieces = np.concatenate(chunks)
    if region.geom_type == 'MultiPolygon':
        # Finish one disconnected part before travelling to the next one.
        tree = sh.STRtree(sh.get_parts(region))
        ids = tree.nearest(sh.line_interpolate_point(pieces, .5, normalized=True))
        pieces = pieces[np.argsort(ids, kind='stable')]
    xy, ids = sh.get_coordinates(pieces, return_index=True)
    cuts = np.flatnonzero(np.diff(ids)) + 1
    return [list(map(tuple, line.tolist())) for line in np.split(xy, cuts)]


def fill(region, pitch, density, pattern, index, z, *, edge_rows=False):
    """Clip infill to an already inset centerline region. Never connect across voids."""
    if (not (.05 <= pitch <= 20 and 0 <= density <= 100 and math.isfinite(z))
            or pattern not in ('rectilinear', 'gyroid', 'grid', 'cubic')):
        raise ValueError('Geçersiz dolgu ayarı.')
    if density == 0 or region.is_empty or region.area <= 0:
        return []
    bounds = region.bounds
    if max(bounds[2]-bounds[0], bounds[3]-bounds[1]) > 260:
        raise ValueError('Dolgu bölgesi tabla sınırını aşıyor.')
    spacing = pitch * 100 / max(density, .001)
    if density == 100 or pattern == 'rectilinear':
        groups = [_parallel(bounds, spacing, (index % 2)*math.pi/2,
                            solid=density == 100, edge_rows=edge_rows)]
    elif pattern == 'grid':
        groups = [_parallel(bounds, 2*spacing, a) for a in (0., math.pi/2)]
    elif pattern == 'cubic':
        # Orthogonal planes whose normals make equal angles with the Z axis.
        groups = [_parallel(bounds, 3*spacing, i*math.tau/3, -z/math.sqrt(2))
                  for i in range(3)]
    else:
        groups = [_gyroid(bounds, spacing, z)]
    return [path for rows in groups for path in _clip(region, rows, .25*pitch)]


def _offset(shape, distance):
    return sh.buffer(shape, distance, quad_segs=3) if not shape.is_empty else _EMPTY


def _tips(roof, width):
    """Each occupied cell gets a branch. Narrow roofs also get support."""
    x0, y0, x1, y1 = roof.bounds
    step = max(4.0, 8*width)
    xs = np.arange(x0, x1, step)
    ys = np.arange(y0, y1, step)
    if len(xs)*len(ys) > _MAX_BRANCHES:
        return None
    x, y = np.meshgrid(xs, ys)
    tiles = sh.box(x, y, x+step, y+step).ravel()
    parts = sh.get_parts(sh.intersection(tiles, roof))
    parts = parts[sh.area(parts) > .1*width*width]
    if not len(parts) or len(parts) > _MAX_BRANCHES:
        return None
    pts = sh.get_coordinates(sh.point_on_surface(parts))
    # Merge nearby tips towards the center of their group as Z decreases.
    _, group = np.unique(np.floor(pts/(3*step)), axis=0, return_inverse=True)
    group = group.ravel()
    sums = np.zeros((group.max()+1, 2))
    np.add.at(sums, group, pts)
    centers = sums/np.bincount(group)[:, None]
    return np.column_stack((pts, centers[group]))


def _branches(active, keepout, height, width, k):
    here, goal = active[:, :2], active[:, 2:]
    delta = goal-here
    ratio = np.minimum(1, (.60*height)/np.maximum(1e-9, np.linalg.norm(delta, axis=1)))
    proposed = here + ratio[:, None]*delta
    proposed[ratio == 1] = goal[ratio == 1]
    # A blocked branch continues straight down. The cumulative mask below
    # each height guarantees a vertical route to the plate at every step.
    if not keepout.is_empty:
        unsafe = sh.intersects_xy(keepout, proposed[:, 0], proposed[:, 1])
        proposed[unsafe] = here[unsafe]
    active = np.unique(np.column_stack((proposed, goal)), axis=0)
    radius = max(1.45, 2.8*width) + max(0., 1.6-k*height)*.65
    trunk = sh.buffer(sh.MultiPoint(active[:, :2]), radius, quad_segs=4)
    return active, trunk


def interface_layers(height, smooth):
    """Whole empty layers, then dense layers, using the same Z grid as the part."""
    return max(1, round(.20/height)), max(3 if smooth else 2, math.ceil(.45/height))


def supports(layers, height, width, mode, check=None, *, smooth=False):
    """Return disjoint (bulk, dense roof) physical regions, growing from the bed."""
    if mode not in ('none', 'normal', 'tree') or not (.05 <= height <= 1 and .1 <= width <= 2):
        raise ValueError('Geçersiz destek ayarı.')
    n = len(layers)
    out = [(_EMPTY, _EMPTY)] * n
    gap, depth = interface_layers(height, smooth)
    if mode == 'none' or n <= gap+1:
        return out
    vertices = 0

    def account(shape):
        nonlocal vertices
        vertices += sh.get_num_coordinates(shape)
        if vertices > _MAX_SUPPORT_VERTICES:
            raise ValueError('Destek geometrisi çok karmaşık. Modeli sadeleştirin veya yönünü değiştirin.')

    # Detect overhangs steeper than 45 degrees. Ignore tiny contour noise.
    roofs = {}
    for i in range(gap+1, n):
        if check is not None:
            check()
        top = layers[i]
        if top.is_empty or top == layers[i-1]:
            continue
        unsupported = top.difference(_offset(layers[i-1], height+.01))
        if unsupported.is_empty:
            continue
        core = _offset(unsupported, -.20*width)
        if not core.is_empty:
            roofs[i-1-gap] = _offset(core, .80*width)
            account(roofs[i-1-gap])
    if not roofs:
        return out
    # Block projections of lower solids, including a side clearance. Reuse
    # unchanged footprints on vertical walls rather than buffering every layer.
    clear = max(.25, .65*width)
    footprint = keepout = _EMPTY
    blocked = []
    limit = max(roofs)
    for i, layer in enumerate(layers[:limit+1]):
        if check is not None:
            check()
        if not layer.is_empty and (not i or layer != layers[i-1]) and not footprint.covers(layer):
            footprint = sh.simplify(footprint.union(layer), .005)
            keepout = _offset(footprint, clear+.006)
            account(keepout)
        blocked.append(keepout)
    pending = {}
    columns = _EMPTY
    active = np.empty((0, 4))
    for k in range(limit, -1, -1):
        if check is not None:
            check()
        mask = blocked[k]
        if k in roofs:
            roof = roofs[k].difference(mask)
            if not roof.is_empty and roof.area > .1*width**2:
                pending[k-depth] = roof
        trunk = _EMPTY
        if k in pending:
            new = pending.pop(k)
            tips = _tips(new, width) if mode == 'tree' else None
            if tips is not None and len(active)+len(tips) <= _MAX_BRANCHES:
                active = np.vstack((active, tips))
            else:
                # Wide roofs are more stable and cheaper as ordinary supports.
                columns = columns.union(new)
        if len(active):
            active, trunk = _branches(active, mask, height, width, k)
        interface = sh.union_all(list(pending.values())) if pending else _EMPTY
        bulk = columns.union(trunk) if not trunk.is_empty else columns
        if not bulk.is_empty:
            if k == 0 and not columns.is_empty:
                bulk = _offset(bulk, width)
            if not mask.is_empty:
                bulk = bulk.difference(mask)
            if not interface.is_empty:
                bulk = bulk.difference(interface)
        out[k] = bulk, interface
        account(bulk)
        account(interface)
    return out
