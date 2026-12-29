# 河畔小院与双舍放牧 · 美术登记

## 双舍与草甸

- 资源标识为 `naiwa-orchard/big-barn`，版本 1.1.20。沿用 Cocos UUID `4815cf80-f92b-4e4b-a84b-a9021daa4d99`。无需修改引用或触发 UUID 迁移。旧画面可从 1.1.19 Git 提交取回。
- 2026-12-29 使用用户指定的 A004 文字生图服务，独立生成静态双舍底景，未提供外部参考图。未取得更细的模型版本信息。原输出 `A004-20261229-145849-c1b0cea6.png`，1152 × 1536，SHA-256 `1571231455312745743df7b13577990e6d2e83bf4bcaca57d6a4c21cf5e071b5`，不提交母版。
- 等比缩为 864 × 1152，FFmpeg Lanczos，JPEG q:v 3，4:4:4，252,789 字节。SHA-256 `fda0d78cd6c42c604609ccc20ac0a65b64d79f1df2cadf98d281f50157fadbb1`。构建核对尺寸与分包内容摘要。保持原角色与动物图集分辨率。
- 仅用于该游戏的牧场环境，沿用项目对生成素材的使用授权。未添加外部角色、字体、标志、网络素材。人工核对分叉路、房门、屋檐、水岸、无 UI 文字和小屏遮挡。服务输出不包含额外的独占授权证明，也未作独立权属认定。

### 提交给 A004 的场景描述

> Vertical environment painting, production quality original 2.5D casual farm game map asset, bright early summer, inviting sunlit hand-painted storybook gouache rendering, soft warm outlines, fresh greens, peach terracotta, golden honey timbers, detailed but tidy, bold chunky silhouettes. Slightly elevated front camera looking down at about 40 degrees, orthographic, no sky except a thin edge of distant soft treetops at very top, everything grounded. Full bleed portrait 2:3 composition, keep the bottom 10 percent and top 2 percent expendable as this will be used at 3:4 ratio. The uppermost quarter only features TWO separate charming wooden open-front barn buildings standing side-by-side, both facing toward viewer. Small animal chicken lodge on left centered at x27%, lower terracotta tiled roof with cream edgings and a little external roost bar, straw and small nesting boxes beneath eaves, short ramp leading into wide dark straw-covered open entry. On right centered at 73% a taller dairy barn with broad teal blue scalloped roof, gold bell, thick timber columns, large dark interior and golden hay rack. Doors more or less facing directly toward player. Tops of both roofs near top edge of image, feet of both buildings together on the line 27% down the image. Tiny wooden trough with turquoise water below right barn at x84% y30%. Warm sunlight and lovely soft contact shadows falling to lower right. Leave the rest of the illustration as a vast wide-open freshly mown light yellow-green WALKABLE MEADOW occupying the lower 70 percent of the picture, open and clean, with a slim soft ochre worn foot trail from the two doors winding together in a subtle Y and curving diagonally toward bottom center. In foreground left, at x25%, y66% of image, a small oval duck pond with bright clear shallow blue water and a few smooth pale stones and reeds on rim, occupies about 28 percent image width and 12 percent height. To right of it a broad empty swathe of tender bright green turf. White daisies, tiny gold buttercups, clover, wildflower clusters, irregular wooden fences only around far outside left and right edges, few foreground bushes at bottom corners. No partitions or pens across lawn. No animals, no people, no lettering, no text, no signs, no UI, no numbers, no stickers, no frames, no other buildings. It is very important to leave lots of quiet empty grassy space between the two barns and the pond for gameplay.

## 游戏内分层

| 画面 | 来源和处理 |
|---|---|
| 双舍与户外活动 | 背景只画地形和建筑。户外角色、蜂群、草叶、水纹、屋檐、升级构件、预览与按钮由场景控制。沿用 `barn-wings`、`hill-harvest`、`summer-harvest` 和底图木构件裁片。静态建筑未为每一级单独导出一张全景。 |
| 入口 | `FarmLane` 对同一张底景中原有的泥路作 UV 采样，沿前景弯道延续到导航栏后方。共享世界坐标供奶蛙活动。上半段沿原有岔路分别通向小舍和大舍。外沿羽化叠入 `picnic-grove`，横屏不需要拉伸主场景。 |
| 伙伴 | 奶兔、奶狗、奶蛙共用主游戏 6、5、8 级角色的透明图。单角色 24 × 24 网格，按头、躯干、耳、爪、尾与两侧腿部权重分离姿态。自主移动、触摸反应、进餐与走桥使用代码驱动骨骼。相册保留原构图。 |
| 八种动物 | 沿用 `barn-friends`、`hill-friends`、`bloom-friends`、`meadow-friends` 原图集，按步态裁脚部和身体，用现有吃食、开心姿态配合位移、转向和投影。蜂箱不移动。近看腿部可能隐约可见接片边缘。 |
| 小院 | 使用原 `milk-valley` 河岸，矮凳取本图石块裁片。点击区域分属桌布、花架、灯、盘、篮子与当前到场伙伴。菜单只在点击物件时展开。 |

## 复用和限制

角色与原图集的来源记录见 [1.1.18 登记](barn-art-1.1.18.md) 和历史版本。接地阴影、表情、波纹、轻量高亮与动效由程序绘制，未将界面烘焙到场景。新动画属于游戏自制反馈。使用农场设置中的「减少动效」可在当前会话减弱位移和跳跃。远景桌面与移动端纹理过滤仍需在微信环境复看。
