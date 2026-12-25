"""Offline tests for Eksen's machine-specific G-code snippets."""

import itertools
from pathlib import Path
import re
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import printprofiles47 as profiles


def options(printer='cc', material='PLA', nozzle=0.6):
    return dict(printer=printer, nozzle=nozzle, material=material)


class PrintProfiles(unittest.TestCase):
    def test_start_state_and_temperatures(self):
        for printer, material, nozzle in itertools.product(
                ('cc', 'p1s'), ('PLA', 'PETG', 'ABS'), (0.4, 0.6)):
            with self.subTest(printer=printer, material=material, nozzle=nozzle):
                o = options(printer, material, nozzle)
                first, rest, bed = profiles.temps(o)
                code = profiles.start(o, 5, (118, 118, 138, 138))
                code.encode('ascii')
                self.assertNotIn(';LAYER', code)
                self.assertTrue(190 <= rest <= first <= 260 and 50 <= bed <= 100)
                self.assertLess(code.index(f'M190 S{bed}'), code.index('G28'))
                self.assertLess(code.index('G28'), code.index('G1 '))
                self.assertLess(code.index(f'M109 S{first}'), code.index(' E', code.index('G1 ')))
                self.assertIn('G90\nM83\n', code)
                self.assertNotIn('M82', code)
                self.assertNotIn('G91', code)
                self.assertIn('G1 E-0.6 F1800\nG1 Z1 F600\nG92 E0', code)
                self.assertEqual('M729' in code, printer == 'cc')
                self.assertEqual('G29 A ' in code, printer == 'p1s')
                self.assertEqual('M710 A1' in code, printer == 'p1s')
                self.assertNotRegex(code, r'(?m)^(?:M500|M620|M621|M221 [XYZ]|G1 .*(?:X-|Y-|Z-))')
                self.assertIn(f'M104 S{rest}', profiles.layer(o, 1, 5))

    def test_no_overlap_or_forbidden_corner(self):
        for printer in ('cc', 'p1s'):
            for bounds in ((118, 118, 138, 138), (21, 1, 90, 74), (25, 1, 230, 150),
                           (2, 1, 239, 254), (21, 1, 254, 255), (0, 0, 256, 230)):
                with self.subTest(printer=printer, bounds=bounds):
                    code = profiles.start(options(printer), 12, bounds)
                    tracks = re.findall(r'(?m)^G1 X([\d.]+) Y([\d.]+)', code)
                    self.assertEqual(len(tracks), 4)
                    xs, ys = zip(*[(float(x), float(y)) for x, y in tracks])
                    x0, y0, x1, y1 = bounds
                    self.assertTrue(max(xs) <= x0-2 or min(xs) >= x1+2 or
                                    max(ys) <= y0-2 or min(ys) >= y1+2)
                    self.assertTrue(0 < min(xs + ys) and max(xs + ys) < 256)
                    if printer == 'cc':
                        self.assertTrue(max(xs) < 246 or min(ys) > 20)
                    else:
                        self.assertTrue(min(xs) > 18 or min(ys) > 28)
                    if x0 == 118:
                        self.assertLess(min(xs), 25)
                        self.assertLess(max(ys), 5)

    def test_layer_progress_and_fan(self):
        self.assertEqual(profiles.temps(options()), (215, 210, 55))
        for printer in ('cc', 'p1s'):
            o = options(printer)
            for index in range(5):
                code = profiles.layer(o, index, 5)
                self.assertIn(f'M73 P{20*index}\n', code)
                if printer == 'cc':
                    self.assertIn(f'TOTAL_LAYER=5 CURRENT_LAYER={index+1}', code)
                    self.assertNotIn('M991', code)
                else:
                    self.assertIn(f'M73 L{index+1}\nM991 S0 P{index}', code)
                    self.assertNotIn('SET_PRINT_STATS_INFO', code)
                self.assertEqual('M106' in code, index in (1, 2))
                self.assertNotIn('M106', profiles.layer(options(printer, 'ABS'), index, 5))

    def test_finish_never_lowers_z_or_parks_without_clearance(self):
        for printer, limit in [('cc', 256), ('p1s', 250)]:
            for z in (1.2, 99.7, 164.6, limit-2, limit-0.4, limit):
                with self.subTest(printer=printer, z=z):
                    code = profiles.end(options(printer), z)
                    moves = [float(x) for x in re.findall(r'(?m)^G1 Z([\d.]+)', code)]
                    self.assertEqual([z] + moves, sorted([z] + moves))
                    self.assertLessEqual(max([z] + moves), limit)
                    if z > limit-2:
                        self.assertNotRegex(code, r'(?m)^G1 .*[XY]')
                    else:
                        self.assertLess(code.index('G1 Z'), code.index('G1 X'))
                        self.assertGreaterEqual(moves[0]-z, 2)
                    self.assertIn('M104 S0\nM140 S0', code)
                    self.assertIn('M73 P100 R0', code)

    def test_invalid_input(self):
        for bounds in ((0, 0, 256, 256), (4, 2, 4, 8), (0, 5, 257, 32), (0, 4, 12, float('nan'))):
            with self.assertRaises(ValueError):
                profiles.start(options(), 4, bounds)
        for i, n in [(-1, 5), (0, 0), (5, 5), (1.5, 3)]:
            with self.assertRaises(ValueError):
                profiles.layer(options(), i, n)
        for z in (0, float('nan'), 251):
            with self.assertRaises(ValueError):
                profiles.end(options('p1s'), z)


if __name__ == '__main__':
    unittest.main()
