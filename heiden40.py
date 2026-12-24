"""TNC 640 Klartext review drafts using the installed FreeCAD formatter.

Only uses formatting primitives; FreeCAD's complete export interprets tool objects,
automatically starts the spindle on the first rapid, and may omit repeated blocks.
Eksen retains control of the checked block order and rejects any replay mismatch.
"""
from decimal import Decimal
from importlib.util import find_spec, module_from_spec, spec_from_file_location
import re

KEY = 'heidenhain_tnc640'
ERR = 'TNC 640 taslağında hareket, takım, ilerleme veya blok sırası korunmadı.'
COMMENT = 'NOT MACHINE READY - VERIFY DATUM TOOL AND FIRST APPROACH'
WORD = re.compile(r'([XYZ])([+-]?[0-9]{1,9}(?:\.[0-9]{1,6})?)')
FEED = re.compile(r'F([0-9]{1,9}(?:\.[0-9]{1,6})?)')
MAX_BLOCKS = 50120


def tool_number(cfg):
    n = cfg.get('toolNumber')
    if type(n) is not int or not 1 <= n <= 999:
        raise ValueError('TNC 640 için takım tablosundan 1–999 arası takım numarası gir.')
    return n


def basename(n):
    return f'EKSEN{n:04d}'


def _backend():
    # Separate instance: the upstream formatter stores modal state in globals.
    last = None
    for target in ('Path.Post.scripts.heidenhain_legacy_post',
                   'Path.Post.scripts.heidenhain_post'):
        try:
            spec = find_spec(target)
            if not spec or not spec.origin:
                raise ImportError(target)
            copy = spec_from_file_location('_eksen_freecad_heiden40', spec.origin)
            mod = module_from_spec(copy)
            copy.loader.exec_module(mod)
            if not all(callable(getattr(mod, k, None)) for k in ('HEIDEN_Line', 'HEIDEN_Numberize')):
                raise ImportError(target)
            break
        except (ImportError, OSError, AttributeError, ValueError) as exc:
            last = exc
    else:
        raise ValueError('Bu FreeCAD kurulumunda Eksen’in kullanabileceği Heidenhain postu yok.') from last
    mod.MACHINE_USE_FMAX = True
    mod.MACHINE_SKIP_PARAMS = False
    mod.G_FUNCTION_STORE['G91'] = False
    mod.AXIS_DECIMALS = mod.FEED_DECIMALS = 6
    mod.LINENUMBERS, mod.STARTLINENR, mod.LINENUMBER_INCREMENT = True, 0, 1
    return mod


def _decode(code, name, tool, rpm):
    lines = code.splitlines()
    if not 10 <= len(lines) <= MAX_BLOCKS:
        raise ValueError(ERR)
    body = []
    for i,line in enumerate(lines):
        head = f'{i} '
        if not line.isascii() or not line.startswith(head) or len(line) > 120:
            raise ValueError(ERR)
        body.append(line[len(head):])
    if body[:3] != [f'BEGIN PGM {name} MM', '; '+COMMENT, f'TOOL CALL {tool} Z S{rpm}']:
        raise ValueError(ERR)
    if body[5] != 'M3' or body[-3:] != ['M5','M30',f'END PGM {name} MM']:
        raise ValueError(ERR)
    moves = []
    for line in body[3:5] + body[6:-3]:
        ws = line.split(' ')
        if len(ws) < 4 or ws[0] != 'L' or ws[-2] != 'R0':
            raise ValueError(ERR)
        axes = [WORD.fullmatch(w) for w in ws[1:-2]]
        if any(w is None for w in axes):
            raise ValueError(ERR)
        dims = ''.join(w[1] for w in axes)
        vals = tuple(Decimal(w[2]) for w in axes)
        if ws[-1] == 'FMAX':
            if dims not in ('XY','Z'):
                raise ValueError(ERR)
            moves.append(('G0',dims,vals))
        else:
            feed = FEED.fullmatch(ws[-1])
            if not feed or Decimal(feed[1]) <= 0 or dims not in ('XY','Z','XYZ'):
                raise ValueError(ERR)
            moves.append(('G1',dims+'F',vals+(Decimal(feed[1]),)))
    return moves


def render(expected, cfg, tool, name):
    fc = _backend()
    rpm = str(int(expected[2][2][0]))
    body = [f'BEGIN PGM {name} MM','; '+COMMENT,f'TOOL CALL {tool} Z S{rpm}']
    for i, (op, axes, vals) in enumerate(expected):
        if i == 2:
            body.append('M3')
            continue
        params = {a: float(v) for a,v in zip(axes,vals) if a in 'XYZ'}
        # Retain explicitly supplied axes even if a preview block repeats a point.
        for axis in params:
            fc.MACHINE_LAST_POSITION[axis] = float('inf')
        line = fc.HEIDEN_Line(params, '0', float(vals[-1]) if op=='G1' else 0,
                              op=='G0', '', i+1)
        if not isinstance(line, str):
            raise ValueError(ERR)
        # Legacy formatter emits a dangling, parameterless M word for an empty M.
        body.append(line.removesuffix(' M'))
    body.extend(['M5', 'M30', f'END PGM {name} MM'])
    code = fc.HEIDEN_Numberize(body)
    if _decode(code, name, tool, rpm) != expected[:2] + expected[3:]:
        raise ValueError(ERR)
    return code
