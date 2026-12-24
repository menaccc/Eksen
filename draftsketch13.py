"""Independent, editable, native planar sketches associated with one part."""
import re

import Part

import planes
import profiles
import profiletools
import splinedraft18

LIMIT = 24
_FIELDS = frozenset(("profile", "innerProfiles", "plane", "z", "guides", "blocks", "relations", "open"))


def validate(rows):
    if not isinstance(rows,list) or len(rows)>LIMIT:
        raise ValueError(f"En fazla {LIMIT} bağımsız eskiz saklanabilir.")
    out, seen = [], set()
    for row in rows:
        if not isinstance(row,dict) or set(row)!={"id","name","spec"}:
            raise ValueError("Bağımsız eskiz kaydı geçersiz.")
        key, name, spec = row["id"], row["name"], row["spec"]
        if (not isinstance(key,str) or not re.fullmatch(r"@d[0-9a-z]{3,24}",key)
                or key in seen or not isinstance(name,str) or not 1<=len(name.strip())<=48
                or any(ord(c)<32 or ord(c)==127 for c in name) or not isinstance(spec,dict)
                or set(spec)-_FIELDS):
            raise ValueError("Bağımsız eskiz kimliği, adı veya profili geçersiz.")
        # Shared validation gives open polylines the same geometric and
        # intersection rules as thin-wall features, without saving a thickness.
        options=dict(spec,kind="extrude",mode="add",length=-1)
        if spec.get("open") is True:
            options["thin"]=1
        spline=isinstance(spec.get("profile"),dict) and spec["profile"].get("type") in splinedraft18.TYPES
        checked = splinedraft18.validate(spec) if spline else profiles.validate(options)
        checked = {k:v for k,v in checked.items() if k in _FIELDS}
        seen.add(key)
        out.append(dict(id=key,name=name.strip(),spec=checked))
    return out


def build(doc, previous, rows):
    """Create Sketcher objects. They never enter the solid boolean history."""
    existing={getattr(obj,"EksenSketchId",None) for obj in doc.Objects}
    for row in rows:
        if row["id"] in existing:
            continue
        spec = row["spec"]
        try:
            if "stockFace" in spec.get("plane",{}):
                spec=dict(spec,plane=planes.resolve_stock(spec["plane"],previous))
            item=doc.addObject("Sketcher::SketchObject","LooseSketch")
            item.addProperty("App::PropertyString","EksenSketchId","Eksen")
            item.EksenSketchId=row["id"]
            item.Label=row["name"]
            spline=spec["profile"]["type"] in splinedraft18.TYPES
            if spline:
                splinedraft18.draw(item,spec)
            else:
                profiles._draw(item,dict(spec,kind="extrude"),path_only=True)
            for guide in spec.get("guides",[]):
                pts=[planes.V(x,y,0) for x,y in guide["points"]]
                item.addGeometry(Part.Point(pts[0]) if len(pts)==1 else Part.LineSegment(*pts),True)
            doc.recompute()
            if "Invalid" in item.State or item.Shape.isNull():
                raise ValueError("Eskiz oluşturulamadı.")
            if spec.get("open"):
                shape=item.Shape
                if (not shape.isValid() or len(shape.Wires)!=1 or shape.Wires[0].isClosed()
                        or len(shape.Edges)!=(1 if spline else len(spec["profile"]["points"])-1)):
                    raise ValueError("Eskiz tek bir açık çizgi ve yay zinciri olmalı.")
            else:
                # On a solid face two disjoint circles are valid before choosing
                # Cut or Add. The feature resolves material and void by nesting.
                face_sketch = bool(previous is not None and spec.get("plane", {}).get("id"))
                profiletools.check_loops(item, 1+len(spec.get("innerProfiles", [])),
                                         face_sketch=face_sketch)
            item.Visibility=False
        except (ValueError, RuntimeError, Part.OCCError) as exc:
            raise ValueError(f"{row['name']} · {exc}") from None


def paths(doc):
    """World-space contour samples for the viewport; model geometry stays exact."""
    out={}
    for obj in doc.Objects:
        key=getattr(obj,"EksenSketchId",None)
        if not key:
            continue
        out[key]=[planes.edge_path(edge) for edge in obj.Shape.Edges if edge.Length>=1e-8]
    return out


def _spline_dxf_tags(profile):
    # Keep the kernel's B-spline definition, not view tessellation or fit points.
    curve=splinedraft18.curve(profile)
    poles=curve.getPoles()
    knots=[k for k,m in zip(curve.getKnots(),curve.getMultiplicities()) for _ in range(m)]
    rational=curve.isRational()
    fmt=lambda value:format(value,".17g")
    tags=[0,"SPLINE",5,"100",100,"AcDbEntity",8,"0",100,"AcDbSpline",
          210,0,220,0,230,1,70,8+(4 if rational else 0),71,curve.Degree,72,len(knots),
          73,len(poles),74,0]
    tags.extend(t for k in knots for t in (40,fmt(k)))
    if rational:
        tags.extend(t for w in curve.getWeights() for t in (41,fmt(w)))
    for v in poles:
        tags.extend((10,fmt(v.x),20,fmt(v.y),30,fmt(v.z)))
    return tags


def export_dxf(model, key):
    """One exact open curve in the sketch's local XY coordinates, in mm."""
    spec=next((row["spec"] for row in model.get("draftSketches",[]) if row["id"]==key),None)
    if not spec or not spec.get("open"):
        raise ValueError("DXF için açık bir bağımsız eskiz seçin.")
    profile=spec["profile"]
    tags=[0,"SECTION",2,"HEADER",9,"$ACADVER",1,"AC1015",9,"$INSUNITS",70,4,
          9,"$MEASUREMENT",70,1,0,"ENDSEC",0,"SECTION",2,"ENTITIES"]
    if profile["type"] in splinedraft18.TYPES:
        tags.extend(_spline_dxf_tags(profile))
    else:
        points=profile["points"]
        bulges=profile.get("bulges",[0]*len(points))
        tags.extend((0,"LWPOLYLINE",5,"100",100,"AcDbEntity",8,"0",100,"AcDbPolyline",90,len(points),70,0))
        for (x,y),bulge in zip(points,bulges):
            tags.extend((10,format(x,".12g"),20,format(y,".12g")))
            if bulge:tags.extend((42,format(bulge,".12g")))
    tags.extend((0,"ENDSEC",0,"EOF"))
    return ("\n".join(str(t) for t in tags)+"\n").encode("ascii")
