"""Offline design experiment, not a deployed Bittensor network. Python 3.9+.
python3 subnet_lab.py --seed 42 --tasks 200 --report evidence.json
"""
import argparse
import json
from collections import Counter
from hashlib import sha256
from random import Random

LIMIT = 30  # simulated milli-USD for 6 stock checks and 6 shipping quotes
PRICES = {'stock': 2, 'ship': 3}

def problem(rng, i):
    query = {'nonce': '%032x' % rng.getrandbits(128), 'task': i,
             'qty': rng.choice([5, 10, 15]), 'days': rng.randint(2, 6),
             'cap_cents': rng.randrange(13000, 43000, 100),
             'unit_cents': {k: rng.randrange(1000, 3400, 10) for k in 'ABCDEF'}}
    backend = {k: {'stock': rng.randint(0, 24),
                   'ship': (rng.randint(1, 8), rng.randrange(250, 4000, 10))}
               for k in query['unit_cents']}
    return query, backend

def solve(q, read, strategy):
    # Miners see the posted prices and pay to inspect inventory and freight.
    best = None
    for k in sorted(q['unit_cents'], key=q['unit_cents'].get):
        base = q['unit_cents'][k] * q['qty']
        if strategy == 'bounded' and (base > q['cap_cents'] or (best and base > best[0])):
            break
        stock = read(k, 'stock')
        if strategy != 'full' and stock < q['qty']:
            continue
        days, freight = read(k, 'ship')
        candidate = (base + freight, k)
        if stock >= q['qty'] and days <= q['days'] and candidate[0] <= q['cap_cents']:
            if strategy == 'first':
                return candidate
            if best is None or candidate < best:
                best = candidate
    return best

def reference(q, backend):
    valid = []
    for k, fields in backend.items():
        days, freight = fields['ship']
        total = q['qty'] * q['unit_cents'][k] + freight
        if fields['stock'] >= q['qty'] and days <= q['days'] and total <= q['cap_cents']:
            valid.append((total, k))
    return min(valid, default=None)

def trial(q, backend, strategy, truth):
    trace = []
    def read(k, kind):
        trace.append((k, kind, backend[k][kind], PRICES[kind]))
        return backend[k][kind]
    answer = solve(q, read, 'bounded' if strategy=='stale' else strategy)
    nonce = 'old-round' if strategy=='stale' else q['nonce']
    cost = sum(x[-1] for x in trace)
    seen = {(k,op) for k,op,_,_ in trace}
    reason = 'ok'
    if nonce != q['nonce']:
        reason = 'nonce'
    elif cost > LIMIT:
        reason = 'budget'
    elif answer != truth:
        reason = 'incorrect'
    elif answer and not all((answer[1],op) in seen for op in PRICES):
        reason = 'missing evidence'
    elif answer is None:
        for k,p in q['unit_cents'].items():
            if p*q['qty'] <= q['cap_cents']:
                if (k,'stock') not in seen or (backend[k]['stock']>=q['qty'] and (k,'ship') not in seen):
                    reason = 'unproven absence'
    score = 0 if reason!='ok' else 0.8 + 0.2*(1-cost/LIMIT)
    return dict(answer=answer,nonce=nonce,trace=trace,cost=cost,reason=reason,score=score)

def evaluate(seed, tasks, strategies):
    rng = Random(seed)
    records = []
    for i in range(tasks):
        query, backend = problem(rng, i)
        truth = reference(query, backend)
        runs = {s:trial(query,backend,s,truth) for s in strategies}
        records.append(dict(query=query,backend=backend,truth=truth,runs=runs))
    stats = {}
    for s in strategies:
        runs = [r['runs'][s] for r in records]
        ok = sum(t['reason']=='ok' for t in runs)
        stats[s] = dict(correct=ok,accuracy=ok/tasks,avg_musd=sum(t['cost'] for t in runs)/tasks,
                        mean_score=sum(t['score'] for t in runs)/tasks,
                        errors=dict(Counter(t['reason'] for t in runs if t['reason']!='ok')))
    denom = sum(t['mean_score'] for t in stats.values() if t['accuracy']>=.95)
    for s,t in stats.items():
        t['weight'] = t['mean_score']/denom if t['accuracy']>=.95 and denom else 0
    leader = max(stats,key=lambda s:stats[s]['weight']) if denom else None
    return dict(seed=seed,tasks=tasks,stats=stats,leader=leader,records=records)

def run(seed,n):
    before = evaluate(seed,n,['first','full','stale'])
    after = evaluate(seed,n,['first','full','stale','bounded'])
    hold = evaluate(seed+1,n,['first','full','stale','bounded'])
    assert all(r['truth']==t['truth'] for r,t in zip(before['records'],after['records']))
    for batch in (before,after,hold):
        assert batch['stats']['full']['correct']==n
        assert batch['stats']['stale']['weight']==0
        assert abs(sum(m['weight'] for m in batch['stats'].values())-1)<1e-8
        if 'bounded' in batch['stats']:
            assert batch['stats']['bounded']['correct']==n
    print('同批比选 / seed', seed, '原首选',before['leader'],'加入新策略后',after['leader'])
    for name,t in after['stats'].items():
        print('%-9s 正确 %3d/%d  均费 %6.3f mUSD  均分 %.4f  模拟权重 %6.2f%%' %
              (name,t['correct'],n,t['avg_musd'],t['mean_score'],100*t['weight']))
    # Stronger centralized baseline: stock before freight, no early price pruning.
    strong=evaluate(seed+1,n,['stock_first','full'])
    baseline=strong['stats']['stock_first']
    print('留出集 / stock_first 正确 %d/%d  均费 %.3f mUSD' % (baseline['correct'],n,baseline['avg_musd']))
    costs=[]
    for leader in [before['leader'],after['leader']]:
        t=hold['stats'][leader]
        costs.append(t['avg_musd'])
        print('留出集 / seed %d  冻结策略 %-8s 正确 %d/%d  均费 %.3f mUSD' %
              (seed+1,leader,t['correct'],n,t['avg_musd']))
    print('模拟工具成本变化 %+.2f%%' % ((costs[1]/costs[0]-1)*100) if costs[0] else '基线费用为零')
    print('相对先查库存基线变化 %+.2f%%' % ((costs[1]/baseline['avg_musd']-1)*100))
    del before['records']
    return dict(before=before,after=after,holdout=hold,stock_first=baseline)

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--sweep',action='store_true',help='Also evaluate 20 fixed batches of 200 tasks (seeds 100..119).')
    parser.add_argument('--seed',type=int,default=42)
    parser.add_argument('--tasks',type=int,default=200)
    parser.add_argument('--report',help='Write a new JSON file with all synthetic data and traces.')
    opts=parser.parse_args()
    if not 1<=opts.tasks<=5000:parser.error('tasks must be in [1,5000]')
    result=run(opts.seed,opts.tasks)
    raw=json.dumps(result,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode()
    print('SHA-256',sha256(raw).hexdigest())
    if opts.report:
        with open(opts.report,'xb') as fp:fp.write(raw)
    if opts.sweep:
        totals=Counter()
        passes=0
        for seed in range(100,120):
            stats=evaluate(seed,200,['full','stock_first','bounded','first','stale'])['stats']
            assert all(stats[s]['correct']==200 for s in ['full','stock_first','bounded'])
            assert stats['stale']['correct']==0
            passes+=int(stats['first']['weight']>0)
            for s in ['full','stock_first','bounded']:
                totals[s]+=round(stats[s]['avg_musd']*200)
        print('20 批 × 200 题，first 达标批次',passes,'/20')
        print('平均 mUSD',{s:v/4000 for s,v in totals.items()})
        print('相对先查库存节约 %.2f%%' % (100*(1-totals['bounded']/totals['stock_first'])))
