"""Exercise the real entry point with FreeCAD's own Python interpreter."""
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


ROOT = Path(__file__).resolve().parents[1]
HOOK = """
import sys

class NativeInit:
    def find_spec(self, fullname, path=None, target=None):
        if fullname == 'FreeCAD':
            sys.meta_path.remove(self)
            main = vars(sys.modules['__main__'])
            for key in ('argparse', 'queue', 'secrets'):
                main.pop(key, None)
            print('FreeCAD init hook ran', file=sys.stderr)
        return None  # Continue to load the real native module.

sys.meta_path.insert(0, NativeInit())
"""


class TestStartup(unittest.TestCase):
    def test_native_init_can_remove_main_globals(self):
        # The hook must affect only the child, leaving the test process intact.
        with tempfile.TemporaryDirectory() as tmp:
            (Path(tmp) / 'sitecustomize.py').write_text(HOOK, encoding='ascii')
            paths = [tmp] + ([os.environ['PYTHONPATH']] if os.getenv('PYTHONPATH') else [])
            result = subprocess.run(
                [sys.executable, '-B', '-s', 'server.py', '--help'], cwd=ROOT,
                env=dict(os.environ, PYTHONPATH=os.pathsep.join(paths)),
                capture_output=True, timeout=60)
        self.assertIn(b'FreeCAD init hook ran', result.stderr)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn(b'--no-browser', result.stdout)
        self.assertIn(b'--port', result.stdout)


if __name__ == '__main__':
    unittest.main()
