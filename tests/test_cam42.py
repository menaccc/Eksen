"""Compatibility checks against actual Eksen planners and FreeCAD Path storage."""
import json
from pathlib import Path
import re
import tempfile
import unittest
from unittest.mock import patch

import server
import audit
import controllers39
import documents
import library39
import machines38

ROOT=Path(__file__).resolve().parents[1]
BASE=dict(name="Test",xmin=-120,xmax=120,ymin=-120,ymax=120,zmin=-75,zmax=75,
          rpm=18000,feed=1200,gap=1,holder=dict(diameter=24,stickout=45))
DRILL=dict(op="drill",tool=6,safe=5,stepdown=2,stepover=40,rpm=10000,feed=600,
           plunge=125,allowance=0,target="a")
MODEL=dict(stock=dict(type="rect",w=110,h=70,t=8),
           features=[dict(type="hole",id="a",x=40,y=20,d=6,through=True)])

def config(post):
    cfg=dict(BASE,post=post)
    if post in controllers39.FAMILIES:cfg["programNumber"]=3456
    if post=="heidenhain_tnc640":cfg["toolNumber"]=1
    if post in library39.POSTS:cfg["program39"]=3456
    if post=="iso":cfg["format"]={}
    return cfg

class Cam42(unittest.TestCase):
    def test_template_read_does_not_change_either_legacy_store(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(documents,"ROOT",Path(tmp)):
            prior={}
            configs=[dict(config("haas39"),catalogId="haas-vf2-ngc",rpm=8000),
                     config("heidenhain_tnc640")]
            for cfg,filename in zip(configs,["machines38.sqlite3","machines40.sqlite3"]):
                machines38.handle(dict(action="save",profile=cfg))
                destination=Path(tmp)/filename
                (Path(tmp)/"machines42.sqlite3").rename(destination)
                prior[destination]=destination.read_bytes()
            results=machines38.handle(dict(action="list"))
            self.assertFalse(results["profiles"])
            self.assertEqual([e["profile"] for e in results["templates"]],configs)
            self.assertFalse((Path(tmp)/"machines42.sqlite3").exists())
            copied=machines38.handle(dict(action="save",profile=results["templates"][0]["profile"]))
            self.assertEqual(copied["profile"],configs[0])
            for src,data in prior.items():self.assertEqual(src.read_bytes(),data)

    def test_rapid_rectangle_across_profiles_and_export_routes(self):
        fixture=dict(xmin=18,xmax=22,ymin=18,ymax=22,z=7)
        for post in audit.POSTS:
            with self.subTest(post=post):
                request=dict(model=MODEL,cam=DRILL,audit=dict(config(post),bars=[fixture]))
                report=json.loads(server.compute("audit",request))
                self.assertEqual(report["hits"],[[1,1]])
                self.assertIn("XY",report["issues"][0])
                with self.assertRaisesRegex(ValueError,"XY"):server.compute("cam",request)
                with self.assertRaisesRegex(ValueError,"XY"):server.compute("export",dict(request,fmt="path"))
        path=[[0,0,5,"rapid"],[40,20,5,"cut"]]
        self.assertEqual(audit._fixture_hit(path,fixture,3,1),(None,False))
        path[-1][-1]="rapid"
        self.assertEqual(audit._fixture_hit(path,dict(fixture,z=3),3,1),(None,False))
        path[-1][2]=2
        self.assertEqual(audit._fixture_hit(path,dict(fixture,z=3),3,1),(1,True))
        # Holder reaches a tall clamp outside the cutter rectangle.
        bar=dict(xmin=8,xmax=10,ymin=27,ymax=28,z=50)
        report=audit.check(dict(config("fanuc_iso"),bars=[bar]),DRILL,dict(moves=path),MODEL["stock"])
        self.assertEqual(report["holderHits"],[[1,1]])
        self.assertEqual(report["hits"],[])

    def test_reopen_fcstd_feed_and_repost(self):
        from Path.Post.scripts.fanuc_post import FanucPost
        from Machine.models.machine import Machine, OutputUnits
        post=FanucPost(None)
        post._machine=Machine()
        post.apply_configuration_bundle({})
        post.values.update(OUTPUT_UNITS=OutputUnits.METRIC,AXIS_PRECISION=6,FEED_PRECISION=6,
                           SPINDLE_DECIMALS=0,RAPID_FEED_RATE=0,COMMAND_SPACE=" ",FIXTURE_OUTPUT="none")
        with tempfile.TemporaryDirectory() as tmp:
            for name in [None,*audit.POSTS]:
                with self.subTest(name=name):
                    req=dict(model=MODEL,cam=DRILL,audit=config(name) if name else None,fmt="path")
                    target=Path(tmp)/f"feed-{name}.FCStd"
                    target.write_bytes(server.compute("export",req))
                    doc=server.App.openDocument(str(target))
                    try:
                        commands=[m for m in doc.EksenCAM.Path.Commands if "F" in m.Parameters]
                        self.assertTrue(commands)
                        for cmd in commands:
                            self.assertAlmostEqual(cmd.Parameters["F"],125/60,delta=1e-6)
                        line=post.convert_command_to_gcode(commands[0])
                        feed=float(re.search(r"\bF([0-9.]+)",line).group(1))
                        self.assertLessEqual(feed,125)
                        self.assertAlmostEqual(feed,125,delta=.00006)
                    finally:
                        server.App.closeDocument(doc.Name)

    def test_dense_surface_does_not_wrap_or_truncate_blocks(self):
        model=json.loads((ROOT/"samples/Yuzey37.eksen").read_text(encoding="utf8"))["model"]
        cam=dict(op="surface37",tool=5,safe=5,stepdown=2,stepover=5,feed=600,
                 plunge=150,rpm=10000,allowance=0,tolerance=.05,axis="x")
        for post in ("fanuc_iso","sinumerik_iso","siemens39"):
            with self.subTest(post=post):
                plan=json.loads(server.compute("cam",dict(model=model,cam=cam,autoCam=True,audit=config(post))))
                self.assertGreater(len(plan["moves"]),10000)
                self.assertEqual(plan["postCheck"],"linear-path-match")
                self.assertFalse(plan["machineValidated"])
                if post=="siemens39":continue
                numbers=list(map(int,re.findall(r"(?m)^N([0-9]+) ",plan["gcode"])))
                self.assertGreater(len(numbers),10000)
                self.assertEqual(numbers,list(range(5,numbers[-1]+1,5)))
                self.assertLessEqual(numbers[-1],99999)
        for n,step in [(9999,10),(10000,5),(19999,5),(20000,1),(50000,1)]:
            self.assertEqual(controllers39._sequence("fanuc_iso",["(draft)"]+["G1"]*n),step)
