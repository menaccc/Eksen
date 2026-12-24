"""Independent planar B-spline geometry."""
import math

import FreeCAD as App
import Part
import Sketcher

import planes
import profiles

MIN_POINTS = 3
MAX_POINTS = 20
CLOSED = "periodic-spline"
TYPES = ("spline", "control-spline", CLOSED)


def _finite(value, low, high):
    if isinstance(value,bool) or not isinstance(value,(int,float)):
        raise ValueError("Spline için sayısal değer girin.")
    if not low<=value<=high or not math.isfinite(value):
        raise ValueError("Spline değeri geçerli aralığın dışında.")
    return float(value)


def insert(spec, fraction):
    spec=validate(spec)
    p=spec["profile"]
    if p["type"]!="control-spline":
        raise ValueError("Şekli koruyan düğüm için kontrol noktalı spline seçin.")
    if len(p["points"])>=MAX_POINTS:
        raise ValueError("En fazla 20 kontrol köşesi kullanılabilir.")
    u=_finite(fraction,0.,1.)
    g=curve(p)
    if any(abs(u-k)<1e-8 for k in g.getKnots()):
        raise ValueError("Uçlardan ve mevcut düğümlerden farklı bir konum girin.")
    g.insertKnot(u,1,1e-12)
    result=dict(type=p["type"],points=[[v.x,v.y] for v in g.getPoles()],knots=g.getKnots())
    return validate(dict(spec,profile=result))["profile"]


def validate(spec):
    profile = spec["profile"]
    kind = profile.get("type")
    closed = kind == CLOSED
    if (spec.get("open", False) is not (not closed) or
            set(spec)-{"open", "profile", "plane", "z"}):
        raise ValueError("Spline açıklığı profile uygun olmalı; iç kontur ve ilişkiler desteklenmiyor.")
    minimum = 4 if kind == "control-spline" else MIN_POINTS
    has_tangents = "tangents" in profile and kind=="spline"
    refined = "knots" in profile and kind=="control-spline"
    points = profile.get("points")
    if kind not in TYPES or set(profile) != ({"type","points","knots"} if refined else {"type","points","tangents"} if has_tangents else {"type","points"}) or not isinstance(points, list) or not minimum <= len(points) <= MAX_POINTS:
        raise ValueError(f"Spline için {minimum}–{MAX_POINTS} nokta girin.")
    parsed = []
    for i, point in enumerate(points, 1):
        if not isinstance(point, (tuple, list)) or len(point) != 2:
            raise ValueError(f"{i}. nokta için X ve Y girin.")
        xy = [profiles._number(v, f"{i}. nokta {axis}") for v, axis in zip(point, "XY")]
        if refined:
            # Do not round solver-generated poles during .eksen canonicalization.
            xy=[_finite(v,-profiles._LIMIT,profiles._LIMIT) for v in point]
        if not refined and any(math.dist(xy, q) < .01 for q in parsed):
            raise ValueError("Spline noktaları arasında en az 0,01 mm olmalı.")
        parsed.append(xy)
    clean = dict(open=not closed, profile=dict(type=kind, points=parsed),
                 z=profiles._number(spec.get("z", 0), "Eskiz Z konumu"))
    if has_tangents:
        angles=profile["tangents"]
        if not isinstance(angles,list) or len(angles)!=2:
            raise ValueError("Başlangıç ve bitiş teğeti için iki açı girin.")
        clean["profile"]["tangents"]=[_finite(a,-180.,180.) for a in angles]
    if refined:
        knots=profile["knots"]
        if not isinstance(knots,list) or len(knots)!=len(points)-2:
            raise ValueError("Kontrol köşeleri ve düğüm sayısı uyuşmuyor.")
        knots=[_finite(k,0.,1.) for k in knots]
        if knots[0]!=0. or knots[-1]!=1. or any(b-a<1e-8 for a,b in zip(knots,knots[1:])):
            raise ValueError("Düğümler 0 ve 1 arasında, artan ve ayrı olmalı.")
        clean["profile"]["knots"]=knots
    if "plane" in spec:
        clean["plane"] = planes.validate(spec["plane"])
        if "stockFace" in spec["plane"]:
            clean["plane"]["stockFace"] = planes.stock_link(spec["plane"]["stockFace"],clean["plane"])
    return clean


def curve(profile):
    geo = Part.BSplineCurve()
    try:
        points=[App.Vector(x,y,0) for x,y in profile["points"]]
        if profile["type"]=="control-spline":
            # Open clamped, nonrational cubic basis.
            spans=len(points)-3
            geo.buildFromPolesMultsKnots(points,[4]+[1]*(spans-1)+[4],
                                        profile.get("knots",[k/spans for k in range(spans+1)]),False,3)
        elif profile["type"] == CLOSED:
            geo.interpolate(Points=points, PeriodicFlag=True)
        elif "tangents" in profile:
            a,b=[math.radians(x) for x in profile["tangents"]]
            vec=lambda theta:App.Vector(math.cos(theta),math.sin(theta),0)
            geo.interpolate(Points=points,InitialTangent=vec(a),FinalTangent=vec(b))
        else:
            geo.interpolate(points)
        edge=geo.toShape()
        closed = profile["type"] == CLOSED
        if edge.Length < .01 or edge.isClosed() != closed or not edge.isValid():
            raise ValueError("Spline geçerli bir eğri olmalı.")
        edge.check(True)
        if closed:
            try:
                face=Part.Face(Part.Wire([edge]))
                if not geo.isPeriodic() or not face.isValid() or face.Area < .0001:
                    raise ValueError("Geçersiz kapalı kontur.")
                face.check(True)
            except (ValueError, RuntimeError, Part.OCCError) as exc:
                raise ValueError("Kapalı spline kendini kesmemeli ve alan oluşturmalı.") from exc
    except (RuntimeError, Part.OCCError) as exc:
        raise ValueError("Spline oluşturulamadı. Noktaların sırasını ve aralıklarını kontrol edin.") from exc
    return geo


def draw(sketch, spec):
    sketch.Placement = (planes.placement(spec["plane"],spec["z"]) if "plane" in spec
                        else App.Placement(App.Vector(0,0,spec["z"]),App.Rotation()))
    i=sketch.addGeometry(curve(spec["profile"]),False)
    sketch.addConstraint(Sketcher.Constraint("Block",i))
