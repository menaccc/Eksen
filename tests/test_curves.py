"""Native 3D curves, frames, nodes, exchange formats and sweep checks."""
import math
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import App, parts
import curves
import Part


class TestCurves(unittest.TestCase):
    def assertVector(self, a, b, tol=.0001):
        for x, y in zip(a, b):
            self.assertAlmostEqual(x, y, delta=tol)

    def test_constant_helix_length_station_axis_and_handedness(self):
        data = dict(kind='helix', radius=7, turns=2.25, pitch=4, nodes=10, station=0)
        r = curves.run(data)
        self.assertAlmostEqual(r['length'], math.hypot(7*math.tau, 4)*2.25, delta=.0001)
        self.assertVector(r['path'][0], [7, 0, 0])
        self.assertVector(r['path'][-1], [0, 7, 9])
        self.assertVector([n[2] for n in r['nodes']], range(10))
        self.assertVector(r['plane']['origin'], [7, 0, 0])
        self.assertTrue(r['plane']['normal'][1] > 0)
        self.assertVector(curves.run(dict(data, left=True))['path'][-1], [0, -7, 9])
        moved = curves.run(dict(data, axis=[1, 0, 0], origin=[3, 5, 7], angle=90))
        self.assertVector(moved['path'][0], [3, 12, 7])
        self.assertVector(moved['path'][-1], [12, 5, 14])

    def test_variable_conical_and_spiral_endpoints(self):
        for kind, width, height in [('cone', 5, 30), ('variable', 19, 45), ('spiral', 5, 0)]:
            data = dict(kind=kind, radius=19, endRadius=5, pitch=10, endPitch=20, turns=3)
            r = curves.run(data)
            self.assertVector(r['path'][0], [19, 0, 0])
            self.assertVector(r['path'][-1], [width, 0, height])
            self.assertEqual(r['height'], height)

    def test_nodes_and_tangent_frame(self):
        coords = [[0, 0, 0], [10, 0, 0], [10, 8, 0]]
        r = curves.run(dict(kind='polyline', points=coords, station=80, nodes=4))
        self.assertAlmostEqual(r['length'], 18)
        self.assertVector(r['nodes'][2], [10, 2, 0])
        self.assertVector(r['plane']['origin'], [10, 4.4, 0])
        self.assertVector(r['plane']['normal'], [0, 1, 0])
        model = parts.validate(dict(stock=dict(type='rect', w=40, h=10, t=5),
                                    refs=[dict(name='Test', plane=r['plane'])]))
        self.assertEqual(model['refs'][0]['plane']['id'], 0)

    def test_projection_and_axes(self):
        a = dict(origin=[4, 0, 0], normal=[1, 0, 0])
        b = dict(origin=[0, 5, 0], normal=[0, 1, 0])
        p = curves.run(dict(kind='point', origin=[1, 2, 3], plane=a))
        self.assertEqual(p['nodes'], [[4, 2, 3]])
        axis = curves.run(dict(kind='intersection', plane=a, other=b, length=20))
        self.assertVector(axis['path'][0], [4, 5, -10])
        self.assertVector(axis['path'][-1], [4, 5, 10])
        axis = curves.run(dict(kind='two', points=[[4, 5, -1], [4, 5, 1]], length=8))
        self.assertVector(axis['path'][-1], [4, 5, 4])
        result = curves.run(dict(kind='project', plane=b, points=[[1, 0, 0], [2, 2, 3], [5, 7, 0]]))
        for p in result['path']:
            self.assertAlmostEqual(p[1], 5)

    def test_native_references_are_in_model_coordinates(self):
        before = set(App.listDocuments())
        m = dict(stock=dict(type='rect', w=30, h=20, t=5),
                 features=[dict(id='h', type='hole', x=5, y=2, d=5)])
        r = curves.run(dict(kind='references', model=m))
        self.assertEqual(set(App.listDocuments()), before)
        self.assertTrue(any(item['kind']=='line' for item in r['axes']))
        cyl = next(item for item in r['axes'] if item['kind']=='cylinder')
        self.assertVector(cyl['origin'][:2], [5, 2])
        self.assertTrue(any(p['kind']=='arc' for p in r['points']))

    def test_export_and_solid_roundtrip(self):
        with tempfile.TemporaryDirectory() as tmp:
            fn = Path(tmp)/'curve.step'
            spec = dict(kind='xyz', points=[[0, 0, 0], [5, 4, 0], [10, 0, 0]], nodes=5)
            fn.write_bytes(curves.run(dict(spec, fmt='step')))
            edge = Part.read(str(fn)).Edges[0]
            self.assertAlmostEqual(edge.distToShape(Part.Vertex(5, 4, 0))[0], 0, delta=1e-5)
            dxf = curves.run(dict(spec, fmt='dxf'))
            self.assertIn(b'POLYLINE', dxf)
            self.assertEqual(dxf.count(b'\nPOINT\n'), 5)
            self.assertEqual(len(curves.run(dict(spec, fmt='csv')).splitlines()), 6)
            wire = dict(kind='helix', radius=10, pitch=6, turns=1, diameter=2)
            r = curves.run(dict(wire, insert=True))
            doc, obj = parts.build(parts.validate(r['model']))
            try:
                self.assertAlmostEqual(obj.Shape.Volume, math.pi*r['length'], delta=.1)
            finally:
                App.closeDocument(doc.Name)
            fn.write_bytes(curves.run(dict(wire, fmt='step')))
            self.assertEqual(len(Part.read(str(fn)).Solids), 1)

    def test_reject_invalid_inputs(self):
        point = dict(origin=[0, 0, 0], normal=[1, 0, 0])
        for spec in (None, {}, dict(kind='helix', nodes=0), dict(kind='helix', turns=999999),
                     dict(kind='cone', radius=10, endRadius=10), dict(kind='variable', pitch=-1),
                     dict(kind='helix', pitch=5, diameter=6), dict(kind='axis', axis=[0,0,0], origin=[0,0,0]),
                     dict(kind='spiral', radius=math.nan), dict(kind='xyz', points=[[1, 1, 1]]*2),
                     dict(kind='intersection', plane=point, other=point),
                     dict(kind='two', points=[[1, 1, 1]]*3), dict(kind='helix', fmt='other')):
            with self.subTest(spec=spec), self.assertRaises(ValueError):
                curves.run(spec)


if __name__ == '__main__':
    unittest.main()
