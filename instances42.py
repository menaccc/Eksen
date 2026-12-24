"""Read-only assembly previews. Source solids are exact, tessellations are shared.

A preview is not a FreeCAD document. Native export, sections and technical drawings
still build the actual linked objects. No cached shape has its placement mutated.
"""
from collections import Counter, OrderedDict
import json
from types import SimpleNamespace

import assembly as A
from assembly import App


# Single main thread only, matching the FreeCAD request queue. This is a small
# revision cache for cloned solids; never keep references to open documents.
_CACHE = OrderedDict()
_MAX_KEYS = 24

# Plain rectangular stock has fixed complexity: 6 planes, 12 straight edges,
# 12 triangles. Keep these out of the general shape LRU. No imported shapes,
# equations, rounds, sketches, drives or cutter histories enter this pool.
_BOX_CACHE = OrderedDict()
_MAX_BOXES = 640


def _plain_box(model):
    return (model.keys() == {'stock','features'} and not model['features']
            and model['stock']['type']=='rect' and model['stock']['r']==0)


def _part(model, key, build_part, cacheable, box_slots):
    box = cacheable and len(key)<=512 and _plain_box(model)
    pool = _BOX_CACHE if box else _CACHE
    if cacheable and key in pool:
        pool.move_to_end(key)
        return pool[key]
    guide = {}
    solid = A._copy_solid(model, build_part, guide)
    result = SimpleNamespace(solid=solid, guide=guide, count=len(solid.Faces),
                             local=solid.optimalBoundingBox(False, False),
                             template=None, box=box)
    # Bound both BREP and descriptor sizes. Large imports are only shared
    # within the current request, never retained between edits.
    if box:
        # Admit a fixed prefix per request. On a larger repeated job, misses
        # after the prefix cannot evict the entries needed on its next edit.
        retain = box_slots and result.count==6 and len(solid.Edges)==12 and not any(guide.values())
    else:
        retain = (cacheable and len(key)<=65536 and result.count<=192
                  and len(solid.Edges)<=512 and not model.get('exchange'))
    if retain:
        pool[key] = result
        if len(pool) > (_MAX_BOXES if box else _MAX_KEYS):
            pool.popitem(last=False)
    return result


def _place(solid, placement):
    result = solid.copy(False, False)
    result.Placement = placement.multiply(solid.Placement)
    return result


def _template(part, rotation, tolerance, docs, cacheable):
    """Translation only changes vertex and frame origins. Preserve the actual
    orientation for seams, face bases and edge numbering (including STEP)."""
    pose = (rotation.Q, tolerance)
    if part.template and part.template[0] == pose:
        return part.template[1]
    r = App.Placement(App.Vector(), rotation)
    # Isolate OCCT's per-face triangulation from the cached analytic solid.
    shape = part.solid.copy()
    shape.Placement = r.multiply(shape.Placement)
    box = shape.optimalBoundingBox(False, False)
    if not docs:
        docs.append(App.newDocument("EksenPreview"))
    item = SimpleNamespace(Shape=shape, Document=docs[0])
    cyl = A._cylinders42({0: part.solid}, {0: r})
    mesh = A._mesh({0: item}, {0: r}, [], cyl, {0: 0}, tolerance)
    mesh['center'] = list(shape.CenterOfMass)
    mesh['bounds'] = ([box.XMin, box.YMin, box.ZMin], [box.XMax, box.YMax, box.ZMax])
    max_faces, max_points = (12,24) if part.box else (4096,8192)
    if cacheable and len(mesh['faces']) <= max_faces and sum(map(len,mesh['edges'])) <= max_points:
        part.template = (pose, mesh)
    return mesh


def _append(out, mesh, key, placement, drive, guides, hidden):
    """Keep the public face/edge and placement schema, including local anchors."""
    shift = list(placement.Base)
    x, y, z = shift
    def world(pt):
        return [pt[0]+x, pt[1]+y, pt[2]+z]
    low, high = map(world, mesh['bounds'])
    row = dict(id=key, faceStart=len(out['faces']), edgeStart=len(out['edges']),
               faceCount=0 if hidden else len(mesh['faces']),
               edgeCount=0 if hidden else len(mesh['edges']),
               position=shift, drive=drive, bounds=[low,high],
               rotation=list(reversed(placement.Rotation.getYawPitchRoll())))
    row.update(guides)
    out['components'].append(row)
    out['massParts'].append(dict(volume=mesh['volume'], center=world(mesh['center'])))
    out['volume'] += mesh['volume']
    out['area'] += mesh['area']
    # A hidden object is still an assembly reference, participates in mass
    # and interference checks, and retains all IDs needed by existing mates.
    offset = len(out['planes'])
    out['planes'].extend(dict(p, id=p['id']+offset, component=key, origin=world(p['origin']))
                         for p in mesh['planes'])
    for field in ('cylinders', 'rotationAxes'):
        out[field].extend(dict(c, component=key, center=world(c['center'])) for c in mesh[field])
    if not hidden:
        if len(out['faces']) + row['faceCount'] > A.MAX_ASSEMBLY_TRIANGLES:
            raise ValueError("Montajın görüntü ağı çok yoğun. Karmaşık parçaları sadeleştirin.")
        start = len(out['vertices'])
        out['vertices'].extend([a+x, b+y, c+z] for a,b,c in mesh['vertices'])
        out['faces'].extend([i+start, j+start, k+start] for i,j,k in mesh['faces'])
        out['facePlanes'].extend(t+offset if t else 0 for t in mesh['facePlanes'])
        out['faceSources'].extend(mesh['faceSources'])
        out['edges'].extend([[a+x, b+y, c+z] for a,b,c in poly] for poly in mesh['edges'])
        out['edgeRefs'].extend([key,i,ref] for _,i,ref in mesh['edgeRefs'])
        out['edgeLengths42'].extend(mesh['edgeLengths42'])
    return App.BoundBox(*low, *high)


def preview(model, build_part, tolerance):
    import parts
    rows = model['components']
    cacheable = build_part is parts.build
    local = {}
    shapes, sources, bounds = {}, {}, {}
    total = boxes_seen = 0
    for row in rows:
        key, spec = row['id'], row['model']
        fingerprint = json.dumps(spec, ensure_ascii=False, allow_nan=False, separators=(',', ':'))
        source = local.get(fingerprint)
        if source is None:
            source = local[fingerprint] = _part(spec, fingerprint, build_part, cacheable,
                                                 boxes_seen<_MAX_BOXES)
            boxes_seen += source.box
            # Unlike a linked, mutable native document, preview instances
            # share a single exact local BREP and add no copies of its faces.
            total += source.count
            if total > A.MAX_BREP_FACES:
                raise ValueError("Montajın benzersiz yüz sayısı çok yüksek. Karmaşık bileşenleri sadeleştirin.")
        shapes[key], sources[key], bounds[key] = source.solid, source, source.local
    if model.get('collisionGuard'):
        A._check_motion(rows, shapes, model.get('motionStart'))
    drives, repairs = {}, {}
    placements = A._placements(rows, shapes, drives, bounds=bounds, repairs=repairs)
    out = dict(vertices=[], faces=[], edges=[], edgeRefs=[], edgeLengths42=[], components=[],
               volume=0., area=0., clashes=[], planes=[], facePlanes=[], faceSources=[],
               cylinders=[], rotationAxes=[], massParts=[])
    if repairs:
        out['mateRepairs'] = repairs
    if 'motionPreview' in model:
        out['motionFrames'] = A._playback(model, shapes, placements)
    hidden = set(model.get('hiddenParts', []))
    templates, docs, boxes = {}, [], {}
    usage = Counter((id(sources[k]), p.Rotation.Q) for k,p in placements.items())
    whole = App.BoundBox()
    try:
        for key, part in sources.items():
            p = placements[key]
            token = (id(part), p.Rotation.Q)
            template = templates.get(token)
            if template is None:
                template = _template(part, p.Rotation, tolerance, docs, cacheable)
                if usage[token] > 1:
                    templates[token] = template
            box = boxes[key] = _append(out, template, key, p, drives[key], part.guide, key in hidden)
            whole.add(box)
    finally:
        for doc in docs:
            App.closeDocument(doc.Name)
    # Broad phase uses exact translated optimal bounds. Only candidate
    # intersections require independent positioned OCCT shape wrappers.
    candidates = A._candidate_pairs(boxes)
    world = {}
    for first,second in candidates:
        for key in (first,second):
            if key not in world:
                world[key] = _place(shapes[key], placements[key])
        volume = A._intersection42(world[first], world[second])
        if volume > A._EPS:
            out['clashes'].append([first,second,volume])
    if model.get('collisionGuard'):
        A._guard(rows, out['clashes'])
    out['bounds'] = [[whole.XMin, whole.YMin, whole.ZMin], [whole.XMax, whole.YMax, whole.ZMax]]
    if out['volume'] > 0:
        out['centroid'] = [sum(m['center'][i]*m['volume'] for m in out['massParts'])/out['volume']
                           for i in range(3)]
    return out
