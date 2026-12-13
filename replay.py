"""Run an isolated example without touching local settings or usage."""
import tempfile
from pathlib import Path
import engine
if __name__=='__main__':
    with tempfile.TemporaryDirectory() as tmp:
        engine.DB=str(Path(tmp)/'demo.sqlite3')
        token=engine.issue(['rail','shop-order'])
        def call(name,**args):
            return engine.tool(name,dict(task_id='demo',**args),token)
        for i in range(100):
            call('invoke_service',service_id='rail',query='上海到杭州',step_id=str(i))
        retry=call('invoke_service',service_id='rail',query='上海到杭州',step_id='99')
        call('invoke_service',service_id='shop-order',query='demo',step_id='order',amount_cents=10000,confirm_order=True)
        summary=call('task_usage')
        print('重复步骤已复用',retry['replayed'],'计费步骤',len(summary['steps']),'总费用 USD',summary['total_musd']/1000)
