import unittest,sys,json,subprocess,threading,tempfile,os
from concurrent.futures import ThreadPoolExecutor
from urllib.request import Request,urlopen
from urllib.error import HTTPError
from pathlib import Path
from unittest.mock import patch
import engine
from engine import tool,publish,issue
from server import ThreadingHTTPServer,UI

class Market(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        db=patch.object(engine,'DB',str(Path(tmp.name)/'test.db'))
        db.start()
        self.addCleanup(db.stop)
        self.token=issue(['rail','commerce','weather'])
    def invoke(self,**kw):
        args=dict(service_id='rail',task_id='run',step_id='a',query='上海到杭州')
        args.update(kw)
        return tool('invoke_service',args,self.token)
    def usage(self):
        return tool('task_usage',{'task_id':'run'},self.token)
    def test_market(self):
        self.assertEqual(len(engine.listings()),108)
        self.assertEqual(len(engine.CATEGORIES),18)
        self.assertEqual(len(tool('list_services',{},self.token)['services']),3)
        self.assertEqual(len(tool('list_services',dict(keyword='购票'),self.token)['services']),1)
    def test_catalog_coverage(self):
        self.assertEqual(len({x['id'] for x in engine.SEEDS}),108)
        self.assertEqual(len({x['name'] for x in engine.SEEDS}),108)
        self.assertEqual(sum(bool(x['rate_bps']) for x in engine.SEEDS),57)
        for category in engine.CATEGORIES:
            self.assertEqual(sum(x['category']==category for x in engine.SEEDS),6)
        self.assertFalse(any(x.get('local') for x in engine.SEEDS))
    def test_showcase(self):
        self.assertEqual(len({x['example'] for x in engine.SEEDS}),108)
        for d in engine.SEEDS:
            self.assertTrue(0<len(d['example'])<=120)
            self.assertTrue(d['sample'])
        data=dict(id='demo',name='示例商家',category='酒店旅行',base=7,description='酒店查询')
        with self.assertRaises(ValueError):publish(dict(data,example='空房？'))
        with self.assertRaises(ValueError):publish(dict(data,example='x'*121,sample='有房'))
        publish(dict(data,example='空房？',sample='三间空房'))
        issue(['demo'],update=True)
        self.assertEqual(tool('get_service',dict(service_id='demo'),self.token)['example'],'空房？')
        self.assertEqual(self.usage()['steps'],[])
        self.assertEqual(self.invoke(service_id='demo',query='空房？')['output'],'三间空房')
    def test_token(self):
        with self.assertRaises(ValueError):tool('list_services',{})
        with self.assertRaises(ValueError):self.invoke(service_id='repo')
        issue(['repo'],update=True)
        self.invoke(service_id='repo')
        with self.assertRaises(ValueError):self.invoke()
        issue([],update=True)
        self.assertEqual(tool('list_services',{},self.token)['services'],[])
        issue(['rail'])
        with self.assertRaises(ValueError):self.invoke()
    def test_retry(self):
        self.assertFalse(self.invoke()['replayed'])
        self.assertTrue(self.invoke()['replayed'])
        with self.assertRaises(ValueError):self.invoke(query='changed')
        self.assertEqual(self.usage()['total_musd'],4)
    def test_parallel(self):
        with ThreadPoolExecutor(6) as pool:
            out=list(pool.map(lambda _:self.invoke(),range(12)))
        self.assertEqual(sum(not r['replayed'] for r in out),1)
        self.assertEqual(self.usage()['total_musd'],4)
    def test_order(self):
        for opts in [{'amount_cents':0,'confirm_order':True},{'amount_cents':100},
                     {'amount_cents':True,'confirm_order':True},{'amount_cents':120,'confirm_order':False}]:
            with self.assertRaises(ValueError):self.invoke(service_id='commerce',**opts)
        self.assertEqual(self.usage()['steps'],[])
        self.assertEqual(self.invoke(service_id='commerce',amount_cents=10000,confirm_order=True)['fee_musd'],2000)
    def test_long_task(self):
        for i in range(100):self.invoke(step_id=str(i))
        self.invoke(step_id='free',service_id='weather')
        order=self.invoke(step_id='end',service_id='commerce',amount_cents=10000,confirm_order=True)
        self.assertEqual(order['total_musd'],2400)
        self.assertEqual(self.usage()['total_musd'],2400)
        self.assertEqual(len(self.usage()['steps']),102)
    def test_publish(self):
        data=dict(id='demo-test',name='酒店',category='地图出行',description='预订',
                  base=4,rate_bps=125)
        publish(data)
        issue(['demo-test'],update=True)
        self.assertEqual(self.invoke(service_id='demo-test',amount_cents=10000,confirm_order=True)['fee_musd'],1250)
        with self.assertRaises(ValueError):publish(data)
        with self.assertRaises(ValueError):publish(dict(data,id='new',rate_bps=0))
    def test_dual_prices(self):
        self.assertEqual(self.invoke(service_id='commerce')['fee_musd'],10)
        order=self.invoke(service_id='commerce',step_id='next',amount_cents=10000,confirm_order=True)
        self.assertEqual(order['fee_musd'],2000)
        self.assertEqual(order['total_musd'],2010)
        with self.assertRaises(ValueError):self.invoke(service_id='weather',step_id='bad',amount_cents=10000,confirm_order=True)
    def test_reviews(self):
        feedback=dict(service_id='rail',stars=4,comment='快')
        with self.assertRaises(ValueError):engine.review('guest',feedback)
        engine.market_call('guest',dict(service_id='weather',query='test',task_id='x',step_id='1'))
        with self.assertRaises(ValueError):engine.review('guest',dict(feedback,service_id='weather'))
        engine.market_call('guest',dict(service_id='rail',query='test',task_id='x',step_id='2'))
        with self.assertRaises(ValueError):engine.review('other',feedback)
        with self.assertRaises(ValueError):engine.review('guest',dict(feedback,stars=6))
        engine.review('guest',feedback)
        engine.review('guest',dict(feedback,stars=5))
        self.token=issue(['rail'],buyer='other')
        self.invoke()
        engine.review('other',feedback)
        x=next(x for x in engine.catalog('guest') if x['id']=='rail')
        self.assertEqual(x['rating'],4.5)
        self.assertEqual(len(x['reviews']),2)
    def test_stdio(self):
        req=[('initialize',{}),('notifications/initialized',{}),('tools/list',{})]
        req.extend(('tools/call',dict(name=t,arguments=a)) for t,a in [
            ('list_services',{}),('get_service',dict(service_id='rail')),
            ('invoke_service',dict(service_id='rail',query='demo',task_id='run',step_id='a')),
            ('task_usage',dict(task_id='run'))])
        lines=[json.dumps(dict(jsonrpc='2.0',method=m,params=p,**({'id':i} if i!=1 else {}))) for i,(m,p) in enumerate(req)]
        out=subprocess.check_output([sys.executable,'server.py','--stdio'],input='\n'.join(lines),text=True,
                                    env={**os.environ,'MARKET_DB':engine.DB,'MCP_MARKET_TOKEN':self.token})
        rows=[json.loads(x)['result'] for x in out.splitlines()]
        self.assertEqual(len(rows),6)
        self.assertEqual(len(rows[1]['tools']),4)
        self.assertEqual(rows[-1]['structuredContent']['total_musd'],4)
    def test_http(self):
        with ThreadingHTTPServer(('127.0.0.1',0),UI) as srv:
            threading.Thread(target=srv.serve_forever,daemon=True).start()
            try:
                base='http://127.0.0.1:%s/'%srv.server_port
                with urlopen(base) as r:
                    html=r.read().decode()
                    self.assertNotIn('验证与激励',html)
                    self.assertNotIn('仅看我的上架',html)
                    self.assertNotIn('长程任务如何计费',html)
                    for label in ['我的上架','我的接入','上架指南','接入指南']:
                        self.assertIn(label,html)
                    self.assertIn('id="listings" class="personal" hidden',html)
                    self.assertIn('id="access" class="personal" hidden',html)
                    self.assertNotIn('接入指南',html.split('</header>')[0])
                with urlopen(base+'config') as r:
                    config=json.load(r)
                    cookie=r.headers['Set-Cookie'].split(';')[0]
                self.assertNotIn(self.token,str(config))
                def post(path,data,headers):
                    with urlopen(Request(base+path,json.dumps(data).encode(),
                             {'Content-Type':'application/json',**headers})) as r:return json.load(r)
                with self.assertRaises(HTTPError):post('grant',{'services':['rail']},{})
                auth={'X-Market-Session':config['session']}
                browser={**auth,'Cookie':cookie}
                post('buy',dict(service_id='rail',query='test',task_id='x',step_id='1'),browser)
                self.assertTrue(post('review',dict(service_id='rail',stars=5,comment='好'),browser)['saved'])
                with self.assertRaises(HTTPError):post('review',dict(service_id='rail',stars=5,comment='好'),auth)
                with self.assertRaises(HTTPError):post('grant',{'services':['rail']},{**auth,'Origin':'https://example.com'})
                tk=post('grant',{'services':['rail']},auth)['mcpServers']['mcp-marketplace']['env']['MCP_MARKET_TOKEN']
                with self.assertRaises(HTTPError):post('call',{'name':'list_services'},{})
                self.assertEqual(len(post('call',{'name':'list_services'},{'Authorization':'Bearer '+tk})['services']),1)
            finally:srv.shutdown()
