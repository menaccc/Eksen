"""Isolated surfaces, native offsets, clipping, conversion and exports."""
import json
import math
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import App
import Part
import parts
import surfacing


PI = math.pi
RECT = dict(type="rect", w=38, h=24)
CIRCLE = dict(type="circle", r=6)
LINE = dict(type="line", w=42)
PATH = [[0, 0, 0], [0, 0, 25], [30, 0, 25]]
BOX = dict(stock=dict(type="rect", w=50, h=36, t=12, r=0),
           features=[dict(type="hole", x=0, y=0, id="h", d=10)])


class TestSurfacing(unittest.TestCase):
    def setUp(self):
        self.existing = set(App.listDocuments())

    def tearDown(self):
        extra = set(App.listDocuments())-self.existing
        for name in extra:
            App.closeDocument(name)
        self.assertFalse(extra)

    def preview(self, kind, model=None, **opts):
        spec = dict(kind=kind, **opts)
        result = surfacing.run(dict(spec=spec, model=model))
        json.dumps(result, allow_nan=False)
        self.assertGreater(result["area"], 0)
        self.assertGreater(len(result["mesh"]["faces"]), 0)
        self.assertGreater(result["faces"], 0)
        if result["solid"]:
            doc, obj = parts.build(parts.validate(result["model"]))
            try:
                self.assertTrue(obj.Shape.isValid())
                self.assertAlmostEqual(obj.Shape.Volume, result["volume"], delta=max(.001, result["volume"]*1e-5))
                self.assertIsNone(parts.cam_model(result["model"]))
            finally:
                App.closeDocument(doc.Name)
        else:
            self.assertIsNone(result["model"])
            self.assertEqual(result["volume"], 0.)
        return result

    def test_plane_thickness_and_cutback(self):
        plane = self.preview("plane", profile=RECT)
        self.assertAlmostEqual(plane["area"], 38*24)
        for keep, width in (("negative", 22), ("positive", 16)):
            trim = dict(axis="x", value=3, keep=keep)
            body = self.preview("plane", profile=RECT, trim=trim, result="thicken", thickness=-2)
            self.assertAlmostEqual(body["volume"], 2*width*24)
        disk = self.preview("plane", profile=dict(type="ellipse", rx=12, ry=6), offset=3)
        self.assertAlmostEqual(disk["area"], 12*6*PI)
        self.assertAlmostEqual(disk["mesh"]["bounds"][0][2], 3)

    def test_selected_face_hole_removal_and_middle(self):
        doc, obj = parts.build(parts.validate(BOX))
        try:
            ps = parts.mesh(obj)["planes"]
            top = next(p["id"] for p in ps if p["normal"][2] > .99)
            bottom = next(p["id"] for p in ps if p["normal"][2] < -.99)
        finally:
            App.closeDocument(doc.Name)
        copy = self.preview("face", model=BOX, face=top)
        self.assertAlmostEqual(copy["area"], 50*36-25*PI)
        offset = self.preview("offset", model=BOX, face=top, removeHoles=True, offset=7)
        self.assertAlmostEqual(offset["area"], 50*36)
        self.assertAlmostEqual(offset["mesh"]["bounds"][1][2], 7)
        mid = self.preview("mid", model=BOX, face=top, otherFace=bottom)
        self.assertAlmostEqual(mid["mesh"]["bounds"][0][2], -6)
        thick = self.preview("face", model=BOX, face=top, result="thicken", thickness=2.5)
        self.assertAlmostEqual(thick["volume"], 2.5*(50*36-25*PI))

    def test_extrude_and_revolve(self):
        wall = self.preview("extrude", profile=CIRCLE, length=15)
        self.assertAlmostEqual(wall["area"], 2*PI*6*15)
        cap = self.preview("extrude", profile=CIRCLE, length=-15, result="solid")
        self.assertAlmostEqual(cap["volume"], PI*36*15)
        trim = dict(axis="z", value=5, keep="positive")
        short = self.preview("extrude", profile=CIRCLE, length=15, trim=trim)
        self.assertAlmostEqual(short["area"], 2*PI*6*10)
        arc = self.preview("revolve", profile=dict(LINE, x=12, angle=90), angle=180)
        self.assertAlmostEqual(arc["area"], 12*PI*42, 4)
        torus = self.preview("revolve", profile=dict(CIRCLE, x=20), result="solid")
        self.assertAlmostEqual(torus["volume"], 40*PI*36*PI, 4)

    def test_sweep_hollow_and_closed(self):
        skin = self.preview("sweep", profile=CIRCLE, path=PATH)
        self.assertAlmostEqual(skin["area"], 2*PI*6*55, 4)
        thick = self.preview("sweep", profile=CIRCLE, path=PATH, result="thicken", thickness=1)
        self.assertAlmostEqual(thick["volume"], PI*(49-36)*55, 4)
        solid = self.preview("sweep", profile=CIRCLE, path=PATH, result="solid")
        self.assertAlmostEqual(solid["volume"], PI*36*55, 4)

    def test_loft_ruled_and_filled(self):
        settings = dict(profile=CIRCLE, top=dict(CIRCLE, r=10), length=30)
        cone = self.preview("loft", **settings)
        self.assertAlmostEqual(cone["area"], PI*16*math.hypot(30, 4), 3)
        volume = self.preview("loft", result="solid", **settings)
        self.assertAlmostEqual(volume["volume"], PI*10*(36+60+100), 3)
        self.preview("loft", middle=dict(CIRCLE, x=4, r=8), **settings)
        self.preview("ruled", profile=LINE, top=dict(LINE, angle=40), length=25)
        patch = self.preview("fill", path=[[0, 0, 0], [15, 0, 5], [15, 15, 0], [0, 15, 5]])
        self.assertGreater(patch["area"], 225)

    def test_exact_export_roundtrip(self):
        with tempfile.TemporaryDirectory() as folder:
            for fmt in ("step", "iges", "brep"):
                with self.subTest(fmt=fmt):
                    raw = surfacing.run(dict(spec=dict(kind="plane", profile=RECT), fmt=fmt))
                    self.assertIsInstance(raw, bytes)
                    file = Path(folder)/("Surface."+fmt)
                    file.write_bytes(raw)
                    result = Part.read(str(file))
                    self.assertFalse(result.isNull())
                    self.assertAlmostEqual(result.Area, 38*24, 3)
                    self.assertEqual(len(result.Solids), 0)

    def test_invalid_requests(self):
        for spec in [dict(kind="face", face=5000), dict(kind="plane", profile=LINE),
                     dict(kind="sweep", profile=CIRCLE, path=[[1, 2, 3]]),
                     dict(kind="revolve", profile=RECT),
                     dict(kind="plane", profile=RECT, result="solid"),
                     dict(kind="plane", profile=RECT, result="thicken", thickness=0),
                     dict(kind="plane", profile=RECT, trim=dict(axis="x", value=-150)),
                     dict(kind="loft", profile=CIRCLE, top=LINE),
                     dict(kind="fill", path=[[0, 0, 0], [2, 1, 8]])]:
            with self.subTest(spec=spec), self.assertRaises(ValueError):
                surfacing.run(dict(spec=spec, model=BOX))


if __name__ == "__main__":
    unittest.main()
