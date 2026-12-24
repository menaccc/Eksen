"""Read-only OCCT measurements for the part viewport. All lengths are in mm."""
import math

import Part


def _center(circle):
    # FreeCAD 26.3 renamed the conic's Center attribute to Location.
    return circle.Location if hasattr(circle, "Location") else circle.Center


def _round_info(kind, radius, center, axis):
    if radius <= 0 or not all(math.isfinite(v) for v in (radius, *center, *axis)):
        return None
    return dict(kind=kind, radius=radius, center=list(center), axis=list(axis))


def _rim(face):
    # A planar face may have unrelated holes. Only its outer wire describes
    # the blank diameter. STEP can split a circular boundary into several arcs.
    wire = face.OuterWire
    edges = wire.Edges
    if not edges or not wire.isClosed():
        return None
    circle = edges[0].Curve
    if not isinstance(circle, Part.Circle):
        return None
    center = _center(circle)
    for edge in edges[1:]:
        arc = edge.Curve
        if (not isinstance(arc, Part.Circle) or
                (_center(arc) - center).Length > 1e-7 or
                abs(arc.Radius - circle.Radius) > 1e-7 or
                abs(arc.Axis.dot(circle.Axis)) < 1 - 1e-9):
            return None
    if not math.isclose(wire.Length, math.tau * circle.Radius, rel_tol=1e-8, abs_tol=1e-7):
        return None
    return _round_info("disk", circle.Radius, center, circle.Axis)


def _edge(edge):
    length = edge.Length
    if not math.isfinite(length) or length < 1e-8:
        return None
    curve = edge.Curve
    if isinstance(curve, Part.Circle):
        info = _round_info("circle" if edge.isClosed() else "arc", curve.Radius,
                           _center(curve), curve.Axis)
        if info:
            return dict(info, length=length)
    return dict(kind="line" if isinstance(curve, Part.Line) else "curve", length=length)


def measure(shape, mesh):
    """Key faces by faceSources. Keep each edge in its displayed path's slot."""
    planar = {plane["id"] for plane in mesh.get("planes", ())}
    axes = {item["face"]: item for item in mesh.get("rotationAxes", ())}
    faces, seams = {}, {}
    for number, face in enumerate(shape.Faces, 1):
        try:
            if number in planar:
                rim = _rim(face)
                if rim:
                    faces[number] = rim
                continue
            # The existing renderer already omits vertical cylindrical seams.
            # Keep other displayed seams (e.g. tilted STEP) out of dimensions
            # without removing or renumbering any path used by older tools.
            for edge in face.Edges:
                if edge.isSeam(face):
                    seams.setdefault(hash(edge), []).append(edge)
            if number in axes and isinstance(face.Surface, Part.Cylinder):
                origin = axes[number]
                start, end, _, _ = face.ParameterRange
                side = _round_info("cylinder", face.Surface.Radius, origin["center"], origin["axis"])
                if side:
                    faces[number] = dict(side, partial=end - start < math.tau - 1e-7)
        except Exception:
            # A singular imported face should still render and allow edge picks.
            continue

    edges = [None] * len(mesh["edges"])
    topology = shape.Edges
    for i, number in enumerate(mesh.get("edgeIds", ())):
        try:
            if not 1 <= number <= len(topology):
                continue
            edge = topology[number - 1]
            if not any(edge.isSame(other) for other in seams.get(hash(edge), ())):
                edges[i] = _edge(edge)
        except Exception:
            # Unreadable curve on an imported body. Do not shift later picks.
            continue
    return dict(edges=edges, faces=faces)
