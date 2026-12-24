"""Eksen assemblies built from independent, placed FreeCAD solids."""
import itertools
import copy
import json
import math

import FreeCAD as App
import Part

import cad
import mateconstraints
import planes


# Resource guards apply to actual geometry, not the number of components.
MAX_BREP_FACES = 100_000
MAX_ASSEMBLY_TRIANGLES = 1_500_000
MAX_CLASH_CANDIDATES = 8192
_EPS = 1.e-7
_FACE_MODES = ("coincident", "parallel", "angle", "center")
_CYLINDER_MODES = ("cylinder", "screw")
_COUPLINGS = ("gear", "rack", "linear", "cardan", "belt")
_GUIDES = ("tangent", "width", "path", "slot", "cam", "symmetry")
_GLOBAL_DRIVES = _COUPLINGS + ("cam", "symmetry")
_V, _R, _P = App.Vector, App.Rotation, App.Placement


def _number(value, label):
    if isinstance(value, bool) or not isinstance(value, (int, float, str)):
        raise ValueError(f"{label} için sayı girin.")
    try:
        value = float(value)
    except (ValueError, OverflowError):
        raise ValueError(f"{label} için sayı girin.") from None
    if not math.isfinite(value) or abs(value) > 100000:
        raise ValueError(f"{label} -100000 ile 100000 arasında olmalı.")
    return value


def _triple(values, label):
    if not isinstance(values, (list, tuple)) or len(values) != 3:
        raise ValueError(f"{label} için X, Y, Z değerlerini girin.")
    return [_number(value, label) for value in values]


def _reference(raw):
    # Coordinates in the original part. Only a unique geometric match may
    # repair an old face number after a topology change.
    if not isinstance(raw,dict) or raw.get("type") not in ("plane","cylinder"):
        raise ValueError("İlişki referansı geçerli değil.")
    result = dict(type=raw["type"], center=_triple(raw.get("center"),"Yüz merkezi"),
                  axis=_triple(raw.get("axis"),"Yüz yönü"))
    if abs(math.hypot(*result["axis"])-1) > 1e-6:
        raise ValueError("Yüz yönü geçerli değil.")
    if result["type"]=="cylinder":
        result["radius"] = _number(raw.get("radius"),"Yüz yarıçapı")
        if result["radius"]<=0:raise ValueError("Yüz yarıçapı pozitif olmalı.")
        if type(raw.get("internal")) is not bool:raise ValueError("Silindirin iç/dış seçimi eksik.")
        result["internal"]=raw["internal"]
    return result


def _guide_fields(result,raw):
    kind = result["mode"]
    keys = {"cam":["face","targetFace"],"tangent":["face","targetFace"],
            "slot":["face","targetFace","targetEnd"],"width":["face","endFace","targetFace","targetEnd"]}
    for k in keys.get(kind,()):
        if type(raw.get(k)) is not int or not 1 <= raw[k] <= 2**31-1:
            raise ValueError("İlişki yüzlerini seçin.")
        result[k]=raw[k]
    if kind in ("symmetry","cam"):
        if raw.get("axis") not in ("X","Y","Z"):
            raise ValueError("Yön seçin.")
        result["axis"]=raw["axis"]
    if kind=="symmetry":
        return
    result["spin"]=_number(raw.get("spin",0),"Dönüş")
    if kind in ("width","tangent"):
        for k in ("u","v"):result[k]=_number(raw.get(k,0),"Düzlem konumu")
    if kind in ("width","slot","path"):
        result["travel"]=_number(raw.get("travel",0),"İlerleme")
    if kind=="width":result["offset"]=0.
    if kind=="path":
        path=raw.get("path")
        if not isinstance(path,list) or not 2<=len(path)<=64:
            raise ValueError("Yol için 2–64 nokta girin.")
        path=result["path"]=[_triple(point,"Yol noktası") for point in path]
        if any(math.dist(a,b)<.0001 for a,b in zip(path,path[1:])):
            raise ValueError("Ardışık iki yol noktası aynı olamaz.")
    if kind=="cam":
        if raw["axis"]=="Z":raise ValueError("Kam için X veya Y ekseni seçin.")
        result["rail"]=_number(raw.get("rail",0),"Kılavuz konumu")
    if kind in ("slot","path","cam"):
        if type(raw.get("flip",False)) is not bool:raise ValueError("Yön seçimi geçersiz.")
        result["flip"]=raw.get("flip",False)


def _mate(raw, index):
    if raw is None:
        return None
    if isinstance(raw, dict) and raw.get("mode") == "set":
        return mateconstraints.validate(raw, _number, _reference)
    if (not isinstance(raw, dict) or not isinstance(raw.get("target"), str)
            or raw.get("mode") not in ("coaxial", "top", "bottom", "rigid") + _FACE_MODES + _CYLINDER_MODES + _COUPLINGS + _GUIDES):
        raise ValueError(f"{index}. parçanın montaj ilişkisi geçersiz.")
    result = dict(target=raw["target"], mode=raw["mode"],
                  offset=_number(raw.get("offset", 0), "Ofset"))
    if not isinstance(raw.get("suppressed", False), bool):
        raise ValueError("İlişki bastırma durumu geçersiz.")
    if raw.get("suppressed"):
        result["suppressed"] = True
        if "parkedSpin" in raw:
            result["parkedSpin"] = _number(raw["parkedSpin"], "Kayıtlı dönüş")
    if raw["mode"]=="tangent":result["angle"]=_number(raw.get("angle",0),"Teğet yönü")
    if "anchors" in raw:
        anchors=raw["anchors"]
        allowed = {"face", "targetFace"} if raw["mode"] in _FACE_MODES + _CYLINDER_MODES + ("width","slot","cam","tangent") else set()
        if raw["mode"] == "width": allowed.add("endFace")
        if raw["mode"] in ("slot","width"): allowed.add("targetEnd")
        if not isinstance(anchors,dict) or any(k not in allowed or type(raw.get(k)) is not int for k in anchors):
            raise ValueError("Bağlantı yüzleri geçerli değil.")
        result["anchors"]={k:_reference(a) for k,a in anchors.items()}
    if raw["mode"] in _GUIDES:
        _guide_fields(result,raw)
        return result
    if raw["mode"] == "rigid" or raw["mode"] in _COUPLINGS:
        result["position"] = _triple(raw.get("position"), "Bağıl konum")
        result["rotation"] = _triple(raw.get("rotation"), "Bağıl yön")
        if raw["mode"] != "rigid":
            result["reference"] = _number(raw.get("reference"), "Başlangıç değeri")
            if not isinstance(raw.get("reverse", False), bool):
                raise ValueError("Hareket yönü geçersiz.")
            result["reverse"] = raw.get("reverse", False)
            if raw["mode"]=="cardan":
                bend=result["bend"]=_number(raw.get("bend"),"Mafsal açısı")
                if not 0<=bend<=85:raise ValueError("Mafsal açısı 0–85° arasında olmalı.")
                result["phase"]=_number(raw.get("phase",0),"Faz")
            elif raw["mode"]=="belt":
                for k in ("driverDiameter","diameter"):
                    result[k]=_number(raw.get(k),"Kasnak çapı")
                    if result[k]<=0:raise ValueError("Kasnak çapları pozitif olmalı.")
            elif raw["mode"] == "gear":
                for key in ("driverTeeth", "teeth"):
                    count = raw.get(key)
                    if type(count) is not int or not 1 <= count <= 100000:
                        raise ValueError("Diş sayısı pozitif bir tam sayı olmalı.")
                    result[key] = count
            else:
                for key in (("axis", "inputAxis") if raw["mode"] == "linear" else ("axis",)):
                    if raw.get(key) not in ("X", "Y", "Z"):
                        raise ValueError("Hareket eksenini seçin.")
                    result[key] = raw[key]
                magnitude = "ratio" if raw["mode"] == "linear" else "diameter"
                result[magnitude] = _number(raw.get(magnitude), "Oran veya çap")
                if result[magnitude] <= 0:
                    raise ValueError("Oran veya çap pozitif olmalı.")
        return result
    if raw["mode"] in _CYLINDER_MODES:
        for key in ("face", "targetFace"):
            number = raw.get(key)
            if type(number) is not int or not 1 <= number <= 2**31-1:
                raise ValueError("İki silindirik yüz seçin.")
            result[key] = number
        for key in ("radius", "targetRadius"):
            if key in raw:
                result[key] = _number(raw[key], "Silindir yarıçapı")
        for key in ("flip", "locked"):
            if not isinstance(raw.get(key, False), bool):
                raise ValueError("Eksen yönü veya dönüş kilidi geçersiz.")
            result[key] = raw.get(key, False)
        result["spin"] = _number(raw.get("spin", 0), "Dönüş")
        position = result["offset"]
        if raw["mode"] == "screw":
            pitch = result["pitch"] = _number(raw.get("pitch"), "Vida adımı")
            if abs(pitch) < .001:
                raise ValueError("Vida adımı sıfır olamaz.")
            position += pitch*result["spin"]/360
            if abs(position) > 100000:
                raise ValueError("Vida ilerlemesi sınır dışında.")
        for key, current, label in (("distanceLimit", position, "Eksenel konum"),
                                    ("angleLimit", result["spin"], "Dönüş açısı")):
            if key not in raw:
                continue
            values = raw[key]
            if not isinstance(values, list) or len(values) != 2:
                raise ValueError(f"{label} için alt ve üst sınır girin.")
            low, high = [_number(v, label) for v in values]
            if not low <= current <= high:
                raise ValueError(f"{label} {low:g} ile {high:g} arasında olmalı.")
            result[key] = [low, high]
        return result
    if raw["mode"] not in _FACE_MODES:
        return result
    for face, normal in (("face", "normal"), ("targetFace", "targetNormal")):
        number = raw.get(face)
        if type(number) is not int or not 1 <= number <= 2**31 - 1:
            raise ValueError("İki parçadan da birer düz yüz seçin.")
        result[face] = number
        if normal in raw:
            vector = _triple(raw[normal], "Yüz normali")
            if abs(math.hypot(*vector) - 1) > 1.e-5:
                raise ValueError("Yüz yönü geçersiz.")
            result[normal] = vector
    for key in ("u", "v", "spin"):
        result[key] = _number(raw.get(key, 0), key)
    if raw["mode"]=="center":
        result["u"]=result["v"]=0.
    if raw["mode"] == "angle":
        result["angle"] = _number(raw.get("angle"), "Açı")
        if abs(result["angle"]) > 180:
            raise ValueError("Yüzler arasındaki açı −180° ile 180° arasında olmalı.")
    return result


def _order(rows):
    """Topological order for solving only. Keep output in the user's order."""
    by_id = {row["id"]: row for row in rows}
    visiting = set()
    ordered = {}

    # Use an explicit stack so long dependency chains do not exhaust Python's
    # recursion limit. Visit dependencies in their original user-visible order.
    for root in by_id:
        stack = [(root, False)]
        while stack:
            key, done = stack.pop()
            if key in ordered:
                continue
            if done:
                visiting.remove(key)
                ordered[key] = by_id[key]
                continue
            if key in visiting:
                raise ValueError(f"Montaj ilişkileri döngü oluşturuyor. {by_id[key].get('name', key)} bileşenini kontrol edin.")
            if key not in by_id:
                raise ValueError("Montaj ilişkisinin hedef parçası bulunamadı.")
            visiting.add(key)
            stack.append((key, True))
            row = by_id[key]
            mate = row["mate"]
            if mate and not mate.get("suppressed"):
                if mate["mode"] == "set" and row["fixed"]:
                    raise ValueError("İlişki eklemeden önce hareketli parçayı serbest bırakın.")
                stack.extend((link["target"], False) for link in reversed(mate.get("constraints", [mate])))
    return ordered.values()


def _pose_book(book):
    """Named changes to the assembly's drivers, without duplicating geometry."""
    if not isinstance(book, list) or len(book) > 32:
        raise ValueError("En fazla 32 montaj konumu kaydedilebilir.")
    names, result = set(), []
    for entry in book:
        if not isinstance(entry, dict):
            raise ValueError("Montaj konumu geçersiz.")
        name, rows = entry.get("name"), entry.get("rows")
        if (not isinstance(name, str) or not name.strip() or not name.isprintable()
                or len(name) > 64 or name.strip() in names):
            raise ValueError("Konuma benzersiz bir ad verin.")
        names.add(name.strip())
        if not isinstance(rows, list) or not rows:
            raise ValueError("Konumdaki bileşen sayısı geçersiz.")
        clean, used = [], set()
        for i, row in enumerate(rows, 1):
            if not isinstance(row, dict):
                raise ValueError("Konumdaki bileşen geçersiz.")
            key = row.get("id")
            if (not isinstance(key, str) or not key.strip() or len(key) > 96
                    or not key.isprintable() or key in used or type(row.get("fixed")) is not bool):
                raise ValueError("Konumdaki bileşen veya sabitleme seçimi geçersiz.")
            used.add(key)
            clean.append(dict(id=key, fixed=row["fixed"], mate=_mate(row.get("mate"), i),
                              position=_triple(row.get("position"), "Konum"),
                              rotation=_triple(row.get("rotation"), "Dönüş")))
        _order(clean)
        result.append(dict(name=name.strip(), rows=clean))
    return result


def _ids(value, valid, label):
    if (not isinstance(value, list) or len(value) > len(valid)
            or any(not isinstance(key, str) or key not in valid for key in value)
            or len(set(value)) != len(value)):
        raise ValueError(f"{label} için geçerli ve farklı bileşenler seçin.")
    return value[:]


def _rigid_tree(group, by_id):
    """A single root drives each rigid unit through the normal mate solver.

    Existing local mates stay live. World-space couplings, extra fixed roots
    or another incoming dependency would break rigidity, so reject those.
    Only unbound roots get an Auto link that can later be released by the UI.
    _order() has already excluded cycles. Every child must reach the anchor.
    """
    root = group["anchor"]
    keys = set(group["members"])
    if root not in keys or root in group["attached"]:
        raise ValueError("Rijit alt montajın ana bileşenini seçin.")
    for key in keys:
        row = by_id[key]
        mate = row["mate"]
        active = mate and not mate.get("suppressed")
        if key == root:
            if active and any(link["target"] in keys for link in mate.get("constraints", [mate])):
                raise ValueError("Ana bileşen kendi alt montajına bağlanamaz.")
            continue
        if (row["fixed"] or not active or mate["mode"] in _GLOBAL_DRIVES + ("set",)
                or mate["target"] not in keys):
            raise ValueError(f'{group["name"]} içinde bağdaşmayan ilişki var. '
                             "Alt montajı önce esnek yapın.")
        if key in group["attached"] and (mate["mode"] != "rigid" or mate["target"] != root):
            raise ValueError("Alt montaj kilidi değişmiş. Önce esnek moda geçin.")


def _pattern(raw, group, rows):
    """Rebuild each local rigid link from source-relative parameters on every solve.
    Shape definitions remain independent so component edits are never discarded.
    """
    if (not isinstance(raw, dict) or raw.get("kind") not in ("linear", "circle", "path")
            or not group["rigid"] or len(group["members"]) < 2
            or group["members"] != [group["anchor"], *group["attached"]]):
        raise ValueError("Bağlı dizi için bir ana parça ve sıralı kopyalar gerekli.")
    spec = dict(kind=raw["kind"])
    total = len(group["members"])
    zero = _V(0, 0, 0)
    # Spatial buckets keep an exact tolerance check without a quadratic
    # search through all previous pattern placements.
    positions = {(0, 0, 0): [zero]}
    if spec["kind"] == "path":
        points = raw.get("points")
        if not isinstance(points, list) or not 1 <= len(points) <= 64:
            raise ValueError("Yol için 1–64 adet XYZ konumu girin.")
        spec["points"] = [_triple(p, "Yol noktası") for p in points]
        legs, length, previous = [], 0., zero
        for pt in spec["points"]:
            end = _V(*pt)
            delta = end-previous
            if delta.Length < 1.e-6:
                raise ValueError("Ardışık yol noktaları farklı olmalı.")
            length += delta.Length
            legs.append((previous, delta, length))
            previous = end
    else:
        spec["axis"] = _triple(raw.get("axis"), "Dizi ekseni")
        if math.hypot(*spec["axis"]) < 1.e-9:
            raise ValueError("Dizi ekseni sıfır olamaz.")
        axis = _V(*spec["axis"]).normalize()
        spec["step"] = _number(raw.get("step"), "Dizi adımı")
        if spec["kind"] == "circle":
            spec["center"] = _triple(raw.get("center"), "Dizi merkezi")
            pivot = _V(*spec["center"])
            if type(raw.get("spin")) is not bool:
                raise ValueError("Kopya yönünü seçin.")
            spec["spin"] = raw["spin"]
    for i, key in enumerate(group["attached"], 1):
        rotation = [0., 0., 0.]
        if spec["kind"] == "linear":
            point = axis*(i*spec["step"])
        elif spec["kind"] == "circle":
            turn = _R(axis, i*spec["step"])
            point = pivot-turn.multVec(pivot)
            if spec["spin"]:
                rotation = list(reversed(turn.getYawPitchRoll()))
        else:
            t = length*i/(total-1)
            a, d, stop = next((leg for leg in legs if t <= leg[2]), legs[-1])
            point = a+d*max(0., min(1., 1-(stop-t)/d.Length))
        cell = tuple(math.floor(x * 1.e6) for x in point)
        if any((point-other).Length < 1.e-6
               for neighbor in itertools.product(*(range(i-1, i+2) for i in cell))
               for other in positions.get(neighbor, ())):
            raise ValueError("Dizi konumları üst üste geliyor. Adımı, merkezi veya yolu değiştirin.")
        positions.setdefault(cell, []).append(point)
        mate = rows[key]["mate"]
        mate["position"] = _triple(list(point), "Dizi konumu")
        mate["rotation"] = rotation
    return spec


def _groups(value, rows):
    if not isinstance(value, list) or len(value) > len(rows):
        raise ValueError("Alt montaj listesi geçersiz.")
    by_id = {row["id"]:row for row in rows}
    available, names, used = set(by_id), set(), set(by_id)
    result = []
    for group in value:
        if not isinstance(group, dict):
            raise ValueError("Alt montaj tanımı geçersiz.")
        key, name = group.get("id"), group.get("name")
        if (not isinstance(key, str) or not key.strip() or len(key)>96
                or not key.isprintable() or key in used):
            raise ValueError("Alt montaj kimliği geçersiz veya yineleniyor.")
        if (not isinstance(name,str) or not name.strip() or not name.isprintable()
                or len(name)>64 or name.strip().casefold() in names):
            raise ValueError("Alt montaja benzersiz bir ad verin.")
        members = _ids(group.get("members"), available, "Alt montaj")
        if not members:
            raise ValueError("Alt montaja en az bir parça ekleyin.")
        available.difference_update(members)
        used.add(key)
        names.add(name.strip().casefold())
        rigid = group.get("rigid", False)
        if type(rigid) is not bool:
            raise ValueError("Esnek veya rijit alt montaj seçin.")
        item = dict(id=key, name=name.strip(), members=members, rigid=rigid)
        if rigid:
            if not isinstance(group.get("anchor"), str):
                raise ValueError("Ana bileşen seçin.")
            item["anchor"] = group["anchor"]
            item["attached"] = _ids(group.get("attached",[]), members, "Alt montaj kilidi")
            _rigid_tree(item, by_id)
        elif group.get("attached") or "anchor" in group:
            raise ValueError("Esnek alt montaj rijit kilit içeremez.")
        if "pattern" in group:
            item["pattern"] = _pattern(group["pattern"], item, by_id)
        result.append(item)
    return result


def validate(model, validate_part):
    """Normalize component inputs. Only standalone parts may be inserted."""
    rows = model.get("components") if isinstance(model, dict) else None
    if not isinstance(rows, list) or not rows:
        raise ValueError("Montajda en az bir parça olmalı.")
    clean = []
    used = set()
    for i, row in enumerate(rows, 1):
        if not isinstance(row, dict):
            raise ValueError(f"{i}. montaj parçası geçersiz.")
        key = row.get("id")
        if (not isinstance(key, str) or not key.strip() or len(key) > 96
                or not key.isprintable() or key in used):
            raise ValueError(f"{i}. parça kimliği eksik, geçersiz veya yineleniyor.")
        used.add(key)
        name = row.get("name", key)
        if not isinstance(name, str) or not name.strip() or not name.isprintable() or len(name) > 120:
            raise ValueError(f"{i}. parçaya geçerli bir ad verin.")
        fixed = row.get("fixed", False)
        if not isinstance(fixed, bool):
            raise ValueError(f"{i}. parçanın sabitleme seçimi geçersiz.")
        mate = _mate(row.get("mate"), i)
        part = row.get("model")
        if not isinstance(part, dict) or "components" in part or part.get("sketchOnly"):
            raise ValueError(f"{i}. bileşen tek bir parça olmalı.")
        clean.append(dict(id=key, name=name.strip(), model=validate_part(part),
                          position=_triple(row.get("position", [0, 0, 0]), "Konum"),
                          rotation=_triple(row.get("rotation", [0, 0, 0]), "Dönüş"),
                          fixed=fixed, mate=mate))
        if row.get("port") is not None:
            port=row["port"]
            if not isinstance(port,dict) or type(port.get("face")) is not int or port["face"]<=0:
                raise ValueError("Bağlantı noktasını yeniden seçin.")
            clean[-1]["port"]=dict(face=port["face"],anchor=_reference(port.get("anchor")))
    _order(clean)
    result = {"components": clean}
    groups = _groups(model.get("groups", []), clean)
    if groups:
        result["groups"] = groups
    steps = model.get("explosion10", [])
    if not isinstance(steps, list) or len(steps)>20:
        raise ValueError("En fazla 20 patlatma adımı ekleyin.")
    for step in steps:
        if (not isinstance(step, dict) or step.get("kind") not in ("linear","rotate","radial")
                or step.get("axis") not in ("X","Y","Z") or not isinstance(step.get("reference"),str)
                or step["reference"] not in used):
            raise ValueError("Patlatma adımı için eksen ve referans seçin.")
        members = _ids(step.get("members"), used, "Patlatma adımı")
        angle = _number(step.get("angle",0),"Adım açısı")
        distance = _number(step.get("distance",0),"Adım mesafesi")
        if not members or not (angle if step["kind"] == "rotate" else distance):
            raise ValueError("Bileşen seçin ve sıfırdan farklı bir patlatma adımı girin.")
        result.setdefault("explosion10", []).append(dict(kind=step["kind"],axis=step["axis"],
            members=members,reference=step["reference"],angle=angle,distance=distance))
    hidden = _ids(model.get("hiddenParts",[]), used, "Gizli parçalar")
    if len(hidden) == len(used):
        raise ValueError("En az bir parça görünür kalmalı.")
    if hidden:
        result["hiddenParts"] = hidden
    if "frame" in model:
        import framebuilder
        result["frame"]=framebuilder.validate(model["frame"])
    book = _pose_book(model.get("poseBook", []))
    if book:
        result["poseBook"] = book
    if "motionPreview" in model:
        preview = model["motionPreview"]
        if (not isinstance(preview, list) or len(preview) != 2
                or any(type(i) is not int or not 0 <= i < len(book) for i in preview)):
            raise ValueError("Oynatma için iki kayıtlı konum seçin.")
        result["motionPreview"] = preview[:]
    if type(model.get("collisionGuard", False)) is not bool:
        raise ValueError("Çarpışma ayarı geçersiz.")
    if model.get("collisionGuard"):
        result["collisionGuard"] = True
    if "motionStart" in model:
        start = model["motionStart"]
        if not isinstance(start, dict) or not set(start) <= used:
            raise ValueError("Hareket başlangıcı geçersiz.")
        positions = {}
        for key, pose in start.items():
            if not isinstance(pose, dict):
                raise ValueError("Hareket başlangıcı geçersiz.")
            positions[key] = dict(position=_triple(pose.get("position"), "Başlangıç konumu"),
                                  rotation=_triple(pose.get("rotation"), "Başlangıç açısı"))
            if "turn" in pose:
                turn = pose["turn"]
                if not isinstance(turn, dict):
                    raise ValueError("Özel eksen tanımı eksik.")
                axis = _triple(turn.get("axis"), "Eksen yönü")
                if math.hypot(*axis) < 1.e-9:
                    raise ValueError("Eksen yönü sıfır olamaz.")
                positions[key]["turn"] = dict(axis=axis, pivot=_triple(turn.get("pivot"), "Eksen noktası"),
                                              angle=_number(turn.get("angle"), "Dönüş açısı"))
        result["motionStart"] = positions
    return result


def _copy_solid(model, build_part, guides=None):
    source, obj = build_part(model)
    try:
        solids = obj.Shape.Solids
        if len(solids) != 1 or not solids[0].isValid():
            raise ValueError("Montaj parçası tek bir geçerli katı olmalı.")
        if guides is not None:
            guides.update(planes.guide_paths(source))
        return solids[0].copy()
    finally:
        App.closeDocument(source.Name)


def _face_frame(shape, index, expected):
    faces = shape.Faces
    info = planes.describe(faces[index-1], index) if index <= len(faces) else None
    if info is None:
        raise ValueError(f"{index}. yüz bulunamadı veya düz değil. İlişkiyi yeniden seçin.")
    if expected and App.Vector(*info["normal"]).dot(App.Vector(*expected)) < 1 - 1.e-5:
        raise ValueError(f"{index}. yüzün yönü değişti. Montaj ilişkisini yeniden seçin.")
    return planes.placement(info, 0)


def _face_mate(mate, source, target):
    """Place the two local face frames with a free in-plane slide and spin."""
    a = _face_frame(source, mate["face"], mate.get("normal"))
    b = _face_frame(target, mate["targetFace"], mate.get("targetNormal"))
    # For contact, normals oppose and the horizontal axes coincide.
    tilt = 0 if mate["mode"] == "parallel" else 180 + mate.get("angle", 0)
    transform = App.Placement(App.Vector(mate["u"], mate["v"], mate["offset"]),
                              App.Rotation(mate["spin"], 0, tilt))
    return b.multiply(transform).multiply(a.inverse())


def _cylinder_frame(face):
    """The axial origin is midway between the end planes of the trimmed face."""
    surface = face.Surface
    if not isinstance(surface, Part.Cylinder):
        return None
    axis = surface.Axis
    major = max(range(3), key=lambda i: abs(axis[i]))
    if axis[major] < 0:
        axis = -axis
    u, v, n = planes._basis(axis)
    u0, _, z0, z1 = face.ParameterRange
    p = face.valueAt(u0, (z0+z1)/2)
    center = surface.Center+n*(p-surface.Center).dot(n)
    return App.Placement(center, App.Rotation(u, v, n, "ZXY")), surface.Radius


def _cylinder_mate(mate, source, target):
    def ref(shape, key, radius):
        index = mate[key]
        entry = _cylinder_frame(shape.Faces[index-1]) if index <= len(shape.Faces) else None
        if not entry or (radius in mate and abs(entry[1]-mate[radius]) > 1.e-5):
            raise ValueError("Silindir değişmiş. Silindirik yüzü yeniden seçin.")
        return entry[0]
    a = ref(source, "face", "radius")
    b = ref(target, "targetFace", "targetRadius")
    z = mate["offset"]+mate["spin"]*mate.get("pitch", 0)/360
    motion = App.Placement(App.Vector(0, 0, z), App.Rotation(mate["spin"], 0, 180 if mate["flip"] else 0))
    return b.multiply(motion).multiply(a.inverse())


def _surface_signature(face,index):
    cylinder=_cylinder_frame(face)
    if cylinder:
        pose,r=cylinder
        a,b,c,d=face.ParameterRange
        uv=((a+b)/2,(c+d)/2)
        return dict(type="cylinder",center=list(pose.Base),axis=list(pose.Rotation.multVec(planes.Z)),
                    radius=r,internal=face.normalAt(*uv).dot(face.valueAt(*uv)-pose.Base)<0)
    info=planes.describe(face,index)
    if info:return dict(type="plane",center=info["origin"],axis=info["normal"])


def _resolve_faces(mate,source,target,cache):
    if not mate.get("anchors"):return mate
    m=mate.copy()
    for k,anchor in mate["anchors"].items():
        shape = target if k.startswith("target") else source
        faces = shape.Faces
        def match(n, allow_radius_change=False):
            if n<1 or n>len(faces):return False
            key=(id(shape),n)
            if key not in cache:cache[key]=_surface_signature(faces[n-1],n)
            candidate=cache[key]
            return (candidate and candidate["type"]==anchor["type"]
                    and math.dist(candidate["center"],anchor["center"])<1e-5
                    and math.dist(candidate["axis"],anchor["axis"])<1e-5
                    and (allow_radius_change or abs(candidate.get("radius",0)-anchor.get("radius",0))<1e-5)
                    and candidate.get("internal")==anchor.get("internal"))
        if match(m[k]):continue
        options=[i for i in range(1,len(faces)+1) if match(i)]
        # A concentric constraint depends on the axis, not the diameter.
        # Keep the local centre, direction and bore/shaft sense exact; no
        # nearest-face fallback, and never loosen tangent or gear constraints.
        if not options and m.get("mode")=="cylinder" and anchor["type"]=="cylinder":
            options=[i for i in range(1,len(faces)+1) if match(i,True)]
            if len(options)==1:
                m["anchors"]={**m["anchors"],k:cache[(id(shape),options[0])].copy()}
        if len(options)!=1:raise ValueError("Referans yüz değişmiş veya birden fazla aday var. İlişki yüzlerini yeniden seçin.")
        m[k]=options[0]
    return m


def restore_mates(model,repairs):
    for row in model["components"]:
        if row["id"] in repairs:row["mate"].update(repairs[row["id"]])


def _round_reference(shape,index,external=True):
    if index>len(shape.Faces):raise ValueError("Silindir yüzü bulunamadı.")
    surface=shape.Faces[index-1]
    ref=_cylinder_frame(surface)
    if not ref:raise ValueError("Silindirik yüz gerekli.")
    u,v,a,b=surface.ParameterRange
    mid=((u+v)/2,(a+b)/2)
    radial=surface.valueAt(*mid)-ref[0].Base
    if external and (abs(v-u-2*math.pi)>1e-6 or surface.normalAt(*mid).dot(radial)<0):
        raise ValueError("Tam bir dış silindir seçin.")
    return ref


def _slot_pair(shape,first,last):
    if first==last:raise ValueError("İki ayrı yuva ucu seçin.")
    faces=shape.Faces
    refs=[]
    for i in [first,last]:
        frame,r=_round_reference(shape,i,False)
        face=faces[i-1]
        u,v,a,b=face.ParameterRange
        mid=((u+v)/2,(a+b)/2)
        vec=face.valueAt(*mid)-frame.Base
        if abs(v-u-math.pi)>1e-5 or face.normalAt(*mid).dot(vec)>=0:
            raise ValueError("İki iç yarım silindirli doğrusal yuva gerekli.")
        rails=[]
        for e in face.Edges:
            if e.Length<1e-8 or not isinstance(e.Curve,Part.Line):continue
            rails.extend(f for f in shape.ancestorsOfType(e,Part.Face) if isinstance(f.Surface,Part.Plane))
        refs.append((frame,r,vec,abs(b-a),rails))
    (a,r,p,la,rails),(b,r2,q,lb,other)=refs
    d=b.Base-a.Base
    if (abs(r-r2)>1e-5 or abs(la-lb)>1e-5 or d.Length<1e-5 or
            abs(d.dot(a.Rotation.multVec(planes.Z)))>1e-5 or (p+q).Length>1e-5 or
            (d*(r/d.Length)+p).Length>1e-5 or len(rails)!=2 or len(other)!=2 or
            not all(any(e.isSame(f) for e in other) for f in rails)):
        raise ValueError("Seçilen uçlar aynı doğrusal yuvada değil.")
    return a,b,r


def _dual_plane(shape,i,j):
    a=_face_frame(shape,i,None)
    b=_face_frame(shape,j,None)
    n=a.Rotation.multVec(planes.Z)
    width=(a.Base-b.Base).dot(n)
    if abs(width)<1e-5 or n.dot(b.Rotation.multVec(planes.Z))>-.99999999:
        raise ValueError("Genişlik için karşıt iki paralel yüz seçin.")
    return _P((a.Base+b.Base)*.5,a.Rotation),abs(width)


def _special(mate,source,target,reference,extentA,extentB):
    kind=mate["mode"]
    spin=mate.get("spin",0)
    height=mate["offset"]
    travel=mate.get("travel",0)
    if kind=="symmetry":
        # Mirror both the target frame and the same local basis axis. A single
        # reflection would produce a left-handed frame, not a valid placement.
        i="XYZ".index(mate["axis"])
        n=_V(*(int(k==i) for k in range(3)))
        a=reference.multVec(extentB.Center)
        center=a+n*(2*(height-a[i]))
        basis=[]
        for j in range(3):
            axis=reference.Rotation.multVec(_V(*(int(k==j) for k in range(3))))
            vec=axis-n*(2*axis[i])
            basis.append(-vec if i==j else vec)
        rot=_R(*basis,"ZXY")
        return _P(center-rot.multVec(extentA.Center),rot)
    if kind=="path":
        points=[_V(*point) for point in mate["path"]]
        length=sum((b-a).Length for a,b in zip(points,points[1:]))
        if not -_EPS<=travel<=length+_EPS:raise ValueError(f"Yol mesafesi 0–{length:g} mm arasında olmalı.")
        for a,b in zip(points,points[1:]):
            direction=b-a
            if travel<=direction.Length+_EPS:break
            travel-=direction.Length
        d=direction.normalize()
        point=a+d*travel
        if mate["flip"]:
            # X follows the local tangent. Prefer global Z as an up hint.
            y=planes.Z.cross(d)
            if y.Length<1e-7:y=_V(0,1,0)
            rot=_R(d,y,d.cross(y),"XYZ").multiply(_R(_V(1,0,0),spin))
        else:rot=_R(spin,0,0)
        return reference.multiply(_P(point+_V(0,0,height),rot))
    if kind=="width":
        a,wa=_dual_plane(source,mate["face"],mate["endFace"])
        b,wb=_dual_plane(target,mate["targetFace"],mate["targetEnd"])
        if wb+_EPS<wa:raise ValueError("Hareketli parça seçilen açıklığa sığmıyor.")
        if abs(travel)>(wb-wa)/2+_EPS:raise ValueError("Genişlik ofseti açıklığın dışına taşıyor.")
        transform=_P(_V(mate["u"],mate["v"],travel),_R(spin,0,0))
        return reference.multiply(b).multiply(transform).multiply(a.inverse())
    a,ra=_round_reference(source,mate["face"])
    if kind=="tangent":
        b=_face_frame(target,mate["targetFace"],None)
        # Rotate the roller's own axis from Z to U, then swing in the plane.
        rot=_R(mate["angle"] if "angle" in mate else 0,90,0).multiply(_R(spin,0,0))
        transform=_P(_V(mate["u"],mate["v"],ra+height),rot)
        return reference.multiply(b).multiply(transform).multiply(a.inverse())
    if kind=="slot":
        b,end,rb=_slot_pair(target,mate["targetFace"],mate["targetEnd"])
        d=end.Base-b.Base
        if ra>rb+_EPS:raise ValueError("Pim yuvaya sığmıyor.")
        if not -_EPS<=travel<=d.Length+_EPS:raise ValueError(f"Yuva mesafesi 0–{d.Length:g} mm arasında olmalı.")
        axis=b.Rotation.multVec(planes.Z)
        rot=b.Rotation.multiply(_R(spin,0,180 if mate["flip"] else 0))
        return reference.multiply(_P(b.Base+d*(travel/d.Length)+axis*height,rot)).multiply(a.inverse())
    b,rb=_round_reference(target,mate["targetFace"])
    b=reference.multiply(b)
    if abs(b.Rotation.multVec(planes.Z).z)<1-1e-7:raise ValueError("Dairesel kam ekseni dünya Z yönünde olmalı.")
    i="XY".index(mate["axis"])
    j=1-i
    d=mate["rail"]-b.Base[j]
    if abs(d)>ra+rb+_EPS:raise ValueError("Takipçi kılavuzu kamın erişimi dışında.")
    pos=list(b.Base)
    pos[i]+=(-1 if mate["flip"] else 1)*math.sqrt(max(0.,(ra+rb)**2-d*d))
    pos[j]=mate["rail"]
    pos[2]+=height
    return _P(_V(*pos),_R(spin,0,0)).multiply(a.inverse())


def _cardan(angle,bend):
    # Return the continuous output angle through both branch cuts.
    cycle=math.floor((angle+180)/360)
    q=math.radians(angle-360*cycle)
    return 360*cycle+math.degrees(math.atan2(math.cos(math.radians(bend))*math.sin(q),math.cos(q)))


def _constraint_placement(row, shapes, placed, signatures, repairs):
    key = row["id"]
    links = row["mate"]["constraints"]
    resolved, frames = [], []

    def frame(shape, index, cylinder):
        if not cylinder:
            return _face_frame(shape, index, None)
        faces = shape.Faces
        data = _cylinder_frame(faces[index - 1]) if index <= len(faces) else None
        if not data:
            raise ValueError("Silindirik yüz bulunamadı. Yüzü yeniden seçin.")
        return data[0]

    for i, link in enumerate(links, 1):
        target = link["target"]
        cylinder = link["mode"] == "cylinder"
        try:
            saved = _resolve_faces(link, shapes[key], shapes[target], signatures)
            local = frame(shapes[key], saved["face"], cylinder)
            ref = frame(shapes[target], saved["targetFace"], cylinder)
        except ValueError as e:
            raise ValueError(f'{row.get("name", key)} · {i}. ilişki · {e}') from None
        frames.append((saved, local, placed[target].multiply(ref)))
        resolved.append(saved)
    seed = _P(_V(*row["position"]), _R(*reversed(row["rotation"])))
    try:
        result = mateconstraints.solve(frames, seed)
    except ValueError as exc:
        # Re-solve only failed stacks. Find the smallest prefix that fails,
        # so the user can go directly to the face that needs attention.
        if len(frames) < 2:
            raise
        for i in range(1, len(frames)):
            try:
                mateconstraints.solve(frames[:i], seed)
            except ValueError:
                break
        else:
            i = len(frames)
        link = resolved[i-1]
        raise ValueError(f'{row.get("name", key)} · {i}. ilişki · '
                         f'Yüz {link["face"]} → {link["targetFace"]}. {exc}') from None
    if repairs is not None and resolved != links:
        repairs[key] = {"constraints": resolved}
    return result


def _placements(rows, shapes, drives=None, bounds=None, repairs=None):
    # Bounds must be measured before placing the parts in the assembly.
    if bounds is None:
        bounds = {key: s.optimalBoundingBox(False, False) for key, s in shapes.items()}
    placed = {}
    signatures = {}
    if drives is None:
        drives = {}
    for row in _order(rows):
        key, mate = row["id"], row["mate"]
        rx, ry, rz = row["rotation"]
        drives[key] = rz
        if not mate or mate.get("suppressed"):
            placed[key] = App.Placement(App.Vector(*row["position"]), App.Rotation(rz, ry, rx))
            continue
        if mate["mode"] == "set":
            placed[key] = _constraint_placement(row, shapes, placed, signatures, repairs)
            drives[key] = placed[key].Rotation.getYawPitchRoll()[0]
            continue
        target = mate["target"]
        fixed = _resolve_faces(mate,shapes[key],shapes[target],signatures)
        if repairs is not None and fixed!=mate:
            repairs[key]={k:fixed[k] for k in fixed["anchors"] if mate[k]!=fixed[k]}
            if fixed["anchors"]!=mate.get("anchors"):repairs[key]["anchors"]=fixed["anchors"]
        mate=fixed
        if mate["mode"] in _GUIDES:
            placed[key]=_special(mate,shapes[key],shapes[target],placed[target],bounds[key],bounds[target])
            drives[key]=mate.get("spin",placed[key].Rotation.getYawPitchRoll()[0])
            continue
        if mate["mode"] in _COUPLINGS:
            # Coupled motions use a saved zero pose. Preserve turns beyond 360°
            # without converting a rotation matrix back to a wrapped angle.
            kind = mate["mode"]
            point = mate["position"].copy()
            rx, ry, rz = mate["rotation"]
            dependency = (placed[target].Base["XYZ".index(mate["inputAxis"])]
                          if kind == "linear" else drives[target])
            delta = (dependency - mate["reference"])*(-1 if mate["reverse"] else 1)
            if kind in ("cardan","belt"):
                if kind=="belt":
                    turn=delta*mate["driverDiameter"]/mate["diameter"]
                else:
                    turn=_cardan(delta+mate["phase"],mate["bend"])-_cardan(mate["phase"],mate["bend"])
                if abs(rz+turn+mate["offset"])>100000:raise ValueError("Çıkış açısı sınır dışında.")
                drives[key]=rz+turn+mate["offset"]
                rot=_R(rz,ry,rx).multiply(_R(_V(0,0,1),turn+mate["offset"]))
                placed[key]=_P(_V(*point),rot)
                continue
            if kind == "gear":
                rz += mate["offset"]+delta*mate["driverTeeth"]/mate["teeth"]
            else:
                factor = mate["ratio"] if kind == "linear" else math.pi*mate["diameter"]/360
                point["XYZ".index(mate["axis"])] += delta*factor+mate["offset"]
            if max(map(abs, point)) > 100000 or abs(rz) > 100000:
                raise ValueError("Bağlı parçanın hareketi çalışma aralığını aşıyor.")
            drives[key] = rz
            placed[key] = App.Placement(App.Vector(*point), App.Rotation(rz, ry, rx))
            continue
        if mate["mode"] in _CYLINDER_MODES:
            drives[key] = mate["spin"]
            local = _cylinder_mate(mate, shapes[key], shapes[target])
            placed[key] = placed[target].multiply(local)
            continue
        if mate["mode"] == "rigid":
            local = App.Placement(App.Vector(*mate["position"]), App.Rotation(*reversed(mate["rotation"])))
            placed[key] = placed[target].multiply(local)
            drives[key] = placed[key].Rotation.getYawPitchRoll()[0]
            continue
        if mate["mode"] in _FACE_MODES:
            drives[key] = mate["spin"]
            local = _face_mate(mate, shapes[key], shapes[target])
            placed[key] = placed[target].multiply(local)
            continue
        dz = mate["offset"]
        if mate["mode"] == "top":
            dz = bounds[target].ZMax - bounds[key].ZMin + dz
        elif mate["mode"] == "bottom":
            dz = bounds[target].ZMin - bounds[key].ZMax - dz
        local = App.Placement(App.Vector(0, 0, dz), App.Rotation(rz, 0, 0))
        placed[key] = placed[target].multiply(local)
    return placed


def _candidate_pairs(bounds):
    """Sweep along the axis covering the most typical box widths.
    Preserve document order, even when the sweep visits the second part first.
    """
    ids = list(bounds)
    if len(ids) < 2:
        return []
    boxes = [((b.XMin, b.YMin, b.ZMin), (b.XMax, b.YMax, b.ZMax)) for b in bounds.values()]
    def spread(d):
        span = max(hi[d] for _, hi in boxes) - min(lo[d] for lo, _ in boxes)
        return span / max(_EPS, sum(hi[d] - lo[d] for lo, hi in boxes))
    axis = max(range(3), key=spread)
    # Test the next widest coordinate before spending work on the third.
    d, e = sorted((d for d in range(3) if d != axis), key=spread, reverse=True)
    active, pairs = [], []
    for i in sorted(range(len(ids)), key=lambda j: boxes[j][0][axis]):
        low, high = boxes[i]
        active = [j for j in active if boxes[j][1][axis] - low[axis] > _EPS]
        for j in active:
            lo, hi = boxes[j]
            if (hi[d]-low[d] <= _EPS or high[d]-lo[d] <= _EPS
                    or hi[e]-low[e] <= _EPS or high[e]-lo[e] <= _EPS):
                continue
            if all(min(high[k], hi[k]) - max(low[k], lo[k]) > _EPS for k in range(3)):
                pairs.append((min(i, j), max(i, j)))
                if len(pairs) > MAX_CLASH_CANDIDATES:
                    # Never silently treat untested components as clash-free.
                    raise ValueError("Çakışma denetiminde çok fazla olası kesişim var. "
                                     "Üst üste eklenen bileşenleri veya dizi aralığını kontrol edin.")
        active.append(i)
    return [(ids[i], ids[j]) for i, j in sorted(pairs)]


def _intersection42(first, second):
    common = first.common(second)
    if common.isNull() or not common.isValid():
        raise ValueError("Montajda çakışma denetimi tamamlanamadı.")
    return sum(s.Volume for s in common.Solids)


def _clashes(shapes):
    """Only a shared solid volume is a clash."""
    bounds = {key: s.BoundBox for key, s in shapes.items()}
    clashes = []
    for first, second in _candidate_pairs(bounds):
        volume = _intersection42(shapes[first], shapes[second])
        if volume > _EPS:
            clashes.append([first, second, volume])
    return clashes


def _guard(rows, clashes, fraction=1):
    if not clashes:
        return
    names = {c["id"]: c["name"] for c in rows}
    a, b, volume = clashes[0]
    raise ValueError(f"Hareket reddedildi. %{fraction*100:.1f} konumunda "
                     f"{names[a]} ve {names[b]} arasında {volume:.3f} mm³ çakışma var.")


def _check_motion(rows, shapes, start):
    from sweep42 import check
    check(rows, shapes, start)


def _playback(params, shapes, current):
    """Solve intermediate mates, then send rigid transforms instead of 61 meshes."""
    source, target = ({r["id"]: r for r in params["poseBook"][n]["rows"]}
                      for n in params["motionPreview"])
    if set(source) != set(shapes) or set(target) != set(shapes):
        raise ValueError("Bileşenler değişmiş. Konumları yeniden kaydedin.")
    # Older poses may predate the grouping. Do not preview a fragmented unit.
    for group in params.get("groups", []):
        if group["rigid"]:
            for pose in (source, target):
                _rigid_tree(group, pose)
            for key in group["members"]:
                if key == group["anchor"]:
                    continue
                a, b = source[key], target[key]
                if a["mate"] != b["mate"] or (a["mate"]["mode"] in ("top","bottom","coaxial")
                        and a["rotation"][2] != b["rotation"][2]):
                    raise ValueError("Bir alt montajın iç hareketi için esnek modu seçin.")
    inputs = {"u", "v", "angle", "offset", "spin", "travel"}
    for key in source:
        def constant(row):
            return {k: v for k, v in (row["mate"] or {}).items() if k not in inputs}
        if constant(source[key]) != constant(target[key]):
            raise ValueError("Animasyonda ilişki türü ve referanslar aynı kalmalı.")
    bounds = {key: s.optimalBoundingBox(False, False) for key, s in shapes.items()}
    inverse = {key: place.inverse() for key, place in current.items()}
    frames = []
    for i in range(61):
        t = i/60
        rows = []
        for key, a in source.items():
            b = target[key]
            trial = a.copy()
            for attr in ("position", "rotation"):
                trial[attr] = [x+(y-x)*t for x, y in zip(a[attr], b[attr])]
            if a["mate"]:
                mate = trial["mate"] = a["mate"].copy()
                for field in inputs.intersection(mate):
                    mate[field] += (b["mate"][field]-mate[field])*t
            rows.append(trial)
        poses = _placements(rows, shapes, bounds=bounds)
        frames.append([poses[k].multiply(inverse[k]).toMatrix().A[:12] for k in shapes])
    return frames


def _mesh(items, placements, clashes, cylinders, drives, tolerance=.035):
    result = dict(vertices=[], faces=[], edges=[], edgeRefs=[], edgeLengths42=[], components=[], volume=0., area=0.,
                  clashes=clashes, planes=[], facePlanes=[], faceSources=[], cylinders=cylinders)
    for key, item in items.items():
        mesh = planes.attach(item, cad.mesh(item,tolerance),tolerance)
        if len(result["faces"]) + len(mesh["faces"]) > MAX_ASSEMBLY_TRIANGLES:
            raise ValueError("Montajın görüntü ağı çok yoğun. Karmaşık parçaları sadeleştirin.")
        result.setdefault("rotationAxes", []).extend(
            dict(axis, component=key) for axis in mesh["rotationAxes"])
        placement = placements[key]
        # Give each selectable face a unique viewport id. Store the original
        # component-local index and normal for the persistent relation.
        local = placement.Rotation.inverted()
        tags = {0: 0}
        for plane in mesh["planes"]:
            number = plane["id"]
            tags[number] = len(result["planes"]) + 1
            normal = list(local.multVec(App.Vector(*plane["normal"])))
            result["planes"].append(dict(plane, id=tags[number], face=number,
                                         component=key, localNormal=normal,
                                         localCenter=list(placement.inverse().multVec(_V(*plane["origin"])))))
        result["facePlanes"].extend(tags[tag] for tag in mesh["facePlanes"])
        result["faceSources"].extend(mesh["faceSources"])
        start = len(result["vertices"])
        result["components"].append(dict(
            id=key, faceStart=len(result["faces"]), faceCount=len(mesh["faces"]),
            edgeStart=len(result["edges"]), edgeCount=len(mesh["edges"]),
            position=list(placement.Base), drive=drives[key],
            rotation=list(reversed(placement.Rotation.getYawPitchRoll()))))
        result["vertices"].extend(mesh["vertices"])
        result["faces"].extend([[start + idx for idx in face] for face in mesh["faces"]])
        result["edges"].extend(mesh["edges"])
        # The renderer skips vertical cylindrical seams in world coordinates.
        # Persist edge signatures in part coordinates, independently of pose.
        import finishes
        world = item.Shape
        relative = item.Shape.copy()
        relative.Placement = placement.inverse().multiply(relative.Placement)
        local_edges = relative.Edges
        for index, edge in enumerate(world.Edges):
            if edge.Length < 1e-8: continue
            if (isinstance(edge.Curve, Part.Line) and edge.BoundBox.ZLength > cad._EPS
                    and len(world.ancestorsOfType(edge, Part.Face)) < 2):
                continue
            result["edgeRefs"].append([key, index+1, finishes._key(local_edges[index])])
            result["edgeLengths42"].append(local_edges[index].Length)
        if len(result["edgeRefs"])!=len(result["edges"]):
            raise ValueError("Montaj kenarlarını yeniden eşleştirin.")
        result["area"] += mesh["area"]
        result["volume"] += mesh["volume"]
    return result


def _instance_shapes(rows, build_part):
    """One build of each identical part per request. Each mutable placement
    and guide set belongs only to its instance. No cache survives a revision.
    """
    shapes, guides, cache = {}, {}, {}
    faces = 0
    for row in rows:
        key, model = row["id"], row["model"]
        fingerprint = json.dumps(model, ensure_ascii=False, separators=(",", ":"))
        if fingerprint not in cache:
            guide = {}
            source = _copy_solid(model, build_part, guide)
            cache[fingerprint] = source, guide, len(source.Faces)
            shapes[key], guides[key] = source, guide
            faces += cache[fingerprint][2]
        else:
            source, guide, count = cache[fingerprint]
            shapes[key], guides[key] = source.copy(), copy.deepcopy(guide)
            faces += count
        if faces > MAX_BREP_FACES:
            raise ValueError("Montajın yüz sayısı çok yüksek. Karmaşık bileşenleri sadeleştirin.")
    return shapes, guides


def _cylinder_end_faces(faces):
    """Topologically adjacent plane IDs. Require shared edges, never just
    matching elevations, so nearby shoulders cannot be mistaken for an end."""
    if not any(isinstance(face.Surface, Part.Cylinder) for face in faces):
        return {}
    edges = {}
    for i, face in enumerate(faces, 1):
        if isinstance(face.Surface, Part.Plane):
            for edge in face.Edges:
                edges.setdefault(edge.hashCode(), []).append((i, edge))
    return {i: sorted({number for edge in face.Edges
                       for number, other in edges.get(edge.hashCode(), ())
                       if edge.isSame(other)})
            for i, face in enumerate(faces, 1) if isinstance(face.Surface, Part.Cylinder)}


def _cylinders42(shapes, placements):
    cylinders = []
    for key, shape in shapes.items():
        faces = shape.Faces
        ends = _cylinder_end_faces(faces)
        for number, face in enumerate(faces, 1):
            data = _cylinder_frame(face)
            if data:
                local, radius = data
                world = placements[key].multiply(local)
                # Partial fillets and slots are mate references but not bores.
                u0, u1, v0, v1 = face.ParameterRange
                mid = ((u0+u1)/2, (v0+v1)/2)
                radial = face.valueAt(*mid)-local.Base
                internal = face.normalAt(*mid).dot(radial) < 0
                cylinders.append(dict(component=key, face=number, radius=radius, endFaces=ends[number],
                                      closed=abs(u1-u0-2*math.pi)<1.e-6, half=abs(u1-u0-math.pi)<1e-6,
                                      internal=internal, length=abs(v1-v0),
                                      center=list(world.Base), axis=list(world.Rotation.multVec(planes.Z)),
                                      localCenter=list(local.Base), localAxis=list(local.Rotation.multVec(planes.Z))))
    return cylinders


def preview42(model, build_part, tolerance=.035):
    """Build an exact assembly preview from the server's validated model."""
    from instances42 import preview
    return preview(model, build_part, tolerance)


def build(model, build_part, tolerance=.035):
    """Return a live document, its linked compound, and a world-space mesh.

    The caller closes the returned document. Individual solids remain visible
    and independently movable in FCStd. Mates are solved by Eksen on rebuild.
    """
    params = validate(model, lambda child: child)
    rows = params["components"]
    shapes, guides = _instance_shapes(rows, build_part)
    if params.get("collisionGuard"):
        _check_motion(rows, shapes, params.get("motionStart"))
    drives = {}
    repairs={}
    placements = _placements(rows, shapes, drives, repairs=repairs)
    frames = _playback(params, shapes, placements) if "motionPreview" in params else None
    cylinders = _cylinders42(shapes, placements)
    doc = App.newDocument("EksenAssembly")
    try:
        items = {}
        for row in rows:
            key = row["id"]
            shape = shapes[key]
            # Primitives may already be translated relative to the part origin.
            shape.Placement = placements[key].multiply(shape.Placement)
            item = doc.addObject("Part::Feature", "Component")
            item.Label = row["name"]
            item.Shape = shape
            item.addProperty("App::PropertyString", "ComponentId", "Eksen")
            item.ComponentId = key
            items[key] = item
        for group in params.get("groups", []):
            folder = doc.addObject("App::DocumentObjectGroup", "SubAssembly")
            folder.Label = group["name"]
            folder.addProperty("App::PropertyBool", "Rigid", "Eksen")
            folder.Rigid = group["rigid"]
            folder.Group = [items[key] for key in group["members"]]
        compound = doc.addObject("Part::Compound", "Assembly")
        compound.Label = "Montaj"
        compound.Links = list(items.values())
        doc.recompute()
        compound.Visibility = False
        for key, item in items.items():
            item.Visibility = key not in params.get("hiddenParts", [])
        if compound.Shape.isNull() or len(compound.Shape.Solids) != len(items):
            raise ValueError("Montaj katıları oluşturulamadı.")
        clashes = _clashes(shapes)
        if params.get("collisionGuard"):
            _guard(rows, clashes)
        mesh = _mesh(items, placements, clashes, cylinders, drives, tolerance)
        for component in mesh["components"]:
            component.update(guides[component["id"]])
        if repairs:mesh["mateRepairs"]=repairs
        if frames:
            mesh["motionFrames"] = frames
        return doc, compound, mesh
    except BaseException:
        App.closeDocument(doc.Name)
        raise
