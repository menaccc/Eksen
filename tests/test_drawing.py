"""Headless orthographic projection, alignment and assembly coverage."""
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server
import Part
import drawing


class DrawingTests(unittest.TestCase):
    def test_axes_and_holes(self):
        v = server.App.Vector
        part = Part.makeBox(30, 20, 8, v(10, 30, -8))
        part = part.cut(Part.makeCylinder(3, 8, v(17, 44, -8)))
        result = drawing.project(part)
        self.assertEqual(result['front']['bounds'], [10, 0, 40, 8])
        self.assertEqual(result['top']['bounds'], [10, -50, 40, -30])
        self.assertEqual(result['right']['bounds'], [30, 0, 50, 8])
        self.assertIn([17, -44, 6], result['top']['centers'])
        if not result['front']['wire']:
            self.assertTrue(result['front']['hidden'])
        self.assertGreater(len(result['iso']['visible']), 100)

    def test_multiple_parts_and_native_models(self):
        for i in (0, 2, 3, 4):
            with self.subTest(sample=i):
                docs = set(server.App.listDocuments())
                project = server.samples()[i]
                views = json.loads(server.compute('drawing', project))
                self.assertEqual(set(views), {'front','top','right','iso'})
                self.assertEqual(docs, set(server.App.listDocuments()))
                for layer in views.values():
                    self.assertTrue(layer['visible'].startswith('M'))
                top, front, right = [views[k]['bounds'] for k in ('top','front','right')]
                self.assertEqual(top[::2], front[::2])
                self.assertEqual(front[1::2], right[1::2])
                if i == 4:
                    self.assertEqual(front, [-56, -39, 56, 30])
                    self.assertEqual(top, [-56, -56, 56, 56])

    def test_no_techdraw_fallback(self):
        with patch.object(drawing, '_kernel', return_value=None):
            result = drawing.project(Part.makeCylinder(10, 20))
        self.assertTrue(all(v['wire'] for v in result.values()))
        self.assertEqual(result['top']['centers'], [[0, 0, 20]])
        self.assertEqual(result['right']['bounds'], [-10, -20, 10, 0])
        self.assertIn('L', result['front']['visible'])

    def test_invalid_input(self):
        with self.assertRaises(ValueError):
            drawing.project(Part.Shape())
