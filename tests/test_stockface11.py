"""Analytic verification of stock-face sketch links across rebuilds."""
import copy
import math
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import App
import parts

class StockFaceTest(unittest.TestCase):
    def geometry(self, model):
        saved = parts.validate(model)
        doc, obj = parts.build(saved)
        try:
            return obj.Shape.Volume, [o.Placement.Base.z for o in doc.Objects if o.TypeId == 'Sketcher::SketchObject']
        finally:
            App.closeDocument(doc.Name)

    def case(self, side, through=True):
        stock = dict(type='rect',w=60,h=40,t=3,r=0)
        normal = 1 if side == 'top' else -1
        spec = dict(kind='extrude', mode='cut', end='through' if through else 'blind',
                    z=0,length=1,profile=dict(type='circle',x=12,y=normal*9,r=3),
                    plane=dict(id=6,origin=[0,0,0 if normal>0 else -3],normal=[0,0,normal],
                               u=[1,0,0],v=[0,normal,0],stockFace=dict(at=[12,9],side=side)))
        return dict(stock=stock,features=[],operations=[spec])

    def test_top_and_bottom_follow_stock(self):
        for side in ('top','bottom'):
            with self.subTest(side=side):
                model=self.case(side)
                for t in (3,4):
                    model['stock']['t']=t
                    volume, z =self.geometry(model)
                    self.assertAlmostEqual(volume,(2400-9*math.pi)*t,places=6)
                    self.assertEqual(z,[0 if side=='top' else -t])

    def test_blind_cut_rebases_and_persists(self):
        model=self.case('bottom',False)
        normalized=parts.validate(model)
        self.assertEqual(parts.validate(normalized),normalized)
        self.assertAlmostEqual(self.geometry(normalized)[0],7200-9*math.pi,places=6)
        normalized['stock']['t']=4
        volume,z=self.geometry(normalized)
        self.assertEqual(z,[-4])
        self.assertAlmostEqual(volume,9600-9*math.pi,places=6)

    def test_missing_face_is_not_silently_remapped(self):
        model=self.case('top')
        model['operations'][0]['plane']['stockFace']['at']=[40,9]
        original=copy.deepcopy(model)
        with self.assertRaisesRegex(ValueError,'artık seçilen noktada yok'):
            self.geometry(model)
        self.assertEqual(model,original)

    def test_hole_at_reference_blocks_reorder(self):
        model=self.case('top')
        model['features']=[dict(type='hole',id='hole1',x=12,y=9,d=2,through=True)]
        with self.assertRaisesRegex(ValueError,'artık seçilen noktada yok'):
            self.geometry(model)
