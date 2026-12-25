"""Offline native slicing tests. Run with python tests/test_slicer46.py at the project root."""
import io
import json
from pathlib import Path
import struct
import sys
import unittest
from unittest.mock import patch
import xml.etree.ElementTree as ET
import zipfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import slicer46 as slicer


def box(x=32, y=40, z=0, width=16, depth=12, height=8):
    vertices = [(x + a*width, y + b*depth, z + c*height)
                for c in range(2) for b in range(2) for a in range(2)]
    faces = ((0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (1, 3, 7, 5), (0, 4, 6, 2))
    return bytes(80) + struct.pack('<I', 12) + b''.join(
        struct.pack('<12fH', 0, 0, 0, *vertices[a], *vertices[b], *vertices[c], 0)
        for i, j, k, l in faces for a, b, c in ((i, j, k), (k, l, i)))


class Validation(unittest.TestCase):
    def test_input(self):
        with patch('subprocess.run') as run:
            for options in [{'material': '../PLA'}, {'printer': 'other'}, {'nozzle': 1},
                            {'post_process': 'arbitrary-path'}, {'layer': 0.42}, {'support': 'custom'},
                            {'pattern': '--help'}, {'brim': float('nan')}, {'walls': True}, {'infill': 101}]:
                with self.subTest(options=options), self.assertRaises(ValueError):
                    slicer.slice_stl(box(), options)
            for mesh, options in [(box(x=237, y=6), {}), (box(x=10, y=5), {'printer': 'p1s'}),
                                  (box(x=2), {'brim': 3}), (box(height=251), {'printer': 'p1s'}),
                                  (box(height=257), {}), (box(z=1), {}), (box(height=0), {}),
                                  (box(x=float('nan')), {}), (box()[:-4], {}), (bytes(10), {}),
                                  (bytes(80) + struct.pack('<I', 200001) + bytes(50*200001), {})]:
                with self.subTest(size=len(mesh), options=options), self.assertRaises(ValueError):
                    slicer.slice_stl(mesh, options)
            run.assert_not_called()

    def test_busy(self):
        with slicer._BUSY, self.assertRaises(RuntimeError):
            slicer.slice_stl(box(), {})


@unittest.skipUnless(slicer.status()['available'], 'NumPy ve Shapely 2 gerekli.')
class NativeEngine(unittest.TestCase):
    def test_all_stock_layers(self):
        for printer in ('cc', 'p1s'):
            for nozzle, layers in slicer._LAYERS.items():
                for i, layer in enumerate(layers):
                    settings = dict(printer=printer, nozzle=nozzle, layer=layer,
                                    material=('PLA', 'PETG', 'ABS')[i % 3],
                                    walls=i+1, infill=(i%5)*25, brim=2*i,
                                    support=('none', 'normal', 'tree')[i % 3],
                                    pattern=('gyroid', 'grid', 'rectilinear', 'cubic')[i%4])
                    with self.subTest(settings=settings):
                        data = slicer.slice_stl(box(), settings)
                        stats = data['stats']
                        for key in ('layers', 'grams', 'meters', 'seconds', 'nozzleTemp', 'bedTemp'):
                            self.assertGreater(stats[key], 0)
                        with zipfile.ZipFile(io.BytesIO(data['project'])) as zipdata:
                            self.assertEqual(zipdata.read('Metadata/plate_1.gcode'), data['gcode'])
                            cfg = json.loads(zipdata.read('Metadata/project_settings.config'))
                            self.assertEqual(cfg['filament_type'], [settings['material']])
                            self.assertEqual(float(cfg['layer_height']), layer)
                            self.assertEqual(int(cfg['wall_loops']), i+1)
                            self.assertEqual(cfg['sparse_infill_density'], f'{settings["infill"]}%')
                            self.assertEqual(cfg['sparse_infill_pattern'], settings['pattern'])
                            self.assertEqual(float(cfg['brim_width']), 2*i)
                            self.assertEqual(cfg['curr_bed_type'], 'Textured PEI Plate')
                            plate = json.loads(zipdata.read('Metadata/plate_1.json'))
                            # The layout includes the brim in the first-layer bounding box.
                            x0, y0, x1, y1 = plate['bbox_objects'][0]['bbox']
                            self.assertAlmostEqual((x0+x1)/2, 40, places=4)
                            self.assertAlmostEqual((y0+y1)/2, 46, places=4)
                            # Brim width is quantized to a whole number of toolpaths.
                            self.assertEqual(x1 > 48.01, settings['brim'] > 0)
                            self.assertLessEqual(x1, 48 + settings['brim'] + nozzle/2)
                            info = ET.fromstring(zipdata.read('Metadata/slice_info.config'))
                            self.assertEqual(len(info.findall('./plate/warning')), len(stats['warnings']))
                        self.assertIn(b'; total layer number: ' + str(stats['layers']).encode(), data['gcode'])

    def test_physical_support_paths(self):
        base = box(116, 120, 0, 8, 16, 8)
        overhang = box(116, 120, 7.9, 30, 16, 4)
        mesh = bytes(80) + struct.pack('<I', 24) + base[84:] + overhang[84:]
        for printer in ('cc', 'p1s'):
            for mode in ('normal', 'tree'):
                with self.subTest(printer=printer, mode=mode):
                    data = slicer.slice_stl(mesh, {'printer': printer, 'support': mode})
                    self.assertRegex(data['gcode'], rb'; ?(?:TYPE|FEATURE): ?Support')


if __name__ == '__main__':
    unittest.main()
