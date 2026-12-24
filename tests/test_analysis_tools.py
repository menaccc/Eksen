import unittest,sys,math,json,pathlib
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]))
import server
class Check(unittest.TestCase):
    def setUp(self):
        self.hole=dict(id='del',type='hole',x=0,y=0,d=8,through=True)
        self.m=dict(stock=dict(type='rect',w=40,h=30,t=8,r=0),features=[self.hole])
    def run_check(self,op,**kw):
        return json.loads(server.compute('inspect',dict(op=op,model=self.m,**kw)))
    def test_section(self):
        x=self.run_check('section',axis='z',coord=-4)
        self.assertAlmostEqual(x['area'],1200-16*math.pi)
        self.assertAlmostEqual(x['moments'][0],40*30**3/12-math.pi*4**4/4)
        self.assertAlmostEqual(x['perimeter'],140+8*math.pi)
        self.assertEqual(x['contours'],2)
        y=self.run_check('section',axis='x',coord=0)
        self.assertAlmostEqual(y['area'],22*8)
        with self.assertRaises(ValueError): self.run_check('section',axis='y',coord=100)
    def test_symmetry(self):
        self.assertTrue(self.run_check('symmetry',axis='x')['ok'])
        self.assertFalse(self.run_check('symmetry',axis='x',coord=1)['ok'])
        self.assertTrue(self.run_check('symmetry',axis='z',coord=-4)['ok'])
    def test_validity(self):
        self.assertEqual(self.run_check('check')['issues'],0)
        self.assertGreater(self.run_check('check',minEdge=10)['issues'],1)
        self.assertEqual(self.run_check('check',maxSpan=39,maxVolume=1)['issues'],2)
    def test_mass_axes(self):
        x=self.run_check('axes')[0]
        for v in x['axes']:self.assertAlmostEqual(sum(n*n for n in v),1)
    def test_compare(self):
        x=self.run_check('compare',other={**self.m,'features':[]})
        self.assertAlmostEqual(x['added'],128*math.pi)
        self.assertAlmostEqual(x['removed'],0)
    def test_distance(self):
        doc,obj=server.parts.build(server.parts.validate(self.m))
        try:
            a,b=[i for i,f in enumerate(obj.Shape.Edges,1) if f.isClosed()]
        finally:server.App.closeDocument(doc.Name)
        x=self.run_check('distance',kind='edge',i=a,j=b)
        self.assertAlmostEqual(x['centers'],8)
        self.assertAlmostEqual(x['distance'],8)
        self.assertAlmostEqual(x['objects'][1]['diameter'],8)
        self.assertAlmostEqual(x['objects'][1]['length'],8*math.pi)
        with self.assertRaises(ValueError):self.run_check('distance',kind='edge',i=-1)
