"""Native lofts and sweeps in the selected local sketch frame."""
import math

import FreeCAD as App
import Part

import planes
import profiles

V = App.Vector
MAX_NODES = 32
MAX_SECTIONS = 10
Z = V(0, 0, 1)


def _choice(raw, name, choices):
    value = raw.get(name, choices[0])
    if value not in choices:
        raise ValueError("Kesit veya yol seçeneği geçersiz.")
    return value


def _section(raw):
    if not isinstance(raw, dict) or raw.get("type") not in ("rect", "circle", "ellipse", "slot"):
        raise ValueError("Daire, dikdörtgen, elips veya yuva kesiti seçin.")
    number = profiles._number
    result = dict(type=raw["type"], x=number(raw.get("x", 0), "Merkez X"),
                  y=number(raw.get("y", 0), "Merkez Y"))
    if raw["type"] == "circle":
        result["r"] = number(raw.get("r"), "Yarıçap", .01)
    else:
        result.update(w=number(raw.get("w"), "Genişlik", .02),
                      h=number(raw.get("h"), "Yükseklik", .02))
        if raw["type"] == "slot" and result["w"]-result["h"] < .01-1e-9:
            raise ValueError("Yuva eni boyundan en az 0,01 mm büyük olmalı.")
    angle = number(raw.get("angle", 0), "Kesit açısı", -360, 360, "derece")
    if angle:
        result["angle"] = angle
    corner = raw.get("corner", 0)
    if type(corner) is not int or corner not in range(4):
        raise ValueError("Başlangıç köşesi 1 ile 4 arasında olmalı.")
    if corner:
        result["corner"] = corner
    return result


def _path(raw):
    if not isinstance(raw, list) or not 2 <= len(raw) <= MAX_NODES:
        raise ValueError(f"Süpürme yolu 2 ile {MAX_NODES} arasında nokta içermeli.")
    points = []
    for i, node in enumerate(raw, 1):
        if not isinstance(node, (tuple, list)) or len(node) != 3:
            raise ValueError(f"{i}. nokta için X, Y ve Z koordinatlarını girin.")
        point = [profiles._number(n, f"{i}. nokta {axis}") for axis, n in zip("XYZ", node)]
        if point in points:
            raise ValueError("Açık bir yol çizin. Aynı noktadan tekrar geçilemez.")
        if points and math.dist(point, points[-1]) < .01:
            raise ValueError("Her yol parçası en az 0,01 mm olmalı.")
        if len(points) >= 2:
            a = (V(*points[-1])-V(*points[-2])).normalize()
            b = (V(*point)-V(*points[-1])).normalize()
            if a.dot(b) < -1+1e-8:
                raise ValueError("Süpürme yolunda geriye katlanan bir kenar var.")
        points.append(point)
    return points


def validate(raw):
    kind = raw.get("kind")
    mode = raw.get("mode", "base")
    if kind not in ("loft", "sweep") or mode not in ("base", "add", "cut"):
        raise ValueError("Kesit işlemi veya katı seçimi geçersiz.")
    if raw.get("pattern") is not None:
        raise ValueError("Loft ve süpürme işlemlerinde dizi kullanılamaz.")
    if raw.get("end", "blind") != "blind":
        raise ValueError("Bu işlemde boydan boya ve orta düzlem kullanılamaz.")
    spec = dict(kind=kind, mode=mode, profile=_section(raw.get("profile")),
                z=profiles._number(raw.get("z", 0), "Düzlem ofseti"))
    if "plane" in raw:
        spec["plane"] = planes.validate(raw["plane"])
    if "pathDraft" in raw:
        import draftsketch13
        if kind!="sweep" or any(raw.get(k) for k in ("twist","guide","ball","plane")) or spec["z"]:
            raise ValueError("Bağlı eskiz yolunda ayrı başlangıç düzlemi, burulma veya küresel kesici kullanılamaz.")
        path=draftsketch13.validate([raw["pathDraft"]])[0]
        source=path["spec"]
        if not source.get("open") or source.get("plane",{}).get("stockFace"):
            raise ValueError("Süpürme için sabit düzlemde açık bir eskiz seçin.")
        if spec["profile"]["type"]!="circle" or spec["profile"].get("corner"):
            raise ValueError("Bağlı yol için sabit çaplı daire kesiti seçin.")
        curve=_draft_edges(source)
        spec.update(pathDraft=path,path=[[x,y,0.] for x,y in source["profile"]["points"]],
                    length=round(sum(e.Length for e in curve),6))
        spec["profile"].update(x=0.,y=0.)
        if _choice(raw,"transition",("right","round"))=="round":
            spec["transition"]="round"
        return spec
    if kind == "loft":
        spec["top"] = _section(raw.get("top"))
        length = profiles._number(raw.get("length", 20), "Kesit mesafesi")
        if abs(length) < .01:
            raise ValueError("Kesitler arasında en az 0,01 mm bırakın.")
        spec["length"] = length
        blend = _choice(raw, "blend", ("ruled", "smooth", "corners", "rail", "center"))
        if blend != "ruled":
            spec["blend"] = blend
        middle = raw.get("middle", [])
        if not isinstance(middle, list) or len(middle) > MAX_SECTIONS-2:
            raise ValueError(f"Loft için başlangıç ve bitiş dahil en fazla {MAX_SECTIONS} kesit ekleyin.")
        last = 0
        for step in middle:
            if not isinstance(step, dict):
                raise ValueError("Ara kesit eksik.")
            at = profiles._number(step.get("at"), "Ara kesit konumu", 0, 100, "%")
            if (at-last)*abs(length) < 1-1e-9 or (100-at)*abs(length) < 1-1e-9:
                raise ValueError("Konumlar artmalı. Komşu kesitler arasında en az 0,01 mm bırakın.")
            spec.setdefault("middle", []).append(dict(at=at, profile=_section(step.get("profile"))))
            last = at
        mapped = blend in ("corners", "rail")
        for _, p in _stations(spec):
            if mapped and p["type"] != "rect":
                raise ValueError("Köşe eşleme için bütün kesitler dikdörtgen olmalı.")
            if not mapped and p.get("corner"):
                raise ValueError("Köşe seçiminde köşe eşlemeli geçiş kullanın.")
        if blend == "rail":
            spec["tangent"] = _choice(raw, "tangent", ("free", "start", "end", "both"))
    else:
        points = spec["path"] = _path(raw.get("path"))
        spec["profile"].update(x=points[0][0], y=points[0][1])
        curve = _choice(raw, "curve", ("polyline", "spline", "arc", "circle"))
        if curve != "polyline":
            spec["curve"] = curve
            edge = _curve(curve, [V(*pt) for pt in points])
            spec["length"] = round(edge.Length, 6)
        else:
            spec["length"] = round(sum(math.dist(a, b) for a, b in zip(points, points[1:])), 6)
        if _choice(raw, "orientation", ("natural", "frenet")) == "frenet":
            spec["orientation"] = "frenet"
        if _choice(raw, "transition", ("right", "round")) == "round" and curve == "polyline":
            spec["transition"] = "round"
        if spec["profile"].get("corner"):
            raise ValueError("Süpürmede köşe eşleme kullanılmaz.")
        twist = profiles._number(raw.get("twist", 0), "Burulma", -360, 360, "derece")
        guide = raw.get("guide")
        if abs(twist)>90 and spec["profile"]["type"] in ("slot","ellipse"):
            raise ValueError("Elips ve yuva burulması en fazla 90° olabilir.")
        if twist or guide is not None:
            if len(points) != 2 or curve != "polyline" or spec["profile"]["type"] == "circle":
                raise ValueError("Burulma ve kılavuz için iki noktalı doğru ve daire dışında bir kesit seçin.")
            if twist and guide is not None:
                raise ValueError("Burulma veya kılavuzdan birini seçin.")
            if twist:
                spec["twist"] = twist
            else:
                spec["guide"] = _path(guide)
                _turns(spec)
        if type(raw.get("ball",False)) is not bool:
            raise ValueError("Küre kesici seçimi geçersiz.")
        if raw.get("ball"):
            if (mode != "cut" or spec["profile"]["type"] != "circle" or
                    curve != "polyline" or len(points)>8):
                raise ValueError("Küre kesici için kesme, daire kesiti ve en fazla 8 noktalı kırık çizgi seçin.")
            spec.pop("transition",None)
            spec.pop("orientation",None)
            spec["ball"] = True
    return spec



def _stations(spec):
    return ([(0., spec["profile"])] +
            [(m["at"]/100, m["profile"]) for m in spec.get("middle", [])] +
            [(1., spec["top"])])


def _curve(kind, nodes):
    """Exact circular arc/ring, or an interpolating 3D B-spline in local coordinates."""
    try:
        if kind in ("circle", "arc"):
            if len(nodes) != 3:
                raise ValueError("Yay ve çember için sırayla üç nokta girin.")
            a, b, c = nodes
            if (b-a).cross(c-a).Length < 1e-7*(b-a).Length*(c-a).Length:
                raise ValueError("Yay noktaları aynı doğru üzerinde olamaz.")
            arc = Part.Arc(a, b, c)
            edge = arc.toShape() if kind == "arc" else Part.Circle(a,b,c).toShape()
            if edge.Curve.Radius > 10000:
                raise ValueError("Yay yarıçapı 10.000 mm sınırını aşıyor.")
        elif len(nodes) == 2:
            return Part.makeLine(*nodes)
        else:
            path = Part.BSplineCurve()
            path.interpolate(nodes)
            edge = path.toShape()
        if not edge.isValid() or edge.Length < .01:
            raise ValueError("Yol eğrisi geçersiz.")
        return edge
    except ValueError:
        raise
    except Exception as exc:
        raise ValueError("Yol eğrisi oluşturulamadı. Noktaları kontrol edin.") from exc


def _sketch(doc, profile, placement, name):
    x, y = profile["x"], profile["y"]
    if profile.get("angle"):
        # A section rotates around its own centre, never around the global origin.
        rot = App.Rotation(Z, profile["angle"])
        c = V(x,y,0)
        placement = placement.multiply(App.Placement(c-rot.multVec(c), rot))
    if profile["type"] == "rect":
        a, b = profile["w"]/2, profile["h"]/2
        profile = dict(type="polygon", points=[[x-a, y-b], [x+a, y-b], [x+a, y+b], [x-a, y+b]])
    elif profile["type"] == "ellipse":
        profile = dict(profile, angle=0, rx=profile["w"]/2, ry=profile["h"]/2)
    elif profile["type"] == "slot":
        profile = dict(profile, angle=0)
    sk = doc.addObject("Sketcher::SketchObject", "Section")
    sk.Label = name
    profiles._draw(sk, dict(kind="extrude", profile=profile, z=0))
    sk.Placement = placement
    sk.Visibility = False
    return sk


def _positive(coeffs, depth=0):
    # Bernstein polynomials stay inside the convex hull of their coefficients.
    # Subdivide at 1/2 until the signed area is provably positive.
    if min(coeffs) > 1e-10:
        return True
    if coeffs[0] <= 1e-10 or coeffs[-1] <= 1e-10 or depth == 16:
        return False
    left, right = [], []
    row = coeffs
    while row:
        left.append(row[0])
        right.append(row[-1])
        row = [(a+b)/2 for a,b in zip(row,row[1:])]
    return _positive(left,depth+1) and _positive(right[::-1],depth+1)


def _check_curves(curves, normal):
    # The four corners always define a parallelogram at the same curve
    # parameter. Reject a zero-area or inverted section before sewing.
    a = [p-q for p,q in zip(curves[1],curves[0])]
    b = [p-q for p,q in zip(curves[3],curves[0])]
    n = len(a)-1
    coeffs = [0.]*(2*n+1)
    for i,x in enumerate(a):
        for j,y in enumerate(b):
            coeffs[i+j] += (x.cross(y).dot(normal) * math.comb(n,i) *
                            math.comb(n,j) / math.comb(2*n,i+j))
    if not _positive(coeffs):
        raise ValueError("Köşe eşlemeleri kesiti ters çeviriyor. Başlangıç köşelerini veya açıları değiştirin.")


def _mapped(doc, spec, sections, stations):
    """Loft each of four matched edges on its own exact Bézier patch.

    The guide through each corresponding corner uses either linear segments
    or C1 cubic Hermite interpolation in the axial coordinate. Unlike OCC's
    automatic seam alignment, this preserves deliberate quarter turns.
    """
    doc.recompute()
    rows = []
    for sk, (_, p) in zip(sections, stations):
        a,b = p["w"]/2,p["h"]/2
        points = [sk.Placement.multVec(V(p["x"]+dx, p["y"]+dy, 0))
                  for dx,dy in [(-a,-b),(a,-b),(a,b),(-a,b)]]
        k = p.get("corner",0)
        rows.append(points[k:]+points[:k])
    faces = [Part.Face(sections[j].Shape.Wires[0]) for j in (0,-1)]
    faces[0].reverse()
    tangent = spec.get("tangent")
    axis = sections[0].Placement.Rotation.multVec(Z)*(-spec["length"])

    def derivative(i, j):
        if ((i == 0 and tangent in ("start","both")) or
                (i == len(rows)-1 and tangent in ("end","both"))):
            return axis
        a, b = max(0,i-1), min(len(rows)-1,i+1)
        return (rows[b][j]-rows[a][j])/(stations[b][0]-stations[a][0])

    for i in range(len(rows)-1):
        distance = stations[i+1][0]-stations[i][0]
        curves = []
        for j in range(4):
            a,b = rows[i][j],rows[i+1][j]
            curves.append([a,a+derivative(i,j)*(distance/3),
                           b-derivative(i+1,j)*(distance/3),b] if tangent else [a,b])
        _check_curves(curves,sections[0].Placement.Rotation.multVec(Z))
        n = len(curves[0])
        for k in range(4):
            surface = Part.BSplineSurface()
            surface.buildFromPolesMultsKnots([curves[k],curves[(k+1)%4]], [2,2], [n,n],
                [0.,1.], [0.,1.], False,False,1,n-1)
            faces.append(surface.toShape())
    shell = Part.makeShell(faces)
    if not shell.isClosed():
        raise ValueError("Köşe bağlantıları kapalı hacim oluşturmuyor.")
    result = Part.makeSolid(shell)
    if result.Volume < 0:
        result.reverse()
    obj = doc.addObject("Part::Feature", "GuideLoft")
    obj.Label = "Eşlenmiş kesitler"
    obj.Shape = result
    return obj


def _align(direction):
    # Preserve legacy X/Y directions for negative vertical travel.
    return App.Rotation(Z, -direction if direction.z < 0 else direction)


def _turns(spec):
    """Interpolate angle stations on a straight segment. Guide controls roll only."""
    start, end = [V(*node) for node in spec["path"]]
    tangent = (end-start).normalize()
    controls = [(0.,0.),(1.,spec.get("twist",0.))]
    if "guide" in spec:
        controls = []
        inv = _align(tangent).inverted()
        for point in spec["guide"]:
            vec = V(*point)-start
            t = vec.dot(tangent)/(end-start).Length
            local = inv.multVec(vec)
            if math.hypot(local.x,local.y) < .01:
                raise ValueError("Kılavuz noktası yol eksenine çok yakın.")
            if t < -1e-6 or t > 1+1e-6 or controls and t-controls[-1][0] < .0001:
                raise ValueError("Kılavuz noktaları yol boyunca sırasıyla ilerlemeli.")
            angle = math.degrees(math.atan2(local.y,local.x))
            if controls:
                prev = controls[-1][1]
                angle = prev + (angle-prev+180)%360-180
            controls.append((t,angle))
        if abs(controls[0][0])>1e-6 or abs(controls[-1][0]-1)>1e-6:
            raise ValueError("Kılavuzun uçları yolun başlangıç ve bitiş düzlemlerinde olmalı.")
        controls[0], controls[-1] = (0.,controls[0][1]), (1.,controls[-1][1])
    if (spec["profile"]["type"] in ("slot","ellipse")
            and sum(abs(a[1]-b[1]) for a,b in zip(controls,controls[1:])) > 90+1e-6):
        raise ValueError("Elips ve yuva kılavuzu en fazla 90° dönebilir.")
    samples = []
    for (t0,a),(t1,b) in zip(controls,controls[1:]):
        n = max(1,math.ceil(abs(b-a)/15))
        samples.extend((t0+(t1-t0)*i/n,a+(b-a)*i/n) for i in range(n))
    if len(samples)>30:
        raise ValueError("Kılavuz çok fazla dönüyor. Dönüşleri veya nokta sayısını azaltın.")
    return samples+[controls[-1]]


def _pipe(doc, spec, nodes, frame, stations=None):
    """Sweep a single section, or the sections perpendicular to a loft centreline."""
    curve = "spline" if stations else spec.get("curve","polyline")
    if curve == "polyline":
        path = doc.addObject("Part::Polygon", "Spine")
        path.Nodes, path.Close = nodes, False
        tangent = (nodes[1]-nodes[0]).normalize()
    else:
        edge = _curve(curve,nodes)
        path = doc.addObject("Part::Feature","Spine")
        path.Shape = edge
        tangent = edge.tangentAt(edge.FirstParameter)
    path.Placement = frame
    path.Label = "Merkez eğrisi" if stations else "Süpürme yolu"
    path.Visibility = False
    start = _align(tangent)
    if stations:
        placements = []
        for pt, (_,p) in zip(nodes, stations):
            t = edge.Curve.parameter(pt)
            normal = edge.tangentAt(t)
            placements.append((pt,App.Rotation(tangent,normal).multiply(start),p))
    elif spec.get("twist") or spec.get("guide"):
        placements = [(nodes[0]+(nodes[1]-nodes[0])*t,start,
                       dict(spec["profile"],angle=spec["profile"].get("angle",0)+a))
                      for t,a in _turns(spec)]
    else:
        placements = [(nodes[0],start,spec["profile"])]
    sections = [_sketch(doc,dict(p,x=0.,y=0.),frame.multiply(App.Placement(pt,rot)),f"Yol kesiti {i}")
                for i,(pt,rot,p) in enumerate(placements,1)]
    doc.recompute()
    tool = doc.addObject("Part::Sweep", "Sweep")
    tool.Label = "Merkez eğrisiyle loft" if stations else "Süpürme"
    tool.Sections = sections
    tool.Spine = (path, [])
    tool.Frenet = spec.get("orientation") == "frenet"
    tool.Transition = "Round corner" if spec.get("transition") == "round" else "Right corner"
    return tool


def _ball_cut(doc,spec,frame):
    """The exact union of a moving sphere along an open polyline.

    Each segment contributes its right cylinder. At the vertices and ends,
    full spheres supply the residual rounded envelopes. They deliberately
    overlap their adjoining cylinders so the final tool is a single solid.
    """
    pts = [V(*p) for p in spec["path"]]
    pieces = []
    for point in pts:
        obj = doc.addObject("Part::Sphere","Ball")
        obj.Label = "Küre merkezi"
        obj.Placement = frame.multiply(App.Placement(point,App.Rotation()))
        pieces.append(obj)
    for a,b in zip(pts,pts[1:]):
        obj = doc.addObject("Part::Cylinder","Segment")
        obj.Label = "Takım geçişi"
        obj.Height = (b-a).Length
        obj.Placement = frame.multiply(App.Placement(a,App.Rotation(Z,b-a)))
        pieces.append(obj)
    for obj in pieces:
        obj.Visibility = False
        obj.Radius = spec["profile"]["r"]
        if obj != pieces[0]:
            obj.setExpression("Radius",pieces[0].Name+".Radius")
    tool = doc.addObject("Part::MultiFuse","BallTool")
    tool.Label = "Küresel kesici"
    tool.Shapes = pieces
    tool.Refine = True
    return tool


def _draft_edges(source):
    import sketcharcs
    p=source["profile"]
    if p["type"] in ("spline","control-spline"):
        import splinedraft18
        return [splinedraft18.curve(p).toShape()]
    if not p.get("bulges"):
        p=dict(p,bulges=[0]*len(p["points"]))
    return [c.toShape() for c in sketcharcs.curves(p,True)]


def _draft_pipe(doc, spec):
    import draftsketch13
    row=spec["pathDraft"]
    source=row["spec"]
    draftsketch13.build(doc,None,[row])
    spine=next(obj for obj in doc.Objects if getattr(obj,"EksenSketchId",None)==row["id"])
    edge=_draft_edges(source)[0]
    tangent=edge.tangentAt(edge.FirstParameter)
    origin=V(*source["profile"]["points"][0],0)
    frame=spine.Placement.multiply(App.Placement(origin,_align(tangent)))
    section=_sketch(doc,spec["profile"],frame,"Daire kesiti")
    doc.recompute()
    tool=doc.addObject("Part::Sweep","Sweep")
    tool.Label="Bağlı eskizle süpürme"
    tool.Sections=[section]
    tool.Spine=(spine,[])
    if source["profile"]["type"] in ("spline","control-spline"):
        tool.Frenet=True
    tool.Transition="Round corner" if spec.get("transition")=="round" else "Right corner"
    return tool


def make(doc,spec):
    """Build one tool for profiles.make's boolean and rollback flow."""
    frame = (planes.placement(spec["plane"], spec["z"]) if "plane" in spec
             else App.Placement(V(0,0,spec["z"]),App.Rotation()))
    try:
        if spec["kind"] == "loft":
            stations = _stations(spec)
            if spec.get("blend") == "center":
                nodes = [V(p["x"],p["y"],-t*spec["length"]) for t,p in stations]
                tool = _pipe(doc,spec,nodes,frame,stations)
            else:
                sections = [_sketch(doc,p,frame.multiply(App.Placement(V(0,0,-t*spec["length"]),
                            App.Rotation())), f"Kesit {i}") for i,(t,p) in enumerate(stations,1)]
                if spec.get("blend") in ("corners","rail"):
                    tool = _mapped(doc,spec,sections,stations)
                else:
                    tool = doc.addObject("Part::Loft","Loft")
                    tool.Label = "Kesitler arası katı"
                    tool.Sections = sections
                    tool.Ruled = spec.get("blend") != "smooth"
                    tool.Closed = False
            failure = "Kesitler birleştirilemedi. Konumları, köşe sırasını ve ölçüleri kontrol edin."
        else:
            tool = (_draft_pipe(doc,spec) if spec.get("pathDraft") else _ball_cut(doc,spec,frame)
                    if spec.get("ball") else _pipe(doc,spec,[V(*p) for p in spec["path"]],frame))
            failure = "Süpürme geçersiz. Yolun eğriliğini, yönü ve kesit boyutunu kontrol edin."
        if hasattr(tool,"Solid"):
            tool.Solid = True
        doc.recompute()
        profiles._volume(tool,failure)
        try:
            tool.Shape.check(True)
        except Exception as err:
            raise ValueError(failure) from err
        return tool
    except ValueError:
        raise
    except Exception as exc:
        raise ValueError("Kesit geometrisi oluşturulamadı. Ölçüleri ve yolu kontrol edin.") from exc
