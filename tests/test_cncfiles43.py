"""Exercise real, isolated files. Simulate disconnects without using a machine."""
import errno
from pathlib import Path
import stat
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

import cncfiles43 as disk


class CncFiles(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.path = self.root / "Tezgâh 1"
        self.path.mkdir()
        self.dest = disk.folder(self.path)
        self.files = [("O0101.cnc", b"%\r\nO0101\r\nM30\r\n%\r\n"),
                      ("02_DELME_TASLAK.cnc", b"(DRAFT)\nM2\n")]

    def contents(self):
        return {p.name: p.read_bytes() for p in self.path.iterdir()}

    def test_preserves_bytes_order_and_unrelated_files(self):
        (self.path / ".eksen-other.tmp").write_bytes(b"other")
        files = self.files + [("a" * 48 + ".cnc", b"test\n")]
        result = disk.publish(self.dest, files)
        self.assertEqual(result, dict(written=[n for n, _ in files], error=""))
        self.assertEqual(self.contents(), {**dict(files), ".eksen-other.tmp": b"other"})

    def test_reject_invalid_names_devices_duplicates_and_empty_data(self):
        for name in ("CON.cnc", "NuL.cnc", "prn.cnc", "aux.cnc", "CoM1.cnc", "LPT9.cnc",
                     "../test.cnc", "c:demo.cnc", "ab.txt.cnc", ".cnc", "a.cnc\n", "x.nc",
                     "a" * 49 + ".cnc", "ö.cnc", "o0101.cnc", None):
            with self.subTest(name=name):
                self.assertTrue(disk.publish(self.dest, self.files + [(name, b"X")])["error"])
        for files in ([], None, [()], [("a.cnc", "")], [("a.cnc", b"")]):
            self.assertTrue(disk.publish(self.dest, files)["error"])
        self.assertEqual(self.contents(), {})

    def test_preflight_checks_all_before_staging(self):
        name = self.files[-1][0].lower()
        (self.path / name).write_bytes(b"other")
        with patch.object(disk.os, "fsync") as sync:
            result = disk.publish(self.dest, self.files)
            sync.assert_not_called()
        self.assertEqual(result["written"], [])
        self.assertIn("zaten var", result["error"])
        self.assertEqual(self.contents(), {name: b"other"})

    def test_atomic_collision_during_publish_keeps_other_file(self):
        commit = disk._commit
        def race(source, target):
            if target.name == self.files[1][0]:
                target.write_bytes(b"other")
            commit(source, target)
        with patch.object(disk, "_commit", race):
            result = disk.publish(self.dest, self.files)
        self.assertEqual(result["written"], [self.files[0][0]])
        self.assertIn(self.files[1][0], result["error"])
        self.assertEqual(self.contents(), {**dict(self.files), self.files[1][0]: b"other"})

    def test_no_finals_if_last_staging_fails(self):
        with patch.object(disk.os, "fsync", side_effect=[None, OSError(errno.ENOSPC, "full")]):
            result = disk.publish(self.dest, self.files)
        self.assertIn("boş alan", result["error"])
        self.assertEqual(result["written"], [])
        self.assertEqual(self.contents(), {})

    def test_removed_and_replaced_device_rejected(self):
        self.path.rename(self.root / "old")
        self.assertTrue(disk.publish(self.dest, self.files)["error"])
        self.path.mkdir()
        self.assertIn("değişti", disk.publish(self.dest, self.files)["error"])
        self.assertEqual(self.contents(), {})

    def test_reparse_parent_and_non_directory_rejected(self):
        with self.assertRaises(ValueError):
            disk.folder(Path("relative"))
        with self.assertRaises(ValueError):
            disk.folder(Path(__file__).resolve())
        original = Path.lstat
        def reparse(path):
            if path == self.path.parent:
                return SimpleNamespace(st_mode=stat.S_IFDIR, st_file_attributes=0x400)
            return original(path)
        with patch.object(Path, "lstat", reparse):
            with self.assertRaises(ValueError):
                disk.folder(self.path)
            self.assertTrue(disk.publish(self.dest, self.files)["error"])
        self.assertEqual(self.contents(), {})

    def test_lost_acknowledgement_leaves_unverified_final(self):
        commit = disk._commit
        def disconnect(source, target):
            commit(source, target)
            raise OSError(errno.EIO, "disconnect")
        with patch.object(disk, "_commit", disconnect):
            result = disk.publish(self.dest, self.files)
        self.assertEqual(result["written"], [])
        self.assertIn(self.files[0][0], result["error"])
        self.assertIn("kalmış olabilir", result["error"])
        self.assertEqual(self.contents(), dict(self.files[:1]))

    def test_corrupted_final_is_not_reported_as_verified_or_deleted(self):
        commit = disk._commit
        def corrupt(source, target):
            commit(source, target)
            target.write_bytes(b"changed")
        with patch.object(disk, "_commit", corrupt):
            result = disk.publish(self.dest, self.files)
        self.assertEqual(result["written"], [])
        self.assertIn("doğrulanamadı", result["error"])
        self.assertEqual(self.contents(), {self.files[0][0]: b"changed"})

    def test_replaced_temporary_not_removed(self):
        def replace(source, target):
            source.rename(self.root / "old.tmp")
            source.write_bytes(b"other")
            raise OSError(errno.EIO, "interrupted")
        with patch.object(disk, "_commit", replace):
            result = disk.publish(self.dest, self.files)
        self.assertEqual(result["written"], [])
        self.assertIn("Geçici dosya", result["error"])
        self.assertEqual(list(self.contents().values()), [b"other"])

    def test_tampered_queued_draft_is_not_published(self):
        verify = disk._verify
        def change_first(path, data, expected=None):
            verify(path, data, expected)
            if data == self.files[0][1]:
                path.write_bytes(b"changed")
        with patch.object(disk, "_verify", change_first):
            result = disk.publish(self.dest, self.files)
        self.assertIn("eşleşmedi", result["error"])
        self.assertEqual(result["written"], [])
        self.assertEqual(self.contents(), {})


if __name__ == "__main__":
    unittest.main()
