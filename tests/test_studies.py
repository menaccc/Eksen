import json, math, unittest, sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from server import App
import studies

class StudyTests(unittest.TestCase):
    def setUp(self):
        self.docs=set(App.listDocuments())
        self.m=dict(stock=dict(type='rect',w=50,h=40,t=10),features=[dict(id='a',type='hole',d=8,x=0,y=0)])
    def tearDown(self):
        self.assertEqual(set(App.listDocuments()),self.docs)
    def study(self,keys,rows,**kw):
        return studies.run(dict(dict(model=self.m,density=1000,columns=keys,rows=rows,mode='models'),**kw))
    def test_optimize(self):
        r=self.study(['stock.t','cut.a.off'],[[10,0],[10,1],[8,1],[12,0],[-1,1]],minMass=17,maxMass=21,maxSpan=50)
        self.assertEqual(r['best'],0)
        self.assertAlmostEqual(r['rows'][0]['mass'],20-math.pi*.16)
        self.assertAlmostEqual(r['rows'][1]['mass'],20)
        self.assertEqual(r['rows'][2]['failed'],['Alt kütle'])
        self.assertEqual(r['rows'][3]['failed'],['Üst kütle'])
        self.assertIn('error',r['rows'][4])
        self.assertNotIn('node',self.m['features'][0])
        self.assertTrue(r['rows'][1]['model']['features'][0]['node']['off'])
        self.assertIsNone(self.study(['stock.w'],[[2],[-2],[45]],maxSpan=20)['best'])
    def test_derived(self):
        self.m['equations']=dict(variables=[dict(name='kal',expr='5+2')],links=[dict(target='stock.t',expr='kal*2')])
        self.assertNotIn('stock.t',[f['id'] for f in studies.run(dict(model=self.m))['fields']])
        r=self.study(['var.kal','density'],[[5,2500],[2,6000],[None,None]],goal='target',target=47)
        self.assertEqual(r['best'],1)
        self.assertEqual(r['rows'][0]['model']['stock']['t'],10)
        self.assertEqual(r['rows'][2]['model']['stock']['t'],14)
        self.assertEqual(r['rows'][2]['model']['equations']['variables'][0]['expr'],'5+2')
    def test_members_profiles(self):
        member=dict(member=dict(type='roundTube',d=20,t=2,start=[0,0,0],end=[0,0,50]))
        r=self.study(['member.t'],[[1],[11]],model=member,mode='evaluate')
        self.assertAlmostEqual(r['rows'][0]['volume'],math.pi*19*50/1000)
        self.assertNotIn('model',r['rows'][0])
        self.assertIn('error',r['rows'][1])
        base=dict(base=dict(kind='extrude',profile=dict(type='circle',r=8),length=10))
        r=self.study(['step.0.extrude.profile.r','step.0.extrude.length'],[[5,20]],model=base)
        self.assertAlmostEqual(r['rows'][0]['volume'],math.pi*.5)
    def test_reject(self):
        for cols,rows in [(['stock.t']*2,[[2,3]]),(['__class__'],[[9]]),([],[]),(['stock.w'],[[4]]*20)]:
            with self.assertRaises(ValueError):self.study(cols,rows)
        for row in [[2],[True],[float('nan')],[],['1.2']]:
            self.assertIn('error',self.study(['cut.a.off'],[row])['rows'][0])

class EquationFunctions(unittest.TestCase):
    def result(self,expr,off=False):
        model=dict(stock=dict(type='rect',w=50,h=40,t=10),equations=dict(
            variables=[dict(name='ölçü',expr='1 cm + 2.5mm')],
            links=[dict(target='stock.t',expr=expr,off=off)]))
        return studies.parts.validate(model)
    def test_math(self):
        for expr,want in [('max(1;2)+min(3;5)',5),('if(1>0;ölçü;1/0)',12.5),('eğer(4==7;1;3)',3),
                          ('sqrt(pow(3;2) + pow(4;2))',5),('mutlak(-2) + 30 * sin(30 deg)',17),
                          ('round(1 in)',25),('0,01 m * cos(0)',10),('tan(45)',1),
                          ('kök(9) - 2 + 3 / 2',2.5)]:
            self.assertAlmostEqual(self.result(expr)['stock']['t'],want,places=6)
        for expr in ['sqrt(-1)','tan(90)','max(1)','1 in cm','pow(100;1000)','if(1;2)','log(0)','2+5**6']:
            with self.assertRaises(ValueError):self.result(expr)
    def test_suppression(self):
        m=self.result('ölçü*2',True)
        self.assertEqual(m['stock']['t'],10)
        self.assertTrue(m['equations']['links'][0]['off'])
        m['equations']['links'][0]['off']=False
        self.assertEqual(studies.parts.validate(m)['stock']['t'],25)
if __name__=='__main__':unittest.main()
