"""Rigid and articulated child assemblies with display-only visibility."""
from pathlib import Path
import sys, tempfile, unittest, copy
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import App, parts
import assembly


def assembly_model():
    def row(k, **kw):
        return dict(id=k, name=k, model=dict(stock=dict(type="rect", w=10,h=10,t=4)), **kw)
    return dict(components=[
        row("bolt", mate=dict(mode="top", target="clamp", offset=1)),
        row("clamp", mate=dict(mode="rigid", target="base", position=[25,0,0], rotation=[0,0,0])),
        row("base",position=[10,0,0],rotation=[0,0,90]),
        row("ref", fixed=True,position=[70,0,0])],
        groups=[dict(id="unit", name="Bağlama", members=["base","clamp","bolt"],
                     rigid=True,anchor="base",attached=["clamp"])],
        hiddenParts=["clamp"])


def validate(m):
    return assembly.validate(m, parts.validate)


class AssemblyGroups(unittest.TestCase):
    def setUp(self):
        docs = set(App.listDocuments())
        self.addCleanup(lambda: self.assertEqual(set(App.listDocuments()), docs))

    def build(self,m):
        doc, obj, mesh = assembly.build(validate(m), parts.build)
        self.addCleanup(App.closeDocument,doc.Name)
        return doc, obj, mesh

    def test_world_and_dependents(self):
        m = validate(assembly_model())
        self.assertEqual(m, validate(m))
        _, obj, mesh = self.build(m)
        self.assertEqual(len(obj.Shape.Solids),4)
        self.assertAlmostEqual(obj.Shape.Volume,1600)
        for data, expected in zip(mesh["components"],[[10,25,5],[10,25,0],[10,0,0],[70,0,0]]):
            for a,b in zip(data["position"], expected):self.assertAlmostEqual(a,b)
        self.assertEqual(m["components"][0]["mate"]["mode"],"top")

    def test_freecad_folder(self):
        doc, obj, mesh = self.build(assembly_model())
        self.assertEqual([o.ComponentId for o in doc.SubAssembly.Group],["base","clamp","bolt"])
        self.assertTrue(doc.SubAssembly.Rigid)
        self.assertFalse(obj.Links[1].Visibility)
        with tempfile.TemporaryDirectory() as tmp:
            file = str(Path(tmp)/'groups.FCStd')
            doc.saveAs(file)
            # The source document remains open. Reopen an independent copy.
            import shutil
            path = shutil.copy(file, str(Path(tmp)/'copy.FCStd'))
            copy_doc = App.openDocument(path)
            try:
                self.assertEqual(copy_doc.SubAssembly.Label,"Bağlama")
                self.assertEqual(len(copy_doc.Assembly.Shape.Solids),4)
            finally:App.closeDocument(copy_doc.Name)

    def test_validation(self):
        m = assembly_model()
        g = m["groups"][0]
        for patch in [dict(id="clamp"),dict(atomic=True,anchor="bolt"),dict(name=" "),
                      dict(members=["bolt","bolt"]),dict(members=[]),dict(members=["x"]),
                      dict(anchor=[]),dict(attached=["bolt"]),dict(rigid=2),dict(rigid=False),
                      dict(members=[{}])]:
            with self.subTest(patch=patch),self.assertRaises(ValueError):
                validate(dict(m,groups=[dict(g,**patch)]))
        for hidden in [[],["ref"],["base","bolt","ref"]]:
            self.assertEqual(validate(dict(m,hiddenParts=hidden)).get("hiddenParts",[]),hidden)
        for hidden in [None,{},["clamp","clamp"],["x"],[r["id"] for r in m["components"]]]:
            with self.subTest(hidden=hidden),self.assertRaises(ValueError):
                validate(dict(m,hiddenParts=hidden))
        for other in [dict(id="set",name="Other",members=["clamp"]),dict(id="unit",name="q",members=["ref"])]:
            with self.assertRaises(ValueError): validate(dict(m,groups=[g,other]))

    def test_full_cylinder_classification(self):
        base = dict(stock=dict(type="rect", w=60, h=50, t=5, r=6),
                    features=[dict(id="h",type="hole",x=7,y=-4,d=8,through=True)])
        m = dict(components=[dict(id="base",model=base,rotation=[90,0,0],position=[2,5,6]),
                             dict(id="pin",model=dict(stock=dict(type="disc",w=7,t=18)))])
        surfaces = self.build(m)[2]["cylinders"]
        holes = [x for x in surfaces if x["closed"] and x["internal"]]
        self.assertEqual(len(holes),1)
        self.assertAlmostEqual(holes[0]["length"],5)
        for a,b in zip(holes[0]["center"], [9,7.5,2]):self.assertAlmostEqual(a,b)
        self.assertEqual([x["component"] for x in surfaces if x["closed"] and not x["internal"]],["pin"])
        self.assertEqual(len([x for x in surfaces if not x["closed"]]),4)

    def test_conflicting_links(self):
        for change in [dict(fixed=True),dict(mate=None),dict(mate=dict(mode="coaxial",target="ref")),
                       dict(mate=dict(mode="top",target="base",suppressed=True)),
                       dict(mate=dict(mode="linear",target="base",ratio=2,reference=0,axis="X",
                                      inputAxis="Y",position=[0,0,0],rotation=[0,0,0]))]:
            m=assembly_model()
            m["components"][0].update(change)
            with self.assertRaises(ValueError):validate(m)

    def test_flexible_and_external(self):
        m=assembly_model()
        m["groups"]=[dict(id="flex",name="Mafsal",members=["clamp","bolt"])]
        self.assertFalse(validate(m)["groups"][0]["rigid"])
        m["components"][0]["mate"]["offset"]=11
        self.assertAlmostEqual(self.build(m)[2]["components"][0]["position"][2],15)
        m=assembly_model()
        m["components"][2]["mate"]=dict(mode="top",target="ref")
        self.assertAlmostEqual(self.build(m)[2]["components"][0]["position"][2],9)

    def test_hidden_collision(self):
        m=assembly_model()
        m["components"][-1]["position"]=[10,25,0]
        self.assertAlmostEqual(self.build(m)[2]["clashes"][0][2],400)
        m["collisionGuard"]=True
        with self.assertRaisesRegex(ValueError,"çakışma"):
            self.build(m)

    def test_poses(self):
        m=validate(assembly_model())
        a=copy.deepcopy(m["components"])
        b=copy.deepcopy(a)
        b[2]["rotation"]=[0,0,0]
        m.update(poseBook=[dict(name="A",rows=a),dict(name="B",rows=b)],motionPreview=[0,1])
        self.assertEqual(len(self.build(m)[2]["motionFrames"]),61)
        b[0]["mate"]["offset"]+=5
        with self.assertRaisesRegex(ValueError,"esnek"):
            self.build(m)
        b[1]["mate"]=None
        with self.assertRaisesRegex(ValueError,"esnek"):
            self.build(m)

if __name__=="__main__":unittest.main()
