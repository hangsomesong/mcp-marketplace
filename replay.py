"""Recalculate a validation record from the marketplace."""
import json,sys
from pathlib import Path
from engine import tool

if __name__=='__main__':
    if len(sys.argv)>1:
        saved=json.loads(Path(sys.argv[1]).read_text(encoding='utf-8'))
        args={k:saved[k] for k in ('service_id','query','strategy','fault')}
        if saved!=tool('invoke_service',args):
            sys.exit('复算不一致，请检查本机服务、记录和算法版本。')
        print('复算一致',saved['digest'])
    else:
        for fault in ('正常','结果篡改'):
            res=tool('invoke_service',dict(service_id='rail',query='上海到杭州',strategy='最低费用',fault=fault))
            print(fault,'首选',res['selected']['owner'],'费用',res['fee'],'mUSD')
            print('UID → 权重',{n['uid']:n['weight'] for n in res['nodes']})
