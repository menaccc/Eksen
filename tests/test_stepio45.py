"""Windows/Linux headless regressions for uncapped STEP files and shared geometry."""
import json
import math
import os
from pathlib import Path
import struct
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import App
import Part
import stepio


class LargeSTEP(unittest.TestCase):
    def test_external_references_split_at_scan_boundary(self):
        prefix = b"ISO-10303-21;\nDATA;\n"
        for tag, delimiter in ((b"external_source", b"("),
                               (b"applied_document_reference", b"("),
                               (b"externally_defined_representation", b"("),
                               (b"document_file", b"("), (b"reference", b";")):
            data = prefix.ljust(4 * 1024 * 1024 - 5) + tag + b" " * 512 + delimiter
            with self.subTest(tag=tag), self.assertRaisesRegex(ValueError, "harici"):
                stepio._check_file(data + b"\nEND-ISO-10303-21;")

    def test_shared_occurrences_keep_exact_selection_order_and_world_position(self):
        base = Part.makeBox(1, 2, 3)
        shapes = []
        for index in range(12):
            shape = Part.Shape(base)
            shape.Placement = App.Placement(App.Vector(10*index, -3, 7),
                                            App.Rotation(App.Vector(1, 2, 3), index*31))
            shapes.append(shape)
        parts = [stepio.Component(str(i), "A", s, [i, 80, 120]) for i, s in enumerate(shapes)]
        scene = stepio.Scene(Part.makeCompound(shapes), parts)
        placements = [s.Placement for s in shapes]
        with patch.object(stepio, "_mesh", wraps=stepio._mesh) as mesh, \
             patch.object(stepio, "_SPOOL_BYTES", 1):
            packet = stepio.pack(scene)
            self.assertEqual(mesh.call_count, 1)
        self.assertEqual(packet[:4], b"ES03")
        start = 8 + struct.unpack_from("<I", packet, 4)[0]
        meta = json.loads(packet[8:start])
        self.assertEqual(len(meta["parts"]), len(parts))
        self.assertEqual(meta["triangles"], len(parts)*12)
        self.assertEqual(len(packet), start + meta["triangles"]*36)
        for i, (row, source, placement) in enumerate(zip(meta["parts"], shapes, placements)):
            self.assertEqual((row["id"], row["name"], row["color"]), (i, str(i), [i, 80, 120]))
            self.assertEqual((row["start"], row["count"]), (36*i, 36))
            self.assertAlmostEqual(row["volume"], 6)
            self.assertTrue(source.Placement.isSame(placement, 1e-8))
            corners = [placement.multVec(v.Point) for v in base.Vertexes]
            for j in range(row["start"], row["start"]+row["count"]):
                point = App.Vector(*struct.unpack_from("<fff", packet, start+12*j))
                self.assertLess(min((point-corner).Length for corner in corners), 1e-5)

    def test_same_names_or_reverse_orientation_do_not_alias(self):
        block = Part.makeBox(10, 10, 10)
        drilled = block.cut(Part.makeCylinder(1, 10, App.Vector(5, 5, 0))).Solids[0]
        pieces = [block, block.reversed(), drilled]
        scene = stepio.Scene(None, [stepio.Component("Part", "", s) for s in pieces])
        with patch.object(stepio, "_mesh", wraps=stepio._mesh) as mesh:
            packet = stepio.pack(scene)
            self.assertEqual(mesh.call_count, 3)
        parts = json.loads(packet[8:8+int.from_bytes(packet[4:8], "little")])["parts"]
        self.assertEqual(len(parts), 3)
        self.assertGreater(parts[-1]["count"], parts[0]["count"])
        self.assertAlmostEqual(parts[-1]["volume"], 1000-10*math.pi)

    def test_caching_cannot_bypass_aggregate_triangle_limit(self):
        part = stepio.Component("Part", "", Part.makeBox(1, 1, 1))
        with patch.object(stepio, "MAX_TRIANGLES", 23), self.assertRaises(ValueError):
            stepio.pack(stepio.Scene(None, [part, part]))

    @unittest.skipUnless(os.environ.get("EKSEN_TEST_513M") == "1",
                         "Requires 514 MiB of temporary storage")
    def test_513_mib_actual_file_size_only(self):
        # Whitespace intentionally separates byte size from part count/complexity.
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp)/"size-test.step"
            Part.makeBox(1, 2, 3).exportStep(str(path))
            payload = path.read_bytes()
            offset = payload.index(b"DATA;")+5
            padding = (b" "*127+b"\n")*8192
            with path.open("wb") as stream:
                stream.write(payload[:offset])
                for _ in range(513):
                    stream.write(padding)
                stream.write(payload[offset:])
            self.assertGreater(path.stat().st_size, 512*1024*1024)
            scene = stepio.load(path)
            self.assertEqual(len(scene.parts), 1)
            self.assertAlmostEqual(scene.shape.Volume, 6)
            self.assertEqual(stepio.pack(scene)[:4], b"ES03")


if __name__ == "__main__":
    unittest.main()
