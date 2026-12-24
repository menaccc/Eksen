"""Independent volume and development checks for asymmetric and perforated stock."""
from pathlib import Path
import sys
import unittest
import math
import tempfile

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server
from server import App
import sheet,Part

H=[dict(panel='web',kind='slotX',x=30,y=30,d=4,l=20),
   dict(panel='left',kind='slotY',x=10,y=30,d=3,l=20),
   dict(panel='right',kind='circle',x=10,y=40,d=5)]


def spec(kind='U',**kw):
    return dict(dict(type=kind,t=2,r=3,k=.4,w=100,h=40,length=150,h2=47,angle=60,angle2=110),**kw)


class Sheet06(unittest.TestCase):
    def build(self,s):
        d,o=sheet.build(s)
        try:
            self.assertTrue(o.Shape.isValid())
            self.assertEqual(len(o.Shape.Solids),1)
            return o.Shape.copy()
        finally:
            App.closeDocument(d.Name)

    def test_asymmetric_section(self):
        for kind in ['U','Z']:
            s=spec(kind)
            shape=self.build(s)
            self.assertAlmostEqual(shape.optimalBoundingBox(False, False).ZMax,0)
            width,ba,axes=sheet.flat(s)
            web=100-5*(math.tan(math.pi/6)+math.tan(math.radians(55)))
            self.assertAlmostEqual(width,2*web-100+87+3.8*math.radians(170))
            self.assertAlmostEqual(ba,3.8*math.pi/3)
            self.assertAlmostEqual(shape.Volume,2*150*(2*web-100+87+4*math.radians(170)))
            self.assertAlmostEqual(axes[1]-axes[0],web+3.8*math.radians(170)/2)

    def test_cut_positions(self):
        for kind,n in [('P',1),('L',2),('U',3),('Z',3)]:
            for angle in (15,90,115):
                s=spec(kind,angle=angle,holes=H[:n])
                a=self.build(s)
                b=self.build(dict(s,holes=[]))
                for h in H[:n]:
                    p,u=sheet._frame(s,sheet.layout(s),h)
                    self.assertTrue(b.isInside(p,.00001,False))
                    self.assertFalse(a.isInside(p,.00001,False))
                area=sum(math.pi*h['d']**2/4+h['d']*(h.get('l',h['d'])-h['d']) for h in H[:n])
                self.assertAlmostEqual(b.Volume-a.Volume,area*2,places=5)

    def test_unfold(self):
        s=spec('Z',open=True,holes=H)
        f=sheet.layout(s)
        section=self.build(s)
        self.assertEqual(len([v for v in section.Faces if isinstance(v.Surface,Part.Cylinder) and any(math.isclose(v.Surface.Radius,x,abs_tol=1e-6) for x in (3,5))]),2)
        s['open2']=True
        unbent=self.build(s)
        box=unbent.optimalBoundingBox(False,False)
        self.assertAlmostEqual(box.XLength,f['width'])
        self.assertAlmostEqual(box.ZLength,s['t'])
        for h in H:
            c,u=sheet._frame(s,sheet.layout(s),h)
            self.assertAlmostEqual(c.x-box.XMin,h['x']+f['panels'][h['panel']][0])
            self.assertAlmostEqual(c.y-box.YMin,h['y'])

    def test_manual_allowance(self):
        s=spec('U',ba=4,bd2=7)
        d=sheet.layout(sheet.validate(s))
        self.assertAlmostEqual(sheet.flat(s)[1],4)
        self.assertAlmostEqual(d['right']['ba'],10*math.tan(math.radians(55))-7)
        self.assertAlmostEqual(self.build(s).Volume,self.build(spec('U')).Volume)

    def test_edit_and_roundtrip(self):
        m=dict(sheet=spec(holes=H))
        a=server.compute('mesh',dict(model=m),True)
        b=server.compute('mesh',dict(model=a['model']),True)
        self.assertAlmostEqual(a['mesh']['volume'],b['mesh']['volume'])
        with tempfile.TemporaryDirectory() as folder:
            p=Path(folder)/'sheet.FCStd'
            p.write_bytes(server.compute('export',dict(model=m,fmt='fcstd')))
            doc=App.openDocument(str(p))
            try:
                doc.recompute()
                obj=doc.getObject('PunchedSheet')
                self.assertTrue(obj.Shape.isValid())
                self.assertAlmostEqual(obj.Shape.Volume,b['mesh']['volume'])
                self.assertAlmostEqual(obj.DevelopedWidth.Value,sheet.flat(m['sheet'])[0])
            finally:App.closeDocument(doc.Name)

    def test_errors(self):
        for bad in [dict(h2=1),dict(ba=100),dict(bd2=1),dict(angle=151),dict(angle2=False),
                    dict(open2=1),dict(angle=125,angle2=125,w=30),dict(holes=H*22),
                    dict(holes=[H[0],dict(H[0],x=47)]),dict(holes=[dict(H[1],x=39)]),
                    dict(holes=[dict(H[0],x=2)]),dict(holes=[dict(H[0],d=20)]),
                    dict(holes=[dict(H[2],panel='none')]),dict(holes=[dict(H[0],kind='unknown')])]:
            with self.subTest(bad=bad),self.assertRaises(ValueError):sheet.validate(spec(**bad))

if __name__=='__main__':unittest.main()
