"""Topology expansion on the current solid. No screen-space coalescing of edges."""
from collections import defaultdict
from itertools import combinations
import math
import FreeCAD as App
import parts


def topology(shape, action, seeds, limit=1):
    faces, edges = shape.Faces, shape.Edges
    indexed, owners = defaultdict(list), defaultdict(set)
    for i, edge in enumerate(edges, 1):
        if edge.Length > 1e-8:
            indexed[edge.hashCode()].append((i, edge))
    for face_no, face in enumerate(faces, 1):
        for e in face.Edges:
            for i, orig in indexed[e.hashCode()]:
                if orig.isSame(e):
                    owners[i].add(face_no)
                    break
    adj = defaultdict(set)
    if action == 'faces':
        if any(i < 1 or i > len(faces) for i in seeds):
            raise ValueError("Seçili yüz bulunamadı.")
        for pair in owners.values():
            for i, j in combinations(pair, 2):
                adj[i].add(j)
                adj[j].add(i)
    else:
        nodes = defaultdict(list)
        for i, group in owners.items():
            if len(group) < 2:
                continue  # seams
            edge = edges[i-1]
            a, b = edge.firstVertex(), edge.lastVertex()
            if a.isSame(b):
                continue
            for v, t in ((a, edge.FirstParameter), (b, edge.LastParameter)):
                try:
                    tangent = edge.tangentAt(t)
                except Exception:
                    tangent = None
                nodes[v.hashCode()].append((i, v, tangent))
        if any(i not in owners or len(owners[i]) < 2 for i in seeds):
            raise ValueError("Gerçek bir parça kenarı seç.")
        for siblings in nodes.values():
            for (i, v, t), (j, u, q) in combinations(siblings, 2):
                if not v.isSame(u):
                    continue
                if action == 'chain':
                    if sum(k.isSame(v) for _, k, _ in siblings) != 2:
                        continue
                elif t is None or q is None or abs(t.dot(q)) < math.cos(math.radians(limit))-1e-12:
                    continue
                adj[i].add(j)
                adj[j].add(i)
    found = set(seeds)
    level = found.copy()
    depth = 0
    while level:
        depth += 1
        level = {j for i in level for j in adj[i]} - found
        found.update(level)
        if action == 'faces' and depth >= limit and limit:
            break
    return sorted(found)


def run(data):
    key = data.get('action')
    ids = data.get('ids')
    limit = data.get('limit', 1)
    if key not in ('faces', 'chain', 'tangent') or not isinstance(ids, list) or not 1 <= len(ids) <= 10000 or any(type(v) is not int for v in ids):
        raise ValueError("Başlangıç yüzünü ya da kenarını seç.")
    if type(limit) not in (float,int) or not 0 <= limit <= 45 or (key=='faces' and type(limit) is not int):
        raise ValueError("Geçersiz açı veya komşuluk sayısı.")
    doc, tip = parts.build(parts.validate(data.get('model')))
    try:
        return {"ids": topology(tip.Shape, key, ids, limit)}
    finally:
        App.closeDocument(doc.Name)
