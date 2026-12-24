"""Local sketch frames and triangle-to-face picking for the Eksen viewport."""
import math

import FreeCAD as App
import Part

V = App.Vector
Z = V(0, 0, 1)


def validate(raw):
    """A face snapshot or a reference plane (id 0), without cached outlines."""
    if not isinstance(raw, dict) or type(raw.get("id")) is not int or not 0 <= raw["id"] <= 2**31-1:
        raise ValueError("Eskiz düzleminin yüz numarası geçersiz.")
    result = {"id": raw["id"]}
    for key in ("origin", "u", "v", "normal"):
        values = raw.get(key)
        if (not isinstance(values, (list, tuple)) or len(values) != 3
                or any(type(x) not in (int, float) or not -1e9 <= x <= 1e9 for x in values)):
            raise ValueError("Eskiz düzlemi için geçerli üç boyutlu koordinatlar girin.")
        result[key] = [float(x) for x in values]
    u, v, n = [V(*result[k]) for k in ("u", "v", "normal")]
    if (any(abs(axis.Length-1) > 1e-5 for axis in (u, v, n))
            or abs(u.dot(v)) > 1e-5 or (u.cross(v)-n).Length > 1e-5):
        raise ValueError("Eskiz eksenleri dik ve birim uzunlukta olmalı. Yüzü yeniden seçin.")
    return result


def stock_link(raw, frame):
    """Persistent top/bottom datum of a native centered stock, not a face index."""
    if (not isinstance(raw, dict) or raw.get("side") not in ("top", "bottom")
            or not isinstance(raw.get("at"), (tuple, list)) or len(raw["at"]) != 2
            or any(type(x) not in (int, float) or not -1e9 <= x <= 1e9 for x in raw["at"])):
        raise ValueError("Plaka/disk yüz bağlantısı geçersiz.")
    sign = 1 if raw["side"] == "top" else -1
    if frame["id"] < 1 or V(*frame["normal"]).dot(Z)*sign < 1-1e-7:
        raise ValueError("Yalnızca plaka/disk üst veya alt yüzü bağlanabilir.")
    return {"side": raw["side"], "at": [float(x) for x in raw["at"]]}


def stock_height(doc):
    dims = doc.getObject("Dimensions")
    thickness = getattr(dims, "StockThickness", None)
    return None if thickness is None else float(thickness.Value)


def stock_side(frame, thickness):
    if thickness is None:
        return None
    sign = frame["normal"][2]
    z = frame["origin"][2]
    if sign > 1-1e-7 and abs(z) < 1e-6:
        return "top"
    if sign < -1+1e-7 and abs(z+thickness) < 1e-6:
        return "bottom"
    return None


def resolve_stock(frame, previous):
    link = frame["stockFace"]
    thickness = stock_height(previous.Document)
    error = "Bağlı plaka/disk yüzü artık seçilen noktada yok. Eskiz düzlemini yeniden seçin."
    if thickness is None:
        raise ValueError(error)
    z = 0. if link["side"] == "top" else -thickness
    point = V(*link["at"], z)
    probe = Part.Vertex(point)
    n = V(*frame["normal"])
    found = []
    for index, face in enumerate(previous.Shape.Faces, 1):
        axes = _unit_axes(face)
        if axes is None or axes[2].dot(n) < 1-1e-7:
            continue
        if abs(face.CenterOfMass.z-z) > 1e-6:
            continue
        if probe.distToShape(face)[0] < 1e-6 and all(probe.distToShape(edge)[0] > 1e-6 for edge in face.Edges):
            found.append(index)
    if len(found) != 1:
        raise ValueError(error)
    # Preserve the original in-plane origin/axes, even if the face centroid moves.
    return dict(frame,id=found[0],origin=[*frame["origin"][:2],z])


def placement(plane, offset):
    u, v, n = [V(*plane[k]) for k in ("u", "v", "normal")]
    return App.Placement(V(*plane["origin"])+n.normalize()*offset, App.Rotation(u, v, n, "ZXY"))


def _basis(normal):
    n = normal.normalize()
    horizontal = Z.cross(n)
    if horizontal.Length < 1e-8:
        horizontal = V(1, 0, 0)-n*n.x
    u = horizontal.normalize()
    return u, n.cross(u).normalize(), n


def _unit_axes(face):
    # Some STEP importers represent flat faces using rational B-splines.
    if not isinstance(face.Surface, Part.Plane) and face.findPlane(1e-7) is None:
        return None
    a, b, c, d = face.ParameterRange
    return _basis(face.normalAt((a+b)/2, (c+d)/2))


def tangent(shape, point, source=None):
    """Project a mesh hit onto a trimmed B-rep face and evaluate its normal."""
    if (not isinstance(point, (tuple, list)) or len(point) != 3 or
            any(type(x) not in (float, int) or not -1e9 <= x <= 1e9 for x in point)):
        raise ValueError("Teğet düzlem için yüzeyde bir nokta seçin.")
    faces = shape.Faces
    if source is not None and (type(source) is not int or not 1 <= source <= len(faces)):
        raise ValueError("Yüz numarası geçersiz. Modelden bir yüz seçin.")
    candidates = [source] if source is not None else range(1, len(faces)+1)
    vertex = Part.Vertex(V(*point))
    nearest = None
    for number in candidates:
        face = faces[number-1]
        try:
            distance, pairs, info = vertex.distToShape(face)
            if not pairs or not math.isfinite(distance):
                continue
            if nearest is None or distance < nearest[0]:
                nearest = distance, number, pairs[0][1], info[0]
        except Exception:
            continue
    if nearest is None:
        raise ValueError("Yüzeye izdüşüm alınamadı. Başka bir nokta seçin.")
    _, number, hit, info = nearest
    face = faces[number-1]
    try:
        # An edge or a seam reports a curve parameter instead of face UV.
        uv = info[5] if info[3] == "Face" else face.Surface.parameter(hit)
        origin = face.valueAt(*uv)
        u, v, n = _basis(face.normalAt(*uv))
        frame = validate(dict(id=0, origin=list(origin), u=list(u), v=list(v), normal=list(n)))
        return dict(frame, source=number, area=face.Area, loops=[])
    except Exception as exc:
        raise ValueError("Burada teğet düzlem tanımlanamadı. Yüzeyin kenarından uzak bir nokta seçin.") from exc


def _outline(wire, origin, u, v):
    points = []
    for edge in wire.OrderedEdges:
        if edge.Length < 1e-8:
            continue
        if isinstance(edge.Curve, Part.Line):
            path = edge.discretize(Number=2)
        else:
            path = edge.discretize(Angular=.09, Curvature=.02)
        if edge.Orientation == "Reversed":
            path.reverse()
        for point in path[:-1]:
            delta = point-origin
            points.append([round(delta.dot(u), 7), round(delta.dot(v), 7)])
    if points:
        points.append(points[0])
    return points


def describe(face, number):
    """Return the face frame in the supplied shape's coordinates, or None."""
    axes = _unit_axes(face)
    if not axes:
        return None
    u, v, n = axes
    # Centre the local planar bounding box. The centre of mass can shift when
    # holes are added, and a global bounding box is wrong for inclined faces.
    rotation = App.Rotation(u, v, n, "ZXY")
    local = face.copy(False, False)
    local.Placement = App.Placement(V(), rotation.inverted()).multiply(face.Placement)
    origin = rotation.multVec(local.optimalBoundingBox(False, False).Center)
    outer = face.OuterWire
    wires = [outer]+[w for w in face.Wires if not w.isSame(outer)]
    loops = [_outline(w, origin, u, v) for w in wires]
    return dict(id=number, origin=list(origin), u=list(u), v=list(v), normal=list(n),
                area=face.Area, loops=loops)


def edge_path(edge):
    points = (edge.discretize(Number=2) if isinstance(edge.Curve, Part.Line)
              else edge.discretize(Angular=.065, Curvature=.018))
    return [[round(a, 7) for a in p] for p in points]


def guide_paths(document):
    """Use the actual placed sketch edges, including slots, inner loops and loft sections."""
    output = {"sketchPaths": [], "guideCurves": []}
    for item in document.Objects:
        if getattr(item, "EksenSketchId", None):
            continue
        if item.TypeId == "Sketcher::SketchObject":
            key = "sketchPaths"
        elif item.Name.startswith("Spine"):
            key = "guideCurves"
        else:
            continue
        for edge in item.Shape.Edges:
            try:
                if edge.Length < 1e-8:
                    continue
                if isinstance(edge.Curve, Part.Line):
                    points = edge.discretize(Number=2)
                else:
                    points = edge.discretize(Angular=.07, Curvature=.02)
                output[key].append([[round(x, 7) for x in point] for point in points])
            except Exception:
                # A non-displayable auxiliary edge must not block modeling.
                continue
    return output


def attach(obj, mesh, tolerance=.035):
    """Retain edge metadata and pick directly from each OCCT face's triangles."""
    planes, tags, sources, faces = [], [], [], []
    vertices = mesh["vertices"]
    axes = []
    lookup = {tuple(p): i for i, p in enumerate(vertices)}
    thickness=stock_height(obj.Document)
    for number, face in enumerate(obj.Shape.Faces, 1):
        # The initial whole-shape pass in cad.mesh shares the edge tessellation.
        # Retrieve individual faces from that triangulation rather than guessing
        # from normals or assuming a particular order in OCC's global mesh.
        points, indices = face.tessellate(tolerance)
        if not indices:
            continue
        try:
            info = describe(face, number)
        except Exception:
            # A singular imported surface must remain viewable even when OCCT
            # cannot obtain its plane or boundary.
            info = None
        if info:
            side=stock_side(info,thickness)
            if side:
                info.update(stockSide=side)
            planes.append(info)
        else:
            try:
                surface = face.Surface
                if isinstance(surface, (Part.Cylinder, Part.Cone)) or type(surface).__name__ in ("Toroid", "ToroidalSurface"):
                    axis, center = surface.Axis.normalize(), surface.Center
                    # Surface origins from STEP can lie far outside a trimmed face.
                    center = center + axis * axis.dot(face.BoundBox.Center-center)
                    axes.append(dict(face=number, center=list(center), axis=list(axis)))
            except (AttributeError, TypeError, ValueError, RuntimeError):
                pass
        remap = []
        for p in points:
            key = (round(p.x, 6), round(p.y, 6), round(p.z, 6))
            idx = lookup.get(key)
            if idx is None:
                idx = lookup[key] = len(vertices)
                vertices.append(list(key))
            remap.append(idx)
        faces.extend([remap[i], remap[j], remap[k]] for i, j, k in indices)
        tags.extend([number if info else 0]*len(indices))
        sources.extend([number]*len(indices))
    mesh.update(faces=faces, facePlanes=tags, faceSources=sources, planes=planes, rotationAxes=axes)
    return mesh
