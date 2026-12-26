# 奶家农场 · 联机服务

Node 24.19.0，内置 SQLite，单机单进程，无 npm 依赖。客户端 `FarmOnline.ts` 的 `FARM_ORIGIN` 留空时不会连接。线上农场与单机农场各自保存进度，不上传本地背包和角色邻居。

## 本地验证

在 `naiwa-1.1.3` 目录运行 `node --test server/farm.test.mjs server/client.test.mjs`。测试仅监听本机随机端口，在测试文件中注入身份、时钟，跑 HTTP 和真实 SQLite。客户端测试在内存加载 `FarmOnline.ts`，用微信接口替身验证空地址无调用，以及双用户申请、撤回、接受、互访、浇水、摘菜和回家。服务端另测重启恢复、第三人脱敏、冲突和重复提交。未连接微信账号或云服务器。

## 部署

1. 同步 `FarmCore.ts`、`server/index.mjs` 和 `server/store.mjs` 到独立服务目录，保持相对路径。准备仅服务账号可读写的本机持久化目录。数据库、备份和配置均放在代码、静态目录和小游戏包之外。
2. 在服务管理器中注入 `WX_APP_ID`、`WX_APP_SECRET`、`FARM_DB`（例如 `/var/lib/naiwa/farm.sqlite`）。从服务目录执行 `node server/index.mjs`，默认监听 `127.0.0.1:8787`，可用 `PORT` 修改端口。启动自动建表并核对 AppID。不要把密钥写进客户端、仓库或命令参数。
3. 域名、证书与微信后台准备好后，用 HTTPS 反向代理只转发 POST `/farm/login`、`/farm/play`，保留 Authorization，设置按来源的访问频率上限，关闭请求体、认证头及外连 URL 记录。服务器需可访问微信接口并校准时间。备份时停服后复制数据库及其 WAL 文件，或使用 SQLite 在线备份。
4. 先核对信息用途、同意流程、保存期限与注销删除入口，再配置微信小游戏 request 合法域名和 `FARM_ORIGIN`（HTTPS 域名，无尾斜线）并重新构建。用两个真实微信账号验证登录、邀请、接受、双方农场收成、重新登录与解绑，再评估上线。

## 接口与数据

- `POST /farm/login` 收 `{"code":"临时凭证"}`，返回 `{token}`。服务端按照[微信小游戏登录](https://developers.weixin.qq.com/minigame/dev/guide/open-ability/login.html)调用 [code2Session](https://developers.weixin.qq.com/minigame/dev/api-backend/login/api_code2session)，不向客户端下发 OpenID、session_key 或 AppSecret。数据库只保存带 AppID 的身份摘要、随机六位农场编号、会话摘要、农场状态、关系与写入回执。会话有效 24 小时，每人最近三份。
- `POST /farm/play` 请求头为 `Authorization: Bearer <token>`。传 `id` 与 `kind`。用 `view` 看自己，附六位字符串 `target` 看好友。用 `add/accept/remove` 加目标、接受对方申请、解除关系或取消申请。返回 `friends` 已确认好友、`requests` 收到的申请、`sent` 已发出的申请，均为六位字符串数组。申请每账号每分钟至多六次，好友与待处理申请合计上限 60。互访只公开等级、地块与看家时限，其他访客的编号以星号代替。
- 种植示例 `{"id":"a.1","kind":"action","rev":0,"action":{"type":"plant","slot":0,"crop":0}}`。核对自己的 `rev`，到好友家还需 `target` 和 `otherRev`。服务端按当前时间结算，双边状态和回执在同一事务内提交。农场日志保留最近 20 条，回执保留 30 天，过期会话与回执在登录时清理。重发应使用相同编号与参数，返回最新状态及原操作消息。HTTP 401 需重新登录，409 先刷新；错误体为 `{error}`。

## Ubuntu 部署模板

提供的 systemd 和 Nginx 片段适配独立目录和本机回环端口。本次只在本地打包，未修改云实例或现有站点。

1. 先核对服务器原有服务、磁盘空间、机器时间和备份，确认 8787 端口空闲。将部署包解到 /opt/naiwa-farm，确保该目录内有 FarmCore.ts 和 server 子目录。代码应可被服务读取，不应允许服务自行修改。
2. 确认 /usr/bin/node 为已验证的 Node 24.19.0 或已做兼容测试的 Node 24 版本。如所在路径不同，按实际路径调整 naiwa-farm.service 的 ExecStart。请勿安装在用户家目录，模板开启了 ProtectHome。
3. 由服务器管理员设置仅 root 可读的 /etc/naiwa-farm.env，内容为 WX_APP_ID 和 WX_APP_SECRET 两个键的实际值，每行一个键值对。请勿将该文件放入安装目录、小游戏包或聊天。服务默认在 /var/lib/naiwa-farm 内保存数据库，并自动创建持久化目录。
4. 安装 server/naiwa-farm.service 到 /etc/systemd/system/，重载服务配置，启动并核对服务状态。Nginx 片段 server/farm-nginx.conf 用于已经配置证书的站点，需要先检查同路径的现有规则，执行 nginx -t 校验后再加载。外网只使用 HTTPS，8787 保持本机访问。
5. 验收需要两个微信账号真实联调。代码回滚前保留数据库和配置，停止服务并撤回该站点的 farm 路由，切回未启用联网的小游戏包即可继续使用本地农场。
