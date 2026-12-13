"""Run the Chinese UI over loopback, or launch as an MCP stdio subprocess."""
import json,sys,os,webbrowser,threading
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from engine import SCHEMA,tool

ROOT=Path(__file__).parent.resolve()
TOOLS=[]
for name,desc in [('search_products','从四个模拟货源查找男士衬衫，单价为人民币含定制，days 为最大发货天数，cotton 为最低含棉百分比。'),
                  ('get_product_details','按 SKU 查询衬衫目录与 500 件基准价。'),
                  ('request_quote','传入 SKU 和搜索条件，生成模拟工厂报价。')]:
    props=SCHEMA.copy() if name!='get_product_details' else {}
    required=[]
    if name!='search_products':
        props['sku']={'type':'string'}
        required=['sku']
    TOOLS.append(dict(name=name,description=desc,inputSchema=dict(type='object',
                 properties=props,required=required,additionalProperties=False)))

def rpc(msg):
    if not isinstance(msg,dict) or msg.get('jsonrpc')!='2.0' or not isinstance(msg.get('method'),str):
        return dict(jsonrpc='2.0',id=None,error=dict(code=-32600,message='Invalid Request'))
    if 'id' not in msg: return
    resp=dict(jsonrpc='2.0',id=msg['id'])
    method=msg['method']
    if method=='initialize':
        res=dict(protocolVersion='2025-06-18',capabilities={'tools':{}},serverInfo=dict(name='mcp-marketplace',version='1.0.0'))
    elif method=='tools/list': res={'tools':TOOLS}
    elif method=='ping': res={}
    elif method=='tools/call':
        p=msg.get('params')
        if not isinstance(p,dict) or p.get('name') not in [t['name'] for t in TOOLS]:
            return dict(**resp,error=dict(code=-32602,message='Invalid tool'))
        try:
            out=tool(p['name'],p.get('arguments',{}))
            res=dict(content=[dict(type='text',text=json.dumps(out,ensure_ascii=False))],structuredContent=out)
        except ValueError as e:
            res=dict(isError=True,content=[dict(type='text',text=str(e))])
    else: return dict(**resp,error=dict(code=-32601,message='Method not found'))
    return dict(**resp,result=res)

class UI(BaseHTTPRequestHandler):
    def reply(self,body,mime='application/json',status=200):
        self.send_response(status)
        self.send_header('Content-Type',mime+'; charset=utf-8')
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Length',str(len(body)))
        self.end_headers()
        self.wfile.write(body)
    def send(self,data,status=200):
        self.reply(json.dumps(data,ensure_ascii=False).encode(),status=status)
    def do_GET(self):
        path=self.path.split('?')[0]
        if path=='/config':
            return self.send(dict(schema=SCHEMA,tools=TOOLS,config={'mcpServers':{'mcp-marketplace':{
                'command':sys.executable,'args':[str(ROOT/'server.py'),'--stdio']}}}))
        name='index.html' if path=='/' else path[1:]
        if name not in ('index.html','style.css','app.js','network.js','mark.svg'):
            return self.send_error(404)
        self.reply((ROOT/'web'/name).read_bytes(),{'html':'text/html','css':'text/css','js':'text/javascript','svg':'image/svg+xml'}[name.split('.')[-1]])
    def do_POST(self):
        if self.path!='/call' or self.headers.get_content_type()!='application/json': return self.send_error(400)
        try:
            n=int(self.headers.get('Content-Length',0))
            if not 0<n<=16384: raise ValueError('请求长度错误')
            p=json.loads(self.rfile.read(n))
            if not isinstance(p,dict): raise ValueError('参数错误')
            self.send(tool(p.get('name'),p.get('arguments',{})))
        except ValueError as e: self.send({'error':str(e)},400)

if __name__=='__main__':
    if '--stdio' in sys.argv:
        for line in sys.stdin:
            try: r=rpc(json.loads(line))
            except ValueError: r=dict(jsonrpc='2.0',id=None,error=dict(code=-32700,message='Parse error'))
            if r: print(json.dumps(r),flush=True)
    else:
        port=int(os.environ.get('PORT','8765'))
        with ThreadingHTTPServer(('127.0.0.1',port),UI) as server:
            url='http://127.0.0.1:'+str(port)
            print(url,flush=True)
            if '--open' in sys.argv: threading.Timer(.4,webbrowser.open,args=(url,)).start()
            server.serve_forever()
