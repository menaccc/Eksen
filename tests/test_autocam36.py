"""Exercise the actual CAD/stock transform, not just projected bounding boxes."""
import copy
import json
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server
import FreeCAD as App
import Part
import autocam36
import cad
import cam
import counterforms
import parts

V = App.Vector
X, Y, Z = [1, 0, 0], [0, 1, 0], [0, 0, 1]
STOCK = dict(type='rect', w=80, h=36, t=18, r=0)
SIDE = dict(id=2, origin=[0, -18, -9], u=X, v=Z, normal=[0, -1, 0])
BOTTOM = dict(id=1, origin=[0, 0, -18], u=X, v=[0, -1, 0], normal=[0, 0, -1])


def bore(plane, depth=8, **kwargs):
    return dict(kind='extrude', mode='cut', length=depth, plane=plane,
                profile=dict(type='circle', x=9, y=2, r=3), **kwargs)


def imported(shape):
    return dict(exchange=dict(label='İş parçası', brep=shape.Solids[0].exportBrepToString()))


class AutoCam36(unittest.TestCase):
    def tearDown(self):
        self.assertFalse(App.listDocuments())

    def solve(self, raw):
        model = parts.validate(raw)
        snapshot = copy.deepcopy(model)
        result = autocam36.solve(model)
        self.assertEqual(model, snapshot)
        self.assertLessEqual(result['difference'], 1e-5)
        self.assertEqual(json.loads(json.dumps(result, allow_nan=False)), result)
        self.assertEqual(counterforms.validate(result['model']), result['model'])

        # Paths and previews are separate requests. Solving on a supplied
        # native object must select the same exact frame without moving it.
        doc, obj = parts.build(model)
        try:
            original = obj.Shape
            before = original.exportBrepToString()
            self.assertEqual(autocam36.solve(model, original), result)
            self.assertEqual(original.exportBrepToString(), before)
            axes = [V(*a) for a in result['axes']]
            self.assertLess((axes[0].cross(axes[1]) - axes[2]).Length, 1e-9)
            face = original.Faces[result['face'] - 1]
            self.assertGreater(axes[-1].dot(face.normalAt(0, 0)), 1 - 1e-9)
            placement = App.Placement(V(*result['zero']), App.Rotation(*axes, 'ZXY'))
            # Place the rebuilt stock back in design space. This catches a
            # mirrored local Y, stale origin or lost imported STEP placement.
            target = result['model']
            other, stock = cad.build(target)
            try:
                body = counterforms.rebuild(stock.Shape.copy(), target['features'])
                body.Placement = placement.multiply(body.Placement)
                delta = body.Volume + original.Volume - 2*body.common(original).Volume
                self.assertLess(abs(delta), 1e-5)
            finally:
                App.closeDocument(other.Name)
        finally:
            App.closeDocument(doc.Name)
        return result

    def test_offset_rotated_sketch_and_drill(self):
        rect = dict(type='polygon', points=[[59, -43], [99, -13], [81, 11], [41, -19]])
        hole = dict(type='circle', x=74, y=-13, r=3)
        out = self.solve(dict(base=dict(kind='extrude', length=8, z=12,
                                        profile=rect, innerProfiles=[hole])))
        self.assertEqual(out['zero'], [70, -16, 12])
        self.assertEqual(out['axes'], [[.8, .6, 0], [-.6, .8, 0], Z])
        self.assertEqual(out['model']['stock'], dict(type='rect', w=50, h=30, t=8, r=0))
        moves = cam.generate(out['model'], dict(op='drill', tool=6))['moves']
        self.assertIn([5, 0, -8, 'plunge'], moves)

    def test_offset_disk_reversed_length(self):
        out = self.solve(dict(base=dict(kind='extrude', length=-11, z=-9,
                                        profile=dict(type='circle', r=19, x=42, y=8))))
        self.assertEqual(out['zero'], [42, 8, 2])
        self.assertEqual(out['axes'], [X, Y, Z])
        self.assertEqual(out['model']['stock']['type'], 'disc')

    def test_tilted_sketch_inherits_its_work_axes(self):
        rot = App.Rotation(V(1, 2, 3), 37)
        u, v, n = (rot.multVec(V(*a)) for a in (X, Y, Z))
        origin = V(-73, 11, 58)
        plane = dict(id=0, origin=list(origin), u=list(u), v=list(v), normal=list(n))
        out = self.solve(dict(base=dict(kind='extrude', length=12, plane=plane,
                              profile=dict(type='circle', x=14, y=-4, r=18))))
        self.assertLess((V(*out['zero']) - (origin+u*14-v*4)).Length, 1e-8)
        for a, b in zip(out['axes'], (u, v, n)):
            self.assertLess((V(*a)-b).Length, 1e-9)

    def test_side_entry(self):
        out = self.solve(dict(stock=STOCK, operations=[bore(SIDE)]))
        self.assertEqual(out['axes'], [X, Z, [0, -1, 0]])
        self.assertEqual(out['zero'], [0, -18, -9])
        self.assertEqual(out['model']['stock']['t'], 36)
        self.assertIn([9, 2, -8, 'plunge'], cam.generate(out['model'], dict(op='drill', tool=6))['moves'])

    def test_bottom_entry_preserves_existing_ids(self):
        pilot = dict(type='hole', id='rf1', d=5, x=24, y=4)
        out = self.solve(dict(stock=STOCK, features=[pilot], operations=[bore(BOTTOM)]))
        self.assertEqual(out['zero'], [0, 0, -18])
        self.assertEqual(out['axes'], [X, [0, -1, 0], [0, 0, -1]])
        rows = out['model']['features']
        self.assertEqual([f['id'] for f in rows], ['rf1', '@face1'])
        self.assertEqual([f['y'] for f in rows], [-4, 2])

    def test_through_only_follows_actual_entry(self):
        out = self.solve(dict(stock=STOCK, operations=[bore(BOTTOM, end='through')]))
        self.assertEqual(out['axes'][2], BOTTOM['normal'])
        self.assertEqual(out['model']['features'][0]['depth'], 18)

    def test_suppressed_cut_does_not_influence_setup(self):
        op = dict(bore(BOTTOM), node=dict(off=True))
        out = self.solve(dict(stock=STOCK, operations=[op]))
        self.assertEqual(out['axes'], [X, Y, Z])
        self.assertEqual(out['model']['features'], [])

    def test_native_tall_prism_prefers_extrusion_plane(self):
        p = dict(type='polygon', points=[[24, 3], [30, 3], [30, 16], [24, 16]])
        out = self.solve(dict(base=dict(kind='extrude', length=45, profile=p)))
        self.assertEqual(out['model']['stock']['t'], 45)
        self.assertEqual(out['zero'], [27, 9.5, 0])

    def test_symmetric_import_prefers_positive_z(self):
        out = self.solve(imported(Part.makeBox(12, 12, 12)))
        self.assertEqual(out['axes'], [X, Y, Z])
        self.assertEqual(out['zero'], [6, 6, 12])

    def test_imported_rotated_plate_step(self):
        shape = Part.makeBox(60, 30, 8).cut(Part.makeCylinder(3, 6, V(12, 10, 4)))
        shape.Placement = App.Placement(V(37, -54, -24), App.Rotation(V(1, 2, 3), 21))
        step = server.compute('export', dict(fmt='step', model=imported(shape)))
        data = json.loads(server.compute('step', step))
        out = self.solve(data['model'])
        self.assertEqual(out['model']['stock']['t'], 8)
        self.assertEqual(out['model']['features'][0]['depth'], 4)

    def test_imported_disk_with_rotated_pocket(self):
        body = Part.makeCylinder(24, 10)
        pocket = Part.makeBox(12, 8, 7, V(-6, -4, 5))
        pocket.rotate(V(), V(*Z), 30)
        out = self.solve(imported(body.cut(pocket)))
        self.assertEqual(out['model']['stock']['type'], 'disc')
        row = out['model']['features'][0]
        self.assertEqual([row[k] for k in ('type', 'w', 'h', 'depth')], ['pocket', 12, 8, 5])

    def test_imported_counterforms_remain_cam_features(self):
        step = server.compute('export', dict(fmt='step', model=server.samples()[8]['model']))
        out = self.solve(json.loads(server.compute('step', step))['model'])
        self.assertTrue(any(f.get('sink', {}).get('angle') == 90 for f in out['model']['features']))
        self.assertNotIn('operations', out['model'])

    def test_reject_two_setups_without_lossy_approximation(self):
        model = parts.validate(dict(stock=STOCK, operations=[bore(SIDE, depth=4), bore(BOTTOM, depth=3)]))
        with self.assertRaisesRegex(ValueError, 'tek bağlamada'):
            autocam36.solve(model)

    def test_reject_unsupported_and_multiple_solids(self):
        box = Part.makeBox(30, 10, 20)
        for shape in (Part.makeSphere(7), Part.makeCone(10, 6, 4),
                      Part.makeCompound([box, Part.makeBox(10, 10, 20, V(50, 10, 10))])):
            with self.assertRaises(ValueError):
                autocam36.solve(dict(exchange={}), shape)
        for model in (dict(sketchOnly=True), dict(components=[])):
            with self.assertRaises(ValueError):
                autocam36.solve(model)


if __name__ == '__main__':
    unittest.main()
