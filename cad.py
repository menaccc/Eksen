"""FreeCAD geometry kernel for Eksen. All dimensions are in mm, Z0 on top.

The caller owns the document returned by build() and must close it after use.
The document uses built-in FreeCAD objects only. A single parameter set drives
the stock, cutters and boolean result even when opened outside Eksen.
"""
import math
from pathlib import Path

import FreeCAD as App
import Part


MAX_SIZE = 2000.0
MAX_FEATURES = 64
MIN_WALL = 0.05
_EPS = 1.e-7


def _num(value, label, low=0.1, high=MAX_SIZE):
    if isinstance(value, bool) or not isinstance(value, (int, float, str)):
        raise ValueError(f"{label} için sayı girin.")
    try:
        v = round(float(value), 6)
    except (ValueError, OverflowError):
        raise ValueError(f"{label} için sayı girin.") from None
    if not math.isfinite(v) or v < low or v > high:
        raise ValueError(f"{label} {low:g} ile {high:g} mm arasında olmalı.")
    return v


def _rect(s, label):
    w = _num(s.get("w"), label + " genişliği")
    h = _num(s.get("h"), label + " yüksekliği")
    r = _num(s.get("r", 0), label + " köşe yarıçapı", 0, min(w, h) / 2)
    if 0 < r < 0.01:
        raise ValueError("Köşe yarıçapı sıfır veya en az 0,01 mm olmalı.")
    return dict(w=w, h=h, r=r)


def _core(shape):
    """Rounded rectangle = axis-aligned core plus a circular offset."""
    if shape["type"] == "hole":
        return 0., 0., shape["d"] / 2
    r = shape["r"]
    return shape["w"] / 2 - r, shape["h"] / 2 - r, r


def _margin(stock, feature):
    # Exact signed clearance via the support functions in the first quadrant.
    a, b, rs = _core(stock)
    c, d, rf = _core(feature)
    dx = abs(feature["x"]) + c - a
    dy = abs(feature["y"]) + d - b
    extent = math.hypot(dx, dy) if min(dx, dy) > 0 else max(dx, dy)
    return rs - rf - extent


def _gap(lhs, rhs):
    a, b, rl = _core(lhs)
    c, d, rr = _core(rhs)
    x = max(0, abs(lhs["x"] - rhs["x"]) - a - c)
    y = max(0, abs(lhs["y"] - rhs["y"]) - b - d)
    return math.hypot(x, y) - rl - rr


def validate(model):
    """Normalize the neutral model and reject unmachinable overlapping cuts."""
    if not isinstance(model, dict) or not isinstance(model.get("stock"), dict):
        raise ValueError("Gövde ölçüleri eksik.")
    s = model["stock"]
    t = _num(s.get("t"), "Kalınlık")
    if s.get("type") == "rect":
        stock = dict(type="rect", t=t, **_rect(s, "Gövde"))
    elif s.get("type") == "disc":
        d = _num(s.get("w"), "Disk çapı")
        stock = dict(type="disc", t=t, w=d, h=d, r=d / 2)
    else:
        raise ValueError("Gövde tipi dikdörtgen veya disk olmalı.")
    rows = model.get("features", [])
    if not isinstance(rows, list) or len(rows) > MAX_FEATURES:
        raise ValueError(f"En fazla {MAX_FEATURES} delik ve cep eklenebilir.")
    used = set()
    features = []
    for i, f in enumerate(rows, 1):
        if not isinstance(f, dict) or f.get("type") not in ("hole", "pocket"):
            raise ValueError(f"{i}. işlem tipi geçersiz.")
        ident = f.get("id")
        if (not isinstance(ident, str) or not ident.strip() or len(ident) > 96
                or not ident.isprintable() or ident in used or ident in ("stock", "all", "matched")):
            raise ValueError(f"{i}. işlemin kimliği eksik, geçersiz veya yineleniyor.")
        used.add(ident)
        hole = f["type"] == "hole"
        through = f.get("through", hole)
        if not isinstance(through, bool):
            raise ValueError(f"{i}. işlemin boydan boya seçimi geçersiz.")
        depth = t if through else _num(f.get("depth"), f"{i}. işlem derinliği")
        if not through and t - depth < MIN_WALL - _EPS:
            raise ValueError(f"{i}. işlemde en az 0,05 mm taban bırakın veya boydan boya seçin.")
        shape = dict(id=ident, type=f["type"], through=through, depth=depth,
                     x=_num(f.get("x"), "X konumu", -MAX_SIZE),
                     y=_num(f.get("y"), "Y konumu", -MAX_SIZE))
        if hole:
            shape["d"] = _num(f.get("d"), "Delik çapı")
        else:
            shape.update(_rect(f, "Cep"))
        if _margin(stock, shape) < MIN_WALL - _EPS:
            raise ValueError(f"{i}. işlem gövde sınırına çok yakın veya dışarıda. En az 0,05 mm bırakın.")
        for j, other in enumerate(features, 1):
            if _gap(shape, other) < MIN_WALL - _EPS:
                raise ValueError(f"{i}. ve {j}. işlemler arasında en az 0,05 mm bırakın.")
        features.append(shape)
    return {"stock": stock, "features": features}


def _primitive(doc, kind, name, label, x, y, z, height, **props):
    obj = doc.addObject("Part::" + kind, name)
    obj.Label = label
    for k, exp in dict(props, Height=height).items():
        obj.setExpression(k, exp)
    for axis, exp in zip("xyz", (x, y, z)):
        obj.setExpression("Placement.Base." + axis, exp)
    return obj


def _solid(doc, params, shape, index, previous=None):
    """Construct native editable primitives in centered stock coordinates."""
    stock = index == 0
    typ = shape["type"]
    tag = "Stock" if stock else f"Feat{index:03d}"
    title = "Gövde" if stock else f"{index:02d} · " + ("Delik" if typ == "hole" else "Cep")

    def prop(name, val, help_text, signed=False):
        kind = "App::PropertyDistance" if signed else "App::PropertyLength"
        key = tag + name
        params.addProperty(kind, key, title, help_text)
        setattr(params, key, val)
        return params.Name + "." + key

    if stock:
        x = y = "0 mm"
        depth = prop("Thickness", shape["t"], "Gövde kalınlığı")
        height = depth
    else:
        x = prop("X", shape["x"], "X merkez koordinatı", True)
        y = prop("Y", shape["y"], "Y merkez koordinatı", True)
        if shape["through"]:
            depth = params.Name + ".StockThickness"
            if previous is not None:
                # Include additions below the original stock. BoundBox values
                # are dimensionless in FreeCAD's expression engine.
                depth = f"max({depth}; -{previous.Name}.Shape.BoundBox.ZMin * 1 mm)"
            depth += " + 0.5 mm"
        else:
            depth = prop("Depth", shape["depth"], "Kesim derinliği")
        height = depth + " + 0.5 mm"
        if previous is not None:
            # Blind depths retain their stock Z0 datum, while the tool enters
            # from above any bosses that precede this cut in the feature tree.
            height += f" + max(0; {previous.Name}.Shape.BoundBox.ZMax) * 1 mm"
    z = "-(" + depth + ")"

    def label(suffix):
        names = {"Block": "Prizma", "Web": "Orta bölüm", "A": "Uç A", "B": "Uç B"}
        return f"{title} · {names[suffix]}" if suffix else title

    def cyl(cx, cy, radius, suffix=""):
        return _primitive(doc, "Cylinder", tag + suffix, label(suffix), cx, cy,
                          z, height, Radius=radius)

    def box(w, h, suffix=""):
        return _primitive(doc, "Box", tag + suffix, label(suffix),
                          f"{x} - ({w}) / 2", f"{y} - ({h}) / 2",
                          z, height, Length=w, Width=h)

    ax, ay, r = _core(shape)
    if ax == 0 and ay == 0:
        d = prop("Diameter", 2 * r, "Çap")
        return cyl(x, y, d + " / 2")

    w = prop("Width", shape["w"], "X boyu")
    h = prop("Height", shape["h"], "Y boyu")
    if r == 0:
        return box(w, h)
    if min(ax, ay) == 0:
        # A full-radius slot has no straight segments on the short ends.
        # OCCT fillets collapse at exactly R=width/2. Fuse the two semicircle
        # ends to a centered web and refine away coplanar boundary splits.
        horizontal = ay == 0
        length, width = (w, h) if horizontal else (h, w)
        span = f"({length} - {width})"
        end = span + " / 2"
        pieces = [box(span, width, "Web") if horizontal else box(width, span, "Web")]
        for sign, suffix in ((" - ", "A"), (" + ", "B")):
            cx = x + sign + end if horizontal else x
            cy = y if horizontal else y + sign + end
            pieces.append(cyl(cx, cy, width + " / 2", suffix))
        obj = doc.addObject("Part::MultiFuse", tag)
        obj.Shapes = pieces
        obj.Refine = True
    else:
        base = box(w, h, "Block")
        radius = prop("Radius", r, "Köşe yarıçapı")
        obj = doc.addObject("Part::Fillet", tag)
        obj.Base = base
        # Only the four vertical edges of the unrotated Part::Box are rounded.
        sample = Part.makeBox(1, 1, 1)
        vertical = [i for i, e in enumerate(sample.Edges, 1) if e.BoundBox.ZLength > 0.5]
        obj.Edges = [(i, r, r) for i in vertical]
        edges = "; ".join(f"tuple({i}; {radius}; {radius})" for i in vertical)
        obj.setExpression("Edges", f"list({edges})")
    obj.Label = title
    return obj


def append_cut(doc, previous, feature, index):
    """Apply one deferred stock cut against the current native history tip."""
    kind = "delik" if feature["type"] == "hole" else "cep"
    label = f"{index}. {kind}"
    try:
        before = previous.Shape.Volume
        tool = _solid(doc, doc.getObject("Dimensions"), feature, index, previous)
        result = doc.addObject("Part::Cut", f"StockCut{index:03d}")
        result.Label = f"{index:02d} · {kind.capitalize()} kesimi"
        result.Base, result.Tool, result.Refine = previous, tool, True
        doc.recompute()
        shape = result.Shape
        if ("Invalid" in tool.State or tool.Shape.isNull() or "Invalid" in result.State
                or shape.isNull() or len(shape.Solids) != 1 or not shape.isValid()
                or not math.isfinite(shape.Volume) or shape.Volume <= 0):
            raise ValueError(f"{label} işleminden sonra tek bir geçerli katı kalmalı.")
        if before-shape.Volume <= max(1e-9, 64*math.ulp(before)):
            raise ValueError(f"{label} gövdeden malzeme çıkarmıyor. Konumu, derinliği veya işlem sırasını değiştirin.")
        previous.Visibility = tool.Visibility = False
        result.Visibility = True
        return result
    except ValueError:
        raise
    except Exception as exc:
        raise ValueError(f"{label} uygulanamadı. Önceki işlemleri ve kesim ölçülerini kontrol edin.") from exc


def build(model):
    """Return a live FreeCAD document and the sole visible finished solid."""
    normalized = validate(model)
    doc = App.newDocument("Eksen")
    try:
        params = doc.addObject("App::VarSet" if "App::VarSet" in doc.supportedTypes()
                               else "App::DocumentObjectGroup", "Dimensions")
        params.Label = "Ölçüler"
        base = _solid(doc, params, normalized["stock"], 0)
        cutters = [_solid(doc, params, feature, i)
                   for i, feature in enumerate(normalized["features"], 1)]
        obj = base
        if cutters:
            # Validation guarantees disjoint cutters. A compound avoids
            # repeating the entire body boolean for every individual cut.
            tool = cutters[0]
            if len(cutters) > 1:
                tool = doc.addObject("Part::Compound", "Tools")
                tool.Label = "Kesici geometriler"
                tool.Links = cutters
            obj = doc.addObject("Part::Cut", "Result")
            obj.Base, obj.Tool = base, tool
            obj.Refine = True
            obj.Label = "Parça"
        doc.recompute()
        for item in doc.Objects:
            if "Invalid" in item.State:
                raise ValueError("Parça oluşturulamadı. Ölçüleri ve köşe yarıçaplarını kontrol edin.")
            if hasattr(item, "Shape"):
                item.Visibility = item.Name == obj.Name
        result = obj.Shape
        if result.isNull() or len(result.Solids) != 1 or not result.isValid() or result.Volume <= 0:
            raise ValueError("Ölçüler geçerli bir katı oluşturmuyor.")
        return doc, obj
    except BaseException:
        App.closeDocument(doc.Name)
        raise


def mesh(obj, tolerance=.035):
    """Triangulated surface for rendering, plus genuine analytic edge paths."""
    s = obj.Shape
    points, indices = s.tessellate(tolerance)
    def xyz(p):
        return [round(p.x, 6), round(p.y, 6), round(p.z, 6)]
    paths = []
    for e in s.Edges:
        if e.Length < 1e-8:continue
        if isinstance(e.Curve, Part.Line):
            # Suppress visually misleading vertical seam lines on cylinders.
            if e.BoundBox.ZLength > _EPS and len(s.ancestorsOfType(e, Part.Face)) < 2:
                continue
            line = e.discretize(Number=2)
        else:
            line = e.discretize(Angular=0.07, Curvature=0.02)
        paths.append([xyz(p) for p in line])
    return dict(vertices=[xyz(p) for p in points], faces=[list(f) for f in indices],
                 edges=paths, volume=s.Volume, area=s.Area,
                 brepCorners=[xyz(v.Point) for v in s.Vertexes], brepFaceCount=len(s.Faces))


def _dxf(obj, path):
    """2D top outlines in WCS, real circles and CCW arcs instead of polylines."""
    top = next(f for f in obj.Shape.Faces if abs(f.BoundBox.ZMax) < _EPS
               and f.BoundBox.ZLength < _EPS)
    data = []
    def put(*pairs):
        data.extend(str(x) if not isinstance(x, float) else f"{x:.10g}" for x in pairs)
    put(0, "SECTION", 2, "HEADER", 9, "$ACADVER", 1, "AC1015",
        9, "$INSUNITS", 70, 4, 9, "$MEASUREMENT", 70, 1, 0, "ENDSEC",
        0, "SECTION", 2, "TABLES", 0, "TABLE", 2, "LAYER", 5, "2", 330, "0",
        100, "AcDbSymbolTable", 70, 3)
    for layer, color, handle in (("0", 7, "10"), ("OUTLINE", 7, "11"), ("CUT", 3, "12")):
        put(0, "LAYER", 5, handle, 330, "2", 100, "AcDbSymbolTableRecord", 100, "AcDbLayerTableRecord",
            2, layer, 70, 0, 62, color, 6, "CONTINUOUS")
    put(0, "ENDTAB", 0, "ENDSEC", 0, "SECTION", 2, "ENTITIES")
    handle = 0x100
    for wire in top.Wires:
        layer = "OUTLINE" if wire.isSame(top.OuterWire) else "CUT"
        for e in wire.OrderedEdges:
            handle += 1
            start, end = e.valueAt(e.FirstParameter), e.valueAt(e.LastParameter)
            curve = e.Curve
            if isinstance(curve, Part.Line):
                put(0, "LINE", 5, f"{handle:X}", 100, "AcDbEntity", 8, layer, 100, "AcDbLine",
                    10, start.x, 20, start.y, 30, 0, 11, end.x, 21, end.y, 31, 0)
            elif isinstance(curve, Part.Circle):
                center = curve.Center
                full = e.isClosed()
                put(0, "CIRCLE" if full else "ARC", 5, f"{handle:X}", 100, "AcDbEntity", 8, layer,
                    100, "AcDbCircle", 10, center.x, 20, center.y, 30, 0, 40, curve.Radius)
                if not full:
                    if curve.Axis.z < 0:
                        start, end = end, start
                    def angle(p):
                        return round(math.degrees(math.atan2(p.y-center.y, p.x-center.x)), 9) % 360
                    put(100, "AcDbArc", 50, angle(start), 51, angle(end))
            else:
                raise ValueError("DXF çıktısı yalnızca doğru, yay ve daireleri destekliyor.")
    put(0, "ENDSEC", 0, "EOF")
    path.write_text("\n".join(data) + "\n", encoding="ascii")


def export(doc, obj, fmt, filename):
    """Write native FreeCAD project, single-solid exchange, mesh or top profile."""
    path = Path(filename)
    if fmt == "step":
        obj.Shape.exportStep(str(path))
    elif fmt == "stl":
        obj.Shape.exportStl(str(path), 0.01)
    elif fmt == "fcstd":
        doc.saveAs(str(path))
    elif fmt == "dxf":
        _dxf(obj, path)
    else:
        raise ValueError("Desteklenmeyen dışa aktarma biçimi.")
    if not path.is_file() or path.stat().st_size == 0:
        raise ValueError("FreeCAD dosyayı yazamadı.")
