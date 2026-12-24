import unittest
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server, constraints


class SketchLocks(unittest.TestCase):
    def test_target_lock(self):
        spec=dict(kind='extrude',length=8,profile=dict(type='polygon',points=[[0,0],[20,0],[20,15],[0,15]]))
        spec['relations']=[dict(t='Horizontal',a=0)]
        a=constraints.run(dict(spec=spec,action='fix',target=0))
        self.assertEqual(a['dof'],4)
        self.assertEqual(len(a['relations']),4)
        with self.assertRaises(ValueError):constraints.run(dict(spec=spec,action='pin',target=-1))
        s=dict(kind='extrude',length=8,profile=dict(type='circle',x=3,y=7,r=2))
        self.assertEqual(constraints.run(dict(spec=s,action='pin',target=0))['dof'],1)
        self.assertEqual(constraints.run(dict(spec=s,action='fix',target=0))['dof'],0)

    def test_custom_axis(self):
        # A vertical edge in the notch of a concave profile bisects the two hole centres.
        spec=dict(kind='extrude',length=8,profile=dict(type='polygon',points=[[-20,-20],[20,-20],[20,20],[0,20],[0,0],[-20,0]]),
                  innerProfiles=[dict(type='circle',x=x,y=-10,r=1) for x in (-10,10)])
        spec['relations']=[dict(t='SymLine',a=6,b=7,c=3)]
        self.assertEqual(constraints.run(dict(spec=spec))['dof'],16)
