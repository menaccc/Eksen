"""Straight structural sections sketched normal to a two-point axis."""
import math

import FreeCAD as App
import Part
import Sketcher


_NAMES = {"rect": "Dikdörtgen çubuk", "rectTube": "Kutu profil",
          "round": "Yuvarlak çubuk", "roundTube": "Boru",
          "L": "L profil", "U": "U profil"}


def _number(value, label, low=.01, high=2000):
    try:
        if isinstance(value, bool):
            raise ValueError
        number = round(float(value), 6)
        if low <= number <= high:
            return number
    except (TypeError, ValueError, OverflowError):
        pass
    raise ValueError(f"{label} için {low:g} ile {high:g} arasında bir sayı girin.")


def validate(spec):
    if not isinstance(spec, dict) or not isinstance(spec.get("type"), str) or spec["type"] not in _NAMES:
        raise ValueError("Geçerli bir profil kesiti seçin.")
    kind = spec["type"]
    clean = dict(type=kind, angle=_number(spec.get("angle", 0), "Kesit açısı", -360, 360))
    for key, label in (("start", "Başlangıç"), ("end", "Bitiş")):
        point = spec.get(key)
        if not isinstance(point, (list, tuple)) or len(point) != 3:
            raise ValueError(f"{label} noktası için X, Y ve Z girin.")
        clean[key] = [_number(v, f"{label} {axis}", -100000, 100000)
                      for axis, v in zip("XYZ", point)]
    if math.dist(clean["start"], clean["end"]) < .01:
        raise ValueError("Kesim boyu en az 0,01 mm olmalı.")
    if kind in ("round", "roundTube"):
        w = h = clean["d"] = _number(spec.get("d"), "Dış çap")
    else:
        w = clean["w"] = _number(spec.get("w"), "Genişlik")
        h = clean["h"] = _number(spec.get("h"), "Yükseklik")
    if kind not in ("rect", "round"):
        wall = clean["t"] = _number(spec.get("t"), "Et kalınlığı")
        inner_w = w-wall*(1 if kind == "L" else 2)
        inner_h = h-wall*(1 if kind in ("U", "L") else 2)
        if min(inner_w, inner_h) < .01-1e-8:
            raise ValueError("Et kalınlığı kesiti kapatıyor. İç açıklık en az 0,01 mm olmalı.")
    return clean


def _placement(spec):
    start = App.Vector(*spec["start"])
    z = App.Vector(*spec["end"])-start
    z.normalize()
    x = App.Vector(0, 0, 1).cross(z)
    if x.Length < 1e-10:
        x = App.Vector(1, 0, 0)
    x.normalize()
    frame = App.Rotation(x, z.cross(x), z, "ZXY")
    twist = App.Rotation(App.Vector(0, 0, 1), spec["angle"])
    return App.Placement(start, frame.multiply(twist))


def _section(sketch, params, spec):
    v, constraint = App.Vector, Sketcher.Constraint
    prop = params.Name + "."
    kind = spec["type"]
    t = spec.get("t", 0)
    if kind in ("round", "roundTube"):
        for inset in ([0, t] if t else [0]):
            r = spec["d"]/2-inset
            g = sketch.addGeometry(Part.Circle(v(), v(0, 0, 1), r), False)
            sketch.addConstraint(constraint("Coincident", g, 3, -1, 1))
            index = sketch.addConstraint(constraint("Radius", g, r))
            expr = prop + "Diameter / 2"
            sketch.setExpression(f"Constraints[{index}]", expr + (" - "+prop+"Wall" if inset else ""))
        return

    def grid(name, length):
        half = prop+name+" / 2"
        return ((-length/2, "-"+half), (-length/2+t, "-"+half+" + "+prop+"Wall"),
                (length/2-t, half+" - "+prop+"Wall"), (length/2, half))

    xs, ys = grid("Width", spec["w"]), grid("Height", spec["h"])
    loops = [[(0, 0), (3, 0), (3, 3), (0, 3)]]
    if kind == "rectTube":
        loops.append([(1, 1), (1, 2), (2, 2), (2, 1)])
    elif kind == "L":
        loops = [[(0, 0), (3, 0), (3, 1), (1, 1), (1, 3), (0, 3)]]
    elif kind == "U":
        loops = [[(0, 0), (3, 0), (3, 3), (2, 3), (2, 1), (1, 1), (1, 3), (0, 3)]]
    for loop in loops:
        first = sketch.GeometryCount
        pts = [v(xs[x][0], ys[y][0], 0) for x, y in loop]
        sketch.addGeometry([Part.LineSegment(a, b) for a, b in zip(pts, pts[1:]+pts[:1])], False)
        constraints, expressions = [], []
        offset = sketch.ConstraintCount
        for i, (x, y) in enumerate(loop):
            edge = first+i
            constraints.append(constraint("Coincident", edge, 2, first+(i+1) % len(pts), 1))
            for axis, (value, expr) in zip("XY", (xs[x], ys[y])):
                expressions.append((offset+len(constraints), expr))
                constraints.append(constraint("Distance"+axis, edge, 1, value))
        sketch.addConstraint(constraints)
        for index, expr in expressions:
            sketch.setExpression(f"Constraints[{index}]", expr)


def build(spec):
    """Create an editable section sketch and a normal extrusion with square ends."""
    spec = validate(spec)
    doc = App.newDocument("Eksen")
    try:
        params = doc.addObject("App::VarSet" if "App::VarSet" in doc.supportedTypes()
                               else "App::DocumentObjectGroup", "MemberDimensions")
        params.Label = "Profil ölçüleri"
        length = math.dist(spec["start"], spec["end"])
        for name, value, label in (
                ("CutLength", length, "Kesim boyu"), ("Width", spec.get("w"), "Genişlik"),
                ("Height", spec.get("h"), "Yükseklik"), ("Diameter", spec.get("d"), "Dış çap"),
                ("Wall", spec.get("t"), "Et kalınlığı")):
            if value is not None:
                params.addProperty("App::PropertyLength", name, "Profil", label)
                setattr(params, name, value)
        sketch = doc.addObject("Sketcher::SketchObject", "MemberSection")
        sketch.Label = "Profil kesiti"
        sketch.Placement = _placement(spec)
        _section(sketch, params, spec)
        member = doc.addObject("Part::Extrusion", "Member")
        member.Label = _NAMES[spec["type"]]
        member.Base = sketch
        member.DirMode = "Normal"
        member.Solid = True
        member.setExpression("LengthFwd", params.Name+".CutLength")
        doc.recompute()
        shape = member.Shape
        if ("Invalid" in sketch.State or "Invalid" in member.State or shape.isNull()
                or len(shape.Solids) != 1 or not shape.isValid() or shape.Volume <= 0):
            raise ValueError("Kesitten tek bir katı oluşmadı. Profil ölçülerini kontrol edin.")
        sketch.Visibility = False
        member.Visibility = True
        return doc, member
    except BaseException:
        App.closeDocument(doc.Name)
        raise
