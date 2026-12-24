"""Native sheet geometry and flat-pattern checks under FreeCAD's Python."""
import math
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server
from server import App
import Part
import sheet


def section(kind="U", **kwargs):
    return dict(dict(type=kind, w=100, h=40, length=150, t=2, r=3, k=.4), **kwargs)


class SheetTests(unittest.TestCase):
    def test_invalid(self):
        for invalid in (None, {}, section("V"), section(w=10), section(h=5),
                        section("L", w=5), section(r=0), section(k=1.01),
                        section(k=-.01), section(length=False), section(t=float("nan")),
                        section(w=math.inf), section(k=None)):
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                sheet.validate(invalid)
        self.assertEqual(sheet.validate(section(k=0)), section(k=0))
        self.assertEqual(sheet.validate(section(k=1)), section(k=1))

    def test_flat(self):
        for kind, count in [("L", 1), ("U", 2)]:
            s = section(kind)
            width, ba, centers = sheet.flat(s)
            self.assertAlmostEqual(ba, 1.9*math.pi)
            self.assertAlmostEqual(width, 100+count*(40-10+ba))
            self.assertEqual(len(centers), count)
            self.assertAlmostEqual(centers[0], 35+ba/2)
            if count == 2:
                self.assertAlmostEqual(centers[1], width-centers[0])
            self.assertAlmostEqual(sheet.flat(section(kind, k=1))[0] -
                                   sheet.flat(section(kind, k=0))[0], count*math.pi)

    def test_bent_geometry(self):
        for kind, count in [("L", 1), ("U", 2)]:
            s = section(kind)
            doc, obj = sheet.build(s)
            try:
                shape = obj.Shape
                self.assertEqual(len(shape.Solids), 1)
                self.assertTrue(shape.isValid())
                box = shape.optimalBoundingBox(False, False)
                self.assertAlmostEqual(box.XLength, s["w"])
                self.assertAlmostEqual(box.YLength, s["length"])
                self.assertAlmostEqual(box.ZLength, s["h"])
                self.assertAlmostEqual(box.ZMax, 0.)
                radii = sorted(round(f.Surface.Radius, 6) for f in shape.Faces
                               if isinstance(f.Surface, Part.Cylinder))
                self.assertEqual(radii, sorted([3, 5]*count))
                # Section area comes from rectangular webs and quarter annuli.
                area = 2*(100-5*count+35*count)+count*(5**2-3**2)*math.pi/4
                self.assertAlmostEqual(shape.Volume, 150*area, places=5)
                self.assertAlmostEqual(obj.DevelopedWidth.Value, sheet.flat(s)[0])
                self.assertEqual(obj.Base.TypeId, "Sketcher::SketchObject")
            finally:
                App.closeDocument(doc.Name)

    def test_export_edit_and_cut(self):
        s = section()
        model = dict(sheet=s)
        data = server.compute("mesh", dict(model=model), True)
        self.assertIsNone(data["mesh"]["camModel"])
        self.assertGreater(len(data["mesh"]["planes"]), 4)
        model["operations"] = [dict(kind="extrude", mode="cut", end="through", length=1,
                                    profile=dict(type="circle", x=0, y=0, r=5))]
        drilled = server.compute("mesh", dict(model=model), True)
        self.assertAlmostEqual(data["mesh"]["volume"]-drilled["mesh"]["volume"],
                               math.pi*5**2*s["t"], places=5)
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder)/"sheet.FCStd"
            path.write_bytes(server.compute("export", dict(model=model, fmt="fcstd")))
            doc = App.openDocument(str(path))
            try:
                obj = doc.getObject("SheetMetal")
                obj.Base.touch()
                doc.recompute()
                self.assertEqual(obj.TypeId, "Part::Extrusion")
                self.assertTrue(obj.Shape.isValid())
                self.assertEqual(obj.KFactor, s["k"])
                self.assertAlmostEqual(obj.Shape.Volume, data["mesh"]["volume"], places=5)
            finally:
                App.closeDocument(doc.Name)


if __name__ == "__main__":
    unittest.main()
