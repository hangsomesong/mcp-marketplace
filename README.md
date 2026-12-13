# MCP Marketplace

面向 AI 代理和长程任务的本地 MCP 交易市场。选择需要的提供商，复制一份配置。以后增减提供商可沿用原来的 Token。

参赛成员：

## 运行

Python 3.9+，无需安装第三方依赖。可双击 start.command 或在项目目录执行

```sh
python3 server.py --open
```

打开 http://127.0.0.1:8765 。如端口占用，可设置 PORT=8770。用 Ctrl+C 停止网页服务。配置好的 stdio 客户端会自行启动独立子进程。

## 选服务和接入

1. **服务市场** 提供 18 个一级分类、108 家模拟提供商，每类 6 家。57 家同时支持查询和下单。可以跨页选择提供商。点名称查看双价、模拟消费或评价，点会话图标询价。
2. **我的上架** 提供上架指南、本机上架清单和上架入口。查询单价用美元填写，成交抽佣用百分数填写，如 2 表示 2%。不支持下单时留空。
3. **我的接入** 提供接入指南、待授权与已接入的服务清单。首次生成配置后立即复制，合并到支持 stdio 的客户端。MCP_MARKET_TOKEN 是私密凭据，请勿公开。
4. 更改清单后点「保存授权」。客户端无需更换 Token。清空清单后保存会撤销所有服务访问权限。重置 Token 会让旧配置立即失效，旧任务记录无法用新 Token 读取。

本机演示的上架和接入记录使用本机 SQLite 数据库，不预填模拟的个人记录。目录覆盖电商零售、交通票务、演出活动、搜索研究、地图出行、开发工具、办公协作、金融数据、物流仓储、餐饮外卖、酒店旅行、生活服务、教育学习、设计创作、影音媒体、云计算、营销运营、翻译语言。

## 比较提供商

沿用 [OpenRouter 的价格对照](https://openrouter.ai/models) 和 [按价格、延迟排序](https://openrouter.ai/docs/guides/routing/provider-selection) 的交互思路。一级分类直接列出提供商。Without Pay 是不涉及成交的查询，Pay 为确认成交的佣金比例。两者属于同一个提供商 ID。旧版独立订单标识 shop-order、event-order、hotel-order 分别移入 commerce、events、places，使用旧订单标识时需重新选择对应提供商并保存权限。

目录性能为 7 天模拟样本。P50 是请求响应时间中位数，成功率按（调用量 − 失败量）/ 调用量计算。上架者不能自填性能分。新上架显示暂无数据。会话为浏览器本地规则问答，每家最多保留 50 轮，可清空。对话不会触发交易。

付费查询或产生正佣金的模拟订单会解锁 1 至 5 星评价。服务端检查购买资格，每个浏览器身份对每家只能保留一条，可更新。使用 Token 购买时，资格关联签发 Token 的本机浏览器。清除 Cookie 会丢失该身份。本地评分为已提交评价的算术平均值，不预填虚构评价。

## 计费与重试

| 方式 | 计费条件 | 示例 |
|---|---|---|
| 按次查询 | 每个成功的新步骤收一次费用 | 纵横铁路每次查询 0.004 美元，100 步共 0.40 美元 |
| 成交抽佣 | 模拟成交需要明确确认和正整数金额，佣金四舍五入到美分 | 商品订单 100 美元 × 2% = 2 美元 |

两者独立，不对同一订单再加查询费。查询价格 base 以千分之一美元计，订单费率 rate_bps 以基点计，100 基点为 1%。回执 fee_musd 和 total_musd 单位为千分之一美元。

网关提供 list_services、get_service、invoke_service、task_usage。前两者发现和查看授权服务，不计费。以下为后两者的工具参数示例，需先选中纵横铁路和澄海商贸。

```json
{"name":"invoke_service","arguments":{"service_id":"rail","query":"上海到杭州","task_id":"run-01","step_id":"s1"}}
```
```json
{"name":"invoke_service","arguments":{"service_id":"commerce","query":"示例订单","task_id":"run-01","step_id":"s2","amount_cents":10000,"confirm_order":true}}
```
```json
{"name":"task_usage","arguments":{"task_id":"run-01"}}
```

每次新训练回合使用新的 task_id，同一回合内每步使用唯一 step_id。以相同 Token 和相同参数重试同一步，返回原回执和 replayed=true。参数发生变化则拒绝，避免重复计费。历史回执中的累计值截至该步骤，task_usage 返回当前完整账单。

## 实现范围

MCP stdio 协议版本 2025-06-18。另有本机 HTTP POST /call，使用 Authorization Bearer 请求头，正文同上。/call 是本地 JSON 接口。仅限受信任的单用户本机环境，能访问本机管理页面的人可以重新签发 Token。数据库 market.sqlite3 只存凭据摘要、授权、模拟回执、本机上架条目及购买和评价记录。禁止上传数据库或客户端配置。

所有服务返回固定样例。下单确认仅用于模拟成交，未接入真实支付、第三方 MCP、训练框架或链上网络。原 Bittensor 机制演示已从应用移除。仓库中的 MCP-Marketplace.pptx 是旧版路演材料，当前演示请使用 [新版讲稿](DEMO.md)。

```sh
python3 -m unittest discover -s tests -v
python3 replay.py
```

replay.py 使用隔离的临时数据库，不改变本机授权。
