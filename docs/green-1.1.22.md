# 奶家农场 1.1.22 · 河畔绿荫

以 main 的本地 1.1.21（9a497da）为基线。保留全部交互入口、农牧物种、田格、镜头、熟悉度、交易和存档结构。原红瓦牧舍、桥、伙伴和地标继续使用原有素材和坐标。

## 实际画面对照

交付中的 index.html 包含 1.1.21、第一轮清晰度、最终补景三组。before、clean、river 分别保存原始 PNG 和同名的机位数据。五种逻辑分辨率各有田地、小院和牧场。共 45 张同机位截图，另有 1280×800 的 3 张最终宽屏补测、12 张日夜与平移截图、30 张原尺寸局部。river/green-tour.mp4 连续展示进入小院、试摆、取消、回田地、过桥进牧场和返回。

实跑环境为 Cocos Creator 3.8.8 的 Web Mobile 普通构建、Windows、Chrome 159.0.8154.113。屏幕为 320×568、390×844、430×932、768×1024、1024×768、1280×800，每轴 2 倍采样。五组正式对照的视口、安全区、光照时间、存档摘要和相机参数逐一一致。浏览器触摸与平台真机分开验收。

## 发虚的来源

原始村庄纹理在导入后仍为 1152×1536。通过逐层关掉 Lawn、RiverVista，对照实际渲染顶点的设备像素位置、UV 和透明度，定位到以下三处。倍率是局部相邻顶点的屏幕像素差除以源像素差，取样处不同会有变化。

| 观察位置 | 1.1.21 的横纵倍率 | 本次处理 |
| --- | --- | --- |
| 390 小院左下白花 | 约 1.43 × 1.56 | 旧花丛还在花瓣范围内从 0.98 衰减至 0.42、0.13。第一轮原画按 0.89 × 0.89 等比取样。最终前景蕨叶与白花约 0.91 × 0.91，使用独立透明轮廓 |
| 1024 田地左侧延伸 | 旧远景一个裁片约 5.57 × 2.36 | 原本用天空和坡面窄片外推，背景草和旁边果树尺度差异很大。两侧换为独立延展画面，苹果树一段约 1.18 × 1.02，交界顺着地形走 |
| 1024 牧场外坡 | 旧 696×464 纹理铺到约 3144×2096，约 4.52 × 4.52 | 现在取 1536×1024 河畔画面中的果园坡地，该片约 1.18 × 1.17。下坡用无植株草地区块错位搭接。原大屋、土路与活动区保留 |

第一轮确认花瓣能恢复清晰，但桌布前空白较多。最终把小树、右侧低花穗、白花蕨叶和苔石分片布置。树影复用轮廓，和枝叶分别控制。用实际窗口宽和场景缩放计算边界，只在装载时定位。镜头移动时植物留在地面。没有新增可点击装饰、蒙层和逐帧创建的植物。

独立评审指出最初的河岸有半透明断叶，白栅栏高度不齐。第一轮修补又导致桥尾的土路直切，已重排交界，扩大路肩和花穗采样，压低栏杆错位，并打散牧舍外坡重复纹理。最终复核覆盖六种尺寸、全部场景与 11.47 秒录像。344 帧做亮度和帧差检查，过桥及切页区段另作目视复核。右岸桥尾的粉穗仍稍柔，远端草纹有少许重复。未见操作遮挡、突兀入画或露底。

## 实现范围

- FarmLawn.ts 负责景深、宽屏衔接和静态网格。FarmScene.ts 预载并复用村庄、河岸和小院近景。FarmAssets.ts 与 FarmPasture.ts 为牧场接入同一外坡。FarmLens、FarmYard、FarmArt、FarmLane 和经济存档模块保持原样。
- naiwa-orchard 增加 riverbanks.jpg 与 riverside.png。只保留 barn-wings.png 在用的三块区域及采样边，画布和 UV 均保持不变。回归核对 20,886 个在用像素完全相同，节省 321,478 B。
- NaiwaRelease.ts 更新版本，tools/farm-lab 的测试存档前缀切到 naiwa.lab.122。构建脚本核对资源哈希与分包上限，验证后移除未引用的 14,496 B 模板图。保留原启动画面。新增或更新截图、触摸、分包、加载失败、货架与平板测试。

## 普通和隔离构建

| 字节 | 主包 | 农场 | 角色 | 总计 |
| --- | ---: | ---: | ---: | ---: |
| 1.1.21 普通 | 3,974,463 | 3,944,429 | 3,934,332 | 11,853,224 |
| 1.1.22 普通 | 3,961,257 | 3,992,554 | 3,934,332 | 11,888,143 |
| 普通余量 | 38,743 | 7,446 | 65,668 | 111,857 |
| 1.1.22 隔离测试 | 3,980,927 | 3,992,554 | 3,934,332 | 11,907,813 |
| 隔离余量 | 19,073 | 7,446 | 65,668 | 92,187 |
| 微信 CLI 预览与上传 | 3,940,151 | 3,992,276 | 3,934,054 | 11,866,481 |

2026-12-31 18:17:59（UTC+8）微信开发者工具返回 √ upload，普通版 1.1.22 已上传。开发版上传与审核、上线分别记录。

各包预算独立，均为 4,000,000 B。普通目录 build/wechatgame-naiwa-1-1-22-final，工程名 naiwa-ocean-1.1.22。微信与 Web 普通包分开扫描 108 和 104 个脚本及清单，调试标记为零。隔离包分别检出 11 个标记。未开启好友榜、商业广告或诊断面板。

## 回归结果

- TypeScript 无输出检查、源码测试 233 项、专项测试 246 项通过。首次货架测试因 Node 无法解析场景装饰器中止，补齐测试替身后重跑，旧版、历史版、未来扩展货架均通过。
- 正式 Web 运行了 68 项触摸、10 项存档恢复和 15 项资源到达与重试。分别阻断两张新纹理，确认没有提前打开不完整的农场，点击重试后可进入，未写入新档。
- 五种标准视口各测 6、9、16、25 块地，另测 0–3 位伙伴。20 份小院机位、可见互动对象及伙伴记录与 1.1.21 最终记录完全一致。日夜与普通、减弱动效组合在 390 和 1024 宽度测试。24 次点击树丛、花穗、空地和 24 次装饰试摆取消，原始存档字节未变。
- 牧舍五视口与两舍 4×4 等级组合、七只动物及蜂箱移动点选、桥头和过桥往返、熟悉度、放牧与替代饲料、动物购买、旧山羊在产、蜂蜜来源、交易 48 项与餐盘保留通过。重跑七天模拟，week.json 全部 1,092,538 字节与 1.1.21 归档一致。
- 微信分享在浏览器中使用平台替身验证触摸导航和正式存档隔离。模拟不能证明微信已送达。
- 另跑了 15 组聚餐、装扮与伙伴路径以及 5 种隔离调试视口。只有普通构建用于微信预览与上传。普通 ZIP 解压后 173 个文件逐项校验，SHA-256 为 0a41d71182e22c2f00dc7740fd389ac54122b08a492ea1c74522026c39f9f136。

## 性能对照

每组按 6 个目标各点 30 次，再做 36 次轻微抖动触摸和拖离取消。反馈为按下至首次反馈，界面就绪按松手后计时。下表为常规点击的合计分位数，单位为毫秒。

| 轮次 | 版本 | 宽度 | 常规 / 抖动 | 漏开 / 误开 | 反馈 P95 | 就绪 P50 / P95 / 最大值 |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 并行回归期间，4 倍限速 | 1.1.21 | 768 | 180 / 36 | 0 / 0 | 20.2 | 33.3 / 47.6 / 72.8 |
| 并行回归期间，4 倍限速 | 1.1.21 | 1024 | 180 / 36 | 0 / 0 | 20.4 | 27.8 / 36.5 / 67.1 |
| 并行回归期间，4 倍限速 | 1.1.22 | 768 | 180 / 36 | 0 / 0 | 20.2 | 31.6 / 49.7 / 65.5 |
| 并行回归期间，4 倍限速 | 1.1.22 | 1024 | 180 / 36 | 0 / 0 | 20.6 | 35.3 / 67 / 106.7 |
| 正常 CPU | 1.1.22 | 768 | 180 / 36 | 0 / 0 | 20.6 | 9.9 / 14 / 19.2 |
| 正常 CPU | 1.1.22 | 1024 | 180 / 36 | 0 / 0 | 20.5 | 10.7 / 18.1 / 25 |
| 复测，4 倍限速 | 1.1.22 | 768 | 180 / 36 | 0 / 0 | 20.4 | 30.4 / 43.2 / 53.9 |
| 复测，4 倍限速 | 1.1.22 | 1024 | 180 / 36 | 0 / 0 | 20.9 | 25.1 / 37.2 / 48.9 |

在第一轮 4 倍限速中，横屏松手到就绪 P95 从 36.5 增至 67.0 ms。按下反馈从 20.4 到 20.6 ms。两版在同一电脑上依次跑，期间另有回归负载，无法单独归因到纹理或真实设备性能。稍后复测同一包的横屏就绪 P95 为 37.2 ms，竖屏为 43.2 ms。该轮期间仍有长测运行。需保留首轮波动并在实体平板复查。

原脚本实际运行 1200.01 秒。从田地进小院、返回、开仓库、看牧产、进入牧场并回田地，共 20 轮。61 次采样，71,996 个绘制间隔，分段 P95 最高 21.7 ms，峰值 42 ms，达到 50 ms 共 0 次。首轮后场景节点稳定在 736 个，JS 堆采样范围 45.8–82.3 MiB。1.1.21 归档为分段 P95 最高 18.3 ms，峰值 33.5 ms，50 ms 以上 0 次，稳定 736 个节点，JS 堆 43.3–82.0 MiB。两次均为浏览器采样，本轮有并行构建和回归。

另测 18 轮主动回收和回访。最后一次为 725 个场景节点、52 个监听、11 个田地按钮，JS 堆约 28.2 MiB。1.1.21 同类记录为 725 个场景节点、52 个监听和 11 个按钮。JS 堆不代表显存占用。

## 复跑

按 README 设置 Chrome、Playwright 和 TypeScript。在普通 Web 导出上运行以下命令。外部目录由 MEADOW_OUTPUT 和 FARM_TABLET_DIR 控制。原尺寸取证另需 FFmpeg。1.1.21 和中间清晰度版本用各自当时的 Web 构建取证，不能用修改后的同一份导出充当旧版。

~~~powershell
$web = "build/green-122-river"
$env:GREEN_WIDTHS = "390,1024,320,430,768,1280"
node tools/test-farm-green.cjs $web river --video
node tools/test-farm-green-touch.cjs $web paired
node tools/test-farm-lifecycle.cjs $web repeat
node tools/farm-meadow-run.cjs $web endurance 1200
node tools/test-farm-tablet.cjs $web
$env:FARM_CPU_FACTOR = 4
node tools/test-farm-tablet.cjs $web
Remove-Item Env:FARM_CPU_FACTOR
node tools/farm-lab/check-build.cjs release $web build/wechatgame-naiwa-1-1-22-final
~~~

## 待实机复核

微信真机 iPhone、Android 和鸿蒙平板的首次分包加载、贴图驻留与温升，极端横屏和安全区、前后台切换、普通与减弱动效过桥、真实分享送达仍需设备验证。开发者工具上传、审核和实际上线状态单独记录。

## 素材与复现

2026-12-31 使用 OpenAI ImageGen 依据用户的河畔绿荫美术参考和工程原有风格生成独立素材。未将概念图整体导入游戏，未加入玩家物件、游戏文字或新角色。输出按项目用途检查，未发现水印或品牌标志。生成工具没有返回更细的模型版本。

- riverside.png，透明图集，四块分别用于小树、花穗、蕨叶、苔石。生成结果按原比例缩小到 720×720，调色板 160 色，抖动 0.22，157,573 B，SHA-256 为 b157fb09a1a009bedd7a23b494606ba4cc7f2992aab0343dad56f18c7e83eb77。
- riverbanks.jpg，横向河岸和果园，1536×1024 原生画幅，MozJPEG 质量 69，211,573 B，SHA-256 为 15ad306ba871ec987f76d00ec536f72008889df97cef633bb300b649ff8a3246。
- barn-wings.png 是既有项目图集，保留 Feeder、Nest、Flowers 及滤波边，不变更导入坐标。高度与宽度不变，SHA-256 为 30a79fdfd77428a09ca5e2d7b3439a48b35a27c3a608f50c8d464b6b68b78b67。

<details><summary>前景图集提示词</summary>

Create a separate transparent production foliage sprite atlas for a 2.5D casual Chinese farm game, based closely on the supplied garden's painted leafy foreground style. ONLY deliver 4 independent CUTOUT assets in a 2 column x 2 row square atlas, with actual transparent background and a 5% clear gap between quarters for easy slicing. Each object complete, with tight neat silhouette, hand-painted bevelled leaves, distinct bright gentle sunlight from upper left. Crisp juicy lemon-lime highlights, warm ochre mids, deep forest green lower leaves, color and shapes just like the lower half of the reference. Top left quadrant: a full small leafy tree, curving trunk rising diagonally from left to right, several graceful visible branches, full clustered crown with distinct small fresh individual leaves. Top right quadrant: a bushy dense clump of rich green layered lanceolate leaves, a few tall slim spires of pink veronica flowers and scattered golden buttercups at the base. Bottom left quadrant: a low asymmetric triangular clump of bright leaves with graceful delicate unfurling fern fronds, two small white daisies at different heights and small warm yellow flowers. Bottom right quadrant: a different compact arrangement of several round mossy river stones, tufts of grass, little clover and three tiny white wildflowers, dark broad leaves behind. Each growing on its own separate very narrow natural tuft of grass only. Rich professional hand-painted art with small precise leaf tips, simple shapes that remain legible at mobile size. No frames or ground plane, no scene, no buildings, no labels, no text, no game UI, no animals, no symbols, no outline or white border, no ambient haze. True transparent cutouts spaced apart.

</details>

<details><summary>河畔果园提示词</summary>

Paint a brand new independent landscape tile for a 2.5D cozy farm video game. Landscape 3:2 aspect. This is just a wide extension of the orchards beside an existing village. The first reference is for painting style, perspective and colours only. The second shows the game palette and brush strokes. Do not reproduce UI, lettering, animals, buildings, characters, bridges, trails or ploughed farmland, just the empty countryside. Full bleed, continuous scene to all 4 edges.
Top 18 percent of the image: vivid blue sky (#1ab6f6) grading to light cyan at the horizon, airy separate white clouds over softly layered teal-blue mountains.
18 to 32 percent: rolling green hills, clusters of round gently variegated orchard trees and a curving white wood fence leading from left to right in the perspective of this 2.5D game. Rich green apple tree with a stout twisted trunk and a few small red apples near the left fifth, growing into the field from just outside the left border. At the far right fifth, a patch of warm yellow wheat behind a low rustic rail fence, a few butter-yellow sunflowers and a couple of trees. Leave the middle third fairly open.
The largest section 32 to 77 percent of image: a broad bright warm chartreuse (#c3df34) open meadow with quiet tufts of short grass, scattered low little shrubs, uneven clover clusters and tiny yellow and white flower patches. Lots of open space.
A fairly straight narrow turquoise stream MUST run horizontally RIGHT ACROSS the whole width from left edge to right edge only around 83 percent of height. Both banks visible from edge to edge. Small river rocks and reeds, sparse daisy patches rooted along its banks.
Bottom 9 percent: a low near grassy bank ending in bright short grass.
Charming extremely crisp hand-painted illustration with soft volumetric forms but very clean edges, like a polished high quality mobile game matte painting. Same warm sunlight and 3/4 downward viewing angle as the references, distinct leaf shapes, no gaussian blur. Sharp throughout. Zero HUD, zero text, no roads, no paths, no props, no buildings, no people, no tiles, no swatches, no watermarks.

</details>
