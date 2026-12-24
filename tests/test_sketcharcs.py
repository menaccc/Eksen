"""Circular sketch entities, construction geometry and exact native exports."""
import json
import math
from pathlib import Path
import sys
import unittest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server, parts
import FreeCAD as App
import Part

class ArcSketch(unittest.TestCase):
    def setUp(self):
        self.p=dict(type="polygon",points=[[-15,-10],[15,-10],[15,10],[-15,10]],bulges=[0,0,1,0])
        self.spec=dict(profile=self.p,kind="extrude",length=20)
    def mesh(self):
        return server.compute('mesh',dict(model=dict(base=self.spec)),True)['mesh']
    def test_area_and_analytic_edge(self):
        for k in (1, .5, -.15, 1.7):
            self.p["bulges"][2]=k
            doc,obj=parts.build(parts.validate(dict(base=self.spec)))
            try:
                self.assertTrue(obj.Shape.isValid())
                edges=[e.Curve for e in obj.Shape.Edges if isinstance(e.Curve,Part.Circle)]
                self.assertEqual(len(edges),2)
                r=30*(1+k*k)/(4*abs(k))
                theta=4*math.atan(k)
                self.assertAlmostEqual(edges[0].Radius,r,places=5)
                self.assertAlmostEqual(obj.Shape.Volume,20*(600+r*r*(theta-math.sin(theta))/2),places=5)
            finally:App.closeDocument(doc.Name)
    def test_guide_does_not_change_shape(self):
        self.spec['guides']=[dict(kind='point',points=[[3,2]]),dict(kind='line',points=[[1,-10],[5,10]]),dict(kind='center',points=[[0,-15],[0,15]])]
        data=self.mesh()
        self.assertAlmostEqual(data['volume'],20*(600+112.5*math.pi),places=5)
        self.assertIsNone(data['camModel'])
    def test_hole_and_step(self):
        self.spec['innerProfiles']=[dict(type='circle',x=0,y=0,r=2)]
        v=self.mesh()['volume']
        self.assertAlmostEqual(v,20*(600+108.5*math.pi),places=5)
        step=server.compute('export',dict(fmt='step',model=dict(base=self.spec)))
        restored=json.loads(server.compute('step',step))['mesh']
        self.assertAlmostEqual(v,restored['volume'],places=4)
    def test_bad_arcs(self):
        for k in (True,float('nan'),101,'0.4',1.e-10,-1.43):
            self.p['bulges'][2]=k
            with self.assertRaises(ValueError):self.mesh()
        self.p['bulges']=[0,1,0]
        with self.assertRaises(ValueError):self.mesh()
        self.p['bulges']=[0,0,1,0]
        self.p['r']=2
        with self.assertRaises(ValueError):self.mesh()
    def test_revolve_across_axis(self):
        self.spec.update(kind='revolve',axis='x')
        self.p['points']=[[-15,2],[15,2],[15,22],[-15,22]]
        self.p['bulges']=[1,0,0,0]
        with self.assertRaises(ValueError):self.mesh()

if __name__=="__main__":unittest.main()
