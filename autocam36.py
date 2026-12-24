"""Find a verified, right-handed single-setup CAM frame without moving the part."""
import math

import FreeCAD as App
import Part

import cad
import parts
import recognize
import treeops

V = App.Vector
Z = V(0, 0, 1)
MAX_TRIES = 12
GEOMETRY_ERRORS = (ValueError, ArithmeticError, RuntimeError, TypeError, Part.OCCError)


def _directions(model):
    """History is a preference only. The final B-rep must verify the whole setup."""
    base = model.get('base', {})
    datum = None
    if base.get('kind') == 'extrude' or 'stock' in model:
        plane = base.get('plane', {})
        datum = (V(*plane.get('normal', Z)).normalize(), V(*plane.get('u', [1, 0, 0])))
    entries = []
    for step in model.get('operations', []):
        if step['mode'] == 'cut' and step['kind'] == 'extrude':
            axis = V(*step.get('plane', {}).get('normal', Z)).normalize()
            entries.append(axis if step['length'] > 0 else -axis)
    return datum, entries


def _candidates(faces, datum, entries):
    # Parallel pocket floors must never take priority over their outside face.
    outer = {}
    for index, face in enumerate(faces, 1):
        if not isinstance(face.Surface, Part.Plane):
            continue
        n = face.normalAt(0, 0).normalize()
        key = tuple(round(c, 10) for c in n)
        height = n.dot(face.CenterOfMass)
        if key not in outer or height > outer[key][0]:
            outer[key] = height, index, face, n

    choices = []
    for _, index, face, n in outer.values():
        count = len(face.Wires) - 1
        if not 0 <= count <= cad.MAX_FEATURES or len(face.OuterWire.Edges) > 16:
            continue
        # Openings are stronger evidence than the orientation of the raw blank.
        # For plain STEP boxes use the broad face, then prefer positive Z.
        score = (count, sum(n.dot(d) > 1 - 1e-9 for d in entries),
                 bool(datum and n.dot(datum[0]) > 1 - 1e-9),
                 round(face.Area, 6), round(n.z, 10), round(n.y, 10), round(n.x, 10))
        choices.append((score, index, face, n))
    return sorted(choices, key=lambda row: row[0], reverse=True)[:MAX_TRIES]


def _frame(face, n, datum):
    # Match the editor's horizontal convention. A native tilted sketch keeps
    # its own X axis. For a disk, a rectangular pocket can define that axis.
    u = Z.cross(n)
    if datum and abs(n.dot(datum[0])) > 1 - 1e-9:
        u = datum[1]
    elif u.Length < 1e-8:
        u = V(1, 0, 0)
    u = (u - n * n.dot(u)).normalize()
    v = n.cross(u)
    for edges in (face.OuterWire.Edges, face.Edges):
        directions = []
        for edge in edges:
            if isinstance(edge.Curve, Part.Line) and edge.Length > 1e-6:
                d = edge.tangentAt(edge.FirstParameter)
                directions.append(d if d.dot(u) >= 0 else -d)
        if directions:
            u = max(directions, key=lambda d: (round(d.dot(u), 10), d.dot(v)))
            break
    return App.Rotation(u, n.cross(u), n, 'ZXY')


def _feature_ids(target, model, frame):
    # Preserve native feature references even when a through hole is seen
    # from the back. Other IDs depend on geometry order, not OCC wire order.
    native = model.get('features', [])
    rows = target['features']
    rows.sort(key=lambda f: (f['x'], f['y'], f['type']))
    for row in rows:
        row['id'] = None
    order = {}
    inv = frame.inverse()
    for ref in native:
        a, b = (inv.multVec(V(ref['x'], ref['y'], z)) for z in (0, -ref['depth']))
        if math.hypot(a.x - b.x, a.y - b.y) > 1e-6:
            continue
        for f in rows:
            if f['type'] != ref['type'] or math.hypot(a.x-f['x'], a.y-f['y']) > 1e-6:
                continue
            if f['through'] != ref['through'] or f['depth'] != ref['depth']:
                continue
            if f['type'] == 'hole':
                if f['d'] != ref['d']:
                    continue
            elif f['r'] != ref['r'] or sorted((f['w'], f['h'])) != sorted((ref['w'], ref['h'])):
                continue
            f['id'] = ref['id']
            order[f['id']] = len(order)
            break
    rows.sort(key=lambda f: order.get(f['id'], len(order)))
    for i, row in enumerate(rows):
        if row['id'] not in order:
            row['id'] = '@face' + str(i)


def _try_frame(shape, index, face, n, datum, model):
    rotation = _frame(face, n, datum)
    inv = rotation.inverted()
    aligned = shape.copy()
    aligned.Placement = App.Placement(V(), inv).multiply(shape.Placement)
    box = aligned.optimalBoundingBox(False, False)
    if abs(box.ZMax - inv.multVec(face.CenterOfMass).z) > 1e-6:
        return None
    if len(face.Wires) == 1 and abs(face.Area * box.ZLength - shape.Volume) > 1e-5:
        return None

    # reconstruct() rebuilds the pilot, any steps and the countersink and
    # checks the symmetric difference against the entire reoriented solid.
    fit = recognize.reconstruct(aligned, drilled=True)
    if not 0 <= fit['difference'] <= 1e-5:
        return None
    zero = rotation.multVec(-V(*fit['shift']))
    _feature_ids(fit['model'], model, App.Placement(zero, rotation))
    axes = [rotation.multVec(d) for d in (V(1, 0, 0), V(0, 1, 0), Z)]
    return dict(model=fit['model'], zero=[round(x, 9) for x in zero],
                axes=[[round(c, 14) for c in d] for d in axes],
                face=index, difference=fit['difference'])


def solve(model, shape=None):
    """Return CAM geometry and its placement in CAD space for a validated part."""
    if not isinstance(model, dict) or 'components' in model or model.get('sketchOnly'):
        raise ValueError('Otomatik yerleşim için tek bir katı parça açın.')
    doc = None
    try:
        if shape is None:
            doc, obj = parts.build(model)
            shape = obj.Shape
        if shape.isNull() or len(shape.Solids) != 1 or not shape.isValid() or not shape.Volume > 0:
            raise ValueError('Otomatik yerleşim için tek bir geçerli katı gerekiyor.')
        faces = shape.Faces
        if len(faces) > 650:
            raise ValueError('Otomatik yerleşim en fazla 650 yüzlü plaka ve diskleri destekliyor.')
        model = treeops.active(model)
        datum, entries = _directions(model)
        for _, index, face, normal in _candidates(faces, datum, entries):
            try:
                result = _try_frame(shape, index, face, normal, datum, model)
                if result is not None:
                    return result
            except GEOMETRY_ERRORS:
                continue
        raise ValueError('Parça tek bağlamada doğrulanamadı. Otomatik CAM, aynı yüzden erişilen delik, havşa ve dikdörtgen cepleri olan plaka veya diskleri destekliyor.')
    except ValueError:
        raise
    except GEOMETRY_ERRORS:
        raise ValueError('Parçanın işleme yüzü doğrulanamadı.') from None
    finally:
        if doc is not None:
            App.closeDocument(doc.Name)
