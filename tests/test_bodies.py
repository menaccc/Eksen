import json,sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server
A=dict(stock=dict(w=40,h=20,t=10,type='rect'))
M=dict(components=[dict(id='A',model=A),dict(id='B',model=A,position=[10,0,0])])
class Bodies(unittest.TestCase):
    def call(self,op,m=M,ids=(0,1),**kw):
        d=json.loads(server.compute('bodies',dict(op=op,model=m,ids=list(ids),**kw)))
        rebuilt=server.compute('mesh',d,True)['mesh']
        self.assertAlmostEqual(rebuilt['volume'],d['volume'],4)
        self.assertFalse(server.App.listDocuments())
        return rebuilt
    def test_boolean(self):
        for op,v in [('fuse',10000),('cut',2000),('common',6000)]:
            self.assertAlmostEqual(self.call(op)['volume'],v)
        self.assertAlmostEqual(self.call('cut',ids=[1,0])['bounds'][0][0],20)
    def test_split(self):
        m=self.call('split',A,[0],axis='x',coord=7)
        self.assertAlmostEqual(m['volume'],8000)
        self.assertEqual(len(m['components']),2)
        self.assertEqual(len(m['clashes']),0)
    def test_transform(self):
        self.assertTrue(json.loads(server.compute("inspect",dict(model=A,op="symmetry",axis="z",coord=-5)))["ok"])
        for op,kw,dims in [('mirror',dict(axis='z',coord=1),[-20,-10,2]),('move',dict(axis='z',angle=90,vector=[30,0,0]),[20,-20,-10]),('scale',dict(vector=[2,1,1.5]),[-40,-10,-15])]:
            m=self.call(op,A,[0],**kw)
            for expected,x in zip(dims,m['bounds'][0]):self.assertAlmostEqual(expected,x,places=5)
        self.assertEqual(len(self.call('copy',A,[0],vector=[50,0,0])['components']),2)
    def test_selection(self):
        self.assertAlmostEqual(self.call('keep',ids=[1])['bounds'][0][0],-10)
        self.assertAlmostEqual(self.call('delete',ids=[1])['bounds'][0][0],-20)
        for op,ids in [('split',[0]),('fuse',[0]),('copy',[0]),('keep',[2]),('keep',[0,0]),('delete',[0,1])]:
            with self.assertRaises(ValueError):self.call(op,ids=ids)
if __name__=='__main__':unittest.main()
