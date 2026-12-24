"""Raw CAM stock in the finished part's G54 frame, independent of CAD history."""
import math
import unicodedata


_FIELDS = frozenset(('type', 'w', 'h', 't', 'x', 'y', 'top'))
# OCC may add ~1e-7 mm to the bound of a nominal solid. Match NC precision.
_EPS = 1e-6


def _material(data):
    if type(data) is not dict or not {'name'} <= data.keys() <= {'name', 'density'}:
        raise ValueError('Kütük malzeme bilgileri geçersiz.')
    name = data['name']
    if type(name) is not str or not name.isprintable() or '<' in name or '>' in name:
        raise ValueError('Kütük malzeme adını kontrol et.')
    name = unicodedata.normalize('NFC', name.strip())
    if not 1 <= len(name) <= 64:
        raise ValueError('Kütük malzeme adı 1–64 karakter olmalı.')
    if 'density' in data:
        rho = data['density']
        if type(rho) not in (float, int) or not .001 <= rho <= 1e6:
            raise ValueError('Kütük yoğunluğu 0,001 ile 1.000.000 kg/m³ arasında olmalı.')
    return dict(data, name=name)


def validate(raw, stock):
    """Require the entire finished envelope inside an offset rectangular or round blank."""
    if raw is None:
        return None
    if (type(raw) is not dict or raw.keys() - {'material'} != _FIELDS or
            raw['type'] not in ('rect', 'disc')):
        raise ValueError('Kütük biçimi veya ölçüleri geçersiz. Kütüğü yeniden tanımla.')
    raw = dict(raw)
    if 'material' in raw:
        raw['material'] = _material(raw['material'])
    if not isinstance(stock, dict) or stock.get('type') not in ('rect', 'disc'):
        raise ValueError('Kütüğü denetlemek için iş parçası ölçüleri gerekli.')
    for k in ('w', 'h', 't', 'x', 'y', 'top'):
        n = raw[k]
        if type(n) not in (float, int) or not -100000 <= n <= 100000:
            raise ValueError('Kütük ölçüleri ve merkez konumu sonlu sayılar olmalı.')
    if min(raw['w'], raw['h'], raw['t']) < .001:
        raise ValueError('Kütük boyutları en az 0,001 mm olmalı.')
    if raw['top'] != 0 and not .001 <= raw['top'] < 1000:
        raise ValueError('Kütük üst payı 0 veya en az 0,001 mm ve 1000 mm’den küçük olmalı.')
    if raw['t'] - raw['top'] < stock['t'] - _EPS:
        raise ValueError('Kütük kalınlığı, bitmiş parça kalınlığı ve üst pay toplamından küçük.')
    hw = stock['w'] / 2
    hh = hw if stock['type'] == 'disc' else stock['h'] / 2
    dx, dy = abs(raw['x']), abs(raw['y'])
    if raw['type'] == 'disc':
        if raw['w'] != raw['h']:
            raise ValueError('Silindirik kütük için X ve Y ölçüleri çapa eşit olmalı.')
        # A rounded rectangle is a smaller rectangle swept with a disk of radius r.
        # Its furthest point is at the most distant core corner plus that radius.
        r = hw if stock['type'] == 'disc' else stock.get('r', 0)
        extent = math.hypot(dx + hw - r, dy + hh - r) + r
        if extent > raw['w']/2 + _EPS:
            raise ValueError('Parça silindirik kütüğün dışında kalıyor. Çapı veya merkezi kontrol et.')
    elif dx + hw > raw['w']/2 + _EPS or dy + hh > raw['h']/2 + _EPS:
        raise ValueError('Parça kütüğün dışında kalıyor. X/Y ölçülerini veya merkezi kontrol et.')
    return raw


def comments(blank):
    """ASCII comments only, formed from validated numeric fields and fixed labels."""
    def fmt(n):
        return f'{n:.6f}'.rstrip('0').rstrip('.')
    kind = 'DISC' if blank['type'] == 'disc' else 'RECT'
    return [f"(RAW {kind} {fmt(blank['w'])} X {fmt(blank['h'])} X {fmt(blank['t'])} MM)",
            f"(RAW CENTER X{fmt(blank['x'])} Y{fmt(blank['y'])} TOP Z{fmt(blank['top'])})"]


def description(blank):
    dimensions = (f"Ø{blank['w']:g}" if blank['type'] == 'disc'
                  else f"{blank['w']:g} × {blank['h']:g}")
    text = (f"Kütük · {dimensions} × {blank['t']:g} mm\n"
            f"G54 · Bitmiş parçanın üst yüzey merkezi. Kütük merkezi X{blank['x']:g} Y{blank['y']:g} mm\n"
            f"Kütük üstü Z{blank['top']:g} mm, altı Z{blank['top']-blank['t']:g} mm\n")
    material = blank.get('material')
    if material:
        text += f"Malzeme · {material['name']}\n"
        if 'density' in material:
            rho = material['density']
            area = (math.pi * (blank['w']/2)**2 if blank['type']=='disc'
                    else blank['w'] * blank['h'])
            kg = area * blank['t'] * rho / 1e9
            text += f"Yoğunluk · {rho:g} kg/m³ · Tahmini kütük kütlesi {kg:.6g} kg\n"
    return text


def add_solid(doc, blank):
    """Create a hidden, independent raw solid in a CAM export only."""
    import FreeCAD as App
    import Part
    x, y = blank['x'], blank['y']
    w, h, t = blank['w'], blank['h'], blank['t']
    bottom = blank['top'] - t
    if blank['type'] == 'disc':
        shape = Part.makeCylinder(w / 2, t, App.Vector(x, y, bottom))
    else:
        shape = Part.makeBox(w, h, t, App.Vector(x-w/2, y-h/2, bottom))
    obj = doc.addObject('Part::Feature', 'RawBlank44')
    obj.Label = 'Ham kütük · G54'
    obj.Shape = shape
    obj.Visibility = False
