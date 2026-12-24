import unittest,math,sys,json
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server
from server import App
plate=dict(stock=dict(type='rect',w=90,h=60,t=12,r=4))
top=dict(id=3,origin=[10,5,0],u=[0,1,0],v=[-1,0,0],normal=[0,0,1])
def hole(plane=top):
    return dict(kind='extrude',mode='cut',length=3,plane=plane,profile=dict(type='circle',x=3,y=4,r=3),end='through')
def call(op,m,**data):return json.loads(server.compute(op,dict(model=m,**data)))
class TestCAMFaces(unittest.TestCase):
    def tearDown(self):self.assertFalse(App.listDocuments())
    def test_face_to_path(self):
        m=dict(plate,operations=[hole()],features=[dict(type='hole',id='keep',x=-21,y=-10,d=8)])
        result=call('mesh',m)
        self.assertIn('plane',result['model']['operations'][0])
        self.assertTrue(result['mesh']['camFromFaces'])
        source=result['mesh']['camModel']
        self.assertEqual([x['id'] for x in source['features']],['keep','@face1'])
        setup=dict(op='drill',target='matched',tool=6,stepdown=3,feed=600,plunge=150,rpm=10000,safe=5,allowance=0,stepover=40)
        path=call('cam',m,cam=setup)
        self.assertIn([6,8,-12,'plunge'],path['moves'])
        jobs=dict(geometry=source,rows=[setup])
        self.assertEqual(len(call('jobs',m,jobs=jobs,action='check')['rows']),1)
        self.assertEqual(server.compute('export',dict(model=m,fmt='path',cam=setup))[:2],b'PK')
        self.assertIn(b'CIRCLE',server.compute('export',dict(model=m,fmt='dxf')))
        m['operations'][0]['node']={'off':True}
        with self.assertRaises(ValueError):call('jobs',m,jobs=jobs,action='check')
    def test_loop_and_blind_pocket(self):
        base=dict(kind='extrude',length=10,profile=dict(type='polygon',points=[[-45,-30],[45,-30],[45,30],[-45,30]]),innerProfiles=[dict(type='circle',r=4,x=-26,y=-5)])
        p=dict(type='polygon',points=[[-10,-8],[10,-8],[10,8],[-10,8]],r=4)
        m=dict(base=base,operations=[dict(hole(),profile=p,end='blind',length=5)])
        target=call('mesh',m)['mesh']['camModel']
        cut=next(f for f in target['features'] if f['type']=='pocket')
        self.assertEqual([cut[k] for k in ('x','y','w','h','depth','r')],[10,5,16,20,5,4])
        self.assertGreater(call('cam',m,cam=dict(op='pocket',tool=6))['length'],0)
    def test_decline_side_and_incomplete(self):
        for frame in [dict(id=4,origin=[0,-30,-6],u=[1,0,0],v=[0,0,1],normal=[0,-1,0]),dict(id=5,origin=[0,0,-12],u=[1,0,0],v=[0,-1,0],normal=[0,0,-1])]:
            m=dict(plate,operations=[dict(hole(frame),profile=dict(type='circle',r=2))])
            self.assertIsNone(call('mesh',m)['mesh']['camModel'])
            with self.assertRaises(ValueError):call('cam',m,cam=dict(op='drill',tool=4))
        cb=dict(plate,operations=[hole(),dict(hole(),profile=dict(type='circle',x=3,y=4,r=5),length=3,end='blind')])
        section=call('mesh',cb)['mesh']['camModel']['features'][0]
        self.assertEqual(section['steps'],[dict(d=10,depth=3)])
        cb['operations'][1]['profile']['x']+=.4
        self.assertIsNone(call('mesh',cb)['mesh']['camModel'])
    def test_construction_export(self):
        guides=[dict(kind='point',points=[[5,0]]),dict(kind='center',points=[[-10,0],[10,0]])]
        spec=dict(kind='extrude',length=10,profile=dict(type='circle',r=8),guides=guides)
        p=call('mesh',dict(base=spec))
        self.assertEqual(p['model']['base']['guides'],guides)
        self.assertAlmostEqual(p['mesh']['volume'],640*math.pi,places=5)
        self.assertEqual(server.compute('export',dict(model=p['model'],fmt='fcstd'))[:2],b'PK')
        for invalid in ([{}],guides*40,[dict(kind='line',points=[[0,0],[0,0]])]):
            with self.assertRaises(ValueError):call('mesh',dict(base=dict(spec,guides=invalid)))
if __name__=='__main__':unittest.main()
