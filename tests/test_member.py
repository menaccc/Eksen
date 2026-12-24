"""Cross-section and native member tests, run with the Eksen FreeCAD runtime."""
import json
import math
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import App, cad, compute
import member


def profile(kind="rectTube", **values):
    raw = dict(type=kind, w=40, h=30, d=40, t=3, start=[0, 0, 0], end=[120, 0, 0])
    raw.update(values)
    return raw


class MemberTests(unittest.TestCase):
    def create(self, raw):
        spec = member.validate(raw)
        self.assertEqual(spec, member.validate(spec))
        doc, obj = member.build(spec)
        name = doc.Name
        self.addCleanup(lambda: name in App.listDocuments() and App.closeDocument(name))
        self.assertTrue(obj.Shape.isValid())
        self.assertEqual(len(obj.Shape.Solids), 1)
        self.assertTrue(obj.Base.FullyConstrained)
        self.assertEqual(obj.TypeId, "Part::Extrusion")
        self.assertEqual(obj.Base.TypeId, "Sketcher::SketchObject")
        return doc, obj

    def test_section_areas(self):
        for kind, area in (("rect", 1200), ("rectTube", 1200-34*24),
                           ("round", math.pi*400), ("roundTube", math.pi*(400-289)),
                           ("L", 3*(40+30-3)), ("U", 3*(40+2*(30-3)))):
            with self.subTest(kind=kind):
                doc, obj = self.create(profile(kind))
                self.assertAlmostEqual(obj.Shape.Volume, 120*area, places=4)
                doc.MemberDimensions.CutLength = 200
                doc.recompute()
                self.assertAlmostEqual(obj.Shape.Volume, 200*area, places=4)

    def test_path_3d(self):
        for end in ([15, 11, -70], [15, 11, 40], [45, 51, 20], [-65, 11, 20]):
            start = [15, 11, 20]
            doc, obj = self.create(profile("L", start=start, end=end, angle=37))
            unit = App.Vector(*end)-App.Vector(*start)
            unit.normalize()
            heights = [(v.Point-App.Vector(*start)).dot(unit) for v in obj.Shape.Vertexes]
            self.assertAlmostEqual(min(heights), 0)
            self.assertAlmostEqual(max(heights), math.dist(start, end))
            self.assertAlmostEqual(obj.Shape.Volume, 201*math.dist(start, end), places=4)

    def test_roll(self):
        _, obj = self.create(profile("rect", angle=90))
        self.assertAlmostEqual(obj.Shape.BoundBox.YLength, 30)
        self.assertAlmostEqual(obj.Shape.BoundBox.ZLength, 40)

    def test_member_drawing(self):
        for kind in ("roundTube", "rectTube", "L", "U"):
            spec = profile(kind, end=[230, 100, 55], angle=33)
            views = json.loads(compute("drawing", {"model": {"member": spec}}))
            for key in ("front", "top", "right", "iso"):
                self.assertTrue(views[key]["visible"])

    def test_native_round_trip(self):
        doc, obj = self.create(profile("rectTube"))
        with tempfile.TemporaryDirectory() as folder:
            file = str(Path(folder) / "member.FCStd")
            cad.export(doc, obj, "fcstd", file)
            App.closeDocument(doc.Name)
            saved = App.openDocument(file)
            try:
                saved.MemberDimensions.Width = 60
                saved.MemberDimensions.Height = 40
                saved.MemberDimensions.Wall = 2
                saved.MemberDimensions.CutLength = 400
                saved.recompute()
                self.assertTrue(saved.Member.Shape.isValid())
                self.assertAlmostEqual(saved.Member.Shape.Volume, 400*(60*40-56*36), places=4)
            finally:
                App.closeDocument(saved.Name)

    def test_reject_bad_dimensions(self):
        for spec in (None, {}, profile("T"), profile("U", t=20), profile("L", t=30),
                     profile("roundTube", d=8, t=4), profile("round", d=math.inf),
                     profile(h=False), profile(t=0), profile(w=math.nan), profile(angle=361),
                     profile(start=[0, 0]), profile(start=[120, 0, 0]), profile(end=[0, 0, 0])):
            with self.subTest(spec=spec), self.assertRaises(ValueError):
                member.validate(spec)
