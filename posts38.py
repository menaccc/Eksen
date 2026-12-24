"""Structured 3-axis NC draft variants. Preserve the planner's G54 moves.

Profiles are data only. Do not insert controller macros, tool IDs, user text,
offset changes, retracts or other unverified movement into these drafts.
"""
import re
import textwrap
import controllers39
import library39

_DEFAULT = dict(extension='nc', eol='CRLF', end='M30', program=0, sequence=0,
                tape=True, decimal=True, maxLine=80)
_ALLOWED = dict(extension=('nc','ngc','tap','cnc','txt'), eol=('CRLF','LF'),
                end=('M2','M30'), sequence=(0,1,5,10))


def settings(source):
    if type(source) is not dict or not source.keys() <= _DEFAULT.keys():
        raise ValueError('Özel NC biçimi eksik veya tanımsız bir alan içeriyor.')
    result = {**_DEFAULT, **source}
    for key, value in result.items():
        if type(value) is not type(_DEFAULT[key]) or (key in _ALLOWED and value not in _ALLOWED[key]):
            raise ValueError('Özel NC biçiminde geçersiz bir değer var.')
    if not 0 <= result['program'] <= 7999:
        raise ValueError('Program numarası 1–7999 arasında olmalı. Numarasız çıktı için 0 gir.')
    if not 48 <= result['maxLine'] <= 256:
        raise ValueError('Satır uzunluğu 48–256 karakter arasında olmalı.')
    return result


def options(cfg):
    post = (cfg or {}).get('post')
    if post == 'edingcnc':
        return settings(library39.ISO_CNC_FORMAT)
    if post == 'iso':
        return settings(cfg.get('format'))
    if post == 'mach3':
        return settings(dict(extension='tap', tape=False, decimal=False))
    return None


def _wrap(line, width):
    if line.startswith('(') and line.endswith(')') and len(line) > width:
        return ['('+s+')' for s in textwrap.wrap(line[1:-1], width-2)]
    return [line]


def render(lines, cfg):
    """Format server-generated lines only, with delimiters and M30 in source."""
    fmt = options(cfg)
    if fmt is None or lines[0]!='%' or lines[-3:]!=['M5','M30','%']:
        raise ValueError('NC taslağının başlangıcı veya sonu geçersiz.')
    out = ['%'] if fmt['tape'] else []
    if fmt['program']:
        out.append(f"O{fmt['program']:04d}")
    n = 0
    for raw in lines[1:-1]:
        if raw.startswith('('):
            out.extend(_wrap(raw, fmt['maxLine']))
            continue
        line = fmt['end'] if raw == 'M30' else raw
        if fmt['decimal'] and line.startswith(('G0 ', 'G1 ')):
            # Some controls interpret an integer as the smallest input unit.
            line = re.sub(r'\b([XYZF]-?[0-9]+)(?= |$)', r'\1.', line)
        if fmt['sequence']:
            n += fmt['sequence']
            if n > 99999:
                raise ValueError('Blok numarası 99999’u aşıyor. N adımını azalt veya numaralandırmayı kapat.')
            line = f'N{n} {line}'
        if len(line) > fmt['maxLine']:
            raise ValueError('NC hareket satırı tezgâhın karakter sınırını aşıyor. Biçimi kontrol et.')
        out.append(line)
    if fmt['tape']:
        out.append('%')
    sep = '\r\n' if fmt['eol']=='CRLF' else '\n'
    return sep.join(out)+sep


def job_cfg(cfg, index):
    if cfg and cfg.get('post') in library39.POSTS:return library39.job(cfg,index)
    if cfg and cfg.get('post') in controllers39.FAMILIES:
        copied=dict(cfg,programNumber=controllers39.program(cfg)+index)
        controllers39.program(copied)
        return copied
    if not cfg or cfg.get('post') != 'iso':return cfg
    fmt = settings(cfg.get('format'))
    if not fmt['program']:return cfg
    fmt['program'] += index
    return dict(cfg, format=settings(fmt))


def stamp(code, index):
    """Keep % and O number first, and preserve line endings in a jobs archive."""
    sep = '\r\n' if '\r\n' in code else '\n'
    lines = code.splitlines()
    pos = int(lines[0]=='%' or lines[0].startswith('%_N_EKSEN'))
    if re.fullmatch(r'O[0-9]+', lines[pos]):pos += 1
    lines.insert(pos, f'(EKSEN DRAFT {index:02d} - NOT MACHINE READY)')
    return sep.join(lines)+sep


def path_text(plan):
    """FreeCAD consumes unnumbered motion blocks, independent of tape format."""
    if 'neutral39' in plan:return plan['neutral39']
    if plan.get('post') == controllers39.heiden40.KEY:
        return plan['sourceGcode']
    if plan.get('post') in controllers39.FAMILIES:
        return '\n'.join(s for raw in plan['gcode'].splitlines() if (s:=controllers39.strip_envelope(raw)))+'\n'
    if plan.get('post') not in ('iso','mach3'):return plan['gcode']
    return '\n'.join(re.sub(r'^N[0-9]+ ', '', line) for line in plan['gcode'].splitlines()
                     if not re.fullmatch(r'O[0-9]+|%', line))+'\n'
