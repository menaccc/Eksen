"""Native press-brake sections from tilted mid-surface profiles."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server
from server import App
from pathlib import Path
import sheet
import Part
import json
import math
import shutil
import subprocess
import unittest

ROOT=Path(__file__).resolve().parents[1]
BUILD=r"""
global.window={}
require('./ui/sheet.js')
require('./ui/foldSketch.js')
require('./ui/sketchSheet.js')
const [row,thickness,params]=JSON.parse(require('fs').readFileSync(0,'utf8'))
console.log(JSON.stringify(window.SketchSheet.make(row,thickness,params)))
"""

@unittest.skipUnless(shutil.which('node'),'Node required to exercise the sketch-to-sheet builder')
class FoldSketch(unittest.TestCase):
    def tearDown(self):
        self.assertFalse(App.listDocuments())

    def section(self,points,expected,thickness=2,radius=3):
        length=54
        plane=dict(id=0,origin=[5,7,-13],u=[.8,0,.6],v=[-.6,0,.8],normal=[0,-1,0])
        spec=dict(profile=dict(type='polygon',points=points),plane=plane,z=-3,open=True)
        row=dict(id='@dfold',name='Kesit',spec=spec)
        params=dict(length=length,r=radius,k=.4)
        sheet_spec=json.loads(subprocess.check_output(
            ['node','-e',BUILD],input=json.dumps([row,thickness,params]).encode(),cwd=ROOT))
        self.assertEqual(sheet_spec['type'],expected)
        model=dict(sheet=sheet_spec,draftSketches=[row])
        data=server.compute('mesh',dict(model=model),True)
        self.assertEqual(data['model']['sheet']['sourceDraft'],row['id'])
        self.assertIn(row['id'],data['mesh']['draftSketchPaths'])
        shape=sheet._solid(data['model'])
        self.assertTrue(shape.isValid())
        self.assertEqual(len(shape.Solids),1)
        def world(x,y,depth=0):
            return App.Vector(5+.8*x-.6*y,10-depth,-13+.6*x+.8*y)
        for point in (points[0],points[-1]):
            for depth in [-length/2,0,length/2]:
                v=Part.Vertex(world(*point,depth))
                self.assertLess(shape.distToShape(v)[0],1e-5)
        x,y=points[1] if len(points)>2 else points[0]
        b=points[2] if len(points)>2 else points[1]
        x,y=(x+b[0])/2,(y+b[1])/2
        for d in [0,-26.99,26.99]:
            self.assertTrue(shape.isInside(world(x,y,d),1e-6,False))
        self.assertFalse(shape.isInside(world(x,y,27.01),1e-6,False))
        legs=[(x2-x1,y2-y1) for (x1,y1),(x2,y2) in zip(points,points[1:])]
        angles=[math.atan2(abs(x*y2-y*x2),x*x2+y*y2) for (x,y),(x2,y2) in zip(legs,legs[1:])]
        mid=radius+thickness/2
        straight=sum(math.hypot(*v) for v in legs)-sum(2*mid*math.tan(a/2) for a in angles)
        self.assertAlmostEqual(shape.Volume,length*thickness*(straight+mid*sum(angles)),delta=.001)
        blank=sheet.request(dict(model=model))
        self.assertAlmostEqual(blank['width'],straight+(radius+thickness*.4)*sum(angles),delta=.00001)
        self.assertAlmostEqual(blank['area'],blank['width']*length,places=5)
        return shape

    def test_straight_L_U_Z_in_tilted_plane(self):
        for kind,pts in [
            ('P',[[0,0],[40,30]]),
            ('L',[[0,20],[0,0],[60,0]]),
            ('U',[[4,-26],[0,0],[60,0],[73,-15]]),
            ('Z',[[4,26],[0,0],[60,0],[73,-15]])]:
            with self.subTest(type=kind):
                a=self.section(pts,kind)
                b=self.section(pts[::-1],kind)
                self.assertLess((a.CenterOfMass-b.CenterOfMass).Length,.00001)
                self.assertAlmostEqual(a.Volume,b.Volume,delta=.001)

    def test_same_mid_profile_after_changing_gauge_and_bend_radius(self):
        for t,r in ((1.5,2),(4,5)):
            self.section([[-20,0],[0,0],[0,80],[-20,80]],'U',t,r)


if __name__=='__main__':
    unittest.main()
