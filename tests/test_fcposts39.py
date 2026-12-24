"""No machine communication. Test installed FreeCAD's command converters."""
import copy
import json
import re
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import server
import cam
import fcposts39


class NativeDrafts39(unittest.TestCase):
    def setUp(self):
        self.setup = dict(op='drill', target='a', tool=6, rpm=8700, plunge=113.1234567,
                          safe=6.000045, stepdown=2)
        self.model = dict(stock=dict(type='rect', w=80, h=40, t=7.25),
                          features=[dict(type='hole', id='a', x=-8.5, y=1.25, d=6, through=True)])
        self.path = cam.generate(self.model, self.setup)

    def test_real_native_converters_preserve_all_motion(self):
        original = copy.deepcopy(self.path)
        for post in ('fanuc39', 'haas39', 'tnc39'):
            with self.subTest(post=post):
                native = fcposts39._processor(post)
                with patch.object(fcposts39, '_processor', return_value=native), \
                        patch.object(native, 'convert_command_to_gcode',
                                     wraps=native.convert_command_to_gcode) as convert:
                    text = fcposts39.render(post, self.path, self.setup, 31)
                self.assertEqual(convert.call_count, len(self.path['moves']) + 3)
                self.assertEqual(self.path, original)
                self.assertTrue(text.isascii())
                self.assertIn('NOT MACHINE READY', text)
                self.assertNotIn('\n', text.replace('\r\n', ''))
                lines = text.splitlines()
                if post == 'tnc39':
                    for i, line in enumerate(lines):
                        self.assertTrue(line.startswith(f'{i} '))
                    lines = [line.split(' ', 1)[1] for line in lines]
                    self.assertEqual(lines[0], 'BEGIN PGM EKS0031 MM')
                    self.assertEqual(lines[-1], 'END PGM EKS0031 MM')
                    self.assertIn('L X-8.500000 Y+1.250000 R0 FMAX', lines)
                    self.assertIn('L Z-7.250000 R0 F113.123457', lines)
                    self.assertIn('TOOL CALL S8700', lines)
                    self.assertIn('M3', lines)
                    self.assertNotIn('CYCL DEF', text)
                    self.assertNotRegex(text, r'TOOL CALL [0-9]')
                else:
                    self.assertEqual(lines[:2], ['%', 'O0031' if post == 'fanuc39' else 'O00031'])
                    self.assertEqual(lines[-3:], ['M5', 'M30', '%'])
                    self.assertIn('G0 X-8.500000 Y1.250000', lines)
                    self.assertIn('G1 Z-7.250000 F113.123457', lines)
                    self.assertIn('M3 S8700', lines)
                self.assertNotRegex(text, r'\b(?:M0?6|G28|G30|G53|G43|G49)\b')
                self.assertEqual(sum(line.startswith(('G0 ', 'G1 ', 'L ')) for line in lines),
                                 len(self.path['moves']) + 1)

    def test_surface_path_round_trip_every_axis_and_feed(self):
        model = json.loads((ROOT / 'samples' / 'Yuzey37.eksen').read_text(encoding='utf8'))['model']
        setup = dict(op='surface37', feed=340.123456, plunge=88.789456)
        plan = json.loads(server.compute('cam', dict(model=model, autoCam=True, cam=setup)))
        def motion(text):
            pos = {}
            for raw in text.splitlines():
                line = re.sub(r'^\d+ ', '', raw)
                if not line.startswith(('G0 ', 'G1 ', 'L ')):
                    continue
                feed = None
                for token in line.split()[1:]:
                    if token[0] in 'XYZ':
                        pos[token[0]] = float(token[1:])
                    if token[0] == 'F' and token != 'FMAX':
                        feed = float(token[1:])
                yield (dict(pos), feed)
        expected = list(motion(plan['gcode']))
        self.assertGreater(len(expected), 1000)
        for post in ('fanuc39', 'haas39', 'tnc39'):
            with self.subTest(post=post):
                output = fcposts39.render(post, plan, setup, 7999)
                self.assertEqual(list(motion(output)), expected)
        self.assertFalse(server.App.listDocuments())

    def test_reject_untrusted_and_unmatched_input(self):
        for number in (0, -1, 8000, True, '42', 'M6\nG0'):
            with self.assertRaises(ValueError):
                fcposts39.render('fanuc39', self.path, self.setup, number)
        with self.assertRaises(ValueError):
            fcposts39.render('custom-code.py', self.path, self.setup, 1)
        for before, after in [('M5', 'M6'), ('G54', 'G55'), ('F113.123457', 'F11'),
                              ('G0 X0 Y0', 'G0 X10 Y0'), ('M3', 'M4')]:
            bad = dict(self.path, gcode=self.path['gcode'].replace(before, after))
            with self.assertRaises(ValueError):
                fcposts39.render('tnc39', bad, self.setup, 2)
        self.path['moves'][1][1] = 27.25
        with self.assertRaises(ValueError):
            fcposts39.render('haas39', self.path, self.setup, 2)

    def test_native_unavailable_or_altered_is_not_a_fallback(self):
        with patch.object(fcposts39, '_processor', side_effect=ImportError):
            with self.assertRaisesRegex(ValueError, 'FreeCAD'):
                fcposts39.render('fanuc39', self.path, self.setup, 9)
        with patch.object(fcposts39, '_processor') as native:
            native.return_value.convert_command_to_gcode.return_value = 'G0 Z0\nM6'
            with self.assertRaises(ValueError):
                fcposts39.render('haas39', self.path, self.setup, 9)
