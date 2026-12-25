"""Eksen single-spool G-code profiles for a clean, textured PEI plate.

The P1S profile is experimental. It assumes a clean nozzle and an external
spool already loaded to the nozzle. It never invokes the cutter or AMS,
changes motor current, disables endstops, or saves calibration to flash.
"""

import math


_LIMIT = {'cc': 256, 'p1s': 250}
_TEMPERATURES = {
    'cc': {'PLA': (215, 210, 55), 'PETG': (245, 240, 70), 'ABS': (255, 250, 95)},
    'p1s': {'PLA': (220, 215, 55), 'PETG': (245, 240, 70), 'ABS': (255, 250, 95)},
}
_COOLING = {'PLA': {1: 135, 2: 255}, 'PETG': {2: 65, 3: 100}, 'ABS': {}}
_AREA = math.pi * (1.75 / 2) ** 2


def temps(o):
    """Return the first and subsequent nozzle temperatures, then bed temperature."""
    try:
        return _TEMPERATURES[o['printer']][o['material']]
    except KeyError:
        raise ValueError('Yazıcı veya filament profili bulunamadı.') from None


def _prime_path(printer, bounds):
    """Find a 120 mm outbound and 90 mm return track clear of the first layer."""
    x0, y0, x1, y1 = bounds
    if not (-0.001 <= x0 < x1 <= 256.001 and -0.001 <= y0 < y1 <= 256.001):
        raise ValueError('İlk katman tabla sınırlarının dışında.')
    # Stay out of the P1S cutter corner and CC front-right exclusion. Search
    # front left first, then front right, both sides and finally the rear.
    # Each candidate is a start, travel direction and normal pointing inward.
    for x, y, dx, dy, nx, ny in (
        (5 if printer == 'cc' else 23, 3, 1, 0, 0, 1),
        (241, 3, -1, 0, 0, 1),
        (4, 34, 0, 1, 1, 0), (252, 34, 0, 1, -1, 0),
        (5, 252, 1, 0, 0, -1), (251, 252, -1, 0, 0, -1),
    ):
        points = tuple((x + dx * distance + nx * gap, y + dy * distance + ny * gap)
                       for distance, gap in ((0, 0), (120, 0), (120, 0.9), (30, 0.9)))
        xs, ys = zip(*points)
        if (max(xs) + 2 <= x0 or x1 + 2 <= min(xs) or
                max(ys) + 2 <= y0 or y1 + 2 <= min(ys)):
            return points
    raise ValueError('Nozul temizleme çizgisi için yer yok. Modeli kaydırın veya kenar payını azaltın.')


def _part_fan(printer, duty):
    return f'M106 P1 S{duty}' if printer == 'p1s' else f'M106 S{duty}'


def _stats(count, current):
    return f'SET_PRINT_STATS_INFO TOTAL_LAYER={count} CURRENT_LAYER={current}'


def start(o, count, bounds):
    """Finish in absolute XYZ and relative E mode, raised and retracted 0.6 mm."""
    first, _, bed = temps(o)
    printer, material, nozzle = o['printer'], o['material'], o['nozzle']
    if type(count) is not int or count < 1 or nozzle not in (0.4, 0.6):
        raise ValueError('Katman sayısı veya nozul çapı geçersiz.')
    points = _prime_path(printer, bounds)
    a, b, c, d = (f'X{x:g} Y{y:g}' for x, y in points)
    if printer == 'cc':
        lines = [';printer_model:Elegoo Centauri Carbon', f';initial_filament:{material}',
                 f';bed_level_temp:{bed}']
    else:
        lines = [';printer_model:Bambu Lab P1S', '; Experimental profile, verify on hardware.',
                 '; Clean nozzle, textured PEI, preloaded external spool only. No AMS.',
                 'M710 A1 S255', 'G29.1 Z0']
    lines += ['M400', 'M73 P0', 'M220 S100', 'M221 S100', 'M104 S140',
              f'M190 S{bed}', 'G90', 'M83']
    if printer == 'cc':
        lines += ['G28', 'M729']
    else:
        # Home at probing temperature. Level the first layer and purge area
        # together. Only the P1S uses the textured-plate trim below.
        x0, y0, x1, y1 = bounds
        xs, ys = zip(*points)
        left = max(0, math.floor(min(x0, *xs)))
        front = max(0, math.floor(min(y0, *ys)))
        right = min(256, math.ceil(max(x1, *xs)))
        rear = min(256, math.ceil(max(y1, *ys)))
        lines += ['M109 S140', 'G28', 'G29.2 S1',
                  f'G29 A X{left} Y{front} I{right-left} J{rear-front}',
                  'M400', 'M975 S1', 'M412 S1']
    height = 0.3 if nozzle == 0.6 else 0.24
    width = nozzle + 0.05
    outbound = 120 * (width + 0.08) * height / _AREA
    inbound = 90 * width * height / _AREA
    exhaust = {'PLA': 255 if printer == 'cc' else 180, 'PETG': 70, 'ABS': 0}[material]
    prime_feed = min(1200, int(60*(o.get('maxFlow') or 40)/((width+.08)*height)))
    lines += ['G90', 'M83', _part_fan(printer, 0), 'M106 P2 S0', f'M106 P3 S{exhaust}',
              'M204 S1200', 'G1 Z5 F600', f'G1 {a} F6000', f'M109 S{first}',
              'G92 E0', f'G1 Z{height:g} F600', f'G1 {b} E{outbound:.5f} F{prime_feed}',
              f'G1 {c} F1800', f'G1 {d} E{inbound:.5f} F{prime_feed}', 'G1 E-0.6 F1800',
              'G1 Z1 F600', 'G92 E0']
    if printer == 'cc':
        lines.append(_stats(count, 0))
    else:
        lines += ['M400', 'G29.1 Z-0.04']
    return '\n'.join(lines) + '\n'


def layer(o, index, count, *, fan=None):
    """Update progress before printing the zero-based layer at index."""
    if type(count) is not int or type(index) is not int or not 0 <= index < count:
        raise ValueError('Katman sırası geçersiz.')
    first, other, _ = temps(o)
    printer = o['printer']
    lines = [f'M73 P{100 * index // count}']
    if printer == 'cc':
        lines.append(_stats(count, index + 1))
    else:
        lines += [f'M73 L{index + 1}', f'M991 S0 P{index}']
    if index == 1 and first != other:
        lines.append(f'M104 S{other}')
    duty = _COOLING[o['material']].get(index) if fan is None else fan
    if duty is not None:
        lines.append(_part_fan(printer, duty))
    return '\n'.join(lines) + '\n'


def end(o, z):
    """Lift before parking. Near the Z limit, stay in XY and cool in place."""
    printer = o['printer']
    if printer not in _LIMIT or not 0 < z <= _LIMIT[printer] + 0.0001:
        raise ValueError('Son katman yüksekliği geçersiz.')
    limit = _LIMIT[printer]
    lift = min(limit, z + 5)
    lines = ['M400', 'G90', 'M83', 'G1 E-0.8 F1800', 'M400', 'M104 S0', 'M140 S0']
    if lift > z:
        lines.append(f'G1 Z{lift:.4f} F600')
    if lift - z >= 2:
        lines.append('G1 X202 Y238 F6000' if printer == 'cc' else 'G1 X65 Y240 F6000')
    if lift < 100:
        lines.append('G1 Z100 F1200')
    lines += ['M400', _part_fan(printer, 0), 'M106 P2 S0', 'M106 P3 S0', 'M73 P100 R0']
    if printer == 'cc':
        lines.append('M84')
    else:
        lines.append('G29.1 Z0')
    return '\n'.join(lines) + '\n'
