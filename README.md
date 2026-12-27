# 合成奶家军 1.1.13

本仓库根目录是以 1.1.8 微信上传包为基线的 Cocos Creator 3.8.8 工程。当前客户端与微信工程版本为 1.1.13。原版微信构建脚本会校验工程目录名。**请将仓库克隆到名为 naiwa-1.1.8 的文件夹**，否则构建末尾的启动校验会失败。

~~~powershell
git clone https://github.com/YongyuanChen-forever/naiwa-merge.git naiwa-1.1.8
Set-Location -LiteralPath .\naiwa-1.1.8
~~~

在 Windows 工程根目录运行以下命令。

~~~powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tools\Build-NaiwaGame.ps1 -Target wechatgame -OutputName wechatgame-naiwa-1-1-13
~~~

可用 -CreatorPath 指定本机 Creator 可执行文件。构建成功后，微信开发者工具导入 build/wechatgame-naiwa-1-1-13。客户端版本取自 assets/scripts/physics-v2/NaiwaRelease.ts，package.json 的历史工程字段沿用打包时的原值。

## 代码和验证

- 日常修改以 assets 和 tools 为准。settings 是构建所需的项目设置。
- development/naiwa-1.1.8 保存当次源码清单的开发原件，内含尚未开启的农场服务、测试及旧的分阶段打包辅助脚本。旧 stage 和截图脚本依赖历次预览目录，不作为本仓库构建入口。其余 development 子目录仅提供旧存档测试夹具。
- Node 24 下执行 node tools/test-source.cjs 可验证当次开发源码。台球控制测试可用环境变量 TYPESCRIPT_MODULE 指向已安装的 TypeScript。测试使用临时数据，联机测试使用本地回环。
- 1.1.8 基线清单位于 version-1.1.8.json，仅含相对路径与 SHA-256。未包含本机缓存、登录凭据、上传二维码、玩家存档及已编译包。

## 奶家农场

在地图进入「奶家农场」。斜向九宫格与扩展田地均直接点地操作。空地选种后可以续种或换种，点草地或移镜收起选择。有水滴就点苗浇水，有虫草时点图标选择照料。点已浇水的幼苗，或长按任意生长中的幼苗查看施肥效果，确认后才用一袋。点熟果直接收获。连续播种、浇水、收获时按剩余目标提供全田快捷操作。

商店分为「种子农具」和「牧场动物」。前者可以买种子、肥料和奶狗守田服务。单块缺种需确认买入并播种，批量补种先补差额，再由玩家点全田播种。仓库优先出售订单、野餐和今日餐单预留之外的存量。

仓库单独显示肥料袋数，只有蔬果存在预留时才额外区分可卖量。进入地图后预备农场背景，背景就绪再切换。点田边的小桥或路牌，跟奶蛙过桥到后山牧场。田地上方的「牧场」可直接进入鸡舍和牛棚，也可以通过「商店 → 牧场动物」查看、领养动物。每种限一只，领养只扣一次金币。点动物或旁边的木牌喂养、收取。只喂订单、餐单和野餐预留以外的蔬果。缺粮时前往合适的地块，不自动花钱或收获。

| 动物 | 农场等级 | 领养价 | 每次喂食 | 产出 | 出售价 |
| --- | --- | --- | --- | --- | --- |
| 母鸡 | 1 | 18 金币 | 1 个萝卜 | 1 分钟后 1 枚鸡蛋 | 7 金币 |
| 奶牛 | 2 | 65 金币 | 1 个玉米 | 3 分钟后 1 瓶牛奶 | 18 金币 |

离线按本地时间计算，每次喂食最多得到一份，收取后才能再喂。点牧场底部货架的品种，确认后一次卖出这个品种的全部存货。仓库里的「牧场货架」也能跳转查看。蔬果出售不包含鸡蛋或牛奶。存档继续使用原本地存储，旧档首次成功领养时才写入牧场，喂食时间和库存与金币同次提交。未启用联网牧场。

点「今日餐单」可在接单前查看食材状态。接单后，点缺少的食材会定位到可收获或快成熟的田。未种植时可选空地，满田时先指向最早成熟的地块。野餐篮也沿用这条路径。定位不会自动播种、收获、买种或交付。

交餐成功后，今天做好的菜会摆上河畔的桌布。点餐桌或「和伙伴打招呼」可以重看回应。奖励只在成功交餐时入账。次日北京时间零点更新餐单。

点「小院」直接在河边试摆桌布、花架和路灯。桌布、花架和路灯随做菜进度依次开放。新款先试摆，确认金额才购买，已拥有的款式免费换上。「去河边看看」回到农场实景，点花架或路灯可继续布置。手记合照沿用当前小院的布置。

奶兔会给屋前的盆花浇水，奶狗在田边巡走，奶蛙在桥边散步。点奶狗和奶蛙可打招呼。伙伴的动作不消耗道具、不改变作物，也不自动开启守田服务。守田生效时奶狗会佩戴盾牌。

旧档沿用原来的存储键和前九格编号，六格起步，最高扩至十六格。**开到第十格后旧版客户端无法读取该存档**。回退测试使用独立数据或升级前的备份。保留 development 和 version-1.1.8.json 对应的原始快照。

以下命令在工程根目录、Node 24 环境执行。第一条保留历史测试，新农场规则与存档以第二条为准。构建请用未占用的输出名。

~~~powershell
node tools/test-source.cjs
node --test tools/test-farm-current.cjs
node tools/farm-foley.cjs
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tools\Build-NaiwaGame.ps1 -Target web-mobile -OutputName farm-web
node tools/test-farm-touch.cjs build/farm-web
node tools/test-farm-arrival.cjs build/farm-web
~~~

音效检查需要 FFmpeg。默认解码九个农场操作音效并按运行增益检查电平。只有显式运行 `node tools/farm-foley.cjs --write` 才重建这些音效。

触摸测试需要 V2_PLAYWRIGHT 指向本机 Playwright 模块，V2_CHROME 指向 Chrome 可执行文件。脚本在临时浏览器上下文中实际触摸 Web 构建，另用模拟胶囊和安全区尺寸核对可操作范围。微信开发者工具和真机结果单独记录。微信构建沿用上方命令，村庄、野餐、后山牧场和动物图集均从 naiwa-orchard 分包加载并在打包期间检查。见[后山美术与验收](docs/pasture-1.1.13.md)。
