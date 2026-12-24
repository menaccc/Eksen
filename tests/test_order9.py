"""ARI-015: one native history for stock cuts, sketches and finishes."""
from copy import deepcopy
import json
import math
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import App
import cad
import parts
import treeops


STOCK = dict(type="rect", w=60, h=40, t=10, r=0)
VOLUME = 60*40*10


def hole(key="h", x=0, **options):
    return dict(id=key, type="hole", x=x, y=0, d=4, through=True, **options)


def pocket(key="p", x=0, **options):
    return dict(id=key, type="pocket", x=x, y=0, w=8, h=4, r=1, depth=3,
                through=False, **options)


def sketch(mode="add", x=0, y=0, radius=8, **options):
    return {"kind": "extrude", "mode": mode, "length": -5 if mode == "add" else 10,
            "profile": dict(type="circle", r=radius, x=x, y=y), **options}


def stock(features, operations=(), finishes=()):
    return dict(stock=STOCK, features=features, operations=list(operations), finishing=list(finishes))


class TestOrder9(unittest.TestCase):
    def setUp(self):
        self.existing = set(App.listDocuments())

    def tearDown(self):
        for name in set(App.listDocuments())-self.existing:
            App.closeDocument(name)

    def build(self, raw):
        original = deepcopy(raw)
        model = parts.validate(raw)
        self.assertEqual(raw, original)
        self.assertEqual(model, parts.validate(json.loads(json.dumps(model))))
        doc, obj = parts.build(model)
        self.assertTrue(obj.Shape.isValid())
        self.assertEqual(len(obj.Shape.Solids), 1)
        self.assertEqual([o.Name for o in doc.Objects if hasattr(o, "Shape") and o.Visibility], [obj.Name])
        self.assertFalse(any("Invalid" in o.State for o in doc.Objects))
        return doc, obj

    def test_legacy_and_appended_position(self):
        legacy = stock([hole("h1", -10), hole("h2", 10)])
        self.assertNotIn("after9", parts.validate(legacy)["features"][0])
        _, old = self.build(legacy)
        self.assertEqual(old.Tool.TypeId, "Part::Compound")
        self.assertAlmostEqual(old.Shape.Volume, VOLUME-80*math.pi, 5)
        raw = stock([hole("h1", -14, after9=0), hole("h2", 0, after9=1),
                     pocket("p1", 16)], [sketch()])
        clean = parts.validate(raw)
        self.assertEqual([f["after9"] for f in clean["features"]], [0, 1, 1])
        self.assertNotIn("after9", raw["features"][-1])
        doc, final = self.build(raw)
        self.assertEqual(final.Name, "StockCut003")
        self.assertEqual(final.Base.Name, "StockCut002")
        self.assertAlmostEqual(doc.Dimensions.Feat003Depth.Value, 3)
        self.assertAlmostEqual(doc.Dimensions.Feat002Diameter.Value, 4)

    def test_bad_positions_are_rejected(self):
        for value in (-1, 2, 1., 0.5, True, None, "1", [], {}):
            with self.subTest(value=value), self.assertRaisesRegex(ValueError, "işlem sırası"):
                parts.validate(stock([hole(after9=value)], [sketch()]))
        for rows in ([hole("a", -10, after9=1), hole("b", 10, after9=0)],
                     [hole("a", -10, after9=1), hole("b", 0), hole("c", 10, after9=1)]):
            with self.assertRaisesRegex(ValueError, "işlem sırası"):
                parts.validate(stock(rows, [sketch()]))
        with self.assertRaises(ValueError):
            parts.validate(stock([hole(after9=1)]))

    def test_cut_before_and_after_boss(self):
        _, early = self.build(stock([hole()], [sketch()]))
        _, late = self.build(stock([hole(after9=1)], [sketch()]))
        self.assertEqual(early.TypeId, "Part::Fuse")
        self.assertEqual(late.TypeId, "Part::Cut")
        self.assertEqual(late.Base.TypeId, "Part::Fuse")
        self.assertAlmostEqual(early.Shape.Volume-late.Shape.Volume, 20*math.pi, 5)
        self.assertTrue(early.Shape.isInside(App.Vector(0, 0, 3), 1e-7, False))
        self.assertFalse(late.Shape.isInside(App.Vector(0, 0, 3), 1e-7, False))
        self.assertIsNone(parts.cam_model(parts.validate(stock([hole(after9=1)], [sketch()]))))

    def test_stock_datum_and_extended_bottom(self):
        _, blind = self.build(stock([pocket(after9=1)], [sketch()]))
        area = 8*4-(4-math.pi)
        self.assertAlmostEqual(blind.Shape.Volume, VOLUME+5*64*math.pi-8*area, 5)
        self.assertTrue(blind.Shape.isInside(App.Vector(0, 0, -4), 1e-7, False))
        self.assertFalse(blind.Shape.isInside(App.Vector(0, 0, -2), 1e-7, False))
        _, deep = self.build(stock([hole(after9=1)], [sketch(z=-10, length=7)]))
        self.assertAlmostEqual(deep.Shape.Volume, VOLUME+7*64*math.pi-17*4*math.pi, 5)
        self.assertFalse(deep.Shape.isInside(App.Vector(0, 0, -16), 1e-7, False))

    def test_mixed_order_and_edge_references(self):
        _, plain = self.build(stock([]))
        mesh = parts.mesh(plain)
        def corner(x, y, kind):
            i = next(i for i, edge in enumerate(mesh["edges"]) if
                     all(abs(p[0]-x)+abs(p[1]-y) < 1e-6 for p in edge))
            return dict(type=kind, edges=[mesh["edgeIds"][i]], keys=[mesh["edgeKeys"][i]], value=1)
        edges = [corner(-30, -20, "fillet"), corner(30, 20, "chamfer")]
        rows = [hole("start", -20), pocket("middle", 15, after9=1), hole("last", 0, after9=2)]
        model = stock(rows, [sketch(finishCount=1)], edges)
        self.assertIsNone(parts.cam_model(parts.validate(model)))
        _, tip = self.build(model)
        self.assertEqual(tip.TypeId, "Part::Chamfer")
        self.assertEqual(tip.Base.Name, "StockCut003")
        self.assertEqual(tip.Base.Base.TypeId, "Part::Fuse")
        self.assertEqual(tip.Base.Base.Base.Name, "StockCut002")
        self.assertEqual(tip.Base.Base.Base.Base.TypeId, "Part::Fillet")
        self.assertEqual(tip.Base.Base.Base.Base.Base.TypeId, "Part::Cut")

    def test_suppression_remaps_both_counters(self):
        off = dict(off=True)
        cuts = [hole(str(i), -25+10*i, after9=i) for i in range(6)]
        cuts[2]["node"] = off
        ops = [sketch("cut", -10, 10, 2, finishCount=0, node=off),
               sketch("cut", 0, 10, 2, finishCount=2),
               sketch("cut", 10, 10, 2, finishCount=2)]
        edges = [dict(type="chamfer", edges=[1], value=1),
                 dict(type="fillet", edges=[3], value=1, node=off)]
        full = parts.validate(stock(cuts, ops, edges))
        original = deepcopy(full)
        compiled = treeops.active(full)
        self.assertEqual(full, original)
        self.assertEqual([f["id"] for f in compiled["features"]], ["0", "1", "3", "4", "5"])
        self.assertEqual([f["after9"] for f in compiled["features"]], [0, 0, 1, 2, 3])
        self.assertEqual([s["finishCount"] for s in compiled["operations"]], [1, 1])
        self.assertEqual(treeops.active(compiled), compiled)
        self.assertEqual([k for k, _, _ in treeops.ordered(compiled)],
                         ["features", "features", "finishing", "features",
                          "operations", "features", "operations", "features"])
        full["finishing"][0]["node"] = off
        _, obj = self.build(full)
        self.assertAlmostEqual(obj.Shape.Volume, VOLUME-7*40*math.pi, 5)
        self.assertEqual([f["id"] for f in parts.cam_model(full)["features"]],
                         ["0", "1", "3", "@bore0", "4", "@bore1", "5"])

    def test_suppression_changes_shape_and_cam(self):
        raw = stock([hole(after9=1)], [sketch(node={"off": True})])
        clean = parts.validate(raw)
        active = treeops.active(clean)
        self.assertEqual(active["features"][0]["after9"], 0)
        self.assertNotIn("operations", active)
        _, obj = self.build(raw)
        self.assertAlmostEqual(obj.Shape.Volume, VOLUME-40*math.pi, 5)
        cam = parts.cam_model(clean)
        self.assertEqual([f["id"] for f in cam["features"]], ["h"])
        self.assertNotIn("after9", cam["features"][0])
        raw["features"][0]["node"] = dict(off=True)
        _, body = self.build(raw)
        self.assertAlmostEqual(body.Shape.Volume, VOLUME, 5)

    def test_empty_cut_cannot_hide_inside_batch(self):
        for cutter in (hole(after9=1), pocket(after9=1)):
            raw = stock([hole("ok", -20, after9=1), cutter], [sketch("cut")])
            with self.subTest(kind=cutter["type"]), self.assertRaisesRegex(ValueError, "malzeme çıkarmıyor"):
                parts.build(parts.validate(raw))
            self.assertEqual(set(App.listDocuments()), self.existing)

    def test_fcstd_reopen_and_native_recompute(self):
        doc, obj = self.build(stock([hole(after9=1)], [sketch()]))
        name = obj.Name
        with tempfile.TemporaryDirectory() as directory:
            path = str(Path(directory)/"Mixed.FCStd")
            cad.export(doc, obj, "fcstd", path)
            App.closeDocument(doc.Name)
            saved = App.openDocument(path)
            result = saved.getObject(name)
            saved.Extrude.LengthFwd = 15
            saved.Dimensions.Feat001Diameter = 6
            saved.Dimensions.StockThickness = 12
            saved.recompute()
            self.assertFalse(any("Invalid" in o.State for o in saved.Objects))
            self.assertAlmostEqual(result.Shape.Volume, 60*40*12+64*math.pi*15-9*math.pi*27, 4)
            self.assertGreater(result.Tool.Shape.BoundBox.ZMax, 15)
            self.assertLess(result.Tool.Shape.BoundBox.ZMin, -12)
            self.assertEqual([o.Name for o in saved.Objects if hasattr(o, "Shape") and o.Visibility], [name])
            App.closeDocument(saved.Name)


if __name__ == "__main__":
    unittest.main()
