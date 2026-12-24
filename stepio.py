"""Read self-contained STEP models and pack their world-space display meshes.

The scene owns real OCCT shapes. No document, proxies or external links are
created. Part.read determines all geometry and transformations. Optional STEP
product and style records provide labels and colours only.
"""
from collections import defaultdict
from dataclasses import dataclass
import io
import json
import math
import mmap
from pathlib import Path
import re
import shutil
import struct
import tempfile

import FreeCAD as App
import Part


MAX_TRIANGLES = 5_000_000
MAX_PARTS = 25_000
_SPOOL_BYTES = 8 * 1024 * 1024
_MESH_CACHE_ITEMS = 32_768


@dataclass
class Component:
    name: str
    group: str
    shape: object
    color: object = None


@dataclass
class Scene:
    shape: object
    parts: list


# Skip all Cartesian points, curves and other geometry when reading metadata.
# The STEP kernel remains the sole authority on shape interpretation.
_RECORD = re.compile(rb"#(\d{1,12})\s*=\s*("
    rb"PRODUCT|PRODUCT_DEFINITION|PRODUCT_DEFINITION_FORMATION(?:_WITH_SPECIFIED_SOURCE)?|"
    rb"NEXT_ASSEMBLY_USAGE_OCCURRENCE|PRODUCT_DEFINITION_SHAPE|SHAPE_DEFINITION_REPRESENTATION|"
    rb"(?:ADVANCED_BREP_|MANIFOLD_SURFACE_|FACETED_BREP_)?SHAPE_REPRESENTATION|"
    rb"MANIFOLD_SOLID_BREP|BREP_WITH_VOIDS|FACETED_BREP|SHELL_BASED_SURFACE_MODEL|"
    rb"CLOSED_SHELL|OPEN_SHELL|STYLED_ITEM|OVER_RIDING_STYLED_ITEM|"
    rb"PRESENTATION_STYLE_ASSIGNMENT|SURFACE_STYLE_USAGE|SURFACE_SIDE_STYLE|"
    rb"SURFACE_STYLE_FILL_AREA|SURFACE_STYLE_RENDERING|FILL_AREA_STYLE|"
    rb"FILL_AREA_STYLE_COLOUR|COLOUR_RGB)\s*\(", re.I)
_QUOTED = re.compile(rb"'((?:[^']|'')*)'")
_REF = re.compile(rb"#(\d{1,12})")
_UNICODE = re.compile(r"\\X([24])\\([a-fA-F0-9]+)\\X0\\")
_BODIES = {b"MANIFOLD_SOLID_BREP", b"BREP_WITH_VOIDS", b"FACETED_BREP", b"SHELL_BASED_SURFACE_MODEL"}
_EXTERNAL = re.compile(rb"\b(?:DOCUMENT_FILE|EXTERNAL_SOURCE|APPLIED_DOCUMENT_REFERENCE|"
                       rb"EXTERNALLY_DEFINED_REPRESENTATION)\b\s*(?:\(|/\*)|"
                       rb"\bREFERENCE\b\s*(?:;|/\*)", re.I)
_REFERENCE_TAG = re.compile(rb"DOCUMENT_FILE|EXTERNAL|APPLIED_DOCUMENT_REFERENCE|REFERENCE")


def _check_file(data):
    if not re.match(rb"(?:\xef\xbb\xbf)?\s*ISO-10303-21\s*;", data[:512], re.I):
        raise ValueError("Dosya STEP biçiminde değil.")
    if b"END-ISO-10303-21" not in data[-65536:].upper():
        raise ValueError("STEP dosyası eksik. Dosyayı yeniden dışa aktarın.")
    # Inspect candidate tags in bounded blocks but match against the mapping.
    # References and even long whitespace runs can straddle a block boundary.
    step = 4*1024*1024
    for start in range(0, len(data), step):
        block = data[start:start+step+32].upper()
        if b"DOCUMENT_FILE" in block or b"EXTERNAL" in block or b"REFERENCE" in block:
            for tag in _REFERENCE_TAG.finditer(block):
                if _EXTERNAL.match(data, start + tag.start()):
                    raise ValueError("STEP harici dosya içeriyor. Montajı tüm parçalarla tek dosyada kaydedin.")


def _text(raw):
    raw = raw.replace(b"''", b"'")
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError:
        text = raw.decode("cp1254", "replace")
    def expand(m):
        enc = "utf-16-be" if m[1] == "2" else "utf-32-be"
        return bytes.fromhex(m[2]).decode(enc, "replace") if len(m[2]) % 2 == 0 else ""
    text = _UNICODE.sub(expand, text)
    text = re.sub(r"\\X\\([a-fA-F0-9]{2})", lambda m: chr(int(m[1], 16)), text)
    text = " ".join(text.split())[:150]
    if text.upper().startswith("OPEN CASCADE STEP TRANSLATOR") or text.upper() in ("NONE", "UNNAMED"):
        return ""
    return "".join(c for c in text if c.isprintable())


def _metadata(data, count):
    """Best-effort AP203/AP214 product tree, matched by occurrence order."""
    names, links, bodies, styles, rgb = {}, {}, {}, {}, {}
    occurrences, definitions, placements, uses = defaultdict(list), {}, {}, []
    roots, children = [], set()
    for i, match in enumerate(_RECORD.finditer(data)):
        if i >= 250_000:
            return []
        key, kind = int(match[1]), match[2].upper()
        start = match.end()
        # A STEP product name can itself contain a semicolon.
        field, quotes = start, 0
        while True:
            end = data.find(b";", field, start+262144)
            if end < 0:
                break
            quotes += data[field:end].count(b"'")
            if quotes % 2 == 0:
                break
            field = end+1
        if end < 0:
            continue
        args = data[start:end].rstrip().rstrip(b")")
        quoted = _QUOTED.findall(args)
        refs = [int(x) for x in _REF.findall(_QUOTED.sub(b"", args) if quoted else args)]
        if kind == b"COLOUR_RGB":
            try:
                vals = [float(x) for x in args.rsplit(b",", 3)[1:]]
                if len(vals) == 3 and all(0 <= x <= 1 for x in vals):
                    rgb[key] = [round(v*255) for v in vals]
            except ValueError:
                pass
        elif kind.endswith(b"STYLED_ITEM") and len(refs) >= 2:
            styles[refs[-1]] = refs[:-1]
        elif kind == b"PRODUCT":
            names[key] = next((s for s in map(_text, quoted[:2][::-1]) if s), "")
        elif kind == b"PRODUCT_DEFINITION" and refs:
            roots.append(key)
            definitions[key] = refs[0]
        elif kind == b"NEXT_ASSEMBLY_USAGE_OCCURRENCE" and len(refs) >= 2:
            label = _text(quoted[1]) if len(quoted) >= 2 else ""
            if not label and quoted:
                label = _text(quoted[0])
            occurrences[refs[0]].append((refs[1], "" if label.isdecimal() else label))
            children.add(refs[1])
        elif kind == b"PRODUCT_DEFINITION_SHAPE" and refs:
            placements[key] = refs[0]
        elif kind == b"SHAPE_DEFINITION_REPRESENTATION" and len(refs) >= 2:
            uses.append((refs[0], refs[1]))
        else:
            links[key] = refs
            if kind in _BODIES:
                bodies[key] = _text(quoted[0]) if quoted else ""

    products = {}
    for pd, formation in definitions.items():
        refs = links.get(formation)
        products[pd] = names.get(refs[0], "") if refs else ""
    items = defaultdict(list)
    for placement, rep in uses:
        items[placements.get(placement)].extend(k for k in links.get(rep, ()) if k in bodies)

    def colour(body):
        # Most files assign styles to solids, some instead style each face.
        targets = styles.get(body)
        if not targets:
            for shell in links.get(body, ()):
                targets = styles.get(shell) or next((styles[f] for f in links.get(shell, ()) if f in styles), None)
                if targets:
                    break
        stack = list(targets or ())
        seen = set()
        while stack and len(seen) < 64:
            k = stack.pop()
            if k in rgb:
                return rgb[k]
            if k not in seen:
                seen.add(k)
                stack.extend(links.get(k, ()))
        return None

    result = []
    stack = [(pd, (), "") for pd in reversed(roots) if pd not in children]
    budget = MAX_PARTS*4
    while stack and budget > 0 and len(result) <= count:
        pd, group, occurrence = stack.pop()
        budget -= 1
        title = occurrence or products.get(pd, "")
        if occurrences[pd]:
            if len(group) > 64 or len(stack)+len(occurrences[pd]) > budget:
                return []
            sub = group+(title,) if title else group
            stack.extend((child, sub, label) for child, label in reversed(occurrences[pd]))
        else:
            keys = items[pd] or [None]
            for index, body in enumerate(keys, 1):
                name = title or bodies.get(body, "")
                if len(keys) > 1:
                    name = bodies.get(body) or (f"{title} · {index}" if title else "")
                result.append((name, " / ".join(group)[-360:], colour(body)))
    if len(result) == count and not stack:
        return result
    if len(bodies) == count:
        return [(name, "", colour(k)) for k, name in bodies.items()]
    return []


def _leaves(shape):
    """childShapes cumulates nested placements, including repeated instances."""
    stack = [shape]
    while stack:
        item = stack.pop()
        kind = item.ShapeType
        if kind in ("Compound", "CompSolid"):
            stack.extend(reversed(item.childShapes(True, True)))
        elif kind in ("Solid", "Shell", "Face"):
            yield item


def load(path):
    """Read a self-contained STEP file and keep the placed B-reps in memory."""
    path = Path(path)
    if path.is_symlink() or not path.is_file() or path.suffix.lower() not in (".step", ".stp"):
        raise ValueError("Bir STEP veya STP dosyası seçin.")
    if not path.stat().st_size:
        raise ValueError("STEP dosyası boş.")
    with path.open("rb") as stream, mmap.mmap(stream.fileno(), 0, access=mmap.ACCESS_READ) as data:
        _check_file(data)
        try:
            root = Part.read(str(path))
            if root.isNull():
                raise ValueError()
            leaves = []
            for item in _leaves(root):
                if len(leaves) >= MAX_PARTS:
                    raise OverflowError()
                leaves.append(item)
        except OverflowError:
            raise ValueError(f"Montaj {MAX_PARTS} parça sınırını aşıyor.") from None
        except Exception as err:
            raise ValueError("FreeCAD STEP dosyasını okuyamadı.") from err
        if not leaves:
            raise ValueError("STEP dosyasında gösterilebilir katı veya yüzey yok.")
        info = _metadata(data, len(leaves))
    rows = []
    for i, item in enumerate(leaves):
        name, group, color = info[i] if info else ("", "", None)
        if not name:
            name = path.stem[:150] if len(leaves) == 1 else f"Parça {i+1}"
        rows.append(Component(name, group, item, color))
    return Scene(root, rows)


def _mesh(shape, linear, angular, remaining):
    try:
        import MeshPart
        surface = MeshPart.meshFromShape(Shape=shape, LinearDeflection=linear,
                                         AngularDeflection=angular, Relative=False)
        if surface.CountFacets > remaining:
            raise _TooManyTriangles()
        if surface.CountFacets:
            return surface.Topology
    except _TooManyTriangles:
        raise
    except Exception:
        # MeshPart is optional in some distributions of FreeCAD.
        pass
    return shape.tessellate(linear)


class _TooManyTriangles(Exception):
    pass


class _InstanceMeshes:
    """Cache local meshes only for actual OCCT partners, never by name or size."""
    def __init__(self, linear, angular):
        self.linear, self.angular = linear, angular
        self.recent = []
        self.items = 0

    def get(self, shape, remaining):
        for i, (other, points, faces, volume) in enumerate(self.recent):
            if other.isPartner(shape) and other.Orientation == shape.Orientation:
                self.recent.insert(0, self.recent.pop(i))
                return points, faces, volume
        # This is a separate TopoDS handle. Never move the selectable B-rep.
        local = Part.Shape(shape)
        local.Placement = App.Placement()
        points, faces = _mesh(local, self.linear, self.angular, remaining)
        volume = abs(shape.Volume) if shape.ShapeType == "Solid" else 0.0
        count = len(points) + len(faces)
        if count <= _MESH_CACHE_ITEMS:
            while len(self.recent) >= 64 or self.items + count > _MESH_CACHE_ITEMS:
                _, old_points, old_faces, _ = self.recent.pop()
                self.items -= len(old_points) + len(old_faces)
            self.recent.insert(0, (shape, points, faces, volume))
            self.items += count
        return points, faces, volume


def _write_geometry(scene, linear, angular, stream):
    low, high = [math.inf]*3, [-math.inf]*3
    meshes = _InstanceMeshes(linear, angular)
    data = bytearray()
    put = data.extend
    xyz = struct.Struct("<fff").pack
    rows = []
    triangles = 0
    for i, item in enumerate(scene.parts):
        shape = item.shape
        points, faces, volume = meshes.get(shape, MAX_TRIANGLES-triangles)
        if not faces:
            raise ValueError(f"{item.name} için yüzey ağı oluşturulamadı.")
        if triangles+len(faces) > MAX_TRIANGLES:
            raise _TooManyTriangles()
        box = shape.optimalBoundingBox(False, False)
        mins = [box.XMin, box.YMin, box.ZMin]
        maxs = [box.XMax, box.YMax, box.ZMax]
        for k in range(3):
            low[k] = min(low[k], mins[k])
            high[k] = max(high[k], maxs[k])
        rows.append(dict(id=i, name=item.name, group=item.group, color=item.color,
                         start=triangles*3, count=len(faces)*3,
                         bounds=[mins, maxs], volume=volume, solid=shape.ShapeType == "Solid"))
        placement = shape.Placement
        world = points if placement.isIdentity() else map(placement.multVec, points)
        packed = [xyz(v.x, v.y, v.z) for v in world]
        for a, b, c in faces:
            put(packed[a])
            put(packed[b])
            put(packed[c])
            if len(data) >= 1024*1024:
                stream.write(data)
                data.clear()
        triangles += len(faces)
        del packed, points, faces, world
    stream.write(data)
    return dict(bounds=[low, high], parts=rows, triangles=triangles)


def _pack(scene, linear, angular):
    # Keep only one complete large ES03 payload in process memory. Failed
    # tessellation attempts release their temporary backing file immediately.
    with tempfile.SpooledTemporaryFile(max_size=_SPOOL_BYTES) as stream:
        meta = _write_geometry(scene, linear, angular, stream)
        head = json.dumps(meta, ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode("utf8")
        head += b" " * (-len(head) % 4)
        out = io.BytesIO()
        out.write(b"ES03" + struct.pack("<I", len(head)))
        out.write(head)
        stream.seek(0)
        shutil.copyfileobj(stream, out, length=1024*1024)
        return out.getvalue()


def pack(scene):
    """ES03: padded UTF-8 JSON followed by a little-endian float32 triangle soup."""
    if not scene.parts:
        raise ValueError("Gösterilecek parça bulunamadı.")
    for linear, angular in ((.18, .32), (.6, .56), (1.5, .85)):
        try:
            return _pack(scene, linear, angular)
        except _TooManyTriangles:
            continue
        except ValueError:
            raise
        except Exception as err:
            raise ValueError("STEP yüzey ağı oluşturulamadı.") from err
    raise ValueError("Önizleme 5 milyon üçgen sınırını aşıyor. Montajı alt gruplara ayırın.")
