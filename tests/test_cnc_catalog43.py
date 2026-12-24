"""Export preferences rename checked files without changing controller code."""
from contextlib import closing
import io
import json
from pathlib import Path
import sqlite3
import tempfile
import unittest
from unittest.mock import patch
import zipfile

import server
import audit
import documents
import library39
import machines38
from test_cnc43 import machine


class CatalogExtensions(unittest.TestCase):
    def setUp(self):
        self.model = server.parts.validate(dict(stock=dict(type="rect", w=60, h=36, t=4),
            features=[dict(type="hole", id="a", x=11, y=8, d=6, through=True)]))
        self.drill = dict(op="drill", tool=6, safe=5, stepdown=2, stepover=40, rpm=1800,
                          feed=600, plunge=125, allowance=0, target="a")
        self.jobs = dict(geometry=self.model, rows=[dict(self.drill, op="spot", skin=.5), self.drill])
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        root = patch.object(documents, "ROOT", Path(self.temp.name))
        root.start()
        self.addCleanup(root.stop)

    def config(self, post, key=None):
        cfg = dict(machine(post), name="Freze", rpm=2000, zmin=-35, zmax=35)
        if key:
            cfg["catalogId"] = key
        if post == "iso":
            cfg["format"] = dict(library39.ISO_CNC_FORMAT)
        return cfg

    def call(self, cfg, action=None, **extra):
        request = dict(model=self.model, cam=self.drill, audit=cfg, jobs=self.jobs, action=action)
        request.update(extra)
        data = server.compute("jobs" if action else "cam", request)
        return data if action == "zip" else json.loads(data)

    def test_seven_optional_extensions_match_original_nc_and_zip(self):
        for post in ("grbl", "linuxcnc", "mach3", "haas_ngc", "fanuc_iso", "haas39", "fanuc39"):
            with self.subTest(post=post):
                cfg = self.config(post, {"fanuc39": "fanuc-d21mib5-plus", "haas39": "haas-vf2-ngc"}.get(post))
                opt = dict(cfg, extension43="cnc")
                self.assertEqual(machines38.validate(opt), opt)
                self.assertEqual(self.call(opt), dict(self.call(cfg), extension="cnc"))
                self.assertEqual(self.call(opt, "preview", index=1)["preview"],
                                 dict(self.call(cfg, "preview", index=1)["preview"], extension="cnc"))
                with zipfile.ZipFile(io.BytesIO(self.call(cfg, "zip"))) as old, \
                     zipfile.ZipFile(io.BytesIO(self.call(opt, "zip"))) as new:
                    names = new.namelist()[:2]
                    self.assertEqual(names, ["01_PUNTA_TASLAK.cnc", "02_DELME_TASLAK.cnc"])
                    for i, name in enumerate(names):
                        self.assertEqual(old.read(old.namelist()[i]), new.read(name))
                        self.assertIn(name.encode(), new.read("KURULUM.csv"))
                    self.assertIn(b"Dosya .cnc", new.read("OKU.txt"))
                    self.assertNotIn(b"Dosya .tap", new.read("OKU.txt"))

    def test_unsupported_and_invalid_extension_fields_are_rejected(self):
        for post in ("iso", "generic", "siemens39", "sinumerik_iso", "heidenhain_tnc640", "tnc39"):
            cfg = dict(self.config(post), extension43="cnc")
            with self.subTest(post=post), self.assertRaises(ValueError):
                self.call(cfg)
        for value in (False, None, 1, "CNC", ".cnc", "nc", "/file.cnc", [], {}):
            cfg = dict(self.config("grbl"), extension43=value)
            with self.subTest(value=value), self.assertRaises(ValueError):
                machines38.validate(cfg)
            with self.assertRaises(ValueError):
                audit.profile(cfg)

    def test_presets_with_new_catalog_links_and_names_keep_old_json_readable(self):
        for index, cfg in enumerate((dict(self.config("haas39", "haas-vf2-ngc"), extension43="cnc"),
                                     self.config("iso", "sherline-accu-pro-vmc-masso"))):
            cfg["name"] = "Test " + str(index)
            saved = machines38.handle(dict(action="save", profile=cfg))
            self.assertEqual(machines38.handle(dict(action="list"))["profiles"][0]["profile"], saved["profile"])
            with closing(sqlite3.connect(documents.ROOT / "machines42.sqlite3")) as db, db:
                raw = json.loads(db.execute("SELECT body FROM machines WHERE id=?", (saved["id"],)).fetchone()[0])
                self.assertNotIn("extension43", raw)
                if index:
                    self.assertNotIn("catalogId", raw)
                    self.assertEqual(raw["minRpm"], 70)
                    self.assertEqual(raw["format"], library39.ISO_CNC_FORMAT)
                else:
                    self.assertEqual(raw["catalogId"], "haas-vf2-ngc")
                db.execute("UPDATE machines SET revision=revision+1 WHERE id=?", (saved["id"],))
            # Earlier applications do not know about the extension table.
            self.assertEqual(machines38.handle(dict(action="list"))["profiles"][0]["profile"], raw)
            machines38.handle(dict(action="delete", id=saved["id"], revision=2))

    def test_all_masso_links_enforce_their_exact_preset_and_stroke(self):
        ids = {row["id"] for row in library39.catalog().values() if row["post"] == "iso"}
        self.assertTrue({"onefinity-elite-woodworker-masso", "onefinity-elite-journeyman-masso",
                         "onefinity-elite-foreman-masso", "sherline-accu-pro-vmc-masso",
                         "phantom-cosmic-44-masso", "phantom-cosmic-48-masso", "phantom-cosmic-510-masso",
                         "cnc4newbie-pro-60120rp-masso"} <= ids)
        with self.assertRaises(ValueError):
            self.call(self.config("iso", "unknown-iso-cnc"))
        for key in ids:
            with self.subTest(key=key):
                row = library39.catalog()[key]
                cfg = self.config("iso", key)
                cfg["rpm"] = row["rpm"] or 10000
                self.drill["rpm"] = min(10000, cfg["rpm"])
                self.jobs["rows"][0]["rpm"] = self.drill["rpm"]
                if key.startswith("phantom-cosmic-"):
                    self.assertEqual((row["minRpm"], row["rpm"]), (8000, 18000))
                    self.assertEqual(machines38.validate(cfg)["minRpm"], 8000)
                    with self.assertRaisesRegex(ValueError, "Devir çok düşük"):
                        self.call(cfg, cam=dict(self.drill, rpm=7999))
                    with self.assertRaises(ValueError):
                        self.call(dict(cfg, rpm=18001))
                self.assertEqual(self.call(cfg)["extension"], "cnc")
                self.assertEqual(self.call(cfg, "preview", index=1)["preview"], self.call(cfg))
                with zipfile.ZipFile(io.BytesIO(self.call(cfg, "zip"))) as z:
                    self.assertEqual(z.namelist()[:2], ["01_PUNTA_TASLAK.cnc", "02_DELME_TASLAK.cnc"])
                    notes = z.read("OKU.txt").decode("utf8")
                    self.assertIn(library39.catalog()[key]["model"], notes)
                    self.assertNotIn("İlk program", notes)
                for bad in (dict(program39=1), dict(zmax=20000), dict(post="fanuc39"),
                            dict(format=dict(cfg["format"], tape=True)),
                            dict(format=dict(cfg["format"], end="M2")),
                            dict(format=dict(cfg["format"], extension="nc"))):
                    with self.assertRaises(ValueError):
                        self.call(dict(cfg, **bad))

    def test_sherline_minimum_spindle_cannot_be_ignored(self):
        cfg = self.config("iso", "sherline-accu-pro-vmc-masso")
        self.assertEqual(machines38.validate(cfg)["minRpm"], 70)
        for bad in (dict(minRpm=60), dict(rpm=69), dict(rpm=2801)):
            with self.assertRaises(ValueError):
                machines38.validate(dict(cfg, **bad))
        with self.assertRaisesRegex(ValueError, "Devir çok düşük"):
            self.call(cfg, cam=dict(self.drill, rpm=69))
        self.assertIn("M3 S70", self.call(cfg, cam=dict(self.drill, rpm=70))["gcode"])
