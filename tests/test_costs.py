import unittest, math, sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server,costs


class Costs(unittest.TestCase):
    def setUp(self):
        self.m=dict(stock=dict(type='rect',w=100,h=50,t=10),features=[dict(id='b',type='hole',x=0,y=0,d=10)])
        self.docs=set(server.App.listDocuments())
    def tearDown(self):self.assertEqual(set(server.App.listDocuments()),self.docs)
    def val(self,method,m=None,**kw):
        return costs.run(dict(model=m or self.m,density=1000,costs=dict(dict(qty=10,price=10,method=method),**kw)))
    def test_mill(self):
        r=self.val('mill',extra=10,rate=60,setup=30,setupRate=40,fixed=100,minutes=6,
                   kw=3,tariff=2,co2=.4,co2kg=2,markup=20,extras=[
                       dict(name='Kesim',value=1,basis='one'),dict(name='Paket',value=5,basis='all')])
        self.assertAlmostEqual(r['kg'],.55)
        self.assertAlmostEqual(r['netKg'],.05-math.pi*.00025)
        self.assertAlmostEqual(r['material'],5.5)
        self.assertAlmostEqual(r['quote'],1.2*(5.5+60+120+6+15))
        self.assertAlmostEqual(r['co2'],2.3)
        r=self.val('mill',dict(stock=dict(type='disc',w=20,t=5)),pad=1)
        self.assertAlmostEqual(r['stockKg'],math.pi*121*7*1e-6)
    def test_cam(self):
        p=server.samples()[5]
        p.update(costs=dict(method='mill',qty=5,auto=True,minutes=2,rate=80))
        r=costs.run(p)
        self.assertAlmostEqual(r['machine'],(r['details']['camSeconds']+120)*5/3600*80)
        p['model']['stock']['w']+=1
        with self.assertRaises(ValueError):costs.run(p)
    def test_sheet(self):
        s=dict(type='L',w=60,h=22,t=2,k=.4,r=3,length=75,
               holes=[dict(kind='circle',panel='web',x=8,y=12,d=4)])
        r=self.val('sheet',dict(sheet=s),cut=3,bend=1)
        w=60+22-10+math.pi*1.9
        self.assertAlmostEqual(r['stockKg'],w*75*2*1e-6)
        self.assertAlmostEqual(r['operation'],10*(1+3*(2*(75+w)+4*math.pi)/1000))
    def test_other(self):
        self.assertEqual(self.val('mold',cavities=3,minutes=1,rate=60)['machine'],4.)
        self.assertAlmostEqual(self.val('print',grams=53)['material'],5.3)
        self.assertEqual(self.val('weld',weldM=2,weldRate=10)['operation'],200)
        self.assertAlmostEqual(self.val('cast')['material'],(.05-math.pi*.00025)*100)
        for kw in [dict(qty=0),dict(rate=-1),dict(kw=float('nan')),dict(extras=[{}])]:
            with self.assertRaises(ValueError):self.val('mill',**kw)
    def test_assembly(self):
        m=dict(components=[dict(id=k,name=k,model=self.m,position=[x,0,0]) for k,x in [('a',0),('b',120)]])
        rows=[dict(id='a',price=5),dict(id='b',price=8)]
        r=costs.run(dict(model=m,densities=[1000,2000],costs=dict(method='assembly',qty=1,prices=rows)))
        self.assertAlmostEqual(r['material'],(.05-math.pi*.00025)*21)
        with self.assertRaises(ValueError):self.val('assembly',m,prices=rows[::-1])

if __name__=='__main__':unittest.main()
