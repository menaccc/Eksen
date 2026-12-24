from pathlib import Path
import sys,math,unittest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server,mold
from server import App

class Mold(unittest.TestCase):
    model={'stock':dict(type='rect',w=40,h=30,t=8,r=0),'features':[]}

    def test_direction(self):
        for axis in 'XYZ':
            for reverse in (False,True):
                a=mold.run(dict(model=self.model,axis=axis,reverse=reverse,ratio=40))
                self.assertEqual(len(a['rows']),2)
                mass=0
                for index,row in enumerate(a['rows']):
                    out=server.compute('mesh',dict(model=row['model']),True)
                    mesh=out['mesh']
                    self.assertAlmostEqual(mesh['volume'],row['mesh']['volume'])
                    mass+=mesh['volume']
                    self.assertAlmostEqual(mesh['bounds'][index^int(reverse)^1]['XYZ'.index(axis)],a['coordinate'])
                self.assertAlmostEqual(mass+40*30*8,a['blankVolume'])

    def test_shrink(self):
        a=mold.run(dict(model=self.model,action='scaled',shrink=20,allowance=.5))
        self.assertAlmostEqual(a['volume'],51*38.5*11)
        self.assertAlmostEqual(a['scale'],1.25)
        self.assertEqual(len(a['rows']),1)

    def test_block(self):
        b=mold.run(dict(model=self.model,action='block',wall=7,cover=9))
        self.assertAlmostEqual(b['rows'][0]['mesh']['volume'],54*44*26-40*30*8)
        self.assertEqual(b['size'],[54,44,26])

    def test_draft(self):
        a=mold.run(dict(model=self.model,action='draft'))
        self.assertEqual(a['areas'],[1200,1200,1120,0])
        self.assertEqual(len(a['mesh']['facePlanes']),len(a['mesh']['faces']))

    def test_contours(self):
        model=dict(self.model,features=[dict(id='f1',type='hole',x=0,y=0,d=6,through=True)])
        r=mold.run(dict(model=model,action='parting'))
        self.assertEqual(len(r['loops']),2)
        self.assertAlmostEqual(r['area'],1200-9*math.pi)
        self.assertAlmostEqual(r['perimeter'],140+6*math.pi)
        r=mold.run(dict(model=model,action='split'))
        self.assertAlmostEqual(r['volume'],8*(1200-9*math.pi))

    def test_cores(self):
        r=mold.run(dict(model=server.samples()[0]['model'],ratio=52,shrink=1.5))
        self.assertEqual(len(r['rows']),4)
        self.assertEqual(r['rows'][2]['label'],'Maça 1')
        self.assertAlmostEqual(r['blankVolume']-r['volume'],sum(p['mesh']['volume'] for p in r['rows']),places=4)

    def test_invalid(self):
        for opts in [dict(action='x'),dict(shrink=-1),dict(allowance=-.1),dict(wall=0),dict(axis='w'),dict(reverse=5),dict(ratio=100),dict(ratio=0)]:
            with self.assertRaises(ValueError):mold.run(dict(model=self.model,**opts))
if __name__=='__main__':unittest.main()
