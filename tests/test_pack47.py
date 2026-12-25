"""In-memory 3MF export checks. Run python -B tests/test_pack47.py."""
import hashlib
import io
import json
from pathlib import Path
import struct
import sys
import unittest
from unittest.mock import patch
import xml.etree.ElementTree as ET
import zipfile
import zlib

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import pack47


def tetrahedron():
    points = [(120.5, 112., 0.), (140.5, 112., 0.), (120.5, 122., 0.), (120.5, 112., 1.)]
    faces = [(0, 2, 1), (0, 1, 3), (0, 3, 2), (1, 2, 3)]
    stl = b'Input from a private path'.ljust(80, b'\0') + struct.pack('<I', len(faces))
    for a, b, c in faces:
        stl += struct.pack('<12x9f2x', *points[a], *points[b], *points[c])
    return stl


class ExportTest(unittest.TestCase):
    def setUp(self):
        self.stl = tetrahedron()
        self.gcode = b'; total layer number: 5\r\nG90\r\nM83\r\nG1 X125 Y116 E0.35\r\n'
        self.settings = dict(printer='cc', nozzle=.4, material='PLA', layer=.2, walls=2,
                             infill=12.5, pattern='rectilinear', support='none', brim=2.0)
        self.stats = dict(version='0.47', seconds=41, meters=.016, grams=.05, layers=5,
                          printer='Elegoo Centauri Carbon 0.4 nozzle', process='Eksen 0.2 mm',
                          filament='Eksen PLA', bed='Textured PEI Plate', bedTemp=55, nozzleTemp=210,
                          warnings=['Örnek <test> & "bilgi"'])

    def export(self):
        return pack47.archive(self.stl, self.gcode, self.settings, self.stats)

    def test_structure_and_integrity(self):
        data = self.export()
        self.assertEqual(data, self.export())
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            self.assertIsNone(z.testzip())
            files = set(z.namelist())
            self.assertEqual(len(files), len(z.namelist()))
            types = ET.fromstring(z.read('[Content_Types].xml'))
            defaults = {t.get('Extension'): t.get('ContentType') for t in types.findall('{*}Default')}
            overrides = {t.get('PartName')[1:]: t.get('ContentType') for t in types.findall('{*}Override')}
            self.assertEqual(defaults['model'], 'application/vnd.ms-package.3dmanufacturing-3dmodel+xml')
            targets = set()
            for filename in files - {'[Content_Types].xml'}:
                mime = overrides.get(filename, defaults[filename.split('.')[-1]])
                if filename.endswith('.rels'):
                    relations = ET.fromstring(z.read(filename))
                    self.assertEqual(len(set(r.get('Id') for r in relations)), len(relations))
                    for link in relations:
                        self.assertNotEqual(link.get('TargetMode'), 'External')
                        self.assertTrue(link.get('Target').startswith('/'))
                        targets.add(link.get('Target')[1:])
                elif mime == 'application/json':
                    json.loads(z.read(filename))
                elif mime.endswith('xml'):
                    ET.fromstring(z.read(filename))
            self.assertEqual(targets, {f for f in files if not f.endswith('.rels')} - {'[Content_Types].xml'})
            self.assertEqual(z.read('Metadata/plate_1.gcode'), self.gcode)
            digest = hashlib.md5(self.gcode, usedforsecurity=False).hexdigest().upper().encode()
            self.assertEqual(z.read('Metadata/plate_1.gcode.md5'), digest)

    def test_coordinates_winding_and_placement(self):
        with zipfile.ZipFile(io.BytesIO(self.export())) as z:
            model = ET.fromstring(z.read('3D/3dmodel.model'))
            self.assertEqual(model.tag, '{http://schemas.microsoft.com/3dmanufacturing/core/2015/02}model')
            self.assertEqual(model.get('unit'), 'millimeter')
            self.assertEqual(model.find('{*}metadata').text, 'Eksen 0.47')
            obj = model.find('{*}resources/{*}object')
            self.assertEqual(model.find('{*}build/{*}item').get('objectid'), obj.get('id'))
            points = [tuple(float(p.get(axis)) for axis in 'xyz') for p in obj.findall('.//{*}vertex')]
            self.assertEqual(len(points), 4)
            triangles = obj.findall('.//{*}triangle')
            self.assertEqual(len(triangles), 4)
            for i, face in enumerate(triangles):
                actual = tuple(x for attr in ('v1', 'v2', 'v3') for x in points[int(face.get(attr))])
                self.assertEqual(actual, struct.unpack_from('<9f', self.stl, 96+50*i))
            plate = json.loads(z.read('Metadata/plate_1.json'))
            self.assertEqual(plate['bbox_objects'][0]['bbox'], [118.5, 110., 142.5, 124.])
            self.assertFalse(any(b'private path' in z.read(p) for p in z.namelist()))

    def test_settings_and_stats(self):
        self.stats['post_process'] = 'ignored'
        with zipfile.ZipFile(io.BytesIO(self.export())) as z:
            cfg = json.loads(z.read('Metadata/project_settings.config'))
            self.assertNotIn('post_process', cfg)
            self.assertEqual(cfg['filament_type'], ['PLA'])
            self.assertEqual(cfg['nozzle_diameter'], ['0.4'])
            self.assertEqual(cfg['textured_plate_temp_initial_layer'], ['55'])
            self.assertEqual(cfg['nozzle_temperature_initial_layer'], ['210'])
            self.assertEqual(cfg['sparse_infill_density'], '12.5%')
            self.assertEqual(cfg['brim_type'], 'outer_only')
            self.assertEqual(cfg['enable_support'], '0')
            info = ET.fromstring(z.read('Metadata/slice_info.config'))
            self.assertEqual(len(info.findall('plate')), 1)
            keys = {v.get('key'): v.get('value') for v in info.findall('./plate/metadata')}
            self.assertEqual(keys['layer_count'], '5')
            self.assertEqual(keys['prediction'], '41')
            self.assertEqual(keys['outside'], 'false')
            self.assertEqual(info.find('plate/filament').get('used_m'), '0.016')
            self.assertEqual(info.find('plate/warning').get('msg'), self.stats['warnings'][0])

    def test_thumbnail_png_is_nonempty(self):
        with zipfile.ZipFile(io.BytesIO(self.export())) as z:
            png = z.read('Metadata/plate_1.png')
            self.assertEqual(png[:8], b'\x89PNG\r\n\x1a\n')
            w, h = struct.unpack_from('>II', png, 16)
            offset = 8
            while offset < len(png):
                length, name = struct.unpack_from('>I4s', png, offset)
                end = offset+8+length
                self.assertEqual(zlib.crc32(png[offset+4:end]), struct.unpack_from('>I', png, end)[0])
                if name == b'IDAT':
                    rgba = zlib.decompress(png[offset+8:end])
                    self.assertEqual(len(rgba), h*(1+4*w))
                    self.assertTrue(0 < rgba.count(b'\xff') < w*h)
                offset = end+4
            self.assertEqual(offset, len(png))

    def test_no_dangling_thumbnail_for_large_models(self):
        with patch.object(pack47, '_preview', return_value=None):
            with zipfile.ZipFile(io.BytesIO(self.export())) as z:
                self.assertNotIn('Metadata/plate_1.png', z.namelist())
                self.assertNotIn(b'thumbnail', z.read('_rels/.rels'))
                self.assertNotIn(b'thumbnail', z.read('Metadata/model_settings.config'))

    def test_reject_missing_or_malformed_inputs(self):
        for mesh in (b'', self.stl[:-1], self.stl[:96]+struct.pack('<f', float('nan'))+self.stl[100:]):
            with self.subTest(n=len(mesh)), self.assertRaises(ValueError):
                pack47.archive(mesh, self.gcode, self.settings, self.stats)
        with self.assertRaises(ValueError):
            pack47.archive(self.stl, b'', self.settings, self.stats)


if __name__ == '__main__':
    unittest.main()
