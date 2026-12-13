# MCP Marketplace · 通用 MCP 服务市场

**Bittensor ｜ Build a Subnet ｜ 本地可运行的机制原型**

参赛成员：

提供商上架 MCP 工具，用户或 AI 按用途查找服务，网关比较同一服务的多个节点。验证者剔除无效响应并计算权重，服务费和模拟积分分别核算。

[六页中文路演](MCP-Marketplace.pptx) · [现场演示与答辩](DEMO.md) · [验证与路由](engine.py) · [测试](tests/test_market.py)

## 快速启动

Python 3.9 或以上，无第三方依赖。克隆仓库后在根目录执行以下命令。macOS 也可双击 start.command。

```sh
python3 server.py --open
```

访问 http://127.0.0.1:8765 ，用 Ctrl+C 停止。端口占用时运行 `PORT=8770 python3 server.py --open`。仅绑定本机。

```sh
python3 -m unittest discover -s tests -v
python3 replay.py
# 复算网页下载的验证记录
python3 replay.py /path/to/validation-xxxxxxxx.json
```

## 市场目录

24 项内置服务，每项模拟 3 个提供节点。可搜索中文、工具名和节点名，过滤费用，收藏服务，同时比较最多三项。价格、延迟和质量各自取最优值，可能来自不同节点。详情页列出同一节点的完整指标。

| 分类 | 内置能力 |
|---|---|
| 电商零售 | 商品搜索、价格追踪、库存查询 |
| 交通票务 | 火车余票、航班比价、长途客运 |
| 演出活动 | 演唱会门票、赛事票务、展览与景区 |
| 地图出行 | 路线规划、周边地点、天气预报 |
| 开发工具 | 代码仓库、应用日志、API 文档 |
| 搜索研究 | 网页搜索、论文检索、新闻聚合 |
| 办公协作 | 知识库检索、日历空闲时间、表格分析 |
| 金融数据 | 汇率查询、行情快照、账单核对 |

上架表单会写入本机 market.sqlite3，刷新或重启后仍可查询。收藏存储在当前浏览器。新上架服务仅含一个样例节点，不执行外部代码，不收集密钥。不要填写私人信息。

## MCP 接入

在「接入指南」复制本机配置，合并至支持 stdio 的 MCP 客户端。网页 /call 和 stdio 使用同一组工具。协议版本 2025-06-18。目录中的 train_tickets 等名称用于标识模拟能力，网关统一通过 invoke_service 调用。

| 工具 | 示例参数 | 结果 |
|---|---|---|
| list_services | {"keyword":"购票"} | 6 个匹配样例，支持 category 参数 |
| get_service | {"service_id":"rail"} | 节点、单次费用与样例信息 |
| invoke_service | {"service_id":"rail","query":"上海到杭州","strategy":"最低费用"} | 模拟结果、选中节点、验证记录及费用 |

```sh
python3 server.py --stdio <<'JSON'
{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"demo","version":"1"}}}
{"jsonrpc":"2.0","method":"notifications/initialized"}
{"jsonrpc":"2.0","id":2,"method":"tools/list"}
{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"invoke_service","arguments":{"service_id":"rail","query":"上海到杭州","strategy":"最低费用"}}}
JSON
```

## 验证与激励

```mermaid
flowchart LR
 S[卖家] -->|上架| C[本地服务目录]
 A[AI 客户端] -->|stdio| G[MCP 网关]
 W[网页] -->|JSON| G
 G --> C
 C --> M[模拟矿工]
 M --> V[验证者]
 V -->|通过| R[策略路由与服务费]
 V -->|质量分归一化| B[权重与积分预览]
```

1. 验证者剔除与样例不符、过期至少 24 小时、离线或重复的响应。有效节点的质量分为 50% 可用率、30% 时效分、20% 响应分。时效分为 100 减 2 倍小时数，响应分为 100 减毫秒数除以 10。
2. 综合优先使用 55% 质量分、25% 费用优势、20% 响应分。费用优势为 1000 / (10 + 单次费用)，单位 mUSD。也可单独选择最低费用、最快响应或最高质量。
3. 服务费为选中节点标价，矿工获得 80%，平台保留 20%。1 mUSD = 0.001 美元。权重为质量分占比，模拟积分总额 100，尾差分配到最后一个合格节点。没有合格节点则无费用和积分。重复试用只重算，不累加。
4. 本地验证记录附 SHA-256 摘要，可用相同的目录和版本复算。摘要不验证身份，不能证明实际服务质量。

当前为单进程模拟。UID 只在服务内有效，价格和延迟为合成样例。输入会记入回执，输出固定，未连接第三方 API、真实结算或区块链。卖家提供的样例无法充当生产环境的独立真值。后续需按工具类型引入独立盲测、签名回执和权限隔离，再绑定 Bittensor hotkey 和 UID，由验证者按周期向测试网提交权重。单个验证者的权重预览无法代表链上排放。

## 设计与能力参考

目录交互参考 [OpenRouter](https://openrouter.ai/models)。同类工具包括 [Shopify 商品目录](https://shopify.dev/docs/agents/catalog/global-catalog)、[火车余票社区项目](https://github.com/boy-373/12306-train-mcp)、[演出搜索社区项目](https://github.com/mochow13/ticketmaster-mcp-server)、[Google Maps](https://developers.google.com/maps/ai/maps-experience-agent-tools/quick-reference)、[GitHub MCP](https://github.com/github/github-mcp-server)。这些链接用于说明能力边界，未接入或代理销售上述服务。

技术参考 [Bittensor](https://www.bittensor.com/docs) 和 [MCP 传输规范](https://modelcontextprotocol.io/specification/2025-06-18/basic/transports)。
