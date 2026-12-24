"""Non-centred and tilted native sheets must match the actual sketch, including punches."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server
import json, math, unittest
import sheet
from server import App


class SheetFromSketch(unittest.TestCase):
    def tearDown(self):
        self.assertFalse(App.listDocuments())

    def test_offset_and_edit(self):
        frame=dict(id=0,origin=[60,40,8],u=[1,0,0],v=[0,1,0],normal=[0,0,1])
        s=dict(type='P',t=1.5,w=80,length=40,sketchFrame=frame)
        for t in (1.5,4):
            model=dict(sheet=dict(s,t=t))
            data=json.loads(server.compute('mesh',dict(model=model)))
            self.assertEqual(data['model']['sheet']['sketchFrame'],frame)
            lo,hi=data['mesh']['bounds']
            self.assertLess(math.dist(lo,[20,20,8-t]),1e-5)
            self.assertLess(math.dist(hi,[100,60,8]),1e-5)
            self.assertAlmostEqual(data['mesh']['volume'],3200*t,places=5)
            self.assertAlmostEqual(sheet.request(dict(model=model))['area'],3200,places=6)

    def test_tilted_holes_rounding_and_flat_pattern(self):
        frame=dict(id=0,origin=[20,-5,15],u=[.8,0,.6],v=[-.6,0,.8],normal=[0,-1,0])
        s=dict(type='P',t=1.5,w=80,length=40,sketchFrame=frame,
               corner=dict(kind='round',size=3),
               holes=[dict(panel='web',kind='circle',x=20,y=15,d=4),
                      dict(panel='web',kind='slotY',x=47,y=18,d=4,l=10),
                      dict(panel='web',kind='rect',x=64,y=28.5,d=8,l=7,rv=1)])
        area=3200-(4-math.pi)*9-4*math.pi-(24+4*math.pi)-(56-(4-math.pi))
        model=dict(sheet=s)
        shape=sheet._solid(model)
        box=shape.optimalBoundingBox(False,False)
        self.assertAlmostEqual(shape.Volume,area*1.5,places=5)
        self.assertAlmostEqual(box.YMin,-5)
        self.assertAlmostEqual(box.YMax,-3.5)
        self.assertFalse(shape.isInside(App.Vector(7,-4.25,-1),.00001,False))
        self.assertTrue(shape.isInside(App.Vector(20,-4.25,15),.00001,False))
        flat=sheet.request(dict(model=model))
        self.assertAlmostEqual(flat['area'],area,places=5)
        self.assertEqual(flat['loops'],4)
        circle=next(c for c in flat['paths'] if c[0]=='circle')
        self.assertLess(math.dist(circle[1:],[20,15,2]),1e-6)
        self.assertTrue(server.compute('export',dict(model=model,fmt='fcstd')).startswith(b'PK'))

    def test_positioned_sheet_refold(self):
        frame=dict(id=0,origin=[15,10,0],u=[1,0,0],v=[0,0,1],normal=[0,-1,0])
        s=dict(type='L',t=2,h=20,r=3,k=.4,w=80,length=40,sketchFrame=frame)
        panel=sheet._plane_on_panel(s,sheet.layout(s),'left')
        vectors=[list(panel.Rotation.multVec(App.Vector(*xyz))) for xyz in ((1,0,0),(0,1,0),(0,0,1))]
        plane=dict(id=0,origin=list(panel.multVec(App.Vector(7,20,1))),u=vectors[0],v=vectors[1],normal=vectors[2])
        cut=dict(kind='extrude',mode='cut',length=2.1,profile=dict(type='circle',r=2),plane=plane)
        m=dict(sheet=s,operations=[cut])
        opened=sheet.request(dict(model=m,action='refold',revised=dict(s,open=True)))
        self.assertEqual(opened['counts']['left'],1)
        back=sheet.request(dict(model=dict(sheet=dict(s,open=True),operations=opened['operations']),
                                action='refold',revised=s))
        self.assertLess(math.dist(back['operations'][0]['plane']['origin'],plane['origin']),1e-6)
        with self.assertRaises(ValueError):
            sheet.validate(dict(s,sketchFrame=dict(frame,v=frame['u'])))


if __name__=='__main__':
    unittest.main()
