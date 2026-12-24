"""Exercise the .cnc job response through the same FreeCAD server as the UI."""
import copy
import io
import json
import unittest
import zipfile
from unittest.mock import patch

import server
import jobs


def machine(post):
    cfg = dict(post=post, xmin=-100, xmax=100, ymin=-100, ymax=100, zmin=-60, zmax=60,
               rpm=12000, feed=1000, gap=1, holder=dict(diameter=24, stickout=45))
    if post in ("fanuc_iso", "haas_ngc", "sinumerik_iso", "heidenhain_tnc640"):
        cfg["programNumber"] = 3456
    if post == "heidenhain_tnc640":
        cfg["toolNumber"] = 1
    if post in ("haas39", "fanuc39", "siemens39", "tnc39"):
        cfg["program39"] = 3456
    if post == "iso":
        cfg["format"] = dict(program=3456, extension="tap", eol="CRLF", sequence=5)
    return cfg


class CncDrafts(unittest.TestCase):
    def setUp(self):
        self.model = server.parts.validate(dict(stock=dict(type="rect", w=110, h=70, t=8),
            features=[dict(type="hole", id="a", x=40, y=20, d=6, through=True)]))
        drill = dict(op="drill", tool=6, safe=5, stepdown=2, stepover=40, rpm=10000,
                     feed=600, plunge=125, allowance=0, target="a")
        self.plan = dict(geometry=copy.deepcopy(self.model), rows=[
            dict(drill, op="spot", skin=0.5), dict(drill, gcode="UNTRUSTED", file="../bad.cnc")])

    def request(self, cfg, action="cnc43", **kwargs):
        payload = server.compute("jobs", dict(model=self.model, jobs=self.plan, action=action,
                                              audit=cfg, **kwargs))
        return payload if action == "zip" else json.loads(payload)

    def test_all_allowed_profiles_match_each_checked_preview(self):
        for post in ("grbl", "linuxcnc", "mach3", "iso", "edingcnc", "haas_ngc", "fanuc_iso", "haas39", "fanuc39"):
            with self.subTest(post=post):
                cfg = machine(post)
                result = self.request(cfg)
                check = self.request(cfg, "check")
                self.assertEqual([r["file"] for r in result["rows"]],
                                 ["01_PUNTA_TASLAK.cnc", "02_DELME_TASLAK.cnc"])
                for i, row in enumerate(result["rows"]):
                    preview = self.request(cfg, "preview", index=i)
                    self.assertEqual(preview["rows"], check["rows"])
                    code = row.pop("gcode")
                    self.assertEqual(code.encode("ascii"), preview["preview"]["gcode"].encode("ascii"))
                    self.assertNotIn("UNTRUSTED", code)
                    self.assertNotIn("EKSEN DRAFT 0", code)
                    if post in ("iso", "fanuc_iso", "mach3", "edingcnc"):
                        self.assertTrue(code.endswith("\r\n"))
                        self.assertNotIn("\n", code.replace("\r\n", ""))
                    if post in ("iso", "fanuc_iso", "haas_ngc", "fanuc39", "haas39"):
                        self.assertEqual(code.splitlines()[1], f"O{3456+i:05d}" if post == "haas39"
                                         else f"O{3456+i:04d}")
                    row["file"] = check["rows"][i]["file"]
                self.assertEqual(result, check)

    def test_generic_unaudited_and_controller_specific_names_rejected(self):
        for post in (None, "generic", "siemens39", "sinumerik_iso", "tnc39", "heidenhain_tnc640"):
            with self.subTest(post=post), self.assertRaisesRegex(ValueError, r"\.cnc"):
                self.request(machine(post) if post else None)
        cfg = machine("iso")
        del cfg["holder"]
        with self.assertRaisesRegex(ValueError, "tutucu"):
            self.request(cfg)

    def test_no_partial_output_on_invalid_or_stale_plan(self):
        cfg = machine("fanuc_iso")
        with self.assertRaisesRegex(ValueError, "2. işlem"):
            self.request(dict(cfg, programNumber=7999))
        with patch.dict(self.plan["rows"][1], rpm=13000), self.assertRaisesRegex(ValueError, "2. işlem"):
            self.request(cfg)
        with patch.dict(self.model["stock"], t=10), self.assertRaisesRegex(ValueError, "geometrisi"):
            self.request(cfg)
        fixture = dict(xmin=18, xmax=22, ymin=18, ymax=22, z=7)
        with self.assertRaisesRegex(ValueError, "Bağlama"):
            self.request(dict(cfg, bars=[fixture]))
        with patch.object(jobs, "MAX_MOVES", 1), self.assertRaisesRegex(ValueError, "hareketi"):
            self.request(cfg)

    def test_zip_keeps_original_extension_and_stamp(self):
        cfg = machine("iso")
        before = self.request(cfg, "zip")
        self.request(cfg)
        self.assertEqual(before, self.request(cfg, "zip"))
        with zipfile.ZipFile(io.BytesIO(before)) as archive:
            self.assertIn(b"(EKSEN DRAFT 02 - NOT MACHINE READY)\r\n",
                          archive.read("02_DELME_TASLAK.tap"))


if __name__ == "__main__":
    unittest.main()
