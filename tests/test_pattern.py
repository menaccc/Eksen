import math, unittest, json, pathlib, sys
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]))
import server, patterns

class Arrays(unittest.TestCase):
    def run_array(self,p,side=False):
        m=dict(stock=dict(type='rect',w=100,h=80,t=20,r=0),features=[])
        if side:
            plane=next(f for f in server.compute('mesh',{'model':m},True)['mesh']['planes'] if f['normal'][1]<-.99)
        else:
            plane=dict(id=0,u=[1,0,0],v=[0,1,0],normal=[0,0,1],origin=[0,0,0])
        m['operations']=[dict(kind='extrude',mode='cut',length=5,profile=dict(type='circle',x=-20,y=0,r=2),plane=plane,pattern=p)]
        r=server.compute('mesh',{'model':m},True)
        copy=json.loads(json.dumps(r['model']))
        self.assertEqual(copy,server.compute('mesh',{'model':copy},True)['model'])
        return (160000-r['mesh']['volume'])/(math.pi*4*5)
    def test_grid(self):
        for side in (False,True):self.assertAlmostEqual(self.run_array(dict(type='linear',count=3,rows=2,dx=20,dy=5),side),6)
    def test_polar(self):
        self.assertAlmostEqual(self.run_array(dict(type='circular',count=8)),8)
        self.assertAlmostEqual(self.run_array(dict(type='circular',count=4,angle=-180)),4)
    def test_mirror(self):
        self.assertAlmostEqual(self.run_array(dict(type='mirror',axis='y')),2)
        self.assertAlmostEqual(self.run_array(dict(type='mirror',axis='x',offset=4),True),2)
    def test_constraints(self):
        for p in [dict(type='linear',count=3,dx=50),dict(type='linear',count=4,dx=1),dict(type='mirror',axis='x'),dict(type='linear',count=20,rows=20),dict(type='circular',count=2,x=-20)]:
            with self.assertRaises(ValueError): self.run_array(p)
