"""SINUMERIK 828D / 840D sl native-language, single-tool MPF drafts.

Siemens Fundamentals programming manual A5E40869423, chapters 3, 7–10:
https://cache.industry.siemens.com/dl/files/380/109748380/att_923031/v1/840Dsl_828D_fundamentals_progr_man_0517_en-US.pdf
G710 sets metric dimensions *and* feed units. Keep G94, interpolated rapids
(RTLION) and exact stop (G60). Plain MPF file, not a serial tape archive.
No D or T selection, machine-coordinate move or automatic reference return.
"""
import cam

EXTENSION = "mpf"
_OPERATIONS = {
    "profile": "OUTSIDE PROFILE", "pocket": "POCKET", "drill": "PECK DRILL", "face": "FACING",
    "spot": "SPOT DRILL", "millbore": "CIRCULAR POCKET", "seat": "COUNTERBORE",
    "sink": "COUNTERSINK", "engrave": "TEXT ENGRAVING", "surface37": "3D SURFACE FINISH",
    "rough37": "Z LEVEL ROUGHING", "contour37": "FREEFORM CONTOUR", "pocket37": "FREEFORM POCKET",
}
_PREAMBLE = ("G710", "G17", "G90", "G94", "G40", "G54", "G60", "RTLION")


def _require(ok):
    if not ok:
        raise ValueError("SINUMERIK taslağı için takım yolu ve işlem ayarları eşleşmiyor.")


def _blocks(moves, setup, solid):
    """Regenerate movement from the verified points. Never emit text from a job."""
    safe = cam._rounded(cam._number(setup, "safe", "Güvenli Z", .01, 1000, 5))
    rpm = cam._number(setup, "rpm", "Devir", 1, 200000, 10000)
    feed = cam._number(setup, "feed", "İlerleme", .01, 100000, 600)
    plunge = cam._number(setup, "plunge", "Dalma", .01, 100000, 150)
    _require(rpm.is_integer())
    fmt = cam._fmt
    _require(type(moves) is list and 3 <= len(moves) <= cam.MAX_MOVES)
    _require(moves[0] == [0, 0, safe, "rapid"])
    yield "G0 Z" + fmt(safe)
    yield "G0 X0 Y0"
    yield f"M3 S{int(rpm)}"
    px, py, pz = 0, 0, safe
    entered = False
    for point in moves[1:]:
        _require(type(point) is list and len(point) == 4)
        x, y, z, kind = point
        _require(all(type(v) in (int, float) and -1e6 <= v <= 1e6
                     and v == cam._rounded(v) for v in (x, y, z)))
        if kind == "rapid":
            _require(z == safe and (pz == safe or (x, y) == (px, py)))
            yield f"G0 Z{fmt(z)}" if z != pz else f"G0 X{fmt(x)} Y{fmt(y)}"
        elif kind == "plunge":
            _require(pz == safe and z < safe and (x, y) == (px, py))
            entered = True
            yield f"G1 Z{fmt(z)} F{fmt(plunge)}"
        else:
            _require(kind == "cut" and max(z, pz) < safe and (solid or z == pz))
            zword = f" Z{fmt(z)}" if solid else ""
            rate = min(feed, plunge) if z < pz else feed
            yield f"G1 X{fmt(x)} Y{fmt(y)}{zword} F{fmt(rate)}"
        px, py, pz = x, y, z
    _require(entered and pz == safe)
    yield "M5"
    yield "M30"


def render(post, plan, setup, program):
    """Produce an ASCII MPF draft for checking in a controller-specific simulator."""
    if post != "siemens39" or type(program) is not int or not 1 <= program <= 7999:
        raise ValueError("SINUMERIK biçimini ve 1–7999 arasındaki program numarasını kontrol et.")
    _require(isinstance(setup, dict) and isinstance(plan, dict))
    op = setup.get("op")
    _require(type(op) is str and op in _OPERATIONS)
    diameter = cam._number(setup, "tool", "Takım çapı", .01, 1000, 6)
    body = list(_blocks(plan.get("moves"), setup, op.endswith("37")))
    # A mismatch must stop export instead of silently processing a different job.
    code = plan.get("gcode")
    _require(type(code) is str)
    lines = code.splitlines()
    tag = f"{_OPERATIONS[op]} - {cam._fmt(diameter)} MM"
    _require(any(line.startswith("(" + tag + " ") and line.endswith(")") for line in lines))
    source = [s for s in lines if not (s.startswith("(") and s.endswith(")"))]
    _require(source == ["%", "G21", "G17", "G90", "G94", "G40", "G80", "G54", *body, "%"])
    header = [
        f"; EKSEN{program:04d}.MPF - SINUMERIK DRAFT - NOT MACHINE READY",
        "; 828D / 840D SL - NATIVE SIEMENS MODE - MM - SINGLE TOOL",
        f"; {tag} TOOL DIA",
        "; VERIFY MANUAL TOOL SETUP AND ACTIVE TOOL LENGTH OFFSET",
        "; CHECK G54 TOP CENTER, STOCK, CLAMPS AND INITIAL APPROACH",
        "; CONFIRM START MODES - NO ACTIVE CYCLES OR TRANSFORMS",
    ]
    if op == "surface37":
        header.append("; BALL END MILL - PRE-ROUGH STOCK BEFORE FINISHING")
    if op in ("profile", "contour37"):
        header.append("; NO HOLDING TABS - VERIFY WORKHOLDING AND DEPTH")
    if op in ("drill", "spot"):
        header.append("; CHECK DRILL POINT LENGTH - DEPTH IS AT TOOL TIP")
    if op in ("seat", "sink"):
        header.append("; CHECK PRE-DRILLED HOLE AND CUTTER GEOMETRY")
    if op == "face":
        header.append("; Z0 IS THE FINISHED SURFACE - CHECK STOCK ABOVE IT")
    return "\n".join((*header, *_PREAMBLE, *body)) + "\n"
