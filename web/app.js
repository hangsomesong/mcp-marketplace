const $=s=>document.querySelector(s)
const paths=[
'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
'M4 7h16l1 14H3L4 7z M8 10V6a4 4 0 0 1 8 0v4',
'M5 15V5Q5 2 12 2T19 5V15Q19 18 16 18H8Q5 18 5 15Z M5 11h14M9 2v9m-2 3h1m8 0h1M9 18l-3 4m9-4 3 4',
'M2 5h20v5a2 2 0 0 0 0 4v5H2v-5a2 2 0 0 0 0-4z M15 5v3m0 3v2m0 3v3',
'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6',
'M12 22Q4 14 4 10a8 8 0 1 1 16 0q0 4-8 12 M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
'M7 6l-6 6 6 6m10-12 6 6-6 6M14 3l-4 18',
'M3 6h18v15H3z M8 6V3h8v3M3 11q9 5 18 0M12 12v4',
'M2 20h20M5 16v-4m6 4V9m6 7V6M3 8l6-4 4 1 7-3',
'M2 5h12v12H2z M14 9h4l4 5v3h-8 M8 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M20 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
'M4 3v6q3 4 6 0V3M7 3v18M19 21V3q-6 4-5 11h5',
'M3 5v15m18 0v-7H3m0 4h18M6 13V8h5v5m2 0V8h6l2 5',
'M2 11l10-9 10 9M5 9v12h14V9M10 21v-7h4v7',
'M2 9l10-6 10 6-10 6zM6 12v5q6 5 12 0v-5m4-3v8',
'M3 21l2-6L18 2l4 4-13 13zM15 5l4 4M4 21h17',
'M3 4h18v16H3zM10 8l6 4-6 4z',
'M6 18h12a4 4 0 1 0 0-8A7 7 0 0 0 5 9a5 5 0 0 0 1 9Z',
'M3 10h5l12-6v16L8 14H3zM8 14l2 7H6l-2-7',
'M2 5h12M8 2v3M5 8l7 7M12 5Q10 13 3 16M12 21l5-12 5 12M14 17h6']
const colors=['','#ff8656','#6dacff','#c690ff','#62d6c2','#73d793','#b1a2ff','#f2b963','#ef89a9','#e7b366','#ff9777','#7acbeb','#af97fe','#78ddad','#ff9db5','#bb93ff','#95b4ff','#ffc472','#65d6cc']
function icon(i,size=19){return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${paths[i]}"/></svg>`}
function esc(v){return String(v).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')}
function opts(list){return list.map(x=>`<option>${esc(x)}</option>`).join('')}
const usd=n=>n?'$'+(n/1000).toFixed(3):'免费'
let page=1, lastFilter='',marketScroll=0
const size=12
let cfg,services,cats,category=0,timer,selected,accessConfig=null
const price=x=>x.base==null?'—':usd(x.base)
const rate=x=>x.rate_bps?(x.rate_bps/100)+'%':'—'
const speed=x=>x.p50_ms?x.p50_ms+' ms':'—'
const accuracy=x=>x.accuracy!=null?x.accuracy.toFixed(2)+'%':'—'
const success=x=>x.success!=null?x.success.toFixed(2)+'%':'—'
const volume=x=>x.calls?x.calls.toLocaleString('en-US'):'—'
function toast(msg){$('#toast').textContent=msg;clearTimeout(timer);timer=setTimeout(()=>$('#toast').textContent='',2600)}
async function post(path,data){
 const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json','X-Market-Session':cfg.session},body:JSON.stringify(data)})
 const result=await r.json()
 if(!r.ok)throw Error(result.error||'请求失败')
 return result
}
function scope(){
 const items=services.filter(x=>selected.has(x.id))
 $('#picked').textContent='已选 '+items.length+'　→'
 $('#accessCount').textContent='接入的服务 · '+items.length
 const saved=new Set(cfg.scope||[])
 const pending=services.filter(x=>saved.has(x.id)&&!selected.has(x.id))
 $('#scope').innerHTML=items.map(x=>entry(x,saved.has(x.id)?'已接入':'待授权','移除')).join('')+
   pending.map(x=>entry(x,'待移除','恢复')).join('')||'<div class="empty">还没有接入服务。<a class="accent" href="#market">去市场选择 →</a></div>'
 $('.controls').hidden=!items.length&&!pending.length
 const exists=cfg.scope!==null, changed=!exists||cfg.scope.length!==items.length||cfg.scope.some(id=>!selected.has(id))
 $('#grant').disabled=!exists&&!items.length||exists&&!changed
 $('#grant').textContent=exists?(changed?'保存授权':'授权已保存'):'生成统一配置'
 $('#rotate').hidden=!exists||changed||!items.length
 $('#copy').hidden=$('#secret').hidden=!accessConfig||changed
 $('#notice').textContent=changed?(exists?(items.length?'保存后生效，已有 Token 保持不变。':'保存后将撤销全部服务访问权限。'):''):(accessConfig?'请复制并妥善保存配置，刷新后无法再次查看。':'')
}
async function grant(rotate=false){
 if(rotate&&!confirm('重置后旧 Token 会立即失效，旧任务记录无法通过新 Token 读取。确定重置？'))return
 const ids=[...selected],update=cfg.scope!==null&&!rotate
 $('#grant').disabled=$('#rotate').disabled=true
 try{
   const data=await post('/grant',{services:ids,update})
   cfg.scope=ids
   if(!update){
     accessConfig=JSON.stringify(data,null,2)
     $('#config').textContent=accessConfig
     $('#secret').open=false
   }
   scope()
   $('#notice').textContent=update?'已更新授权，现有客户端可继续使用。':'已生成。请现在复制并妥善保存，刷新后无法再次查看。'
 }catch(e){scope();$('#notice').textContent=e.message}
 finally{$('#rotate').disabled=false}
}
async function init(){
 cfg=await (await fetch('/config')).json()
 services=cfg.services;selected=new Set((cfg.scope||[]).filter(id=>services.some(x=>x.id===id)));cats=['全部服务',...cfg.schema.categories]
 $('#grant').onclick=()=>grant()
 $('#rotate').onclick=()=>grant(true)
 $('#copy').onclick=async()=>{try{await navigator.clipboard.writeText(accessConfig);toast('私密配置已复制，请勿分享')}catch{$('#secret').open=true}}
 $('#search').oninput=render
 $('#cost').onchange=$('#sort').onchange=render
 $('#reset').onclick=reset;$('#sell').onclick=sell
 document.addEventListener('keydown',e=>{
   if(!$('#market').hidden&&e.key==='/'&&!$('#modal').open&&document.activeElement!==$('#search')){e.preventDefault();$('#search').focus()}
 })
 document.addEventListener('click',e=>{
   const b=e.target.closest('button')
   if(!b)return
   const {cat,view:id,pick,reset:clear}=b.dataset
   if(b.dataset.page){page=Number(b.dataset.page);render();$('.catalog').scrollIntoView({block:'start'})}
   if(cat!==undefined){category=Number(cat);render();$('#cats .active').scrollIntoView({block:'nearest',inline:'nearest'})}
   if(b.dataset.add)sell()
   if(id)view(id)
   if(b.dataset.chat)view(b.dataset.chat,'chat')
   if(pick){
     if(selected.has(pick))selected.delete(pick);else selected.add(pick)
     if($('#modal').open)$('#modal').close()
     render()
   }
   if(clear)reset()
 })
 render()
 setInterval(()=>{
   if(!document.hidden&&!$('#modal').open&&!$('#market').hidden)
     reloadCatalog().catch(()=>{}) // keep the last complete snapshot offline
 },60000)
 window.addEventListener('hashchange',route);route()
}
// ready


function entry(x,status,action){
 const c=colors[cats.indexOf(x.category)]
 return `<div class="item row"><button class="identity text" data-view="${x.id}"><span class="seal" style="--c:${c}">${esc([...x.name][0])}</span><span class="company"><strong>${esc(x.name)}</strong><small>${esc(x.category)} · ${esc(x.id)}</small></span></button><span class="tariff">${price(x)} / 次${x.rate_bps?' · 成交 '+rate(x):''}</span><span class="state ${status.startsWith('待')?'dirty':''}">${status}</span>${action?`<button class="text" data-pick="${x.id}">${action}</button>`:''}</div>`
}
function route(){
 const dest=['#listings','#access'].includes(location.hash)?location.hash:'#market'
 if(!$('#market').hidden&&dest!=='#market')marketScroll=window.scrollY
 document.querySelectorAll('main>section').forEach(s=>s.hidden='#'+s.id!==dest)
 document.querySelectorAll('#sections a').forEach(a=>{
   if(a.getAttribute('href')===dest)a.setAttribute('aria-current','page')
   else a.removeAttribute('aria-current')
 })
 $('#secret').open=false
 const demo=location.hash.match(/^#demo\/([a-z0-9_-]+)$/)
 if(demo&&services.some(x=>x.id===demo[1]))view(demo[1],'demo')
 else if($('#modal').open)$('#modal').close()
 window.scrollTo(0,dest==='#market'?marketScroll:0)
 if(dest==='#market'&&typeof paint==='function')paint()
}
function render(){
 $('#summary').textContent=services.length+' 家提供商 · '+(cats.length-1)+' 个分类 · 一个 Token 统一接入'
 $('#cats').innerHTML=cats.map((name,i)=>`<button class="${i===category?'active':''}" data-cat="${i}">${icon(i)}${name}<small>${services.filter(x=>!i||x.category===name).length}</small></button>`).join('')
 const term=$('#search').value.trim().toLowerCase()
 const data=services.filter(x=>(!category||x.category===cats[category])&&
 [true,x.base!=null,!!x.rate_bps,x.base===0][$('#cost').selectedIndex]&&
 [x.name,x.id,x.tags,x.description,x.category].join(' ').toLowerCase().includes(term))
 const order=$('#sort').selectedIndex
 if(order){
   const key=['','base','rate_bps','p50_ms','success','calls','rating','accuracy'][order]
   if(order===8)data.sort((a,b)=>(b.validation?.points??-1)-(a.validation?.points??-1))
   else data.sort((a,b)=>a[key]==null?Number(b[key]!=null):b[key]==null?-1:(a[key]-b[key])*(order<4?1:-1))
 }
 const filter=JSON.stringify([term,category,order,$('#cost').selectedIndex])
 if(filter!==lastFilter){page=1;lastFilter=filter}
 const total=Math.ceil(data.length/size)
 page=Math.max(1,Math.min(page,total))
 $('#pages').innerHTML=total<2?'':`<button data-page="${page-1}" ${page===1?'disabled':''}>上一页</button><span>${page} / ${total}</span><button data-page="${page+1}" ${page===total?'disabled':''}>下一页</button>`
 $('#count').textContent=data.length+' 家提供商'
 const mine=services.filter(x=>x.local)
 $('#listedCount').textContent='上架的服务 · '+mine.length
 $('#mine').innerHTML=mine.map(x=>entry(x,'已上架')).join('')||'<div class="empty">还没有上架服务。<button class="text accent" data-add="1">上架第一个服务 →</button></div>'
 const cols=['Without Pay','Pay','响应 P50','任务正确率','服务成功率','调用量']
 const head=`<div class="provider headings"><span>提供商 / 买家评分</span>${cols.map(c=>'<span>'+c+'</span>').join('')}<span>操作</span></div>`
 $('#results').innerHTML=data.length?head+data.slice((page-1)*size,page*size).map(x=>{
   const i=cats.indexOf(x.category),on=selected.has(x.id)
   const metrics=[price(x)+(x.base?' / 次':''),rate(x),speed(x),accuracy(x),success(x),volume(x)]
   return `<div class="provider">
   <button class="identity text" data-view="${x.id}"><span class="seal" style="--c:${colors[i]}">${esc([...x.name][0])}</span>
   <span class="company"><strong>${esc(x.name)}</strong><small>${category?'':x.category+' · '}${x.rating?'<em>★ '+x.rating.toFixed(1)+'</em> ('+x.reviews.length+')':'暂无评价'}</small></span></button>
   ${metrics.map((v,j)=>`<span class="value v${j}${j===3&&x.validation&&!x.validation.qualified?' low':''}"><small>${cols[j]}</small>${v}</span>`).join('')}
   <div class="operations"><button class="talk" data-chat="${x.id}" title="与${esc(x.name)}会话" aria-label="与${esc(x.name)}会话"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M20 14a4 4 0 0 1-4 4h-6l-6 3V7a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4Z"/><path d="M8 9h8M8 13h5"/></svg></button><button class="pick ${on?'on':''}" aria-pressed="${on}" data-pick="${x.id}">${on?'✓ 已选':'＋ 选择'}</button></div></div>`
 }).join(''):'<div class="empty">暂无匹配的提供商。<button class="text accent" data-reset="1">重置筛选</button></div>'
 scope()
}
function reset(){
 category=0;page=1;$('#cost').selectedIndex=$('#sort').selectedIndex=0;$('#search').value='';render()
}
function modal(content){
 $('#body').innerHTML=content
 if(!$('#modal').open)$('#modal').showModal()
 $('#modal').scrollTop=0
}
async function reloadCatalog(){
 const info=await (await fetch('/config')).json()
 services=info.services
 render()
}
function view(id,tab='buy',notice=''){
 const d=services.find(s=>s.id===id)
 modal(`<h2>${esc(d.name)}</h2><p>${d.category} · ${esc(d.description)}</p>
 <div class="tabs">${[['buy','服务价格'],['demo','调用示例'],['chat','会话'],['review','买家评价 ('+d.reviews.length+')']].map(([k,title])=>`<button class="${tab===k?'active':''}" data-tab="${k}">${title}</button>`).join('')}</div>
 <div id="panel"></div><p role="status" class="accent" id="notice2">${esc(notice)}</p>`)
 $('#body').querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>view(id,b.dataset.tab))
 if(tab==='demo')return showcase(d)
 if(tab==='chat')return chat(d)
 if(tab==='review')return reviews(d)
 const m=d.validation
 $('#panel').innerHTML=`${m?`
 <p>任务正确率 <b>${accuracy(d)}</b>　·　服务成功率 <b>${success(d)}</b></p>
 <details class="checks"><summary>本地模拟抽测 · ${m.points.toFixed(2)} / 65 分 · ${m.qualified?'正确率达标':'未达标，本轮权重为零'}</summary>
 <p>${new Date(m.checked*1000).toLocaleString()} · 随机区间检索 · 每 5 分钟一轮</p>
 <p>任务正确率（40 分）　答对 ${m.correct} / 有效返回 ${m.completed}<br>
 服务成功率（25 分）　有效返回 ${m.completed} / 请求 ${m.requests}</p>
 <p>答错计入有效返回，超时或格式错误计入失败。正确率达到 95% 才能参与分配。同类模拟权重为 ${(m.weight*100).toFixed(2)}%。</p>
 <p>仅测试模拟数据检索，不代表真实业务准确性。</p></details>`:'<p>暂无抽测数据</p>'}
 ${d.calls?`<p>近 7 天模拟调用 ${volume(d)} 次　·　响应中位数 ${speed(d)}</p>`:''}
 <div class="offers">${d.base!=null?`<button data-mode="query">Without Pay · 查询<b>${price(d)} / 次</b></button>`:''}${d.rate_bps?`<button data-mode="order">Pay · 成交<b>${rate(d)} 佣金</b></button>`:''}</div>
 <form id="purchase"><div id="ask"><div class="row prompt-label"><label for="question">查询内容</label><button type="button" class="text accent right" id="fill">填入示例 ↙</button></div><input id="question" placeholder="输入要查询的内容" required maxlength="120"></div>
 <label id="bill">模拟成交金额（美元）<input id="amount" type="number" min="0.01" max="1000000" step="0.01" value="100"></label>
 <p id="due"></p><button class="primary" id="checkout"></button></form>
 <p>仅模拟交易，不会扣款。查询和成交分别计费，同一步只收一种费用。</p>`
 let order=false,step=crypto.randomUUID()
 const amount=$('#amount'),ask=$('#question'),buy=$('#checkout')
 $('#fill').onclick=()=>{ask.value=d.example;ask.focus()}
 function calc(){
   const fee=order?Math.floor((Math.round(amount.valueAsNumber*100)*d.rate_bps+5000)/10000)*10:d.base
   $('#due').textContent=Number.isFinite(fee)&&fee>=0?'本次费用　'+usd(fee):'请输入有效金额'
 }
 function mode(b){
   order=b.dataset.mode==='order'
   $('#ask').hidden=ask.disabled=order
   $('#bill').hidden=amount.disabled=!order
   amount.required=order
   ask.required=!order
   buy.textContent=order?'确认模拟成交':'确认模拟查询'
   $('#panel').querySelectorAll('[data-mode]').forEach(el=>el.classList.toggle('active',el===b))
   calc()
 }
 $('#panel').querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>mode(b))
 mode($('[data-mode]'));amount.oninput=calc
 $('#purchase').onsubmit=async e=>{
   e.preventDefault()
   if(buy.disabled)return
   buy.disabled=true
   const data={service_id:id,task_id:'market',step_id:step,query:order?'模拟成交':ask.value}
   if(order)Object.assign(data,{confirm_order:true,amount_cents:Math.round(amount.valueAsNumber*100)})
   try{
     const r=await post('/buy',data)
     step=crypto.randomUUID()
     await reloadCatalog()
     if(!buy.isConnected)return
     const msg=r.output+' · 费用 '+usd(r.fee_musd)
     if(r.fee_musd>0)view(id,'review',msg)
     else $('#notice2').textContent=msg
   }catch(err){if(buy.isConnected)$('#notice2').textContent=err.message}
   finally{buy.disabled=false}
 }
}
function showcase(d){
 const orderOnly=d.base==null
 const prompt=orderOnly?'确认一笔 100 美元的模拟订单。':d.example
 const output=orderOnly?'模拟成交成功':d.sample
 const cost=orderOnly?'成交佣金 '+usd(d.rate_bps*10):'查询费用 '+price(d)
 const headline=d.name+' · '+d.category
 const promo=[headline,d.description,'用户提问：'+prompt,'模拟返回：'+output,cost+(d.rate_bps?' · 成交费率 '+rate(d):''),'MCP Marketplace · 模拟演示'].join('\n')
 $('#panel').innerHTML=`<div class="showcase">
 <div class="row"><span class="seal" style="--c:${colors[cats.indexOf(d.category)]}">${esc([...d.name][0])}</span><strong>${esc(headline)}</strong><small class="right">模拟演示</small></div>
 <div class="demo-query">${esc(prompt)}</div>
 <div class="demo-response"><small>模拟返回</small><strong>${esc(output)}</strong></div>
 <div class="demo-metrics"><span>${cost}</span>${d.p50_ms?'<span>响应 P50　'+speed(d)+'</span>':''}${d.rate_bps?'<span>成交抽佣　'+rate(d)+'</span>':''}</div>
 </div>
 <div class="row demo-actions"><button class="primary" id="tryDemo">带入${orderOnly?'成交金额':'查询内容'} →</button><button id="copyDemo">复制宣传文案</button></div>
 <p>预览不计费。带入后仍需手动确认，不会自动提交。</p>
 <textarea id="promo" hidden rows="6" readonly aria-label="宣传文案"></textarea>`
 $('#tryDemo').onclick=()=>{
   view(d.id)
   if(!orderOnly)$('#fill').click()
   else $('#amount').focus()
 }
 const field=$('#promo'),status=$('#notice2')
 $('#copyDemo').onclick=async()=>{
   try{await navigator.clipboard.writeText(promo);status.textContent='宣传文案已复制'}
   catch{field.hidden=false;field.value=promo;field.select();status.textContent='请手动复制上方文案'}
 }
}
function reviews(d){
 const mine=d.reviews.find(r=>r.mine)
 $('#panel').innerHTML=(d.eligible?`<form id="review"><label>我的评分<select name="stars" required><option value="">选择星级</option>${[5,4,3,2,1].map(n=>`<option value="${n}" ${mine?.stars===n?'selected':''}>${'★'.repeat(n)}</option>`).join('')}</select></label>
 <textarea name="comment" maxlength="240" rows="2" placeholder="分享使用感受（选填）">${esc(mine?.comment||'')}</textarea>
 <button class="primary">${mine?'更新':'提交'}评价</button></form>`:'<p>完成付费查询或产生佣金的模拟订单后可评价。</p>')+
 (d.reviews.map(r=>`<div class="comment"><em>${'★'.repeat(r.stars)}</em>　${r.mine?'我的评价':'已购用户'}<p>${esc(r.comment)}</p></div>`).join('')||'<p>暂无买家评价</p>')
 if(d.eligible)$('#review').onsubmit=async e=>{
   e.preventDefault()
   const data=Object.fromEntries(new FormData(e.target))
   try{
     await post('/review',{...data,stars:Number(data.stars),service_id:d.id})
     await reloadCatalog()
     if(e.target.isConnected)view(d.id,'review','评价已保存')
   }catch(err){if(e.target.isConnected)$('#notice2').textContent=err.message}
 }
}
function chat(d){
 const key='provider-chat:'+d.id
 let messages=JSON.parse(localStorage.getItem(key)||'[]')
 $('#panel').innerHTML=`<p>本地模拟会话 · 可咨询能力、费用和速度。聊天免费，不会下单。</p>
 <div class="transcript" id="messages"></div><form id="chat" class="row"><input aria-label="咨询提供商" maxlength="180" required placeholder="例如，查询 100 次多少钱？"><button class="primary">发送</button></form><button class="text" id="clearChat">清空会话</button>`
 function paint(){
   $('#messages').innerHTML=messages.map(([q,a])=>`<div class="bubble me">${esc(q)}</div><div class="bubble">${esc(a)}</div>`).join('')||'<div class="bubble">'+esc(d.description)+'</div>'
   $('#messages').scrollTop=$('#messages').scrollHeight
 }
 paint()
 $('#clearChat').onclick=()=>{messages=[];localStorage.removeItem(key);paint()}
 $('#chat').onsubmit=e=>{
   e.preventDefault()
   const input=$('#chat input'),q=input.value.trim()
   if(!q)return
   const n=Number(q.match(/\d+(?:\.\d+)?/)?.[0]||1)
   const prev=messages.at(-1)?.[0]||''
   const what=/下单|佣金|订单|成交|查询|次|速度|响应|正确率|成功率|调用量/.test(q)?q:prev+' '+q
   let a=d.description
   if(/速度|响应|正确率|成功率|调用量/.test(what))a=d.calls?`近 7 天模拟调用 ${volume(d)} 次，响应中位数 ${speed(d)}。本轮模拟抽测的任务正确率为 ${accuracy(d)}，服务成功率为 ${success(d)}。`:'暂时没有性能数据。'
   else if(/下单|佣金|订单|成交/.test(what))a=d.rate_bps?`成交抽佣 ${rate(d)}。`+(/\d/.test(q)?`成交 ${n} 美元的佣金约为 ${usd(Math.floor((Math.round(n*100)*d.rate_bps+5000)/10000)*10)}。`:''):'该提供商不支持下单。'
   else if(/查询|价格|钱|次|费用|收费/.test(what))a=d.base==null?'不支持单次查询。':`查询单价 ${price(d)}，${Math.floor(n)} 次合计 ${usd(d.base*Math.floor(n))}。`+(d.rate_bps?'成交抽佣 '+rate(d)+'。':'')
   messages.push([q,a]);messages=messages.slice(-50);localStorage.setItem(key,JSON.stringify(messages));input.value='';paint()
 }
}
function sell(){
 modal(`<h2>上架服务</h2><p>每个分类下，一个提供商只需一行报价。</p>
 <form id="listing"><div class="inputs two">
 <label>提供商名称<input required maxlength="32" name="name"></label>
 <label>分类<select name="category">${opts(cats.slice(1))}</select></label>
 <label>标识<input name="id" required maxlength="40" placeholder="market-hub"></label>
 <label>Without Pay · 美元 / 次<input type="number" name="base" required value="0.005" step="0.001" min="0" max="10"></label></div>
 <label>Pay · 成交佣金（%）<input type="number" name="rate_bps" min="0.01" max="100" step="0.01" placeholder="不提供下单请留空"></label>
 <label>能力说明<input name="description" required maxlength="160"></label>
 <details class="demo-editor"><summary>宣传用调用示例（选填）</summary>
 <label>用户提问<input name="example" maxlength="120" placeholder="例如，上海到杭州还有二等座吗？"></label>
 <label>模拟返回<textarea name="sample" rows="2" maxlength="240" placeholder="例如，3 个车次有余票，可选二等座。"></textarea></label>
 <p>两项需同时填写。内容会在详情中公开展示，请勿包含密钥或真实订单信息。</p></details>
 <button class="primary">确认上架</button><p id="message"></p></form>`)
 $('#listing').onsubmit=async e=>{
   e.preventDefault()
   const data=Object.fromEntries(new FormData(e.target))
   data.base=Math.round(Number(data.base)*1000);data.rate_bps=data.rate_bps?Math.round(Number(data.rate_bps)*100):null
   try{
     await post('/publish',data);await reloadCatalog()
     $('#modal').close();reset();marketScroll=0;$('#listedCount').scrollIntoView({block:'nearest'});toast('已上架 '+data.name)
   }catch(err){if($('#message'))$('#message').textContent=err.message}
 }
}

init().catch(e=>{$('#summary').textContent='加载失败，请刷新页面。'+e.message})
