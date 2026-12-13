import unittest,sys,json,subprocess,threading
from urllib.request import Request,urlopen
from pathlib import Path
from unittest.mock import patch
from engine import search,tool,FAULTS,MINERS
from server import ThreadingHTTPServer,UI

class Market(unittest.TestCase):
    def test_normal(self):
        s=search({})
        self.assertEqual([p['unit'] for p in s['offers']],[34,39,36])
        self.assertEqual(s['offers'][0]['total'],17000)
        self.assertEqual(s['digest'],search({})['digest'])
        self.assertAlmostEqual(sum(s['weights'].values()),1)
        self.assertAlmostEqual(sum(m['reward'] for m in s['nodes']),100)
        self.assertAlmostEqual(s['platform']+sum(m['service'] for m in s['nodes']),s['fee'])
    def test_router(self):
        for policy,uid in [('速度优先',2),('质量优先',4),('费用优先',1)]:
            s=search(dict(strategy=policy))
            self.assertEqual(s['offers'][0]['uid'],uid)
            self.assertEqual(s['weights'],search({})['weights'])
    def test_attacks(self):
        for fault in FAULTS[1:]:
            s=search(dict(fault=fault))
            self.assertEqual(s['weights']['1'],0)
            self.assertEqual(s['offers'][0]['uid'],4)
            with self.assertRaises(ValueError):tool('request_quote',dict(sku='NB01',fault=fault))
    def test_reference(self):
        with patch.dict(MINERS[0],items=[['FAKE','商品','白色',100,1,1,1,1,500]]):
            self.assertEqual(search({})['weights']['1'],0)
    def test_none(self):
        s=search(dict(max_price=5))
        self.assertFalse(s['offers'])
        self.assertEqual(sum(n['reward'] for n in s['nodes'])+s['fee'],0)
    def test_validation(self):
        for args in [dict(quantity=True),dict(quantity=-1),dict(days=0),dict(color='red'),dict(foo='x')]:
            with self.assertRaises(ValueError):search(args)
    def test_tier(self):
        self.assertEqual(tool('request_quote',dict(sku='NB01',quantity=1000,logo=False))['offer']['total'],30000)
    def test_stdio(self):
        req=[('initialize',{}),('notifications/initialized',{}),('tools/list',{})]
        req.extend(('tools/call',dict(name=t,arguments=a)) for t,a in [
            ('search_products',{}),('get_product_details',dict(sku='NB01')),('request_quote',dict(sku='NB01'))])
        lines=[json.dumps(dict(jsonrpc='2.0',method=m,params=p,**({'id':i} if i!=1 else {}))) for i,(m,p) in enumerate(req)]
        out=subprocess.check_output([sys.executable,'server.py','--stdio'],input='\n'.join(lines),text=True)
        rows=[json.loads(x)['result'] for x in out.splitlines()]
        self.assertEqual(len(rows),5)
        self.assertEqual(len(rows[1]['tools']),3)
        self.assertEqual(rows[-1]['structuredContent']['offer']['unit'],34)
    def test_web(self):
        with ThreadingHTTPServer(('127.0.0.1',0),UI) as srv:
            threading.Thread(target=srv.serve_forever,daemon=True).start()
            try:
                base='http://127.0.0.1:%s/'%srv.server_port
                for path in ['','app.js','network.js','style.css','mark.svg','config']:
                    with urlopen(base+path) as res:self.assertTrue(res.read())
                with urlopen(Request(base+'call',b'{"name":"search_products"}',{'Content-Type':'application/json'})) as res:
                    self.assertEqual(json.load(res)['digest'],search({})['digest'])
            finally:srv.shutdown()
