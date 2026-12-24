"""DOS-011 – exercise the actual file bytes and an isolated persistent recent list."""
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import documents
import localfiles9 as files


def request(op='list', token=None):
    return files.handle({'op': op, **({'id': token} if token else {})})


class RecentFiles(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.folder = Path(temp.name).resolve()
        for override in (patch.object(documents, 'ROOT', self.folder / '.eksen'),
                         patch.object(files, '_session', {})):
            override.start()
            self.addCleanup(override.stop)

    def enable(self, enabled=True):
        documents.handle(dict(op='settings', remember=enabled, backups=0))

    def select(self, path):
        with patch.object(files, 'pick', return_value=str(path)):
            return request('pick')

    def source(self, name, data=b'v1'):
        path = self.folder / name
        path.write_bytes(data)
        return path

    def test_default_off_cancel_and_live_bytes(self):
        self.assertEqual(request(), {'items': []})
        self.assertFalse(documents.ROOT.exists())
        with patch.object(files, 'pick', return_value=None):
            self.assertEqual(request('pick'), {'cancelled': True})
        f = self.source('Pim ölçüsü.eksen')
        row = self.select(f)
        self.assertRegex(row['id'], '^[a-f0-9]{32}$')
        self.assertEqual((row['name'], row['path'], row['size']), (f.name, str(f), 2))
        self.assertEqual(request('remember', row['id']), {'items': []})
        self.assertFalse(documents.ROOT.exists())
        self.assertEqual(request('bytes', row['id']), b'v1')
        f.write_bytes(b'New bytes')
        self.assertEqual(request('bytes', row['id']), b'New bytes')

    def test_restart_reopen_missing_and_clear(self):
        self.enable()
        a, b = self.source('Göbek.eksen'), self.source('Flanş.STP')
        t1 = self.select(a)['id']
        t2 = self.select(b)['id']
        for token in [t1, t2, t1]:
            request('remember', token)
        files._session.clear()
        rows = request()['items']
        self.assertEqual([x['id'] for x in rows], [t1, t2])
        self.assertGreaterEqual(rows[0]['timestamp'], rows[1]['timestamp'])
        a.write_bytes(b'v3')
        self.assertEqual(request('bytes', t1), b'v3')
        b.unlink()
        self.assertTrue(request()['items'][1]['unavailable'])
        with self.assertRaises(ValueError):
            request('bytes', t2)
        b.write_bytes(b'restored')
        self.assertFalse(request()['items'][1]['unavailable'])
        self.assertEqual(request('bytes', t2), b'restored')
        self.enable(False)
        self.assertEqual(request('remember', self.select(self.source('C.STEP'))['id'])['items'][0]['id'], t1)
        self.assertEqual(len(request('forget', t2)['items']), 1)
        self.assertEqual(request('clear'), {'items': []})
        self.assertEqual(request('bytes', t1), b'v3')
        self.assertEqual(b.read_bytes(), b'restored')
        files._session.clear()
        with self.assertRaises(ValueError):
            request('bytes', t1)

    def test_bound_dedup_and_same_names(self):
        self.enable()
        for i in range(34):
            token = self.select(self.source(str(i) + '.StL'))['id']
            request('remember', token)
        files._session.clear()
        t = self.select(self.folder / '12.StL')['id']
        self.assertEqual(request('remember', t)['items'][0]['id'], t)
        rows = request()['items']
        self.assertEqual(len(rows), 32)
        self.assertEqual(len({x['path'] for x in rows}), 32)
        self.assertEqual(rows[-1]['name'], '2.StL')
        (self.folder / 'yeni').mkdir()
        additional = self.select(self.source('yeni/12.StL'))['id']
        rows = request('remember', additional)['items']
        self.assertEqual(rows[1]['name'], rows[0]['name'])
        self.assertNotEqual(rows[0]['path'], rows[1]['path'])

    def test_selection_limits_and_bad_requests(self):
        for ext in ('step', 'stp', 'stl', 'brep', 'brp', 'igs', 'iges', 'eksen', 'dxf', 'json'):
            valid = self.source('model.' + ext)
            self.assertEqual(request('bytes', self.select(valid)['id']), b'v1')
        for bad in [None, [], {}, {'op':'pick', 'path':str(valid)}, {'op':'bytes', 'id':str(valid)},
                    {'op':'bytes', 'id':'f' * 32}, {'op':'list', 'payload':{}}, {'op':'remove'}]:
            with self.assertRaises(ValueError):
                files.handle(bad)
        for name in ['f.txt', 'f.', 'f.eksen.bak']:
            with self.assertRaises(ValueError):
                self.select(self.source(name))
        for size in [0, 2**20 + 1]:
            with self.assertRaises(ValueError):
                self.select(self.source('x.dxf', b'a' * size))
        with self.assertRaises(ValueError):
            self.select(self.folder / 'absent.eksen')

    @unittest.skipIf(os.name == 'nt', 'Windows symlinks require OS privileges')
    def test_replaced_symlink(self):
        self.enable()
        f = self.source('source.json')
        token = self.select(f)['id']
        request('remember', token)
        f.unlink()
        f.symlink_to(self.source('other.json'))
        with self.assertRaises(ValueError):
            self.select(f)
        with self.assertRaises(ValueError):
            request('bytes', token)
        self.assertTrue(request()['items'][0]['unavailable'])

    def test_native_result_decode(self):
        with patch.object(files.subprocess, 'run') as run:
            run.return_value.stdout = 'D:/parça/İğne.stp'.encode()
            self.assertEqual(files.pick(), 'D:/parça/İğne.stp')
            run.return_value.stdout = b''
            self.assertIsNone(files.pick())


if __name__ == '__main__':
    unittest.main()
