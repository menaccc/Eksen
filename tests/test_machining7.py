import sys,math,json,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server,parts,machining
import FreeCAD as App, Part
V=App.Vector
def call(op,**kw):return json.loads(server.compute(op,kw))
class OrientedSetups(unittest.TestCase):
    def tearDown(self):self.assertFalse(App.listDocuments())
    def test_side_only(self):
        m=dict(stock=dict(type='rect',w=80,h=36,t=18,r=0),operations=[dict(kind='extrude',mode='cut',length=8,
             plane=dict(id=2,origin=[0,-18,-9],u=[1,0,0],v=[0,0,1],normal=[0,-1,0]),profile=dict(type='circle',x=9,y=2,r=3))])
        mesh=call('mesh',model=m)['mesh']
        self.assertIsNone(mesh['camModel'])
        face=next(p['id'] for p in mesh['planes'] if p['normal'][1]<-.999)
        out=call('orient',model=m,face=face)
        self.assertLess(out['difference'],.00001)
        self.assertEqual(out['model']['stock']['t'],36)
        self.assertEqual(out['zero'],[0,-18,-9])
        self.assertIn([9,2,-8,'plunge'],call('cam',model=out['model'],cam=dict(op='drill',tool=6))['moves'])
        rotated=call('orient',model=m,face=face,angle=90)
        self.assertIn([2,-9,-8,'plunge'],call('cam',model=rotated['model'],cam=dict(op='drill',tool=6))['moves'])
        for bad in (dict(face=face,angle=18),dict(face=-1),dict(face=next(p['id'] for p in mesh['planes'] if p['normal'][2]>.999))):
            with self.assertRaises(ValueError):call('orient',model=m,**bad)
    def test_imported_seats(self):
        m=server.samples()[8]['model']
        data=server.compute('export',dict(model=m,fmt='step'))
        item=json.loads(server.compute('step',data))
        ref=item['mesh']
        face=next(p['id'] for p in ref['planes'] if p['normal'][2]>.999 and p['area']>500)
        copy=call('orient',model=item['model'],face=face)['model']
        result=call('mesh',model=copy)['mesh']
        self.assertAlmostEqual(ref['volume'],result['volume'],places=5)
        self.assertEqual(result['camModel']['features'][-1]['sink']['angle'],90)
    def test_dfm(self):
        m=dict(stock=dict(type='rect',w=80,h=36,t=18,r=0),features=[dict(type='hole',d=4,x=37,y=0,id='p'),
          dict(type='pocket',id='r',x=28,y=0,w=12,h=8,r=1,through=False,depth=17)])
        rules=dict(wall=2,tool=5,ratio=4,reach=17)
        r=call('dfm',model=m,rules=rules)
        self.assertEqual(r['checked'],8)
        self.assertEqual(len(r['issues']),6)
        self.assertEqual(call('dfm',model=m,rules=dict(wall=1,tool=2,ratio=5,reach=18))['issues'],[])
        with self.assertRaises(ValueError):call('dfm',model=m,rules=dict(rules,ratio=0))
