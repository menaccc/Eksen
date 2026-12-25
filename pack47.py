"""One Eksen build, with a 3MF Core mesh and an embedded, already sliced plate.

Incoming triangles are in bed coordinates. Custom toolpaths are deliberately
not marked MustPreserve: editing a 3MF model invalidates its sliced paths.
"""
from hashlib import md5
from io import BytesIO
import json
import math
import struct
import xml.etree.ElementTree as ET
import zipfile
import zlib


_CORE = 'http://schemas.microsoft.com/3dmanufacturing/core/2015/02'
_OPC = 'http://schemas.openxmlformats.org/package/2006/'
_START = 'http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel'
_CUSTOM = 'https://github.com/menaccc/Eksen/relationships/'
_MODEL = '3D/3dmodel.model'
_GCODE = 'Metadata/plate_1.gcode'
_PNG = 'Metadata/plate_1.png'
_PROJECT = 'Metadata/project_settings.config'
_LAYOUT = 'Metadata/model_settings.config'
_SLICE = 'Metadata/slice_info.config'
_PLATE = 'Metadata/plate_1.json'
_MACHINES = {'cc': ('Elegoo Centauri Carbon', 'Elegoo-CC', 256),
             'p1s': ('Bambu Lab P1S', 'C12', 250)}


def _xml(root):
    return ET.tostring(root, encoding='utf-8', xml_declaration=True)


def _types():
    root = ET.Element('Types', xmlns=_OPC + 'content-types')
    for ext, mime in (
            ('rels', 'application/vnd.openxmlformats-package.relationships+xml'),
            ('model', 'application/vnd.ms-package.3dmanufacturing-3dmodel+xml'),
            ('config', 'application/xml'), ('json', 'application/json'),
            ('gcode', 'text/plain'), ('md5', 'text/plain'), ('png', 'image/png')):
        ET.SubElement(root, 'Default', Extension=ext, ContentType=mime)
    ET.SubElement(root, 'Override', PartName='/' + _PROJECT, ContentType='application/json')
    return _xml(root)


def _relations(links):
    root = ET.Element('Relationships', xmlns=_OPC + 'relationships')
    for index, (name, kind) in enumerate(links, 1):
        ET.SubElement(root, 'Relationship', Id=f'r{index}', Target='/' + name, Type=kind)
    return _xml(root)


def _mesh(raw):
    if len(raw) < 84:
        raise ValueError('STL başlığı eksik.')
    count, = struct.unpack_from('<I', raw, 80)
    if not 4 <= count <= 200_000 or len(raw) != 84 + count * 50:
        raise ValueError('STL boyutu geçersiz.')
    ids, faces = {}, []
    for tri in struct.iter_unpack('<12x9f2x', memoryview(raw)[84:]):
        if not all(map(math.isfinite, tri)):
            raise ValueError('STL köşe koordinatları geçersiz.')
        face = tuple(ids.setdefault(tri[i:i+3], len(ids)) for i in (0, 3, 6))
        if len(set(face)) != 3:
            raise ValueError('STL içinde çakışık köşeli üçgen var.')
        faces.append(face)
    return list(ids), faces


def _model(points, faces, version):
    # Avoid constructing hundreds of thousands of individual XML nodes. Nine
    # significant digits round-trip the single-precision STL coordinates.
    out = BytesIO()
    out.write(b'<?xml version="1.0" encoding="UTF-8"?>\n')
    out.write(f'<model unit="millimeter" xml:lang="tr-TR" xmlns="{_CORE}">'.encode())
    meta = ET.Element('metadata', name='Application')
    meta.text = f'Eksen {version}'
    out.write(ET.tostring(meta, encoding='utf-8'))
    out.write(b'<resources><object id="1" type="model" name="Eksen"><mesh><vertices>')
    for point in points:
        out.write(b'<vertex x="%.9g" y="%.9g" z="%.9g"/>\n' % point)
    out.write(b'</vertices><triangles>')
    for face in faces:
        out.write(b'<triangle v1="%d" v2="%d" v3="%d"/>\n' % face)
    out.write(b'</triangles></mesh></object></resources><build><item objectid="1"/></build></model>')
    return out.getvalue()


def _preview(points, faces):
    """Bounded orthographic depth preview. Omit this optional part on heavy meshes."""
    if len(faces) > 75000:
        return None
    side = 256
    proj = [(.8*x+.6*y, .3*x-.4*y-.866*z, .5196*x-.6928*y+.5*z) for x, y, z in points]
    xs, ys = [x for x, y, z in proj], [y for x, y, z in proj]
    scale = (side-22) / max(max(xs)-min(xs), max(ys)-min(ys), 1e-8)
    ox, oy = (max(xs)+min(xs))/2, (max(ys)+min(ys))/2
    verts = [((x-ox)*scale+side/2, (y-oy)*scale+side/2, z*scale) for x, y, z in proj]
    depth = [-math.inf] * (side*side)
    pixels = [bytearray(1+side*4) for _ in range(side)]
    budget = 2000000
    for a, b, c in faces:
        (x, y, z), (u, v, w), (r, s, t) = [verts[i] for i in (a, b, c)]
        dx, dy, dz, ex, ey, ez = u-x, v-y, w-z, r-x, s-y, t-z
        det = dx*ey-dy*ex
        if abs(det) < 1e-9:
            continue
        zx, zy = (dz*ey-dy*ez)/det, (dx*ez-dz*ex)/det
        shade = .55 + .43*max(0, (.42*zx+.68*zy+.60)/math.hypot(zx, zy, 1))
        color = bytes((int(65*shade), int(175*shade), int(232*shade), 255))
        top, mid, bot = sorted(((y, x), (v, u), (s, r)))
        for row in range(math.ceil(top[0]), math.ceil(bot[0])):
            p, q = (top, mid) if row < mid[0] else (mid, bot)
            left = top[1]+(row-top[0])*(bot[1]-top[1])/(bot[0]-top[0])
            right = p[1]+(row-p[0])*(q[1]-p[1])/(q[0]-p[0])
            start, end = sorted((math.ceil(left), math.ceil(right)))
            budget -= end-start+1
            if budget < 0:
                return None
            distance = z + (row-y)*zy + (start-x)*zx
            for col in range(start, end):
                ix = row*side+col
                if distance > depth[ix]:
                    depth[ix] = distance
                    pixels[row][1+col*4:5+col*4] = color
                distance += zx

    def chunk(tag, data):
        return struct.pack('>I', len(data))+tag+data+struct.pack('>I', zlib.crc32(tag+data))
    header = struct.pack('>IIBBBBB', side, side, 8, 6, 0, 0, 0)
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', header)
            + chunk(b'IDAT', zlib.compress(b''.join(pixels))) + chunk(b'IEND', b''))


def _meta(element, **values):
    for key, value in values.items():
        ET.SubElement(element, 'metadata', key=key, value=str(value))


def _layout(has_preview):
    root = ET.Element('config')
    _meta(ET.SubElement(root, 'object', id='1'), name='Eksen', extruder=1)
    plate = ET.SubElement(root, 'plate')
    _meta(plate, plater_id=1, plater_name='Eksen', locked='false', gcode_file=_GCODE)
    if has_preview:
        _meta(plate, thumbnail_file=_PNG)
    _meta(ET.SubElement(plate, 'model_instance'), object_id=1, instance_id=0, identify_id=1)
    return _xml(root)


def _slice(o, stats, machine_id):
    root = ET.Element('config')
    head = ET.SubElement(root, 'header')
    ET.SubElement(head, 'header_item', key='Eksen-Version', value=str(stats['version']))
    plate = ET.SubElement(root, 'plate')
    _meta(plate, index=1, printer_model_id=machine_id, nozzle_diameters=o['nozzle'],
          bed_type=stats['bed'], prediction=stats['seconds'], weight=stats['grams'],
          layer_count=stats['layers'], outside='false', filament_maps='1')
    ET.SubElement(plate, 'object', identify_id='1', name='Eksen', skipped='false')
    ET.SubElement(plate, 'filament', id='1', type=o['material'], used_m=str(stats['meters']),
                  used_g=str(stats['grams']), nozzle_diameter=str(o['nozzle']), group_id='0')
    for message in stats.get('warnings', []):
        ET.SubElement(plate, 'warning', msg=str(message), level='1')
    return _xml(root)


def _settings(o, stats, model, height):
    config = dict(printer_model=model, printable_height=str(height),
                printer_settings_id=stats['printer'], print_settings_id=stats['process'],
                filament_settings_id=[stats['filament']], filament_type=[o['material']],
                filament_diameter=['1.75'], nozzle_diameter=[str(o['nozzle'])],
                layer_height=str(o['layer']), wall_loops=str(int(o['walls'])),
                curr_bed_type=stats['bed'], textured_plate_temp_initial_layer=[str(stats['bedTemp'])],
                nozzle_temperature_initial_layer=[str(stats['nozzleTemp'])],
                sparse_infill_density=f"{o['infill']:g}%", sparse_infill_pattern=o['pattern'],
                brim_type='outer_only' if o['brim'] else 'no_brim', brim_width=f"{o['brim']:g}",
                enable_support='0' if o['support']=='none' else '1',
                support_type='tree(auto)' if o['support']=='tree' else 'normal(auto)')
    if 'motion' in stats:
        m = stats['motion']
        # Preserve the numeric targets with the project. The embedded G-code
        # also contains any reductions for first layers, bridges and cooling.
        config.update(eksen_speed_mode=m['mode'], eksen_source_process=m['process'],
                      eksen_source_filament=m['filament'],
                      filament_max_volumetric_speed=[str(m['flow'])],
                      slow_down_layer_time=[str(m['minLayer'])],
                      slow_down_min_speed=[str(m['minSpeed'])],
                      slow_down_for_layer_cooling=['1' if m['minLayer'] else '0'],
                      retraction_length=[str(m['retract'])], z_hop=[str(m['hop'])],
                      retraction_speed=[str(m['retractSpeed'])], deretraction_speed=[str(m['recoverSpeed'])])
        for key, source in (
            ('outer_wall_speed','outer'), ('inner_wall_speed','inner'), ('support_speed','support'),
            ('internal_solid_infill_speed','solid'), ('top_surface_speed','top'),
            ('initial_layer_speed','first'), ('initial_layer_infill_speed','firstFill'),
            ('sparse_infill_speed','infill'), ('travel_speed','travel'),
            ('default_acceleration','accel'), ('outer_wall_acceleration','outerAccel'),
            ('initial_layer_acceleration','firstAccel'), ('travel_acceleration','travelAccel'),
            ('top_surface_acceleration','topAccel')):
            config[key] = str(m[source])
    if 'supportInterface' in stats:
        roof = stats['supportInterface']
        config.update(support_top_z_distance=str(roof['gap']),
                      support_interface_top_layers=str(roof['layers']),
                      support_interface_speed=str(roof['speed']),
                      eksen_support_interface_density=f"{roof['density']}%")
    return config


def archive(stl, gcode, settings, stats):
    """Pack the validated results from one successful slice without touching disk."""
    if not gcode or not 0 < len(gcode) < 256*1024**2 or stats['layers'] < 1:
        raise ValueError('Dilimlenmiş dosya boş veya boyut sınırı aşıldı.')
    points, faces = _mesh(stl)
    model, machine_id, height = _MACHINES[settings['printer']]
    preview = _preview(points, faces)
    links = [(_MODEL, _START), (_LAYOUT, _CUSTOM+'layout'), (_SLICE, _CUSTOM+'slice'),
             (_PROJECT, _CUSTOM+'settings'), (_PLATE, _CUSTOM+'plate')]
    if preview:
        links.append((_PNG, _OPC+'relationships/metadata/thumbnail'))
    xs, ys = [p[0] for p in points], [p[1] for p in points]
    brim = settings['brim']
    bbox = [min(xs)-brim, min(ys)-brim, max(xs)+brim, max(ys)+brim]
    plate = dict(bbox_all=bbox, bbox_objects=[dict(id=1, name='Eksen', bbox=bbox)],
                 bed_type=stats['bed'], filament_ids=[0], nozzle_diameter=settings['nozzle'],
                 layer_height=settings['layer'])
    project = _settings(settings, stats, model, height)
    result = BytesIO()
    with zipfile.ZipFile(result, 'w', allowZip64=False) as package:
        def put(name, data):
            # Stable timestamps and ordering make identical builds reproducible.
            package.writestr(zipfile.ZipInfo(name), data, compress_type=zipfile.ZIP_DEFLATED,
                             compresslevel=4)
        put('[Content_Types].xml', _types())
        put('_rels/.rels', _relations(links))
        put(_MODEL, _model(points, faces, stats['version']))
        put(_PROJECT, json.dumps(project, ensure_ascii=False, allow_nan=False))
        put(_PLATE, json.dumps(plate, ensure_ascii=False, allow_nan=False))
        put(_LAYOUT, _layout(bool(preview)))
        put(_SLICE, _slice(settings, stats, machine_id))
        put('Metadata/_rels/model_settings.config.rels',
            _relations([(_GCODE, _CUSTOM+'gcode'), (_GCODE+'.md5', _CUSTOM+'checksum')]))
        put(_GCODE, gcode)
        put(_GCODE+'.md5', md5(gcode, usedforsecurity=False).hexdigest().upper())
        if preview:
            put(_PNG, preview)
    if result.tell()+len(gcode) > 256*1024**2:
        raise ValueError('3MF ve G-code toplam boyutu 256 MB sınırını aşıyor.')
    return result.getvalue()
