"""Regression tests for independently regenerated, ordered CAM drafts."""
import copy
import csv
import io
import json
from pathlib import Path
import sys
import unittest
from unittest.mock import patch
import zipfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server
import cam
import jobs


def setup(op, **changes):
    c = dict(op=op, tool=6, safe=5, stepdown=2, stepover=40, rpm=10000, plunge=150,
             feed=600, allowance=0, target="matched" if op == "drill" else "all")
    return {**c, **changes}


class JobPlan(unittest.TestCase):
    def setUp(self):
        model = dict(stock=dict(type="rect", w=100, h=54, t=8, r=3), features=[
            dict(type="pocket", id="p", w=24, h=22, depth=3, r=4, x=-22, y=0),
            dict(type="hole", id="=1+2", d=6, x=8, y=0, through=True),
            dict(type="hole", id="h2", d=4, x=27, y=0, through=True)])
        self.model = server.parts.validate(model)
        self.rows = [setup("pocket"), setup("drill"), setup("drill", tool=4), setup("profile")]
        self.request = dict(model=self.model, jobs=dict(geometry=copy.deepcopy(self.model), rows=self.rows))

    def call(self, action, **extra):
        payload = server.compute("jobs", dict(self.request, action=action, **extra))
        return payload if action == "zip" else json.loads(payload)

    def test_check_and_preview_match_engine(self):
        original = copy.deepcopy(self.request)
        report = self.call("check")
        self.assertEqual(len(report["rows"]), 4)
        seconds = 0
        for idx, config in enumerate(self.rows):
            preview = self.call("preview", index=idx)
            compare = cam.generate(self.model, config)
            self.assertEqual(preview["preview"], compare)
            self.assertAlmostEqual(report["rows"][idx]["length"], compare["length"])
            seconds += compare["seconds"]
        self.assertAlmostEqual(seconds, report["seconds"])
        self.assertFalse(report["warnings"])
        self.assertEqual(self.request, original)
        self.rows.reverse()
        self.assertTrue(self.call("check")["warnings"])
        self.assertIn("OUTSIDE PROFILE", self.call("preview", index=0)["preview"]["gcode"])

    def test_ordered_archive_and_csv(self):
        self.rows[1].update(target="=1+2", gcode="UNTRUSTED", moves=[["bad"]])
        blob = self.call("zip")
        self.assertEqual(blob, self.call("zip"))
        with zipfile.ZipFile(io.BytesIO(blob)) as files:
            self.assertIsNone(files.testzip())
            names = files.namelist()
            self.assertEqual(names, ["01_CEP_TASLAK.nc", "02_DELME_TASLAK.nc", "03_DELME_TASLAK.nc",
                                     "04_DIS_KONTUR_TASLAK.nc", "OKU.txt", "KURULUM.csv"])
            content = files.read("KURULUM.csv").decode("utf-8-sig")
            self.assertNotIn("=1+2", content)
            table = list(csv.reader(io.StringIO(content), delimiter=";"))
            self.assertEqual(len(table), 5)
            self.assertEqual([r[1] for r in table[1:]], names[:4])
            self.assertEqual([r[3] for r in table[2:4]], ["Delik 1", "Delik 2"])
            self.assertIn("G54", files.read("OKU.txt").decode())
            for idx, filename in enumerate(names[:4]):
                text = files.read(filename).decode("ascii")
                self.assertIn("NOT MACHINE READY", text)
                self.assertNotIn("UNTRUSTED", text)
                self.assertEqual(text.splitlines()[2:],
                                 cam.generate(self.model, self.rows[idx])["gcode"].splitlines()[1:])
                self.assertTrue(text.endswith("M5\nM30\n%\n"))

    def test_geometry_changes_block_all_actions(self):
        for key, value in [("x", 13), ("id", "renamed"), ("d", 5)]:
            for action in ("check", "zip", "preview"):
                with self.subTest(key=key, action=action), self.assertRaisesRegex(ValueError, "geometrisi"):
                    with patch.dict(self.model["features"][1], {key: value}):
                        self.call(action, index=0)
        with patch.dict(self.model["stock"], t=10), self.assertRaisesRegex(ValueError, "geometrisi"):
            self.call("zip")
        self.request["model"]["finishing"] = [dict(type="fillet", edges=[1], value=1)]
        with self.assertRaisesRegex(ValueError, "plaka"):
            self.call("zip")

    def test_invalid_rows_fail_whole_archive(self):
        for row in (None, {}, setup("bad"), setup("pocket", target="gone"), setup("pocket", tool=12),
                    setup("drill", tool=8), setup("drill", target="h2"), setup("drill", allowance=1),
                    setup("profile", target="h2"), setup("profile", safe=0), setup("profile", rpm=0),
                    setup("drill", stepdown=False)):
            self.rows[2] = row
            with self.subTest(row=row), self.assertRaisesRegex(ValueError, "3. işlem"):
                self.call("zip")
        self.rows[2] = setup("profile")
        del self.rows[2]["safe"]
        with self.assertRaisesRegex(ValueError, "doldurun"):
            self.call("zip")

    def test_plan_bounds(self):
        for index in [True, 1.5, None, -1, len(self.rows)]:
            with self.assertRaises(ValueError):
                self.call("preview", index=index)
        with patch.object(jobs, "MAX_MOVES", 1), self.assertRaisesRegex(ValueError, "hareketi"):
            self.call("zip")
        for rows in ([], None, [self.rows[0]]*25):
            with patch.dict(self.request["jobs"], rows=rows), self.assertRaises(ValueError):
                self.call("check")
        with self.assertRaises(ValueError):
            self.call("send-machine")

    def test_compatible_sketch_and_disc(self):
        for model in [dict(base=dict(kind="extrude", length=8,
                                     profile=dict(type="circle", x=0, y=0, r=25))),
                      dict(stock=dict(type="disc", w=50, t=8))]:
            self.request["model"] = model
            source = server.compute("mesh", dict(model=model), True)["mesh"]["camModel"]
            self.request["jobs"] = dict(geometry=source, rows=[setup("profile")])
            self.assertEqual(self.call("check")["rows"][0]["passes"], 4)
            self.assertTrue(self.call("zip").startswith(b"PK"))


if __name__ == "__main__":
    unittest.main()
