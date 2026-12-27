# 合成奶家军 1.1.18 · 农场与微信验证

## 先保留玩家的现场

如果玩过新版后在旧版本遇到「农场存档未同步」，请先回地图，保留同一设备、账号和微信数据。兼容更新可用后，完全退出小游戏，重新进入相同存储环境。不要清缓存、删游戏或重置农场。看到「查看恢复选项」时，只有接受回到备份时点、放弃之后的变化，才确认恢复。原来没有保留下来的内容无法凭空恢复。

开发版上传不会替换已发布的二进制。旧线上客户端要等兼容版本正式发布才能直接受益。普通体验不保证隔离，禁止拿一份玩家唯一存档做跨版本试验。[版本回读结果与错误处理](compat-1.1.18.md)列出实际历史代码、数据结构、失败时的动作和保护边界。

## 玩家路径

- 首轮收获 3 块草莓田，过桥到一座牧舍。点放大镜推近，拖动平移，点空白或全景返回。左栏母鸡和鸭，右栏奶牛和羊。木廊与草窝容纳长毛兔和山羊，花廊与高棚容纳蜂箱和羊驼。侧翼由种植 5 级、畜牧 4 级开启。花廊由种植 8 级和畜牧 6 级，或种植 6 级和畜牧 8 级开启。扩建无消耗，可直接补建两阶。领养独立确认，老玩家保留已获得的资格和在产动物。
- 牧舍里的动物直接收取，喂养和摆花先核对消耗。牧产进仓，点「仓库 → 牧产」选数量出售。餐单已占用的份额不会卖掉，点预留查看餐单，再返回原商品。出售蔬果与出售牧产分开。
- 首页撤掉常驻餐单，点「任务 → 餐单」。缺料可定位田地或动物，回原餐单后自行交付。完成后在任务中收起，每日仍是三条、合计 5 钻。餐单奖励独立。跨日按北京时间计算。
- 12 种作物、8 种动物沿用原槽位追加。向日葵、葡萄、菠萝、哈密瓜进入第二页，蜜蜂消耗向日葵，山羊与羊驼共用小麦。详见[经济与成长](economy-1.1.18.md)和[图集来源](barn-art-1.1.18.md)。

## 两类工程

在名为 `naiwa-1.1.8` 的仓库根运行，Windows、Creator 3.8.8、Node 24。再次构建请换未占用的输出名。普通包的工程名为 `naiwa-ocean-1.1.18`，专用隔离包为 `naiwa-lab-testonly-1.1.18`。后者由脚本复制当前源码至独立目录后接入测试代码。认准橙色「测试档 · 调试」，所有测试存储使用 `naiwa.lab.118:` 前缀。仅普通包可用于版本上传。

~~~powershell
$build = 'tools/Build-NaiwaGame.ps1'
powershell.exe -NoProfile -ExecutionPolicy Bypass -File $build -Target web-mobile -OutputName barn-web-d
powershell.exe -NoProfile -ExecutionPolicy Bypass -File $build -Target wechatgame -OutputName wechatgame-naiwa-1-1-18
$lab = node tools/farm-lab/stage.cjs --enable-farm-lab
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$lab/$build" -Target web-mobile -OutputName lab-barn-d
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$lab/$build" -Target wechatgame -OutputName wechat-lab-118
$web = 'build/barn-web-d'
$wxGame = 'build/wechatgame-naiwa-1-1-18'
node tools/farm-lab/check-build.cjs release $web $wxGame
node tools/farm-lab/check-build.cjs lab "$lab/build/lab-barn-d" "$lab/build/wechat-lab-118"
$env:NAIWA_SHARE_BUILDS = "$wxGame;$lab/build/wechat-lab-118"
~~~

实际两份隔离构建各自从同一源码临时复制。普通 Web、微信各检出 0 项测试标记，隔离构建各检出 9 项。微信本地目录按字节计，和微信上传端的计量有差异。

|构建|主包|农场|角色|合计|
|---|---:|---:|---:|---:|
|1.1.17 普通|3,897,823|3,634,524|3,934,332|11,466,679|
|1.1.18 普通|3,911,383|3,944,429|3,934,332|11,790,144|
|1.1.18 隔离|3,930,385|3,944,429|3,934,332|11,809,146|

农场距项目 4,000,000 字节上限还剩 55,571 字节。新资源继续按需加载，旧双区底图不再随包发出。再扩图集前应先规划分包。

## 回归证据

按 README 设置 TypeScript、Playwright、Chrome 路径。在具有历史提交的检出目录运行，触摸脚本用独立浏览器上下文和本地测试档。每个脚本可将 FARM_SHOTS 设为单独目录。平板基准用 FARM_TABLET_DIR，资源失败路径用 V2_ARRIVAL_SHOTS。

~~~powershell
node "$env:TYPESCRIPT_MODULE/bin/tsc" --noEmit -p tsconfig.json
node tools/test-source.cjs
node --test tools/test-farm-current.cjs tools/test-farm-growth.cjs tools/test-farm-catalog.cjs tools/test-farm-draw.cjs tools/test-farm-shelves.cjs tools/test-farm-compat.cjs tools/farm-lab/test.cjs tools/test-naiwa-share.cjs
node tools/farm-foley.cjs
node tools/test-farm-touch.cjs $web
node tools/test-farm-recovery.cjs $web
node tools/test-farm-legacy-goat.cjs $web
node tools/test-farm-arrival.cjs $web
node tools/test-farm-tablet.cjs $web
node tools/farm-lab/touch.cjs $web --release-share
node tools/farm-lab/touch.cjs "$lab/build/lab-barn-d"
~~~

- TypeScript 无错误。历史 233 项、当前 179 项、Web 主触摸回归 68 项均通过，另通过农场操作音效检查。保留 6/4、8/6、12/8 以及 14/9 规则和分页夹具。模拟第九只动物可测货架及任务，正式场景只给八个栏位配置可见住户。未来新增住户仍需提供独立图集、锚点和对应空间。
- 历史羊奶路径使用 1.1.17 客户端规则生成在产存档，备份与迁移前逐字相同。2 瓶到期收至 3 瓶，先减两次再加一次，卖出 2 瓶，余额 560 → 656。新浏览器上下文恢复后剩 1 瓶，修订仍为 64。另测 10 条存档错误与恢复路径，13 条资源加载、损坏、取消与重试路径。
- 连续触摸用例从种植 8 级、草莓进度 2/3、尚未开牧舍的合成夹具开始，已备足萝卜、金币和成熟向日葵。收草莓、领养母鸡、喂养并收蛋 35 轮，在第 15、35 次时各扩建一次，领养蜜蜂、摆花、取蜜。只有等待使用模拟时钟，未在途中改库存和等级。另有经济脚本从初始农场计算成长路线。
- 任务餐单走过找缺料、返回原餐单、切后台、交付、重启和跨日。给预留的牛奶留足份额后出售余量，跳至餐单再返回原商品，交付时消耗预留。实测手机 320×568、390×844、430×932 及平板 768×1024、1024×768。所列视口按场景抽取，未声称每个场景都覆盖每个设备。
- 独立体验审查实际复现 385 ms 后原位再点误售、误领养，及快速调数量漏点。已错开两处交易确认和恢复确认的位置，连续加减不影响最终成交保护。复测两次同点不会卖出或领养。隔离测试已核对全部 8 个货位的数量及成交键与原商品热区分离。一次补建两级时预览同时显示四个住户。
- [微信分享诊断](share-1.1.18.md)与[平板性能对照](tablet-1.1.18.md)含各入口 P50、P95、最大值、原生验证步骤。Web 注入的微信 API 只验证调用链。鸿蒙、iOS、Android 真机的原生菜单、取消、经授权收发、正式版跨域存档和持续 20 分钟游玩仍待真机确认。没有真实发送、提审或发布。
