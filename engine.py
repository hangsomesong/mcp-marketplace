"""Capability marketplace. All nodes, tool results and billing are local simulations."""
import json,re,hashlib,sqlite3,os
from pathlib import Path

ROOT=Path(__file__).resolve().parent
KEYS='id category name description method tags example sample base'.split()
SEEDS=[dict(zip(KEYS,row)) for row in json.loads((ROOT/'data/catalog.json').read_text())]
CATEGORIES=list(dict.fromkeys(x['category'] for x in SEEDS))
DB=os.environ.get('MARKET_DB',str(ROOT/'market.sqlite3'))
STRATEGIES=['综合优先','最低费用','最快响应','最高质量']
FAULTS=['正常','结果篡改','数据过期','节点离线','重复响应']
GROUPS=['Orbit','Relay','Atlas','Nova','Echo','Pulse','Vector','Nexus']
SCHEMA=dict(categories=CATEGORIES,strategies=STRATEGIES,faults=FAULTS)
STRING={'type':'string','minLength':1,'maxLength':120}
PARAMS={'service_id':STRING,'query':STRING,'strategy':{'type':'string','enum':STRATEGIES},
        'fault':{'type':'string','enum':FAULTS}}
TOOLS=[]
for name,desc,props,required in [
    ('list_services','按分类或关键词发现 MCP 服务，费用单位为 mUSD / 次。',
     {'keyword':STRING,'category':{'type':'string','enum':CATEGORIES}},[]),
    ('get_service','查看服务说明、样例和候选节点。',{'service_id':STRING},['service_id']),
    ('invoke_service','模拟调用。返回固定样例和验证、费用、积分明细，不执行外部操作。',PARAMS,['service_id','query'])]:
    TOOLS.append(dict(name=name,description=desc,inputSchema=dict(type='object',properties=props,
                      required=required,additionalProperties=False)))

def database():
    db=sqlite3.connect(DB)
    db.execute('CREATE TABLE IF NOT EXISTS listings (id TEXT PRIMARY KEY, listing TEXT NOT NULL)')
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
    if d['category'] not in CATEGORIES or type(data.get('base'))!=int or not 0<=data['base']<=10000:
        raise ValueError('分类或价格无效')
    if d['id'] in [x['id'] for x in SEEDS]: raise ValueError('服务标识已存在')
    d.update(base=data['base'],tags='',local=True)
    try:
        with database() as db: db.execute('INSERT INTO listings VALUES (?,?)',(d['id'],json.dumps(d)))
    except sqlite3.IntegrityError: raise ValueError('服务标识已存在')
    return describe(d)

def describe(d):
    # Stable distinct mock metrics, independent of list position.
    h=hashlib.sha256(d['id'].encode()).digest()
    nodes=[]
    for i in range(1 if d.get('local') else 3):
        fee=d['base']+[0,4,2][i]
        ms=[280,60,160][i]+h[i]%90
        uptime=[98,99,99.7][i]
        age=[8,4,1][i]
        quality=round(.5*(uptime)+.3*(100-age*2)+.2*(100-ms/10),2)
        nodes.append(dict(uid=i+1,owner=d.get('owner',GROUPS[(h[4]+i)%len(GROUPS)]),ms=ms,
                          fee=fee,uptime=uptime,age=age,quality=quality))
    return dict(**d,nodes=nodes,simulation=True)

def invoke(service,args):
    strategy=args.get('strategy',STRATEGIES[0])
    fault=args.get('fault',FAULTS[0])
    nodes=service['nodes']
    for n in nodes:
        responses=[service['sample']]
        if n['uid']==1:
            if fault=='结果篡改': responses=['invalid:'+service['sample']]
            if fault=='数据过期': n['age']=48
            if fault=='节点离线': responses=[]
            if fault=='重复响应': responses*=2
        reason=('节点离线' if not responses else '重复响应' if len(responses)>1 else
                '结果篡改' if responses[0]!=service['sample'] else '数据过期' if n['age']>=24 else '')
        n['status']=reason or '通过'
        if reason: n['quality']=0
        efficiency=max(0,100-n['ms']/10)
        cost=1000/(10+n['fee'])
        n['score']=round([.55*n['quality']+.25*cost+.2*efficiency,-n['fee'], -n['ms'],n['quality']][STRATEGIES.index(strategy)],3)
    valid=[n for n in nodes if n['quality']]
    top=max(valid,key=lambda n:n['score']) if valid else None
    total=sum(n['quality'] for n in valid)
    fee=top['fee'] if top else 0
    remaining=10000
    for n in nodes:
        n['weight']=round(n['quality']/total,8) if total else 0
        cents=remaining if valid and n is valid[-1] else round(10000*n['weight'])
        remaining-=cents
        n['points']=cents/100
        n['income']=round(.8*fee,2) if n is top else 0
    result=dict(service_id=service['id'],query=args['query'],strategy=strategy,fault=fault,
                selected=top,fee=fee,platform=round(.2*fee,2),nodes=nodes,simulation=True,
                output=service['sample'] if top else None)
    result['digest']=hashlib.sha256(json.dumps(result,sort_keys=True).encode()).hexdigest()
    return result

def tool(name,args):
    definition=next((t for t in TOOLS if t['name']==name),None)
    if not definition or not isinstance(args,dict): raise ValueError('工具或参数错误')
    schema=definition['inputSchema']
    if not set(schema['required'])<=args.keys(): raise ValueError('缺少必填参数')
    for k,v in args.items():
        p=schema['properties'].get(k)
        if not p or type(v)!=str or not v.strip() or len(v)>120 or ('enum' in p and v not in p['enum']):
            raise ValueError('无效参数 '+k)
    if name=='list_services':
        keyword=args.get('keyword','').lower().strip()
        return dict(simulation=True,services=[describe(d) for d in listings()
                    if d['category']==args.get('category',d['category']) and
                    keyword in ' '.join(str(x) for x in d.values()).lower()])
    d=next((x for x in listings() if x['id']==args['service_id']),None)
    if not d: raise ValueError('服务不存在')
    return describe(d) if name=='get_service' else invoke(describe(d),args)
