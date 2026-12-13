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
const fastest=d=>Math.min(...d.nodes.map(n=>n.ms))
const quality=d=>Math.max(...d.nodes.map(n=>n.quality))
let services=[],cats=[],cfg,category=0,onlyStars=false,compare=[],timer,seq=0
const stars=new Set(JSON.parse(localStorage.getItem('market-stars')||'[]'))
function toast(msg){$('#toast').textContent=msg;clearTimeout(timer);timer=setTimeout(()=>$('#toast').textContent='',2500)}
async function api(name,args={}){
 const r=await fetch(name==='publish'?'/publish':'/call',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(name==='publish'?args:{name,arguments:args})})
 const data=await r.json()
 if(!r.ok)throw Error(data.error||'请求失败')
 return data
}
function render(){
 $('#cats').innerHTML=cats.map((name,i)=>`<button class="${i===category?'active':''}" data-cat="${i}">${icon(i)}${name}<small>${services.filter(x=>!i||x.category===name).length}</small></button>`).join('')
 let term=$('#search').value.toLowerCase().trim()
 let data=services.filter(x=>(!category||x.category===cats[category])&&(!onlyStars||stars.has(x.id))&&(!$('#local').checked||x.local)&&
    [true,!x.base,x.base>0,x.base<=5][$('#cost').selectedIndex]&&
    [x.name,x.id,x.tags,x.method,x.description,x.category,...x.nodes.map(n=>n.owner)].join(' ').toLowerCase().includes(term))
 const sort=[null,(a,b)=>a.base-b.base,(a,b)=>fastest(a)-fastest(b),(a,b)=>quality(b)-quality(a)][$('#sort').selectedIndex]
 if(sort)data.sort(sort)
 $('#count').textContent=data.length+' 项服务'
 $('#chosen').innerHTML=compare.length?`<button class="text" data-compare="go" ${compare.length<2?'disabled':''}>对比 (${compare.length}/3)</button>　<button class="text" data-compare="clear">清空</button>`:''
 $('#star').setAttribute('aria-pressed',String(onlyStars))
 $('#star').textContent=(onlyStars?'★':'☆')+' 收藏 '+stars.size
 $('#results').innerHTML=data.map(x=>{
   const i=cats.indexOf(x.category)
   return `<article><div class="icon" style="--c:${colors[i]}">${icon(i,24)}</div>
   <div class="info"><div class="row"><button class="text title" data-view="${x.id}">${esc(x.name)}</button><span class="tag">${x.category}</span>${x.local?'<span class="tag">本机上架</span>':''}</div>
   <p>${esc(x.description)}</p>
   <div class="row metrics"><code>${x.method}</code><span>${x.nodes.length} 个节点</span><span>最快 ${fastest(x)} ms</span><span>最高 ${quality(x)} 分</span></div></div>
   <div class="actions"><div><strong>${usd(x.base)}</strong><small>${x.base?' / 次':''}${x.nodes.length>1?' 起':''}</small></div>
   <div class="row"><label><input type="checkbox" data-pick="${x.id}" ${compare.includes(x.id)?'checked':''}>对比</label>
   <button class="text fav ${stars.has(x.id)?'on':''}" data-star="${x.id}" aria-label="收藏${esc(x.name)}">${stars.has(x.id)?'★':'☆'}</button>
   <button data-view="${x.id}">查看 ↗</button></div></div></article>`
 }).join('')||'<div class="empty">暂无符合条件的服务。<button class="text accent" data-reset="1">重置筛选</button></div>'
}
function reset(){
 category=0;onlyStars=false;$('#local').checked=false;$('#cost').selectedIndex=$('#sort').selectedIndex=0;$('#search').value='';render()
}
function modal(content){
 $('#body').innerHTML=content
 if(!$('#modal').open)$('#modal').showModal()
 $('#modal').scrollTop=0
}
function table(labels,rows){
 return '<div class="scroll"><table><thead><tr>'+labels.map(l=>'<th>'+l+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
}
const references={
 commerce:['Shopify Global Catalog','https://shopify.dev/docs/agents/catalog/global-catalog'],
 rail:['12306 车次查询（社区项目）','https://github.com/boy-373/12306-train-mcp'],
 events:['Ticketmaster 活动搜索（社区项目）','https://github.com/mochow13/ticketmaster-mcp-server'],
 repo:['GitHub MCP Server','https://github.com/github/github-mcp-server'],
 maps:['Google Maps Platform','https://developers.google.com/maps/ai/maps-experience-agent-tools/quick-reference']
}
function view(id){
 const d=services.find(s=>s.id===id)
 modal(`<h2>${esc(d.name)}</h2><code>${d.method}</code>　<span class="tag">${d.category}</span><p>${esc(d.description)}</p>
 ${table(['提供商','单次价格','响应时间','可用率','质量分'],d.nodes.map(n=>[n.owner,usd(n.fee),n.ms+' ms',n.uptime+'%',n.quality]))}
 ${Object.hasOwn(references,id)?`<p>同类项目参考　<a class="accent" href="${references[id][1]}" target="_blank" rel="noopener noreferrer">${references[id][0]} ↗</a>　未接入</p>`:''}
 <h3>模拟调用</h3><p>使用固定样例测试路由和计费，不访问外部服务，不扣费。</p>
 <label>路由策略<select id="route">${opts(cfg.schema.strategies)}</select></label>
 <pre id="params"></pre><button class="primary" id="trial">运行样例</button>　<button id="verify">查看验证与激励</button>
 <div id="response"></div>`)
 const args=()=>({service_id:id,query:d.example,strategy:$('#route').value})
 const sync=()=>{$('#params').textContent=JSON.stringify({name:'invoke_service',arguments:args()},null,2);$('#response').innerHTML=''}
 $('#route').onchange=sync;sync()
 $('#trial').onclick=async()=>{
   const output=$('#response'),params=args()
   try{
     const res=await api('invoke_service',params)
     if(!output.isConnected||params.strategy!==$('#route').value)return
     output.innerHTML=`<p class="accent">${esc(res.selected.owner)} · ${usd(res.fee)} · ${res.selected.ms} ms</p><pre>${esc(res.output)}</pre>`
     output.scrollIntoView({block:'nearest'})
   }catch(e){output.textContent=e.message}
 }
 $('#verify').onclick=()=>{$('#service').value=id;$('#policy').value=$('#route').value;$('#fault').selectedIndex=0;$('#modal').close();location.hash='network';show()}
}
function sell(){
 modal(`<h2>上架 MCP 服务</h2><p>仅发布到这台电脑的模拟市场。填写公开样例，请勿包含密钥。</p>
 <form id="listing"><div class="inputs two">
 <label>服务名称<input required maxlength="32" name="name" placeholder="例如 物流追踪"></label>
 <label>分类<select name="category">${opts(cats.slice(1))}</select></label>
 <label>服务标识<input name="id" required maxlength="40" placeholder="parcel-tracker"></label>
 <label>工具名<input name="method" required maxlength="48" placeholder="track_parcel"></label>
 <label>提供商<input name="owner" required maxlength="32"></label>
 <label>单次价格（mUSD）<input type="number" name="base" required value="5" min="0" max="10000"></label></div>
 <label>服务说明<input name="description" required maxlength="160"></label>
 <label>示例输入<input name="example" required maxlength="80"></label>
 <label>模拟返回<input name="sample" required maxlength="160"></label>
 <button class="primary">确认上架</button><p id="message"></p></form>`)
 $('#listing').onsubmit=async e=>{
   e.preventDefault()
   const data=Object.fromEntries(new FormData(e.target));data.base=Number(data.base)
   try{
     const d=await api('publish',data)
     $('#modal').close();services.unshift(d);populate();reset();location.hash='market';show();toast('已上架 '+d.name)
   }catch(err){if($('#message'))$('#message').textContent=err.message}
 }
}
async function audit(){
 const rev=++seq,id=$('#service').value
 const d=services.find(s=>s.id===id)
 try{
   const a=await api('invoke_service',{service_id:id,query:d.example,strategy:$('#policy').value,fault:$('#fault').value})
   if(rev!==seq)return
   $('#audit').innerHTML=`<p class="accent">${a.selected?'选中 '+esc(a.selected.owner)+'　·　模拟调用费 '+a.fee+' mUSD　·　平台收入 '+a.platform+' mUSD':'没有可用节点，本轮不计费'}</p>
   ${table(['UID','服务节点','验证结果','质量分','权重','模拟积分','收入 (mUSD)'],a.nodes.map(n=>['0'+n.uid,n.owner,n.status,n.quality,(n.weight*100).toFixed(2)+'%',n.points,n.income]))}
   <div class="row"><code>${a.digest.slice(0,16)}…</code><button class="right" id="save">导出验证记录 ↓</button></div>`
   $('#save').onclick=()=>{
     const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([JSON.stringify(a,null,2)],{type:'application/json'}))
     link.download='validation-'+a.digest.slice(0,8)+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),2000)
   }
 }catch(e){toast(e.message)}
}
function show(){
 const id=['network','access'].includes(location.hash.slice(1))?location.hash.slice(1):'market'
 document.querySelectorAll('main section').forEach(x=>x.hidden=x.id!==id)
 document.querySelectorAll('nav a').forEach(x=>x.classList.toggle('active',x.hash==='#'+id))
 if(id==='network')audit()
 if(id==='market'&&window.innerWidth)window.dispatchEvent(new Event('resize'))
 window.scrollTo(0,0)
}
function populate(){
 $('#summary').textContent=services.length+' 项服务　·　'+(cats.length-1)+' 个分类　·　统一网关，按次计费'
 $('#service').innerHTML=services.map(x=>`<option value="${x.id}">${esc(x.name)}</option>`).join('')
}
async function init(){
 cfg=await (await fetch('/config')).json()
 services=(await api('list_services')).services
 cats=['全部服务',...cfg.schema.categories]
 $('#policy').innerHTML=opts(cfg.schema.strategies)
 $('#fault').innerHTML=opts(cfg.schema.faults)
 $('#config').textContent=JSON.stringify(cfg.config,null,2)
 $('#tools').innerHTML=cfg.tools.map(x=>`<details><summary><code>${x.name}</code>　${x.description}</summary><pre>${esc(JSON.stringify(x.inputSchema,null,2))}</pre></details>`).join('')
 $('#copy').onclick=async()=>{try{await navigator.clipboard.writeText($('#config').textContent);toast('配置已复制')}catch{toast('请手动复制配置')}}
 $('#search').oninput=render
 $('#sort').onchange=$('#cost').onchange=$('#local').onchange=render
 $('#reset').onclick=reset
 $('#star').onclick=()=>{onlyStars=!onlyStars;render()}
 $('#sell').onclick=sell
 $('#service').onchange=$('#policy').onchange=$('#fault').onchange=audit
 document.addEventListener('keydown',e=>{
   if(e.key==='/'&&!$('#modal').open&&!$('#market').hidden&&document.activeElement!==$('#search')){e.preventDefault();$('#search').focus()}
 })
 document.addEventListener('click',e=>{
   const b=e.target.closest('button,input')
   if(!b)return
   const {cat,star,view:id,pick,compare:action,reset:clear}=b.dataset
   if(cat!==undefined){category=Number(cat);render();$('#cats .active').scrollIntoView({block:'nearest',inline:'nearest'})}
   if(star){if(stars.has(star))stars.delete(star);else stars.add(star);localStorage.setItem('market-stars',JSON.stringify([...stars]));render()}
   if(id)view(id)
   if(pick){
     if(b.checked&&compare.length>=3){e.preventDefault();toast('最多对比三项服务');return}
     compare=b.checked?[...compare,pick]:compare.filter(x=>x!==pick);render()
   }
   if(action==='clear'){compare=[];render()}
   if(action==='go')modal('<h2>服务对比</h2>'+table(['服务','分类','最低价格','最快响应','最高质量分','节点数'],compare.map(k=>{
      const d=services.find(x=>x.id===k)
      return [d.name,d.category,usd(d.base),fastest(d)+' ms',quality(d),d.nodes.length]
   }))+'<p>每个指标单独取最优值，可能来自不同节点。查看服务详情可核对同一节点的费用和速度。</p>')
   if(clear)reset()
 })
 window.addEventListener('hashchange',show)
 populate();render();show()
}
init().catch(e=>{$('#summary').textContent='加载失败，请重新启动本地服务。'+e.message})
