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
const price=x=>x.billing==='order'?(x.base/100)+'%':usd(x.base)
const basis=x=>x.billing==='order'?'成交抽佣':'按次查询'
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
 $('#example').textContent=JSON.stringify({name:'invoke_service',arguments:example(items[0]||services[0])},null,2)+'\n\n'+JSON.stringify({name:'task_usage',arguments:{task_id:'run-01'}},null,2)
 $('#notice').textContent=changed?(exists?(items.length?'保存后生效，已有 Token 保持不变。':'保存后将撤销全部服务访问权限。'):''):(accessConfig?'请复制并妥善保存配置，刷新后无法再次查看。':'')
}
function render(){
 $('#summary').textContent=services.length+' 项服务 · '+(cats.length-1)+' 个分类 · 按次查询或成交抽佣'
 $('#cats').innerHTML=cats.map((name,i)=>`<button class="${i===category?'active':''}" data-cat="${i}">${icon(i)}${name}<small>${services.filter(x=>!i||x.category===name).length}</small></button>`).join('')
 const term=$('#search').value.toLowerCase().trim()
 const data=services.filter(x=>(!category||x.category===cats[category])&&(!$('#local').checked||x.local)&&
    [true,x.billing==='query',x.billing==='order',x.billing==='query'&&!x.base][$('#cost').selectedIndex]&&
    [x.name,x.id,x.tags,x.method,x.description,x.category,x.owner,basis(x)].join(' ').toLowerCase().includes(term))
 $('#count').textContent=data.length+' 项服务'
 $('#results').innerHTML=data.map(x=>{
   const i=cats.indexOf(x.category),on=selected.has(x.id)
   return `<article><div class="icon" style="--c:${colors[i]}">${icon(i,24)}</div>
   <div class="info"><div class="row"><button class="text title" data-view="${x.id}">${esc(x.name)}</button><span class="tag">${x.category}</span></div>
   <p>${esc(x.description)}</p></div>
   <div class="rate"><strong>${price(x)}</strong><small>${basis(x)}</small></div>
   <button class="pick ${on?'on':''}" aria-pressed="${on}" data-pick="${x.id}">${on?'✓ 已选':'＋ 选择'}</button></article>`
 }).join('')||'<div class="empty">暂无匹配的服务。<button class="text accent" data-reset="1">重置筛选</button></div>'
 scope()
}
function reset(){
 category=0;$('#local').checked=false;$('#cost').selectedIndex=0;$('#search').value='';render()
}
function modal(content){
 $('#body').innerHTML=content
 if(!$('#modal').open)$('#modal').showModal()
 $('#modal').scrollTop=0
}
function example(d){
 const args={service_id:d.id,query:d.example,task_id:'run-01',step_id:'step-01'}
 if(d.billing==='order')Object.assign(args,{amount_cents:10000,confirm_order:true})
 return args
}
function view(id){
 const d=services.find(s=>s.id===id),order=d.billing==='order'
 modal(`<h2>${esc(d.name)}</h2><code>${d.id}</code>　·　${esc(d.owner)}<p>${esc(d.description)}</p>
 <b>${basis(d)}　${price(d)}</b>
 <label>${order?'模拟成交金额（美元）':'成功查询次数'}<input id="amount" type="number" value="${order?100:1}" min="${order?0.01:1}" max="1000000" step="${order?0.01:1}"></label><p id="fee"></p>
 <details><summary>查看调用样例</summary><pre>${esc(JSON.stringify({name:'invoke_service',arguments:example(d)},null,2))}</pre><p>固定模拟返回　${esc(d.sample)}</p></details>
 <button class="primary" data-pick="${d.id}">${selected.has(id)?'移出已选':'选择此服务'}</button>`)
 const amount=$('#amount')
 amount.oninput=()=>{
   const total=order?Math.floor((Math.round(amount.valueAsNumber*100)*d.base+5000)/10000)/100:d.base*amount.valueAsNumber/1000
   $('#fee').textContent=amount.value&&amount.checkValidity()?'预计费用　$'+total.toFixed(order?2:3)+(order?'　未成交不计费':'　重复步骤不重复计费'):'请输入有效数值'
 }
 amount.oninput()
}
function sell(){
 modal(`<h2>上架 MCP 服务</h2><p>在本机发布模拟服务，请勿填写密钥。</p>
 <form id="listing"><div class="inputs two">
 <label>服务名称<input required maxlength="32" name="name" placeholder="例如 物流追踪"></label>
 <label>分类<select name="category">${opts(cats.slice(1))}</select></label>
 <label>服务标识<input name="id" required maxlength="40" placeholder="parcel-tracker"></label>
 <label>提供商<input name="owner" required maxlength="32"></label>
 <label>计费方式<select name="billing" id="billing"><option value="query">按次查询</option><option value="order">成交抽佣</option></select></label>
 <label><span id="unit">单价（美元 / 次）</span><input type="number" id="rate" name="rate" required value="0.005" step="0.001" min="0" max="10"></label></div>
 <label>服务说明<input name="description" required maxlength="160"></label>
 <label>示例输入<input name="example" required maxlength="80"></label>
 <label>模拟返回<input name="sample" required maxlength="160"></label>
 <button class="primary">确认上架</button><p id="message"></p></form>`)
 $('#billing').onchange=()=>{
   const order=$('#billing').value==='order'
   $('#unit').textContent=order?'成交抽佣（%）':'单价（美元 / 次）'
   Object.assign($('#rate'),order?{min:0.01,max:100,step:0.01,value:2}:{min:0,max:10,step:0.001,value:0.005})
 }
 $('#listing').onsubmit=async e=>{
   e.preventDefault()
   const data=Object.fromEntries(new FormData(e.target))
   data.base=Math.round(Number(data.rate)*(data.billing==='order'?100:1000));data.method=data.id
   try{
     const d=await post('/publish',data)
     $('#modal').close();services.unshift(d);reset();window.scrollTo(0,0);toast('已上架 '+d.name)
   }catch(err){if($('#message'))$('#message').textContent=err.message}
 }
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
 services=cfg.services;selected=new Set(cfg.scope||[]);cats=['全部服务',...cfg.schema.categories]
 $('#grant').onclick=()=>grant()
 $('#rotate').onclick=()=>grant(true)
 $('#copy').onclick=async()=>{try{await navigator.clipboard.writeText(accessConfig);toast('私密配置已复制，请勿分享')}catch{$('#secret').open=true}}
 $('#search').oninput=render
 $('#cost').onchange=$('#local').onchange=render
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
init().catch(e=>{$('#summary').textContent='加载失败，请刷新页面。'+e.message})
