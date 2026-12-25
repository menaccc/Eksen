"""Validate generated motion, not just the labels in the slicing UI."""
import io
import json
from math import dist, pi, atan2, hypot
from pathlib import Path
import sys
import unittest
import zipfile

sys.path[:0] = [str(Path(__file__).resolve().parents[1]),str(Path(__file__).resolve().parent)]
import motion48 as m
import slicer46 as s
from test_slicer46 import box


class Motion(unittest.TestCase):
    def test_presets(self):
        self.assertEqual(len(m.catalog()),66)
        for key,choices in m.catalog().items():
            with self.subTest(key=key):
                p=m.table()[key]
                self.assertEqual(set(choices),set(m.MODES))
                for k in ('outer','inner','infill','flow','travel','accel'):
                    self.assertTrue(0 < choices['balanced'][k] <= choices['orca'][k])
                for mode in choices.values():
                    self.assertLessEqual(mode['travelAccel'],p['machine_max_acceleration_travel'])
                    self.assertLessEqual(mode['travel'],p['machine_max_speed_x'])
                    self.assertLessEqual(mode['accel'],p['machine_max_acceleration_extruding'])
                self.assertEqual(choices['classic']['outer'],32)
        for cap in (-1, .001, 41, '8', None, {}, True, float('inf'), float('nan')):
            with self.assertRaises(ValueError):
                s._settings(dict(maxFlow=cap))
        with self.assertRaises(ValueError):
            s._settings(dict(speedMode='unknown'))

    def test_motion_model(self):
        self.assertAlmostEqual(m.move_time(100,100,1000),1.1)
        self.assertAlmostEqual(m.move_time(1,100,100),.2)
        for pts in [[(0,0),(100,0)],[(0,0),(10,0),(80,0),(100,0)]]:
            self.assertAlmostEqual(m.stroke_time(m.segment_limits(pts,1000),100,1000),1.1)
        corner=m.segment_limits([(0,0),(50,0),(50,50)],1000)
        self.assertGreater(m.stroke_time(corner,100,1000),1.1)
        p=dict(minLayer=4,minSpeed=20)
        feeds,t,added=m.cooled([(6000,1000,corner)],.5,p)
        self.assertGreaterEqual(t,3.5)
        self.assertLess(t,3.53)
        self.assertGreater(added,0)
        self.assertLess(feeds[0],6000)
        self.assertEqual(m.cooled([(600,1000,corner)],0,p)[0],[600])

    def test_preserve_segments(self):
        paths=[[(1,1),(10,1)],[(16,1),(24,1)],[(24,2),(16,2)],[(10,2),(1,2)],
               [(1,3),(10,3)],[(16,3),(24,3)]]
        candidate=m.ordered(paths,(0,1),3.5)
        self.assertCountEqual([sorted(p) for p in paths],[sorted(p) for p in candidate])
        def cost(rows):
            return sum(dist(a[-1],b[0]) for a,b in zip(rows,rows[1:]))
        self.assertLess(cost(candidate),cost(paths))
        outer=[(0,0),(10,0),(10,10),(0,10),(0,0)]
        inner=[(9,9),(1,9),(1,1),(9,1),(9,9)]
        self.assertEqual(list(m.group_walls([[outer],[inner]],1))[1][1][0], (1,1))
        self.assertEqual(list(m.group_walls([[outer,outer],[inner]],1)),[(0,outer),(0,outer),(1,inner)])


@unittest.skipUnless(s.status()['available'],'NumPy and Shapely 2 required')
class Output(unittest.TestCase):
    def check_job(self,r):
        stats=r['stats']
        p=stats['motion']
        with zipfile.ZipFile(io.BytesIO(r['project'])) as z:
            meta=json.loads(z.read('Metadata/project_settings.config'))
            self.assertEqual(float(meta['filament_max_volumetric_speed'][0]),p['flow'])
            self.assertEqual(meta['eksen_speed_mode'],p['mode'])
            self.assertEqual(z.read('Metadata/plate_1.gcode'),r['gcode'])
        self.assertAlmostEqual(stats['seconds'],sum(p[k] for k in
            ('setupSeconds','printSeconds','travelSeconds')),delta=1.002)
        code=r['gcode'].decode('ascii').split(';LAYER_CHANGE',1)[1].split(';TYPE:Custom')[0]
        self.assertEqual(code.count('G1 E-'),p['retracts'])
        self.assertEqual(code.count('G1 E'),2*p['retracts']+1)
        pos=None
        retract=-.6
        for line in code.splitlines():
            if line.startswith('M204 S'):
                self.assertTrue(0<int(line[6:])<=max(p['travelAccel'],p['accel']))
            if not line.startswith(('G1 ','G2 ','G3 ')):
                continue
            w={v[0]:float(v[1:]) for v in line.split()[1:]}
            if 'X' not in w:
                retract+=w.get('E',0)
                self.assertLessEqual(retract,1.e-5)
                continue
            now=(w['X'],w['Y'])
            v=w['F']/60
            if 'E' in w:
                self.assertAlmostEqual(retract,0,places=6)
                self.assertGreater(w['E'],0)
                d=dist(now,pos)
                if 'I' in w:
                    i,j=w['I'],w['J']
                    dx,dy=now[0]-pos[0],now[1]-pos[1]
                    r=hypot(i,j)
                    angle=atan2(j*dx-i*dy,r*r-i*dx-j*dy)
                    self.assertAlmostEqual(hypot(dx-i,dy-j),r,delta=.000016)
                    self.assertEqual(angle>0,line.startswith('G3 '))
                    self.assertLessEqual(abs(angle),pi*165/180)
                    d=r*abs(angle)
                self.assertLessEqual(w['E']*pi*(1.75/2)**2*v/d, p['flow']+1.e-6)
            else:
                self.assertLessEqual(v,p['travel'])
            pos=now
        self.assertAlmostEqual(retract,0,places=6)

    def test_real_feeds_and_archive(self):
        for machine,material,cap in [('cc','PLA',0),('p1s','PETG',6.1),('cc','ABS',.1)]:
            for mode in m.MODES:
                with self.subTest(machine=machine,material=material,mode=mode):
                    raw=box(height=1.8,width=45,depth=14)
                    data=s.slice_stl(raw,dict(nozzle=.6,printer=machine,material=material,
                                              maxFlow=cap,speedMode=mode))
                    self.check_job(data)
                    if cap:
                        intrinsic=m.profile(s._settings(dict(nozzle=.6,printer=machine,material=material,
                                                             speedMode=mode)))['flow']
                        self.assertEqual(data['stats']['motion']['flow'], min(intrinsic,cap))

    def test_performance_does_not_remove_material(self):
        raw=box(width=100,depth=24,height=4.8)
        result=[s.slice_stl(raw,dict(nozzle=.6,speedMode=mode))['stats'] for mode in m.MODES]
        balanced,orca,classic,efficient=result
        for current in (balanced,orca,efficient):
            if current['motion']['arcs']:
                # An arc is slightly longer than its inscribed chords.
                self.assertGreaterEqual(current['grams'],classic['grams']-.0001)
                self.assertAlmostEqual(current['grams'],classic['grams'],delta=classic['grams']*.001)
            else:
                self.assertAlmostEqual(current['grams'],classic['grams'],places=4)
            self.assertLess(current['seconds'],classic['seconds']*.8)
            self.assertEqual(current['layers'],classic['layers'])
            self.assertLessEqual(current['motion']['retracts'],classic['motion']['retracts'])
        self.assertLess(orca['seconds'],balanced['seconds'])
        self.assertLess(efficient['seconds'],orca['seconds'])

    def test_cooling_written_to_gcode(self):
        r=s.slice_stl(box(width=7,depth=7,height=3),dict(nozzle=.6,material='PLA'))
        self.assertGreater(r['stats']['motion']['coolingSeconds'],0)
        self.check_job(r)
        self.assertIn(b'M106 S255', r['gcode'])

    def test_efficient_mode_keeps_visible_surfaces_and_nozzle_limits(self):
        raw=box(width=60,depth=24,height=3.6)
        jobs=[s.slice_stl(raw,dict(nozzle=.4,printer=printer,layer=.2,speedMode=mode))
              for printer,mode in [('cc','efficient'),('cc','orca'),('p1s','efficient')]]
        for job in jobs:
            self.check_job(job)
        self.assertGreater(jobs[0]['stats']['motion']['arcs'], 0)
        self.assertEqual(jobs[1]['stats']['motion']['arcs'], 0)
        self.assertEqual(jobs[2]['stats']['motion']['arcs'], 0)
        self.assertAlmostEqual(jobs[0]['stats']['grams'],jobs[1]['stats']['grams'],delta=.01)
        self.assertTrue(all(t in jobs[0]['gcode'] for t in
            [b';TYPE:Top surface',b';TYPE:Bottom surface',b';TYPE:Sparse infill']))

    def test_narrow_web_centreline(self):
        raw=box(width=3,depth=30,height=3.6)
        r=s.slice_stl(raw,dict(nozzle=.6,layer=.2,walls=3,speedMode='efficient'))
        self.check_job(r)
        self.assertEqual(r['gcode'].count(b';TYPE:Internal solid infill'),18)
        self.assertEqual(r['gcode'].count(b';WIDTH:0.61'),18)

if __name__=='__main__':
    unittest.main()
