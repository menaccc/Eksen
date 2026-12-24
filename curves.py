"""3D path and datum construction using native FreeCAD curves and sweeps."""
import math
from pathlib import Path
import tempfile

import FreeCAD as App
import Part

V = App.Vector
Z = V(0, 0, 1)
_XYZ = ("xyz", "polyline", "project")
_HELICES = ("helix", "variable", "cone", "spiral")


def _number(x, name, lo=-100000, hi=100000):
    if type(x) not in (int, float) or not lo <= x <= hi:
        raise ValueError(f"{name} {lo:g} ile {hi:g} arasında olmalı.")
    return float(x)


def _vector(raw):
    if not isinstance(raw, (list, tuple)) or len(raw) != 3:
        raise ValueError("X, Y ve Z için üç koordinat girin.")
    return V(*[_number(x, "Koordinat") for x in raw])


def _unit(raw):
    v = _vector(raw)
    if v.Length < 1e-8:
        raise ValueError("Eksen yönü sıfır olamaz.")
    return v.normalize()


def _frame(point, direction):
    n = direction.normalize()
    u = Z.cross(n)
    if u.Length < 1e-8:
        x = V(1, 0, 0)
        u = x - n*x.dot(n)
    u.normalize()
    return dict(id=0, origin=list(point), normal=list(n), u=list(u), v=list(n.cross(u)))


def _support(raw):
    if not isinstance(raw, dict):
        raise ValueError("Bir düzlem seçin.")
    return _vector(raw.get("origin")), _unit(raw.get("normal"))


def _references(model):
    import parts
    doc, obj = parts.build(parts.validate(model))
    try:
        s = obj.Shape
        axes, points = [], []
        def add(kind, index, point, direction):
            axes.append(dict(kind=kind, index=index, origin=list(point), axis=list(direction)))
        for i, edge in enumerate(s.Edges[:1000], 1):
            curve = edge.Curve
            if isinstance(curve, Part.Line) and edge.Length > 1e-6:
                t = (edge.FirstParameter+edge.LastParameter)/2
                add("line", i, edge.valueAt(t), edge.tangentAt(t))
            elif isinstance(curve, Part.Circle):
                add("circle", i, curve.Center, curve.Axis)
                points.append(dict(kind="arc", index=i, point=list(curve.Center)))
        for i, face in enumerate(s.Faces[:1000], 1):
            surface = face.Surface
            if isinstance(surface, (Part.Cylinder, Part.Cone)):
                add("cylinder" if isinstance(surface, Part.Cylinder) else "cone",
                    i, surface.Center, surface.Axis)
        points.extend(dict(kind="vertex", index=i, point=list(vertex.Point))
                      for i, vertex in enumerate(s.Vertexes[:1000], 1))
        points.insert(0, dict(kind="mass", index=0, point=list(s.Solids[0].CenterOfMass)))
        return dict(axes=axes, points=points)
    finally:
        App.closeDocument(doc.Name)


def _spline(points):
    if len(points) == 2:
        return Part.makePolygon(points)
    spline = Part.BSplineCurve()
    spline.interpolate(Points=points, PeriodicFlag=False, Tolerance=1.e-7)
    return Part.Wire([spline.toShape()])


def _helix(data, kind):
    radius = _number(data.get("radius", 15), "Yarıçap", .05, 2000)
    turns = _number(data.get("turns", 4), "Tur", .05, 40)
    pitch = 0 if kind == "spiral" else _number(data.get("pitch", 8), "Adım", .01, 2000)
    end_pitch = _number(data.get("endPitch", 12), "Son adım", .01, 2000) if kind == "variable" else pitch
    end = _number(data.get("endRadius", 30), "Son yarıçap", .05, 2000) if kind in ("spiral", "cone") else radius
    if kind in ("spiral", "cone") and abs(radius-end) < .001:
        raise ValueError("Başlangıç ve son yarıçapları farklı olmalı.")
    angle = _number(data.get("angle", 0), "Başlangıç açısı", -360, 360)
    left = data.get("left", False)
    if type(left) is not bool:
        raise ValueError("Sarım yönü geçersiz.")
    height = turns*(pitch+end_pitch)/2
    if height > 10000:
        raise ValueError("Helis yüksekliği 10000 mm sınırını aşıyor.")
    count = max(16, math.ceil(turns*36))
    if kind == "helix":
        wire = Part.makeHelix(pitch, height, radius, 0, left)
    else:
        # Pitch changes linearly with turn count. Its integral is axial travel.
        points = []
        for i in range(count+1):
            t = i/count
            a = (-1 if left else 1)*math.tau*turns*t
            r = radius+(end-radius)*t
            z = turns*t*(pitch+(end_pitch-pitch)*t/2)
            points.append(V(r*math.cos(a), r*math.sin(a), z))
        wire = _spline(points)
    location = _vector(data.get("origin", [0, 0, 0]))
    axis = _unit(data.get("axis", [0, 0, 1]))
    rotation = App.Rotation(Z, axis).multiply(App.Rotation(Z, angle))
    wire.Placement = App.Placement(location, rotation).multiply(wire.Placement)
    gap = abs(end-radius)/turns if kind == "spiral" else min(pitch, end_pitch)
    return wire, count*3+1, min(gap, 2*min(radius, end)), height


def _path(data, kind):
    if kind in _HELICES:
        return _helix(data, kind)
    if kind in _XYZ:
        rows = data.get("points")
        if not isinstance(rows, list) or not 2 <= len(rows) <= 256:
            raise ValueError("2 ile 256 arasında XYZ noktası girin.")
        points = [_vector(row) for row in rows]
        if kind == "project":
            o, n = _support(data.get("plane"))
            points = [p-n*(p-o).dot(n) for p in points]
        if any((a-b).Length < 1.e-5 for a, b in zip(points, points[1:])):
            raise ValueError("Ardışık noktalar birbirinden farklı olmalı.")
        wire = Part.makePolygon(points) if kind == "polyline" else _spline(points)
        return wire, min(5000, 32*len(points)+1), None, None
    if kind == "point":
        p = _vector(data.get("origin"))
        if data.get("plane") is not None:
            o, n = _support(data["plane"])
            p -= n*(p-o).dot(n)
        return Part.Vertex(p), 1, None, None
    if kind == "two":
        rows = data.get("points")
        if not isinstance(rows, list) or len(rows) != 2:
            raise ValueError("Eksen için tam iki XYZ noktası girin.")
        a, b = map(_vector, rows)
        if (a-b).Length < 1.e-5:
            raise ValueError("Eksen için farklı iki nokta seçin.")
        center, direction = (a+b)*.5, (b-a).normalize()
    elif kind == "axis":
        center, direction = _vector(data.get("origin")), _unit(data.get("axis"))
    elif kind == "intersection":
        a, n = _support(data.get("plane"))
        b, m = _support(data.get("other"))
        d = n.cross(m)
        if d.Length < 1e-6:
            raise ValueError("Paralel düzlemlerin tek bir kesişim ekseni yok.")
        center = (m.cross(d)*a.dot(n)+d.cross(n)*b.dot(m))/d.dot(d)
        direction = d.normalize()
    else:
        raise ValueError("Eğri veya eksen tipi geçersiz.")
    offset = direction*(_number(data.get("length", 100), "Eksen uzunluğu", .01, 10000)/2)
    return Part.makePolygon([center-offset, center+offset]), 2, None, None


def _station(edges, length):
    for edge in edges[:-1]:
        if length <= edge.Length:
            break
        length -= edge.Length
    else:
        edge = edges[-1]
    if length < 1e-8:
        t = edge.FirstParameter
    elif length > edge.Length-1e-8:
        t = edge.LastParameter
    else:
        t = edge.getParameterByLength(length)
    return edge.valueAt(t), edge.tangentAt(t)


def _sweep(wire, diameter, gap, kind):
    if kind == "point" or wire.isClosed():
        raise ValueError("Katı süpürme için açık bir yol seçin.")
    if diameter < .05 or gap is not None and diameter >= .98*gap:
        raise ValueError("Tel çapı en az 0,05 mm olmalı ve komşu sarımlara değmemeli.")
    if wire.Length > 12000 or len(wire.Edges) > 64:
        raise ValueError("Süpürme için yolu 12 m ve 64 kenarla sınırlayın.")
    start, tangent = _station(wire.OrderedEdges, 0)
    ring = Part.Wire([Part.makeCircle(diameter/2, start, tangent)])
    result = wire.makePipeShell([ring], True, False, 1 if kind == "polyline" else 0)
    if result.isNull() or len(result.Solids) != 1 or not result.isValid() or result.Volume <= 0:
        raise ValueError("Geçerli katı oluşmadı. Tel çapını veya yolun eğriliğini azaltın.")
    return result.Solids[0]


def _export(fmt, shape, points, nodes):
    if fmt == "csv":
        lines = ["X;Y;Z"]+[";".join(f"{n:.10g}" for n in p) for p in nodes]
        return ("\n".join(lines)+"\n").encode("ascii")
    if fmt == "dxf":
        # DXF 3D POLYLINE, WCS coordinates, with separate POINT entities.
        lines = []
        def put(*args):
            lines.extend(str(x) for x in args)
        put(0,"SECTION",2,"HEADER",9,"$ACADVER",1,"AC1015",9,"$INSUNITS",70,4,0,"ENDSEC")
        put(0,"SECTION",2,"ENTITIES")
        if len(points) > 1:
            put(0,"POLYLINE",8,"PATH",66,1,10,0,20,0,30,0,70,8)
            for x, y, z in points:
                put(0,"VERTEX",8,"PATH",10,x,20,y,30,z,70,32)
            put(0,"SEQEND",8,"PATH")
        for x, y, z in nodes:
            put(0,"POINT",8,"NODES",10,x,20,y,30,z)
        put(0,"ENDSEC",0,"EOF")
        return ("\n".join(lines)+"\n").encode("ascii")
    if fmt != "step":
        raise ValueError("Eğri çıktı türü geçersiz.")
    with tempfile.TemporaryDirectory(prefix="eksen-path-") as tmp:
        path = Path(tmp)/"path.step"
        shape.exportStep(str(path))
        if not path.is_file() or path.stat().st_size < 100:
            raise ValueError("STEP çıktısı yazılamadı.")
        return path.read_bytes()


def _preview(solid, diameter):
    # Control angular deflection as well as chord error. A normal CAD export
    # tessellation can require hundreds of thousands of triangles for a coil.
    try:
        import MeshPart
    except ImportError:
        vertices, faces = solid.tessellate(.2)
    else:
        surface = MeshPart.meshFromShape(Shape=solid, LinearDeflection=max(.04, diameter*.07),
                                         AngularDeflection=.46, Relative=False)
        vertices, faces = surface.Topology
    return dict(vertices=[list(v) for v in vertices], faces=[list(f) for f in faces], edges=[])


def run(data):
    """Return preview/measurement data or the requested STEP, DXF or CSV bytes."""
    if not isinstance(data, dict):
        raise ValueError("Eğri ayarları geçersiz.")
    kind = data.get("kind")
    if kind == "references":
        return _references(data.get("model"))
    count = data.get("nodes", 9)
    if type(count) is not int or not 2 <= count <= 256:
        raise ValueError("Nokta sayısı 2 ile 256 arasında bir tam sayı olmalı.")
    station = _number(data.get("station", 50), "Yol yüzdesi", 0, 100)
    diameter = _number(data.get("diameter", 0), "Tel çapı", 0, 200)
    try:
        path, samples, gap, height = _path(data, kind)
        if path.isNull() or not path.isValid():
            raise ValueError("Eğri oluşturulamadı.")
        if kind == "point":
            point = path.Point
            direction = _unit(data.get("axis", [0, 0, 1]))
            points = nodes = [list(point)]
            length = 0.
        else:
            edges, length = path.OrderedEdges, path.Length
            if not math.isfinite(length) or length <= 1.e-6:
                raise ValueError("Yol uzunluğu geçersiz.")
            point, direction = _station(edges, length*station/100)
            nodes = [list(_station(edges, length*i/(count-1))[0]) for i in range(count)]
            points = (data["points"] if kind == "polyline" else
                      [list(v) for v in path.discretize(QuasiNumber=samples)])
        if data.get("fmt") in ("csv", "dxf"):
            return _export(data["fmt"], path, points, nodes)
        solid = _sweep(path, diameter, gap, kind) if diameter else None
        if data.get("fmt"):
            return _export(data["fmt"], solid if diameter else path, points, nodes)
        result = dict(length=length, height=height, nodes=nodes, path=points,
                      plane=_frame(point, direction))
        if diameter:
            if data.get("insert"):
                import exchange
                record = exchange.validate(dict(label="Süpürme", brep=solid.exportBrepToString()))
                result["model"] = dict(exchange=record, features=[])
            else:
                result["mesh"] = _preview(solid, diameter)
            result["volume"] = solid.Volume
        return result
    except (RuntimeError, ArithmeticError, Part.OCCError):
        raise ValueError("Eğri oluşturulamadı. Noktaları, tel çapını ve adımı kontrol edin.") from None
