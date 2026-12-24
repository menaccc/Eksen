"""Editable Sketcher profiles, Part extrusions/revolutions and boolean steps."""
import math

import FreeCAD as App
import Part
import Sketcher
import planes
import profiletools


_LIMIT = 2000
_MAX_POINTS = 128
_SCALE = 1_000_000


def _number(value, label, low=-_LIMIT, high=_LIMIT, unit="mm"):
    if isinstance(value, bool) or not isinstance(value, (int, float, str)):
        raise ValueError(f"{label} için sayı girin.")
    try:
        value = round(float(value), 6)
    except (ValueError, OverflowError):
        raise ValueError(f"{label} için sayı girin.") from None
    if not math.isfinite(value) or not low <= value <= high:
        raise ValueError(f"{label} {low:g} ile {high:g} {unit} arasında olmalı.")
    return value


def _turn(a, b, c):
    return (b[0]-a[0])*(c[1]-a[1]) - (b[1]-a[1])*(c[0]-a[0])


def _intersect(a, b, c, d):
    # The interval test also handles collinear segments.
    for i in (0, 1):
        if max(a[i], b[i]) < min(c[i], d[i]) or max(c[i], d[i]) < min(a[i], b[i]):
            return False
    return (_turn(a, b, c)*_turn(a, b, d) <= 0 and
            _turn(c, d, a)*_turn(c, d, b) <= 0)


def _polygon(raw, opened=False):
    minimum = 2 if opened else 3
    if not isinstance(raw, (list, tuple)) or not minimum <= len(raw) <= _MAX_POINTS+1:
        raise ValueError(f"Çokgen için {minimum} ile {_MAX_POINTS} arasında köşe girin.")
    pts = []
    for i, p in enumerate(raw, 1):
        if not isinstance(p, (list, tuple)) or len(p) != 2:
            raise ValueError(f"{i}. köşe için iki koordinat girin.")
        pts.append([_number(p[0], f"{i}. köşenin X değeri"),
                    _number(p[1], f"{i}. köşenin Y değeri")])
    if opened and pts[0] == pts[-1]:
        raise ValueError("Açık çizginin uçları farklı noktalarda olmalı.")
    if pts[0] == pts[-1]:
        pts.pop()
    n = len(pts)
    if n < minimum or n > _MAX_POINTS:
        raise ValueError(f"Çokgen için {minimum} ile {_MAX_POINTS} arasında köşe girin.")

    # Integer orientation tests at input precision avoid floating-point errors
    # when a corner touches a distant straight edge.
    xy = [(round(x*_SCALE), round(y*_SCALE)) for x, y in pts]
    edges = list(zip(xy, xy[1:]+xy[:1]))
    if opened:
        edges.pop()
    for i, (a, b) in enumerate(edges):
        if math.dist(a, b) < .01*_SCALE:
            raise ValueError(f"{i+1}. kenar en az 0,01 mm olmalı.")
        prev = xy[i-1]
        dot = (prev[0]-a[0])*(b[0]-a[0]) + (prev[1]-a[1])*(b[1]-a[1])
        if (i or not opened) and _turn(prev, a, b) == 0 and dot > 0:
            raise ValueError("Ardışık kenarlar üst üste biniyor.")
        for j in range(i+2, len(edges)):
            if i == 0 and j == n-1:
                continue
            if _intersect(a, b, *edges[j]):
                raise ValueError(f"{i+1}. ve {j+1}. kenarlar kesişiyor.")
    if not opened and sum(a[0]*b[1]-a[1]*b[0] for a, b in edges) == 0:
        raise ValueError("Çokgenin alanı sıfır olamaz.")
    return pts


def validate(spec):
    """Return a clean JSON-compatible step in mm/degrees without mutating it."""
    if not isinstance(spec, dict):
        raise ValueError("Eskiz işlemi eksik.")
    kind, mode = spec.get("kind"), spec.get("mode", "base")
    if kind in ("loft", "sweep"):
        import loft
        return loft.validate(spec)
    if kind not in ("extrude", "revolve"):
        raise ValueError("Ekstrüzyon veya döndürme seçin.")
    if mode not in ("base", "add", "cut"):
        raise ValueError("Yeni gövde, ekleme veya kesme seçin.")
    axis = spec.get("axis", "y")
    if axis not in ("x", "y", "line"):
        raise ValueError("Dönme eksenini seçin.")
    axis_data = {}
    if axis == "line":
        if kind != "revolve":
            raise ValueError("Serbest eksen yalnızca döndürmede kullanılabilir.")
        pts = spec.get("axisPoints")
        if not isinstance(pts, list) or len(pts) != 2:
            raise ValueError("Dönme ekseni için iki farklı nokta seçin.")
        a, b = _polygon(pts, True)
        axis_data["axisPoints"] = [a,b]
        length_axis = math.dist(a,b)
        nx,ny = (a[1]-b[1])/length_axis,(b[0]-a[0])/length_axis
    else:
        nx,ny = (1.,0.) if axis=="y" else (0.,1.)
        a = (0.,0.)
    def radial(x,y):
        return (x-a[0])*nx+(y-a[1])*ny
    angle = _number(spec.get("angle", 360), "Dönme açısı", .01, 360, "derece")
    length = _number(spec.get("length", 20), "Ekstrüzyon uzunluğu")
    if abs(length) < .01:
        raise ValueError("Ekstrüzyon uzunluğu en az 0,01 mm olmalı.")
    z = _number(spec.get("z", 0), "Eskiz Z konumu")
    source = spec.get("profile")
    if not isinstance(source, dict):
        raise ValueError("Eskiz profili eksik.")
    if source.get("type") in ("circle", "ellipse", "slot"):
        x = _number(source.get("x", 0), "Merkez X")
        y = _number(source.get("y", 0), "Merkez Y")
        profile = dict(type=source["type"], x=x, y=y)
        if source["type"] == "circle":
            extent = profile["r"] = _number(source.get("r"), "Daire yarıçapı", .01)
        else:
            tilt = _number(source.get("angle", 0), "Profil açısı", -360, 360, "derece")
            profile["angle"] = tilt
            theta = math.radians(tilt)
            c = nx*math.cos(theta)+ny*math.sin(theta)
            s = -nx*math.sin(theta)+ny*math.cos(theta)
            if source["type"] == "ellipse":
                rx = _number(source.get("rx"), "Elips X yarıçapı", .01)
                ry = _number(source.get("ry"), "Elips Y yarıçapı", .01)
                profile.update(rx=rx, ry=ry)
                extent = math.hypot(rx*c, ry*s)
            else:
                w = _number(source.get("w"), "Yuva uzunluğu", .02)
                h = _number(source.get("h"), "Yuva genişliği", .02)
                if w-h < .01-1e-8:
                    raise ValueError("Yuva uzunluğu genişliğinden en az 0,01 mm fazla olmalı.")
                profile.update(w=w, h=h)
                extent = (h+(w-h)*abs(c))/2
        if kind == "revolve" and abs(radial(x,y)) <= extent+1e-8:
            raise ValueError("Profil dönme eksenine değmemeli veya ekseni kesmemeli.")
    elif source.get("type") == "periodic-spline":
        import splinedraft18
        if (kind != "extrude" or spec.get("open") or spec.get("end","blind") != "blind" or
                any(k in spec for k in ("innerProfiles","thin","taper","start","pattern","regions",
                                       "stages","relations","blocks","guides"))):
            raise ValueError("Kapalı spline için tek konturlu mesafe ekstrüzyonu kullanın.")
        profile=splinedraft18.validate(dict(profile=source))["profile"]
    elif source.get("type") == "polygon":
        points = _polygon(source.get("points"), spec.get("open", False))
        if kind == "revolve":
            radii = [radial(*p) for p in points]
            if min(radii) < -1.e-8 and max(radii) > 1.e-8:
                raise ValueError("Profil dönme ekseninin tek tarafında kalmalı.")
        profile = dict(type="polygon", points=points)
        profiletools.radii(source, profile, _number)
        # Keep the chosen resize anchor through save/reopen and linked features.
        if (source.get("rectAnchor") == "center" and len(points) == 4
                and not spec.get("open") and not source.get("bulges")
                and not profile.get("radii") and not profile.get("r")
                and all(points[i][1-i%2] == points[(i+1)%4][1-i%2] for i in range(4))):
            profile["rectAnchor"] = "center"
        if source.get('bulges'):
            if kind == 'revolve' and spec.get('open'):
                raise ValueError('Açık yay için ince cidarlı ekstrüzyon kullanın.')
            import sketcharcs
            sketcharcs.validate(source,profile,dict(spec,kind="extrude") if axis=="line" else spec)
    else:
        raise ValueError("Eskiz için çokgen, daire, elips veya yuva seçin.")
    result = dict(kind=kind, mode=mode, profile=profile, z=z,
                  length=length, angle=angle, axis=axis, **axis_data)
    if "plane" in spec:
        result["plane"] = planes.validate(spec["plane"])
        if "stockFace" in spec["plane"]:
            if mode == "base":
                raise ValueError("Bağlı yüz için mevcut plaka veya disk gerekiyor.")
            result["plane"]["stockFace"] = planes.stock_link(spec["plane"]["stockFace"], result["plane"])
    inner = spec.get("innerProfiles", [])
    if not isinstance(inner, list) or len(inner) > 24:
        raise ValueError("En fazla 24 iç kontur eklenebilir.")
    if inner:
        if any(isinstance(p,dict) and p.get("type")=="periodic-spline" for p in inner):
            raise ValueError("Kapalı spline iç kontur olarak desteklenmiyor.")
        result["innerProfiles"] = [validate(dict(kind=kind, axis=axis, profile=p, **axis_data))["profile"] for p in inner]
        if sum(len(p.get("points", [])) for p in [profile, *result["innerProfiles"]]) > 384:
            raise ValueError("Tüm çokgenlerde toplam en fazla 384 köşe kullanılabilir.")
    if "regions" in spec:
        regions = spec["regions"]
        if (kind!="extrude" or not inner or not isinstance(regions,list) or
                not 1<=len(regions)<=len(inner)+1 or
                any(type(i) is not int or not 0<=i<=len(inner) for i in regions) or
                len(set(regions))!=len(regions)):
            raise ValueError("Ekstrüzyon için en az bir geçerli kontur seçin.")
        result["regions"]=sorted(regions)
    profiletools.options(spec, result, _number)
    if "stages" in spec:
        stages=spec["stages"]
        if (kind!="extrude" or mode!="cut" or "plane" not in result
                or profile["type"] not in ("circle","slot") or inner or length<=0
                or any(k in result for k in ("thin","taper","start"))
                or result.get("end","blind") not in ("blind","through")
                or not isinstance(stages,list) or not 1<=len(stages)<=8):
            raise ValueError("Kademeli kesim için düz yüzde daire veya yuva, kör veya boydan boya kesim seçin.")
        d0=profile["r"]*2 if profile["type"]=="circle" else profile["h"]
        prev_d,prev_depth=2001.,0.
        result["stages"]=[]
        for stage in stages:
            if not isinstance(stage,dict):
                raise ValueError("Kademe çapı ve derinliği gerekli.")
            d=_number(stage.get("d"),"Kademe çapı",.02)
            depth=_number(stage.get("depth"),"Kademe derinliği",.01)
            if (d<=d0 or d>=prev_d or depth<=prev_depth or
                    result.get("end")!="through" and depth>=length or
                    profile["type"]=="slot" and d+profile["w"]-d0>2000+1.e-6):
                raise ValueError("Kademelerin çapı azalmalı, derinliği artmalı ve son delik daha derin olmalı.")
            result["stages"].append(dict(d=d,depth=depth))
            prev_d,prev_depth=d,depth
    if spec.get("pattern") is not None and mode != "base":
        import patterns
        result["pattern"] = patterns.validate(spec["pattern"])
    if "guides" in spec:
        guides=spec["guides"]
        if not isinstance(guides,list) or len(guides)>64:
            raise ValueError("En fazla 64 yardımcı çizim öğesi kullanılabilir.")
        for item in guides:
            if not isinstance(item,dict) or item.get("kind") not in ("point","line","center"):
                raise ValueError("Yardımcı çizim öğesi tanınmadı.")
            kind=item["kind"]
            pts=item.get("points")
            if not isinstance(pts,list) or len(pts)!=(1 if kind=="point" else 2) or any(not isinstance(x,list) or len(x)!=2 for x in pts):
                raise ValueError("Yardımcı öğenin koordinatları eksik.")
            points=[[_number(x,"X"),_number(y,"Y")] for x,y in pts]
            if len(points)==2 and math.dist(*points)<1e-5:
                raise ValueError("Yardımcı çizginin iki ucu farklı olmalı.")
            result.setdefault("guides",[]).append(dict(kind=kind,points=points))
    if spec.get("blocks") is not None:
        import sketchblocks
        blocks=sketchblocks.validate(spec["blocks"],result,_number)
        if blocks:
            result["blocks"]=blocks
    if spec.get("relations") is not None:
        import constraints
        result["relations"]=constraints.validate(spec["relations"],result)
    return result


def _slot(sketch, p):
    k = sketch.GeometryCount
    a = math.radians(p["angle"])
    ux = App.Vector(math.cos(a), math.sin(a), 0)
    uy = App.Vector(-math.sin(a), math.cos(a), 0)
    center = App.Vector(p["x"], p["y"], 0)
    r = p["h"]/2
    offset = ux*((p["w"]-p["h"])/2)
    left, right = center-offset, center+offset
    sketch.addGeometry([
        Part.LineSegment(left-uy*r, right-uy*r),
        Part.Arc(right-uy*r, right+ux*r, right+uy*r),
        Part.LineSegment(right+uy*r, left+uy*r),
        Part.Arc(left+uy*r, left-ux*r, left-uy*r)], False)
    c = Sketcher.Constraint
    constraints = [c("Tangent", k+i, 2, k+(i+1) % 4, 1) for i in range(4)]
    constraints.extend([c("Radius", k+1, r), c("Equal", k+1, k+3),
                        c("DistanceX", k+1, 3, right.x), c("DistanceY", k+1, 3, right.y),
                        c("DistanceX", k+3, 3, left.x), c("DistanceY", k+3, 3, left.y)])
    sketch.addConstraint(constraints)


def _ellipse(sketch, p):
    k = sketch.GeometryCount
    a = math.radians(p["angle"]+(90 if p["ry"] > p["rx"] else 0))
    minor, major = sorted((p["rx"], p["ry"]))
    ellipse = Part.Ellipse(App.Vector(p["x"], p["y"], 0), major, minor)
    ellipse.AngleXU = a
    sketch.addGeometry(ellipse, False)
    sketch.exposeInternalGeometry(k)
    # Sketcher stores the major construction diameter from +major to -major.
    line = sketch.Geometry[k+1]
    direction = line.EndPoint-line.StartPoint
    c = Sketcher.Constraint
    sketch.addConstraint([c("DistanceX", k, 3, p["x"]), c("DistanceY", k, 3, p["y"]),
                          c("Distance", k+1, major*2), c("Distance", k+2, minor*2),
                          c("Angle", k+1, math.atan2(direction.y, direction.x))])


def _axis(spec):
    if spec["axis"] == "line":
        a,b = (App.Vector(x,y,0) for x,y in spec["axisPoints"])
        return a, (b-a).normalize()
    return App.Vector(), App.Vector(1,0,0) if spec["axis"] == "x" else App.Vector(0,1,0)


def _draw(sketch, spec, path_only=False):
    """Constrain each corner once. Shared endpoints stay joined on later edits."""
    v = App.Vector
    if "plane" in spec:
        sketch.Placement = planes.placement(spec["plane"], spec["z"])
    else:
        rotation = App.Rotation(v(1, 0, 0), 90 if spec["kind"] == "revolve" else 0)
        sketch.Placement = App.Placement(v(0, 0, spec["z"]), rotation)
    if "start" in spec:
        frame = sketch.Placement
        n = frame.Rotation.multVec(planes.Z)
        shift = (v(*spec["start"]["origin"])-frame.Base).dot(n)+spec["z"]
        frame.Base = frame.Base+n*shift
        sketch.Placement = frame
    if spec.get("reverseAngle"):
        frame = sketch.Placement
        pivot, axis = _axis(spec)
        fixed = frame.multVec(pivot)
        frame.Rotation = frame.Rotation.multiply(App.Rotation(axis, -spec["reverseAngle"]))
        frame.Base = fixed-frame.Rotation.multVec(pivot)
        sketch.Placement = frame
    if spec.get("relations") is not None:
        import constraints
        constraints.draw(sketch,spec)
        return
    if spec.get("open") and not path_only and len(spec["profile"]["points"]) == 2 and not spec["profile"].get("bulges"):
        a, b = spec["profile"]["points"]
        dx, dy = b[0]-a[0], b[1]-a[1]
        _slot(sketch, dict(x=(a[0]+b[0])/2, y=(a[1]+b[1])/2,
                           w=math.hypot(dx, dy)+spec["thin"], h=spec["thin"],
                           angle=math.degrees(math.atan2(dy, dx))))
    else:
        _add_contour(sketch, spec["profile"], spec.get("open", False))
    for inner in spec.get("innerProfiles", []):
        _add_contour(sketch, inner)


def _add_contour(sketch, p, opened=False):
    v, k = App.Vector, sketch.GeometryCount
    constraint = Sketcher.Constraint
    if p["type"] == "periodic-spline":
        import splinedraft18
        i=sketch.addGeometry(splinedraft18.curve(p),False)
        sketch.addConstraint(constraint("Block",i))
    elif p["type"] == "slot":
        _slot(sketch, p)
    elif p["type"] == "ellipse" and p["rx"] != p["ry"]:
        _ellipse(sketch, p)
    elif p["type"] in ("circle", "ellipse"):
        radius = p.get("r", p.get("rx"))
        sketch.addGeometry(Part.Circle(v(p["x"], p["y"], 0), v(0, 0, 1), radius), False)
        sketch.addConstraint([constraint("DistanceX", k, 3, p["x"]),
                              constraint("DistanceY", k, 3, p["y"]),
                              constraint("Radius", k, radius)])
    elif p.get("bulges"):
        import sketcharcs
        sketcharcs.build(sketch,p,opened)
    elif p.get("r") or p.get("radii"):
        profiletools.rounded(sketch, p)
    else:
        pts = [v(x, y, 0) for x, y in p["points"]]
        ends = pts[1:] if opened else pts[1:]+pts[:1]
        sketch.addGeometry([Part.LineSegment(a, b) for a, b in zip(pts, ends)], False)
        constraints = []
        for i, pt in enumerate(pts):
            last = opened and i == len(pts)-1
            edge, pos = (k+i-1, 2) if last else (k+i, 1)
            if not opened or i < len(pts)-2:
                constraints.append(constraint("Coincident", k+i, 2, k+(i+1) % len(pts), 1))
            constraints.extend([constraint("DistanceX", edge, pos, pt.x),
                                constraint("DistanceY", edge, pos, pt.y)])
        sketch.addConstraint(constraints)


def _volume(obj, error):
    if "Invalid" in obj.State or not hasattr(obj, "Shape"):
        raise ValueError(error)
    shape = obj.Shape
    if shape.isNull() or len(shape.Solids) != 1 or not shape.isValid():
        raise ValueError(error)
    volume = shape.Volume
    if not math.isfinite(volume) or volume <= 0:
        raise ValueError(error)
    return volume


def _regions(doc, spec, previous, sketch, new):
    """Alternate material and void at each nesting depth, with native draft."""
    profiles=[spec["profile"],*spec["innerProfiles"]]
    ids=spec.get("regions",range(len(profiles)))
    sketches={}
    for i in ids:
        s=new("Sketcher::SketchObject","RegionSketch",f"Kontur {i+1}")
        s.Placement=sketch.Placement
        _add_contour(s,profiles[i])
        s.Visibility=False
        sketches[i]=s
    doc.recompute()
    faces={}
    for i,s in sketches.items():
        profiletools.check_loops(s,1)
        faces[i]=Part.Face(s.Shape.Wires[0])
    containers={i:[] for i in ids}
    for i,face in faces.items():
        for j,other in faces.items():
            if i==j:
                continue
            if i<j and face.OuterWire.distToShape(other.OuterWire)[0]<1.e-6:
                raise ValueError(f"{i+1}. ve {j+1}. konturlar kesişiyor veya birbirine değiyor.")
            if other.isInside(face.Vertexes[0].Point,1.e-7,True):
                containers[i].append(j)
    depth={i:len(items) for i,items in containers.items()}
    roots=[i for i in ids if not depth[i]%2]
    if len(roots)>1 and (spec["mode"]=="base" or spec.get("pattern")):
        raise ValueError("Ayrı adalar için ekleme veya kör kesme kullanın. İlk gövde ve dizi tek katı gerektirir.")
    if len(roots)>1 and spec.get("end")=="next":
        raise ValueError("Birden çok ada için mesafe veya bitiş yüzü seçin.")
    if spec.get("relations"):
        raise ValueError("Kontur seçimi veya çoklu eğim için eskiz ilişkilerini önce çözün.")
    if spec.get("slopingStart"):
        raise ValueError("Kontur seçimi için başlangıç yüzü eskize paralel olmalı.")
    if spec.get("end")=="next":
        direction=sketch.Placement.Rotation.multVec(App.Vector(0,0,-1 if spec["length"]>0 else 1))
        target=profiletools._next(previous,sketches[roots[0]],direction)
        spec=dict(spec,end="face",endPlane=target)
    tools={}
    for i in sorted(ids,key=depth.get):
        op=new("Part::Extrusion","RegionExtrude",f"Ekstrüzyon · {i+1}")
        raw=dict(spec,taper=(-1 if depth[i]%2 else 1)*spec.get("taper",0))
        clip=profiletools.configure(op,raw,previous,sketches[i],sketch.Placement)
        op.Solid=True
        doc.recompute()
        error=f"{i+1}. kontur geçersiz. Eğim, mesafe ve kontur ölçülerini kontrol edin."
        _volume(op,error)
        if clip:
            op=profiletools.trim(doc,op,clip)
            _volume(op,error)
        op.Visibility=False
        tools[i]=op
    islands=[]
    for i in roots:
        body=tools[i]
        for j in ids:
            if depth[j]!=depth[i]+1 or i not in containers[j]:
                continue
            cut=new("Part::Cut","RegionCut",f"İç kontur · {j+1}")
            cut.Base,cut.Tool,cut.Refine=body,tools[j],True
            doc.recompute()
            err=f"{j+1}. kontur sınırı aşıyor. Eğimi veya boşlukları kontrol edin."
            actual=_volume(cut,err)
            if not math.isclose(body.Shape.Volume-actual,tools[j].Shape.Volume,rel_tol=1.e-6,abs_tol=1.e-6):
                raise ValueError(err)
            cut.Visibility=False
            body=cut
        if any(body.Shape.distToShape(other.Shape)[0]<1.e-6 for other in islands):
            raise ValueError("Eğim uygulandığında adalar birbirine değiyor. Eğimi azaltın.")
        islands.append(body)
    if len(islands)==1:
        return islands[0]
    compound=new("Part::Compound","RegionGroup","Kontur adaları")
    compound.Links=islands
    doc.recompute()
    if not compound.Shape.isValid() or len(compound.Shape.Solids)!=len(islands):
        raise ValueError("Kontur adaları oluşturulamadı.")
    return compound


def _step_tool(doc, spec, tool, new, frame):
    """Single editable cutting tool for several coaxial bores or oblong seats."""
    result=tool
    for i,item in enumerate(spec["stages"],1):
        if item["depth"]>=tool.LengthFwd.Value-1.e-7:
            raise ValueError("Kademe derinliği ana delik boyundan kısa olmalı.")
        profile=spec["profile"].copy()
        if profile["type"]=="circle":
            profile["r"]=item["d"]/2
        else:
            profile["w"]+=item["d"]-profile["h"]
            profile["h"]=item["d"]
        s=new("Sketcher::SketchObject","SeatSketch",f"Kademe {i}")
        s.Placement=frame
        _add_contour(s,profile)
        stage=new("Part::Extrusion","Seat",f"Kademe {i} · Derinlik")
        stage.Base=s
        stage.Dir=frame.Rotation.multVec(App.Vector(0,0,-1))
        stage.LengthFwd=item["depth"]
        stage.Solid=True
        doc.recompute()
        _volume(stage,"Kademe profili oluşturulamadı.")
        joined=new("Part::Fuse","StepTool","Kademeli delik takımı")
        joined.Base,joined.Tool,joined.Refine=result,stage,True
        doc.recompute()
        _volume(joined,"Kademeler birleştirilemedi.")
        s.Visibility=stage.Visibility=result.Visibility=False
        result=joined
    return result


def make(doc, spec, previous=None):
    """Append one editable step. Leave unrelated document objects untouched."""
    spec = validate(spec)
    mode = spec["mode"]
    if mode == "base" and previous is not None:
        raise ValueError("Mevcut gövde için ekleme veya kesme seçin.")
    if mode != "base" and getattr(previous, "Document", None) != doc:
        raise ValueError("Ekleme veya kesme için aynı belgede bir gövde oluşturun.")
    existing = {obj.Name for obj in doc.Objects}

    def new(kind, name, label):
        obj = doc.addObject(kind, name)
        obj.Label = label
        return obj

    try:
        if previous is not None:
            doc.recompute()
            before = _volume(previous, "Önceki işlem geçerli bir katı oluşturmuyor.")
            spec=profiletools.resolve(spec,previous)
            if "stockFace" in spec.get("plane", {}):
                spec["plane"] = planes.resolve_stock(spec["plane"], previous)
        if spec["kind"] in ("loft", "sweep"):
            import loft
            tool = loft.make(doc, spec)
        else:
            sketch = new("Sketcher::SketchObject", "Sketch", "Eskiz")
            _draw(sketch, spec)
            for guide in spec.get("guides",[]):
                pts=[App.Vector(x,y,0) for x,y in guide["points"]]
                sketch.addGeometry(Part.Point(pts[0]) if len(pts)==1 else Part.LineSegment(*pts),True)
            frame = sketch.Placement
            profile = spec["profile"]
            rounded = profile["type"] == "polygon" and (profile.get("r") or profile.get("radii"))
            grouped=spec["kind"]=="extrude" and spec.get("innerProfiles") and (
                spec.get("regions") or spec.get("taper") or
                (mode!="base" and not spec.get("relations") and not spec.get("slopingStart") and not spec.get("pattern")))
            # A face-mounted, dimensioned drill pattern can be one linked
            # extrusion with several disjoint tool solids. Keep the finished
            # body and all other features subject to the single-solid guard.
            holes42=[profile,*spec.get("innerProfiles",[])]
            pattern42=(not grouped and mode=="cut" and spec["kind"]=="extrude"
                       and len(holes42)>1 and spec.get("relations") and (spec.get("plane") or {}).get("id")
                       and spec.get("end","blind") in ("through","blind","mid")
                       and not any(spec.get(k) for k in ("slopingStart","pattern","thin","stages"))
                       and all(p["type"]=="circle" for p in holes42)
                       and all(math.hypot(a["x"]-b["x"],a["y"]-b["y"])>a["r"]+b["r"]+1.e-6
                               for i,a in enumerate(holes42) for b in holes42[:i]))
            if spec.get("innerProfiles") or spec.get("thin") or rounded or spec.get("slopingStart") or spec.get("end") in ("face", "offset", "next"):
                doc.recompute()
                if not spec.get("open") and not grouped:
                    profiletools.check_loops(sketch, len(holes42),face_sketch=bool(pattern42))
            start_clip=None
            if spec.get("slopingStart"):
                spec,start_clip=profiletools.inclined_start(doc,sketch,spec)
                frame=sketch.Placement
            line = spec.get("open") and len(profile["points"]) == 2 and not profile.get("bulges")
            source = profiletools.wall(doc, sketch, spec) if spec.get("thin") and not line else sketch
            clipping = None
            if grouped:
                tool=_regions(doc,spec,previous,sketch,new)
            elif spec["kind"] == "extrude":
                tool = new("Part::Extrusion", "Extrude", "Ekstrüzyon")
                clipping = profiletools.configure(tool, spec, previous, source, frame)
            else:
                tool = new("Part::Revolution", "Revolve", "Döndürme")
                tool.Source = source
                pivot,axis = _axis(spec)
                tool.Axis = frame.Rotation.multVec(axis)
                offset = frame.Rotation.multVec(pivot)
                if spec["axis"]=="line" or spec.get("thin"):
                    doc.recompute()
                    radial = frame.Rotation.multVec(App.Vector(-axis.y,axis.x,0))
                    box,_ = profiletools._local_bounds(source.Shape,frame.Base+offset,radial)
                    if box.ZMin < -1.e-6 and box.ZMax > 1.e-6:
                        raise ValueError("Profil veya cidar dönüş ekseninin iki tarafına taşıyor.")
                for coord in "xyz":
                    expr = sketch.Name+".Placement.Base."+coord
                    delta = getattr(offset,coord)
                    if abs(delta)>1.e-10:
                        expr += (" + " if delta>0 else " - ")+f"{abs(delta):.12f} mm"
                    tool.setExpression("Base."+coord, expr)
                tool.Symmetric = spec.get("angleMode") == "mid"
                tool.Angle = spec["angle"]+spec.get("reverseAngle", 0.)
            if not grouped:
                tool.Solid = True
            doc.recompute()
            if "Invalid" in sketch.State or sketch.Shape.isNull():
                raise ValueError("Kapalı bir eskiz oluşturulamadı. Köşeleri kontrol edin.")
            if pattern42:
                if ("Invalid" in tool.State or tool.Shape.isNull() or not tool.Shape.isValid()
                        or len(tool.Shape.Solids)!=len(holes42)
                        or any(not math.isfinite(h.Volume) or h.Volume<=0 for h in tool.Shape.Solids)):
                    raise ValueError("Ölçülü delikler ayrı kesme hacimleri oluşturmalı.")
            elif not grouped:
                _volume(tool, "Eskiz tek bir geçerli katı oluşturmuyor. Ölçüleri kontrol edin.")
            if start_clip:
                tool=profiletools.trim(doc,tool,start_clip)
                tool.Label="Başlangıç yüzünden"
                _volume(tool,"Başlangıç yüzü kesiti tek bir katı oluşturmuyor.")
            if clipping:
                tool = profiletools.trim(doc, tool, clipping)
                _volume(tool, "Bitiş yüzü kesiti tek bir katı oluşturmuyor.")
            if spec.get("stages"):
                tool=_step_tool(doc,spec,tool,new,frame)
            sketch.Visibility = False
        if mode == "base":
            tool.Visibility = True
            return tool
        if spec.get("pattern"):
            import patterns
            tool = patterns.make(doc, tool, spec, previous, frame if spec["kind"] in ("extrude","revolve") else None)
        adding = mode == "add"
        obj = new("Part::Fuse", "Fuse", "Ekleme") if adding else new("Part::Cut", "Cut", "Kesme")
        obj.Base, obj.Tool, obj.Refine = previous, tool, True
        doc.recompute()
        after = _volume(obj, "Eklenen parça gövdeyle birleşmeli." if adding else
                        "Kesimden sonra tek bir katı gövde kalmalı.")
        change = after-before if adding else before-after
        if change <= max(1e-9, before*1e-12):
            raise ValueError("Ekleme gövdeyi büyütmüyor." if adding else
                             "Kesim gövdeden malzeme çıkarmıyor.")
        previous.Visibility = tool.Visibility = False
        obj.Visibility = True
        return obj
    except Exception as exc:
        for name in reversed([obj.Name for obj in doc.Objects if obj.Name not in existing]):
            doc.removeObject(name)
        if isinstance(exc, ValueError):
            raise
        raise ValueError("Eskiz işlenemedi. Profil, eksen ve ölçüleri kontrol edin.") from exc
