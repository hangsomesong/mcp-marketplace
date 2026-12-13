"""Capability marketplace. All nodes, tool results and billing are local simulations."""
import secrets,json,re,hashlib,sqlite3,os
from pathlib import Path

ROOT=Path(__file__).resolve().parent
KEYS='id category name description method tags example sample base'.split()
SEEDS=[dict(zip(KEYS,row)) for row in json.loads((ROOT/'data/catalog.json').read_text())]
CATEGORIES=list(dict.fromkeys(x['category'] for x in SEEDS))
DB=os.environ.get('MARKET_DB',str(ROOT/'market.sqlite3'))
ORDERS=[
 ('shop-order','电商零售','商品下单','按确认的订单金额模拟购买，未成交不收费。','place_order','电商 购物 下单','订单 A001','模拟订单已成交',200),
 ('event-order','演出活动','演出票预订','模拟提交演出票订单，按实际成交金额抽佣。','book_event','门票 购票 演出','演出票 A001','模拟订票成功',150),
 ('hotel-order','地图出行','酒店预订','模拟确认住宿订单，按房费抽佣。','book_hotel','酒店 住宿 旅游','酒店 A001','模拟预订成功',300)]
for index,row in enumerate(ORDERS):
    SEEDS.insert(2+index*3,dict(**dict(zip(KEYS,row)),billing='order'))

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
    ('get_service','查看计费方式与示例。',{'service_id':ID},['service_id']),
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
    return db

def listings():
    with database() as db:
        return [json.loads(x[0]) for x in db.execute('SELECT listing FROM listings ORDER BY rowid DESC')]+SEEDS

def publish(data):
    fields=dict(id=40,category=20,name=32,description=160,method=48,example=80,sample=160,owner=32)
    if not isinstance(data,dict) or any(type(data.get(k))!=str or not 0<len(data[k].strip())<=n for k,n in fields.items()):
        raise ValueError('请完整填写服务信息')
    d={k:data[k].strip() for k in fields}
    if not all(re.fullmatch('[a-z][a-z0-9_-]+',d[k]) for k in ('id','method')):
        raise ValueError('标识和工具名须以小写字母开头，至少两位，仅含小写字母、数字、下划线或短横线')
    d['billing']=data.get('billing','query')
    if d['billing'] not in ('order','query') or (d['billing']=='order' and data.get('base')==0):
        raise ValueError('订单抽佣比例须大于零')
    if d['category'] not in CATEGORIES or type(data.get('base'))!=int or not 0<=data['base']<=10000:
        raise ValueError('分类或价格无效')
    if d['id'] in [x['id'] for x in SEEDS]: raise ValueError('服务标识已存在')
    d.update(base=data['base'],tags='',local=True)
    try:
        with database() as db: db.execute('INSERT INTO listings VALUES (?,?)',(d['id'],json.dumps(d)))
    except sqlite3.IntegrityError: raise ValueError('服务标识已存在')
    return describe(d)

def describe(d):
    return dict(billing='query',owner='Marketplace',simulation=True) | d

def digest(value):
    return hashlib.sha256(value.encode('utf-8')).hexdigest()

def current_scope():
    with database() as db:
        row=db.execute('SELECT scope FROM grants WHERE slot=1').fetchone()
    return json.loads(row[0]) if row else None

def issue(ids,update=False):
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
    if service['billing']=='order':
        if not args.get('confirm_order') or not args.get('amount_cents'):
            raise ValueError('模拟订单需确认成交并提供正整数美分金额')
        # Round commission half up to the nearest cent, then convert to milli-dollars.
        return ((args['amount_cents']*service['base']+5000)//10000)*10
    if 'amount_cents' in args or 'confirm_order' in args:
        raise ValueError('查询不需要订单参数')
    return service['base']

def tool(name,args,token=''):
    validate(name,args)
    with database() as db:
        if name=='invoke_service': db.execute('BEGIN IMMEDIATE')
        scope=authorize(db,token)
        key=digest(token)
        task=args.get('task_id')
        if name=='task_usage':
            rows=[json.loads(r[0]) for r in db.execute(
                'SELECT receipt FROM usage WHERE digest=? AND task=? ORDER BY rowid',(key,task))]
            return dict(task_id=task,simulation=True,steps=rows,total_musd=sum(r['fee_musd'] for r in rows))
        available=[describe(x) for x in listings() if x['id'] in scope]
        if name=='list_services':
            kw=args.get('keyword','').strip().lower()
            return dict(services=[x for x in available if x['category']==args.get('category',x['category'])
                        and kw in ' '.join(map(str,x.values())).lower()])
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
        result=dict(simulation=True,task_id=task,step_id=step,service_id=item['id'],billing=item['billing'],
                    output=item['sample'],fee_musd=fee,total_musd=prior+fee,replayed=False)
        if item['billing']=='order': result.update(amount_cents=args['amount_cents'],rate_bps=item['base'])
        db.execute('INSERT INTO usage VALUES (?,?,?,?,?)',(key,task,step,req,json.dumps(result)))
        return result
