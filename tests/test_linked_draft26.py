"""Live sketch regeneration through the same validation/build path as previews."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import compute

import copy
import json
import math
import unittest
import parts


def outline(w=40, h=20):
    return dict(type='polygon', points=[[-w/2, -h/2], [w/2, -h/2], [w/2, h/2], [-w/2, h/2]])


def row(profile=None, suffix='one', **params):
    return dict(id='@d'+suffix, name='Eskiz '+suffix, spec=dict(profile=profile or outline(), **params))


def use(draft, mode='base', kind='extrude', **params):
    return dict(copy.deepcopy(draft['spec']), kind=kind, mode=mode,
                linkedDraft=True, sourceDraft=draft['id'], **params)


def mesh(model):
    return compute('mesh', dict(model=model), True)


class LiveDraft(unittest.TestCase):
    def test_shared_profile_refreshes_every_consumer(self):
        r = row()
        m = dict(base=use(r, length=5), draftSketches=[r], operations=[use(r, 'add', length=-2)])
        m = mesh(m)['model']
        m['draftSketches'][0]['spec']['profile'] = outline(48)
        snap = copy.deepcopy(m)
        built = mesh(m)
        saved = built['model']
        self.assertEqual(m, snap)
        self.assertAlmostEqual(built['mesh']['volume'], 48*20*7)
        for s, depth in [(saved['base'], 5), (saved['operations'][0], -2)]:
            self.assertEqual(s['length'], depth)
            self.assertEqual(s['profile'], outline(48))
            self.assertTrue(s['linkedDraft'])
            self.assertEqual(s['sourceDraft'], r['id'])
        self.assertEqual(mesh(json.loads(json.dumps(saved)))['model'], saved)

    def test_replacing_and_removing_inner_loops(self):
        r = row(innerProfiles=[dict(type='circle', r=3)])
        m = dict(base=use(r, length=5), draftSketches=[r])
        self.assertAlmostEqual(mesh(m)['mesh']['volume'], (800-9*math.pi)*5)
        del r['spec']['innerProfiles']
        self.assertNotIn('innerProfiles', mesh(m)['model']['base'])
        self.assertAlmostEqual(mesh(m)['mesh']['volume'], 4000)
        r['spec']['profile'] = dict(type='circle', r=4)
        self.assertAlmostEqual(mesh(m)['mesh']['volume'], 80*math.pi)

    def test_cut_retains_parameters_and_anchor(self):
        f = dict(id=1, normal=[0,0,1], u=[1,0,0], v=[0,1,0], origin=[0,0,0],
                 stockFace=dict(side='top', at=[0,0]))
        r = row(dict(type='circle', r=2), plane=f)
        m = dict(stock=dict(type='rect', w=40, h=20, t=6, r=0), draftSketches=[r],
                 operations=[use(r, 'cut', length=4, end='through', node=dict(label='Delik'))])
        m = mesh(m)['model']
        m['draftSketches'][0]['spec']['profile']['r'] = 3
        result = mesh(m)
        self.assertAlmostEqual(result['mesh']['volume'], (800-9*math.pi)*6)
        op = result['model']['operations'][0]
        self.assertEqual((op['end'], op['node']['label'], op['length']), ('through','Delik',4))
        self.assertEqual(op['plane']['stockFace'], f['stockFace'])

    def test_plane_follows_both_extrusion_directions_and_midplane(self):
        for depth, end, initial, new, direction in [(8,'blind',-8,-12,-1), (-8,'blind',8,12,1),
                                                    (8,'mid',-4,-6,-1), (8,'mid',4,6,1)]:
            with self.subTest(initial=initial, end=end):
                r = row()
                face = dict(id=2, normal=[0,0,direction], u=[1,0,0], v=[0,direction,0], origin=[0,0,initial])
                cut = row(dict(type='circle',r=3), 'two', plane=face)
                m = dict(base=use(r, length=depth, end=end), operations=[use(cut,'cut',length=2)],
                         draftSketches=[r,cut])
                saved = mesh(m)['model']
                self.assertIn('baseFace', saved['draftSketches'][1]['spec']['plane'])
                saved['base']['length'] *= 1.5
                built = mesh(saved)
                self.assertAlmostEqual(built['mesh']['volume'], 800*12-18*math.pi)
                frame = built['model']['operations'][0]['plane']
                self.assertEqual(frame['origin'][2], new)
                self.assertEqual(frame, built['model']['draftSketches'][1]['spec']['plane'])
                pts = built['mesh']['draftSketchPaths'][cut['id']][0]
                self.assertTrue(all(abs(p[2]-new) < 1.e-6 for p in pts))
                self.assertEqual(parts.validate(built['model']), built['model'])

    def test_oblique_frame_preserves_in_plane_coordinates(self):
        s = math.sqrt(.5)
        f = dict(id=0, origin=[0,0,0], normal=[0,-s,s], u=[1,0,0], v=[0,s,s])
        base = row(plane=f)
        face = dict(f, id=1, origin=[3,-6*s,6*s])
        cut = row(dict(type='circle',r=2),'two',plane=face)
        m = dict(base=use(base,length=-6), operations=[use(cut,'cut',length=2)],
                 draftSketches=[base,cut])
        m = mesh(m)['model']
        m['base']['length'] = -10
        result = mesh(m)
        self.assertAlmostEqual(result['mesh']['volume'], 8000-8*math.pi)
        a = result['model']['operations'][0]['plane']['origin']
        for actual, expected in zip(a,[3,-10*s,10*s]):
            self.assertAlmostEqual(actual, expected)

    def test_revolution_edge_and_guide(self):
        for kind in ('edge', 'guide'):
            with self.subTest(kind=kind):
                r = row()
                if kind == 'guide':
                    r['spec']['guides']=[dict(kind='center',points=[[-20,-10],[20,-10]])]
                m = dict(base=use(r,kind='revolve',axis='line',angle=180,axisSource=dict(kind=kind,index=0)),
                         draftSketches=[r])
                m = mesh(m)['model']
                d = m['draftSketches'][0]['spec']
                d['profile'] = outline(40,24)
                if kind == 'guide':
                    d['guides'][0]['points'] = [[-20,-12],[20,-12]]
                result = mesh(m)
                self.assertAlmostEqual(result['mesh']['volume'], 40*math.pi*24**2/2, places=5)
                self.assertEqual(result['model']['base']['axisPoints'], d['profile']['points'][:2])
                m['base']['axisSource']['index'] = 99
                with self.assertRaisesRegex(ValueError, "Dönüş ekseni"):
                    parts.validate(m)

    def test_freeform_sheet_uses_source_and_offset(self):
        r = row(dict(type='circle',r=5,x=2,y=3), z=2)
        sheet = dict(type='P',t=2,h=10,r=3,k=.4,sourceDraft=r['id'],linkedDraft=True,
                     outline=dict(profile=outline()))
        m = mesh(dict(sheet=sheet,draftSketches=[r]))['model']
        m['draftSketches'][0]['spec'].update(z=5, profile=dict(type='circle',r=8,x=2,y=3))
        result = mesh(m)
        self.assertTrue(result['model']['sheet']['linkedDraft'])
        self.assertEqual(result['model']['sheet']['w'], 16)
        self.assertAlmostEqual(result['mesh']['volume'], 128*math.pi)
        self.assertAlmostEqual(result['mesh']['bounds'][1][2],5)
        del m['draftSketches']
        with self.assertRaisesRegex(ValueError, "Bağlı eskiz"):
            parts.validate(m)

    def test_invalid_link_does_not_fall_back_to_stale_snapshot(self):
        r = row()
        m = dict(base=use(r, length=5), draftSketches=[r])
        for change in [dict(sourceDraft='@dnotfound'), dict(sourceDraft=[]),
                       dict(linkedDraft='yes'), dict(kind='sweep')]:
            with self.assertRaises(ValueError):
                parts.validate(dict(m,base=dict(m['base'],**change)))
        with self.assertRaises(ValueError):
            parts.validate(dict(m,draftSketches=[]))
        r['spec'] = dict(profile=dict(type='polygon', points=[[0,0],[1,0]]), open=True)
        with self.assertRaisesRegex(ValueError,'açık veya kapalı'):
            parts.validate(m)
        m['base'].pop('linkedDraft')
        self.assertAlmostEqual(mesh(m)['mesh']['volume'],4000)


if __name__ == '__main__':
    unittest.main()
