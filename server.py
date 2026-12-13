"""Run the Chinese UI over loopback, or launch as an MCP stdio subprocess."""
import secrets,json,sys,os,webbrowser,threading
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from http.cookies import SimpleCookie
from engine import digest,catalog,market_call,review
from engine import SCHEMA,TOOLS,tool,publish,ROOT,issue,current_scope,describe,listings,authorize,database

SESSION=secrets.token_urlsafe(24)

def rpc(msg,token):
    if not isinstance(msg,dict) or msg.get('jsonrpc')!='2.0' or not isinstance(msg.get('method'),str):
        return dict(jsonrpc='2.0',id=None,error=dict(code=-32600,message='Invalid Request'))
    if 'id' not in msg: return
    resp=dict(jsonrpc='2.0',id=msg['id'])
    method=msg['method']
    try:
        with database() as db: authorize(db,token)
    except ValueError as e:
        return dict(**resp,error=dict(code=-32001,message=str(e)))
    if method=='initialize':
        res=dict(protocolVersion='2025-06-18',capabilities={'tools':{}},serverInfo=dict(name='mcp-marketplace',version='1.0.0'))
    elif method=='tools/list': res={'tools':TOOLS}
    elif method=='ping': res={}
    elif method=='tools/call':
        p=msg.get('params')
        if not isinstance(p,dict) or p.get('name') not in [t['name'] for t in TOOLS]:
            return dict(**resp,error=dict(code=-32602,message='Invalid tool'))
        try:
            out=tool(p['name'],p.get('arguments',{}),token)
            res=dict(content=[dict(type='text',text=json.dumps(out,ensure_ascii=False))],structuredContent=out)
        except ValueError as e:
            res=dict(isError=True,content=[dict(type='text',text=str(e))])
    else: return dict(**resp,error=dict(code=-32601,message='Method not found'))
    return dict(**resp,result=res)

class UI(BaseHTTPRequestHandler):
    def buyer(self):
        cookie=SimpleCookie(self.headers.get('Cookie','')).get('market_buyer')
        if cookie and len(cookie.value)==64: return digest(cookie.value)
        if not hasattr(self,'new_cookie'): self.new_cookie=secrets.token_hex(32)
        return digest(self.new_cookie)

    def reply(self,body,mime='application/json',status=200):
        self.send_response(status)
        self.send_header('Content-Type',mime+'; charset=utf-8')
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Length',str(len(body)))
        if hasattr(self,'new_cookie'):
            self.send_header('Set-Cookie','market_buyer='+self.new_cookie+'; HttpOnly; Path=/; SameSite=Strict; Max-Age=31536000')
        self.end_headers()
        self.wfile.write(body)
    def send(self,data,status=200):
        self.reply(json.dumps(data,ensure_ascii=False).encode(),status=status)
    def local(self):
        host=self.headers.get('Host','')
        return (host in ['127.0.0.1:'+str(self.server.server_port),'localhost:'+str(self.server.server_port)]
                and self.headers.get('Origin','http://'+host)=='http://'+host)
    def do_GET(self):
        if not self.local(): return self.send_error(403)
        path=self.path.split('?')[0]
        if path=='/config':
            return self.send(dict(schema=SCHEMA,scope=current_scope(),session=SESSION,
                                  services=catalog(self.buyer())))
        name='index.html' if path=='/' else path[1:]
        if name not in ('index.html','style.css','app.js','network.js','mark.svg'):
            return self.send_error(404)
        self.reply((ROOT/'web'/name).read_bytes(),{'html':'text/html','css':'text/css','js':'text/javascript','svg':'image/svg+xml'}[name.split('.')[-1]])
    def do_POST(self):
        if not self.local(): return self.send_error(403)
        if self.path not in ('/call','/publish','/grant','/buy','/review') or self.headers.get_content_type()!='application/json':
            return self.send_error(400)
        try:
            n=int(self.headers.get('Content-Length',0))
            if not 0<n<=16384: raise ValueError('请求长度错误')
            p=json.loads(self.rfile.read(n))
            if not isinstance(p,dict): raise ValueError('参数错误')
            if self.path=='/call':
                auth=self.headers.get('Authorization','')
                token=auth[7:] if auth.startswith('Bearer ') else ''
                try:
                    with database() as db: authorize(db,token)
                except ValueError as err: return self.send(dict(error=str(err)),401)
                return self.send(tool(p.get('name'),p.get('arguments',{}),token))
            if self.headers.get('X-Market-Session')!=SESSION:
                return self.send(dict(error='会话过期，请刷新页面'),403)
            if self.path=='/buy': return self.send(market_call(self.buyer(),p))
            if self.path=='/review': return self.send(review(self.buyer(),p))
            if self.path=='/publish': return self.send(publish(p))
            token=issue(p.get('services'),p.get('update') is True,self.buyer())
            if not token: return self.send({'updated':True})
            return self.send({'mcpServers':{'mcp-marketplace':{
                'command':sys.executable,'args':[str(ROOT/'server.py'),'--stdio'],
                'env':{'MCP_MARKET_TOKEN':token}}}})
        except ValueError as e: self.send({'error':str(e)},400)

if __name__=='__main__':
    if '--stdio' in sys.argv:
        for line in sys.stdin:
            try: r=rpc(json.loads(line),os.getenv('MCP_MARKET_TOKEN',''))
            except ValueError: r=dict(jsonrpc='2.0',id=None,error=dict(code=-32700,message='Parse error'))
            if r: print(json.dumps(r),flush=True)
    else:
        port=int(os.environ.get('PORT','8765'))
        with ThreadingHTTPServer(('127.0.0.1',port),UI) as server:
            import validator
            validator.refresh()
            threading.Thread(target=validator.periodic, daemon=True).start()
            url='http://127.0.0.1:'+str(port)
            print(url,flush=True)
            if '--open' in sys.argv: threading.Timer(.4,webbrowser.open,args=(url,)).start()
            server.serve_forever()
