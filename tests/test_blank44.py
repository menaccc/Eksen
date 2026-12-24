"""CAM-only raw stock, checked with real planners and a re-opened FreeCAD file."""
from copy import deepcopy
from pathlib import Path
import io
import json
import math
import sys
import tempfile
import unittest
import zipfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server
import blank44
import cam


class RawBlank(unittest.TestCase):
    def setUp(self):
        self.model = server.parts.validate(dict(stock=dict(type='rect', w=40, h=30, t=8),
            features=[dict(type='hole', id='a', x=5, y=-4, d=6, through=True)]))
        self.face = dict(op='face', target='all', tool=6, stepdown=1, safe=6, stepover=50,
                         skin=.5, rpm=8000, plunge=160, feed=550, allowance=0)
        self.drill = dict(self.face, op='drill', target='a')
        self.raw = dict(type='rect', w=60, h=50, t=11, x=7, y=-4, top=2)
        self.cfg = dict(post='edingcnc', xmin=-100, xmax=100, ymin=-60, ymax=60,
                        zmin=-20, zmax=20, gap=0, rpm=15000, feed=1000,
                        holder=dict(stickout=30, diameter=20))

    def request(self, endpoint='cam', **edit):
        data = dict(model=self.model, cam=self.face, blank44=self.raw, audit=self.cfg,
                    jobs=dict(geometry=self.model, blank44=self.raw, rows=[self.face, self.drill]))
        data.update(edit)
        out = server.compute(endpoint, data)
        return out if endpoint=='export' or data.get('action')=='zip' else json.loads(out)

    def test_containment_is_exact_for_round_and_rectangular_stock(self):
        stock = self.model['stock']
        disk = dict(self.raw, type='disc', w=50, h=50, x=0, y=0)
        self.assertEqual(blank44.validate(disk, stock), disk)
        with self.assertRaises(ValueError):
            blank44.validate(dict(disk,x=.001),stock)
        rounded = dict(stock, r=5)
        needed = 2*(math.hypot(15,10)+5)
        raw = dict(disk,w=needed,h=needed)
        self.assertEqual(blank44.validate(raw, rounded), raw)
        with self.assertRaises(ValueError):
            blank44.validate(dict(raw,w=needed-.01,h=needed-.01),rounded)
        part = dict(type='disc',w=40,t=9)
        self.assertTrue(blank44.validate(dict(disk,x=3,y=4),part))
        self.assertTrue(blank44.validate(dict(self.raw,x=-10,y=5),part))
        with self.assertRaises(ValueError):
            blank44.validate(dict(disk,x=3,y=4.01),part)
        with self.assertRaises(ValueError):
            blank44.validate(dict(self.raw,x=10.1),part)

    def test_invalid_inputs_fail_closed_and_legacy_is_unchanged(self):
        original = deepcopy((self.model, self.face, self.raw))
        for changed in (dict(type='other'),dict(type='disc'),dict(x=10.01),dict(y=11),
                        dict(t=9.99),dict(top=-.1),dict(w=True),dict(h=None),dict(t='12'),
                        dict(y=float('nan')),dict(top=float('inf')),dict(top=.0001),
                        dict(gcode='M6'),dict(w=0)):
            with self.subTest(changed=changed), self.assertRaises(ValueError):
                self.request(blank44=dict(self.raw, **changed))
        for raw in ([], {}, True, dict(self.raw,top=0)):
            with self.assertRaises(ValueError):
                self.request(blank44=raw)
        old = self.request(blank44=None, audit=None)
        self.assertEqual(old,cam.generate(self.model,self.face))
        self.assertNotIn('blank44',old)
        self.assertEqual(old['passes'],1)
        self.assertEqual((self.model, self.face, self.raw),original)

    def test_facing_follows_offset_stock_while_drilling_stays_in_part_frame(self):
        face = self.request()
        self.assertEqual(face['passes'],2)
        self.assertEqual(face['blank44'], self.raw)
        self.assertEqual(face['extension'],'cnc')
        self.assertIn('RAW RECT 60 X 50 X 11 MM',face['gcode'])
        self.assertNotIn('XY STOCK EQUAL',face['gcode'])
        self.assertEqual(face['moves'][1],[-27,-29,6,'rapid'])
        self.assertEqual({p[2] for p in face['moves'] if p[3]=='cut'},{1,0})
        self.assertEqual(self.request('audit')['limits'],[[-27,41],[-29,21],[0,6]])
        self.assertEqual(self.request('cam',autoCam=True)['moves'],face['moves'])
        disk = dict(self.raw,type='disc',w=60,h=60,x=2,y=0)
        self.assertEqual(self.request('audit',blank44=disk)['limits'],[[-32,36],[-30,30],[0,6]])
        drill = self.request(cam=self.drill)
        self.assertIn('FACE RAW STOCK TO Z0',drill['gcode'])
        self.assertIn('Z0',drill['warnings'][0])
        self.assertEqual(drill['moves'],cam.generate(self.model,self.drill)['moves'])
        self.assertEqual(min(p[2] for p in drill['moves']), -8)
        self.assertTrue(any(p[:2]==[5,-4] for p in drill['moves']))

    def test_clearance_and_holder_follow_raw_blank_even_for_nonface(self):
        for setup in (self.face,self.drill):
            with self.assertRaisesRegex(ValueError,'Güvenli Z'):
                self.request(audit=None,cam=dict(setup,safe=2.0000001))
            with self.assertRaisesRegex(ValueError,'Güvenli Z'):
                self.request(audit=dict(self.cfg,gap=4),cam=setup)
        limits = dict(self.cfg, xmax=35)
        self.assertTrue(self.request('audit',audit=limits)['issues'])
        with self.assertRaisesRegex(ValueError,'X hareket'):
            self.request(audit=limits)
        holder = dict(self.cfg,holder=dict(stickout=9,diameter=12))
        self.assertFalse(self.request('audit',audit=holder,cam=self.drill,blank44=None)['issues'])
        self.assertTrue(self.request('audit',audit=holder,cam=self.drill)['holderHits'])
        with self.assertRaisesRegex(ValueError,'tutucu'):
            self.request(audit=holder,cam=self.drill)

    def test_plan_preconditions_apply_to_all_export_routes(self):
        for action in ('check','zip','preview','stock','cnc43'):
            for changed in (dict(blank44=None),dict(blank44=dict(self.raw,x=1)),
                            dict(jobs=dict(geometry=self.model,rows=[self.face])),
                            dict(jobs=dict(geometry=self.model,blank44=self.raw,rows=[self.drill]))):
                with self.subTest(action=action,changed=changed), self.assertRaises(ValueError):
                    self.request('jobs',action=action,index=0,**changed)
        first=self.request()
        report=self.request('jobs',action='stock')
        self.assertEqual(report['paths'][0], first['moves'])
        self.assertEqual(report['blank44'],self.raw)
        self.assertIn('2 mm',report['rows'][0]['target'])
        self.assertEqual(self.request('jobs',action='preview',index=0)['preview'],first)
        direct=self.request('jobs',action='cnc43')
        with zipfile.ZipFile(io.BytesIO(self.request('jobs',action='zip'))) as z:
            self.assertIn('Kütük · 60 × 50 × 11',z.read('OKU.txt').decode('utf8'))
            for row in direct['rows']:
                self.assertEqual(z.read(row['file']),row['gcode'].encode('ascii'))

    def test_stock_material_is_metadata_only_and_part_of_plan_snapshot(self):
        plain = self.request()
        self.raw['material'] = dict(name='  Takım çeliği (M6)  ', density=7850)
        custom = self.request()
        self.assertEqual(custom['blank44']['material'],dict(name='Takım çeliği (M6)',density=7850))
        self.assertEqual(custom['gcode'],plain['gcode'])
        self.assertEqual(custom['moves'],plain['moves'])
        self.assertEqual(self.raw['material']['name'],'  Takım çeliği (M6)  ')
        with zipfile.ZipFile(io.BytesIO(self.request('jobs',action='zip'))) as z:
            notes = z.read('OKU.txt').decode('utf8')
            self.assertIn('Takım çeliği (M6)',notes)
            self.assertIn('7850 kg/m³',notes)
            self.assertIn('0.25905 kg',notes)
        with self.assertRaisesRegex(ValueError,'kütüğü değişmiş'):
            self.request('jobs',action='zip',blank44=dict(self.raw,material=dict(name='Bakır')))
        self.raw.update(type='disc',w=60,h=60,x=0,y=0)
        self.assertIn(f"{math.pi*900*11*7850/1e9:.6g} kg",blank44.description(self.raw))
        self.raw['material']=dict(name='Bakır')
        self.assertNotIn(' kg',blank44.description(self.raw))
        self.assertEqual(self.request()['blank44']['material'],dict(name='Bakır'))
        invalid = [None,'bakır',{},dict(name='Çelik',nc='M6')]
        invalid += [dict(name=s) for s in ('', '  ', '<x>', 'X\nY', 'x'*65, False)]
        invalid += [dict(name='Çelik',density=d) for d in (None,True,0,1e7,'7850',float('nan'),float('inf'))]
        for data in invalid:
            with self.subTest(material=data), self.assertRaises(ValueError):
                self.request(blank44=dict(self.raw,material=data))

    def test_cam_fcstd_keeps_raw_solid_separate_and_in_g54(self):
        self.raw['material']=dict(name='Alüminyum 6082',density=2700)
        for raw in (self.raw,dict(self.raw,type='disc',w=60,h=60,x=3,y=-2)):
            with self.subTest(shape=raw['type']), tempfile.TemporaryDirectory() as td:
                p=Path(td)/'stock.FCStd'
                p.write_bytes(self.request('export',fmt='path',blank44=raw,autoCam=True))
                doc=server.App.openDocument(str(p))
                try:
                    obj=doc.getObject('RawBlank44')
                    self.assertFalse(obj.Visibility)
                    bounds=obj.Shape.optimalBoundingBox(False,False)
                    self.assertAlmostEqual(bounds.Center.x,raw['x'])
                    self.assertAlmostEqual(bounds.Center.y,raw['y'])
                    self.assertAlmostEqual(bounds.ZMax,2)
                    self.assertAlmostEqual(bounds.ZMin,-9)
                    self.assertAlmostEqual(doc.Workpiece.Shape.BoundBox.ZMax,0,places=5)
                    self.assertEqual(json.loads(doc.EksenCAM.Blank44),raw)
                    self.assertEqual(json.loads(doc.EksenCAM.Setup)['skin'],raw['top'])
                finally:
                    server.App.closeDocument(doc.Name)
