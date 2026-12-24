"""FreeCAD HLR projections in page coordinates (millimetres, Y down)."""
import importlib
import math
from pathlib import Path
import sys

import FreeCAD as App
import Part

V = App.Vector
# Camera looking towards the origin. Viewer X and Z in model space.
VIEWS = {'front': ((1, 0, 0), (0, -1, 0)), 'top': ((1, 0, 0), (0, 0, 1)),
         'right': ((0, 1, 0), (1, 0, 0)), 'iso': ((1, 1, 0), (1, -1, 1))}


def _kernel():
    try:
        return importlib.import_module('TechDraw')
    except (ImportError, OSError):
        # Binary packages can keep TechDraw under the Mod tree.
        path = str(Path(App.getHomePath()) / 'Mod' / 'TechDraw')
        if not Path(path).is_dir():
            return None
        sys.path.append(path)
        try:
            return importlib.import_module('TechDraw')
        except (ImportError, OSError):
            return None
        finally:
            sys.path.pop()


def _num(x):
    if not math.isfinite(x):
        raise ValueError('Geçersiz izdüşüm koordinatı.')
    return round(x, 6) or 0


def _pt(v):
    return _num(v.x), _num(-v.y)


def _str(point):
    return f'{point[0]} {point[1]}'


def _path(edge, tol):
    """Use real circular arcs where possible; sample ellipses and splines."""
    a, b = edge.FirstParameter, edge.LastParameter
    p, q = _pt(edge.valueAt(a)), _pt(edge.valueAt(b))
    curve = edge.Curve
    if isinstance(curve, Part.Line):
        if p == q:
            return None
        p, q = sorted((p, q))
        return f'M{_str(p)} L{_str(q)}', (p, q), None
    if isinstance(curve, Part.Circle) and abs(curve.Axis.z) > 0.999999:
        r = _num(curve.Radius)
        center = _pt(curve.Center)
        if not r:
            return None
        if edge.isClosed():
            x, y = center
            d = f'M{_num(x+r)} {y} a{r} {r} 0 1 0 {-2*r} 0 a{r} {r} 0 1 0 {2*r} 0Z'
            return d, (center,), [x, y, _num(2*r)]
        sweep = int(curve.Axis.z < 0)
        if q < p:
            p, q = q, p
            sweep = 1-sweep
        d = f'M{_str(p)} A{r} {r} 0 {int(b-a > math.pi)} {sweep} {_str(q)}'
        return d, (p, q, center), None
    points = [_pt(v) for v in edge.discretize(Deflection=tol)]
    if len(points)<2 or len(set(points))<2:
        return None
    if points[-1] < points[0]:
        points.reverse()
    return 'M'+' L'.join(map(_str, points)), (p,q), None


def _project_edges(shape, kernel):
    if hasattr(kernel, 'projectEx'):
        layers = kernel.projectEx(shape, V(0, 0, 1))
        if len(layers) >= 10:
            # Sharp and outline edges. Exclude seams and tangent boundaries.
            visible = [e for i in (0, 3) for e in layers[i].Edges]
            hidden = [e for i in (5, 8) for e in layers[i].Edges]
            if visible:
                return visible, hidden, layers[1].Edges
    if hasattr(kernel, 'project'):
        v, v1, h, h1 = kernel.project(shape, V(0, 0, 1))
        if v.Edges:
            return v.Edges, h.Edges, v1.Edges
    raise RuntimeError('TechDraw')


def _outline(shape, tol):
    # Only used without TechDraw. Include silhouettes of e.g. cylindrical walls.
    points, triangles = shape.tessellate(tol)
    boundary = set()
    for i,j,k in triangles:
        if (points[j]-points[i]).cross(points[k]-points[i]).z <= 1e-10:
            continue
        for n,m in ((i,j),(j,k),(k,i)):
            p,q = sorted((_pt(points[n]),_pt(points[m])))
            if p != q:
                boundary.symmetric_difference_update(((p,q),))
    return (f'M{_str(p)} L{_str(q)}' for p,q in sorted(boundary))


def _view(shape, axes, kernel):
    x, z = axes
    direction = App.Rotation(V(*x), V(), V(*z), 'ZXY').inverted()
    placed = shape.copy()
    placed.Placement = App.Placement(V(), direction).multiply(placed.Placement)
    bb = placed.optimalBoundingBox(False,False)
    bounds = [_num(bb.XMin), _num(-bb.YMax), _num(bb.XMax), _num(-bb.YMin)]
    tol = max(0.0001, min(0.05, bb.DiagonalLength/8000))
    wire = False
    try:
        visible, hidden, tangent = _project_edges(placed, kernel)
    except Exception:
        visible, hidden, tangent, wire = placed.Edges, [], [], True
    layers = [dict(),dict(),dict()]
    centers, anchors, arcs, radii = [], {}, [], []
    for i, edges in enumerate((visible, hidden, tangent)):
        for edge in edges:
            item = _path(edge,tol)
            if not item:
                continue
            d, pts, circle = item
            if any(d in layer for layer in layers):
                continue
            layers[i][d] = None
            if i == 0:
                if circle:
                    centers.append(circle)
                elif len(pts)==3 and isinstance(edge.Curve, Part.Circle):
                    mid=_pt(edge.valueAt((edge.FirstParameter+edge.LastParameter)/2))
                    arcs.append([*mid,_num(edge.Length)])
                    # Keep the hit point on the arc, not on an imaginary full circle.
                    radii.append([*mid,_num(2 * edge.Curve.Radius)])
                anchors.update(dict.fromkeys(pts))
    if wire:
        layers[0].update(dict.fromkeys(_outline(placed, tol)))
    return dict(bounds=bounds, visible=' '.join(layers[0]), hidden=' '.join(layers[1]),
                tangent=' '.join(layers[2]), arcs=arcs, radii=radii, centers=centers, anchors=list(anchors), wire=wire)


def _indices(raw, count):
    if (not isinstance(raw, list) or len(raw)>count or
            any(type(i) is not int or i<0 or i>=count for i in raw)):
        raise ValueError('Görünüş bileşenleri geçersiz.')
    return set(raw)


def _compose(solids):
    if not solids:
        raise ValueError('En az bir görünür bileşen bırakın.')
    return solids[0] if len(solids)==1 else Part.Compound(solids)


def _parts_view(solids, axes, kernel, hidden):
    """Keep original component slots so view filtering never renumbers the BOM."""
    omitted = _indices(hidden, len(solids))
    keep = [s for i,s in enumerate(solids) if i not in omitted]
    layer = _view(_compose(keep), axes, kernel)
    rotation = App.Rotation(V(*axes[0]), V(), V(*axes[1]), 'ZXY').inverted()
    marks = []
    for index,solid in enumerate(solids):
        if index in omitted:
            marks.append(None)
            continue
        # Prefer a point on the foremost edge, even on circular edges
        # with only a seam vertex. Leaders are editable for overlapping views.
        candidates = [rotation.multVec(e.valueAt(e.FirstParameter+(e.LastParameter-e.FirstParameter)*f))
                      for e in solid.Edges for f in (0,.25,.5,.75)]
        marks.append(_pt(max(candidates,key=lambda v:(v.z, v.x, v.y))))
    layer['parts'] = marks
    return layer


def project(shape, options=None):
    """Generate registered orthographic views, independent of viewer position."""
    if shape.isNull() or not shape.Solids:
        raise ValueError('Teknik resim için katı model seçin.')
    if len(shape.Edges)>5000:
        raise ValueError('Bu pafta için çok fazla kenar var. Bir parçayı tek başına açın.')
    kernel = _kernel()
    hidden = {}
    if options is not None:
        if not isinstance(options, dict):
            raise ValueError('Görünüş seçenekleri geçersiz.')
        kind = options.get('kind', 'standard')
        hidden = options.get('hidden',{})
        if not isinstance(hidden,dict):
            raise ValueError('Görünüş seçimi geçersiz.')
        if kind == 'section':
            return {'section': _section(shape, kernel, options)}
        if kind == 'aux':
            az = math.radians(_value(options, 'az', -360, 360, 30))
            el = math.radians(_value(options, 'el', -90, 90, 30))
            u = (math.cos(az), math.sin(az), 0)
            n = (math.sin(az)*math.cos(el), -math.cos(az)*math.cos(el), math.sin(el))
            return {'aux': _parts_view(shape.Solids, (u,n), kernel, hidden.get('aux',[]))}
        if kind == 'explode':
            shift = _value(options, 'spacing', -10000, 10000, 30)
            axis = _axis(options)
            solids = shape.Solids
            if not 2 <= len(solids) <= 64:
                raise ValueError('Patlatılmış görünüş için bir montaj açın.')
            offsets = options.get('offsets')
            if offsets is not None and (not isinstance(offsets, list) or len(offsets) != len(solids) or
                    any(not isinstance(row, list) or len(row) != 3 or
                        any(type(x) not in (int, float) or not -100000 <= x <= 100000 for x in row)
                        for row in offsets)):
                raise ValueError('Her montaj katısı için üç geçerli öteleme gerekli.')
            placed = []
            for i, solid in enumerate(solids):
                item = solid.copy()
                item.translate(V(*offsets[i]) if offsets is not None else
                               V(*(i*shift if k == axis else 0 for k in 'xyz')))
                placed.append(item)
            return {'explode': _parts_view(placed,VIEWS['iso'],kernel,hidden.get('explode',[]))}
        if kind != 'standard':
            raise ValueError('Desteklenmeyen görünüş.')
    solids = shape.Solids
    return {name:_parts_view(solids, axes, kernel, hidden.get(name,[])) for name, axes in VIEWS.items()}


def _value(options, key, low, high, default):
    val = options.get(key, default)
    if type(val) not in (float, int) or not low <= val <= high:
        raise ValueError('Görünüş değeri izin verilen aralığın dışında.')
    return val


def _axis(options):
    axis = options.get('axis', 'y')
    if axis not in ('x', 'y', 'z'):
        raise ValueError('X, Y veya Z eksenini seçin.')
    return axis


def _section(shape, kernel, options):
    """Retain the far half and hatch only planar, newly exposed cut caps."""
    axis = _axis(options)
    i = 'xyz'.index(axis)
    fraction = _value(options, 'position', .01, 99.99, 50)/100
    box = shape.optimalBoundingBox(False, False)
    start, end = [box.XMin,box.YMin,box.ZMin], [box.XMax,box.YMax,box.ZMax]
    at = start[i]+fraction*(end[i]-start[i])
    start, end = [v-1 for v in start], [v+1 for v in end]
    if axis == 'y':
        start[i] = at
    else:
        end[i] = at
    cutter = Part.makeBox(*(b-a for a,b in zip(start,end)), V(*start))
    axes = VIEWS[('right', 'front', 'top')[i]]
    rotation = App.Rotation(V(*axes[0]), V(), V(*axes[1]), 'ZXY').inverted()
    tolerance = max(.0002,min(.02,box.DiagonalLength/20000))
    shapes, caps, area = [], [], 0.
    solids = shape.Solids
    hidden = _indices(options.get('hidden',{}).get('section',[]),len(solids))
    scope = _indices(options.get('scope',list(range(len(solids)))),len(solids))
    for index, solid in enumerate(solids):
        if index in hidden:
            continue
        if index not in scope:
            shapes.append(solid)
            continue
        portion = solid.common(cutter)
        if portion.isNull() or not portion.Solids:
            continue
        shapes.extend(portion.Solids)
        bounds = solid.optimalBoundingBox(False,False)
        lo, hi = (bounds.XMin,bounds.YMin,bounds.ZMin)[i], (bounds.XMax,bounds.YMax,bounds.ZMax)[i]
        if not lo+1e-7 < at < hi-1e-7:
            continue
        for face in portion.Faces:
            b = face.optimalBoundingBox(False, False)
            if ((b.XLength,b.YLength,b.ZLength)[i] > 1e-6
                    or abs(tuple(b.Center)[i]-at) > 1e-6):
                continue
            paths = []
            for wire in face.Wires:
                points = wire.discretize(Deflection=tolerance)
                if len(points) >= 3:
                    paths.append('M'+' L'.join(_str(_pt(rotation.multVec(p))) for p in points)+'Z')
            if paths:
                area += face.Area
                caps.append({'part':index,'path':' '.join(paths)})
    if not caps:
        raise ValueError('Kesit düzlemi katının içinden geçmiyor. Konumu değiştirin.')
    target = shapes[0] if len(shapes)==1 else Part.Compound(shapes)
    layer = _view(target, axes, kernel)
    layer.update(hatch=caps, axis=axis, at=_num(at), area=_num(area))
    return layer
