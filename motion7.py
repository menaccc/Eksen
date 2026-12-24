"""One-coordinate motion study. Kinematics from assembly mates, not mesh guesses.

The dynamic coordinate uses SI units, a constant equivalent mass or inertia,
linear spring, viscous damping and constant applied load. Geometry checking
is sampled separately and has no effect on the equation of motion.
"""
import math
from bisect import bisect_right

import assembly
import parts


def _num(raw, key, lo=-100000., hi=100000., default=None):
    value = raw.get(key, default)
    if type(value) not in (float, int) or not lo <= value <= hi:
        raise ValueError(f"{key} değeri {lo:g} ile {hi:g} arasında olmalı.")
    return float(value)


def _axis(row, groups):
    """Moving a rigid subgroup by its anchor moves the dependent parts."""
    if row["fixed"] or any(g["rigid"] and row["id"] in g["members"] and
                           row["id"] != g["anchor"] for g in groups):
        return []
    mate = row["mate"]
    if not mate or mate.get("suppressed"):
        return ["X", "Y", "Z", "RX", "RY", "RZ"]
    kind = mate["mode"]
    if kind in ("top", "bottom", "coaxial"):
        return ["offset", "RZ"]
    if kind in ("coincident", "parallel", "angle"):
        return ["u", "v", "spin"] + (["angle"] if kind == "angle" else [])
    if kind=="tangent":return ["u","v","spin","angle"]
    if kind=="center":return ["spin","offset"]
    if kind in ("slot","path"):return ["travel","spin","offset"]
    if kind=="width":return ["u","v","travel","spin"]
    if kind in ("cylinder", "screw"):
        return (["offset"] if kind != "screw" else []) + ([] if mate.get("locked") else ["spin"])
    return []


def validate(raw, model):
    if not isinstance(raw, dict):
        raise ValueError("Hareket ayarları eksik.")
    rows = model["components"]
    ids = [r["id"] for r in rows]
    driver, other = raw.get("driver"), raw.get("other", "")
    if driver not in ids or other != "" and (other == driver or other not in ids):
        raise ValueError("Hareket için bir bileşen ve kontrol için farklı bir bileşen seçin.")
    row = rows[ids.index(driver)]
    axis, mode = raw.get("axis"), raw.get("mode")
    if axis not in ["view"] + _axis(row, model.get("groups", [])):
        raise ValueError("Bu bileşen seçilen yönde sürülemiyor. Sabitleme ve ilişkileri kontrol edin.")
    if mode not in ("key", "motor", "free") or (axis == "view" and mode != "key"):
        raise ValueError("Geçerli hareket türünü seçin.")
    angular = axis in ("RX", "RY", "RZ", "spin", "angle")
    keys = raw.get("keys")
    if not isinstance(keys, list) or not 2 <= len(keys) <= 24:
        raise ValueError("2 ile 24 arasında anahtar kare tanımlayın.")
    clean = []
    for i, k in enumerate(keys):
        if not isinstance(k, dict):
            raise ValueError("Anahtar kare geçersiz.")
        time = _num(k, "t", 0, 20)
        if (i == 0 and time != 0) or (i and time-clean[-1]["t"] < .05-1e-8):
            raise ValueError("İlk zaman 0 olmalı. Sonraki kareler en az 0,05 sn aralıklı ve artan sırada olmalı.")
        hide, ease = k.get("hide", ""), k.get("ease","smooth")
        if (hide != "" and hide not in ids) or ease not in ("smooth", "linear", "cos"):
            raise ValueError("Karedeki bileşen veya geçiş geçersiz.")
        clean.append(dict(t=time, x=_num(k,"x",default=0), hide=hide, ease=ease,
                          yaw=_num(k,"yaw",-7200,7200,45), elevation=_num(k,"elevation",-90,90,30),
                          zoom=_num(k,"zoom",.15,10,1), spread=_num(k,"spread",-1000,1000,0)))
    p = dict(keys=clean, driver=driver, axis=axis, mode=mode, other=other,
             speed=_num(raw,"speed",default=0), mass=_num(raw,"mass",1e-6,1e6,1.),
             stiffness=_num(raw,"stiffness",0.,1e8,0.), damping=_num(raw,"damping",0.,1e7,0.),
             load=_num(raw,"load",default=0.), friction=_num(raw,"friction",0.,1e6,0.),
             gravity=_num(raw,"gravity",-1000,1000,0.))
    p["event"] = raw.get("event","none")
    p["limit"] = _num(raw,"limit",0,100000,0.)
    if p["event"] not in ("none","overlap","gap") or (p["event"]!="none" and not other):
        raise ValueError("Olay için iki bileşen seçin.")
    if angular and p["gravity"] != 0:
        raise ValueError("Yerçekimi bileşeni yalnız doğrusal eksen için geçerli.")
    if mode == "free":
        for name in ("stiffness", "damping"):
            if 0 < p[name] < 1.e-8:
                raise ValueError("Yay ve sönüm değeri sıfır veya en az 1e-8 olmalı.")
        # Reject under-resolved oscillations rather than draw aliased motion.
        freq2 = p["stiffness"]/p["mass"]-(.5*p["damping"]/p["mass"])**2
        if freq2 > (2*math.pi*5)**2:
            raise ValueError("Salınım 5 Hz sınırını aşıyor. Kütle, atalet ve yay birimlerini kontrol edin.")
    return p, angular


def _response(mass, spring, damper, load, x0, v0):
    """Closed form for m*x'' + c*x' + k*x = F, including free motion."""
    if spring == 0:
        if damper == 0:
            a = load/mass
            return lambda t: (x0 + v0*t + .5*a*t*t, v0+a*t)
        b = damper/mass
        def drag(t):
            u = b*t
            v = -math.expm1(-u)/b
            x = (t-v)/b if u > 1e-4 else t*t*(.5-u/6+u*u/24-u**3/120)
            return x0+v0*v+load/mass*x, v0*math.exp(-u)+load/mass*v
        return drag
    a = damper/(2*mass)
    w2 = spring/mass
    d = a*a-w2
    rest = load/spring
    y = x0-rest
    v = v0+a*y
    if abs(d) < 1.e-10*w2:
        def critical(t):
            z = math.exp(-a*t)
            return rest+z*(y+v*t), z*(v0-a*v*t)
        return critical
    if d < 0:
        w = math.sqrt(-d)
        def oscillation(t):
            e = math.exp(-a*t)
            c, s = math.cos(w*t), math.sin(w*t)/w
            return rest+e*(y*c+v*s), e*(v0*c-(a*v0+w2*y)*s)
        return oscillation
    fast = -a-math.sqrt(d)
    slow = w2/fast
    b = (v0-slow*y)/(fast-slow)
    def decay(t):
        u, v = (y-b)*math.exp(slow*t), b*math.exp(fast*t)
        return rest+u+v, slow*u+fast*v
    return decay


def _sliding(m, k, c, load, resistance, x, v):
    """Coulomb law with identical static and sliding resistance magnitudes.

    Find a velocity reversal within each output step by bisection, restart
    the closed-form solution with the new sign, or park at static balance.
    With the imposed frequency limit a half cycle exceeds the output step.
    """
    previous = 0.
    def at(t):
        nonlocal previous,x,v
        dt, previous = t-previous, t
        for _ in range(3):
            force = load-k*x
            if not v and abs(force) <= resistance:
                return x,0.,-force
            sign = math.copysign(1.,v if v else force)
            friction = -sign*resistance
            solve = _response(m,k,c,load+friction,x,v)
            if dt <= 0:
                return x,v,friction
            xn,vn = solve(dt)
            if vn*sign >= 0:
                x,v = xn,vn
                return x,v,friction
            lo,hi = 0.,dt
            for _ in range(50):
                mid = (lo+hi)*.5
                if solve(mid)[1]*sign > 0: lo = mid
                else: hi = mid
            x, v = solve(hi)[0], 0.
            dt -= hi
        raise ValueError("Sürtünme geçişi çözülemedi.")
    return at


def _curve(kind, t):
    if kind == "linear":
        return t, 1., 0.
    if kind == "cos":
        return .5*(1-math.cos(math.pi*t)), math.pi*.5*math.sin(math.pi*t), math.pi**2*.5*math.cos(math.pi*t)
    return t**3*(10-15*t+6*t*t), 30*t*t*(1-t)**2, 60*t*(1-t)*(1-2*t)


def profile(p, angular):
    keys = p["keys"]
    ts = [k["t"] for k in keys]
    end = ts[-1]
    scale = math.pi/180 if angular else .001
    m, k, c = p["mass"], p["stiffness"], p["damping"]
    load = p["load"]+p["gravity"]*m
    x0, v0 = keys[0]["x"]*scale, p["speed"]*scale
    free = p["mode"] == "free"
    resistance = p["friction"]
    if free:
        move = (_sliding(m,k,c,load,resistance,x0,v0) if resistance
                else _response(m,k,c,load,x0,v0))
    # Always include user keys, even between the uniform 30 Hz samples.
    times = sorted(ts+[i/30 for i in range(1,math.ceil(30*end))
                       if min(abs(i/30-t) for t in ts)>1e-8])
    for t in times:
        index = min(len(keys)-2,bisect_right(ts,t)-1)
        a, b = keys[index:index+2]
        dt = b["t"]-a["t"]
        q, dq, ddq = _curve(a["ease"],(t-a["t"])/dt)
        friction = 0.
        if p["axis"] == "view":
            x = v = acc = 0.
        elif free:
            if resistance:
                x,v,friction = move(t)
            else:
                x,v = move(t)
            acc = (load+friction-k*x-c*v)/m
        elif p["mode"] == "motor":
            x, v, acc = x0+v0*t, v0, 0.
        else:
            dx = (b["x"]-a["x"])*scale
            x, v, acc = a["x"]*scale+dx*q, dx*dq/dt, dx*ddq/(dt*dt)
        value = x/scale
        if abs(value)>100000 or not all(map(math.isfinite,(x,v,acc))):
            raise ValueError(f"{t:g} sn anında hareket sınırı aşıldı. Girdileri ve birimleri kontrol edin.")
        if not free and resistance and p["axis"] != "view":
            if v:
                friction = -math.copysign(resistance,v)
            elif acc:
                friction = -math.copysign(resistance,acc)
            else:
                friction = min(resistance,max(-resistance,k*x-load))
        reaction = -k*x-c*v+friction
        effort = m*acc-load-reaction if not free and p["axis"] != "view" else 0.
        vis = {f:a[f]+q*(b[f]-a[f]) for f in ("yaw","elevation","zoom","spread")}
        yield dict(t=t, x=value, v=v/scale, a=acc/scale, reaction=reaction, effort=effort, friction=friction,
                   hide=keys[bisect_right(ts,t)-1]["hide"], **vis)


def _drive(row, axis, delta):
    trial = row.copy()
    if axis == "view":
        return trial
    if axis in ("X","Y","Z","RX","RY","RZ"):
        key = "rotation" if axis.startswith("R") else "position"
        values = trial[key] = row[key].copy()
        index = "XYZ".index(axis[-1])
        values[index] = assembly._number(values[index]+delta, "Konum veya açı")
    else:
        mate = row["mate"].copy()
        mate[axis] += delta
        trial["mate"] = assembly._mate(mate,1)
    return trial


def _distance(a, b):
    """Surface distance can be positive for one solid inside the other."""
    volume = sum(row[2] for row in assembly._clashes({"a":a,"b":b}))
    if volume > 0:
        return 0., volume
    return a.distToShape(b)[0], 0.


def run(data):
    model = assembly.validate(data.get("model"),parts.validate)
    p, angular = validate(data.get("study"), model)
    rows = model["components"]
    frames = list(profile(p,angular))
    i = next(i for i,r in enumerate(rows) if r["id"] == p["driver"])
    shapes = {r["id"]: assembly._copy_solid(r["model"],parts.build) for r in rows}
    bounds = {key:s.optimalBoundingBox(False,False) for key,s in shapes.items()}
    start = assembly._placements(rows,shapes,bounds=bounds)
    inverse = {key:value.inverse() for key,value in start.items()}
    samples = {round(n*(len(frames)-1)/16) for n in range(17)}
    times = {k["t"] for k in p["keys"]}
    previous = False
    for n, frame in enumerate(frames):
        trial = rows.copy()
        try:
            trial[i] = _drive(rows[i],p["axis"],frame["x"])
            poses = assembly._placements(trial,shapes,bounds=bounds)
        except ValueError as e:
            raise ValueError(f"{frame['t']:g} sn · {e}") from None
        frame["matrices"] = [poses[key].multiply(inverse[key]).toMatrix().A[:12] for key in shapes]
        frame["origin"] = list(poses[p["driver"]].Base)
        if p["other"] and (n in samples or frame["t"] in times):
            pair = []
            for key in (p["driver"],p["other"]):
                s = shapes[key].copy(False,False)
                s.Placement = poses[key].multiply(shapes[key].Placement)
                pair.append(s)
            frame["gap"],frame["overlap"] = _distance(*pair)
            occurs = ((p["event"] == "overlap" and frame["overlap"] > 0)
                      or (p["event"] == "gap" and frame["gap"] <= p["limit"]+1.e-7))
            if occurs and not previous:
                frame["event"] = True
            previous = occurs
    return dict(study=p,angular=angular,frames=frames)
