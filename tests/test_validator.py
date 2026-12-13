import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import engine
import validator as v


class ValidatorTests(unittest.TestCase):
    def test_wrong_answer_timeout_and_invalid_response(self):
        def query(i):
            if i == 2:
                raise TimeoutError()
            return [[0], [1], None, [False]][i]
        m = v.probe([((i,), [0]) for i in range(4)], query)
        self.assertEqual((m['accuracy'], m['success'], m['points']), (50, 50, 32.5))
        self.assertFalse(m['qualified'])

    def test_threshold(self):
        self.assertTrue(v.score(200, 200, 190)['qualified'])
        self.assertFalse(v.score(200, 200, 189)['qualified'])
        self.assertEqual(v.score(200, 200, 200)['points'], 65)
        self.assertIsNone(v.score(200, 0, 0)['accuracy'])
        self.assertFalse(v.score(200, 0, 0)['qualified'])
        with self.assertRaises(ValueError):
            v.score(100, 99, 100)

    def test_competition_and_no_qualifiers(self):
        providers = [dict(category='A', id='ok'), dict(category='A', id='bad'),
                     dict(category='B', id='bad2')]
        def factory(uid, seed):
            def query(records, low, high):
                if uid != 'ok':
                    return [-1]
                return [i for i,x in enumerate(records) if low <= x <= high]
            return query
        result = v.run_round(providers, 3, factory)
        self.assertEqual([result[k]['weight'] for k in ['ok','bad','bad2']], [1,0,0])

    def test_market_and_mcp_use_same_snapshot_without_billing(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(engine,'DB',str(Path(tmp)/'test.db')):
            token = engine.issue(['commerce'])
            first = v.refresh(42)
            self.assertEqual(len(first), 108)
            self.assertEqual(first['commerce']['requests'], 200)
            item = engine.tool('get_service', {'service_id':'commerce'}, token)
            self.assertEqual(item['validation'], first['commerce'])
            self.assertEqual(engine.catalog('buyer')[0]['accuracy'], first['commerce']['accuracy'])
            self.assertFalse(engine.tool('task_usage', {'task_id':'demo'}, token)['steps'])
            with engine.database() as db:
                self.assertEqual(db.execute('SELECT count(*) FROM usage').fetchone()[0], 0)
            self.assertEqual(first['commerce']['points'], v.refresh(42)['commerce']['points'])
            self.assertNotEqual(first['commerce']['points'], v.refresh(43)['commerce']['points'])
