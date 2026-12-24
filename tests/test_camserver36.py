"""An automatic CAM frame applies to previews, drafts and path exports only."""
import copy
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server
from server import App


def call(endpoint, model, **kwargs):
    return json.loads(server.compute(endpoint, dict(model=model, **kwargs)))


class AutoCamServer(unittest.TestCase):
    def setUp(self):
        self.part = dict(
            base=dict(kind='extrude', length=12, z=25,
                      profile=dict(type='polygon', points=[[15,10],[95,10],[95,50],[15,50]])),
            operations=[dict(kind='extrude', mode='cut', z=25, length=6,
                             profile=dict(type='circle', x=63, y=25, r=3))])
        self.row = dict(op='drill', tool=6, target='matched', stepdown=2,
                        feed=600, plunge=150, rpm=10000, safe=5, allowance=0, stepover=40)

    def tearDown(self):
        self.assertFalse(App.listDocuments())

    def test_only_cam_space_is_moved(self):
        original = copy.deepcopy(self.part)
        cad = call('mesh', self.part)
        self.assertIsNone(cad['mesh']['camModel'])
        preview = call('autocam', self.part, zero=[7,8,9], face=-1, axes=[])
        self.assertEqual(self.part, original)
        self.assertEqual(preview['model'], cad['model'])
        mesh = preview['mesh']
        frame = mesh['camPlacement']
        self.assertEqual(frame['zero'], [55,30,25])
        self.assertGreater(frame['face'], 0)
        self.assertEqual(mesh['bounds'], [[-40,-20,-12],[40,20,0]])
        self.assertEqual(mesh['camModel']['stock']['t'], 12)
        self.assertAlmostEqual(mesh['volume'], cad['mesh']['volume'])
        self.assertTrue(mesh['corners10'])
        self.assertTrue(mesh['faces'])
        self.assertFalse(mesh['sketchPaths'])
        for i,axis in enumerate(frame['axes']):
            self.assertAlmostEqual(mesh['centroid'][i], sum(
                axis[j]*(cad['mesh']['centroid'][j]-frame['zero'][j]) for j in range(3)))
        again = call('mesh', self.part, autoCam=True)['mesh']
        self.assertEqual(again['bounds'], [[15,10,13],[95,50,25]])
        self.assertNotIn('camPlacement', again)
        for value in (False, 1, 'true', None):
            with self.assertRaises(ValueError):
                call('cam', self.part, autoCam=value, cam=self.row)

    def test_checked_path_jobs_and_dfm_use_same_geometry(self):
        model = call('autocam', self.part)['mesh']['camModel']
        corrupt = copy.deepcopy(model)
        corrupt['features'][0]['x'] = -15
        request = dict(autoCam=True, cam=self.row, camModel=corrupt,
                       camPlacement=dict(zero=[50,50,50]))
        path = call('cam', self.part, **request)
        self.assertIn([8,-5,-6,'plunge'], path['moves'])
        jobs = dict(geometry=model, rows=[self.row])
        preview = call('jobs', self.part, jobs=jobs, action='preview', index=0, **request)
        self.assertEqual(preview['preview']['moves'], path['moves'])
        with self.assertRaises(ValueError):
            call('jobs', self.part, jobs=dict(jobs,geometry=corrupt), action='check', **request)
        rules = dict(wall=1, tool=4, ratio=5, reach=20)
        self.assertEqual(call('dfm', self.part, rules=rules, **request)['issues'], [])
        cfg = dict(xmin=-10,xmax=10,ymin=-10,ymax=10,zmin=-10,zmax=10,
                   rpm=12000,feed=1000,gap=0,bars=[])
        report = call('audit', self.part, audit=cfg, **request)
        self.assertFalse(report['issues'])
        self.assertEqual(report['limits'][0], [0,8])
        with self.assertRaises(ValueError):
            call('cam', self.part, audit=dict(cfg, xmax=5), **request)

    def test_side_setup_export_contains_one_aligned_solid_and_path(self):
        m = dict(stock=dict(type='rect',w=80,h=36,t=18,r=0),
                 operations=[dict(kind='extrude', mode='cut', length=8,
                                  plane=dict(id=2,origin=[0,-18,-9],u=[1,0,0],
                                             v=[0,0,1],normal=[0,-1,0]),
                                  profile=dict(type='circle',x=9,y=2,r=3))])
        surface = call('autocam', m)['mesh']
        self.assertEqual(surface['camPlacement']['zero'], [0,-18,-9])
        self.assertEqual(surface['camModel']['stock']['t'], 36)
        self.assertAlmostEqual(surface['bounds'][0][2], -36)
        self.assertAlmostEqual(surface['bounds'][1][2], 0)
        args = dict(autoCam=True, model=m, cam=self.row)
        blob = server.compute('export', dict(args, fmt='path'))
        with tempfile.TemporaryDirectory() as root:
            file = Path(root)/'Setup.FCStd'
            file.write_bytes(blob)
            doc = App.openDocument(str(file))
            try:
                doc.recompute()
                self.assertTrue(doc.EksenCAM.Path.Commands)
                self.assertEqual(json.loads(doc.EksenCAM.G54InCAD), surface['camPlacement'])
                box = doc.Workpiece.Shape.optimalBoundingBox(False,False)
                self.assertAlmostEqual(box.ZMax, 0)
                self.assertAlmostEqual(box.ZMin, -36)
                self.assertAlmostEqual(box.Center.x, 0)
                self.assertAlmostEqual(box.Center.y, 0)
                self.assertAlmostEqual(doc.Workpiece.Shape.Volume, surface['volume'])
            finally:
                App.closeDocument(doc.Name)
        # Regular CAD export must ignore CAM flags and preserve CAD coordinates.
        step = server.compute('export', dict(args, fmt='step'))
        bounds = json.loads(server.compute('step', step))['mesh']['bounds']
        self.assertAlmostEqual(bounds[0][2], -18)
        self.assertAlmostEqual(bounds[1][2], 0)

    def test_failed_placement_and_failed_export_leave_no_documents(self):
        bad = dict(base=dict(kind='extrude',length=12,
                             profile=dict(type='polygon',points=[[0,0],[60,0],[30,20]])))
        with self.assertRaises(ValueError):
            call('autocam', bad)
        with self.assertRaises(ValueError):
            call('autocam', dict(sketchOnly=True))
        with self.assertRaises(ValueError):
            server.compute('export', dict(model=self.part, autoCam=True, fmt='path', cam={}))


if __name__ == '__main__':
    unittest.main()
