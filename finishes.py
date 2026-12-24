"""Finishing operations attached to the previous native solid."""
from hashlib import sha256
import math
import re

import FreeCAD as App
import Part


_LABELS = {"thread": "Vida dişi", "fillet": "Yuvarlatma", "chamfer": "Pah", "shell": "Kabuk",
           "draft": "Kalıp açısı", "scale": "Ölçek", "mirror": "Aynala",
           "moveface": "Yüz it/çek", "offset": "Gövde ofseti"}
_AXES = {"XY": (0, 0, 1), "XZ": (0, 1, 0), "YZ": (1, 0, 0)}


def _face_ref(step, result, number, key="face", direction="normal"):
    face = step.get(key)
    if type(face) is not int or not 1 <= face <= 2**31 - 1:
        raise ValueError(f"{number}. adımda düz bir yüz seçin.")
    result[key] = face
    normal = step.get(direction)
    if normal is not None:
        if (not isinstance(normal, list) or len(normal) != 3
                or not all(type(v) in (float, int) and -1.001 <= v <= 1.001 for v in normal)
                or abs(math.hypot(*normal) - 1) > .001):
            raise ValueError(f"{number}. adımda yüz yönü geçersiz.")
        result[direction] = normal.copy()


def validate(steps):
    """Normalize the operation history without modifying a saved project."""
    if not isinstance(steps, list) or len(steps) > 64:
        raise ValueError("En fazla 64 bitirme işlemi kullanılabilir.")
    result = []
    for number, step in enumerate(steps, 1):
        if not isinstance(step, dict) or not isinstance(step.get("type"), str) or step["type"] not in _LABELS:
            raise ValueError(f"{number}. adımda işlem türü geçersiz.")
        if step["type"]=="thread":
            import threads8
            result.append(threads8.validate(step))
            if sum(r["type"]=="thread" for r in result)>12:
                raise ValueError("Bir parçada en fazla 12 diş işlemi kullanılabilir.")
            continue
        value = step.get("value", 0 if step["type"] == "mirror" else None)
        try:
            value = round(float(value), 6) if type(value) in (int, float, str) else None
        except (ValueError, OverflowError):
            value = None
        if step["type"] == "mirror":
            plane, merge = step.get("plane", "XY"), step.get("merge", False)
            if plane not in ("XY", "XZ", "YZ", "face") or not isinstance(merge, bool):
                raise ValueError("Aynalama düzlemi veya birleştirme seçimi geçersiz.")
            if value is None or not abs(value) <= 100000:
                raise ValueError("Aynalama düzleminin konumu geçersiz.")
            clean = dict(type="mirror", plane=plane, merge=merge, value=value)
            if plane == "face":
                _face_ref(step, clean, number)
                clean["value"] = 0
            result.append(clean)
            continue
        if step["type"] == "scale":
            if value is None or not .001 <= value <= 1000 or value == 1:
                raise ValueError("Ölçek katsayısı 0,001 ile 1000 arasında ve 1'den farklı olmalı.")
            result.append(dict(type="scale", value=value))
            continue
        if step["type"] == "draft":
            if value is None or not .01 <= abs(value) < 90:
                raise ValueError(f"{number}. adım için sıfırdan farklı, 90°'den küçük bir açı girin.")
            clean = dict(type="draft", value=value)
            _face_ref(step, clean, number)
            _face_ref(step, clean, number, "neutral", "neutralNormal")
            if clean["face"] == clean["neutral"]:
                raise ValueError("Sabit düzlem için farklı bir yüz seçin.")
            result.append(clean)
            continue
        if step["type"] in ("moveface", "offset"):
            if value is None or not .01 <= abs(value) <= 2000:
                raise ValueError("Sıfırdan farklı bir yüz mesafesi girin (en fazla 2000 mm).")
            clean = dict(type=step["type"], value=value)
            if step["type"] == "moveface":
                _face_ref(step, clean, number)
            result.append(clean)
            continue
        if value is None or not 0.01 <= value <= 2000:
            raise ValueError(f"{number}. adımda ölçü 0,01 ile 2000 mm arasında olmalı.")
        clean = dict(type=step["type"], value=value)
        if step["type"] == "shell":
            _face_ref(step, clean, number)
            result.append(clean)
            continue
        edges = step.get("edges")
        if not isinstance(edges, list) or not 1 <= len(edges) <= 256:
            raise ValueError(f"{number}. adım için 1 ile 256 arasında kenar seçin.")
        if any(type(i) is not int or i < 1 or i > 2**31 - 1 for i in edges):
            raise ValueError(f"{number}. adımda geçersiz kenar numarası.")
        if len(set(edges)) != len(edges):
            raise ValueError(f"{number}. adımda aynı kenar iki kez seçilmiş.")
        clean["edges"] = edges.copy()
        if "keys" in step:
            keys = step["keys"]
            if (not isinstance(keys, list) or len(keys) != len(edges)
                    or any(not isinstance(k, str) or not re.fullmatch("[0-9a-f]{24}", k)
                           for k in keys)):
                raise ValueError(f"{number}. adımın kenar imzaları geçersiz.")
            clean["keys"] = keys.copy()
        result.append(clean)
    return result


def _key(edge):
    # Order-independent samples distinguish arcs that share their end points.
    # Quantize in model coordinates to ignore recompute noise and signed zero.
    a, b = edge.FirstParameter, edge.LastParameter
    samples = sorted(tuple(round(x * 1e5) for x in edge.valueAt(a + (b - a) * k / 4))
                     for k in range(5))
    data = (edge.Curve.TypeId, round(edge.Length * 1e5), samples)
    return sha256(repr(data).encode("ascii")).hexdigest()[:24]


def edge_ids(obj, mesh):
    """Return one-based FreeCAD indices and attach parallel mesh['edgeKeys']."""
    shape = obj.Shape
    ids, keys = [], []
    for number, edge in enumerate(shape.Edges, 1):
        if edge.Length < 1e-8:continue
        # Keep this cylinder seam filter identical to cad.mesh.
        if (isinstance(edge.Curve, Part.Line) and edge.BoundBox.ZLength > 1e-7
                and len(shape.ancestorsOfType(edge, Part.Face)) < 2):
            continue
        ids.append(number)
        keys.append(_key(edge))
    if len(ids) != len(mesh["edges"]):
        raise ValueError("Kenar listesi modelle uyuşmuyor. Görünümü yenileyin.")
    mesh["edgeKeys"] = keys
    if hasattr(obj,"ThreadSpec"):
        import threads8
        paths=threads8.lines(obj)
        if paths:mesh["threadLines"]=paths
    return ids


def _resolve(shape, step, number):
    edges = shape.Edges
    ids = step["edges"]
    if "keys" in step:
        # Never silently reuse an old index following a topology change.
        lookup = {}
        for index, edge in enumerate(edges, 1):
            if edge.Length < 1e-8:continue
            key = _key(edge)
            lookup[key] = index if key not in lookup else None
        ids = [lookup.get(key) for key in step["keys"]]
    if len(set(ids)) != len(ids) or any(i is None or i > len(edges) for i in ids):
        raise ValueError(f"Geometri değişti. {number}. adımın kenarlarını yeniden seçin.")
    for index in ids:
        edge = edges[index - 1]
        faces = shape.ancestorsOfType(edge, Part.Face)
        if len(faces) != 2:
            raise ValueError(f"{index} numaralı kenar iki yüzü birleştirmiyor. Başka kenar seçin.")
        point = edge.valueAt((edge.FirstParameter + edge.LastParameter) / 2)
        a, b = (face.normalAt(*face.Surface.parameter(point)) for face in faces)
        if abs(a.dot(b)) >= 1 - 1e-9:
            raise ValueError(f"{index} numaralı kenarda yüzler teğet. Keskin bir kenar seçin.")
    return ids


def _face(shape, step, number, key="face", direction="normal"):
    index = step[key]
    if index > len(shape.Faces):
        raise ValueError(f"Geometri değişti. {number}. adım için yüzü yeniden seçin.")
    face = shape.Faces[index-1]
    if not isinstance(face.Surface, Part.Plane):
        raise ValueError(f"{number}. adım için düz bir yüz seçin.")
    if direction in step and face.normalAt(0, 0).dot(App.Vector(*step[direction])) < .999:
        raise ValueError(f"Geometri değişti. {number}. adım için yüzü yeniden seçin.")
    return face


def _operation(doc, base, step, number, created, error):
    kind, value = step["type"], step["value"]

    def new(native, group="Part"):
        if group == "PartDesign":
            # Headless FreeCAD distributions can expose only the native module.
            try:
                import PartDesign
            except ImportError:
                import _PartDesign
                import sys
                sys.modules.setdefault("PartDesign", _PartDesign)
        obj = doc.addObject(group + "::" + native, "Eksen" + native)
        created.append(obj.Name)
        return obj

    if kind=="thread":
        import threads8
        feature=new("Feature")
        threads8.attach(feature,base,step,number)
        return feature
    if kind == "offset":
        if value < 0 and abs(value) >= base.Shape.BoundBox.DiagonalLength/2:
            raise ValueError(error)
        feature = new("Offset")
        feature.Label = f"{number:02d} · {_LABELS[kind]} {value:g} mm"
        feature.Source = base
        feature.Value = value
        feature.Join = "Intersection"
        return feature
    if kind == "moveface":
        face = _face(base.Shape, step, number)
        ref = new("SubShapeBinder", "PartDesign")
        ref.Label = f"{number:02d} · Yüz {step['face']}"
        ref.Support = [(base, ["Face" + str(step["face"])])]
        prism = new("Extrusion")
        prism.Label = f"{number:02d} · Yüz mesafesi"
        prism.Base = ref
        prism.Dir = face.normalAt(0, 0)*(1 if value > 0 else -1)
        prism.LengthFwd = abs(value)
        prism.Solid = True
        doc.recompute()
        if prism.Shape.isNull() or "Invalid" in prism.State or not prism.Shape.Solids:
            raise ValueError(error)
        feature = new("Fuse" if value > 0 else "Cut")
        feature.Label = f"{number:02d} · {_LABELS[kind]} {value:g} mm"
        feature.Base, feature.Tool, feature.Refine = base, prism, True
        ref.Visibility = prism.Visibility = False
        return feature
    if kind == "mirror":
        plane = step["plane"]
        feature = new("Mirroring")
        feature.Source = base
        if plane == "face":
            _face(base.Shape, step, number)
            feature.MirrorPlane = (base, ["Face" + str(step["face"])])
        else:
            feature.Normal = App.Vector(*_AXES[plane])
            feature.Base = feature.Normal*value
        feature.Label = f"{number:02d} · Aynala"
        if step["merge"]:
            doc.recompute()
            if feature.Shape.isNull() or "Invalid" in feature.State:
                raise ValueError(error)
            merged = new("Fuse")
            merged.Label = f"{number:02d} · Aynalama birliği"
            merged.Base, merged.Tool, merged.Refine = base, feature, True
            feature.Visibility = False
            return merged
        return feature
    if kind == "scale":
        feature = new("Scale")
        feature.Base = base
        feature.Uniform = True
        feature.UniformScale = value
        # Part::Scale uses a local result placement. Inheriting the source
        # placement keeps rotated and translated solids scaled about world zero.
        feature.setExpression("Placement", base.Name + ".Placement")
        feature.Label = f"{number:02d} · {_LABELS[kind]} ×{value:g}"
        return feature
    if kind == "draft":
        face = _face(base.Shape, step, number)
        neutral = _face(base.Shape, step, number, "neutral", "neutralNormal")
        if abs(face.normalAt(0, 0).dot(neutral.normalAt(0, 0))) > 1-1e-8:
            raise ValueError("Sabit düzlem eğilecek yüze paralel olamaz.")
        feature = new("Draft", "PartDesign")
        feature.BaseFeature = base
        # The neutral plane is evaluated in the dress-up's local coordinates.
        feature.setExpression("Placement", base.Name + ".Placement")
        feature.Base = (base, ["Face" + str(step["face"])])
        feature.NeutralPlane = (base, ["Face" + str(step["neutral"])])
        feature.Angle = abs(value)
        feature.Reversed = value < 0
        feature.Label = f"{number:02d} · {_LABELS[kind]} {value:g}°"
        return feature
    if value > base.Shape.BoundBox.DiagonalLength:
        raise ValueError(error)
    if kind == "shell":
        _face(base.Shape, step, number)
        feature = new("Thickness")
        feature.Faces = (base, ["Face" + str(step["face"])])
        feature.Value = -value
        feature.Join = "Intersection"
    else:
        indices = _resolve(base.Shape, step, number)
        feature = new(kind.title())
        feature.Base = base
        feature.Edges = [(i, value, value) for i in indices]
    feature.Label = f"{number:02d} · {_LABELS[kind]} {value:g} mm"
    return feature


def make(doc, obj, steps):
    """Append native Part features. Roll back this entire batch on failure."""
    steps = validate(steps)
    base, visible = obj, obj.Visibility
    created = []
    try:
        for number, step in enumerate(steps, 1):
            kind = step["type"]
            error = f"{number}. adımda {_LABELS[kind].lower()} uygulanamadı. Daha küçük bir ölçü deneyin."
            if kind == "mirror":
                error = "Aynalanan parça ile gövde tek katı oluşturmuyor. Başka düzlem seçin."
            feature = _operation(doc, base, step, number, created, error)
            doc.recompute()
            result = feature.Shape
            if ("Invalid" in feature.State or result.isNull() or len(result.Solids) != 1
                    or not result.isValid() or not math.isfinite(result.Volume)
                    or result.Volume <= 0
                    or (kind == "shell" and result.Volume >= base.Shape.Volume)
                    or (kind in ("moveface", "offset") and (result.Volume - base.Shape.Volume)*step["value"] <= 0)
                    or (step.get("merge") and result.Volume <= base.Shape.Volume*(1+1e-10))):
                raise ValueError(error)
            base.Visibility = False
            feature.Visibility = True
            base = feature
    except Exception as exc:
        for name in reversed(created):
            doc.removeObject(name)
        obj.Visibility = visible
        doc.recompute()
        if isinstance(exc, ValueError):
            raise
        raise ValueError(error) from exc
    return base
