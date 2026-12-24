"""Software-only machine limits across metric drafts and project exports."""
import json
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import server
import audit
import cam


class MachineLimits(unittest.TestCase):
    def setUp(self):
        self.base = dict(xmin=-100, xmax=100, ymin=-100, ymax=100, zmin=-40, zmax=40,
                         rpm=12000, feed=900, gap=0)
        self.limits = dict(self.base, minRpm=8000, maxTool=6, plungeMax=150)
        self.model = server.parts.validate(dict(stock=dict(type='rect', w=50, h=40, t=8),
                                                features=[]))
        self.row = dict(op='profile', target='all', stepdown=2, safe=5, rpm=8000, feed=900,
                        plunge=150, allowance=0, tool=6)

    def test_optional_limits_are_strict_when_present(self):
        self.assertEqual(audit.machine_limits(dict(self.base, name='A', bars=[])), self.base)
        self.assertEqual(audit.machine_limits(self.limits), self.limits)
        audit.machine_limits(dict(self.base, minRpm=0, maxTool=10000, plungeMax=900))
        for key, bad in [('minRpm', [-1, 12001]), ('maxTool', [-1, 0, 10001]),
                         ('plungeMax', [-1, 0, 901])]:
            for value in [*bad, False, True, '1', None, [], {}, float('nan'), float('inf')]:
                with self.subTest(key=key, value=value), self.assertRaises(ValueError):
                    cam.checked(self.model, self.row, dict(self.base, **{key:value}))

    def test_travel_and_rates_show_actual_and_permitted_values(self):
        self.assertEqual(cam.checked(self.model, self.row, self.limits),
                         cam.checked(self.model, self.row, self.base))
        cfg = dict(self.limits, zmin=-7, minRpm=8500, maxTool=5, plungeMax=145, feed=800)
        result = json.loads(server.compute('audit', dict(model=self.model, cam=self.row, audit=cfg)))
        self.assertEqual(len(result['issues']), 5)
        message = ' '.join(result['issues'])
        for text in ['Z hareket sınırı', '-8 … 5', '-7 … 40', '8000 < 8500', 'Ø6 > Ø5',
                     '150 > 145', '900 > 800']:
            self.assertIn(text, message)
        cfg = dict(self.base, rpm=7900)
        with self.assertRaisesRegex(ValueError, '8000 > 7900'):
            cam.checked(self.model, self.row, cfg)

    def test_vertical_only_operations_use_plunge_instead_of_unused_cut_feed(self):
        hole = dict(type='hole', id='a', x=0, y=0, d=6, depth=8, sink=dict(d=12, angle=90))
        model = dict(stock=self.model['stock'], features=[hole])
        cfg = dict(self.limits, feed=150, maxTool=12)
        for op in ('drill', 'spot', 'sink'):
            with self.subTest(op=op):
                row = dict(self.row, op=op, tool=12 if op=='sink' else 6, angle=90, nose=2)
                self.assertIn('F150', cam.checked(model, row, cfg)['gcode'])
                with self.assertRaisesRegex(ValueError, 'Dalma sınırı'):
                    cam.checked(model, row, dict(cfg, plungeMax=149))

    def test_six_decimal_nc_feed_is_also_checked(self):
        # Upward formatting must not hide an over-limit emitted feed word.
        row = dict(self.row, plunge=149.9999998)
        self.assertIn('F150', cam.generate(self.model, row)['gcode'])
        with self.assertRaisesRegex(ValueError, 'Dalma sınırı'):
            cam.checked(self.model, row, dict(self.limits, plungeMax=149.9999999))

    def test_every_job_row_is_rechecked(self):
        jobs = dict(geometry=self.model, rows=[self.row, dict(self.row, tool=7)])
        args = dict(model=self.model, audit=self.limits, jobs=jobs)
        for action in ('check', 'preview', 'zip', 'stock'):
            with self.subTest(action=action), self.assertRaisesRegex(ValueError, r'2\. işlem.*Takım çapı'):
                server.compute('jobs', dict(args, action=action, index=0))

    def test_3d_default_rates_and_export_guard(self):
        model = json.loads((ROOT/'samples'/'Cep37.eksen').read_text(encoding='utf8'))['model']
        args = dict(model=model, autoCam=True, cam=dict(op='contour37'))
        cfg = dict(self.limits, minRpm=10000, feed=600)
        self.assertEqual(json.loads(server.compute('audit', dict(args, audit=cfg)))['issues'], [])
        args['audit'] = dict(cfg, minRpm=10001, maxTool=5, feed=599, plungeMax=149)
        issues = json.loads(server.compute('audit', args))['issues']
        for text in ('10000 < 10001', 'Ø6 > Ø5', '600 > 599', '150 > 149'):
            self.assertIn(text, ' '.join(issues))
        for endpoint, extra in [('cam', {}), ('export', dict(fmt='path'))]:
            with self.subTest(endpoint=endpoint), self.assertRaisesRegex(ValueError, '10000 < 10001'):
                server.compute(endpoint, dict(args, **extra))
        self.assertFalse(server.App.listDocuments())


if __name__ == '__main__':
    unittest.main()
