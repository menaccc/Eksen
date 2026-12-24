"""EdingCNC drafts only. Fixture coordinates are synthetic, with no machine I/O."""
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
import cnc43
import documents
import library39
import machines38
import output39
from test_cnc43 import machine


class EdingDrafts(unittest.TestCase):
    def setUp(self):
        self.cfg = dict(machine("edingcnc"), name="Freze", catalogId="edingcnc-cnc720")
        self.model = server.parts.validate(dict(stock=dict(type="rect", w=60, h=36, t=4),
            features=[dict(type="hole", id="a", x=11.25, y=-8, d=6, through=True)]))
        self.setup = dict(op="drill", tool=6, safe=5, stepdown=2, stepover=40, rpm=9000,
                          feed=600, plunge=125.5, allowance=0, target="a")

    def draft(self, cfg):
        return json.loads(server.compute("cam", dict(model=self.model, cam=self.setup, audit=cfg)))

    def test_catalog_separates_controllers_and_known_machine_travels(self):
        rows = {k: r for k, r in library39.catalog().items() if r["post"] == "edingcnc"}
        self.assertGreaterEqual(sum(r["travel"] is not None for r in rows.values()), 5)
        self.assertEqual(rows["edingcnc-isel-icp4030p"]["travel"], [400, 300, 140])
        self.assertEqual(rows["edingcnc-xyz-vplus-1325"]["travel"], [1270, 2540, 203])
        self.assertIsNone(rows[self.cfg["catalogId"]]["travel"])
        for key, row in rows.items():
            with self.subTest(key=key):
                self.assertEqual(row["output"], "cnc")
                cfg = dict(self.cfg, catalogId=key)
                if row["travel"] is None:
                    self.assertIsNone(row["rpm"])
                    self.assertIsNone(row["feed"])
                    self.assertEqual(machines38.validate(cfg), cfg)
                    for axis in "xyz":
                        for bound, value in (("min", 1), ("max", -1)):
                            with self.assertRaises(ValueError):
                                machines38.validate(dict(cfg, **{axis + bound: value}))
                else:
                    for axis, span in zip("xyz", row["travel"]):
                        with self.assertRaises(ValueError):
                            machines38.validate(dict(cfg, **{axis+"min": 0, axis+"max": span+1}))
                for field in ("rpm", "feed"):
                    if row[field] is not None:
                        with self.assertRaises(ValueError):
                            machines38.validate(dict(cfg, **{field: row[field]+1}))

    def test_manual_limits_required_and_format_locked(self):
        for key in ("xmin", "xmax", "ymin", "ymax", "zmin", "zmax", "rpm", "feed", "holder"):
            cfg = self.cfg.copy()
            del cfg[key]
            with self.subTest(missing=key), self.assertRaises(ValueError):
                self.draft(cfg)
        for edit in (dict(format=library39.ISO_CNC_FORMAT), dict(extension43="cnc"),
                     dict(programNumber=1), dict(program39=1), dict(toolNumber=1),
                     dict(catalogId="sherline-accu-pro-vmc-masso"), dict(post="grbl"),
                     dict(rpm=8999), dict(feed=125), dict(xmax=11), dict(zmin=-3)):
            with self.subTest(edit=edit), self.assertRaises(ValueError):
                self.draft(dict(self.cfg, **edit))

    def test_linear_draft_is_checked_against_original_moves(self):
        draft = self.draft(self.cfg)
        self.assertEqual(draft["postCheck"], "linear-path-match")
        self.assertIs(draft["machineValidated"], False)
        self.assertEqual(draft["extension"], "cnc")
        code = draft["gcode"]
        self.assertTrue(code.isascii())
        self.assertEqual(code, "\r\n".join(code.splitlines()) + "\r\n")
        self.assertIn("EDINGCNC", code.splitlines()[0].upper())
        blocks = [line for line in code.splitlines() if not line.startswith("(")]
        self.assertEqual(blocks[:7], ["G21", "G17", "G90", "G94", "G40", "G80", "G54"])
        self.assertEqual(blocks[-2:], ["M5", "M30"])
        self.assertTrue(all(b.split()[0] in {"G0", "G1", "M3"} for b in blocks[7:-2]))
        neutral = self.draft(None)
        self.assertEqual(draft["moves"], neutral["moves"])
        output39.verify(code, "edingcnc", None, neutral, self.setup)
        for before, after in (("\r\nG54\r\n", "\r\nG55\r\n"), ("M3 S9000", "M3 S9001"), ("F125.5", "F126"),
                              ("X11.25", "X11.3"), ("M5", "M6\r\nM5"), ("M30", "M2")):
            with self.subTest(change=after):
                self.assertIn(before, code)
                with self.assertRaises(ValueError):
                    output39.verify(code.replace(before, after, 1), "edingcnc", None, neutral, self.setup)

    def test_zip_and_local_cnc_transfer_match_both_previews(self):
        rows = [dict(self.setup, op="spot", skin=.5), self.setup]
        for key in (self.cfg["catalogId"], "edingcnc-isel-icp4030p"):
            with self.subTest(key=key), tempfile.TemporaryDirectory() as target:
                req = dict(model=self.model, jobs=dict(geometry=self.model, rows=rows),
                           audit=dict(self.cfg, catalogId=key))
                session = cnc43.Transfers()
                result = json.loads(server.compute("jobs", dict(req, action="cnc43"), transfers=session))
                names = [row["file"] for row in result["rows"]]
                self.assertEqual(names, ["01_PUNTA_TASLAK.cnc", "02_DELME_TASLAK.cnc"])
                ticket = result["cncTicket"]
                with patch.object(cnc43, "pick", return_value=Path(target).resolve()):
                    pick = session.handle(dict(action="pick", ticket=ticket))
                written = session.handle(dict(action="write", ticket=ticket, target=pick["target"], names=names))
                self.assertEqual(written, dict(written=names, error=""))
                blob = server.compute("jobs", dict(req, action="zip"))
                with zipfile.ZipFile(io.BytesIO(blob)) as archive:
                    notes = archive.read("OKU.txt").decode("utf8")
                    self.assertIn(library39.catalog()[key]["model"], notes)
                    self.assertNotIn("MASSO", notes)
                    for i, name in enumerate(names):
                        preview = json.loads(server.compute("jobs", dict(req, action="preview", index=i)))
                        exact = preview["preview"]["gcode"].encode("ascii")
                        self.assertEqual(result["rows"][i]["gcode"].encode("ascii"), exact)
                        self.assertEqual(archive.read(name), exact)
                        self.assertEqual((Path(target)/name).read_bytes(), exact)

    def test_store_legacy_iso_fallback_and_no_stale_link_after_old_client_edit(self):
        for key in (None, self.cfg["catalogId"], "edingcnc-isel-icp4030p"):
            with self.subTest(key=key), tempfile.TemporaryDirectory() as td, \
                 patch.object(documents, "ROOT", Path(td)):
                cfg = self.cfg.copy()
                if key:
                    cfg["catalogId"] = key
                else:
                    del cfg["catalogId"]
                saved = machines38.handle(dict(action="save", profile=cfg))
                self.assertEqual(machines38.handle(dict(action="list"))["profiles"][0]["profile"], cfg)
                fallback = dict(cfg, post="iso", format=library39.ISO_CNC_FORMAT)
                fallback.pop("catalogId", None)
                with closing(sqlite3.connect(Path(td)/"machines42.sqlite3")) as db, db:
                    raw = db.execute("SELECT body FROM machines WHERE id=?", (saved["id"],)).fetchone()[0]
                    self.assertEqual(json.loads(raw), fallback)
                    db.execute("UPDATE machines SET revision=revision+1 WHERE id=?", (saved["id"],))
                self.assertEqual(machines38.handle(dict(action="list"))["profiles"][0]["profile"], fallback)
