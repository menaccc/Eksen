"""STL import. A dense mesh goes straight to the full-resolution GPU reader."""
import io
import json
import math
import re
import struct

import exchange
import stepio

# Standard upload size already bounds the number of triangles. Conversion is
# optional and has separate budgets to keep the CAD kernel responsive.
_AUTO = 30_000
_CONVERT = 500_000
_HEADER = 1024  # reserved space for the small ES03 header and metadata
_CHUNK = 16384
_XYZ = struct.Struct('<3f')
_FACE = struct.Struct('<9f')
_N = rb'([+\-.eE0-9]{1,64})'
_VEC = _N + rb'\s+' + _N + rb'\s+' + _N
_FACET = re.compile(rb'facet\s+normal\s+' + _VEC + rb'\s+outer\s+loop' +
                    (rb'\s+vertex\s+' + _VEC)*3 + rb'\s+endloop\s+endfacet\b', re.I)
_SOLID = re.compile(rb'solid\b[^\r\n\x00]{0,1024}?(?=[\n\r]|\bfacet\b|$)', re.I)
_END = re.compile(rb'endsolid\b[^\r\n\x00]{0,1024}(?=[\n\r]|$)', re.I)
_SPACE = re.compile(rb'\s*')


def _ascii_blocks(raw):
    # Never split, lowercase or decode an entire 128 MiB text file.
    index = _SPACE.match(raw, 3 if raw.startswith(b'\xef\xbb\xbf') else 0).end()
    block = bytearray()
    while index < len(raw):
        start = _SOLID.match(raw, index)
        if not start:
            raise ValueError('STL başlığı okunamadı.')
        index = _SPACE.match(raw, start.end()).end()
        while True:
            face = _FACET.match(raw, index)
            if not face:
                break
            try:
                x, y, z, *vertices = map(float, face.groups())
                if not all(map(math.isfinite, (x, y, z))):
                    raise ValueError
                block.extend(_FACE.pack(*vertices))
            except (ValueError, OverflowError):
                raise ValueError('STL koordinatları geçersiz.') from None
            if len(block) >= _CHUNK * _FACE.size:
                yield block
                block = bytearray()
            index = _SPACE.match(raw, face.end()).end()
        end = _END.match(raw, index)
        if not end:
            raise ValueError('STL yüzeyi eksik. Üçgenlerin köşe noktalarını ve dosya sonunu kontrol edin.')
        index = _SPACE.match(raw, end.end()).end()
    if block:
        yield block


def _reference(raw):
    if not isinstance(raw, bytes) or not 0 < len(raw) <= exchange.MAX_BINARY:
        raise ValueError('STL dosyası boş veya 128 MB sınırını aşıyor.')
    # Binary files can start with "solid". Count and stride take priority.
    binary = len(raw) >= 84 and len(raw) == 84 + struct.unpack_from('<I', raw, 80)[0]*50
    if binary:
        view = memoryview(raw)
        blocks = (view[i:i+50*_CHUNK] for i in range(84, len(raw), 50*_CHUNK))
    else:
        blocks = _ascii_blocks(raw)
    try:
        import numpy as np
    except ImportError:
        np = None
    low, high = [math.inf]*3, [-math.inf]*3
    out = io.BytesIO()
    out.seek(_HEADER)
    for block in blocks:
        if np is not None:
            # Discard STL normals and attribute bytes, never vertices or triangles.
            if binary:
                pts = np.ndarray((len(block)//50, 3, 3), '<f4', block, 12, (50, 12, 4))
            else:
                pts = np.frombuffer(block, '<f4')
            pts = pts.reshape(-1, 3)
            if not np.isfinite(pts).all():
                raise ValueError('STL koordinatları geçersiz.')
            low = list(map(min, low, pts.min(axis=0).tolist()))
            high = list(map(max, high, pts.max(axis=0).tolist()))
            out.write(pts)
        else:
            # Portable path for distributions of FreeCAD without NumPy.
            if binary:
                block = b''.join(block[i+12:i+48] for i in range(0, len(block), 50))
            for vertex in _XYZ.iter_unpack(block):
                for i, v in enumerate(vertex):
                    if not math.isfinite(v):
                        raise ValueError('STL koordinatları geçersiz.')
                    if v < low[i]:
                        low[i] = v
                    if v > high[i]:
                        high[i] = v
            out.write(block)
    count = (out.tell()-_HEADER) // _FACE.size
    if not count or low == high:
        raise ValueError('STL dosyasında gösterilebilir yüzey yok.')
    bounds = [low, high]
    part = dict(id=0, name='STL ağı', group='', color=None, start=0,
                count=3*count, bounds=bounds, volume=0)
    meta = dict(source='stl', format='stl', reference=True, bounds=bounds,
                canConvert=np is not None and _AUTO < count <= _CONVERT,
                parts=[part], triangles=count)
    head = json.dumps(meta, ensure_ascii=False, allow_nan=False, separators=(',', ':')).encode('utf8')
    if len(head) > _HEADER-8:
        raise ValueError('STL bilgi alanı boyutu geçersiz.')
    out.seek(0)
    out.write(struct.pack('<4sI', b'ES03', _HEADER-8))
    out.write(head.ljust(_HEADER-8, b' '))
    return count, out.getvalue()


def _small(vertices):
    """Traditional conversion for modest meshes only."""
    import Mesh
    import Part
    mesh = Mesh.Mesh(list(_XYZ.iter_unpack(vertices)))
    if mesh.CountFacets != len(vertices)//_FACE.size or not mesh.isSolid():
        raise ValueError('Katı için kapalı, tutarlı bir ağ gerekiyor.')
    shape = Part.Shape()
    shape.makeShapeFromMesh(mesh.Topology, .00001)
    shells = shape.Shells
    if len(shells) != 1 or not shells[0].isClosed() or len(shells[0].Faces) != len(shape.Faces):
        raise ValueError('Katı için tek bir kapalı kabuk gerekiyor.')
    return Part.makeSolid(shells[0]).removeSplitter()


_TOO_COMPLEX = 'Bu ağda çok fazla bağımsız yüz veya kenar var. Katı için STEP kullanabilir veya ağı incelemeye devam edebilirsin.'
_NOT_CLOSED = 'Katıya dönüştürmek için tutarlı yönlere sahip tek bir kapalı ağ gerekiyor.'
_INEXACT = 'Yüzleri birleştirirken geometri korunamadı. Kaynak ağ değişmedi.'


def _boundaries(np, triangles, group):
    """Cancel interior half-edges only when their adjacent planes agree."""
    xyz = triangles.reshape(-1, 3).astype('<f4')
    xyz[xyz == 0] = 0  # signed zero is the same vertex
    unique, ids = np.unique(xyz.view('V12'), return_inverse=True)
    points = unique.view('<f4').reshape(-1, 3).astype('f8')
    ids = ids.reshape(-1, 3).astype('uint64')
    a = ids.ravel()
    b = ids[:, [1, 2, 0]].ravel()
    keys = (np.minimum(a, b) << 32) | np.maximum(a, b)
    order = np.argsort(keys)
    i, j = order[::2], order[1::2]
    if (len(i) != len(j) or np.any(keys[i] != keys[j]) or
            np.any(keys[i[1:]] == keys[i[:-1]]) or np.any(a[i] != b[j])):
        raise ValueError(_NOT_CLOSED)
    keep = group[i//3] != group[j//3]
    if np.count_nonzero(keep) > 100_000:
        raise ValueError(_TOO_COMPLEX)
    i, j = i[keep], j[keep]
    paths = {}
    for left, right in ((i, j), (j, i)):
        for start, end, face, other in zip(a[left].tolist(), b[left].tolist(),
                                          group[left//3].tolist(), group[right//3].tolist()):
            edges = paths.setdefault(face, {})
            if start in edges:
                raise ValueError(_NOT_CLOSED)
            edges[start] = (end, other)
    return points, paths


def _loops(np, points, edges):
    while edges:
        start = cur = next(iter(edges))
        loop, adjacent = [], []
        while True:
            if cur not in edges:
                raise ValueError(_NOT_CLOSED)
            loop.append(cur)
            cur, side = edges.pop(cur)
            adjacent.append(side)
            if cur == start:
                break
        pts = points[loop]
        delta = np.roll(pts, -1, axis=0) - pts
        prev = np.roll(delta, 1, axis=0)
        # Merge only exactly collinear segments shared by the same two faces.
        keep = ((np.roll(adjacent, 1) != adjacent) | np.any(np.cross(prev, delta) != 0, axis=1)
                | ((prev*delta).sum(axis=1) <= 0))
        if keep.sum() < 3:
            raise ValueError(_NOT_CLOSED)
        yield pts[keep].tolist()


def _planar(vertices):
    """Rebuild planar patches without making an OCCT face per triangle."""
    import Part
    import FreeCAD as App
    try:
        import numpy as np
    except ImportError:
        raise ValueError('Sık ağları katıya dönüştürmek için FreeCAD NumPy bileşeni gerekiyor.') from None
    tris = np.frombuffer(vertices, '<f4').reshape(-1, 3, 3).astype('f8')
    normal = np.cross(tris[:, 1]-tris[:, 0], tris[:, 2]-tris[:, 0])
    twice_area = np.linalg.norm(normal, axis=1)
    if np.any(twice_area == 0):
        raise ValueError('Ağda alanı sıfır olan üçgenler var.')
    normal /= twice_area[:, None]
    origin = tris[0, 0]
    d = np.einsum('ij,ij->i', normal, tris[:, 0]-origin)
    area = twice_area.sum()/2
    volume = abs(np.dot(twice_area, d))/6
    # Candidate groups only. Verify every vertex against its original plane.
    planes = np.round(np.column_stack((normal, d)), decimals=10)
    planes[planes == 0] = 0
    _, first, group = np.unique(planes.view('V32'), return_index=True, return_inverse=True)
    if len(first) > exchange.MAX_EDGES*2//3:
        raise ValueError(_TOO_COMPLEX)
    group = group.ravel()
    for k in range(3):
        dist = np.einsum('ij,ij->i', normal[first][group], tris[:, k]-origin) - d[first][group]
        if np.any(np.abs(dist) > 1e-7):
            raise ValueError(_INEXACT)
    del planes, twice_area, d, dist
    points, paths = _boundaries(np, tris, group)
    if len(paths) != len(first):
        raise ValueError(_NOT_CLOSED)
    faces, total = [], 0
    for key, edges in paths.items():
        wires = []
        for loop in _loops(np, points, edges):
            total += len(loop)
            if total > exchange.MAX_EDGES*2:
                raise ValueError(_TOO_COMPLEX)
            wires.append(Part.makePolygon([App.Vector(*p) for p in loop+[loop[0]]]))
        patch = Part.makeFace(wires, 'Part::FaceMakerBullseye')
        direction = App.Vector(*normal[first[key]].tolist())
        if not patch.Faces:
            raise ValueError(_NOT_CLOSED)
        for face in patch.Faces:
            if face.normalAt(0, 0).dot(direction) < 0:
                face.reverse()
            faces.append(face)
    shell = Part.makeShell(faces)
    if shell.ShapeType != 'Shell' or not shell.isClosed() or len(shell.Faces) != len(faces):
        raise ValueError(_NOT_CLOSED)
    solid = Part.makeSolid(shell)
    if (not math.isclose(solid.Area, area, rel_tol=1e-8, abs_tol=1e-8)
            or not math.isclose(abs(solid.Volume), volume, rel_tol=1e-8, abs_tol=1e-8)):
        raise ValueError(_INEXACT)
    if solid.Volume < 0:
        solid.reverse()
    if not solid.isValid() or solid.check(True) is False:
        raise ValueError(_NOT_CLOSED)
    return solid


def load(raw, compute_mesh, force=False):
    count, packed = _reference(raw)
    if not force and count > _AUTO:
        return packed
    if count > _CONVERT:
        raise ValueError('Katıya dönüştürme için en fazla 500.000 üçgen kullan. Ağ görünümünde dosyanın tamamı korunur.')
    vertices = memoryview(packed)[_HEADER:]
    try:
        shape = _small(vertices) if count <= 2000 else _planar(vertices)
        if shape.Volume < 0:
            shape.reverse()
        scene = stepio.Scene(shape, [stepio.Component('Parça 1', '', shape)])
        model = exchange.as_model(scene)
        if not model:
            raise ValueError(_TOO_COMPLEX)
        model['exchange']['source'] = 'stl'
        result = compute_mesh(model)
        if len(result['mesh']['faces']) > exchange.MAX_TRIANGLES:
            raise ValueError(_TOO_COMPLEX)
        return result
    except Exception as exc:
        if force:
            if isinstance(exc, ValueError):
                raise
            raise ValueError('Ağ doğrulanmış bir katıya dönüştürülemedi. Kaynak ağ değişmedi.') from exc
        # Even non-manifold, open and multi-shell meshes remain fully inspectable.
        return packed
