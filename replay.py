"""Recompute a downloaded validation record against the local snapshot."""
import json,sys
from pathlib import Path
from engine import search

if __name__=='__main__':
    if len(sys.argv)>1:
        saved=json.loads(Path(sys.argv[1]).read_text(encoding='utf-8'))
        if saved!=search(saved['query']):
            sys.exit('记录不一致，请检查参数、快照或评分版本。')
        print('复算一致',saved['digest'])
    else:
        for params in [{},{'strategy':'速度优先'},{'fault':'虚假低价'},{'max_price':10}]:
            d=search(params)
            print(params or '默认任务',[(p['sku'],p['total']) for p in d['offers']])
            print('UID → 权重',d['weights'])
