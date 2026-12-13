const $=s=>document.querySelector(s), form=$('#form'),fault=$('#fault')
const labels={quantity:'采购数量（件）',max_price:'单价上限（元）',days:'最迟发货（天）',cotton:'最低含棉量（%）',color:'颜色',strategy:'路由策略'}
const options=s=>s.enum.map(x=>`<option>${x}</option>`).join('')
let state,config,serial=0,timer
function notify(msg){
  $('#toast').textContent=msg
  clearTimeout(timer);timer=setTimeout(()=>$('#toast').textContent='',2800)
}
async function call(name,args){
  const resp=await fetch('/call',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,arguments:args})})
  const result=await resp.json()
  if(!resp.ok) throw Error(result.error)
  return result
}
function download(content,file){
  let a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(content,null,2)],{type:'application/json'}))
  a.download=file+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
async function run(q,silent=false){
  let id=++serial
  try{
    const data=await call('search_products',q)
    if(id!==serial)return
    state=data;render()
    if(!silent)notify('验证完成 · 找到 '+state.offers.length+' 款合格商品')
  }catch(e){notify(e.message)}
}
function shirt(p){
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><g stroke="#a4a8b3" fill="${p.color==='白色'?'#f3f3f4':'#adc9ed'}"><path d="M33 13 15 22 5 73 18 77 28 43 26 84 Q50 91 74 84L72 43 82 77 95 73 85 22 67 13Z"/><path d="M33 13 39 8H61L67 13 61 32 50 23 39 32Z"/><path fill="#9da3ae" d="M38 13H62L50 23Z"/><path d="M48 25V86M52 25V86M58 39H69V49L64 52 58 49Z" fill="none"/><path d="M50 31V82" stroke-dasharray="2 9" stroke-width="2"/></g></svg>`
}
function render(){
  let {offers:o,nodes:n,query:q,fee,platform,digest}=state
  $('#stats').innerHTML=[['服务矿工',n.length,'个节点'],['合格商品',o.length,'款'],['最低合格单价',o.length?'¥'+Math.min(...o.map(p=>p.unit)):'—','/ 件'],['首选调用费',fee,'mUSD']].map(([l,x,u])=>`<div>${l}<div class="num">${x}<em>${u}</em></div></div>`).join('')
  $('#results').innerHTML=`<div class="row spread"><h3>采购结果 · ${o.length} 款</h3><span class="muted">${q.strategy}　/　${q.quantity} 件　/　${q.fault}</span></div>
    <p class="muted">按矿工路由分排序，同节点低价优先。工厂参考价不含运税。</p>`+
    (o.map((p,i)=>`<div class="offer">${shirt(p)}<div class="grow"><strong>${p.title}</strong>${i?'':'<span class="pill">路由首选</span>'}<p>${p.name} · ${p.color} · ${p.cotton}% 棉<br>${p.moq} 件起订　${p.days} 天发货</p></div>
    <div class="price"><strong>¥${p.unit}</strong> / 件<p>共 ¥${p.total.toLocaleString()}</p></div><button class="btn ghost" data-quote="${p.sku}">查看报价</button></div>`).join('')||'<p>没有符合条件的商品。请检查预算、起订量和交期，或重置条件。</p>')+
    `<details><summary>查看全部候选与淘汰原因</summary>${n.map(m=>m.items.map(p=>`<p>${m.name} · ${p.sku} · ¥${p.unit} · ${p.cotton}% 棉　${m.bad.join('、')||p.reasons.join('、')||'通过'}</p>`).join('')||m.name+' 离线').join('')}</details>`
  $('#audit').innerHTML=`<p>本轮模拟奖池 ${o.length?100:0} 积分　·　平台收入 ${platform} mUSD　·　点击节点查看打分依据</p>
  <div class="scroll"><table><thead><tr>${'矿工 状态 响应 费用 路由分 质量分 权重 模拟积分 服务收入'.split(' ').map(x=>'<th>'+x+'</th>').join('')}</tr></thead>
  <tbody>${n.map(m=>`<tr><td><button class="link" data-uid="${m.uid}">0${m.uid}　${m.name} ↗</button></td><td>${m.bad.join('、')||(m.matched?'通过':'无匹配')}</td><td>${m.ms} ms</td><td>${m.fee} mUSD</td><td>${m.route}</td><td>${m.score}</td><td>${(m.weight*100).toFixed(2)}%<div class="bar"><div style="width:${m.weight*100}%"></div></div></td><td>${m.reward}</td><td>${m.service.toFixed(1)} mUSD</td></tr>`).join('')}</tbody></table></div>
  <div class="row spread"><p class="muted">SHA-256　${digest.slice(0,18)}…　 /　1 mUSD = 0.001 USD</p><button class="link" id="save">导出验证记录 ↓</button></div>`
  $('#save').onclick=()=>download(state,'validation-'+digest.slice(0,8))
}
function modal(html){$('#detail').innerHTML=html;$('dialog').showModal()}
document.addEventListener('click',async e=>{
  const {quote,uid}=e.target.dataset
  if(uid){
    let m=state.nodes.find(n=>n.uid==uid)
    modal(`<h2>${m.name}</h2><p>UID 0${uid} · ${m.kind} · 报价年龄 ${m.age} h</p>`+m.metrics.map((x,i)=>`<div class="row spread line">${['字段准确率 A','需求匹配率 P','时效 F','可用率 U','响应效率 T'][i]}<b>${x}%</b></div>`).join('')+`<p>${m.bad.join('、')||(m.matched?'通过验证':'无匹配商品')} · Q = ${m.score}</p>`)
  }
  if(quote)try{
    let result=await call('request_quote',{...state.query,sku:quote}),p=result.offer
    modal(`<small>QUOTE / ${p.sku}</small><h2>${p.title}</h2><p>${p.city} · ${p.name} · ${p.color} · ${p.cotton}% 棉</p>
    <p>货品 ¥${p.price} ＋ 定制 ¥${p.unit-p.price}　×　${result.query.quantity} 件</p>
    <div class="num">¥${p.total.toLocaleString()}</div><p>${p.days} 天发货 · 库存 ${p.stock} 件<br>模拟${result.basis}</p><button class="btn" id="export">下载报价 JSON ↓</button>`)
    $('#export').onclick=()=>download(result,quote)
  }catch(e){notify(e.message)}
})
form.onsubmit=e=>{
  e.preventDefault()
  const q={logo:form.elements.logo.checked,fault:fault.value}
  for(let [k,v] of new FormData(form))if(k!=='logo')q[k]=config.schema[k].type==='integer'?Number(v):v
  run(q)
}
form.onreset=()=>{fault.selectedIndex=0;run({})}
fault.onchange=()=>run({...state.query,fault:fault.value})
$('#copy').onclick=async()=>{
  try{await navigator.clipboard.writeText($('#config').textContent);notify('已复制 MCP 配置')}
  catch{notify('请选中配置手动复制')}
}
function menu(){
  let active=[...document.querySelectorAll('nav a')].filter(a=>$(a.hash).getBoundingClientRect().top<160).pop()
  if(window.scrollY+innerHeight>=document.documentElement.scrollHeight-4)active=$('nav a:last-child')
  document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('active',a===active))
}
window.addEventListener('scroll',menu)
async function init(){
  config=await (await fetch('/config')).json()
  $('#config').textContent=JSON.stringify(config.config,null,2)
  $('#list').innerHTML=config.tools.map(t=>`<details><summary>${t.name}</summary><p>${t.description}</p><pre>${JSON.stringify(t.inputSchema,null,2)}</pre></details>`).join('')
  fault.innerHTML=options(config.schema.fault)
  $('#fields').innerHTML=Object.entries(labels).map(([k,l])=>{
    let s=config.schema[k]
    return `<label>${l}${s.enum?`<select name="${k}">${options(s)}</select>`:`<input name="${k}" type="number" required min="1" max="${s.maximum}" value="${s.default}">`}</label>`
  }).join('')
  await run({},true);menu()
}
init().catch(e=>notify(e.message))
