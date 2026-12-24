"""True planar circular arcs, stored as the signed tangent of sweep/4."""
import math
import FreeCAD as App
import Part
import Sketcher

_TOL = 1.0e-7


def _boxes_overlap(a, b):
    return all(getattr(a,k+"Min")<=getattr(b,k+"Max")+_TOL and
               getattr(b,k+"Min")<=getattr(a,k+"Max")+_TOL for k in "XYZ")


def _simple_open(points, edges):
    """Check actual curves, not only chords, for overlap and crossings."""
    boxes=[edge.BoundBox for edge in edges]
    for i,a in enumerate(edges):
        for j in range(i+1,len(edges)):
            b=edges[j]
            if not _boxes_overlap(boxes[i],boxes[j]):
                continue
            if j>i+1:
                if a.distToShape(b)[0] <= _TOL:
                    return False
                continue
            join=App.Vector(*points[j],0)
            if any(e.Length>_TOL for e in a.common(b).Edges):
                return False
            if any((v.Point-join).Length>_TOL for v in a.section(b).Vertexes):
                return False
    return True


def validate(raw, profile, spec):
    pts=profile["points"]
    seq=raw.get("bulges")
    opened=bool(spec.get("open"))
    if not isinstance(seq,list) or len(seq)!=len(pts):
        raise ValueError("Her köşe için bir yay değeri girin.")
    if profile.get("r") or profile.get("radii"):
        raise ValueError("Yaylarla birlikte köşe radyüsü kullanılamaz.")
    if opened and (seq[-1]!=0 or spec.get("kind")=="revolve"):
        raise ValueError("Açık yay zincirinde son noktadan çıkış veya döndürme kullanılamaz.")
    for i,value in enumerate(seq):
        if type(value) not in (int,float) or not -100<=value<=100:
            raise ValueError("Yay açısı geçersiz.")
        if value:
            d=math.dist(pts[i],pts[(i+1)%len(pts)])
            b=abs(value)
            if d*b<.00002 or not .01<=d*(1+b*b)/(4*b)<=2000:
                raise ValueError("Yay yarıçapı 0,01 ile 2000 mm arasında olmalı.")
    if not any(seq):
        return
    profile["bulges"]=list(seq)
    edges=[c.toShape() for c in curves(profile,opened)]
    try:
        wire=Part.Wire(edges)
        if opened:
            if (wire.isClosed() or not wire.isValid() or len(wire.Edges)!=len(edges)
                    or not _simple_open(pts,edges)):
                raise ValueError()
            return
        face=Part.Face(wire)
        if not wire.isClosed() or not face.isValid() or face.Area<1.e-9:
            raise ValueError()
    except (ValueError,Part.OCCError):
        raise ValueError("Yaylar kesişiyor veya çizgi zinciri geçersiz." if opened
                         else "Yaylar çevrimi kesiyor veya profil açılamıyor.") from None
    if spec.get("kind")=="revolve":
        box=face.optimalBoundingBox(False,False)
        a,b=(box.YMin,box.YMax) if spec.get("axis")=="x" else (box.XMin,box.XMax)
        if a< -1.e-7 and b>1.e-7:
            raise ValueError("Yay dönme ekseninin karşı tarafına geçiyor.")


def curves(p, opened=False):
    pts=p["points"]
    for i in range(len(pts)-int(opened)):
        bulge=p["bulges"][i]
        a,b=pts[i],pts[(i+1)%len(pts)]
        start,end=App.Vector(*a,0),App.Vector(*b,0)
        if bulge:
            mid=App.Vector((a[0]+b[0]+bulge*(b[1]-a[1]))/2,
                           (a[1]+b[1]-bulge*(b[0]-a[0]))/2,0)
            yield Part.Arc(start,mid,end)
        else:
            yield Part.LineSegment(start,end)


def build(sketch,p,opened=False):
    ids=sketch.addGeometry(list(curves(p,opened)),False)
    sketch.addConstraint([Sketcher.Constraint("Block",i) for i in ids])
