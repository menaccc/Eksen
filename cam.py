"""Eksen · metric 2.5D planning for the application's FreeCAD feature schema.

Machine-neutral preview only. Coordinates are absolute cutter centres in XY and
the tool tip in Z. The datum is at the centre of the stock's top surface.
No controller, tool table, machine travel or fixturing assumptions are hidden.
"""

import math
import textwrap
import blank44

MAX_MOVES = 50_000
MAX_PASSES = 5000
MAX_TARGETS = 1000
RAPID_RATE = 3000.0  # mm/min, timing estimate only
CHORD_TOL = 0.01     # mm
EPS = 1.0e-8


def _number(obj, field, label, low=0.001, high=100000, default=None):
    value = obj.get(field, default)
    if isinstance(value, bool) or not isinstance(value, (float, int)):
        raise ValueError(f"{label} sayısal olmalı.")
    if not low <= value <= high or not math.isfinite(value):
        raise ValueError(f"{label} {low:g} ile {high:g} arasında olmalı.")
    return float(value)


def _shape(item, kind):
    if kind == "hole":
        radius = _number(item, "d", "Delik çapı") / 2
        return radius, radius, radius
    a = _number(item, "w", "Genişlik") / 2
    if kind == "disc":
        return a, a, a
    b = _number(item, "h", "Yükseklik") / 2
    r = _number(item, "r", "Köşe yarıçapı", 0, min(a, b), 0)
    return a, b, r


def _inside(stock, shape, x, y):
    """Containment of one axis-aligned rounded rectangle in another.

    The rounded rectangles are Minkowski sums of a core box and a circle.
    Compare the support functions in the worst quadrant, including axes.
    """
    a, b, r = stock
    u, v, s = shape
    dx = abs(x) + (u - s) - (a - r)
    dy = abs(y) + (v - s) - (b - r)
    peak = math.hypot(dx, dy) if dx > 0 and dy > 0 else max(dx, dy)
    return peak + s <= r + EPS


def _outline(a, b, radius, outside=False):
    """Closed rounded box. Inscribe pocket arcs, circumscribe profile arcs.

    Exterior milling needs tangent segments. Ordinary circle chords would
    silently cut into the requested part between adjacent sampled points.
    The first and last point are the middle of the right edge.
    """
    sign = -1 if outside else 1
    yield a, 0.0
    if radius < EPS:
        for x, y in ((a, b), (-a, b), (-a, -b), (a, -b)):
            yield x, sign * y
        yield a, 0.0
        return
    # The angle bound for tangents also bounds the error for inscribed arcs.
    tolerance = min(CHORD_TOL, radius * 0.01)
    n = max(1, math.ceil(math.pi / (4 * math.acos(radius / (radius + tolerance)))))
    angle = math.pi / (2 * n)
    tangent_radius = radius / math.cos(angle / 2)
    qx, qy = a - radius, b - radius
    for quadrant, (cx, cy) in enumerate(((qx, qy), (-qx, qy), (-qx, -qy), (qx, -qy))):
        start = quadrant * math.pi / 2
        yield cx + radius * math.cos(start), sign * (cy + radius * math.sin(start))
        if outside:
            for i in range(n):
                t = start + (i + 0.5) * angle
                yield cx + tangent_radius * math.cos(t), sign * (cy + tangent_radius * math.sin(t))
        else:
            for i in range(1, n):
                t = start + i * angle
                yield cx + radius * math.cos(t), sign * (cy + radius * math.sin(t))
        end = start + math.pi / 2
        yield cx + radius * math.cos(end), sign * (cy + radius * math.sin(end))
    yield a, 0.0


def _pocket(a, b, r, pitch):
    """Clear the medial segment, then grow concentric contours from it."""
    end = min(a, b)
    x0, y0 = a - end, b - end
    yield -x0, -y0
    if x0 > EPS or y0 > EPS:
        yield x0, y0
    if y0 > EPS:
        yield 0.0, 0.0
    count = math.ceil(end / pitch)
    if count > MAX_MOVES:
        raise ValueError("Cep için çok fazla tur gerekiyor. Yanal adımı büyütün.")
    for i in range(1, count + 1):
        t = end * i / count
        yield from _outline(x0 + t, y0 + t, max(0.0, r - end + t))


def _fmt(value):
    return f"{value:.6f}".rstrip("0").rstrip(".") or "0"


def _rounded(value):
    return round(value, 6) or 0.0


def _facing(a,b,radius,pitch):
    # Raster over the bounding rectangle. All entries and reversals are beyond the stock.
    rows=max(1,math.ceil(2*b/pitch))
    if rows*2+2>MAX_MOVES:raise ValueError('Alın frezeleme için yanal adımı büyütün.')
    edge=a+radius+1.
    for i in range(rows+1):
        y=-b+i*(2*b/rows)
        side=edge if i%2 else -edge
        yield side,y
        yield -side,y


def checked(model, setup, cfg, blank=None):
    """Render a draft only after checking the generated path against the setup."""
    plan=generate(model,setup,blank)
    return postprocess(plan,setup,cfg,plan.get('blank44',model['stock']))


def postprocess(plan, setup, cfg, stock):
    import audit
    profile=audit.profile(cfg)
    audit.enforce(cfg,setup,plan,stock)
    result=_render(plan,setup,cfg,profile)
    # Rename only the output after all controller-specific formatting and checks.
    if cfg and 'extension43' in cfg:
        result['extension']=cfg['extension43']
    return result


def _render(plan, setup, cfg, profile):
    import audit
    if profile=='generic':return plan
    if profile in audit.library39.POSTS:
        import output39
        return output39.process(plan,setup,cfg)
    # These are presentation profiles for the same absolute G0/G1 path.
    # No controller code, offsets, startup moves or machine limits come
    # from the project file. Never accept raw G-code as part of a profile.
    lines=plan['gcode'].splitlines()
    lines[1]=f"(EKSEN - {profile.upper()} METRIC DRAFT - NOT MACHINE READY)"
    holder=cfg['holder']
    lines[2:2]=[
        '(FIRST APPROACH AND MACHINE BODY NOT CHECKED)',
        f"(HOLDER MAX DIA {_fmt(holder['diameter'])} MM - MIN STICKOUT {_fmt(holder['stickout'])} MM)",
        f"(FIXTURE BOXES {len(cfg.get('bars',[]))} - EXTRA GAP {_fmt(cfg['gap'])} MM)" if cfg.get('bars')
        else '(NO FIXTURES MODELED - VERIFY CLAMPING)',
    ]
    import controllers39
    if profile in controllers39.FAMILIES:
        code=controllers39.render(lines,cfg,plan)
        if profile==controllers39.heiden40.KEY:
            plan.update(sourceGcode=plan['gcode'], filename=controllers39.heiden40.basename(cfg['programNumber'])+'.h')
        plan.update(post=profile,extension=controllers39.FAMILIES[profile]['extension'],gcode=code,
                    postCheck='linear-path-match', machineValidated=False)
        return plan
    if profile in ('mach3','iso','edingcnc'):
        import posts38
        if profile=='mach3':
            lines.insert(lines.index('G54')+1,'G61')
        fmt=posts38.options(cfg)
        code=posts38.render(lines,cfg)
        if profile=='edingcnc':
            import output39
            # Re-read the exact bytes used by preview, single export and jobs.
            report=output39.verify(code,profile,None,plan,setup)
            plan.update(check39=report,postCheck='linear-path-match',machineValidated=False)
        plan.update(post=profile,extension=fmt['extension'],gcode=code)
        return plan
    if profile=='grbl':
        # Stream plain ASCII blocks without tape delimiters.
        compact=[]
        for line in lines[1:-1]:
            if line.startswith('(') and line.endswith(')') and len(line)>79:
                compact.extend('('+part+')' for part in textwrap.wrap(line[1:-1],77))
            else:compact.append(line)
        lines=compact
        lines[-1]='M2'
        if any(len(line)>79 for line in lines):
            raise ValueError('GRBL taslağında bir satır 79 karakteri aştı.')
    elif profile=='linuxcnc':
        # Explicit exact-path mode; time estimate still ignores acceleration.
        lines.insert(lines.index('G54')+1,'G61')
    else:raise ValueError('NC taslak biçimi desteklenmiyor.')
    plan.update(post=profile,gcode='\n'.join(lines)+'\n')
    return plan


def generate(model, cam, blank=None):
    """Return a preview and matching generic G-code, or a Turkish ValueError.

    Each move is [X, Y, Z, mode] with its mode applying to the segment ending
    at that point. The first point is the nominal datum at safe height. Length
    counts feed travel below the top plane, including repeated pecks. Timing
    includes air feeds and rapids after the first point, ignoring acceleration.
    """
    if not isinstance(model, dict) or not isinstance(cam, dict) or not isinstance(model.get("stock"), dict):
        raise ValueError("Model ve CAM ayarlarını kontrol edin.")
    stock = model["stock"]
    if stock.get("type") not in ("rect", "disc"):
        raise ValueError("Bu parça için CAM desteklenmiyor.")
    size = _shape(stock, stock["type"])
    thickness = _number(stock, "t", "Malzeme kalınlığı")
    blank = blank44.validate(blank, stock)
    op = cam.get("op")
    if op not in ("profile", "pocket", "drill", "face", "spot", "millbore", "seat", "sink", "engrave"):
        raise ValueError("Cep, delik veya dış kontur seçin.")
    tool = _number(cam, "tool", "Takım çapı", 0.01, 1000, 6)
    stepdown = _number(cam, "stepdown", "Paso derinliği", 0.001, 10000, 2)
    safe = _number(cam, "safe", "Güvenli Z", 0.01, 1000, 5)
    if blank and _rounded(safe) <= blank['top']:
        raise ValueError('Güvenli Z, kütüğün üst yüzeyinden yüksek olmalı.')
    feed = _number(cam, "feed", "İlerleme", 0.01, 100000, 600)
    plunge = _number(cam, "plunge", "Dalma hızı", 0.01, 100000, 150)
    rpm = _number(cam, "rpm", "Devir", 1, 200000, 10000)
    if not rpm.is_integer():
        raise ValueError("Devir tam sayı olmalı.")
    allowance = _number(cam, "allowance", "Yan pay", 0, 10000, 0)
    etch=op=="engrave"
    face=op=="face"
    spot=op=="spot"
    seat,sink=op=='seat',op=='sink'
    if sink:
        tip_angle=_number(cam,'angle','Havşa tepe açısı',10,170)
        nose=_number(cam,'nose','Düz uç çapı',0,tool)
    if blank and face:
        skin = blank['top']
        if not skin:
            raise ValueError('Alın frezeleme için kütükte pozitif üst pay tanımla.')
    else:
        skin=_number(cam,'skin','Üst stok payı' if face else 'Punta derinliği',.001,1000,.5) if face or spot else 0
    if face and safe<=skin:
        raise ValueError('Güvenli Z, üst stok payından büyük olmalı.')
    if op in ("spot","drill","face","sink","seat","engrave") and allowance:
        raise ValueError("Bu işlemde yan pay sıfır olmalı.")
    pitch = 0.0
    if op in ("pocket","face","millbore","seat"):
        pitch = tool * _number(cam, "stepover", "Yanal adım (%)", 1, 80, 40) / 100
    offset = tool / 2 + allowance
    jobs = []
    if etch:
        import engraving
        if cam.get("target")!="all":raise ValueError("Yazı için üst yüzü kullanın.")
        depth=_number(cam,"skin","Kazıma derinliği",.001,thickness-.05)
        traces=engraving.strokes(model,cam,size,tool)
        jobs=[(0,0,depth,size) for _ in traces]
    elif op in ("profile","face"):
        if cam.get("target","all")!="all":raise ValueError('Bu işlem tüm parçaya uygulanır.')
        if blank and face:
            # Facing alone spans the whole raw envelope. Feature and contour
            # coordinates remain relative to the finished part at G54.
            jobs.append((blank['x'], blank['y'], skin, _shape(blank,blank['type'])))
        else:
            jobs.append((0, 0, skin if face else thickness, size))
    else:
        features = model.get("features", [])
        target = cam.get("target", "all")
        if not isinstance(target, str) or not target:
            raise ValueError("Bir hedef seçin.")
        matched = op == "drill" and target == "matched"
        if not isinstance(features, list) or len(features) > MAX_TARGETS:
            raise ValueError(f"En fazla {MAX_TARGETS} unsur işlenebilir.")
        kind = "hole" if op in ("drill","spot","millbore","seat","sink") else "pocket"
        for f in features:
            if not isinstance(f, dict):
                raise ValueError("Geçersiz parça unsuru.")
            if f.get("type") != kind or (not matched and target != "all" and target != f.get("id")):
                continue
            if matched and abs(_number(f, "d", "Delik çapı") - tool) > EPS:
                continue
            x = _number(f, "x", "X konumu", -100000, 100000)
            y = _number(f, "y", "Y konumu", -100000, 100000)
            if not isinstance(f.get("through", False), bool):
                raise ValueError("Boydan boya seçimini kontrol edin.")
            depth = thickness if f.get("through") else _number(f, "depth", "Derinlik", 0.001, thickness)
            a, b, r = shape = _shape(f, kind)
            if not _inside(size, shape, x, y):
                raise ValueError("Seçilen unsur parça sınırlarını aşıyor.")
            if seat:
                if not f.get('steps'):continue
                for section in f['steps']:
                    rr=section['d']/2
                    if tool/2>=rr-EPS:raise ValueError('Freze en dar havşadan küçük olmalı.')
                    jobs.append((x,y,section['depth'],(rr,rr,rr)))
                continue
            if sink:
                form=f.get('sink')
                if not form:continue
                if tool+EPS<form['d'] or nose>=f['d']-EPS:
                    raise ValueError('Takım havşayı kapsamalı, düz ucu ana delikten küçük olmalı.')
                if abs(tip_angle-form['angle'])>.001:
                    raise ValueError(f"Bu delik için {form['angle']:g}° havşa takımı seçin.")
                # The tip projects past the conical seat and into a pre-existing hole.
                depth=(form['d']-nose)/(2*math.tan(math.radians(tip_angle/2)))
                if depth>f['depth']+EPS:raise ValueError('Havşa ucu ana delik tabanını geçer. Uç çapını kontrol edin.')
            elif spot:
                if tool>2*r+EPS or skin>depth+EPS:
                    raise ValueError("Punta çapı veya derinliği seçili deliği aşıyor.")
                depth=skin
            elif op=="millbore" and offset>=r-EPS:
                raise ValueError("Freze çapı ve iki yan payın toplamı delik çapından küçük olmalı.")
            elif op == "drill":
                if abs(tool - 2 * r) > EPS:
                    raise ValueError(f"Bu delik için Ø{_fmt(2*r)} mm matkap seçin. Farklı çapları ayrı işleyin.")
            elif r + EPS < offset:
                raise ValueError(
                    f"Cep köşesi R{_fmt(r)} mm. Bu takım ve yan pay için en az R{_fmt(offset)} mm gerekli."
                )
            jobs.append((x, y, depth, shape))
        if not jobs:
            if seat or sink:raise ValueError('Uygun havşa bulunamadı.')
            if matched:
                raise ValueError(f"Ø{_fmt(tool)} mm takım çapında delik bulunamadı.")
            raise ValueError("İşlenecek delik seçin." if op == "drill" else "İşlenecek cep seçin.")
        if not seat and not matched and target != "all" and len(jobs) != 1:
            raise ValueError("Tek bir geçerli unsur seçin.")

    passes = sum(math.ceil(depth / stepdown - EPS) for _, _, depth, _ in jobs)
    if passes > MAX_PASSES:
        raise ValueError("Çok fazla paso gerekiyor. Paso derinliğini veya unsur sayısını kontrol edin.")
    moves = [[0.0, 0.0, _rounded(safe), "rapid"]]
    length = 0.0
    seconds = 0.0
    operation = {"profile": "OUTSIDE PROFILE", "drill": "PECK DRILL", "pocket": "POCKET", "face":"FACING", "spot":"SPOT DRILL", "millbore":"CIRCULAR POCKET","seat":"COUNTERBORE","sink":"COUNTERSINK","engrave":"TEXT ENGRAVING"}[op]
    cutter = "COUNTERSINK" if sink else "DRILL" if op in ("drill","spot") else "CENTER CUT END MILL"
    a, b, r = size
    lines = [
        "%",
        "(EKSEN - GENERIC METRIC PREVIEW - NOT MACHINE READY)",
        f"({operation} - {_fmt(tool)} MM {cutter})",
        f"(PART {_fmt(2*a)} X {_fmt(2*b)} X {_fmt(thickness)} MM)",
        "(G54 XY CENTER - Z0 PART TOP - CHECK TOOL Z OFFSET)",
        "(MANUAL TOOL SETUP - CHECK FIXTURES TRAVEL AND CLEARANCE)",
        "(ABSOLUTE TOOL CENTERS - NO CONTROLLER CUTTER COMPENSATION)",
    ]
    warnings = []
    if blank:
        lines.extend(blank44.comments(blank))
        if blank['top'] and not face:
            lines.append('(FACE RAW STOCK TO Z0 BEFORE THIS OPERATION)')
            warnings.append('Bu işlemden önce kütüğün üst yüzeyi Z0 seviyesine kadar alınmış olmalı.')
        if blank['t'] - blank['top'] > thickness + EPS:
            lines.append('(BOTTOM STOCK REMAINS BELOW FINISHED PART)')
            warnings.append('Alt pay bu bağlamada kalır. İşlemler bitmiş parçanın alt yüzeyini geçmez.')
    if sink:
        lines.append(f"(PRE-DRILLED HOLE REQUIRED - TIP DIA {_fmt(nose)} - INCLUDED ANGLE {_fmt(tip_angle)} DEG)")
    elif face:
        lines.append(f"(FACE RAW STOCK FROM Z+{_fmt(skin)} TO FINISHED PART Z0)" if blank else
                     f"(START STOCK TOP Z+{_fmt(skin)} - FINISHED PART Z0 - XY STOCK EQUAL TO PART BOUNDS)")
    elif op not in ("drill","spot"):
        lines.append(f"(XY WALL ALLOWANCE {_fmt(allowance)} MM)")
    if op == "profile":
        lines.append("(OUTER TOOLPATH BEYOND PART - VERIFY RAW STOCK AND HOLDING - NO TABS)")
    if op in ("drill","spot"):
        lines.append("(DEPTH IS DRILL TIP - NO POINT LENGTH COMPENSATION)")
        lines.append(f"({len(jobs)} DRILL LOCATIONS)")
    if not face and any(depth >= thickness - EPS for _, _, depth, _ in jobs):
        lines.append("(Z ENDS AT NOMINAL PART BOTTOM - NO BREAKTHROUGH ALLOWANCE)")
    lines += ["G21", "G17", "G90", "G94", "G40", "G80", "G54",
              f"G0 Z{_fmt(safe)}", "G0 X0 Y0", f"M3 S{int(rpm)}"]

    def move(x, y, z, mode):
        nonlocal length, seconds
        x, y, z = _rounded(x), _rounded(y), _rounded(z)
        px, py, pz, _ = moves[-1]
        if x == px and y == py and z == pz:
            return
        if len(moves) >= MAX_MOVES:
            raise ValueError("Takım yolu 50.000 hareketi aşıyor. Paso ve yanal adımı kontrol edin.")
        if mode == "rapid":
            if z != _rounded(safe) or (z != pz and (x != px or y != py)):
                raise ValueError("Güvenli Z hareketi doğrulanamadı.")
            lines.append(f"G0 Z{_fmt(z)}" if z != pz else f"G0 X{_fmt(x)} Y{_fmt(y)}")
            rate = RAPID_RATE
        elif mode == "plunge":
            lines.append(f"G1 Z{_fmt(z)} F{_fmt(plunge)}")
            rate = plunge
            length += max(0, min(skin if face else 0.0, pz) - z)
        else:
            lines.append(f"G1 X{_fmt(x)} Y{_fmt(y)} F{_fmt(feed)}")
            rate = feed
            length += math.hypot(x - px, y - py)
        seconds += 60 * math.dist((px, py, pz), (x, y, z)) / rate
        moves.append([x, y, z, mode])

    for index,(x, y, depth, (a, b, r)) in enumerate(jobs):
        count = math.ceil(depth / stepdown - EPS)
        for layer in range(1, count + 1):
            z = -depth if layer == count else -layer * stepdown
            if etch:
                path=iter(traces[index])
            elif face:
                z+=skin
                path=_facing(a,b,tool/2,pitch)
            elif op == "profile":
                # Guard against coordinate rounding at tangent points.
                gap = offset + 0.000002
                path = _outline(a + gap, b + gap, r + gap, outside=True)
            elif op in ("pocket","millbore","seat"):
                path = _pocket(max(0, a - offset), max(0, b - offset), max(0, r - offset), pitch)
            else:
                path = iter([(0, 0)])
            sx, sy = next(path)
            move(x + sx, y + sy, safe, "rapid")
            move(x + sx, y + sy, z, "plunge")
            for dx, dy in path:
                move(x + dx, y + dy, z, "cut")
            move(moves[-1][0], moves[-1][1], safe, "rapid")

    lines += ["M5", "M30", "%"]
    result = {"moves": moves, "gcode": "\n".join(lines) + "\n",
              "length": round(length, 4), "seconds": round(seconds, 4), "passes": passes}
    if blank:
        result.update(blank44=blank, warnings=warnings)
    return result
