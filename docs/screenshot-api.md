# 把遮码接到现有截图按钮

[English](#english) · [体验截图页](https://github.com/cangercat/MIU/releases/latest/download/MIU-Capture.html) · [下载接入包](https://github.com/cangercat/MIU/releases/latest/download/MIU-integrations.zip)

从 MIU v0.4.0 开始，接入方可以把「自动遮挡 UID」放在原有截图或分享按钮旁边。已有截图函数时，保留它，用返回的图片调用 `mask`。需要代截时，用 `capture` 选定单个窗口。两条路径都在本机内存中返回 PNG。无需新建截图目录或启动网络服务。

| 你的工具 | 使用方式 | 返回值 |
| --- | --- | --- |
| .NET 8+ 桌面应用 | [C# 接入示例](../examples/MiuClient.md) · [单文件客户端](../examples/MiuClient.cs) | `Task<byte[]>` |
| Python 3.9+ | [标准库客户端](../examples/miu_client.py) | `bytes` |
| 浏览器或支持 Web Worker 的桌面 WebView | 本地加载接入包中的 `dist/miu.js` | `result.blob` 和遮挡框坐标 |

1. 玩家勾选开关时创建一个客户端，在后台预热一次，再开启截图按钮。复用连接，按顺序提交截图。界面线程不应等候同步调用。
2. 宿主自己截屏时不需要额外选窗口。若由 MIU 代截，桌面端传入**唯一且完全匹配**的窗口标题。首次或切换窗口需确认，授权仅在这次连接内有效。浏览器从用户点击事件调用 `MIU.selectWindow()`。macOS 可能还需允许屏幕录制。权限受限、窗口最小化、全屏独占或游戏拒绝捕获时请暂停。
3. 只把新返回的 PNG 交给宿主的预览、复制或分享流程。先清除旧图。取消勾选、更换窗口或离开页面时取消请求，丢弃过期结果，关闭连接。不要自动发送原图或上一次的结果。
4. `NO_UID` 或 `REVIEW_REQUIRED` 表示需要人工检查。异常、超时、歧义和拒绝授权也不返回图像。遮码成功仅说明写入了遮挡框。多处编号、拼图、偏移 HUD 和低对比度内容仍需核对。身份信息、聊天和二维码需另外检查。

## English

Add **Mask UID automatically** beside the existing capture or share button. If the host already captures a frame, pass it to `mask`. Use `capture` to request one window from MIU. Both return a PNG in memory, with no screenshot folder, clipboard access or local web server required. The [standalone capture page](https://github.com/cangercat/MIU/releases/latest/download/MIU-Capture.html) lets a player try the flow first.

Use the [integration kit](https://github.com/cangercat/MIU/releases/latest/download/MIU-integrations.zip) and the matching [desktop release](https://github.com/cangercat/MIU/releases/latest) for [C# on .NET 8+](../examples/MiuClient.md#english) and [Python 3.9+](../examples/miu_client.py). A browser with Web Workers only needs `dist/miu.js`.

- Create one client per enabled session. Warm it up off the UI thread, wait for readiness and process requests sequentially. Keep input buffers valid until each call completes.
- A host-provided frame requires no window picker. For desktop capture, give MIU the exact, unique window title. Allow the first capture and any change of window for that connection. A browser needs a user gesture. macOS may also ask for screen recording permission. Minimized, protected or exclusive fullscreen windows may be unavailable.
- Clear any old preview first. Forward only the new masked result. Cancel pending work and discard late replies on disable, window change or close. Never send the original or a previous image when a request fails.
- Handle `NO_UID` and `REVIEW_REQUIRED` by pausing for review. Timeouts, denial, ambiguous windows and errors also return no image. A successful mask can still miss IDs in collages, shifted HUDs, menus and low-contrast scenes. Check the result and other sensitive content before sharing.

## Python

```python
from miu_client import Miu, MiuError

# Windows: absolute path to MIU.exe
# macOS: absolute path to MIU.app/Contents/MacOS/MIU
with Miu(trusted_miu_path) as miu:
    miu.prepare()
    for request in enabled_session:
        clear_preview()
        try:
            if request.has_frame:
                masked = miu.mask(request.png)
            else:
                masked = miu.capture(request.exact_window_title)
        except (MiuError, OSError) as error:
            show_error(str(error))
            continue
        if request.is_current():
            preview_png(masked)
```

已有 BGRA 缓冲区也可直接传入。For an existing BGRA frame, use `miu.mask(pixels, format="bgra", width=w, height=h)`. Use a trusted absolute executable path configured locally.

## JavaScript

```js
// Load the local miu.js first. The host provides clearPreview,
// showPreview, showError and the frame source.
let current = null;

function disableMasking() {
  const old = current;
  current = null;
  old?.stop.abort();
  old?.source?.close();
  old?.api.close();
  clearPreview();
}

async function enableMasking() {
  disableMasking();
  const s = {api: MIU.createScreenshotClient(), stop: new AbortController()};
  current = s;
  try {
    await s.api.prepare();
    if (s === current) s.ready = true;
  } catch (error) {
    if (s === current) {
      disableMasking();
      showError(error.message);
    }
  }
}

async function takeScreenshot(getFrame) {
  const s = current;
  if (!s?.ready || s.busy) return;
  s.busy = true;
  clearPreview();
  try {
    const result = await s.api.capture(getFrame, {signal: s.stop.signal});
    if (s === current) showPreview(result.blob);
  } catch (error) {
    if (s === current) showError(error.message);
  } finally {
    s.busy = false;
  }
}

// Existing screenshot function, called when the user takes a shot.
// await takeScreenshot(() => host.capturePng());
// With an existing buffer the equivalent API is await s.api.mask(frame).
```

浏览器代截时，点击选窗按钮调用下方函数。换窗口时先关闭旧会话并重新预热。For window capture, call this function from the picker button. Start a fresh session before changing windows.

```js
async function chooseWindow() {
  const s = current;
  if (!s?.ready || s.busy || s.source) return;
  s.busy = true;
  clearPreview();
  try {
    const source = await MIU.selectWindow();
    if (current !== s) return source.close();
    s.source = source;
    source.onEnd(() => { if (current === s) disableMasking(); });
  } catch (error) {
    if (s === current) showError(error.message);
  } finally {
    s.busy = false;
  }
}
// On the capture button: if (current?.source) await takeScreenshot(current.source);
```

## 输入与输出 · Inputs and outputs

| 字段 / Field | 约定 / Contract |
| --- | --- |
| `format` | `encoded` by default. Static PNG, JPEG, WebP, BMP, AVIF or JXL up to 32 MiB. For `rgba` / `bgra` use straight alpha, top to bottom, exactly `4 * width` bytes per row. |
| `width`, `height` | Raw frames only. Maximum 10,000 pixels per side, 24 megapixels total. For JS use `{width, height, data, format}` with a `Uint8Array` or `Uint8ClampedArray`. JS also accepts a Blob, ArrayBuffer, canvas or video frame source. |
| `mode` | `auto` scans and requires a qualifying hit. `fixed` skips detection and requires a known nonempty area or corner. |
| `profile` | `auto`, `left`, `right` or `both`. Extra bottom corner masks in auto mode do not override a failed scan. |
| `areas` | Array of `{x,y,width,height}` in original display pixels, top-left origin. Only in-bounds integer rectangles. Maximum 256 masks total. |
| `masked` | Original frame dimensions, opaque black mask pixels, 8-bit `image/png`. JavaScript returns `version, status, type, width, height, mode, boxes, masks, blob`. Native binary data is returned separately. |

`fixed` 仅适用于宿主能确定坐标的固定界面。它不会检查 UID 是否真的在框内。画面位置可变时请保留默认自动模式。This API handles individual screenshots. For recordings use [the existing video flow](integration.md).

<a id="timeouts"></a>
## 冷启动与超时 · Startup and timeouts

v0.4.2 的 `prepare` 在独立线程实际加载文字识别器并完成一次扫描。`mask` 可直接处理 RGBA、BGRA 与常用的 8 位非交错 RGB/RGBA PNG。固定区域模式无需加载识别器。带方向、色彩配置等特殊信息的 PNG、其他图片格式和需要授权的窗口截取仍使用原有页面。预热不代表已获得截屏权限。文件夹监听、视频和网页版保留各自的处理流程。本次未延长超时。

In v0.4.2, `prepare` loads the OCR engine and completes a scan on a dedicated thread. `mask` uses that thread for RGBA, BGRA and common non-interlaced 8-bit RGB/RGBA PNGs. Fixed areas skip OCR. Other image formats, PNGs with special metadata such as orientation or colour profiles, and window capture still use the existing renderer. Preheating does not grant capture permission. The folder watcher, video pipeline, web app and timeout settings are unchanged.

v0.4.1 起，可以直接发送第一张图，也可以在工具启动时先调用 `prepare`。固定区域遮码无需加载识别模型。复用同一进程可以省去重复启动的开销。

| 阶段 / Stage | 默认上限 / Limit | 超时结果 / Error |
| --- | ---: | --- |
| 桌面处理页面启动 / Load the hidden processor | 300 s | `STARTUP_TIMEOUT` |
| 页面就绪后处理单个请求 / Process one request once ready | 70 s | `PROCESSING_TIMEOUT` |
| 其中一次识别 / One scan within that request | 60 s | `SCAN_TIMEOUT` |

请同步更新 Python 和 C# 客户端。首次请求或空闲至少 75 秒后默认最多等 420 秒，连续请求仍为 90 秒。调用方指定的更短时限仍有效。超时不会返回图片，工具应提示用户并停止分享，不能用原图代替。

The first call can be `prepare` or a screenshot. Fixed areas skip OCR. Reuse one process across requests. Update both the desktop app and your Python or C# client. The client allows up to 420 seconds for the first call or after at least 75 seconds idle, and 90 seconds for consecutive calls. Explicit shorter deadlines still apply. A timeout returns no image. Stop sharing and tell the user. Never fall back to the original frame.

## 本地协议 · Local protocol v1

在 Windows 或 macOS 直接启动受信任的 MIU 可执行文件，传入参数 `--miu-stdio`。只使用该子进程的标准输入输出，串行读写二进制数据。不要用 shell 拼接窗口名。客户端关闭标准输入后子进程退出。

Launch the trusted MIU executable directly with `--miu-stdio`. Use private binary stdin and stdout. Read the greeting `MIU1\n` once. Windows may prepend a single CRLF. For each request and response, read a 4-byte unsigned big-endian JSON byte count, UTF-8 JSON and then exactly `length` payload bytes. Requests allow 16 KiB headers, responses 64 KiB. Send one request at a time. Close stdin to end the connection.

```json
{"v":1,"id":1,"op":"prepare","length":0}
```

```json
{"v":1,"id":2,"op":"mask","length":8,"format":"rgba","width":2,"height":1,"mode":"fixed","areas":[{"x":0,"y":0,"width":1,"height":1}]}
```

```json
{"v":1,"id":3,"op":"capture","length":0,"title":"Example Game"}
```

Use a positive safe integer for `id`. The second example takes eight RGBA bytes immediately after its header. Check `v` and `id` before using a response. Accept an image only for `status: "masked"`, `type: "image/png"`, a positive mask count and valid PNG data matching the reported dimensions. The PNG payload limit is 100 MiB. Status `ready`, `review` and `error` have zero payload. Treat a malformed envelope, unexpected EOF or timeout as a failed request and close the child. Do not log image bytes or window titles.
