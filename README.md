# 雾喵 MIU

**My Invisible UID = Mask In-Game UID**

分享游戏截图或录屏前，在本机遮住 UID。可以批量处理图片，也可以让遮挡框跟随视频里的文字。预览、识别和导出都在本机完成。

**[下载 MIU.html](https://github.com/cangercat/MIU/releases/latest/download/MIU.html)**　·　[备用 ZIP](https://github.com/cangercat/MIU/releases/latest/download/MIU.zip)　·　[查看发布说明](https://github.com/cangercat/MIU/releases/latest)　·　[接入文档](docs/integration.md)

![在雾喵中复核视频里的固定和移动遮挡框](docs/video.png)

## 打开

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

**自动识别可能漏检或误检。** MIU 不会持续搜索后来出现的所有 UID，也不会检查语音。字幕、聊天、昵称、二维码和其他隐私信息请手动复核。请保留原文件，分享前打开副本再检查一遍。关闭页面会丢弃编辑记录。

## 接入其他工具

可以在现有工具中添加一个「用 MIU 打开」动作，把本地截图或录屏交给 MIU。已有 Web 或桌面编辑器也可以单独使用坐标识别、关键帧插值、像素遮挡，或通过命令行读写 JSON。无需嵌入整套界面。

- [下载接入包](https://github.com/cangercat/MIU/releases/latest/download/MIU-integrations.zip)　·　[接入指南和调用示例](docs/integration.md)
- [GitHub 项目清单、筛选条件和逐项测试记录](docs/compatibility.md)
- [测试方法、性能数据和适用范围](docs/verification.md)

## 开发与许可

```sh
npm test
npm run test:ocr
npm run test:ui
npm run test:video
npm run package
```

浏览器测试使用本地 Chrome，可通过 `CHROME_BIN` 指定位置。视频测试还需要 `ffmpeg` 和 `ffprobe`。`npm run release:build` 在本机重新生成演示片、测试包和校验文件，不会推送代码或创建发布。详情见[测试说明](docs/verification.md)。

MIU 自有代码使用 [MIT 许可](LICENSE)。第三方组件保留各自许可，构建后见 `dist/THIRD-PARTY.txt`，单文件内也可在「使用说明」查看。重分发时请保留相应声明。
