import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
import json

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server, audit, cam, library39, output39, documents


class MachineLibrary39(unittest.TestCase):
    def setUp(self):
        self.model=dict(stock=dict(type='rect',w=40,h=30,t=4),
                        features=[dict(type='hole',id='a',x=12,y=11,d=4,through=True)])
        self.setup=dict(op='drill',target='a',safe=5,tool=4,rpm=4500,plunge=120)
        self.cfg=dict(name='Test',catalogId='haas-vf2-ngc',post='haas39',program39=45,
                      xmin=-100,xmax=90,ymin=-90,ymax=100,zmin=-30,zmax=50,rpm=8000,feed=1200,gap=0,
                      holder=dict(diameter=16,stickout=28))

    def test_machine_import_round_trip_and_no_manufacturer_overrides(self):
        def request(**kw):
            return json.loads(server.compute('machines38',kw))
        with TemporaryDirectory() as tmp,patch.object(documents,'ROOT',Path(tmp)):
            result=request(action='catalog')
            self.assertEqual(result['posts'],library39.POSTS)
            self.assertEqual(len(result['rows']),len(library39.catalog()))
            self.assertFalse(list(Path(tmp).iterdir()))
            request(action='save',profile=self.cfg)
            copy=request(action='list')['profiles'][0]['profile']
            self.assertEqual(copy,self.cfg)
            for edit in [dict(source='external'),dict(catalogId='../../invalid'),dict(catalogId=None),
                         dict(post='iso',format={}),dict(post='fanuc39'),dict(program39=True),
                         dict(program39=8000),dict(xmax=700),dict(zmax=-2),dict(rpm=8101),
                         dict(feed=16501),dict(program39='1001'),dict(catalogId=''),dict(travel=[10000]*3)]:
                with self.subTest(edit=edit),self.assertRaises(ValueError):
                    request(action='validate',profile=dict(copy,**edit))
            self.assertEqual(request(action='list')['profiles'][0]['profile'],self.cfg)

    def test_rapid_rectangle_vs_only_nominal_line(self):
        # This clamp is well away from the diagonal from (0,0) to (12,11).
        fixture=dict(xmin=1,xmax=2,ymin=9,ymax=10,z=6)
        cfg=dict(self.cfg,bars=[fixture])
        path=cam.generate(self.model,self.setup)
        self.assertIsNone(audit._first_hit(path['moves'],fixture,2,0))
        with self.assertRaisesRegex(ValueError,'XY alanında'):
            cam.checked(self.model,self.setup,cfg)
        fixture['z']=4
        self.assertTrue(cam.checked(self.model,self.setup,cfg)['check39'])

    def test_output_guard_refuses_motion_changes_on_each_controller(self):
        for post in library39.POSTS:
            cfg=dict(self.cfg,post=post)
            del cfg['catalogId']
            draft=cam.checked(self.model,self.setup,cfg)
            code=draft['gcode']
            for original,altered in [('S4500','S4501'),('F120','F125'),('M5','M6'),
                                     ('Y+11' if post=='tnc39' else 'Y11','Y+12'),('M3','M3 G0 X0')]:
                with self.subTest(post=post,change=altered):
                    modified=code.replace(original,altered,1)
                    self.assertNotEqual(modified,code)
                    with self.assertRaises(ValueError):
                        output39.verify(modified,post,45,draft,self.setup)

    def test_csv_and_path_use_original_coordinates_after_real_post(self):
        import posts38
        plain=cam.generate(self.model,self.setup)
        for post in library39.POSTS:
            cfg={k:v for k,v in self.cfg.items() if k!='catalogId'}
            cfg['post']=post
            draft=cam.checked(self.model,self.setup,cfg)
            self.assertEqual(posts38.path_text(draft),plain['gcode'])
            self.assertNotEqual(draft['gcode'],plain['gcode'])
            self.assertEqual(draft['moves'],plain['moves'])
            self.assertEqual(draft['check39']['program'],45)
