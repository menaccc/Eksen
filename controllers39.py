"""Explicit, review-only controller envelopes for the canonical 3-axis G54 path."""
from decimal import Decimal
import re
import heiden40

FAMILIES = {
    heiden40.KEY: dict(label='Heidenhain TNC 640 · Klartext taslağı', extension='h', eol='LF', sequence=1),
    'haas_ngc': dict(label='Haas NGC Mill · taslak', extension='nc', eol='LF', sequence=0),
    'fanuc_iso': dict(label='FANUC ISO Mill · taslak', extension='nc', eol='CRLF', sequence=10),
    'sinumerik_iso': dict(label='SINUMERIK ISO Mill · taslak', extension='mpf', eol='LF', sequence=10),
}
_NUMBERED = frozenset(('haas_ngc','fanuc_iso'))
_MANUAL = {
    'haas_ngc':'(VERIFY NGC SETTINGS WORK ZERO AND TOOL LENGTH)',
    'fanuc_iso':'(VERIFY CONTROL EDITION WORK ZERO AND TOOL LENGTH)',
    'sinumerik_iso':'(ISO MILL MODE REQUIRED BEFORE RUN - NO MODE SWITCH)',
}
_HEAD = ['G21','G17','G90','G94','G40','G80','G54']
_NUM = r'-?[0-9]{1,9}(?:\.[0-9]{0,6})?'
_WORD = re.compile(fr'([XYZFS])({_NUM})')
_LINE_NO = re.compile(r'^(N[0-9]{1,5}) (.+)$')
_O = re.compile(r'O[0-9]{4}')
_NAME = re.compile(r'%_N_EKSEN[0-9]{4}_MPF')
_COMMENT = re.compile(r'\([ -~]*\)')
_ERR = 'NC taslağı denetimi başarısız: sıra, hareket veya değer korunmadı.'

def program(cfg):
    v = cfg.get('programNumber')
    if type(v) is not int or not 1 <= v <= 7999:
        raise ValueError('Bu taslak için 1–7999 arasında boş bir program numarası seçin.')
    return v

def check_options(post, cfg):
    if post == heiden40.KEY:
        heiden40.tool_number(cfg)
    elif 'toolNumber' in cfg:
        raise ValueError('Takım tablosu numarası yalnız TNC 640 için kullanılabilir.')
    if post in FAMILIES:
        program(cfg)
    elif 'programNumber' in cfg:
        raise ValueError('Program numarası bu kontrolcü biçiminde desteklenmiyor.')

def _sequence(post,lines):
    """Number entire programs consistently; never wrap, restart or split a path."""
    requested = FAMILIES[post]['sequence'] if post else 0
    if not requested:return 0
    count=sum(not line.startswith('(') for line in lines)
    for step in (10,5,1):
        if step<=requested and count*step<=99999:return step
    raise ValueError('Program 99.999 hareket bloğunu aşıyor. İşlemi bölün.')

def _commands(lines, post=None, expected_program=None):
    """Parse strictly; no user NC, tool calls, macros, cycles, or extra moves."""
    if not lines or len(lines)>50120:
        raise ValueError(_ERR)
    if post == 'sinumerik_iso':
        if lines[0] != f'%_N_EKSEN{expected_program:04d}_MPF':
            raise ValueError(_ERR)
        lines=lines[1:]
    else:
        if lines[0]!='%' or lines[-1]!='%':
            raise ValueError(_ERR)
        lines=lines[1:-1]
        if post in _NUMBERED:
            if not lines or lines[0]!=f'O{expected_program:04d}':
                raise ValueError(_ERR)
            lines=lines[1:]
    body=[]
    step=_sequence(post,lines)
    seq=0
    for line in lines:
        if not line.isascii() or len(line)>80 or not line:
            raise ValueError(_ERR)
        if _COMMENT.fullmatch(line) and '(' not in line[1:-1] and ')' not in line[1:-1]:
            continue
        if step:
            seq+=step
            match=_LINE_NO.fullmatch(line)
            if not match or match[1]!=f'N{seq}':
                raise ValueError(_ERR)
            line=match[2]
        body.append(line)
    if body[:7]!=_HEAD or body[-2:]!=['M5','M30'] or len(body)<14:
        raise ValueError(_ERR)
    out=[]
    for j,line in enumerate(body[7:-2]):
        opcode,*args=line.split(' ')
        words=[_WORD.fullmatch(a) for a in args]
        if any(w is None for w in words):
            raise ValueError(_ERR)
        axes=''.join(w[1] for w in words)
        vals=tuple(Decimal(w[2]) for w in words)
        valid=(j==0 and opcode=='G0' and axes=='Z' and vals[0]>0 or
               j==1 and opcode=='G0' and axes=='XY' and vals==(0,0) or
               j==2 and opcode=='M3' and axes=='S' and vals[0]>0 and vals[0]==int(vals[0]) or
               j>=3 and opcode=='G0' and axes in ('XY','Z') or
               j>=3 and opcode=='G1' and axes in ('ZF','XYF','XYZF') and vals[-1]>0)
        if not valid:
            raise ValueError(_ERR)
        out.append((opcode,axes,vals))
    return out

def render(lines, cfg, plan):
    post=cfg['post']
    n=program(cfg)
    # Some ordinary source comments exceed a controller's block limit. Wrap
    # them before the comparison, never split or round a motion word.
    from posts38 import _wrap
    wrapped=[part for line in lines for part in _wrap(line,80)]
    expected=_commands(wrapped)
    if post==heiden40.KEY:
        code=heiden40.render(expected,cfg,heiden40.tool_number(cfg),heiden40.basename(n))
        _replay(expected, plan)
        return code
    step=_sequence(post,wrapped[1:-1])
    fmt=FAMILIES[post]
    out=([f'%_N_EKSEN{n:04d}_MPF'] if post=='sinumerik_iso' else ['%',f'O{n:04d}'])
    out.append(_MANUAL[post])
    seq=0
    for line in wrapped[1:-1]:
        if not line.startswith('('):
            if line.startswith(('G0 ','G1 ')):
                line=re.sub(r'\b([XYZF]-?[0-9]+)(?= |$)',r'\1.',line)
            if step:
                seq+=step
                if seq>99999:
                    raise ValueError('Kontrolcü profili 99999 blok numarasını aştı. İşlemi bölün.')
                line=f'N{seq} {line}'
        out.append(line)
    if post!='sinumerik_iso':
        out.append('%')
    parsed=_commands(out,post,n)
    if parsed!=expected:
        raise ValueError(_ERR)
    _replay(parsed, plan)
    sep='\r\n' if fmt['eol']=='CRLF' else '\n'
    return sep.join(out)+sep

def _replay(parsed, plan):
    # Compare serialized modal XYZ and operation modes against the preview.
    # Initial real machine position and approach are intentionally unknown.
    pos=dict(X=Decimal(0),Y=Decimal(0),Z=parsed[0][2][0])
    got=[(pos['X'],pos['Y'],pos['Z'],'rapid')]
    for op,axes,vals in parsed[3:]:
        pos.update({axis:val for axis,val in zip(axes,vals) if axis in 'XYZ'})
        got.append((pos['X'],pos['Y'],pos['Z'],'rapid' if op=='G0' else 'plunge' if axes=='ZF' else 'cut'))
    if got != [tuple(Decimal(str(v)) for v in p[:3])+(p[3],) for p in plan['moves']]:
        raise ValueError(_ERR)

def strip_envelope(line):
    return re.sub(r'^N[0-9]+ ', '', line) if not (_O.fullmatch(line) or _NAME.fullmatch(line) or line=='%') else ''
