import sys,unittest,json
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server,recognize,parts
import FreeCAD as App
import Part
class RecognizeTests(unittest.TestCase):
    stock=dict(type='rect',w=70,h=36,t=8,r=3)
    features=[dict(id='a',type='hole',d=6,x=-20,y=1),dict(id='b',type='pocket',w=20,h=12,r=2,x=3,y=1,depth=3,through=False),dict(id='c',type='hole',d=4,x=28,y=5,through=False,depth=2)]
    def test_roundtrip_step_and_brep(self):
        for fmt in ('step','brep'):
            m=dict(stock=self.stock,features=self.features)
            data=json.loads(server.compute(fmt,server.compute('export',dict(fmt=fmt,model=m))))
            a=json.loads(server.compute('recognize',data))['model']
            self.assertEqual(a['stock'],self.stock)
            orig=parts.validate(m)['features']
            key=lambda x:x['x']
            for pic,exp in zip(sorted(a['features'],key=key),orig):
                self.assertEqual(dict(pic,id=exp['id']),exp)
            self.assertEqual(len(a['features']),3)
            self.assertTrue(parts.cam_model(a))
    def test_translated_disk(self):
        v=App.Vector(15,-8,7)
        p=Part.makeCylinder(30,15,v).cut(Part.makeCylinder(8,15,v))
        r=recognize.read(p,{'exchange':{}})
        self.assertEqual(r['shift'],[-15,8,-22])
        self.assertEqual(r['model']['stock']['type'],'disc')
        self.assertEqual(r['model']['features'][0]['d'],16)
    def test_reject_side_cut_and_complex(self):
        box=Part.makeBox(30,30,16)
        side=box.cut(Part.makeCylinder(4,25,App.Vector(5,12,8),App.Vector(1,0,0)))
        for shape in [side,Part.makeSphere(3),Part.makeCone(9,6,3)]:
            with self.assertRaises(ValueError):recognize.read(shape,{'exchange':{}})
        with self.assertRaises(ValueError):recognize.read(box,{'exchange':{},'operations':[{}]})
if __name__=='__main__':unittest.main()
