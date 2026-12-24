"""Single-tool CAM draft bridge for the installed FreeCAD 26.3 machine posts.

Use only the per-block converters. A full CAM job could add homing, automatic
tool changes, offsets, canned cycles or postamble movements not checked by
Eksen. Machine objects are fresh and contain no macros or user overrides.
The planner and this bridge preserve six decimal places in mm and mm/min.
A controller's resolution, supported decimal places and range may differ.
These files are for review, not certified programs. TNC assumes the operator
has already established a Z tool and an active datum matching Eksen's G54.
No preset number is inferred. On TNC 640, TOOL CALL S... only changes speed
(Klartext manual 892903-2A, p. 136). Standalone M functions: pp. 232-233.
"""
import re

import cam

_LABELS = {'fanuc39': 'FANUC', 'haas39': 'HAAS NGC', 'tnc39': 'HEIDENHAIN TNC'}
_MODES = ('G21', 'G17', 'G90', 'G94', 'G40', 'G80', 'G54')
_SOLID = ('surface37', 'rough37', 'contour37', 'pocket37')
_FLAT = ('profile', 'pocket', 'drill', 'face', 'spot', 'millbore', 'seat', 'sink', 'engrave')
_INVALID = 'Takım yolu ve işlem bilgileri eşleşmedi. Yolu yeniden hesapla.'


def _processor(post):
    # Import only the selected, installed FreeCAD module. A project may not
    # choose a filesystem path or a Python module.
    if post == 'fanuc39':
        from Path.Post.scripts.fanuc_post import FanucPost as Controller
    elif post == 'haas39':
        from Path.Post.scripts.haas_post import HaasPost as Controller
    elif post == 'tnc39':
        from Path.Post.scripts.heidenhain_post import HeidenhainPost as Controller
    else:
        raise ValueError('Bu kontrolcü için FreeCAD dönüştürücüsü yok.')
    from Machine.models.machine import Machine, OutputUnits
    processor = Controller(None)
    processor._machine = Machine()
    processor.apply_configuration_bundle({})
    processor.values.update(OUTPUT_UNITS=OutputUnits.METRIC, AXIS_PRECISION=6,
                            FEED_PRECISION=6, SPINDLE_DECIMALS=0, RAPID_FEED_RATE=0,
                            COMMAND_SPACE=' ', FIXTURE_OUTPUT='none')
    return processor


def _require(ok):
    if not ok:
        raise ValueError(_INVALID)


def _blocks(plan, setup):
    """Construct a closed set of absolute moves and compare with the planner."""
    op = setup.get('op')
    _require(op in _FLAT or op in _SOLID)
    moves = plan.get('moves')
    _require(isinstance(moves, list) and 3 <= len(moves) <= cam.MAX_MOVES)
    safe = cam._rounded(cam._number(setup, 'safe', 'Güvenli Z', .01, 1000, 5))
    feed = cam._number(setup, 'feed', 'İlerleme', .01, 100000, 600)
    plunge = cam._number(setup, 'plunge', 'Dalma', .01, 100000, 150)
    rpm = cam._number(setup, 'rpm', 'Devir', 1, 200000, 10000)
    _require(rpm.is_integer())
    for point in moves:
        _require(isinstance(point, (list, tuple)) and len(point) == 4)
        _require(all(type(v) in (int, float) and -200000 <= v <= 200000 and
                     v == round(v, 6) for v in point[:3]))
    _require(tuple(moves[0]) == (0, 0, safe, 'rapid') and tuple(moves[-1][2:]) == (safe, 'rapid'))
    yield 'G0', dict(Z=safe)
    yield 'G0', dict(X=0, Y=0)
    yield 'M3', dict(S=int(rpm))
    entered = False
    for previous, point in zip(moves, moves[1:]):
        x, y, z, kind = point
        px, py, pz = previous[:3]
        if kind == 'rapid':
            _require(z == safe and (z == pz or (x, y) == (px, py)))
            yield 'G0', dict(Z=z) if z != pz else dict(X=x, Y=y)
        elif kind == 'plunge':
            _require((px, py, pz) == (x, y, safe) and z < pz)
            entered = True
            yield 'G1', dict(Z=z, F=plunge)
        else:
            _require(kind == 'cut' and entered and pz < safe and z < safe)
            if op in _SOLID:
                yield 'G1', dict(X=x, Y=y, Z=z, F=min(feed, plunge) if z < pz else feed)
            else:
                _require(z == pz)
                yield 'G1', dict(X=x, Y=y, F=feed)
    _require(entered)
    yield 'M5', {}


def _render(post, plan, setup, program):
    from Path import Command
    processor = _processor(post)
    tnc = post == 'tnc39'
    tool = cam._number(setup, 'tool', 'Takım çapı', .01, 1000, 6)
    op = setup.get('op')
    _require(op in _FLAT or op in _SOLID)
    notes = [
        f'EKSEN - {_LABELS[post]} METRIC DRAFT - NOT MACHINE READY',
        f'{op.upper()} - TOOL DIA {cam._fmt(tool)} MM - MANUAL SINGLE TOOL',
        'CHECK WORK DATUM AND ACTIVE TOOL LENGTH OFFSET',
        'VERIFY APPROACH FIXTURES CLEARANCE AND INPUT RESOLUTION',
        'XYZ AND FEED AT SIX DECIMALS - VERIFY CONTROLLER SUPPORT',
    ]
    if op == 'surface37':
        notes.append('BALL END FINISH - PRE-ROUGH STOCK BEFORE FINISHING')
    if op in ('profile', 'contour37'):
        notes.append('CHECK WORKHOLDING - OUTSIDE CONTOUR WITHOUT TABS')
    if tnc:
        notes.append('ACTIVE DATUM MUST MATCH EKSEN G54 - VERIFY Z TOOL AXIS')
        lines = [f'BEGIN PGM EKS{program:04d} MM'] + ['; ' + s for s in notes]
    else:
        number = f'O{program:05d}' if post == 'haas39' else f'O{program:04d}'
        lines = ['%', number] + ['(' + s + ')' for s in notes] + list(_MODES)
    # Compare the planner's compact codes, never pass any of their strings to
    # FreeCAD. The unnumbered metric preview remains the interchange reference.
    raw = plan.get('gcode')
    _require(isinstance(raw, str) and len(raw) <= 8_000_000)
    source = iter(s for s in raw.splitlines() if not re.fullmatch(r'\([^()]*\)', s))
    for expected in ('%', *_MODES):
        _require(next(source, None) == expected)
    for word, data in _blocks(plan, setup):
        text = word + ''.join(f' {key}{cam._fmt(value)}' for key, value in data.items())
        _require(next(source, None) == text)
        if 'F' in data:
            # Path.Command feed values are mm/s. Round exactly as the planner
            # did before conversion to avoid a second half-way rounding.
            data['F'] = float(cam._fmt(data['F'])) / 60
        block = processor.convert_command_to_gcode(Command(word, data))
        _require(type(block) is str and block.isascii())
        if word in ('G0', 'G1'):
            coords = [f'{k}{v:+.6f}' if tnc else f'{k}{v:.6f}'
                      for k, v in data.items() if k in 'XYZ']
            rate = f"F{data['F']*60:.6f}" if word == 'G1' else 'FMAX'
            expected = (['L', *coords, 'R0', rate] if tnc else
                        [word, *coords] + ([rate] if word == 'G1' else []))
            _require(block == ' '.join(expected))
        else:
            _require(block == (f"TOOL CALL S{data['S']}\nM3" if tnc and word == 'M3' else text))
        lines.extend(block.splitlines())
    _require(list(source) == ['M30', '%'])
    if tnc:
        lines.append(f'END PGM EKS{program:04d} MM')
        lines = [f'{i} {s}' for i, s in enumerate(lines)]
    else:
        lines.extend(['M30', '%'])
    return '\r\n'.join(lines) + '\r\n'


def render(post, plan, setup, program):
    """Render a freshly audited generic Eksen path, without changing the plan."""
    if not isinstance(post, str) or post not in _LABELS:
        raise ValueError('Geçersiz FreeCAD kontrolcüsü.')
    if type(program) is not int or not 1 <= program <= 7999:
        raise ValueError('Program numarası 1–7999 arasında olmalı.')
    _require(isinstance(plan, dict) and isinstance(setup, dict))
    try:
        return _render(post, plan, setup, program)
    except ValueError:
        raise
    except Exception as error:
        raise ValueError(f'{_LABELS[post]} için FreeCAD CAM dönüştürücüsü çalışmadı. '
                         'FreeCAD 26.3 ve kontrolcü modülünü doğrula.') from error
