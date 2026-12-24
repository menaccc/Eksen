import math,unittest,sys,json
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server,patterns
class PatternTable(unittest.TestCase):
    def body(self,copies,side=False,end='blind',profile=None):
        m=dict(stock=dict(type='rect',w=100,h=80,t=20,r=0))
        plane=next(f for f in server.compute('mesh',dict(model=m),True)['mesh']['planes'] if f['normal'][1 if side else 2]*(-1 if side else 1)>.999)
        m['operations']=[dict(kind='extrude',mode='cut',plane=plane,
             profile=profile or dict(type='circle',x=-20,y=0,r=2),
             length=5,end=end,pattern=dict(type='table',copies=copies))]
        a=server.compute('mesh',dict(model=m),True)
        b=json.loads(server.compute('mesh',dict(model=a['model'])))
        self.assertEqual(a['model'],b['model'])
        return 160000-a['mesh']['volume']
    def test_scale_and_skip(self):
        for side in (True,False):
            v=self.body([[15,0,0,2,False],[45,0,30,1,False],[0,0,0,1,True]],side)
            self.assertAlmostEqual(v,math.pi*4*5*(1+8+1),places=4)
    def test_turn(self):
        p=dict(type='polygon',points=[[-20,-5],[-16,-5],[-16,5],[-20,5]])
        self.assertAlmostEqual(self.body([[30,10,90,1,False]],profile=p),400,places=4)
    def test_reject(self):
        for copies in ([],[[20,1,1,1,True]],[[20,0,0,1,False]]*64,[[0,0,0,1,False]],
                [[2,3,4,1,1]],[[23,6,123,-1,False]],[[30,0,0,float('nan'),False]]):
            with self.assertRaises(ValueError):self.body(copies)
        with self.assertRaises(ValueError):self.body([[30,0,0,.5,False]],end='through')
if __name__=='__main__':unittest.main()
