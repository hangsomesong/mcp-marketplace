"""Capability marketplace. All nodes, tool results and billing are local simulations."""
import secrets,json,re,hashlib,sqlite3,os
from pathlib import Path

ROOT=Path(__file__).resolve().parent
SEEDS=json.loads((ROOT/'data/catalog.json').read_text())
CATEGORIES=list(dict.fromkeys(x['category'] for x in SEEDS))
DB=os.environ.get('MARKET_DB',str(ROOT/'market.sqlite3'))

SCHEMA=dict(categories=CATEGORIES)
TEXT={'type':'string','minLength':1,'maxLength':120}
ID={'type':'string','minLength':1,'maxLength':64,'pattern':'^[a-zA-Z0-9_-]+$'}
PARAMS={'service_id':ID,'query':TEXT,'task_id':ID,'step_id':ID,
        'amount_cents':{'type':'integer','minimum':1,'maximum':100000000},
        'confirm_order':{'type':'boolean'}}
TOOLS=[]
for name,desc,props,required in [
    ('list_services','查找已授权的服务。查询按 mUSD 计价，订单按基点计价。',
     {'keyword':TEXT,'category':{'type':'string','enum':CATEGORIES}},[]),
    ('get_service','查看提供商的查询价格、成交费率和表现。',{'service_id':ID},['service_id']),
    ('invoke_service','模拟成功查询或成交。每个任务的每一步使用唯一 step_id，重试请复用。订单另传 amount_cents 和 confirm_order=true。',PARAMS,['service_id','query','task_id','step_id']),
    ('task_usage','查看本任务各步骤的费用与累计费用。',{'task_id':ID},['task_id'])]:
    TOOLS.append(dict(name=name,description=desc,inputSchema=dict(type='object',properties=props,
                      required=required,additionalProperties=False)))

def database():
    db=sqlite3.connect(DB)
    db.execute('CREATE TABLE IF NOT EXISTS listings (id TEXT PRIMARY KEY, listing TEXT NOT NULL)')
    db.execute('CREATE TABLE IF NOT EXISTS grants (slot INTEGER PRIMARY KEY, digest TEXT, scope TEXT)')
    db.execute('CREATE TABLE IF NOT EXISTS usage (digest TEXT,task TEXT,step TEXT,request TEXT,receipt TEXT,PRIMARY KEY(digest,task,step))')
    db.execute('CREATE INDEX IF NOT EXISTS usage_task ON usage(digest,task)')
    db.execute('CREATE TABLE IF NOT EXISTS token_owner (key TEXT PRIMARY KEY, buyer TEXT)')
    db.execute('CREATE TABLE IF NOT EXISTS buyers (buyer TEXT,provider TEXT,PRIMARY KEY(buyer,provider))')
    db.execute('CREATE TABLE IF NOT EXISTS reviews (buyer TEXT,provider TEXT,stars INTEGER,comment TEXT,PRIMARY KEY(buyer,provider))')
    db.execute('CREATE TABLE IF NOT EXISTS validation (slot INTEGER PRIMARY KEY, snapshot TEXT)')
    return db

def listings():
    with database() as db:
        row = db.execute('SELECT snapshot FROM validation WHERE slot=1').fetchone()
        snapshot = json.loads(row[0]) if row else {}
        local = [json.loads(x[0]) for x in db.execute('SELECT listing FROM listings ORDER BY rowid DESC')]
        return local + [dict(d, validation=snapshot.get(d['id'])) for d in SEEDS]

def publish(data):
    fields=dict(id=40,category=20,name=32,description=160)
    if not isinstance(data,dict) or any(type(data.get(k))!=str or not 0<len(data[k].strip())<=n for k,n in fields.items()):
        raise ValueError('请完整填写提供商信息')
    d={k:data[k].strip() for k in fields}
    if not re.fullmatch('[a-z][a-z0-9_-]+',d['id']):
        raise ValueError('标识以小写字母开头，至少两位，可含数字、下划线或短横线')
    base,rate=data.get('base'),data.get('rate_bps')
    if d['category'] not in CATEGORIES or type(base)!=int or not 0<=base<=10000:
        raise ValueError('分类或查询价格无效')
    if rate is not None and (type(rate)!=int or not 1<=rate<=10000):
        raise ValueError('成交费率需在 0.01% 至 100% 之间')
    if any(x['id']==d['id'] or (describe(x)['name']==d['name'] and x['category']==d['category']) for x in listings()):
        raise ValueError('标识或同类提供商已存在')
    for key,limit in [('example',120),('sample',240)]:
        value=data.get(key,'')
        if not isinstance(value,str) or len(value.strip())>limit:
            raise ValueError('示例内容超出长度限制')
        d[key]=value.strip()
    if bool(d['example'])!=bool(d['sample']):
        raise ValueError('请同时填写示例提问和模拟返回，或将两项留空')
    d.update(base=base,rate_bps=rate,tags='',local=True)
    d['sample']=d['sample'] or '模拟查询完成'
    try:
        with database() as db: db.execute('INSERT INTO listings VALUES (?,?)',(d['id'],json.dumps(d)))
    except sqlite3.IntegrityError: raise ValueError('提供商标识已存在')
    return describe(d)

def describe(d):
    x=dict(d,simulation=True)
    if 'owner' in x:  # Local listings created before the two-price catalog.
        x['name']=x.pop('owner')
        if x.get('billing')=='order': x.update(rate_bps=x['base'],base=None)
    x.setdefault('rate_bps',None)
    x['example']=x.get('example') or ('请介绍一下'+x['name']+'能提供哪些服务？')
    if x.get('sample')=='模拟查询完成': x['sample']=x['description']
    metrics = x.get('validation') or {}
    x['success'] = metrics.get('success')
    x['accuracy'] = metrics.get('accuracy')
    return x

def catalog(buyer):
    rows={x['id']:dict(describe(x),reviews=[],eligible=False,rating=None) for x in listings()}
    with database() as db:
        for (uid,) in db.execute('SELECT provider FROM buyers WHERE buyer=?',(buyer,)):
            if uid in rows: rows[uid]['eligible']=True
        for uid,stars,comment,mine in db.execute('SELECT provider,stars,comment,buyer=? FROM reviews ORDER BY rowid DESC',(buyer,)):
            if uid in rows: rows[uid]['reviews'].append(dict(stars=stars,comment=comment,mine=bool(mine)))
    for x in rows.values():
        if x['reviews']: x['rating']=round(sum(r['stars'] for r in x['reviews'])/len(x['reviews']),1)
    return list(rows.values())

def review(buyer,data):
    uid,stars,comment=(data.get(k) for k in ('service_id','stars','comment'))
    if type(uid)!=str or type(stars)!=int or not 1<=stars<=5 or type(comment)!=str or len(comment)>240:
        raise ValueError('请选择 1 至 5 星，文字最多 240 字')
    with database() as db:
        if not db.execute('SELECT 1 FROM buyers WHERE buyer=? AND provider=?',(buyer,uid)).fetchone():
            raise ValueError('付费使用后才可评价')
        db.execute('INSERT OR REPLACE INTO reviews VALUES(?,?,?,?)',(buyer,uid,stars,comment.strip()))
    return dict(saved=True)

def digest(value):
    return hashlib.sha256(value.encode('utf-8')).hexdigest()

def current_scope():
    with database() as db:
        row=db.execute('SELECT scope FROM grants WHERE slot=1').fetchone()
    return json.loads(row[0]) if row else None

def issue(ids,update=False,buyer=None):
    if not isinstance(ids,list) or (not ids and not update) or not all(isinstance(i,str) for i in ids):
        raise ValueError('请选择要接入的服务')
    if not set(ids)<={x['id'] for x in listings()}:
        raise ValueError('服务不存在')
    token='mcp_'+secrets.token_urlsafe(32)
    with database() as db:
        if update:
            if not db.execute('UPDATE grants SET scope=? WHERE slot=1',(json.dumps(sorted(set(ids))),)).rowcount:
                raise ValueError('请先生成配置')
            return None
        db.execute('INSERT OR REPLACE INTO grants VALUES(1,?,?)',(digest(token),json.dumps(sorted(set(ids)))))
        if buyer:
            db.execute('INSERT INTO token_owner VALUES (?,?)',(digest(token),buyer))
    return token

def authorize(db,token):
    row=db.execute('SELECT scope FROM grants WHERE slot=1 AND digest=?',(digest(token),)).fetchone()
    if not row: raise ValueError('统一 Token 无效，请在市场底部生成配置')
    return set(json.loads(row[0]))

def validate(name,args):
    spec=next((t['inputSchema'] for t in TOOLS if t['name']==name),None)
    if not spec or not isinstance(args,dict) or not set(spec['required'])<=args.keys():
        raise ValueError('工具或必填参数错误')
    for k,v in args.items():
        p=spec['properties'].get(k)
        valid=False
        if p and p['type']=='string':
            valid=(isinstance(v,str) and bool(v.strip()) and len(v)<=p.get('maxLength',120)
                   and ('pattern' not in p or re.fullmatch(p['pattern'],v))
                   and ('enum' not in p or v in p['enum']))
        elif p and p['type']=='integer':
            valid=type(v)==int and p['minimum']<=v<=p['maximum']
        elif p and p['type']=='boolean': valid=type(v)==bool
        if not valid: raise ValueError('参数无效 '+k)

def charge(service,args):
    if 'amount_cents' in args or 'confirm_order' in args:
        if not args.get('confirm_order') or not args.get('amount_cents') or not service['rate_bps']:
            raise ValueError('仅支持下单的提供商可在确认成交后收取佣金')
        return ((args['amount_cents']*service['rate_bps']+5000)//10000)*10
    if service['base'] is None: raise ValueError('此提供商仅支持成交')
    return service['base']

def tool(name,args,token=''):
    return execute(name,args,token=token)

def market_call(buyer,args):
    return execute('invoke_service',args,buyer=buyer)

def execute(name,args,token='',buyer=None):
    validate(name,args)
    with database() as db:
        if name=='invoke_service': db.execute('BEGIN IMMEDIATE')
        scope=authorize(db,token) if buyer is None else {args['service_id']}
        key=digest(token) if buyer is None else 'web:'+buyer
        task=args.get('task_id')
        if name=='task_usage':
            rows=[json.loads(r[0]) for r in db.execute(
                'SELECT receipt FROM usage WHERE digest=? AND task=? ORDER BY rowid',(key,task))]
            return dict(task_id=task,simulation=True,steps=rows,total_musd=sum(r['fee_musd'] for r in rows))
        available=[describe(x) for x in listings() if x['id'] in scope]
        if name=='list_services':
            kw=args.get('keyword','').strip().lower()
            return dict(services=[x for x in available if x['category']==args.get('category',x['category'])
                        and kw in ' '.join(str(x.get(k,'')) for k in ('name','id','description','category','tags','example','sample')).lower()])
        item=next((x for x in available if x['id']==args['service_id']),None)
        if not item: raise ValueError('该服务未授权或不存在')
        if name=='get_service': return item
        step=args['step_id']
        req=digest(json.dumps(args,sort_keys=True))
        old=db.execute('SELECT request,receipt FROM usage WHERE digest=? AND task=? AND step=?',
                       (key,task,step)).fetchone()
        if old:
            if req!=old[0]: raise ValueError('该步骤已有其他请求，请更换 step_id')
            return dict(json.loads(old[1]),replayed=True)
        fee=charge(item,args)
        last=db.execute('SELECT receipt FROM usage WHERE digest=? AND task=? ORDER BY rowid DESC LIMIT 1',
                        (key,task)).fetchone()
        prior=json.loads(last[0])['total_musd'] if last else 0
        result=dict(simulation=True,task_id=task,step_id=step,service_id=item['id'],billing='order' if args.get('confirm_order') else 'query',
                    output='模拟成交成功' if args.get('confirm_order') else item['sample'],fee_musd=fee,total_musd=prior+fee,replayed=False)
        if result['billing']=='order': result.update(amount_cents=args['amount_cents'],rate_bps=item['rate_bps'])
        if fee>0:
            if buyer is None:
                row=db.execute('SELECT buyer FROM token_owner WHERE key=?',(key,)).fetchone()
                buyer=row[0] if row else key
            db.execute('INSERT OR IGNORE INTO buyers VALUES (?,?)',(buyer,item['id']))
        db.execute('INSERT INTO usage VALUES (?,?,?,?,?)',(key,task,step,req,json.dumps(result)))
        return result
