"""Conservative swept-cutter test against a fresh mesh of the finished solid.

Each *complete* commanded linear span is checked, including plunges and
retracts. No time samples. The tool is extended to +Z at full diameter.
This checks final-part gouging, not stock, fixtures, holders or machine travel.
"""
import math
import Part
import MeshPart
import numpy as np
import shapely as geo

_DEFLECTION = 0.0025
_CURVE_PAD = 2 * _DEFLECTION
_EPS = 0.000015       # MeshPart stores coordinates at float32 precision.
_MAX_TRIANGLES = 240000
_MAX_PAIRS = 12000000
_LIMIT = 'Geometrik kontrol çok büyük. Daha kısa bir işleme bölgesi veya daha büyük yanal adım seçin.'


def _mesh(shape):
    # Discard any display triangulation. Absolute deflection is in millimetres.
    part = shape.cleaned()
    faces = part.Faces
    mesh = MeshPart.meshFromShape(Shape=part, LinearDeflection=_DEFLECTION,
                                  AngularDeflection=.18, Relative=False, Segments=True)
    if mesh.CountFacets > _MAX_TRIANGLES:
        raise ValueError(_LIMIT)
    if not mesh.CountFacets or not mesh.isSolid() or mesh.countSegments() != len(faces):
        raise ValueError('Katı yüzeylerinin tamamı doğrulanamadı.')
    vs, fs = mesh.Topology
    triangles = np.asarray(vs, dtype=float)[fs]
    if not np.isfinite(triangles).all():
        raise ValueError('Parça üzerinde geçersiz bir yüz bulundu.')
    pad = np.full(len(triangles), _CURVE_PAD)
    for index, face in enumerate(faces):
        indices = mesh.getSegment(index)
        if not indices:
            raise ValueError('Parça üzerinde doğrulanamayan bir yüz bulundu.')
        # Preserve exact tangency to planar floors and prismatic walls.
        if isinstance(face.Surface, Part.Plane):
            pad[list(indices)] = 0
    return triangles, pad


def _clip(tri, z):
    """Project triangles above a flat tip, clipping to the swept Z half-space."""
    n = len(tri)
    xy = tri[:, [0, 1, 2, 2], :2].copy()
    top = tri[:, :, 2] > z[:, None]
    count = top.sum(axis=1)
    # A clipped triangle has either three or four vertices. Keep a duplicated
    # vertex for triangles, including vertical walls projected to line segments.
    for k in (1, 2):
        idx = np.flatnonzero(count == k)
        if not len(idx):
            continue
        first = (top[idx] if k == 1 else ~top[idx]).argmax(axis=1)
        a = tri[idx, first]
        b = tri[idx, (first+1) % 3]
        c = tri[idx, (first+2) % 3]
        def cross(v):
            t = (z[idx]-a[:, 2]) / (v[:, 2]-a[:, 2])
            return a[:, :2] + (v[:, :2]-a[:, :2]) * t[:, None]
        ab, ac = cross(b), cross(c)
        points = (a[:, :2], ab, ac, ac) if k == 1 else (b[:, :2], c[:, :2], ac, ab)
        xy[idx] = np.stack(points, axis=1)
    return xy


def _dot(a, b):
    return np.einsum('ij,ij->i', a, b)


def _nearest(offset, edge):
    # Closest point to the origin on offset + [0,1] * edge.
    t = np.clip(-_dot(offset, edge) / np.maximum(_dot(edge, edge), 1e-30), 0, 1)
    return offset + t[:, None] * edge


def _unresolved(a, b, tri, radius, ball):
    """Return pairs with no proven separation axis.

    For the ball the entire swept cutter is a segment of sphere centres,
    extruded upward and dilated by the radius. A separating normal therefore
    has nonnegative Z. For a flat tool the clipped XY problem is a capsule
    against a convex polygon. A proposed normal is accepted only when the
    whole segment and *all* polygon vertices satisfy the support inequality.
    """
    diff = a[:, None, :] - tri
    travel = b - a
    live = np.arange(len(a))
    def discard(axis):
        nonlocal live, diff, travel, radius
        norm = _dot(axis, axis)
        n = axis.shape[1]
        gap = (np.einsum('ijk,ik->ij', diff[:, :, :n], axis).min(axis=1)
               + np.minimum(0, _dot(travel[:, :n], axis)))
        clear = (norm > 1e-24) & (gap >= radius * np.sqrt(norm))
        if n == 3:
            clear &= axis[:, 2] >= 0
        if clear.any():
            keep = ~clear
            live, diff, travel, radius = live[keep], diff[keep], travel[keep], radius[keep]
        return len(live) == 0

    if ball:
        # Face/segment and edge/edge directions of the undilated hull.
        normal = np.cross(diff[:, 1]-diff[:, 0], diff[:, 2]-diff[:, 0])
        normal[normal[:, 2] < 0] *= -1
        if discard(normal):
            return live
        for i in range(3):
            normal = np.cross(travel, diff[:, i]-diff[:, i-1])
            normal[normal[:, 2] < 0] *= -1
            if discard(normal):
                return live

    # Remaining closest features are vertex/edge or vertex/vertex. Horizontal
    # normals also test the full cylindrical shank above the ball centre.
    for d in ((3, 2) if ball else (2,)):
        for i in range(tri.shape[1]):
            if discard(_nearest(diff[:, i, :d], travel[:, :d])):
                return live
            for end in (0, 1):
                edge = diff[:, i, :d] - diff[:, i-1, :d]
                if discard(_nearest(diff[:, i-1, :d] + end * travel[:, :d], edge)):
                    return live
    return live


def _essential(a, b, allowance, top, ball):
    """Prune only spans whose entire cutter sweeps are already covered."""
    depth = np.minimum(a[:, 2], b[:, 2])
    keep = depth < top + _CURVE_PAD + allowance
    # Vertical travel to/from the end of a cutting line is contained in the
    # +Z shank of that same endpoint. Keep isolated vertical moves.
    horizontal = (a[:, :2] != b[:, :2]).any(axis=1)
    keep[1:] &= horizontal[1:] | ~horizontal[:-1] | (depth[1:] < a[1:, 2])
    keep[:-1] &= horizontal[:-1] | ~horizontal[1:] | (depth[:-1] < b[:-1, 2])
    ids = np.flatnonzero(keep)
    if ball or not len(ids):
        return ids
    # A deeper flat pass dominates all shallower passes over the *same*
    # undirected XY segment. Compare both endpoints, not the bounding box:
    # opposite diagonals of a rectangle must remain distinct.
    ids = ids[np.argsort(depth[ids], kind='stable')]
    p, q = a[ids, :2], b[ids, :2]
    flip = (p[:, 0] > q[:, 0]) | ((p[:, 0] == q[:, 0]) & (p[:, 1] > q[:, 1]))
    xy = np.concatenate((p, q), axis=1)
    xy[flip] = xy[flip][:, [2, 3, 0, 1]]
    _, first = np.unique(xy, axis=0, return_index=True)
    return np.sort(ids[first])


def check(shape, setup, moves):
    """Raise on any collision or unverified span. All coordinates are G54 mm."""
    op = setup.get('op')
    ball = op == 'surface37'
    if op not in ('surface37', 'contour37', 'pocket37', 'rough37'):
        raise ValueError('Bilinmeyen takım geometrisi.')
    r = setup['tool'] / 2
    allowance = setup.get('allowance', 0)
    if not math.isfinite(r+allowance) or r <= _EPS or allowance < 0:
        raise ValueError('Takım çapı veya işleme payı geçersiz.')
    if not 2 <= len(moves) <= 50000:
        raise ValueError('Takım yolu kontrolü için hareket sayısını doğrulayın.')
    xyz = np.array([p[:3] for p in moves], dtype=float)
    if xyz.shape != (len(moves), 3) or not np.isfinite(xyz).all():
        raise ValueError('Takım hareketi geçersiz.')
    a, b = xyz[:-1], xyz[1:]
    if not ball and ((a[:, 2] != b[:, 2]) & (a[:, :2] != b[:, :2]).any(axis=1)).any():
        raise ValueError('Düz uçlu freze için eğimli geçiş doğrulanamadı.')
    if shape.isNull() or len(shape.Solids) != 1:
        raise ValueError('Takım yolu tek bir katı üzerinde doğrulanabilir.')
    tri, padding = _mesh(shape)
    lower, upper = tri.min(axis=1), tri.max(axis=1)
    ids = _essential(a, b, allowance, upper[:, 2].max(), ball)
    a, b = a[ids], b[ids]
    radius = r + allowance
    reach = radius + _CURVE_PAD
    pmin, pmax = np.minimum(a, b), np.maximum(a, b)
    if op == 'rough37':
        # Roughing reserves material on the floor as well as the side walls.
        pmin[:, 2] -= allowance
    tree = geo.STRtree(geo.box(*(lower[:, :2].T), *(upper[:, :2].T)))
    count, tested = 0, 0
    # Limit the largest query result even when every bounding box overlaps.
    group = max(1, min(2048, 1000000 // len(tri)))
    for start in range(0, len(a), group):
        box = geo.box(*((pmin[start:start+group, :2]-reach).T),
                      *((pmax[start:start+group, :2]+reach).T))
        paths, faces = tree.query(box)
        paths += start
        count += len(paths)
        if count > _MAX_PAIRS:
            raise ValueError(_LIMIT)
        for j in range(0, len(paths), 32768):
            s, f = paths[j:j+32768], faces[j:j+32768]
            rad = radius + padding[f] - _EPS
            gap = np.maximum(0, np.maximum(lower[f, :2] - pmax[s, :2], pmin[s, :2] - upper[f, :2]))
            zz = pmin[s, 2] - upper[f, 2]
            if ball:
                near = _dot(gap, gap) + np.maximum(0, zz + r)**2 < rad**2
            else:
                near = (_dot(gap, gap) < rad**2) & (zz < padding[f]-_EPS)
            if not near.any():
                continue
            s, f, rad = s[near], f[near], rad[near]
            u, v = a[s], b[s]
            tested += len(s)
            if ball:
                u[:, 2] += r
                v[:, 2] += r
                poly = tri[f]
            else:
                poly = _clip(tri[f], pmin[s, 2] + _EPS - padding[f])
                u, v = u[:, :2], v[:, :2]
            failed = _unresolved(u, v, poly, rad, ball)
            if len(failed):
                index = int(ids[s[failed[0]]]) + 1
                raise ValueError(f'{index}. harekette takım parçaya veya işleme payına giriyor. '
                                 'Takım çapını, yanal adımı ve işleme yönünü kontrol edin.')
    return dict(segments=len(moves)-1, sweeps=len(ids), triangles=len(tri),
                candidates=count, pairs=tested, deflection=_DEFLECTION)
