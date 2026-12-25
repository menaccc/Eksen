"""Run the focused geometry, STEP, CAM and file access suites with FreeCAD's Python."""

def main():
    from pathlib import Path
    import os
    import sys
    import unittest

    root = Path(__file__).resolve().parents[1]
    os.chdir(root)
    sys.path[:0] = [str(root), str(root / 'tests')]
    import server
    print('FreeCAD', server.VERSION, flush=True)
    modules = [
        'test_steptransport45', 'test_stepio45', 'test_step42', 'test_stepio',
        'test_exchange', 'test_stl26', 'test_formats5', 'test_localfiles9',
        'test_blank44', 'test_blank_solid44', 'test_eding432', 'test_slicehttp46', 'test_slicer46',
        'test_fill47', 'test_pack47', 'test_printprofiles47', 'test_toolpaths47', 'test_support_finish',
        'test_import_orca48', 'test_motion48', 'test_arcs48',
    ]
    suite = unittest.defaultTestLoader.loadTestsFromNames(modules)
    results = unittest.TextTestRunner(verbosity=2).run(suite)
    return 0 if results.wasSuccessful() else 1


if __name__ == '__main__':
    raise SystemExit(main())
