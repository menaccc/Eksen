"""A preview frame may place a solid, but cannot authorize a CAM operation."""
import copy
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server
import Part
import autopreview36
from server import App

V = App.Vector


class AutoPreview(unittest.TestCase):
    def tearDown(self):
        self.assertFalse(App.listDocuments())

    def placement(self, shape):
        before = shape.Placement.toMatrix().A
        result = autopreview36.placement({}, shape)
        self.assertEqual(shape.Placement.toMatrix().A, before)
        self.assertIsNone(result['model'])
        x, y, z = map(lambda v: V(*v), result['axes'])
        self.assertLess((x.cross(y) - z).Length, 1e-8)
        frame = App.Placement(V(*result['zero']), App.Rotation(x, y, z, 'ZXY'))
        moved = shape.copy()
        moved.Placement = frame.inverse().multiply(shape.Placement)
        b = moved.optimalBoundingBox(False, False)
        for value in (b.Center.x, b.Center.y, b.ZMax):
            self.assertAlmostEqual(value, 0, places=6)
        if result['face']:
            face = moved.Faces[result['face'] - 1]
            self.assertAlmostEqual(face.CenterOfMass.z, 0, places=6)
            self.assertAlmostEqual(face.normalAt(0, 0).z, 1)
        return result, b

    def test_tilted_plate_with_unknown_blind_cut(self):
        # This side initially faces down. The blind opening should face up.
        shape = Part.makeBox(80, 40, 8).cut(Part.makeCone(6, 2, 4, V(31, 17, 0)))
        shape.Placement = App.Placement(V(127, -64, 42), App.Rotation(V(1, 2, 3), 38))
        result, box = self.placement(shape)
        expected = shape.Placement.Rotation.multVec(V(0, 0, -1))
        self.assertLess((V(*result['axes'][2]) - expected).Length, 1e-7)
        self.assertAlmostEqual(box.ZLength, 8, places=6)
        self.assertAlmostEqual(max(box.XLength, box.YLength), 80, places=6)

    def test_raised_boss_does_not_leave_material_above_zero(self):
        shape = Part.makeBox(70, 50, 8).fuse(Part.makeCylinder(5, 12, V(25, 25, 7)))
        result, box = self.placement(shape)
        self.assertGreater(result['face'], 0)
        self.assertEqual(result['axes'][2], [0, 0, -1])
        self.assertAlmostEqual(box.ZLength, 19)

    def test_no_planar_face(self):
        result, box = self.placement(Part.makeSphere(5, V(10, 20, -7)))
        self.assertEqual(result['face'], 0)
        self.assertEqual(result['zero'], [10, 20, -2])
        self.assertAlmostEqual(box.ZLength, 10)

    def test_requires_one_solid(self):
        solids = [Part.makeBox(10, 10, 5), Part.makeSphere(4, V(40, 8, 5))]
        for shape in (Part.Shape(), Part.makeCompound(solids), solids[0].Faces[0]):
            with self.assertRaises(ValueError):
                autopreview36.placement({}, shape)
        with self.assertRaises(ValueError):
            autopreview36.placement({'components': []}, solids[0])

    def test_unsupported_polygon_is_preview_only(self):
        model = dict(base=dict(kind='extrude', length=8, z=18,
                               profile=dict(type='polygon', points=[
                                   [10, 15], [90, 15], [90, 45], [65, 55], [10, 55]])))
        original = copy.deepcopy(model)
        with self.assertRaises(ValueError):
            server.compute('autocam', dict(model=model))
        settings = dict(model=model, previewOnlyFallback=True)
        mesh = json.loads(server.compute('autocam', settings))['mesh']
        self.assertTrue(mesh['camPlacement']['previewOnly'])
        self.assertEqual(mesh['camPlacement']['zero'], [50, 35, 18])
        self.assertEqual(mesh['bounds'], [[-40, -20, -8], [40, 20, 0]])
        self.assertIsNone(mesh['camModel'])
        self.assertEqual(model, original)
        for endpoint in ('cam', 'export'):
            with self.assertRaises(ValueError):
                server.compute(endpoint, dict(settings, autoCam=True, fmt='path',
                                              cam=dict(op='profile', tool=6)))


if __name__ == '__main__':
    unittest.main()
