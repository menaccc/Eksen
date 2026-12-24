"""Exact profile loops, sketch corner arcs and native end conditions."""
import math
import FreeCAD as App
import Part
import Sketcher
import planes

V = App.Vector
Z = V(0, 0, 1)
ENDS = ("blind", "through", "mid", "both", "next", "face", "offset", "two")


def _limit(raw, mode):
    result = planes.validate(raw)
    link = raw.get("association")
    if link is None:
        return result
    if (mode=="base" or not isinstance(link,dict)
            or link.get("kind") not in ("face","vertex")
            or any(type(link.get(k)) is not int or not 1<=link[k]<=2**31-1
                   for k in ("index","faces","vertices"))
            or link["index"]>link["faces" if link["kind"]=="face" else "vertices"]):
        raise ValueError("İşlem öncesi gövdeden geçerli bir yüz veya köşe seçin.")
    result["association"]={k:link[k] for k in ("kind","index","faces","vertices")}
    if link["kind"]=="vertex":
        sides=link.get("sides")
        if not isinstance(sides,list) or len(sides)!=3 or any(type(x) is not int or x not in (-1,0,1) for x in sides):
            raise ValueError("Köşe bağlantısı geçersiz. Köşeyi yeniden seçin.")
        result["association"]["sides"]=list(sides)
    return result


def resolve(spec, previous):
    """Resolve bound limits on each rebuild, leaving stored snapshots untouched."""
    out=spec.copy()
    for key in ("start","endPlane"):
        stored=spec.get(key,{})
        link=stored.get("association")
        if not link:
            continue
        shape=previous.Shape
        faces,vertices=shape.Faces,shape.Vertexes
        error="Bağlı yüz veya köşe değişti. Başlangıç ve bitiş menüsünden yeniden seçin."
        if len(faces)!=link["faces"] or len(vertices)!=link["vertices"]:
            raise ValueError(error)
        i=link["index"]-1
        if link["kind"]=="face":
            current=planes.describe(faces[i],i+1)
            if current is None or V(*stored["normal"]).dot(V(*current["normal"])) < 1-1.e-6:
                raise ValueError(error)
            out[key]=planes.validate(current)
        else:
            p=list(vertices[i].Point)
            xyz=[list(v.Point) for v in vertices]
            sides=[-1 if abs(a-min(col))<1.e-5 else 1 if abs(a-max(col))<1.e-5 else 0
                   for a,col in zip(p, zip(*xyz))]
            if sides!=link["sides"]:
                raise ValueError(error)
            frame=spec.get("plane",dict(id=0,normal=[0,0,1],u=[1,0,0],v=[0,1,0]))
            out[key]=dict(frame,origin=p,id=0)
    return out


def options(raw, out, number):
    kind, mode = out["kind"], out["mode"]
    end = raw.get("end", "blind")
    if end not in ENDS:
        raise ValueError("Geçerli bir ekstrüzyon bitişi seçin.")
    if kind != "extrude" and end != "blind":
        raise ValueError("Bu bitiş yalnızca ekstrüzyonda kullanılabilir.")
    if mode != "cut" and end in ("through", "both"):
        raise ValueError("Boydan boya yalnızca kesme işleminde kullanılabilir.")
    if mode == "base" and end == "next":
        raise ValueError("Sonraki yüz için mevcut bir katı gerekiyor.")
    if "end" in raw:
        out["end"] = end
    if end in ("face", "offset"):
        out["endPlane"] = _limit(raw.get("endPlane"),mode)
    if end == "offset":
        out["endOffset"] = number(raw.get("endOffset"), "Bitiş ofseti")
    if end == "two":
        out["reverseLength"] = number(raw.get("reverseLength"), "İkinci mesafe", .01)
    if raw.get("start") is not None:
        if kind != "extrude":
            raise ValueError("Başlangıç yüzü yalnızca ekstrüzyonda seçilebilir.")
        out["start"] = _limit(raw["start"],mode)
        n = V(*out["start"]["normal"])
        base = V(*out["plane"]["normal"]) if "plane" in out else Z
        if n.cross(base).Length > 1e-6:
            if raw.get("slopingStart") is not True or abs(n.dot(base))<1.e-6:
                raise ValueError("Başlangıç yüzü ekstrüzyon doğrultusunu kesmeli.")
            if end not in ("blind","through","face","offset") or raw.get("pattern"):
                raise ValueError("Eğik başlangıç için tek yönlü mesafe, tümünden geç veya yüz bitişi seçin. Dizi kullanılamaz.")
            out["slopingStart"]=True
    thin = number(raw.get("thin", 0), "Cidar kalınlığı")
    if thin:
        if abs(thin) < .01 or out.get("innerProfiles"):
            raise ValueError("İnce cidar için en az 0,01 mm ve tek profil kullanın.")
        if raw.get("pattern"):
            raise ValueError("İnce cidara profil dizisi uygulanamaz.")
        out["thin"] = thin
    if type(raw.get("open", False)) is not bool:
        raise ValueError("Açık çizgi seçimi geçersiz.")
    if raw.get("open"):
        p = out["profile"]
        if thin <= 0 or p["type"] != "polygon" or p.get("r") or p.get("radii"):
            raise ValueError("Açık çizgi için pozitif cidar kalınlığı ve düz kenarlar gerekiyor.")
        out["open"] = True
    taper = number(raw.get("taper", 0), "Eğim açısı", -80, 80, "derece")
    if taper:
        if kind != "extrude" or thin or out.get("slopingStart"):
            raise ValueError("Eğim için düz başlangıçlı, kapalı ekstrüzyon profili kullanın.")
        out["taper"] = taper
    if kind == "revolve" and "angleMode" in raw:
        how = raw["angleMode"]
        if how not in ("one", "two", "mid"):
            raise ValueError("Dönüş yönü geçersiz.")
        out["angleMode"] = how
        if how == "two":
            back = number(raw.get("reverseAngle"), "İkinci açı", .01, 360, "derece")
            if out["angle"] + back > 360+1e-8:
                raise ValueError("İki dönüş açısının toplamı 360° değerini aşamaz.")
            out["reverseAngle"] = back


def radii(raw, profile, number):
    if "radii" in raw:
        rs = raw["radii"]
        if not isinstance(rs, list) or len(rs) != len(profile["points"]):
            raise ValueError("Köşe sayısı kadar yarıçap girin.")
        values = [number(r, "Köşe yarıçapı", 0) for r in rs]
        if any(values):
            profile["radii"] = values
    elif "r" in raw:
        r = number(raw["r"], "Köşe yarıçapı", 0)
        if r:
            profile["r"] = r


def rounded(sketch, p):
    """Trim straight segments and join adjacent tangent points by real arcs."""
    pts = [V(x, y, 0) for x, y in p["points"]]
    n = len(pts)
    values = p.get("radii", [p.get("r", 0)]*n)
    corners = []
    for i, (point, radius) in enumerate(zip(pts, values)):
        if not radius:
            corners.append((point, None, point, 0.))
            continue
        left = (pts[i-1]-point).normalize()
        right = (pts[(i+1)%n]-point).normalize()
        half = left.getAngle(right)/2
        if radius < .001 or half < 1e-6 or math.pi/2-half < 1e-6:
            raise ValueError(f"{i+1}. köşe yuvarlatılamıyor. Açıyı veya yarıçapı değiştirin.")
        trim = radius/math.tan(half)
        midpoint = point+(left+right).normalize()*(radius/math.sin(half)-radius)
        corners.append((point+left*trim, midpoint, point+right*trim, trim))
    curves = []
    for i, (entry, mid, exit_pt, trim) in enumerate(corners):
        remaining = (pts[i]-pts[i-1]).Length-trim-corners[i-1][3]
        if remaining < -1e-7:
            raise ValueError(f"{i+1}. köşede yuvarlatmalar çakışıyor. Yarıçapı azaltın.")
        if remaining > 1e-7:
            curves.append(Part.LineSegment(corners[i-1][2], entry))
        if mid is not None:
            curves.append(Part.Arc(entry, mid, exit_pt))
    ids = sketch.addGeometry(curves, False)
    sketch.addConstraint([Sketcher.Constraint("Block", i) for i in ids])


def check_loops(sketch, count, *, face_sketch=False):
    """Validate simple loops. A face sketch may include several cut regions."""
    wires = sketch.Shape.Wires
    error = ("Profilleri kapat. Çizgiler birbirini kesmemeli veya birbirine değmemeli."
             if face_sketch else "Konturlar kapalı olmalı. İç profiller dış sınırı veya birbirlerini kesemez.")
    if len(wires) != count or any(not w.isClosed() for w in wires):
        raise ValueError(error)
    # Sketcher may change wire order. Identify the designated outer contour
    # by a point on the first sketch element in model coordinates.
    geom = sketch.Geometry[0].toShape()
    sample = geom.valueAt((geom.FirstParameter+geom.LastParameter)/2)
    marker = Part.Vertex(sketch.Placement.multVec(sample))
    wires.sort(key=lambda wire: marker.distToShape(wire)[0])
    faces = [Part.Face(wire) for wire in wires]
    if any(not f.isValid() or f.Area <= 1e-10 for f in faces):
        raise ValueError(error)
    for i, wire in enumerate(wires[1:], 1):
        point = wire.Vertexes[0].Point
        if not face_sketch and not faces[0].isInside(point, 1.e-7, True):
            raise ValueError("İç kontur dış profilin tamamen içinde olmalı.")
        for j, other in enumerate(wires[:i]):
            if wire.distToShape(other)[0] < 1.e-6:
                raise ValueError(error)
            if not face_sketch and j and (faces[j].isInside(point, 1.e-7, True)
                      or faces[i].isInside(other.Vertexes[0].Point, 1.e-7, True)):
                raise ValueError("İç profiller iç içe geçemez.")


def wall(doc, sketch, spec):
    """A filled native 2D offset stays linked to the source sketch on reopen."""
    offset = doc.addObject("Part::Offset2D", "Wall")
    offset.Label = "İnce cidar"
    offset.Source = sketch
    offset.Join = "Intersection"
    offset.Fill = True
    offset.Value = spec["thin"]/2 if spec.get("open") else -spec["thin"]
    doc.recompute()
    shape = offset.Shape
    if ("Invalid" in offset.State or shape.isNull() or not shape.isValid()
            or len(shape.Faces) != 1 or len(shape.Wires) != (1 if spec.get("open") else 2)):
        raise ValueError("Cidar oluşturulamadı. Kalınlığı azaltın veya profili değiştirin.")
    offset.Visibility = False
    return offset


def _local_bounds(shape, origin, normal):
    rot = App.Rotation(normal, Z)
    frame = App.Placement(-rot.multVec(origin), rot)
    local = shape.copy(False, False)
    local.Placement = frame.multiply(local.Placement)
    return local.optimalBoundingBox(False, False), frame


def inclined_start(doc, sketch, spec):
    """Extend the sketch upstream then trim with the exact inclined half-space."""
    frame=sketch.Placement
    axis=frame.Rotation.multVec(Z)
    direction=-axis if spec["length"]>0 else axis
    n=V(*spec["start"]["normal"]).normalize()
    if n.dot(direction)<0:
        n=-n
    origin=V(*spec["start"]["origin"])+axis*spec["z"]
    box,_=_local_bounds(sketch.Shape,origin,n)
    lo=-box.ZMax/n.dot(direction)
    hi=-box.ZMin/n.dot(direction)
    shift=min(0.,lo)-.1
    if abs(shift)>1.e7:
        raise ValueError("Başlangıç düzlemi ekstrüzyon doğrultusuna çok yakın.")
    end=spec.get("end","blind")
    if end=="blind" and abs(spec["length"])<=hi+1.e-6:
        raise ValueError("Bitiş düzlemi eğik başlangıç yüzünü kesiyor. Mesafeyi artırın.")
    if end in ("face","offset"):
        target=spec["endPlane"]
        nt=V(*target["normal"]).normalize()
        if nt.dot(direction)<0:
            nt=-nt
        if nt.dot(direction)<1.e-6:
            raise ValueError("Bitiş yüzü ekstrüzyon doğrultusunu kesmeli.")
        # At each section point p the forward distance between limits is
        # (target-p).nt/(nt.d) - (origin-p).n/(n.d). It is affine in p.
        q=V(*target["origin"])-nt*spec.get("endOffset",0)
        slope=n*(1/n.dot(direction))-nt*(1/nt.dot(direction))
        gap=(q-frame.Base).dot(nt)/nt.dot(direction)-(origin-frame.Base).dot(n)/n.dot(direction)
        if slope.Length>1.e-10:
            gap+=_local_bounds(sketch.Shape,frame.Base,slope*(1/slope.Length))[0].ZMin*slope.Length
        if gap<=1.e-6:
            raise ValueError("Bitiş yüzü eğik başlangıcın tamamından ileride olmalı.")
    frame.Base=frame.Base+direction*shift
    sketch.Placement=frame
    doc.recompute()
    return dict(spec,length=math.copysign(abs(spec["length"])-shift,spec["length"])),(origin,-n)


def _next(previous, source, direction):
    """First forward boundary encountered by the section's centre line."""
    if not source.Shape.Wires:
        raise ValueError("Sonraki yüz için kapalı bir kesit gerekiyor.")
    wire = max(source.Shape.Wires, key=lambda w: Part.Face(w).Area)
    start = Part.Face(wire).CenterOfMass
    shape = previous.Shape
    length = (shape.BoundBox.Center-start).Length+shape.BoundBox.DiagonalLength+1
    ray = Part.makeLine(start, start+direction*length)
    hits = [(direction.dot(v.Point-start), v) for v in ray.section(shape).Vertexes]
    hits = [(d, v) for d, v in hits if d > 1e-6]
    if hits:
        vertex = min(hits, key=lambda hit: hit[0])[1]
        for face in shape.Faces:
            if vertex.distToShape(face)[0] > 1e-6:
                continue
            axes = planes._unit_axes(face)
            if axes and abs(axes[2].dot(direction)) > 1e-6:
                return dict(normal=list(axes[2]), origin=list(vertex.Point))
    raise ValueError("Kesit merkezinin ilerisinde düz bir yüz bulunamadı. Bitiş yüzü seçin.")


def configure(tool, spec, previous, source, frame):
    """Configure the native extrusion. Return an optional inclined cutoff."""
    direction = frame.Rotation.multVec(V(0, 0, -1 if spec["length"] > 0 else 1))
    tool.Dir = direction
    tool.Base = source
    tool.Symmetric = spec.get("end") == "mid"
    end = spec.get("end", "blind")
    distance = abs(spec["length"])
    clipping = None
    if end in ("both", "through"):
        box, _ = _local_bounds(previous.Shape, frame.Base, direction)
        distance = max(0., box.ZMax)
        if end == "both":
            tool.LengthRev = max(0., -box.ZMin)
        elif distance <= 0:
            raise ValueError("Kesme yönü gövdeden uzağa bakıyor. Ekstrüzyon yönünü ters çevirin.")
    elif end == "two":
        tool.LengthRev = spec["reverseLength"]
    elif end in ("face", "offset", "next"):
        target = _next(previous, source, direction) if end == "next" else spec["endPlane"]
        n = V(*target["normal"]).normalize()
        if n.dot(direction) < 0:
            n = -n
        alignment = n.dot(direction)
        if alignment < 1e-6:
            raise ValueError("Ekstrüzyon doğrultusu hedef yüzü kesmiyor.")
        origin = V(*target["origin"])-n*spec.get("endOffset", 0.)
        if n.cross(direction).Length < 1e-7:
            distance = (origin-frame.Base).dot(direction)
        else:
            if spec.get("taper") or spec.get("pattern"):
                raise ValueError("Eğik bitiş yüzünde eğim ve dizi kullanılamaz.")
            box, _ = _local_bounds(source.Shape, origin, n)
            if box.ZMax > 1e-7:
                raise ValueError("Hedef yüz profilin tamamının ilerisinde olmalı.")
            distance = -box.ZMin/alignment+.1
            clipping = origin, n
        if not .001 <= distance <= 1e8:
            raise ValueError("Hedef yüz seçili yönde değil. Yönü veya ofseti değiştirin.")
    tool.LengthFwd = distance
    if spec.get("taper"):
        tool.TaperAngle = spec["taper"]
        if end in ("two", "both", "mid"):
            tool.TaperAngleRev = spec["taper"]
    return clipping


def trim(doc, tool, clipping):
    """Cut away the half-space beyond an inclined target using native objects."""
    origin, n = clipping
    box, frame = _local_bounds(tool.Shape, origin, n)
    cutter = doc.addObject("Part::Box", "EndLimit")
    cutter.Label = "Bitiş sınırı"
    cutter.Length = box.XLength+2
    cutter.Width = box.YLength+2
    cutter.Height = max(box.ZMax+1, 1.)
    local = App.Placement(V(box.XMin-1, box.YMin-1, 0), App.Rotation())
    cutter.Placement = frame.inverse().multiply(local)
    result = doc.addObject("Part::Cut", "TrimmedExtrusion")
    result.Label = "Yüzeye kadar"
    result.Base, result.Tool, result.Refine = tool, cutter, True
    doc.recompute()
    tool.Visibility = cutter.Visibility = False
    return result
