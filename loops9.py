"""Selectable closed boundaries of the current FreeCAD solid."""
from collections import defaultdict
from math import fsum

import FreeCAD as App

import parts


def _cycles(boundary):
    """Walk directed edges, reconnecting the wire where a seam was removed."""
    starts = defaultdict(list)
    for i, (_, start, _) in enumerate(boundary):
        starts[start.hashCode()].append(i)
    used = set()
    for i, (_, first, _) in enumerate(boundary):
        if i in used:
            continue
        ids = []
        while i is not None:
            used.add(i)
            number, _, end = boundary[i]
            ids.append(number)
            if end.isSame(first):
                yield ids
                break
            i = next((j for j in starts[end.hashCode()]
                      if j not in used and boundary[j][1].isSame(end)), None)


def _loops(shape):
    # cad.mesh and finishes.edge_ids use the one-based position in Shape.Edges.
    # Hashing ignores orientation. isSame also checks placement and resolves
    # collisions without merging distinct coincident edges.
    index = defaultdict(list)
    lengths = {}
    for number, edge in enumerate(shape.Edges, 1):
        length = edge.Length
        if length >= 1e-8:
            index[edge.hashCode()].append((number, edge))
            lengths[number] = length

    owners = defaultdict(set)
    wires = []
    for face_id, face in enumerate(shape.Faces, 1):
        outer = face.OuterWire
        for wire in [outer] + [w for w in face.Wires if not w.isSame(outer)]:
            boundary = []
            for edge in wire.OrderedEdges:
                number = next((i for i, ref in index.get(edge.hashCode(), ())
                               if ref.isSame(edge)), None)
                if number is None:
                    continue
                owners[number].add(face_id)
                boundary.append((number, edge.firstVertex(True), edge.lastVertex(True)))
            wires.append((face_id, wire.isSame(outer), boundary))

    loops = []
    for face_id, outer, boundary in wires:
        # A cylindrical seam appears twice on ONE face, even for a cylinder
        # whose axis is horizontal. Keep only genuine shared solid edges.
        visible = [item for item in boundary if len(owners[item[0]]) > 1]
        for ids in _cycles(visible):
            loops.append(dict(face=face_id, outer=outer, edges=ids,
                              length=fsum(lengths[i] for i in ids)))
    return loops


def run(data):
    if not isinstance(data, dict):
        raise ValueError("Döngü seçmek için bir parça açın.")
    model = parts.validate(data.get("model"))
    doc, tip = parts.build(model)
    try:
        return {"loops": _loops(tip.Shape)}
    finally:
        App.closeDocument(doc.Name)
