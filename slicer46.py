"""Eksen | One local OrcaSlicer job, one platform, one filament.

Only a binary STL in bed coordinates and whitelisted numeric/enumerated options
cross the HTTP boundary. Never accept filenames, profiles or scripts via HTTP.
"""
import json
import math
import os
from pathlib import Path
import re
import struct
import subprocess
import tempfile
import threading
import xml.etree.ElementTree as ET
import zipfile

_PRINTERS = {
    'cc': ('Elegoo', 'Elegoo Centauri Carbon', 256),
    'p1s': ('BBL', 'Bambu Lab P1S', 250),
}
_LAYERS = {
    0.4: {0.12: 'Fine', 0.16: 'Optimal', 0.20: 'Standard', 0.24: 'Draft', 0.28: 'Extra Draft'},
    0.6: {0.18: 'Fine', 0.24: 'Optimal', 0.30: 'Standard', 0.36: 'Draft', 0.42: 'Extra Draft'},
}
_DEFAULTS = dict(printer='cc', nozzle=0.4, material='PLA', layer=0.20, walls=3, infill=15,
                 pattern='gyroid', support='none', brim=0)
_BED = 'Textured PEI Plate'
_BUSY = threading.Lock()
_LIMIT = 256 * 1024 * 1024


def _installation():
    for var, sub in [('ProgramW6432', ''), ('ProgramFiles', ''), ('LOCALAPPDATA', 'Programs')]:
        if os.environ.get(var):
            exe = Path(os.environ[var]) / sub / 'OrcaSlicer' / 'orca-slicer.exe'
            if exe.is_absolute() and exe.is_file() and (exe.parent / 'resources' / 'profiles').is_dir():
                return exe
    raise RuntimeError('OrcaSlicer bulunamadı. Windows için OrcaSlicer’ı varsayılan klasörüne kurun.')


def status():
    try:
        _installation()
        return {'available': True, 'message': 'OrcaSlicer hazır'}
    except RuntimeError as exc:
        return {'available': False, 'message': str(exc)}


def _settings(options):
    if not isinstance(options, dict) or options.keys() - _DEFAULTS.keys():
        raise ValueError('Tanımsız baskı ayarı.')
    o = {**_DEFAULTS, **options}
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


def _profile(folder, name, ancestors=()):
    # Orca's CLI loads JSON literally. Resolve stock inheritance before slicing.
    if name in ancestors or len(ancestors) > 25 or any(ch in name for ch in '/\\:*?[]'):
        raise RuntimeError('OrcaSlicer profil zinciri geçersiz.')
    path = next(folder.rglob(name + '.json'), None)
    if not path:
        raise RuntimeError(f'OrcaSlicer profili eksik. Gerekli profil “{name}”.')
    data = json.loads(path.read_text(encoding='utf-8-sig'))
    if data.get('name') != name:
        raise RuntimeError('OrcaSlicer profil adı uyuşmuyor.')
    base = data.pop('inherits', '')
    if base:
        return {**_profile(folder, base, ancestors + (name,)), **data}
    return data


def _profiles(exe, o):
    vendor, model, height = _PRINTERS[o['printer']]
    root = exe.parent / 'resources' / 'profiles' / vendor
    nozzle, layer, material = o['nozzle'], o['layer'], o['material']
    machine = _profile(root / 'machine', f'{model} {nozzle} nozzle')
    quality = _LAYERS[nozzle][layer]
    if vendor == 'Elegoo':
        suffix = f'@Elegoo CC {nozzle} nozzle'
        filament = f'Elegoo {material} @ECC'
    else:
        if nozzle == 0.6:
            quality = 'Standard'
        suffix = '@BBL X1C' + (' 0.6 nozzle' if nozzle == 0.6 else '')
        filament = 'Bambu PLA Basic @BBL X1C' if material == 'PLA' else f'Generic {material}'
    process = _profile(root / 'process', f'{layer:.2f}mm {quality} {suffix}')
    spool = _profile(root / 'filament', filament)
    if (machine.get('printer_model') != model or int(machine['printable_height']) != height
            or float(machine['nozzle_diameter'][0]) != nozzle or float(process['layer_height']) != layer
            or any(machine['name'] not in p['compatible_printers'] for p in (process, spool))):
        raise RuntimeError('Yazıcı, filament ve işlem profilleri uyuşmuyor.')
    machine['printer_settings_id'] = machine['name']
    spool['filament_settings_id'] = [spool['name']]
    process.update(print_settings_id=process['name'], curr_bed_type=_BED,
                   wall_loops=str(int(o['walls'])), sparse_infill_density=f"{o['infill']:g}%",
                   sparse_infill_pattern=o['pattern'], enable_support='0' if o['support']=='none' else '1',
                   support_type='tree(auto)' if o['support']=='tree' else 'normal(auto)',
                   brim_type='outer_only' if o['brim'] else 'no_brim', brim_width=f"{o['brim']:g}")
    # No executable post-processing from installed profiles.
    for profile in (machine, process, spool):
        profile.pop('post_process', None)
    return machine, process, spool


def _run(exe, directory, raw, profiles):
    for file, data in zip(('machine.json', 'process.json', 'filament.json'), profiles):
        (directory / file).write_text(json.dumps(data), encoding='utf-8')
    with (directory / 'Eksen.stl').open('wb') as f:
        # A signed zero makes even axis-aligned, zero-normal CAD meshes with
        # entirely ASCII-valued float bytes recognizable as binary to ADMesh.
        f.write(b'Eksen'.ljust(80, b'\0'))
        f.write(memoryview(raw)[80:])
        if max(raw[84:340]) < 128:
            f.seek(84)
            f.write(struct.pack('<3f', -0., 0., 0.))
    cmd = [str(exe), '--load-settings', 'machine.json;process.json',
           '--load-filaments', 'filament.json', '--arrange', '0', '--slice', '0',
           '--outputdir', '.', '--export-3mf', 'Eksen.gcode.3mf', 'Eksen.stl']
    # Keep Orca's working files away from users' GUI settings and custom presets.
    env = dict(os.environ, APPDATA=str(directory/'roaming'), LOCALAPPDATA=str(directory/'local'))
    try:
        result = subprocess.run(cmd, cwd=directory, env=env, timeout=180,
                                creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0),
                                stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    except subprocess.TimeoutExpired as exc:
        raise RuntimeError('Dilimleme 180 saniye içinde tamamlanamadı. Modeli sadeleştirin.') from exc
    if result.returncode:
        detail = result.stderr.decode('utf8', 'replace').lower()
        if 'outside' in detail or 'out of' in detail or 'too tall' in detail:
            raise ValueError('OrcaSlicer baskı sınırlarını aşan bir bölge algıladı.')
        if 'model file' in detail or 'empty' in detail:
            raise ValueError('OrcaSlicer modelden katman oluşturamadı. Geometriyi kontrol edin.')
        raise RuntimeError(f'OrcaSlicer dilimleyemedi (kod {result.returncode & 255}). Modeli ve profili kontrol edin.')


def _read(directory, o, profiles):
    machine, process, spool = profiles
    path = directory / 'Eksen.gcode.3mf'
    if not path.is_file() or path.stat().st_size > _LIMIT:
        raise RuntimeError('OrcaSlicer 3MF dosyası eksik veya 256 MB sınırını aşıyor.')
    with zipfile.ZipFile(path) as archive:
        info = archive.getinfo('Metadata/plate_1.gcode')
        if not info.file_size or info.file_size + path.stat().st_size > _LIMIT:
            raise RuntimeError('Dilimleme çıktısı boş veya 256 MB sınırını aşıyor.')
        cfg = json.loads(archive.read('Metadata/project_settings.config'))
        xml = ET.fromstring(archive.read('Metadata/slice_info.config'))
        gcode = archive.read(info)
    plate = xml.find('plate')
    values = {v.get('key'): v.get('value') for v in plate.findall('metadata')}
    if len(xml.findall('plate')) != 1 or values.get('outside') != 'false':
        raise ValueError('Baskının tamamı seçili tablaya sığmıyor.')
    if (cfg['printer_settings_id'] != machine['name'] or cfg['print_settings_id'] != process['name']
            or cfg['filament_settings_id'] != [spool['name']] or cfg['filament_type'] != [o['material']]
            or cfg['curr_bed_type'] != _BED or float(cfg['nozzle_diameter'][0]) != o['nozzle']
            or float(cfg['layer_height']) != o['layer'] or float(cfg['brim_width']) != o['brim']
            or any(cfg[key] != process[key] for key in ('wall_loops', 'sparse_infill_density',
                    'sparse_infill_pattern', 'brim_type', 'enable_support', 'support_type'))):
        raise RuntimeError('OrcaSlicer çıktısı seçilen baskı ayarlarıyla uyuşmuyor.')
    header = gcode[:2048]
    layers = re.search(rb'; total layer number: (\d+)', header)
    height = re.search(rb'; max_z_height: ([0-9.]+)', header)
    if not layers or not int(layers[1]) or not height:
        raise ValueError('OrcaSlicer okunabilir bir katman üretemedi.')
    if float(height[1]) > _PRINTERS[o['printer']][2]:
        raise ValueError('Son katman yazıcının yükseklik sınırını aşıyor.')
    seconds = int(values['prediction'])
    h, remainder = divmod(seconds, 3600)
    m, s = divmod(remainder, 60)
    duration = ' '.join(f'{n} {unit}' for n, unit in ((h, 'sa'), (m, 'dk'), (s, 'sn')) if n)
    version = xml.find("./header/header_item[@key='OrcaSlicer-Version']")
    warnings = []
    for warning in plate.findall('warning'):
        code = warning.get('msg', '')
        if code == 'bed_temperature_too_high_than_filament':
            warnings.append('OrcaSlicer, tabla sıcaklığını bu filament için yüksek buldu. Filament önerisini kontrol edin.')
        else:
            warnings.append('OrcaSlicer uyarısı · ' + code[:100])
    length = re.search(rb'; filament used \[mm\] = ([0-9.]+)', gcode[-131072:])
    stats = dict(time=duration or '0 sn', seconds=seconds, grams=float(values['weight']),
                 meters=round(float(length[1])/1000, 5) if length else float(plate.find('filament').get('used_m')),
                 layers=int(layers[1]), printer=machine['name'], filament=spool['name'],
                 process=process['name'], warnings=warnings, bed=_BED,
                 bedTemp=int(cfg['textured_plate_temp_initial_layer'][0]),
                 nozzleTemp=int(cfg['nozzle_temperature_initial_layer'][0]),
                 version=version.get('value') if version is not None else '')
    return {'gcode': gcode, 'project': path.read_bytes(), 'stats': stats}


def slice_stl(stl_bytes, options):
    """Slice a single trusted binary mesh in millimetres, already positioned on the plate."""
    if not _BUSY.acquire(blocking=False):
        raise RuntimeError('Dilimleme devam ediyor. Lütfen bitmesini bekleyin.')
    try:
        o = _settings(options)
        _check_stl(stl_bytes, o)
        exe = _installation()
        try:
            profiles = _profiles(exe, o)
            with tempfile.TemporaryDirectory(prefix='EksenOrca-') as temp:
                directory = Path(temp)
                _run(exe, directory, stl_bytes, profiles)
                return _read(directory, o, profiles)
        except (OSError, KeyError, AttributeError, TypeError, IndexError, ET.ParseError,
                json.JSONDecodeError, zipfile.BadZipFile) as exc:
            raise RuntimeError('OrcaSlicer profili veya çıktı dosyası okunamadı. Kurulumu kontrol edin.') from exc
    finally:
        _BUSY.release()
