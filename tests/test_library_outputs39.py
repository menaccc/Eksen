"""Catalog-to-controller integration on real planners and re-opened FCStd files.

The machine bounds here are synthetic job limits for software tests only.
"""
import io
import json
from pathlib import Path
import sys
import tempfile
import unittest
import zipfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import server
import library39


def query(endpoint, **params):
    return json.loads(server.compute(endpoint, params))


class CatalogOutput(unittest.TestCase):
    def setUp(self):
        self.model = server.parts.validate(dict(stock=dict(type="rect", w=40, h=30, t=4),
                    features=[dict(type="hole", id="a", d=6, x=4.125, y=-2.75, through=True)]))
        self.drill = dict(op="drill", tool=6, safe=5, stepdown=2, stepover=40, rpm=3150,
                          feed=460.123456, plunge=125.123456, allowance=0, target="a")
        self.catalog = library39.catalog()
        self.models = {row["post"]:row for row in self.catalog.values() if row["post"] in library39.POSTS}
        self.assertEqual(set(self.models), {"fanuc39", "haas39", "siemens39", "tnc39"})

    def tearDown(self):
        self.assertFalse(server.App.listDocuments())

    def config(self, row):
        return dict(post=row["post"], catalogId=row["id"], xmin=-65, xmax=65, ymin=-55,
                    ymax=55, zmin=-40, zmax=30, rpm=5000, feed=1000, gap=1, bars=[],
                    holder=dict(diameter=20, stickout=35))

    def check_draft(self, draft, generic, post, program):
        self.assertEqual(draft["post"], post)
        self.assertEqual(draft["extension"], library39.EXT[post])
        self.assertEqual(draft["moves"], generic["moves"])
        self.assertEqual(draft["neutral39"], generic["gcode"])
        self.assertEqual(draft["check39"]["moves"], len(generic["moves"]))
        self.assertEqual(draft["check39"]["program"], program)
        self.assertEqual(draft["check39"]["rpm"], 3150)
        code = draft["gcode"]
        self.assertTrue(code.isascii())
        self.assertIn("NOT MACHINE READY", code)
        lines = code.splitlines()
        if post in ("fanuc39", "haas39"):
            self.assertEqual(lines[:2], ["%", f"O{program:05d}" if post=="haas39" else f"O{program:04d}"])
        elif post == "siemens39":
            self.assertTrue(lines[0].startswith(f"; EKSEN{program:04d}.MPF "))
            self.assertIn("G710", lines)
        else:
            self.assertEqual(lines[0], f"0 BEGIN PGM EKS{program:04d} MM")
            self.assertTrue(lines[-1].endswith(f"END PGM EKS{program:04d} MM"))

    def check_fcstd(self, request, neutral):
        blob = server.compute("export", dict(request, fmt="path"))
        with tempfile.TemporaryDirectory() as td:
            target = Path(td)/"Eksen_test.FCStd"
            target.write_bytes(blob)
            doc = server.App.openDocument(str(target))
            try:
                obj = doc.getObject("EksenCAM")
                self.assertIn(request["audit"]["post"], obj.Note)
                self.assertEqual(json.loads(obj.Setup)["op"], request["cam"]["op"])
                if request.get("autoCam"):
                    workpiece = doc.getObject("Workpiece")
                    self.assertAlmostEqual(workpiece.Shape.optimalBoundingBox(False, False).ZMax, 0, places=5)
                path = [c for c in obj.Path.Commands if c.Name in ("G0", "G00", "G1", "G01")]
                moves = neutral["moves"]
                self.assertEqual(len(path), len(moves)+1)
                self.assertIn(path[0].Name, ("G0", "G00"))
                self.assertEqual(path[0].Parameters, {"Z":moves[0][2]})
                position = {"Z":moves[0][2]}
                feed_words = [float(s.split(" F")[-1]) for s in neutral["gcode"].splitlines()
                              if s.startswith("G1 ")]
                # Path.Command stores mm/s. The FCStd writer persists six decimal
                # places. A controller re-post must not exceed the original feed.
                actual_rates = [c.Parameters["F"]*60 for c in path if c.Name in ("G1", "G01")]
                self.assertEqual(len(actual_rates), len(feed_words))
                self.assertGreater(len(actual_rates), 0)
                for rate, limit in zip(actual_rates, feed_words):
                    self.assertLessEqual(rate, limit+1.e-8)
                    self.assertLessEqual(abs(rate-limit), .000061)
                for point, command in zip(moves, path[1:]):
                    self.assertEqual(command.Name in ("G0", "G00"), point[3]=="rapid")
                    position.update(command.Parameters)
                    for axis, expected in zip("XYZ", point):
                        self.assertAlmostEqual(position[axis], expected, places=6)
            finally:
                server.App.closeDocument(doc.Name)

    def test_every_catalog_item_drills_with_default_program(self):
        args = dict(model=self.model, cam=self.drill)
        neutral = query("cam", **args)
        for key, row in self.catalog.items():
            with self.subTest(model=key):
                cfg = self.config(row)
                if row["post"] in ("iso", "edingcnc"):
                    cfg.update(rpm=row["rpm"] or 10000)
                    if row["post"] == "iso":
                        cfg["format"] = library39.ISO_CNC_FORMAT
                    request = dict(model=self.model, cam=dict(self.drill, rpm=min(10000,cfg["rpm"])), audit=cfg)
                    self.assertEqual(query("audit", **request)["issues"], [])
                    draft = query("cam", **request)
                    self.assertEqual(draft["post"], row["post"])
                    self.assertEqual(draft["moves"], neutral["moves"])
                    self.assertEqual(draft["extension"], "cnc")
                    self.assertTrue(draft["gcode"].endswith("M30\r\n"))
                    self.check_fcstd(request, neutral)
                    continue
                self.assertEqual(query("audit", audit=cfg, **args)["issues"], [])
                draft = query("cam", audit=cfg, **args)
                self.check_draft(draft, neutral, row["post"], 1001)

    def test_two_job_programs_match_preview_drafts_and_reopened_drill(self):
        rows = [dict(self.drill, op="spot", skin=.4), self.drill]
        jobs = dict(geometry=self.model, rows=rows)
        neutral = [query("cam", model=self.model, cam=row) for row in rows]
        for post, machine in self.models.items():
            with self.subTest(post=post):
                cfg = dict(self.config(machine), program39=39)
                args = dict(model=self.model, jobs=jobs, audit=cfg)
                blob = server.compute("jobs", dict(args, action="zip"))
                with zipfile.ZipFile(io.BytesIO(blob)) as archive:
                    self.assertIsNone(archive.testzip())
                    files = [f for f in archive.namelist() if f.endswith("."+library39.EXT[post])]
                    self.assertEqual(len(set(files)), 2)
                    notes = archive.read("OKU.txt").decode("utf8")
                    self.assertIn(machine["model"], notes)
                    self.assertIn(machine["source"], notes)
                    for i, filename in enumerate(files):
                        if post == "siemens39":
                            self.assertEqual(filename, f"EKSEN{39+i:04d}.mpf")
                        if post == "tnc39":
                            self.assertEqual(filename, f"EKS{39+i:04d}.H")
                        preview = query("jobs", action="preview", index=i, **args)["preview"]
                        self.check_draft(preview, neutral[i], post, 39+i)
                        self.assertEqual(archive.read(filename), preview["gcode"].encode("ascii"))
                self.check_fcstd(dict(model=self.model, cam=self.drill, audit=cfg), neutral[1])
                with self.assertRaises(ValueError):
                    server.compute("jobs", dict(args, action="zip", audit=dict(cfg, program39=7999)))

    def test_3d_reopened_surface_follows_same_points_for_all_posts(self):
        model = json.loads((ROOT/"samples/Yuzey37.eksen").read_text(encoding="utf8"))["model"]
        setup = dict(op="surface37", tool=6, rpm=3150, stepover=50, feed=460.123456, plunge=125.123456)
        args = dict(model=model, cam=setup, autoCam=True)
        neutral = query("cam", **args)
        self.assertGreater(len({z for _, _, z, kind in neutral["moves"] if kind=="cut"}), 20)
        for post, machine in self.models.items():
            with self.subTest(post=post):
                request = dict(args, audit=dict(self.config(machine), program39=124))
                draft = query("cam", **request)
                self.check_draft(draft, neutral, post, 124)
                self.check_fcstd(request, neutral)
        request = dict(args, audit=self.config(self.catalog["edingcnc-cnc720"]))
        draft = query("cam", **request)
        self.assertEqual(draft["post"], "edingcnc")
        self.assertEqual(draft["postCheck"], "linear-path-match")
        self.assertEqual(draft["moves"], neutral["moves"])
        self.check_fcstd(request, neutral)

    def test_wrong_controller_and_travel_refused_for_all_export_routes(self):
        jobs = dict(geometry=self.model, rows=[self.drill])
        for post, machine in self.models.items():
            cfg = self.config(machine)
            other = next(p for p in self.models if p != post)
            for invalid in (dict(cfg, post=other), dict(cfg, xmax=machine["travel"][0]+2)):
                for endpoint in ("cam", "audit", "jobs", "export"):
                    with self.subTest(post=post, endpoint=endpoint), self.assertRaises(ValueError):
                        server.compute(endpoint, dict(model=self.model, cam=self.drill, audit=invalid,
                                                      jobs=jobs, action="zip", fmt="path"))
