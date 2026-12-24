"""DOS-039 – isolated settings storage and import validation."""
from contextlib import closing
from pathlib import Path
import sqlite3
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import documents
import settings9

DEFAULT = dict(start='sketch', w=120, h=80, t=12, d=100, style='edges', grid=True,
               shadow=True, scene='white', zoom=1, reverse=False, precision=2, view='iso',
               template='A3', projection='1', notice=3300)


def get():
    return settings9.handle(dict(op='get'))['system']


def submit(value, op='put'):
    return settings9.handle(dict(op=op, group='system', value=value))['system']


class SystemSettings(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name) / '.eksen'
        self.dbfile = self.root / 'preferences.sqlite3'
        overrides = patch.object(documents, 'ROOT', self.root)
        overrides.start()
        self.addCleanup(overrides.stop)

    def test_first_read_and_validate_never_write(self):
        self.assertEqual(get(), DEFAULT)
        get()['zoom'] = .5
        changed = dict(DEFAULT, scene='sand', notice=1000)
        self.assertEqual(submit(changed, 'validate'), changed)
        self.assertEqual(get(), DEFAULT)
        self.assertFalse(self.root.exists())

    def test_boundaries_and_persistence(self):
        first = dict(DEFAULT, start='empty', w=1, h=2000, d=1.75, t=2000, style='wire',
                     grid=False, shadow=False, reverse=True, zoom=.25, precision=0, scene='studio',
                     view='right', template='A2', projection='3', notice=10000)
        second = dict(first, zoom=4, precision=6, start='plate', w=2000, h=1, d=2000,
                      t=1, view='front', template='A4', notice=1000)
        for obj in [first, second, DEFAULT]:
            self.assertEqual(submit(obj), obj)
            timestamp = self.dbfile.stat().st_mtime_ns
            self.assertEqual(get(), obj)
            self.assertEqual(self.dbfile.stat().st_mtime_ns, timestamp)
        for field, choices in [('style', ['edges', 'shade', 'clean', 'hidden', 'wire', 'toon']),
                               ('view', ['top', 'iso']), ('scene', ['slate', 'white']),
                               ('start', ['sample', 'disc'])]:
            for choice in choices:
                self.assertEqual(settings9.validate(dict(DEFAULT, **{field: choice}))[field], choice)

    def test_invalid_schema_and_types_preserve_last_good_value(self):
        stored = submit(dict(DEFAULT, grid=False))
        for field, invalid in {
            'w': [0, -2, True, 2000.1, '1'], 'd': [float('inf'), None, .99],
            't': [float('nan'), False], 'h': [2001], 'grid': [1], 'shadow': ['false'],
            'reverse': [0], 'precision': [-1, 7, 3.0, True], 'zoom': [0, .249, 4.1, True],
            'notice': [999, 10001, 2100.0], 'style': ['raw', []], 'view': ['diagonal'],
            'projection': [3, '2'], 'template': ['A0'], 'scene': ['gray'], 'start': ['other']
        }.items():
            for value in invalid:
                with self.subTest(field=field, value=value), self.assertRaises(ValueError):
                    submit(dict(DEFAULT, **{field: value}))
        incomplete = DEFAULT.copy()
        del incomplete['grid']
        for value in (incomplete, {}, None, [], dict(DEFAULT, bad=True)):
            with self.assertRaises(ValueError):
                submit(value, 'validate')
        self.assertEqual(get(), stored)

    def test_request_restrictions(self):
        for req in (None, {}, [], {'op': 'put'}, {'op': 'get', 'path': '../x'},
                    {'op': 'put', 'group': 'other', 'value': DEFAULT},
                    {'op': 'put', 'group': 'system', 'value': DEFAULT, 'id': 1}):
            with self.assertRaises(ValueError):
                settings9.handle(req)
        self.assertFalse(self.root.exists())

    def test_separate_rows_and_atomic_failure(self):
        old = submit(dict(DEFAULT, start='disc'))
        with closing(sqlite3.connect(self.dbfile)) as db, db:
            db.execute("INSERT INTO preferences VALUES ('other','unchanged')")
            db.execute("CREATE TRIGGER stop BEFORE INSERT ON preferences BEGIN SELECT RAISE(ABORT,'test'); END")
        with self.assertRaises(ValueError):
            submit(DEFAULT)
        self.assertEqual(get(), old)
        with closing(sqlite3.connect(self.dbfile)) as db, db:
            db.execute("DROP TRIGGER stop")
        submit(DEFAULT)
        with closing(sqlite3.connect(self.dbfile)) as db:
            self.assertEqual(db.execute("SELECT value FROM preferences WHERE category='other'").fetchone(),
                             ('unchanged',))

    def test_reject_bad_storage_and_corrupt_values(self):
        self.root.mkdir()
        self.dbfile.mkdir()
        with self.assertRaises(ValueError):
            get()
        with self.assertRaises(ValueError):
            submit(DEFAULT)
        self.dbfile.rmdir()
        submit(DEFAULT)
        with closing(sqlite3.connect(self.dbfile)) as db, db:
            db.execute("UPDATE preferences SET value='{}'")
        with self.assertRaises(ValueError):
            get()


if __name__ == '__main__':
    unittest.main()
