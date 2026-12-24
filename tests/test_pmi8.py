import unittest,sys,math,copy
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server,pmi8

def item(n,v,lo,hi,c=1):
    return dict(id=n,value=v,lo=lo,hi=hi,coef=c)
def plate():
    return dict(stock=dict(type='rect',w=60,h=42,t=9,r=2),features=[dict(id='a',type='hole',x=15,y=3,d=5),dict(id='b',type='hole',x=-10,y=6,d=7,through=False,depth=4)])

class PMI8(unittest.TestCase):
    def tearDown(self):self.assertFalse(server.App.listDocuments())
    def test_extract(self):
        m=plate()
        info=pmi8.extract(m)
        self.assertEqual([g['kind'] for g in info['groups']],['part','bore','bore'])
        self.assertEqual(info['groups'][1]['center'],[-10,6,-2])
        self.assertEqual(info['groups'][2]['center'],[15,3,-4.5])
        self.assertEqual([d['value'] for d in info['chars'] if d['kind']=='size'],[60,42,9,7,4,5,9])
        self.assertEqual(pmi8.extract(m)['stamp'],info['stamp'])
        m['features'][0]['node']=dict(off=True)
        changed=pmi8.extract(m)
        self.assertNotEqual(info['stamp'],changed['stamp'])
        self.assertEqual(len(changed['groups']),2)
    def test_assembly(self):
        m=server.samples()[4]['model']
        data=pmi8.extract(m)
        self.assertEqual(data['order'][1]['parent'],'c1')
        self.assertTrue(any(g['kind']=='shaft' and g['component']=='c2' for g in data['groups']))
        self.assertTrue(any(g['kind']=='bore' and g['component']=='c1' and g['diameter']==48 for g in data['groups']))
        self.assertEqual(data['groups'][0]['extent'],[112,112,12])
    def test_world_position_and_axis(self):
        m=copy.deepcopy(server.samples()[4]['model'])
        m['components'][0].update(position=[5,10,-20],rotation=[90,0,0])
        data=pmi8.run(dict(action='catalog',model=m))
        body,mate=data['groups'][:2]
        self.assertEqual(body['center'],[5,16,-20])
        self.assertEqual(body['extent'],[112,12,112])
        self.assertEqual(mate['center'],[5,5.5,-20])
        cyl=next(g for g in data['groups'] if g.get('diameter')==48 and g['kind']=='bore')
        self.assertEqual(cyl['axis'],[0,1,0])
        self.assertEqual(cyl['center'],body['center'])
    def test_zero_range(self):
        fixed=item(1,35,0,0,-.5)
        result=pmi8.run(dict(action='solve',rows=[fixed],limits=[-17.5,-17.5]))
        self.assertTrue(result['valid'])
        self.assertEqual(result['terms'][0]['share'],0)
        self.assertEqual(result['low'],result['high'])
    def test_system(self):
        q=[item(1,50,-.015,.045),item(2,49.90,-.02,.03,-1)]
        r=pmi8.solve(dict(rows=q,limits=[.055,.165]))
        self.assertTrue(r['valid'])
        self.assertAlmostEqual(r['low'],.055)
        self.assertAlmostEqual(r['high'],.165)
        self.assertAlmostEqual(r['terms'][0]['share'],600/11)
        self.assertFalse(pmi8.solve(dict(rows=q,limits=[.056,.2]))['valid'])
    def test_linear(self):
        v=item(0,100,-.1,.3,-1)
        q=[v,dict(v,coef=1),item(4,9,-.02,.04,-.5)]
        out=pmi8.solve(dict(rows=q))
        self.assertAlmostEqual(out['low'],-4.52)
        self.assertAlmostEqual(out['high'],-4.49)
        self.assertEqual(len(out['terms']),1)
    def test_bad(self):
        a=item(1,45,-.03,.05)
        for r in ([],[None],[dict(a,coef=0)],[dict(a,lo=1)],[dict(a,hi=math.inf)],[a,dict(a,lo=0)],[a]*129):
            with self.assertRaises(ValueError):pmi8.solve(dict(rows=r))
        for bad in (None,dict(action='solve',rows=[a],limits=['x',1])):
            with self.assertRaises(ValueError):pmi8.run(bad)
if __name__=='__main__':unittest.main()
