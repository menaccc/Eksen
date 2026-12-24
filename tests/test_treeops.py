import unittest,json,sys,math
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server,parts,treeops
class ModelTree(unittest.TestCase):
    def setUp(self):
        self.m={'stock':dict(type='rect',w=90,h=60,t=10,r=0),'features':[dict(type='hole',id='h',x=20,y=0,d=10,through=True),dict(type='hole',id='h2',x=-15,y=0,d=8,through=True)]}
    def mesh(self):return json.loads(server.compute('mesh',dict(model=self.m)))
    def test_suppress_stock(self):
        before=self.mesh()
        self.m['features'][0]['node']={'label':'M10 için','folder':'Ön','off':True}
        r=self.mesh()
        self.assertEqual([x['id'] for x in r['mesh']['camModel']['features']],['h2'])
        self.assertAlmostEqual(r['mesh']['volume']-before['mesh']['volume'],math.pi*250)
        self.m=r['model']
        self.assertEqual(self.m['features'][0]['node']['label'],'M10 için')
        self.m['features'][0]['node']['off']=False
        self.assertAlmostEqual(self.mesh()['mesh']['volume'],before['mesh']['volume'])
    def test_suppress_in_sequence(self):
        self.m['finishing']=[dict(type='chamfer',edges=[1],value=1,node={'off':True})]
        self.m['operations']=[dict(kind='extrude',length=10,profile={'type':'circle','r':3},mode='cut',finishCount=1)]
        a=self.mesh()
        self.assertEqual(treeops.active(a['model'])['operations'][0]['finishCount'],0)
        self.assertEqual(len(a['mesh']['camModel']['features']),3)
        self.m['operations'][0]['node']={'off':True}
        b=self.mesh()
        self.assertAlmostEqual(b['mesh']['volume']-a['mesh']['volume'],math.pi*90)
        self.assertEqual(len(b['mesh']['camModel']['features']),2)
    def test_assembly_ready(self):
        self.m['features'][0]['node']={'off':True}
        a=json.loads(server.compute('mesh',dict(model=dict(components=[dict(id='p',model=self.m)]))))
        self.assertAlmostEqual(a['mesh']['volume'],self.mesh()['mesh']['volume'])
    def test_bad_annotation(self):
        for node in ({'off':1},{'label':'x'*65},{'folder':[]},0):
            self.m['features'][0]['node']=node
            with self.assertRaises(ValueError):parts.validate(self.m)
