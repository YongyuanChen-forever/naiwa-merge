# 合成奶家军 1.1.8

本仓库根目录是 1.1.8 微信上传包对应的 Cocos Creator 3.8.8 工程。原版微信构建脚本会校验工程目录名。**请将仓库克隆到名为 naiwa-1.1.8 的文件夹**，否则构建末尾的启动校验会失败。

~~~powershell
git clone https://github.com/YongyuanChen-forever/naiwa-merge.git naiwa-1.1.8
Set-Location -LiteralPath .\naiwa-1.1.8
~~~

在 Windows 工程根目录运行以下命令。

~~~powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tools\Build-NaiwaGame.ps1 -Target wechatgame -OutputName wechatgame-naiwa-1-1-8
~~~

可用 -CreatorPath 指定本机 Creator 可执行文件。构建成功后，微信开发者工具导入 build/wechatgame-naiwa-1-1-8。客户端版本取自 assets/scripts/physics-v2/NaiwaRelease.ts，package.json 的历史工程字段沿用打包时的原值。

## 代码和验证

- 日常修改以 assets 和 tools 为准。settings 是构建所需的项目设置。
- development/naiwa-1.1.8 保存当次源码清单的开发原件，内含尚未开启的农场服务、测试及旧的分阶段打包辅助脚本。旧 stage 和截图脚本依赖历次预览目录，不作为本仓库构建入口。其余 development 子目录仅提供旧存档测试夹具。
- Node 24 下执行 node tools/test-source.cjs 可验证当次开发源码。台球控制测试可用环境变量 TYPESCRIPT_MODULE 指向已安装的 TypeScript。测试使用临时数据，联机测试使用本地回环。
- 版本清单位于 version-1.1.8.json，仅含相对路径与 SHA-256。未包含本机缓存、登录凭据、上传二维码、玩家存档及已编译包。
