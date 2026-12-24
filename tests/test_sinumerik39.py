"""Check native Siemens MPF text against both metric planners. Software only."""
import copy
import json
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import server
import cam
import sinumerik39


class SiemensDraft(unittest.TestCase):
    def setUp(self):
        self.model = dict(stock=dict(type="rect", w=50, h=40, t=8),
                          features=[dict(type="hole", id="a", x=1.123456, y=-3, d=6, through=True)])
        self.setup = dict(op="drill", tool=6, rpm=12000, plunge=152.123456, stepdown=3)
        self.plan = cam.generate(self.model, self.setup)

    def check_output(self, plan, setup):
        before = copy.deepcopy(plan)
        draft = sinumerik39.render("siemens39", plan, setup, 38)
        self.assertEqual(before, plan)
        self.assertTrue(draft.isascii())
        self.assertTrue(draft.startswith("; EKSEN0038.MPF - SINUMERIK DRAFT - NOT MACHINE READY\n"))
        self.assertIn("MANUAL TOOL SETUP", draft)
        self.assertIn("TOOL LENGTH OFFSET", draft)
        blocks = [line for line in draft.splitlines() if not line.startswith(";")]
        self.assertEqual(blocks[:8], ["G710","G17","G90","G94","G40","G54","G60","RTLION"])
        generic = plan["gcode"].splitlines()
        self.assertEqual(blocks[8:], generic[generic.index("G54")+1:-1])
        self.assertTrue(draft.endswith("M5\nM30\n"))
        self.assertNotIn("%", draft)
        return draft

    def test_drill_keep_precision_and_manual_offsets(self):
        draft = self.check_output(self.plan, self.setup)
        self.assertIn("G0 X1.123456 Y-3\nG1 Z-3 F152.123456\n", draft)
        self.assertIn("M3 S12000\n", draft)

    def test_profile_preserves_clearance(self):
        setup = dict(op="profile", tool=4.2, safe=7.123456, feed=123.456789)
        draft = self.check_output(cam.generate(self.model, setup), setup)
        self.assertIn("NO HOLDING TABS", draft)
        self.assertIn("G0 Z7.123456\nG0 X0 Y0\n", draft)
        self.assertIn("F123.456789\n", draft)

    def test_real_3d_surface_retains_descending_rate(self):
        model = json.loads((ROOT/"samples/Yuzey37.eksen").read_text(encoding="utf8"))["model"]
        setup = dict(op="surface37", tool=6, plunge=170, feed=610, stepover=50)
        plan = json.loads(server.compute("cam", dict(autoCam=True, model=model, cam=setup)))
        draft = self.check_output(plan, setup)
        self.assertIn("PRE-ROUGH", draft)
        self.assertTrue(any(s.startswith("G1 X") and " Z" in s and s.endswith(" F170")
                            for s in draft.splitlines()))
        self.assertTrue(any(s.startswith("G1 X") and s.endswith(" F610") for s in draft.splitlines()))

    def test_bad_post_program_and_setup_are_rejected(self):
        for n in (0, -1, 8000, True, "20\nM6", 1.5):
            with self.subTest(n=n), self.assertRaises(ValueError):
                sinumerik39.render("siemens39", self.plan, self.setup, n)
        with self.assertRaises(ValueError):
            sinumerik39.render("generic", self.plan, self.setup, 1)
        for patch in (dict(plunge=150), dict(rpm=10000), dict(op="bad"), dict(op="spot"), dict(tool=8), dict(safe=10)):
            with self.assertRaises(ValueError):
                sinumerik39.render("siemens39", self.plan, dict(self.setup, **patch), 1)
        draft = self.check_output(self.plan, dict(self.setup, gcode="M6", name="UNTRUSTED"))
        self.assertNotIn("UNTRUSTED", draft)

    def test_extra_motion_mismatch_and_unsafe_transition_are_rejected(self):
        for patch in (dict(gcode=self.plan["gcode"].replace("M5\n", "G53 Z0\nM5\n")),
                      dict(moves=self.plan["moves"][:-1])):
            with self.assertRaises(ValueError):
                sinumerik39.render("siemens39", dict(self.plan, **patch), self.setup, 1)
        for bad in ([1,2,5,"rapid"], [1,2,float("nan"),"cut"], [1,2,-2,"plunge"]):
            plan = copy.deepcopy(self.plan)
            plan["moves"][-1] = bad
            with self.assertRaises(ValueError):
                sinumerik39.render("siemens39", plan, self.setup, 1)


if __name__ == "__main__":
    unittest.main()
