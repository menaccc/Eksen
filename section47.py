"""Native planar sections for a closed STL in machine coordinates."""
import math
import numpy as np
import shapely as geo


def _segments(v, z):
    # Z-sorted triangles. Use the lower endpoint for interpolation on each
    # edge, so that a shared edge always rounds identically, regardless of winding.
    a, b, c = v.transpose(1, 0, 2)
    left = (b[:, 2] > z)[:, None]
    def cross(x, y):
        return x[:, :2]+(y[:, :2]-x[:, :2])*((z-x[:, 2:])/(y[:, 2:]-x[:, 2:]))
    ends = np.stack((cross(a, c), cross(np.where(left, a, b), np.where(left, b, c))), axis=1)
    ends = np.round(ends, 6)
    return ends[np.any(ends[:, 0] != ends[:, 1], axis=1)]


def _plane(v, z):
    segments = _segments(v, z)
    if not len(segments):
        return geo.Polygon()
    lines = geo.multilinestrings(segments)
    # Check endpoint parity before noding. Open sections must not silently
    # vanish when a second closed object on the same plate can be printed.
    if not geo.is_empty(geo.boundary(lines)):
        raise ValueError(f'Z {z:g} mm kesiti açık. STL ağını onarın.')
    area = geo.build_area(geo.node(lines))
    if not geo.is_valid(area) or area.is_empty:
        raise ValueError(f'Z {z:g} mm kesiti kapalı bir alan oluşturmuyor.')
    return geo.simplify(area, 0.002, preserve_topology=True)


def sections(raw, h, limit, check):
    facet = np.dtype([('n', '<f4', (3,)), ('xyz', '<f4', (3, 3)), ('attr', '<u2')])
    xyz = np.frombuffer(raw, facet, offset=84)['xyz'].astype(float)
    zmax = float(xyz[:, :, 2].max())
    n = int(math.floor(zmax/h+0.500001))
    if n < 1:
        raise ValueError('Parça seçilen katman yüksekliği için çok ince.')
    if n*h > limit+1e-5:
        raise ValueError('Son katman tabla yüksekliğini aşıyor. Katman yüksekliğini azaltın.')
    xyz = np.take_along_axis(xyz, np.argsort(xyz[:, :, 2], axis=1)[:, :, None], axis=1)
    xyz = xyz[xyz[:, 2, 2] > xyz[:, 0, 2]]
    lower, upper = xyz[:, 0, 2], xyz[:, 2, 2]
    if (upper-lower).sum()/h > 8_000_000:
        raise ValueError('Kesit sayısı çok yüksek. Ağı sadeleştirin veya katman yüksekliğini artırın.')
    result = []
    # Slice midway through each layer. A tiny downward offset avoids hitting
    # a row of coplanar STL vertices at exactly the sampling plane.
    for i in range(n):
        check()
        z = (i+0.5)*h-1e-7
        result.append(_plane(xyz[(lower <= z) & (upper > z)], z))
    if not result[0].area:
        raise ValueError('İlk katmanda tabla teması bulunamadı.')
    return result
