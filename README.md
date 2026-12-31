# 合成奶家军 1.1.25

本仓库根目录是以 1.1.8 微信上传包为基线的 Cocos Creator 3.8.8 工程。当前客户端与微信工程版本为 1.1.25。原版微信构建脚本会校验工程目录名。**请将仓库克隆到名为 naiwa-1.1.8 的文件夹**，否则构建末尾的启动校验会失败。

~~~powershell
git clone https://github.com/YongyuanChen-forever/naiwa-merge.git naiwa-1.1.8
Set-Location -LiteralPath .\naiwa-1.1.8
~~~

在 Windows 工程根目录运行以下命令。

~~~powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tools\Build-NaiwaGame.ps1 -Target wechatgame -OutputName wechatgame-naiwa-1-1-25-grove
~~~

可用 -CreatorPath 指定本机 Creator 可执行文件。构建成功后，微信开发者工具导入 build/wechatgame-naiwa-1-1-25-grove。客户端版本取自 assets/scripts/physics-v2/NaiwaRelease.ts，package.json 的历史工程字段沿用打包时的原值。

## 1.1.25 河畔小院原景

小院复用 1.1.17 的原画 `milk-valley.jpg`（提交 `d489ec4`），恢复桥下草坪的弧形轮廓、两侧树丛、白花和六块踏石。前景绿叶按原比例取景，不再纵向拉长或翻转。沿用现在的浏览镜头、伙伴活动、点按和宽屏河岸。主田地和牧场不换图。

## 1.1.24 河畔小院草坪

沿用小院原有镜头、树、草丛、花穗和苔石。草坪改从河岸原画取景，桥边草叶小，近处草叶大。复用已加载的纹理，保留 1.1.23 农场主界面。

## 1.1.23 农场主界面背景

田地恢复 1.1.20 的村庄原画与镜头比例。宽屏在原画之外保留两侧补景，小院与牧场沿用 1.1.22。

## 1.1.22 河畔绿荫

[画面排查、运行与分包记录](docs/green-1.1.22.md)

调整田地果园、河畔小院和红瓦牧舍外围的取景。小树、花穗、苔石和蕨叶属于场景，不增加点击区域。原相机、操作对象、农牧经营、熟悉度和存档规则沿用 1.1.21。调试工程保持隔离，旧测试档不会自动覆盖正式档。

## 1.1.21 红瓦大牧舍与田边蜂箱

[场景、熟悉度和运行验收](docs/meadow-1.1.21.md) · [旧档与收取](docs/compat-1.1.21.md) · [七日经营对照](docs/economy-1.1.21.md)

沿木桥走到红瓦大屋。左侧小动物区和右侧大动物区各自扩建，点门洞可选区域。七种动物在屋前活动，蜜蜂搬到田边花带。熟悉度只按各物种成功收取的次数改变动作，原房舍等级、生产和收益全部沿用。

## 1.1.20 历史版本 · 河畔小院与双舍放牧

[运行与构建](docs/meadow-1.1.20.md) · [存档矩阵与恢复](docs/compat-1.1.20.md) · [七天经营对照](docs/economy-1.1.20.md) · [美术来源](docs/meadow-art-1.1.20.md)

河畔小院默认浏览。进牧场时奶蛙从桥尾踏上草甸，路口分别通往两舍。小舍和大舍分别升级，扩建只开放领养资格。每两小时恢复一份草，满额停计。大动物可以用草或可用作物喂养。牧舍、餐单、每日和熟客交易共用同一份库存。

普通工程会升级本地旧存档。仅体验交易或做破坏性回归，请使用独立调试工程 `naiwa-lab-testonly-1.1.25`，不要在正式存档测试降级。

## 1.1.19 农场经营

[构建与验收](docs/market-1.1.19.md) · [实机待测与旧档矩阵](docs/compat-1.1.19.md) · [操作记录](docs/paths-1.1.19.md) · [七天模拟](docs/economy-1.1.19.md)

完成两份共享野餐单后，每三张订单有一次机会遇到熟客。只推荐有可用余量的六种新作物、羊毛、兔绒或羊驼绒。查看两份报价不占库存。确认换单后，交付前可回原单一次，报价不变。仓库只出售扣除预留后的余量。缺货可以点商品回田地或牧舍找货。

任务页在长作物等待时显示剩余时间，有可立即收取的牧产或其他作物时给出一个去向。回来继续原进度。每日仍为三项、共五钻，餐单独立结算。

## 1.1.18 基线

[上版验收与复测](docs/barn-1.1.18.md) · [存档兼容和恢复](docs/compat-1.1.18.md) · [分享](docs/share-1.1.18.md) · [平板触摸](docs/tablet-1.1.18.md) · [经济与成长](docs/economy-1.1.18.md) · [美术清单](docs/barn-art-1.1.18.md)

普通体验包可能接触真实进度。历史版本回读、写入故障和时间调整使用临时存储或有橙色「测试档 · 调试」标识的专用构建。遇到旧客户端报错，请保留原数据，更新到兼容版本后再进入农场。

## 代码和验证

- 日常修改以 assets 和 tools 为准。settings 是构建所需的项目设置。
- development/naiwa-1.1.8 保存当次源码清单的开发原件，内含尚未开启的农场服务、测试及旧的分阶段打包辅助脚本。旧 stage 和截图脚本依赖历次预览目录，不作为本仓库构建入口。其余 development 子目录仅提供旧存档测试夹具。
- Node 24 下执行 node tools/test-source.cjs 可验证当次开发源码。台球控制测试可用环境变量 TYPESCRIPT_MODULE 指向已安装的 TypeScript。测试使用临时数据，联机测试使用本地回环。
- 1.1.8 基线清单位于 version-1.1.8.json，仅含相对路径与 SHA-256。未包含本机缓存、登录凭据、上传二维码、玩家存档及已编译包。

## 奶家农场

本版有 12 种作物和 8 种动物。商店翻到第二页，种植 6、7、8、10、12、15 级依次开放小麦、土豆、向日葵、葡萄、菠萝、哈密瓜。买种只进背包。点空地后选择缺货的种子，需要确认金额才会购买一粒并播种。当前种植成长路线保持到本轮结束，下一轮再纳入已开放的新品。

在地图进入「奶家农场」。斜向九宫格与扩展田地均直接点地操作。空地选种后可以续种或换种，点草地或移镜收起选择。有水滴就点苗浇水，有虫草时点图标选择照料。点已浇水的幼苗可看到肥料袋。点「施肥 ×1」用一袋，长按幼苗可预览加速效果。没有肥料时只打开补货页。点熟果直接收获。连续播种、浇水、收获时按剩余目标提供全田快捷操作。

点「任务」看种植成长。首轮收满 3 块草莓田就开放后山牧场和并行的畜牧成长，无需先领奖。种植和畜牧各自累计经验。已领养动物的老玩家继续经营原牧场。每天北京时间零点换日，首次进入时按能做的事抽 3 条每日任务，全农场合计可领 5 颗钻石。1 钻石买 1 袋肥料，购买后仍需自己选择要施肥的地块。保留原礼包、茶会与升级赠送的肥料。

商店分为「种子农具」和「牧场动物」。前者可以买种子、肥料和奶狗守田服务。单块缺种需确认买入并播种，批量补种先补差额，再由玩家点全田播种。仓库优先出售订单、野餐和今日餐单预留之外的存量。

仓库分别展示肥料、蔬果和牧产。点小桥或路牌跟着奶蛙走进牧舍，点屋顶或门牌进入近景，平移镜头，点空白回到全景。达到资格后可分别用金币扩建。小舍可养母鸡、白鸭、长毛兔和蜜蜂，大舍可养奶牛、绵羊、山羊和羊驼。领养单独确认，点动物或气泡喂养、摆花、收取。饲料只使用扣除预留后的余量。缺粮时可定位田地，收获后点左上动物头像返回。

| 动物 | 种植等级 | 畜牧等级 | 领养价 | 每次喂食 | 产出 | 出售价 |
| --- | --- | --- | --- | --- | --- | --- |
| 母鸡 | 1 | 1 | 18 金币 | 1 个萝卜 | 1 分钟后 1 枚鸡蛋 | 7 金币 |
| 奶牛 | 2 | 1 | 65 金币 | 1 个玉米 | 3 分钟后 1 瓶牛奶 | 18 金币 |
| 白鸭 | 2 | 2 | 95 金币 | 1 个番茄 | 2 分钟后 1 枚鸭蛋 | 12 金币 |
| 绵羊 | 3 | 3 | 160 金币 | 1 个草莓 | 5 分钟后 1 份羊毛 | 32 金币 |
| 长毛兔 | 5 | 4 | 225 金币 | 1 个萝卜 | 8 分钟后 1 团兔绒 | 27 金币 |
| 山羊 | 6 | 5 | 340 金币 | 1 份小麦 | 12 分钟后 1 瓶羊奶 | 48 金币 |
| 蜜蜂 | 8 | 6 | 450 金币 | 1 朵向日葵 | 18 分钟后 1 罐蜂蜜 | 70 金币 |
| 羊驼 | 6 | 8 | 620 金币 | 1 份小麦 | 25 分钟后 1 团羊驼绒 | 72 金币 |

点等级条查看农牧成长。种植继承旧进度。畜牧每收一份牧产加 2 点，领取畜牧成长或畜牧每日奖励各加 1 点。累计 6 / 16 / 30 / 48 点升到 2 / 3 / 4 / 5 级。每只动物的投喂和收取进度分别累积。点「去做」可定位动物或缺少的饲料，领养和喂食需确认。离线按本地时间计算，每次喂食生产一份，收取后才能再喂。点「仓库 → 牧产」，按品种选数量确认出售。点预留标记直达餐单。蔬果出售不包含牧产。未启用联网牧场。

餐单保留快单和备餐。条件合适时，第三道在番茄炒蛋、玉米牛奶羹、奶香蒸蛋和土豆煎鸭蛋、麦香羊奶粥、蜂蜜葡萄杯、蜜瓜果盘中推荐。每天只能接、交一份。接单锁定菜品，食材不足时可点图去备齐。交付时不会挪用其他预留。

点「任务 → 餐单」可在接单前查看食材状态。接单后，点缺少的食材会定位到可收获或快成熟的田。未种植时可选空地，满田时先指向最早成熟的地块。野餐篮也沿用这条路径。定位不会自动播种、收获、买种或交付。

交餐成功后，今天做好的菜会摆上河畔的桌布。点餐桌或「和伙伴打招呼」可以重看回应。奖励只在成功交餐时入账。次日北京时间零点更新餐单。

点「小院」看伙伴活动。点实物再试摆桌布、花架和路灯。桌布、花架和路灯随做菜进度依次开放。新款先试摆，确认金额才购买，已拥有的款式免费换上。小院使用独立短曲、溪流声与昼夜灯光。音乐与溪流分别受背景音乐和音效开关控制。「去河边看看」回到农场实景，点花架或路灯可继续布置。手记合照沿用当前小院的布置。

奶兔会给屋前的盆花浇水，奶狗在田边巡走，奶蛙在桥边散步。点奶狗和奶蛙可打招呼。伙伴的动作不消耗道具、不改变作物，也不自动开启守田服务。守田生效时奶狗会佩戴盾牌。

旧档沿用原来的存储键和地块编号，六块起步，种植 12～20 级可依次开垦第 17～25 块田。首次成功刷新旧任务时升级到 v2。1.1.16 已有 v2 的原路线及已领奖励继续沿用。升级到 1.1.20 的首次实际写入会先保护旧档，之后使用 schemaVersion 3。1.1.19 会拒读新格式。回退测试使用独立数据或升级前的备份。保留 development 和 version-1.1.8.json 对应的原始快照。

以下命令在工程根目录、Node 24 环境执行。第一条保留历史快照测试，随后两条检查当前工程的规则、存档、抽样和扩容。构建请用未占用的输出名。

~~~powershell
node tools/test-source.cjs
node --test tools/test-farm-current.cjs tools/test-farm-meadow.cjs tools/test-farm-friendship.cjs
node --test tools/test-farm-growth.cjs tools/test-farm-draw.cjs tools/test-farm-catalog.cjs tools/test-farm-shelves.cjs
node --test tools/farm-lab/test.cjs tools/test-naiwa-share.cjs tools/test-farm-compat.cjs
node --test tools/test-farm-market-compat.cjs tools/test-farm-market-coverage.cjs tools/test-farm-ration.cjs
node tools/farm-week.cjs "$env:TEMP/naiwa-week-122"
node tools/farm-foley.cjs
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tools\Build-NaiwaGame.ps1 -Target web-mobile -OutputName farm-web
node tools/test-farm-touch.cjs build/farm-web
node tools/test-farm-yard-120.cjs build/farm-web --record
node tools/test-farm-lawn.cjs build/farm-web final
node --test tools/test-farm-wings.cjs
node tools/test-farm-green.cjs build/farm-web river --video
node tools/test-farm-green-touch.cjs build/farm-web paired
node tools/test-farm-hall.cjs build/farm-web hall
node tools/test-farm-field121.cjs build/farm-web field
node tools/test-farm-hive-route.cjs build/farm-web route
node tools/test-farm-bond-touch.cjs build/farm-web bonds
node tools/test-farm-market-touch.cjs build/farm-web --hive-sources
node tools/test-farm-herd-touch.cjs build/farm-web herd
node tools/test-farm-meadow-touch.cjs build/farm-web meadow
node tools/test-farm-meadow-touch.cjs build/farm-web prices --buy
node tools/test-farm-meadow-touch.cjs build/farm-web ration --alternate
node tools/test-farm-market-touch.cjs build/farm-web
node tools/test-farm-picnic-119.cjs build/farm-web
node tools/test-farm-arrival.cjs build/farm-web
node tools/test-farm-recovery.cjs build/farm-web
node tools/test-farm-legacy-goat.cjs build/farm-web
node tools/test-farm-tablet.cjs build/farm-web
node tools/farm-lab/touch.cjs build/farm-web --release-share
node tools/farm-lab/check-build.cjs release build/farm-web build/wechatgame-naiwa-1-1-25-grove
~~~

音效检查需要 FFmpeg。默认解码九个农场操作音效并按运行增益检查电平。只有显式运行 `node tools/farm-foley.cjs --write` 才重建这些音效。

触摸测试需要 V2_PLAYWRIGHT 指向本机 Playwright 模块，V2_CHROME 指向 Chrome 可执行文件。脚本在临时浏览器上下文中实际触摸 Web 构建，另用模拟胶囊和安全区尺寸核对可操作范围。微信开发者工具和真机结果单独记录。微信构建沿用上方命令，村庄、野餐、后山牧场和动物图集均从 naiwa-orchard 分包加载并在打包期间检查。见[1.1.17 调试中心、牧区与扩容指南](docs/hill-1.1.17.md)、[经济和旧档对照](docs/economy-1.1.17.md)、[1.1.16 农牧双线成长和扩充指南](docs/growth-1.1.16.md)、[1.1.15 任务、牧场和河畔小院](docs/valley-1.1.15.md)及[1.1.14 农牧成长](docs/pasture-1.1.14.md)。
