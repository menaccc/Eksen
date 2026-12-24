"""Integrated BREP, native component and frame recipe tests."""
from pathlib import Path
import json
import math
import sys
import unittest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server
import framebuilder as frame
from server import App


def line(p=(0,0,0),q=(500,0,0),**kwargs):
    return dict(dict(start=list(p),end=list(q),type='rectTube',w=40,h=20,t=2),**kwargs)


def ring():
    vertices=[(0,0,0),(500,0,0),(500,300,0),(0,300,0)]
    return [line(p,q,a=45,b=-45) for p,q in zip(vertices,vertices[1:]+vertices[:1])]


class Weldment(unittest.TestCase):
    def setUp(self):
        old=set(App.listDocuments())
        self.addCleanup(lambda:self.assertEqual(old,set(App.listDocuments())))

    def test_mitered_ring(self):
        out=frame.run(dict(frame=dict(rows=ring(),bar=1000,kerf=3)))
        self.assertFalse(out['mesh']['clashes'])
        self.assertEqual(out['groups'],[[1,3],[2,4]])
        self.assertAlmostEqual(out['mesh']['volume'],1600*(800-36*16),places=4)
        self.assertAlmostEqual(out['mass'],1600*224*7850/1e9,places=7)
        self.assertAlmostEqual(out['items'][0]['length'],540)
        self.assertAlmostEqual(out['items'][1]['length'],340)
        self.assertEqual(len(out['plan']['bars']),2)
        self.assertAlmostEqual(out['plan']['bars'][1]['free'],114)
        self.assertEqual(out['model']['frame'],frame.validate(out['model']['frame']))

    def test_closed_caps_and_cut_offsets(self):
        out=frame.run(dict(frame=dict(rows=[line(trimA=20,trimB=-5,cap='both',plate=2)])))
        self.assertFalse(out['mesh']['clashes'])
        self.assertEqual(len(out['model']['components']),3)
        self.assertTrue(all('member' in m['model'] for m in out['model']['components']))
        self.assertEqual(out['plan']['bars'][0]['items'],[1])
        self.assertAlmostEqual(out['mesh']['volume'],485*224+4*800,places=4)
        self.assertEqual(out['groups'],[[1],[2,3]])
        self.assertAlmostEqual(out['mesh']['bounds'][0][0],18)
        self.assertAlmostEqual(out['mesh']['bounds'][1][0],507)

    def test_curved_and_symmetric_saws(self):
        for kind in ('roundTube','round','rect','L','U'):
            out=frame.run(dict(frame=dict(rows=[line(type=kind,d=30,a=-30,b=-30,angle=17)])))
            item=out['items'][0]
            self.assertAlmostEqual(item['center'],500)
            self.assertAlmostEqual(item['length'],500+(30 if 'round' in kind else 40)*math.tan(math.pi/6),places=4)
            if kind=='roundTube':
                self.assertAlmostEqual(out['mesh']['volume'],500*math.pi*(225-169),places=4)

    def test_assembly_and_step(self):
        out=frame.run(dict(frame=dict(rows=ring())))
        loaded=json.loads(server.compute('mesh',{'model':out['model']}))
        self.assertEqual(len(loaded['model']['components']),4)
        self.assertEqual(loaded['model']['frame'],out['model']['frame'])
        self.assertAlmostEqual(out['mesh']['volume'],loaded['mesh']['volume'],places=4)
        step=server.compute('export',dict(model=out['model'],fmt='step'))
        other=json.loads(server.compute('step',step))
        self.assertEqual(len(other['model']['components']),4)
        self.assertAlmostEqual(out['mesh']['volume'],other['mesh']['volume'],places=3)
        fc=server.compute('export',dict(model=out['model'],fmt='fcstd'))
        self.assertTrue(fc.startswith(b'PK'))

    def test_bar_material_grouping(self):
        out=frame.run(dict(frame=dict(rows=[line(),line((0,120,0),(500,120,0),material='Alüminyum',density=2700),line((0,240,0),(1300,240,0))],bar=1000)))
        self.assertEqual(out['plan']['tooLong'],[3])
        self.assertEqual(len(out['plan']['bars']),2)
        self.assertEqual(len(out['groups']),3)
        self.assertAlmostEqual(out['items'][1]['mass'],.3024)
        self.assertTrue(frame.run(dict(frame=dict(rows=[line(),line() ])))['mesh']['clashes'])

    def test_reject_invalid(self):
        self.assertEqual(len(frame.validate(dict(rows=[line()]*21))['rows']), 21)
        self.assertEqual(len(frame.validate(dict(rows=[line(cap='both')]*7))['rows']), 7)
        for rows in ([],[line(a=85)],[line(trimB=502)],
                     [line(a=45,cap='both')],[line(type='L',cap='start')],[line(group='<\n>')],
                     [line(density=math.inf)],[line((0,0,0),(40,0,0),a=45,b=-45)]):
            with self.assertRaises(ValueError):frame.run(dict(frame=dict(rows=rows)))


if __name__=='__main__':unittest.main()
