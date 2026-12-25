"""Acceptance checks on the emitted G-code of a one-sided cantilever."""
import io
import json
import math
from pathlib import Path
import statistics
import struct
import sys
import unittest
import zipfile

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent), str(HERE)]
from test_slicer46 import box
import slicer46


def cantilever(height):
    # A 6 mm upright carries an 18 mm extension. The bottom of the extension
    # lies exactly between two slice planes at all three test resolutions.
    upright = box(60, 70, 0, 6, 18, height)
    flange = box(60, 70, height, 24, 18, 3.6)
    return bytes(80) + struct.pack('<I', 24) + upright[84:] + flange[84:]


def deposited_segments(gcode):
    """Group actual relative-E deposition by layer and feature, ignoring Z hops."""
    layers = {}
    index, feature = None, None
    x = y = z = speed = 0.
    for line in gcode.decode('ascii').splitlines():
        if line.startswith(';LAYER:'):
            index = int(line.split(':', 1)[1])
            feature = None
        elif line.startswith(';TYPE:'):
            feature = line.split(':', 1)[1].strip()
        elif line.startswith(('G0 ', 'G1 ')):
            args = {word[0]: float(word[1:]) for word in line.split(';')[0].split()[1:]
                    if word[0] in 'XYZEF'}
            u, v = args.get('X', x), args.get('Y', y)
            z = args.get('Z', z)
            speed = args.get('F', 60*speed)/60
            if (index is not None and feature and (x, y) != (u, v)
                    and args.get('E', 0) > 0):
                paths = layers.setdefault(index, {}).setdefault(feature, [])
                paths.append((x, y, u, v, z, speed))
            x, y = u, v
    return layers


def dominant_rows(paths):
    """Measure lines crossing the free span, away from perimeter contours."""
    rows = [[], []]
    for x, y, u, v, _, _ in paths:
        if abs(y-v) < .001 and min(x, u) < 75 < max(x, u) and 73 < y < 85:
            rows[0].append(y)
        if abs(x-u) < .001 and min(y, v) < 79 < max(y, v) and 69 < x < 81:
            rows[1].append(x)
    axis = int(len(rows[1]) > len(rows[0]))
    return axis, sorted(rows[axis])


@unittest.skipUnless(slicer46.status()['available'], 'NumPy and Shapely 2 required')
class SupportFinish(unittest.TestCase):
    def test_roof_metadata_and_material_scope(self):
        for material in ('PLA', 'ABS', 'PETG'):
            with self.subTest(material=material):
                options = dict(nozzle=.6, layer=.30, material=material, support='normal')
                result = slicer46.slice_stl(cantilever(6), options)
                fine = material == 'PLA'
                roof = result['stats']['supportInterface']
                self.assertEqual(roof['layers'], 3 if fine else 2)
                self.assertEqual(roof['density'], 100 if fine else 85)
                self.assertEqual(b';TYPE:Bridge' in result['gcode'], fine)
                with zipfile.ZipFile(io.BytesIO(result['project'])) as z:
                    cfg = json.loads(z.read('Metadata/project_settings.config'))
                    self.assertEqual(float(cfg['support_top_z_distance']), .30)
                    self.assertEqual(int(cfg['support_interface_top_layers']), roof['layers'])
                    self.assertEqual(z.read('Metadata/plate_1.gcode'), result['gcode'])
        for mesh, support in [(cantilever(6), 'none'), (box(), 'normal')]:
            result = slicer46.slice_stl(mesh, dict(nozzle=.6, layer=.2, support=support))
            self.assertNotIn('supportInterface', result['stats'])
            self.assertNotIn(b';TYPE:Bridge', result['gcode'])

    def test_solid_bridge_does_not_extend_onto_another_part(self):
        mesh = bytes(80) + struct.pack('<I', 36) + cantilever(6)[84:] + box(86,70,0,12,18,10)[84:]
        result = slicer46.slice_stl(mesh, dict(nozzle=.6, layer=.2, walls=2, support='normal'))
        layer = deposited_segments(result['gcode'])[30]
        self.assertTrue(all(max(x,u) < 84 for x,y,u,v,*_ in layer['Bridge']))
        self.assertTrue(all(min(x,u) > 86 for x,y,u,v,*_ in layer['Sparse infill']))
        first = layer['Outer wall']
        self.assertLessEqual(next(x for x,y,u,v,*_ in first if x < 84), 66)
        self.assertTrue(any(speed > 22 for x,y,u,v,z,speed in first if x > 86))

    def test_roof_edges_and_clipped_holes(self):
        import shapely as sh
        from fill47 import fill
        bounds = sh.box(122.75, 111, 137.06, 143)
        area = bounds.difference(sh.Point(130, 123).buffer(2))
        paths = fill(area, .607, 100, 'rectilinear', 1, 12.4, edge_rows=True)
        strokes = sh.MultiLineString(paths)
        self.assertTrue(area.buffer(1e-7).covers(strokes))
        self.assertAlmostEqual(strokes.bounds[0], bounds.bounds[0], delta=.04)
        self.assertAlmostEqual(strokes.bounds[2], bounds.bounds[2], delta=.04)

    def test_contact_and_first_supported_skin(self):
        # Exercise both parities of the first overhang, including a thin layer
        # where a single empty layer would not provide the requested Z gap.
        for nozzle, h, first in ((.6, .20, 30), (.6, .30, 21), (.4, .12, 50)):
            for mode in ('normal', 'tree'):
                with self.subTest(nozzle=nozzle, layer=h, support=mode):
                    result = slicer46.slice_stl(cantilever(first*h), dict(
                        printer='cc', material='PLA', nozzle=nozzle, layer=h,
                        walls=2, support=mode, infill=30, pattern='rectilinear'))
                    layers = deposited_segments(result['gcode'])
                    profile = result['stats']['supportInterface']
                    self.assertEqual(profile['density'], 100)
                    self.assertGreaterEqual(profile['layers'], 3)
                    self.assertTrue(0 < profile['speed'] <= 22)

                    # A rectangular underside produces one uninterrupted roof.
                    roof_ids = sorted(k for k, f in layers.items() if 'Support interface' in f)
                    self.assertEqual(len(roof_ids), profile['layers'])
                    self.assertEqual(roof_ids, list(range(roof_ids[0], roof_ids[-1]+1)))
                    last = roof_ids[-1]
                    self.assertLess(last, first-1)
                    for k in range(last+1, first):
                        self.assertFalse(any(tag.startswith('Support') for tag in layers[k]))
                    roof = layers[last]['Support interface']
                    skin = layers[first]
                    self.assertIn('Bridge', skin)
                    self.assertNotIn('Sparse infill', skin)
                    for tag in ('Bridge', 'Outer wall', 'Inner wall'):
                        self.assertIn(tag, skin)
                        self.assertTrue(all(0 < move[5] <= 22 for move in skin[tag]), tag)
                    self.assertTrue(any('Sparse infill' in paths for paths in layers.values()))

                    # Confirm the physical clearance from deposition Z, not
                    # just from an advertised layer count or a travel height.
                    gap = min(m[4] for m in skin['Bridge']) - max(m[4] for m in roof) - h
                    self.assertAlmostEqual(gap, profile['gap'], places=4)
                    self.assertAlmostEqual(gap, max(1, round(.20/h))*h, places=4)
                    roof_axis, _ = dominant_rows(roof)
                    skin_axis, skin_rows = dominant_rows(skin['Bridge'])
                    self.assertNotEqual(roof_axis, skin_axis)
                    pitch = nozzle+.05-h*(1-math.pi/4)
                    dense_rows = [dominant_rows(layers[k]['Support interface'])[1]
                                  for k in roof_ids]
                    for rows in [*dense_rows, skin_rows]:
                        self.assertGreaterEqual(len(rows), 15)
                        self.assertGreater(rows[-1] - rows[0], 10)
                        spacings = [b-a for a, b in zip(rows, rows[1:])]
                        self.assertAlmostEqual(statistics.median(spacings), pitch,
                                               delta=.08*pitch)
                        self.assertLess(max(spacings), 1.2*pitch)


if __name__ == '__main__':
    unittest.main()
