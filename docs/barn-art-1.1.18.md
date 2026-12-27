# 1.1.18 新增农场美术

2026-12-27 使用用户指定的 A004 文生图服务，按项目授权生成本作场景及角色素材。未提供第三方图片。以下记录作者工具、生成文件名、摘要和原提示词，生成服务没有单列底层模型。使用范围按服务条款和项目授权，未单独取得排他权证明。

运行文件与 Cocos 独立 UUID 元数据放在 `assets/naiwa-orchard/`。透明素材经色键清理、格子分割、按比例缩放、基线对齐与 PNG 压缩。小图和大图共用绘制入口。房舍预览、镜头、动物、饲料、产出、文字与按钮分层。动物动作由独立姿态、位移和计时反馈组成。旧两张牧区底图连同元数据保存在 `art/pastures-117/`，不打进新包。

核查 320 至平板的运行截图，检查商品、田地、喂养与收获时的主体轮廓、基线、透明边缘和预览。开发验收用独立存档。图片加载失败和重试见 `tools/test-farm-arrival.cjs`。

## big-barn.jpg

同一主舍和长院，864 × 1152，按原构图缩放并压缩。

- A004 原稿 A004-20261227-183432-179e3ce7.png，SHA-256 `481a6e8e16fac4177a47e96c4f518811a8449a45d1e7991b4e07c59262216d49`
- 入包 216147 字节，SHA-256 `9e1ac5e82a52a7039ad65c50521a1ea2598765e8beabd14a76403bd63a64b944`

~~~text
Vertical full bleed background painting for a premium 2.5D mobile farming game. A single charming open front cutaway timber barn and a long, sunny garden yard, from a high oblique nearly top-down angle, looking straight down the central aisle, near-orthographic perspective. Lush alpine green hills, a few pink flowering cherry branches framing the upper corners, a distant soft sky at top 10%. A single long connected terracotta red gabled tiled roof with a little golden weather vane and loft window, chunky warm honey oak beams, cream plaster and hay bales underneath fills almost the entire width at 15 to 27% from the top. Under it a bright, spacious open front with no front wall. Long central narrow warm dirt footpath from barn all the way to the bottom, dividing the left and right grassy paddocks. Most of the portrait canvas is open sunshine grassy floor, spreading gently toward the viewer. On either side of the path at about 31% high are two wide empty golden straw bedding areas under the barn roof, separated by beams. In the left lawn only, halfway down the canvas at 44%, one small shallow duck pond, on the right lawn at this same height one straw bale. A small rustic wooden fence runs along the extreme left and right edges framing the entire garden. Lower HALF of the entire picture is very important: broad smooth empty lime and jade green lawn for placing animals on later. Soft wildflowers, spring foliage and little rocks at the very outer edges, sunny meadow, pink flowers and dappled light. No objects at all on the grass in the bottom half except the single narrow vertical dirt path in the center, absolutely no more buildings. High fidelity illustrated family game environment, hand-painted, richly textured soft gouache, rounded tactile edges, golden sun from upper left, luminous mint shadows and soft ambient occlusion. No animals, no people, no lettering, no symbols, no interface, no signage, no vignette.
~~~

## barn-wings.png

两列两行，单格 312 × 210。上层放木廊和羊棚，下层放花廊和高棚。

- A004 原稿 A004-20261227-183610-2345e682.png，SHA-256 `03e76c4958c4a6763fea8beb2c045caf2ecfec1190778a23e28632f2e6214fa5`
- 入包 380720 字节，SHA-256 `15964154dda445dbc1d8be78a23d16c4f1c1638b5f70f7832655cca5cc20ea0f`

~~~text
A 2 by 2 sprite atlas for a beautiful pastoral 2.5D cartoon mobile game. Exactly four separate isolated open-front wood building extensions, each occupies one quadrant centered on a perfectly flat pure magenta #ff00ff chroma key background. No shadow outside footprints. A large empty magenta cross of space separates the objects. Straight-on view slightly from above, nearly orthographic, NO isometric tilt. Each asset twice as wide as high. Warm sunny hand-painted game art with rich luminous highlights, chamfered timber, detailed golden oak beams, fence posts, pastel spring colors, flowers, textured light straw and cream cladding with terracotta red tile, lush and playful. Each shed is empty, WIDE OPEN FRONT enabling later placement of animals, a big EMPTY open space under the eaves. No people, no livestock, no signs, no UI, no letters or labels. Top left: rabbit hutch extension with a sloping red tile roof, golden straw burrow nest to one side of the lean-to, low wooden rails curving around the sides, pink wildflowers. Top right: open-front shelter for goats, red tiled sloping awning, broad empty feeding area, small hay rack on the right and wooden fence flanking the two sides. Bottom left: lush beautiful flower pergola, a row of oak beams covered with vines and yellow flowers, clusters of sunflowers and a little picket rail at both sides around a totally empty lawn space, no hives. Bottom right: taller open wood barn extension with a small round loft window and a bell over the central gable, red roof with flowering vines, low golden rails either side, bedding of golden straw. Separate complete assets, similar in scale, all four corners of each structure fully visible.
~~~

## meadow-friends.png

三列两行，单格 168 × 189。蜂箱与羊驼各有常态、生产、收获反应。原稿末行的蜂蜜、羊驼绒和木锤另入 summer-harvest。

- A004 原稿 A004-20261227-183542-0d9fb638.png，SHA-256 `2266e6b0636ab28886dd2e5e2c6ca932a1893f09eee36e89717e605fcbe0de77`
- 入包 243031 字节，SHA-256 `50107cea3793aae5d6eb73ba6a54ad79511eeb38d086b48727e2d1980cc65955`

~~~text
A perfectly spaced 3 column by 3 row square asset sheet of nine separate isolated sprites for a cozy 2.5D mobile farming game. Perfect flat solid vivid magenta chroma key background #ff00ff. No ground, no shadow cast onto background, no connecting shapes. NO letters, labels, UI, grid lines, frames or writing. Warm soft hand-painted 3D-like cartoon, three-quarter view slightly from above, chunky clean outlines, cozy sunlight, cream and amber palette. Every object fits fully inside its own invisible cell with generous identical magenta margins. First row is three depictions of a cute honey bee colony with one small amber wooden beehive with a mint gable roof and tiny round black door: (1) a single big round golden smiling bee with white wings next to the hive, (2) two flying plump cheerful striped bees with a large yellow sunflower by the hive, (3) happy swarm above hive with golden honey dripping out. Second row shows three full-body poses of a single charming BABY ALPACA, soft ivory fleece, long slim neck, rounded cinnamon ears and caramel face mask with dark bright eyes, short legs dark brown hooves, a teal scarf, fluffy topknot, no horns, facing left in every pose. (1) standing gently, (2) dipping its head munching a stalk of golden wheat, (3) joyous little jump with eyes closed smiling. Third row: (1) a round glass jar of amber honey with a striped yellow cloth lid and wooden honey dipper, (2) a tied bundle of soft light caramel alpaca fleece with a teal bow, (3) a little pile of construction supplies with stacked wooden planks and a brass hammer. Items isolated on magenta with no crossovers.
~~~

## summer-harvest.png

五列四行，单格 118 × 118。前 16 格按向日葵、葡萄、菠萝、哈密瓜分组，每组依次幼苗、生长、成熟、单品。单品也印在商店种袋上。其后 3 格来自 meadow-friends 原稿。

- A004 原稿 A004-20261227-183511-f8179977.png，SHA-256 `b992619aec35be85f65e631b3ec989ac550407891427f2fd3426ff9a99bf3efe`
- 入包 434735 字节，SHA-256 `871a62b2e0ab83988afb4e659dbed33cd3a905c62a8bfad6ba0fb95c70a43f10`

~~~text
Production sprite sheet of individual tiny farming game asset illustrations. A perfectly regular 4 column by 4 row grid, 16 different illustrations on a plain solid pure magenta (#ff00ff) chroma-key background. No visible grid, no shadows hitting the background, no text, no letters, numbers or borders, no panel. Center each object in its cell leaving a band of magenta all around, never touch the cell edges. Every object compact and iconic. Charming premium 2.5D mobile farm art, warm hand-painted dimensional cartoon, sculpted soft edge, thick clean silhouettes, natural highlights from upper left, juicy saturated spring colors, viewed slightly from above. Each row shows an entire growth cycle and harvested icon, aligned.
Top row, left to right: (1) A short sprout of a sunflower with heart-shaped leaves, (2) tall sunflower stem with an unopened yellow bud, (3) full blooming large golden sunflower with brown middle on stout green leafy stalk, (4) harvested pair of large yellow sunflower heads with two green leaves.
Second row: (1) small grapevine with a curling tendril, (2) green climbing grapevine supported by a T shaped wooden trellis, (3) lush grapevine on a wooden trellis laden with purple bunches, (4) single juicy deep purple bunch of grapes with a little green leaf.
Third row: (1) short spiky pineapple plant, (2) bushy spiky pineapple plant with a small young green pineapple, (3) a large ripe golden pineapple attached to a lush spiky plant with sword leaves, (4) harvested golden orange pineapple fruit with a short green leafy crown.
Last row: (1) broad melon leaf seedling, (2) sprawling green vine with yellow flowers, (3) large ripe oval golden netted cantaloupe on a green leafy vine, (4) whole yellow tan netted cantaloupe with a wedge of orange melon flesh in front. All isolated, no soil or pots, clean magenta gutters, 16 objects.
~~~
