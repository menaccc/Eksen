"""Run with the Python bundled with FreeCAD. No printer or slicer required."""
import math
from pathlib import Path
import sys
import unittest

import numpy as np
import shapely as sh

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fill47 import fill, supports


PATTERNS = ('rectilinear', 'grid', 'gyroid', 'cubic')


class FillGeometry(unittest.TestCase):
    def test_holes_islands_and_density(self):
        ring = sh.box(30, 15, 114, 99).difference(sh.box(52, 36, 92, 76))
        region = ring.union(sh.box(135, 30, 161, 78))
        for pattern in PATTERNS:
            with self.subTest(pattern=pattern):
                result = fill(region, .4, 16, pattern, 1, .25)
                self.assertTrue(all(isinstance(p[0], tuple) for p in result))
                lines = sh.MultiLineString(result)
                self.assertTrue(region.buffer(1e-7).covers(lines))
                self.assertAlmostEqual(lines.length*.4 / region.area, .16, delta=.03)
                sides = np.array([p[0][0] > 122 for p in result])
                self.assertLessEqual(np.count_nonzero(np.diff(sides)), 1 if pattern == 'gyroid'
                                     else 5)

    def test_solid_alternates_perpendicular_serpentine_rows(self):
        box = sh.box(0, 0, 12, 12)
        even = fill(box, .4, 100, 'gyroid', 0, .2)
        odd = fill(box, .4, 100, 'grid', 1, .4)
        self.assertEqual(len(odd), 30)
        self.assertEqual(len(even), 30)
        self.assertAlmostEqual(sh.MultiLineString(even).length*.4, box.area)
        self.assertAlmostEqual(even[0][0][1], even[0][-1][1])
        self.assertAlmostEqual(odd[0][0][0], odd[0][-1][0])
        for row, next_row in zip(even, even[1:]):
            self.assertAlmostEqual(math.dist(row[-1], next_row[0]), .4)

    def test_gyroid_samples_satisfy_surface_equation_and_change_with_z(self):
        box = sh.box(0, 0, 22, 18)
        scale = 2.45*.45/.2/math.tau
        for u in [0, .3, math.pi/4, 1.2, 2.9, 3.7, 4.8, 5.8]:
            paths = fill(box, .45, 20, 'gyroid', 0, u*scale)
            points = np.array([p for line in paths for p in line[1:-1]])
            self.assertGreater(len(points), 40)
            x, y = (points/scale).T
            error = np.sin(x)*np.cos(y)+np.sin(y)*math.cos(u)+np.cos(x)*math.sin(u)
            self.assertLess(np.abs(error).max(), 1e-6)

    def test_grid_repeats_cubic_shifts(self):
        region = sh.box(1, 1, 48, 48)
        def compare(pattern):
            return fill(region, .4, 20, pattern, 1, .4) == fill(region, .4, 20, pattern, 2, .6)
        self.assertTrue(compare('grid'))
        self.assertFalse(compare('cubic'))
        self.assertFalse(compare('gyroid'))

    def test_empty_and_invalid(self):
        for pattern in PATTERNS:
            self.assertEqual(fill(sh.Polygon(), .4, 50, pattern, 0, .2), [])
            self.assertEqual(fill(sh.box(0, 0, 2, 2), .4, 0, pattern, 0, .2), [])
        for args in [(0, 10, 'grid'), (.4, -2, 'grid'), (.4, 101, 'grid'), (.4, 5, 'other')]:
            with self.assertRaises(ValueError):
                fill(sh.box(0, 0, 20, 20), *args, 0, .2)


class SupportGeometry(unittest.TestCase):
    def setUp(self):
        self.stem = sh.box(95, 95, 105, 105)
        self.lid = sh.box(95, 95, 127, 115)
        self.layers = [self.stem]*48 + [self.lid]*5

    def test_supports_reach_bed_have_gap_and_clear_model(self):
        for mode in ('tree', 'normal'):
            with self.subTest(mode=mode):
                result = supports(self.layers, .2, .45, mode)
                self.assertEqual(len(result), len(self.layers))
                self.assertGreater(result[0][0].area, 0)
                self.assertGreater(result[46][1].area, 0)
                self.assertTrue(all(a.is_empty and b.is_empty for a, b in result[47:]))
                previous = None
                for (bulk, roof), model in zip(result[:47], self.layers):
                    self.assertLess(bulk.intersection(roof).area, 1e-5)
                    material = bulk.union(roof)
                    self.assertTrue(material.is_valid)
                    self.assertGreater(material.distance(model), .25)
                    if previous is not None:
                        self.assertTrue(material.intersects(previous))
                    previous = material

    def test_branches_join_and_use_less_material(self):
        tree = supports(self.layers, .2, .45, 'tree')
        columns = supports(self.layers, .2, .45, 'normal')
        self.assertLess(tree[10][0].area, tree[42][0].area)
        self.assertLess(sum(a.area for a, _ in tree), sum(a.area for a, _ in columns))
        self.assertTrue(tree[0][0].area > tree[1][0].area)

    def test_no_floating_supports_and_no_support_for_mild_slopes(self):
        ramp = [sh.box(0, 0, 5+.18*i, 5) for i in range(24)]
        recessed = [self.lid]*4 + self.layers
        for mode in ('tree', 'normal'):
            for layers in [ramp, recessed, self.layers[:10]]:
                result = supports(layers, .2, .45, mode)
                self.assertTrue(all(a.is_empty and b.is_empty for a, b in result))
        result = supports(self.layers, .2, .45, 'none')
        self.assertTrue(all(a.is_empty and b.is_empty for a, b in result))

    def test_cancel_during_planning(self):
        def stop():
            raise TimeoutError()
        with self.assertRaises(TimeoutError):
            supports(self.layers, .2, .45, 'normal', check=stop)


if __name__ == '__main__':
    unittest.main()
