"""Resolve explicit sketch dependencies before validating the solid feature tree."""
import math


_XY = dict(id=0, origin=[0., 0., 0.], normal=[0., 0., 1.], u=[1., 0., 0.], v=[0., 1., 0.])
_GEOMETRY = frozenset(("profile", "innerProfiles", "plane", "z", "guides", "blocks", "relations", "open"))


def linked_source(raw, drafts):
    """Legacy sourceDraft alone is provenance, never a live link."""
    if not isinstance(raw, dict):
        return None
    enabled = raw.get("linkedDraft", False)
    if type(enabled) is not bool:
        raise ValueError("Eskiz bağlantısı geçersiz.")
    if not enabled:
        return None
    key = raw.get("sourceDraft")
    row = drafts.get(key) if isinstance(key, str) else None
    if not row:
        raise ValueError("Bağlı eskiz bulunamadı. Önce unsurun eskiz bağlantısını kaldırın.")
    return row


def _line(source, spec, old):
    if (not isinstance(source, dict) or set(source) != {"kind", "index"}
            or source["kind"] not in ("edge", "guide")
            or type(source["index"]) is not int or source["index"] < 0):
        raise ValueError("Dönüş ekseni bağlantısı geçersiz.")
    index = source["index"]
    error = "Dönüş ekseni değişti. Geçerli bir yardımcı çizgi veya düz kenar seçin."
    if source["kind"] == "guide":
        items = spec.get("guides", [])
        if (index >= len(items) or len(items[index]["points"]) != 2 or
                "guides" in old and (not isinstance(old["guides"], list) or len(old["guides"]) != len(items))):
            raise ValueError(error)
        return items[index]["points"]
    profile = spec["profile"]
    points = profile.get("points", [])
    prior = old.get("profile", {})
    prior_pts = prior.get("points") if isinstance(prior, dict) else None
    if (profile["type"] != "polygon" or index >= len(points) - int(bool(spec.get("open"))) or
            profile.get("bulges") and profile["bulges"][index] or
            prior_pts is not None and (not isinstance(prior_pts, list) or len(prior_pts) != len(points))):
        raise ValueError(error)
    return [points[index], points[(index+1) % len(points)]]


def feature(raw, row):
    """Replace a cached contour, including optional fields that may have disappeared."""
    if raw.get("kind") not in ("extrude", "revolve") or "pathDraft" in raw:
        raise ValueError("Bu unsur için eskiz bağlantısı kullanılamaz.")
    spec = row["spec"]
    if ("profile" in raw and bool(raw.get("open")) != bool(spec.get("open"))):
        raise ValueError("Bağlı unsur için eskizin açık veya kapalı olma durumu korunmalı.")
    if "regions" in raw:
        prior = raw.get("innerProfiles", [])
        if not isinstance(prior, list) or len(prior) != len(spec.get("innerProfiles", [])):
            raise ValueError("Bağlı bölge sayısı değişti. Ekstrüzyon bölgelerini yeniden seçin.")
    out = {k: v for k, v in raw.items() if k not in _GEOMETRY}
    out.update(spec)
    if raw["kind"] == "revolve":
        # A standalone draft defaults to XY, whereas legacy revolves default to XZ.
        out.setdefault("plane", _XY)
    if "axisSource" in raw:
        if raw["kind"] != "revolve" or raw.get("axis") != "line":
            raise ValueError("Bağlı eksen yalnız çizgi etrafında döndürmede kullanılabilir.")
        out["axisPoints"] = _line(raw["axisSource"], spec, raw)
    return out


def flat_sheet(raw, row):
    """Refresh the exact profile and frame of a freeform flat sheet."""
    spec = row["spec"]
    if "outline" not in raw:
        # A folded or bend-ready rectangular sheet has its own panel parameters.
        # The editor rebuilds its dimensions, local cut coordinates and corners.
        return raw
    if spec.get("open"):
        raise ValueError("Serbest konturlu sac için kapalı bir eskiz seçin.")
    plane = spec.get("plane", _XY)
    frame = {k: plane[k] for k in ("normal", "u", "v")}
    frame.update(id=0, origin=[x+n*spec["z"] for x, n in zip(plane["origin"], plane["normal"])])
    outline = {k: spec[k] for k in ("profile", "innerProfiles") if k in spec}
    return dict(raw, sketchFrame=frame, outline=outline)


def _caps(base):
    if (not base or base["kind"] != "extrude" or "start" in base or
            base.get("end", "blind") not in ("blind", "mid", "two")):
        return None
    plane = base.get("plane", _XY)
    n = plane["normal"]
    axis = [a/math.hypot(*n) for a in n]
    distance = sum(a*b for a, b in zip(axis, plane["origin"])) + base["z"]
    forward = abs(base["length"])
    reverse = base.get("reverseLength", 0.)
    if base.get("end") == "mid":
        forward = reverse = forward / 2
    if base["length"] > 0:
        forward, reverse = reverse, forward
    return axis, {"positive": distance + forward, "negative": distance - reverse}


def resolve_caps(base, raw_drafts, drafts, operations):
    """Follow plain extrusion caps by signed offset, independent of OCCT face indices.

    An in-plane origin stays fixed even if another feature moves the face centroid.
    Only capture a real face for a new linked document or a linked consumer.
    Legacy free sketches and id=0 reference planes retain their saved locations.
    """
    caps = _caps(base)
    linked = {s["sourceDraft"] for s in operations if isinstance(s, dict)
              and s.get("linkedDraft") is True and isinstance(s.get("sourceDraft"), str)}
    for raw, row in zip(raw_drafts, drafts):
        plane = row["spec"].get("plane")
        if not plane:
            continue
        stored = raw["spec"]["plane"]
        captured = "baseFace" in stored
        error = row["name"] + " · Bağlı ekstrüzyon yüzü değişti. Eskiz düzlemini yeniden seçin."
        if captured and (not caps or "stockFace" in plane or not plane["id"]):
            raise ValueError(error)
        if not caps or "stockFace" in plane or not plane["id"]:
            continue
        if not captured and not (base.get("linkedDraft") or row["id"] in linked):
            continue
        if base.get("sourceDraft") == row["id"]:
            if captured:
                raise ValueError("Ana gövde kendi yüzündeki eskize bağlanamaz.")
            continue
        axis, ends = caps
        align = sum(a*b for a, b in zip(axis, plane["normal"]))
        side = "positive" if align > 0 else "negative"
        parallel = abs(abs(align) - 1.) < 1.e-7
        drift = ends[side] - sum(a*b for a, b in zip(axis, plane["origin"]))
        if captured:
            if not parallel or side != stored["baseFace"]:
                raise ValueError(error)
        elif not parallel or abs(drift) > 1.e-6:
            continue
        plane["baseFace"] = side
        if abs(drift) > 1.e-10:
            origin = [x+drift*n for x, n in zip(plane["origin"], axis)]
            if any(abs(x) > 1.e9 for x in origin):
                raise ValueError(error)
            plane["origin"] = origin
