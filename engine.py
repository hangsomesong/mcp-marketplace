"""Local miners, reference-based validators and a deterministic weight preview."""
import json
from pathlib import Path
from hashlib import sha256

MINERS = json.loads((Path(__file__).parent/'data/providers.json').read_text())
REFERENCE = json.loads((Path(__file__).parent/'data/reference.json').read_text())
FIELDS = 'sku title color cotton price moq days logo stock'.split()
DEFAULT = dict(quantity=500, max_price=40, days=20, cotton=100, color='白色',
               logo=True, strategy='综合最优', fault='正常')
STRATEGIES = {'综合最优':(.55,.25,.20), '质量优先':(1,0,0),
              '费用优先':(.15,.85,0), '速度优先':(.15,0,.85)}
FAULTS = ['正常','虚假低价','过期报价','节点离线','重复响应']
SCHEMA = {k:dict(type='integer',minimum=1,maximum=n) for k,n in
          [('quantity',100000),('max_price',10000),('days',365),('cotton',100)]}
SCHEMA.update(logo=dict(type='boolean'))
for key, options in [('strategy',list(STRATEGIES)),('fault',FAULTS),('color',['白色','浅蓝','不限'])]:
    SCHEMA[key] = dict(type='string',enum=options)
for k,v in DEFAULT.items():
    SCHEMA[k]['default']=v

def catalog(m, q):
    items=[]
    for row in m['items']:
        p=dict(zip(FIELDS,row))
        p['price']+=(-2 if q['quantity']>=1000 else 2 if q['quantity']<500 else 0)
        p['unit']=p['price']+(p['logo'] if q['logo'] else 0)
        items.append(p)
    return items

def reject(p,q):
    checks=[(p['cotton']<q['cotton'],'含棉量不足'),(q['quantity']<p['moq'],'未达起订量'),
            (p['stock']<q['quantity'],'库存不足'),(p['days']>q['days'],'交期过长'),
            (p['unit']>q['max_price'],'超过预算'),(q['logo'] and not p['logo'],'不支持定制'),
            (q['color'] not in ['不限',p['color']],'颜色不符')]
    return [msg for test,msg in checks if test]

def miner(m,q):
    items=catalog(m,q)
    age=m['age']
    if m['uid']==1:
        fault=q['fault']
        if fault=='虚假低价':
            items[0].update(price=1,unit=1+int(q['logo'])*2)
        if fault=='过期报价': age=48
        if fault=='节点离线': items=[]
        if fault=='重复响应': items*=2
    return items,age

def validate(m,q):
    items,age=miner(m,q)
    ref={p['sku']:p for p in catalog({'items':REFERENCE[str(m['uid'])]},q)}
    seen=set()
    bad=[]
    for p in items:
        if p['sku'] in seen: bad.append('重复 SKU')
        seen.add(p['sku'])
        if p!=ref.get(p['sku']): bad.append('报价与参考目录不符')
    if age>=24: bad.append('报价已过期')
    if not items: bad.append('无响应')
    hit=[dict(p,reasons=reject(p,q)) for p in items]
    matched=sum(not p['reasons'] for p in hit)
    metrics=[sum(p==ref.get(p['sku']) for p in items)/max(1,len(items)),
             matched/max(1,len(items)),max(0,1-age/24),m['uptime']/100,max(0,1-m['ms']/1500)]
    score=round(100*sum(w*x for w,x in zip([.4,.25,.15,.1,.1],metrics)),2) if not bad and matched else 0
    route=round(sum(w*x for w,x in zip(STRATEGIES[q['strategy']],
                       [score,100*(1-m['fee']/25),100*metrics[-1]])),2) if score else 0
    return dict(**{k:v for k,v in m.items() if k not in ('items','age')},age=age,
                metrics=[round(x*100,2) for x in metrics],score=score,route=route,
                bad=list(dict.fromkeys(bad)),matched=matched,items=hit)

def search(params):
    if not isinstance(params,dict): raise ValueError('参数应为对象')
    q={**DEFAULT,**params}
    for k,x in q.items():
        spec=SCHEMA.get(k)
        if not spec or type(x)!=type(DEFAULT[k]) or ('enum' in spec and x not in spec['enum']) or (
                'maximum' in spec and not 1<=x<=spec['maximum']):
            raise ValueError('参数无效 '+k)
    nodes=sorted([validate(m,q) for m in MINERS],key=lambda n:-n['route'])
    total=sum(n['score'] for n in nodes)
    # Largest remainder method keeps the pool exactly at 10,000 hundredths.
    units=[round(n['score']*100) for n in nodes]
    pool=sum(units)
    portions=[divmod(u*10000,pool) if pool else (0,0) for u in units]
    priority=sorted(range(len(nodes)),key=lambda i:(-portions[i][1],nodes[i]['uid']))
    bonus=set(priority[:10000-sum(x[0] for x in portions)]) if pool else set()
    offers=[]
    for i,n in enumerate(nodes):
        n['weight']=round(n['score']/total,8) if total else 0
        n['reward']=(portions[i][0]+int(i in bonus))/100
        n['service']=n['fee']*.8 if n['score'] and n==nodes[0] else 0
        if n['score']:
            offers.extend(dict(p,uid=n['uid'],name=n['name'],city=n['city'],total=p['unit']*q['quantity'])
                          for p in sorted(n['items'],key=lambda x:x['unit']) if not p['reasons'])
    fee=nodes[0]['fee'] if offers else 0
    data=dict(query=q,nodes=nodes,offers=offers,fee=fee,platform=round(fee*.2,2),
              weights={str(n['uid']):n['weight'] for n in nodes},simulation=True)
    data['digest']=sha256(json.dumps(data,sort_keys=True).encode()).hexdigest()
    return data

def tool(name,args):
    if not isinstance(args,dict): raise ValueError('参数应为对象')
    if name=='search_products': return search(args)
    args=args.copy()
    sku=args.pop('sku',None)
    if name=='get_product_details' and not args:
        for m in MINERS:
            for row in m['items']:
                if row[0]==sku:
                    return dict(simulation=True,provider=m['name'],base_quantity=500,**dict(zip(FIELDS,row)))
    if name=='request_quote':
        data=search(args)
        for p in data['offers']:
            if p['sku']==sku:
                return dict(simulation=True,offer=p,query=data['query'],currency='CNY',
                            basis='工厂参考价，不含运税，待供应商确认',digest=data['digest'])
    raise ValueError('未找到工具或符合条件的 SKU')
