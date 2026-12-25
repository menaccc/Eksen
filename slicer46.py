"""Eksen native slicing. Only in-memory binary STL and whitelisted options are accepted."""
import math
import struct
import threading

_PRINTERS = {
    'cc': ('Elegoo', 'Elegoo Centauri Carbon', 256),
    'p1s': ('BBL', 'Bambu Lab P1S', 250),
}
_LAYERS = {
    0.4: {0.12: 'Fine', 0.16: 'Optimal', 0.20: 'Standard', 0.24: 'Draft', 0.28: 'Extra Draft'},
    0.6: {0.18: 'Fine', 0.20: 'Detail', 0.24: 'Optimal', 0.30: 'Standard', 0.36: 'Draft', 0.42: 'Extra Draft'},
}
_DEFAULTS = dict(printer='cc', nozzle=0.4, material='PLA', layer=0.20, walls=3, infill=15,
                 pattern='gyroid', support='none', brim=0, speedMode='balanced', maxFlow=0)
_BED = 'Textured PEI Plate'
_BUSY = threading.Lock()
_LIMIT = 256 * 1024 * 1024


def status():
    try:
        import shapely
        import toolpaths47
        import pack47
        import motion48
        if not hasattr(shapely, 'build_area'):
            raise ImportError
        profiles = motion48.catalog()
    except (ValueError,KeyError,TypeError,AttributeError):
        return {'available':False,'message':'Hız profilleri eksik veya bozuk. 0.48.1 arşivini tümüyle çıkarın.'}
    except (ImportError, OSError):
        return {'available': False, 'message': 'Dilimleme için FreeCAD Python ortamında NumPy ve Shapely 2 gerekli. STL kaydı kullanılabilir.'}
    return {'available': True, 'message': 'Eksen 0.48.1 · Yerel dilimleme hazır', 'profiles':profiles}


def _settings(options):
    if not isinstance(options, dict) or options.keys() - _DEFAULTS.keys():
        raise ValueError('Tanımsız baskı ayarı.')
    o = {**_DEFAULTS, **options}
    if o['speedMode'] not in ('balanced','orca','classic','efficient'):
        raise ValueError('Bilinmeyen hız profili.')
    cap = o['maxFlow']
    if type(cap) not in (int,float) or not (cap==0 or .1 <= cap <= 40):
        raise ValueError('Debi sınırı otomatik için 0 veya 0,1–40 mm³/sn olmalı.')
    for name in ('nozzle', 'layer', 'walls', 'infill', 'brim'):
        x = o[name]
        if type(x) not in (int, float) or not (0 <= x <= 100):
            raise ValueError('Baskı ayarı geçerli bir sayı olmalı.')
    if o['printer'] not in tuple(_PRINTERS) or o['nozzle'] not in _LAYERS:
        raise ValueError('Yazıcı veya nozul profili bulunamadı.')
    if 'layer' not in options:
        o['layer'] = o['nozzle'] / 2
    if o['layer'] not in _LAYERS[o['nozzle']]:
        raise ValueError('Bu katman yüksekliği seçilen nozula uygun değil.')
    if o['material'] not in ('PLA', 'PETG', 'ABS') or o['support'] not in ('none', 'normal', 'tree'):
        raise ValueError('Filament veya destek seçimi geçersiz.')
    if o['pattern'] not in ('gyroid', 'grid', 'rectilinear', 'cubic'):
        raise ValueError('Dolgu deseni geçersiz.')
    if not 1 <= o['walls'] <= 10 or int(o['walls']) != o['walls'] or o['brim'] > 20:
        raise ValueError('Duvar sayısı 1–10, kenar genişliği 0–20 mm olmalı.')
    return o


def _check_stl(raw, o):
    if not isinstance(raw, (bytes, bytearray)) or len(raw) < 84:
        raise ValueError('İkili STL verisi eksik.')
    n, = struct.unpack_from('<I', raw, 80)
    if not 4 <= n <= 200_000 or len(raw) != 84 + 50 * n:
        raise ValueError('Geçerli bir ikili STL gerekli. Üst sınır 200.000 üçgendir.')
    xmin = ymin = zmin = math.inf
    xmax = ymax = zmax = -math.inf
    for t in struct.iter_unpack('<12f2x', memoryview(raw)[84:]):
        if not all(map(math.isfinite, t)):
            raise ValueError('STL içinde geçersiz koordinat var.')
        xmin, xmax = min(xmin, t[3], t[6], t[9]), max(xmax, t[3], t[6], t[9])
        ymin, ymax = min(ymin, t[4], t[7], t[10]), max(ymax, t[4], t[7], t[10])
        zmin, zmax = min(zmin, t[5], t[8], t[11]), max(zmax, t[5], t[8], t[11])
    tol = 0.0001
    if min(xmax-xmin, ymax-ymin, zmax-zmin) < tol or abs(zmin) > tol:
        raise ValueError('Model üç boyutlu ve tablaya oturmuş olmalı.')
    z_limit = _PRINTERS[o['printer']][2]
    if zmax > z_limit + tol:
        raise ValueError(f'Model, yazıcının {z_limit} mm yükseklik sınırını aşıyor.')
    r = o['brim'] - tol
    if min(xmin, ymin, 256-xmax, 256-ymax) < r:
        raise ValueError('Model veya kenar payı tablanın dışında.')
    # Same conservative XY bounding-box check as the placement canvas.
    if ((o['printer'] == 'cc' and xmax+r > 246 and ymin-r < 20) or
            (o['printer'] == 'p1s' and xmin-r < 18 and ymin-r < 28)):
        raise ValueError('Model veya kenar payı tablanın yasak bölgesiyle kesişiyor.')


def slice_stl(stl_bytes, options, *, summary_only=False):
    """Plan a single placed mesh in memory without invoking external software."""
    if not _BUSY.acquire(blocking=False):
        raise RuntimeError('Dilimleme devam ediyor. Lütfen bitmesini bekleyin.')
    try:
        o = _settings(options)
        _check_stl(stl_bytes, o)
        engine = status()
        if not engine['available']:
            raise RuntimeError(engine['message'])
        from shapely.errors import GEOSException
        from toolpaths47 import plan
        from pack47 import archive
        try:
            code, stats = plan(stl_bytes, o, _PRINTERS[o['printer']], _BED)
            if summary_only:
                return {'stats':stats}
            project = archive(stl_bytes, code, o, stats)
        except GEOSException as exc:
            raise ValueError('Kesitler birleştirilemedi. STL ağını onarın ve yeniden deneyin.') from exc
        if len(code)+len(project) > _LIMIT:
            raise ValueError('Baskı dosyası 256 MiB sınırını aşıyor. Daha az kopya deneyin.')
        return {'gcode': code, 'project': project, 'stats': stats}
    finally:
        _BUSY.release()
