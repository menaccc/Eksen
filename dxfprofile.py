"""Bounded 2D text DXF import, independent of external CAD import plugins."""
import math
import re

MAX_BYTES = 1024 * 1024
UNITS = {0: 'mm', 1: 'in', 2: 'ft', 4: 'mm', 5: 'cm', 6: 'm'}
FACTORS = {'mm': 1, 'cm': 10, 'm': 1000, 'in': 25.4, 'ft': 304.8}


def _num(value):
    if not re.fullmatch(r'[+-]?(?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:[Ee][+-]?[0-9]+)?', value):
        raise ValueError('Geçersiz DXF sayısı.')
    n = float(value)
    if not math.isfinite(n) or abs(n) > 1e9:
        raise ValueError('DXF sayısı sınırları aşıyor.')
    return n


def _single(tags, code, default=None):
    vals = [v for k, v in tags if k == code]
    if not vals and default is not None:
        return default
    if len(vals) != 1:
        raise ValueError(f'DXF grup kodu {code} eksik veya yinelenmiş.')
    return _num(vals[0])


def _records(text):
    if not isinstance(text, str) or not text or len(text.encode('utf-8')) > MAX_BYTES:
        raise ValueError('Metin DXF dosyası en fazla 1 MB olabilir.')
    if '\x00' in text or text.startswith('AutoCAD Binary DXF'):
        raise ValueError('İkili DXF desteklenmiyor. Metin DXF olarak kaydet.')
    lines = text.lstrip('\ufeff').rstrip().splitlines()
    if len(lines) % 2 or len(lines) > 80000:
        raise ValueError('DXF satır çiftleri eksik veya dosya çok karmaşık.')
    records = []
    for i in range(0, len(lines), 2):
        k, v = lines[i].strip(), lines[i+1].strip()
        if not re.fullmatch('[0-9]{1,4}', k) or len(v) > 4096:
            raise ValueError(f'DXF grup kodu veya değer geçersiz. Satır {i+1}.')
        code = int(k)
        if code == 999:
            continue
        if code == 0:
            records.append((v.upper(), []))
        elif records:
            records[-1][1].append((code, v))
        else:
            raise ValueError('DXF başlangıcı geçersiz.')
    if not records or records[-1] != ('EOF', []):
        raise ValueError('DXF sonu eksik.')
    section, units, entities, seen = None, None, [], False
    for name, tags in records[:-1]:
        if name == 'SECTION':
            if section or not tags or tags[0][0] != 2:
                raise ValueError('DXF bölüm yapısı geçersiz.')
            section = tags[0][1].upper()
            if section == 'ENTITIES':
                if seen:
                    raise ValueError('Birden fazla ENTITIES bölümü var.')
                seen = True
            elif section == 'HEADER':
                for i, tag in enumerate(tags):
                    if tag == (9, '$INSUNITS'):
                        if units is not None or len(tags) <= i+1 or tags[i+1][0] != 70:
                            raise ValueError('DXF birim tanımı geçersiz.')
                        units = _num(tags[i+1][1])
        elif name == 'ENDSEC' and section:
            section = None
        elif not section:
            raise ValueError('DXF bölüm dışında öğe içeriyor.')
        elif section == 'ENTITIES':
            if name not in ('CIRCLE', 'LINE', 'LWPOLYLINE'):
                raise ValueError(f'{name[:32]} desteklenmiyor. Yalnız LINE, kapalı LWPOLYLINE ve CIRCLE kullan.')
            if len(entities) >= 408:
                raise ValueError('DXF çok fazla öğe içeriyor.')
            entities.append((name, tags))
    if section or not entities:
        raise ValueError('DXF içinde geçerli ENTITIES bölümü bulunamadı.')
    return entities, units or 0


def _profiles(entities, factor):
    result, graph = [], {}
    def coord(value):
        return round(value*factor, 6)
    for kind, tags in entities:
        if any(_num(v) != 0 for c, v in tags if c in (30, 31, 38, 39, 67, 210, 220)) or _single(tags, 230, 1) != 1:
            raise ValueError('Yalnız XY düzleminde Z=0 model geometrisi destekleniyor.')
        if _single(tags, 60, 0):
            raise ValueError('Gizli DXF geometrisini kaldır.')
        if kind == 'LWPOLYLINE':
            flags = _single(tags, 70, 0)
            if flags not in (1, 129):
                raise ValueError('LWPOLYLINE kapalı olmalı.')
            if any(_num(v) for k, v in tags if k in (40,41,42,43)):
                raise ValueError('Yaylı veya genişlikli LWPOLYLINE desteklenmiyor.')
            values = [(k, coord(_num(v))) for k, v in tags if k in (10, 20)]
            n = _single(tags, 90)
            if n != len(values)/2 or n > 129 or [k for k,_ in values] != [10,20]*int(n):
                raise ValueError('LWPOLYLINE köşe sayısı veya koordinat sırası geçersiz.')
            pts = [[a[1], b[1]] for a,b in zip(values[::2], values[1::2])]
            if len(pts) < 3:
                raise ValueError('Çokgen en az üç köşeli olmalı.')
            result.append(dict(type='polygon', points=pts))
        else:
            a = (coord(_single(tags,10)), coord(_single(tags,20)))
            if kind == 'CIRCLE':
                r = coord(_single(tags,40))
                if r < .01:
                    raise ValueError('Daire yarıçapı en az 0,01 mm olmalı.')
                result.append(dict(type='circle', x=a[0], y=a[1], r=r))
            else:
                b = (coord(_single(tags,11)), coord(_single(tags,21)))
                if a == b or b in graph.get(a, ()):
                    raise ValueError('Kısa veya yinelenen LINE öğesi var.')
                graph.setdefault(a, []).append(b)
                graph.setdefault(b, []).append(a)
    if any(len(v) != 2 for v in graph.values()):
        raise ValueError('LINE uçları kapalı ve dalsız çevrimler oluşturmalı.')
    while graph:
        start = curr = next(iter(graph))
        prev, pts = None, []
        while True:
            pts.append(list(curr))
            a, b = graph.pop(curr)
            prev, curr = curr, (b if a == prev else a)
            if curr == start:
                break
        result.append(dict(type='polygon', points=pts))
    if len(result) > 25 or sum(len(p.get('points',[])) for p in result) > 409:
        raise ValueError('En çok 1 dış ve 24 iç profil, toplam 384 köşe destekleniyor.')
    return result


def _points(p):
    if p['type'] == 'circle':
        x,y,r = p['x'],p['y'],p['r']
        return [(x-r,y-r), (x+r,y+r)]
    return p['points']


def _area(p):
    if p['type'] == 'circle':
        return math.pi*p['r']**2
    pts = p['points']
    return abs(sum(a[0]*b[1]-a[1]*b[0] for a,b in zip(pts,pts[1:]+pts[:1])))/2


def read(data):
    import profiles, parts
    from server import App
    if not isinstance(data, dict) or type(data.get('center', True)) is not bool:
        raise ValueError('Geçersiz DXF isteği.')
    entities, code = _records(data.get('source'))
    unit = data.get('unit', 'auto')
    if unit == 'auto':
        unit = UNITS.get(code)
    if not isinstance(unit,str) or unit not in FACTORS:
        raise ValueError('Dosyanın birimi desteklenmiyor. Birimi elle seç.')
    contours = _profiles(entities, FACTORS[unit])
    xx, yy = zip(*(p for c in contours for p in _points(c)))
    if data.get('center', True):
        dx,dy = (min(xx)+max(xx))/2,(min(yy)+max(yy))/2
        for c in contours:
            if c['type'] == 'circle':
                c['x'] -= dx
                c['y'] -= dy
            else:
                c['points'] = [[x-dx,y-dy] for x,y in c['points']]
    contours.sort(key=_area, reverse=True)
    spec = profiles.validate(dict(kind='extrude', profile=contours[0],
                                  innerProfiles=contours[1:], length=10))
    # Use the same FreeCAD wire checks as the editor to reject touching,
    # crossing, disconnected or multiply nested contours before preview.
    model = parts.validate(dict(base=spec))
    doc, _ = parts.build(model)
    try:
        return dict(model=model,unit=unit,assumed=not code and data.get('unit','auto')=='auto',
                    bounds=[[min(xx),min(yy)],[max(xx),max(yy)]], count=len(entities))
    finally:
        App.closeDocument(doc.Name)
