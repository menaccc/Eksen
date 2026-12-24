"""Dimension formulas are checked before any FreeCAD document is built."""
import copy
import json
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import equations
from server import App, parts


def model(variables=(), links=()):
    return dict(stock=dict(type='rect', w=100, h=70, t=12, r=4),
                features=[dict(id='f1', type='hole', x=-20, y=0, d=8),
                          dict(id='p.2', type='pocket', x=20, y=0, w=16, h=12, r=2, depth=3)],
                equations=dict(variables=[dict(name=k, expr=v) for k, v in variables],
                               links=[dict(target=k, expr=v) for k, v in links]))


class TestEquations(unittest.TestCase):
    def test_dependencies_arithmetic_and_stable_ids(self):
        raw = model([('çap', 'uzunluk / 10'), ('uzunluk', '= 60 * 2'),
                     ('ofset', '-(10 - 2) + 2 * -1,5')],
                    [('stock.w', 'uzunluk'), ('stock.h', 'uzunluk / 2'),
                     ('f1.d', 'çap'), ('p.2.depth', '-ofset / 2'), ('p.2.r', '1e-1*20')])
        snapshot = copy.deepcopy(raw)
        solved, settings = equations.resolve(raw)
        self.assertEqual(raw, snapshot)
        self.assertNotIn('equations', solved)
        self.assertEqual([v['value'] for v in settings['variables']], [12, 120, -11])
        self.assertEqual(solved['features'][1]['depth'], 5.5)
        self.assertEqual(solved['features'][1]['r'], 2)
        raw['features'].reverse()
        self.assertEqual(parts.validate(raw)['features'][1]['d'], 12)

    def test_round_trip_recalculation_and_real_cad(self):
        orig = model([('g', '120')], [('stock.w', 'g'), ('f1.d', 'g / 10')])
        first = parts.validate(orig)
        self.assertEqual(parts.validate(first), first)
        loaded = json.loads(json.dumps(first))
        loaded['equations']['variables'][0].update(expr='130', value=999)
        loaded['stock']['w'] = 70
        updated = parts.validate(loaded)
        self.assertEqual(updated['stock']['w'], 130)
        self.assertEqual(updated['features'][0]['d'], 13)
        self.assertEqual(updated['equations']['variables'][0]['value'], 130)
        doc, obj = parts.build(updated)
        try:
            self.assertAlmostEqual(obj.Shape.optimalBoundingBox(False, False).XLength, 130)
        finally:
            App.closeDocument(doc.Name)
        self.assertEqual(parts.cam_model(updated)['features'][0]['d'], 13)

    def test_invalid_formulas_and_names(self):
        for expr in ('', '1 +', '2(3)', '1 2', 'a.b', '²', '1//2', '3**2', '()', ')(', '((1)',
                     'abs(-2)', '__import__("os")', '[1]', '1/0', '1e999', '1e9*2', 'x',
                     '('*17+'1'+')'*17, '1'*193, True, None, {}, float('inf')):
            with self.subTest(expr=expr), self.assertRaises(ValueError):
                equations.resolve(model([('x', expr)]))
        for definitions in [[('a', 'b'), ('b', 'a')], [('abc', '1'), ('abc', '2')],
                            [('1a', '1')], [('ab-c', '2')], [('a', 'unknown')],
                            [('a'+str(i), 1) for i in range(33)]]:
            with self.subTest(definitions=definitions), self.assertRaises(ValueError):
                equations.resolve(model(definitions))

    def test_link_whitelist_stale_and_invalid_geometry(self):
        for target in ('f1.depth', 'f1.r', 'p.2.d', 'p.2.id', 'stock.type', 'stock.__dict__',
                       'features[0].x', 'deleted.d', 'stock.w.__class__', [], None):
            with self.subTest(target=target), self.assertRaises(ValueError):
                equations.resolve(model(links=[(target, '5')]))
        for links in [[('stock.t', '4'), ('stock.t', '5')], [('stock.t', '1')]*129,
                      [('f1.d', '0')], [('p.2.depth', '13')], [('stock.t', 'abc')]]:
            with self.subTest(links=links[:2]), self.assertRaises(ValueError):
                parts.validate(model(links=links))

    def test_disc_and_blind_depth(self):
        raw = model(links=[('stock.w', '90'), ('stock.t', '8'), ('f1.depth', '4')])
        raw['features'][0]['through'] = False
        raw['stock']['type'] = 'disc'
        result = parts.validate(raw)
        self.assertEqual(result['stock'], dict(type='disc', w=90, h=90, r=45, t=8))
        self.assertEqual(result['features'][0]['depth'], 4)
        for key in ('stock.r', 'stock.h'):
            raw['equations']['links'][0]['target'] = key
            with self.assertRaises(ValueError):
                equations.resolve(raw)

    def test_removal_and_scope(self):
        raw = model()
        expected = copy.deepcopy(raw)
        del expected['equations']
        self.assertEqual(equations.resolve(raw), (expected, None))
        self.assertEqual(equations.resolve(expected), (expected, None))
        for bad in ([], {'variables': {}}, {'links': [None]}, {'other': []}):
            raw['equations'] = bad
            with self.assertRaises(ValueError):
                equations.resolve(raw)
        for key in ('base', 'member', 'exchange', 'sheet', 'components'):
            with self.assertRaises(ValueError):
                equations.resolve({key: {}, 'equations': model([('x', '1')])['equations']})


if __name__ == '__main__':
    unittest.main()
