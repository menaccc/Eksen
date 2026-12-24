"""No real machine. Exercise generated drafts and conservative holder checks."""
import io
import json
import sys
import unittest
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server
import audit
import cam


class Draft32(unittest.TestCase):
    def setUp(self):
        self.model = server.parts.validate(dict(
            stock=dict(type='rect', w=50, h=40, t=8),
            features=[dict(type='hole', id='bore', x=0, y=0, d=6, through=True)]))
        self.row = dict(op='drill', tool=6, safe=5, stepdown=2, stepover=40, rpm=10000,
                        feed=600, plunge=150, allowance=0, target='bore')
        self.holder = dict(diameter=18, stickout=12)
        self.cfg = dict(xmin=-100, xmax=100, ymin=-100, ymax=100, zmin=-50, zmax=50,
                        rpm=12000, feed=1000, gap=0, bars=[], holder=self.holder, post='grbl')
        self.jobs = dict(geometry=self.model, rows=[self.row])
        self.args = dict(model=self.model, cam=self.row, audit=self.cfg, jobs=self.jobs)

    def query(self, key, **args):
        return json.loads(server.compute(key, dict(self.args, **args)))

    def test_profiles_preserve_motion(self):
        generic = cam.generate(self.model, self.row)
        self.assertEqual(self.query('cam', audit=None), generic)
        def movement(p):
            return [s for s in p['gcode'].splitlines() if s.startswith(('G0 ', 'G1 '))]
        for post in ('grbl', 'linuxcnc'):
            self.cfg['post'] = post
            plan = self.query('cam')
            self.assertEqual(plan, self.query('jobs', action='preview', index=0)['preview'])
            self.assertEqual(plan['moves'], generic['moves'])
            self.assertEqual(movement(plan), movement(generic))
            code = plan['gcode']
            self.assertIn('NOT MACHINE READY', code)
            self.assertIn('NO FIXTURES MODELED', code)
            self.assertIn('MIN STICKOUT 12 MM', code)
            self.assertEqual(plan['post'], post)
            if post == 'grbl':
                self.assertNotIn('%', code)
                self.assertLessEqual(max(map(len, code.splitlines())), 79)
                self.assertTrue(code.endswith('M5\nM2\n'))
            else:
                self.assertIn('\nG61\n', code)
                self.assertTrue(code.endswith('M5\nM30\n%\n'))
            blob = server.compute('export', dict(self.args, fmt='path'))
            self.assertTrue(blob.startswith(b'PK'))
            self.assertFalse(server.App.listDocuments())

    def test_archive_documents_checked_setup(self):
        for post in ('grbl','linuxcnc'):
            self.cfg['post'] = post
            self.cfg['bars'] = [dict(xmin=14, xmax=16, ymin=-1, ymax=1, z=8)]
            self.row['gcode'] = 'UNTRUSTED'
            blob = server.compute('jobs', dict(self.args, action='zip'))
            with zipfile.ZipFile(io.BytesIO(blob)) as archive:
                self.assertIsNone(archive.testzip())
                code = archive.read('01_DELME_TASLAK.nc').decode('ascii')
                self.assertIn('EKSEN DRAFT 01', code)
                self.assertIn('FIXTURE BOXES 1', code)
                self.assertIn(post.upper(), code)
                self.assertNotIn('UNTRUSTED', code)
                notes = archive.read('OKU.txt').decode()
                self.assertIn(audit.POSTS[post], notes)
                self.assertIn('Tutucu Ø18', notes)
                self.assertIn('Bağlama 1', notes)
                self.assertIn(audit.POSTS[post], archive.read('KURULUM.csv').decode('utf-8-sig'))

    def test_long_grbl_face_notes_are_wrapped_without_changing_motion(self):
        setup = dict(self.row, op='face', target='all', skin=11.123456, safe=16)
        self.holder['stickout'] = 20
        generic = self.query('cam', audit=None, cam=setup)
        formatted = self.query('cam', cam=setup)
        self.assertEqual(generic['moves'], formatted['moves'])
        self.assertTrue(any(len(s)>79 for s in generic['gcode'].splitlines()))
        self.assertTrue(all(len(s)<=79 for s in formatted['gcode'].splitlines()))

    def test_holder_hits_fixture_only_and_blocks_every_output(self):
        self.cfg['bars'] = [dict(xmin=9, xmax=11, ymin=-1, ymax=1, z=4)]
        result = self.query('audit')
        self.assertEqual(result['hits'], [])
        self.assertEqual(result['holderHits'][0][0], 1)
        for key, args in [('cam', {}), ('export', dict(fmt='path'))]+[
                ('jobs', dict(action=act, index=0)) for act in ('check','stock','preview','zip')]:
            with self.subTest(key=key, args=args), self.assertRaisesRegex(ValueError, 'tutucu'):
                server.compute(key, dict(self.args, **args))
        self.assertFalse(server.App.listDocuments())
        self.cfg['bars'][0]['z'] -= .1
        self.assertEqual(self.query('audit')['issues'], [])
        self.cfg['gap'] = .1
        self.assertTrue(self.query('audit')['holderHits'])

    def test_stock_holder_and_rapid_clearance(self):
        self.holder['stickout'] = 8
        self.assertEqual(self.query('audit')['holderHits'][0][0], 0)
        with self.assertRaisesRegex(ValueError, 'Stok'):
            self.query('cam')
        self.row.update(op='face', target='all', skin=1)
        self.holder['stickout'] = 1
        self.assertTrue(self.query('audit')['holderHits'])
        self.holder['stickout'] = 30
        self.cfg['gap'] = 4
        with self.assertRaisesRegex(ValueError, 'Güvenli Z'):
            self.query('cam')

    def test_holder_checks_correct_extent_of_disc(self):
        self.holder.update(stickout=2,diameter=2)
        plan = dict(moves=[[9,9,5,'rapid'],[9,9,-3,'plunge']])
        self.assertFalse(audit.check(self.cfg,self.row,plan,dict(type='disc',w=20))['holderHits'])
        self.assertTrue(audit.check(self.cfg,self.row,plan,dict(type='rect',w=20,h=20))['holderHits'])

    def test_profile_cannot_silently_fall_back(self):
        for post in ('', 'fanuc', 'generic\nG0', None, [], {}):
            with self.assertRaises(ValueError):
                self.query('cam', audit=dict(self.cfg, post=post))
        self.cfg.pop('holder')
        with self.assertRaisesRegex(ValueError,'tutucu'):
            self.query('cam')
        for stickout in ('12', True, -2, 0, float('nan')):
            with self.assertRaises(ValueError):
                self.query('cam', audit=dict(self.cfg,holder=dict(self.holder,stickout=stickout)))
        self.cfg['post']='generic'
        self.assertEqual(self.query('cam'),cam.generate(self.model,self.row))


if __name__=='__main__':
    unittest.main()
