"""Continuous collision guard and lightweight but exact assembly instances."""
import math
import os
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server
import assembly
import instances42


def block(i,x,y,w=1,h=1):
    return dict(id=str(i),model=dict(stock=dict(type='rect',w=w,h=h,t=4)),position=[x,y,0])


def mesh(rows,**extra):
    result=server.compute('mesh',dict(model=dict(components=rows,**extra)),True)
    return result['mesh']


class Assembly42(unittest.TestCase):
    def test_crosses_1mm_between_original_24_samples(self):
        start={'1':dict(position=[0,0,0],rotation=[0,0,0])}
        for x in (2,4,15.7,95.1):
            with self.subTest(x=x), self.assertRaisesRegex(ValueError,'[Çç]akış'):
                mesh([block(0,x,0),block(1,96,0)],collisionGuard=True,motionStart=start)
        clear=mesh([block(0,2,1.1),block(1,96,0)],collisionGuard=True,motionStart=start)
        self.assertFalse(clear['clashes'])

    def test_rotation_crossing_between_samples(self):
        rad=math.radians(3.75)
        start={'1':dict(position=[100,0,0],rotation=[0,0,0],
                        turn=dict(axis=[0,0,1],pivot=[0,0,0],angle=180))}
        target=dict(block(1,-100,0),rotation=[0,0,180])
        with self.assertRaisesRegex(ValueError,'[Çç]akış'):
            mesh([block(0,100*math.cos(rad),100*math.sin(rad)),target],
                 collisionGuard=True,motionStart=start)
        clear=mesh([block(0,0,0),target],collisionGuard=True,motionStart=start)
        self.assertFalse(clear['clashes'])

    def test_hidden_part_keeps_mass_frames_and_collision(self):
        rows=[block(0,0,0),block(1,0,0),block(2,10,0)]
        full=mesh(rows)
        hidden=mesh(rows,hiddenParts=['0','2'])
        self.assertEqual(len(hidden['faces']),12)
        self.assertEqual(len(hidden['edges']),12)
        self.assertEqual(len(hidden['edgeLengths42']),12)
        self.assertAlmostEqual(sum(hidden['edgeLengths42']),24)
        self.assertEqual(hidden['components'][2]['faceCount'],0)
        self.assertEqual(hidden['components'][2]['edgeCount'],0)
        self.assertAlmostEqual(hidden['clashes'][0][2],4)
        for key in ('volume','area','bounds','centroid','massParts','clashes','planes'):
            self.assertEqual(full[key],hidden[key])
        self.assertEqual(full['faces'],mesh(rows)['faces'])

    def test_many_instances(self):
        instances42._CACHE.clear()
        instances42._BOX_CACHE.clear()
        count=20000 if os.getenv('EKSEN_20K')=='1' else 128
        visible=mesh([block(i,(i%100)*30,(i//100)*20) for i in range(count)])
        self.assertEqual(len(visible['components']),count)
        self.assertEqual(len(visible['faces']),12*count)
        self.assertEqual(len(visible['edges']),12*count)
        self.assertAlmostEqual(visible['volume'],4*count)
        self.assertFalse(visible['clashes'])
        self.assertEqual(len(instances42._BOX_CACHE),1)
        self.assertEqual(len(instances42._CACHE),0)

    def test_box_pool_is_bounded_and_oversized_jobs_reuse_first_entries(self):
        pool=instances42._BOX_CACHE
        pool.clear()
        self.addCleanup(pool.clear)
        rows=[block(i,i*30,0,10+i,10) for i in range(6)]
        with patch.object(instances42,'_MAX_BOXES',3):
            full=mesh(rows)
            initial=dict(pool)
            self.assertEqual(len(initial),3)
            self.assertTrue(all(p.count==6 and len(p.template[1]['faces'])==12
                                for p in initial.values()))
            rows[-1]['position'][0]+=3
            shifted=mesh(rows)
            self.assertEqual(shifted['bounds'][1][0],full['bounds'][1][0]+3)
            self.assertTrue(all(pool.get(k) is p for k,p in initial.items()))
            rows[0]['model']['features']=[dict(type='hole',id='h1',x=0,y=0,d=3)]
            hole=mesh([rows[0]])
            self.assertLess(hole['volume'],400.)
            self.assertTrue(all(pool.get(k) is p for k,p in initial.items()))

    def test_dense_clash_budget_still_applies(self):
        with self.assertRaises(ValueError):
            assembly._candidate_pairs({str(i):server.App.BoundBox(0.,0.,0.,2.,2.,2.) for i in range(129)})


if __name__=='__main__':
    unittest.main()
