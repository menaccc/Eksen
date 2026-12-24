"""Grouped analytic-volume checks. Requires FreeCAD's Python interpreter."""
import json
import math
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import App
import parts
import profiles

PI=math.pi
STOCK=dict(type='rect',w=60,h=40,t=20,r=0)
XY=dict(id=0,origin=[0,0,0],normal=[0,0,1],u=[1,0,0],v=[0,1,0])


def circle(r,x=0,y=0):
    return dict(type="circle",x=x,y=y,r=r)


class Solid10(unittest.TestCase):
    def setUp(self):
        self.start=set(App.listDocuments())

    def tearDown(self):
        for name in set(App.listDocuments())-self.start:
            App.closeDocument(name)

    def volume(self,model,expected):
        clean=parts.validate(model)
        self.assertEqual(clean,parts.validate(json.loads(json.dumps(clean))))
        doc,obj=parts.build(clean)
        self.assertTrue(obj.Shape.isValid())
        self.assertEqual(len(obj.Shape.Solids),1)
        self.assertAlmostEqual(obj.Shape.Volume,expected,delta=1.e-4)
        App.closeDocument(doc.Name)

    def test_free_axis_and_reverse(self):
        # Offset diagonal line through (3,2) with unit vector (3/5,4/5).
        raw=dict(kind="revolve",axis="line",axisPoints=[[3,2],[6,6]],profile=circle(2,11,-4))
        for total,extra in [(360,{}),(135,dict(angleMode="two",angle=90,reverseAngle=45)),
                            (70,dict(angleMode="mid",angle=70,plane=XY))]:
            self.volume(dict(base=dict(raw,**extra)),PI*4*2*PI*10*total/360)
        for invalid in [dict(axisPoints=[[0,0],[0,0]]),dict(profile=circle(3,3,2))]:
            with self.assertRaises(ValueError):
                profiles.validate(dict(raw,**invalid))

    def test_selected_nested_and_drafted_regions(self):
        op=dict(kind="extrude",mode="cut",profile=circle(10),innerProfiles=[circle(6),circle(2)],length=5)
        for indices,area in [(None,68),([0,2],96),([1],36)]:
            item=dict(op,regions=indices) if indices else op
            self.volume(dict(stock=STOCK,operations=[item]),48000-5*PI*area)
        base=dict(kind="extrude",length=5,profile=circle(10),innerProfiles=[circle(4)],taper=5)
        dr=5*math.tan(math.radians(5))
        self.volume(dict(base=base),PI*5*(84+14*dr))

    def test_inclined_start_and_end(self):
        c=2**-.5
        slope=dict(XY,origin=[0,0,-4],normal=[c,0,c],u=[c,0,-c])
        op=dict(kind="extrude",mode="cut",profile=circle(2),length=7,start=slope,slopingStart=True)
        self.volume(dict(stock=STOCK,operations=[op]),48000-PI*4*7)
        op.update(end="face",endPlane=dict(XY,origin=[0,0,-14]))
        self.volume(dict(stock=STOCK,operations=[op]),48000-PI*4*10)

    def test_associative_limits(self):
        doc,obj=parts.build(parts.validate(dict(stock=STOCK)))
        mesh=parts.mesh(obj)
        corners=mesh["brepCorners"]
        i=next(i for i,p in enumerate(corners,1) if p[2]<-19)
        bottom=next(f for f in mesh["planes"] if f["normal"][2]<-.99)
        App.closeDocument(doc.Name)
        link=dict(faces=mesh["brepFaceCount"],vertices=len(corners))
        point=corners[i-1]
        vertex=dict(XY,origin=point,association=dict(link,kind="vertex",index=i,
                    sides=[-1 if a<0 else 1 for a in point]))
        face=dict(bottom,association=dict(link,kind="face",index=bottom["id"]))
        for t in [20,27]:
            stock=dict(STOCK,t=t)
            for limit in [face,vertex]:
                op=dict(kind="extrude",mode="cut",profile=circle(2),length=1,end="offset",endPlane=limit,endOffset=2)
                self.volume(dict(stock=stock,operations=[op]),2400*t-4*PI*(t-2))
                back=dict(kind="extrude",mode="cut",profile=circle(2),length=-4,start=vertex)
                self.volume(dict(stock=stock,operations=[back]),2400*t-16*PI)

    def test_joined_counterbores(self):
        for pilot,pitch in [(circle(3),0),(dict(type="slot",w=16,h=6,x=0,y=0,angle=21),10)]:
            op=dict(kind="extrude",plane=XY,profile=pilot,mode="cut",length=1,end="through",
                    stages=[dict(d=12,depth=2),dict(d=9,depth=5)])
            area=lambda d: PI*d*d/4+pitch*d
            self.volume(dict(stock=STOCK,operations=[op]),48000-area(12)*2-area(9)*3-area(6)*15)
            with self.assertRaises(ValueError):
                profiles.validate(dict(op,stages=op["stages"][::-1]))


if __name__=="__main__":
    unittest.main()
