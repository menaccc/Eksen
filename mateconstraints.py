"""Independent constraints on one movable rigid body and its solved references."""
import math

import FreeCAD as App


V, R, P = App.Vector, App.Rotation, App.Placement
X, Y, Z = V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)
_MODES = ("coincident", "parallel", "distance", "perpendicular", "angle", "center", "cylinder")
_CONFLICT = "İlişkiler birlikte sağlanamıyor. Yönü, mesafeyi veya önceki ilişkileri kontrol edin."


def validate(raw, number, reference):
    rows = raw.get("constraints")
    if not isinstance(rows, list) or not 1 <= len(rows) <= 12:
        raise ValueError("Hareketli parça için 1 ile 12 arasında ilişki seçin.")
    if type(raw.get("suppressed", False)) is not bool:
        raise ValueError("İlişki bastırma durumu geçersiz.")
    result = dict(mode="set", target=raw.get("target"), constraints=[])
    if raw.get("suppressed"):
        result["suppressed"] = True
        if "parkedSpin" in raw:
            result["parkedSpin"] = number(raw["parkedSpin"], "Kayıtlı dönüş")
    for row in rows:
        if not isinstance(row, dict) or row.get("mode") not in _MODES:
            raise ValueError("Geçerli bir yüz ilişkisi seçin.")
        mode, target = row["mode"], row.get("target")
        if not isinstance(target, str) or not target.strip() or len(target) > 96 or not target.isprintable():
            raise ValueError("Referans parçayı seçin.")
        link = dict(mode=mode, target=target)
        for key in ("face", "targetFace"):
            if type(row.get(key)) is not int or not 1 <= row[key] <= 2**31-1:
                raise ValueError("Her parçadan birer yüz seçin.")
            link[key] = row[key]
        if type(row.get("flip", False)) is not bool:
            raise ValueError("Yön seçimi geçersiz.")
        if mode not in ("angle", "perpendicular") and "flip" in row:
            link["flip"] = row["flip"]
        if mode == "distance":
            link["offset"] = number(row.get("offset", 0), "Mesafe")
        if mode == "angle":
            angle = link["angle"] = number(row.get("angle"), "Açı")
            if not 0 <= angle <= 180:
                raise ValueError("Açı 0° ile 180° arasında olmalı.")
        if "anchors" in row:
            anchors = row["anchors"]
            if not isinstance(anchors, dict) or not set(anchors) <= {"face", "targetFace"}:
                raise ValueError("Bağlantı yüzlerini yeniden seçin.")
            link["anchors"] = {k: reference(a) for k, a in anchors.items()}
            kind = "cylinder" if mode == "cylinder" else "plane"
            if any(a["type"] != kind for a in link["anchors"].values()):
                raise ValueError("Yüz türü seçilen ilişki ile uyuşmuyor.")
        result["constraints"].append(link)
    if result["target"] != result["constraints"][0]["target"]:
        raise ValueError("İlk ilişkinin referans parçasını kontrol edin.")
    return result


def _angle(a, b):
    return math.atan2(a.cross(b).Length, a.dot(b))


def _pivot(a, b):
    n = a.cross(b)
    if n.Length > 1.e-12:
        return n.normalize()
    # Deterministic bend direction for exactly aligned or opposed faces.
    return a.cross(min((X, Y, Z), key=lambda v: abs(a.dot(v)))).normalize()


def _angles(angles, seed):
    """Nearest swing for one tilt. Several independent tilts use small SO(3) steps."""
    a, b, goal = angles[0]
    v = seed.multVec(a)
    base = R(_pivot(v, b), math.degrees(_angle(v, b) - goal)).multiply(seed)
    if len(angles) == 1:
        return base

    def errors(rot):
        for a, b, goal in angles:
            v = rot.multVec(a)
            yield _pivot(v, b), _angle(v, b) - goal

    def score(rot):
        return sum(e*e for _, e in errors(rot))

    def starts():
        # Parallel starts can be singular for two independent 90° mates.
        # Keep the closest initial guess first. If it stalls, cover the
        # rotation group with the 24 orientations of an axis-aligned box.
        yield base
        yield seed
        yield R(V(1, 2, 3), 47).multiply(seed)
        for up in (Z, X, Y, -Z, -X, -Y):
            tilted = R(Z, up).multiply(seed)
            for angle in (0, 90, -90, 180):
                if angle or up != Z:
                    yield R(up, angle).multiply(tilted)

    for start in starts():
        rot = start
        for _ in range(40):
            values = list(errors(rot))
            err = sum(e*e for _, e in values)
            if err < 1.e-20:
                return rot
            # Damped least squares, three columns, using the dual basis.
            damping = 1.e-7
            cols = [axis*damping for axis in (X, Y, Z)]
            right = V()
            for n, e in values:
                right += n*e
                for i in range(3):
                    cols[i] += n*n[i]
            h, j, k = cols
            det = h.dot(j.cross(k))
            if det <= 0:
                break
            step = V(right.dot(j.cross(k)), right.dot(k.cross(h)), right.dot(h.cross(j)))/det
            if step.Length < 1.e-13:
                break
            turn = min(step.Length, 1.5)
            for _ in range(9):
                trial = R(step, math.degrees(turn)).multiply(rot)
                if score(trial) < err:
                    rot = trial
                    break
                turn *= .5
            else:
                break
    raise ValueError(_CONFLICT)


def _position(rows, rot, start):
    """Project onto the affine intersection, retaining all free translation."""
    pos = V(start)
    axes = []
    for normal, point, value in rows:
        v = V(normal)
        for axis in axes:
            v -= axis*v.dot(axis)
        if v.Length < 1.e-9 or len(axes) == 3:
            continue
        axes.append(v.normalize())
        pos += v*((value-normal.dot(rot.multVec(point)+pos))/normal.dot(v))
    return pos


def _aligned(directions, angles, rows, seed):
    """Align the first axis. The remaining rotation is a spin about that axis.

    Project out translation before testing spin. Every remaining equation is
    linear in cos(spin), sin(spin), including a pair of off-centre pin mates.
    Three evaluations therefore give all possible spins without an optimiser.
    """
    a, axis = directions[0]
    v = seed.Rotation.multVec(a)
    base = R(_pivot(v, axis), math.degrees(_angle(v, axis))).multiply(seed.Rotation)

    def rotation(degrees):
        return R(axis, degrees).multiply(base)

    def equations(degrees):
        rot = rotation(degrees)
        for local, world in directions[1:]:
            yield from rot.multVec(local)-world
        for local, world, angle in angles:
            yield rot.multVec(local).dot(world)-math.cos(angle)
        pos = _position(rows, rot, seed.Base)
        for n, p, d in rows:
            yield n.dot(rot.multVec(p)+pos)-d

    # Prefer the current spin when feasible. Otherwise take the closest
    # solution of the best-conditioned equation, checking all residuals later.
    yield base
    samples = zip(equations(0), equations(90), equations(180))
    equations_2d = []
    for zero, quarter, half in samples:
        constant = (zero+half)*.5
        c, s = zero-constant, quarter-constant
        amplitude = math.hypot(c, s)
        if amplitude > 1.e-10:
            equations_2d.append((amplitude, c, s, -constant))
    if not equations_2d:
        return
    amplitude, c, s, rhs = max(equations_2d)
    # Two independent equations fix the spin without the loss of accuracy
    # of acos near its extrema, e.g. when aligning two pins at 90 degrees.
    _, u, v, d = max(equations_2d, key=lambda e: abs(c*e[2]-s*e[1]))
    det = c*v-s*u
    if abs(det) > 1.e-9*amplitude*amplitude:
        t = math.atan2((c*d-rhs*u)/det, (rhs*v-s*d)/det)
        yield rotation(math.degrees(t))
    phase = math.atan2(s, c)
    shift = math.acos(max(-1., min(1., rhs/amplitude)))
    spins = sorted((phase-shift, phase+shift), key=lambda t: -math.cos(t))
    for t in spins:
        yield rotation(math.degrees(t))


def solve(frames, seed):
    """A plane contact constrains only gap and normal. A pin allows axial slide."""
    directions, angles, rows = [], [], []
    for link, local, ref in frames:
        mode = link["mode"]
        a = local.Rotation.multVec(Z)
        b = ref.Rotation.multVec(Z)
        if mode in ("angle", "perpendicular"):
            angle = link.get("angle", 90)
            if angle in (0, 180):
                directions.append((a, b if angle == 0 else -b))
            else:
                angles.append((a, b, math.radians(angle)))
            continue

        if mode in ("parallel", "cylinder"):
            opposite = link.get("flip", seed.Rotation.multVec(a).dot(b) < 0)
        else:
            opposite = not link.get("flip", False)
        directions.append((a, -b if opposite else b))
        if mode == "parallel":
            continue
        if mode in ("coincident", "distance"):
            rows.append((b, local.Base, b.dot(ref.Base)+link.get("offset", 0)))
        else:
            axes = (X, Y, Z) if mode == "center" else (ref.Rotation.multVec(X), ref.Rotation.multVec(Y))
            for n in axes:
                rows.append((n, local.Base, n.dot(ref.Base)))

    candidates = (_aligned(directions, angles, rows, seed) if directions
                  else [_angles(angles, seed.Rotation)])
    for rot in candidates:
        if any((rot.multVec(a)-b).Length > 1.e-7 for a, b in directions):
            continue
        if any(abs(_angle(rot.multVec(a), b)-goal) > 1.e-7 for a, b, goal in angles):
            continue
        pos = _position(rows, rot, seed.Base)
        if any(abs(n.dot(rot.multVec(p)+pos)-v) > 1.e-6 for n, p, v in rows):
            continue
        if not all(math.isfinite(x) and abs(x) <= 100000 for x in pos):
            raise ValueError("Hesaplanan montaj konumu çalışma aralığını aşıyor.")
        return P(pos, rot)
    raise ValueError(_CONFLICT)
