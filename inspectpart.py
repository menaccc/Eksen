"""Solid properties in mm. Preserve assembly link order for per-material sums."""
import math


def properties(shape):
    # FreeCAD supplies the central inertia tensor in the current world axes.
    # Assembly build links exactly one placed solid per component, in model order.
    solids = []
    for solid in shape.Solids:
        volume = solid.Volume
        if volume <= 0 or not math.isfinite(volume):
            raise ValueError('Ölçülebilir bir katı bulunamadı.')
        m = solid.MatrixOfInertia
        inertia = [[getattr(m, f'A{i+1}{j+1}') for j in range(3)] for i in range(3)]
        solids.append(dict(volume=volume, center=list(solid.CenterOfMass), inertia=inertia, area=solid.Area))
    total = sum(s['volume'] for s in solids)
    if not total or not math.isfinite(total):
        raise ValueError('Ölçülebilir bir katı bulunamadı.')
    center = [sum(s['center'][i] * s['volume'] for s in solids) / total for i in range(3)]
    inertia = [[0.0]*3 for _ in range(3)]
    for s in solids:
        d = [s['center'][i]-center[i] for i in range(3)]
        r2 = sum(x*x for x in d)
        for i in range(3):
            for j in range(3):
                shift = (r2 if i == j else 0) - d[i]*d[j]
                inertia[i][j] += s['inertia'][i][j] + s['volume'] * shift
    return dict(volume=total, area=sum(s['area'] for s in solids), center=center, inertia=inertia,
                count=len(solids), volumes=[s['volume'] for s in solids], solids=solids)
