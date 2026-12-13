import unittest
from unittest.mock import patch

import subnet_lab as lab


class SubnetTests(unittest.TestCase):
    def test_weight_and_holdout(self):
        stats = lab.evaluate(42, 200, ['first', 'full', 'bounded', 'stale'])['stats']
        self.assertEqual(stats['first']['correct'], 188)
        self.assertEqual(stats['first']['weight'], 0)
        self.assertEqual(stats['stale']['errors'], {'nonce': 200})
        self.assertAlmostEqual(sum(s['weight'] for s in stats.values()), 1)
        self.assertAlmostEqual(stats['bounded']['weight'], .5375, places=4)
        hold = lab.evaluate(43, 200, ['stock_first', 'bounded'])['stats']
        self.assertTrue(all(s['correct'] == 200 for s in hold.values()))
        ratio = hold['bounded']['avg_musd'] / hold['stock_first']['avg_musd']
        self.assertAlmostEqual(1 - ratio, .5124, places=4)

    def test_correct_answer_requires_evidence_and_budget(self):
        q = dict(qty=1, days=2, cap_cents=200, unit_cents={'A': 100}, nonce='fresh')
        backend = {'A': dict(stock=1, ship=(1, 5))}
        truth = lab.reference(q, backend)
        with patch.object(lab, 'solve', return_value=truth):
            self.assertEqual(lab.trial(q, backend, 'full', truth)['score'], 0)
        with patch.object(lab, 'LIMIT', 4):
            result = lab.trial(q, backend, 'full', truth)
            self.assertEqual(result['reason'], 'budget')
            self.assertEqual(result['score'], 0)
