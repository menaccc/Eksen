"""Full CAD -> G54 -> independent verification -> preview, audit and FCStd export."""
import json, math, sys, tempfile, unittest, copy
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
import server
import complex37
from server import App


def sample(name):
    return json.loads((ROOT/'samples'/(name+'.eksen')).read_text(encoding='utf8'))['model']


def call(ep,**kw):
    return json.loads(server.compute(ep,kw))


class SolidPaths(unittest.TestCase):
    def setUp(self):
        self.die=sample('Yuzey37')
        self.pocket=sample('Cep37')
        self.cfg=dict(xmin=-100,xmax=100,ymin=-100,ymax=100,zmin=-55,zmax=45,
                      rpm=20000,feed=1200,gap=0,bars=[],holder=dict(diameter=24,stickout=40))

    def tearDown(self):
        self.assertFalse(App.listDocuments())

    def test_setup_does_not_rewrite_source(self):
        for source,first in [(self.die,'surface37'),(self.pocket,'pocket37')]:
            orig=copy.deepcopy(source)
            raw=call('mesh',model=source)
            self.assertIsNone(raw['mesh']['camModel'])
            body=call('autocam',model=source,complexCam=True)
            self.assertEqual(source,orig)
            self.assertEqual(raw['model'],body['model'])
            self.assertEqual(body['mesh']['camPlacement']['complexOps'][0],first)
            self.assertAlmostEqual(body['mesh']['bounds'][1][2],0,places=5)
            self.assertAlmostEqual(raw['mesh']['volume'],body['mesh']['volume'],places=4)
        setup=call('autocam',model=self.die,complexCam=True,direction37='+x')
        self.assertEqual(setup['mesh']['camPlacement']['axes'][2],[1,0,0])
        with self.assertRaises(ValueError):
            call('autocam',model=self.die,complexCam=True,direction37='invalid')

    def test_preview_nc_and_retracts_match(self):
        for op in complex37.OPS:
            m=self.die if op in ('rough37','surface37') else self.pocket
            plan=call('cam',model=m,autoCam=True,cam=dict(op=op,tool=6,safe=7,stepover=35,
                stepdown=2,allowance=.25 if op=='rough37' else 0,axis='y'))
            moves=plan['moves']
            self.assertEqual(plan['geometryCheck']['segments'],len(moves)-1)
            self.assertGreater(plan['passes'],0)
            self.assertEqual(moves[0],[0,0,7,'rapid'])
            self.assertEqual(moves[-1][2:], [7,'rapid'])
            self.assertIn('NOT MACHINE READY',plan['gcode'])
            blocks=[s.split() for s in plan['gcode'].splitlines() if s.startswith(('G1 ','G0 '))]
            self.assertEqual(len(blocks),len(moves)+1)
            zcuts=set()
            for before,end,cmd in zip(moves,moves[1:],blocks[2:]):
                xyz=before[:3]
                for word in cmd[1:]:
                    if word[0] in 'XYZ':xyz['XYZ'.index(word[0])]=float(word[1:])
                self.assertEqual(xyz,end[:3])
                if end[3]=='rapid':
                    self.assertEqual(cmd[0],'G0')
                    self.assertEqual(end[2],7)
                    if before[2]!=end[2]:self.assertEqual(end[:2],before[:2])
                elif end[3]=='cut':
                    self.assertEqual(cmd[0],'G1')
                    zcuts.add(end[2])
            self.assertGreater(len(zcuts),2)
            if op=='surface37':self.assertGreater(len(zcuts),8)
            elif op=='pocket37':self.assertAlmostEqual(min(zcuts),-6,places=5)
            elif op=='rough37':self.assertGreater(min(zcuts),-16)

    def test_limits_holder_and_fixtures_rechecked(self):
        args=dict(model=self.pocket,autoCam=True,cam=dict(op='contour37',tool=6))
        for cfg in [dict(self.cfg,xmax=12),dict(self.cfg,holder=dict(diameter=24,stickout=5)),
                    dict(self.cfg,bars=[dict(xmin=-60,xmax=-40,ymin=-40,ymax=40,z=10)])]:
            self.assertTrue(call('audit',audit=cfg,**args)['issues'])
            with self.assertRaises(ValueError):call('cam',audit=cfg,**args)
            with self.assertRaises(ValueError):server.compute('export',dict(args,fmt='path',audit=cfg))
        for post in ['grbl','linuxcnc']:
            plan=call('cam',audit=dict(self.cfg,post=post),**args)
            self.assertEqual(plan['post'],post)
            self.assertIn('NOT MACHINE READY',plan['gcode'])
            if post=='grbl':self.assertLessEqual(max(map(len,plan['gcode'].splitlines())),79)

    def test_nc_is_regenerated_and_solid_aligned(self):
        raw=dict(model=self.die,autoCam=True,fmt='path',direction37='+z',
                 cam=dict(op='surface37',tool=6,axis='x',gcode='FORGED'))
        blob=server.compute('export',raw)
        with tempfile.TemporaryDirectory() as tmp:
            target=Path(tmp)/'Surface.FCStd';target.write_bytes(blob)
            doc=App.openDocument(str(target))
            try:
                work=doc.getObject('Workpiece')
                self.assertAlmostEqual(work.Shape.optimalBoundingBox(False,False).ZMax,0,places=5)
                obj=doc.getObject('EksenCAM')
                self.assertEqual(json.loads(obj.G54InCAD)['direction'],'+z')
                self.assertNotIn('FORGED',obj.Setup)
                self.assertGreater(len(obj.Path.Commands),100)
            finally:App.closeDocument(doc.Name)

    def test_invalid_geometry_or_untrusted_parameters_do_not_emit_nc(self):
        for key,value in [('tool',True),('rpm',3.4),('feed',math.nan),('tolerance',0),
                          ('plunge',0),('stepover',100),('safe',0),('axis','z')]:
            with self.assertRaises(ValueError):complex37.settings(dict(op='rough37',**{key:value}))
        with self.assertRaises(ValueError):call('cam',model=self.die,cam=dict(op='rough37'))
        with self.assertRaises(ValueError):call('cam',model=self.die,cam=dict(op='pocket37'),autoCam=True)
        with self.assertRaises(ValueError):call('cam',model=self.die,cam=dict(op='rough37',stepdown=.01),autoCam=True)
        with self.assertRaises(ValueError):call('cam',model=self.die,cam=dict(op='surface37'),autoCam=True,direction37='-z')
        self.assertFalse(App.listDocuments())


if __name__=='__main__':unittest.main()
