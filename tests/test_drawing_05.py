"""New drawing projections, real section areas and invalid data."""
import json
import math
import sys
import unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server
import Part
import drawing


class AdvancedViews(unittest.TestCase):
    def setUp(self):
        v = server.App.Vector
        self.shape = Part.makeBox(30, 20, 8, v(10, 30, -8)).cut(
            Part.makeCylinder(3, 8, v(17, 44, -8)))

    def test_section_axes(self):
        for axis, percentage, expected, at in [('z', 25, 600-9*math.pi, -6),
                                                ('y', 70, 24*8, 44),
                                                ('x', 50, 20*8, 25)]:
            with self.subTest(axis=axis):
                view = drawing.project(self.shape, dict(kind='section', axis=axis, position=percentage))['section']
                self.assertAlmostEqual(view['area'], expected, places=5)
                self.assertEqual(view['at'], at)
                self.assertTrue(view['visible'].startswith('M'))
                self.assertTrue(view['hatch'][0]['path'].endswith('Z'))
                if axis == 'z':
                    self.assertEqual(view['hatch'][0]['path'].count('M'), 2)
                    self.assertEqual(view['bounds'], [10, -50, 40, -30])

    def test_auxiliary(self):
        view = drawing.project(self.shape, dict(kind='aux', az=0, el=0))['aux']
        self.assertEqual(view['bounds'], [10, 0, 40, 8])
        view = drawing.project(self.shape, dict(kind='aux', az=90, el=0))['aux']
        self.assertEqual(view['bounds'], [30, 0, 50, 8])

    def test_samples(self):
        for i in (0, 2, 3, 4):
            sample = server.samples()[i]
            for kind in ('section', 'aux', 'explode'):
                if kind == 'explode' and i != 4:
                    continue
                with self.subTest(sample=i,kind=kind):
                    docs = set(server.App.listDocuments())
                    layer = json.loads(server.compute('drawing', {**sample, 'options':dict(kind=kind, spacing=150, axis='y')}))[kind]
                    self.assertEqual(set(server.App.listDocuments()), docs)
                    self.assertTrue(layer['visible'].startswith('M'))
                    if kind == 'section':
                        self.assertGreater(layer['area'], 0)
                        if i == 4:
                            self.assertEqual({p['part'] for p in layer['hatch']}, {0,1})
                    if kind == 'explode':
                        iso = json.loads(server.compute('drawing', sample))['iso']
                        self.assertGreater(layer['bounds'][2]-layer['bounds'][0], iso['bounds'][2]-iso['bounds'][0])

    def test_invalid(self):
        for options in ([], {'kind':'bad'}, {'kind':'section','position':100}, {'kind':'section','axis':'u'},
                        {'kind':'aux','az':True}, {'kind':'aux','el':-95}, {'kind':'explode'},
                        {'kind':'explode','spacing':math.inf}):
            with self.subTest(options=options):
                with self.assertRaises(ValueError):
                    drawing.project(self.shape, options)
        shifted = self.shape.copy()
        shifted.translate(server.App.Vector(200, 0, 0))
        with self.assertRaises(ValueError):
            drawing.project(Part.Compound([self.shape,shifted]), dict(kind='section',axis='x'))
