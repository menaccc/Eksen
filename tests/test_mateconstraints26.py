"""Regression coverage for simultaneous constraints on one assembly component."""
import copy
import json
import math
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import App, cad
import assembly
import mateconstraints


def part(key, mate=None, position=(0, 0, 0), rotation=(0, 0, 0), fixed=False, disc=False):
    stock = dict(type='disc', w=12, t=8) if disc else dict(type='rect', w=20, h=10, t=4)
    return dict(id=key, name=key, mate=mate, position=list(position), rotation=list(rotation),
                fixed=fixed, model=dict(stock=stock))


def link(mode, a=5, b=6, target="ref", **extra):
    return dict(mode=mode, face=a, targetFace=b, target=target, **extra)


def stack(*links):
    return dict(mode="set", target=links[0]["target"], constraints=list(links))


def validate(*parts):
    return assembly.validate(dict(components=list(parts)), cad.validate)


class Constraints(unittest.TestCase):
    def build(self, *rows):
        original = set(App.listDocuments())
        data = validate(*rows)
        self.assertEqual(data, assembly.validate(json.loads(json.dumps(data)), cad.validate))
        try:
            doc, _, mesh = assembly.build(data, cad.build)
            App.closeDocument(doc.Name)
            return mesh
        finally:
            self.assertEqual(original, set(App.listDocuments()))

    def close(self, a, b):
        self.assertLess(math.dist(a, b), 1e-6)

    def test_independent_faces_and_targets(self):
        # The moving part appears before both dependencies. Bottom to top stops
        # vertical motion, the next two planes stop lateral sliding and spin.
        m = stack(link("coincident"))
        a = part("moving", m, (1, 3, 8), (0, 0, 17))
        ref = part("ref", fixed=True)
        side = part("side", position=(30, 0, 0), fixed=True)
        mesh = self.build(a, ref, side)
        self.close(mesh["components"][0]["position"], (1, 3, 4))
        self.close(mesh["components"][0]["rotation"], (0, 0, 17))
        m["constraints"].append(link("distance", 1, 2, "side", offset=2))
        mesh = self.build(a, ref, side)
        self.close(mesh["components"][0]["position"], (52, 3, 4))
        self.close(mesh["components"][0]["rotation"], (0, 0, 0))
        m["constraints"].append(link("coincident", 3, 4))
        mesh = self.build(a, ref, side)
        self.close(mesh["components"][0]["position"], (52, 10, 4))
        side["position"][0] += 10
        mesh = self.build(a, ref, side)
        self.close(mesh["components"][0]["position"], (62, 10, 4))

    def test_parallel_and_tilt_only_change_orientation(self):
        ref = part("ref", position=(40, -10, 20), rotation=(15, 8, 82), fixed=True)
        for rel, angle in [(link("parallel", flip=False), 0), (link("parallel", flip=True), 180),
                           (link("perpendicular"), 90), (link("angle", angle=32), 32),
                           (link("angle", angle=0), 0), (link("angle", angle=180), 180)]:
            with self.subTest(rel=rel):
                m = part("moving", stack(rel), (60, 15, 17), rotation=(9, 25, 33))
                mesh = self.build(m, ref)
                self.close(mesh["components"][0]["position"], m["position"])
                def normal(key, face):
                    return App.Vector(*next(p["normal"] for p in mesh["planes"]
                                            if p["component"] == key and p["face"] == face))
                self.assertAlmostEqual(math.degrees(normal("moving", 5).getAngle(normal("ref", 6))),
                                       angle, places=5)

    def test_tilt_stack_and_contact_with_tilt(self):
        ref = part("ref", fixed=True)
        a = part("moving", stack(link("perpendicular", 6, 4), link("perpendicular", 6, 2)),
                 (6, 9, 30), rotation=(10, 14, 20))
        mesh = self.build(a, ref)
        self.close(mesh["components"][0]["position"], a["position"])
        self.close(mesh["components"][0]["rotation"][:2], (0, 0))
        a["mate"] = stack(link("coincident"), link("angle", 2, 2, angle=60))
        mesh = self.build(a, ref)
        self.close(mesh["components"][0]["position"], (6, 9, 4))
        self.close(mesh["components"][0]["rotation"], (0, 0, 60))

    def test_alignment_flips_distance_and_center(self):
        ref = part("ref", fixed=True)
        a = part("moving", stack(link("distance", 6, 6, flip=True, offset=-5)), (3, 20, 10))
        self.close(self.build(a, ref)["components"][0]["position"], (3, 20, -5))
        a["mate"] = stack(link("center"))
        self.close(self.build(a, ref)["components"][0]["position"], (0, 0, 4))

    def test_coaxial_preserves_axial_position_then_contact(self):
        ref = part("ref", fixed=True, disc=True, position=(11, -2, 10))
        rel = stack(link("cylinder", 1, 1))
        a = part("moving", rel, (3, 20, 26), rotation=(0, 0, 13), disc=True)
        mesh = self.build(a, ref)
        self.close(mesh["components"][0]["position"], (11, -2, 26))
        self.close(mesh["components"][0]["rotation"], (0, 0, 13))
        rel["constraints"].append(link("coincident", 2, 3))
        mesh = self.build(a, ref)
        self.close(mesh["components"][0]["position"], (11, -2, 18))
        self.assertFalse(mesh["clashes"])

    def test_pair_of_pins_requires_spin_and_translation(self):
        f = lambda x, y: App.Placement(App.Vector(x, y, 0), App.Rotation())
        pin = link("cylinder", 1, 1)
        frames = [(pin, f(5, 0), f(30, 10)), (pin, f(15, 0), f(30, 20))]
        p = mateconstraints.solve(frames, App.Placement(App.Vector(3, 2, 8), App.Rotation()))
        self.close(tuple(p.Base), (30, 5, 8))
        self.assertAlmostEqual(p.Rotation.getYawPitchRoll()[0], 90)

    def test_remap_one_face_without_mutating_input(self):
        anchor = dict(type="plane", center=[0, 0, -4], axis=[0, 0, -1])
        rel = stack(link("coincident", 999, 6, anchors={"face": anchor}), link("parallel", 1, 1))
        a, ref = part("moving", rel), part("ref", fixed=True)
        mesh = self.build(a, ref)
        self.assertEqual(rel["constraints"][0]["face"], 999)
        model = validate(a, ref)
        assembly.restore_mates(model, mesh["mateRepairs"])
        self.assertEqual(model["components"][0]["mate"]["constraints"][0]["face"], 5)
        self.assertNotIn("mateRepairs", self.build(*model["components"]))

    def test_reject_conflicts_and_wrong_face_types(self):
        ref = part("ref", fixed=True)
        for rel in [stack(link("coincident"), link("distance", offset=5)),
                    stack(link("coincident"), link("parallel", flip=False)),
                    stack(link("coincident"), link("angle", 6, 6, angle=45)),
                    stack(link("cylinder", 1, 1)), stack(link("parallel", 999, 6)),
                    stack(link("perpendicular"), link("angle", angle=15))]:
            before = copy.deepcopy(rel)
            with self.subTest(rel=rel), self.assertRaises(ValueError):
                self.build(part("a", rel), ref)
            self.assertEqual(rel, before)

    def test_cycle_via_secondary_target_and_validation(self):
        ref = part("ref", fixed=True)
        rel = stack(link("coincident"), link("parallel", target="third"))
        with self.assertRaises(ValueError):
            validate(ref, part("a", rel), part("third", stack(link("center", target="a"))))
        with self.assertRaises(ValueError):
            validate(ref, part("a", stack(link("coincident")), fixed=True))
        for invalid in [rel, dict(mode='set', target='ref', constraints=[]),
                        dict(mode='set', target='a', constraints=[link('center')]),
                        stack(*([link("center")]*13)), stack(link("angle", angle=181)),
                        stack(link("angle", angle=math.nan)), stack(link("parallel", flip=1)),
                        stack(link("center", True, 1)), stack(link("coincident", target="a")),
                        stack(link("distance", offset=math.inf))]:
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                validate(ref, part("a", invalid))

    def test_suppression_keeps_links_without_moving_part(self):
        rel = dict(stack(link("coincident")), suppressed=True)
        a = part("a", rel, (3, 8, 20))
        ref = part("ref", fixed=True)
        self.close(self.build(a, ref)["components"][0]["position"], (3, 8, 20))
        del rel["suppressed"]
        self.close(self.build(a, ref)["components"][0]["position"], (3, 8, 4))

    def test_guard_checks_the_constrained_slide(self):
        a = part("a", stack(link("coincident")), (40, 0, -20))
        ref = part("ref", fixed=True)
        data = validate(a, ref)
        data.update(collisionGuard=True, motionStart={"a": dict(position=[-40, 0, 4], rotation=[0, 0, 0])})
        doc, _, mesh = assembly.build(data, cad.build)
        App.closeDocument(doc.Name)
        self.close(mesh["components"][0]["position"], (40, 0, 4))
        data["components"].append(part("obstacle", fixed=True, position=(0, 0, 4)))
        with self.assertRaisesRegex(ValueError, "obstacle"):
            assembly.build(data, cad.build)


if __name__ == "__main__":
    unittest.main()
