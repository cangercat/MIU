# MIU · 在 C# 截图工具里开启「遮挡 UID」

[English](#english) · [MiuClient.cs](MiuClient.cs)

将 `MiuClient.cs` 加入 .NET 8 或更高版本的桌面项目。无需额外 NuGet 包。让用户从本机选择可信的 MIU 程序，Windows 选择 `MIU.exe`，macOS 选择应用包内的 `Contents/MacOS/MIU`。请使用实际可执行文件的绝对路径。不要从截图、窗口标题或远程消息中读取程序路径。

## 接入已有截图按钮

推荐把开关放在「分享」或「截图」选项里。勾选时建一个客户端并预热，之后把原有截图函数返回的内存传给 `MaskAsync`。只有调用成功后才把收到的 PNG 交给原来的复制、编码或发送函数。MIU 不会写入剪贴板，也无需把截图暂存到目录。

```csharp
using Miu.Integration;

// One connection for the lifetime of the checked option.
await using var miu = new MiuClient(trustedMiuPath);
await miu.WarmUpAsync(sessionToken);

// Call for each screenshot while the option is enabled.
async Task OnScreenshotAsync(ReadOnlyMemory<byte> png, CancellationToken requestToken)
{
    using var cancel = CancellationTokenSource.CreateLinkedTokenSource(
        sessionToken, requestToken);
    try
    {
        byte[] masked = await miu.MaskAsync(png, cancellationToken: cancel.Token);
        cancel.Token.ThrowIfCancellationRequested();
        if (!IsMaskingEnabled()) return;
        await SharePngAsync(masked, cancel.Token);
    }
    catch (OperationCanceledException) { }
    catch (MiuException e)
    {
        ShowNotice(e.RequiresReview ? "需要复核，已停止分享" : $"分享已停止 · {e.Code}");
    }
}
```

`sessionToken` 属于本次开启开关的会话。取消勾选、切换目标或离开页面时，取消该令牌，再调用 `DisposeAsync` 释放连接。再开启时创建新会话，旧结果不能进入新会话。`requestToken` 属于本次请求。若新截图取代了上一张，请取消旧请求并等待它结束。`IsMaskingEnabled`、`SharePngAsync` 和 `ShowNotice` 由宿主实现。预热失败或 MIU 不可用时保持分享停用，允许玩家重试。不要在异常分支发送原图。

## 已有像素缓存

```csharp
byte[] png = await miu.MaskAsync(bgra, width, height, MiuPixelFormat.Bgra,
    new MiuOptions(Profile: "right"), cancellationToken);
```

原始像素按从上到下的行排列，每像素四个字节、非预乘 Alpha。`Bgra` 和 `Rgba` 对应两种通道顺序。每行必须是 `4 * width` 字节，去除行尾填充。直到任务完成前，保持输入内存有效且内容不变。返回值总是可独立使用的新 PNG 字节数组。

## 由 MIU 截指定窗口

```csharp
byte[] png = await miu.CaptureAsync(exactWindowTitle, cancellationToken: cancellationToken);
```

只接受完整且唯一的标题。MIU 在本次连接第一次使用该窗口或切换目标时向玩家确认，系统也可能要求授予录屏权限。重名、拒绝、目标消失或超时都会停止本次分享。连接重建后需要再次确认。现有工具已经拿到画面时，直接使用 `MaskAsync` 即可。

## 结果与限制

- `PrepareAsync` 与 `WarmUpAsync` 等价，只做预热。每个客户端同时处理一份请求。重叠调用返回 `BUSY`，不会排队发送过时截图。
- 默认 `auto` 使用识别结果。`Profile` 可设为 `auto`、`left`、`right`、`both`。额外角落遮罩无法把未识别的结果转成成功。`NO_UID` 和 `REVIEW_REQUIRED` 都会抛出 `MiuException` 并设置 `RequiresReview`。只在布局已验证时使用 `new MiuOptions("fixed", Areas: new[] { new MiuArea(x, y, width, height) })`，此模式只涂指定区域，跳过自动识别。
- 首次请求或空闲至少 75 秒后的首次请求默认最多等 420 秒，连续请求最多等 90 秒。预热、直接遮码和窗口截图都遵守这一规则。时间包含启动、握手和等待窗口确认。构造函数传入的 `timeout` 会覆盖两种上限。
- `TIMEOUT` 表示客户端等待超时，`STARTUP_TIMEOUT` 和 `PROCESSING_TIMEOUT` 分别表示 MIU 加载处理页或处理请求超时。取消会抛出 `OperationCanceledException`。超时、断连和异常帧会关闭子进程，下次调用会重新连接。
- PNG 输入上限 32 MiB，图像每边最多 10,000 像素，总计最多 2,400 万像素。客户端校验操作响应、请求编号、遮罩范围、PNG 标记和尺寸。
- 自动识别仍会漏掉低对比度或特殊界面中的 UID。请保留原工具的预览和人工复核入口，尤其在接入新游戏或新布局时。请勿将图像、完整窗口标题或 UID 写入日志。

## English

Add [MiuClient.cs](MiuClient.cs) to a .NET 8+ desktop app. No third-party packages are required. Use the absolute path to the trusted local MIU executable, `MIU.exe` on Windows or `Contents/MacOS/MIU` inside the macOS app. Never accept executable paths from captured data or remote messages.

Create one client when the player enables **Mask UID before sharing**. Call `WarmUpAsync` or `PrepareAsync` on that connection. Use the examples above in your existing capture and sharing handlers. The adapter sends frames over the child process’s private binary streams. It does not save screenshots or touch the clipboard.

- `MaskAsync` accepts a PNG or top-down, tightly packed RGBA/BGRA pixels with straight alpha. Keep the source buffer valid and unchanged until the call completes. Forward only the returned PNG bytes, after checking cancellation and confirming that the same sharing session is still active.
- `CaptureAsync` accepts a unique, exact window title. MIU asks for permission on first capture, target changes and reconnection. The OS may also require screen-recording permission. If you already have pixels, use `MaskAsync`.
- Auto detection is the default. Profiles `left`, `right` and `both` add corner guards. An extra guard cannot turn a missed scan into a hit. Fixed mode skips detection, so use it only with verified coordinates. A successful result cannot guarantee that every UID was found. Keep an option to review the image.
- `NO_UID` and `REVIEW_REQUIRED` raise `MiuException` with `RequiresReview`. On any failure, stop sharing. Never fall back to the original frame or a previous result. Only one request runs at a time. Concurrent calls raise `BUSY`. Input limits are 32 MiB per PNG, 10,000 pixels per side and 24 million pixels total.
- The first request and the first one after at least 75 seconds of inactivity have a 420-second limit by default. Other requests have a 90-second limit. This applies to warm-up, masking and window capture. Each limit includes startup, the handshake and any permission prompt. An explicit constructor `timeout` overrides both defaults.
- `TIMEOUT` means the client deadline expired. MIU reports `STARTUP_TIMEOUT` while loading its processing page or `PROCESSING_TIMEOUT` while handling the request. Cancellation raises `OperationCanceledException`. Cancellation, timeouts and broken frames reset the process. On disable, cancel the session and await `DisposeAsync`. On re-enable, create a new session. The host supplies the tokens, sharing callback and UI shown in the example.
