"""Profile-local Eksen documents. No FreeCAD installation or user profile needed."""
import sys
import unittest
import tempfile
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import documents


class TestDocuments(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name) / '.eksen'
        override = patch.object(documents, "ROOT", self.root)
        override.start()
        self.addCleanup(override.stop)

    def write(self, kind, name, token='a'*32):
        p = {"version": 5, "name": name, "model": {"stock": {"type": "disc", "w": 20, "t": 4}}}
        return documents.handle(dict(op='write', kind=kind, name=name, token=token, project=p))['items']

    def test_default_off(self):
        self.assertEqual(documents.handle(dict(op='list')), dict(items=[], remember=False, backups=0))
        self.assertFalse(self.root.exists())
        self.assertEqual(self.write('recent', 'Örnek'), [])
        self.assertEqual(self.write('recovery', 'Örnek'), [])

    def test_templates(self):
        item = self.write('template', 'Ölçü')[0]
        with self.assertRaises(ValueError):
            self.write('template', 'ÖLÇÜ')
        args = dict(kind='template', id=item['id'])
        self.assertEqual(documents.handle(dict(op='read', **args))['project']['name'], 'Ölçü')
        self.assertEqual(documents.handle(dict(op='delete', **args))['items'], [])
        with self.assertRaises(ValueError):
            documents.handle(dict(op='read', **args))

    def test_quota(self):
        with patch.object(documents, "LIMIT", 130):
            self.write('template', 'A')
            with self.assertRaises(ValueError):
                self.write('template', 'B')
            self.assertEqual(documents.handle(dict(op='list'))['items'][0]['name'], 'A')

    def test_recovery_and_recent(self):
        documents.handle(dict(op='settings', remember=True, backups=2))
        for n in range(9):
            items = self.write('recent', 'Örnek '+str(n))
        self.assertEqual(len(items), 8)
        self.write('recent', 'Örnek 8')
        self.write('recovery', 'A')
        self.write('recovery', 'B')
        items = self.write('recovery', 'C')
        self.assertEqual([(x['name'], x['pending']) for x in items[:2]], [('C', True), ('B', False)])
        self.assertEqual(len(items), 10)
        saved = documents.handle(dict(op='saved', token='a'*32))
        self.assertFalse(any(x['pending'] for x in saved['items']))
        documents.handle(dict(op='settings', remember=False, backups=0))
        self.assertEqual(len(documents.handle(dict(op='clear', kind='recent'))['items']), 2)
        self.assertEqual(documents.handle(dict(op='clear', kind='recovery'))['items'], [])

    def test_untrusted_input(self):
        for data in [dict(op='read', kind='../', id=1), dict(op='read', kind='template', id='file'),
                     dict(op='saved', token='..'), dict(op='settings', remember=True, backups=11),
                     dict(op='clear', kind='unknown')]:
            with self.assertRaises(ValueError):
                documents.handle(data)
        self.write('template', '../untrusted')
        self.assertFalse((self.root.parent/'untrusted').exists())


if __name__ == '__main__':
    unittest.main()
