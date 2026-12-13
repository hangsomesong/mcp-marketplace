# MCP Marketplace

面向 AI 代理和长程任务的本地 MCP 交易市场。选择需要的服务，复制一份配置。以后增减服务可沿用原来的 Token。

参赛成员：

## 运行

Python 3.9+，无需安装第三方依赖。可双击 start.command 或在项目目录执行

```sh
python3 server.py --open
```

打开 http://127.0.0.1:8765 。如端口占用，可设置 PORT=8770。用 Ctrl+C 停止网页服务。配置好的 stdio 客户端会自行启动独立子进程。

## 选服务和接入

1. 市场提供电商、交通票务、演出、地图、搜索、开发、办公、金融等 8 类服务。24 个查询样例，3 个订单样例。点服务名试算费用，点「选择」加入清单。
2. 点「已选」跳到页面底部的接入指南。生成统一配置，立即复制，合并到支持 stdio 的客户端。配置中的 MCP_MARKET_TOKEN 是私密凭据，请勿公开。
3. 更改清单后点「保存授权」。客户端无需更换 Token。清空清单后保存会撤销所有服务访问权限。重置 Token 会让旧配置立即失效，旧任务记录无法用新 Token 读取。
4. 卖家点「上架服务」填写模拟信息。按次单价用美元填写，抽佣填百分数，如填 2 表示 2%。

## 计费与重试

| 方式 | 计费条件 | 示例 |
|---|---|---|
| 按次查询 | 每个成功的新步骤收一次费用 | 火车余票 0.004 美元，100 步共 0.40 美元 |
| 成交抽佣 | 模拟成交需要明确确认和正整数金额，佣金四舍五入到美分 | 商品订单 100 美元 × 2% = 2 美元 |

两者独立，不对同一订单再加查询费。查询价格 base 以千分之一美元计，订单费率 base 以基点计，100 基点为 1%。回执 fee_musd 和 total_musd 单位为千分之一美元。

网关提供 list_services、get_service、invoke_service、task_usage。前两者发现和查看授权服务，不计费。以下为后两者的工具参数示例，需先选中火车余票和商品下单。

```json
{"name":"invoke_service","arguments":{"service_id":"rail","query":"上海到杭州","task_id":"run-01","step_id":"s1"}}
```
```json
{"name":"invoke_service","arguments":{"service_id":"shop-order","query":"示例订单","task_id":"run-01","step_id":"s2","amount_cents":10000,"confirm_order":true}}
```
```json
{"name":"task_usage","arguments":{"task_id":"run-01"}}
```

每次新训练回合使用新的 task_id，同一回合内每步使用唯一 step_id。以相同 Token 和相同参数重试同一步，返回原回执和 replayed=true。参数发生变化则拒绝，避免重复计费。历史回执中的累计值截至该步骤，task_usage 返回当前完整账单。

## 实现范围

MCP stdio 协议版本 2025-06-18。另有本机 HTTP POST /call，使用 Authorization Bearer 请求头，正文同上。/call 是本地 JSON 接口。仅限受信任的单用户本机环境，能访问本机管理页面的人可以重新签发 Token。数据库 market.sqlite3 只存凭据摘要、授权、模拟回执和本机上架条目。禁止上传数据库或客户端配置。

所有服务返回固定样例。下单确认仅用于模拟成交，未接入真实支付、第三方 MCP、训练框架或链上网络。原 Bittensor 机制演示已从应用移除。仓库中的 MCP-Marketplace.pptx 是旧版路演材料，当前演示请使用 [新版讲稿](DEMO.md)。

```sh
python3 -m unittest discover -s tests -v
python3 replay.py
```

replay.py 使用隔离的临时数据库，不改变本机授权。
