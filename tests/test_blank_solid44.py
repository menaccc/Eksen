"""CAM-frame billet geometry, actual cuts, and the independent solid check."""
import json
import math
from pathlib import Path
import sys
import tempfile
import unittest

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
import server
import Part
import complex37


class SolidBillet(unittest.TestCase):
    def setUp(self):
        self.solid=Part.makeBox(40,20,8,server.App.Vector(-20,-10,-8))
        self.blank=dict(type='rect',w=60,h=40,t=15,x=4,y=-3,top=3)
        self.setup=dict(op='rough37',tool=6,stepover=45,stepdown=2,safe=5,allowance=.25)
        self.cfg=dict(post='edingcnc',xmin=-100,xmax=100,ymin=-100,ymax=100,zmin=-55,
                      zmax=45,rpm=20000,feed=1200,gap=0,holder=dict(diameter=24,stickout=40))

    def test_offset_side_stock_and_top_cut_both_directions(self):
        for axis in ('x','y'):
            with self.subTest(axis=axis):
                p=complex37.checked(self.solid,dict(self.setup,axis=axis),self.cfg,blank=self.blank)
                self.assertEqual(p['blank44'],self.blank)
                self.assertEqual(p['geometryCheck']['segments'],len(p['moves'])-1)
                self.assertEqual(p['postCheck'],'linear-path-match')
                self.assertIn('(RAW RECT 60 X 40 X 15 MM)',p['gcode'])
                self.assertIn('(RAW CENTER X4 Y-3 TOP Z3)',p['gcode'])
                self.assertNotIn('STOCK EQUAL TO PART BOUNDS',p['gcode'])
                self.assertIn('BOTTOM STOCK REMAINS',p['gcode'])
                self.assertTrue(p['gcode'].endswith('M30\r\n'))
                self.assertEqual(p['moves'][0],[0,0,5,'rapid'])
                cuts=[m[:3] for m in p['moves'] if m[3]!='rapid']
                for i,expected in enumerate([4,-3]):
                    span=[m[i] for m in cuts]
                    self.assertAlmostEqual((max(span)+min(span))/2,expected,places=5)
                    self.assertGreater(max(span)-min(span),[60,40][i])
                levels=sorted(set(m[2] for m in cuts),reverse=True)
                self.assertEqual(levels[0],1)
                self.assertEqual(levels[-1],-8)
                self.assertTrue(all(a-b<=2.000001 for a,b in zip([3]+levels,levels)))
                for x,y,z in cuts:
                    if z<.25:
                        self.assertGreaterEqual(math.hypot(max(0,abs(x)-20),max(0,abs(y)-10)),3.25)

    def test_top_only_includes_no_phantom_side_or_bottom_passes(self):
        blank=dict(self.blank,w=40,h=20,x=0,y=0,t=11)
        p=complex37.checked(self.solid,self.setup,None,blank=blank)
        self.assertGreaterEqual(min(m[2] for m in p['moves']),.25)
        self.assertLess(min(m[2] for m in p['moves']),.3)
        self.assertNotIn('BOTTOM STOCK REMAINS',p['gcode'])
        with self.assertRaises(ValueError):
            complex37.checked(self.solid,self.setup,None,blank=dict(blank,top=0,t=8))

    def test_round_blank_clips_corners_and_requires_bounding_box(self):
        blank=dict(self.blank,type='disc',w=70,h=70)
        p=complex37.checked(self.solid,self.setup,self.cfg,blank=blank)
        self.assertIn('(RAW DISC ',p['gcode'])
        self.assertTrue(all(math.hypot(x-4,y+3)<39 for x,y,z,mode in p['moves']))
        for change in (dict(w=45,h=45),dict(w=75),dict(t=10),dict(x=17),dict(top=5)):
            with self.subTest(change=change),self.assertRaises(ValueError):
                complex37.checked(self.solid,self.setup,None,blank=dict(blank,**change))

    def test_limits_and_fixtures_check_the_new_envelope(self):
        fixture=dict(xmin=30,xmax=33,ymin=-6,ymax=1,z=2)
        for edit in (dict(gap=2),dict(xmax=29),dict(bars=[fixture]),
                     dict(holder=dict(diameter=16,stickout=10))):
            cfg=dict(self.cfg,**edit)
            with self.subTest(edit=edit):
                report=complex37.checked(self.solid,self.setup,cfg,inspect=True,blank=self.blank)
                self.assertTrue(report['issues'])
                with self.assertRaises(ValueError):
                    complex37.checked(self.solid,self.setup,cfg,blank=self.blank)
        with self.assertRaisesRegex(ValueError,'Güvenli Z'):
            complex37.checked(self.solid,dict(self.setup,safe=3.0000001),None,blank=self.blank)

    def test_solid_api_and_cam_document_preserve_position_and_raw_shape(self):
        model=json.loads((ROOT/'samples/Cep37.eksen').read_text(encoding='utf8'))['model']
        args=dict(model=model,autoCam=True,cam=dict(op='contour37',tool=6,safe=7),audit=self.cfg)
        legacy=json.loads(server.compute('cam',args))
        self.assertNotIn('blank44',legacy)
        blank=dict(self.blank,w=120,h=80,t=18)
        request=dict(args,blank44=blank)
        p=json.loads(server.compute('cam',request))
        self.assertEqual(p['moves'],legacy['moves'])
        self.assertIn('FACE RAW TOP',p['gcode'])
        self.assertTrue(any('Z0' in w for w in p['warnings']))
        blob=server.compute('export',dict(request,fmt='path'))
        with tempfile.TemporaryDirectory() as td:
            f=Path(td)/'Billet.FCStd'
            f.write_bytes(blob)
            doc=server.App.openDocument(str(f))
            try:
                self.assertEqual(json.loads(doc.EksenCAM.Blank44),blank)
                self.assertAlmostEqual(doc.Workpiece.Shape.BoundBox.ZMax,0,places=5)
                b=doc.RawBlank44.Shape.BoundBox
                self.assertEqual([b.Center.x,b.Center.y,b.ZMax,b.ZMin],[4,-3,3,-15])
            finally:
                server.App.closeDocument(doc.Name)
        for ep in ('audit','cam','export'):
            with self.subTest(endpoint=ep),self.assertRaises(ValueError):
                server.compute(ep,dict(args,fmt='path',blank44=dict(blank,w=20)))
