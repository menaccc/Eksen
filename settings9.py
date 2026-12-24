"""Validated per-user preferences. A group is always written as a complete value."""
from contextlib import closing
import json
import sqlite3

import documents

DEFAULTS = dict(start='sketch', w=120, h=80, t=12, d=100, style='edges',
                grid=True, shadow=True, scene='white', zoom=1, reverse=False,
                precision=2, view='iso', template='A3', projection='1', notice=3300)
_CHOICES = {
    'start': ('sketch', 'sample', 'plate', 'disc', 'empty'),
    'style': ('edges', 'shade', 'clean', 'hidden', 'wire', 'toon'),
    'scene': ('white', 'slate', 'sand', 'studio'),
    'view': ('iso', 'front', 'top', 'right'),
    'template': ('A4', 'A3', 'A2'),
    'projection': ('1', '3')
}
_RANGES = {'w': (1, 2000), 'h': (1, 2000), 't': (1, 2000), 'd': (1, 2000),
           'zoom': (.25, 4), 'precision': (0, 6), 'notice': (1000, 10000)}


def validate(system):
    if type(system) is not dict or system.keys() != DEFAULTS.keys():
        raise ValueError('Ayar dosyası eksik veya bilinmeyen alanlar içeriyor.')
    for name, choices in _CHOICES.items():
        if type(system[name]) is not str or system[name] not in choices:
            raise ValueError(f'Geçersiz seçenek ({name}).')
    for name in ('grid', 'shadow', 'reverse'):
        if type(system[name]) is not bool:
            raise ValueError(f'Açık veya kapalı seçin ({name}).')
    for name, (lo, hi) in _RANGES.items():
        value = system[name]
        types = (int,) if name in ('precision', 'notice') else (int, float)
        if type(value) not in types or not lo <= value <= hi:
            raise ValueError(f'{name} için {lo:g} ile {hi:g} arasında geçerli bir değer girin.')
    return {key: system[key] for key in DEFAULTS}


def _storage(value,group="system",check=validate,defaults=DEFAULTS.copy):
    root = documents.ROOT
    dbfile = root / 'preferences.sqlite3'
    if root.is_symlink() or (root.exists() and not root.is_dir()):
        raise ValueError('Ayar klasörü geçersiz.')
    for suffix in ('', '-journal', '-shm', '-wal'):
        f = root / (dbfile.name + suffix)
        if f.is_symlink() or (f.exists() and (not f.is_file() or f.stat().st_nlink > 1)):
            raise ValueError('Ayar dosyası geçersiz.')
    if value is None:
        if not dbfile.exists():
            return defaults()
        with closing(sqlite3.connect(dbfile.resolve().as_uri() + '?mode=ro', uri=True)) as db:
            if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='preferences'").fetchone():
                return defaults()
            row = db.execute("SELECT value FROM preferences WHERE category=?", (group,)).fetchone()
            return check(json.loads(row[0])) if row else defaults()
    root.mkdir(mode=0o700, parents=True, exist_ok=True)
    if not dbfile.exists():
        dbfile.touch(mode=0o600, exist_ok=True)
    with closing(sqlite3.connect(dbfile, timeout=5)) as db, db:
        db.execute("BEGIN IMMEDIATE")
        db.execute("CREATE TABLE IF NOT EXISTS preferences (category TEXT PRIMARY KEY,value TEXT NOT NULL)")
        changes = value if group == 'workspace' else {group:value}
        db.executemany("INSERT OR REPLACE INTO preferences(category,value) VALUES (?,?)",
                       ((key, json.dumps(val, allow_nan=False, separators=(',', ':'))) for key,val in changes.items()))
    return value


def handle(data):
    if type(data) is not dict:
        raise ValueError('Ayar isteği geçersiz.')
    op = data.get('op')
    value = None
    if op == 'get' and set(data) == {'op'}:
        pass
    elif (op in ('put', 'validate') and set(data) == {'op', 'group', 'value'}
          and data['group'] == 'system'):
        value = validate(data['value'])
        if op == 'validate':
            return dict(system=value)
    else:
        raise ValueError('Ayar isteği geçersiz.')
    try:
        return dict(system=_storage(value))
    except (OSError, sqlite3.Error, json.JSONDecodeError, RecursionError, TypeError) as e:
        raise ValueError('Ayarlar okunamadı veya kaydedilemedi. Ayar klasörünü kontrol et.') from e

TABS=('tab-doc','design','tab-sketch','tab-history','tab-more','surfacing','assembly','tab-production','cam','tab-analysis','tab-view','tab-inspect','drawing','catalog')
def validate_tabs(value):
    import re
    if not isinstance(value,list) or not len(TABS)<=len(value)<=len(TABS)+16:
        raise ValueError('Sekme listesi geçersiz.')
    ids=set()
    names=set()
    for item in value:
        if type(item)!=dict or type(item.get('id'))!=str or type(item.get('show'))!=bool:
            raise ValueError('Sekme kaydı geçersiz.')
        k=item['id']
        if k in ids:raise ValueError('Aynı sekme iki kez kullanılamaz.')
        ids.add(k)
        if k in TABS:
            if set(item)!={'id','show'}:raise ValueError('Standart sekme kaydı geçersiz.')
            continue
        title=item.get('title')
        cmds=item.get('cmds')
        if (not re.fullmatch(r'custom9-[a-f0-9]{12}',k) or set(item)!={'id','show','title','cmds'} or
            not isinstance(title,str) or not title.strip() or not title.isprintable() or len(title)>40 or
            title.strip().casefold() in names or not isinstance(cmds,list) or not 1<=len(cmds)<=40 or
            any(not isinstance(c,str) or not re.fullmatch('[a-zA-Z0-9_-]{1,64}',c) or c.startswith('custom9-') for c in cmds)
            or len(cmds)!=len(set(cmds))):
            raise ValueError('Her özel sekmeye farklı bir ad ve en az bir komut ver.')
        names.add(title.strip().casefold())
    if set(TABS)-ids or not any(x['show'] for x in value):
        raise ValueError('En az bir sekme açık kalmalı.')
    return value

def init_tabs():
    return [dict(id=k,show=True) for k in TABS]

BARS=('quick','tools','modes','view','status')

def init_bars():
    return dict.fromkeys(BARS,True)

def validate_bars(value):
    if type(value)!=dict or set(value)!=set(BARS) or any(type(v)!=bool for v in value.values()):
        raise ValueError('Araç çubuğu seçimleri geçersiz.')
    return value

def valid_cmd(c):
    import re
    return type(c)==str and re.fullmatch(r'[a-zA-Z0-9_-]{1,64}',c)

def validate_keys(value):
    import re
    reserved={'S','D','F','F1','F2','F5','F6','F11','F12','Alt+F4','Alt+D',
              'Ctrl+Shift+M','Ctrl+Shift+I','Ctrl+Shift+J','Ctrl+Shift+C',
              'Ctrl+Shift+T','Ctrl+Shift+N','Ctrl+Shift+W'}
    if type(value)!=dict or len(value)>256:
        raise ValueError('En fazla 256 kısayol kullanılabilir.')
    for k,c in value.items():
        if (not valid_cmd(c) or type(k)!=str or k in reserved or
            not re.fullmatch(r'(?:Ctrl\+)?(?:Alt\+)?(?:Shift\+)?(?:[A-Z0-9ÇĞİÖŞÜ]|F(?:[1-9]|1[0-2]))',k)
            or re.fullmatch(r'Ctrl\+(?:Alt\+)?(?:Shift\+)?(?:[0-9BCNOSVYZ]|F[45])|Ctrl\+[ADFHJLPQRTUWX]',k)):
            raise ValueError('Geçersiz veya ayrılmış kısayol.')
    return value

def init_mouse():
    return dict(mode='shift',count=4,min=32,map={})

def validate_mouse(value):
    if (type(value)!=dict or set(value)!={'mode','count','min','map'}
        or value['mode'] not in ('shift','alt','off')
        or type(value['count'])!=int or value['count'] not in (4,8)
        or type(value['min'])!=int or not 16<=value['min']<=120
        or type(value['map'])!=dict or set(value['map'])-set('→↘↓↙←↖↑↗')
        or any(not valid_cmd(v) for v in value['map'].values())):
        raise ValueError('Fare hareketi ayarları geçersiz.')
    return value

PREFS={'mouse':(validate_mouse,init_mouse),'keys':(validate_keys,dict),'tabs':(validate_tabs,init_tabs),'bars':(validate_bars,init_bars)}

def category(data):
    if type(data)!=dict or type(data.get('group'))!=str:
        raise ValueError('Tercih grubu geçersiz.')
    group=data['group']
    try:
        if group=='workspace' and data.get('op')=='put' and set(data)=={'op','group','value'}:
            raw=data['value']
            if type(raw)!=dict or not raw or set(raw)-set(PREFS):
                raise ValueError('Tercih grubu geçersiz.')
            changes={k:PREFS[k][0](v) for k,v in raw.items()}
            return {'value':_storage(changes,group)}
        if group not in PREFS:
            raise ValueError('Tercih grubu geçersiz.')
        check,init=PREFS[group]
        if data.get('op')=='get' and set(data)=={'op','group'}:value=None
        elif data.get('op')=='put' and set(data)=={'op','group','value'}:
            value=check(data['value'])
        else:raise ValueError('Geçersiz istek.')
        return {'value':_storage(value,group,check,init)}
    except (OSError,sqlite3.Error,json.JSONDecodeError,RecursionError,TypeError) as e:
        raise ValueError('Tercihler okunamadı veya yazılamadı.') from e
