# MCP Marketplace · 跨境采购子网

**Bittensor ｜ Build a Subnet ｜ 可离线运行的机制原型**

参赛成员：

买家需要 500 件白色纯棉衬衫，含标每件不超过 40 元，20 天内发货。29 元的候选只有 65% 棉，最低的合格单价是 34 元。如果供应商临时把基础价格从 32 元改为 1 元，验证者会拒绝这份报价，让其他矿工接替。

[六页中文路演 PPTX](MCP-Marketplace.pptx) · [现场演示与答辩](DEMO.md) · [评分实现](engine.py) · [自动化测试](tests/test_market.py)

## 快速运行

Python 3.9 或以上，无第三方依赖，无需钱包、API Key 或联网。macOS 可双击 start.command，或在工程根目录执行：

```sh
python3 server.py --open
```

访问 http://127.0.0.1:8765 ，用 Ctrl+C 停止。端口占用时运行 `PORT=8770 python3 server.py --open`。只绑定本机。

```sh
python3 -m unittest discover -s tests -v
python3 replay.py
# 从网页下载验证 JSON 后
python3 replay.py /path/to/validation-xxxxxxxx.json
```

## 对接 AI

在页面底部复制本机自动生成的 MCP 配置，合并进支持 stdio 的客户端。也可将下列路径替换为本机绝对路径。子进程使用 JSON-RPC 2.0，协商协议版本 2025-06-18。UI 的 /call 是本地 HTTP 接口，和 MCP 共用业务函数。

```json
{"mcpServers":{"mcp-marketplace":{"command":"python3","args":["/absolute/path/mcp-marketplace/server.py","--stdio"]}}}
```

| 工具 | 示例参数 | 返回 |
|---|---|---|
| search_products | {"quantity":500,"max_price":40,"cotton":100,"days":20,"logo":true,"color":"白色"} | 候选、淘汰原因、服务费、权重与记录摘要 |
| get_product_details | {"sku":"NB01"} | 目录规格、库存、起订量和 500 件基准价 |
| request_quote | {"sku":"NB01","quantity":500,"logo":true} | 按传入条件重新核验的模拟报价，人民币，不含运税 |

当前仅支持男士衬衫。请求无状态，获取报价时需重传搜索条件。颜色、策略、故障类型等见 tools/list。报价不构成订单。无需启动网页即可执行：

```sh
python3 server.py --stdio <<'JSON'
{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"demo","version":"1"}}}
{"jsonrpc":"2.0","method":"notifications/initialized"}
{"jsonrpc":"2.0","id":2,"method":"tools/list"}
{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"request_quote","arguments":{"sku":"NB01","quantity":500}}}
JSON
```

## 子网设计

```mermaid
flowchart LR
 A[采购 Agent] -->|stdio MCP| G[网关]
 W[中文工作台] -->|JSON| G
 G --> M[四个模拟矿工]
 M -->|报价和规格| V[验证者]
 S[参考快照] --> V
 V -->|合格结果| R[策略路由]
 V -->|质量分归一化| B[UID 权重预览]
 R --> C[报价与服务费预览]
```

矿工提供标准化的采购候选。服务稀缺性的假设是工厂拥有不同的库存、起订量和定制能力，需在真实采购试点中检验。样例中四个 UID 分别模拟工厂目录、ERP、产业带数据库和聚合服务。data/providers.json 的商品行依次为 SKU、品名、颜色、含棉百分比、基础价、起订量、发货天数、印标费、库存。低于 500 件每件加 2 元，满 1000 件减 2 元。印标费为零表示不支持。

验证者使用单独存放的 data/reference.json 快照，检查返回字段、重复 SKU、离线、报价年龄。任一失败或没有合格商品，整节点 Q 为零。否则按以下比例打分。

`Q = 100 × (0.40 A + 0.25 P + 0.15 F + 0.10 U + 0.10 T)`

- A 为目录字段完全一致的商品占比，P 为符合采购要求的商品占比，F 为 max(0, 1−年龄小时/24)，U 为样例可用率，T 为 max(0, 1−延迟毫秒/1500)。严格门控下通过节点 A 恒为 1，试点应区分关键字段和非关键字段。
- 综合路由分为 55% Q、25% 费用优势、20% 响应效率。费用优势为 100 × (1−费用/25)，单位 mUSD。质量优先使用 Q，费用或速度优先各以 85% 主指标和 15% Q 排序。同一节点低价优先。
- 首选服务收取一次模拟调用费，矿工获得 80%，平台保留 20%。1 mUSD 为 0.001 美元。固定的 100 积分按各 Q 占比分配，用最大余数法保留两位，全部拒绝时不分配。重复调用不会累加。权重向量与商业路由分开。
- 记录包含条件、响应、原因、权重和 SHA-256，可本地重算。摘要不提供身份认证，不能证明真实履约。

## Bittensor 边界与计划

当前为单进程模拟，UID 为本地编号，服务指标为样例。没有注册子网、执行链上交易、运行分布式共识或接入真实工厂。未内置大模型，AI 客户端可通过 MCP 调用。归一化权重是单验证者的输入预览，不能代表最终链上排放。

测试网计划为矿工绑定 hotkey 和真实 UID，独立验证者持有带时效的授权目录、随机盲测与签名回执，按周期汇总得分，应用网络权重限制后提交。上线前还需验证履约、隔离企业采购价、限制同源矿工和串通刷量。样例快照与矿工目录同源，不能防止共谋或预先背题。服务费和积分均无真实价值。

参考 [Bittensor 官方文档](https://www.bittensor.com/docs) 和 [MCP 传输规范](https://modelcontextprotocol.io/specification/2025-06-18/basic/transports)。
