"""Face references, placements and interference in native FreeCAD assemblies."""
import math
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import App, cad
import assembly


def box(key, w=40, h=30, t=10, **props):
    return dict(id=key, model=dict(stock=dict(type='rect', w=w, h=h, t=t)), **props)


def aligned(mesh, key, normal):
    return next(p for p in mesh['planes'] if p['component'] == key and
                App.Vector(*p['localNormal']).dot(App.Vector(*normal)) > .99999)


class TestFaceMates(unittest.TestCase):
    def setUp(self):
        existing = set(App.listDocuments())
        self.addCleanup(lambda: self.assertEqual(set(App.listDocuments()), existing))
        self.a = box('a', fixed=True)
        self.b = box('b', 16, 12, 4, position=[80, 0, 0])
        self.original = self.compute(self.a, self.b)

    def compute(self, *components):
        model = assembly.validate(dict(components=list(components)), cad.validate)
        doc, _, mesh = assembly.build(model, cad.build)
        try:
            return mesh
        finally:
            App.closeDocument(doc.Name)

    def mate(self, source=(0, 0, -1), target=(0, 0, 1), mode='coincident', **kwargs):
        a = aligned(self.original, 'a', target)
        b = aligned(self.original, 'b', source)
        self.b['mate'] = dict(target='a', mode=mode, face=b['face'], targetFace=a['face'],
                              normal=b['localNormal'], targetNormal=a['localNormal'], **kwargs)
        return self.b['mate']

    def assertVector(self, actual, expected):
        for a, b in zip(actual, expected):
            self.assertAlmostEqual(a, b, places=6)

    def test_world_plane_ids_and_component_ownership(self):
        mesh = self.original
        self.assertEqual(len(mesh['facePlanes']), len(mesh['faces']))
        owner = {p['id']: p['component'] for p in mesh['planes']}
        self.assertEqual(len(owner), 12)
        for part in mesh['components']:
            start = part['faceStart']
            ids = mesh['facePlanes'][start:start+part['faceCount']]
            self.assertEqual({owner[i] for i in ids}, {part['id']})
        self.assertVector(aligned(mesh, 'b', [0, 0, 1])['origin'], [80, 0, 0])

    def test_side_to_bottom_on_tilted_target(self):
        self.a.update(position=[12, 13, 14], rotation=[20, 30, 45])
        self.mate(target=[1, 0, 0], offset=3, u=4, v=-2, spin=65)
        mesh = self.compute(self.b, self.a)
        r = App.Rotation(45, 30, 20)
        expected = App.Vector(12, 13, 14) + r.multVec(App.Vector(23, 4, -7))
        b = aligned(mesh, 'b', [0, 0, -1])
        self.assertVector(b['origin'], expected)
        self.assertVector(b['normal'], r.multVec(App.Vector(-1, 0, 0)))
        rx, ry, rz = mesh['components'][0]['rotation']
        actual_u = App.Rotation(rz, ry, rx).multVec(App.Vector(1, 0, 0))
        angle = math.radians(65)
        self.assertVector(actual_u, r.multVec(App.Vector(0, math.cos(angle), math.sin(angle))))
        self.assertEqual(mesh['clashes'], [])

    def test_contact_interference_and_chained_legacy_relation(self):
        m = self.mate()
        child = box('child', 8, 6, 2, mate=dict(target='b', mode='top', offset=1))
        mesh = self.compute(child, self.b, self.a)
        self.assertVector(mesh['components'][0]['position'], [0, 0, 7])
        self.assertEqual(mesh['clashes'], [])
        m['offset'] = -1
        clashes = self.compute(self.a, self.b)['clashes']
        self.assertEqual(clashes[0][:2], ['a', 'b'])
        self.assertAlmostEqual(clashes[0][2], 16 * 12)

    def test_parallel_and_angular_mates(self):
        for kind, ang, nz in [('parallel', 0, 1), ('angle', 60, -.5), ('angle', -90, 0)]:
            with self.subTest(mode=kind, angle=ang):
                self.mate(mode=kind, angle=ang, offset=20)
                b = aligned(self.compute(self.a, self.b), 'b', [0, 0, -1])
                self.assertVector(b['origin'], [0, 0, 20])
                self.assertAlmostEqual(b['normal'][2], nz)
                if kind == 'angle':
                    self.assertAlmostEqual(b['normal'][1], math.sin(math.radians(ang)))

    def test_missing_changed_curved_and_invalid_face_references(self):
        for bad in [dict(face=True), dict(targetFace=-1), dict(face=500),
                    dict(normal=[1, 0, 0]), dict(targetNormal=[1, 1, 0]),
                    dict(u=math.inf), dict(spin=False), dict(mode='angle', angle=200)]:
            self.mate().update(bad)
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                self.compute(self.a, self.b)
        self.b['model'] = dict(stock=dict(type='disc', w=12, t=4))
        self.b.pop('mate')
        data = self.compute(self.a, self.b)
        self.assertIn(0, data['facePlanes'])
        curved = ({1, 2, 3} - {p['face'] for p in data['planes'] if p['component'] == 'b'}).pop()
        self.mate()['face'] = curved
        with self.assertRaises(ValueError):
            self.compute(self.a, self.b)


if __name__ == '__main__':
    unittest.main()
