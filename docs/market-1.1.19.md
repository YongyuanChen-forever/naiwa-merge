# 奶家农场 1.1.19 · 经营与验证记录

1.1.18 基线为 main 的 `7bca6ab470162651b209f9350a73647e802a16d0`。保留原版 Web 导出、普通微信包、隔离包与历史 Git 对象。未发现足以判定上一版原生分享、鸿蒙点击和降级问题已解决的新增真机记录。未以真实账号发送或进入发布操作。

## 玩家路径

- 仓库沿用一张单。两次共享野餐之后，编号 2、5、8……在有余量时附一张备选报价。六种新作物和三种纤维各收一件。查看和取消不留货。确认切换重新验库存、日期、报价和编号，交付前可回到原单一次。不重新抽取。换单不加钱，实际交付才有收益。普通单够货时仍可原样交。
- 餐单保留快单和备餐。特色位轮换既有牧场菜与四种新菜。已有适用作物或当日能成熟的地块时才考虑新菜，优先齐料；不会推荐先领养缺少的动物。食材图取现有图集，装盘、上桌与伙伴回应复用河畔小院。纤维不入菜。新配方按稳定 ID 校验，价格由规则重建。
- 旧票按原签发规则校验。缺实体票据的旧档按老算法把可见票据保留下来。价格、等级变化、回拨、跨日、快照和拒写详见[存档矩阵](compat-1.1.19.md)。普通体验包会读写正常进度。首次实际写入新格式后，请勿拿唯一存档降级。橙标 lab 只操作独立前缀，不能救回正式档。
- 交付、投喂与出售都核对已接预留。蔬果批售只动余量，先报价再确认。已抽到投喂或需要先投喂的收取目标时，新报价优先避开这份饲料，旧票据不改价。玩家仍可主动使用未被正式订单锁定的收成。
- 任务页等候时，在当前长作物下最多提示一个可收取去向。先看每日可收动物，再看其他可收牧产和成熟田地。返回时仍是原成长进度。保持 12 种作物、8 种动物、一座牧舍、6 至 25 格地，每日三项合计 5 钻，餐单另算一次。未增加主页入口或修改基础产销单价。

[四视口的实际操作记录](paths-1.1.19.md) · [七天模拟、单位回报和缺粮统计](economy-1.1.19.md)。模拟中连续活跃多动物组仅在缺货时换单，比有货就换多交 9 单，净增多 2,072 金币。早晚上线组直接保留原单回报最高。故本版让玩家比较两张报价，默认保留原单。向日葵供应与草莓等待仍是后续值得跟踪的瓶颈。模拟没有测量真实留存。

## 修改与复核

游戏代码均在 assets/scripts/physics-v2。FarmBook 负责备份、兼容和恢复，FarmSupply、FarmCore 与 FarmIngredients 负责签发、推荐、预留、交易和找货。FarmPanels、FarmDishes、FarmPicnic、FarmTasks、FarmGame、FarmRanch、FarmTray、FarmUI 负责显示与交互。NaiwaRelease 更新版本。tools/farm-lab 使用本版独立前缀。tools 下新增历版市场夹具、全品种交易、饲料边界、经营模拟、触摸和野餐验证。完整路径可用 `git diff --name-status 7bca6ab HEAD` 查看。

复核实际 Web 画面及脚本路径，按 farm_ux_reviewer 的独立评审处理了三处问题。

1. 野餐图标与返回指引用可交付量。另有 5 份玉米留给普通单时，手上只有 5 份，野餐显示 0/3。实收至 8 后才亮起。连点送菜只结算一次，余下 5 份，原票 75 金币。四视口共 24 张补充截图。
2. 任务页停留时按分钟变化和任意田地成熟的时点重绘。中间构建停留 54 秒仍显示 2 分。最终构建注入时钟后分别检查第 54、92、112 秒，显示 1 分、出现收番茄、主目标成熟后移除等待提示。没有额外存档写入。
3. 售空预览中的羊驼绒后，不再给出不可执行的换单按钮。点缺货商品图可找到羊驼，回仓库仍保留原单及两份报价。

另在早期触摸回归中发现接菜后第二次点击会触发找货。已错开三选一与接单后按钮，批售入口和最终确认也分居左右。重复轻点检查已过。320 宽时部分热区仅 35 至 39 逻辑像素高，横屏两侧有旧版分色背景。还需真手指边缘测试，未对横屏场景重绘。

## 体积核对

下表为 Cocos Creator 3.8.8 的本地目录字节数。独立普通包和测试包各 170 个文件。微信计量单列历史数据，1.1.19 未上传，不能给出服务端计量。

| 构建 | 主包 | 农场 | 角色 | 合计 |
| --- | ---: | ---: | ---: | ---: |
| 1.1.18 普通 | 3,911,383 | 3,944,429 | 3,934,332 | 11,790,144 |
| 1.1.19 普通 | 3,924,825 | 3,944,429 | 3,934,332 | 11,803,586 |
| 普通包变化 | +13,442 | 0 | 0 | +13,442 |
| 1.1.18 隔离 | 3,930,385 | 3,944,429 | 3,934,332 | 11,809,146 |
| 1.1.19 隔离 | 3,944,043 | 3,944,429 | 3,934,332 | 11,822,804 |
| 隔离包变化 | +13,658 | 0 | 0 | +13,658 |
| 1.1.18 微信上传历史 | 3,890,696 | 3,944,151 | 3,934,054 | 11,768,901 |

按每包 4,000,000 字节的项目上限，普通主包还余 75,175，农场余 55,571，角色余 65,668。农场资源未挪入主包，沿用按需加载。美术与音频二进制未增加。以下是 assets/naiwa-orchard 体积最大的十个源资源。

| 文件 | 字节 | 用途 |
| --- | ---: | --- |
| farm.mp3 | 660,573 | 农场音乐 |
| summer-harvest.png | 434,735 | 高阶作物、物产图标 |
| barn-friends.png | 408,066 | 母鸡和奶牛 |
| hill-harvest.png | 401,939 | 小麦、土豆等素材 |
| hill-friends.png | 390,568 | 白鸭和绵羊 |
| barn-wings.png | 380,720 | 牧舍扩建侧翼 |
| bloom-friends.png | 284,683 | 长毛兔和山羊 |
| meadow-friends.png | 243,031 | 蜂箱和羊驼 |
| milk-valley.jpg | 225,964 | 农场底图 |
| big-barn.jpg | 216,147 | 单一牧舍全景 |

## 触摸和资源

Windows、Chrome 159.0.8154.113、DPR 1.5，Cocos Web 模拟安全区。两个版本每个入口、每个方向各 30 次，另测轻抖 6 次和拖出再返回。各版 360 次热态轻点、72 次轻抖均无漏点或误开，12 次大拖动无误开。下表是各入口 P95，格式为按下至反馈 / 抬手至 Cocos 绘制就绪，单位毫秒。没有测屏幕实际出光时间。

| 入口 | 1.1.18 竖 | 1.1.19 竖 | 1.1.18 横 | 1.1.19 横 |
| --- | --- | --- | --- | --- |
| 商店招牌 | 16.3 / 20.0 | 16.2 / 19.7 | 16.6 / 19.4 | 16.2 / 19.4 |
| 仓库招牌 | 16.3 / 19.0 | 15.9 / 19.2 | 16.4 / 19.4 | 16.3 / 19.0 |
| 商店房身 | 16.3 / 19.8 | 16.1 / 19.2 | 16.4 / 19.6 | 16.3 / 19.4 |
| 仓库房身 | 16.4 / 19.9 | 16.0 / 19.2 | 16.6 / 18.8 | 16.1 / 19.6 |
| 商店底栏 | 16.3 / 20.1 | 16.2 / 19.5 | 16.4 / 19.0 | 16.3 / 19.5 |
| 仓库底栏 | 16.3 / 19.3 | 16.0 / 19.4 | 16.2 / 19.8 | 16.1 / 19.3 |

首进农场单次观察，768×1024 从 214 到 228 ms，1024×768 从 216 到 216 ms，包含触摸驱动和等待场景就绪。多项测试并行，不能用单次差异判定提速或退化。加载专项在已预热和延迟底图场景分别为 53 和 167 ms，故障重试样例为 6,379 ms，未出现半张底图。拦截图集时禁止操作，手动重试可恢复，未借加载失败重写旧档。

## 构建和回归

Node 24.19.0，TypeScript 5.8.2，Creator 3.8.8。构建脚本检查编辑器返回 36，并在校验通过后返回 0。普通包工程名为 naiwa-ocean-1.1.19，隔离包为 naiwa-lab-testonly-1.1.19。构建及导入均使用含 project.config.json 的目录。脚本运行前按 README 指定 TYPESCRIPT_MODULE、V2_PLAYWRIGHT 和 V2_CHROME。请用新输出名复跑，保留历史包和证据。

~~~powershell
$build = 'tools/Build-NaiwaGame.ps1'
powershell.exe -NoProfile -ExecutionPolicy Bypass -File $build -Target web-mobile -OutputName market-web-c
powershell.exe -NoProfile -ExecutionPolicy Bypass -File $build -Target wechatgame -OutputName wechatgame-naiwa-1-1-19
$lab = node tools/farm-lab/stage.cjs --enable-farm-lab
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$lab/$build" -Target web-mobile -OutputName market-lab-web
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$lab/$build" -Target wechatgame -OutputName market-lab-wx
$web = 'build/market-web-c'
$wxGame = 'build/wechatgame-naiwa-1-1-19'
$env:NAIWA_SHARE_BUILDS = "$wxGame;$lab/build/market-lab-wx"
node "$env:TYPESCRIPT_MODULE/bin/tsc" --noEmit -p tsconfig.json
node tools/test-source.cjs
node --test tools/test-farm-current.cjs tools/test-farm-growth.cjs tools/test-farm-draw.cjs tools/test-farm-shelves.cjs tools/test-farm-catalog.cjs tools/test-naiwa-share.cjs tools/test-farm-compat.cjs tools/test-farm-market-compat.cjs tools/test-farm-market-coverage.cjs tools/test-farm-ration.cjs tools/farm-lab/test.cjs
node tools/farm-foley.cjs
node tools/farm-week.cjs "$env:TEMP/naiwa-week-119"
node tools/test-farm-touch.cjs $web
node tools/test-farm-market-touch.cjs $web
node tools/test-farm-picnic-119.cjs $web
node tools/test-farm-recovery.cjs $web
node tools/test-farm-legacy-goat.cjs $web
node tools/test-farm-arrival.cjs $web
$env:FARM_TABLET_DIR = "$env:TEMP/naiwa-tablet-119"
node tools/test-farm-tablet.cjs build/barn-web-d $web
node tools/farm-lab/touch.cjs $web --release-share
node tools/farm-lab/touch.cjs "$lab/build/market-lab-web"
node tools/farm-lab/check-build.cjs release $web $wxGame
node tools/farm-lab/check-build.cjs lab "$lab/build/market-lab-web" "$lab/build/market-lab-wx"
~~~

表中均为最终候选在本机的实际结果。历史快照与当前项目分开计数。

| 验证 | 结果 |
| --- | --- |
| 类型和基础测试 | 类型检查通过。历史快照 233 项、本版规则及兼容等 209 项通过，无失败或跳过。9 个操作音效电平检查通过 |
| 经营 | 七天 18 组、49,494 次成功动作。9 种熟客货物、4 道新菜均逐个测试 |
| Web 触摸 | 原套件 68 组、市场 32 组、第三张野餐单 4 组、恢复 10 组通过。历史山羊收取、售余和重启通过 |
| 按需加载 | 13 组通过，包括拦截底图、作物与动物图集、重试、取消与切换 |
| 分享 | Node 9 项包含在 209 项内。普通 Web 两尺寸、隔离 Web 五尺寸使用微信接口替身和真实浏览器触摸。检查全局菜单、结算文案、迟到回调、失败回退、回前台重试和监听去重 |
| 隔离 | Web 与微信构建各扫描 102 和 106 个脚本或清单。普通包均为 0 个测试标记，隔离包均为 9 个。五尺寸测试预设、重置、备份、拒写与重试 |
| 导出 | 两个微信 ZIP 各 170 项，逐项与目录比较字节并验证 ZIP 校验和。普通包和隔离包分别放置 |

## 仍需微信真机验证

- 先在独立测试账号做好可恢复副本。用相同机型、微信和基础库分别跑 1.1.18 与 1.1.19 的普通版、橙标版。参考[版本回读表](compat-1.1.19.md)，重点核对旧订单、生产时刻、已领奖励、升级后首次写入、前后台、跨日和容量不足。旧线上二进制不会自动改变。
- 依[分享步骤](share-1.1.18.md)在主地图、经典合成、结算、农场、牧舍逐个检查右上角菜单。分开记录鸿蒙、Android 和 iOS，试取消、前后台、初次失败后重试。仅获授权后测试收发与接收端冷、热打开。保留版本及脱敏错误。
- 依[平板方法](tablet-1.1.18.md)在鸿蒙横竖屏重复六入口各 30 次、轻抖、拖动，连续经营 20 分钟后复测。目标为零误开漏点，按下反馈 P95 不超过 100 ms，抬手至就绪 P95 不超过 300 ms。小屏补测换单、取消、预留和成交的边界。
- 当前没有接入真实手机或鸿蒙平板，没有在微信开发者工具做原生预览、向微信上传、发起提审或发布。仍需核实平台包体计量、冷启动和弱网恢复。
