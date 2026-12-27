# 1.1.18 微信分享与隔离诊断

## 可以确认的故障

对照 d489ec4 的 `NaiwaShare.ts`、内置 `src/share.js` 与启动脚本，在本地替换微信方法并重复注册。旧版鸿蒙分支重写参数时丢失菜单失败回调，通用层又在监听安装前设置了 `initialized`。这使首次失败失去恢复机会。其他平台还会因探测返回假值而跳过实际可用的方法。以下数字是接口替身的调用结果，不能确定玩家设备触发了哪个条件。

| 输入 | 1.1.17 | 1.1.18 |
| --- | --- | --- |
| 鸿蒙正常 | 菜单请求 1 次，监听 1 个 | 同左 |
| 鸿蒙首次 fail 或抛错 | 请求 1 次，未回退 | 第 2 次简化请求成功 |
| 鸿蒙持续失败 | 请求 1 次 | 最多 4 次，之后停止 |
| 好友监听首次抛错 | 存活 0 个 | 重进前台后存活 1 个 |
| 非鸿蒙环境方法存在，探测为假 | 菜单和监听均 0 | 菜单请求 1 次，监听 1 个 |

各组均未主动调用转发。启动组件在 `start()` 只建一个全局实例，地图切换沿用它，实际进入后台再返回时才重新检查，销毁时移除原监听。未发现业务模块隐藏菜单或切地图时提前注销。构建脚本会将 `tools/naiwa-share-cover.png` 原样复制至主包根目录，与 `game.js` 同层。文末的成品测试检查入口与脚本、禁用菜单调用、封面路径和字节。

## 平台行为和卡片

2026-12-27 核对微信小游戏官方文档。

- [wx.onShareAppMessage](https://developers.weixin.qq.com/minigame/dev/api/share/wx.onShareAppMessage.html) 和 [wx.showShareMenu](https://developers.weixin.qq.com/minigame/dev/api/share/wx.showShareMenu.html) 均标注鸿蒙支持。好友转发优先使用实际方法。每种监听独立安装，成功后不重复，失败最多再试一次。默认请求 `withShareTicket: false`，省略 `menus` 使用好友菜单。
- [wx.onShareTimeline](https://developers.weixin.qq.com/minigame/dev/api/share/wx.onShareTimeline.html) 的说明及菜单参数仍有 Android Beta 限定。仅在 Android 具备方法、探测未明确否决且监听就绪时追加朋友圈。菜单调用失败或同步异常，立即省去可选参数重试一次。若两次均失败，或请求至少 5 秒仍无回调，下次回前台最多再执行一轮。没有轮询，迟到和重复回调均忽略。
- 菜单同步返回「合成奶家军｜一起合奶蛙，来农场做客！」、500×400 包内封面及 `mgk_ns=naiwa-v35&mgk_v=1`。朋友圈预览也指定静态图。接收端正常进入游戏，没有分享自动跳转、同步存档或奖励。仅隔离诊断查看冷启动和热进入参数是否匹配，面板仅显示是或否。
- 经典合成结算保留 [wx.shareAppMessage](https://developers.weixin.qq.com/minigame/dev/api/share/wx.shareAppMessage.html)，由玩家点分享后才使用本局捧腹及得分。卡片不传设备、存档或用户标识。发起、调出选择界面、送达为三个不同阶段。取消不发奖、不扣费，代码不根据重返前台判断是否发送。

## 诊断与设备复核

只有专门生成的 `naiwa-lab-testonly-1.1.18` 在地图及农场有橙色「测试档 · 调试」。普通体验版和正式构建 `naiwa-ocean-1.1.18` 都使用正常存档。请勿在这些包上做坏档、改时钟或清档试验。

隔离版全应用存储使用 `naiwa.lab.118:`，其他玩法加 `app:`。农场活动记录和手动备份分别放在 `active` 与 `backup`，各自包含测试时钟、迁移前及损坏时的原始备份。切预设会替换活动记录，不读写 1.1.17 隔离键或正式键。「旧山羊在产」验证没有旧牧舍字段的高阶动物，「新品刚解锁」查看升级前，「全解锁」查看三级牧舍和末项物种。

1. 点橙色入口 → 诊断，查看系统、包环境、微信及基础库版本、方法可用性、监听、设置请求、菜单触发数、最近一条错误分类和数值码。「刷新诊断」手动输出脱敏摘要。「已确认」只代表设置菜单的成功回调。Web 截图中的 `ohos-web-mock` 与错误 -42 为注入测试值。
2. 在鸿蒙平板、鸿蒙手机、Android 和 iOS 分开核对地图、合成中、结算、农场、牧舍、碰碰池、弹弓、连线和台球。依次记录微信「…」里发送给朋友是否可见、能否点击、是否出现原生联系人选择、取消返回后能否继续操作。返回诊断检查触发数及重复进出后监听数量。另测结算按钮标题是否含真实成绩。
3. 实际发送只用明确授权的测试账号，核对对端卡片封面和标题，分别测试游戏未启动和已在后台时打开，确认无额外投放、奖励、扣费或档案覆盖。当前没有执行真机发送。若有机型失败，保留上述分步结果及脱敏错误，核对相同 AppID 和包版本的后台反馈或限制通知、接收账号的体验资格、同微信版本对比，未取得证据前不判断为账号受限。

## 复验命令

在主仓根目录用 PowerShell 运行。每次新建输出名，避免覆盖历史测试包。隔离脚本只向临时副本注入调试中心。

```powershell
$tag = Get-Date -Format yyyyMMddHHmmss
& ./tools/Build-NaiwaGame.ps1 -Target wechatgame -OutputName "wechat118-$tag"
$lab = node tools/farm-lab/stage.cjs --enable-farm-lab
& "$lab/tools/Build-NaiwaGame.ps1" -Target wechatgame -OutputName "lab118-$tag"
$releaseWx = "build/wechat118-$tag"
$labWx = "$lab/build/lab118-$tag"
node tools/farm-lab/check-build.cjs release $releaseWx
node tools/farm-lab/check-build.cjs lab $labWx
$env:NAIWA_SHARE_BUILDS = "$releaseWx;$labWx"
node --test tools/test-naiwa-share.cjs tools/farm-lab/test.cjs
Remove-Item Env:NAIWA_SHARE_BUILDS
```

在两份工程各自改用 `-Target web-mobile` 和独立名称导出 Web。按项目触摸脚本配置 `V2_PLAYWRIGHT`、`V2_CHROME`，可设置 `FARM_SHOTS` 保存截图。下面两个参数分别指向对应 Web 的 `index.html` 所在目录。

```powershell
node tools/farm-lab/touch.cjs $releaseWeb --release-share
node tools/farm-lab/touch.cjs $labWeb
```

本轮 Node 的分享 9 项、隔离 9 项通过。首轮 Cocos Web 正常包在 390×844 和 430×932 使用触摸事件验证场景切换及模拟回调，隔离包另测 320×568、768×1024、1024×768。检查了跨场景保持一个监听、菜单首次失败后的回退、结算分享与全局标题分离、写入失败重试、测试备份还原、重启及正式键访问隔离。Web 使用浏览器独立上下文、合成夹具和替代方法。微信开发者工具原生菜单、鸿蒙等真机、真实联系人选择和接收端仍待实测。
