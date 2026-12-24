"""Named sketch frames in saved part definitions."""
import json
import math
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server
import refs


def row(name='Üst yüz', **kw):
    plane = dict(id=0, origin=[0,0,-2], u=[1,0,0], v=[0,1,0], normal=[0,0,1])
    return dict(name=name, plane={**plane, **kw})


class ReferenceTests(unittest.TestCase):
    def test_normalized_snapshot(self):
        raw = row('  A & B  ', loops=[[1, 2, 3]])
        result = refs.validate([raw])[0]
        self.assertEqual(result['name'], 'A & B')
        self.assertNotIn('loops', result['plane'])
        self.assertEqual(raw['name'], '  A & B  ')

    def test_invalid_references(self):
        for bad in (None, {}, [None], [row('')], [row('abc'), row('ABC')],
                    [row(id=1)], [row(normal=[0,0,-1])], [row(u=[1,1,0])],
                    [row(origin=[0,0,float('nan')])], [row('A\nB')],
                    [row(str(i)) for i in range(65)]):
            with self.subTest(kind=str(bad)[:25]),self.assertRaises(ValueError):
                refs.validate(bad)

    def test_plane_cut_after_project_reload(self):
        s = dict(stock=dict(type='rect',w=100,h=50,t=12,r=0),refs=[row()])
        restored = json.loads(server.compute('mesh', dict(model=s)))['model']
        self.assertEqual(restored['refs'], [row()])
        restored['operations'] = [dict(kind='extrude',mode='cut',length=3,
                                      plane=restored['refs'][0]['plane'],
                                      profile=dict(type='circle',x=5,y=2,r=4))]
        # A sketch has its own plane snapshot, independent of the tree entry.
        del restored['refs']
        native = json.loads(server.compute('mesh',dict(model=restored)))
        self.assertAlmostEqual(native['mesh']['volume'], 60000-math.pi*16*3)
