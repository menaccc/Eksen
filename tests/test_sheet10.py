"""Batch regression tests for .eksen blanks and formed panel machining."""
import unittest
import math
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server, sheet


class FlatCopy(unittest.TestCase):
    def tearDown(self):
        self.assertFalse(server.App.listDocuments())

    def setUp(self):
        self.s=dict(type='Z',t=2,k=.4,w=110,h=40,r=3,length=120,angle=70,angle2=80)
        self.mark=dict(side='both',edge='both',width=1.25,depth=1.5)
        self.corner=dict(kind='custom',items={
            'leftFront':dict(kind='clip',size=3,depth=7),
            'leftRear':dict(kind='round',size=4),
            'rightRear':dict(kind='chamfer',size=4)})
        self.rect=dict(panel='right',kind='rect',x=14,y=18,d=12,l=9,rv=2)

    def test_combined_blank_roundtrip(self):
        spec=dict(self.s,corner=self.corner,vmark=self.mark,
                  relief=dict(side='right',edge='rear',depth=4,margin=1),
                  holes=[self.rect,dict(self.rect,panel='web',rv=0)])
        s=sheet.validate(spec)
        self.assertEqual(sheet.validate(s),s)
        d=sheet.layout(s)
        result=sheet.request(dict(model=dict(sheet=s)))
        area=d['width']*120-(3*7/2+16*(1-math.pi/4)+8)-(216-(4-math.pi)*4)
        area-=4*1.25*1.5/2+(d['right']['ba']+2)*4
        self.assertAlmostEqual(result['area'],area,places=5)
        self.assertEqual(result['loops'],3)
        self.assertEqual(sum(p[0]=='arc' for p in result['paths']),5)
        flat=sheet.request(dict(model=dict(sheet=s),action='blank'))
        copy=sheet._solid(flat['model'])
        self.assertAlmostEqual(copy.Volume,area*2,places=5)
        self.assertAlmostEqual(copy.optimalBoundingBox(False,False).ZMax,0)
        folded=sheet.request(dict(model=dict(sheet=s),action='refold',revised=dict(s,open=True,open2=True)))
        self.assertAlmostEqual(folded['area'],area,places=5)

    def test_invalid_geometry(self):
        for args in (dict(vmark=dict(self.mark,width=100)),dict(vmark=dict(self.mark,depth=61)),
                     dict(vmark=dict(self.mark,edge='bad')),dict(vmark=self.mark,type='P'),
                     dict(corner=dict(kind='custom',items={})),
                     dict(corner=dict(kind='custom',items={'unknown':{'kind':'round','size':1}})),
                     dict(corner=dict(kind='custom',items={'leftRear':{'kind':'clip','size':3,'depth':120}})),
                     dict(holes=[dict(self.rect,rv=4.5)]),dict(holes=[self.rect,dict(self.rect,x=17)])):
            with self.subTest(args=args),self.assertRaises(ValueError):
                sheet.validate(dict(self.s,**args))


if __name__=='__main__':
    unittest.main()
