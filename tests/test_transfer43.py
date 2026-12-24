"""Use the real CAM engine and disk writer. Replace only the interactive directory picker."""
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import server
import cnc43
from test_cnc43 import machine


class TransferSession(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dest = Path(tmp.name).resolve()
        self.transfer = cnc43.Transfers()
        model = server.parts.validate(dict(stock=dict(type="rect", w=110, h=70, t=8),
            features=[dict(type="hole", id="a", x=40, y=20, d=6, through=True)]))
        row = dict(op="drill", tool=6, safe=5, stepdown=2, stepover=40, rpm=10000,
                   feed=600, plunge=125, allowance=0, target="a")
        self.payload = dict(model=model, cam=row, audit=machine("fanuc_iso"),
                            jobs=dict(geometry=model, rows=[row, row]))

    def request(self, endpoint, **kw):
        return json.loads(server.compute(endpoint, dict(self.payload, **kw), transfers=self.transfer))

    def choose(self, ticket, *names):
        with patch.object(cnc43, "pick", return_value=self.dest):
            out = self.transfer.handle(dict(action="pick", ticket=ticket))
        self.assertEqual(Path(out["folder"]), self.dest)
        return dict(action="write", ticket=ticket, target=out["target"], names=list(names))

    def test_server_owned_bytes_and_one_shot_target(self):
        path = self.request("cam")
        data = self.choose(path["cncTicket"], "O3456.cnc")
        for extra in (dict(path="C:\\"), dict(gcode="M30"), dict(names=[]),
                      dict(ticket="unknown"), dict(target="unknown")):
            with self.assertRaises(ValueError):
                self.transfer.handle(dict(data, **extra))
        self.assertFalse(list(self.dest.iterdir()))
        exact = path["gcode"].encode("ascii")
        path["gcode"] = "CHANGED AFTER SERVER RESPONSE"
        self.assertEqual(self.transfer.handle(data), dict(written=["O3456.cnc"], error=""))
        self.assertEqual((self.dest / "O3456.cnc").read_bytes(), exact)
        with self.assertRaises(ValueError):
            self.transfer.handle(data)

    def test_cancellation_stale_ticket_and_wrong_program(self):
        first = self.request("cam")["cncTicket"]
        with patch.object(cnc43, "pick", return_value=None):
            self.assertEqual(self.transfer.handle(dict(action="pick", ticket=first)), {"cancelled": True})
        data = self.choose(first, "O3456.cnc")
        second = self.request("cam")["cncTicket"]
        with self.assertRaises(ValueError):
            self.transfer.handle(dict(data, ticket=second))
        for _ in range(8):
            self.request("cam")
        with self.assertRaises(ValueError):
            self.transfer.handle(data)
        self.assertFalse(list(self.dest.iterdir()))

    def test_no_ticket_if_native_or_unaudited(self):
        for cfg in [None, machine("generic"), machine("sinumerik_iso"), machine("tnc39")]:
            self.assertNotIn("cncTicket", self.request("cam", audit=cfg))
        self.assertNotIn("cncTicket", self.request("audit"))
        self.assertNotIn("cncTicket", self.request("jobs", action="check"))

    def test_preview_and_batch_match_even_on_second_operation(self):
        path = self.request("jobs", action="preview", index=1)["preview"]
        self.assertTrue(path["gcode"].startswith("%\r\nO3457\r\n"))
        self.assertFalse(self.transfer.handle(self.choose(path["cncTicket"], "test.cnc"))["error"])
        batch = self.request("jobs", action="cnc43")
        names = [r["file"] for r in batch["rows"]]
        data = self.choose(batch["cncTicket"], *names)
        self.assertEqual(self.transfer.handle(data), dict(written=names, error=""))
        for name, row in zip(names, batch["rows"]):
            self.assertEqual((self.dest / name).read_bytes(), row["gcode"].encode("ascii"))
        self.assertEqual((self.dest / "test.cnc").read_bytes(), (self.dest / names[1]).read_bytes())

    def test_supplied_example_matches_preview_and_published_files(self):
        src = Path(__file__).resolve().parents[1] / "samples" / "CNC_Aktarim_043.eksen"
        self.payload = json.loads(src.read_text(encoding="utf8"))
        batch = self.request("jobs", action="cnc43")
        self.assertEqual(batch["rows"][0]["gcode"], self.request("cam")["gcode"])
        names = ["O1001.cnc", "O1002.cnc"]
        self.assertFalse(self.transfer.handle(self.choose(batch["cncTicket"], *names))["error"])
        for i, name in enumerate(names):
            text = self.request("jobs", action="preview", index=i)["preview"]["gcode"]
            self.assertEqual(text.splitlines()[1], name[:-4])
            self.assertEqual((self.dest / name).read_bytes(), text.encode("ascii"))

    def test_reopening_picker_then_cancelling_revokes_old_selection(self):
        ticket = self.request("cam")["cncTicket"]
        prior = self.choose(ticket, "test.cnc")
        with patch.object(cnc43, "pick", return_value=None):
            self.assertTrue(self.transfer.handle(dict(action="pick", ticket=ticket))["cancelled"])
        with self.assertRaises(ValueError):
            self.transfer.handle(prior)
        self.assertFalse(list(self.dest.iterdir()))
