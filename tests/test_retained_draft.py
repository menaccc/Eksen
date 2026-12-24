"""Source sketches stay available even when a feature removes their pick point."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import App, compute

# FreeCAD may reset __main__ as it starts up.
import copy
import json
import math
from pathlib import Path
import tempfile
import unittest
import parts


def plate(bottom=False, add=False):
    sign = -1 if bottom else 1
    plane = dict(id=7, origin=[0, 0, -3 if bottom else 0], normal=[0, 0, sign],
                 u=[1, 0, 0], v=[0, sign, 0],
                 stockFace=dict(side='bottom' if bottom else 'top', at=[12, 9]))
    draft = dict(id='@dsource', name='Eskiz 1', spec=dict(plane=plane,
                 profile=dict(type='circle', x=12, y=9*sign, r=3)))
    op = dict(copy.deepcopy(draft['spec']), kind='extrude', sourceDraft=draft['id'],
              mode='add' if add else 'cut', length=-2 if add else 2)
    return dict(stock=dict(type='rect', w=60, h=40, t=3, r=0), features=[],
                draftSketches=[draft], operations=[op])


def mesh(m):
    return compute('mesh', dict(model=m), True)


class RetainedDraft(unittest.TestCase):
    def test_pick_rebased_before_add_and_cut(self):
        for bottom in (True, False):
            for add in (True, False):
                with self.subTest(bottom=bottom, add=add):
                    m = plate(bottom, add)
                    m['stock']['t'] = 7
                    before = copy.deepcopy(m)
                    result = mesh(m)
                    self.assertEqual(before, m)
                    saved = result['model']
                    self.assertEqual(saved['operations'][0]['sourceDraft'], '@dsource')
                    self.assertEqual(saved['draftSketches'], parts.validate(before)['draftSketches'])
                    pts = result['mesh']['draftSketchPaths']['@dsource'][0]
                    self.assertGreater(len(pts), 5)
                    self.assertTrue(all(p[2] == (-7 if bottom else 0) for p in pts))
                    self.assertAlmostEqual(result['mesh']['volume'], 60*40*7 + (1 if add else -1)*18*math.pi, places=6)
                    self.assertEqual(mesh(json.loads(json.dumps(saved)))['model'], saved)

    def test_unrelated_drafts_do_not_skip_support_checks(self):
        m = plate()
        extra = copy.deepcopy(m['draftSketches'][0])
        extra.update(id='@dother', name='Başka eskiz')
        m['draftSketches'].append(extra)
        with self.assertRaisesRegex(ValueError, 'Başka eskiz.*artık seçilen noktada yok'):
            mesh(m)
        m = plate()
        m['features'].append(dict(type='hole', id='early', x=12, y=9, d=2, through=True))
        with self.assertRaisesRegex(ValueError, 'artık seçilen noktada yok'):
            mesh(m)

    def test_source_deletion_and_detached_geometry(self):
        m = plate()
        original = mesh(m)
        m['draftSketches'][0]['spec']['profile']['r'] = 1
        self.assertEqual(original['mesh']['volume'], mesh(m)['mesh']['volume'])
        del m['draftSketches']
        result = mesh(m)
        self.assertNotIn('sourceDraft', result['model']['operations'][0])
        self.assertEqual(original['mesh']['volume'], result['mesh']['volume'])

    def test_base_and_sheet_record_the_source_only_while_present(self):
        profile = dict(type='polygon', points=[[2, 3], [12, 3], [12, 13], [2, 13]])
        row = dict(id='@dsource', name='Eskiz 1', spec=dict(profile=profile))
        for kind in ('extrude', 'revolve', 'sheet'):
            key = 'sheet' if kind == 'sheet' else 'base'
            spec = (dict(type='P', w=10, length=10, t=2, r=3, k=.4, h=40)
                    if key == 'sheet' else dict(kind=kind, mode='base', profile=profile))
            spec['sourceDraft'] = row['id']
            m = {key: spec, 'draftSketches': [row]}
            saved = mesh(m)['model']
            self.assertEqual(saved[key]['sourceDraft'], row['id'])
            del saved['draftSketches']
            self.assertNotIn('sourceDraft', mesh(saved)['model'][key])

    def test_fcstd_keeps_exactly_one_hidden_source(self):
        blob = compute('export', dict(model=plate(), fmt='fcstd'), True)
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)/'Source.FCStd'
            path.write_bytes(blob)
            doc = App.openDocument(str(path))
            try:
                rows = [o for o in doc.Objects if getattr(o, 'EksenSketchId', None) == '@dsource']
                self.assertEqual(len(rows), 1)
                self.assertEqual(rows[0].GeometryCount, 1)
                self.assertFalse(rows[0].Visibility)
            finally:
                App.closeDocument(doc.Name)


if __name__ == '__main__':
    unittest.main()
