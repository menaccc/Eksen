"""Conservative circular interpolation of an ordered extrusion polyline (mm)."""
from math import atan2, dist, hypot, isfinite, radians

_SWEEP = radians(165)
_WINDOW = 64


def _candidate(pts, start, stop, tol):
    # Three-point circle in coordinates relative to the G-code starting XY.
    x, y = pts[start]
    mx, my = pts[(start + stop) // 2]
    ex, ey = pts[stop]
    u, v, a, b = mx - x, my - y, ex - x, ey - y
    det = 2 * (u*b - v*a)
    if abs(det) < 1e-10:
        return None
    m2, e2 = u*u + v*v, a*a + b*b
    i = round((m2*b - e2*v) / det, 5)
    j = round((e2*u - m2*a) / det, 5)
    r = hypot(i, j)
    if not .45 <= r <= 500:
        return None
    sweep = atan2(j*a - i*b, r*r - i*a - j*b)
    if not 1e-5 < abs(sweep) <= _SWEEP or det*sweep <= 0:
        return None
    # The rounded center must also hit the final point. Reserve its radial
    # mismatch in the error budget for firmware that interpolates the radius.
    residual = abs(hypot(a-i, b-j) - r)
    margin = tol - residual - 1e-10
    if residual > .000015 or margin <= 0:
        return None
    lo2, hi2 = (r-margin)**2, (r+margin)**2
    px, py = -i, -j
    dx = dy = length = 0.
    for k in range(start+1, stop+1):
        qx, qy = pts[k]
        qx, qy = (qx-x)-i, (qy-y)-j
        # Increasing angular travel, always within the starting half-plane.
        # Together these exclude reversals, hidden full turns and inflections.
        cross = px*qy - py*qx
        sx, sy = qx-px, qy-py
        if (cross*sweep <= 0 or (j*qx-i*qy)*sweep <= 0 or
                (dx*sy-dy*sx)*sweep < 0):
            return None
        # Maximum radius is at an endpoint. Minimum is at an endpoint or
        # at the perpendicular projection of the center onto this chord.
        # Each ray within the sweep meets the polyline, so these continuous
        # bounds control the deviation in both directions, not only at vertices.
        d2 = sx*sx + sy*sy
        if not lo2 <= qx*qx + qy*qy <= hi2:
            return None
        if 0 < -(px*sx + py*sy) < d2 and cross*cross < lo2*d2:
            return None
        length += hypot(sx, sy)
        dx, dy, px, py = sx, sy, qx, qy
    arc = abs(sweep)*r
    if abs(arc-length) > .008*length:
        return None
    return stop, i, j, sweep, arc


def fit(pts, tolerance):
    """Return (end index, I, J, signed sweep, length) runs. Lines have zero sweep.

    Tolerance is a maximum radial error, hard capped at 25 micrometres.
    A zero tolerance preserves all input line segments. No closed full turns.
    """
    if not isfinite(tolerance) or tolerance < 0:
        raise ValueError("Invalid arc tolerance")
    tol = min(tolerance, .025)
    runs, start = [], 0
    last = len(pts)-1
    while start < last:
        end = min(last, start + _WINDOW)
        best = None
        if tol and end-start >= 2:
            # Geometric growth and bounded refinement avoid repeated long
            # rescans even on a straight line or a dense circle.
            stop = start+2
            while True:
                candidate = _candidate(pts, start, stop, tol)
                if candidate is None:
                    break
                best = candidate
                if stop == end:
                    break
                stop = min(end, start + 2*(stop-start))
            while best and best[0]+1 < stop:
                trial = (best[0]+stop)//2
                candidate = _candidate(pts, start, trial, tol)
                if candidate is None:
                    stop = trial
                else:
                    best = candidate
        if best is None:
            best = (start+1, 0., 0., 0., dist(pts[start], pts[start+1]))
        runs.append(best)
        start = best[0]
    return runs
