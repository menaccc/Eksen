"""Display an unverified solid in a local G54 frame. Never infer toolpaths."""
import FreeCAD as App
import Part

import autocam36
import treeops

V = App.Vector


def _supports(shape, datum, entries):
    # Keep only the outermost plane of each orientation. A large internal
    # pocket floor or a face below a boss must not become the top of stock.
    outer = {}
    for index, face in enumerate(shape.Faces, 1):
        if not isinstance(face.Surface, Part.Plane):
            continue
        n = face.normalAt(0, 0).normalize()
        height = n.dot(face.CenterOfMass)
        area = face.Area
        key = tuple(round(c, 10) for c in n)
        rank = (round(height, 7), area)
        if key in outer and outer[key][0] >= rank:
            continue
        # Favour broad stock faces. A perforated working face can have a
        # smaller area than the uncut underside even on a simple plate.
        openings = len(face.Wires) > 1
        entry = any(n.dot(d) > 1 - 1e-9 for d in entries)
        aligned = bool(datum and n.dot(datum[0]) > 1 - 1e-9)
        weight = 1 + .5 * openings + .2 * entry + .1 * aligned + .05 * n.z
        score = (round(area * weight, 6), n.z, n.y, n.x)
        outer[key] = (rank, score, index, face, n, height)
    return sorted(outer.values(), key=lambda row: row[1], reverse=True)[:autocam36.MAX_TRIES]


def _result(index, rotation, box):
    origin = rotation.multVec(V(box.Center.x, box.Center.y, box.ZMax))
    axes = [rotation.multVec(v) for v in (V(1, 0, 0), V(0, 1, 0), V(0, 0, 1))]
    return dict(model=None, face=index, zero=[round(c, 9) for c in origin],
                axes=[[round(c, 14) for c in axis] for axis in axes])


def placement(model, shape):
    """Use a supporting face when available, otherwise the CAD bounding box."""
    if (not isinstance(model, dict) or 'components' in model or model.get('sketchOnly')
            or shape is None or shape.isNull() or len(shape.Solids) != 1
            or not shape.isValid() or not shape.Volume > 0):
        raise ValueError('CAM önizlemesi için tek bir geçerli katı parça gerekiyor.')
    datum, entries = autocam36._directions(treeops.active(model))
    aligned = None
    for _, _, index, face, n, height in _supports(shape, datum, entries):
        try:
            rotation = autocam36._frame(face, n, datum)
            if aligned is None:
                aligned = shape.copy()
            aligned.Placement = App.Placement(V(), rotation.inverted()).multiply(shape.Placement)
            box = aligned.optimalBoundingBox(False, False)
            if abs(box.ZMax - height) <= 1e-6:
                return _result(index, rotation, box)
        except autocam36.GEOMETRY_ERRORS:
            continue
    return _result(0, App.Rotation(), shape.optimalBoundingBox(False, False))
