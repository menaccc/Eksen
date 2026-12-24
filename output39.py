"""Recover all programmed moves independently before releasing an NC draft.

This recognises only the grammars emitted by Eksen, never arbitrary NC.
It checks programmed endpoints and feed words. Controller state, quantisation,
rapid interpolation, offsets and approach from outside the job are not simulated.
"""
import re
from library39 import EXT, POSTS, program

_BASE=['G21','G17','G90','G94','G40','G80','G54']
_SI=['G710','G17','G90','G94','G40','G54','G60','RTLION']
_WORD=re.compile(r'([XYZFS])([+-]?\d{1,9}(?:\.\d{0,6})?)')
_COMMENT=re.compile(r'\([^()]*\)')


def _ensure(ok):
    if not ok:raise ValueError('Kontrolcü taslağı hesaplanan takım yoluyla eşleşmedi. NC çıktısı durduruldu.')


def _program_lines(code,post,number):
    _ensure(type(code) is str and code.isascii() and 'NOT MACHINE READY' in code)
    _ensure(not re.search(r'[^ -~\n\r]',code))
    lines=code.splitlines()
    _ensure(0<len(lines)<51000)
    if post=='tnc39':
        for i,line in enumerate(lines):
            _ensure(line.startswith(str(i)+' '))
            lines[i]=line.split(' ',1)[1].strip()
        _ensure(lines[0]==f'BEGIN PGM EKS{number:04d} MM' and lines[-1]==f'END PGM EKS{number:04d} MM')
        body=[l for l in lines[1:-1] if not l.startswith(';')]
        _ensure(body[-1:]==['M5'])
        return body[:-1]
    if post=='edingcnc':
        _ensure(number is None and lines[0]=='(EKSEN - EDINGCNC METRIC DRAFT - NOT MACHINE READY)')
        _ensure(code=='\r\n'.join(lines)+'\r\n' and all(0<len(s)<=80 for s in lines))
        script=[s for s in lines if not _COMMENT.fullmatch(s)]
        modes=_BASE
    elif post=='siemens39':
        _ensure(lines[0].startswith(f'; EKSEN{number:04d}.MPF '))
        script=[l for l in lines if not l.startswith(';')]
        modes=_SI
    else:
        _ensure(post in ('haas39','fanuc39'))
        name=f'O{number:05d}' if post=='haas39' else f'O{number:04d}'
        _ensure(lines[:2]==['%',name] and lines[-1]=='%')
        script=[l for l in lines[2:-1] if not _COMMENT.fullmatch(l)]
        modes=_BASE
    _ensure(script[:len(modes)]==modes and script[-2:]==['M5','M30'])
    return script[len(modes):-2]


def _block(line,tnc):
    tokens=line.split()
    if tnc:
        _ensure(len(tokens)>=4 and tokens[0]=='L' and tokens[-2]=='R0')
        rapid=tokens[-1]=='FMAX'
        words=tokens[1:-2]+([] if rapid else [tokens[-1]])
    else:
        _ensure(len(tokens)>=2 and tokens[0] in ('G0','G1','G00','G01'))
        rapid=tokens[0] in ('G0','G00')
        words=tokens[1:]
    values={}
    for word in words:
        m=_WORD.fullmatch(word)
        _ensure(m and m[1] not in values)
        values[m[1]]=float(m[2])
    return rapid,values


def verify(code,post,number,plan,setup):
    """Fail closed for extra moves, offsets, omitted axes, or changed rates."""
    lines=_program_lines(code,post,number)
    tnc=post=='tnc39'
    moves=plan['moves']
    rpm=int(setup.get('rpm',10000))
    feed=setup.get('feed',600)
    plunge=setup.get('plunge',150)
    expected=[f'TOOL CALL S{rpm}','M3'] if tnc else [f'M3 S{rpm}']
    _ensure(len(lines)==len(moves)+1+len(expected) and lines[2:2+len(expected)]==expected)
    _ensure(moves[0]==[0,0,round(setup.get('safe',5),6),'rapid'])
    _ensure(_block(lines[0],tnc)==(True,{'Z':moves[0][2]}))
    _ensure(_block(lines[1],tnc)==(True,{'X':0,'Y':0}))
    solid=setup['op'] in ('rough37','surface37','pocket37','contour37')
    x0,y0,z0=moves[0][:3]
    for block,(x,y,z,kind) in zip(lines[2+len(expected):],moves[1:]):
        rapid,v=_block(block,tnc)
        _ensure(rapid==(kind=='rapid'))
        if rapid:
            axes={'Z'} if z!=z0 else {'X','Y'}
        else:
            _ensure(kind in ('cut','plunge'))
            axes={'Z'} if kind=='plunge' else ({'X','Y','Z'} if solid else {'X','Y'})
            rate=plunge if kind=='plunge' else min(feed,plunge) if z<z0 else feed
            _ensure(v.pop('F',None)==round(rate,6))
        _ensure(set(v)==axes)
        x0,y0,z0=v.get('X',x0),v.get('Y',y0),v.get('Z',z0)
        _ensure((x0,y0,z0)==(x,y,z))
    _ensure(z0==moves[0][2])
    return dict(moves=len(moves),rpm=rpm,program=number)


def process(plan,setup,cfg):
    post=cfg['post']
    number=program(cfg)
    _ensure(post in POSTS)
    try:
        if post=='siemens39':
            from sinumerik39 import render
        else:
            from fcposts39 import render
        code=render(post,plan,setup,number)
        report=verify(code,post,number,plan,setup)
    except ValueError:raise
    except (ImportError,AttributeError,RuntimeError,KeyError,TypeError,IndexError,OSError) as e:
        raise ValueError('Seçili NC biçimi oluşturulamadı. FreeCAD CAM kurulumunu ve kontrolcü ayarını kontrol et.') from e
    plan.update(post=post,extension=EXT[post],neutral39=plan['gcode'],gcode=code,check39=report,
                postCheck='linear-path-match',machineValidated=False)
    return plan
