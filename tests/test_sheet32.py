from pathlib import Path
import sys, unittest, math
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import App
import sheet


class SheetChecks(unittest.TestCase):
    def test_bend_distances_and_net_area(self):
        s = dict(type='U', w=100, length=60, t=2, r=3, h=30, k=.4,
                 holes=[dict(kind='circle', panel='web', x=9, y=18, d=8, l=8),
                        dict(kind='circle', panel='right', x=5, y=33, d=4, l=4)])
        r = sheet.request(dict(model=dict(sheet=s)))
        self.assertEqual(r['loops'],3)
        self.assertAlmostEqual(r['area'],r['width']*60-math.pi*20)
        self.assertEqual([x['side'] for x in r['bendGaps32']],['right','left'])
        self.assertAlmostEqual(r['bendGaps32'][0]['gap'],3)
        self.assertAlmostEqual(r['bendGaps32'][1]['gap'],5)

    def test_flat_sheet_has_no_bend_zone(self):
        s=dict(type='P', w=100, length=55, t=2, r=3, h=20,k=.4)
        r=sheet.request(dict(model=dict(sheet=s)))
        self.assertEqual(r['bendGaps32'],[])
        self.assertAlmostEqual(r['cutLength'],310)

