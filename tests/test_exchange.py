"""STEP import, local project persistence, placed solids and display-only output."""
import json
import math
from pathlib import Path
import struct
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server
import Part
import exchange
import stepio

App = server.App


def step_bytes(shape):
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / 'test.step'
        shape.exportStep(str(path))
        return path.read_bytes()


def placed_boxes():
    doc = App.newDocument()
    try:
        links = []
        for x, y, z, angle in ((15, 5, -7, 0), (71, -10, -20, 90)):
            item = doc.addObject('Part::Feature', 'Box')
            item.Shape = Part.makeBox(10, 20, 7)
            item.Placement = App.Placement(App.Vector(x, y, z), App.Rotation(angle, 0, 0))
            links.append(item)
        group = doc.addObject('Part::Compound', 'Boxes')
        group.Links = links
        doc.recompute()
        return group.Shape.copy(), [item.Shape.copy() for item in links]
    finally:
        App.closeDocument(doc.Name)


class StepExchange(unittest.TestCase):
    def setUp(self):
        self.documents = set(App.listDocuments())
        self.addCleanup(self.assert_closed)

    def assert_closed(self):
        self.assertEqual(self.documents, set(App.listDocuments()))

    def open_solid(self, raw):
        data = server.compute('step', raw)
        self.assertNotEqual(data[:4], b'ES03', 'Expected editable solid')
        return json.loads(data)

    def bounds(self, actual, expected):
        for corner, want in zip(actual, expected, strict=True):
            for coord, value in zip(corner, want, strict=True):
                self.assertAlmostEqual(coord, value, places=5)

    @classmethod
    def setUpClass(cls):
        box = Part.makeBox(10, 20, 7)
        box.translate(App.Vector(15, 5, -7))
        cls.single = step_bytes(box)
        cls.corners = [[15, 5, -7], [25, 25, 0]]

    def test_single_box_preserves_world_coordinates(self):
        result = self.open_solid(self.single)
        self.assertIn('brep', result['model']['exchange'])
        self.assertEqual(len(result['mesh']['edgeKeys']), 12)
        self.assertAlmostEqual(result['mesh']['volume'], 1400)
        self.bounds(result['mesh']['bounds'], self.corners)
        rebuilt = self.open_solid(server.compute('export', dict(model=result['model'], fmt='step')))
        self.bounds(rebuilt['mesh']['bounds'], self.corners)

    def test_assembly_world_bounds_roundtrip_and_move(self):
        shape, _ = placed_boxes()
        result = self.open_solid(step_bytes(shape))
        for _ in range(2):
            parts = result['model']['components']
            self.assertEqual(len(parts), 2)
            self.assertTrue(parts[0]['fixed'])
            self.assertFalse(parts[1]['fixed'])
            self.assertAlmostEqual(result['mesh']['volume'], 2800)
            self.bounds(result['mesh']['bounds'], [[15, -10, -20], [71, 25, 0]])
            self.assertFalse(result['mesh']['clashes'])
            result = self.open_solid(server.compute('export', dict(model=result['model'], fmt='step')))
        # Some STEP writers bake world coordinates into each local B-rep.
        # Select by world-space vertices instead of relying on STEP body order.
        mesh = result['mesh']
        for entry in mesh['components']:
            start = entry['faceStart']
            faces = mesh['faces'][start:start + entry['faceCount']]
            if max(mesh['vertices'][i][0] for f in faces for i in f) > 70:
                moving = next(p for p in result['model']['components'] if p['id'] == entry['id'])
                moving['position'][0] += 8
        moved = json.loads(server.compute('mesh', dict(model=result['model'])))
        self.bounds(moved['mesh']['bounds'], [[15, -10, -20], [79, 25, 0]])

    def test_instance_placement_is_not_applied_twice(self):
        compound, shapes = placed_boxes()
        scene = stepio.Scene(compound, [stepio.Component(str(i), '', s) for i, s in enumerate(shapes)])
        model = exchange.as_model(scene)
        child = model['components'][1]
        self.assertEqual(child['position'], [71, -10, -20])
        local = json.loads(server.compute('mesh', dict(model=child['model'])))['mesh']
        self.bounds(local['bounds'], [[0, 0, 0], [10, 20, 7]])
        placed = json.loads(server.compute('mesh', dict(model=model)))['mesh']
        self.bounds(placed['bounds'], [[15, -10, -20], [71, 25, 0]])

    def test_eksen_reload_and_finish(self):
        data = self.open_solid(self.single)
        expected = 1400
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'ölçü.eksen'
            for kind, xy, removed in [('fillet', (15, 5), 7 * (1 - math.pi/4)),
                                      ('chamfer', (25, 25), 3.5)]:
                mesh = data['mesh']
                i = next(i for i, edge in enumerate(mesh['edges'])
                         if all(tuple(pt[:2]) == xy for pt in edge))
                data['model'].setdefault('finishing', []).append(dict(
                    type=kind, value=1, edges=[mesh['edgeIds'][i]], keys=[mesh['edgeKeys'][i]]))
                project = dict(version=3, name='Ölçü', model=data['model'])
                path.write_bytes(server.dump(project))
                data = json.loads(server.compute('mesh', json.loads(path.read_bytes())))
                expected -= removed
                self.assertAlmostEqual(data['mesh']['volume'], expected, places=5)
                self.bounds(data['mesh']['bounds'], self.corners)
            native = Path(tmp) / 'part.FCStd'
            native.write_bytes(server.compute('export', dict(model=data['model'], fmt='fcstd')))
            doc = App.openDocument(str(native))
            try:
                self.assertAlmostEqual(doc.EksenChamfer.Shape.Volume, expected, places=5)
            finally:
                App.closeDocument(doc.Name)
            reopened = self.open_solid(server.compute('export', dict(model=data['model'], fmt='step')))
            self.assertAlmostEqual(reopened['mesh']['volume'], expected, places=5)

    def test_binary_viewer_and_sheet_fallback(self):
        for action, raw, expected in [('step-view', self.single, self.corners),
                                      ('step', step_bytes(Part.makePlane(10, 20)), [[0, 0, 0], [10, 20, 0]])]:
            with self.subTest(endpoint=action):
                payload = server.compute(action, raw)
                marker, size = struct.unpack_from('<4sI', payload)
                self.assertEqual(marker, b'ES03')
                self.assertEqual(size % 4, 0)
                meta = json.loads(payload[8:8 + size])
                self.assertEqual(len(meta['parts']), 1)
                self.assertGreater(meta['triangles'], 0)
                self.assertEqual(len(payload), 8 + size + 36 * meta['triangles'])
                self.bounds(meta['bounds'], expected)

    def test_reject_malformed_truncated_and_external(self):
        external = self.single.replace(b'DATA;', b'DATA;\n#99999=DOCUMENT_FILE();', 1)
        self.assertNotEqual(external, self.single)
        for data in (None, b'', b'part.step', self.single[:len(self.single)//2], external):
            for endpoint in ('step', 'step-view'):
                with self.subTest(endpoint=endpoint), self.assertRaises(ValueError):
                    server.compute(endpoint, data)

    def test_reject_invalid_saved_shapes(self):
        face = Part.makePlane(10, 20).exportBrepToString()
        for item in (None, {}, {'brep': 4}, {'brep': 'not a B-rep'}, {'brep': face}):
            with self.subTest(case=type(item)), self.assertRaises(ValueError):
                server.compute('mesh', {'model': {'exchange': item}})

    def test_no_cam_inference_for_imported_parts(self):
        entry = self.open_solid(self.single)
        self.assertIsNone(entry['mesh']['camModel'])
        project = dict(model=entry['model'], cam=dict(op='profile', tool=6))
        with self.assertRaises(ValueError):
            server.compute('cam', project)
        for fmt in ('path', 'dxf'):
            with self.subTest(fmt=fmt), self.assertRaises(ValueError):
                server.compute('export', dict(project, fmt=fmt))


if __name__ == '__main__':
    unittest.main()
