# 1.1.14 奶家牧场与扩建

## 成长和操作

点左上角的等级进度查看两种经验、下一块地的要求和动物解锁条件。田地、仓库等保留旧农场等级作为种植等级。牧场与商店的动物页展示畜牧等级。升级本身不会自动开地或领养。

- 种植沿用现有经验来源和奖励，升一级需当前等级 ×18 点，升级奖励 10 金币和 1 袋肥料。起步 6 块田。第 N 块（7～25）要求种植 N−5 级，花费 (N−6)×55 金币。第 17 块需 12 级、605 金币，第 25 块需 20 级、1045 金币。新九块合计 7425 金币。先点地牌查看，再确认开垦。
- 6～9 块采用 3×3，10～16 块采用 4×4，第 17 块确认后切换到更紧凑的 5×5。新地从右侧顺时针逐块开放。原田地槽位、作物、照料状态和到期时间保留，田地与命中判定随镜头一起缩放。
- 畜牧从 1 级开始。每次成功收取任一牧产加 1 点，累计 L²−1 点达到 L 级。达到 2、3 级分别需要累计收取 3、8 次。旧档没有可靠的收取总数，从升级后第一次收取开始累计。收取不改变种植等级，售卖、动画、打开牧场和读档均不加经验。
- 点击小桥或路牌跟随奶蛙步行约 1.35 秒，点上方牧场可直达。有待收物时直达提示对应的牧区。鸡舍牛棚、鸭塘羊圈可以在商店与牧场分别切换。四只动物在各自草地范围内走动、停步，按住时停止。动作和阴影只表现状态，生产按时间戳结算。
- 持有母鸡或奶牛后，当天未接单的餐单多一份可选菜品。母鸡可做番茄炒蛋（番茄 2、鸡蛋 1），奶牛可做玉米牛奶羹（玉米 2、牛奶 1），两者都有时按日轮换并加入奶香蒸蛋（鸡蛋 1、牛奶 1）。仍为每日最多一份，原菜品保留。接单时锁定配方，交付时统一扣料。预留的牧产不可卖，蔬果不足以兼顾多单时先列出交付影响，允许取消。
- 沿用原存储键和事务存档。旧鸡牛栏位、库存和等待时间不变。首次成功领养白鸭或绵羊时才扩为四栏。畜牧、菜品和开地均无远程依赖。

## 验证范围

用项目自带脚本和临时独立存档执行。TypeScript 无发射检查通过，当前农场 67 项，历史回归 233 项，音效电平检查通过。Cocos Creator 3.8.8 导出的 Web 版本用无头 Chromium 实测 35 组触摸场景和 6 组加载场景，覆盖 320×568、390×844、430×932 与模拟安全区。涵盖两牧区、领养取消、按住移动动物、两栏升级、餐单蛋奶预留、争用提醒、跨日、快速连续点击、逐块开地和重新进入。复测用的库存、成熟时间和进度只存在于临时测试数据中。

独立体验复核后，田边提醒定位至对应牧区。单项预留只引向查看餐单。交付累计数单独显示，野餐仍计入装饰解锁。接单和交付按钮错开，开垦确认避开原地牌。构建微信小游戏时检查分包内素材唯一性及散列。以上验证不代表微信真机触感或真实性能。

## 新增美术

2026-12-27，由本项目通过用户指定的 ZQuant A004（gpt-image-2）独立文生图，用于奶家牧场客户端与开发版验证。未上传参考图或用户数据。沿用生成服务适用条款，未独立核实排他性或第三方转授权。检查了角色完整性、画面及分层后接入。主角、围栏和建筑来自美术源图，文字、按钮、阴影、图标、命中与动画独立绘制控制。原始文件保留在制作环境，构建仅含处理后的包内素材。

### duck-hollow.jpg

鸭塘、湖岸、鸭舍与羊圈，1152×1536 等比转码为 960×1280。

源图 SHA-256 `649935ad2bdecf95cbae3501955063b448d0d2e5c5b7d829ace00158b2860530`

入包 SHA-256 `f2960b3a552130dab9b7fcdd3ee63ffa7ecd82d7e70f8a63084437d91b56c8d1`

~~~text
Portrait 2:3, a full-bleed painted environment background for an original cozy 2.5D casual farming mobile game. No UI, text, numbers, cards, labels, characters or animals whatsoever. A secluded sunlit waterside valley beyond a little farm in the warm morning light, seen at a raised, gentle oblique angle looking down. Render like beautiful hand-painted cartoon game art with warm diffuse light from upper left, soft directional shadows, creamy highlights, dimensional rounded shapes, high clarity, saturated spring yellow-green grass, lively honey-colored timber, turquoise distant mountains. Very deliberate stage composition. Top 20 percent is azure sky with fluffy white clouds above layered blue mountain silhouettes, a distant blue lake, pines and pink flowering cherry trees. Below the mountains two distinct livestock pens, arranged in depth one above the other. In the UPPER LEFT at x 25%, y 27% place a small golden timber duck house with round dark open door, blue overlapping tiled roof and short ramp down to the right. A cream wooden fence surrounds a broad green lawn in front of the little duck house. Put a shallow turquoise duck pond with natural stone edging and water lilies on its right side around x 66%, y 37%, leaving the grass at x 33% y 42% open, sunny and clear for a duck to stand on later. At MID RIGHT, x 76%, y 49%, place an inviting larger sheepfold barn with deep red tiled gabled roof, honey timber, cream white trim, weather vane, a wide shadowed doorway, a couple of straw bales at its side. A second separate cream wooden fence curves around a wide open green paddock in the lower half, with open space at x 68%, y 68% in front of barn for a second animal to be added later. Keep uncluttered open grass on the left too. A pale, winding earthy lane leads from bottom centre toward the gaps in the fences and winds up to the hills. Foreground bottom 17 percent is a leafy frame with buttercups, white daisies, tufts of grass along edges, and path exiting bottom. Two enclosures integrate into one lush rolling hillside, no floating islands, no borders or hard seams. Establish charming small touches like wildflowers, a woven basket of yarn, wood grain and a red mailbox at the sides. Generous usable grassy space is essential. No additional buildings. No people, no real or sculpted animals, no signs, no logos. Entire picture must be landscape art only.
~~~

### hill-friends.png

白鸭和绵羊各三种姿势，1536×1152 绿幕经去绿、边缘透明度处理、2 倍降采样后输出 768×576 透明图集。

源图 SHA-256 `63791dfc0731c94ec964d64399bd750f677cb84f13e66a334e43259c2f40b13f`

入包 SHA-256 `be56378e4b0e160231972fba6859771aad51100b3432c74469d0aeca8ee89af0`

~~~text
Polished 2.5D illustrated farming game character atlas, meticulously arranged cutouts against a completely uniform vivid #00FF00 chroma-green backdrop. SIX full-body animals in an exact 3-column, 2-row unruled grid. All three columns identical width, the upper and lower row identical height, center figures at 1/6, 1/2, 5/6 of width and 1/4, 3/4 height, roomy 12 percent padding INSIDE each cell, clean gap horizontally and vertically, nothing overlaps. All face viewer left in three-quarter view. Silky dimensional painted shading, warm soft sunlight from upper left, dark brown eyes with clear reflections, adorable believable proportions, soft warm slim contours, defined feet and clean readable shapes. All three figures across each row are consistent in body, palette, detail, size. NO shadows on the ground.
Top row, THREE poses of a beautiful round plump WHITE FARM DUCK with two short orange webbed feet, neatly curved white tail feathers, folded creamy-white wings, round head and a wide golden-orange flat bill, two small tufts curling up on its forehead, soft powder-blue shadows on the white. Top left: relaxed standing, eyes open, slightly stepping forward. Top middle: bending head to the ground to nibble, full feet and bill visible. Top right: eyes closed in delight, bill open, wings happily raised.
Lower row: THREE poses of a sweet young adult sheep with thick softly spiral-textured vanilla ivory wool, a mocha tan face, small floppy brown ears, dark brown hooves, four short legs separate, a golden bell tied on a cranberry red ribbon. No horns. Bottom left: calmly standing with one foreleg a little forward looking at viewer slightly to left. Bottom middle: head leaning down to graze right at ground. Bottom right: eyes closed with a delighted smile and head raised. Whole figures with hooves and ears intact. Strong silhouette, isolated on flat green. No props, no grass, no green reflections on characters, no surface, no background details, no text, logo, marks, lines or borders.
~~~
