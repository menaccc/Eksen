"""Run together with the native FreeCAD test suite."""
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import App
import parts
import assembly


class DisplayGeometry(unittest.TestCase):
    def test_sketch_paths_and_rotational_faces(self):
        model = parts.validate(dict(
            stock=dict(type="rect", w=80, h=60, r=0, t=12),
            operations=[dict(mode="cut", kind="extrude", length=5,
                             profile=dict(type="circle", r=4, x=8, y=11))]))
        doc, obj = parts.build(model)
        self.addCleanup(App.closeDocument, doc.Name)
        mesh = parts.mesh(obj)
        self.assertTrue(mesh["sketchPaths"])
        self.assertTrue(any(abs(row["center"][0]-8)<1e-6 and abs(row["center"][1]-11)<1e-6
                            for row in mesh["rotationAxes"]))
        doc2, _, data = assembly.build(assembly.validate(dict(components=[
            dict(id="A", name="Parça A", model=model, fixed=True),
            dict(id="B", name="Parça B", model=model, position=[110, 0, 0]),
        ]), parts.validate), parts.build)
        self.addCleanup(App.closeDocument, doc2.Name)
        self.assertEqual({row["component"] for row in data["rotationAxes"]}, {"A", "B"})
        self.assertTrue(all(c["sketchPaths"] for c in data["components"]))
        self.assertTrue(any(abs(row["center"][0]-118)<1e-6 and row["component"]=="B"
                            for row in data["rotationAxes"]))
