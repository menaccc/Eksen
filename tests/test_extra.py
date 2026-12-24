"""Native solid operations, tested against FreeCAD without a GUI."""
import math
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import App, cad
import finishes


class TestExtra(unittest.TestCase):
    def setUp(self):
        self.doc = App.newDocument()
        self.box = self.doc.addObject("Part::Box", "Block")
        self.box.Length, self.box.Width, self.box.Height = 80, 50, 20
        self.doc.recompute()
        name = self.doc.Name
        self.addCleanup(lambda: name in App.listDocuments() and App.closeDocument(name))

    def run_steps(self, *steps):
        original = list(steps)
        clean = finishes.validate(original)
        self.assertEqual(clean, finishes.validate(clean))
        obj = finishes.make(self.doc, self.box, clean)
        self.assertTrue(obj.Shape.isValid())
        self.assertEqual(len(obj.Shape.Solids), 1)
        self.assertTrue(obj.Visibility)
        self.assertFalse(self.box.Visibility)
        return obj

    def reject(self, *steps):
        names = [o.Name for o in self.doc.Objects]
        with self.assertRaises(ValueError):
            finishes.make(self.doc, self.box, list(steps))
        self.assertEqual([o.Name for o in self.doc.Objects], names)
        self.assertTrue(self.box.Visibility)

    def test_shell(self):
        obj = self.run_steps(dict(type="shell", face=6, normal=[0, 0, 1], value=2))
        self.assertEqual(obj.TypeId, "Part::Thickness")
        self.assertEqual(obj.Faces[1], ["Face6"])
        self.assertAlmostEqual(obj.Shape.Volume, 80*50*20-76*46*18)
        obj.Value = -1
        self.doc.recompute()
        self.assertAlmostEqual(obj.Shape.Volume, 80*50*20-78*48*19)

    def test_shell_reject(self):
        for face in (0, True, None, 7, "1"):
            self.reject(dict(type="shell", face=face, value=1))
        for normal in ([0, 1], [0, True, 0], [0, 1, 0], [math.nan, 0, 1]):
            self.reject(dict(type="shell", face=6, normal=normal, value=2))
        self.reject(dict(type="shell", face=6, value=999))
        cylinder = self.doc.addObject("Part::Cylinder", "Cylinder")
        self.doc.recompute()
        with self.assertRaisesRegex(ValueError, "düz"):
            finishes.make(self.doc, cylinder, [dict(type="shell", value=1, face=1)])

    def test_draft(self):
        step = dict(type="draft", face=2, normal=[1, 0, 0], neutral=5,
                    neutralNormal=[0, 0, -1], value=5)
        obj = self.run_steps(step)
        self.assertEqual(obj.TypeId, "PartDesign::Draft")
        wedge = 50*20**2*math.tan(math.radians(5))/2
        self.assertAlmostEqual(obj.Shape.Volume, 80000-wedge)
        obj.Reversed = True
        self.doc.recompute()
        self.assertAlmostEqual(obj.Shape.Volume, 80000+wedge)

    def test_reject_draft(self):
        for face in (1, 2, 7, None):
            self.reject(dict(type="draft", face=2, neutral=face, value=3))
        for angle in (0, -90, 90, math.inf, math.nan):
            self.reject(dict(type="draft", face=2, neutral=5, value=angle))

    def test_draft_keeps_neutral_face_on_placed_body(self):
        self.box.Placement = App.Placement(App.Vector(-40, -25, -20),
                                           App.Rotation(App.Vector(1, 2, 3), 25))
        self.doc.recompute()
        obj = self.run_steps(dict(type="draft", face=2, neutral=5, value=5))
        expected = 80000-50*20**2*math.tan(math.radians(5))/2
        self.assertAlmostEqual(obj.Shape.Volume, expected)
        self.box.Placement = App.Placement(App.Vector(-20, 5, -30), App.Rotation())
        self.doc.recompute()
        self.assertAlmostEqual(obj.Shape.Volume, expected)

    def test_uniform_scale(self):
        self.box.Placement = App.Placement(App.Vector(-40, -25, -20),
                                           App.Rotation(App.Vector(0, 0, 1), 45))
        self.doc.recompute()
        obj = self.run_steps(dict(type="scale", value=1.5))
        self.assertEqual(obj.TypeId, "Part::Scale")
        for n in (1.5, .25):
            obj.UniformScale = n
            self.doc.recompute()
            self.assertAlmostEqual(obj.Shape.Volume, 80000*n**3)
            self.assertLess((obj.Shape.CenterOfMass-self.box.Shape.CenterOfMass*n).Length, 1e-6)

    def test_reject_scale(self):
        for value in (0, True, 1, -1, .0001, math.nan, math.inf):
            self.reject(dict(type="scale", value=value))

    def test_mirror_distance(self):
        obj = self.run_steps(dict(type="mirror", plane="XZ", value=10))
        self.assertEqual(obj.TypeId, "Part::Mirroring")
        self.assertAlmostEqual(obj.Shape.BoundBox.YMin, -30)
        self.assertAlmostEqual(obj.Shape.BoundBox.YMax, 20)
        self.assertAlmostEqual(obj.Shape.Volume, self.box.Shape.Volume)

    def test_mirror_face_and_fuse(self):
        obj = self.run_steps(dict(type="mirror", plane="face", face=2, merge=True))
        self.assertEqual(obj.TypeId, "Part::Fuse")
        self.assertEqual(obj.Tool.MirrorPlane[1], ["Face2"])
        self.assertAlmostEqual(obj.Shape.BoundBox.XLength, 160)
        self.assertAlmostEqual(obj.Shape.Volume, 160000)

    def test_bad_mirror(self):
        self.reject(dict(type="mirror", plane="YZ", value=-10, merge=True))
        self.reject(dict(type="mirror", plane="face", face=88))
        self.reject(dict(type="mirror", plane="ZY"))
        self.reject(dict(type="mirror", value=math.nan))

    def test_face_move_both_directions(self):
        obj = self.run_steps(dict(type="moveface", face=1, value=5))
        self.assertEqual(obj.Tool.Base.TypeId, "PartDesign::SubShapeBinder")
        self.assertAlmostEqual(obj.Shape.BoundBox.XMin, -5)
        obj.Tool.LengthFwd = 10
        self.doc.recompute()
        self.assertAlmostEqual(obj.Shape.Volume, 90000)
        upper = next(i for i, f in enumerate(obj.Shape.Faces, 1) if f.normalAt(0, 0).z > .999)
        cut = finishes.make(self.doc, obj, [dict(type="moveface", face=upper, value=-6)])
        self.assertAlmostEqual(cut.Shape.Volume, 90*50*14)

    def test_face_move_hole(self):
        core = self.doc.addObject("Part::Cylinder", "Core")
        core.Radius, core.Height = 5, 20
        core.Placement = App.Placement(App.Vector(40, 25, 0), App.Rotation())
        body = self.doc.addObject("Part::Cut", "WithHole")
        body.Base, body.Tool = self.box, core
        self.doc.recompute()
        upper = next(i for i, f in enumerate(body.Shape.Faces, 1) if f.normalAt(0, 0).z > .999)
        obj = finishes.make(self.doc, body, [dict(type="moveface", face=upper, value=4)])
        self.assertAlmostEqual(obj.Shape.Volume, (80*50-25*math.pi)*24)

    def test_face_move_rollback(self):
        self.reject(dict(type="moveface", face=6, value=0))
        self.reject(dict(type="moveface", face=6, value=-30))

    def test_offset(self):
        obj = self.run_steps(dict(type="offset", value=2))
        self.assertEqual(obj.TypeId, "Part::Offset")
        self.assertAlmostEqual(obj.Shape.Volume, 84*54*24)
        obj.Value = -2
        self.doc.recompute()
        self.assertAlmostEqual(obj.Shape.Volume, 76*46*16)

    def test_reject_offset(self):
        for value in (0, math.nan, True, -100):
            self.reject(dict(type="offset", value=value))

    def test_native_history_round_trip(self):
        steps = [
            dict(type="shell", face=6, value=1.5),
            dict(type="draft", face=2, neutral=5, value=4),
            dict(type="mirror", plane="face", face=6, merge=True),
            dict(type="scale", value=.875),
            dict(type="moveface", face=4, value=-3),
            dict(type="offset", value=2),
        ]
        # Independent branches let each operation use the same face numbering.
        refs = []
        for step in steps:
            obj = self.run_steps(step)
            refs.append((obj.Name, obj.TypeId, obj.Shape.Volume))
        with tempfile.TemporaryDirectory() as tmp:
            path = str(Path(tmp) / "finishing.FCStd")
            cad.export(self.doc, obj, "fcstd", path)
            App.closeDocument(self.doc.Name)
            reopened = App.openDocument(path)
            try:
                reopened.Block.touch()
                reopened.recompute()
                for name, type_id, volume in refs:
                    saved = reopened.getObject(name)
                    self.assertEqual(saved.TypeId, type_id)
                    self.assertNotIn("Invalid", saved.State)
                    self.assertTrue(saved.Shape.isValid())
                    self.assertAlmostEqual(saved.Shape.Volume, volume)
            finally:
                App.closeDocument(reopened.Name)

    def test_mixed_operations_rollback(self):
        self.reject(dict(type="scale", value=1.2),
                    dict(type="moveface", face=6, value=3),
                    dict(type="chamfer", value=1, edges=[123456]))
