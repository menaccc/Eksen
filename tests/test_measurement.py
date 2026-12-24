import json,unittest,sys,pathlib
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]))
import server
class Measurement(unittest.TestCase):
    def test_mass(self):
        model={'stock':dict(type='rect',w=30,h=20,t=10,r=0),'features':[]}
        p=json.loads(server.compute('properties',{'model':model}))
        self.assertAlmostEqual(p['volume'],6000)
        self.assertAlmostEqual(p['area'],2200)
        self.assertAlmostEqual(p['center'][2],-5)
        for i,x in enumerate([250000,500000,650000]):self.assertAlmostEqual(p['inertia'][i][i],x)
    def test_parallel_axis(self):
        m=dict(stock=dict(type='rect',w=30,h=20,t=10,r=0),features=[])
        a=dict(components=[dict(id=str(i),position=[40*i,0,0],model=m) for i in range(2)])
        p=json.loads(server.compute('properties',{'model':a}))
        self.assertAlmostEqual(p['center'][0],20)
        self.assertAlmostEqual(p['inertia'][2][2],2*(650000+6000*400))
