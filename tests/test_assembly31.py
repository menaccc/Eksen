"""Tests for instance geometry, reference planes and load-aware collision handling."""
from pathlib import Path
import itertools
import random
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import App, cad
import assembly
import Part


def box(key, x=0, size=20, **extras):
    return dict(id=str(key), model=dict(stock=dict(type="rect", w=size, h=10, t=4)),
                position=[x, 0, 0], **extras)


class LargeAssembly(unittest.TestCase):
    def build(self, rows, factory=cad.build):
        model = assembly.validate({"components": rows}, cad.validate)
        doc, obj, mesh = assembly.build(model, factory)
        try:
            self.assertEqual(len(obj.Shape.Solids), len(rows))
            return mesh
        finally:
            App.closeDocument(doc.Name)

    def test_over_a_hundred_instances_are_independent(self):
        rows = [box(i, i*30) for i in range(128)]
        rows[-1] = box(127, 127*30, 16, rotation=[0, 0, 90])
        original = set(App.listDocuments())
        with patch.object(assembly, "_copy_solid", wraps=assembly._copy_solid) as copies:
            mesh = self.build(rows)
            self.assertEqual(copies.call_count, 2)
        self.assertEqual(set(App.listDocuments()), original)
        self.assertEqual(len(mesh["components"]), 128)
        self.assertEqual(mesh["clashes"], [])
        self.assertAlmostEqual(mesh["volume"], 127 * 800 + 640)
        for i, row in enumerate(mesh["components"]):
            self.assertEqual(row["id"], str(i))
            self.assertEqual(row["position"], [i*30, 0, 0])
            self.assertEqual(len([p for p in mesh["planes"] if p["component"] == str(i)]), 6)
        # Changing a model must invalidate even the last preview's identical solids.
        self.assertAlmostEqual(self.build([box(0, size=5)])["volume"], 200)

    def test_long_dependency_chain_and_cycle(self):
        rows = [box(0)] + [box(i, mate=dict(target=str(i-1), mode="top")) for i in range(1, 1500)]
        rows.reverse()
        model = assembly.validate(dict(components=rows), cad.validate)
        self.assertEqual([row["id"] for row in assembly._order(model["components"])],
                         [str(i) for i in range(1500)])
        rows[-1]["mate"] = dict(target="1499", mode="top")
        with self.assertRaisesRegex(ValueError, "döngü"):
            assembly.validate(dict(components=rows), cad.validate)

    def test_sweep_matches_brute_force_in_all_three_axes(self):
        rng = random.Random(33)
        for axis in (0, 1, 2):
            boxes = {}
            for i in range(128):
                a = [rng.uniform(-4, 4) for _ in range(3)]
                a[axis] *= 10
                boxes[str(i)] = (a, [x+rng.uniform(.02, 10) for x in a])
            expected = [(i, j) for i, j in itertools.combinations(boxes, 2)
                        if all(min(boxes[i][1][k], boxes[j][1][k]) -
                               max(boxes[i][0][k], boxes[j][0][k]) > assembly._EPS for k in range(3))]
            bounds = {k: App.BoundBox(*lo, *hi) for k, (lo, hi) in boxes.items()}
            self.assertEqual(assembly._candidate_pairs(bounds), expected)

    def test_guards_fail_explicitly_and_leave_no_document(self):
        original = set(App.listDocuments())
        for field, msg in [("MAX_BREP_FACES", "yüz sayısı"), ("MAX_ASSEMBLY_TRIANGLES", "görüntü"),
                           ("MAX_CLASH_CANDIDATES", "kesişim")]:
            with self.subTest(limit=field), patch.object(assembly, field, 1):
                with self.assertRaisesRegex(ValueError, msg):
                    self.build([box(i) for i in range(3)])
                self.assertEqual(set(App.listDocuments()), original)

    def test_bore_diameter_revision_preserves_axis_not_a_moved_hole(self):
        plate = box("plate", fixed=True)
        plate["model"]["features"] = [dict(id="hole", type="hole", x=0, y=0, d=6)]
        shaft = dict(id="shaft", model=dict(stock=dict(type="disc", w=5, t=10)), position=[30, 60, 40])
        pin, bore = self.build([shaft,plate])["cylinders"]
        anchor = dict(type='cylinder',axis=bore['localAxis'],center=bore['localCenter'],
                      internal=bore['internal'],radius=bore['radius'])
        shaft['mate'] = dict(mode='set', target='plate', constraints=[
            dict(mode='cylinder',target='plate',face=pin['face'],targetFace=bore['face'],
                 anchors=dict(targetFace=anchor),flip=False)])
        plate['model']['features'][0]['d']=8
        r=self.build([shaft,plate])
        fixed=r['mateRepairs']['shaft']['constraints'][0]['anchors']['targetFace']
        self.assertAlmostEqual(fixed['radius'],4)
        self.assertEqual(anchor['radius'],3)
        plate['model']['features'][0].update(d=6,x=1)
        with self.assertRaisesRegex(ValueError,'Referans yüz'):
            self.build([shaft,plate])

    def test_shaft_link_and_offset_use_real_adjacent_end_faces(self):
        plate = box("plate", fixed=True)
        plate["model"]["features"] = [dict(id="hole", type="hole", x=0, y=0, d=6)]
        shaft = dict(id="shaft", model=dict(stock=dict(type="disc", w=5, t=10)),
                     position=[30, 60, 40])
        mesh = self.build([shaft, plate])
        pin, bore = mesh["cylinders"]
        def upper(cylinder):
            ends = [face for face in mesh["planes"] if face["component"] == cylinder["component"]
                    and face["face"] in cylinder["endFaces"]]
            self.assertEqual(len(ends), 2)
            return max(ends, key=lambda face: face["localCenter"][2])
        top = upper(pin)
        target = upper(bore)
        shaft["mate"] = dict(mode="set", target="plate", constraints=[
            dict(mode="cylinder", target="plate", face=pin["face"], targetFace=bore["face"], flip=False),
            dict(mode="distance", target="plate", face=top["face"], targetFace=target["face"], flip=True, offset=2)])
        solved = self.build([shaft, plate])
        self.assertEqual(solved["clashes"], [])
        self.assertAlmostEqual(solved["components"][0]["position"][2], 2)
        self.assertAlmostEqual(solved["components"][0]["position"][0], 0)
        self.assertAlmostEqual(solved["components"][0]["position"][1], 0)
        shaft["mate"]["constraints"][1]["flip"] = False
        with self.assertRaisesRegex(ValueError, r"shaft · 2\. ilişki · Yüz"):
            self.build([shaft, plate])
