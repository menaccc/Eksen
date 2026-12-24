"""Projection registration, scoped cut views and circular dimensions."""
import unittest, math, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server, drawing, Part
V=server.App.Vector


class LinkedViewTests(unittest.TestCase):
    def setUp(self):
        self.blocks=Part.Compound([Part.makeBox(20,12,7),Part.makeBox(8,18,7,V(25,0,0))])

    def test_filter(self):
        data=drawing.project(self.blocks,{'hidden':{'top':[0]}})
        self.assertEqual(data['top']['parts'][0],None)
        self.assertEqual(data['top']['bounds'],[25,-18,33,0])
        self.assertEqual(data['front']['bounds'],[0,-7,33,0])
        self.assertEqual(data['front']['parts'][0],(20,-7))
        for hidden in ({'right':[1,0]},{'top':[False]},[],{'front':[3]}):
            with self.assertRaises(ValueError):drawing.project(self.blocks,{'hidden':hidden})

    def test_plane_scope(self):
        v=drawing.project(self.blocks,dict(kind='section',axis='z',scope=[1]))['section']
        self.assertEqual(v['area'],8*18)
        self.assertEqual(v['bounds'],[0,-18,33,0])
        self.assertEqual([h['part'] for h in v['hatch']],[1])
        with self.assertRaises(ValueError):
            drawing.project(self.blocks,dict(kind='section',axis='z',scope=[]))

    def test_exploded_anchors(self):
        def layer(x):
            return drawing.project(self.blocks,dict(kind='explode',axis='x',spacing=x))['explode']['parts']
        a,b=layer(0),layer(40)
        self.assertEqual(a[0],b[0])
        self.assertAlmostEqual(b[1][0]-a[1][0],40/math.sqrt(2),places=5)

    def test_arc_lengths(self):
        disc=Part.makeCylinder(7,5,V(),V(0,0,1),90)
        v=drawing.project(disc)['top']
        self.assertGreater(len(v['arcs']),0)
        self.assertAlmostEqual(v['arcs'][0][-1],3.5*math.pi,places=5)
