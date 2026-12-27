# 把截图或录屏交给雾喵

## 截屏按钮直接接入

从 v0.4.0 起，能拿到内存图片的工具可直接使用[截图接口和开关示例](screenshot-api.md)，无需监听文件夹。宿主可以提交 PNG、JPEG、BGRA 或 RGBA，也可以让 MIU 代截指定窗口。成功后返回原尺寸遮码 PNG，未识别或待复核时没有图片。请让原来的分享动作只消费成功结果。

## 自动处理

如果原工具能保存到指定目录，把同一个目录添加到 MIU 桌面版即可。原工具继续写自己的文件。MIU 等待文件大小和时间戳稳定，再向该目录的 `MIU/Auto` 或 `MIU/Review` 写副本。不要把这两个输出目录重新设为输入。接入方应分别处理未生成副本、需要复核和普通副本三种结果。不要把任意目录用作自动发布队列。

浏览器里可以直接调用 `dist/miu.js`。视频处理需要浏览器支持相应编解码器，并在允许使用 WebCodecs 的本地文件页或安全上下文中执行。

```js
const client = MIU.createClient();
try {
  const result = await MIU.automatic(file, client, {
    profile: 'auto', // auto | left | right | both
    mute: false,
    progress: fraction => console.log(Math.round(fraction * 100))
  });
  // The host decides where to save a new copy. Never replace the source.
  await saveCopy(result.blob, result.ext, result.review ? 'Review' : 'Auto');
} finally {
  client.close();
}
```

`file` 是浏览器的 File 对象，`saveCopy` 由宿主实现。处理多个文件时可以在循环外创建一个 client，顺序复用，最后关闭。未命中且未指定固定遮挡时会抛出 `NO_UID`。`result.review` 表示需要额外检查，不能用它证明内容没有隐私信息。自动处理与需传入复核标志的 CLI 是两个独立入口。

### OBS 固定遮挡

解压 `MIU-OBS.zip`，在 OBS 的游戏画面上方添加[浏览器源](https://obsproject.com/kb/browser-source)，选择本地文件。`MIU-Genshin.html` 遮右下角，`MIU-StarRail.html` 遮左下角，`MIU-Both.html` 遮两侧。将浏览器源宽高和位置设成与游戏源一致，并预览一段测试录制。它只绘制固定的黑框，直播时不会动态跟随。要处理会移动的编号，请把录制完成的文件交给桌面版。

| 已有能力 | 接入方式 | 宿主需要处理什么 |
| --- | --- | --- |
| 已有截图按钮或游戏窗口 | [C# / Python / JavaScript](screenshot-api.md) | 开关、窗口授权、失败时停止分享 |
| 只会保存图片或录屏 | 拖入 `MIU.html`，截图也能直接粘贴 | 无需修改 |
| 能启动外部程序 | `node src/open.mjs` | 在文件写完后传入路径 |
| 已有编辑画布 | `dist/miu.js` | 显示候选框、处理复核、生成新文件 |
| 需要离线批处理 | `node src/cli.mjs` | 保存 JSON、提供复核界面、传回源文件和已确认的框 |

## 1. 添加外部动作

使用 .NET 的工具可参考 [MiuAction.cs](../examples/MiuAction.cs)。把用户指定的 Node.js 绝对路径、解压后的接入包根目录和已保存文件列表传给 `MiuAction.Prepare`，再用 `Process.Start` 打开本机复核页面。请在界面保留取消和原有导出方式，不能把启动成功当作用户已完成遮码。

解压接入包，保留 `src` 和 `dist` 的相对位置。使用 Node.js 20 或更高版本。`open.mjs` 只用标准库，无需在接入包中安装 npm 依赖。

```sh
node src/open.mjs "screenshot.png"
node src/open.mjs "first.png" "second.jpg"
node src/open.mjs "recording.mp4"
```

把 `node` 的绝对路径配置为外部程序。参数依次为 `open.mjs` 的绝对路径、已保存的本地文件路径，每一项单独传递。例如 [ShareX 的外部动作](https://getsharex.com/actions) 可将参数配置为 `"D:\MIU\src\open.mjs" "$input"`。将路径换成本机安装位置。这个动作不会替换原文件。若原工具还配置了自动上传，请在原工具里关闭它，确保只分享复核后的副本。

单次最多 50 张静态图片，每张 32 MiB，总计 96 MiB。视频一次一段，最大 64 MiB。大于此限制的素材可直接拖进离线页面，视频上限 250 MiB。不要把录像设备、文件夹或还未写完的临时文件传给此入口。

启动器只从参数读取文件，在 `127.0.0.1` 随机端口提供带随机路径的一次性页面。文件数据随页面送入浏览器，首次有效请求完成或等待 90 秒后关闭。没有目录查询、上传和远程控制接口。请勿把一次性地址粘贴到聊天窗口。重新打开时需要再传入文件。

### C# 桌面工具

```cs
using System.Diagnostics;

static void ReviewInMiu(string nodePath, string miuOpenPath, string savedFile)
{
    var start = new ProcessStartInfo(nodePath) {
        UseShellExecute = false, CreateNoWindow = true
    };
    start.ArgumentList.Add(miuOpenPath);
    start.ArgumentList.Add(savedFile);
    Process.Start(start);
}
```

### Python 脚本

```py
from pathlib import Path
from subprocess import Popen

def review_in_miu(miu_root, saved_file):
    script = Path(miu_root).resolve() / "src" / "open.mjs"
    return Popen(["node", str(script), str(Path(saved_file).resolve())], shell=False)
```

## 2. 复用现有画布

本地加载 `dist/miu.js`，其全局对象为 `MIU`。如果宿主有内容安全策略，请为本地脚本、Blob Worker 和 WebAssembly 配置所需权限。所有坐标都以方向校正后的原图像素为准，原点在左上。不要传 CSS 缩放后的坐标。

```html
<script src="./dist/miu.js"></script>
<script>
  const scanner = MIU.createClient();
  async function findMasks(context) {
    const { width, height } = context.canvas;
    const image = context.getImageData(0, 0, width, height);
    const report = await scanner.scan(image, { scope: 'full' });
    return { image, report };
  }
  function exportReviewedCopy(image, boxes, approved) {
    if (!approved) throw new Error('REVIEW_REQUIRED');
    const result = MIU.redact(image, boxes);
    return new ImageData(result.data, result.width, result.height);
  }
</script>
```

- `scope` 取 `full` 或 `corner`。后者只检查最右边 45% 与底部 15% 的交集。首次识别加载本地模型，批量时复用扫描器，用完调用 `scanner.close()`。
- 默认保留输入数据。若不再需要原始像素，可传 `transfer: true` 把其缓冲区转给 Worker。转移后同一缓冲区上的原始视图不能继续使用。
- 返回 `version`、`width`、`height`、`scope`、`boxes`、`truncated` 和 `needsReview`，不含原始识别文字。框包含 `x, y, width, height, kind`。自动候选可能是 `uid`、`partial` 或 `number`。允许修改或自行添加框，最多 256 个。
- `MIU.redact` 返回独立的 RGBA 副本。输入为空、全在图外、无效尺寸会报错。不要在报错或取消后回退到发送原图。使用复核时对应的同一份像素。修改图片或框后清除确认状态。

### 为已有视频管线生成每帧坐标

```js
const first = { x: 60, y: 30, width: 220, height: 42 };
const track = MIU.place(first, 2, { ...first, x: 360 });
function drawReviewedMasks(ctx, seconds) {
  const {width, height} = ctx.canvas;
  const boxes = MIU.frameBoxes([track], seconds, width, height);
  ctx.save();
  ctx.resetTransform();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#000';
  for (const b of boxes) ctx.fillRect(b.x, b.y, b.width, b.height);
  ctx.restore();
}
```

在宿主取得每帧后，使用该帧的显示时间（秒）调用，再送入编码器。使用未裁剪、无滤镜的独立输出画布。默认向外扩展 3 像素。此接口用于已有时间轴和编码器的工具。需要自动跟随和完整导出界面时，使用文件入口。

## 3. CLI 批处理

CLI 使用源码包。解压后在项目根目录执行 `npm ci`，保留可选依赖 `@napi-rs/canvas`。不需要开启网页或本机服务。

```sh
node src/cli.mjs scan input.png > review.json
node src/cli.mjs apply input.png review.json new.png --reviewed
```

两步之间，宿主需要把 `review.json` 里的框画在原图上，让用户复核并调整。PowerShell 5 的重定向可能生成 UTF-16，建议使用 PowerShell 7 或以 UTF-8 保存 JSON。只扫右下角可给第一步加 `--corner`。

`scan` 会附带源文件的 SHA-256。`apply` 校验源字节、尺寸、框和显式复核标志。文件存在时返回 `EEXIST`，原文件变化时返回 `IMAGE_MISMATCH`。命令失败以非零状态退出，错误写到标准错误。请勿记录原图、识别内容或包含玩家信息的路径。CLI 当前仅处理静态图片。
