"""Isolated surface workspace. No surface is inserted into the part history."""
import math
from pathlib import Path
import tempfile

import FreeCAD as App
import Part

import exchange
import loft
import parts
import planes
import profiles

V = App.Vector
Z = V(0, 0, 1)


def _number(raw, name, low=-2000, high=2000):
    return profiles._number(raw, name, low, high)


def _section(raw, delta=0):
    if not isinstance(raw, dict):
        raise ValueError("Kesit ölçülerini girin.")
    kind = raw.get("type")
    x = _number(raw.get("x", 0), "Kesit merkezi X")
    y = _number(raw.get("y", 0), "Kesit merkezi Y")
    angle = _number(raw.get("angle", 0), "Kesit açısı", -360, 360)
    if kind == "circle":
        r = _number(raw.get("r"), "Yarıçap", .01)+delta
        if r <= 1e-6:
            raise ValueError("Kalınlık daire yarıçapından küçük olmalı.")
        wire = Part.Wire([Part.makeCircle(r)])
    elif kind in ("rect", "line"):
        a = _number(raw.get("w"), "Kesit genişliği", .01)/2+delta
        if kind == "line":
            wire = Part.makePolygon([V(-a, 0, 0), V(a, 0, 0)])
        else:
            b = _number(raw.get("h"), "Kesit yüksekliği", .01)/2+delta
            if min(a, b) <= 1e-6:
                raise ValueError("Cidar kesit genişliğinin ve yüksekliğinin yarısından küçük olmalı.")
            points = [V(-a, -b), V(a, -b), V(a, b), V(-a, b)]
            wire = Part.makePolygon(points+points[:1])
    elif kind == "ellipse":
        a = _number(raw.get("rx"), "Elips X yarıçapı", .01)
        b = _number(raw.get("ry"), "Elips Y yarıçapı", .01)
        if a == b:
            wire = Part.Wire([Part.makeCircle(a)])
        else:
            geom = Part.Ellipse(V(), max(a, b), min(a, b))
            if a < b:
                angle += 90
            wire = Part.Wire([geom.toShape()])
    else:
        raise ValueError("Daire, dikdörtgen, elips veya çizgi seçin.")
    wire.Placement = App.Placement(V(x, y, 0), App.Rotation(Z, angle))
    return wire


def _source(model, spec):
    """Detach a real constituent face, preserving trims, orientation and position."""
    doc, obj = parts.build(parts.validate(model))
    try:
        faces = obj.Shape.Faces
        def get(key):
            index = spec.get(key)
            if type(index) is not int or not 1 <= index <= len(faces):
                raise ValueError("Gövdenin bir yüzünü seçin.")
            return faces[index-1].copy()
        face = get("face")
        if spec.get("removeHoles"):
            if not planes.describe(face, 1):
                raise ValueError("Yalnızca düz yüzlerin iç konturları kapatılabilir.")
            normal = planes._unit_axes(face)[2]
            face = Part.Face(face.OuterWire)
            if planes._unit_axes(face)[2].dot(normal) < 0:
                face.reverse()
        if spec["kind"] == "mid":
            first = planes.describe(face, 1)
            other = planes.describe(get("otherFace"), 2)
            if not first or not other:
                raise ValueError("Orta yüzey için iki paralel düz yüz seçin.")
            n = V(*first["normal"])
            distance = (V(*other["origin"])-V(*first["origin"])).dot(n)
            if abs(distance) < 1e-6 or abs(n.dot(V(*other["normal"]))) < .999999999:
                raise ValueError("Orta yüzey için aralarında mesafe olan iki paralel yüz seçin.")
            face.translate(n*(distance/2))
        return face
    finally:
        App.closeDocument(doc.Name)


def _sweep(spec, solid, delta=0):
    nodes = [V(*p) for p in loft._path(spec.get("path"))]
    wire = _section(spec["profile"], delta)
    if solid and not wire.isClosed():
        raise ValueError("Uçları kapatmak için kapalı bir kesit kullanın.")
    tangent = (nodes[1]-nodes[0]).normalize()
    basis = App.Placement(nodes[0], App.Rotation(Z, tangent))
    wire.Placement = basis.multiply(wire.Placement)
    spine = Part.makePolygon(nodes)
    return spine.makePipeShell([wire], solid, False, 1)


def _local(spec, solid):
    kind = spec["kind"]
    if kind == "fill":
        raw = spec.get("path")
        if not isinstance(raw, list) or not 3 <= len(raw) <= 16:
            raise ValueError("Dolgu sınırı için 3 ile 16 arasında nokta girin.")
        pts = [V(*p) for p in loft._path(raw)]
        wire = Part.makePolygon(pts+pts[:1])
        return Part.makeFilledSurface(wire.OrderedEdges)
    if kind == "sweep":
        return _sweep(spec, solid)
    w = _section(spec.get("profile"))
    if (kind in ("planar", "plane") or solid) and not w.isClosed():
        raise ValueError("Bu işlem için kapalı bir kesit kullanın.")
    if kind in ("planar", "plane"):
        return Part.Face(w)
    if kind == "revolve":
        angle = _number(spec.get("angle", 360), "Dönüş açısı", .01, 360)
        bound = w.optimalBoundingBox(False, False)
        if bound.XMin < -1e-7 or bound.XMax < 1e-6:
            raise ValueError("Dönel yüzey kesitini Z ekseninin sağında oluşturun.")
        w.rotate(V(), V(1, 0, 0), 90)
        return (Part.Face(w) if solid else w).revolve(V(), Z, angle)
    length = _number(spec.get("length", 30), "Yükseklik")
    if abs(length) < .01:
        raise ValueError("Yükseklik en az 0,01 mm olmalı.")
    if kind == "extrude":
        return (Part.Face(w) if solid else w).extrude(Z*length)
    if kind not in ("loft", "ruled"):
        raise ValueError("Yüzey oluşturma yöntemi geçersiz.")
    top = _section(spec.get("top"))
    top.translate(Z*length)
    if kind == "ruled":
        if len(w.Edges) != len(top.Edges) or w.isClosed() != top.isClosed():
            raise ValueError("Kurallı yüzey için aynı sayıda kenarı olan iki kesit kullanın.")
        return Part.makeRuledSurface(w, top)
    sections = [w]
    if spec.get("middle") is not None:
        mid = _section(spec["middle"])
        mid.translate(Z*(length/2))
        sections.append(mid)
    sections.append(top)
    if any(profile.isClosed() != w.isClosed() for profile in sections):
        raise ValueError("Loft kesitlerinin hepsi açık veya hepsi kapalı olmalı.")
    return Part.makeLoft(sections, solid, False)


def _check(shape, solid=False):
    if (shape.isNull() or not shape.Faces or not shape.isValid() or
            not math.isfinite(shape.Area) or shape.Area < 1e-8):
        raise ValueError("Geçerli bir yüzey oluşmadı. Kesitleri ve ölçüleri kontrol edin.")
    if solid:
        if len(shape.Solids) != 1 or abs(shape.Volume) < 1e-9:
            raise ValueError("Tek bir katı oluşmadı. Kalınlığı veya kesiti değiştirin.")
        shape = shape.Solids[0]
        if shape.Volume < 0:
            shape.reverse()
        if not math.isfinite(shape.Volume) or shape.Volume <= 0:
            raise ValueError("Katı hacmi hesaplanamadı.")
        try:
            shape.check(True)
        except Exception as err:
            if "InvalidCurveOnSurface" not in str(err):
                raise
            # Offset spline side walls can inherit edge tolerances below
            # their fitting precision. Keep a one-nanometre tolerance floor
            # and run the full Boolean check again before accepting a body.
            shape.limitTolerance(1e-6, 0.)
            shape.check(True)
    return shape


def _trim(shape, trim):
    if not isinstance(trim, dict) or trim.get("axis") not in ("x", "y", "z"):
        raise ValueError("Kırpma eksenini seçin.")
    axis = "xyz".index(trim["axis"])
    position = _number(trim.get("value"), "Kırpma konumu", -1e8, 1e8)
    keep = trim.get("keep", "positive")
    if keep not in ("positive", "negative"):
        raise ValueError("Kırpma yönü geçersiz.")
    box = shape.optimalBoundingBox(False, False)
    lo = [box.XMin, box.YMin, box.ZMin]
    hi = [box.XMax, box.YMax, box.ZMax]
    if not lo[axis]+1e-7 < position < hi[axis]-1e-7:
        raise ValueError("Kırpma düzlemi yüzeyi kesmiyor. Konumu değiştirin.")
    lo, hi = [v-1 for v in lo], [v+1 for v in hi]
    (lo if keep == "positive" else hi)[axis] = position
    region = Part.makeBox(*(b-a for a, b in zip(lo, hi)), V(*lo))
    result = shape.common(region)
    if not result.Faces:
        raise ValueError("Kırpma sonucunda yüzey kalmadı.")
    if len(result.Faces) == 1:
        return result.Faces[0]
    return result


def _offset(shape, distance, solid):
    flat = planes._unit_axes(shape.Faces[0]) if len(shape.Faces) == 1 else None
    if flat:
        face = shape.Faces[0].copy()
        delta = flat[2]*distance
        if solid:
            return face.extrude(delta)
        face.translate(delta)
        return face
    for join in (2, 0):
        try:
            result = shape.makeOffsetShape(distance, 1e-5, join=join, fill=solid)
            return _check(result, solid)
        except Exception:
            continue
    raise ValueError("Yüzey ötelenemedi. Mesafeyi azaltın veya yönü değiştirin.")


def build(spec, model=None):
    if not isinstance(spec, dict) or not isinstance(spec.get("kind"), str):
        raise ValueError("Yüzey türü eksik.")
    kind = spec["kind"]
    output = spec.get("result", "surface")
    if output not in ("surface", "thicken", "solid"):
        raise ValueError("Yüzey veya katı sonucu seçin.")
    solid = output == "solid"
    offset = _number(spec.get("offset", 0), "Yüzey ofseti")
    if solid and (offset or spec.get("trim") or kind not in ("extrude", "revolve", "sweep", "loft")):
        raise ValueError("Uçları kapatmak için ofset ve kırpmayı kaldırıp kapalı kesit seçin.")
    if kind in ("face", "offset", "mid"):
        shape = _source(model, spec)
    else:
        special = (output == "thicken" and kind == "sweep" and not spec.get("trim")
                   and not offset and spec.get("profile", {}).get("type") in ("circle", "rect"))
        if special:
            thickness = _number(spec.get("thickness"), "Kalınlık")
            if abs(thickness) < .01:
                raise ValueError("Kalınlık en az 0,01 mm olmalı.")
            # A kinked path has a miter. Sweep both boundary profiles on the
            # same spine so the two sides meet exactly at every corner.
            outer = _sweep(spec, True, max(0, thickness))
            inner = _sweep(spec, True, min(0, thickness))
            shape = _check(outer.cut(inner), True)
        else:
            shape = _local(spec, solid)
        z = _number(spec.get("z", 0), "Başlangıç Z")
        placement = (planes.placement(planes.validate(spec["plane"]), z)
                     if "plane" in spec else App.Placement(Z*z, App.Rotation()))
        shape.Placement = placement.multiply(shape.Placement)
        if special:
            return shape
    shape = _check(shape, solid)
    if offset:
        shape = _offset(shape, offset, False)
    if spec.get("trim") is not None:
        shape = _check(_trim(shape, spec["trim"]))
    if output == "thicken":
        thickness = _number(spec.get("thickness"), "Kalınlık")
        if abs(thickness) < .01:
            raise ValueError("Kalınlık en az 0,01 mm olmalı.")
        shape = _check(_offset(shape, thickness, True), True)
    return shape


def _mesh(shape, volume):
    vertices, faces = shape.tessellate(.08)
    if not faces or len(faces) > 250000:
        raise ValueError("Önizleme ağı oluşturulamadı veya 250.000 üçgen sınırı aşıldı.")
    def xyz(v):
        return [round(coord, 6) for coord in v]
    edges = []
    for edge in shape.Edges:
        if edge.Length < 1e-8:
            continue
        points = (edge.discretize(Number=2) if isinstance(edge.Curve, Part.Line) else
                  edge.discretize(Angular=.08, Curvature=.04))
        edges.append([xyz(p) for p in points])
    bounds = shape.optimalBoundingBox(False, False)
    return dict(vertices=[xyz(v) for v in vertices], faces=[list(f) for f in faces],
                edges=edges, volume=volume, area=shape.Area,
                bounds=[[bounds.XMin, bounds.YMin, bounds.ZMin], [bounds.XMax, bounds.YMax, bounds.ZMax]])


def run(data):
    """Return preview data or independent STEP, IGES or BREP file bytes."""
    if not isinstance(data, dict):
        raise ValueError("Yüzey bilgileri eksik.")
    try:
        shape = build(data.get("spec"), data.get("model"))
        fmt = data.get("fmt")
        if fmt:
            if fmt not in ("step", "iges", "brep"):
                raise ValueError("STEP, IGES veya BREP seçin.")
            if fmt == "brep":
                return shape.exportBrepToString().encode("utf-8")
            with tempfile.TemporaryDirectory(prefix="eksen-surface-") as directory:
                path = Path(directory)/("Surface."+fmt)
                (shape.exportStep if fmt == "step" else shape.exportIges)(str(path))
                if not path.exists() or not path.stat().st_size:
                    raise ValueError("Yüzey dosyası yazılamadı.")
                return path.read_bytes()
        solid = bool(shape.Solids)
        volume = shape.Volume if solid else 0.
        model = None
        if solid:
            brep = shape.Solids[0].exportBrepToString()
            if len(brep) <= exchange.MAX_BREP:
                model = dict(exchange=dict(label="Yüzeyden katı", brep=brep), features=[])
        return dict(mesh=_mesh(shape, volume), area=shape.Area, volume=volume, solid=solid,
                    faces=len(shape.Faces), model=model)
    except ValueError:
        raise
    except Exception as err:
        raise ValueError("Yüzey işlemi tamamlanamadı. Kesitleri, yolu ve ölçüleri kontrol edin.") from err
