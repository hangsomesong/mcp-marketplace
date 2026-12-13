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
'M2 20h20M5 16v-4m6 4V9m6 7V6M3 8l6-4 4 1 7-3']
const colors=['','#ff8656','#6dacff','#c690ff','#62d6c2','#73d793','#b1a2ff','#f2b963','#ef89a9']
function icon(i,size=19){return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${paths[i]}"/></svg>`}
function esc(v){return String(v).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')}
function opts(list){return list.map(x=>`<option>${esc(x)}</option>`).join('')}
const usd=n=>n?'$'+(n/1000).toFixed(3):'免费'
let cfg,services,cats,category=0,timer,selected,accessConfig=null
const price=x=>x.base==null?'—':usd(x.base)
const rate=x=>x.rate_bps?(x.rate_bps/100)+'%':'—'
const speed=x=>x.p50_ms?x.p50_ms+' ms':'—'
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
 $('#picked').textContent='已选 '+items.length+'　↓'
 $('#scope').innerHTML=items.map(x=>`<button data-pick="${x.id}">${esc(x.name)}　×</button>`).join('')||'<span>请先从市场选择要接入的服务。</span>'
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
 $('#cost').onchange=$('#sort').onchange=$('#local').onchange=render
 $('#reset').onclick=reset;$('#sell').onclick=sell
 document.addEventListener('keydown',e=>{
   if(e.key==='/'&&!$('#modal').open&&document.activeElement!==$('#search')){e.preventDefault();$('#search').focus()}
 })
 document.addEventListener('click',e=>{
   const b=e.target.closest('button')
   if(!b)return
   const {cat,view:id,pick,reset:clear}=b.dataset
   if(cat!==undefined){category=Number(cat);render();$('#cats .active').scrollIntoView({block:'nearest',inline:'nearest'})}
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
 if(location.hash==='#access')$('#access').scrollIntoView()
}
// ready


function render(){
 $('#summary').textContent=services.length+' 家提供商 · '+(cats.length-1)+' 个分类 · 一个 Token 统一接入'
 $('#cats').innerHTML=cats.map((name,i)=>`<button class="${i===category?'active':''}" data-cat="${i}">${icon(i)}${name}<small>${services.filter(x=>!i||x.category===name).length}</small></button>`).join('')
 const term=$('#search').value.trim().toLowerCase()
 const data=services.filter(x=>(!category||x.category===cats[category])&&(!$('#local').checked||x.local)&&
 [true,x.base!=null,!!x.rate_bps,x.base===0][$('#cost').selectedIndex]&&
 [x.name,x.id,x.tags,x.description,x.category].join(' ').toLowerCase().includes(term))
 const order=$('#sort').selectedIndex
 if(order){
   const key=['','base','rate_bps','p50_ms','success','calls','rating'][order]
   data.sort((a,b)=>a[key]==null?Number(b[key]!=null):b[key]==null?-1:(a[key]-b[key])*(order<4?1:-1))
 }
 $('#count').textContent=data.length+' 家提供商'
 const cols=['Without Pay','Pay','响应 P50','成功率','调用量']
 const head=`<div class="provider headings"><span>提供商 / 买家评分</span>${cols.map(c=>'<span>'+c+'</span>').join('')}<span>操作</span></div>`
 $('#results').innerHTML=data.length?head+data.map(x=>{
   const i=cats.indexOf(x.category),on=selected.has(x.id)
   const metrics=[price(x)+(x.base?' / 次':''),rate(x),speed(x),success(x),volume(x)]
   return `<div class="provider">
   <button class="identity text" data-view="${x.id}"><span class="seal" style="--c:${colors[i]}">${esc([...x.name][0])}</span>
   <span class="company"><strong>${esc(x.name)}</strong><small>${category?'':x.category+' · '}${x.rating?'<em>★ '+x.rating.toFixed(1)+'</em> ('+x.reviews.length+')':'暂无评价'}</small></span></button>
   ${metrics.map((v,j)=>`<span class="value v${j}"><small>${cols[j]}</small>${v}</span>`).join('')}
   <div class="operations"><button class="talk" data-chat="${x.id}" title="与${esc(x.name)}会话" aria-label="与${esc(x.name)}会话"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M20 14a4 4 0 0 1-4 4h-6l-6 3V7a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4Z"/><path d="M8 9h8M8 13h5"/></svg></button><button class="pick ${on?'on':''}" aria-pressed="${on}" data-pick="${x.id}">${on?'✓ 已选':'＋ 选择'}</button></div></div>`
 }).join(''):'<div class="empty">暂无匹配的提供商。<button class="text accent" data-reset="1">重置筛选</button></div>'
 scope()
}
function reset(){
 category=0;$('#local').checked=false;$('#cost').selectedIndex=$('#sort').selectedIndex=0;$('#search').value='';render()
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
 <div class="tabs">${[['buy','服务价格'],['chat','会话'],['review','买家评价 ('+d.reviews.length+')']].map(([k,title])=>`<button class="${tab===k?'active':''}" data-tab="${k}">${title}</button>`).join('')}</div>
 <div id="panel"></div><p role="status" class="accent" id="notice2">${esc(notice)}</p>`)
 $('#body').querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>view(id,b.dataset.tab))
 if(tab==='chat')return chat(d)
 if(tab==='review')return reviews(d)
 $('#panel').innerHTML=`<p>${d.calls?`近 7 天模拟统计　·　${volume(d)} 次调用，失败 ${d.failed} 次　·　成功率 ${success(d)}　·　响应中位数 ${speed(d)}`:"新上架，暂无统计数据。"}</p>
 <div class="offers">${d.base!=null?`<button data-mode="query">Without Pay · 查询<b>${price(d)} / 次</b></button>`:''}${d.rate_bps?`<button data-mode="order">Pay · 成交<b>${rate(d)} 佣金</b></button>`:''}</div>
 <form id="purchase"><label id="ask">查询内容<input id="question" placeholder="输入要查询的内容" maxlength="120"></label>
 <label id="bill">模拟成交金额（美元）<input id="amount" type="number" min="0.01" max="1000000" step="0.01" value="100"></label>
 <p id="due"></p><button class="primary" id="checkout"></button></form>
 <p>仅模拟交易，不会扣款。查询和成交分别计费，同一步只收一种费用。</p>`
 let order=false,step=crypto.randomUUID()
 const amount=$('#amount'),ask=$('#question'),buy=$('#checkout')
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
   const what=/下单|佣金|订单|成交|查询|次|速度|响应|成功率|调用量/.test(q)?q:prev+' '+q
   let a=d.description
   if(/速度|响应|成功率|调用量/.test(what))a=d.calls?`近 7 天模拟调用 ${volume(d)} 次，响应中位数 ${speed(d)}，成功率 ${success(d)}。`:'暂时没有性能数据。'
   else if(/下单|佣金|订单|成交/.test(what))a=d.rate_bps?`成交抽佣 ${rate(d)}。`+(/\d/.test(q)?`成交 ${n} 美元的佣金约为 ${usd(Math.floor((Math.round(n*100)*d.rate_bps+5000)/10000)*10)}。`:''):'该提供商不支持下单。'
   else if(/查询|价格|钱|次|费用|收费/.test(what))a=d.base==null?'不支持单次查询。':`查询单价 ${price(d)}，${Math.floor(n)} 次合计 ${usd(d.base*Math.floor(n))}。`+(d.rate_bps?'成交抽佣 '+rate(d)+'。':'')
   messages.push([q,a]);messages=messages.slice(-50);localStorage.setItem(key,JSON.stringify(messages));input.value='';paint()
 }
}
function sell(){
 modal(`<h2>上架提供商</h2><p>每个分类下，一个提供商只需一行报价。</p>
 <form id="listing"><div class="inputs two">
 <label>提供商名称<input required maxlength="32" name="name"></label>
 <label>分类<select name="category">${opts(cats.slice(1))}</select></label>
 <label>标识<input name="id" required maxlength="40" placeholder="market-hub"></label>
 <label>Without Pay · 美元 / 次<input type="number" name="base" required value="0.005" step="0.001" min="0" max="10"></label></div>
 <label>Pay · 成交佣金（%）<input type="number" name="rate_bps" min="0.01" max="100" step="0.01" placeholder="不提供下单请留空"></label>
 <label>能力说明<input name="description" required maxlength="160"></label>
 <button class="primary">确认上架</button><p id="message"></p></form>`)
 $('#listing').onsubmit=async e=>{
   e.preventDefault()
   const data=Object.fromEntries(new FormData(e.target))
   data.base=Math.round(Number(data.base)*1000);data.rate_bps=data.rate_bps?Math.round(Number(data.rate_bps)*100):null
   try{
     await post('/publish',data);await reloadCatalog()
     $('#modal').close();reset();window.scrollTo(0,0);toast('已上架 '+data.name)
   }catch(err){if($('#message'))$('#message').textContent=err.message}
 }
}

init().catch(e=>{$('#summary').textContent='加载失败，请刷新页面。'+e.message})
