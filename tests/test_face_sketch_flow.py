"""Regress the mesh → selected plane → new operation path with real FreeCAD solids."""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server

# FreeCAD 26.3 can clear imports from __main__ during its initialization.
import json
import math
import unittest


def mesh(model):
    # Use the same serialization boundary as the editor, including on reopen.
    return json.loads(server.compute('mesh', json.loads(json.dumps({'model': model}))))


def face(scene, normal, centre):
    matches = [p for p in scene['mesh']['planes']
               if math.dist(p['normal'], normal) < 1e-7
               and math.dist(p['origin'], centre) < 1e-6]
    if len(matches) != 1:
        raise AssertionError(f'Expected one selectable face at {centre}, got {len(matches)}')
    p = matches[0]
    return {key: p[key] for key in ('id', 'origin', 'normal', 'u', 'v')}


def circle(plane, mode, length, radius, x=0, y=0, **kw):
    return dict(kind='extrude', plane=plane, mode=mode, length=length, finishCount=0,
                profile=dict(type='circle', r=radius, x=x, y=y), **kw)


def append(scene, operation):
    model = scene['model']
    return mesh(dict(model, operations=[*model.get('operations', []), operation]))


class FaceSketchFlow(unittest.TestCase):
    def test_sequential_face_sketches_preserve_body_and_history(self):
        plate = dict(type='rect', w=60, h=40, t=16, r=0)
        base = dict(kind='extrude', mode='base', length=16, profile=dict(
            type='polygon', points=[[-30, -20], [30, -20], [30, 20], [-30, 20]]))
        for key, definition in [('stock', plate), ('base', base)]:
            with self.subTest(origin=key):
                start = mesh({key: definition})
                volume = 60 * 40 * 16
                self.assertAlmostEqual(start['mesh']['volume'], volume, places=5)
                top = face(start, [0, 0, 1], [0, 0, 0])
                boss = append(start, circle(top, 'add', -5, 8, x=7, y=4))
                volume += math.pi * 8**2 * 5
                self.assertAlmostEqual(boss['mesh']['volume'], volume, places=5)

                # Positive offset is outward. A 7 mm cut from +1 removes 6 mm.
                front = face(boss, [0, -1, 0], [0, -20, -8])
                side = append(boss, circle(front, 'cut', 7, 2.5, x=-10, y=2, z=1))
                volume -= math.pi * 2.5**2 * 6
                self.assertAlmostEqual(side['mesh']['volume'], volume, places=5)
                face(side, [0, -1, 0], [-10, -14, -6])

                # Pick the new, off-origin top after the side cut renumbers faces.
                raised = face(side, [0, 0, 1], [7, 4, 5])
                hole = append(side, circle(raised, 'cut', 1, 2, end='through'))
                volume -= math.pi * 2**2 * 21
                reopened = mesh(hole['model'])
                self.assertAlmostEqual(reopened['mesh']['volume'], volume, places=5)
                self.assertEqual(hole['model'], reopened['model'])
                self.assertEqual(reopened['model'][key], start['model'][key])
                ops = reopened['model']['operations']
                self.assertEqual([op['mode'] for op in ops], ['add', 'cut', 'cut'])
                self.assertEqual([op['plane'] for op in ops], [top, front, raised])
                self.assertEqual(ops[:2], side['model']['operations'])
                self.assertTrue(reopened['mesh']['faces'])
                face(reopened, [0, 0, 1], [7, 4, 5])

    def test_wrong_direction_or_detached_addition_cannot_replace_plate(self):
        start = mesh(dict(stock=dict(type='rect', w=60, h=40, t=16, r=0)))
        top = face(start, [0, 0, 1], [0, 0, 0])
        previous = json.dumps(start['model'], sort_keys=True)
        for op in (circle(top, 'add', 5, 4), circle(top, 'cut', -5, 4),
                   circle(top, 'add', -5, 4, x=60), circle(top, 'base', 5, 4)):
            with self.subTest(operation=op), self.assertRaises(ValueError):
                append(start, op)
            self.assertEqual(json.dumps(start['model'], sort_keys=True), previous)
        self.assertAlmostEqual(mesh(start['model'])['mesh']['volume'], 60 * 40 * 16, places=5)


if __name__ == '__main__':
    unittest.main()
