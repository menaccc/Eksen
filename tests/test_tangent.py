"""True surface normals and B-rep contact points at triangulated clicks."""
from pathlib import Path
import math
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import App
import Part
import parts
import planes

V = App.Vector


class TestTangent(unittest.TestCase):
    def check_frame(self, frame, contact, outward):
        self.assertEqual(frame["id"], 0)
        self.assertEqual(frame["loops"], [])
        self.assertLess((V(*frame["origin"])-contact).Length, 1e-6)
        self.assertLess((V(*frame["normal"])-outward).Length, 1e-6)
        self.assertLess((V(*frame["u"]).cross(V(*frame["v"]))-outward).Length, 1e-6)
        planes.validate(frame)

    def test_mapped_triangle_and_cut(self):
        raw = dict(stock=dict(type="disc", w=60, t=20))
        doc, obj = parts.build(parts.validate(raw))
        try:
            m = parts.mesh(obj)
            self.assertEqual(len(m["faceSources"]), len(m["faces"]))
            self.assertEqual(set(m["faceSources"]), {1, 2, 3})
            self.assertTrue(all(src == mapped for src, mapped in zip(m["faceSources"], m["facePlanes"]) if mapped))
            i = m["facePlanes"].index(0)
            p = sum((V(*m["vertices"][j]) for j in m["faces"][i]), V())*(1/3)
            direction = V(p.x, p.y, 0).normalize()
            frame = planes.tangent(obj.Shape, list(p), m["faceSources"][i])
            self.check_frame(frame, direction*30+V(0, 0, p.z), direction)
            self.assertGreater((V(*frame["origin"])-p).Length, 1e-5)
            step = dict(kind="extrude", length=5, mode="cut", plane=frame,
                        profile=dict(type="circle", r=2))
            model = parts.validate(dict(raw, operations=[step]))
            self.assertIsNone(parts.cam_model(model))
            cut_doc, cut = parts.build(model)
            try:
                self.assertTrue(cut.Shape.isValid())
                self.assertLess(cut.Shape.Volume, obj.Shape.Volume)
                self.assertLess((cut.Tool.Dir+direction).Length, 1e-6)
            finally:
                App.closeDocument(cut_doc.Name)
        finally:
            App.closeDocument(doc.Name)

    def test_seam_and_face_priority(self):
        cylinder = Part.makeCylinder(10, 15)
        seam = planes.tangent(cylinder, [9.95, 0, 8])
        self.check_frame(seam, V(10, 0, 8), V(1, 0, 0))
        # The cap is closer, but the user explicitly selected the side.
        frame = planes.tangent(cylinder, [9.9, 0, 14.999], seam["source"])
        self.check_frame(frame, V(10, 0, 14.999), V(1, 0, 0))
        cap = planes.tangent(cylinder, [9.9, 0, 14.999])
        self.check_frame(cap, V(9.9, 0, 15), V(0, 0, 1))

    def test_concave_wall_outward_normal(self):
        ring = Part.makeCylinder(20, 10).cut(Part.makeCylinder(6, 10))
        frame = planes.tangent(ring, [0, 6.01, 5])
        self.check_frame(frame, V(0, 6, 5), V(0, -1, 0))

    def test_sphere_and_transformed_cone(self):
        normal = V(1, 2, 3).normalize()
        sphere = Part.makeSphere(8, V(3, 4, 5))
        frame = planes.tangent(sphere, list(V(3, 4, 5)+normal*7.95))
        self.check_frame(frame, V(3, 4, 5)+normal*8, normal)
        cone = Part.makeCone(12, 6, 18)
        placement = App.Placement(V(8, -10, 2), App.Rotation(V(1, 2, 1), 38))
        cone.Placement = placement
        contact = placement.multVec(V(0, 9, 9))
        normal = placement.Rotation.multVec(V(0, 3, 1).normalize())
        frame = planes.tangent(cone, list(contact-normal*.01))
        self.check_frame(frame, contact, normal)

    def test_bad_click(self):
        sphere = Part.makeSphere(10)
        for point in (None, [], [1, 2], [0, 1, math.inf], [1, 0, True]):
            with self.assertRaises(ValueError):
                planes.tangent(sphere, point)
        for source in (0, 2, "1", True):
            with self.assertRaises(ValueError):
                planes.tangent(sphere, [8, 3, 2], source)


if __name__ == "__main__":
    unittest.main()
