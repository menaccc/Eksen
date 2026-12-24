import json
import math
from pathlib import Path
import sys
import tempfile
import unittest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server, constraints, parts, profiles
from server import App

RECT=dict(type='polygon',points=[[-25,-15],[25,-15],[25,15],[-25,15]])
RING=dict(type='circle',x=0,y=0,r=20)


class Relations(unittest.TestCase):
    def setUp(self):
        self.before=set(App.listDocuments())
        self.s=dict(kind='extrude',length=10,profile=RECT)
    def tearDown(self):
        self.assertEqual(self.before,set(App.listDocuments()))
    def solve(self,rows=(),action='solve'):
        raw=dict(self.s,relations=[*self.s.get('relations',[]), *rows])
        response=json.loads(server.compute('constraints',dict(spec=raw,action=action)))
        self.s.update(response)
        return response['dof']
    def volume(self):
        data=json.loads(server.compute('mesh',dict(model=dict(base=self.s))))
        self.assertEqual(data['model']['base']['relations'],self.s['relations'])
        return data['mesh']['volume']
    def test_dimensions_full_definition_and_reference(self):
        self.assertEqual(self.solve(),8)
        self.assertEqual(self.solve(action='auto'),4)
        self.assertEqual(self.solve([dict(t='Distance',a=0,v=68),dict(t='Distance',a=1,v=23),dict(t='DX',a=0,b=2,v=1,ref=True)]),2)
        self.assertAlmostEqual(self.s['relations'][-1]['v'],68)
        self.assertEqual(self.solve(action='fully'),0)
        self.assertAlmostEqual(self.volume(),68*23*10,places=3)
        self.s['relations'][4]['v']=52
        self.assertEqual(self.solve(),0)
        self.assertAlmostEqual(self.s['relations'][6]['v'],52)
        self.assertAlmostEqual(self.volume(),52*23*10,places=3)
    def test_conflict_and_redundancy(self):
        self.solve(action='auto')
        with self.assertRaisesRegex(ValueError,'ilişki|çözülemedi'):
            self.solve([dict(t='Vertical',a=0)])
        self.solve([dict(t='Distance',a=0,v=50)])
        with self.assertRaisesRegex(ValueError,'ilişki|çözülemedi'):
            self.solve([dict(t='Distance',a=0,v=40)])
        with self.assertRaisesRegex(ValueError,'ilişki|çözülemedi'):
            self.solve([dict(t='Distance',a=0,v=50)])
    def test_concentric_export(self):
        self.s.update(profile=RING,innerProfiles=[dict(type='circle',x=1,y=-1,r=5)])
        self.assertEqual(self.solve([dict(t='Concentric',a=0,b=1),dict(t='Diameter',a=0,v=50),dict(t='Radius',a=1,v=6)]),2)
        self.assertAlmostEqual(self.volume(),math.pi*(25**2-36)*10,places=4)
        self.assertEqual(self.solve(action='fully'),0)
        data=server.compute('export',dict(model=dict(base=self.s),fmt='fcstd'))
        with tempfile.TemporaryDirectory() as folder:
            path=Path(folder)/'sketch.FCStd'
            path.write_bytes(data)
            doc=App.openDocument(str(path))
            try:
                sketch=doc.getObject('Sketch')
                self.assertEqual(sketch.solve(),0)
                self.assertTrue(sketch.FullyConstrained)
                self.assertEqual(sketch.Constraints[0].Type,'Coincident')
                self.assertEqual(sketch.Constraints[1].Type,'Diameter')
                sketch.setDatum(1,60.)
                doc.recompute()
                self.assertAlmostEqual(doc.getObject('Extrude').Shape.Volume,math.pi*(30**2-36)*10,places=3)
            finally:App.closeDocument(doc.Name)
    def test_holes_and_symmetric_equal(self):
        self.s.update(innerProfiles=[dict(type='circle',x=-12,y=0,r=3),dict(type='circle',x=13,y=0,r=4)])
        self.assertEqual(self.solve([dict(t='SymOrigin',a=4,b=5),dict(t='EqualRadius',a=4,b=5),dict(t='Radius',a=4,v=2)]),10)
        a,b=self.s['innerProfiles']
        self.assertAlmostEqual(a['x'],-b['x'])
        self.assertAlmostEqual(a['r'],b['r'])
        self.assertAlmostEqual(self.volume(),(50*30-8*math.pi)*10,places=3)
    def test_angle_and_point_dimensions(self):
        self.assertEqual(self.solve([dict(t='Angle',a=0,v=0),dict(t='Angle2',a=0,b=1,v=90),dict(t='Parallel',a=0,b=2),dict(t='Perpendicular',a=0,b=3)]),4)
        self.assertEqual(self.solve([dict(t='DY',a=0,b=2,v=25),dict(t='DX',a=0,b=2,v=60),dict(t='X',a=0,v=-30),dict(t='Y',a=0,v=-10)]),0)
        self.assertAlmostEqual(self.volume(),60*25*10,places=4)
    def test_reference_dimensions_and_native_relations(self):
        self.solve([dict(t='Angle',a=1,v=90,ref=True),dict(t='Length',a=0,b=2,v=5,ref=True)])
        self.assertAlmostEqual(self.s['relations'][0]['v'],90)
        self.assertAlmostEqual(self.s['relations'][1]['v'],math.hypot(50,30))
        self.assertEqual(self.solve(action='fully'),0)
        self.assertAlmostEqual(self.volume(),15000,places=3)
    def test_invalid_dimension_and_stale_geometry(self):
        for row in [None,dict(t='Horizontal',a=-1),dict(t='Radius',a=0,v=5),dict(t='Parallel',a=0,b=0),
                    dict(t='Length',a=0,b=1,v=float('inf')),dict(t='X',a=False,v=2),dict(t='XX',a=0)]:
            with self.assertRaises(ValueError):self.solve([row])
        with self.assertRaises(ValueError):self.solve([dict(t='Horizontal',a=0)]*201)
        with self.assertRaises(ValueError):server.compute('mesh',dict(model=dict(base=dict(self.s,relations=[dict(t='Distance',a=0,v=59)]))))
        self.s.update(profile=dict(RECT,r=2))
        with self.assertRaises(ValueError):self.solve()
    def test_closed_profiles_only(self):
        self.s.update(profile=RING,innerProfiles=[dict(type='circle',x=14,y=0,r=1)])
        with self.assertRaises(ValueError):self.solve([dict(t='Radius',a=1,v=10)])
    def test_midpoint_and_axis_relations(self):
        self.s.update(innerProfiles=[dict(type='circle',x=x,y=y,r=2) for x,y in [(-15,0),(15,0),(1,1)]])
        self.assertEqual(self.solve([dict(t='Midpoint',a=4,b=5,c=6)]),15)
        a,b,c=self.s['innerProfiles']
        for key in ('x','y'):
            self.assertAlmostEqual(c[key],(a[key]+b[key])/2,places=5)
        for t,b,expected in [('AlignX',1,16),('AlignY',3,16),('SymX',3,15),('SymY',1,15)]:
            self.s['relations']=[]
            self.assertEqual(self.solve([dict(t=t,a=0,b=b)]),expected)
        with self.assertRaises(ValueError):
            self.solve([dict(t='Midpoint',a=4,b=5,c=5)])
    def test_extended_line_and_tangent(self):
        self.s.update(profile=dict(type='polygon',points=[[-30,-20],[0,-20],[30,-20],[30,20],[-30,20]]))
        self.assertEqual(self.solve([dict(t='Collinear',a=0,b=1)]),9)
        self.s.update(profile=dict(type='polygon',points=[[-30,-20],[30,-20],[30,0],[0,0],[0,20],[-30,20]]),
                      innerProfiles=[dict(type='circle',x=-10,y=2,r=2)],relations=[])
        self.assertEqual(self.solve([dict(t='Tangent',a=2,b=6)]),14)
        self.s['innerProfiles'][0]['y']=0
        self.s['relations']=[]
        self.assertEqual(self.solve([dict(t='PointOnLine',a=6,b=2)]),14)
    def test_pattern_revolve(self):
        self.s.update(kind='revolve',profile=dict(type='circle',x=20,y=0,r=2))
        self.solve([dict(t='X',a=0,v=20),dict(t='Diameter',a=0,v=6)])
        self.assertAlmostEqual(self.volume(),2*math.pi**2*9*20,places=4)

if __name__=='__main__':unittest.main()
