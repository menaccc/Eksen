import unittest,sys,copy,json
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server,audit
model=server.parts.validate(dict(stock=dict(type='rect',t=8,w=40,h=20),features=[]))
cfg=dict(xmin=-100,xmax=100,ymin=-100,ymax=100,zmin=-50,zmax=50,rpm=12000,feed=1000,gap=0,bars=[])
row=dict(op='face',skin=1,stepdown=1,stepover=50,safe=5,tool=10,rpm=8000,feed=600,plunge=150,target='all',allowance=0)
bar=dict(xmin=-1,xmax=1,ymin=-1,ymax=1,z=.1)
class TestAudit(unittest.TestCase):
    def check(self,**kw):
        return json.loads(server.compute('audit',dict(audit=dict(cfg,**kw),model=model,cam=row)))
    def test_travel(self):
        self.assertEqual(self.check()['issues'],[])
        self.assertEqual(self.check()['limits'],[[-26,26],[-10,10],[0,5]])
        self.assertEqual(len(self.check(xmin=-21,ymax=5,zmax=3,rpm=6000,feed=300)['issues']),5)
    def test_hit_between_endpoints(self):
        self.assertTrue(self.check(bars=[bar])['hits'])
        self.assertFalse(self.check(bars=[dict(bar,z=-.01)])['hits'])
        self.assertTrue(self.check(bars=[dict(bar,z=-.01)],gap=.01)['hits'])
        self.assertTrue(audit._touch(-2,-2,2,2,bar,0))
        self.assertFalse(audit._touch(2,2,3,3,bar,1.4))
        self.assertTrue(audit._touch(2,2,2,2,bar,1.42))
        self.assertTrue(audit._touch(-10,5,10,5,bar,4))
    def test_output_guard(self):
        data=dict(model=model,cam=row,audit=dict(cfg,bars=[bar]),jobs=dict(geometry=model,rows=[row]))
        for op,extra in [('cam',{}),('export',dict(fmt='path')),('jobs',dict(action='check')),('jobs',dict(action='zip')),('jobs',dict(action='preview',index=0))]:
            with self.assertRaisesRegex(ValueError,'Bağlama'):server.compute(op,dict(data,**extra))
        data['audit']=cfg
        self.assertTrue(server.compute('jobs',dict(data,action='zip')).startswith(b'PK'))
        self.assertFalse(server.App.listDocuments())
    def test_invalid(self):
        for k,v in [('xmax',-200),('gap',-1),('bars',[bar]*9),('feed',True),('rpm',float('nan'))]:
            with self.assertRaises(ValueError):self.check(**{k:v})
if __name__=='__main__':unittest.main()
