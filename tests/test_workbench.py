"""Regression checks for sketch to CAM and the v0.2 composite part workflow."""
import json, math, sys, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server
import Part

def rect():
    return {'base':dict(kind='extrude',length=16,profile=dict(type='polygon',
                        points=[[-50,-30],[50,-30],[50,30],[-50,30]])),
            'operations':[dict(kind='extrude',mode='cut',length=16,
                            profile=dict(type='circle',x=25,y=0,r=4))]}

def compute(name,part,**kwargs):
    return server.compute(name,dict(model=part,**kwargs))

class Workbench(unittest.TestCase):
    def test_sketch_cam(self):
        m=rect()
        shape=json.loads(compute('mesh',m))['mesh']
        self.assertAlmostEqual(shape['volume'],16*(6000-16*math.pi),places=6)
        self.assertEqual(shape['camModel']['features'][0]['d'],8)
        cam=dict(op='drill',tool=8,target='matched')
        path=json.loads(compute('cam',m,cam=cam))
        self.assertIn([25.,0.,-16.,'plunge'],path['moves'])
        self.assertTrue(compute('export',m,cam=cam,fmt='path').startswith(b'PK'))
        self.assertIn(b'CIRCLE',compute('export',m,fmt='dxf'))

    def test_reject_unsafe_assumptions(self):
        for edit in ('shifted','negative','revolve','finish','nonrect'):
            m=rect()
            if edit=='shifted':m['base']['z']=1
            if edit=='negative':m['base']['length']=-1
            if edit=='revolve':m['base']['kind']='revolve'
            if edit=='finish':m['finishing']=[dict(type='fillet',value=2,edges=[1])]
            if edit=='nonrect':m['base']['profile']['points'][2][0]=35
            with self.subTest(edit):
                with self.assertRaises(ValueError):compute('cam',m,cam=dict(op='profile'))

    def test_mating_and_clash(self):
        m=server.samples()[4]['model']
        d=json.loads(compute('mesh',m))['mesh']
        self.assertFalse(d['clashes'])
        self.assertEqual(len(d['components']),2)
        self.assertAlmostEqual(d['bounds'][1][0]-d['bounds'][0][0],112,places=4)
        m['components'][1]['mate']['offset']=-3
        d=json.loads(compute('mesh',m))['mesh']
        self.assertAlmostEqual(d['clashes'][0][2],math.pi*(31**2-24**2)*3,places=4)

    def test_selectable_edges_and_static_exports(self):
        m=server.samples()[3]['model']
        d=json.loads(compute('mesh',m))['mesh']
        self.assertEqual(len(d['edgeIds']),len(d['edges']))
        self.assertEqual(len(d['edgeKeys']),len(d['edges']))
        self.assertGreater(len(d['edgeIds']),12)
        self.assertIsNone(d['camModel'])
        with self.assertRaises(ValueError):compute('export',m,fmt='path',cam=dict(op='profile'))
        self.assertFalse(server.App.listDocuments())
