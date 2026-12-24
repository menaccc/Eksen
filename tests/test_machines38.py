"""Exercise machine definitions without accessing the user's actual presets."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from pathlib import Path
import sqlite3
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import audit
import documents
import machines38


def request(action, **kw):
    return machines38.handle(dict(action=action, **kw))


def identity(result):
    return dict(id=result['id'], revision=result['revision'])


class MachinePresets(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name) / '.eksen'
        self.path = self.root / 'machines42.sqlite3'
        redirect = patch.object(documents, 'ROOT', self.root)
        redirect.start()
        self.addCleanup(redirect.stop)
        self.base = dict(name='İşleme 1', post='generic', xmin=-85, xmax=105, ymin=-55, ymax=45,
                         zmin=-32, zmax=20, rpm=18000, feed=3500, gap=.5)
        self.profile = dict(self.base, post='grbl', minRpm=1400, maxTool=10, plungeMax=700,
                            holder=dict(diameter=24, stickout=32))

    def test_validation_and_initial_read_do_not_write(self):
        self.assertEqual(request('list'), {'profiles': []})
        cfg = dict(self.profile, name='  İşleme 1 ')
        self.assertEqual(request('validate', profile=cfg), dict(profile=self.profile))
        self.assertEqual(request('validate', profile=self.base), dict(profile=self.base))
        self.assertFalse(self.root.exists())

    def test_update_rename_stale_edits_and_delete(self):
        first = request('save', profile=self.base)
        self.assertRegex(first['id'], '^[a-f0-9]{32}$')
        self.assertEqual(first['revision'], 1)
        self.assertEqual(first['profiles'], [dict(**identity(first), profile=self.base)])
        with self.assertRaisesRegex(ValueError, 'kullanılıyor'):
            request('save', profile=dict(self.base, name='işleme 1'))
        second = request('save', profile=dict(self.profile, name='Atölye 2'))
        with self.assertRaisesRegex(ValueError, 'kullanılıyor'):
            request('save', **identity(first), profile=second['profile'])
        renamed = request('save', **identity(first), profile=dict(self.profile, name='Atölye 3'))
        self.assertEqual(renamed['id'], first['id'])
        self.assertEqual(renamed['revision'], 2)
        self.assertEqual(len(renamed['profiles']), 2)
        with self.assertRaisesRegex(ValueError, 'yenileyip'):
            request('save', profile=self.profile, **identity(first))
        with self.assertRaisesRegex(ValueError, 'yenileyip'):
            request('delete', **identity(first))
        self.assertEqual(request('list')['profiles'], renamed['profiles'])
        self.assertEqual(request('delete', **identity(renamed))['profiles'],
                         [dict(**identity(second), profile=second['profile'])])
        with self.assertRaisesRegex(ValueError, 'yenileyip'):
            request('save', profile=self.profile, **identity(renamed))
        self.assertEqual(request('delete', **identity(second)), dict(profiles=[]))

    def test_two_writers_one_revision(self):
        first = request('save', profile=self.profile)
        def edit(rpm):
            try:
                return request('save', profile=dict(self.profile, rpm=rpm), **identity(first))
            except ValueError as exc:
                self.assertIn('yenileyip', str(exc))
        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(edit, [12000, 15000]))
        winner, = [result for result in results if result]
        self.assertEqual(winner['revision'], 2)
        self.assertEqual(request('list')['profiles'], winner['profiles'])

    def test_count_limit_still_allows_edits(self):
        with patch.object(machines38, 'MAX_PROFILES', 1):
            first = request('save', profile=self.base)
            with self.assertRaisesRegex(ValueError, 'En fazla'):
                request('save', profile=dict(self.base, name='Başka'))
            self.assertEqual(request('save', profile=self.profile, **identity(first))['revision'], 2)

    def test_validation_does_not_weaken_or_ignore_bad_fields(self):
        first = request('save', profile=self.profile)
        for key in self.base:
            with self.subTest(key=key), self.assertRaises(ValueError):
                request('validate', profile={k:v for k,v in self.profile.items() if k != key})
        for key, choices in {
            'name': [None, '  ', 'a' * 65, '<script>', 'x\nG0 X1', '\u202e', []],
            'post': [None, 'G0', ['grbl'], 'unsupported'],
            'xmin': [True, '1', None, 105, float('nan'), float('-inf')],
            'ymax': [-56], 'zmin': [21], 'rpm': [0], 'feed': [False], 'gap': [-1],
            'minRpm': [-1, 18001, None], 'maxTool': [0, False, 10001], 'plungeMax': [0, 3501],
            'holder': [None, {}, {'diameter': 2}, {'diameter': -1, 'stickout': 24},
                       dict(self.profile['holder'], command='M3')],
            'gcode': ['M30'], 'bars': [[]], 'format': [{}], 'safe': [1], 'op': ['face']
        }.items():
            for value in choices:
                with self.subTest(key=key, value=value), self.assertRaises(ValueError):
                    request('save', **identity(first), profile=dict(self.profile, **{key:value}))
        self.assertEqual(request('list')['profiles'], first['profiles'])

    def test_controller_metadata_and_iso_allowlist(self):
        from posts38 import settings
        for post in audit.POSTS:
            with self.subTest(post=post):
                cfg = dict(self.profile, post=post)
                if post == 'iso':
                    with self.assertRaises(ValueError):
                        request('validate', profile=cfg)
                    with self.assertRaises(ValueError):
                        request('validate', profile=dict(cfg, format=dict(raw='M30')))
                    cfg['format'] = settings({})
                elif post in audit.controllers39.FAMILIES:
                    with self.assertRaises(ValueError):
                        request('validate', profile=cfg)
                    cfg['programNumber'] = 1234
                    if post == 'heidenhain_tnc640': cfg['toolNumber'] = 12
                self.assertEqual(request('validate', profile=cfg)['profile'], cfg)
                if post != 'generic':
                    del cfg['holder']
                    with self.assertRaises(ValueError):
                        request('validate', profile=cfg)

    def test_bad_request_shapes_do_not_write(self):
        uid = 'b' * 32
        for payload in (None, [], {}, dict(action='load'), dict(action='list', path='../'),
                        dict(action='delete'), dict(action='delete', id=uid, revision=True),
                        dict(action='delete', id=uid, revision=2**70),
                        dict(action='delete', id='invalid', revision=1),
                        dict(action='save', profile=self.base, revision=1),
                        dict(action='save', profile=self.base, id=uid),
                        dict(action='validate', id=uid, revision=1, profile=self.base)):
            with self.subTest(payload=payload), self.assertRaises(ValueError):
                machines38.handle(payload)
        self.assertFalse(self.root.exists())

    def test_corrupt_entry_rolls_back_an_unrelated_save(self):
        request('save', profile=self.base)
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute("UPDATE machines SET body='{}'")
        with self.assertRaises(ValueError):
            request('list')
        with self.assertRaises(ValueError):
            request('save', profile=dict(self.base, name='Diğer'))
        with closing(sqlite3.connect(self.path)) as db:
            self.assertEqual(db.execute('SELECT count(*) FROM machines').fetchone()[0], 1)
