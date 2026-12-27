# 1.1.15 同屏牧场、农场任务与河畔小院

## 玩家路径

- 田边「任务」木牌上显示主线作物和种收进度。点开看成长和每日任务，点「去做」定位到地块或选种，不扣款、不自动播种。收获任务优先指向成熟或最先成熟的目标。
- 成长任务按萝卜、番茄、玉米、草莓、南瓜、西瓜轮换，每种各有种植和收获两项。首轮每项 3 块，下一轮加 1 块，最多 6 块。种下 3 株萝卜可领 12 金币与 6 经验，收获 3 块萝卜田可领 15 金币与 8 经验。未领取种植奖励时，提前收获的同类作物也会保留到下一项，最多计入已种数量。收获按地块计，不按产量计。
- 每日到访、收获、浇水分别可领 1、2、2 颗钻石。主动帮邻居浇水也算，自动来访不算。北京时间零点刷新，未领的每日奖励不跨日。已领钻石和成长进度保留。没有充值或广告入口。
- 从任务页或商店可按 1 钻石一袋的价格购买肥料，保留原每日礼包、升级和茶会奖励。点苗浇水后可点时间旁的肥料袋，虫草和缺水并存时可在同一行选择。长按查看效果，空库存需另行确认购买。当天奖励领完且钻石用尽时提示明日再来。
- 从桥边路牌进单屏牧场，按住动物暂停移动，底部四格可出售相应产物或查看预留。商店仍可分组浏览动物，饲料、领养条件和产出沿用上版。
- 点地牌同时核对等级、金币和缺口，满足后手动确认。第 N 块田需要种植 N−5 级和 (N−6)×55 金币，六块起步、二十五块封顶。
- 小院短曲与流水分别跟随背景音乐和音效。进入河边约 0.95 秒淡入，离开约 0.68 秒淡出。按北京时间 5–7 点和 17–19 点过渡昼夜光照，灯饰试摆不收费。

## 存档和复核

沿用原本地存档。旧档缺少 tasks 时初始钻石与成长进度均为零，首次相关操作才写入。每日领奖校验任务索引和日期，主线使用递增 ID。扣款、库存、进度同一事务提交。时钟回拨暂停领奖。本地判断不提供服务器防作弊。旧客户端降级未验证。

命令见 README。当前规则用 tools/test-farm-current.cjs 验证，历史基线单独运行。tools/test-farm-touch.cjs 使用 Cocos Web 构建和临时存档，包含连点、前后台、成熟时的施肥误触、任务奖励与双条件扩地、牧场和小院声光。tools/test-farm-arrival.cjs 检查进场与失败重试。移动视口和模拟胶囊的结果不能替代真机。

## 新增资源

2026-12-27 为本项目按独立文字描述生成，使用生成账户适用的服务条款，无外部参考图片或录音，不主张独占权。实际分包使用压缩素材，原始生成文件保留在本机。

### 牧场底图

ZQuant A004（gpt-image-2）· valley-ranch.jpg。1152×1536 PNG 经 FFmpeg 转为 JPG，运行时分区适配边缘和天空，取代 back-meadow 和 duck-hollow。沿用动物独立图层，文字和交互由引擎渲染。SHA-256 d7fd51b3c11f50cdd785697e8f1d40727bd861d18774853d53b5ce79a3d15f88

> A portrait 2:3 full-bleed illustrated background for an original cozy farming mobile game, a single rolling sunlit green meadow with four charming animal homes on the same hillside. No text, people, creatures, animals, UI or icons. Use a raised oblique 2.5D camera looking down, warm directional morning sun from the upper left, bright hand-painted cartoon storybook rendering with beautifully rounded forms and rich detail. Spring yellow-green grass, cream wooden rail fences, golden honey timber, distant turquoise lake and layered blue mountains under a sky with fluffy clouds occupying the top 16 percent. A narrow soft winding dirt path runs from bottom center up the hill along the middle of the picture, connecting four fenced paddocks in an approximate 2 by 2 arrangement, seen as one natural continuous scene, not separate pictures. Upper left, around x 22% y 25%: a small orange-red roof chicken coop with little wooden ramp. Upper right x 76% y 25%: a larger barn with tall teal gambrel roof, cream-trimmed double doors and silo. In front of EACH of these two buildings leave a broad EMPTY fenced sunny green lawn occupying the space down to 46% picture height. Lower left x 20% y 55%: cute blue shingled duck hut and a shallow turquoise duck pond with smooth stone edges, water lilies and reeds, with sufficient flat sunny grass for placing a duck later. Lower right x 77% y 55%: a warm red tiled sheep barn with open doors, straw and hay bales. Spacious fenced green meadow in front of this barn, extending down to 81% picture height. Ensure 4 spacious clearly differentiated clearings for animals to roam later. Fence rails face the viewer in the foreground of each paddock with gates toward the shared lane. Leave the front bottom 16% for the path, flowers, lush dappled foliage and border trees. Frame the edges with a few pink flowering trees, dark green spruces, white daisies and buttercups. Plants and sunlight integrate all parts of the composition. No extra buildings. No straight dividers, no grid, no borders or hard seams. No writing, signage, boards, buttons, overlays, no livestock or other animals whatsoever, empty pastures only.

### 河畔声景

OpenAI Sound generate_audio · yard-evening.mp3 · 河畔小院专属轻音乐，跟随音乐开关。19.2 秒，单声道 32kHz，增益 +2dB，首尾 10 / 40ms 淡化，MP3 80kbps，运行音量 0.22。SHA-256 8d72142fdb61884701dffcf377616b258e0d416588711e655aa7bfbe46511ab5

> Original instrumental loop for a cozy farming game at a tiny riverside courtyard, dusk lanterns and flowers. Relaxed 75 bpm in three, eight short waltz bars. A soft nylon-string guitar holds a lilting fingerpicked accompaniment while a warm felt piano picks out a simple, airy, playful answering motif, with a single soft mallet glint in the middle. Gentle major, a little wistful, a brief excursion to the relative minor, then a suspended turnaround returning to the opening harmony on repeat. Keep the same low-key volume and light texture right through the start and end, as if taken from the middle of a much longer piece. No intro, no fade, no big ending, no drums, no speech or vocals, no sound effects or environmental noise. Clean intimate acoustic recording, smooth rounded attacks and warm natural decay.

OpenAI Sound generate_audio · yard-river.mp3 · 河畔溪流环境声，跟随音效开关。取原 8.5 秒的 0.06 至 7.2 秒，裁去末尾明显气泡声，首尾等功率 420ms 交叉淡化成 6.72 秒循环，单声道 24kHz，90Hz 高通、8kHz 低通，增益 +15dB，首尾 12 / 14ms 淡化，MP3 56kbps，运行音量 0.17。SHA-256 2273f9b314787db19423e3daef1d7ffb2d8f6180bd7147ba7e5ad6abc38b1d3a

> Gentle continuous shallow water ambience beside the grassy bank of a small village stream. Close but soft, delicate flowing water slipping over smooth pebbles and little trickles, a few rounded tiny bubble sounds in the middle, no sudden splashes. Even soft dynamics throughout, seamless loop with the same flow and volume at the beginning and end. Clean outdoor field recording of just this little brook. No birds, no rain, no wind, no music, no people, no speech.
