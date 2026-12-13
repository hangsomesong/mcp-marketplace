import unittest,sys,json,subprocess,threading,tempfile
from urllib.request import Request,urlopen
from urllib.error import HTTPError
from pathlib import Path
from unittest.mock import patch
import engine
from engine import tool,publish,FAULTS,CATEGORIES,SEEDS,STRATEGIES
from server import ThreadingHTTPServer,UI

listing=dict(id='demo-test',name='物流',category=CATEGORIES[0],description='查询物流',
             owner='Test',example='AB',sample='运输中',method='track',base=3)

class Market(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        db=patch.object(engine,'DB',str(Path(tmp.name)/'test.db'))
        db.start()
        self.addCleanup(db.stop)
    def invoke(self,service='rail',**args):
        return tool('invoke_service',dict(service_id=service,query='上海到杭州',**args))
    def test_discovery(self):
        self.assertEqual(len(tool('list_services',{})['services']),24)
        self.assertEqual(len(CATEGORIES),8)
        self.assertEqual(len(tool('list_services',{'keyword':'购票'})['services']),6)
        for category in CATEGORIES:
            self.assertEqual(len(tool('list_services',dict(category=category))['services']),3)
    def test_conservation(self):
        for s in SEEDS:
            for policy in STRATEGIES:
                result=self.invoke(s['id'],strategy=policy)
                self.assertAlmostEqual(sum(n['weight'] for n in result['nodes']),1,places=6)
                self.assertAlmostEqual(sum(n['points'] for n in result['nodes']),100)
                self.assertAlmostEqual(sum(n['income'] for n in result['nodes'])+result['platform'],result['fee'])
    def test_faults(self):
        for fault in FAULTS[1:]:
            s=self.invoke(fault=fault,strategy='最低费用')
            self.assertEqual(s['nodes'][0]['weight'],0)
            self.assertEqual(s['nodes'][0]['income'],0)
            self.assertEqual(s['selected']['uid'],3)
    def test_route(self):
        self.assertEqual(self.invoke(strategy='最低费用')['fee'],4)
        self.assertEqual(self.invoke(strategy='最快响应')['selected']['uid'],2)
        self.assertEqual(self.invoke(strategy='最高质量')['selected']['uid'],3)
        self.assertEqual(self.invoke(),self.invoke())
    def test_free(self):
        self.assertEqual(self.invoke('web',strategy='最低费用')['fee'],0)
    def test_publish(self):
        publish(listing)
        self.assertEqual(tool('get_service',dict(service_id=listing['id']))['base'],3)
        self.assertEqual(self.invoke(listing['id'])['output'],'运输中')
        with self.assertRaises(ValueError):publish(listing)
        with self.assertRaises(ValueError):publish(dict(listing,id='rail'))
    def test_no_nodes(self):
        publish(listing)
        s=self.invoke('demo-test',fault='节点离线')
        self.assertIsNone(s['selected'])
        self.assertEqual(s['fee']+s['nodes'][0]['points'],0)
    def test_invalid(self):
        for args in [dict(base=-1),dict(id='<>'),dict(category='其他'),dict(base=True)]:
            with self.assertRaises(ValueError):publish(dict(listing,**args))
        with self.assertRaises(ValueError):self.invoke('unknown')
        with self.assertRaises(ValueError):self.invoke(strategy='无效')
        with self.assertRaises(ValueError):tool('invoke_service',{})
    def test_stdio(self):
        req=[('initialize',{}),('notifications/initialized',{}),('tools/list',{})]
        req.extend(('tools/call',dict(name=t,arguments=a)) for t,a in [
            ('list_services',{}),('get_service',dict(service_id='rail')),
            ('invoke_service',dict(service_id='rail',query='demo'))])
        lines=[json.dumps(dict(jsonrpc='2.0',method=m,params=p,**({'id':i} if i!=1 else {}))) for i,(m,p) in enumerate(req)]
        out=subprocess.check_output([sys.executable,'server.py','--stdio'],input='\n'.join(lines),text=True,
                                    env={**engine.os.environ,'MARKET_DB':engine.DB})
        rows=[json.loads(x)['result'] for x in out.splitlines()]
        self.assertEqual(len(rows),5)
        self.assertEqual(len(rows[1]['tools']),3)
        self.assertEqual(rows[-1]['structuredContent']['service_id'],'rail')
    def test_web(self):
        with ThreadingHTTPServer(('127.0.0.1',0),UI) as srv:
            threading.Thread(target=srv.serve_forever,daemon=True).start()
            try:
                base='http://127.0.0.1:%s/'%srv.server_port
                for path in ['','app.js','network.js','style.css','mark.svg','config']:
                    with urlopen(base+path) as res:self.assertTrue(res.read())
                def post(path,data,origin):
                    with urlopen(Request(base+path,json.dumps(data).encode(),
                                 {'Content-Type':'application/json','Origin':origin})) as res:return json.load(res)
                with self.assertRaises(HTTPError):post('publish',listing,'https://example.com')
                self.assertEqual(post('publish',listing,base[:-1])['id'],'demo-test')
                self.assertEqual(len(post('call',{'name':'list_services'},base[:-1])['services']),25)
            finally:srv.shutdown()
