from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from server import App, compute
import documents
import trial10
import select10
import Part


class Trial(unittest.TestCase):
    def test_save_and_conflict(self):
        with tempfile.TemporaryDirectory() as d, patch.object(documents, 'ROOT', Path(d)/'test'):
            rec = {'ARI-054': {'state':'fail','note':'Kes, geri al. Öğeler?'}}
            req = dict(op='write', revision=0, items=rec)
            self.assertEqual(trial10.run(dict(op='read'))['revision'], 0)
            self.assertEqual(trial10.run(req)['revision'], 1)
            with self.assertRaises(ValueError):
                trial10.run(req)
            self.assertEqual(trial10.run(dict(op='read'))['items'], rec)
            for val in [{'x':{}}, {'ARI-054':{'state':'no','note':''}}, {'GEN-000':{'state':'note','note':'a'*2001}}]:
                with self.assertRaises(ValueError):
                    trial10.run(dict(req, revision=1, items=val))

    def test_adjacency(self):
        block = Part.makeBox(40, 50, 60)
        self.assertEqual(len(select10.topology(block, 'faces', [1])), 5)
        self.assertEqual(len(select10.topology(block, 'faces', [1], 0)), 6)
        self.assertEqual(select10.topology(block, 'tangent', [2]), [2])
        self.assertEqual(select10.topology(block, 'chain', [2]), [2])
        sides = [e for e in block.Edges if e.BoundBox.ZLength > 50]
        solid = block.makeFillet(4, sides)
        idx = next(i for i, e in enumerate(solid.Edges, 1) if e.BoundBox.ZMin > 59.99)
        self.assertEqual(len(select10.topology(solid, 'tangent', [idx], .1)), 8)
        m = dict(stock=dict(type='rect', w=60, h=45, t=5, r=1), features=[])
        self.assertEqual(len(compute('mesh', {'model':m}, True)['mesh']['corners10']), 16)
        before = set(App.listDocuments())
        self.assertGreater(len(select10.run(dict(action='faces', model=m, ids=[2]))['ids']), 1)
        self.assertEqual(before, set(App.listDocuments()))
