# 雾喵 MIU

**简体中文** · [English](README.en.md)

**My Invisible UID = Mask In-Game UID**

把常用截图和录屏目录添加到雾喵，新文件就会在本机自动遮码，原件保持不变。也可以直接打开单文件版，拖入图片或视频。

## 让 AI 帮你安装

需要目录监听时选带系统和架构的 ZIP。普通 `MIU.zip` 是网页版。

```text
请从 https://github.com/cangercat/MIU/releases/latest 选择匹配本机系统和芯片的 MIU 桌面自动遮码包，用同版 SHA256SUMS.txt 核验后安装到独立目录，保留原设置，验证能启动并告诉我打开方式。
```

**v0.4.2 · 加快首次截图遮码**　接入工具传入普通 PNG、BGRA 或 RGBA 时，桌面版在独立线程中完成识别与遮码，省去启动隐藏页面的等待。已有截图可直接传入 [Python 或 C# 客户端](https://github.com/cangercat/MIU/releases/latest/download/MIU-integrations.zip)。[适用范围](docs/screenshot-api.md#timeouts)

**截屏时就遮住 UID**　[下载截图页](https://github.com/cangercat/MIU/releases/latest/download/MIU-Capture.html)，用 Chrome 或 Edge 打开。先点「试用示例」，再选一个游戏窗口。每次截屏后检查预览，点「复制 PNG」即可粘贴到聊天里。用完请断开。

已有截图按钮的工具可以加一个「自动遮挡 UID」开关。直接传入图片或像素，或让 MIU 截取指定窗口，成功后取回内存中的 PNG。[接入示例 · C# / Python / JavaScript](docs/screenshot-api.md)

**[下载桌面版](#自动遮码--windows-和-macos)**　·　[下载 MIU.html](https://github.com/cangercat/MIU/releases/latest/download/MIU.html)　·　[备用 ZIP](https://github.com/cangercat/MIU/releases/latest/download/MIU.zip)　·　[查看发布说明](https://github.com/cangercat/MIU/releases/latest)　·　[接入文档](docs/integration.md)

**36 秒演示** · [中文字幕](docs/media/MIU-zh.srt)

选一次文件夹，截图和录屏就能自动遮 UID。从第 24 秒开始，看看飞猫下方和右下角的两处 UID 在切镜后的变化。

https://github.com/user-attachments/assets/0cfb6ea9-6bb9-43d4-884a-9f0b6161778c

## 自动遮码 · Windows 和 macOS

| 桌面版 | 下载 |
| --- | --- |
| Windows · Intel / AMD | [MIU-Windows-x64.zip](https://github.com/cangercat/MIU/releases/latest/download/MIU-Windows-x64.zip) |
| Windows · ARM64 | [MIU-Windows-arm64.zip](https://github.com/cangercat/MIU/releases/latest/download/MIU-Windows-arm64.zip) |
| Mac · Apple 芯片 | [MIU-macOS-arm64.zip](https://github.com/cangercat/MIU/releases/latest/download/MIU-macOS-arm64.zip) |
| Mac · Intel | [MIU-macOS-x64.zip](https://github.com/cangercat/MIU/releases/latest/download/MIU-macOS-x64.zip) |

需要直播时固定遮住角落，可单独下载 [OBS 本地遮挡层](https://github.com/cangercat/MIU/releases/latest/download/MIU-OBS.zip)。未安装或无法打开桌面版时，也可以使用上方的单文件版。

使用 v0.2.0 的 Mac 用户请退出旧版，换成 v0.2.1 或更高版本的 `MIU.app`，再确认「登录后自动启动」是否开启。v0.2.0 的 Mac 包可能无法保存这个选项。

桌面版解压后打开 `MIU.exe` 或 `MIU.app`，选择「添加文件夹」，指定游戏截图或录屏保存的位置。可以添加多个目录。想在下次登录时继续处理，勾选「登录后自动启动」。关闭窗口会保留托盘或菜单栏图标，从图标菜单退出才会停止监听。

- 只处理添加目录后新建或修改的文件。不会递归处理子目录。文件写入稳定后逐个处理，结果保存在各自目录下的 `MIU/Auto`。启动时会检查错过的新文件。
- 遇到跟踪中断、疑似长数字等情况，副本放入 `MIU/Review`。可以选择所有副本都待复核。没有找到可遮挡的区域时不生成副本，处理记录会显示原因。需要时打开「手动编辑」补遮。
- 默认检查两侧角落与画面内的文字候选。若界面固定，可以额外始终遮住右下角、左下角或两侧。固定区域即使没有数字也会变黑。
- 剪贴板图片监听默认关闭。启用后会把遮码副本放进第一个目录，剪贴板里仍是原图。打开「预览并复制最近遮码图」，检查后点「确认并复制」才会替换剪贴板。这个入口只提供最近成功处理的 `Auto` 静图，待复核的图片请在编辑器里检查。
- 不会上传文件，也不会自动替你分享。请检查将要发布的副本，并关闭截图软件针对原件的自动上传。开场、新菜单、短暂出现的编号、切镜、低对比度和快速变焦尤其容易漏遮。音轨默认保留，可选择静音。

**单文件版**　下载新版 `MIU.html`，打开后勾选「自动遮码并下载副本」。浏览器允许保存本地偏好时会记住选择。拖入文件后自动下载，多张图片会打包为 ZIP，清单按导入顺序标出未导出的项目。此方式需要提供文件，后台监听由桌面版提供。

[实图与自动处理测试](docs/automatic.md) · [接入已有工具及 OBS](docs/integration.md)

## 核对截图与存档备份

1. 先关闭游戏，等备份完成。打开桌面版的核对面板，或用 Chrome / Edge 打开[独立核对页](https://github.com/cangercat/MIU/releases/latest/download/MIU-Check.html)。
2. 分别选择原件和备份文件夹。确认它们是两个不同的目录，再点「开始核对」。
3. 检查结果中的「未找到副本」「内容不同」和「未能核对」。文件被改名或移动、但字节一致时单列为「其他路径匹配」。存档路径变了，游戏可能找不到它。

4. 如果需要补备份，勾选缺失或内容不同的原件，确认后点「导出增量备份 ZIP」。每批最多 512 个文件、总计 128 MiB。导出前会重新核对内容。**ZIP 未加密，可能含未遮码原图和私人存档**，请保存到这两个目录之外。

核对时按需读取子文件夹，用 SHA-256 比较内容，不改动两边的文件、不上传，也不添加监听。空文件、单个超过 128 MiB 的文件或读取失败的文件会标为未能核对。遮码副本与原图内容不同。核对结果不能证明文件位于独立磁盘、排除硬链接或保证存档能载入，请保留原件。

## 手动复核模式

![在雾喵中复核视频里的固定和移动遮挡框](docs/video.png)

Windows 和 macOS 使用同一个 `MIU.html`。把文件保存到电脑，用新版 Chrome 打开即可。Windows 也可尝试 Edge。无需安装运行库，无需账户，也无需为识别再下载模型。点「试用示例」可先体验截图流程。

源码用户需要先安装 Node.js 20 或更高版本，再运行下方构建命令。安装依赖时需要联网。

```sh
npm ci
npm run build
```

构建产物在 `dist/`。视频依赖浏览器的 WebCodecs 和电脑可用的编解码器。macOS 的 Apple 芯片和 Intel 测试可在 [GitHub Actions](https://github.com/cangercat/MIU/actions/workflows/macos-check.yml) 查看。正式版 Safari、访达和系统剪贴板需在 Mac 桌面单独验证。

## 截图

1. 拖入图片，或按 Windows 的 `Ctrl + V`、Mac 的 `⌘ + V` 粘贴。
2. 默认检查右下角和全图。大量同布局截图可在导入前勾选「图片快速模式」，只查右下角。菜单、好友列表和其他角落需要自己检查。
3. 在画面上拖动补遮，拉动框的四角调整大小。按住空格可临时查看原图。选中框后可用方向键微调，按 `Delete` 删除。
4. 每张复核后复制或另存 PNG，全部复核后可导出 ZIP。任何遮挡改动都会清除该项的确认状态。

支持静态 PNG、JPEG、WebP、24/32 位未压缩 BMP、AVIF 和 JXL。每批最多 50 张，共 320 MiB。单张最多 32 MiB、2400 万像素、单边 10000 像素。输出为原尺寸 8 位 PNG，实色黑框会直接写入像素，不保留 HDR。动态 WebP 和 APNG 会被拒绝。

## 视频

用 [5 秒合成原片](https://github.com/cangercat/MIU/releases/latest/download/MIU-demo.mp4) 试试自动跟随，在第 2.5 秒处修正切镜后的框，再对照[导出示例](https://github.com/cangercat/MIU/releases/latest/download/MIU-demo-redacted.mp4)。Mac 用户还可以下载 [Mac 离线测试包](https://github.com/cangercat/MIU/releases/latest/download/MIU-Mac-check.zip)，解压后打开 `Start.html` 检查自己导出的示例。

一次打开一段 MP4、M4V、MOV 或 WebM，最长 5 分钟，最大 250 MiB，单边最多 4096 像素，总像素最多 900 万。容器能打开也可能因编码不支持而无法导出。

- **固定 UID**　导入时检查首帧右下角。手动画框或点「识别此帧」补充其他位置。新增框默认覆盖整段视频。
- **移动 UID**　在清楚可见的画面上紧贴文字框选，点击「自动跟随」。它从当前时间开始，保留前面的关键帧。可在任意时刻移动或缩放框来修正轨迹。
- **转场**　默认在关键帧之间直线移动。切镜头时，在新画面上调整框并选择「瞬移」，让它保持旧位置直到切换。跟丢时会保留最后位置，点击「定位到跟丢处」调整后再跟随。两侧箭头可跳到相邻关键帧。
- **发布前**　播放检查整段，尤其是快速运动、变焦、遮挡、弹窗和切镜处。确认后导出新的 MP4 或 WebM。预览静音，默认保留主音轨。如有语音隐私请勾选「导出静音视频」。字幕、额外轨道和 HDR 不保证保留。

**自动识别可能漏检或误检。** 手动模式在导入时只检查首帧右下角。自动模式对首帧、切镜、局部突变和定期抽样的画面重新检查，再按帧跟随已发现的目标。检测并非每帧全文识别，不能保证识别所有 UID。字幕、语音、聊天、昵称、二维码等请另行检查。关闭页面会丢弃编辑记录。

## 接入其他工具

优先使用[内存截图接口](docs/screenshot-api.md)。工具自己截图时，玩家无需逐张选择文件。由 MIU 代截时需确认目标窗口。未命中或需要复核时接口不返回图片，宿主应暂停分享。拼图、多处 UID 和偏移的界面仍可能漏遮，发布前请检查结果。

可以在现有工具中添加一个「用 MIU 打开」动作，把本地截图或录屏交给 MIU。已有 Web 或桌面编辑器也可以单独使用坐标识别、关键帧插值、像素遮挡，或通过命令行读写 JSON。无需嵌入整套界面。

- [下载接入包](https://github.com/cangercat/MIU/releases/latest/download/MIU-integrations.zip)　·　[接入指南和调用示例](docs/integration.md)
- [GitHub 项目清单、筛选条件和逐项测试记录](docs/compatibility.md)
- [测试方法、性能数据和适用范围](docs/verification.md)

## 开发与许可

开发桌面版请使用 Node.js 22 和当前系统对应的架构。运行 `npm ci --include=optional`、`node node_modules/electron/install.js` 后可用 `npm run desktop` 启动。`npm run desktop:package` 为本机生成压缩包，`node scripts/overlays.mjs` 生成 OBS 固定遮挡层。Mac 产物使用本地签名，未进行 Apple 公证。Windows 产物未用商业证书签名。

```sh
npm test
npm run test:ocr
npm run test:ui
npm run test:video
npm run test:desktop
npm run test:backup
npm run test:api
node tests/capture-ui.mjs
node tests/preview-browser.mjs
npm run package
```

浏览器测试使用本地 Chrome，可通过 `CHROME_BIN` 指定位置。视频测试还需要 `ffmpeg` 和 `ffprobe`，桌面截图接口测试使用 Python 3.9 或更高版本。`npm run release:build` 在本机重新生成演示片、测试包和校验文件，不会推送代码或创建发布。详情见[测试说明](docs/verification.md)。

可查看 [Windows 两种架构](https://github.com/cangercat/MIU/actions/workflows/windows-check.yml) 和 [macOS 两种架构](https://github.com/cangercat/MIU/actions/workflows/macos-check.yml) 的构建和成品回归。接入 .NET 应用可参考 [C# 示例](examples/MiuAction.cs)。

MIU 自有代码使用 [MIT 许可](LICENSE)。第三方组件保留各自许可，构建后见 `dist/THIRD-PARTY.txt`，单文件内也可在「使用说明」查看。重分发时请保留相应声明。
