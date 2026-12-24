"""Real sweep, wall, dimension, validation, export and reload tests."""
import json
import math
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server
import Part
import routing

PIPE=dict(kind='pipe',d=16,w=20,h=12,radius=26,t=2,extra=13,
          points=[[0,0,0],[120,0,0],[120,90,0],[120,90,100]])


class RoutingTests(unittest.TestCase):
    def preview(self,**fields):
        raw=server.compute('routing',dict(route=dict(PIPE,**fields)))
        return json.loads(raw)
    def test_tangent_bends_and_3d(self):
        a=self.preview()
        length=310-4*26+26*math.pi
        self.assertAlmostEqual(a['length'],length)
        self.assertAlmostEqual(a['cut'],length+13)
        self.assertAlmostEqual(a['volume'],length*math.pi*28,places=4)
        self.assertEqual(len(a['pieces']),5)
        self.assertAlmostEqual(a['pieces'][1]['start'],94)
        self.assertAlmostEqual(a['pieces'][3]['angle'],90)
        self.assertGreater(len(a['mesh']['faces']),100)
    def test_identity_and_non_right_angle(self):
        p=self.preview(points=[[1,2,3],[101,2,3],[201,102,3]])
        self.assertAlmostEqual(p['pieces'][1]['angle'],45)
        self.assertAlmostEqual(p['length'],100+math.sqrt(20000)-52*math.tan(math.pi/8)+26*math.pi/4)
        p=self.preview(points=[[1,2,3],[1,2,6],[1,2,40]])
        self.assertAlmostEqual(p['length'],37)
    def test_sections(self):
        for name,area in [('wire',64*math.pi),('conduit',28*math.pi),('rect',240),('tray',80),
                          ('duct',112),('round',64*math.pi),('ribbon',240)]:
            with self.subTest(name=name):
                p=self.preview(kind=name,roll=30,points=[[0,0,0],[15,25,90]])
                self.assertAlmostEqual(p['volume'],area*p['length'],places=4)
        for k in ['tray','duct','rect','ribbon']:
            self.assertGreater(self.preview(kind=k,roll=5)['volume'],0)
    def test_flexible(self):
        for kind in ('hose','cable'):
            with self.subTest(kind=kind):
                p=self.preview(kind=kind,mode='spline')
                self.assertGreater(p['length'],310)
                self.assertGreater(p['pieces'][0]['minRadius'],26)
        with self.assertRaises(ValueError):self.preview(kind='hose',mode='spline',radius=1000)
    def test_invalid(self):
        for data in [dict(kind='bad'),dict(t=8),dict(radius=6),dict(extra=-1),dict(radius=60),
                     dict(points=[[0,0,0]]*2),dict(points=[[0,0,0],[0,0,200],[0,0,50]]),
                     dict(points=[[0,0,0],[200,0,0],[200,150,0],[60,150,0],[60,-140,0]]),
                     dict(points=[[0,0,0],[1,2,float('nan')]]),dict(points=[[0,0,0]]*33)]:
            with self.subTest(data=data),self.assertRaises(ValueError):self.preview(**data)
    def test_parametric_project(self):
        p=json.loads(server.compute('routing',dict(route=PIPE,insert=True)))
        r=json.loads(server.compute('mesh',dict(model=p['model'])))
        self.assertAlmostEqual(r['mesh']['volume'],p['volume'],places=4)
        self.assertEqual(r['model']['exchange']['route'],routing.validate(PIPE))
    def test_exports(self):
        out=lambda fmt:server.compute('routing',dict(route=PIPE,fmt=fmt))
        self.assertIn('Kesim boyu',out('csv').decode('utf-8-sig'))
        self.assertIn(b'BEND_START',out('dxf'))
        with tempfile.TemporaryDirectory() as t:
            path=Path(t)/'part.step'
            path.write_bytes(out('step'))
            obj=Part.read(str(path))
            self.assertTrue(obj.isValid())
            self.assertEqual(len(obj.Solids),1)
            self.assertAlmostEqual(obj.Volume,self.preview()['volume'],places=3)


if __name__=='__main__':unittest.main()
